/**
 * CIRCL hashlookup — https://www.circl.lu/services/hashlookup/
 * Is this a known file? Hashes of published software (NSRL and others). No key,
 * free, CC-BY. A match says the file is known, not that it is safe.
 */
import { LookupError } from '../core/errors';
import { formatBytes } from '../core/format';
import type { Indicator, IndicatorType } from '../core/indicator';
import type { Report } from '../core/result';
import { failForStatus, getJson } from './http';
import { facts, num, obj, str } from './json';
import type { Provider, ProviderContext } from './types';

const NAME = 'CIRCL hashlookup';
const API = 'https://hashlookup.circl.lu';
const SITE = 'https://www.circl.lu/services/hashlookup/';

const SUPPORTED: ReadonlySet<IndicatorType> = new Set(['md5', 'sha1', 'sha256']);

const lookupUrl = (indicator: Indicator) => `${API}/lookup/${indicator.type}/${indicator.value}`;

function size(value: unknown): string | undefined {
  const bytes = num(value) ?? (/^\d+$/.test(str(value)) ? Number(str(value)) : undefined);
  return bytes === undefined ? undefined : formatBytes(bytes);
}

export function toReport(indicator: Indicator, body: unknown): Report {
  const data = obj(body);
  const product = obj(data.ProductCode);
  const trust = num(data['hashlookup:trust']);
  const malicious = str(data.KnownMalicious);
  const parents = num(data['hashlookup:parent-total']);
  const productName = [str(product.ProductName), str(product.ProductVersion)]
    .filter(Boolean)
    .join(' ');
  return {
    // Known is not safe (dual-use tools are published software too): never "clean".
    verdict: malicious ? 'malicious' : 'unknown',
    pill: malicious ? 'Known malicious' : 'Known file',
    headline: trust === undefined ? 'Known' : String(trust),
    caption: trust === undefined ? 'file in CIRCL hashlookup' : 'trust score (50 = no opinion)',
    tags: malicious ? [malicious] : [],
    facts: facts(
      ['File name', str(data.FileName)],
      ['Size', size(data.FileSize)],
      ['Product', productName],
      ['Source', [str(data.source), str(data.db)].filter(Boolean).join(' · ')],
      [
        'Inside',
        parents === undefined ? undefined : `${parents} known package${parents === 1 ? '' : 's'}`,
      ],
    ),
    note: 'Known means published, not safe: check the verdicts too.',
    reportUrl: lookupUrl(indicator),
  };
}

function notFound(indicator: Indicator): Report {
  return {
    verdict: 'unknown',
    pill: 'Not found',
    headline: '—',
    caption: 'not a known published file',
    tags: [],
    facts: [],
    reportUrl: lookupUrl(indicator),
  };
}

async function lookup(indicator: Indicator, ctx: ProviderContext): Promise<Report> {
  if (!SUPPORTED.has(indicator.type)) {
    throw new LookupError('unsupported', `${NAME} only checks file hashes.`);
  }
  const response = await getJson(lookupUrl(indicator), {
    providerName: NAME,
    headers: {},
    fetch: ctx.fetch,
    timeoutMs: ctx.timeoutMs,
  });
  if (response.status === 404) return notFound(indicator);
  if (response.status !== 200) {
    failForStatus(response, NAME, str(obj(response.body).message) || undefined, ctx.now());
  }
  const record = obj(response.body);
  if (!['FileName', 'MD5', 'SHA-1', 'SHA-256'].some((field) => str(record[field]))) {
    throw new LookupError('bad_response', `${NAME} sent a response 4NTL couldn't read.`);
  }
  return toReport(indicator, response.body);
}

export const hashlookup: Provider = {
  id: 'hashlookup',
  name: NAME,
  keyless: true,
  hosts: [`${API}/*`],
  supports: SUPPORTED,
  supportsLabel: 'file hashes',
  apiKeyPattern: /^$/,
  apiKeyUrl: SITE,
  reportUrl: lookupUrl,
  lookup,
  checkKey: () => Promise.resolve('No key needed.'),
};
