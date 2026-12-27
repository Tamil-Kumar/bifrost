// Scratch (not for main): YouTube's pages in Bifrost 0.54.0's ways and in this one's, in new tabs, in turn, in one browser:
// a watch page held till it's all there or streamed; Catppuccin for every site's old engine or the new one.
import { launch, sleep } from './lib.mjs';
import path from 'node:path';
const OLD = path.resolve('../../src/preload/recolor-old.js'), NEW = path.resolve('../../src/preload/recolor.js');
const URLS = { watch: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', home: 'https://www.youtube.com/', search: 'https://www.youtube.com/results?search_query=blender' };
const off = { dark: false, recolor: false, matchTheme: false }, every = { dark: true, recolor: true, matchTheme: true };
const V = { was: { x: 'hold', w: off, old: true }, now: { w: off }, everyWas: { x: 'hold', w: every, old: true }, everyNow: { w: every } };
const PLAN = [['watch', ['was', 'now', 'everyWas', 'everyNow'], Number(process.env.ROUNDS || 12)], ['home', ['now', 'everyWas', 'everyNow'], 8], ['search', ['now', 'everyWas', 'everyNow'], 6]];
const log = (...a) => console.log('YT', ...a);
const med = (l) => { const s = l.filter((x) => x != null && !Number.isNaN(x)).sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
const t = await launch({ profile: 'yta', width: 1440, height: 900, args: ['about:blank'], settings: { onboarding: { done: true }, appearance: { theme: 'mocha' }, webStyles: off } });
await sleep(4000);
const first = await t.main(async ({ net }) => { const r = await net.fetch('https://www.youtube.com/watch?v=aqz-KE-bpKQ'); const h = await r.text(); const m = /<script[^>]*>[^<]{0,80}ytInitialPlayerResponse\s*=\s*\{/.exec(h); return { status: r.status, size: h.length, at: m ? m.index : -1, tag: m ? m[0].slice(0, 120) : '' }; });
log('page', JSON.stringify(first));
if (first.status !== 200 || first.at < 0) { log('YouTube isn’t giving this machine its pages: nothing measured'); await t.close().catch(() => {}); process.exit(0); }
await t.main(({ ipcMain }) => {
  const kept = new Map();
  ipcMain.on('old:ir-get', (e, key) => { let o = ''; try { o = new URL(e.senderFrame.url).origin; } catch { /* gone */ } e.returnValue = kept.get(o + key) || null; });
  ipcMain.on('old:ir-put', (e, key, text) => { let o = ''; try { o = new URL(e.senderFrame.url).origin; } catch { /* gone */ } kept.set(o + key, text); });
});
const all = {};
async function one(page, name, keep, x2 = '') {
  const v = V[name];
  const r = await t.main(async ({ app, BrowserWindow }, [url, x, w, engine]) => {
    const B = global.__bifrost, wait = (ms) => new Promise((q) => setTimeout(q, ms));
    for (const k of ['dark', 'recolor', 'matchTheme']) if (B.settings.get('webStyles')[k] !== w[k]) B.settings.set('webStyles.' + k, w[k]);
    if (global.__engine !== engine) { global.__engine = engine; try { B.mainSession.unregisterPreloadScript('bifrost-recolor'); } catch { /* none */ } B.mainSession.registerPreloadScript({ type: 'frame', id: 'bifrost-recolor', filePath: engine }); }
    global.__bfX = x || ''; global.__ytHeld = []; await wait(500);
    let wc = null; const got = new Promise((r) => { const f = (_e, c) => { if (c.getType() === 'webview') { app.off('web-contents-created', f); wc = c; r(); } }; app.on('web-contents-created', f); });
    const errs = []; B.registry.lastFocused().send('open-url', { url, background: false }); await got;
    wc.on('console-message', (e) => { if (/Trusted|Content Security|SyntaxError|ytInitial/i.test(e.message)) errs.push(e.message.slice(0, 160)); });
    const watch = `(() => { if (window.__at) return; const at = window.__at = {}; const look = () => { const q = (s) => document.querySelector(s); if (!at.head && q('ytd-masthead #search, ytd-masthead yt-searchbox, ytd-masthead input')) at.head = performance.now(); if (!at.title && q('ytd-watch-metadata h1 yt-formatted-string')) at.title = performance.now(); if (!at.items && document.querySelectorAll('yt-lockup-view-model, ytd-compact-video-renderer, ytd-rich-item-renderer, ytd-video-renderer').length > 3) at.items = performance.now(); const p = document.getElementById('movie_player'); if (!at.player && p && p.getPlayerResponse) at.player = performance.now(); }; const i = setInterval(look, 20); setTimeout(() => clearInterval(i), 9000); })()`;
    wc.on('did-navigate', () => { wc.executeJavaScript(watch).catch(() => {}); });
    await wait(5000);
    const o = await wc.executeJavaScript(`new Promise((done) => { const n = performance.getEntriesByType('navigation')[0] || {}, f = performance.getEntriesByName('first-contentful-paint')[0]; let lcp = 0; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); } catch {} setTimeout(() => done({ title: document.title, dcl: n.domContentLoadedEventStart, ttfb: n.responseStart, docEnd: n.responseEnd, fcp: f ? f.startTime : 0, lcp, at: window.__at || {}, keys: (() => { try { return Object.keys(ytInitialPlayerResponse).filter((k) => /ad|mark/i.test(k)); } catch { return null; } })() }), 120); })`).catch((e) => ({ err: e.message }));
    let stats = null; try { stats = JSON.parse(await wc.executeJavaScriptInIsolatedWorld(999, [{ code: 'JSON.stringify(globalThis.__bifrostRecolor || null)' }])); } catch { /* none */ }
    const B2 = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().startsWith('bifrost://ui')); await B2.webContents.executeJavaScript(`window.__wbTest.command('closeTab')`).catch(() => {});
    return { ...o, held: global.__ytHeld, errs, stats };
  }, [URLS[page], [v.x, x2].filter(Boolean).join(','), v.w, v.old ? OLD : NEW]);
  if (x2) { log('the change on the real page:', JSON.stringify({ keys: r.keys, held: r.held, errs: r.errs, err: r.err })); return; }
  if (r.err || !r.at) { log(page, name, 'FAILED', JSON.stringify(r).slice(0, 300)); return; }
  const s = r.stats || {};
  const f = { ttfb: r.ttfb, docEnd: r.docEnd, dcl: r.dcl, fcp: r.fcp, head: r.at.head, title: r.at.title, items: r.at.items, player: r.at.player, lcp: r.lcp, engine: s.ms, rules: s.rules, kept: s.cached || 0, writes: s.writes };
  for (const k in f) f[k] = f[k] == null ? null : Math.round(f[k]);
  if (r.errs.length) log(page, name, 'said', JSON.stringify(r.errs));
  if (!keep) log('  first', page, name.padEnd(9), JSON.stringify(f)); else (all[page + ' ' + name] ||= []).push(f);
}
try {
  for (const [page, list] of PLAN) { for (const n of list) await one(page, n, false); }
  await one('watch', 'now', false, 'mark');
  for (const [page, list, rounds] of PLAN) for (let r = 0; r < rounds; r++) for (const name of [...list].sort(() => Math.random() - 0.5)) await one(page, name, true);
} catch (e) { log('FAILED', (e.stack || e.message).slice(0, 500)); }
for (const [k, l] of Object.entries(all)) { const o = { n: l.length }; for (const f of Object.keys(l[0])) o[f] = med(l.map((x) => x[f])); o.anew = l.filter((x) => x.rules > 1000).length; log('SUM', k.padEnd(17), JSON.stringify(o)); }
await t.close().catch(() => {}); process.exit(0);
