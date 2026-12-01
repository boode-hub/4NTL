/**
 * EchoTrail Insights — https://echotrail.io/docs
 * How a Windows process normally behaves, from 300 million+ real executions:
 * who starts it, what it starts, where it lives. A free key (10 a minute, 500 a
 * month) gets a summary with the usual parent; Team keys and up get the full
 * record with the top grandparents, parents and children. Only used when
 * "Look up Windows processes on EchoTrail" is on in the settings.
 */
import { formatNumber } from '../core/format';
import type { Indicator, IndicatorType } from '../core/indicator';
import { LookupError } from '../core/errors';
import type { Report, ReportList, Verdict } from '../core/result';
import { failForStatus, getJson } from './http';
import { facts, num, obj, str } from './json';
import type { KeyCheckContext, Provider, ProviderContext } from './types';

const NAME = 'EchoTrail';
const API = 'https://api.echotrail.io/v1';
const SITE = 'https://echotrail.io/insights';
const SUPPORTED: ReadonlySet<IndicatorType> = new Set(['process']);
/** Rows shown per list (the API sends up to 10): enough to read at a glance. */
const LIST_ROWS = 5;
/** Hashes are long (a line or two each): fewer, so the card stays short. */
const HASH_ROWS = 3;
export const TEAM_KEY_NOTE =
  'Top grandparents, parents and children come with an EchoTrail Team key.';

function reportUrl(indicator: Indicator): string {
  return `${SITE}/${encodeURIComponent(indicator.value)}/`;
}

function processUrl(name: string): string {
  return `${API}/process/${encodeURIComponent(name)}`;
}

function errorDetail(body: unknown): string | undefined {
  return str(obj(obj(body).error).message) || undefined;
}

/**
 * A share as people read it. Never "0%" or "100%" for something that isn't:
 * a 0.04% parent or a 99.96% path is exactly the rare case an analyst hunts for.
 */
export function percent(value: number): string {
  if (value > 0 && value < 0.1) return '<0.1%';
  if (value > 99 && value < 100) return `${Math.floor(value * 10) / 10}%`;
  return `${value >= 10 ? Math.round(value) : Math.round(value * 10) / 10}%`;
}

interface Row {
  readonly name: string;
  readonly count: number | undefined;
  readonly percentage: number | undefined;
}

/** `{ top: [{ name | path, count, percentage }] }` → rows (untrusted: every field checked). */
function rows(value: unknown): Row[] {
  // `{ top: [...] }` as documented; a bare list is read the same way.
  const top = Array.isArray(value) ? value : obj(value).top;
  if (!Array.isArray(top)) return [];
  return top.flatMap((raw) => {
    const row = obj(raw);
    const name = (
      str(row.name) ||
      str(row.path) ||
      str(row.sha256) ||
      str(row.hash) ||
      str(row.sha1) ||
      str(row.md5)
    ).slice(0, 260);
    // Hashes seen only in EchoTrail's lab have no count; their runs are under behavior.
    const count = num(row.count) ?? num(obj(row.behavior).executions);
    return name ? [{ name, count, percentage: num(row.percentage) }] : [];
  });
}

/** One ranked list: the share when EchoTrail gives one, else how often it was seen. */
function list(
  label: string,
  value: unknown,
  wide = false,
  max = LIST_ROWS,
): ReportList | undefined {
  const items = rows(value)
    .slice(0, max)
    .map((row) => ({
      name: row.name,
      detail:
        row.percentage !== undefined
          ? percent(row.percentage)
          : row.count !== undefined
            ? `${formatNumber(row.count)}×`
            : '',
    }));
  if (items.length === 0) return undefined;
  return wide ? { label, items, wide } : { label, items };
}

/** First non-empty text among a row's fields, joined: `pattern`, or `method host path`… */
function text(row: Record<string, unknown>, fields: readonly string[]): string {
  return fields
    .map((field) => {
      const value = row[field];
      return typeof value === 'number' ? String(value) : str(value);
    })
    .filter(Boolean)
    .join(' ');
}

/** `dst:port (proto)`, or whatever part of it EchoTrail has. */
function destination(row: Record<string, unknown>): string {
  const host = str(row.dst) || str(row.ip);
  const port = num(row.port);
  const proto = str(row.proto);
  return host ? `${host}${port !== undefined ? `:${port}` : ''}${proto ? ` (${proto})` : ''}` : '';
}

/** The lab's observation lists, in the order EchoTrail's site shows them. */
const LAB_LISTS: readonly [string, string, (row: Record<string, unknown>) => string][] = [
  ['Command lines', 'command_lines', (row) => text(row, ['pattern']) || text(row, ['example'])],
  ['Network', 'network', destination],
  ['DNS queries', 'dns', (row) => text(row, ['query'])],
  ['HTTP', 'http', (row) => text(row, ['method', 'host', 'path'])],
  ['TLS', 'tls', (row) => text(row, ['sni']) || text(row, ['cert_subject'])],
  ['DLLs loaded', 'dll_loads', (row) => text(row, ['pattern'])],
  ['Driver loads', 'driver_loads', (row) => text(row, ['pattern']) || text(row, ['name'])],
  ['Autoruns', 'autoruns', (row) => text(row, ['kind', 'name', 'location'])],
  ['Registry writes', 'registry_writes', (row) => text(row, ['pattern'])],
  ['File writes', 'file_writes', (row) => text(row, ['pattern'])],
  ['Named pipes', 'pipes', (row) => text(row, ['pattern'])],
  ['WMI', 'wmi', (row) => text(row, ['operation', 'name']) || text(row, ['query'])],
  ['Process access', 'process_access', (row) => text(row, ['target', 'granted_access'])],
  ['Remote threads', 'remote_threads', (row) => text(row, ['target']) || text(row, ['pattern'])],
  ['Raw disk access', 'raw_access', (row) => text(row, ['target']) || text(row, ['pattern'])],
  ['Tampering', 'tampering', (row) => text(row, ['pattern']) || text(row, ['target'])],
  ['PowerShell', 'powershell', (row) => text(row, ['path']) || text(row, ['excerpt'])],
  ['Security events', 'security_events', (row) => text(row, ['event_id', 'channel'])],
];

/** One lab list, top rows by count (`[{ …, count }]`; every field checked). */
function labList(
  label: string,
  value: unknown,
  nameOf: (row: Record<string, unknown>) => string,
): ReportList | undefined {
  if (!Array.isArray(value)) return undefined;
  const items = value.flatMap((raw) => {
    const row = obj(raw);
    const name = nameOf(row).slice(0, 300);
    const count = num(row.count);
    return name ? [{ name, detail: count !== undefined ? `${formatNumber(count)}×` : '' }] : [];
  });
  return items.length > 0 ? { label, items: items.slice(0, LIST_ROWS), wide: true } : undefined;
}

/** Everything else in the full record, folded away under "More details". */
function more(data: Record<string, unknown>): Report['more'] {
  const intel = obj(data.intel);
  const names = (value: unknown) =>
    Array.isArray(value) ? value.map(str).filter(Boolean).slice(0, 10).join(', ') : '';
  const persistence = obj(obj(data.lab).persistence);
  const hashes = rows(data.hashes);
  const lists = [
    hashes.length > HASH_ROWS
      ? list('More hashes', { top: hashes.slice(HASH_ROWS, LIST_ROWS) }, true)
      : undefined,
    ...LAB_LISTS.map(([label, key, nameOf]) => labList(label, data[key], nameOf)),
  ].filter((item): item is ReportList => item !== undefined);
  const extra = facts(
    ['Normal behavior', str(intel.normal_behavior) || undefined],
    ['Suspicious signs', str(intel.suspicious_indicators) || undefined],
    ['Abuse', str(intel.abuse_patterns) || undefined],
    ['Detection', str(intel.detection_guidance) || undefined],
    ['False positives', str(intel.false_positive_notes) || undefined],
    ['MITRE ATT&CK', names(intel.mitre_techniques) || undefined],
    ['Related', names(obj(data.classification).related_processes) || undefined],
    ['Persistence', persistence.present === true ? names(persistence.kinds) || 'Yes' : undefined],
  );
  return extra.length > 0 || lists.length > 0 ? { facts: extra, lists } : undefined;
}

/** Both answer shapes: the free summary and the Team-and-up full record. */
export function toReport(indicator: Indicator, body: unknown): Report {
  const data = obj(body);
  const full = 'process_name' in data || 'parents' in data;
  const classification = obj(data.classification);
  const lab = obj(data.lab);
  const category = str(classification.category) || str(data.category);
  const publisher = str(classification.publisher) || str(data.publisher);
  const lolbin = classification.is_lolbin === true;
  const risk = str(classification.risk_level).toLowerCase();
  const executions = num(obj(data.executions).total);

  // The usual parent: the summary names it, the full record lists it first.
  const common = obj(data.most_common_parent);
  const [firstParent] = rows(data.parents);
  const parentName = str(common.name) || firstParent?.name || '';
  const parentShare = num(common.share_pct) ?? firstParent?.percentage;
  const [typicalPath] = rows(data.paths);

  const verdict: Verdict = risk === 'high' || risk === 'critical' ? 'suspicious' : 'unknown';
  const lists = full
    ? [
        list('Top grandparents', data.grandparents),
        list('Top parents', data.parents),
        list('Top children', data.children),
        list('Top paths', data.paths, true),
        list('Top hashes (SHA-256)', data.hashes, true, HASH_ROWS),
      ].filter((item): item is ReportList => item !== undefined)
    : [];

  const extra = full ? more(data) : undefined;

  return {
    verdict,
    pill: lolbin ? 'LOLBin' : 'Known',
    headline:
      parentShare !== undefined && parentName
        ? percent(parentShare)
        : executions !== undefined
          ? formatNumber(executions)
          : 'Known',
    caption:
      parentShare !== undefined && parentName
        ? `of runs started by ${parentName}`
        : executions !== undefined
          ? 'executions seen'
          : category || 'Windows process',
    tags: [
      category,
      lolbin ? 'LOLBin' : '',
      risk ? `Risk: ${risk}` : '',
      obj(lab.persistence).present === true ? 'Persistence' : '',
      obj(lab.network).present === true ? 'Network activity' : '',
    ].filter((tag) => tag !== ''),
    facts: facts(
      ['Publisher', publisher || undefined],
      ['Expected parent', str(classification.expected_parent) || undefined],
      ['Executions', executions !== undefined ? formatNumber(executions) : undefined],
      [
        'Typical path',
        typicalPath && !full
          ? `${typicalPath.name}${typicalPath.percentage !== undefined ? ` (${percent(typicalPath.percentage)})` : ''}`
          : undefined,
      ],
      ['Signature', str(lab.signature_status) || undefined],
      ['About', str(data.description) || undefined],
    ),
    ...(lists.length > 0 ? { lists } : {}),
    ...(extra ? { more: extra } : {}),
    ...(full ? {} : { note: TEAM_KEY_NOTE }),
    reportUrl: reportUrl(indicator),
  };
}

/** Not in EchoTrail's data yet: an answer, not a failure (EchoTrail queues it for its lab). */
function notSeen(indicator: Indicator, body: unknown): Report {
  const queued = obj(obj(body).error).queued_for_lab === true;
  return {
    verdict: 'unknown',
    pill: 'Not seen',
    headline: 'New',
    caption: 'not in EchoTrail’s data yet',
    tags: [],
    facts: facts(['Status', queued ? 'Queued for EchoTrail’s lab' : undefined]),
    reportUrl: reportUrl(indicator),
  };
}

async function lookup(indicator: Indicator, ctx: ProviderContext): Promise<Report> {
  const response = await getJson(processUrl(indicator.value), {
    providerName: NAME,
    headers: { Authorization: `Bearer ${ctx.apiKey}` },
    fetch: ctx.fetch,
    timeoutMs: ctx.timeoutMs,
  });
  if (response.status === 404) return notSeen(indicator, response.body);
  // 403 is EchoTrail's plan gate, not a bad key.
  if (response.status === 403) {
    throw new LookupError(
      'bad_request',
      errorDetail(response.body) ?? `Your ${NAME} plan doesn't include this lookup.`,
    );
  }
  if (response.status !== 200) {
    failForStatus(response, NAME, errorDetail(response.body), ctx.now());
  }
  return toReport(indicator, response.body);
}

async function checkKey(ctx: KeyCheckContext): Promise<string> {
  // A real lookup: it counts as one of the month's requests.
  const response = await getJson(processUrl('svchost.exe'), {
    providerName: NAME,
    headers: { Authorization: `Bearer ${ctx.apiKey}` },
    fetch: ctx.fetch,
    timeoutMs: ctx.timeoutMs,
  });
  if (response.status !== 200 && response.status !== 404) {
    failForStatus(response, NAME, errorDetail(response.body), ctx.now());
  }
  return 'process_name' in obj(response.body)
    ? 'Key is valid · full records with grandparents, parents and children.'
    : 'Key is valid · free plan: summaries and the usual parent, 500 lookups a month.';
}

export const echotrail: Provider = {
  id: 'echotrail',
  name: NAME,
  hosts: ['https://api.echotrail.io/*'],
  supports: SUPPORTED,
  supportsLabel: 'Windows process names',
  apiKeyPattern: /^et_live_[A-Za-z0-9_-]{8,}$/,
  apiKeyUrl: 'https://echotrail.io/developers/',
  reportUrl,
  lookup,
  checkKey,
};
