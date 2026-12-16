<div align="center">

<img src="docs/media/hero.png" alt="4NTL: threat intel from the right-click menu. Beside a log line, a 4NTL card for 185.220.101.4 shows AbuseIPDB at 100% abuse confidence and VirusTotal at 14 of 94 vendors: malicious." />

[![CI](https://github.com/boode-hub/4NTL/actions/workflows/ci.yml/badge.svg)](https://github.com/boode-hub/4NTL/actions/workflows/ci.yml)
![Chrome · Edge · Brave · Opera · Vivaldi](https://img.shields.io/badge/Chrome%20·%20Edge%20·%20Brave%20·%20Opera%20·%20Vivaldi-123%2B-4285F4)
![Firefox](https://img.shields.io/badge/Firefox-140%2B-FF7139)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-0f172a)
![Runtime dependencies (GitHub edition)](https://img.shields.io/badge/runtime%20dependencies-0-16a34a)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**Select an IP, hash, domain, URL or Windows process, right-click, and see the verdicts from
VirusTotal and AbuseIPDB, plus, if you switch them on, abuse.ch (MalwareBazaar, ThreatFox),
CIRCL hashlookup, urlscan.io, EchoTrail and a local LOLBAS / LOLDrivers / HijackLibs
library, right where you are.** No more copy → new tab → paste → back.

[Features](#features) · [Install](#install) · [Using it](#using-it) ·
[Privacy and security](#privacy-and-security) · [Development](#development)

<img src="docs/media/demo.gif" width="700" alt="Selecting an IP in an incident report and seeing AbuseIPDB and VirusTotal verdicts in a card; picking a hash out of a log line; checking a link." />

</div>

## Why

During an investigation you touch dozens of IPs and hashes. Each one used to
mean: copy, open VirusTotal, paste, enter, read, go back, repeat for AbuseIPDB.
4NTL turns that into one right-click, and keeps you on the page you were reading.

## Features

### One menu entry: 4NTL

Right-click a selection → **4NTL** → **Look up “…”** asks every provider at
once; **VirusTotal only** or **AbuseIPDB only** saves the other's quota. Faster
still: select it, or just point at it, and press **Alt+Shift+L**.

<img src="docs/media/menu.png" alt="An IP selected in a firewall log line; the right-click menu is open with 4NTL's submenu: Look up “185.220.101.4”, AbuseIPDB only, VirusTotal only, Look up as a process or service, Type an IP or domain…" />

### Verdicts beside your cursor

The card opens about 3 cm beside the pointer, so it never covers what you
clicked. A verdict per provider, the raw numbers next to it, the details that
matter (ISP, usage, country with its flag, network, reputation) and **Full
report ↗** for the provider's page. Drag the card anywhere by its header, or
drag its corner wider: 4NTL remembers the width. **Esc** closes it.

<img src="docs/media/lookup.png" alt="A 4NTL card beside the selected IP 185.220.101.4 in an incident report: AbuseIPDB 100% abuse confidence, Tor exit node, Germany; VirusTotal 14 of 94 vendors flag it as malicious." />

### Pin cards to compare

The pin button in the card's header keeps that card open: a click elsewhere,
**Esc** or the next lookup no longer close it. Drag it aside, check the next
IP or hash, and pin that one too to keep several side by side. Unpin it, or
close it with ×, when you're done.

<img src="docs/media/pinned.png" alt="Two 4NTL cards on an incident report: on the left, pinned (its pin button lit), 185.220.101.4 with AbuseIPDB 100% and VirusTotal 14 of 94; on the right, a hash from the firewall log, VirusTotal 52 of 71, trojan.examplestealer." />

### Reads analyst text

Defanged indicators (`1.2.3[.]4`, `hxxps://evil[.]com`, `evil [dot] com`,
`evil[.com`) look up as they are, with no refanging by hand. So do `ip:port`,
`[IPv6]:port`, `src=1.2.3.4` log fields, quotes and brackets. Select a whole
log line and it lets you pick the indicator. IPv4, IPv6, domains, URLs, MD5,
SHA-1 and SHA-256: AbuseIPDB checks IPs, VirusTotal checks everything.

<img src="docs/media/picker.png" alt="A whole SIEM raw event selected; the 4NTL card says 4 indicators selected, pick one: 10.0.0.5, 185.220.101.4, the refanged URL https://contoso-login.example/signin and a SHA-256 hash." />

### Any link, even hidden ones

Right-click a link → **4NTL** → **Check this link**. Outlook Safe Links,
Proofpoint URL Defense, Barracuda, Google, Facebook, YouTube, Slack and
LinkedIn redirects are looked up as the real destination.

<img src="docs/media/link.png" alt="A reported phishing email; the 4NTL card for its Safe Links-wrapped attachment link shows the real destination, https://contoso-login.example/statement: VirusTotal 11 of 94, malicious, final URL /signin." />

Buttons that have no address until they're clicked (`href="#"` plus a script)
are checked too: 4NTL asks you to click it, catches where it goes and stops it
from opening.

<img src="docs/media/button.png" alt="The phishing email's Confirm details button was clicked: 4NTL stopped the navigation and shows the address it was going to, with VirusTotal's verdict." />

### More sources for file hashes, if you want them

VirusTotal and AbuseIPDB are the main providers. Under **More sources** in the
settings, switch on more, each on its own (the browser asks to allow its site
then; nothing is sent there before):

- **abuse.ch**, with a free key: **MalwareBazaar** names the malware family
  behind a hash (file name, type, first seen, how it was delivered), and
  **ThreatFox** adds the C2 servers and payload links tied to it. ThreatFox
  also checks IPs, domains and URLs. abuse.ch's free plan is for non-commercial
  use.
- **CIRCL hashlookup**, no key: is this hash known, published software (NSRL
  and others)? Handy for ruling out false positives. Known doesn't mean safe.

<img src="docs/media/hashes.png" alt="A hash selected in a firewall log; the 4NTL card shows VirusTotal (52 / 71, trojan.examplestealer), abuse.ch (ExampleStealer in MalwareBazaar, with the related C2 IOCs from ThreatFox) and CIRCL hashlookup (not a known published file)." />

### urlscan.io, only when you ask

Switched on, with a urlscan.io key, domain and URL cards get a **Check urlscan.io** button:
nothing goes to urlscan.io until you press it. It shows the latest past scan
(verdict, targeted brand, final URL, IP, country, network) with a **picture of
the page**, so you see the phishing page without visiting it. **Scan now** (or
**Scan again**) asks for a fresh, unlisted scan (about 10–30 s).

<img src="docs/media/urlscan.png" alt="The 4NTL card for contoso-login.example after Check urlscan.io: malicious, scanned 2 hours ago, a picture of the fake Contoso Bank sign-in page, Targets Contoso Bank, final URL, IP, country and network." />

### Windows processes, if you want them

Off by default: switch it on in the settings, then select `svchost.exe`,
`evil.dll` or a path to one. One lookup asks everything available, in one card:

- a free **local library**: [LOLBAS](https://lolbas-project.github.io/) (LOLBins
  and their abuse, with MITRE IDs), [LOLDrivers](https://www.loldrivers.io/)
  (vulnerable and malicious drivers), [HijackLibs](https://hijacklibs.net/)
  (DLL hijacking), [Winbindex](https://winbindex.m417z.com/) (genuine Microsoft
  builds) and 4NTL's own core-Windows baseline (expected parent, path,
  instances and account, the classic fake-`lsass.exe` checks);
- **EchoTrail**, if you add a key: who usually starts it, and with a Team key
  the top grandparents, parents, children, paths and SHA-256 hashes. The card
  is wider only then. Rare values show as `<0.1%`, never as 0%.

For a service or any other name: right-click → **4NTL** → **Look up as a
process or service**, or type it in. While it's off, 4NTL works exactly as
without it.

<img src="docs/media/processes.png" alt="An EDR alert for rundll32.exe started by outlook.exe; the wide 4NTL card shows EchoTrail (67% of runs started by svchost.exe, top parents, paths and hashes) and the local library (1 abuse technique on LOLBAS, T1218.011)." />

### Type or paste

Nothing to select? Right-click anywhere → **4NTL** → **Type an IP or
domain…**, or click the 4NTL toolbar icon, or type `4ntl`, a space and the
indicator in the address bar. After a result, the magnifier on the card takes
you back to the box to look up another without closing anything.

<img src="docs/media/typing.png" alt="The 4NTL typing box open on a page with a defanged IP, 45.155.205[.]233, typed in and a Look up button." />

### Copy, save, export

The copy button offers the indicator alone, **the card as a picture** (paste it
straight into a ticket or chat), or the details as plain text. The bookmark
saves the indicator to your list.

<img src="docs/media/copy.png" alt="The 4NTL card with its copy menu open: Copy indicator, Copy card as image, Copy details as text; the bookmark is filled because the IP was just saved." />

Open the list (click the bookmark again, or right-click the 4NTL icon → **Saved
list**), filter it (only IPs, only malicious…), then **Copy indicators** (one
per line, ready for a block list) or **Download CSV**. It stays until you clear
it.

<img src="docs/media/list.png" alt="The 4NTL saved list: six indicators (IPs, a domain, a SHA-256, an IPv6) with type, verdict, country and a summary, and Copy indicators, Download CSV and Clear list buttons." />

### Themes

Auto, Light, Dark and **Sharingan**, plus any accent color and any card
background you like (text stays readable on light or dark backgrounds). Pick
them in the settings and see them live before you use them. In the Sharingan
theme the eye spins while results are loading.

<img src="docs/media/themes.png" alt="The same 4NTL result card in the Light, Dark and Sharingan themes and in Sharingan with a violet accent." />

### And also

- **Works in web apps that fight you.** Console with its own right-click menu, or
  text you can't select? Point at the IP and press **Alt+Shift+L**. Data shown in a
  frame from another site? Turn on **Work inside embedded frames** in the settings.
- **Works everywhere it's allowed.** Inside embedded frames from other sites the
  card opens in the page's corner; on browser pages, the PDF viewer or the Web
  Store it opens in a small window. See [Where 4NTL can't run](#where-4ntl-cant-run).
- **Saves your quota.** Results are reused for 30 minutes (configurable, memory only),
  and identical requests are never sent twice.
- **Private by default.** Private and reserved IPs (10/8, 192.168/16, fe80::/10, …)
  and internal hosts (`intranet`, `*.corp`, `*.internal`, `*.local`, …) are never sent
  anywhere, even when you right-click a link to them. API keys stay in your browser profile.
- **Light.** Nothing runs on a page until you use 4NTL there. No background
  polling, no runtime dependencies.

## Install

One package, `4ntl-vX.Y.Z.zip`, for Chrome, Edge, Brave, Opera, Vivaldi (any
Chromium browser, 123+) and Firefox (140+).

Chromium browsers, about a minute:

<img src="docs/media/install.gif" width="700" alt="Downloading the zip from Releases, opening the extensions page, turning on Developer mode, Load unpacked, and the installed 4NTL extension with its settings page." />

1. Download the latest `4ntl-vX.Y.Z.zip` from
   [Releases](https://github.com/boode-hub/4NTL/releases/latest) and unzip it into
   a folder you'll keep.
2. Open `chrome://extensions` (Edge: `edge://extensions`, Brave: `brave://extensions`,
   Opera: `opera://extensions`, Vivaldi: `vivaldi://extensions`).
3. Turn on **Developer mode**, click **Load unpacked**, and pick that folder.
4. The settings page opens: paste your VirusTotal and AbuseIPDB keys and press
   **Test** next to each. Under **More sources**, switch on any others you want.
   Later, open it again by right-clicking the 4NTL icon → **Options**.

<img src="docs/media/settings.png" alt="The 4NTL settings page, More sources: under File hashes, abuse.ch (MalwareBazaar, ThreatFox) switched on with its API key, and CIRCL hashlookup (no key needed); under Links and domains, urlscan.io." />

Firefox: download the same `4ntl-vX.Y.Z.zip`, open `about:debugging#/runtime/this-firefox`,
click **Load Temporary Add-on…** and pick the zip. Firefox removes temporary add-ons
when it closes; the permanent install will come from Firefox Add-ons (AMO).

Free API keys: [VirusTotal](https://www.virustotal.com/gui/my-apikey) (4 lookups/min,
500/day) · [AbuseIPDB](https://www.abuseipdb.com/account/api) (1,000 checks/day) ·
optional [EchoTrail](https://echotrail.io/developers/) (500/month, summaries; its
free plan is for evaluation and non-commercial use, Team keys get the full record) ·
optional [abuse.ch](https://auth.abuse.ch/) (one key for MalwareBazaar and
ThreatFox; free for non-commercial use, businesses may need abuse.ch's paid plan) ·
optional [urlscan.io](https://urlscan.io/user/profile/) (searches and scans within
its daily limits). CIRCL hashlookup and the local process library need no key.
Check each service's terms for how you may use its free plan.

## Using it

| To check…                      | Do this                                                                                    |
| ------------------------------ | ------------------------------------------------------------------------------------------ |
| An IP, hash, domain or URL     | Select it → right-click → **4NTL** → **Look up “…”** (or one provider)                     |
| The same, faster               | Select it, or just point at it, → **Alt+Shift+L**                                          |
| A link                         | Right-click it → **4NTL** → **Check this link**                                            |
| Anything you type or paste     | Click the **4NTL** toolbar icon, type it, press **Enter**                                  |
| Something you copied elsewhere | Address bar: type `4ntl`, a space, paste it, press **Enter**                               |
| Something you'll type in       | Right-click anywhere → **4NTL** → **Type an IP or domain…**                                |
| A Windows process or service   | Select `name.exe` or a path → **Look up**; a service → **Look up as a process or service** |

Read the verdict. **Full report ↗** opens the provider's page; **Esc** or a click
elsewhere closes the card, unless you pinned it with the pin button. The copy button copies the indicator, the card as a
picture, or the details as text; the bookmark saves it to your list.

| Verdict        | VirusTotal                               | AbuseIPDB                  |
| -------------- | ---------------------------------------- | -------------------------- |
| **Malicious**  | 3 or more vendors flag it malicious      | abuse confidence 75–100%   |
| **Suspicious** | 1–2 malicious, or any suspicious         | abuse confidence 25–74%    |
| **Clean**      | analysed, nothing flagged                | abuse confidence below 25% |
| **Unknown**    | VirusTotal has never seen or analysed it | —                          |

The raw numbers are always shown next to the verdict.

### Where 4NTL can't run

Browsers don't let any extension onto some pages, and some sites replace the
right-click menu with their own:

| Where                                                                                                  | What to do                                                                                                                         |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| Browser pages (`chrome://`, `edge://`, `about:`, the new-tab page), extension stores, other extensions | Copy the indicator, then use the address bar: `4ntl` + space + paste                                                               |
| Sites with their own right-click menu (Google Docs/Sheets, Office online, some SIEM consoles)          | Point at the IP (or select it) and press **Alt+Shift+L**. Docs and Sheets draw text on a canvas: copy it, then use the address bar |
| Web apps showing data in a frame from another site                                                     | Settings → turn on **Work inside embedded frames from other sites**                                                                |
| Local files (`file://`)                                                                                | On the extensions page, open 4NTL's **Details** and turn on **Allow access to file URLs**                                          |
| PDFs in the browser's viewer                                                                           | The menu works; the result opens in a small window                                                                                 |

## Privacy and security

- Only `virustotal.com` and `abuseipdb.com` can be contacted (plus, only if you
  switch them on and allow them, abuse.ch, CIRCL hashlookup and urlscan.io, and
  for Windows processes `api.echotrail.io` and the local library's sources),
  enforced by the extension's permissions and its Content-Security-Policy.
- 4NTL only reads existing reports. The one exception is urlscan.io's **Scan
  now**, which submits the address only when you press it (unlisted).
- The page-side card never sees your API keys, and renders API data as plain text only.
- No analytics, no telemetry, no third-party code.

Details in [SECURITY.md](SECURITY.md) and the [privacy policy](PRIVACY.md).

## Development

Requires Node.js 22+.

```bash
npm install
```

```bash
npm run dev
```

`npm run dev` rebuilds `dist/` on every change; load `dist/` as an unpacked extension.

| Command                 | What it does                                                     |
| ----------------------- | ---------------------------------------------------------------- |
| `npm run build`         | Production build into `dist/`, plus release checks               |
| `npm test`              | Unit tests (Vitest)                                              |
| `npm run test:coverage` | Unit tests with coverage thresholds (90%)                        |
| `npm run e2e`           | End-to-end tests in real Chromium with the extension loaded      |
| `npm run check`         | Everything CI runs, except e2e                                   |
| `npm run try`           | Opens a browser with 4NTL and a demo page, for trying it by hand |
| `npm run demo`          | Regenerates the pictures, banner and GIFs in `docs/media`        |
| `npm run store`         | Chrome Web Store images (`docs/store`) and the upload zip        |
| `npm run package`       | Builds and zips `4ntl-vX.Y.Z.zip` for release                    |

First-time e2e setup: `npm run e2e:install`. If your machine blocks programs in
`%LOCALAPPDATA%`, set `PLAYWRIGHT_BROWSERS_PATH` to a folder that's allowed
(for example `.cache/ms-playwright`, which git ignores) before installing and running,
or set `E2E_BROWSER` to an installed Chromium browser (Edge, Brave, Chrome) to use it
instead. `npm run demo` also needs `ffmpeg` on your PATH for the GIFs; the pictures are
drawn by [`scripts/demo.mjs`](scripts/demo.mjs) on made-up pages and data
([`scripts/media/pages.mjs`](scripts/media/pages.mjs)), so no keys are needed.

Every push runs lint, type-check, ~780 unit tests and 60 end-to-end tests in
GitHub Actions; tagging `vX.Y.Z` publishes a release with the zip attached.
`npm run build` builds `dist/`, which loads in both Chromium and Firefox.

More: [architecture](docs/ARCHITECTURE.md) · [adding a provider](docs/ADDING_A_PROVIDER.md) ·
[roadmap](docs/NEXT.md) · [changelog](CHANGELOG.md)

## Editions and support

| Edition                                | Price                                                                                                        |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| **GitHub** (this repo, Releases)       | Free, always                                                                                                 |
| **Chrome Web Store / Firefox Add-ons** | Free for life if installed before **15 November 2026**; after that a 3-day trial, then **$2 once**, for life |

Same features in both. The store edition is reviewed by Google/Mozilla and
updates itself; paying for it supports the project. Paid on another computer?
**Settings → Restore purchase** with the email you paid with.

Want to support it either way? ⭐ Star the repo or
[buy me a coffee](https://buymeacoffee.com/boode), the little
**♥ Support 4NTL** link on every card goes there too.

## License and credits

[MIT](LICENSE) © 2026 Abdelrahman Khalid.

The Sharingan theme is a fan tribute to _Naruto_ by Masashi Kishimoto. 4NTL is not
affiliated with or endorsed by its rights holders, VirusTotal, AbuseIPDB, abuse.ch,
CIRCL, urlscan.io or EchoTrail.

Known-file data: [CIRCL hashlookup](https://www.circl.lu/services/hashlookup/) (CC BY).

Country flags: [Twemoji](https://github.com/twitter/twemoji) artwork (CC BY 4.0) via
the Twemoji Country Flags font. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

The pictures above show made-up data: Contoso Bank, the people and the `.example`
domains are fictional. They're set in [Inter](https://rsms.me/inter/) and
[JetBrains Mono](https://www.jetbrains.com/lp/mono/) (SIL Open Font License 1.1).
