# 4NTL privacy policy

_Last updated: 25 December 2026_

4NTL is a browser extension that looks up IP addresses, domains, URLs and file
hashes on VirusTotal and AbuseIPDB when you ask it to. This policy explains
exactly what it handles. In short: it only sends what you choose to look up, only
to the service you choose, and it collects nothing about you.

## What 4NTL sends, and to whom

When you choose a 4NTL lookup (right-click menu, keyboard shortcut, toolbar
icon or address-bar keyword), the indicator you selected or the link you
right-clicked is sent to:

- **VirusTotal** (`www.virustotal.com`, operated by Google). Only if you press **More**
  on its result, 4NTL asks VirusTotal again, for the IOCs related to it and for a file's
  MITRE ATT&CK techniques. For an IP or domain, that file is one VirusTotal has tied to
  it, named by its hash. For a URL, 4NTL asks about the file it served (by its hash),
  its domain or its IP; and/or
- **AbuseIPDB** (`api.abuseipdb.com`), and/or
- **EchoTrail** (`api.echotrail.io`), only if you switched on "Look up Windows
  processes and services" in the settings, allowed it, and added an EchoTrail
  key: the Windows process or service name you look up (for example
  `svchost.exe`), never a path's folders or anything else,
- **Winbindex** (`winbindex.m417z.com`), only if you switched Windows processes
  on and allowed it: the file name you look up (for example `lsass.exe`), with
  no key, to check it against Microsoft's genuine builds,
- **abuse.ch** (`mb-api.abuse.ch` and `threatfox-api.abuse.ch`), only if you
  switched it on under **More sources** in the settings, allowed it, and added
  an abuse.ch key: the hash, IP, domain or URL you look up, to check it against
  MalwareBazaar and ThreatFox,
- **CIRCL hashlookup** (`hashlookup.circl.lu`), only if you switched it on and
  allowed it: the file hash you look up, with no key,
- **urlscan.io** (`urlscan.io`), only if you switched it on, added a urlscan.io key, allowed it,
  and pressed **Check urlscan.io** on a card: the domain or URL on that card, to
  search urlscan.io's past scans of it. Only if you then press **Scan now** is
  the address submitted for a new scan: urlscan.io's servers visit it, and the
  scan is _unlisted_ (left out of urlscan.io's public feed and search, but
  visible to urlscan.io and to its security researchers),
- **Cloudflare DNS** (`cloudflare-dns.com`), or **Google DNS** (`dns.google`) if
  Cloudflare gives no answer, only when you press a live lookup in the **DNS**
  part of a card: the domain or IP on that card and the record type, with no
  key. For an IP's name, 4NTL then also looks up that name, to check that it
  leads back to the IP. To answer, they may ask the DNS server responsible for
  the domain or IP, which can see that someone looked it up, but sees
  Cloudflare or Google, not you (4NTL tells Google not to pass on your network
  address). **History** in the same place asks VirusTotal instead,
- **Domain and IP registries** (for example Verisign for `.com`, or ARIN and RIPE
  for IPs), only when you press **Check WHOIS** on a card: the registered domain
  (`example.com` for `mail.example.com`) or the IP on that card, with no key.
  IPs are asked at ARIN, which passes the request on to the region's registry.
  The registry sees your network address; the domain's owner isn't told,
- **HackerTarget** (`api.hackertarget.com`), only if you switched it on, allowed
  it, and pressed **Check HackerTarget** on a card: the IPv4 address on that
  card, with no key,

depending on the provider you picked, together with **your own API key** for
that service, where it needs one. The request goes directly from your browser to that service.
Nothing passes through any server of ours; 4NTL has no server.

4NTL never sends:

- private or reserved IP addresses (for example `10.x`, `192.168.x`, `fe80::`)
  or internal host names (single-word names, `.local`, `.internal`, `.corp`,
  `.lan`, and similar), not even inside links you right-click;
- the user name and password in a link (`https://name:password@site/`): they are
  taken out before the link is looked up;
- anything about you or what you look up automatically, in the background, or
  without you asking;
- files or URLs for analysis, except a URL you submit yourself with urlscan.io's
  **Scan now**: it only reads existing reports, and never submits anything to
  VirusTotal.

**The local process library.** If you switch Windows processes on, 4NTL
downloads public, open-source lists from their projects:
[LOLBAS](https://lolbas-project.github.io/),
[LOLDrivers](https://www.loldrivers.io/) and
[HijackLibs](https://hijacklibs.net/). It does so when you switch it on or press
"Update now", and then checks for updates at most once a day, only when you use
it. These requests carry nothing about you or what you look up: they ask for the
same public files everyone gets. The lists stay in your browser and are deleted
when you switch Windows processes off.

Those services handle the requests under their own privacy policies:
[VirusTotal](https://support.virustotal.com/hc/en-us/articles/115002168385-Privacy-Policy),
[AbuseIPDB](https://www.abuseipdb.com/privacy-policy),
[EchoTrail](https://echotrail.io/privacy/),
[abuse.ch](https://abuse.ch/privacy-policy/),
[CIRCL](https://www.circl.lu/privacy/),
[urlscan.io](https://urlscan.io/privacy/),
[Cloudflare DNS](https://developers.cloudflare.com/1.1.1.1/privacy/public-dns-resolver/),
[Google DNS](https://developers.google.com/speed/public-dns/privacy) and
[HackerTarget](https://hackertarget.com/privacy-policy/).

## The paid edition (not switched on)

The free edition, the one in the store today, never contacts any payment service.
The paid edition is free for everyone who installed 4NTL before 15 November 2026;
later installs get a 3-day trial and then a one-time $2 unlock. Its payments are
handled by **ExtensionPay** (`extensionpay.com`) and **Stripe**:

- When you click **Unlock** or **Restore purchase**, the extension asks
  ExtensionPay for an anonymous key and opens its page. You pay, or enter the
  email you paid with, on ExtensionPay's and Stripe's pages, not inside 4NTL.
  4NTL never sees your card details or your email.
- To know whether you've paid, the extension sends that anonymous key to
  ExtensionPay (at most hourly during and after the trial; never once you've
  paid or if you installed early). The answer is remembered on your computer.
- That key, and the date you first installed 4NTL (the free edition keeps this date
  too), are kept in your browser's synced extension storage, so a purchase or early
  install is recognised on your other computers when you're signed in to the browser.

ExtensionPay's privacy policy: <https://extensionpay.com/privacy>. Stripe's:
<https://stripe.com/privacy>.

## Pictures of the card, and the "embedded frames" switch

- **Copy card as image** takes a screenshot of the browser tab you're using and
  cuts out the card. It happens on your computer only: the picture goes to your
  clipboard (or your Downloads folder) and is never sent anywhere.
- **Work inside embedded frames from other sites** (off by default) asks the
  browser to let 4NTL read pages in frames from other sites. 4NTL still only reads
  anything when you use it (right-click, shortcut), exactly as on the page itself.

## What 4NTL stores, and where

- **Your API keys and settings** (theme, colors, cache lifetime,
  AbuseIPDB report window) are stored in your browser's local extension
  storage on your computer. They are never synced to your Google account and
  never sent anywhere except each key to its own service.
- **A backup file**, only when you press **Back up** in the settings: your API keys and
  settings, encrypted with a password you choose. Your browser saves it on your computer.
  4NTL sends it nowhere and doesn't keep the password: without it, nobody can open the file.
- **Your saved list**: the indicators you choose to save from a card, with
  their verdict summary, country and the time you saved them. It stays in your
  browser's local extension storage until you remove entries or clear the list,
  and is never sent anywhere. Exporting it (copy or CSV download) happens only
  when you ask.
- **Recent lookup results** are kept in memory for up to the time you choose
  in settings (30 minutes by default) so repeat lookups are instant. They are
  never written to disk and disappear when the browser closes. What you look up
  isn't written to your browser history either, unless you open a report's page.

## What 4NTL does not do

- No analytics, telemetry, tracking or advertising. The only third-party code is
  ExtensionPay's payment library, in the paid edition only.
- No accounts, no sign-in, no personal information collected.
- It does not read or change pages you don't use it on. It only runs on a page
  after you invoke it there, and then only to show the result card, to read the
  selection, or to find where a right-clicked link or button leads.
- No data is sold, shared or transferred to anyone, other than the lookups you
  request going to the service you chose and, in the paid edition, the
  anonymous payment key going to ExtensionPay.

## Removing your data

Delete your keys in the 4NTL settings page, or remove the extension: the
browser then deletes everything 4NTL stored. Backup files you saved stay on your
computer until you delete them.

## Contact

Questions or concerns: open an issue at
<https://github.com/boode-hub/4NTL/issues>.
