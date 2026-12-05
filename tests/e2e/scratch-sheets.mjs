// Scratch (not for main): a public Google Sheet in Bifrost, as drawn, in dark mode, and in Catppuccin for every
// site: a screenshot each (SHOT lines), what the page draws its cells' text in (fillText's fillStyle), its
// canvases and which are turned, what it reads of CSS while it draws, and what's at a cell on the screen.
import { launch, sleep } from './lib.mjs';

const URLS = (process.env.SHEETS || 'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit').split(' ');
const RUNS = (process.env.RUNS || 'every,dark').split(',');
// The cells' text drawn in a light lavender (as on a sheet whose text is that color), through Bifrost's own drawing
// (CANVAS_TEXT): what Bifrost makes of it with Sheets' own fills and transforms.
const FORCE = `(() => {
  const P = CanvasRenderingContext2D.prototype;
  if (P.__bfForce) return 'again';
  const ours = P.fillText;
  const st = ours.__bifrostText;
  P.fillText = function (text, x, y, mw) {
    if (/^#000000$/i.test(String(this.fillStyle))) this.fillStyle = '#b4befe';
    return mw === undefined ? ours.call(this, text, x, y) : ours.call(this, text, x, y, mw);
  };
  P.__bfForce = true;
  return 'forced; Bifrost drawing text: ' + !!st + ', on: ' + JSON.stringify(st && st.m);
})()`;
const SAMPLE = `JSON.stringify((() => {
  const cv = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  if (!cv) return null;
  const g = cv.getContext('2d'); const d = g.getImageData(0, 0, Math.min(cv.width, 900), Math.min(cv.height, 500)).data;
  const n = {}; for (let i = 0; i < d.length; i += 4) { const k = d[i] + ',' + d[i + 1] + ',' + d[i + 2]; n[k] = (n[k] || 0) + 1; }
  return { size: cv.width + 'x' + cv.height, ink: cv.getAttribute('data-bifrost-ink'), top: Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 12) };
})())`;
const log = (...a) => console.log('[sheets]', ...a);
const t = await launch({ profile: 'sheets', settings: { onboarding: { done: true }, appearance: { theme: 'mocha' } } });
const set = (p, v) => t.main((_, [p, v]) => global.__bifrost.settings.set(p, v), [p, v]);
const webviews = () => t.main(({ webContents }) => webContents.getAllWebContents().filter((w) => w.getType() === 'webview' && !w.isDestroyed()).map((w) => [w.id, w.getURL()]));
const js = (id, code) => t.main(async ({ webContents }, [id, code]) => { try { return await webContents.fromId(id).executeJavaScript(code); } catch (e) { return 'ERR ' + e.message; } }, [id, code]);
const shot = async (id, name) => {
  const jpg = await t.main(async ({ webContents }, id) => {
    const w = webContents.fromId(id);
    for (let i = 0; i < 5; i++) { try { const img = await w.capturePage(); if (img.getSize().width) return img.resize({ width: 1100 }).toJPEG(70).toString('base64'); } catch { /* not drawn yet */ } await new Promise((r) => setTimeout(r, 500)); }
    return '';
  }, id);
  if (!jpg) { log('no screenshot of', name); return; }
  console.log('SHOTSTART ' + name);
  for (let i = 0; i < jpg.length; i += 4000) console.log('SHOT ' + jpg.slice(i, i + 4000));
  console.log('SHOTEND');
};
// In the page's own world: what it draws text in, the rectangles it fills, the CSS it reads (getPropertyValue, and
// the color properties read off computed styles).
const HOOK = `(() => {
  if (window.__bfHook) return 'again';
  const L = window.__bfHook = { text: {}, fills: {}, reads: {}, props: {} };
  const bump = (o, k) => { o[k] = (o[k] || 0) + 1; };
  for (const P of [window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype, window.OffscreenCanvasRenderingContext2D && OffscreenCanvasRenderingContext2D.prototype].filter(Boolean)) {
    const ft = P.fillText;
    P.fillText = function (s, ...a) { bump(L.text, String(this.fillStyle) + ' | ' + String(this.font).slice(0, 50) + ' | ' + String(s).slice(0, 12)); return ft.call(this, s, ...a); };
    const fr = P.fillRect;
    P.fillRect = function (...a) { bump(L.fills, String(this.fillStyle)); return fr.apply(this, a); };
  }
  const gpv = CSSStyleDeclaration.prototype.getPropertyValue;
  CSSStyleDeclaration.prototype.getPropertyValue = function (p) { const v = gpv.call(this, p); bump(L.reads, p + '=' + String(v).trim().slice(0, 50)); return v; };
  for (const p of ['color', 'backgroundColor', 'fill', 'borderColor', 'caretColor', 'colorScheme']) {
    const d = Object.getOwnPropertyDescriptor(CSSStyleDeclaration.prototype, p);
    if (!d || !d.get) continue;
    Object.defineProperty(CSSStyleDeclaration.prototype, p, { ...d, get() { const v = d.get.call(this); bump(L.props, p + '=' + String(v).slice(0, 50)); return v; } });
  }
  const mm = window.matchMedia;
  window.matchMedia = function (q) { const r = mm.call(this, q); bump(L.props, 'matchMedia ' + q + '=' + r.matches); return r; };
  return 'hooked';
})()`;
const top = (o, n = 25) => Object.entries(o || {}).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => v + '× ' + k);
const visit = async (url, run) => {
  const before = new Set((await webviews()).map(([id]) => id));
  const t0 = Date.now();
  await t.main((_, url) => global.__bifrost.registry.list().find((c) => !c.isPrivate).send('open-url', { url }), url);
  let id = null;
  while (!id && Date.now() - t0 < 10000) { id = ((await webviews()).find(([i]) => !before.has(i)) || [])[0]; if (!id) await sleep(50); }
  if (!id) { log(run, 'no tab'); return; }
  while (Date.now() - t0 < 30000 && (await t.main(({ webContents }, id) => webContents.fromId(id).isLoading(), id))) await sleep(250);
  await sleep(7000);
  log(run, 'url', await t.main(({ webContents }, id) => webContents.fromId(id).getURL(), id), 'title', await js(id, 'document.title'));
  await shot(id, run + ' before');
  log(run, 'force', await js(id, FORCE));
  // Redrawn: the window a bit narrower and back, a scroll down and up.
  await t.main(async ({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find((x) => x.isVisible()) || BrowserWindow.getAllWindows()[0]; const [a, b] = w.getSize(); w.setSize(a - 40, b); await new Promise((r) => setTimeout(r, 1200)); w.setSize(a, b); });
  await sleep(1500);
  await t.main(async ({ webContents }, id) => { const w = webContents.fromId(id); for (const dy of [-240, 240]) { w.sendInputEvent({ type: 'mouseWheel', x: 500, y: 400, deltaX: 0, deltaY: dy }); await new Promise((r) => setTimeout(r, 900)); } }, id);
  await sleep(2000);
  log(run, 'CANVAS PIXELS', String(await js(id, SAMPLE)).slice(0, 1500));
  const page = await js(id, `JSON.stringify((() => {
    const cvs = [...document.querySelectorAll('canvas')].map((c) => { const r = c.getBoundingClientRect(); return [c.width + 'x' + c.height, Math.round(r.width) + 'x' + Math.round(r.height) + '@' + Math.round(r.left) + ',' + Math.round(r.top), (typeof c.className === 'string' ? c.className : '').slice(0, 40), c.getAttribute('data-bifrost-ink'), getComputedStyle(c).filter.slice(0, 30)].join(' '); });
    const inked = [...document.querySelectorAll('[data-bifrost-ink]')].filter((e) => e.localName !== 'canvas').slice(0, 20).map((e) => e.localName + '.' + (typeof e.className === 'string' ? e.className.slice(0, 40) : '') + ' ' + e.getAttribute('data-bifrost-ink') + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height));
    const chain = []; for (const [x, y] of [[0.3, 0.35], [0.5, 0.5]]) { let e = document.elementFromPoint(innerWidth * x, innerHeight * y); const c = []; for (let k = 0; e && k < 12; e = e.parentElement, k++) { const s = getComputedStyle(e); c.push(e.localName + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\\s+/).slice(0, 2).join('.') : '') + ' color=' + s.color + ' bg=' + s.backgroundColor + (s.filter !== 'none' ? ' FILTER' : '') + (e.getAttribute('data-bifrost-ink') ? ' INK=' + e.getAttribute('data-bifrost-ink') : '')); } chain.push(c); }
    return { dark: matchMedia('(prefers-color-scheme: dark)').matches, rootScheme: getComputedStyle(document.documentElement).colorScheme, metas: [...document.querySelectorAll('meta[name=color-scheme i]')].map((m) => m.content).join('|'), canvases: cvs, inked, chain, bodyColor: getComputedStyle(document.body).color, htmlClass: document.documentElement.className.slice(0, 120), bodyClass: document.body.className.slice(0, 120) };
  })())`);
  log(run, 'PAGE', String(page).slice(0, 4000));
  const pre = await t.main(async ({ webContents }, id) => { try { return await webContents.fromId(id).executeJavaScriptInIsolatedWorld(999, [{ code: 'JSON.stringify({ ink: globalThis.__bifrostInk || null, recolor: globalThis.__bifrostRecolor ? { on: globalThis.__bifrostRecolor.on, vars: globalThis.__bifrostRecolor.vars, rules: globalThis.__bifrostRecolor.rules } : null })' }]); } catch (e) { return 'ERR ' + e.message; } }, id);
  log(run, 'PRELOAD', String(pre).slice(0, 1500));
  await shot(id, run + ' after');
  await t.main(({ webContents }, id) => { const w = webContents.fromId(id); if (w && !w.isDestroyed()) w.close(); }, id).catch(() => {});
  await sleep(800);
};
try {
  await sleep(3000);
  for (const run of RUNS) {
    await set('webStyles.dark', run !== 'plain');
    await set('webStyles.recolor', run === 'every');
    await sleep(500);
    for (const u of URLS) { try { await visit(u, run); } catch (e) { log(run, 'FAILED', e.message.split('\n')[0]); } }
  }
} catch (e) {
  log('FAILED', e.stack || e.message);
} finally {
  log('main log:', t.logs.filter((l) => /\[styles\]|\[web-theme\]|error/i.test(l) && !/dbus|NameHasOwner/.test(l)).slice(-15).join('\n'));
  await t.close().catch(() => {});
}
