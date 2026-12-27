// Scratch (not for main): where Bifrost's own time goes on a YouTube page in a new tab: CPU profile (its functions, and
// what they were called from), the page's style, layout and paint, and the main process, each way in turn.
import { launch, sleep } from './lib.mjs';
import fs from 'node:fs';
const PAGES = { watch: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', home: 'https://www.youtube.com/' };
const W = (dark, recolor, matchTheme) => ({ dark, recolor, matchTheme });
const V = { default: W(false, false, false), catppuccin: W(true, false, true), every: W(true, true, true), recolor: W(true, true, false) };
const log = (...a) => console.log('YT', ...a);
const med = (l) => { const s = l.filter((x) => x != null && !Number.isNaN(x)).sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
const t = await launch({ profile: 'ytw', width: 1440, height: 900, args: ['about:blank'], settings: { onboarding: { done: true }, appearance: { theme: 'mocha' }, webStyles: { dark: false, recolor: false, matchTheme: false } } });
await sleep(4000);
async function one(page, name, how) {
  const r = await t.main(async ({ app, webContents, BrowserWindow, contentTracing }, [url, w, how]) => {
    const B = global.__bifrost, wait = (ms) => new Promise((q) => setTimeout(q, ms));
    for (const k of ['dark', 'recolor', 'matchTheme']) if (B.settings.get('webStyles')[k] !== w[k]) B.settings.set('webStyles.' + k, w[k]);
    await wait(700);
    let wc = null; const got = new Promise((r) => { const f = (_e, c) => { if (c.getType() === 'webview') { app.off('web-contents-created', f); wc = c; r(); } }; app.on('web-contents-created', f); });
    if (how === 'trace') await contentTracing.startRecording({ included_categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'blink.user_timing', 'loading'] });
    B.registry.lastFocused().send('open-url', { url: 'https://www.youtube.com/robots.txt', background: false }); await got; await wait(1800);
    if (how === 'prof') { if (!wc.debugger.isAttached()) wc.debugger.attach('1.3'); await wc.debugger.sendCommand('Profiler.enable'); await wc.debugger.sendCommand('Profiler.setSamplingInterval', { interval: 250 }); await wc.debugger.sendCommand('Profiler.start'); }
    const pid = wc.getOSProcessId(); wc.executeJavaScript('location.href = ' + JSON.stringify(url)).catch(() => {}); await wait(5500);
    const out = { samePid: pid === wc.getOSProcessId() };
    if (how === 'prof') {
      const p = (await wc.debugger.sendCommand('Profiler.stop')).profile; const byId = new Map(p.nodes.map((n) => [n.id, n])); for (const n of p.nodes) for (const c of n.children || []) byId.get(c).parent = n;
      const self = new Map(); p.samples.forEach((id, i) => self.set(id, (self.get(id) || 0) + (p.timeDeltas[i + 1] || 0) / 1000));
      const mine = (n) => /preload|sandbox_bundle|electron\/js2c/.test(n.callFrame.url || ''); const fn = new Map(), outer = new Map(); let total = 0, ours = 0, gc = 0;
      for (const n of p.nodes) { const ms = self.get(n.id) || 0; if (!ms || /^\((idle|program|root)\)$/.test(n.callFrame.functionName)) continue; total += ms; if (/garbage/.test(n.callFrame.functionName)) gc += ms; let top = null, in1 = null; for (let k = n; k; k = k.parent) if (mine(k)) { top = k; if (!in1) in1 = k; } if (top) { ours += ms; const name = (k) => (k.callFrame.functionName || '(anon)') + ':' + (k.callFrame.lineNumber + 1) + '@' + (k.callFrame.url || '').split('/').slice(-1)[0].slice(0, 20); outer.set(name(top), (outer.get(name(top)) || 0) + ms); fn.set(name(in1), (fn.get(name(in1)) || 0) + ms); } }
      const list = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => k + ' ' + v.toFixed(1));
      Object.assign(out, { total: Math.round(total), ours: Math.round(ours), gc: Math.round(gc), outer: list(outer, 14), fn: list(fn, 30) });
    } else if (how === 'trace') {
      const f = await contentTracing.stopRecording('/tmp/ytw-trace.json'); out.trace = f; out.pid = wc.getOSProcessId();
    }
    const js = `(() => { const n = performance.getEntriesByType('navigation')[0] || {}, f = performance.getEntriesByName('first-contentful-paint')[0]; return { origin: performance.timeOrigin, ttfb: Math.round(n.responseStart), docEnd: Math.round(n.responseEnd), fcp: f ? Math.round(f.startTime) : 0, dcl: Math.round(n.domContentLoadedEventEnd), nodes: document.getElementsByTagName('*').length, sheets: document.styleSheets.length, adopted: document.adoptedStyleSheets.length }; })()`;
    out.nav = await wc.executeJavaScript(js).catch((e) => ({ err: e.message }));
    try { out.stats = JSON.parse(await wc.executeJavaScriptInIsolatedWorld(999, [{ code: 'JSON.stringify(globalThis.__bifrostRecolor || null)' }])); } catch { /* none */ }
    const B2 = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().startsWith('bifrost://ui')); await B2.webContents.executeJavaScript(`window.__wbTest.command('closeTab')`).catch(() => {}); await wait(900);
    return out;
  }, [PAGES[page], V[name], how]);
  if (how === 'trace' && r.trace) {
    const ev = JSON.parse(fs.readFileSync(r.trace, 'utf8')).traceEvents; const t0 = Math.min(...ev.filter((e) => e.pid === r.pid && e.name === 'navigationStart').map((e) => e.ts).slice(-1)); const by = {};
    for (const e of ev) { if (e.pid !== r.pid || e.ph !== 'X' || e.ts < t0) continue; if (!/^(UpdateLayoutTree|Layout|PrePaint|Paint|Layerize|Commit|ParseAuthorStyleSheet|ParseHTML|EvaluateScript|FunctionCall|v8\.compile|RunMicrotasks|XHRLoad|TimerFire|FireAnimationFrame)$/.test(e.name)) continue; const o = by[e.name] ||= { ms: 0, n: 0, first: 0 }; o.ms += (e.dur || 0) / 1000; o.n++; if ((e.ts - t0) < 1.2e6) o.first += (e.dur || 0) / 1000; }
    r.by = Object.fromEntries(Object.entries(by).sort((a, b) => b[1].ms - a[1].ms).map(([k, o]) => [k, [Math.round(o.ms), o.n, Math.round(o.first)]]));
  }
  return r;
}
try {
  for (const page of ['home', 'watch']) for (const name of ['default', 'every']) await one(page, name, 'none');
  for (const page of ['home', 'watch']) {
    for (let k = 0; k < 2; k++) for (const name of ['default', 'catppuccin', 'every', 'recolor']) { const r = await one(page, name, 'trace'); log(page, name, 'TRACE', JSON.stringify(r.by), JSON.stringify(r.nav), r.samePid); }
    for (let k = 0; k < 2; k++) for (const name of ['default', 'catppuccin', 'every', 'recolor']) { const r = await one(page, name, 'prof'); log(page, name, 'PROF', `total ${r.total} ours ${r.ours} gc ${r.gc}`, JSON.stringify(r.nav), r.samePid, '\n   outer ' + JSON.stringify(r.outer), '\n   fn ' + JSON.stringify(r.fn), '\n   stats ' + JSON.stringify(r.stats || null).slice(0, 1200)); }
  }
} catch (e) { log('FAILED', (e.stack || e.message).slice(0, 600)); }
await t.close().catch(() => {}); process.exit(0);
