import type { Indicator, IndicatorType } from '../core/indicator';
import type { ProviderId } from '../core/provider-ids';
import type { Report } from '../core/result';
import type { Settings } from '../core/settings';
import type { LibraryMatch } from './library-data';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Everything a provider may use; injected so providers stay pure and testable. */
export interface ProviderContext {
  readonly apiKey: string;
  readonly settings: Settings;
  readonly fetch: FetchLike;
  readonly timeoutMs: number;
  readonly now: () => number;
  /** The local process library on this computer (only the "Local library" provider uses it). */
  readonly library?: LibraryReader | undefined;
  /** The user pressed "Scan now": ask for a new scan instead of reading past ones (urlscan.io). */
  readonly scan?: boolean;
  /** Pause between polls; injected so tests don't wait. */
  readonly wait?: (ms: number) => Promise<void>;
}

export interface LibraryReader {
  find(name: string): Promise<LibraryMatch>;
}

export type KeyCheckContext = Omit<ProviderContext, 'settings'>;

/**
 * A threat-intelligence source. Implementations translate one service's API
 * into the provider-agnostic Report model; they never touch the DOM, storage
 * or caching. To add a source, see docs/ADDING_A_PROVIDER.md.
 */
export interface Provider {
  readonly id: ProviderId;
  readonly name: string;
  /** Needs no API key (the local library). */
  readonly keyless?: boolean;
  /**
   * Looked up only when the user asks, from a button in the card (urlscan.io: slow,
   * and a new scan visits the site). Never part of "Look up" or the menu.
   */
  readonly onDemand?: boolean;
  /**
   * Sites the user grants when switching it on (optional host permissions). The
   * browser blocks requests to them otherwise, so 4NTL checks first instead of
   * failing as if offline.
   */
  readonly hosts?: readonly string[];
  readonly supports: ReadonlySet<IndicatorType>;
  /** Plain-language scope, shown when an unsupported indicator is selected. */
  readonly supportsLabel: string;
  /** Shape of a well-formed key; only used to warn about paste mistakes. */
  readonly apiKeyPattern: RegExp;
  /** Where users create/find their key. */
  readonly apiKeyUrl: string;
  reportUrl(indicator: Indicator): string;
  /** Resolves to a Report or rejects with a LookupError. */
  lookup(indicator: Indicator, ctx: ProviderContext): Promise<Report>;
  /** Verifies a key; resolves to a short status line or rejects with a LookupError. */
  checkKey(ctx: KeyCheckContext): Promise<string>;
}
