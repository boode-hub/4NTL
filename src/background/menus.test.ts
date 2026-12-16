import { describe, expect, it, vi } from 'vitest';
import { menuItemId, registerMenus, scopeFromMenuItem } from './menus';

describe('menu ids', () => {
  it('round-trip scopes', () => {
    for (const scope of ['all', 'virustotal', 'abuseipdb'] as const) {
      expect(scopeFromMenuItem(menuItemId(scope))).toBe(scope);
    }
  });

  it.each([42, 'other', '4ntl:lookup:shodan', '4ntl'])('ignores %j', (id) => {
    expect(scopeFromMenuItem(id)).toBeUndefined();
  });
});

describe('registerMenus', () => {
  function stubChrome(lastError?: { message: string }) {
    const created: chrome.contextMenus.CreateProperties[] = [];
    const runtime = { lastError: undefined as { message: string } | undefined };
    vi.stubGlobal('chrome', {
      runtime,
      contextMenus: {
        removeAll: vi.fn(() => Promise.resolve()),
        create: vi.fn((props: chrome.contextMenus.CreateProperties, done: () => void) => {
          created.push(props);
          runtime.lastError = lastError;
          done();
          runtime.lastError = undefined;
        }),
      },
    });
    return created;
  }

  it('shows a single "4NTL" entry, with the right choices inside for what was clicked', async () => {
    const created = stubChrome();
    await registerMenus();
    expect(
      created.map((item) => [item.id, item.parentId, item.title, item.type ?? 'normal']),
    ).toEqual([
      ['4ntl', undefined, '4NTL', 'normal'],
      ['4ntl:lookup:all', '4ntl', 'Look up “%s”', 'normal'],
      ['4ntl:separator', '4ntl', undefined, 'separator'],
      ['4ntl:lookup:abuseipdb', '4ntl', 'AbuseIPDB only', 'normal'],
      ['4ntl:lookup:virustotal', '4ntl', 'VirusTotal only', 'normal'],
      ['4ntl:link', '4ntl', 'Check this link', 'normal'],
      ['4ntl:separator-ask', '4ntl', undefined, 'separator'],
      ['4ntl:ask', '4ntl', 'Type an IP or domain…', 'normal'],
      ['4ntl:saved-list', undefined, 'Saved list', 'normal'],
    ]);
    const element = ['page', 'image', 'frame', 'video', 'audio', 'editable'];
    expect(created[0]?.contexts).toEqual(['selection', 'link', ...element]);
    expect(created.slice(1, 5).every((item) => item.contexts?.join() === 'selection')).toBe(true);
    expect(created.at(-4)?.contexts).toEqual(['link']);
    expect(created.at(-3)?.contexts).toEqual(['selection', 'link']); // no leading separator
    // "Type an IP or domain…" wherever 4NTL shows up.
    expect(created.at(-2)?.contexts).toEqual(created[0]?.contexts);
    expect(created.at(-1)?.contexts).toEqual(['action']);
  });

  it('one entry looks up a process or service, only while Windows processes are on', async () => {
    const off = stubChrome();
    await registerMenus();
    const titles = off.map((item) => item.title);
    expect(titles).not.toContain('Look up as a process or service');
    expect(titles).not.toContain('EchoTrail only');
    expect(titles).not.toContain('Local library only');
    const on = stubChrome();
    await registerMenus({ processes: true });
    const entry = on.find((item) => item.title === 'Look up as a process or service');
    expect(entry).toMatchObject({ id: '4ntl:lookup:process', contexts: ['selection'] });
    // Its sources are asked together, never one by one.
    expect(on.map((item) => item.title)).not.toContain('EchoTrail only');
    expect(scopeFromMenuItem('4ntl:lookup:process')).toBe('process');
  });

  it('an extra source gets its "… only" entry only while switched on', async () => {
    const off = stubChrome();
    await registerMenus();
    expect(off.map((item) => item.title)).not.toContain('abuse.ch only');
    const on = stubChrome();
    await registerMenus({ enabled: { abusech: true, hashlookup: true, urlscan: true } });
    const titles = on.map((item) => item.title);
    expect(titles).toContain('abuse.ch only');
    expect(titles).toContain('CIRCL hashlookup only');
    // urlscan.io stays on its button in the card.
    expect(titles).not.toContain('urlscan.io only');
  });

  it('surfaces creation errors', async () => {
    stubChrome({ message: 'duplicate id' });
    await expect(registerMenus()).rejects.toThrow('duplicate id');
  });
});
