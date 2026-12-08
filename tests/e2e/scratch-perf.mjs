// Scratch (not for main): how long real pages take to be ready in Bifrost with web styles off, in dark mode and
// in Catppuccin for every site, and what Bifrost's own scripts cost them: time to ready, the page's long tasks,
// the main process's and the window's delays, the engine's own count, and a CPU profile of the page (self time by
// script and by function). PERF lines in the log.
import { launch, sleep } from './lib.mjs';

const G = 'https://docs.google.com/document/d/14YBYKgk-uSfjfwpKFlp_omgUq5hwMVazy_M965s_1KA/edit';
const S = 'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit';
const ALL = [
  ['docs', G, "!!document.querySelector('.kix-appview-editor') && !!document.querySelector('#docs-file-menu') && document.querySelectorAll('canvas').length > 0"],
  ['sheets', S, "!!document.querySelector('#docs-file-menu') && document.querySelectorAll('canvas').length > 0"],
  ['youtube', 'https://www.youtube.com/', "document.querySelectorAll('ytd-rich-item-renderer, ytd-video-renderer, ytd-rich-grid-media').length > 4"],
  ['github', 'https://github.com/electron/electron', "!!document.querySelector('article.markdown-body, .markdown-body')"],
  ['wikipedia', 'https://en.wikipedia.org/wiki/Rainbow', "!!document.querySelector('#bodyContent') && document.readyState === 'complete'"],
  ['amazon', 'https://www.amazon.com/', "document.readyState === 'complete'"],
  ['reddit', 'https://www.reddit.com/r/unixporn/', "document.readyState === 'complete'"],
];
const SITES = process.env.URLS ? process.env.URLS.split(';').map((x) => x.split('|')) : process.env.ONLY_SITES ? ALL.filter(([n]) => process.env.ONLY_SITES.split(',').includes(n)) : ALL;
const ARGS = process.env.PERF_ARGS ? process.env.PERF_ARGS.split(';;') : [];
const MODES = { off: { dark: false, recolor: false }, dark: { dark: true, recolor: false }, every: { dark: true, recolor: true } };
const RUNS = (process.env.RUNS || 'off,dark,every').split(',');
const REPS = Number(process.env.REPS || 2);
const SETTLE = Number(process.env.SETTLE || 5000);
const VARIANT = process.env.VARIANT || 'here';
const log = (...a) => console.log('PERF', VARIANT, ...a);

const t = await launch({ profile: 'perf', args: ARGS, env: process.env.URLS ? { HTTP_PROXY: '', http_proxy: '', HTTPS_PROXY: '', https_proxy: '', NO_PROXY: '*', no_proxy: '*' } : {}, settings: { onboarding: { done: true }, appearance: { theme: 'mocha' } } });
const set = (p, v) => t.main((_, [p, v]) => global.__bifrost.settings.set(p, v), [p, v]);

// The main process's delays: a 50 ms timer, how late it fires (the sum and the worst, since reset).
await t.main(() => {
  global.__lag = { max: 0, sum: 0 };
  let last = Date.now();
  setInterval(() => { const now = Date.now(); const d = now - last - 50; last = now; if (d > 5) { global.__lag.sum += d; if (d > global.__lag.max) global.__lag.max = d; } }, 50);
});
const lag = () => t.main(() => { const l = { ...global.__lag }; global.__lag = { max: 0, sum: 0 }; return l; });
// The window's (Bifrost's tabs and toolbar): the same, in its page.
await t.main(async ({ BrowserWindow }) => {
  const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().startsWith('bifrost://ui'));
  await w.webContents.executeJavaScript("window.__lag = { max: 0, sum: 0 }; (() => { let last = performance.now(); setInterval(() => { const now = performance.now(); const d = now - last - 50; last = now; if (d > 5) { window.__lag.sum += d; if (d > window.__lag.max) window.__lag.max = d; } }, 50); })(); 1");
});
const uiLag = () => t.main(async ({ BrowserWindow }) => {
  const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().startsWith('bifrost://ui'));
  return w.webContents.executeJavaScript("(() => { const l = { ...window.__lag }; window.__lag = { max: 0, sum: 0 }; return l; })()");
});

// One page: opened in a new tab, profiled from when it commits, timed till ready, then settled.
async function one(site, url, ready, mode, rep) {
  // (first a page of the same site, so the page itself is opened in the same process, profiled from its start:
  // a tab opened at it would start in a process the profile isn't in)
  const pre = new URL(url).origin + '/robots.txt';
  await t.main((_, pre) => global.__bifrost.registry.list().find((c) => !c.isPrivate).send('open-url', { url: pre }), pre);
  let id = 0;
  for (let k = 0; k < 150 && !id; k++) {
    id = await t.main(({ webContents }, pre) => { const w = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && w.getURL() === pre && !w.isLoading()); return w ? w.id : 0; }, pre);
    if (!id) await sleep(100);
  }
  if (!id) { log(site, mode, 'rep' + rep, 'FAILED', 'no first page'); return; }
  await sleep(1500);
  await lag(); await uiLag();
  const t0 = await t.main(async ({ webContents }, [id, url]) => {
    const wc = webContents.fromId(id);
    global.__perf = { id, prof: false, attached: false, err: '' };
    const P = global.__perf;
    try {
      // (dark mode's own session, when it's there: Bifrost's, tab-debugger.js, which shares one; else ours)
      if (!wc.debugger.isAttached()) { wc.debugger.attach('1.3'); P.attached = true; }
      await wc.debugger.sendCommand('Profiler.enable');
      await wc.debugger.sendCommand('Profiler.setSamplingInterval', { interval: 500 });
      await wc.debugger.sendCommand('Profiler.start');
      P.prof = true;
    } catch (e) { P.err = String(e.message || e); }
    const t0 = Date.now();
    wc.executeJavaScript('location.href = ' + JSON.stringify(url)).catch(() => {});
    return t0;
  }, [id, url]);
  const start = Date.now();
  let readyAt = 0, procs = [];
  const want = "!/robots\\.txt$/.test(location.pathname) && (" + ready + ")";
  while (Date.now() - start < 60000) {
    const ok = await t.main(async ({ webContents }, [id, want]) => { try { return await webContents.fromId(id).executeJavaScript(want); } catch { return false; } }, [id, want]);
    if (ok) { readyAt = Date.now() - start; break; }
    await sleep(100);
  }
  procs = await t.main(({ webContents }, id) => { const w = webContents.fromId(id); return w ? [w.getOSProcessId(), w.getURL().slice(0, 60)] : []; }, id);
  if (!readyAt) log(site, mode, 'rep' + rep, 'not ready', JSON.stringify(procs));
  void t0;
  await sleep(SETTLE);
  const r = await t.main(async ({ webContents }, id) => {
    const P = global.__perf;
    const wc = id && webContents.fromId(id);
    if (!wc) return { err: 'no page' };
    let profile = null;
    try { if (P.prof) profile = (await wc.debugger.sendCommand('Profiler.stop')).profile; } catch (e) { P.err += ' stop: ' + e.message; }
    try { await wc.debugger.sendCommand('Profiler.disable'); } catch { /* fine */ }
    if (P.attached) try { wc.debugger.detach(); } catch { /* fine */ }
    const nav = await wc.executeJavaScript(`(() => { const n = performance.getEntriesByType('navigation')[0] || {}; return { dcl: Math.round(n.domContentLoadedEventEnd || 0), load: Math.round(n.loadEventEnd || 0), nodes: document.getElementsByTagName('*').length, sheets: document.styleSheets.length, frames: window.frames.length }; })()`).catch(() => ({}));
    let stats = null;
    try { stats = JSON.parse(await wc.executeJavaScriptInIsolatedWorld(999, [{ code: 'JSON.stringify(globalThis.__bifrostRecolor || null)' }])); } catch { stats = null; }
    let inkMarks = 0;
    try { inkMarks = await wc.executeJavaScript("document.querySelectorAll('[data-bifrost-ink],[data-bifrost-fg],[data-bifrost-c],[data-bifrost-keep]').length"); } catch { /* none */ }
    // (self time by script and by function, from the samples)
    let bySrc = [], byFn = [], total = 0;
    if (profile) {
      const self = new Map();
      const dt = profile.timeDeltas;
      for (let i = 0; i < profile.samples.length; i++) self.set(profile.samples[i], (self.get(profile.samples[i]) || 0) + (dt[i + 1] || 0));
      const src = new Map(), fns = new Map();
      for (const n of profile.nodes) {
        const s = (self.get(n.id) || 0) / 1000;
        if (!s) continue;
        total += s;
        const u = n.callFrame.url || '(' + (n.callFrame.functionName || 'native') + ')';
        const short = u.replace(/^https?:\/\//, '').replace(/\?.*$/, '').slice(-70);
        src.set(short, (src.get(short) || 0) + s);
        const k = (n.callFrame.functionName || '(anon)') + ' ' + short.slice(-40) + ':' + n.callFrame.lineNumber;
        fns.set(k, (fns.get(k) || 0) + s);
      }
      bySrc = [...src].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => [k, Math.round(v)]);
      byFn = [...fns].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => [k, Math.round(v)]);
    }
    const out = { commit: 0, nav, stats, inkMarks, total: Math.round(total), bySrc, byFn, err: P.err };
    wc.close();
    return out;
  }, id);
  const l = await lag(), u = await uiLag();
  log(site, mode, 'rep' + rep, 'ready', readyAt || 'TIMEOUT', 'commit', r.commit, 'dcl', r.nav && r.nav.dcl, 'load', r.nav && r.nav.load, 'mainLag', JSON.stringify(l), 'uiLag', JSON.stringify(u), 'nodes', r.nav && r.nav.nodes, 'sheets', r.nav && r.nav.sheets, 'frames', r.nav && r.nav.frames, 'marks', r.inkMarks, 'cpu', r.total, r.err ? 'ERR ' + r.err : '');
  if (r.stats) log(site, mode, 'rep' + rep, 'engine', JSON.stringify(r.stats).slice(0, 600));
  log(site, mode, 'rep' + rep, 'bySrc', JSON.stringify(r.bySrc));
  log(site, mode, 'rep' + rep, 'byFn', JSON.stringify(r.byFn));
  await sleep(800);
}

try {
  await sleep(3000);
  for (const run of RUNS) {
    const m = MODES[run];
    await set('webStyles.dark', m.dark);
    await set('webStyles.recolor', m.recolor);
    await sleep(500);
    for (const [name, url, ready] of SITES) for (let rep = 0; rep < REPS; rep++) {
      try { await one(name, url, ready, run, rep); } catch (e) { log(name, run, 'rep' + rep, 'FAILED', (e.stack || e.message).slice(0, 400)); }
    }
  }
} finally {
  await t.close().catch(() => {});
}
