// Made-up values in the real shape of the CIRCL hashlookup API.
import { describe, expect, it } from 'vitest';
import { fakeFetch, jsonResponse, providerContext } from '../../tests/helpers';
import type { Indicator } from '../core/indicator';
import { hashlookup } from './hashlookup';

const MD5: Indicator = { type: 'md5', value: '0123456789abcdef0123456789abcdef' };

const KNOWN = {
  CRC32: '7A5407CA',
  FileName: 'example-tool.exe',
  FileSize: '2520',
  MD5: '0123456789ABCDEF0123456789ABCDEF',
  'SHA-1': '00000079FD7AAC9B2F9C988C50750E1F50B27EB5',
  ProductCode: { ProductName: 'Example Office Suite', ProductVersion: '2024' },
  db: 'nsrl_modern_rds',
  source: 'NSRL',
  'hashlookup:trust': 60,
  'hashlookup:parent-total': 3,
};

function lookup(status: number, body: unknown, indicator = MD5) {
  const fetch = fakeFetch(() => jsonResponse(status, body));
  return { fetch, result: hashlookup.lookup(indicator, providerContext(fetch, { apiKey: '' })) };
}

describe('CIRCL hashlookup', () => {
  it('asks by hash type, with no key and no cookies', async () => {
    const { fetch, result } = lookup(200, KNOWN);
    await result;
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`https://hashlookup.circl.lu/lookup/md5/${MD5.value}`);
    expect(init).toMatchObject({ method: 'GET', credentials: 'omit' });
    expect(init.headers).toEqual({ Accept: 'application/json' });
  });

  it('a known file: what it is and where it comes from', async () => {
    expect(await lookup(200, KNOWN).result).toEqual({
      verdict: 'unknown',
      pill: 'Known file',
      headline: '60',
      caption: 'trust score (50 = no opinion)',
      tags: [],
      facts: [
        { label: 'File name', value: 'example-tool.exe' },
        { label: 'Size', value: '2.5 KB' },
        { label: 'Product', value: 'Example Office Suite 2024' },
        { label: 'Source', value: 'NSRL · nsrl_modern_rds' },
        { label: 'Inside', value: '3 known packages' },
      ],
      note: 'Known means published, not safe: check the verdicts too.',
      reportUrl: `https://hashlookup.circl.lu/lookup/md5/${MD5.value}`,
    });
  });

  it('a record with only a SHA-256 still counts as known', async () => {
    expect(
      await lookup(200, { 'SHA-256': 'a'.repeat(64), source: 'example' }).result,
    ).toMatchObject({ verdict: 'unknown', pill: 'Known file', headline: 'Known' });
  });

  it('a file listed as known malicious says so', async () => {
    expect(await lookup(200, { ...KNOWN, KnownMalicious: 'example-feed' }).result).toMatchObject({
      verdict: 'malicious',
      pill: 'Known malicious',
      tags: ['example-feed'],
    });
  });

  it('not found (404) is an answer, not an error', async () => {
    expect(
      await lookup(404, { message: 'Non existing MD5', query: MD5.value }).result,
    ).toMatchObject({
      verdict: 'unknown',
      pill: 'Not found',
      caption: 'not a known published file',
    });
  });

  it('errors: malformed hash, rate limit, server, unreadable body', async () => {
    await expect(lookup(400, { message: 'Invalid MD5' }).result).rejects.toMatchObject({
      code: 'bad_request',
      message: 'Invalid MD5',
    });
    await expect(lookup(429, {}).result).rejects.toMatchObject({ code: 'rate_limited' });
    await expect(lookup(502, {}).result).rejects.toMatchObject({ code: 'server' });
    await expect(lookup(200, { hello: 1 }).result).rejects.toMatchObject({
      code: 'bad_response',
    });
  });

  it('only hashes', async () => {
    await expect(
      lookup(200, KNOWN, { type: 'domain', value: 'evil.example' }).result,
    ).rejects.toMatchObject({ code: 'unsupported' });
  });
});
