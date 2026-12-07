/** Stateless DOM rendering for the card's pieces. All event wiring comes in as callbacks. */
import { fromBase64 } from '../core/base64';
import { formatAgo } from '../core/format';
import { INDICATOR_LABELS, type Indicator } from '../core/indicator';
import { FREE_EDITION_URL, PRICE, SUPPORT_URL } from '../core/license';
import type { Choice, ProviderInfo } from '../core/messages';
import {
  pillLabel,
  RETRYABLE_ERRORS,
  SETTINGS_ERRORS,
  type LookupErrorCode,
  type LookupFailure,
  type Fact,
  type LookupOutcome,
  type Report,
  type ReportList,
} from '../core/result';
import { h, icon, ICONS, sharinganEye } from './dom';
import { providerLogo } from './logos';

export const ERROR_LABELS: Readonly<Record<LookupErrorCode, string>> = {
  no_api_key: 'No API key',
  unsupported: 'Not supported',
  private_address: 'Skipped',
  invalid_indicator: 'Invalid',
  auth: 'Key rejected',
  rate_limited: 'Rate limited',
  bad_request: 'Rejected',
  timeout: 'Timed out',
  network: 'Offline',
  server: 'Service error',
  bad_response: 'Bad response',
  internal: 'Error',
  payment_required: 'Locked',
  no_permission: 'Not allowed',
};

export type SectionState =
  | { readonly status: 'loading' }
  | { readonly status: 'done'; readonly outcome: LookupOutcome }
  /** An on-demand source (urlscan.io) before its button is pressed. */
  | { readonly status: 'idle' };

export interface SectionActions {
  readonly retry: () => void;
  /** Looks an on-demand source up (its "Check …" button). */
  readonly start: () => void;
  /** The report's own button (urlscan.io's "Scan now"). */
  readonly act: () => void;
  readonly openOptions: () => void;
}

export function iconButton(
  label: string,
  path: string,
  onClick: (event: MouseEvent) => void,
): HTMLButtonElement {
  return h(
    'button',
    {
      class: 'icon-btn',
      attrs: { type: 'button', title: label, 'aria-label': label },
      on: { click: onClick },
    },
    icon(path),
  );
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  return h('button', { class: 'btn', attrs: { type: 'button' }, on: { click: onClick } }, label);
}

/** External links are only ever https and always open isolated from the page. */
function link(url: string | undefined, label: string): HTMLAnchorElement | null {
  if (!url?.startsWith('https://')) return null;
  return h(
    'a',
    { class: 'link', attrs: { href: url, target: '_blank', rel: 'noopener noreferrer' } },
    `${label} ↗`,
  );
}

export interface HeaderActions {
  /** Back to the typing box to look up something else (where the card can resolve typed text). */
  readonly another?: (() => void) | undefined;
  readonly save: (event: MouseEvent) => void;
  /** Opens the copy menu. */
  readonly copy: (event: MouseEvent) => void;
  readonly close: () => void;
}

export function renderIndicatorHeader(indicator: Indicator, actions: HeaderActions): HTMLElement {
  const copy = iconButton('Copy…', ICONS.copy, actions.copy);
  copy.setAttribute('aria-haspopup', 'menu');
  copy.setAttribute('aria-expanded', 'false');
  return h(
    'div',
    { class: 'header' },
    sharinganEye(),
    h('span', { class: 'ioc', attrs: { title: indicator.value } }, indicator.value),
    h('span', { class: 'type' }, INDICATOR_LABELS[indicator.type]),
    actions.another && iconButton('Look up another', ICONS.search, actions.another),
    iconButton('Save to list', ICONS.save, actions.save),
    copy,
    iconButton('Close', ICONS.close, actions.close),
  );
}

export interface MenuItem {
  readonly label: string;
  readonly select: () => void;
}

export function renderMenu(items: readonly MenuItem[]): HTMLElement {
  return h(
    'div',
    { class: 'menu', attrs: { role: 'menu' } },
    ...items.map(({ label, select }) =>
      h(
        'button',
        { class: 'menu-item', attrs: { type: 'button', role: 'menuitem' }, on: { click: select } },
        label,
      ),
    ),
  );
}

export function renderTitleHeader(title: string, onClose: () => void): HTMLElement {
  return h(
    'div',
    { class: 'header' },
    sharinganEye(),
    h('span', { class: 'title' }, title),
    iconButton('Close', ICONS.close, onClose),
  );
}

function sectionHead(provider: ProviderInfo, pill: string): HTMLElement {
  return h(
    'div',
    { class: 'provider-head' },
    h('span', { class: 'provider-name' }, providerLogo(provider.id), provider.name),
    h('span', { class: 'pill' }, pill),
  );
}

function gauge(score: number): HTMLElement {
  const fill = h('div', { class: 'gauge-fill' });
  // CSSOM assignment is not subject to the page's style-src CSP.
  fill.style.width = `${Math.round(Math.min(1, Math.max(0, score)) * 100)}%`;
  return h('div', { class: 'gauge', attrs: { 'aria-hidden': 'true' } }, fill);
}

function failureSection(
  provider: ProviderInfo,
  error: LookupFailure,
  actions: SectionActions,
): HTMLElement {
  const fix = SETTINGS_ERRORS.has(error.code)
    ? button('Open settings', actions.openOptions)
    : RETRYABLE_ERRORS.has(error.code)
      ? button('Retry', actions.retry)
      : null;
  return h(
    'section',
    {
      class: 'provider v-unknown',
      attrs: { 'data-provider': provider.id, 'data-error': error.code },
    },
    sectionHead(provider, ERROR_LABELS[error.code]),
    h('p', { class: 'message' }, error.message),
    (fix ?? error.reportUrl) &&
      h(
        'div',
        { class: 'foot' },
        h('div', { class: 'actions' }, fix, link(error.reportUrl, `Open ${provider.name}`)),
      ),
  );
}

function facts(items: readonly Fact[]): HTMLElement {
  return h(
    'dl',
    { class: 'facts' },
    ...items.flatMap((fact) => [h('dt', {}, fact.label), h('dd', {}, fact.value)]),
  );
}

function lists(items: readonly ReportList[]): HTMLElement {
  return h(
    'div',
    { class: 'lists' },
    ...items.map((list) =>
      h(
        'div',
        { class: ['list', list.wide && 'wide', list.prose && 'prose'].filter(Boolean).join(' ') },
        h('div', { class: 'list-label' }, list.label),
        h(
          'ol',
          {},
          ...list.items.map((item) =>
            h(
              'li',
              {},
              h('span', { class: 'list-name', attrs: { title: item.name } }, item.name),
              item.detail && h('span', { class: 'list-detail' }, item.detail),
            ),
          ),
        ),
      ),
    ),
  );
}

/**
 * The page's picture, drawn on a canvas: an <img> would be subject to the host
 * page's image policy (CSP), a canvas isn't. A click opens the full-size image.
 */
function picture(image: NonNullable<Report['image']>): HTMLElement | null {
  const type = /^data:(image\/(?:jpeg|png));base64,/.exec(image.src)?.[1];
  if (!type) return null;
  const canvas = h('canvas', { attrs: { role: 'img', 'aria-label': image.alt } });
  void (async () => {
    try {
      const data = image.src.slice(image.src.indexOf(',') + 1);
      const bytes = fromBase64(data);
      const bitmap = await createImageBitmap(new Blob([bytes], { type }));
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
      bitmap.close();
    } catch {
      canvas.remove(); // no picture rather than a blank box
    }
  })();
  const open = link(image.url, '');
  if (!open) return canvas;
  open.className = 'shot';
  open.title = 'Open the full-size screenshot';
  open.replaceChildren(canvas);
  return open;
}

export function renderSection(
  provider: ProviderInfo,
  state: SectionState,
  actions: SectionActions,
  nowMs: number,
): HTMLElement {
  if (state.status === 'idle') {
    return h(
      'section',
      { class: 'provider v-unknown', attrs: { 'data-provider': provider.id, 'data-idle': '' } },
      sectionHead(provider, 'On request'),
      h(
        'div',
        { class: 'foot' },
        h('span', { class: 'meta' }, 'Past scans and a picture of the page'),
        h('div', { class: 'actions' }, button(`Check ${provider.name}`, actions.start)),
      ),
    );
  }
  if (state.status === 'loading') {
    return h(
      'section',
      { class: 'provider', attrs: { 'data-provider': provider.id, 'aria-busy': 'true' } },
      sectionHead(provider, 'Checking…'),
      h(
        'div',
        { class: 'skeleton', attrs: { 'aria-hidden': 'true' } },
        h('span'),
        h('span'),
        h('span'),
      ),
    );
  }

  const { outcome } = state;
  if (!outcome.ok) return failureSection(provider, outcome.error, actions);

  const { report } = outcome;
  return h(
    'section',
    {
      class: `provider v-${report.verdict}`,
      attrs: { 'data-provider': provider.id, 'data-verdict': report.verdict },
    },
    sectionHead(provider, pillLabel(report)),
    h(
      'div',
      { class: 'headline' },
      h('span', { class: 'headline-value' }, report.headline),
      h('span', { class: 'headline-caption' }, report.caption),
    ),
    report.score !== undefined && gauge(report.score),
    report.image && picture(report.image),
    report.tags.length > 0 &&
      h('div', { class: 'tags' }, ...report.tags.map((tag) => h('span', { class: 'tag' }, tag))),
    report.facts.length > 0 && facts(report.facts),
    report.lists && report.lists.length > 0 && lists(report.lists),
    report.more &&
      h(
        'details',
        { class: 'more' },
        h('summary', {}, 'More details'),
        h(
          'div',
          { class: 'more-body', attrs: { tabindex: '0' } },
          report.more.facts.length > 0 && facts(report.more.facts),
          report.more.lists.length > 0 && lists(report.more.lists),
        ),
      ),
    report.note && h('p', { class: 'report-note' }, report.note),
    h(
      'div',
      { class: 'foot' },
      h(
        'span',
        { class: 'meta' },
        outcome.cached ? `Cached · ${formatAgo(outcome.fetchedAt, nowMs)}` : '',
      ),
      h(
        'div',
        { class: 'actions' },
        report.action && button(report.action, actions.act),
        ...(report.links ?? []).map((source) => link(source.url, source.label)),
        link(report.reportUrl, 'Full report'),
      ),
    ),
  );
}

export function renderChoices(
  choices: readonly Choice[],
  truncated: boolean,
  onPick: (choice: Choice) => void,
): HTMLElement {
  const intro = truncated
    ? `Many indicators selected — here are the first ${choices.length}. Pick one:`
    : `${choices.length} indicators selected. Pick one:`;
  return h(
    'div',
    { class: 'notice' },
    h('p', { class: 'notice-text' }, intro),
    h(
      'ul',
      { class: 'choices' },
      ...choices.map((choice) =>
        h(
          'li',
          {},
          h(
            'button',
            {
              class: 'choice',
              attrs: { type: 'button' },
              on: {
                click: () => {
                  onPick(choice);
                },
              },
            },
            h('span', { class: 'ioc' }, choice.indicator.value),
            h('span', { class: 'type' }, INDICATOR_LABELS[choice.indicator.type]),
          ),
        ),
      ),
    ),
  );
}

/** A small "support the project" link at the foot of every lookup card. */
export function renderSupport(): HTMLElement {
  return h(
    'a',
    {
      class: 'support',
      attrs: { href: SUPPORT_URL, target: '_blank', rel: 'noopener noreferrer' },
    },
    '♥ Support 4NTL',
  );
}

/** Store edition: the trial notice under the results, with a way to buy now. */
export function renderBanner(text: string, onUnlock: () => void): HTMLElement {
  return h(
    'div',
    { class: 'banner', attrs: { role: 'note' } },
    h('span', {}, text),
    button('Unlock', onUnlock),
  );
}

export interface LockedActions {
  readonly unlock: () => void;
  readonly restore: () => void;
}

/** Store edition after the free days: buy, restore a purchase, or get the free edition. */
export function renderLocked(text: string, actions: LockedActions): HTMLElement {
  const unlock = button(`Unlock for ${PRICE}`, actions.unlock);
  unlock.classList.add('primary');
  return h(
    'div',
    { class: 'notice locked' },
    h('p', { class: 'notice-text' }, text),
    h(
      'div',
      { class: 'locked-actions' },
      unlock,
      button('Restore purchase', actions.restore),
      link(FREE_EDITION_URL, 'Free version on GitHub'),
    ),
  );
}

/** "Type an IP or domain…": a box to type (or paste) an indicator into. */
export function renderAsk(
  onSubmit: (text: string) => void,
  value = '',
  processes = false,
): {
  readonly form: HTMLFormElement;
  readonly input: HTMLInputElement;
} {
  const input = h('input', {
    class: 'ask-input',
    attrs: {
      type: 'text',
      placeholder: processes ? 'IP, domain, URL, hash or process name' : 'IP, domain, URL or hash',
      'aria-label': processes
        ? 'IP, domain, URL, hash, or process or service name to look up'
        : 'IP, domain, URL or hash to look up',
      autocomplete: 'off',
      spellcheck: 'false',
    },
  });
  input.value = value;
  const submit = h('button', { class: 'btn primary', attrs: { type: 'submit' } }, 'Look up');
  const form = h(
    'form',
    {
      class: 'ask',
      on: {
        submit: (event) => {
          event.preventDefault();
          if (input.value.trim()) onSubmit(input.value);
        },
      },
    },
    input,
    submit,
  );
  return { form, input };
}

export function renderNotice(text: string): HTMLElement {
  return h('div', { class: 'notice' }, h('p', { class: 'notice-text' }, text));
}
