import type { Theme } from '../core/settings';
import { FLAG_FONT } from './flags';

/** Each theme's own accent; a user-picked accent overrides it. */
export const THEME_ACCENTS = {
  light: '#0369a1',
  dark: '#7dd3fc',
  sharingan: '#ff2d3d',
} as const satisfies Record<Exclude<Theme, 'auto'>, string>;

/** Each theme's own card background; a user-picked one overrides it. */
export const THEME_BACKGROUNDS = {
  light: '#ffffff',
  dark: '#111827',
  sharingan: '#0d0a0b',
} as const satisfies Record<Exclude<Theme, 'auto'>, string>;

/**
 * Card styles. They live inside the card's shadow root, so the page's CSS can't
 * leak in and ours can't leak out. Kept as a string so the content script stays
 * a single injectable file. Colors use light-dark(), so a theme only has to set
 * color-scheme (Sharingan brings its own palette).
 */
export const CARD_CSS = /* css */ `
:host { all: initial; }

.card {
  color-scheme: light dark;
  --bg: light-dark(${THEME_BACKGROUNDS.light}, ${THEME_BACKGROUNDS.dark});
  --fg: light-dark(#0f172a, #e5e7eb);
  --muted: light-dark(#64748b, #9ca3af);
  --border: light-dark(#e2e8f0, #273244);
  --subtle: light-dark(#f1f5f9, #1f2937);
  --accent: light-dark(${THEME_ACCENTS.light}, ${THEME_ACCENTS.dark});
  --shadow: 0 12px 32px light-dark(rgba(15, 23, 42, 0.18), rgba(0, 0, 0, 0.5)),
    0 2px 6px light-dark(rgba(15, 23, 42, 0.08), rgba(0, 0, 0, 0.3));
  --malicious: light-dark(#dc2626, #f87171);
  --malicious-bg: light-dark(#fee2e2, rgba(248, 113, 113, 0.16));
  --malicious-fg: light-dark(#991b1b, #fca5a5);
  --suspicious: light-dark(#d97706, #fbbf24);
  --suspicious-bg: light-dark(#fef3c7, rgba(251, 191, 36, 0.16));
  --suspicious-fg: light-dark(#92400e, #fcd34d);
  --clean: light-dark(#16a34a, #4ade80);
  --clean-bg: light-dark(#dcfce7, rgba(74, 222, 128, 0.14));
  --clean-fg: light-dark(#166534, #86efac);
  --unknown: light-dark(#64748b, #9ca3af);
  --unknown-bg: light-dark(#f1f5f9, rgba(156, 163, 175, 0.16));
  --unknown-fg: light-dark(#334155, #d1d5db);

  box-sizing: border-box;
  width: 320px;
  max-height: calc(100vh - 16px);
  overflow: auto;
  overscroll-behavior: contain;
  background: var(--bg);
  color: var(--fg);
  border: 1px solid var(--border);
  border-radius: 10px;
  box-shadow: var(--shadow);
  font: 13px/1.4 '${FLAG_FONT}', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  text-align: left;
  position: relative;
  animation: enter 120ms ease-out;
}
.card *, .card *::before, .card *::after { box-sizing: border-box; }
/* Drag the bottom-right corner to make the card wider. */
.card:not(.inline) { resize: horizontal; min-width: 280px; max-width: min(720px, calc(100vw - 16px)); }
.card.inline { width: 100%; max-height: none; border: 0; border-radius: 0; box-shadow: none; animation: none; }

.card[data-theme='light'] { color-scheme: light; }
.card[data-theme='dark'] { color-scheme: dark; }
.card[data-theme='sharingan'] {
  color-scheme: dark;
  --bg: ${THEME_BACKGROUNDS.sharingan};
  --fg: #f5eff0;
  --muted: #a99ea0;
  --border: #3b1a1f;
  --subtle: #1d1214;
  --accent: ${THEME_ACCENTS.sharingan};
  --shadow: 0 0 0 1px color-mix(in srgb, var(--accent) 35%, transparent),
    0 12px 36px color-mix(in srgb, var(--accent) 22%, transparent);
  background: radial-gradient(120% 80% at 0% 0%, color-mix(in srgb, var(--accent) 9%, transparent), transparent 60%), var(--bg);
}
.card[data-theme='sharingan'] .header { border-bottom-color: color-mix(in srgb, var(--accent) 45%, transparent); }
.card[data-theme='sharingan'] .provider-name { color: var(--fg); letter-spacing: 0.04em; text-transform: uppercase; font-size: 11px; }

/* A user-picked background (--bg, set inline): text and lines follow its lightness. */
.card[data-surface='light'] {
  color-scheme: light;
  --fg: #0f172a;
  --muted: color-mix(in srgb, #0f172a 62%, var(--bg));
  --border: color-mix(in srgb, #0f172a 14%, var(--bg));
  --subtle: color-mix(in srgb, #0f172a 6%, var(--bg));
}
.card[data-surface='dark'] {
  color-scheme: dark;
  --fg: #f1f5f9;
  --muted: color-mix(in srgb, #f1f5f9 62%, var(--bg));
  --border: color-mix(in srgb, #f1f5f9 16%, var(--bg));
  --subtle: color-mix(in srgb, #f1f5f9 8%, var(--bg));
}

/* The 4NTL eye: shown only in the Sharingan theme. It turns once anticlockwise as the card
   appears, and keeps turning (same way) while anything is loading. */
.eye { display: none; flex: none; width: 20px; height: 20px; }
.card[data-theme='sharingan'] .eye { display: block; }
.eye .iris { fill: var(--accent); stroke: #000; stroke-width: 1; }
.eye .band { fill: none; stroke: #0a0506; stroke-width: 2.3; }
.eye .pupil, .eye .blade { fill: #0a0506; }
.eye svg { animation: spin 0.8s cubic-bezier(.2, .7, .3, 1); }
.card:has([aria-busy='true']) .eye svg { animation: spin 0.9s linear infinite; }

@keyframes enter { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
@keyframes shimmer { from { background-position: 100% 0; } to { background-position: -100% 0; } }
@keyframes spin { to { transform: rotate(-360deg); } }

.header {
  display: flex; align-items: center; gap: 6px;
  padding: 8px 8px 8px 12px;
  border-bottom: 1px solid var(--border);
}
.header .icon-btn { width: 22px; }
.header .icon-btn + .icon-btn { margin-left: -4px; } /* buttons sit closer, so the indicator keeps its room */
.card:not(.inline) .header { cursor: grab; touch-action: none; }
.card.dragging, .card.dragging .header { cursor: grabbing; user-select: none; }
.title { flex: 1; min-width: 0; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ioc {
  flex: 1; min-width: 0;
  font: 12.5px/1.4 ui-monospace, 'Cascadia Mono', Consolas, 'SF Mono', monospace;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  user-select: all;
}
.type {
  flex: none;
  font-size: 10.5px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase;
  color: var(--muted);
  border: 1px solid var(--border); border-radius: 4px;
  padding: 0 5px;
}
.icon-btn {
  flex: none; display: inline-grid; place-items: center;
  width: 24px; height: 24px; padding: 0;
  border: 0; border-radius: 6px; background: transparent; color: var(--muted);
  cursor: pointer;
}
.icon-btn:hover { background: var(--subtle); color: var(--fg); }
.icon-btn:focus-visible, .btn:focus-visible, .choice:focus-visible, .link:focus-visible {
  outline: 2px solid var(--accent); outline-offset: 1px;
}
.icon-btn svg { fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.icon-btn.on, .icon-btn[aria-expanded='true'] { color: var(--accent); }
.icon-btn.on svg { fill: currentColor; }

.menu {
  position: absolute; top: 40px; right: 8px; z-index: 1;
  display: grid; min-width: 160px; padding: 4px;
  background: var(--bg); border: 1px solid var(--border); border-radius: 8px;
  box-shadow: 0 8px 24px light-dark(rgba(15, 23, 42, 0.16), rgba(0, 0, 0, 0.5));
}
.menu-item {
  font: inherit; text-align: left; padding: 6px 10px;
  border: 0; border-radius: 5px; background: transparent; color: var(--fg); cursor: pointer;
}
.menu-item:hover, .menu-item:focus-visible { background: var(--subtle); outline: none; }

.provider { padding: 10px 12px 12px; }
.provider + .provider { border-top: 1px solid var(--border); }
.provider-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.provider-name { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; font-size: 12px; color: var(--muted); }
.logo { flex: none; width: 14px; height: 14px; }
.logo-virustotal .logo-fill { fill: light-dark(#0b4dda, #6b8dff); }
.logo-abuseipdb .logo-ink { fill: var(--fg); }
.logo-abuseipdb .logo-ring { stroke: light-dark(#e00000, #ff4d4d); }
.logo-library .logo-stroke { fill: none; stroke: var(--muted); stroke-width: 1.5; stroke-linecap: round; }
.logo-urlscan .logo-stroke { fill: none; stroke: var(--accent); stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; }
.logo-abusech .logo-stroke { fill: none; stroke: light-dark(#b42318, #f97066); stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; }
.logo-hashlookup .logo-stroke { fill: none; stroke: light-dark(#067647, #47cd89); stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; }
.logo-echotrail .logo-stroke { fill: none; stroke: light-dark(#1f94d2, #4fb3ea); stroke-width: 1.4; stroke-linecap: round; }

.pill {
  font-size: 11px; font-weight: 700; letter-spacing: 0.02em;
  padding: 2px 8px; border-radius: 999px;
  background: var(--unknown-bg); color: var(--unknown-fg);
}
.v-malicious .pill { background: var(--malicious-bg); color: var(--malicious-fg); }
.v-suspicious .pill { background: var(--suspicious-bg); color: var(--suspicious-fg); }
.v-clean .pill { background: var(--clean-bg); color: var(--clean-fg); }

.headline { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0 6px; margin-top: 4px; }
.headline-value { font-size: 22px; font-weight: 700; line-height: 1.15; font-variant-numeric: tabular-nums; }
.v-malicious .headline-value { color: var(--malicious); }
.v-suspicious .headline-value { color: var(--suspicious); }
.v-clean .headline-value { color: var(--clean); }
.headline-caption { color: var(--muted); font-size: 12px; }

.gauge { height: 4px; margin-top: 6px; border-radius: 2px; background: var(--subtle); overflow: hidden; }
.gauge-fill { height: 100%; border-radius: 2px; background: var(--unknown); }
.v-malicious .gauge-fill { background: var(--malicious); }
.v-suspicious .gauge-fill { background: var(--suspicious); }
.v-clean .gauge-fill { background: var(--clean); }

.tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 8px; }
.tag { font-size: 11px; padding: 1px 6px; border-radius: 4px; background: var(--subtle); overflow-wrap: anywhere; }

.facts { display: grid; grid-template-columns: auto 1fr; gap: 3px 12px; margin: 8px 0 0; font-size: 12px; }
.facts dt { color: var(--muted); white-space: nowrap; }
.facts dd { margin: 0; overflow-wrap: anywhere; }

/* EchoTrail's ancestry: three short ranked lists side by side (the card is wider then). */
.lists { display: grid; grid-template-columns: repeat(auto-fit, minmax(128px, 1fr)); gap: 10px 14px; margin-top: 10px; }
.list-label { font-size: 10.5px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--muted); }
.list ol { list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: 2px; font-size: 12px; }
.list li { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; min-width: 0; }
.list-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font: 12px/1.4 ui-monospace, 'Cascadia Mono', Consolas, 'SF Mono', monospace; }
.list-detail { flex: none; color: var(--muted); font-variant-numeric: tabular-nums; }
.list.wide { grid-column: 1 / -1; } /* paths and hashes: long, so a full-width row each */
/* …and shown whole (wrapping), so a hash can be read, compared and selected for a lookup. */
.list.wide .list-name { white-space: normal; overflow-wrap: anywhere; }
.list.prose .list-name { font-family: inherit; font-size: 12px; font-weight: 400; }
/* "More details": the rest of a long record, folded away; it scrolls inside, the card grows a little. */
.more { margin-top: 10px; }
.more summary {
  display: inline-flex; align-items: center; gap: 4px; cursor: pointer; list-style: none;
  font-size: 11.5px; font-weight: 600; color: var(--accent); border-radius: 4px; padding: 1px 2px;
}
.more summary::-webkit-details-marker { display: none; }
.more summary::after { content: '▾'; font-size: 10px; transition: transform 120ms; }
.more[open] summary::after { transform: rotate(180deg); }
.more summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.more-body {
  max-height: 300px; overflow-y: auto; overscroll-behavior: contain; margin-top: 4px;
  scrollbar-width: thin; scrollbar-color: var(--muted) transparent;
  margin-right: -6px; padding-right: 6px;
  /* A soft shadow at an edge while there's more to scroll that way. */
  --edge: color-mix(in srgb, var(--fg) 22%, transparent);
  background:
    linear-gradient(var(--bg) 30%, transparent) top / 100% 24px no-repeat local,
    linear-gradient(transparent, var(--bg) 70%) bottom / 100% 24px no-repeat local,
    radial-gradient(farthest-side at 50% 0, var(--edge), transparent) top / 100% 8px no-repeat scroll,
    radial-gradient(farthest-side at 50% 100%, var(--edge), transparent) bottom / 100% 8px no-repeat scroll;
}
.more-body:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.card.inline .more-body { max-height: none; overflow: visible; }
/* urlscan.io's picture of the page. */
.shot { display: block; margin-top: 8px; border: 1px solid var(--border); border-radius: 6px; overflow: hidden; line-height: 0; }
.shot canvas { display: block; width: 100%; height: auto; }
.shot:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
/* While "Copy card as image" scrolls through the card: everything shown, the glow scrolls along. */
.card.capturing { scrollbar-width: none; background-attachment: local; }
.card.capturing .more-body { max-height: none; overflow: visible; }
.report-note { margin: 8px 0 0; font-size: 11.5px; color: var(--muted); }
.card.inline.wide { min-width: 460px; }

.message { margin: 6px 0 0; font-size: 12.5px; }
.foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 10px; min-height: 22px; }
.meta { color: var(--muted); font-size: 11.5px; }
.actions { display: flex; align-items: center; gap: 10px; margin-left: auto; }
.link { color: var(--accent); font-size: 12px; font-weight: 500; text-decoration: none; border-radius: 3px; }
.link:hover { text-decoration: underline; }
.btn {
  font: inherit; font-size: 12px; font-weight: 500;
  padding: 2px 10px; border: 1px solid var(--border); border-radius: 6px;
  background: var(--bg); color: var(--fg); cursor: pointer;
}
.btn:hover { background: var(--subtle); }
.btn.primary { background: var(--accent); border-color: var(--accent); color: var(--bg); font-weight: 600; }
.btn.primary:hover { filter: brightness(1.1); }

.banner {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 8px 12px; border-top: 1px solid var(--border);
  background: var(--subtle); color: var(--muted); font-size: 12px;
}
.note {
  margin: 0; padding: 8px 12px; border-top: 1px solid var(--border);
  background: var(--subtle); color: var(--fg); font-size: 12px;
}
.support {
  display: block; width: fit-content; margin: 0 12px 8px auto;
  color: var(--muted); font-size: 11px; text-decoration: none; border-radius: 3px;
}
.support:hover { color: var(--accent); }
.support:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.locked-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; margin-top: 10px; }

.skeleton { display: grid; gap: 6px; margin-top: 8px; }
.skeleton span {
  height: 10px; border-radius: 4px;
  background: linear-gradient(90deg, var(--subtle) 25%, var(--border) 50%, var(--subtle) 75%);
  background-size: 200% 100%;
  animation: shimmer 1.2s linear infinite;
}
.skeleton span:nth-child(1) { width: 45%; height: 18px; }
.skeleton span:nth-child(2) { width: 85%; }
.skeleton span:nth-child(3) { width: 65%; }

.notice { padding: 12px; }
.notice-text { margin: 0; color: var(--muted); }
.choices { list-style: none; margin: 8px 0 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; }
.choice {
  display: flex; align-items: center; gap: 8px; width: 100%;
  padding: 6px 8px; border: 1px solid var(--border); border-radius: 6px;
  background: var(--bg); color: var(--fg); cursor: pointer; text-align: left;
}
.choice:hover { background: var(--subtle); }

.ask { display: flex; gap: 6px; padding: 12px; }
.ask-input {
  flex: 1; min-width: 0;
  font: 12.5px/1.4 ui-monospace, 'Cascadia Mono', Consolas, 'SF Mono', monospace;
  padding: 4px 8px; border: 1px solid var(--border); border-radius: 6px;
  background: var(--bg); color: var(--fg);
}
.ask-input:focus-visible { outline: 2px solid var(--accent); outline-offset: 0; border-color: transparent; }

@media (prefers-reduced-motion: reduce) {
  .card, .skeleton span, .eye svg, .card:has([aria-busy='true']) .eye svg { animation: none; }
}
`;
