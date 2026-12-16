/**
 * The extra sources (abuse.ch, CIRCL hashlookup, urlscan.io): off until switched on
 * in the settings, under "More sources"; VirusTotal and AbuseIPDB stay the main
 * providers. Made-up answers in the real shapes of each API.
 */
import type { Page } from '@playwright/test';
import { ABUSE_KEY, expect, fixture, openSettings, PAGE_URL, test, VT_KEY } from './fixtures';

const SHA256 = '275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f';
const ABUSECH_KEY = 'c'.repeat(48);

const card = (page: Page) => page.locator('x-4ntl-card .card');

test('settings: VirusTotal and AbuseIPDB first, the rest under "More sources", each with a switch', async ({
  context,
  extensionId,
  worker,
}) => {
  const page = await openSettings(context, extensionId);
  const main = page.locator('section', { has: page.locator('#keys-title') });
  await expect(main.locator('input.key')).toHaveCount(2);
  await expect(main.getByLabel('VirusTotal', { exact: true })).toBeVisible();
  await expect(main.getByLabel('AbuseIPDB', { exact: true })).toBeVisible();

  const abusech = page.locator('#on-abusech');
  const hashlookup = page.locator('#on-hashlookup');
  for (const id of ['#on-abusech', '#on-hashlookup', '#on-urlscan']) {
    await expect(page.locator(id)).not.toBeChecked();
  }
  // A key field only once switched on.
  await expect(page.locator('#key-abusech')).toBeHidden();
  await abusech.check();
  await expect(page.locator('#key-abusech')).toBeVisible();
  await page.locator('#key-abusech').fill(ABUSECH_KEY);
  await hashlookup.check();
  const stored = async () =>
    worker.evaluate(async () => {
      const value = (await chrome.storage.local.get('settings.v1'))['settings.v1'] as {
        enabled?: Record<string, boolean>;
        apiKeys?: Record<string, string>;
      };
      return { enabled: value.enabled, key: value.apiKeys?.abusech };
    });
  await expect.poll(stored).toEqual({
    enabled: { abusech: true, hashlookup: true, urlscan: false },
    key: ABUSECH_KEY,
  });
  await abusech.uncheck();
  await expect(page.locator('#key-abusech')).toBeHidden();
  await expect.poll(async () => (await stored()).enabled?.abusech).toBe(false);
});

test('a hash: switched-on sources answer beside VirusTotal; switched-off ones are never asked', async ({
  page,
  settings,
  menuClick,
  api,
}) => {
  await api.routes([
    {
      prefix: 'https://www.virustotal.com/',
      responses: [{ status: 200, body: fixture('virustotal/file.json') }],
    },
    {
      prefix: 'https://mb-api.abuse.ch/',
      responses: [
        {
          status: 200,
          body: {
            query_status: 'ok',
            data: [{ sha256_hash: SHA256, signature: 'ExampleStealer', file_type: 'exe' }],
          },
        },
      ],
    },
    {
      prefix: 'https://threatfox-api.abuse.ch/',
      responses: [{ status: 200, body: { query_status: 'no_result' } }],
    },
    {
      prefix: 'https://hashlookup.circl.lu/',
      responses: [{ status: 404, body: { message: 'Non existing SHA-256' } }],
    },
  ]);
  const keys = { virustotal: VT_KEY, abuseipdb: ABUSE_KEY, abusech: ABUSECH_KEY };

  await settings({ apiKeys: keys });
  await menuClick(SHA256, 'all');
  await expect(card(page).locator('[data-provider="virustotal"][data-verdict]')).toBeVisible();
  await expect(card(page).locator('[data-provider="abusech"]')).toHaveCount(0);
  await expect(card(page).locator('[data-provider="hashlookup"]')).toHaveCount(0);
  expect((await api.calls()).map((call) => new URL(call.url).host)).toEqual(['www.virustotal.com']);

  await page.keyboard.press('Escape');
  await settings({ apiKeys: keys, enabled: { abusech: true, hashlookup: true } });
  await page.goto(PAGE_URL);
  await menuClick(SHA256, 'all');
  const abusech = card(page).locator('[data-provider="abusech"]');
  await expect(abusech.locator('.headline-value')).toHaveText('ExampleStealer');
  await expect(abusech).toHaveAttribute('data-verdict', 'malicious');
  const hashlookup = card(page).locator('[data-provider="hashlookup"]');
  await expect(hashlookup.locator('.headline-value')).toHaveText('—');
  const calls = await api.calls();
  expect(
    calls.find((call) => call.url.startsWith('https://mb-api.abuse.ch/'))?.headers,
  ).toMatchObject({
    'Auth-Key': ABUSECH_KEY,
  });
});
