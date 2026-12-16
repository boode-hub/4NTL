/**
 * HTML for scripts/demo.mjs: the made-up pages 4NTL is pictured on, and the
 * 4N frame, hero and theme strip the README pictures are set in (dark console,
 * lime accent, Inter + JetBrains Mono, both under the SIL OFL: see the .txt
 * files here). Every person, company, address and brand on these pages is made
 * up, and their domains use the reserved .example TLD.
 */
import { readFileSync } from 'node:fs';

const bytes = (name) => readFileSync(new URL(name, import.meta.url)).toString('base64');
const ICON = `data:image/png;base64,${bytes('../../public/icons/icon-16.png')}`;

export const LOG_LINE =
  '2026-10-27 09:14:02 DENY src=10.0.0.5 dst=185.220.101.4 sha256=275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f';
export const SIEM_LOG =
  '2026-12-08T09:14:02Z fw01 DENY proto=tcp src=10.0.0.5:51544 dst=185.220.101.4:443 host=WS-0442 referer=hxxps://contoso-login[.]example/signin sha256=275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f';
export const PHISH_DOMAIN = 'contoso-login.example';
/** A link as Outlook's Safe Links rewrites it; 4NTL looks up the real destination. */
const SAFE_LINK = `https://nam02.safelinks.protection.outlook.com/?url=https%3A%2F%2F${PHISH_DOMAIN}%2Fstatement&data=05%7C02%7Cj.doe%7C&reserved=0`;

// The browser's own right-click menu can't be pictured or clicked by automation:
// the pages draw a look-alike with 4NTL's real entries (src/background/menus.ts).
const MENU_CSS = `
  .cm { position: fixed; display: none; min-width: 240px; padding: 4px 0; background: #fff; color: #1f1f1f;
    border: 1px solid #d6d6d6; border-radius: 8px; box-shadow: 0 6px 18px rgba(0,0,0,.18);
    font: 13px/1 'Segoe UI', system-ui, sans-serif; user-select: none; z-index: 2147483646; }
  .cm-item { display: flex; align-items: center; gap: 8px; padding: 7px 14px 7px 36px; white-space: nowrap; }
  .cm-item:has(img) { padding-left: 12px; }
  .cm-item.on { background: #e8e8e8; } .cm-item img { width: 16px; height: 16px; }
  .cm-arrow { margin-left: auto; padding-left: 18px; }
  .cm-sep { height: 1px; background: #e0e0e0; margin: 4px 0; }
  #cursor { position: fixed; display: none; width: 22px; height: 22px; pointer-events: none; z-index: 2147483647;
    transform: translate(-2px, -1px); }`;

const MENUS = `
<div id="menu" class="cm">
  <div class="cm-item">Copy</div>
  <div class="cm-item"><span>Search the web for “<span class="cm-sel"></span>”</span></div>
  <div class="cm-item">Print…</div>
  <div class="cm-sep"></div>
  <div class="cm-item" id="ntl"><img src="${ICON}" alt="">4NTL<span class="cm-arrow">▸</span></div>
  <div class="cm-sep"></div>
  <div class="cm-item">Inspect</div>
</div>
<div id="sub" class="cm">
  <div class="cm-item" data-scope="all"><span>Look up “<span class="cm-sel"></span>”</span></div>
  <div class="cm-sep"></div>
  <div class="cm-item" data-scope="abuseipdb">AbuseIPDB only</div>
  <div class="cm-item" data-scope="virustotal">VirusTotal only</div>
  <div class="cm-item" data-scope="process">Look up as a process or service</div>
  <div class="cm-sep"></div>
  <div class="cm-item">Type an IP or domain…</div>
</div>
<div id="lmenu" class="cm">
  <div class="cm-item">Open link in new tab</div>
  <div class="cm-item">Copy link address</div>
  <div class="cm-sep"></div>
  <div class="cm-item" id="ntl-link"><img src="${ICON}" alt="">4NTL<span class="cm-arrow">▸</span></div>
  <div class="cm-sep"></div>
  <div class="cm-item">Inspect</div>
</div>
<div id="lsub" class="cm">
  <div class="cm-item" data-check>Check this link</div>
  <div class="cm-sep"></div>
  <div class="cm-item">Type an IP or domain…</div>
</div>
<svg id="cursor" viewBox="0 0 22 22"><path d="M3 2l0 16 4.2-3.9 2.7 6.1 2.6-1.1-2.7-6 5.7-.3z" fill="#111" stroke="#fff" stroke-width="1.3" stroke-linejoin="round"/></svg>
<script>
  const [menu, sub, lmenu, lsub, cursor] = ['menu', 'sub', 'lmenu', 'lsub', 'cursor'].map((id) => document.getElementById(id));
  const menus = [menu, sub, lmenu, lsub];
  addEventListener('mousemove', (e) => Object.assign(cursor.style, { display: 'block', left: e.clientX + 'px', top: e.clientY + 'px' }), true);
  for (const m of menus) m.addEventListener('mousedown', (e) => e.preventDefault()); // keep the selection
  const at = (m, x, y) => {
    m.style.display = 'block';
    Object.assign(m.style, { left: Math.min(x, innerWidth - m.offsetWidth - 4) + 'px', top: Math.min(y, innerHeight - m.offsetHeight - 4) + 'px' });
  };
  const beside = (item, m) => {
    const r = item.getBoundingClientRect();
    m.style.display = 'block'; // measure it
    at(m, r.right + m.offsetWidth > innerWidth ? r.left - m.offsetWidth + 2 : r.right - 2, r.top - 5);
  };
  for (const item of document.querySelectorAll('.cm-item')) {
    item.addEventListener('mouseenter', () => {
      for (const i of item.parentElement.children) i.classList.toggle('on', i === item);
      if (item.parentElement === menu) item.id === 'ntl' ? beside(item, sub) : (sub.style.display = 'none');
      if (item.parentElement === lmenu) item.id === 'ntl-link' ? beside(item, lsub) : (lsub.style.display = 'none');
    });
  }
  window.closeMenu = () => {
    for (const m of menus) m.style.display = 'none';
    document.querySelectorAll('.cm .on').forEach((i) => i.classList.remove('on'));
  };
  addEventListener('contextmenu', (e) => {
    e.preventDefault();
    window.closeMenu();
    if (e.target.closest('a')) return at(lmenu, e.clientX, e.clientY);
    const text = String(getSelection()).trim();
    for (const s of document.querySelectorAll('.cm-sel')) s.textContent = text.length > 24 ? text.slice(0, 24) + '…' : text;
    at(menu, e.clientX, e.clientY);
  });
</script>`;

const page = (
  title,
  css,
  body,
) => `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>
<style>${css}${MENU_CSS}</style></head><body>${body}${MENUS}</body></html>`;

/** An incident report (light or dark, following the browser). */
const INCIDENT = page(
  'Incident 2026-1027',
  `
  :root { color-scheme: light dark; --bg: light-dark(#ffffff, #0b0f17); --fg: light-dark(#1e293b, #e2e8f0);
    --muted: light-dark(#64748b, #94a3b8); --code: light-dark(#f1f5f9, #151b26); }
  body { margin: 0; background: var(--bg); color: var(--fg); font: 15px/1.65 'Segoe UI', system-ui, sans-serif; }
  main { max-width: 780px; margin: 0 auto; padding: 18px 24px; }
  .tlp { display: inline-block; font: 600 11px/1 system-ui; letter-spacing: .06em; padding: 4px 8px;
    border-radius: 4px; background: #f59e0b; color: #111; }
  h1 { font-size: 22px; margin: 10px 0 2px; } h2 { font-size: 15px; margin: 14px 0 4px; }
  .meta { color: var(--muted); margin: 0; font-size: 13px; }
  code, pre { font: 13px/1.6 Consolas, ui-monospace, monospace; background: var(--code); border-radius: 6px; }
  code { padding: 1px 5px; } pre { padding: 10px 12px; white-space: pre-wrap; word-break: break-all; }`,
  `
<main>
  <span class="tlp">TLP:AMBER</span>
  <h1>Incident 2026-1027 · Suspicious outbound traffic</h1>
  <p class="meta">SOC analyst notes · workstation WS-0442</p>
  <h2>Summary</h2>
  <p>Shortly after a user opened an email attachment, WS-0442 connected to
     <code id="ip">185.220.101.4</code> on port 443. The dropper came from
     <a id="dl" href="https://${PHISH_DOMAIN}/statement">this download link</a> and was quarantined by EDR.</p>
  <h2>Firewall log</h2>
  <pre id="log">${LOG_LINE.replace('185.220.101.4', '<span id="logip">185.220.101.4</span>').replace(/[0-9a-f]{64}/, '<span id="loghash">$&</span>')}</pre>
</main>`,
);

/** A SIEM search with the raw event open. */
const SIEM = page(
  'Search · SIEM',
  `
  :root { color-scheme: dark; }
  body { margin: 0; background: #0f141b; color: #d6dde6; font: 14px/1.5 'Segoe UI', system-ui, sans-serif; }
  .top { display: flex; align-items: center; gap: 22px; height: 46px; padding: 0 20px; background: #151c25; border-bottom: 1px solid #243041; }
  .logo { font-weight: 700; letter-spacing: .04em; color: #7cc4ff; }
  .top nav { display: flex; gap: 18px; color: #8a99ab; } .top nav b { color: #e6edf3; font-weight: 600; }
  .who { margin-left: auto; color: #8a99ab; font-size: 13px; }
  main { padding: 18px 24px; }
  .query { display: flex; gap: 10px; }
  .q { flex: 1; font: 13px/1 Consolas, ui-monospace, monospace; background: #0b1016; border: 1px solid #2a3648; border-radius: 6px; padding: 11px 12px; color: #e6edf3; }
  .range, .go { border-radius: 6px; padding: 10px 14px; font-size: 13px; }
  .range { border: 1px solid #2a3648; color: #a9b6c6; } .go { background: #2f6fde; color: #fff; font-weight: 600; }
  .count { color: #8a99ab; font-size: 13px; margin: 14px 0 6px; }
  table { width: 100%; border-collapse: collapse; font: 12.5px/1.4 Consolas, ui-monospace, monospace; }
  th { text-align: left; color: #8a99ab; font: 600 11px/1 'Segoe UI', system-ui; letter-spacing: .06em; text-transform: uppercase; padding: 8px 10px; border-bottom: 1px solid #243041; }
  td { padding: 8px 10px; border-bottom: 1px solid #1b2430; }
  tr.on td { background: #16263a; } .deny { color: #ff7b72; font-weight: 600; }
  .raw { margin-top: 14px; background: #0b1016; border: 1px solid #2a3648; border-radius: 8px; padding: 12px 14px; }
  .raw h3 { margin: 0 0 8px; font: 600 11px/1 'Segoe UI', system-ui; letter-spacing: .06em; text-transform: uppercase; color: #8a99ab; }
  .raw pre { margin: 0; font: 13px/1.6 Consolas, ui-monospace, monospace; white-space: pre-wrap; word-break: break-all; color: #e6edf3; }`,
  `
<header class="top"><span class="logo">◆ SIEM</span><nav><b>Search</b><span>Alerts</span><span>Cases</span><span>Dashboards</span></nav><span class="who">analyst · Tier 2</span></header>
<main>
  <div class="query"><span class="q">index=firewall host=WS-0442 action=DENY earliest=-24h</span><span class="range">Last 24 hours</span><span class="go">Search</span></div>
  <p class="count">4 events · newest first</p>
  <table>
    <tr><th>Time</th><th>Host</th><th>Source</th><th>Destination</th><th>Action</th></tr>
    <tr><td>09:16:40</td><td>WS-0442</td><td>10.0.0.5:51602</td><td>185.220.101.4:443</td><td class="deny">DENY</td></tr>
    <tr class="on"><td>09:14:02</td><td>WS-0442</td><td>10.0.0.5:51544</td><td>185.220.101.4:443</td><td class="deny">DENY</td></tr>
    <tr><td>09:13:58</td><td>WS-0442</td><td>10.0.0.5:51530</td><td>45.155.205.233:80</td><td class="deny">DENY</td></tr>
    <tr><td>09:02:11</td><td>WS-0442</td><td>10.0.0.5:51388</td><td>103.145.13.70:8443</td><td class="deny">DENY</td></tr>
  </table>
  <div class="raw"><h3>Raw event · 09:14:02</h3><pre id="raw">${SIEM_LOG}</pre></div>
</main>`,
);

/** An EDR alert with its process tree. */
const EDR = page(
  'Alert 8841 · EDR',
  `
  :root { color-scheme: dark; }
  body { margin: 0; background: #12111a; color: #dcdbe6; font: 14px/1.5 'Segoe UI', system-ui, sans-serif; }
  .top { display: flex; align-items: center; gap: 20px; height: 46px; padding: 0 20px; background: #1a1925; border-bottom: 1px solid #2c2a3d; }
  .logo { font-weight: 700; color: #b69cff; letter-spacing: .04em; } .crumb { color: #8d8aa6; font-size: 13px; }
  main { padding: 18px 24px; }
  .head { display: flex; align-items: center; gap: 12px; }
  .sev { font: 700 11px/1 'Segoe UI', system-ui; letter-spacing: .08em; padding: 5px 8px; border-radius: 4px;
    background: rgba(255,93,93,.13); color: #ff8a8a; border: 1px solid rgba(255,93,93,.35); }
  h1 { font-size: 19px; margin: 0; } .meta { color: #8d8aa6; font-size: 13px; margin: 6px 0 16px; }
  .cols { display: grid; grid-template-columns: 330px 1fr; gap: 16px; }
  .panel { background: #1a1925; border: 1px solid #2c2a3d; border-radius: 10px; padding: 14px 16px; }
  .panel h2 { margin: 0 0 10px; font: 600 11px/1 'Segoe UI', system-ui; letter-spacing: .08em; text-transform: uppercase; color: #8d8aa6; }
  .node { font: 13px/1 Consolas, ui-monospace, monospace; padding: 9px 10px; border-radius: 6px; display: flex; gap: 8px; border: 1px solid transparent; }
  .node .pid { color: #8d8aa6; margin-left: auto; } .node::before { content: '└'; color: #5d5a78; }
  .l1 { margin-left: 18px; } .l2 { margin-left: 36px; }
  .hot { background: rgba(255,93,93,.09); border-color: rgba(255,93,93,.35); }
  dl { display: grid; grid-template-columns: 110px 1fr; gap: 9px 12px; margin: 0; font-size: 13px; }
  dt { color: #8d8aa6; } dd { margin: 0; font: 12.5px/1.5 Consolas, ui-monospace, monospace; word-break: break-all; }`,
  `
<header class="top"><span class="logo">⬢ EDR</span><span class="crumb">Alerts / 8841</span></header>
<main>
  <div class="head"><span class="sev">HIGH</span><h1>Suspicious DLL execution via rundll32</h1></div>
  <p class="meta">WS-0442 · CORP\\j.doe · 2026-12-08 09:13:58 · MITRE ATT&amp;CK T1218.011</p>
  <div class="cols">
    <section class="panel"><h2>Process tree</h2>
      <div class="node">explorer.exe<span class="pid">4012</span></div>
      <div class="node l1">outlook.exe<span class="pid">6630</span></div>
      <div class="node l2 hot"><span id="proc">rundll32.exe</span><span class="pid">7188</span></div>
    </section>
    <section class="panel"><h2>Details</h2><dl>
      <dt>Image</dt><dd>C:\\Windows\\System32\\rundll32.exe</dd>
      <dt>Command line</dt><dd>rundll32.exe C:\\Users\\Public\\statement.dll,DllRegisterServer</dd>
      <dt>Parent</dt><dd>outlook.exe (6630)</dd>
      <dt>Loaded</dt><dd>C:\\Users\\Public\\statement.dll (unsigned)</dd>
      <dt>Network</dt><dd>185.220.101.4:443 (blocked)</dd>
      <dt>User</dt><dd>CORP\\j.doe</dd>
    </dl></section>
  </div>
</main>`,
);

/** A reported phishing email in a webmail app. */
const MAIL = page(
  'Inbox · Mail',
  `
  :root { color-scheme: light; }
  body { margin: 0; background: #f3f5f8; color: #1d2733; font: 14px/1.55 'Segoe UI', system-ui, sans-serif; }
  .app { display: grid; grid-template-columns: 190px 290px 1fr; height: 100vh; }
  .nav { background: #e9edf2; padding: 16px 12px; } .brand { font-weight: 700; color: #1f5fbf; margin: 0 8px 16px; }
  .folder { display: flex; justify-content: space-between; padding: 7px 10px; border-radius: 6px; color: #3a4757; }
  .folder.on { background: #d6e2f3; color: #12345e; font-weight: 600; }
  .list { background: #fff; border-right: 1px solid #dfe4ea; }
  .row { padding: 12px 14px; border-bottom: 1px solid #edf0f3; border-left: 3px solid transparent; }
  .row b { display: block; } .row span { color: #66768a; font-size: 13px; }
  .row.on { background: #eef4fd; border-left-color: #1f5fbf; }
  .msg { background: #fff; padding: 20px 28px; }
  .banner { background: #fff4e5; border: 1px solid #f6c98b; color: #7a4a06; border-radius: 6px; padding: 8px 12px; font-size: 13px; }
  h1 { font-size: 20px; margin: 14px 0 6px; } .from { color: #4a5868; font-size: 13px; margin-bottom: 18px; } .from b { color: #1d2733; }
  .msg p { margin: 0 0 12px; } a { color: #1f5fbf; }
  #verify { display: inline-block; font: 600 14px 'Segoe UI', system-ui; padding: 9px 18px; border-radius: 6px; background: #0b7a75; color: #fff; text-decoration: none; }`,
  `
<div class="app">
  <aside class="nav"><div class="brand">✉ Mail</div>
    <div class="folder on">Inbox<span>12</span></div><div class="folder">Reported phishing<span>3</span></div>
    <div class="folder">Sent</div><div class="folder">Archive</div></aside>
  <section class="list">
    <div class="row on"><b>Contoso Bank Payroll</b><span>Action required: confirm your payroll…</span></div>
    <div class="row"><b>IT Service Desk</b><span>Scheduled maintenance this weekend</span></div>
    <div class="row"><b>Finance</b><span>Q4 expense report reminder</span></div>
    <div class="row"><b>Security Awareness</b><span>December phishing drill results</span></div>
  </section>
  <article class="msg">
    <div class="banner">Reported as phishing by j.doe · forwarded to the SOC</div>
    <h1>Action required: confirm your payroll details</h1>
    <div class="from"><b>Contoso Bank Payroll</b> &lt;payroll@<span id="sender">${PHISH_DOMAIN}</span>&gt; · to j.doe · 09:02</div>
    <p>Dear colleague,</p>
    <p>Your payroll profile will be suspended within 24 hours. Review your December statement:
       <a id="wrapped" href="${SAFE_LINK}">Statement_December.pdf</a></p>
    <p>Or confirm your details now:</p>
    <p><a id="verify" href="#">Confirm details</a></p>
    <p>Contoso Bank · Payroll services</p>
  </article>
</div>
<script>document.getElementById('verify').addEventListener('click', (e) => { e.preventDefault(); location.href = 'https://${PHISH_DOMAIN}/confirm'; });</script>`,
);

/** The demo pages, by path under the demo origin. */
export const PAGES = { '/': INCIDENT, '/siem': SIEM, '/edr': EDR, '/mail': MAIL };

/** The phishing page as urlscan.io would picture it: a made-up bank. */
export const PHISH_PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>
  body { margin: 0; height: 100vh; font: 15px/1.5 'Segoe UI', system-ui, sans-serif; background: #eef2f6; color: #1b2a3a; }
  header { background: #0b2a4a; color: #fff; height: 64px; display: flex; align-items: center; padding: 0 48px; gap: 12px; }
  .mark { width: 30px; height: 30px; border-radius: 8px; background: linear-gradient(135deg, #21c4b8, #1677c9); }
  .name { font: 700 20px/1 'Segoe UI', system-ui; letter-spacing: .08em; }
  .box { width: 420px; margin: 90px auto 0; background: #fff; border-radius: 12px; box-shadow: 0 10px 30px rgba(11,42,74,.12); padding: 34px 38px; }
  h1 { font-size: 22px; margin: 0 0 6px; } p { color: #5b6b7d; margin: 0 0 18px; }
  .label { font-size: 13px; font-weight: 600; margin: 14px 0 6px; } .field { height: 40px; border: 1px solid #c9d3de; border-radius: 6px; }
  .btn { margin-top: 22px; height: 44px; border-radius: 6px; background: #1677c9; color: #fff; font-weight: 600; display: grid; place-items: center; }
  .small { text-align: center; margin-top: 14px; font-size: 13px; color: #1677c9; }
</style></head><body>
<header><span class="mark"></span><span class="name">CONTOSO BANK</span></header>
<div class="box"><h1>Sign in to Online Banking</h1><p>Confirm your payroll details to keep your account active.</p>
<div class="label">Customer ID</div><div class="field"></div><div class="label">Password</div><div class="field"></div>
<div class="btn">Sign in</div><div class="small">Forgot your password?</div></div>
</body></html>`;

// --- The 4N look (D:\SS\4N-HQ\style) -------------------------------------------

const woff2 = (name) => `url(data:font/woff2;base64,${bytes(name)}) format('woff2')`;
const BASE = `
  @font-face { font-family: Inter; src: ${woff2('inter-latin.woff2')}; font-weight: 100 900; }
  @font-face { font-family: 'JetBrains Mono'; src: ${woff2('jetbrains-mono-latin.woff2')}; font-weight: 100 800; }
  :root { --bg: #0d1117; --base: #161b22; --border: #30363d; --text: #e6edf3; --muted: #8b949e; --accent: #9fef00; }
  * { box-sizing: border-box; margin: 0; }
  body { background: var(--bg); color: var(--text); font-family: Inter, system-ui, sans-serif; position: relative; overflow: hidden; }
  .grid { position: absolute; inset: 0; background-size: 40px 40px;
    background-image: linear-gradient(rgba(159,239,0,.055) 1px, transparent 1px), linear-gradient(90deg, rgba(159,239,0,.055) 1px, transparent 1px);
    -webkit-mask-image: radial-gradient(ellipse 75% 85% at 35% 45%, #000 20%, transparent 80%); }
  .glow { position: absolute; border-radius: 50%; pointer-events: none; }
  .top { position: absolute; left: 60px; right: 60px; top: 28px; display: flex; align-items: center; justify-content: space-between; }
  .label { display: flex; align-items: center; gap: 10px; font: 600 13px/1 Inter; letter-spacing: .1em; text-transform: uppercase; color: var(--text); }
  .label::before { content: ''; width: 3px; height: 15px; background: var(--accent); box-shadow: 0 0 10px rgba(159,239,0,.6); }
  .hint { font: 500 12.5px/1 'JetBrains Mono', monospace; color: var(--muted); }`;
const png = (buffer) => `data:image/png;base64,${buffer.toString('base64')}`;
const GLOW_LIME = `<div class="glow" style="left:-240px;top:-300px;width:800px;height:700px;background:radial-gradient(closest-side,rgba(159,239,0,.10),transparent)"></div>`;

/** A feature picture: label and hint over a browser window showing the scene. */
export const frame = ({
  label,
  hint,
  url,
  shot,
  width,
  height,
}) => `<!doctype html><meta charset="utf-8"><style>${BASE}
  html, body { width: ${width + 120}px; height: ${height + 144}px; }
  .win { position: absolute; left: 60px; top: 64px; width: ${width + 2}px; border-radius: 12px; border: 1px solid var(--border);
    overflow: hidden; background: var(--base); box-shadow: 0 40px 90px rgba(0,0,0,.6), 0 0 70px rgba(159,239,0,.07); }
  .bar { height: 38px; display: flex; align-items: center; gap: 8px; padding: 0 14px; border-bottom: 1px solid var(--border); }
  .dot { width: 11px; height: 11px; border-radius: 50%; background: #30363d; }
  .url { margin-left: 14px; width: 520px; height: 24px; border-radius: 6px; background: var(--bg); border: 1px solid var(--border);
    font: 12px/22px 'JetBrains Mono', monospace; color: var(--muted); padding: 0 10px; }
  .shot { display: block; width: ${width}px; height: ${height}px; }
</style>
<div class="grid"></div>${GLOW_LIME}
<div class="top"><span class="label">${label}</span><span class="hint">${hint}</span></div>
<div class="win"><div class="bar"><span class="dot"></span><span class="dot"></span><span class="dot"></span><span class="url">${url}</span></div>
<img class="shot" src="${png(shot)}" alt=""></div>`;

/** The README banner: logo, what it does, what it asks, and a real result card. */
export const hero = ({ eye, card }) => `<!doctype html><meta charset="utf-8"><style>${BASE}
  html, body { width: 1280px; height: 440px; }
  .left { position: absolute; left: 76px; top: 82px; width: 600px; }
  .brand { display: flex; align-items: center; gap: 24px; }
  .brand svg { width: 100px; height: 100px; filter: drop-shadow(0 0 22px rgba(227,16,31,.6)); }
  .word { font: 800 80px/1 'JetBrains Mono', monospace; letter-spacing: .14em; }
  .four { color: var(--accent); text-shadow: 0 0 22px rgba(159,239,0,.6); }
  h1 { font: 700 31px/1.2 Inter; letter-spacing: -.4px; margin-top: 32px; }
  p { font: 400 17px/1.55 Inter; color: var(--muted); margin-top: 10px; max-width: 560px; }
  .chips { display: flex; gap: 6px; margin-top: 22px; }
  .chip { font: 600 11px/1 'JetBrains Mono', monospace; color: var(--accent); border: 1px solid rgba(159,239,0,.28);
    background: rgba(159,239,0,.07); padding: 6px 8px; border-radius: 6px; white-space: nowrap; }
  .panel { position: absolute; left: 700px; top: 128px; width: 330px; background: var(--base); border: 1px solid var(--border);
    border-radius: 12px; padding: 16px 18px; font: 12px/1.75 'JetBrains Mono', monospace; color: var(--muted); box-shadow: 0 24px 60px rgba(0,0,0,.55); }
  .panel b { color: var(--text); font-weight: 600; } .sel { background: rgba(56,139,253,.4); color: #fff; border-radius: 2px; }
  /* Taller than the banner: it fades out before the bottom edge. */
  .card { position: absolute; left: 925px; top: 34px; width: 300px; border-radius: 10px;
    -webkit-mask-image: linear-gradient(#000 45%, transparent 72%); }
</style>
<div class="grid"></div>
<div class="glow" style="left:-200px;top:-260px;width:760px;height:700px;background:radial-gradient(closest-side,rgba(227,16,31,.20),transparent)"></div>
<div class="glow" style="left:760px;top:120px;width:700px;height:600px;background:radial-gradient(closest-side,rgba(159,239,0,.10),transparent)"></div>
<div class="left">
  <div class="brand">${eye.replace('<svg ', '<svg aria-hidden="true" ')}<div class="word"><span class="four">4</span>NTL</div></div>
  <h1>Threat intel from the right-click menu</h1>
  <p>Select an IP, hash, domain, URL or Windows process, right-click, and see the verdicts beside your cursor. No tabs, no copy-paste.</p>
  <div class="chips">${['VirusTotal', 'AbuseIPDB', 'urlscan.io', 'EchoTrail', 'LOLBAS', 'LOLDrivers', 'HijackLibs'].map((name) => `<span class="chip">${name}</span>`).join('')}</div>
</div>
<div class="panel"><b>INC-2026-1027</b> · outbound C2<br>09:14:02 DENY src=10.0.0.5<br>dst=<span class="sel">185.220.101.4</span>:443<br>proc=rundll32.exe<br>sha256=275a021bbfb6489e…</div>
<div class="glow" style="left:875px;top:-40px;width:400px;height:480px;background:radial-gradient(closest-side,rgba(227,16,31,.24),transparent)"></div>
<img class="card" src="${png(card)}" alt="">`;

/** The same result card in each theme, side by side. */
export const themes = (cards) => `<!doctype html><meta charset="utf-8"><style>${BASE}
  html, body { width: 1200px; }
  .row { display: flex; justify-content: center; align-items: flex-start; gap: 26px; padding: 80px 60px 44px; position: relative; }
  figure { margin: 0; display: flex; flex-direction: column; align-items: center; gap: 16px; }
  figure img { width: 250px; border-radius: 10px; box-shadow: 0 24px 60px rgba(0,0,0,.55); }
  figcaption { font: 600 11.5px/1 'JetBrains Mono', monospace; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
</style>
<div class="grid"></div>${GLOW_LIME}
<div class="top"><span class="label">Themes</span><span class="hint">Auto · Light · Dark · Sharingan · any accent, any background</span></div>
<div class="row">${cards.map(({ name, shot }) => `<figure><img src="${png(shot)}" alt=""><figcaption>${name}</figcaption></figure>`).join('')}</div>`;
