# Changelog

All notable changes are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.18.0] - 2026-12-16

### Added

- **More sources for file hashes**, each off until you switch it on:
  - **abuse.ch** (one free key): MalwareBazaar names the malware family behind
    a hash, with the file's name, type, first seen and delivery; ThreatFox adds
    the C2 servers and payload links tied to it, and also checks IPs, domains
    and URLs (only IOCs that are exactly the address, port aside).
  - **CIRCL hashlookup** (no key): whether a hash is known, published software
    (NSRL and others), to help rule out false positives.
- The card shows them beside VirusTotal, and the menu gets an "… only" entry
  for each source that is on.
- **Pin a card** with the new pin button in its header: it stays open on a
  click elsewhere, **Esc** and the next lookup, so several cards can sit side by
  side while you check more indicators. Unpin it or close it with ×.

### Changed

- **Settings, reorganized.** VirusTotal and AbuseIPDB are the main providers at
  the top; under **More sources** the rest are grouped (File hashes, Links and
  domains, Windows processes), each with its own switch. Switching one on asks
  the browser to allow its site then; nothing is sent there before. urlscan.io
  now has a switch too (on after updating if it already had a key).
- The pictures in the README show the new hash sources and settings.

- **New README.** A banner and a picture of every feature (right-click menu,
  result card, log-line picker, links, JavaScript-only buttons, urlscan.io,
  Windows processes, typing box, copy, saved list, themes, settings), in the
  4N look. `npm run demo` draws them from the real extension on made-up pages
  and data (fictional Contoso Bank, `.example` domains), so anyone can
  regenerate them; `E2E_BROWSER` picks the browser, and
  `node scripts/demo.mjs pictures` makes only the pictures.
- The walkthrough GIF and the demo page's right-click menu show 4NTL's real
  menu entries.

### Fixed

- The local library's headline counts read "1 abuse technique", "1 known bad
  driver file" and so on, not "1 abuse techniques".

## [0.17.2] - 2026-12-08

### Changed

- **Faster urlscan.io checks.** The page's picture now downloads alongside the
  scan's result instead of after it, which saves its download time (0.1–0.8 s
  measured).
- **Less work per picture.** urlscan.io's PNG is usually the smaller file, so a
  small one (most pages) is kept without also trying a JPEG: about 40 ms and
  10 MB less per picture.
- Pictures, card copies and the flag font are decoded about 3× faster in the
  page.

### Fixed

- **urlscan.io shows the right scan.** It looks for scans of the domain or URL
  itself first. Before, it could show a scan of an unrelated site that only
  redirected there, with that site's verdict. When the scanned URL differs from
  the final one, the card now shows both.
- **Sharper, lighter urlscan.io picture.** urlscan.io's own lossless PNG is kept
  when it is the smaller file, as it is for most pages: about 140 KB in the cache
  instead of 380 KB.
- **Results stay cached.** Once the browser's session storage was full (about 25
  urlscan.io pictures), nothing more was cached until the browser restarted. The
  oldest results now make room.
- **Long scans finish.** Chrome can stop the extension's background after 30 s of
  waiting, so a slow **Scan now** could end with "Lost contact with the
  extension". It now stays up until the answer is in.
- Very long brand or category names no longer spill out of the card.
- An unexpected failure in the background now ends in a "Something went wrong"
  message instead of a card that waits until it gives up.
- The extension's description names all its sources.

### Security

- API requests no longer follow redirects. A redirect (from a proxy or sign-in
  page, say) would have carried the VirusTotal, AbuseIPDB or urlscan.io key
  header to wherever it pointed; now the card says what happened and the key
  stays put.
- Development tools updated: `npm audit` reported 11 advisories (1 critical,
  1 high), all in build and test tools, none in the extension itself.
- Builds on GitHub pin each action to an exact commit, and the checkout no
  longer leaves its token where dependency install scripts can read it.

- Invisible direction-override and zero-width characters are removed from
  selections and from what the services send, so text can't be made to read
  backwards (a name ending in `gnp.exe` shown as `exe.png`) or hide an indicator.
- urlscan.io scan IDs are checked before they go into a request or a link.

## [0.17.1] - 2026-12-04

### Fixed

- The urlscan.io picture in the card is sharp when you zoom in: it is kept at
  full size instead of shrunk to 640 px.

## [0.17.0] - 2026-12-03

### Added

- **urlscan.io, on request.** With a urlscan.io key (Settings → API keys, then
  **Test**, which asks the browser to allow urlscan.io), domain and URL cards
  show a **Check urlscan.io** button. Nothing is sent to urlscan.io until it is
  pressed. It shows the latest past scan, without visiting the site: verdict,
  targeted brands, page title, final URL, IP, country, network and server, and a
  **picture of the page** (click it for the full size). **Scan now** / **Scan
  again** submits an unlisted scan and waits for it (about 10–30 s). Without a
  key nothing changes: no button, no menu entry, no requests.

### Fixed

- A store e2e test assumed it ran before the build date.

## [0.16.1] - 2026-12-01

### Fixed

- **Copy card as image** takes the whole card, even when it is taller than the
  window: the card is scrolled and captured in pieces that are joined into one
  picture (More details shown in full), so the local library and everything
  below EchoTrail's details are no longer cut off.
- EchoTrail's top hashes now come with their prevalence: EchoTrail fixed its
  API to send the dataset's top SHA-256 hashes with count and percentage, and
  4NTL shows them as they come.

## [0.16.0] - 2026-12-01

### Changed

- EchoTrail's top hashes show the top 3 (each hash takes a line or two), so
  the card stays short enough to read at a glance; the other lists keep 5.

### Added

- **More details** under EchoTrail's full record (Team key): one click opens
  the rest, scrolling inside the card: EchoTrail's analyst notes (normal
  behavior, suspicious signs, abuse, detection, false positives, MITRE ATT&CK,
  related processes, persistence), hashes 4–5, and the top 5 of each lab list
  (command lines, network, DNS, HTTP, TLS, DLLs, drivers, autoruns, registry
  and file writes, pipes, WMI, process access, PowerShell, security events…).
  Copy details includes all of it.
- **Latest genuine Microsoft hashes** in the local library part of the card:
  for a Windows file, the SHA-256 of its 3 newest genuine builds from
  Winbindex (64-bit first), with version and architecture, to compare a
  suspicious file against. Free, no key; Microsoft files only.

### Fixed

- **EchoTrail hashes went missing or looked incomplete.** Checked against real
  answers: EchoTrail's API sends only 0–2 hashes per process (its website shows
  more), often with no count, and for some processes (svchost.exe) only an MD5.
  4NTL read SHA-256 only, so those showed nothing. Every hash EchoTrail sends
  is now shown, an MD5 is marked "MD5", and a hash row that also names a file
  or path shows the hash. The list is now "Top hashes"; for the rest, Full
  report has EchoTrail's own page.
- A rare value EchoTrail rounds to 0% (with runs) shows as <0.1%, never 0%.
- More details keeps EchoTrail's notes whole instead of cutting them at 160
  characters.
- A store e2e test that depended on today's date.

## [0.15.0] - 2026-11-24

### Added

- **Local library for Windows processes**, free and keyless: LOLBAS, LOLDrivers,
  HijackLibs and Winbindex, plus 4NTL's own core-Windows baseline (expected
  parent, path, instances, account). One lookup asks everything available at
  once, in one card: the library (once downloaded) and EchoTrail (with a key).
  The library is downloaded when Windows processes are switched on, checked for
  updates at most once a day and only when used (unchanged sources cost a tiny
  "not modified"), and deleted when switched off. Settings show what's
  downloaded, with Update now.
- Right-click → 4NTL → **Look up as a process or service** replaces "EchoTrail
  only" and asks every source together.
- **Typing it in works for processes too**: in the right-click typing box and
  the toolbar box, a process name (`svchost.exe`) or a service name
  (`Spooler`) is looked up when Windows processes are on; the box says so.

### Fixed

- **EchoTrail "Couldn't reach EchoTrail"** when the browser wasn't letting 4NTL
  contact api.echotrail.io (for example Brave's per-extension site access):
  Test now asks for the permission first, lookups say "not allowed" with an
  Open settings button instead of blaming the connection, and the settings show
  an Allow button whenever a granted site isn't in effect.
- Review fixes before release: names that are also built-in JavaScript
  properties (`constructor`, `__proto__`) no longer break the library;
  switching off during a download leaves nothing behind; a first download that
  failed (offline) is retried an hour later, on use; cached library cards are
  dropped when the library updates; Winbindex never holds the card back more
  than 5 s; permission requests run straight from the click (Firefox needs it).
- Tests: the leak test compares the lowest point of each batch (Brave frees
  nodes late), and the shortcut check accepts Brave's "Shift+Alt+L".

### Changed

- The Windows processes switch now covers EchoTrail and the library together
  (0.14.0's EchoTrail switch carries over). The card is still wider only when
  EchoTrail is in it.

## [0.14.0] - 2026-11-24

### Added

- **EchoTrail for Windows processes** (off by default; Settings → Windows
  processes). Select `svchost.exe`, `evil.dll` or a path to one and the card
  shows how that process normally behaves: who usually starts it, publisher and
  signature, and with an EchoTrail Team key the top grandparents, parents,
  children, paths and SHA-256 hashes. Rare values read `<0.1%`, never 0%.
  Right-click → 4NTL → **EchoTrail only** looks up any one name, such as a
  service. The card is wider only for EchoTrail. Switching it on asks the
  browser for api.echotrail.io; while it's off, 4NTL behaves exactly as before.

## [0.13.1] - 2026-11-24

### Fixed

- **Copy card as image in the toolbar popup** pictured the web page under the
  popup instead of the card (a popup isn't part of the tab's screenshot). The
  popup no longer offers it; "Copy details as text" works there as before.
- **Card width**: a narrow window or embedded frame that squeezed the card was
  remembered as your chosen width, so later cards opened narrow everywhere. Only
  a width you drag the corner to is kept now.
- **Memory**: the card no longer keeps a small closure for every copy or save
  feedback until it closes; each timer forgets itself once it has run.

## [0.13.0] - 2026-11-24

### Added

- **Look up another**: a magnifier on the result card takes you back to the
  typing box, with the last value already there and selected, so you can check
  the next indicator without closing and reopening the card or the popup.
- **The eye turns as the card appears**: in the Sharingan theme, the 4NTL eye in
  the card header makes one anticlockwise turn when the card opens, and keeps
  turning anticlockwise while results load (it used to turn clockwise, and only
  while loading). Off when the system asks for reduced motion.

### Removed

- **Check what’s here** (right-click a button, card, image or cell): it was
  unreliable on real pages. Right-click a link → **Check this link**, select the
  text → **Look up**, or **Type an IP or domain…** instead.

## [0.12.0] - 2026-11-22

### Added

- **More defanged forms look up as they are**: spaced dots (`evil [dot] com`,
  `8.8.8 (.) 8`) and half-bracketed dots (`evil[.com`, `evil.]com`), on top of
  `1.2.3[.]4`, `evil(dot)com`, `hxxps[://]…` and the rest. Works everywhere you
  can look something up: right-click, the typing box, the toolbar popup and the
  address bar.

## [0.11.0] - 2026-11-22

### Changed

- **Logo, final form**: the sealed eye's centre is now three crescent blades
  that grow out of the hieroglyph band and curl into needle-thin tails around
  the pupil. Same shape in the toolbar icon and the Sharingan card's eye; a test
  keeps the two in sync.

## [0.10.0] - 2026-11-22

### Changed

- **New logo**: an Eternal-style Mangekyo sealed inside a band of Egyptian
  hieroglyphs (ankh, eye, water, sun, djed, feather, shen, reed). The toolbar
  icon drops the tiny glyphs at small sizes so it stays sharp, and the eye in
  the Sharingan card header matches it (in your accent color). README
  screenshots refreshed.

## [0.9.0] - 2026-11-22

### Changed

- **Toolbar icon → look-up box**: click the 4NTL icon, type or paste an IP,
  domain, URL or hash, press Enter. An IP is checked on VirusTotal and
  AbuseIPDB; a hash, domain or URL on VirusTotal. (The icon used to check the
  page you were on; right-click → 4NTL → Check what's here still checks links.)

## [0.8.0] - 2026-11-16

### Added

- **Type it in**: right-click anywhere → **4NTL** → **Type an IP or domain…**
  opens the card with a box; type or paste an IP, domain, URL or hash and press
  Enter. Keys typed there never trigger the page's own shortcuts.
- **Vendor logos**: a small VirusTotal and AbuseIPDB mark before each name on
  the card, in colors that follow the theme.

## [0.7.2] - 2026-11-05

### Changed

- **One package for Chrome and Firefox**: `4ntl-vX.Y.Z.zip` installs in any
  Chromium browser and in Firefox; `4ntl-firefox-vX.Y.Z.zip` is gone. The store
  edition is likewise one `4ntl-store-vX.Y.Z.zip` for both stores.

## [0.7.1] - 2026-11-05

### Fixed

- **Copy card as image** works in windows that aren't regular tabs (app and
  side windows): it pictures the window you clicked in instead of giving up.
- When the picture can't be taken because 4NTL was rebuilt but not reloaded,
  the card says so and what to do ("No screenshot." before).

## [0.7.0] - 2026-11-05

### Added

- **Resize the card**: drag its bottom-right corner to make it wider (280 to
  720 px). The width is remembered for the next cards.

### Fixed

- Firefox for Android: the minimum version is 142, the first with the data
  collection consent 4NTL declares (clears a Mozilla lint warning).

## [0.6.2] - 2026-11-03

0.6.1 was tagged but never released (a test needed a taller window on Linux);
its changes ship here.

### Fixed

- **Copy card as image** now says what happened, right in the card: copied,
  saved to Downloads (pages that don't allow copying pictures), or why it
  couldn't take the picture. Before, the only sign was a tooltip.
- A card shown inside a frame is pictured correctly (the crop used to miss it).

### Changed

- The Support links go to Buy Me a Coffee (buymeacoffee.com/boode).

## [0.6.0] - 2026-11-03

### Added

- **Copy card as image**: a picture of the card itself (theme, flags and all) on
  the clipboard, ready to paste into a ticket or chat. On plain http pages, where
  browsers don't allow copying images, it's saved to Downloads instead. "Copy
  details as text" stays.
- **Point and press**: with nothing selected, **Alt+Shift+L** looks up what the
  pointer is over. Works in consoles that replace the right-click menu or block
  selecting text.
- **Work inside embedded frames from other sites** (settings, off by default): for
  web apps that show their data in a frame 4NTL couldn't reach.

### Changed

- The right-click menu is one entry, **4NTL**, with the choices inside it
  (**Look up “…”**, one provider, **Check this link**, **Check what’s here**).
- "Check what’s here" finds far more destinations: links hidden under a
  transparent layer (whole-card links), links inside the card or row you clicked,
  more data attributes, and, when there's no link at all, the IP, domain or hash
  written in the cell, label or text field you clicked.

## [0.5.2] - 2026-10-31

### Changed

- Every edition now records when it was first installed (on this computer and
  in browser sync; nothing is sent anywhere). People who install the free store
  version before 15 November 2026 keep it free for life when the paid store
  version arrives as an update.

## [0.5.1] - 2026-10-31

Same as 0.5.0 (which was tagged but never released): a browser test now has
room for the card on every operating system.

## [0.5.0] - 2026-10-31

### Added

- **Store edition** (Chrome Web Store / Firefox Add-ons): free for life for
  anyone who installs it before 15 November 2026; later installs get a 3-day
  trial, then a one-time $2 unlock through ExtensionPay (Stripe). Purchases and
  early installs are recognised on other computers (browser sync) or with
  **Restore purchase**. Build it with `node scripts/build.mjs --store`;
  `npm run package:store` makes the store zips.
- The **GitHub edition stays free** and contains no payment code (the release
  guard checks this).
- A small **♥ Support 4NTL** link on every card, and a Support section in the
  settings, in both editions.

## [0.4.1] - 2026-10-31

### Added

- "Support 4NTL" in the settings page and README: star the project or sponsor it
  on GitHub. 4NTL stays free and open source.

## [0.4.0] - 2026-10-31

### Added

- **Copy menu**: copy just the indicator, or the full report as plain text
  (every provider's verdict, details and report link) for tickets and chats.
- **Saved list**: the bookmark on a card saves the indicator (with its verdict,
  summary and country) to a list that stays until you clear it. The list page
  filters by type or verdict, copies all indicators one per line (for block
  lists) or downloads them as CSV. Open it from the card, from the toolbar
  icon's right-click menu, or from the settings page.
- **Card background color** in the settings, with live preview. Text and lines
  switch to dark or light automatically to stay readable.
- **Country flags** next to country names, drawn with a bundled flag font so they
  also show on Windows (which has no flag emoji).
- **Firefox** build (Firefox 140+), `4ntl-firefox-vX.Y.Z.zip`, attached to releases.
  The settings page offers to restore API access if it was withdrawn in Firefox.

### Changed

- "4NTL: check what this opens" also appears on videos and audio (for example,
  video thumbnails that link somewhere).
- When an embedded frame from another site can't host the card, it opens in the
  page's top-right corner instead of a separate window.

## [0.3.2] - 2026-10-28

Reliability, memory and performance review.

### Fixed

- "Click it to check where it goes" only catches navigations that follow your
  own click (or Enter/Space). Page navigations made by the site itself (auto
  refresh, URL updates while scrolling, automatic pop-ups) are no longer caught.
- The window.open hook never overwrites a replacement the page installs later.
- The keyboard shortcut falls back to the main frame when a page's cross-origin
  iframes can't be read.
- A pathological selection (thousands of `)` or punctuation characters) could
  stall the background worker; token cleaning is now linear-time.
- The last right-clicked element is held weakly, so single-page apps can free it.

### Changed

- The card is shown in the browser's top layer, with page styles reset on its
  container: sites' overlays, z-index wars, transforms on `<html>` or global
  CSS (`* { opacity/pointer-events/... }`) can no longer hide or break it.

### Tests

- Load and worst-case-input suite (bursts of 1,000 lookups, cache bounds,
  regex-blow-up probes) and browser performance, memory-leak and hostile-page
  tests.

## [0.3.1] - 2026-10-28

### Changed

- The card opens closer to the pointer: about 3 cm beside it (was 5 cm), still
  clear of the selection or the element you clicked.

## [0.3.0] - 2026-10-28

### Added

- **4NTL: check what this opens** on any button, card or image. The destination is
  read from `#`/`javascript:` links' handlers, data attributes (`data-href`, `data-url`,
  router links…), forms, SVG links and web components.
- JavaScript-only buttons: 4NTL asks you to click once, catches the navigation
  (or `window.open`), stops it, and looks the destination up instead.
- Protected and tracking links are unwrapped to the real destination: Outlook Safe
  Links, Proofpoint URL Defense v1–v3, Barracuda, Google, Facebook, Instagram,
  YouTube, Slack, LinkedIn and Steam.
- Clicking the toolbar icon checks the current page (settings: right-click the icon →
  Options); type `4ntl` + space in the address bar to look anything up.
- The card can be dragged anywhere by its header.

### Changed

- The card opens about 5 cm beside the pointer instead of right under it.

## [0.2.0] - 2026-10-27

### Added

- Themes: Auto, Light, Dark and Sharingan (black and crimson, with a tomoe eye
  that spins while results load), plus a custom accent color. The settings page
  shows a live preview and follows the chosen theme too.
- Right-click any link → **4NTL: check this link** looks up its URL on VirusTotal,
  with the card opening next to the link.
- A Sharingan eye logo for the extension icon.
- `npm run try` opens a browser with the extension and a demo page for manual testing.
- `npm run demo` regenerates the README walkthrough GIF and screenshots.

### Changed

- Requires Chrome/Edge/Brave 123 or later (CSS `light-dark()`).
- Internal hosts (single-label names and `.local`, `.internal`, `.corp`, `.lan`, `.home.arpa`, …),
  as domains or inside URLs, are never sent to providers, like private IPs.
- Changing the theme or the cache lifetime no longer throws away cached results.
- CI: artifact uploads can't fail the build; GitHub Actions updated to v7.

### Fixed

- Long indicators (hashes, URLs) no longer push their type label out of the picker.

## [0.1.0] - 2026-10-27

### Added

- Right-click lookups on VirusTotal and AbuseIPDB (per provider or all at once)
  with an inline result card next to the pointer/selection.
- Keyboard shortcut (Alt+Shift+L) to look up the selection on all providers.
- Indicator detection for IPv4, IPv6, domains, URLs, MD5, SHA-1 and SHA-256,
  including defanged forms, ports, log key/value fields and IDN domains.
- Picker for selections that contain several indicators.
- Private/reserved IP filtering before any request.
- In-memory result cache with configurable lifetime, and request sharing.
- Settings page with key validation, auto-save and cache controls.
- Fallback result window for pages that cannot host the card.
- Unit and end-to-end test suites, CI and release workflows.
