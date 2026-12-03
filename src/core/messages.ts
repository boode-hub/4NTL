/**
 * The message protocol between the service worker and the UI surfaces
 * (in-page card, fallback result window). Every incoming message is validated
 * with the guards below before it is acted on.
 */
import { isIndicatorType, MAX_SELECTION_LENGTH, type Indicator } from './indicator';
import { isProviderId, type ProviderId } from './provider-ids';
import type { LookupOutcome } from './result';
import type { Access } from './license';
import type { Appearance } from './settings';

export interface ProviderInfo {
  readonly id: ProviderId;
  readonly name: string;
  /** Only looked up when the user presses its button in the card. */
  readonly onDemand?: boolean;
}

export interface Choice {
  readonly indicator: Indicator;
  readonly providers: readonly ProviderInfo[];
}

/** What the result card should display. */
export type CardView =
  | {
      readonly kind: 'lookup';
      readonly indicator: Indicator;
      readonly providers: readonly ProviderInfo[];
      /** Store edition: "Free until …" / "3 days left …", with an Unlock button. */
      readonly banner?: string;
    }
  | {
      readonly kind: 'choose';
      readonly choices: readonly Choice[];
      readonly truncated: boolean;
      readonly banner?: string;
    }
  | { readonly kind: 'notice'; readonly title: string; readonly text: string }
  /** "Type an IP or domain…": a box to type what to look up (`value`: start with this, selected). */
  | {
      readonly kind: 'ask';
      readonly value?: string;
      /** Windows processes are on: process and service names are accepted too. */
      readonly processes?: boolean;
    }
  /** Store edition after the free days: the unlock offer instead of results. */
  | { readonly kind: 'locked'; readonly text: string };

/** The card is wider for EchoTrail's ancestry lists, and only then. */
export const WIDE_CARD_PX = 460;

export function isWideView(view: CardView): boolean {
  return view.kind === 'lookup' && view.providers.some((provider) => provider.id === 'echotrail');
}

export const VIEW_KINDS: readonly CardView['kind'][] = [
  'lookup',
  'choose',
  'notice',
  'locked',
  'ask',
];

/** Catching where a JavaScript-only button goes: how long to wait for the click. */
export const CAPTURE_MS = 20_000;
/** Event the page-world window.open hook dispatches with the URL it caught. */
export const CAPTURED_OPEN_EVENT = '4ntl:captured-open';
/** A navigation only counts as "the click" if it follows a user click or key press this soon. */
export const GESTURE_WINDOW_MS = 3_000;
const MAX_URL_LENGTH = 4096;

/** Service worker → content script. */
export type ContentMessage =
  | { readonly type: '4ntl:ping' }
  | {
      readonly type: '4ntl:show';
      readonly view: CardView;
      readonly appearance: Appearance;
      /** Top-right corner instead of next to the pointer (toolbar / address-bar lookups). */
      readonly corner: boolean;
    }
  /** Where does the right-clicked element lead? Answered with an InspectResponse. */
  | { readonly type: '4ntl:inspect' }
  /** Catch the next navigation (the user is about to click a JavaScript-only button). */
  | { readonly type: '4ntl:capture' };

export interface InspectResponse {
  readonly urls: readonly string[];
  /** The clicked element's own text, for an IP / domain / hash when there's no link. */
  readonly text?: string;
}

/** UI surface → service worker. */
export type BackgroundMessage =
  | {
      readonly type: '4ntl:lookup';
      readonly provider: ProviderId;
      readonly indicator: Indicator;
      /** Bypass the cache (the "Retry" button). */
      readonly force: boolean;
      /** "Scan now" (urlscan.io): a new scan, not a search of past ones. */
      readonly scan?: boolean;
    }
  /** The user typed this into the card: what should it show? Answered with a CardView. */
  | { readonly type: '4ntl:resolve'; readonly text: string }
  | { readonly type: '4ntl:open-options' }
  | { readonly type: '4ntl:open-list' }
  /** The user resized the card: remember its width for the next ones. */
  | { readonly type: '4ntl:card-width'; readonly width: number }
  /** Store edition: open the checkout / the "restore purchase" page. */
  | { readonly type: '4ntl:unlock' }
  | { readonly type: '4ntl:restore' }
  /** Store edition: the current Access (answered with a LicenseResponse). */
  | { readonly type: '4ntl:license'; readonly refresh: boolean }
  /** "Copy card as image": screenshot the tab, cut out this box (CSS px). Answered with a CaptureResponse. */
  | { readonly type: '4ntl:capture-card'; readonly rect: CardRect; readonly viewportWidth: number }
  /** The content script caught (and stopped) a navigation during capture. */
  | { readonly type: '4ntl:captured'; readonly url: string }
  /** Settings → Windows processes → "Update now": refresh the local library (answered with its status). */
  | { readonly type: '4ntl:library-update' };

export type LookupResponse = LookupOutcome;

export interface LicenseResponse {
  readonly access: Access;
}

export interface CardRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export type CaptureResponse = { readonly dataUrl: string } | { readonly error: string };

/** Only sane boxes from the page are acted on. */
export function isCardRect(value: unknown): value is CardRect {
  if (!isObject(value)) return false;
  const ok = (n: unknown, min: number) =>
    typeof n === 'number' && Number.isFinite(n) && n >= min && n <= 100_000;
  return (
    ok(value.x, -100_000) && ok(value.y, -100_000) && ok(value.width, 1) && ok(value.height, 1)
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function isIndicator(value: unknown): value is Indicator {
  return isObject(value) && isIndicatorType(value.type) && typeof value.value === 'string';
}

export function isBackgroundMessage(value: unknown): value is BackgroundMessage {
  if (!isObject(value)) return false;
  switch (value.type) {
    case '4ntl:lookup':
      return (
        isProviderId(value.provider) &&
        isIndicator(value.indicator) &&
        typeof value.force === 'boolean' &&
        (value.scan === undefined || typeof value.scan === 'boolean')
      );
    case '4ntl:resolve':
      return typeof value.text === 'string' && value.text.length <= MAX_SELECTION_LENGTH;
    case '4ntl:open-options':
    case '4ntl:open-list':
    case '4ntl:unlock':
    case '4ntl:restore':
      return true;
    case '4ntl:license':
      return typeof value.refresh === 'boolean';
    case '4ntl:card-width':
      return typeof value.width === 'number' && Number.isFinite(value.width);
    case '4ntl:capture-card':
      return (
        isCardRect(value.rect) &&
        typeof value.viewportWidth === 'number' &&
        value.viewportWidth > 0 &&
        value.viewportWidth <= 100_000
      );
    case '4ntl:captured':
      return typeof value.url === 'string' && value.url.length <= MAX_URL_LENGTH;
    case '4ntl:library-update':
      return true;
    default:
      return false;
  }
}

export function isContentMessage(value: unknown): value is ContentMessage {
  if (!isObject(value)) return false;
  // `view` is produced by our own service worker; checking its discriminant is enough.
  return (
    value.type === '4ntl:ping' ||
    value.type === '4ntl:inspect' ||
    value.type === '4ntl:capture' ||
    (value.type === '4ntl:show' &&
      isObject(value.view) &&
      (VIEW_KINDS as readonly unknown[]).includes(value.view.kind))
  );
}
