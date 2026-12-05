// Scratch (not for main): real websites in Bifrost, each in every way it can look: as drawn (both off), dark mode,
// Catppuccin for every site in Mocha (dark mode on) and in Latte (dark mode off), and with Catppuccin's own styles
// (their import.json) with Catppuccin for every site, dark mode on and off. For each: a screenshot (SHOT lines),
// text whose contrast on the screen is low, and whether the page flickers as it loads and as it's scrolled (its
// lightness on the screen, frame by frame; the protocol calls Bifrost makes for it; its background as its styles
// say, each frame). node scratch-sites.mjs <Catppuccin's import.json>
import fs from 'node:fs';
import { launch, sleep } from './lib.mjs';

const IMPORT = process.argv[2];
const SITES = (process.env.SITES || [
  'https://en.wikipedia.org/wiki/Rainbow', 'https://github.com/catppuccin/catppuccin', 'https://news.ycombinator.com/',
  'https://developer.mozilla.org/en-US/docs/Web/CSS/color', 'https://www.bbc.com/news', 'https://www.youtube.com/',
  'https://www.google.com/search?q=catppuccin+theme', 'https://www.apple.com/',
  'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit',
  'https://www.reddit.com/r/unixporn/', 'https://stackoverflow.com/questions/11227809/why-is-processing-a-sorted-array-faster-than-processing-an-unsorted-array',
].join(' ')).split(' ');
const RUNS = (process.env.RUNS || 'plain,dark,every,latte,ctp,ctplatte').split(',');
const MODE = {
  plain: { dark: false, recolor: false }, dark: { dark: true, recolor: false }, every: { dark: true, recolor: true },
  latte: { dark: false, recolor: true }, ctp: { dark: true, recolor: true }, ctplatte: { dark: false, recolor: true },
};
const DARKISH = new Set(['dark', 'every', 'ctp']);
const log = (...a) => console.log('[sites]', ...a);
const t = await launch({ profile: 'sites', settings: { onboarding: { done: true }, appearance: { theme: 'mocha' } } });
const set = (p, v) => t.main((_, [p, v]) => global.__bifrost.settings.set(p, v), [p, v]);
const webviews = () => t.main(({ webContents }) => webContents.getAllWebContents().filter((w) => w.getType() === 'webview' && !w.isDestroyed()).map((w) => [w.id, w.getURL()]));

// What the window shows where the tab is (the tab's own capture has what's see-through in it black: a page with
// no background of its own came out black there, white on the screen).
await t.main(({ BrowserWindow }) => {
  global.__bfWin = async () => {
    const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().startsWith('bifrost://ui'));
    const r = await w.webContents.executeJavaScript("(() => { const v = [...document.querySelectorAll('#views webview')].find((e) => e.getBoundingClientRect().width > 50 && getComputedStyle(e).visibility !== 'hidden'); if (!v) return null; const b = v.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) }; })()");
    return r ? w.webContents.capturePage(r) : null;
  };
});
// The tab's lightness on the screen: its mean, and the share of it that's light (a 24 by 14 grid).
const lightness = (id) => t.main(async ({ webContents }, id) => {
  const w = webContents.fromId(id);
  if (!w || w.isDestroyed()) return null;
  let img;
  try { img = await global.__bfWin(); } catch { return null; }
  if (!img) return null;
  if (!img.getSize().width) return null;
  const s = img.resize({ width: 24, height: 14, quality: 'good' }), b = s.toBitmap();
  let sum = 0, light = 0, n = 0;
  for (let i = 0; i < b.length; i += 4) { const L = (0.2126 * b[i + 2] + 0.7152 * b[i + 1] + 0.0722 * b[i]) / 255; sum += L; if (L > 0.6) light++; n++; }
  return [Math.round((sum / n) * 100), Math.round((light / n) * 100)];
}, id);
const shot = async (id, name) => {
  const jpg = await t.main(async ({ webContents }, id) => {
    const w = webContents.fromId(id);
    for (let i = 0; i < 5; i++) { try { const img = await global.__bfWin(); if (img && img.getSize().width) return img.resize({ width: 1000 }).toJPEG(62).toString('base64'); } catch { /* not drawn yet */ } await new Promise((r) => setTimeout(r, 500)); }
    return '';
  }, id);
  if (!jpg) { log('no screenshot of', name); return; }
  console.log('SHOTSTART ' + name);
  for (let i = 0; i < jpg.length; i += 4000) console.log('SHOT ' + jpg.slice(i, i + 4000));
  console.log('SHOTEND');
};
// Text in the page's view whose letters are close to what's behind them on the screen: each text's box, its
// darkest and lightest 3% (the letters and what's behind them, either way round), and their contrast.
const TEXTS = `JSON.stringify((() => {
  const out = []; const W = innerWidth, H = innerHeight;
  if (!document.body) return { W, H, rects: out };
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeValue.trim().length > 2 ? 1 : 3) });
  let n;
  while ((n = tw.nextNode()) && out.length < 500) {
    const el = n.parentElement; if (!el) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility !== 'visible' || +cs.opacity < 0.3 || parseFloat(cs.fontSize) < 9) continue;
    const r = document.createRange(); r.selectNodeContents(n);
    const b = r.getClientRects()[0];
    if (!b || b.width < 10 || b.height < 8 || b.top < 0 || b.bottom > H || b.left < 0 || b.right > W) continue;
    // (what's at its middle is this text's element: not covered)
    const at = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    if (!at || !(at === el || el.contains(at) || at.contains(el))) continue;
    out.push([Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height), n.nodeValue.trim().slice(0, 36), cs.color]);
  }
  return { W, H, rects: out };
})())`;
const contrast = (id) => t.main(async ({ webContents }, [id, TEXTS]) => {
  const w = webContents.fromId(id);
  let page;
  try { page = JSON.parse(await w.executeJavaScript(TEXTS)); } catch (e) { return { error: e.message }; }
  const img = await global.__bfWin();
  const sz = img.getSize(), b = img.toBitmap(), k = sz.width / page.W;
  const lum = (r, g, bl) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl); };
  const low = []; let n = 0;
  for (const [x, y, wd, ht, text, color] of page.rects) {
    const px = [];
    for (let yy = Math.round(y * k); yy < Math.min(sz.height, Math.round((y + ht) * k)); yy++) for (let xx = Math.round(x * k); xx < Math.min(sz.width, Math.round((x + wd) * k)); xx++) { const i = (yy * sz.width + xx) * 4; px.push([lum(b[i + 2], b[i + 1], b[i]), b[i + 2], b[i + 1], b[i]]); }
    if (px.length < 40) continue;
    px.sort((a, c) => a[0] - c[0]);
    const lo = px[Math.floor(px.length * 0.03)], hi = px[Math.floor(px.length * 0.97)];
    const ratio = (hi[0] + 0.05) / (lo[0] + 0.05);
    n++;
    if (ratio < 3) low.push([+ratio.toFixed(2), text, 'rgb(' + lo.slice(1).join(',') + ')', 'rgb(' + hi.slice(1).join(',') + ')', color, x + ',' + y]);
  }
  low.sort((a, c) => a[0] - c[0]);
  return { n, low };
}, [id, TEXTS]);
const FLICK = `(() => { window.__bfFlick = []; const t0 = performance.now(); let last = '';
  const tick = () => { const b = (document.body ? getComputedStyle(document.body).backgroundColor : '') + ' | ' + getComputedStyle(document.documentElement).backgroundColor;
    if (b !== last) { window.__bfFlick.push(Math.round(performance.now() - t0) + ' ' + b); last = b; }
    if (performance.now() - t0 < 4500) requestAnimationFrame(tick); };
  requestAnimationFrame(tick); return true; })()`;
// Light then dark then light (or the other way) on the screen, by more than a third of the page.
const flips = (seq) => {
  let n = 0, dir = 0;
  for (let i = 1; i < seq.length; i++) {
    const d = seq[i][0] - seq[i - 1][0];
    if (Math.abs(d) < 25) continue;
    const s = Math.sign(d);
    if (dir && s !== dir) n++;
    dir = s;
  }
  return n;
};
const visit = async (url, run) => {
  try { await visitOne(url, run); } catch (e) { log(run, url, 'FAILED', e.message.split('\n')[0]); }
};
const visitOne = async (url, run) => {
  const host = new URL(url).hostname.replace(/^www\./, '');
  const before = new Set((await webviews()).map(([id]) => id));
  const t0 = Date.now();
  await t.main((_, url) => global.__bifrost.registry.list().find((c) => !c.isPrivate).send('open-url', { url }), url);
  let id = null;
  while (!id && Date.now() - t0 < 10000) { id = ((await webviews()).find(([i]) => !before.has(i)) || [])[0]; if (!id) await sleep(20); }
  if (!id) { log(run, host, 'no tab'); return; }
  // As it loads: its lightness on the screen, every tenth of a second, and what Bifrost tells it (dark mode on,
  // and the light or dark it's told).
  const seq = [], told = [];
  let loadedAt = null;
  while (Date.now() - t0 < 25000) {
    const l = await lightness(id);
    if (l) seq.push([l[0], l[1], Date.now() - t0]);
    const st = await t.main(({ webContents }, id) => { const w = webContents.fromId(id); if (!w || w.isDestroyed()) return null; const wt = global.__require('./web-theme'); return { loading: w.isLoading(), told: String(wt.darkModeOn(w)) }; }, id);
    if (!st) break;
    if (!told.length || told[told.length - 1][0] !== st.told) told.push([st.told, Date.now() - t0]);
    if (!st.loading && loadedAt == null) loadedAt = Date.now() - t0;
    if (loadedAt != null && Date.now() - t0 - loadedAt > 3000) break;
    await sleep(70);
  }
  const brief = (q) => { const out = []; for (const x of q) if (!out.length || Math.abs(out[out.length - 1][0] - x[0]) >= 3) out.push(x); return out.map(([m, li, at]) => `${m}/${li}@${at}`).join(' '); };
  log(run, host, `loaded ${loadedAt} ms`, '| lightness as it loaded (mean%/light%@ms, as it changed):', brief(seq), `| flips ${flips(seq)}`, '| dark mode told:', told.map(([v, at]) => v + '@' + at).join(' '));
  // Contrast.
  const c = await contrast(id).catch((e) => ({ error: e.message }));
  if (c.error) log(run, host, 'contrast: ERR', c.error);
  else log(run, host, `contrast: ${c.n} texts, ${c.low.filter((x) => x[0] < 3).length} under 3:1, ${c.low.filter((x) => x[0] < 2).length} under 2:1`, c.low.length ? '| lowest: ' + JSON.stringify(c.low.slice(0, 10)) : '');
  await shot(id, `${run} ${host}`);
  // Scrolled: each frame's background as the page's styles say, and its lightness on the screen.
  await t.main(({ webContents }, [id, code]) => webContents.fromId(id).executeJavaScript(code).catch(() => null), [id, FLICK]);
  const sseq = [];
  const s0 = Date.now();
  for (let k = 0; k < 6; k++) {
    await t.main(({ webContents }, [id, dy]) => webContents.fromId(id).sendInputEvent({ type: 'mouseWheel', x: 600, y: 400, deltaX: 0, deltaY: dy }), [id, k < 4 ? -500 : 900]).catch(() => {});
    for (let j = 0; j < 3; j++) { const l = await lightness(id); if (l) sseq.push([l[0], l[1], Date.now() - s0]); }
  }
  await sleep(400);
  const fl = await t.main(({ webContents }, id) => webContents.fromId(id).executeJavaScript('window.__bfFlick || []').catch(() => []), id);
  const toldNow = await t.main(({ webContents }, id) => String(global.__require('./web-theme').darkModeOn(webContents.fromId(id))), id);
  log(run, host, 'scrolled: lightness', sseq.map(([m, li]) => `${m}/${li}`).join(' '), `| flips ${flips(sseq)} | background changes: ${fl.length - 1}`, fl.length > 1 ? JSON.stringify(fl.slice(0, 8)) : '', `| dark mode told now: ${toldNow}`);
  await shot(id, `${run} ${host} scrolled`);
  await t.main(({ webContents }, id) => { const w = webContents.fromId(id); if (w && !w.isDestroyed()) w.close(); }, id).catch(() => {});
  await sleep(500);
};
try {
  await sleep(3000);
  let imported = false;
  for (const run of RUNS) {
    if (run.startsWith('ctp') && !imported) {
      const r = await t.main(async (_, text) => global.__bifrost.webStyles.importStylus(text), fs.readFileSync(IMPORT, 'utf8'));
      log('Catppuccin’s styles brought in:', JSON.stringify({ added: r.added, total: r.total, failed: r.failed.length }));
      imported = true;
    }
    await set('webStyles.dark', MODE[run].dark);
    await set('webStyles.recolor', MODE[run].recolor);
    await sleep(800);
    log('==== run', run, JSON.stringify(MODE[run]), DARKISH.has(run) ? '(dark)' : '(light)');
    for (const u of SITES) await visit(u, run);
  }
} catch (e) {
  log('FAILED', e.stack || e.message);
} finally {
  log('main log:', t.logs.filter((l) => /\[styles\]|\[web-theme\]|Uncaught|TypeError/i.test(l) && !/dbus|NameHasOwner/.test(l)).slice(-25).join('\n'));
  await t.close().catch(() => {});
}
