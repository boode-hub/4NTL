/**
 * The result card: a self-contained widget that renders a CardView, runs the
 * lookups it needs through a CardClient, and cleans up every listener and
 * timer when closed. Used floating in web pages and inline in the fallback window.
 */
import type { Indicator } from '../core/indicator';
import {
  isWideView,
  WIDE_CARD_PX,
  type CardRect,
  type CardView,
  type ProviderInfo,
} from '../core/messages';
import type { ProviderId } from '../core/provider-ids';
import {
  countryOf,
  formatReportText,
  summarize,
  worstVerdict,
  type ProviderResult,
} from '../core/report-text';
import type { LookupOutcome } from '../core/result';
import type { SavedEntry } from '../core/saved-list';
import { DEFAULT_SETTINGS, type Appearance } from '../core/settings';
import { h, icon, ICONS } from './dom';
import { ensureFlagFont } from './flags';
import { clampToViewport, placeCard, type Point, type Rect } from './position';
import {
  iconButton,
  renderAsk,
  renderChoices,
  renderBanner,
  renderIndicatorHeader,
  renderLocked,
  renderMenu,
  renderNotice,
  renderSection,
  renderSupport,
  renderTitleHeader,
  type MenuItem,
  type SectionActions,
  type SectionState,
} from './render';
import { CARD_CSS } from './styles';

export interface CardClient {
  /** Must resolve (never reject) with an outcome. */
  lookup(
    provider: ProviderId,
    indicator: Indicator,
    force: boolean,
    /** "Scan now" (urlscan.io): a new scan rather than a search of past ones. */
    scan?: boolean,
  ): Promise<LookupOutcome>;
  openOptions(): void;
  /** Adds (or refreshes) an entry in the saved list. */
  save(entry: SavedEntry): Promise<void>;
  openList(): void;
  /** Typed text → what to show. Rejects when the extension can't answer. */
  resolve?(text: string): Promise<CardView>;
  /** The user resized the card to this width (px). */
  saveWidth?(width: number): void;
  /** A PNG of this box of the visible tab ("Copy card as image"); absent where impossible. */
  captureCard?(rect: CardRect, viewportWidth: number): Promise<Blob>;
  /** Store edition: open the checkout / the "restore purchase" page. */
  unlock(): void;
  restore(): void;
}

export type CardPlacement =
  | { readonly mode: 'floating'; readonly anchor: Rect }
  /** `fill`: take the container's full width without card chrome (the result window). */
  | { readonly mode: 'inline'; readonly container: HTMLElement; readonly fill?: boolean };

export interface CardOptions {
  readonly client: CardClient;
  readonly placement: CardPlacement;
  readonly appearance?: Appearance;
  readonly onClose?: () => void;
  readonly now?: () => number;
}

export const HOST_TAG = 'x-4ntl-card';
const COPY_FEEDBACK_MS = 1200;
const NOTE_MS = 6000;
const LOADING: SectionState = { status: 'loading' };
const IDLE: SectionState = { status: 'idle' };

/**
 * The card's box in the top window (what a tab screenshot shows), adding the
 * offsets of the frames it sits in. Undefined inside another site's frame,
 * whose position this page may not read.
 */
export function boxInTopWindow(
  element: Element,
): { rect: CardRect; viewportWidth: number } | undefined {
  const box = element.getBoundingClientRect();
  let x = box.left;
  let y = box.top;
  let win: Window = element.ownerDocument.defaultView ?? window;
  try {
    while (win !== win.top) {
      const frame = win.frameElement;
      if (!frame) return undefined;
      const outer = frame.getBoundingClientRect();
      x += outer.left + frame.clientLeft;
      y += outer.top + frame.clientTop;
      win = win.parent;
    }
    return { rect: { x, y, width: box.width, height: box.height }, viewportWidth: win.innerWidth };
  } catch {
    return undefined;
  }
}

/** Rounded corner + border (CSS px): each picture after the first starts below it. */
const PICTURE_EDGE = 12;
/** Chrome allows two tab screenshots a second. */
const PICTURE_GAP_MS = 600;

/**
 * Where to scroll a card taller than the screen, one picture per stop. Pictures
 * overlap by twice the edge, so no seam shows a rounded corner.
 */
export function scrollStops(maxScroll: number, height: number, edge = PICTURE_EDGE): number[] {
  const step = Math.max(1, height - 2 * edge);
  const stops: number[] = [];
  for (let top = 0; top < maxScroll; top += step) stops.push(top);
  stops.push(Math.max(0, maxScroll));
  return stops;
}

/** Joins the pictures (each `top` CSS px down the card) into one PNG. */
async function stitch(
  shots: readonly { readonly top: number; readonly image: Blob }[],
  cardWidth: number,
): Promise<Blob> {
  const bitmaps = await Promise.all(shots.map((shot) => createImageBitmap(shot.image)));
  try {
    const first = bitmaps[0];
    const lastShot = shots.at(-1);
    const lastBitmap = bitmaps.at(-1);
    if (!first || !lastShot || !lastBitmap) throw new Error('No picture.');
    const scale = first.width / cardWidth;
    const canvas = new OffscreenCanvas(
      first.width,
      Math.round(lastShot.top * scale) + lastBitmap.height,
    );
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No 2D canvas.');
    bitmaps.forEach((bitmap, i) => {
      const skip = i === 0 ? 0 : Math.round(PICTURE_EDGE * scale);
      const y = Math.round((shots[i]?.top ?? 0) * scale);
      const rows = bitmap.height - skip;
      context.drawImage(bitmap, 0, skip, bitmap.width, rows, 0, y + skip, bitmap.width, rows);
    });
    return await canvas.convertToBlob({ type: 'image/png' });
  } finally {
    for (const bitmap of bitmaps) bitmap.close();
  }
}

const nextFrame = () =>
  new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

/** The background didn't answer: it's an older copy than this page's script. */
export const NO_ANSWER = '4ntl:no-answer';

const NOT_ANSWERING =
  '4NTL didn’t answer. If it was just updated, click Reload on 4NTL in your extensions page, then reload this page.';

/** Why a picture of the card couldn't be taken, in words a user can act on. */
function pictureError(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  if (message === NO_ANSWER) {
    return 'This 4NTL was updated but not reloaded. Open your extensions page, click Reload on 4NTL, then reload this page.';
  }
  if (/context invalidated/i.test(message)) {
    return '4NTL was reloaded since this page opened. Reload this page, then copy again.';
  }
  if (message === 'frame') {
    return 'No picture inside another site’s embedded frame. Use “Copy details as text”.';
  }
  if (/permission|activeTab/i.test(message)) {
    return 'The browser allows the picture only right after you use 4NTL on this tab. Look it up again, then copy.';
  }
  return `Couldn’t take the picture${message ? ` (${message})` : ''}. Use “Copy details as text”.`;
}

/** Whether a user-chosen background needs dark text (WCAG relative luminance). */
export function isLightColor(hex: string): boolean {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18;
}

async function copyText(text: string, scratch: HTMLElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // The async Clipboard API is unavailable on http:// pages and in some frames.
    const area = h('textarea', { attrs: { 'aria-hidden': 'true' } });
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    scratch.append(area);
    area.select();
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- the only fallback that works there
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

export class ResultCard {
  readonly #options: CardOptions;
  readonly #host: HTMLElement;
  readonly #card: HTMLElement;
  readonly #cleanup: (() => void)[] = [];
  /** Windows processes are on: the typing box also takes process and service names. */
  #processes = false;
  /** The width the user resized cards to (px), or 0 for the default. */
  readonly #width: number;
  /** Pending short timers (copy feedback), cleared on close. */
  readonly #timers = new Set<ReturnType<typeof setTimeout>>();
  /** Bumped on every show(); responses for an older view are dropped. */
  #viewId = 0;
  #closed = false;
  /** Pinned: stays open on outside clicks, Escape and the next lookup (floating only). */
  #pinned = false;
  /** Where the user dragged the card; from then on it stays there. */
  #dragged: Point | undefined;
  /** Finished lookups of the current view, for "Copy full report" and the saved list. */
  #results = new Map<ProviderId, LookupOutcome>();
  #menu: { readonly element: HTMLElement; readonly button: HTMLElement } | undefined;
  /** Set once the current view is saved: keeps its entry up to date as results arrive. */
  #resave: (() => void) | undefined;

  constructor(options: CardOptions) {
    this.#options = options;
    this.#width = options.appearance?.width ?? 0;
    const { placement } = options;
    const fill = placement.mode === 'inline' && placement.fill !== false;
    const { theme, accent, background, width } = options.appearance ?? DEFAULT_SETTINGS.appearance;
    ensureFlagFont();
    this.#host = document.createElement(HOST_TAG);
    // Closed: page scripts can't reach into the card. Open in e2e builds so tests can.
    const root = this.#host.attachShadow({ mode: __E2E__ ? 'open' : 'closed' });
    this.#card = h('div', {
      class: fill ? 'card inline' : 'card',
      attrs: { role: 'dialog', 'aria-label': '4NTL lookup', 'data-theme': theme },
    });
    if (accent) this.#card.style.setProperty('--accent', accent);
    if (background) {
      this.#card.style.setProperty('--bg', background);
      this.#card.dataset.surface = isLightColor(background) ? 'light' : 'dark';
    }
    root.append(h('style', {}, CARD_CSS), this.#card);

    this.#listen(window, 'keydown', (event) => {
      if ((event as KeyboardEvent).key !== 'Escape') return;
      // A pinned card ignores Escape, and leaves it to the page.
      if (!this.#closeMenu()) {
        if (this.#pinned) return;
        this.close();
      }
      event.stopPropagation();
    });
    // A click anywhere else in the card closes the copy menu.
    this.#card.addEventListener('pointerdown', (event) => {
      const menu = this.#menu;
      const path = event.composedPath();
      if (menu && !path.includes(menu.element) && !path.includes(menu.button)) this.#closeMenu();
    });

    if (options.placement.mode === 'floating') {
      const style = this.#host.style;
      for (const [name, value] of Object.entries({
        // First reset everything the page's stylesheets could do to us
        // (`* { opacity: 0 !important }`, transforms, pointer-events…)…
        all: 'initial',
        // …then set just what we need.
        position: 'fixed',
        'z-index': '2147483647',
        inset: 'auto',
        left: '0',
        top: '0',
        margin: '0',
        display: 'block',
        visibility: 'hidden',
      })) {
        // !important inline via CSSOM: beats page stylesheets, and isn't subject to page CSP.
        style.setProperty(name, value, 'important');
      }
      document.documentElement.append(this.#host);
      // The top layer sits above everything (even max z-index overlays) and is
      // positioned against the viewport even when the page transforms <html>.
      if (typeof this.#host.showPopover === 'function') {
        this.#host.popover = 'manual';
        try {
          this.#host.showPopover();
        } catch {
          // Already shown or not supported: plain fixed positioning still works.
        }
      }
      this.#listen(document, 'pointerdown', (event) => {
        if (!this.#pinned && !event.composedPath().includes(this.#host)) this.close();
      });
      if (width) this.#card.style.width = `${width}px`;
      this.#enableDragging();
      this.#rememberWidth();
      this.#listen(window, 'resize', () => {
        this.#place();
      });
    } else {
      options.placement.container.append(this.#host);
    }
  }

  /** The corner grip resizes the card (CSS resize); the new width is kept for the next cards. */
  #rememberWidth(): void {
    if (typeof ResizeObserver !== 'function') return;
    let last = Math.round(this.#card.getBoundingClientRect().width);
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Only a width the user drags to is kept: a narrow window or embedded frame also
    // squeezes the card (max-width), and that must not shrink every later card.
    let pressed = false;
    this.#card.addEventListener('pointerdown', () => {
      pressed = true;
    });
    this.#listen(window, 'pointerup', () => {
      pressed = false;
    });
    const observer = new ResizeObserver(() => {
      const width = Math.round(this.#card.getBoundingClientRect().width);
      // Only the width: the height follows the content as results arrive.
      if (!width || Math.abs(width - last) < 2) return;
      last = width;
      if (!pressed) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        this.#options.client.saveWidth?.(width);
      }, 400);
    });
    observer.observe(this.#card);
    this.#cleanup.push(() => {
      observer.disconnect();
      clearTimeout(timer);
    });
  }

  get closed(): boolean {
    return this.#closed;
  }

  get pinned(): boolean {
    return this.#pinned;
  }

  /** True if `element` is this card's host (the page holds one per card). */
  owns(element: Element): boolean {
    return element === this.#host;
  }

  /** The pin button, just before Close in whatever header is showing (floating cards only). */
  #addPin(): void {
    if (this.#options.placement.mode !== 'floating') return;
    const closeButton = this.#card.querySelector('.header > .icon-btn:last-child');
    if (!closeButton) return;
    // A toggle: the name stays "Pin card", aria-pressed says whether it's on.
    const pin = iconButton('Pin card', ICONS.pin, () => {
      this.#pinned = !this.#pinned;
      label();
    });
    const label = () => {
      pin.title = this.#pinned ? 'Unpin' : 'Pin: keep this card open';
      pin.setAttribute('aria-pressed', String(this.#pinned));
      pin.classList.toggle('on', this.#pinned);
    };
    label();
    closeButton.before(pin);
  }

  show(view: CardView): void {
    if (this.#closed) return;
    const viewId = ++this.#viewId;
    const close = () => {
      this.close();
    };
    this.#menu = undefined;
    this.#resave = undefined;
    this.#results = new Map();
    this.#setWide(isWideView(view));
    const banner =
      'banner' in view && view.banner
        ? [
            renderBanner(view.banner, () => {
              this.#options.client.unlock();
            }),
          ]
        : [];

    switch (view.kind) {
      case 'lookup': {
        const { indicator, providers } = view;
        const results = (): ProviderResult[] =>
          providers.map((p) => ({ name: p.name, outcome: this.#results.get(p.id) }));
        const sections = providers.map((provider) =>
          this.#mountSection(viewId, provider, indicator),
        );
        this.#card.replaceChildren(
          renderIndicatorHeader(indicator, {
            another: this.#options.client.resolve
              ? () => {
                  this.show({
                    kind: 'ask',
                    value: indicator.value,
                    ...(indicator.type === 'process' ? { processes: true } : {}),
                  });
                }
              : undefined,
            save: (event) => void this.#save(indicator, results, event),
            copy: (event) => {
              const button = event.currentTarget as HTMLElement;
              this.#toggleMenu(button, [
                { label: 'Copy indicator', select: () => void this.#copy(indicator.value, button) },
                ...(this.#options.client.captureCard
                  ? [
                      {
                        label: 'Copy card as image',
                        select: () => {
                          this.#copyImage(button, indicator.value);
                        },
                      },
                    ]
                  : []),
                {
                  label: 'Copy details as text',
                  select: () =>
                    void this.#copy(formatReportText(indicator, results(), this.#now()), button),
                },
              ]);
            },
            close,
          }),
          ...sections,
          ...banner,
          renderSupport(),
        );
        break;
      }
      case 'choose':
        this.#card.replaceChildren(
          renderTitleHeader('Choose an indicator', close),
          renderChoices(view.choices, view.truncated, (choice) => {
            this.show({
              kind: 'lookup',
              indicator: choice.indicator,
              providers: choice.providers,
              ...(view.banner ? { banner: view.banner } : {}),
            });
          }),
          ...banner,
        );
        break;
      case 'locked':
        this.#card.replaceChildren(
          renderTitleHeader('Unlock 4NTL', close),
          renderLocked(view.text, {
            unlock: () => {
              this.#options.client.unlock();
            },
            restore: () => {
              this.#options.client.restore();
            },
          }),
        );
        break;
      case 'notice':
        this.#card.replaceChildren(renderTitleHeader(view.title, close), renderNotice(view.text));
        break;
      case 'ask':
        if (view.processes) this.#processes = true;
        this.#showAsk(viewId, close, view.value);
        return;
    }
    this.#addPin();
    this.#place();
  }

  #showAsk(viewId: number, close: () => void, value?: string): void {
    const processes = this.#processes;
    const { form, input } = renderAsk(
      (text) => {
        const { client } = this.#options;
        if (!client.resolve) return;
        this.#card.querySelector('.note')?.remove();
        void client.resolve(text).then(
          (view) => {
            if (viewId !== this.#viewId) return;
            // "Not an indicator" and the like: say so under the box and let them fix it.
            if (view.kind === 'notice') this.#note(form, view.text);
            else this.show(view);
          },
          () => {
            this.#note(form, NOT_ANSWERING);
          },
        );
      },
      value,
      processes,
    );
    // Keys typed here are ours: page shortcuts (s, /, j, k…) must not fire while typing.
    for (const type of ['keydown', 'keyup', 'keypress']) {
      input.addEventListener(type, (event) => {
        event.stopPropagation();
        if (type === 'keydown' && (event as KeyboardEvent).key === 'Escape' && !this.#pinned)
          close();
      });
    }
    this.#card.replaceChildren(renderTitleHeader('Look up', close), form);
    this.#addPin();
    this.#place();
    input.focus({ preventScroll: true });
    // Coming back from a result: the last value is there, selected, so typing replaces it.
    input.select();
  }

  #note(form: HTMLElement, text: string): void {
    this.#card.querySelector('.note')?.remove();
    form.after(h('p', { class: 'note', attrs: { role: 'status' } }, text));
  }

  /** Wider for EchoTrail's ancestry lists; every other card keeps its usual width. */
  #setWide(wide: boolean): void {
    this.#card.classList.toggle('wide', wide);
    if (this.#options.placement.mode !== 'floating') return;
    const width = wide ? Math.max(this.#width, WIDE_CARD_PX) : this.#width;
    this.#card.style.width = width ? `${width}px` : '';
  }

  close(): void {
    if (this.#closed) return;
    this.#closed = true;
    for (const dispose of this.#cleanup.splice(0)) dispose();
    for (const timer of this.#timers) clearTimeout(timer);
    this.#timers.clear();
    this.#host.remove();
    this.#options.onClose?.();
  }

  #now(): number {
    return (this.#options.now ?? Date.now)();
  }

  /** Renders one provider's section and keeps it updated through loading → result → retry. */
  #mountSection(viewId: number, provider: ProviderInfo, indicator: Indicator): HTMLElement {
    const actions: SectionActions = {
      retry: () => {
        run(true);
      },
      start: () => {
        swap(renderSection(provider, LOADING, actions, this.#now()));
        run(false);
      },
      act: () => {
        run(true, true);
      },
      openOptions: () => {
        this.#options.client.openOptions();
      },
    };
    // On-demand sources (urlscan.io) wait for their button.
    let element = renderSection(provider, provider.onDemand ? IDLE : LOADING, actions, this.#now());
    const swap = (next: HTMLElement) => {
      element.replaceWith(next);
      element = next;
      this.#place();
    };
    const run = (force: boolean, scan = false) => {
      if (force) {
        this.#results.delete(provider.id);
        swap(renderSection(provider, LOADING, actions, this.#now()));
      }
      void this.#options.client
        .lookup(provider.id, indicator, force, ...(scan ? ([true] as const) : []))
        .catch((): LookupOutcome => ({
          ok: false,
          error: { code: 'internal', message: 'Lookup failed.' },
        }))
        .then((outcome) => {
          if (this.#closed || viewId !== this.#viewId) return;
          this.#results.set(provider.id, outcome);
          swap(renderSection(provider, { status: 'done', outcome }, actions, this.#now()));
          this.#resave?.();
        });
    };
    if (!provider.onDemand) run(false);
    return element;
  }

  #toggleMenu(button: HTMLElement, items: readonly MenuItem[]): void {
    if (this.#closeMenu()) return;
    const element = renderMenu(
      items.map(({ label, select }) => ({
        label,
        select: () => {
          this.#closeMenu();
          select();
        },
      })),
    );
    this.#menu = { element, button };
    button.setAttribute('aria-expanded', 'true');
    this.#card.append(element);
    element.querySelector('button')?.focus();
  }

  /** Returns whether a menu was open. */
  #closeMenu(): boolean {
    if (!this.#menu) return false;
    this.#menu.element.remove();
    this.#menu.button.setAttribute('aria-expanded', 'false');
    this.#menu = undefined;
    return true;
  }

  /** The first click saves; once saved, the button opens the list. */
  async #save(
    indicator: Indicator,
    results: () => ProviderResult[],
    event: MouseEvent,
  ): Promise<void> {
    const button = event.currentTarget as HTMLElement;
    const { client } = this.#options;
    if (this.#resave) {
      client.openList();
      return;
    }
    const savedAt = this.#now();
    const entry = (): SavedEntry => {
      const current = results();
      const verdict = worstVerdict(current);
      return {
        value: indicator.value,
        type: indicator.type,
        ...(verdict ? { verdict } : {}),
        summary: summarize(current),
        country: countryOf(current),
        savedAt,
      };
    };
    const viewId = this.#viewId;
    try {
      await client.save(entry());
    } catch {
      button.title = 'Could not save. Try again.';
      return;
    }
    if (this.#closed || viewId !== this.#viewId) return;
    this.#resave = () => {
      client.save(entry()).catch(() => undefined);
    };
    button.classList.add('on');
    button.title = 'Saved · open the list';
    button.setAttribute('aria-label', button.title);
  }

  async #copy(value: string, button: HTMLElement): Promise<void> {
    const ok = await copyText(value, this.#card);
    this.#flash(button, ok ? 'Copied' : 'Copy failed');
  }

  /**
   * A picture of the card itself, to paste into a ticket or chat. The clipboard
   * write starts right away (inside the click) with the image to follow; where
   * pages may not put images on the clipboard (plain http), it's saved instead.
   */
  #copyImage(button: HTMLElement, indicator: string): void {
    const { client } = this.#options;
    if (!client.captureCard) return;
    this.#card.querySelector('.note')?.remove(); // not part of the picture
    const card = this.#card;
    const image = (async () => {
      // A card taller than the screen scrolls: take it in pieces and join them.
      const scrolled = card.scrollTop;
      card.classList.add('capturing'); // "More details" shown whole, no scroll bar
      try {
        // Let the copy menu disappear from the screen first.
        await nextFrame();
        const stops = scrollStops(card.scrollHeight - card.clientHeight, card.clientHeight);
        const shots: { top: number; image: Blob }[] = [];
        let width = 0;
        for (const [i, stop] of stops.entries()) {
          if (i > 0) await new Promise((resolve) => setTimeout(resolve, PICTURE_GAP_MS));
          card.scrollTop = stop;
          await nextFrame();
          const place = boxInTopWindow(card);
          if (!place) throw new Error('frame');
          if (!client.captureCard) throw new Error('No screenshots here.');
          width = place.rect.width;
          shots.push({
            top: card.scrollTop,
            image: await client.captureCard(place.rect, place.viewportWidth),
          });
        }
        return shots.length === 1 && shots[0] ? shots[0].image : await stitch(shots, width);
      } finally {
        card.classList.remove('capturing');
        card.scrollTop = scrolled;
      }
    })();
    const name = `4ntl-${indicator.replace(/[^\w.-]+/g, '_').slice(0, 80)}.png`;
    const save = async () => {
      const url = URL.createObjectURL(await image);
      const link = h('a', { attrs: { href: url, download: name } });
      this.#card.append(link);
      link.click();
      link.remove();
      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 10_000);
    };
    void (async () => {
      try {
        // Plain http pages have no async clipboard at all.
        if (!window.isSecureContext || typeof ClipboardItem !== 'function') throw new Error();
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': image })]);
        this.#flash(
          button,
          'Copied',
          'Picture of the card copied: paste it into a ticket or chat.',
        );
      } catch {
        try {
          await save();
          this.#flash(
            button,
            'Saved to Downloads',
            `This page doesn’t allow copying pictures, so it was saved to Downloads as ${name}.`,
          );
        } catch (error) {
          this.#flash(button, 'Copy failed', pictureError(error));
        }
      }
    })();
  }

  /** Brief feedback on the copy button ("Copied", "Copy failed", …), and a visible note if given. */
  #flash(button: HTMLElement, text: string, note?: string): void {
    if (this.#closed) return;
    if (note) {
      this.#card.querySelector('.note')?.remove();
      const line = h('p', { class: 'note', attrs: { role: 'status' } }, note);
      this.#card.append(line);
      this.#later(() => {
        line.remove();
      }, NOTE_MS);
    }
    button.replaceChildren(icon(text === 'Copy failed' ? ICONS.copy : ICONS.check));
    const label = (value: string) => {
      button.title = value;
      button.setAttribute('aria-label', value);
    };
    label(text);
    this.#later(() => {
      button.replaceChildren(icon(ICONS.copy));
      label('Copy…');
    }, COPY_FEEDBACK_MS);
  }

  /** A timer that's cancelled if the card closes first, and forgotten once it has run. */
  #later(run: () => void, ms: number): void {
    const timer = setTimeout(() => {
      this.#timers.delete(timer);
      run();
    }, ms);
    this.#timers.add(timer);
  }

  #place(): void {
    const { placement } = this.#options;
    if (placement.mode !== 'floating' || this.#closed) return;
    const { width, height } = this.#card.getBoundingClientRect();
    const size = { width, height };
    const viewport = {
      width: document.documentElement.clientWidth || window.innerWidth,
      height: window.innerHeight,
    };
    // Once dragged, the card stays put (only kept inside the window as it grows).
    this.#moveTo(
      this.#dragged
        ? clampToViewport(this.#dragged, size, viewport)
        : placeCard(placement.anchor, size, viewport),
    );
  }

  #moveTo({ left, top }: Point): void {
    this.#host.style.setProperty('left', `${Math.round(left)}px`, 'important');
    this.#host.style.setProperty('top', `${Math.round(top)}px`, 'important');
    this.#host.style.setProperty('visibility', 'visible', 'important');
  }

  /** Drag the card by its header (not by its buttons) anywhere in the window. */
  #enableDragging(): void {
    let grab: { dx: number; dy: number; pointerId: number } | undefined;
    const viewport = () => ({
      width: document.documentElement.clientWidth || window.innerWidth,
      height: window.innerHeight,
    });

    this.#card.addEventListener('pointerdown', (event) => {
      const target = event.target as Element | null;
      if (event.button !== 0 || !target?.closest('.header') || target.closest('button, a')) return;
      event.preventDefault(); // no text selection while dragging
      const box = this.#host.getBoundingClientRect();
      grab = {
        dx: event.clientX - box.left,
        dy: event.clientY - box.top,
        pointerId: event.pointerId,
      };
      this.#card.setPointerCapture(event.pointerId);
      this.#card.classList.add('dragging');
    });
    this.#card.addEventListener('pointermove', (event) => {
      if (grab?.pointerId !== event.pointerId) return;
      const { width, height } = this.#card.getBoundingClientRect();
      this.#dragged = clampToViewport(
        { left: event.clientX - grab.dx, top: event.clientY - grab.dy },
        { width, height },
        viewport(),
      );
      this.#moveTo(this.#dragged);
    });
    const release = (event: PointerEvent) => {
      if (grab?.pointerId !== event.pointerId) return;
      grab = undefined;
      this.#card.classList.remove('dragging');
    };
    this.#card.addEventListener('pointerup', release);
    this.#card.addEventListener('pointercancel', release);
  }

  #listen(target: EventTarget, type: string, listener: (event: Event) => void): void {
    target.addEventListener(type, listener, true);
    this.#cleanup.push(() => {
      target.removeEventListener(type, listener, true);
    });
  }
}
