// Scratch (not for main): what's behind what the real-sites check found. Google Sheets as it loads in dark mode and
// in Catppuccin for every site (the window's own pixels each tenth of a second, its canvases as they're drawn and
// turned), its menu's grayed items in Catppuccin's colors (their color with Bifrost's stylesheets and without, and
// the rules that give it), apple.com's headline over its photo (what's under it), and Hacker News and the BBC as
// the window shows them and as the tab's own capture does.
import { launch, sleep } from './lib.mjs';

const log = (...a) => console.log('[diag]', ...a);
const t = await launch({ profile: 'diag', settings: { onboarding: { done: true }, appearance: { theme: 'mocha' } } });
const set = (p, v) => t.main((_, [p, v]) => global.__bifrost.settings.set(p, v), [p, v]);
const webviews = () => t.main(({ webContents }) => webContents.getAllWebContents().filter((w) => w.getType() === 'webview' && !w.isDestroyed()).map((w) => [w.id, w.getURL()]));
const js = (id, code) => t.main(async ({ webContents }, [id, code]) => { try { return await webContents.fromId(id).executeJavaScript(code); } catch (e) { return 'ERR ' + e.message; } }, [id, code]);
const iso = (id, code) => t.main(async ({ webContents }, [id, code]) => { try { return await webContents.fromId(id).executeJavaScriptInIsolatedWorld(999, [{ code }]); } catch (e) { return 'ERR ' + e.message; } }, [id, code]);
const printShot = (name, b64) => {
  if (!b64) { log('no picture', name); return; }
  console.log('SHOTSTART ' + name);
  for (let i = 0; i < b64.length; i += 4000) console.log('SHOT ' + b64.slice(i, i + 4000));
  console.log('SHOTEND');
};
// The window's own pixels where the tab is (what you see), and the tab's own capture: lightness (mean %), and
// optionally the picture.
const capture = (id, { pics = false, width = 700 } = {}) => t.main(async ({ BrowserWindow, webContents }, [id, pics, width]) => {
  const out = {};
  const L = (img) => { const s = img.resize({ width: 24, height: 14, quality: 'good' }).toBitmap(); let sum = 0; for (let i = 0; i < s.length; i += 4) sum += (0.2126 * s[i + 2] + 0.7152 * s[i + 1] + 0.0722 * s[i]) / 255; return Math.round((sum / (s.length / 4)) * 100); };
  try {
    const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().startsWith('bifrost://ui'));
    const r = await w.webContents.executeJavaScript("(() => { const v = [...document.querySelectorAll('#views webview')].find((e) => e.getBoundingClientRect().width > 50 && getComputedStyle(e).visibility !== 'hidden'); if (!v) return null; const b = v.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) }; })()");
    if (r) { const img = await w.webContents.capturePage(r); out.win = L(img); if (pics) out.winPic = img.resize({ width }).toJPEG(58).toString('base64'); }
  } catch (e) { out.winErr = e.message; }
  try {
    const g = webContents.fromId(id);
    const img = await g.capturePage();
    if (img.getSize().width) { out.tab = L(img); if (pics) out.tabPic = img.resize({ width }).toJPEG(58).toString('base64'); }
  } catch (e) { out.tabErr = e.message; }
  return out;
}, [id, pics, width]);
const open = async (url) => {
  const before = new Set((await webviews()).map(([id]) => id));
  const t0 = Date.now();
  await t.main((_, url) => global.__bifrost.registry.list().find((c) => !c.isPrivate).send('open-url', { url }), url);
  let id = null;
  while (!id && Date.now() - t0 < 10000) { id = ((await webviews()).find(([i]) => !before.has(i)) || [])[0]; if (!id) await sleep(15); }
  return { id, t0 };
};
const close = (id) => t.main(({ webContents }, id) => { const w = webContents.fromId(id); if (w && !w.isDestroyed()) w.close(); }, id).catch(() => {});
const loaded = async (id, t0, max = 25000) => { while (Date.now() - t0 < max) { if (!(await t.main(({ webContents }, id) => webContents.fromId(id).isLoading(), id))) return Date.now() - t0; await sleep(100); } return null; };

// In the page's own world from the start: each canvas as it's made, first drawn on, and given Bifrost's mark.
const CANVAS_LOG = `(() => {
  if (window.__bfCv) return 'again';
  const L = window.__bfCv = []; const t0 = performance.now(); const at = () => Math.round(performance.now() - t0);
  const name = (c) => c.width + 'x' + c.height + (c.id ? '#' + c.id : '') + (typeof c.className === 'string' && c.className ? '.' + c.className.split(/\\s+/)[0] : '');
  const seen = new WeakSet();
  const P = CanvasRenderingContext2D.prototype;
  for (const m of ['fillRect', 'drawImage', 'putImageData', 'fillText', 'fill']) {
    const o = P[m];
    P[m] = function (...a) { const c = this.canvas; if (c && !seen.has(c)) { seen.add(c); L.push(at() + ' first ' + m + ' ' + name(c) + ' ' + String(this.fillStyle)); } return o.apply(this, a); };
  }
  new MutationObserver((rs) => { for (const r of rs) { if (r.type === 'attributes' && r.target.localName === 'canvas') L.push(at() + ' mark ' + name(r.target) + ' ' + r.target.getAttribute('data-bifrost-ink')); for (const n of r.addedNodes || []) if (n.localName === 'canvas') L.push(at() + ' added ' + name(n)); } })
    .observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-bifrost-ink'] });
  return 'logging';
})()`;

// Google Sheets as it loads: the window's lightness each tenth of a second, pictures around any change.
async function sheets(run) {
  const url = 'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit';
  // (the page's own world, from its first script: a tab opened blank, the logger put in as it starts)
  await t.main(({ app }, code) => {
    if (global.__bfLogOn) return;
    global.__bfLogOn = true;
    app.on('web-contents-created', (_e, wc) => {
      if (wc.getType() !== 'webview') return;
      wc.on('did-start-navigation', (d) => { if (d.isMainFrame && /docs\.google\.com/.test(d.url)) wc.__bfWant = true; });
      wc.on('dom-ready', () => { if (wc.__bfWant) wc.executeJavaScript(code).catch(() => {}); });
    });
  }, CANVAS_LOG);
  const { id, t0 } = await open(url);
  const caps = [];
  while (Date.now() - t0 < 9000) caps.push([Date.now() - t0, await capture(id, { pics: true, width: 560 })]);
  log(run, 'sheets: window/tab lightness as it loaded (%@ms):', caps.map(([at, c]) => `${c.win}/${c.tab}@${at}`).join(' '));
  // (pictures: each capture whose lightness is 15 or more from the one before, and the one before it)
  const idx = new Set();
  for (let i = 1; i < caps.length; i++) if (caps[i][1].win != null && caps[i - 1][1].win != null && Math.abs(caps[i][1].win - caps[i - 1][1].win) >= 15) { idx.add(i - 1); idx.add(i); }
  for (const i of [...idx].sort((x, y) => x - y).slice(0, 10)) printShot(`${run} sheets window @${caps[i][0]}`, caps[i][1].winPic);
  printShot(`${run} sheets window end`, caps[caps.length - 1][1].winPic);
  const cv = await js(id, 'JSON.stringify(window.__bfCv || null)');
  log(run, 'sheets canvases:', String(cv).slice(0, 3800));
  const ink = await iso(id, 'JSON.stringify(globalThis.__bifrostInk || null)');
  log(run, 'sheets ink stats:', String(ink).slice(0, 600));
  if (run === 'every') await menu(id);
  await close(id);
  await sleep(500);
}

// Sheets' menu items that are grayed out (Insert, Format, Extensions while it's view only): their color with
// Bifrost's stylesheets and without, what's behind them, and the rules for their color.
async function menu(id) {
  const code = `JSON.stringify((() => {
    const items = [...document.querySelectorAll('.menu-button, [role=menuitem], .goog-control')].filter((e) => /^(Insert|Format|Extensions|Data|Help)$/.test(e.textContent.trim())).slice(0, 4);
    const info = (e) => { const cs = getComputedStyle(e); return { tag: e.localName + '.' + String(e.className).trim().split(/\\s+/).slice(0, 4).join('.'), color: cs.color, opacity: cs.opacity, bg: cs.backgroundColor, fg: e.getAttribute('data-bifrost-fg'), pic: e.getAttribute('data-bifrost-pic'), aria: e.getAttribute('aria-disabled') }; };
    const now = items.map((e) => ({ text: e.textContent.trim(), ...info(e), kids: [...e.querySelectorAll('*')].slice(0, 3).map(info) }));
    const cur = [...document.adoptedStyleSheets];
    let without = [];
    try { document.adoptedStyleSheets = []; without = items.map((e) => getComputedStyle(e).color + ' / ' + [...e.querySelectorAll('*')].slice(0, 3).map((k) => getComputedStyle(k).color).join(' ')); } finally { document.adoptedStyleSheets = cur; }
    const rules = [];
    const e0 = items.find((e) => /Insert/.test(e.textContent)) || items[0];
    const els = e0 ? [e0, ...e0.querySelectorAll('*')] : [];
    const walk = (list, src) => { for (const r of list) { if (r.cssRules && !r.selectorText) { walk(r.cssRules, src); continue; } try { if (r.selectorText && els.some((x) => x.matches(r.selectorText)) && /(^|[^-])color/.test(r.style.cssText)) rules.push(src + ' :: ' + r.cssText.slice(0, 220)); } catch {} } };
    for (const sh of document.styleSheets) { try { walk(sh.cssRules, (sh.href || 'inline').slice(-40)); } catch { rules.push('(unreadable) ' + (sh.href || '').slice(-60)); } }
    cur.forEach((sh, i) => { try { walk(sh.cssRules, 'adopted' + i); } catch {} });
    return { adopted: cur.length, now, without, rules: rules.slice(-30) };
  })())`;
  log('every', 'sheets menu (isolated world):', String(await iso(id, code)).slice(0, 3900));
}

// apple.com's headline: what's under its middle, and its color with Bifrost's stylesheets and without.
async function apple(run) {
  const { id, t0 } = await open('https://www.apple.com/');
  await loaded(id, t0);
  await sleep(3000);
  const code = `JSON.stringify((() => {
    const h = [...document.querySelectorAll('h2, h1, .headline')].find((e) => { const r = e.getBoundingClientRect(); return r.width > 50 && r.top > 40 && r.top < innerHeight; });
    if (!h) return null;
    const r = h.getBoundingClientRect();
    const stack = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2).slice(0, 14).map((e) => { const cs = getComputedStyle(e); return e.localName + (e.id ? '#' + e.id : '') + '.' + String(e.className).trim().split(/\\s+/).slice(0, 3).join('.') + ' pos=' + cs.position + ' bg=' + cs.backgroundColor + (cs.backgroundImage !== 'none' ? ' img=' + cs.backgroundImage.slice(0, 70) : '') + (e.localName === 'img' ? ' src=' + (e.currentSrc || e.src).slice(-50) : '') + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height); });
    const sub = h.parentElement ? [...h.parentElement.querySelectorAll('p, a')].slice(0, 3) : [];
    const colors = () => [h, ...sub].map((e) => e.textContent.trim().slice(0, 20) + '=' + getComputedStyle(e).color + (e.getAttribute('data-bifrost-pic') ? ' pic' : '') + (e.getAttribute('data-bifrost-fg') ? ' fg=' + e.getAttribute('data-bifrost-fg') : ''));
    const now = colors();
    const cur = [...document.adoptedStyleSheets];
    let without = [];
    try { document.adoptedStyleSheets = []; without = colors(); } finally { document.adoptedStyleSheets = cur; }
    return { headline: h.textContent.trim().slice(0, 30), rect: [Math.round(r.left), Math.round(r.top)], stack, now, without };
  })())`;
  log(run, 'apple headline:', String(await iso(id, code)).slice(0, 3900));
  const c = await capture(id, { pics: true });
  printShot(`${run} apple window`, c.winPic);
  await close(id);
  await sleep(500);
}

// The window's own pixels and the tab's capture of a page, a few times a second apart.
async function both(run, url, name) {
  const { id, t0 } = await open(url);
  const at = await loaded(id, t0);
  await sleep(2500);
  for (let k = 0; k < 2; k++) {
    const c = await capture(id, { pics: true });
    log(run, name, `loaded ${at} ms; capture ${k}: window ${c.win}% tab ${c.tab}%`, c.winErr || '', c.tabErr || '');
    printShot(`${run} ${name} window ${k}`, c.winPic);
    printShot(`${run} ${name} tab ${k}`, c.tabPic);
    await sleep(900);
  }
  const under = await js(id, `JSON.stringify([[0.5, 0.45], [0.05, 0.5], [0.95, 0.5]].map(([x, y]) => document.elementsFromPoint(innerWidth * x, innerHeight * y).slice(0, 6).map((e) => e.localName + '.' + String(e.className).trim().split(/\\s+/).slice(0, 2).join('.') + ' bg=' + getComputedStyle(e).backgroundColor).join(' > ')))`);
  log(run, name, 'under points:', String(under).slice(0, 2000));
  const root = await js(id, `JSON.stringify({ html: getComputedStyle(document.documentElement).backgroundColor, body: document.body && getComputedStyle(document.body).backgroundColor, scheme: getComputedStyle(document.documentElement).colorScheme, metas: [...document.querySelectorAll('meta[name=color-scheme i]')].map((m) => m.content).join('|'), dark: matchMedia('(prefers-color-scheme: dark)').matches })`);
  log(run, name, 'root:', root);
  await close(id);
  await sleep(500);
}

try {
  await sleep(3000);
  // Dark mode.
  await set('webStyles.dark', true); await set('webStyles.recolor', false); await sleep(600);
  await sheets('dark');
  await both('dark', 'https://news.ycombinator.com/', 'hn');
  // Both off.
  await set('webStyles.dark', false); await sleep(600);
  await both('plain', 'https://www.bbc.com/news', 'bbc');
  await both('plain', 'https://news.ycombinator.com/', 'hn');
  // Catppuccin for every site, dark mode on.
  await set('webStyles.dark', true); await set('webStyles.recolor', true); await sleep(600);
  await sheets('every');
  await apple('every');
  await both('every', 'https://www.bbc.com/news', 'bbc');
} catch (e) {
  log('FAILED', e.stack || e.message);
} finally {
  log('main log:', t.logs.filter((l) => /\[styles\]|\[web-theme\]|Uncaught|TypeError/i.test(l) && !/dbus|NameHasOwner/.test(l)).slice(-20).join('\n'));
  await t.close().catch(() => {});
}
