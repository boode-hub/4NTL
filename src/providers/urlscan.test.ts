import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeFetch, jsonResponse, NOW, providerContext } from '../../tests/helpers';
import type { Indicator } from '../core/indicator';
import { LookupError } from '../core/errors';
import { POLL, searchQueries, toReport, urlscan, verdictFor } from './urlscan';

const UUID = '0b2c6e57-1111-4c4e-9f0a-2d3c4b5a6f70';
const URL_IOC: Indicator = { type: 'url', value: 'https://evil.example/login?a="b"' };
const DOMAIN: Indicator = { type: 'domain', value: 'evil.example' };

/** A trimmed result in the shape urlscan.io sends (made-up values). */
const RESULT = {
  task: { uuid: UUID, time: new Date(NOW - 2 * 86_400_000).toISOString(), url: URL_IOC.value },
  page: {
    url: 'https://evil.example/signin',
    domain: 'evil.example',
    ip: '203.0.113.7',
    country: 'NL',
    asn: 'AS64500',
    asnname: 'EXAMPLE-NET',
    server: 'nginx',
    status: '200',
    title: 'Sign in',
  },
  verdicts: {
    overall: {
      score: 100,
      malicious: true,
      brands: [{ name: 'Microsoft' }],
      categories: ['phishing'],
    },
  },
};

const noWait = () => Promise.resolve();

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('urlscan.io', () => {
  it('is on demand: never part of an ordinary lookup, and its site is asked for with its key', () => {
    expect(urlscan.onDemand).toBe(true);
    expect(urlscan.hosts).toEqual(['https://urlscan.io/*']);
    expect([...urlscan.supports]).toEqual(['domain', 'url']);
  });

  it('searches scans of the address itself first, then scans that ended up there; quotes escaped', () => {
    expect(searchQueries(URL_IOC)).toEqual([
      'task.url:"https://evil.example/login?a=\\"b\\""',
      'page.url:"https://evil.example/login?a=\\"b\\""',
    ]);
    expect(searchQueries(DOMAIN)).toEqual([
      'task.domain:"evil.example"',
      'page.domain:"evil.example"',
    ]);
  });

  it('a past scan: search, then its result; nothing is submitted', async () => {
    const fetch = fakeFetch((url) =>
      url.includes('/search/')
        ? jsonResponse(200, { results: [{ task: { uuid: UUID } }], total: 1 })
        : url.includes('/result/')
          ? jsonResponse(200, RESULT)
          : new Response(null, { status: 404 }),
    );
    const report = await urlscan.lookup(DOMAIN, providerContext(fetch, { apiKey: 'k' }));
    const urls = fetch.mock.calls.map(([url]) => String(url));
    expect(urls[0]).toContain('https://urlscan.io/api/v1/search/?q=');
    expect(urls[0]).toContain('&size=1');
    expect(urls[1]).toBe(`https://urlscan.io/api/v1/result/${UUID}/`);
    const inits = fetch.mock.calls.map((call) => (call as [string, RequestInit])[1]);
    expect(inits.some((init) => init.method === 'POST')).toBe(false);
    expect((inits[0]?.headers as Record<string, string>)['API-Key']).toBe('k');
    expect(report).toMatchObject({
      verdict: 'malicious',
      headline: 'Malicious',
      caption: 'scanned 2 days ago',
      tags: ['Targets Microsoft', 'phishing'],
      action: 'Scan again',
      reportUrl: `https://urlscan.io/result/${UUID}/`,
    });
    expect(report.facts).toContainEqual({
      label: 'Final URL',
      value: 'https://evil.example/signin',
    });
    expect(report.facts).toContainEqual({ label: 'Network', value: 'AS64500 · EXAMPLE-NET' });
    // No canvas in tests: the picture is skipped, the report still arrives.
    expect(report.image).toBeUndefined();
  });

  it('no past scan: says so and offers Scan now, explaining what it sends', async () => {
    const fetch = fakeFetch(() => jsonResponse(200, { results: [], total: 0 }));
    const report = await urlscan.lookup(URL_IOC, providerContext(fetch));
    expect(report).toMatchObject({ verdict: 'unknown', pill: 'Not scanned', action: 'Scan now' });
    expect(report.note).toContain('unlisted');
    expect(fetch).toHaveBeenCalledTimes(2); // its own scans, then redirects to it
  });

  it('no scan of the domain itself: one that ended up there, with the URL that was scanned', async () => {
    const fetch = fakeFetch((url) =>
      url.includes('task.domain')
        ? jsonResponse(200, { results: [], total: 0 })
        : url.includes('/search/')
          ? jsonResponse(200, { results: [{ task: { uuid: UUID } }], total: 1 })
          : url.includes('/result/')
            ? jsonResponse(200, {
                ...RESULT,
                task: { ...RESULT.task, url: 'http://redirector.example/x' },
              })
            : new Response(null, { status: 404 }),
    );
    const report = await urlscan.lookup(DOMAIN, providerContext(fetch));
    expect(fetch.mock.calls.map(([url]) => decodeURIComponent(String(url)))).toEqual([
      expect.stringContaining('q=task.domain:"evil.example"'),
      expect.stringContaining('q=page.domain:"evil.example"'),
      `https://urlscan.io/api/v1/result/${UUID}/`,
      `https://urlscan.io/screenshots/${UUID}.png`,
    ]);
    expect(report.facts).toContainEqual({
      label: 'Scanned URL',
      value: 'http://redirector.example/x',
    });
  });

  it('a scan id that is not a UUID is never used in a request or a link', async () => {
    const fetch = fakeFetch(() =>
      jsonResponse(200, { results: [{ task: { uuid: '../../user/quotas/' } }] }),
    );
    await expect(urlscan.lookup(DOMAIN, providerContext(fetch))).rejects.toMatchObject({
      code: 'bad_response',
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(() => toReport({ ...RESULT, task: { uuid: 'x/../../evil' } }, NOW)).toThrow(LookupError);
  });

  it('text that would read backwards (direction overrides) is shown as it is stored', () => {
    const rlo = String.fromCharCode(0x202e);
    const report = toReport({ ...RESULT, page: { title: `invoice${rlo}gnp.exe` } }, NOW);
    expect(report.facts).toContainEqual({ label: 'Page title', value: 'invoicegnp.exe' });
  });

  it('Scan now: an unlisted scan, polled until it is ready', async () => {
    let polls = 0;
    const fetch = fakeFetch((url) => {
      if (url.endsWith('/scan/'))
        return jsonResponse(200, { uuid: UUID, message: 'Submission successful' });
      if (url.includes('/result/'))
        return ++polls < 3 ? jsonResponse(404, { status: 404 }) : jsonResponse(200, RESULT);
      return new Response(null, { status: 404 });
    });
    const wait = vi.fn(noWait);
    const report = await urlscan.lookup(URL_IOC, providerContext(fetch, { scan: true, wait }));
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://urlscan.io/api/v1/scan/');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ url: URL_IOC.value, visibility: 'unlisted' });
    expect(wait).toHaveBeenCalledWith(POLL.firstMs);
    expect(polls).toBe(3);
    expect(report.verdict).toBe('malicious');
  });

  it('a scan that never finishes ends with a link to it, not a hang', async () => {
    const fetch = fakeFetch((url) =>
      url.endsWith('/scan/') ? jsonResponse(200, { uuid: UUID }) : jsonResponse(404, {}),
    );
    const failure = urlscan.lookup(URL_IOC, providerContext(fetch, { scan: true, wait: noWait }));
    await expect(failure).rejects.toMatchObject({ code: 'timeout' });
    await expect(failure).rejects.toThrow(`https://urlscan.io/result/${UUID}/`);
  });

  it('a refused scan (blocked domain) shows urlscan.io’s own reason', async () => {
    const fetch = fakeFetch(() =>
      jsonResponse(400, { message: 'DNS Error', description: 'Could not resolve the domain.' }),
    );
    await expect(
      urlscan.lookup(URL_IOC, providerContext(fetch, { scan: true, wait: noWait })),
    ).rejects.toEqual(new LookupError('bad_request', 'Could not resolve the domain.'));
  });

  it('a bad key and the rate limit map to the usual errors', async () => {
    const rejected = fakeFetch(() => jsonResponse(401, { message: 'Unauthorized' }));
    await expect(urlscan.lookup(DOMAIN, providerContext(rejected))).rejects.toMatchObject({
      code: 'auth',
    });
    const limited = fakeFetch(() => jsonResponse(429, {}, { 'retry-after': '30' }));
    await expect(urlscan.lookup(DOMAIN, providerContext(limited))).rejects.toMatchObject({
      code: 'rate_limited',
      retryAfterSec: 30,
    });
  });

  it('verdicts: flagged malicious, scored suspicious, otherwise no verdict (not "clean")', () => {
    expect(verdictFor({ malicious: true, score: 100 })).toBe('malicious');
    expect(verdictFor({ malicious: false, score: 20 })).toBe('suspicious');
    expect(verdictFor({ malicious: false, score: 0 })).toBe('unknown');
    expect(verdictFor({})).toBe('unknown');
    expect(toReport({ ...RESULT, verdicts: {} }, NOW)).toMatchObject({
      pill: 'Not flagged',
      headline: 'No verdict',
    });
  });

  it('a result with no task id is unreadable', () => {
    expect(() => toReport({ page: {} }, NOW)).toThrow(LookupError);
  });

  it('fetches the picture while the result is still on its way', async () => {
    let answer: (response: Response) => void = () => undefined;
    const fetch = fakeFetch((url) =>
      url.includes('/search/')
        ? jsonResponse(200, { results: [{ task: { uuid: UUID } }] })
        : url.includes('/result/')
          ? new Promise<Response>((resolve) => {
              answer = resolve;
            })
          : new Response(null, { status: 404 }),
    );
    const lookup = urlscan.lookup(DOMAIN, providerContext(fetch));
    await vi.waitFor(() => {
      expect(fetch.mock.calls.map(([url]) => String(url))).toContain(
        `https://urlscan.io/screenshots/${UUID}.png`,
      );
    });
    answer(jsonResponse(200, RESULT));
    expect((await lookup).verdict).toBe('malicious');
  });

  it('adds a full-size picture of the page: urlscan.io’s PNG when smaller, else a JPEG', async () => {
    const drawImage = vi.fn();
    const convertToBlob = vi.fn(() =>
      Promise.resolve(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' })),
    );
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(() => Promise.resolve({ width: 1280, height: 1024, close: vi.fn() })),
    );
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        constructor(
          readonly width: number,
          readonly height: number,
        ) {}
        getContext() {
          return { drawImage };
        }
        convertToBlob = convertToBlob;
      },
    );
    const fetch = fakeFetch((url) =>
      url.includes('/search/')
        ? jsonResponse(200, { results: [{ _id: UUID }] })
        : url.includes('/screenshots/')
          ? new Response(new Uint8Array([9]), { status: 200 })
          : jsonResponse(200, RESULT),
    );
    const report = await urlscan.lookup(DOMAIN, providerContext(fetch));
    expect(report.image).toEqual({
      src: 'data:image/jpeg;base64,AQID',
      url: `https://urlscan.io/screenshots/${UUID}.png`,
      alt: 'Screenshot of the page, taken by urlscan.io',
    });
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1280, 1024);
    const shot = fetch.mock.calls.find(([url]) => String(url).includes('/screenshots/'));
    expect(shot?.[1]).toMatchObject({ credentials: 'omit' });

    // urlscan.io's PNG (most pages are small ones): kept as it is, lossless, and a small
    // one isn't even re-encoded; a big one only if the JPEG comes out smaller.
    const pngOf = (bytes: number) =>
      fakeFetch((url) =>
        url.includes('/search/')
          ? jsonResponse(200, { results: [{ _id: UUID }] })
          : url.includes('/screenshots/')
            ? new Response(new Uint8Array(bytes).fill(9), {
                status: 200,
                headers: { 'content-type': 'image/png' },
              })
            : jsonResponse(200, RESULT),
      );
    convertToBlob.mockClear();
    expect((await urlscan.lookup(DOMAIN, providerContext(pngOf(1)))).image?.src).toBe(
      'data:image/png;base64,CQ==',
    );
    expect(convertToBlob).not.toHaveBeenCalled();
    const big = await urlscan.lookup(DOMAIN, providerContext(pngOf(300 * 1024)));
    expect(convertToBlob).toHaveBeenCalledTimes(1);
    expect(big.image?.src).toBe('data:image/jpeg;base64,AQID');
  });

  it('checks a key against the quota endpoint', async () => {
    const fetch = fakeFetch(() =>
      jsonResponse(200, {
        limits: { unlisted: { day: { limit: 1000, used: 3, remaining: 997 } } },
      }),
    );
    expect(await urlscan.checkKey({ apiKey: 'k', fetch, timeoutMs: 5000, now: () => NOW })).toBe(
      'Key is valid · 997 scans left today.',
    );
    expect(String(fetch.mock.calls[0]?.[0])).toBe('https://urlscan.io/user/quotas/');
  });
});
