/**
 * urlscan.io API v1 — https://urlscan.io/docs/api/
 * On demand only (a button in the card): first a search of past scans, which
 * sends nothing new and never visits the site; "Scan now" submits an unlisted
 * scan and waits for it. Each answer carries a picture of the page.
 */
import { base64 } from '../background/screenshot';
import { LookupError } from '../core/errors';
import { formatAgo, formatCountry } from '../core/format';
import type { Indicator, IndicatorType } from '../core/indicator';
import type { Report, Verdict } from '../core/result';
import { failForStatus, getJson, type JsonResponse } from './http';
import { facts, num, obj, str } from './json';
import type { KeyCheckContext, Provider, ProviderContext } from './types';

const NAME = 'urlscan.io';
const SITE = 'https://urlscan.io';
const API = `${SITE}/api/v1`;

const SUPPORTED: ReadonlySet<IndicatorType> = new Set(['domain', 'url']);

/** A scan takes ~10–30 s: first look after 10 s, then every 3 s, for up to ~70 s. */
export const POLL = { firstMs: 10_000, everyMs: 3_000, tries: 20 } as const;
/** The picture in the card: wide enough to read, small enough to cache. */
// Full size (urlscan.io shoots 1280 px wide), so the picture stays sharp when zoomed in.
// ponytail: ~200-400 KB per picture in the 10 MB session cache; shrink if it fills.
const MAX_WIDTH = 1600;

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

function reportUrl(indicator: Indicator): string {
  return `${SITE}/search/#${encodeURIComponent(quoted(indicator))}`;
}

/** Inside quotes, Elasticsearch only needs `"` and `\` escaped. */
function quoted(indicator: Indicator): string {
  return `"${indicator.value.replace(/["\\]/g, '\\$&')}"`;
}

/** Past scans of exactly this address (or of this domain's pages), newest first. */
export function searchQuery(indicator: Indicator): string {
  const value = quoted(indicator);
  return indicator.type === 'domain'
    ? `page.domain:${value} OR task.domain:${value}`
    : `task.url:${value} OR page.url:${value}`;
}

function detail(body: unknown): string | undefined {
  const b = obj(body);
  return str(b.description) || str(b.message) || undefined;
}

function headers(ctx: KeyCheckContext): Record<string, string> {
  return { 'API-Key': ctx.apiKey };
}

function request(url: string, ctx: ProviderContext, json?: unknown): Promise<JsonResponse> {
  return getJson(url, {
    providerName: NAME,
    headers: headers(ctx),
    fetch: ctx.fetch,
    timeoutMs: ctx.timeoutMs,
    ...(json === undefined ? {} : { json }),
  });
}

export function verdictFor(overall: Record<string, unknown>): Verdict {
  if (overall.malicious === true) return 'malicious';
  if ((num(overall.score) ?? 0) > 0) return 'suspicious';
  return 'unknown';
}

/** A scan's result (GET /result/{uuid}/) as a Report; the picture is added after. */
export function toReport(body: unknown, nowMs: number): Report {
  const b = obj(body);
  const task = obj(b.task);
  const page = obj(b.page);
  const overall = obj(obj(b.verdicts).overall);
  const uuid = str(task.uuid);
  if (!uuid) throw new LookupError('bad_response', `${NAME} sent a response 4NTL couldn't read.`);
  const verdict = verdictFor(overall);
  const time = Date.parse(str(task.time));
  const names = (value: unknown) =>
    Array.isArray(value)
      ? value
          .map((item) => (typeof item === 'string' ? item.trim() : str(obj(item).name)))
          .filter(Boolean)
      : [];
  const brands = names(overall.brands);
  const country = str(page.country);
  return {
    verdict,
    ...(verdict === 'unknown' ? { pill: 'Not flagged' } : {}),
    headline:
      verdict === 'malicious'
        ? 'Malicious'
        : verdict === 'suspicious'
          ? 'Suspicious'
          : 'No verdict',
    caption: Number.isFinite(time) ? `scanned ${formatAgo(time, nowMs)}` : 'scanned',
    tags: [...brands.map((brand) => `Targets ${brand}`), ...names(overall.categories)].slice(0, 6),
    facts: facts(
      ['Page title', str(page.title) || undefined],
      ['Final URL', str(page.url) || undefined],
      ['IP', str(page.ip) || undefined],
      ['Country', country ? formatCountry(country) : undefined],
      ['Network', [str(page.asn), str(page.asnname)].filter(Boolean).join(' · ') || undefined],
      ['Server', str(page.server) || undefined],
      ['Status', str(page.status) || String(num(page.status) ?? '') || undefined],
    ),
    action: 'Scan again',
    reportUrl: `${SITE}/result/${uuid}/`,
  };
}

/** No past scan: say so, and offer the explicit scan. */
function notScanned(indicator: Indicator): Report {
  return {
    verdict: 'unknown',
    pill: 'Not scanned',
    headline: 'No scans yet',
    caption: '',
    tags: [],
    facts: [],
    note: 'Scan now sends this address to urlscan.io, which visits it (unlisted: not in the public feed).',
    action: 'Scan now',
    reportUrl: reportUrl(indicator),
  };
}

/** The page's screenshot as a sharp JPEG. Best effort: no picture is not an error. */
async function thumbnail(uuid: string, ctx: ProviderContext): Promise<Report['image']> {
  const url = `${SITE}/screenshots/${uuid}.png`;
  try {
    const response = await ctx.fetch(url, {
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(ctx.timeoutMs),
    });
    if (!response.ok) return undefined;
    const bitmap = await createImageBitmap(await response.blob());
    try {
      const scale = Math.min(1, MAX_WIDTH / bitmap.width);
      const canvas = new OffscreenCanvas(
        Math.round(bitmap.width * scale),
        Math.round(bitmap.height * scale),
      );
      const context = canvas.getContext('2d');
      if (!context) return undefined;
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const jpeg = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
      const src = `data:image/jpeg;base64,${base64(new Uint8Array(await jpeg.arrayBuffer()))}`;
      return { src, url, alt: 'Screenshot of the page, taken by urlscan.io' };
    } finally {
      bitmap.close();
    }
  } catch {
    return undefined;
  }
}

async function result(uuid: string, ctx: ProviderContext): Promise<JsonResponse> {
  return request(`${API}/result/${encodeURIComponent(uuid)}/`, ctx);
}

async function withPicture(body: unknown, ctx: ProviderContext): Promise<Report> {
  const report = toReport(body, ctx.now());
  const image = await thumbnail(str(obj(obj(body).task).uuid), ctx);
  return image ? { ...report, image } : report;
}

async function search(indicator: Indicator, ctx: ProviderContext): Promise<Report> {
  const q = encodeURIComponent(searchQuery(indicator));
  const found = await request(`${API}/search/?q=${q}&size=1`, ctx);
  if (found.status !== 200) failForStatus(found, NAME, detail(found.body), ctx.now());
  const [latest] = Array.isArray(obj(found.body).results)
    ? (obj(found.body).results as unknown[])
    : [];
  const uuid = str(obj(obj(latest).task).uuid) || str(obj(latest)._id);
  if (!uuid) return notScanned(indicator);
  const scan = await result(uuid, ctx);
  if (scan.status !== 200) failForStatus(scan, NAME, detail(scan.body), ctx.now());
  return withPicture(scan.body, ctx);
}

async function scan(indicator: Indicator, ctx: ProviderContext): Promise<Report> {
  const submitted = await request(`${API}/scan/`, ctx, {
    url: indicator.value,
    visibility: 'unlisted',
  });
  if (submitted.status !== 200) failForStatus(submitted, NAME, detail(submitted.body), ctx.now());
  const uuid = str(obj(submitted.body).uuid);
  if (!uuid) throw new LookupError('bad_response', `${NAME} sent a response 4NTL couldn't read.`);
  const wait = ctx.wait ?? sleep;
  await wait(POLL.firstMs);
  for (let attempt = 0; attempt < POLL.tries; attempt++) {
    const answer = await result(uuid, ctx);
    if (answer.status === 200) return withPicture(answer.body, ctx);
    // 404: not finished yet.
    if (answer.status !== 404) failForStatus(answer, NAME, detail(answer.body), ctx.now());
    await wait(POLL.everyMs);
  }
  throw new LookupError(
    'timeout',
    `${NAME} is still scanning. Open it in a minute: ${SITE}/result/${uuid}/`,
  );
}

async function lookup(indicator: Indicator, ctx: ProviderContext): Promise<Report> {
  return ctx.scan ? scan(indicator, ctx) : search(indicator, ctx);
}

async function checkKey(ctx: KeyCheckContext): Promise<string> {
  const response = await getJson(`${SITE}/user/quotas/`, {
    providerName: NAME,
    headers: headers(ctx),
    fetch: ctx.fetch,
    timeoutMs: ctx.timeoutMs,
  });
  if (response.status !== 200) failForStatus(response, NAME, detail(response.body), ctx.now());
  // 4NTL's scans are unlisted; searches have their own allowance.
  const limits = obj(obj(response.body).limits);
  const left = num(obj(obj(limits.unlisted).day).remaining);
  return left === undefined ? 'Key is valid.' : `Key is valid · ${left} scans left today.`;
}

export const urlscan: Provider = {
  id: 'urlscan',
  name: NAME,
  onDemand: true,
  hosts: [`${SITE}/*`],
  supports: SUPPORTED,
  supportsLabel: 'domains and URLs',
  apiKeyPattern: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  apiKeyUrl: `${SITE}/user/profile/`,
  reportUrl,
  lookup,
  checkKey,
};
