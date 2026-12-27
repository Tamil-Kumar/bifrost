// Scratch (not for main): a watch page held till it's all there (0.54) or changed by its own tab as it streams in (now), in
// new tabs, in turn; and that the change works on YouTube's real page.
import { launch, sleep } from './lib.mjs';
const URLS = { watch: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ' };
const W = (dark, recolor, matchTheme) => ({ dark, recolor, matchTheme });
const V = { held: { x: 'hold' }, streamed: {}, everyHeld: { x: 'hold', web: W(true, true, true) }, everyStreamed: { web: W(true, true, true) } };
const list = Object.keys(V), ROUNDS = Number(process.env.ROUNDS || 14);
const log = (...a) => console.log('YT', ...a);
const med = (l) => { const s = l.filter((x) => x != null && !Number.isNaN(x)).sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
const t = await launch({ profile: 'yts', width: 1440, height: 900, args: ['about:blank'], settings: { onboarding: { done: true }, appearance: { theme: 'mocha' }, webStyles: { dark: false, recolor: false, matchTheme: false } } });
await sleep(4000);
log('page', JSON.stringify(await t.main(async ({ net }) => { const r = await net.fetch('https://www.youtube.com/watch?v=aqz-KE-bpKQ'); const h = await r.text(); const m = /<script[^>]*>[^<]{0,80}ytInitialPlayerResponse\s*=\s*\{/.exec(h); return { status: r.status, csp: r.headers.get('content-security-policy'), ro: (r.headers.get('content-security-policy-report-only') || '').slice(0, 300), size: h.length, at: m ? m.index : -1, tag: m ? m[0].slice(0, 160) : '', times: (h.match(/ytInitialPlayerResponse\s*=/g) || []).length }; })));
const all = {};
async function one(name, keep, x2 = '') {
  const v = V[name], w = v.web || W(false, false, false);
  const r = await t.main(async ({ app, BrowserWindow }, [url, x, w]) => {
    const B = global.__bifrost, wait = (ms) => new Promise((q) => setTimeout(q, ms));
    for (const k of ['dark', 'recolor', 'matchTheme']) if (B.settings.get('webStyles')[k] !== w[k]) B.settings.set('webStyles.' + k, w[k]);
    global.__bfX = x || ''; global.__ytHeld = []; await wait(500);
    let wc = null; const got = new Promise((r) => { const f = (_e, c) => { if (c.getType() === 'webview') { app.off('web-contents-created', f); wc = c; r(); } }; app.on('web-contents-created', f); });
    const errs = []; B.registry.lastFocused().send('open-url', { url, background: false }); await got;
    wc.on('console-message', (e) => { if (/Trusted|Content Security|SyntaxError|ytInitial/i.test(e.message)) errs.push(e.message.slice(0, 160)); });
    const watch = `(() => { if (window.__at) return; const at = window.__at = {}; const look = () => { const q = (s) => document.querySelector(s); if (!at.head && q('ytd-masthead #search, ytd-masthead yt-searchbox, ytd-masthead input')) at.head = performance.now(); if (!at.title && q('ytd-watch-metadata h1 yt-formatted-string')) at.title = performance.now(); if (!at.items && document.querySelectorAll('yt-lockup-view-model, ytd-compact-video-renderer').length > 3) at.items = performance.now(); const p = document.getElementById('movie_player'); if (!at.player && p && p.getPlayerResponse) at.player = performance.now(); }; const i = setInterval(look, 20); setTimeout(() => clearInterval(i), 9000); })()`;
    wc.on('did-navigate', () => { wc.executeJavaScript(watch).catch(() => {}); });
    await wait(5000);
    const o = await wc.executeJavaScript(`new Promise((done) => { const n = performance.getEntriesByType('navigation')[0] || {}, f = performance.getEntriesByName('first-contentful-paint')[0]; let lcp = 0; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); } catch {} setTimeout(() => done({ ttfb: n.responseStart, docEnd: n.responseEnd, fcp: f ? f.startTime : 0, lcp, at: window.__at || {}, keys: (() => { try { return Object.keys(ytInitialPlayerResponse).filter((k) => /ad|mark/i.test(k)); } catch { return null; } })() }), 120); })`).catch((e) => ({ err: e.message }));
    let stats = null; try { stats = JSON.parse(await wc.executeJavaScriptInIsolatedWorld(999, [{ code: 'JSON.stringify(globalThis.__bifrostRecolor || null)' }])); } catch { /* none */ }
    const B2 = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().startsWith('bifrost://ui')); await B2.webContents.executeJavaScript(`window.__wbTest.command('closeTab')`).catch(() => {});
    return { ...o, held: global.__ytHeld, errs, ms: stats && Math.round(stats.ms) };
  }, [URLS.watch, [v.x, x2].filter(Boolean).join(','), w]);
  if (x2) { log('the change on the real page:', JSON.stringify({ keys: r.keys, held: r.held, errs: r.errs, err: r.err })); return; }
  if (r.err || !r.at) { log(name, 'FAILED', JSON.stringify(r).slice(0, 300)); return; }
  const f = { ttfb: r.ttfb, docEnd: r.docEnd, fcp: r.fcp, head: r.at.head, title: r.at.title, items: r.at.items, player: r.at.player, lcp: r.lcp, engine: r.ms };
  for (const k in f) f[k] = f[k] == null ? null : Math.round(f[k]);
  if (r.errs.length) log(name, 'said', JSON.stringify(r.errs));
  if (keep) (all[name] ||= []).push(f);
}
try {
  for (const n of list) await one(n, false);
  await one('streamed', false, 'mark'); await one('streamed', false, 'mark');
  for (let r = 0; r < ROUNDS; r++) for (const name of [...list].sort(() => Math.random() - 0.5)) await one(name, true);
} catch (e) { log('FAILED', (e.stack || e.message).slice(0, 500)); }
for (const name of list) { const l = all[name] || []; const o = { n: l.length }; for (const k of ['ttfb', 'docEnd', 'fcp', 'head', 'title', 'items', 'player', 'lcp', 'engine']) o[k] = med(l.map((x) => x[k])); log("watch SUM", name.padEnd(9), JSON.stringify(o)); }
await t.close().catch(() => {}); process.exit(0);
