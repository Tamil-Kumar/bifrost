// Scratch (not for main): a YouTube page opened in a new tab, in one running Bifrost, each way in turn: what each thing
// Bifrost does there costs, with everything else the same (cookies, what's cached, YouTube's experiments).
import { launch, sleep } from './lib.mjs';
const PAGES = { watch: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', home: 'https://www.youtube.com/', search: 'https://www.youtube.com/results?search_query=big+buck+bunny' };
const page = process.env.PAGE || 'watch', url = PAGES[page];
const W = (dark, recolor, matchTheme) => ({ dark, recolor, matchTheme });
const V = {
  default: {}, nodoc: { x: 'nodoc' }, noscript: { x: 'noscript' }, both: { x: 'nodoc,noscript' }, nonet: { x: 'nonet' }, nowatch: { x: 'nowatch' }, nothen: { x: 'nothen,notick' }, none: { x: 'nodoc,noscript,nojson,nothen,notick,nowatch' },
  dark: { web: W(true, false, false) }, catppuccin: { web: W(true, false, true) }, every: { web: W(true, true, true) },
};
const list = (process.env.VARIANTS || Object.keys(V).join(',')).split(',');
const ROUNDS = Number(process.env.ROUNDS || 8), SETTLE = Number(process.env.SETTLE || 5500);
const log = (...a) => console.log('YT', page, ...a);
const med = (l) => { const s = l.filter((x) => x != null && !Number.isNaN(x)).sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
const t = await launch({ profile: 'ytnt', width: 1440, height: 900, args: ['about:blank'], settings: { onboarding: { done: true }, appearance: { theme: 'mocha' }, webStyles: { dark: false, recolor: false, matchTheme: false } } });
await sleep(4000);
const all = {};
async function one(name, keep) {
  const v = V[name], w = v.web || W(false, false, false);
  const r = await t.main(async ({ app, webContents, BrowserWindow }, [url, x, w, prof, SETTLE]) => {
    const B = global.__bifrost, wait = (ms) => new Promise((q) => setTimeout(q, ms));
    for (const k of ['dark', 'recolor', 'matchTheme']) if (B.settings.get('webStyles')[k] !== w[k]) B.settings.set('webStyles.' + k, w[k]);
    global.__bfX = x || ''; global.__ytHeld = []; await wait(300);
    let wc = null, t0 = 0;
    const got = new Promise((r) => { const f = (_e, c) => { if (c.getType() === 'webview') { app.off('web-contents-created', f); wc = c; r(); } }; app.on('web-contents-created', f); });
    const c0 = process.cpuUsage(); t0 = Date.now();
    B.registry.lastFocused().send('open-url', { url, background: false }); await got;
    // (in the page: when each thing is there)
    const watch = `(() => { if (window.__at) return; const at = window.__at = {}; const look = () => { const q = (s) => document.querySelector(s); if (!at.head && q('ytd-masthead #search, ytd-masthead yt-searchbox, ytd-masthead input')) at.head = performance.now(); if (!at.title && q('ytd-watch-metadata h1 yt-formatted-string')) at.title = performance.now(); if (!at.items && document.querySelectorAll('ytd-rich-item-renderer, ytd-video-renderer, yt-lockup-view-model, ytd-compact-video-renderer').length > 3) at.items = performance.now(); const p = document.getElementById('movie_player'); if (!at.player && p && p.getPlayerResponse) at.player = performance.now(); }; const i = setInterval(look, 25); setTimeout(() => clearInterval(i), 12000); })()`;
    wc.on('did-navigate', () => { wc.executeJavaScript(watch).catch(() => {}); });
    let dbg = false;
    if (prof) wc.once('did-start-navigation', () => { try { if (!wc.debugger.isAttached()) wc.debugger.attach('1.3'); wc.debugger.sendCommand('Profiler.enable').then(() => wc.debugger.sendCommand('Profiler.setSamplingInterval', { interval: 500 })).then(() => wc.debugger.sendCommand('Profiler.start')).then(() => { dbg = true; }).catch(() => {}); } catch { /* none */ } });
    await wait(SETTLE);
    let prof1 = null;
    if (dbg) try { const p = (await wc.debugger.sendCommand('Profiler.stop')).profile; const self = new Map(), dt = p.timeDeltas; p.samples.forEach((id, i) => self.set(id, (self.get(id) || 0) + (dt[i + 1] || 0))); const fns = new Map(); let total = 0; for (const n of p.nodes) { const ms = (self.get(n.id) || 0) / 1000; if (!ms) continue; const u = n.callFrame.url || '(' + (n.callFrame.functionName || 'native') + ')'; if (/idle|program/.test(u)) continue; total += ms; const mine = /preload|sandbox_bundle|node:electron|^$/.test(u) || /src\/preload/.test(u); const k = mine ? 'BIFROST ' + (n.callFrame.functionName || '(anon)') + ':' + n.callFrame.lineNumber : u.replace(/\?.*/, '').split('/').slice(-2).join('/').slice(-44); fns.set(k, (fns.get(k) || 0) + ms); } prof1 = { total: Math.round(total), top: [...fns].sort((a, b) => b[1] - a[1]).slice(0, 22).map(([k, v]) => k + ' ' + Math.round(v)) }; } catch (e) { prof1 = { err: e.message }; }
    const o = await wc.executeJavaScript(`new Promise((done) => { const n = performance.getEntriesByType('navigation')[0] || {}, f = performance.getEntriesByName('first-contentful-paint')[0]; let lcp = 0, lt = 0; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); new PerformanceObserver((l) => { for (const e of l.getEntries()) lt += e.duration; }).observe({ type: 'longtask', buffered: true }); } catch {} const b = performance.getEntriesByType('resource').find((e) => /base\\.js/.test(e.name)); setTimeout(() => done({ origin: performance.timeOrigin, ttfb: n.responseStart, docEnd: n.responseEnd, fcp: f ? f.startTime : 0, lcp, dcl: n.domContentLoadedEventEnd, load: n.loadEventEnd, lt, at: window.__at || {}, base: b ? [Math.round(b.startTime), Math.round(b.responseEnd), Math.round(b.transferSize / 1024)] : null, dark: document.documentElement.hasAttribute('dark'), bg: getComputedStyle(document.querySelector('ytd-app') || document.body).backgroundColor }), 150); })`).catch((e) => ({ err: e.message }));
    const c1 = process.cpuUsage(c0);
    const B2 = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().startsWith('bifrost://ui')); await B2.webContents.executeJavaScript(`window.__wbTest ? window.__wbTest.command('closeTab') : 0`).catch(() => {});
    return { ...o, start: o.origin ? o.origin - t0 : null, main: (c1.user + c1.system) / 1000, held: global.__ytHeld, prof: prof1 };
  }, [url, v.x, w, keep === 'prof', SETTLE]);
  if (r.err || !r.at) { log(name, 'FAILED', JSON.stringify(r).slice(0, 300)); return; }
  if (keep === 'prof') { log(name, 'PROFILE', JSON.stringify(r.prof)); return; }
  const f = { start: r.start, ttfb: r.ttfb, docEnd: r.docEnd, fcp: r.fcp, head: r.at.head, title: r.at.title, items: r.at.items, player: r.at.player, lcp: r.lcp, load: r.load, long: r.lt, main: r.main };
  for (const k in f) f[k] = f[k] == null ? null : Math.round(f[k]);
  log(name, keep ? 'load' : 'warm', JSON.stringify(f), 'base', JSON.stringify(r.base), 'held', JSON.stringify(r.held.map((h) => [h.kind, h.size >> 10, h.body, h.edit, h.send, h.same])), r.dark, r.bg);
  if (keep) (all[name] ||= []).push(f);
}
try {
  for (let i = 0; i < 4; i++) await one(i % 2 ? 'none' : 'default', false);
  for (let r = 0; r < ROUNDS; r++) for (const name of [...list].sort(() => Math.random() - 0.5)) await one(name, true);
  for (const name of list) if (V[name].web || name === 'default') await one(name, 'prof');
} catch (e) { log('FAILED', (e.stack || e.message).slice(0, 500)); }
for (const name of list) { const l = all[name] || []; const o = { n: l.length }; for (const k of ['start', 'ttfb', 'docEnd', 'fcp', 'head', 'title', 'items', 'player', 'lcp', 'load', 'long', 'main']) o[k] = med(l.map((x) => x[k])); log('SUM', name.padEnd(9), JSON.stringify(o)); }
await t.close().catch(() => {}); process.exit(0);
