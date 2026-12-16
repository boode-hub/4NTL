# Next steps

Where the project stands and what is worth doing next, roughly in order of
value. Update this file whenever work stops mid-way.

## Status (2026-10-31)

v0.4.0 (2026-10-31) adds the copy menu, saved list, card background color,
country flags and a Firefox build. ~530 unit/load tests and 31 e2e tests
(incl. performance, memory-leak and hostile-page suites) pass. The Chromium
build was smoke-tested in Edge 156; the Firefox build passes `web-ext lint` but
has not been run in a real Firefox yet (no automated Firefox e2e). Measured:
first card ~100-170 ms, median lookup ~15-25 ms, no DOM/listener growth over
100+ lookups. Published to boode-hub/4NTL (public) and BOoDe007/4NTL (private).
API mapping is verified against recorded responses; there is no automated live
check against the real APIs.

## urlscan.io: check with a real key

Checked against the live API without a key (2026-12-07): search fields, the
1600 × 1200 PNG screenshots, `/user/quotas/` (`limits.unlisted.day.remaining`)
and the errors for bad keys. Still unchecked, because results need a key:
where `verdicts.overall` (`malicious`, `score`, `brands`) really is, and whether
**Scan now** with a bare domain is accepted. The keep-alive for scans longer
than 30 s can't be tested under automation (an attached debugger keeps the
worker alive); try a slow site by hand, in Chrome and in Firefox.

## Store edition: before the first store upload

The paid store edition is built (v0.5.0, decided 2026-10-31): installs before
**15 November 2026** are free for life; later installs get a **3-day trial**,
then **$2 once** via ExtensionPay. The GitHub edition stays free.

Still to do, in order:

1. Owner: developer dashboard → Account → Trader status → **Trader**.
2. Owner: create the extension at <https://extensionpay.com> (connect Stripe;
   one-time payment, $2) and send the ExtensionPay ID.
3. Put the ID in `EXTPAY_ID` (`src/core/license.ts`), run `npm run package:store`
   (it refuses to package the placeholder), and test a real purchase with Stripe's
   test card in ExtensionPay's test mode, plus **Restore purchase** in a second
   browser profile.
4. Upload `4ntl-store-v0.5.0.zip` before 15 November so early installs count.
5. After 15 November, publish one small update so new installs carry a build
   date after the switch (a clock set back can't fake an early install).

## Ideas

- **Toolbar popup with a search box**: paste an indicator and see the same card
  (reuse `ResultCard` in inline mode). Useful when the IOC is in a terminal or
  ticket outside the browser.
- **Bulk lookup**: when a selection has several indicators, offer "check all"
  with a compact table, respecting each provider's rate limit (queue).
- **More providers**: GreyNoise, AlienVault OTX, Shodan, URLhaus/ThreatFox,
  IPinfo. See [ADDING_A_PROVIDER.md](ADDING_A_PROVIDER.md).
- **Configurable verdict thresholds** (currently constants in each provider).
- **Client-side rate limiting** for the VirusTotal free tier (4/min): queue
  instead of failing with "quota reached".
- **Firefox e2e**: drive `dist/` with `web-ext run` or Playwright's
  Firefox to cover the same suite; then publish on AMO.
- **Saved list extras**: notes per entry, re-check all, export as STIX/MISP.
- **Localisation** via `chrome.i18n` (all strings are English today).
- **Store uploads in the release workflow** (Chrome Web Store, Edge Add-ons, AMO).
  Listing text and images are in [store/](store/LISTING.md).

## Open (2026-12-16, usage limit reached)

Branch `deps/dev-updates` (pushed, not merged) replaces Dependabot PRs 11 and 9:
7 dev-tool updates, `@types/node` 24.19.5, ExtPay 3.1.3 (code unchanged, now
LGPL-3.0; THIRD_PARTY_NOTICES updated), and Dependabot ignores for TypeScript 7
(typescript-eslint 8.76 allows < 6.1 only) and `@types/node` majors (Node 24).
`npm run check` passed with the tool updates (before the ExtPay bump). Still to
do: e2e in Edge (both shards) and `npm run check` again after the ExtPay bump,
then open a PR from the branch, merge it, and close PRs 9 and 11. Then clean up
(node_modules, dist-*, keep dist/ and the latest zip).
