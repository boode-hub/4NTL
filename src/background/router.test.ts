import type { Access } from '../core/license';
import { describe, expect, it, vi } from 'vitest';
import { flush } from '../../tests/helpers';
import type { LookupOutcome } from '../core/result';
import { createMessageRouter } from './router';

const OK: LookupOutcome = {
  ok: true,
  report: {
    verdict: 'clean',
    headline: '0',
    caption: '',
    tags: [],
    facts: [],
    reportUrl: 'https://x',
  },
  fetchedAt: 1,
  cached: false,
};

function setup() {
  const lookup = vi.fn(() => Promise.resolve(OK));
  const openOptions = vi.fn(() => Promise.resolve());
  const openList = vi.fn(() => Promise.resolve());
  const saveCardWidth = vi.fn(() => Promise.resolve());
  const captureCard = vi.fn(() => Promise.resolve('data:image/png;base64,AAAA'));
  const access = vi.fn<(refresh: boolean) => Promise<Access>>(() =>
    Promise.resolve({ status: 'open' }),
  );
  const license = {
    access,
    unlock: vi.fn(() => Promise.resolve()),
    restore: vi.fn(() => Promise.resolve()),
  };
  const onCaptured = vi.fn(() => Promise.resolve());
  const updateLibrary = vi.fn(() => Promise.resolve({ lolbas: { names: 246 } }));
  const resolve = vi.fn((text: string) =>
    Promise.resolve({ kind: 'notice' as const, title: 'T', text }),
  );
  const route = createMessageRouter({
    extensionId: 'ext',
    service: { lookup },
    resolve,
    openOptions,
    openList,
    saveCardWidth,
    license,
    captureCard,
    onCaptured,
    updateLibrary,
  });
  const sendResponse = vi.fn();
  const fromUs = { id: 'ext' } as chrome.runtime.MessageSender;
  return {
    route,
    lookup,
    resolve,
    openOptions,
    openList,
    saveCardWidth,
    license,
    captureCard,
    onCaptured,
    updateLibrary,
    sendResponse,
    fromUs,
  };
}

const lookupMessage = (value: string, type = 'ipv4', force = false) => ({
  type: '4ntl:lookup',
  provider: 'virustotal',
  indicator: { type, value },
  force,
});

describe('message router', () => {
  it('runs lookups and answers asynchronously', async () => {
    const { route, lookup, sendResponse, fromUs } = setup();
    expect(route(lookupMessage('8.8.8.8', 'ipv4', true), fromUs, sendResponse)).toBe(true);
    await flush();
    expect(lookup).toHaveBeenCalledWith(
      'virustotal',
      { type: 'ipv4', value: '8.8.8.8' },
      { force: true },
    );
    expect(sendResponse).toHaveBeenCalledWith(OK);
  });

  it('answers even when the lookup or the licence check fails, so nothing waits forever', async () => {
    const { route, lookup, license, resolve, sendResponse, fromUs } = setup();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const internal = {
      ok: false,
      error: { code: 'internal', message: expect.any(String) as unknown },
    };
    lookup.mockRejectedValueOnce(new Error('boom'));
    route(lookupMessage('8.8.8.8'), fromUs, sendResponse);
    await flush();
    expect(sendResponse).toHaveBeenLastCalledWith(internal);
    license.access.mockRejectedValueOnce(new Error('storage'));
    route(lookupMessage('8.8.8.8'), fromUs, sendResponse);
    await flush();
    expect(sendResponse).toHaveBeenLastCalledWith(internal);
    resolve.mockRejectedValueOnce(new Error('storage'));
    route({ type: '4ntl:resolve', text: '8.8.8.8' }, fromUs, sendResponse);
    await flush();
    expect(sendResponse).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: 'notice', title: 'Something went wrong' }),
    );
  });

  it('rejects indicators that are not canonical output of the parser', () => {
    const { route, lookup, sendResponse, fromUs } = setup();
    for (const message of [
      lookupMessage('not an ip'),
      lookupMessage('evil.com', 'ipv4'),
      lookupMessage('8.8.8.8:53'),
    ]) {
      expect(route(message, fromUs, sendResponse)).toBe(false);
    }
    expect(lookup).not.toHaveBeenCalled();
    expect(sendResponse).toHaveBeenCalledWith({
      ok: false,
      error: { code: 'invalid_indicator', message: 'Not a valid indicator.' },
    });
  });

  it('opens the settings page', () => {
    const { route, openOptions, sendResponse, fromUs } = setup();
    expect(route({ type: '4ntl:open-options' }, fromUs, sendResponse)).toBe(false);
    expect(openOptions).toHaveBeenCalled();
  });

  it('refuses card lookups while locked, without touching the providers', async () => {
    const { route, lookup, license, sendResponse, fromUs } = setup();
    license.access.mockResolvedValue({ status: 'locked' });
    const message = {
      type: '4ntl:lookup',
      provider: 'virustotal',
      indicator: { type: 'ipv4', value: '8.8.8.8' },
      force: false,
    };
    expect(route(message, fromUs, sendResponse)).toBe(true);
    await flush();
    expect(lookup).not.toHaveBeenCalled();
    const [response] = sendResponse.mock.calls[0] as [{ ok: boolean; error?: { code: string } }];
    expect(response.ok).toBe(false);
    expect(response.error?.code).toBe('payment_required');
  });

  it('answers license questions and opens the checkout / restore pages', async () => {
    const { route, license, sendResponse, fromUs } = setup();
    license.access.mockResolvedValue({ status: 'paid' });
    expect(route({ type: '4ntl:license', refresh: true }, fromUs, sendResponse)).toBe(true);
    await flush();
    expect(license.access).toHaveBeenCalledWith(true);
    expect(sendResponse).toHaveBeenCalledWith({ access: { status: 'paid' } });
    route({ type: '4ntl:unlock' }, fromUs, sendResponse);
    route({ type: '4ntl:restore' }, fromUs, sendResponse);
    expect(license.unlock).toHaveBeenCalled();
    expect(license.restore).toHaveBeenCalled();
    expect(route({ type: '4ntl:license' }, fromUs, sendResponse)).toBe(false);
  });

  it('captures the card only for a card inside a tab, with a sane box', async () => {
    const { route, captureCard, sendResponse } = setup();
    const inTab = { id: 'ext', tab: { windowId: 9 } } as chrome.runtime.MessageSender;
    const message = {
      type: '4ntl:capture-card',
      rect: { x: 10, y: 20, width: 320, height: 400 },
      viewportWidth: 1280,
    };
    expect(route(message, inTab, sendResponse)).toBe(true);
    await flush();
    expect(captureCard).toHaveBeenCalledWith(9, message.rect, 1280);
    expect(sendResponse).toHaveBeenCalledWith({ dataUrl: 'data:image/png;base64,AAAA' });

    // Outside a regular tab: the focused window.
    expect(route(message, { id: 'ext' }, sendResponse)).toBe(true);
    await flush();
    expect(captureCard).toHaveBeenLastCalledWith(undefined, message.rect, 1280);
    for (const rect of [
      { x: 0, y: 0, width: 0, height: 10 },
      { x: Number.NaN, y: 0, width: 10, height: 10 },
      { x: 0, y: 0, width: 1e9, height: 10 },
      'everything',
    ]) {
      expect(route({ ...message, rect }, inTab, sendResponse)).toBe(false);
    }
    expect(captureCard).toHaveBeenCalledTimes(2);
  });

  it('reports a failed capture instead of hanging', async () => {
    const { route, captureCard, sendResponse } = setup();
    captureCard.mockRejectedValueOnce(new Error('Cannot capture this page.'));
    const inTab = { id: 'ext', tab: { windowId: 9 } } as chrome.runtime.MessageSender;
    route(
      {
        type: '4ntl:capture-card',
        rect: { x: 0, y: 0, width: 10, height: 10 },
        viewportWidth: 100,
      },
      inTab,
      sendResponse,
    );
    await flush();
    expect(sendResponse).toHaveBeenCalledWith({ error: 'Cannot capture this page.' });
  });

  it('opens the saved list', () => {
    const { route, openList, sendResponse, fromUs } = setup();
    expect(route({ type: '4ntl:open-list' }, fromUs, sendResponse)).toBe(false);
    expect(openList).toHaveBeenCalled();
  });

  it('remembers the width the card was resized to', () => {
    const { route, saveCardWidth, sendResponse, fromUs } = setup();
    expect(route({ type: '4ntl:card-width', width: 480 }, fromUs, sendResponse)).toBe(false);
    expect(saveCardWidth).toHaveBeenCalledWith(480);
    route({ type: '4ntl:card-width', width: 'wide' }, fromUs, sendResponse);
    expect(saveCardWidth).toHaveBeenCalledTimes(1);
  });

  it('answers typed text with the view to show', async () => {
    const { route, resolve, sendResponse, fromUs } = setup();
    expect(route({ type: '4ntl:resolve', text: '8.8.8.8' }, fromUs, sendResponse)).toBe(true);
    await flush();
    expect(resolve).toHaveBeenCalledWith('8.8.8.8');
    expect(sendResponse).toHaveBeenCalledWith({ kind: 'notice', title: 'T', text: '8.8.8.8' });
    route({ type: '4ntl:resolve', text: 'x'.repeat(10_001) }, fromUs, sendResponse);
    route({ type: '4ntl:resolve', text: 42 }, fromUs, sendResponse);
    expect(resolve).toHaveBeenCalledTimes(1);
  });

  it('process names are re-checked as names before EchoTrail is asked', async () => {
    const { route, lookup, sendResponse, fromUs } = setup();
    route(lookupMessage('svchost.exe', 'process'), fromUs, sendResponse);
    await flush();
    expect(lookup).toHaveBeenCalledWith(
      'virustotal',
      { type: 'process', value: 'svchost.exe' },
      { force: false },
    );
    route(lookupMessage('two words', 'process'), fromUs, sendResponse);
    expect(sendResponse).toHaveBeenLastCalledWith({
      ok: false,
      error: { code: 'invalid_indicator', message: 'Not a valid indicator.' },
    });
  });

  it('"Update now" refreshes the local library and answers with its status', async () => {
    const { route, updateLibrary, sendResponse, fromUs } = setup();
    expect(route({ type: '4ntl:library-update' }, fromUs, sendResponse)).toBe(true);
    await flush();
    expect(updateLibrary).toHaveBeenCalledTimes(1);
    expect(sendResponse).toHaveBeenCalledWith({ status: { lolbas: { names: 246 } } });
  });

  it('ignores other extensions and malformed messages', () => {
    const { route, lookup, sendResponse } = setup();
    expect(route(lookupMessage('8.8.8.8'), { id: 'other' }, sendResponse)).toBe(false);
    expect(route({ type: 'nope' }, { id: 'ext' }, sendResponse)).toBe(false);
    expect(lookup).not.toHaveBeenCalled();
    expect(sendResponse).not.toHaveBeenCalled();
  });
});

describe('captured navigations', () => {
  it('hands URLs caught in a tab to the link checker', async () => {
    const { route, onCaptured, sendResponse } = setup();
    const fromTab = { id: 'ext', tab: { id: 4 }, frameId: 1 } as chrome.runtime.MessageSender;
    route({ type: '4ntl:captured', url: 'https://evil.com/' }, fromTab, sendResponse);
    await flush();
    expect(onCaptured).toHaveBeenCalledWith('https://evil.com/', fromTab);
  });

  it('ignores captures that did not come from a tab', () => {
    const { route, onCaptured, sendResponse, fromUs } = setup();
    route({ type: '4ntl:captured', url: 'https://evil.com/' }, fromUs, sendResponse);
    expect(onCaptured).not.toHaveBeenCalled();
  });
});
