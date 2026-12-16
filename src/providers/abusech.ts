/**
 * abuse.ch, one free key for two services:
 * - MalwareBazaar (https://bazaar.abuse.ch/api/): malware samples by hash.
 * - ThreatFox (https://threatfox.abuse.ch/api/): IOCs (C2 addresses, payload
 *   URLs, hashes) tied to a malware family. IOCs expire after 6 months.
 * A hash asks both at once; an IP, domain or URL asks ThreatFox.
 */
import { LookupError } from '../core/errors';
import { formatAgo, formatBytes } from '../core/format';
import type { Indicator, IndicatorType } from '../core/indicator';
import type { Report, ReportLink, ReportList, Verdict } from '../core/result';
import { failForStatus, getJson, type JsonResponse } from './http';
import { facts, num, obj, str } from './json';
import type { KeyCheckContext, Provider, ProviderContext } from './types';

const NAME = 'abuse.ch';
export const BAZAAR_API = 'https://mb-api.abuse.ch/api/v1/';
export const THREATFOX_API = 'https://threatfox-api.abuse.ch/api/v1/';
const BAZAAR = 'https://bazaar.abuse.ch';
const THREATFOX = 'https://threatfox.abuse.ch';

/** ThreatFox confidence (0–100) at or above which an IOC counts as malicious. */
export const MALICIOUS_CONFIDENCE = 75;
/** Most IOCs listed in the card. */
const MAX_IOCS = 5;

const HASHES: ReadonlySet<IndicatorType> = new Set(['md5', 'sha1', 'sha256']);
const SUPPORTED: ReadonlySet<IndicatorType> = new Set([...HASHES, 'ipv4', 'ipv6', 'domain', 'url']);

function reportUrl(indicator: Indicator): string {
  if (HASHES.has(indicator.type)) {
    return `${BAZAAR}/browse.php?search=${indicator.type}%3A${indicator.value}`;
  }
  return `${THREATFOX}/browse.php?search=ioc%3A${encodeURIComponent(indicator.value)}`;
}

/** abuse.ch dates: "2024-03-01 10:12:00" or "2024-03-01 10:12:00 UTC", always UTC. */
export function parseDate(value: string): number {
  const iso = value.replace(/ UTC$/, '').replace(' ', 'T');
  return /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(iso) ? Date.parse(`${iso}Z`) : NaN;
}

function ago(value: unknown, nowMs: number): string | undefined {
  const at = parseDate(str(value));
  return Number.isNaN(at) ? undefined : formatAgo(at, nowMs);
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.map(str).filter(Boolean) : [];
}

/** The service's own status word ("ok", "hash_not_found", "no_result", …). */
function status(body: unknown): string {
  return str(obj(body).query_status);
}

/** abuse.ch answers HTTP 200 even for errors; the status word says what went wrong. */
function failForQuery(body: unknown, service: string): never {
  const word = status(body);
  if (word === 'unknown_auth_key' || word === 'no_api_key' || word === 'user_blacklisted') {
    throw new LookupError('auth', `${service} rejected the API key (${word}).`);
  }
  throw new LookupError(
    word ? 'bad_request' : 'bad_response',
    word
      ? `${service} couldn't process this request (${word}).`
      : `${service} sent a response 4NTL couldn't read.`,
  );
}

function checkStatus(response: JsonResponse, service: string, nowMs: number): void {
  if (response.status !== 200) {
    failForStatus(response, service, str(obj(response.body).error) || undefined, nowMs);
  }
}

/** One IOC from ThreatFox, read defensively. */
export interface Ioc {
  readonly id: string;
  readonly ioc: string;
  readonly iocType: string;
  readonly threat: string;
  readonly malware: string;
  readonly confidence: number;
  readonly firstSeen: string;
  readonly lastSeen: string;
  readonly reporter: string;
  readonly tags: readonly string[];
}

function toIoc(raw: unknown): Ioc {
  const data = obj(raw);
  return {
    id: str(data.id) || String(num(data.id) ?? ''),
    ioc: str(data.ioc),
    iocType: str(data.ioc_type),
    threat: str(data.threat_type_desc) || str(data.threat_type),
    malware: str(data.malware_printable) || str(data.malware),
    confidence: num(data.confidence_level) ?? 0,
    firstSeen: str(data.first_seen),
    lastSeen: str(data.last_seen),
    reporter: str(data.reporter),
    tags: strings(data.tags),
  };
}

function readIocs(body: unknown): Ioc[] {
  const word = status(body);
  if (word === 'no_result' || word === 'hash_not_found' || word === 'ioc_not_found') return [];
  if (word !== 'ok') failForQuery(body, 'ThreatFox');
  const data = obj(body).data;
  return Array.isArray(data) ? data.map(toIoc).filter((ioc) => ioc.ioc !== '') : [];
}

/**
 * ThreatFox's search is a substring match, and IPs are stored with their port
 * ("1.2.3.4:443"), so keep only IOCs that are this indicator.
 */
export function matches(indicator: Indicator, ioc: Ioc): boolean {
  const value = indicator.value.toLowerCase();
  const found = ioc.ioc.toLowerCase();
  switch (indicator.type) {
    case 'ipv4':
      return found === value || found.startsWith(`${value}:`);
    case 'ipv6':
      return found === value || found === `[${value}]` || found.startsWith(`[${value}]:`);
    case 'domain':
      return found === value || hostOf(found) === value;
    case 'url':
      return found === value || found.replace(/\/$/, '') === value.replace(/\/$/, '');
    default:
      return found === value;
  }
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

function iocVerdict(iocs: readonly Ioc[]): Verdict {
  return iocs.some((ioc) => ioc.confidence >= MALICIOUS_CONFIDENCE) ? 'malicious' : 'suspicious';
}

function iocList(label: string, iocs: readonly Ioc[]): ReportList {
  return {
    label,
    wide: true,
    items: iocs.slice(0, MAX_IOCS).map((ioc) => ({
      name: ioc.ioc,
      detail: [ioc.malware, ioc.threat].filter(Boolean).join(' · '),
    })),
  };
}

function iocLink(ioc: Ioc | undefined): ReportLink[] {
  return ioc?.id && /^\d+$/.test(ioc.id)
    ? [{ label: 'ThreatFox', url: `${THREATFOX}/ioc/${ioc.id}/` }]
    : [];
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

/** A hash: the MalwareBazaar sample (if any) and the IOCs ThreatFox ties to it. */
export function hashReport(
  indicator: Indicator,
  sampleBody: unknown,
  iocs: readonly Ioc[],
  nowMs: number,
): Report {
  const word = status(sampleBody);
  if (word !== 'ok' && word !== 'hash_not_found') failForQuery(sampleBody, 'MalwareBazaar');
  const [first] = Array.isArray(obj(sampleBody).data) ? (obj(sampleBody).data as unknown[]) : [];
  // "ok" with no sample in it is as good as not found.
  const sample = word === 'ok' && first !== undefined ? obj(first) : undefined;
  const sha256 = sample ? str(sample.sha256_hash) : '';
  const links: ReportLink[] = [
    ...(/^[0-9a-f]{64}$/i.test(sha256)
      ? [{ label: 'MalwareBazaar', url: `${BAZAAR}/sample/${sha256.toLowerCase()}/` }]
      : []),
    ...iocLink(iocs[0]),
  ];
  const iocsList = iocs.length > 0 ? [iocList('Related IOCs (ThreatFox)', iocs)] : [];

  if (sample) {
    const family = str(sample.signature);
    const size = num(sample.file_size);
    return {
      verdict: 'malicious',
      pill: 'Malware',
      headline: family || 'Malware sample',
      caption: 'in MalwareBazaar',
      tags: unique([...strings(sample.tags), ...iocs.flatMap((ioc) => ioc.tags)]).slice(0, 6),
      facts: facts(
        ['File name', str(sample.file_name)],
        [
          'File type',
          [str(sample.file_type), size === undefined ? '' : formatBytes(size)]
            .filter(Boolean)
            .join(' · '),
        ],
        ['First seen', ago(sample.first_seen, nowMs)],
        ['Last seen', ago(sample.last_seen, nowMs)],
        ['Delivery', str(sample.delivery_method).replace(/_/g, ' ')],
        ['Reporter', str(sample.reporter)],
      ),
      ...(iocsList.length > 0 ? { lists: iocsList } : {}),
      ...(links.length > 0 ? { links } : {}),
      reportUrl: reportUrl(indicator),
    };
  }
  if (iocs.length > 0) {
    // The IOCs are the C2 servers and links tied to the file, not the file itself.
    const families = unique(iocs.map((ioc) => ioc.malware));
    return {
      verdict: iocVerdict(iocs),
      pill: 'Malware',
      headline: families[0] ?? 'Listed',
      caption: `tied to ${iocs.length} IOC${iocs.length === 1 ? '' : 's'} in ThreatFox`,
      tags: unique(iocs.flatMap((ioc) => ioc.tags)).slice(0, 6),
      facts: facts(['Families', families.length > 1 ? families.slice(0, 4).join(', ') : undefined]),
      lists: iocsList,
      ...(links.length > 0 ? { links } : {}),
      reportUrl: reportUrl(indicator),
    };
  }
  return notFound(indicator, 'not in MalwareBazaar or ThreatFox');
}

/** An IP, domain or URL (or a hash only ThreatFox knows): the IOCs that are it. */
export function iocReport(
  indicator: Indicator,
  iocs: readonly Ioc[],
  nowMs: number,
  label = 'Other IOCs (ThreatFox)',
): Report {
  const [top] = [...iocs].sort((a, b) => b.confidence - a.confidence);
  if (!top) return notFound(indicator, 'not in ThreatFox (last 6 months)');
  const families = unique(iocs.map((ioc) => ioc.malware));
  const rest = iocs.filter((ioc) => ioc !== top);
  return {
    verdict: iocVerdict(iocs),
    pill: 'IOC',
    headline: top.malware || 'Listed',
    caption: top.threat ? `${top.threat.toLowerCase()} in ThreatFox` : 'in ThreatFox',
    tags: unique(iocs.flatMap((ioc) => ioc.tags)).slice(0, 6),
    facts: facts(
      ['Confidence', `${top.confidence}%`],
      ['Listed as', top.ioc === indicator.value ? undefined : top.ioc],
      ['First seen', ago(top.firstSeen, nowMs)],
      ['Last seen', ago(top.lastSeen, nowMs)],
      ['Reporter', top.reporter],
      ['Families', families.length > 1 ? families.slice(0, 4).join(', ') : undefined],
    ),
    ...(rest.length > 0 ? { lists: [iocList(label, rest)] } : {}),
    ...(iocLink(top).length > 0 ? { links: iocLink(top) } : {}),
    reportUrl: reportUrl(indicator),
  };
}

function notFound(indicator: Indicator, caption: string): Report {
  return {
    verdict: 'unknown',
    pill: 'Not found',
    headline: '—',
    caption,
    tags: [],
    facts: [],
    reportUrl: reportUrl(indicator),
  };
}

type Ctx = Pick<ProviderContext, 'apiKey' | 'fetch' | 'timeoutMs' | 'now'>;

function request(ctx: Ctx, service: string) {
  return {
    providerName: service,
    headers: { 'Auth-Key': ctx.apiKey },
    fetch: ctx.fetch,
    timeoutMs: ctx.timeoutMs,
  };
}

async function bazaar(hash: string, ctx: Ctx): Promise<unknown> {
  const response = await getJson(BAZAAR_API, {
    ...request(ctx, 'MalwareBazaar'),
    form: { query: 'get_info', hash },
  });
  checkStatus(response, 'MalwareBazaar', ctx.now());
  return response.body;
}

async function threatfox(query: object, ctx: Ctx): Promise<Ioc[]> {
  const response = await getJson(THREATFOX_API, { ...request(ctx, 'ThreatFox'), json: query });
  checkStatus(response, 'ThreatFox', ctx.now());
  return readIocs(response.body);
}

async function lookup(indicator: Indicator, ctx: ProviderContext): Promise<Report> {
  if (!SUPPORTED.has(indicator.type)) {
    throw new LookupError('unsupported', `${NAME} only checks hashes, IPs, domains and URLs.`);
  }
  if (HASHES.has(indicator.type)) {
    // ThreatFox searches MD5 and SHA-256 only. If it fails, MalwareBazaar's answer
    // still shows (with a note); if MalwareBazaar fails, the lookup fails.
    const [sample, iocs] = await Promise.allSettled([
      bazaar(indicator.value, ctx),
      indicator.type === 'sha1'
        ? Promise.resolve([])
        : threatfox({ query: 'search_hash', hash: indicator.value }, ctx),
    ]);
    if (sample.status === 'rejected') throw sample.reason;
    const report = hashReport(
      indicator,
      sample.value,
      iocs.status === 'fulfilled' ? iocs.value : [],
      ctx.now(),
    );
    return iocs.status === 'fulfilled'
      ? report
      : {
          ...report,
          note: 'ThreatFox didn’t answer, so its IOCs are missing. Retry to ask again.',
        };
  }
  const iocs = await threatfox(
    { query: 'search_ioc', search_term: indicator.value, exact_match: false },
    ctx,
  );
  return iocReport(
    indicator,
    iocs.filter((ioc) => matches(indicator, ioc)),
    ctx.now(),
  );
}

async function checkKey(ctx: KeyCheckContext): Promise<string> {
  // A hash nobody has: costs nothing, and a bad key is refused.
  const body = await bazaar('0'.repeat(64), ctx);
  const word = status(body);
  if (word !== 'ok' && word !== 'hash_not_found') failForQuery(body, 'MalwareBazaar');
  return 'Key is valid · works for MalwareBazaar and ThreatFox.';
}

export const abusech: Provider = {
  id: 'abusech',
  name: NAME,
  hosts: ['https://mb-api.abuse.ch/*', 'https://threatfox-api.abuse.ch/*'],
  supports: SUPPORTED,
  supportsLabel: 'hashes, IPs, domains and URLs',
  apiKeyPattern: /^[A-Za-z0-9]{24,128}$/,
  apiKeyUrl: 'https://auth.abuse.ch/',
  reportUrl,
  lookup,
  checkKey,
};
