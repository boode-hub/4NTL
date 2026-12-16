/**
 * Regenerates the README media in docs/media: a picture of each feature, the
 * banner (hero.png) and the themes strip, set in the 4N look
 * (scripts/media/pages.mjs); an animated walkthrough (demo.gif) and an install
 * walkthrough (install.gif). The GIFs need ffmpeg on PATH.
 *
 *   npm run demo                                 everything
 *   node scripts/demo.mjs pictures demo.gif      only these (after npm run build:e2e)
 *
 * Uses the e2e build with made-up API responses, so no keys or quota are
 * needed and the results are always the same. E2E_BROWSER, if set, is the
 * Chromium-based browser to use instead of Playwright's Chromium. The
 * browser's own context menu can't be recorded by automation, so the pages
 * draw a look-alike with the same entries; everything after the click is the
 * real extension.
 */
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  frame,
  hero,
  LOG_LINE,
  PAGES,
  PHISH_DOMAIN,
  PHISH_PAGE,
  SIEM_LOG,
  themes,
} from './media/pages.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const extension = path.join(root, 'dist-e2e');
const media = path.join(root, 'docs', 'media');
const videoDir = path.join(root, '.cache', 'demo-video');
const DEMO_URL = 'http://4ntl.demo/';
const VIEWPORT = { width: 900, height: 560 };
/** README GIFs stay narrower than GitHub's README column on laptop screens. */
const GIF_WIDTH = 700;
/** Feature pictures: the page in a 1080 × 640 window, drawn at 1.5× so text stays sharp. */
const SCENE = { width: 1080, height: 640 };
const SCALE = 1.5;
/** The release build, for the install walkthrough (shows the real extension name). */
const releaseBuild = path.join(root, 'dist');
const RELEASES_URL = 'https://github.com/boode-hub/4NTL/releases/latest';
const BROWSER = process.env.E2E_BROWSER
  ? { executablePath: process.env.E2E_BROWSER }
  : { channel: 'chromium' };
const wanted = process.argv.slice(2);
const want = (name) => wanted.length === 0 || wanted.includes(name);

const fixture = async (name) =>
  JSON.parse(await readFile(path.join(root, 'tests', 'fixtures', name), 'utf8'));
const now = Math.floor(Date.now() / 1000);
/** The hash in the demo pages' log line. */
const HASH = '275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f';
/** abuse.ch's date format ("2026-12-08 09:14:02", UTC), `secondsAgo` before now. */
const abuseDate = (secondsAgo) =>
  new Date((now - secondsAgo) * 1000).toISOString().slice(0, 19).replace('T', ' ');
const DAY = 86_400;

// The phishing site the demo pages lead to (made up), as the providers would describe it.
const vtUrl = await fixture('virustotal/url.json');
Object.assign(vtUrl.data.attributes, {
  url: `https://${PHISH_DOMAIN}/statement`,
  last_final_url: `https://${PHISH_DOMAIN}/signin`,
  title: 'Contoso Bank · Sign in',
  last_analysis_date: now - 3600,
  last_analysis_stats: { harmless: 55, malicious: 11, suspicious: 1, undetected: 27, timeout: 0 },
});
const vtDomain = await fixture('virustotal/domain.json');
vtDomain.data.id = PHISH_DOMAIN;
Object.assign(vtDomain.data.attributes, {
  registrar: 'Example Registrar, LLC',
  creation_date: now - 3 * DAY,
  categories: { 'Vendor A': 'phishing', 'Vendor B': 'fraud' },
  reputation: -14,
  last_analysis_date: now - 3600,
  last_analysis_stats: { harmless: 51, malicious: 9, suspicious: 2, undetected: 32, timeout: 0 },
});
// The file in the demo pages' log line (made up): the same sample abuse.ch knows.
const vtFile = await fixture('virustotal/file.json');
vtFile.data.id = HASH;
Object.assign(vtFile.data.attributes, {
  meaningful_name: 'statement_0442.exe',
  type_description: 'Win32 EXE',
  size: 248_320,
  first_submission_date: now - 2 * DAY,
  popular_threat_classification: { suggested_threat_label: 'trojan.examplestealer' },
  last_analysis_date: now - 3600,
  last_analysis_stats: { harmless: 0, malicious: 52, suspicious: 1, undetected: 18, timeout: 0 },
});
const SCAN_ID = '0b2c6e57-1111-4c4e-9f0a-2d3c4b5a6f70';

/** [URL prefix, JSON body, or { png: base64 }]; anything else gets a 404. */
const ROUTES = [
  ['https://api.abuseipdb.com/', await fixture('abuseipdb/check.json')],
  ['https://www.virustotal.com/api/v3/ip_addresses/', await fixture('virustotal/ip.json')],
  ['https://www.virustotal.com/api/v3/files/', vtFile],
  // abuse.ch (made up): the sample in MalwareBazaar, and the C2 ThreatFox ties to it.
  // CIRCL hashlookup has no route, so it answers 404: not a known published file.
  [
    'https://mb-api.abuse.ch/',
    {
      query_status: 'ok',
      data: [
        {
          sha256_hash: HASH,
          signature: 'ExampleStealer',
          file_name: 'statement_0442.exe',
          file_type: 'exe',
          file_size: 248_320,
          first_seen: abuseDate(2 * 86_400),
          last_seen: abuseDate(5 * 3_600),
          tags: ['exe', 'stealer'],
          delivery_method: 'email_attachment',
          reporter: 'example_researcher',
        },
      ],
    },
  ],
  [
    'https://threatfox-api.abuse.ch/',
    {
      query_status: 'ok',
      data: [
        {
          id: 1234567,
          ioc: '185.220.101.4:443',
          threat_type_desc: 'Botnet C&C',
          malware_printable: 'ExampleStealer',
          confidence_level: 100,
          tags: ['c2'],
        },
        {
          id: 1234568,
          ioc: `${PHISH_DOMAIN}`,
          threat_type_desc: 'Payload delivery',
          malware_printable: 'ExampleStealer',
          confidence_level: 75,
        },
      ],
    },
  ],
  ['https://www.virustotal.com/api/v3/urls/', vtUrl],
  ['https://www.virustotal.com/api/v3/domains/', vtDomain],
  [
    'https://api.echotrail.io/',
    {
      process_name: 'rundll32.exe',
      description: 'Loads and runs 32-bit DLLs.',
      classification: { category: 'System', publisher: 'Microsoft Windows', is_lolbin: true },
      executions: { total: 912_345 },
      parents: {
        total: 912_345,
        top: [
          { name: 'svchost.exe', count: 611_271, percentage: 67 },
          { name: 'explorer.exe', count: 155_098, percentage: 17 },
          { name: 'msiexec.exe', count: 45_617, percentage: 5 },
        ],
      },
      children: { top: [{ name: 'conhost.exe', count: 1200 }] },
      grandparents: { top: [{ name: 'services.exe', count: 870_000 }] },
      paths: {
        total: 912_345,
        top: [
          { path: 'C:\\Windows\\System32', count: 902_301, percentage: 98.9 },
          { path: 'C:\\Windows\\SysWOW64', count: 10_036, percentage: 1.1 },
        ],
      },
      hashes: {
        top: [
          {
            sha256: '9f2c4b7e1a03d6c58e7b2f40c9d1a6e3b5f8072d4c1e9a3b6d0f5c27e8a14b93',
            count: 501_890,
            percentage: 55,
          },
        ],
      },
    },
  ],
  // The local library's sources, as their projects publish them (trimmed).
  [
    'https://lolbas-project.github.io/api/lolbas.json',
    [
      {
        Name: 'Rundll32.exe',
        Description: 'Used by Windows to execute dll files',
        Commands: [{ Usecase: 'Execute DLL file', MitreID: 'T1218.011', Category: 'Execute' }],
        Full_Path: [{ Path: 'C:\\Windows\\System32\\rundll32.exe' }],
        url: 'https://lolbas-project.github.io/lolbas/Binaries/Rundll32/',
      },
    ],
  ],
  [
    'https://www.loldrivers.io/api/drivers.json',
    [{ Id: '00561455-9da1-4f0c', Category: 'vulnerable driver', Tags: ['RTCore64.sys'] }],
  ],
  ['https://hijacklibs.net/api/hijacklibs.json', [{ Name: 'version.dll', Vendor: 'Microsoft' }]],
  ['https://urlscan.io/api/v1/search/', { results: [{ task: { uuid: SCAN_ID } }], total: 1 }],
  [
    'https://urlscan.io/api/v1/result/',
    {
      task: { uuid: SCAN_ID, time: new Date(Date.now() - 2 * 3600_000).toISOString() },
      page: {
        url: `https://${PHISH_DOMAIN}/signin`,
        title: 'Contoso Bank · Sign in',
        ip: '203.0.113.7',
        country: 'NL',
        asn: 'AS64500',
        asnname: 'EXAMPLE-HOSTING',
      },
      verdicts: { overall: { malicious: true, score: 100, brands: [{ name: 'Contoso Bank' }] } },
    },
  ],
];

/** Fake provider APIs inside the service worker, with latency so the loading state shows. */
async function installFakeApi(worker, delayMs, routes = ROUTES) {
  await worker.evaluate(
    ([table, delay]) => {
      globalThis.fetch = async (input) => {
        const url = input instanceof Request ? input.url : String(input);
        const route = table.find(([prefix]) => url.startsWith(prefix));
        await new Promise((resolve) => setTimeout(resolve, delay));
        if (route?.[1].png) {
          const bytes = Uint8Array.from(atob(route[1].png), (c) => c.charCodeAt(0));
          return new Response(bytes, { headers: { 'content-type': 'image/png' } });
        }
        return new Response(JSON.stringify(route ? route[1] : {}), {
          status: route ? 200 : 404,
          headers: { 'content-type': 'application/json' },
        });
      };
    },
    [routes, delayMs],
  );
}

/** Made-up keys in the right shapes, and Windows processes on: every feature shows. */
const KEYS = {
  virustotal: 'a'.repeat(64),
  abuseipdb: 'b'.repeat(80),
  urlscan: '01234567-89ab-cdef-0123-456789abcdef',
  echotrail: 'et_live_testkey12345',
  abusech: 'c'.repeat(48),
};
const SHARINGAN = { theme: 'sharingan', accent: '' };
/** `width`: the card's, as if dragged wider (0 = its normal width). */
/** `sources`: the extra sources switched on (urlscan.io always; the hash sources on request). */
const setSettings = (worker, appearance, width = 0, hashSources = false) =>
  worker.evaluate(
    ([apiKeys, value, w, on]) =>
      chrome.storage.local.set({
        'settings.v1': {
          apiKeys,
          appearance: { ...value, width: w },
          processes: true,
          enabled: { urlscan: true, abusech: on, hashlookup: on },
        },
      }),
    [KEYS, appearance, width, hashSources],
  );

/** Calls a test hook in the service worker (src/background/index.ts), e.g. a menu click. */
const hook = (worker, name, ...args) =>
  worker.evaluate(([fn, params]) => globalThis.__4ntl[fn](...params), [name, args]);

/** Windows processes are on: wait until the local library has downloaded. */
async function libraryReady(worker) {
  for (let tries = 0; tries < 100; tries++) {
    const ready = await worker.evaluate(async () => {
      const meta = (await chrome.storage.local.get('library.meta.v1'))['library.meta.v1'] ?? {};
      return Object.values(meta).filter((source) => source.updatedAt > 0).length;
    });
    if (ready === 3) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('The process library never downloaded.');
}

async function launch({ record = false, viewport = VIEWPORT, scale = 1 } = {}) {
  const context = await chromium.launchPersistentContext('', {
    ...BROWSER,
    viewport,
    deviceScaleFactor: scale,
    ...(record ? { recordVideo: { dir: videoDir, size: viewport } } : {}),
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  await context.route(`${DEMO_URL}**`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: PAGES[new URL(route.request().url()).pathname] ?? PAGES['/'],
    }),
  );
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  // Close the settings tab opened on install.
  await context.waitForEvent('page', { timeout: 3000 }).catch(() => undefined);
  for (const page of context.pages()) if (page.url().includes('options.html')) await page.close();
  return { context, worker };
}

const pause = (page, ms) => page.waitForTimeout(ms);

async function glide(page, x, y, steps = 18) {
  await page.mouse.move(x, y, { steps });
}

/** Drag-selects an element's text, the way a person would. */
async function dragSelect(page, selector) {
  const box = await page.locator(selector).boundingBox();
  const y = box.y + Math.min(box.height / 2, 11);
  await glide(page, box.x - 1, y);
  await page.mouse.down();
  await glide(page, box.x + box.width - 2, box.y + box.height - 9, 24);
  await page.mouse.up();
  await page.locator(selector).selectText(); // normalise the exact range
}

/** Right-clicks a link and picks 4NTL → Check this link. */
async function useLinkMenu(page, worker, selector) {
  const link = page.locator(selector);
  const box = await link.boundingBox();
  const href = await link.evaluate((a) => a.href);
  await glide(page, box.x + box.width / 2, box.y + box.height / 2, 22);
  await pause(page, 300);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
  await pause(page, 500);
  const entry = await page.locator('#ntl-link').boundingBox();
  await glide(page, entry.x + 40, entry.y + entry.height / 2, 14);
  await pause(page, 450);
  const check = await page.locator('#lsub [data-check]').boundingBox();
  await glide(page, check.x + 10, entry.y + entry.height / 2, 8);
  await glide(page, check.x + 40, check.y + check.height / 2, 8);
  await pause(page, 350);
  await page.evaluate(() => window.closeMenu());
  await hook(worker, 'simulateLinkClick', DEMO_URL, href);
}

async function useMenu(page, worker, selection, scope) {
  const { x, y } = await page.evaluate(() => {
    const r = getSelection().getRangeAt(0).getBoundingClientRect();
    return { x: r.right - 30, y: r.bottom - 6 };
  });
  await glide(page, x, y, 10);
  await page.mouse.click(x, y, { button: 'right' });
  await pause(page, 500);
  const entry = await page.locator('#ntl').boundingBox();
  await glide(page, entry.x + 40, entry.y + entry.height / 2, 12);
  await pause(page, 450);
  const target = await page.locator(`#sub [data-scope="${scope}"]`).boundingBox();
  await glide(page, target.x + 10, entry.y + entry.height / 2, 8);
  await glide(page, target.x + 30, target.y + target.height / 2, 10);
  await pause(page, 350);
  await page.evaluate(() => window.closeMenu());
  await hook(worker, 'simulateMenuClick', DEMO_URL, selection, scope);
}

async function recordWalkthrough() {
  const { context, worker } = await launch({ record: true });
  await installFakeApi(worker, 1100);
  await setSettings(worker, SHARINGAN);
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(DEMO_URL);
  await page.mouse.move(520, 120);
  const sceneStart = Date.now();

  await pause(page, 700);
  await dragSelect(page, '#ip');
  await pause(page, 400);
  await useMenu(page, worker, '185.220.101.4', 'all');
  await pause(page, 3600);
  const link = page.locator('x-4ntl-card [data-provider="virustotal"] .link');
  const linkBox = await link.boundingBox();
  await glide(page, linkBox.x + 20, linkBox.y + 8, 20);
  await pause(page, 900);
  await page.keyboard.press('Escape');
  await pause(page, 600);

  await dragSelect(page, '#log');
  await pause(page, 400);
  await useMenu(page, worker, LOG_LINE, 'all');
  await pause(page, 1300);
  const choice = page.locator('x-4ntl-card .choice').nth(2);
  const choiceBox = await choice.boundingBox();
  await glide(page, choiceBox.x + 60, choiceBox.y + choiceBox.height / 2, 20);
  await pause(page, 300);
  await choice.click();
  await pause(page, 3000);
  await page.keyboard.press('Escape');
  await pause(page, 500);

  await useLinkMenu(page, worker, '#dl');
  await pause(page, 3000);
  await page.keyboard.press('Escape');
  await pause(page, 500);

  const clip = await finishClip(page, sceneStart);
  await context.close();
  return clip;
}

/** Closes a recorded page and returns its video, trimmed to start at the scene. */
async function finishClip(page, sceneStart) {
  const sceneSeconds = (Date.now() - sceneStart) / 1000;
  await page.close();
  const video = await page.video().path();
  const duration = Number(
    execFileSync('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'csv=p=0',
      video,
    ]),
  );
  return { video, start: Math.max(0, duration - sceneSeconds) };
}

/** Joins clips and encodes a palette-optimised looping GIF. */
function toGif(clips, output) {
  const inputs = clips.flatMap(({ video, start }) => ['-ss', start.toFixed(2), '-i', video]);
  const join =
    clips.length > 1
      ? `${clips.map((_, i) => `[${i}:v]`).join('')}concat=n=${clips.length}:v=1:a=0,`
      : '';
  const encode = `fps=12,scale=${GIF_WIDTH}:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff:max_colors=200[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`;
  execFileSync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    ...inputs,
    '-filter_complex',
    join + encode,
    '-loop',
    '0',
    output,
  ]);
}

/**
 * Caption bar, visible cursor and click ripples for pages we don't own (GitHub,
 * the browser's extensions page). Runs inside the page; self-contained.
 */
function installOverlay() {
  if (document.getElementById('demo-overlay')) return;
  const ns = 'http://www.w3.org/2000/svg';
  const cursor = document.createElementNS(ns, 'svg');
  cursor.setAttribute('viewBox', '0 0 22 22');
  cursor.setAttribute('width', '22');
  cursor.setAttribute('height', '22');
  const arrow = document.createElementNS(ns, 'path');
  arrow.setAttribute('d', 'M3 2l0 16 4.2-3.9 2.7 6.1 2.6-1.1-2.7-6 5.7-.3z');
  arrow.setAttribute('fill', '#111');
  arrow.setAttribute('stroke', '#fff');
  arrow.setAttribute('stroke-width', '1.3');
  cursor.append(arrow);
  Object.assign(cursor.style, {
    position: 'fixed',
    left: '-40px',
    top: '-40px',
    zIndex: '2147483647',
    pointerEvents: 'none',
  });

  const bar = document.createElement('div');
  bar.id = 'demo-overlay';
  Object.assign(bar.style, {
    position: 'fixed',
    left: '50%',
    bottom: '16px',
    transform: 'translateX(-50%)',
    zIndex: '2147483646',
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '10px 18px 10px 10px',
    borderRadius: '12px',
    background: 'rgba(13, 10, 11, 0.94)',
    color: '#fff',
    font: '600 16px/1.3 "Segoe UI", system-ui, sans-serif',
    boxShadow: '0 8px 28px rgba(0, 0, 0, 0.35)',
    pointerEvents: 'none',
    whiteSpace: 'nowrap',
  });
  const badge = document.createElement('span');
  Object.assign(badge.style, {
    display: 'inline-grid',
    placeItems: 'center',
    width: '28px',
    height: '28px',
    borderRadius: '50%',
    background: '#ff2d3d',
    font: '700 15px system-ui',
  });
  const text = document.createElement('span');
  bar.append(badge, text);
  document.documentElement.append(bar, cursor);

  const ripple = (x, y) => {
    const ring = document.createElement('div');
    Object.assign(ring.style, {
      position: 'fixed',
      left: `${x - 14}px`,
      top: `${y - 14}px`,
      width: '28px',
      height: '28px',
      borderRadius: '50%',
      border: '3px solid #ff2d3d',
      zIndex: '2147483645',
      pointerEvents: 'none',
      transition: 'transform 0.45s, opacity 0.45s',
    });
    document.documentElement.append(ring);
    requestAnimationFrame(() =>
      Object.assign(ring.style, { transform: 'scale(1.9)', opacity: '0' }),
    );
    setTimeout(() => ring.remove(), 500);
  };
  addEventListener(
    'mousemove',
    (event) => {
      cursor.style.left = `${event.clientX - 2}px`;
      cursor.style.top = `${event.clientY - 1}px`;
    },
    true,
  );
  addEventListener('mousedown', (event) => ripple(event.clientX, event.clientY), true);
  window.__ripple = ripple;
  window.__caption = (step, words) => {
    badge.textContent = step;
    text.textContent = words;
  };
}

async function caption(page, step, words) {
  await page.evaluate(installOverlay);
  await page.evaluate(([n, t]) => window.__caption(n, t), [String(step), words]);
}

/** Moves the visible cursor onto an element and returns its centre. */
async function glideTo(page, locator, steps = 20) {
  const box = await locator.boundingBox();
  const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await glide(page, centre.x, centre.y, steps);
  return centre;
}

/**
 * Install walkthrough on the real Releases page and the browser's real
 * extensions page. The download bar and the folder picker are browser UI that
 * can't be recorded, so the captions say what happens there.
 */
async function recordInstall() {
  const recorded = (extra) => ({
    ...BROWSER,
    viewport: VIEWPORT,
    recordVideo: { dir: videoDir, size: VIEWPORT },
    ...extra,
  });

  // Before: nothing installed yet.
  const before = await chromium.launchPersistentContext(
    '',
    recorded({ ignoreDefaultArgs: ['--disable-extensions'] }),
  );
  const page = before.pages()[0] ?? (await before.newPage());
  await page.goto(RELEASES_URL);
  const zip = page.locator('a[href$=".zip"]', { hasText: '4ntl-v' });
  await zip.waitFor({ timeout: 30_000 });
  await zip.evaluate((link) => link.scrollIntoView({ block: 'center' }));
  await caption(page, 1, 'Download 4ntl-vX.Y.Z.zip from Releases, then unzip it');
  await page.mouse.move(450, 120);
  const startBefore = Date.now();
  await pause(page, 900);
  await glideTo(page, zip, 26);
  await pause(page, 500);
  await page.mouse.down();
  await page.mouse.up();
  await pause(page, 1700);

  await page.goto('chrome://extensions');
  await caption(page, 2, 'Open brave://extensions  (or chrome:// · edge://extensions)');
  await page.mouse.move(450, 300);
  await pause(page, 2000);
  await caption(page, 3, 'Turn on Developer mode → Load unpacked → pick the folder');
  await glideTo(page, page.locator('#devMode'), 24);
  await pause(page, 400);
  await page.locator('#devMode').click();
  await pause(page, 900);
  const load = await glideTo(page, page.locator('#loadUnpacked'), 20);
  await pause(page, 400);
  await page.evaluate(([x, y]) => window.__ripple(x, y), [load.x, load.y]);
  await pause(page, 1800);
  const first = await finishClip(page, startBefore);
  await before.close();

  // After: the folder is loaded.
  const after = await chromium.launchPersistentContext(
    '',
    recorded({
      args: [`--disable-extensions-except=${releaseBuild}`, `--load-extension=${releaseBuild}`],
    }),
  );
  const worker = after.serviceWorkers()[0] ?? (await after.waitForEvent('serviceworker'));
  const done = after.pages()[0] ?? (await after.newPage());
  await done.goto('chrome://extensions');
  await done.locator('#devMode').click();
  await pause(done, 600);
  await caption(done, 4, 'Done: 4NTL is installed');
  await done.mouse.move(450, 120);
  const startAfter = Date.now();
  await glideTo(done, done.locator('extensions-item').first(), 22);
  await pause(done, 1900);
  await done.goto(`chrome-extension://${new URL(worker.url()).host}/options.html`);
  await caption(done, 5, 'Paste your API keys, press Test, and you are ready');
  await done.mouse.move(450, 120);
  await glideTo(done, done.locator('#key-virustotal'), 22);
  await pause(done, 2400);
  const second = await finishClip(done, startAfter);
  await after.close();
  return [first, second];
}

/** A saved list as built up during an investigation. */
function seedSavedList(worker) {
  const at = Date.now();
  const saved = (value, type, verdict, country, summary, minutesAgo) => ({
    value,
    type,
    verdict,
    country,
    summary,
    savedAt: at - minutesAgo * 60_000,
  });
  return worker.evaluate(
    (list) => chrome.storage.local.set({ 'savedList.v1': list }),
    [
      saved(
        '185.220.101.4',
        'ipv4',
        'malicious',
        '🇩🇪 Germany (DE)',
        'AbuseIPDB: Malicious 100% · VirusTotal: Malicious 14 / 94',
        2,
      ),
      saved(PHISH_DOMAIN, 'domain', 'malicious', '', 'VirusTotal: Malicious 9 / 94', 6),
      saved(
        '45.155.205.233',
        'ipv4',
        'malicious',
        '🇷🇺 Russia (RU)',
        'AbuseIPDB: Malicious 96% · VirusTotal: Malicious 9 / 94',
        9,
      ),
      saved(
        '275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f',
        'sha256',
        'malicious',
        '',
        'VirusTotal: Malicious 62 / 72',
        14,
      ),
      saved(
        '103.145.13.70',
        'ipv4',
        'malicious',
        '🇻🇳 Vietnam (VN)',
        'AbuseIPDB: Malicious 88% · VirusTotal: Malicious 6 / 94',
        25,
      ),
      saved(
        '2a03:2880:f12f:83:face:b00c:0:25de',
        'ipv6',
        'clean',
        '🇺🇸 United States (US)',
        'AbuseIPDB: Clean 0% · VirusTotal: Clean 0 / 94',
        44,
      ),
    ],
  );
}

/** A framed picture of each feature, the banner and the themes strip. */
async function pictures() {
  const { context, worker } = await launch({ viewport: SCENE, scale: SCALE });
  const page = context.pages()[0] ?? (await context.newPage());
  const card = page.locator('x-4ntl-card .card');
  const verdict = (provider) =>
    card.locator(`[data-provider="${provider}"][data-verdict]`).waitFor();
  const extensionPage = (file) => `chrome-extension://${new URL(worker.url()).host}/${file}`;

  // urlscan.io pictures a page with a screenshot: take one of the made-up phishing page.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.setContent(PHISH_PAGE);
  const phish = (await page.screenshot({ scale: 'css' })).toString('base64');
  await page.setViewportSize(SCENE);
  await installFakeApi(worker, 0, [...ROUTES, ['https://urlscan.io/screenshots/', { png: phish }]]);
  await setSettings(worker, SHARINGAN);
  await libraryReady(worker);

  /** Opens a demo page with 4NTL's card already in it, so it opens where you right-click. */
  const open = async (pathname, scheme = 'light') => {
    const url = new URL(pathname, DEMO_URL).href;
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto(url);
    await hook(worker, 'simulateMenuClick', url, '8.8.8.8', 'virustotal');
    await card.waitFor();
    await page.keyboard.press('Escape');
    await card.waitFor({ state: 'hidden' });
    return url;
  };
  /** Right-clicks like a person: the card opens beside that point. */
  const rightClick = async ({ x, y }, keepMenu = false) => {
    await page.mouse.move(x, y, { steps: 4 });
    await page.mouse.click(x, y, { button: 'right' });
    if (!keepMenu) await page.evaluate(() => window.closeMenu());
  };
  /** Selects an element's text; returns the end of the selection, where you'd right-click. */
  const select = async (selector) => {
    await page.locator(selector).selectText();
    return page.evaluate(() => {
      const rects = getSelection().getRangeAt(0).getClientRects();
      const last = rects[rects.length - 1];
      return { x: last.right - 6, y: last.top + last.height / 2 };
    });
  };
  const centre = async (selector) => {
    const box = await page.locator(selector).boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const lookUp = async (pathname, selector, text, scheme) => {
    const url = await open(pathname, scheme);
    await rightClick(await select(selector));
    await hook(worker, 'simulateMenuClick', url, text, 'all');
    return url;
  };

  const studio = await context.newPage();
  const render = async (html, file, size, fullPage = false) => {
    await studio.setViewportSize(size);
    await studio.setContent(html);
    await studio.evaluate(() => document.fonts.ready);
    await studio.screenshot({ path: path.join(media, file), fullPage });
  };

  const INCIDENT = 'soc.example/incidents/2026-1027';
  const MAIL = 'mail.example/inbox/48213';
  let heroCard;
  const scenes = [
    {
      file: 'menu.png',
      label: 'One menu entry',
      hint: 'select · right-click · 4NTL',
      url: INCIDENT,
      async show() {
        await open('/');
        await rightClick(await select('#logip'), true);
        const ntl = await centre('#ntl');
        await page.mouse.move(ntl.x, ntl.y, { steps: 4 });
        const item = await page.locator('#sub [data-scope="all"]').boundingBox();
        await page.mouse.move(item.x + 10, ntl.y, { steps: 4 });
        await page.mouse.move(item.x + 70, item.y + item.height / 2, { steps: 4 });
      },
    },
    {
      file: 'lookup.png',
      label: 'Right-click lookup',
      hint: 'AbuseIPDB + VirusTotal, beside your cursor',
      url: INCIDENT,
      async show() {
        await lookUp('/', '#ip', '185.220.101.4');
        await verdict('abuseipdb');
        await verdict('virustotal');
        await pause(page, 300);
        heroCard = await card.screenshot();
      },
    },
    {
      file: 'picker.png',
      label: 'Reads analyst text',
      hint: 'defanged · ip:port · key=value · pick one',
      url: 'siem.example/search?q=host%3DWS-0442',
      async show() {
        await lookUp('/siem', '#raw', SIEM_LOG, 'dark');
        await card.locator('.choice').first().waitFor();
      },
    },
    {
      file: 'link.png',
      label: 'Check any link',
      hint: 'Safe Links and other wrappers unwrapped',
      url: MAIL,
      width: 460,
      async show() {
        const url = await open('/mail');
        await rightClick(await centre('#wrapped'));
        const href = await page.locator('#wrapped').evaluate((a) => a.href);
        await hook(worker, 'simulateLinkClick', url, href);
        await verdict('virustotal');
      },
    },
    {
      file: 'button.png',
      label: 'JavaScript-only buttons',
      hint: 'caught when clicked, never opened',
      url: MAIL,
      width: 460,
      async show() {
        const url = await open('/mail');
        await rightClick(await centre('#verify'));
        await hook(worker, 'simulateLinkClick', url, `${url}#`);
        await card.getByText('Click it to check where it goes').waitFor();
        await page.locator('#verify').click();
        await verdict('virustotal');
      },
    },
    {
      file: 'urlscan.png',
      label: 'urlscan.io on request',
      hint: 'latest scan and a picture of the page, no visit',
      url: MAIL,
      width: 460,
      async show() {
        await lookUp('/mail', '#sender', PHISH_DOMAIN);
        const section = card.locator('[data-provider="urlscan"]');
        await section.getByRole('button', { name: 'Check urlscan.io' }).click();
        await section.locator('a.shot canvas').waitFor();
        // The card scrolls inside: show all of the urlscan.io part (brand, final URL, IP…).
        await section.evaluate((el) => el.scrollIntoView({ block: 'end' }));
        await page.mouse.move(...Object.values(await select('#sender')), { steps: 4 });
      },
    },
    {
      file: 'processes.png',
      label: 'Windows processes',
      hint: 'LOLBAS · LOLDrivers · HijackLibs · EchoTrail',
      url: 'edr.example/alerts/8841',
      async show() {
        await lookUp('/edr', '#proc', 'rundll32.exe', 'dark');
        await card.locator('[data-provider="echotrail"] .headline-value').waitFor();
        await card.locator('[data-provider="library"] .pill').first().waitFor();
      },
    },
    {
      file: 'hashes.png',
      label: 'File hashes, more sources',
      hint: 'MalwareBazaar · ThreatFox · CIRCL hashlookup, when switched on',
      url: INCIDENT,
      hashSources: true,
      width: 460,
      async show() {
        await lookUp('/', '#loghash', HASH, 'dark');
        await card.locator('[data-provider="abusech"] .headline-value').waitFor();
        await verdict('hashlookup');
        await verdict('virustotal');
        // The card scrolls inside: show abuse.ch and CIRCL hashlookup whole.
        await card
          .locator('[data-provider="hashlookup"]')
          .evaluate((el) => el.scrollIntoView({ block: 'end' }));
      },
    },
    {
      file: 'pinned.png',
      label: 'Pin to compare',
      hint: 'pin a card · it stays while you check the next',
      url: INCIDENT,
      async show() {
        const url = await lookUp('/', '#logip', '185.220.101.4');
        const first = card.first();
        await first.locator('[data-provider="virustotal"][data-verdict]').waitFor();
        await first.getByRole('button', { name: 'Pin card' }).click();
        // Drag the pinned card aside by its header.
        const head = await first.locator('.header .type').boundingBox();
        await page.mouse.move(head.x - 20, head.y + head.height / 2, { steps: 2 });
        await page.mouse.down();
        await page.mouse.move(150, 300, { steps: 8 });
        await page.mouse.up();
        await rightClick(await select('#loghash'));
        await hook(worker, 'simulateMenuClick', url, HASH, 'all');
        await card.nth(1).locator('[data-provider="virustotal"][data-verdict]').waitFor();
        await pause(page, 300);
      },
    },
    {
      file: 'typing.png',
      label: 'Type or paste',
      hint: 'right-click anywhere, or the toolbar icon',
      url: INCIDENT,
      async show() {
        const url = await open('/');
        await rightClick({ x: 330, y: 480 }); // empty space
        await hook(worker, 'simulateAskClick', url);
        await card.locator('.ask-input').waitFor();
        await page.keyboard.type('45.155.205[.]233');
      },
    },
    {
      file: 'copy.png',
      label: 'Copy · save',
      hint: 'the indicator, the card as a picture, or the details',
      url: INCIDENT,
      async show() {
        await lookUp('/', '#ip', '185.220.101.4', 'dark');
        await verdict('virustotal');
        await card.getByRole('button', { name: 'Save to list' }).click();
        await card.getByRole('button', { name: 'Copy…' }).click();
      },
    },
    {
      file: 'list.png',
      label: 'Saved list',
      hint: 'filter · copy indicators · download CSV',
      url: '4NTL · Saved list',
      async show() {
        await seedSavedList(worker);
        await page.emulateMedia({ colorScheme: 'dark' });
        await page.goto(extensionPage('list.html'));
        await page.locator('#rows tr').nth(5).waitFor();
      },
    },
    {
      file: 'settings.png',
      label: 'Settings',
      hint: 'VirusTotal and AbuseIPDB first · switch on more sources',
      url: '4NTL · Settings',
      hashSources: true,
      async show() {
        await page.goto(extensionPage('options.html'));
        await page.locator('#key-virustotal').waitFor();
        await page.locator('#on-abusech:checked').waitFor();
        await page.locator('#sources-title').evaluate((el) => {
          el.scrollIntoView({ block: 'start' });
          window.scrollBy(0, -24);
        });
      },
    },
  ];
  const size = { width: SCENE.width + 120, height: SCENE.height + 144 };
  // `node scripts/demo.mjs pictures hashes.png`: only those scenes (no themes or banner).
  const only = scenes.filter((scene) => wanted.includes(scene.file));
  for (const scene of only.length > 0 ? only : scenes) {
    // In front, or the card's fade-in waits for the next frame and is pictured half-done.
    await page.bringToFront();
    await setSettings(worker, SHARINGAN, scene.width, scene.hashSources);
    await scene.show();
    await pause(page, 300);
    await render(frame({ ...scene, ...SCENE, shot: await page.screenshot() }), scene.file, size);
    console.log(`Wrote docs/media/${scene.file}.`);
  }

  if (only.length > 0) {
    await context.close();
    return;
  }
  const looks = [
    ['Light', 'light', { theme: 'light', accent: '' }],
    ['Dark', 'dark', { theme: 'dark', accent: '' }],
    ['Sharingan', 'dark', { theme: 'sharingan', accent: '' }],
    ['Any accent', 'dark', { theme: 'sharingan', accent: '#8b5cf6' }],
  ];
  const cards = [];
  await page.bringToFront();
  for (const [name, scheme, appearance] of looks) {
    await setSettings(worker, appearance);
    await lookUp('/', '#ip', '185.220.101.4', scheme);
    await verdict('abuseipdb');
    await verdict('virustotal');
    await pause(page, 300);
    cards.push({ name, shot: await card.screenshot() });
  }
  await render(themes(cards), 'themes.png', { width: 1200, height: 600 }, true);

  const logo = path.join(root, '.cache', 'logo');
  execFileSync(process.execPath, [
    path.join(root, 'scripts', 'make-icons.mjs'),
    logo,
    '--svg',
    '128',
  ]);
  const eye = await readFile(path.join(logo, 'icon-128.svg'), 'utf8');
  await render(hero({ eye, card: heroCard }), 'hero.png', { width: 1280, height: 440 });
  await context.close();
}

await mkdir(media, { recursive: true });
if (want('pictures')) {
  await pictures();
  console.log('Pictures written to docs/media.');
}
await rm(videoDir, { recursive: true, force: true });
for (const [file, record] of [
  ['demo.gif', async () => [await recordWalkthrough()]],
  ['install.gif', recordInstall],
]) {
  if (!want(file)) continue;
  const clips = await record();
  try {
    toGif(clips, path.join(media, file));
    console.log(`Wrote docs/media/${file}.`);
  } catch (error) {
    console.warn(`Skipped ${file} (ffmpeg needed on PATH): ${error.message}`);
  }
}
