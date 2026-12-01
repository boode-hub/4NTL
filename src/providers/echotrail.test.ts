import { describe, expect, it, vi } from 'vitest';
import { jsonResponse, NOW, TEST_SETTINGS } from '../../tests/helpers';
import { LookupError } from '../core/errors';
import type { Indicator } from '../core/indicator';
import { echotrail, percent, TEAM_KEY_NOTE, toReport } from './echotrail';

const PUTTY: Indicator = { type: 'process', value: 'putty.exe' };
const KEY = 'et_live_abcdefghijklmnop';

/** Free plan: the summary (shape from https://echotrail.io/docs). */
const SUMMARY = {
  name: 'putty.exe',
  known: true,
  category: 'Productivity',
  publisher: 'Simon Tatham',
  description: 'putty.exe (SSH, Telnet, Rlogin, and SUPDUP client) is part of PuTTY suite.',
  most_common_parent: { name: 'explorer.exe', share_pct: 81.69, verdict: 'normal' },
  full_record_available: true,
  lab: {
    observed: true,
    signature_status: 'Valid',
    persistence: { present: false },
    network: { present: true, destinations: 1 },
  },
};

/** Team and up: the full record. */
const FULL = {
  process_name: 'putty.exe',
  description: 'putty.exe is part of PuTTY suite.',
  classification: {
    category: 'Productivity',
    publisher: 'Simon Tatham',
    is_lolbin: false,
    risk_level: 'medium',
    expected_parent: 'explorer.exe (user launch).',
  },
  executions: { total: 4545 },
  parents: {
    total: 4545,
    top: [
      { name: 'explorer.exe', count: 3713, percentage: 81.6942 },
      { name: 'putty.exe', count: 628, percentage: 13.8174 },
      { name: 'runtimebroker.exe', count: 62, percentage: 1.3641 },
    ],
  },
  children: { top: [{ name: 'putty.exe', count: 628 }] },
  grandparents: {
    top: [
      { name: 'userinit.exe', count: 2683 },
      { name: 'explorer.exe', count: 347 },
    ],
  },
  paths: {
    total: 585,
    top: [
      { path: 'C:\\Program Files\\PuTTY', count: 364, percentage: 62.2222 },
      { path: 'C:\\Program Files (x86)\\PuTTY', count: 118, percentage: 20.1709 },
    ],
  },
  hashes: {
    top: [
      { sha256: 'a'.repeat(64), count: 3000, percentage: 66.1 },
      // Seen only in EchoTrail's lab: no count, runs under behavior.
      { sha256: 'b'.repeat(64), count: null, percentage: null, behavior: { executions: 2 } },
    ],
  },
};

function ctx(response: Response) {
  const fetch = vi.fn(() => Promise.resolve(response));
  return {
    fetch,
    value: {
      apiKey: KEY,
      settings: { ...TEST_SETTINGS, echotrail: true },
      fetch,
      timeoutMs: 1000,
      now: () => NOW,
    },
  };
}

describe('EchoTrail', () => {
  it('asks for the process by name with the key as a Bearer token', async () => {
    const c = ctx(jsonResponse(200, SUMMARY));
    await echotrail.lookup(PUTTY, c.value);
    expect(c.fetch).toHaveBeenCalledWith(
      'https://api.echotrail.io/v1/process/putty.exe',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: `Bearer ${KEY}` }) as unknown,
        credentials: 'omit',
      }),
    );
  });

  it('free plan: the usual parent as the headline, lab facts, and what a Team key adds', () => {
    const report = toReport(PUTTY, SUMMARY);
    expect(report).toMatchObject({
      verdict: 'unknown',
      pill: 'Known',
      headline: '82%',
      caption: 'of runs started by explorer.exe',
      tags: ['Productivity', 'Network activity'],
      note: TEAM_KEY_NOTE,
      reportUrl: 'https://echotrail.io/insights/putty.exe/',
    });
    expect(report.facts).toEqual([
      { label: 'Publisher', value: 'Simon Tatham' },
      { label: 'Signature', value: 'Valid' },
      { label: 'About', value: SUMMARY.description },
    ]);
    expect(report.lists).toBeUndefined();
  });

  it('full record: grandparents, parents and children lists, no upgrade note', () => {
    const report = toReport(PUTTY, FULL);
    expect(report.lists).toEqual([
      {
        label: 'Top grandparents',
        items: [
          { name: 'userinit.exe', detail: '2,683×' },
          { name: 'explorer.exe', detail: '347×' },
        ],
      },
      {
        label: 'Top parents',
        items: [
          { name: 'explorer.exe', detail: '82%' },
          { name: 'putty.exe', detail: '14%' },
          { name: 'runtimebroker.exe', detail: '1.4%' },
        ],
      },
      { label: 'Top children', items: [{ name: 'putty.exe', detail: '628×' }] },
      {
        label: 'Top paths',
        wide: true,
        items: [
          { name: 'C:\\Program Files\\PuTTY', detail: '62%' },
          { name: 'C:\\Program Files (x86)\\PuTTY', detail: '20%' },
        ],
      },
      {
        label: 'Top hashes',
        wide: true,
        items: [
          { name: 'a'.repeat(64), detail: '66%' },
          { name: 'b'.repeat(64), detail: '2×' },
        ],
      },
    ]);
    expect(report.note).toBeUndefined();
    expect(report.tags).toEqual(['Productivity', 'Risk: medium']);
    expect(report.facts).toContainEqual({ label: 'Executions', value: '4,545' });
    // The path list replaces the single "Typical path" line.
    expect(report.facts.map((fact) => fact.label)).not.toContain('Typical path');
  });

  it('full record: 5 rows per list, but only the top 3 hashes', () => {
    const many = (key: string) =>
      Array.from({ length: 10 }, (_, i) => ({ [key]: `${i}`.repeat(8), count: 10 - i }));
    const report = toReport(PUTTY, {
      ...FULL,
      parents: { top: many('name') },
      paths: { top: many('path') },
      hashes: { top: many('sha256') },
    });
    const rowsOf = (label: string) => report.lists?.find((l) => l.label === label)?.items.length;
    expect(rowsOf('Top parents')).toBe(5);
    expect(rowsOf('Top paths')).toBe(5);
    expect(rowsOf('Top hashes')).toBe(3);
  });

  it('full record: the rest folds away under More details, top 5 of each', () => {
    const report = toReport(PUTTY, {
      ...FULL,
      hashes: {
        top: Array.from({ length: 6 }, (_, i) => ({ sha256: `${i}`.repeat(64), count: 9 - i })),
      },
      intel: {
        normal_behavior: 'Started by the user.',
        mitre_techniques: ['T1021.004', 7, 'T1105'],
      },
      classification: { ...FULL.classification, related_processes: ['pscp.exe'] },
      lab: { persistence: { present: true, kinds: ['run_key'] } },
      command_lines: Array.from({ length: 8 }, (_, i) => ({
        pattern: `putty -${i}`,
        count: 8 - i,
      })),
      network: [{ dst: 'example.com', port: 22, proto: 'tcp', count: 4 }, { ip: '10.0.0.1' }, {}],
      http: [{ method: 'GET', host: 'example.com', path: '/a', count: 1 }],
      dns: 'not a list',
    });
    // The card itself keeps its short form.
    expect(report.lists?.find((l) => l.label === 'Top hashes')?.items).toHaveLength(3);
    expect(report.facts.map((f) => f.label)).not.toContain('Normal behavior');
    expect(report.more?.facts).toEqual([
      { label: 'Normal behavior', value: 'Started by the user.' },
      { label: 'MITRE ATT&CK', value: 'T1021.004, T1105' },
      { label: 'Related', value: 'pscp.exe' },
      { label: 'Persistence', value: 'run_key' },
    ]);
    const more = (label: string) => report.more?.lists.find((l) => l.label === label)?.items;
    expect(more('More hashes')?.map((i) => i.name)).toEqual(['3'.repeat(64), '4'.repeat(64)]);
    expect(more('Command lines')).toHaveLength(5);
    expect(more('Network')).toEqual([
      { name: 'example.com:22 (tcp)', detail: '4×' },
      { name: '10.0.0.1', detail: '' },
    ]);
    expect(more('HTTP')).toEqual([{ name: 'GET example.com /a', detail: '1×' }]);
    expect(more('DNS queries')).toBeUndefined();
  });

  it('hashes as a bare list or under another key still show, top 3', () => {
    const report = toReport(PUTTY, {
      ...FULL,
      hashes: [
        { hash: 'a'.repeat(64), count: 9 },
        { sha1: 'b'.repeat(40), count: 8 },
        { md5: 'c'.repeat(32), count: 7 },
        { sha256: 'd'.repeat(64), count: 6 },
      ],
    });
    expect(report.lists?.find((l) => l.label === 'Top hashes')?.items.map((i) => i.name)).toEqual([
      'a'.repeat(64),
      'b'.repeat(40),
      'c'.repeat(32),
    ]);
  });

  // Shapes taken from real EchoTrail answers (values made up): most processes get
  // 0–2 hash rows, many attributed by hashlookup with no count, some MD5 only.
  describe('hashes as EchoTrail really sends them', () => {
    const hashesOf = (hashes: unknown) =>
      toReport(PUTTY, { ...FULL, hashes }).lists?.find((l) => l.label === 'Top hashes')?.items;
    const LAB_ROW = {
      sha256: 'a'.repeat(64),
      count: null,
      percentage: null,
      windows_build: 'Windows 11 Enterprise Evaluation 24H2 26100.9445',
      observed_at: '2026-09-11T16:16:57.549950+00:00',
      lab_count: 296,
      behavior: { executions: 296, hosts: 1, paths: ['C:/x'], first_seen: null },
    };

    it('a lab row (no count of its own) shows its lab runs', () => {
      expect(hashesOf({ top: [LAB_ROW] })).toEqual([{ name: 'a'.repeat(64), detail: '296×' }]);
    });

    it('a hashlookup row with no count shows the hash alone', () => {
      expect(hashesOf({ top: [{ sha256: 'b'.repeat(64), attributed_by: 'hashlookup' }] })).toEqual([
        { name: 'b'.repeat(64), detail: '' },
      ]);
    });

    it('an MD5-only row (svchost.exe) shows the MD5, marked as such', () => {
      expect(
        hashesOf({
          top: [{ md5: 'c'.repeat(32), attributed_by: 'hashlookup', product: 'Windows 10' }],
        }),
      ).toEqual([{ name: 'c'.repeat(32), detail: 'MD5' }]);
    });

    it('a row with a file name or path still shows its hash, not the name', () => {
      expect(
        hashesOf({
          top: [{ name: 'svchost.exe', path: 'C:/x', sha256: 'd'.repeat(64), count: 4 }],
        }),
      ).toEqual([{ name: 'd'.repeat(64), detail: '4×' }]);
    });

    it('the fixed API (Dec 2026): dataset rows with prevalence come first, then lab and attributed ones', () => {
      const dataset = [41.2, 0.37, 0].map((percentage, i) => ({
        sha256: String(i).repeat(64),
        count: 900 - i,
        percentage,
      }));
      expect(
        hashesOf({
          top: [...dataset, LAB_ROW, { md5: 'c'.repeat(32), attributed_by: 'hashlookup' }],
        }),
      ).toEqual([
        { name: '0'.repeat(64), detail: '41%' },
        { name: '1'.repeat(64), detail: '0.4%' },
        { name: '2'.repeat(64), detail: '<0.1%' },
      ]);
    });

    it('mixed rows keep their order; rows with no hash are skipped', () => {
      expect(
        hashesOf({
          top: [LAB_ROW, { attributed_by: 'hashlookup' }, { md5: 'e'.repeat(32) }, null, 7],
        })?.map((i) => i.detail),
      ).toEqual(['296×', 'MD5']);
    });

    it.each([[{ top: [] }], [undefined], [null], ['x'], [{ top: 'x' }], [{}]])(
      'no usable hashes (%j): no hash list at all',
      (hashes) => {
        expect(hashesOf(hashes)).toBeUndefined();
      },
    );

    it('More hashes keeps the MD5 marker for rows 4–5', () => {
      const report = toReport(PUTTY, {
        ...FULL,
        hashes: { top: [LAB_ROW, LAB_ROW, LAB_ROW, { md5: 'f'.repeat(32) }, LAB_ROW] },
      });
      expect(report.more?.lists.find((l) => l.label === 'More hashes')?.items).toEqual([
        { name: 'f'.repeat(32), detail: 'MD5' },
        { name: 'a'.repeat(64), detail: '296×' },
      ]);
    });
  });

  it('a row EchoTrail rounds to 0% but has runs shows <0.1%, never 0%', () => {
    const report = toReport(PUTTY, {
      ...FULL,
      paths: { top: [{ path: 'C:/Windows/Temp/...', count: 3, percentage: 0 }] },
    });
    expect(report.lists?.find((l) => l.label === 'Top paths')?.items).toEqual([
      { name: 'C:/Windows/Temp/...', detail: '<0.1%' },
    ]);
  });

  it('More details keeps EchoTrail’s long notes whole (they run to ~1,700 characters)', () => {
    const long = 'x'.repeat(1700);
    const report = toReport(PUTTY, { ...FULL, intel: { normal_behavior: long } });
    expect(report.more?.facts).toEqual([{ label: 'Normal behavior', value: long }]);
  });

  it('full record with nothing more to show: no More details', () => {
    expect(toReport(PUTTY, FULL).more).toBeUndefined();
    expect(toReport(PUTTY, SUMMARY).more).toBeUndefined();
  });

  it.each([
    [81.69, '82%'],
    [1.36, '1.4%'],
    [0.04, '<0.1%'],
    [99.96, '99.9%'],
    [100, '100%'],
    [0, '0%'],
  ])('shows a %s share as %s', (value, text) => {
    expect(percent(value)).toBe(text);
  });

  it('a LOLBin or a high-risk process says so', () => {
    const lolbin = toReport(PUTTY, {
      ...FULL,
      classification: { ...FULL.classification, is_lolbin: true, risk_level: 'high' },
    });
    expect(lolbin).toMatchObject({ verdict: 'suspicious', pill: 'LOLBin' });
    expect(lolbin.tags).toContain('LOLBin');
  });

  it('untrusted answers degrade to plain values, never throw', () => {
    for (const body of [null, 42, 'x', [], { parents: { top: [null, { name: 7 }, 'x'] } }]) {
      expect(() => toReport(PUTTY, body)).not.toThrow();
    }
    expect(toReport(PUTTY, { parents: { top: [{ name: 'a.exe' }] } }).lists).toEqual([
      { label: 'Top parents', items: [{ name: 'a.exe', detail: '' }] },
    ]);
  });

  it('a process EchoTrail has never seen is an answer, not an error', async () => {
    const body = {
      error: { code: 'not_found', message: 'No data', name: 'x.exe', queued_for_lab: true },
    };
    const report = await echotrail.lookup(PUTTY, ctx(jsonResponse(404, body)).value);
    expect(report).toMatchObject({ verdict: 'unknown', pill: 'Not seen', headline: 'New' });
    expect(report.facts).toEqual([{ label: 'Status', value: 'Queued for EchoTrail’s lab' }]);
  });

  it('maps a bad key, the plan gate and the rate limit to clear errors', async () => {
    const fail = async (status: number, body: unknown) =>
      echotrail.lookup(PUTTY, ctx(jsonResponse(status, body)).value).catch((e: unknown) => e);
    expect(await fail(401, { error: { code: 'unauthorized', message: 'bad' } })).toMatchObject({
      code: 'auth',
    });
    expect(await fail(403, { error: { code: 'forbidden', message: 'Team only' } })).toEqual(
      new LookupError('bad_request', 'Team only'),
    );
    expect(
      await fail(429, { error: { code: 'rate_limited', message: 'slow down' } }),
    ).toMatchObject({ code: 'rate_limited' });
  });

  it('Test key: tells a free key from a full one', async () => {
    const check = (body: unknown, status = 200) =>
      echotrail.checkKey({ ...ctx(jsonResponse(status, body)).value });
    expect(await check(SUMMARY)).toContain('free plan');
    expect(await check(FULL)).toContain('full records');
    await expect(
      check({ error: { message: 'Missing or invalid API key' } }, 401),
    ).rejects.toMatchObject({ code: 'auth' });
  });

  it('only process names, and a key that looks like EchoTrail’s', () => {
    expect([...echotrail.supports]).toEqual(['process']);
    expect(echotrail.apiKeyPattern.test(KEY)).toBe(true);
    expect(echotrail.apiKeyPattern.test('a'.repeat(64))).toBe(false);
  });
});
