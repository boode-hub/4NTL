/**
 * urlscan.io: only on request. With a key, a domain's card shows a "Check urlscan.io"
 * button and nothing is sent to urlscan.io until it's pressed; then the latest past
 * scan shows, with a picture of the page. Without a key, there's no button at all.
 */
import type { Page } from '@playwright/test';
import { ABUSE_KEY, expect, fixture, PAGE_URL, test, VT_KEY } from './fixtures';

const UUID = '0b2c6e57-1111-4c4e-9f0a-2d3c4b5a6f70';
const URLSCAN_KEY = '01234567-89ab-cdef-0123-456789abcdef';
/** A 1×1 PNG: the screenshot. */
const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const card = (page: Page) => page.locator('x-4ntl-card .card');

test.beforeEach(async ({ page, api }) => {
  await api.routes([
    {
      prefix: 'https://www.virustotal.com/',
      responses: [{ status: 200, body: fixture('virustotal/domain.json') }],
    },
    {
      prefix: 'https://urlscan.io/api/v1/search/',
      responses: [{ status: 200, body: { results: [{ task: { uuid: UUID } }], total: 1 } }],
    },
    {
      prefix: 'https://urlscan.io/api/v1/result/',
      responses: [
        {
          status: 200,
          body: {
            task: { uuid: UUID, time: new Date().toISOString() },
            page: { url: 'https://evil.example/signin', ip: '203.0.113.7', country: 'NL' },
            verdicts: { overall: { malicious: true, score: 100, brands: [{ name: 'Microsoft' }] } },
          },
        },
      ],
    },
    {
      prefix: 'https://urlscan.io/screenshots/',
      responses: [{ status: 200, bytes: PNG, headers: { 'content-type': 'image/png' } }],
    },
  ]);
  await page.goto(PAGE_URL);
});

test('with a key: urlscan.io waits for its button, then shows the past scan and its picture', async ({
  page,
  settings,
  menuClick,
  api,
}) => {
  await settings({ apiKeys: { virustotal: VT_KEY, abuseipdb: ABUSE_KEY, urlscan: URLSCAN_KEY } });
  await menuClick('evil.example', 'all');
  await expect(card(page).locator('[data-provider="virustotal"][data-verdict]')).toBeVisible();
  const section = card(page).locator('[data-provider="urlscan"]');
  await expect(section.getByRole('button', { name: 'Check urlscan.io' })).toBeVisible();
  // Nothing went to urlscan.io on its own.
  expect((await api.calls()).some((call) => call.url.includes('urlscan.io'))).toBe(false);

  await section.getByRole('button', { name: 'Check urlscan.io' }).click();
  await expect(section).toHaveAttribute('data-verdict', 'malicious');
  await expect(section.locator('.tag')).toHaveText(['Targets Microsoft']);
  await expect(section.getByRole('button', { name: 'Scan again' })).toBeVisible();
  const shot = section.locator('a.shot');
  await expect(shot).toHaveAttribute('href', `https://urlscan.io/screenshots/${UUID}.png`);
  await expect
    .poll(() => shot.locator('canvas').evaluate((canvas: HTMLCanvasElement) => canvas.width))
    .toBe(1);
  const calls = await api.calls();
  expect(calls.filter((call) => call.url.includes('urlscan.io/api/'))).toHaveLength(2);
  expect(calls.find((call) => call.url.includes('/search/'))?.headers['API-Key']).toBe(URLSCAN_KEY);
});

test('without a key: no urlscan.io button', async ({ page, settings, menuClick }) => {
  await settings({ apiKeys: { virustotal: VT_KEY, abuseipdb: ABUSE_KEY } });
  await menuClick('evil.example', 'all');
  await expect(card(page).locator('[data-provider="virustotal"][data-verdict]')).toBeVisible();
  await expect(card(page).locator('[data-provider="urlscan"]')).toHaveCount(0);
});

test('hostile text from urlscan.io stays text, never reads backwards, never spills out', async ({
  page,
  settings,
  menuClick,
  api,
}) => {
  const rlo = String.fromCharCode(0x202e); // shows "invoice‹rlo›gnp.exe" as "invoiceexe.png"
  await api.routes([
    {
      prefix: 'https://www.virustotal.com/',
      responses: [{ status: 200, body: fixture('virustotal/domain.json') }],
    },
    {
      prefix: 'https://urlscan.io/api/v1/search/',
      responses: [{ status: 200, body: { results: [{ task: { uuid: UUID } }] } }],
    },
    {
      prefix: 'https://urlscan.io/api/v1/result/',
      responses: [
        {
          status: 200,
          body: {
            task: { uuid: UUID, url: 'http://redirector.example/' },
            page: {
              url: `https://evil.example/${'A'.repeat(3000)}`,
              title: `<img src=x onerror="document.title='pwned'">invoice${rlo}gnp.exe`,
            },
            verdicts: { overall: { malicious: true, brands: [{ name: 'B'.repeat(400) }] } },
          },
        },
      ],
    },
    {
      prefix: 'https://urlscan.io/screenshots/',
      responses: [{ status: 200, bytes: btoa('<html>not an image</html>') }],
    },
  ]);
  await settings({ apiKeys: { virustotal: VT_KEY, abuseipdb: ABUSE_KEY, urlscan: URLSCAN_KEY } });
  await menuClick('evil.example', 'all');
  const section = card(page).locator('[data-provider="urlscan"]');
  await section.getByRole('button', { name: 'Check urlscan.io' }).click();
  await expect(section).toHaveAttribute('data-verdict', 'malicious');
  await expect(section).toContainText('invoicegnp.exe');
  await expect(section).toContainText('http://redirector.example/'); // the URL that was scanned
  await expect(section.locator('canvas')).toHaveCount(0); // not an image: no blank box
  expect(await page.title()).not.toBe('pwned');
  const width = await card(page).evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(width).toBeLessThanOrEqual(1);
});

test('Scan now: waits while urlscan.io scans, then shows it; the next card reuses it', async ({
  page,
  settings,
  menuClick,
  api,
}) => {
  test.setTimeout(60_000); // urlscan.io gets 10 s before the first look
  await api.routes([
    {
      prefix: 'https://www.virustotal.com/',
      responses: [{ status: 200, body: fixture('virustotal/domain.json') }],
    },
    {
      prefix: 'https://urlscan.io/api/v1/search/',
      responses: [{ status: 200, body: { results: [] } }],
    },
    {
      prefix: 'https://urlscan.io/api/v1/scan/',
      responses: [{ status: 200, body: { uuid: UUID } }],
    },
    {
      prefix: 'https://urlscan.io/api/v1/result/',
      responses: [
        { status: 404, body: {} },
        {
          status: 200,
          body: { task: { uuid: UUID }, page: {}, verdicts: { overall: { malicious: true } } },
        },
      ],
    },
    { prefix: 'https://urlscan.io/screenshots/', responses: [{ status: 404 }] },
  ]);
  await settings({ apiKeys: { virustotal: VT_KEY, abuseipdb: ABUSE_KEY, urlscan: URLSCAN_KEY } });
  await menuClick('evil.example', 'all');
  const section = card(page).locator('[data-provider="urlscan"]');
  await section.getByRole('button', { name: 'Check urlscan.io' }).click();
  await expect(section.locator('.pill')).toHaveText('Not scanned');
  await section.getByRole('button', { name: 'Scan now' }).click();
  await expect(section).toHaveAttribute('data-verdict', 'malicious', { timeout: 30_000 });
  expect((await api.calls()).filter((call) => call.url.endsWith('/scan/'))).toHaveLength(1);

  const before = (await api.calls()).length;
  await page.keyboard.press('Escape');
  await menuClick('evil.example', 'all');
  const next = card(page).locator('[data-provider="urlscan"]');
  await next.getByRole('button', { name: 'Check urlscan.io' }).click();
  await expect(next).toHaveAttribute('data-verdict', 'malicious');
  const later = (await api.calls()).slice(before);
  expect(later.some((call) => call.url.includes('urlscan.io'))).toBe(false);
});

test('in the result window (pages that cannot host the card) the button is there too', async ({
  context,
  extensionId,
  settings,
}) => {
  await settings({ apiKeys: { virustotal: VT_KEY, abuseipdb: ABUSE_KEY, urlscan: URLSCAN_KEY } });
  const view = {
    kind: 'lookup',
    indicator: { type: 'domain', value: 'evil.example' },
    providers: [{ id: 'urlscan', name: 'urlscan.io', onDemand: true }],
  };
  const popup = await context.newPage();
  await popup.goto(
    `chrome-extension://${extensionId}/result.html#${encodeURIComponent(JSON.stringify(view))}`,
  );
  await expect(popup.getByRole('button', { name: 'Check urlscan.io' })).toBeVisible();
});
