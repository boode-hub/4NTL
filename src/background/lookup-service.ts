/**
 * The one place lookups happen: validation, API-key resolution, caching and
 * de-duplication of concurrent identical requests. Every dependency is
 * injected so the whole policy is unit-testable without a browser.
 */
import type { CacheHit } from '../core/cache';
import { LookupError, toFailure } from '../core/errors';
import { indicatorKey, type Indicator } from '../core/indicator';
import { isPublicAddress } from '../core/ip';
import { isSwitchable, type ProviderId } from '../core/provider-ids';
import type { LookupFailure, LookupOutcome, Report } from '../core/result';
import type { Settings } from '../core/settings';
import { PROVIDERS } from '../providers/registry';
import { isProcessProvider } from '../providers/registry';
import type { FetchLike, LibraryReader, Provider } from '../providers/types';

export interface ReportCache {
  get(key: string): Promise<CacheHit<Report> | undefined>;
  set(key: string, value: Report, ttlMs: number): Promise<void>;
}

export interface LookupServiceDeps {
  readonly cache: ReportCache;
  readonly loadSettings: () => Promise<Settings>;
  readonly fetch: FetchLike;
  readonly providers?: Readonly<Record<ProviderId, Provider>>;
  readonly now?: () => number;
  readonly timeoutMs?: number;
  readonly library?: LibraryReader | undefined;
  /** Whether the browser lets 4NTL contact these sites (optional host permissions). */
  readonly hasAccess?: ((origins: readonly string[]) => Promise<boolean>) | undefined;
}

export const DEFAULT_TIMEOUT_MS = 15_000;

/** Failures that don't involve the provider's servers; linking to its site wouldn't help. */
const LOCAL_FAILURES = new Set<LookupFailure['code']>([
  'unsupported',
  'private_address',
  'invalid_indicator',
]);

export interface LookupOptions {
  /** Skip the cache (an explicit "Retry"). */
  readonly force?: boolean;
  /** "Scan now" (urlscan.io): a new scan; its result replaces the cached one. */
  readonly scan?: boolean;
}

/**
 * A settled outcome is shared with identical requests for this long. The card
 * asks for the lookups the service worker already started on click; if one of
 * those failed (rate limit, bad key…) it must get that failure, not trigger a
 * second request that burns more quota.
 */
export const SHARE_WINDOW_MS = 5_000;

interface SharedLookup {
  readonly promise: Promise<LookupOutcome>;
  settledAt?: number;
}

export class LookupService {
  readonly #deps: Required<LookupServiceDeps>;
  readonly #shared = new Map<string, SharedLookup>();

  constructor(deps: LookupServiceDeps) {
    this.#deps = {
      providers: PROVIDERS,
      now: Date.now,
      timeoutMs: DEFAULT_TIMEOUT_MS,
      library: undefined,
      hasAccess: undefined,
      ...deps,
    };
  }

  /**
   * Never rejects: every failure is reported as `{ ok: false }`. Identical
   * requests share one in-flight call; `force` (Retry) only skips outcomes that
   * have already settled.
   */
  lookup(
    providerId: ProviderId,
    indicator: Indicator,
    options: LookupOptions = {},
  ): Promise<LookupOutcome> {
    const key = `${providerId}|${indicatorKey(indicator)}`;
    const scan = options.scan ?? false;
    const force = scan || (options.force ?? false);
    const now = this.#deps.now();
    this.#forgetSettled(now);

    // A scan never joins a search in flight (or the other way round).
    const shareKey = scan ? `${key}|scan` : key;
    // After a scan, the next look reads its (cached) result, not an older search.
    if (scan) this.#shared.delete(key);
    const shared = this.#shared.get(shareKey);
    if (shared && (shared.settledAt === undefined || !force)) return shared.promise;

    const entry: SharedLookup = {
      promise: this.#run(this.#deps.providers[providerId], indicator, key, force, scan),
    };
    void entry.promise.then(() => {
      entry.settledAt = this.#deps.now();
    });
    this.#shared.set(shareKey, entry);
    return entry.promise;
  }

  #forgetSettled(now: number): void {
    for (const [key, entry] of this.#shared) {
      if (entry.settledAt !== undefined && now - entry.settledAt >= SHARE_WINDOW_MS) {
        this.#shared.delete(key);
      }
    }
  }

  async #run(
    provider: Provider,
    indicator: Indicator,
    key: string,
    force: boolean,
    scan = false,
  ): Promise<LookupOutcome> {
    const { cache, loadSettings, fetch, now, timeoutMs, library } = this.#deps;
    try {
      if (!provider.supports.has(indicator.type)) {
        throw new LookupError(
          'unsupported',
          `${provider.name} only checks ${provider.supportsLabel}.`,
        );
      }
      if (!isPublicAddress(indicator)) {
        throw new LookupError(
          'private_address',
          'Private or internal address — never sent to third-party services.',
        );
      }
      const settings = await loadSettings();
      if (isProcessProvider(provider) && !settings.processes) {
        throw new LookupError(
          'unsupported',
          'Windows processes are turned off in 4NTL’s settings.',
        );
      }
      if (isSwitchable(provider.id) && !settings.enabled[provider.id]) {
        throw new LookupError('unsupported', `${provider.name} is turned off in 4NTL’s settings.`);
      }
      const apiKey = provider.keyless ? '' : settings.apiKeys[provider.id];
      // Not allowed to contact the provider's site: say so, rather than fail as if offline.
      const { hasAccess } = this.#deps;
      if (provider.hosts && hasAccess && !(await hasAccess(provider.hosts))) {
        throw new LookupError(
          'no_permission',
          isProcessProvider(provider)
            ? `4NTL isn’t allowed to contact ${provider.name}. Open the settings and press Allow under Windows processes.`
            : `4NTL isn’t allowed to contact ${provider.name}. Open the settings and press Allow next to it.`,
        );
      }
      if (!provider.keyless && !apiKey) {
        throw new LookupError('no_api_key', `Add your ${provider.name} API key to look this up.`);
      }

      if (!force) {
        const hit = await cache.get(key);
        if (hit) return { ok: true, report: hit.value, fetchedAt: hit.storedAt, cached: true };
      }

      const report = await provider.lookup(indicator, {
        apiKey,
        settings,
        fetch,
        now,
        timeoutMs,
        library,
        scan,
      });
      const fetchedAt = now();
      // A cache failure (e.g. quota) must never cost the user a result they already paid for.
      await cache.set(key, report, settings.cacheTtlMinutes * 60_000).catch((error: unknown) => {
        console.warn('[4NTL] could not cache result', error);
      });
      return { ok: true, report, fetchedAt, cached: false };
    } catch (error) {
      const failure = toFailure(error);
      return LOCAL_FAILURES.has(failure.code)
        ? { ok: false, error: failure }
        : { ok: false, error: { ...failure, reportUrl: provider.reportUrl(indicator) } };
    }
  }
}
