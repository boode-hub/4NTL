import { describe, expect, it } from 'vitest';
import { parseIndicator } from './indicator';
import { expandIPv6, isPublicAddress, isPublicHost, isPublicIPv4, isPublicIPv6 } from './ip';

describe('isPublicIPv4', () => {
  it.each([
    '8.8.8.8',
    '1.1.1.1',
    '185.220.101.4',
    '100.63.255.255',
    '100.128.0.0',
    '172.15.255.255',
    '172.32.0.0',
    '223.255.255.255',
  ])('%s is public', (ip) => {
    expect(isPublicIPv4(ip)).toBe(true);
  });

  it.each([
    '0.0.0.0',
    '10.1.2.3',
    '100.64.0.1',
    '127.0.0.1',
    '169.254.169.254',
    '172.16.0.1',
    '172.31.255.255',
    '192.0.0.8',
    '192.0.2.10',
    '192.168.1.1',
    '198.18.0.1',
    '198.19.255.255',
    '198.51.100.7',
    '203.0.113.9',
    '224.0.0.251',
    '239.255.255.250',
    '240.0.0.1',
    '255.255.255.255',
  ])('%s is not public', (ip) => {
    expect(isPublicIPv4(ip)).toBe(false);
  });
});

describe('expandIPv6', () => {
  it.each([
    ['::', [0, 0, 0, 0, 0, 0, 0, 0]],
    ['::1', [0, 0, 0, 0, 0, 0, 0, 1]],
    ['2001:db8::1', [0x2001, 0xdb8, 0, 0, 0, 0, 0, 1]],
    ['fe80::', [0xfe80, 0, 0, 0, 0, 0, 0, 0]],
    ['1:2:3:4:5:6:7:8', [1, 2, 3, 4, 5, 6, 7, 8]],
  ])('%s', (ip, groups) => {
    expect(expandIPv6(ip)).toEqual(groups);
  });

  it.each(['1::2::3', '1:2:3', '1:2:3:4:5:6:7:8:9', '1:2:3:4:5:6:7::8', 'g::1'])(
    'rejects %s',
    (ip) => {
      expect(expandIPv6(ip)).toBeNull();
    },
  );
});

describe('isPublicIPv6', () => {
  it.each([
    '2001:4860:4860::8888',
    '2606:4700:4700::1111',
    '2a00:1450:4001::200e',
    '::ffff:808:808',
  ])('%s is public', (ip) => {
    expect(isPublicIPv6(ip)).toBe(true);
  });

  it.each([
    '::',
    '::1',
    'fe80::1',
    'fc00::1',
    'fd12:3456::1',
    'ff02::1',
    '2001:db8::1',
    '3fff::1',
    '3fff:fff::1',
    '64:ff9b::808:808',
    '::ffff:a00:1', // ::ffff:10.0.0.1
    '::ffff:c0a8:101', // ::ffff:192.168.1.1
    'not-an-ip',
  ])('%s is not public', (ip) => {
    expect(isPublicIPv6(ip)).toBe(false);
  });

  it('treats the rest of 3fff::/16 outside the /20 as public', () => {
    expect(isPublicIPv6('3fff:1000::1')).toBe(true);
  });
});

describe('isPublicAddress', () => {
  it('only filters IP addresses', () => {
    expect(isPublicAddress({ type: 'ipv4', value: '10.0.0.1' })).toBe(false);
    expect(isPublicAddress({ type: 'ipv6', value: '::1' })).toBe(false);
    expect(isPublicAddress({ type: 'ipv4', value: '8.8.8.8' })).toBe(true);
    expect(isPublicAddress({ type: 'domain', value: 'localhost.localdomain' })).toBe(true);
    expect(isPublicAddress({ type: 'md5', value: 'd41d8cd98f00b204e9800998ecf8427e' })).toBe(true);
  });
});

describe('internal hosts and URLs', () => {
  it.each([
    'intranet',
    'siem.corp',
    'wiki.internal',
    'printer.local',
    'router.home.arpa',
    'app.test',
    'localhost',
    'LOCALHOST.',
    '10.1.2.3',
    '[fd00::1]',
  ])('%s is not public', (host) => {
    expect(isPublicHost(host)).toBe(false);
  });

  it.each(['evil.com', 'corp.evil.com', 'internal.example.org', '8.8.8.8', '[2001:4860::8888]'])(
    '%s is public',
    (host) => {
      expect(isPublicHost(host)).toBe(true);
    },
  );

  it('applies to domains and to the host of URLs, including obfuscated IPs', () => {
    expect(isPublicAddress({ type: 'domain', value: 'splunk.corp' })).toBe(false);
    expect(isPublicAddress({ type: 'url', value: 'https://siem.internal/search?q=x' })).toBe(false);
    expect(isPublicAddress({ type: 'url', value: 'http://192.168.1.10:8443/' })).toBe(false);
    // The URL parser normalises 0x7f.1 to 127.0.0.1.
    expect(isPublicAddress({ type: 'url', value: 'http://0x7f.1/admin' })).toBe(false);
    expect(isPublicAddress({ type: 'url', value: 'https://evil.com/login' })).toBe(true);
  });
});

describe('a private address, however it is written, is never sent', () => {
  it.each([
    'http://2130706433/',
    'http://017700000001/',
    'http://127.1/',
    'http://10.0.0.1./',
    'http://[::ffff:10.0.0.5]/x',
    'http://evil.com@10.0.0.1/',
    'http://user:pass@10.0.0.1/',
    'http://%31%30.0.0.1/',
    'hxxp://10[.]0[.]0[.]1/',
    '10.0.0.1/admin',
    'http://169.254.169.254/latest/meta-data/',
    'http://metadata.google.internal/',
    'https://nam02.safelinks.protection.outlook.com/?url=http%3A%2F%2F10.0.0.5%2Fadmin',
    'https://www.google.com/url?q=http://192.168.1.1/',
  ])('%s', (text) => {
    const indicator = parseIndicator(text);
    expect(indicator && isPublicAddress(indicator)).toBe(false);
  });
});
