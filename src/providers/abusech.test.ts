// Made-up values in the real shapes of the MalwareBazaar and ThreatFox APIs.
import { describe, expect, it } from 'vitest';
import { fakeFetch, jsonResponse, NOW, providerContext } from '../../tests/helpers';
import type { Indicator } from '../core/indicator';
import { abusech, BAZAAR_API, matches, parseDate, THREATFOX_API, type Ioc } from './abusech';

const SHA256 = '275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f';
const HASH: Indicator = { type: 'sha256', value: SHA256 };

const SAMPLE = {
  query_status: 'ok',
  data: [
    {
      sha256_hash: SHA256,
      md5_hash: '44d88612fea8a8f36de82e1278abb02f',
      file_name: 'invoice_0442.exe',
      file_size: 248_320,
      file_type: 'exe',
      first_seen: '2026-10-26 08:00:00',
      last_seen: '2026-10-27 09:00:00',
      reporter: 'example_researcher',
      signature: 'ExampleStealer',
      tags: ['exe', 'stealer'],
      delivery_method: 'email_attachment',
    },
  ],
};

const IOC = {
  id: '1234567',
  ioc: '185.220.101.4:443',
  threat_type: 'botnet_cc',
  threat_type_desc: 'Botnet C&C',
  ioc_type: 'ip:port',
  malware: 'win.examplestealer',
  malware_printable: 'ExampleStealer',
  confidence_level: 100,
  first_seen: '2026-10-25 12:00:00 UTC',
  last_seen: '2026-10-27 11:00:00 UTC',
  reporter: 'example_researcher',
  tags: ['c2'],
};

const NOT_FOUND_SAMPLE = { query_status: 'hash_not_found' };
const NO_IOCS = { query_status: 'no_result' };

/** Answers MalwareBazaar and ThreatFox separately. */
function lookup(indicator: Indicator, bazaar: unknown, threatfox: unknown, status = 200) {
  const fetch = fakeFetch((url) => jsonResponse(status, url === BAZAAR_API ? bazaar : threatfox));
  return {
    fetch,
    result: abusech.lookup(indicator, providerContext(fetch, { apiKey: 'abuse-key' })),
  };
}

describe('abuse.ch', () => {
  it('a hash asks MalwareBazaar (form) and ThreatFox (JSON) at once, with the key', async () => {
    const { fetch, result } = lookup(HASH, SAMPLE, NO_IOCS);
    await result;
    const calls = fetch.mock.calls as [string, RequestInit][];
    const bazaar = calls.find(([url]) => url === BAZAAR_API)?.[1];
    const threatfox = calls.find(([url]) => url === THREATFOX_API)?.[1];
    expect(bazaar?.method).toBe('POST');
    expect((bazaar?.body as URLSearchParams).toString()).toBe(`query=get_info&hash=${SHA256}`);
    expect(bazaar?.headers).toMatchObject({ 'Auth-Key': 'abuse-key' });
    expect(JSON.parse(threatfox?.body as string)).toEqual({ query: 'search_hash', hash: SHA256 });
    expect(threatfox?.headers).toMatchObject({ 'Auth-Key': 'abuse-key' });
    expect(bazaar?.redirect).toBe('manual');
  });

  it('a known sample: malicious, its family, file details and the IOCs tied to it', async () => {
    const report = await lookup(HASH, SAMPLE, { query_status: 'ok', data: [IOC] }).result;
    expect(report).toEqual({
      verdict: 'malicious',
      pill: 'Malware',
      headline: 'ExampleStealer',
      caption: 'in MalwareBazaar',
      tags: ['exe', 'stealer', 'c2'],
      facts: [
        { label: 'File name', value: 'invoice_0442.exe' },
        { label: 'File type', value: 'exe · 242.5 KB' },
        { label: 'First seen', value: 'yesterday' },
        { label: 'Last seen', value: '3 hours ago' },
        { label: 'Delivery', value: 'email attachment' },
        { label: 'Reporter', value: 'example_researcher' },
      ],
      lists: [
        {
          label: 'Related IOCs (ThreatFox)',
          wide: true,
          items: [{ name: '185.220.101.4:443', detail: 'ExampleStealer · Botnet C&C' }],
        },
      ],
      links: [
        { label: 'MalwareBazaar', url: `https://bazaar.abuse.ch/sample/${SHA256}/` },
        { label: 'ThreatFox', url: 'https://threatfox.abuse.ch/ioc/1234567/' },
      ],
      reportUrl: `https://bazaar.abuse.ch/browse.php?search=sha256%3A${SHA256}`,
    });
  });

  it('a hash nobody knows: says so plainly', async () => {
    expect(await lookup(HASH, NOT_FOUND_SAMPLE, NO_IOCS).result).toMatchObject({
      verdict: 'unknown',
      pill: 'Not found',
      headline: '—',
      caption: 'not in MalwareBazaar or ThreatFox',
    });
  });

  it('a hash only ThreatFox knows: the IOCs tied to the file, not the file as a C2', async () => {
    const report = await lookup(HASH, NOT_FOUND_SAMPLE, { query_status: 'ok', data: [IOC] }).result;
    expect(report).toMatchObject({
      verdict: 'malicious',
      pill: 'Malware',
      headline: 'ExampleStealer',
      caption: 'tied to 1 IOC in ThreatFox',
      lists: [{ label: 'Related IOCs (ThreatFox)', items: [{ name: '185.220.101.4:443' }] }],
    });
    expect(report.facts).toEqual([]);
  });

  it('"ok" with no sample in it counts as not found', async () => {
    expect(await lookup(HASH, { query_status: 'ok', data: [] }, NO_IOCS).result).toMatchObject({
      pill: 'Not found',
    });
  });

  it('ThreatFox down: MalwareBazaar still answers, with a note; MalwareBazaar down fails', async () => {
    const tfDown = fakeFetch((url) =>
      url === BAZAAR_API ? jsonResponse(200, SAMPLE) : jsonResponse(503, {}),
    );
    const report = await abusech.lookup(HASH, providerContext(tfDown, { apiKey: 'k' }));
    expect(report).toMatchObject({
      headline: 'ExampleStealer',
      note: expect.stringContaining('ThreatFox') as unknown,
    });
    const mbDown = fakeFetch((url) =>
      url === BAZAAR_API ? jsonResponse(503, {}) : jsonResponse(200, NO_IOCS),
    );
    await expect(
      abusech.lookup(HASH, providerContext(mbDown, { apiKey: 'k' })),
    ).rejects.toMatchObject({
      code: 'server',
    });
  });

  it('SHA-1 goes to MalwareBazaar only (ThreatFox has no SHA-1 search)', async () => {
    const { fetch, result } = lookup(
      { type: 'sha1', value: 'a'.repeat(40) },
      NOT_FOUND_SAMPLE,
      NO_IOCS,
    );
    await result;
    expect((fetch.mock.calls as [string][]).map(([url]) => url)).toEqual([BAZAAR_API]);
  });

  it('an IP: only IOCs that are this IP count (ThreatFox searches substrings)', async () => {
    const other = { ...IOC, id: '2', ioc: '185.220.101.44:80', confidence_level: 100 };
    const weak = { ...IOC, id: '3', ioc: '185.220.101.4:8080', confidence_level: 50 };
    const { fetch, result } = lookup({ type: 'ipv4', value: '185.220.101.4' }, null, {
      query_status: 'ok',
      data: [weak, other, IOC],
    });
    const report = await result;
    expect(JSON.parse((fetch.mock.calls[0] as [string, RequestInit])[1].body as string)).toEqual({
      query: 'search_ioc',
      search_term: '185.220.101.4',
      exact_match: false,
    });
    expect(report).toMatchObject({
      verdict: 'malicious',
      headline: 'ExampleStealer',
      caption: 'botnet c&c in ThreatFox',
      facts: expect.arrayContaining([
        { label: 'Confidence', value: '100%' },
        { label: 'Listed as', value: '185.220.101.4:443' },
      ]) as unknown,
      lists: [{ label: 'Other IOCs (ThreatFox)', items: [{ name: '185.220.101.4:8080' }] }],
    });
  });

  it('only low-confidence IOCs: suspicious, not malicious', async () => {
    const weak = { ...IOC, confidence_level: 50 };
    expect(
      await lookup({ type: 'ipv4', value: '185.220.101.4' }, null, {
        query_status: 'ok',
        data: [weak],
      }).result,
    ).toMatchObject({ verdict: 'suspicious' });
  });

  it('a domain or URL nobody listed', async () => {
    expect(
      await lookup({ type: 'domain', value: 'evil.example' }, null, NO_IOCS).result,
    ).toMatchObject({ pill: 'Not found', caption: 'not in ThreatFox (last 6 months)' });
  });

  it('a rejected key, from the HTTP status or the status word', async () => {
    await expect(lookup(HASH, { error: 'Unauthorized' }, {}, 401).result).rejects.toMatchObject({
      code: 'auth',
    });
    await expect(
      lookup(HASH, { query_status: 'unknown_auth_key' }, NO_IOCS).result,
    ).rejects.toMatchObject({ code: 'auth' });
  });

  it('a body it cannot read, or an unexpected status word, is an error, not "not found"', async () => {
    await expect(lookup(HASH, { nothing: true }, NO_IOCS).result).rejects.toMatchObject({
      code: 'bad_response',
    });
    await expect(
      lookup(HASH, { query_status: 'illegal_hash' }, NO_IOCS).result,
    ).rejects.toMatchObject({ code: 'bad_request' });
    // ThreatFox's odd answer costs only its part.
    expect(await lookup(HASH, SAMPLE, { query_status: 'weird' }).result).toMatchObject({
      headline: 'ExampleStealer',
      note: expect.stringContaining('ThreatFox') as unknown,
    });
  });

  it('rate limits and server errors', async () => {
    await expect(lookup(HASH, {}, {}, 429).result).rejects.toMatchObject({ code: 'rate_limited' });
    await expect(lookup(HASH, {}, {}, 503).result).rejects.toMatchObject({ code: 'server' });
  });

  it('the key check asks MalwareBazaar for a hash nobody has', async () => {
    const fetch = fakeFetch(() => jsonResponse(200, NOT_FOUND_SAMPLE));
    await expect(abusech.checkKey(providerContext(fetch))).resolves.toMatch(/Key is valid/);
    const bad = fakeFetch(() => jsonResponse(401, { error: 'Unauthorized' }));
    await expect(abusech.checkKey(providerContext(bad))).rejects.toMatchObject({ code: 'auth' });
  });
});

describe('abuse.ch helpers', () => {
  const ioc = (value: string): Ioc => ({
    id: '1',
    ioc: value,
    iocType: '',
    threat: '',
    malware: '',
    confidence: 100,
    firstSeen: '',
    lastSeen: '',
    reporter: '',
    tags: [],
  });

  it('matches an indicator to IOCs exactly, ports and trailing slashes aside', () => {
    const ip: Indicator = { type: 'ipv4', value: '1.2.3.4' };
    expect(matches(ip, ioc('1.2.3.4:443'))).toBe(true);
    expect(matches(ip, ioc('1.2.3.45:443'))).toBe(false);
    const v6: Indicator = { type: 'ipv6', value: '2001:db8::1' };
    expect(matches(v6, ioc('[2001:db8::1]:443'))).toBe(true);
    const domain: Indicator = { type: 'domain', value: 'evil.example' };
    expect(matches(domain, ioc('evil.example'))).toBe(true);
    expect(matches(domain, ioc('https://evil.example/x.exe'))).toBe(true);
    expect(matches(domain, ioc('notevil.example'))).toBe(false);
    const url: Indicator = { type: 'url', value: 'https://evil.example/x' };
    expect(matches(url, ioc('https://evil.example/x/'))).toBe(true);
    expect(matches(url, ioc('https://evil.example/xy'))).toBe(false);
  });

  it('reads abuse.ch dates as UTC, and rejects anything else', () => {
    expect(parseDate('2026-10-27 12:00:00')).toBe(NOW);
    expect(parseDate('2026-10-27 12:00:00 UTC')).toBe(NOW);
    expect(parseDate('yesterday')).toBeNaN();
  });
});
