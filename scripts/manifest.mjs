/**
 * Single source of truth for manifest.json. Generated at build time so that
 * per-edition differences (free, store, e2e) live in one place. One manifest serves
 * Chromium and Firefox: each browser ignores the other's keys.
 */

const API_HOSTS = ['https://www.virustotal.com', 'https://api.abuseipdb.com'];
/** Store edition: ExtensionPay (Stripe) handles the paid unlock. */
const PAYMENT_HOST = 'https://extensionpay.com';
/**
 * Windows processes: EchoTrail and the open-source library sources. Optional,
 * asked for only when the user switches Windows processes on.
 */
const PROCESS_HOSTS = [
  'https://api.echotrail.io',
  'https://lolbas-project.github.io',
  'https://www.loldrivers.io',
  'https://hijacklibs.net',
  'https://winbindex.m417z.com',
];

/**
 * Extra sources, each asked for when the user switches it on in the settings:
 * abuse.ch (MalwareBazaar, ThreatFox), CIRCL hashlookup and urlscan.io.
 */
const SOURCE_HOSTS = [
  'https://mb-api.abuse.ch',
  'https://threatfox-api.abuse.ch',
  'https://hashlookup.circl.lu',
  'https://urlscan.io',
];

const ICONS = {
  16: 'icons/icon-16.png',
  32: 'icons/icon-32.png',
  48: 'icons/icon-48.png',
  128: 'icons/icon-128.png',
};

/** Firefox needs a fixed add-on ID; it's also the AMO listing's identity. */
export const GECKO_ID = '4ntl@boode-hub';

/**
 * @param {{ version: string, e2e?: boolean, store?: boolean }} options
 * @returns {chrome.runtime.ManifestV3}
 */
export function createManifest({ version, e2e = false, store = false }) {
  const hosts = store ? [...API_HOSTS, PAYMENT_HOST] : API_HOSTS;
  return {
    manifest_version: 3,
    name: e2e ? '4NTL (e2e)' : '4NTL – Threat Intel Lookup',
    short_name: '4NTL',
    version,
    description:
      'Select an IP, hash, domain, URL or process, right-click, and see VirusTotal, AbuseIPDB, abuse.ch and more where you are.',
    minimum_chrome_version: '123',
    // Chromium ignores this block.
    browser_specific_settings: {
      gecko: {
        id: GECKO_ID,
        // 140 (ESR): MV3 scripting in the page's world, storage.session, popovers,
        // light-dark(), and the data-collection consent shown at install.
        strict_min_version: '140.0',
        data_collection_permissions: { required: ['websiteContent', 'authenticationInfo'] },
      },
      // Firefox for Android got data_collection_permissions in 142.
      gecko_android: { strict_min_version: '142.0' },
    },
    icons: ICONS,
    // Toolbar icon: a popup to type (or paste) an IP, domain, URL or hash.
    action: {
      default_title: '4NTL – look up an IP, domain or hash',
      default_icon: ICONS,
      default_popup: 'result.html',
    },
    // Chromium runs the service worker and ignores "scripts" (121+); Firefox runs
    // "scripts" as an event page and ignores "service_worker".
    background: { service_worker: 'background.js', scripts: ['background.js'], type: 'module' },
    options_ui: { page: 'options.html', open_in_tab: true },
    // activeTab + scripting: the UI is injected only into the tab the user acts on,
    // so the extension never needs "read and change all your data on all websites".
    permissions: ['contextMenus', 'storage', 'activeTab', 'scripting'],
    host_permissions: [
      ...hosts.map((origin) => `${origin}/*`),
      // The e2e harness drives the extension without real user gestures, so activeTab
      // is never granted there. Release builds must never contain this.
      ...(e2e ? ['<all_urls>'] : []),
    ],
    // Off unless the user turns on "Work inside embedded frames" in the settings:
    // lets 4NTL read selections and links in frames from other sites (some consoles).
    // Windows processes and the extra sources: asked for when switched on in the settings.
    optional_host_permissions: [
      '<all_urls>',
      ...[...PROCESS_HOSTS, ...SOURCE_HOSTS].map((origin) => `${origin}/*`),
    ],
    // Store edition: ExtensionPay's script on its own site tells 4NTL about a purchase.
    ...(store
      ? {
          content_scripts: [
            { matches: [`${PAYMENT_HOST}/*`], js: ['ExtPay.js'], run_at: 'document_start' },
          ],
        }
      : {}),
    // Type "4ntl" + space in the address bar, then an IP, hash, domain or link.
    omnibox: { keyword: '4ntl' },
    commands: {
      'lookup-selection': {
        suggested_key: { default: 'Alt+Shift+L' },
        description: 'Look up the selected text on all providers',
      },
    },
    content_security_policy: {
      extension_pages: [
        "default-src 'none'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self'",
        `connect-src ${[...hosts, ...PROCESS_HOSTS, ...SOURCE_HOSTS].join(' ')}`,
        "base-uri 'none'",
        "form-action 'none'",
      ].join('; '),
    },
  };
}
