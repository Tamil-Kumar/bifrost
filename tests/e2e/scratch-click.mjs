// Scratch (not for main): a click on a video inside YouTube, on the real site: when the page has the video's data, 0.54.0's way (one answer with the rest of the
// page, held till it's all there) and now (asked for by itself); that a request with more in its params is answered, and that one asked for again is, unseen
// by the page. (YouTube gives this machine no video: its answers say to sign in.) Times and structure only.
import { launch, sleep } from './lib.mjs';
const log = (...a) => console.log('YT', ...a);
const med = (l) => { const s = l.filter((x) => x != null && !Number.isNaN(x)).sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
const t = await launch({ profile: 'ytc', width: 1440, height: 900, args: ['about:blank'], settings: { onboarding: { done: true }, appearance: { theme: 'mocha' }, webStyles: { dark: false, recolor: false, matchTheme: false } } });
await sleep(4000);
await t.main(() => {
  const { Asking } = global.__require('./youtube-ask'); global.__told = [];
  const out = Asking.prototype.out, back = Asking.prototype.back;
  Asking.prototype.out = function (id, body, page) { const r = out.call(this, id, body, page); const j = this.jobs.get(id); global.__told.push({ out: r ? (r === (j && j.body) ? 'as the page asked' : 'with more') : 'as it is', video: j && j.video, way: j && j.way }); return r; };
  Asking.prototype.back = function (id, code, text) { const j = this.jobs.get(id), w = j && j.way; const r = back.call(this, id, code, text); global.__told.push({ back: code, size: text.length, status: (/"playabilityStatus"\s*:\s*\{\s*"status"\s*:\s*"(\w+)"/.exec(text) || [])[1], way: w, again: !!(r && r.again) }); return r; };
});
const QUERIES = ['blender+tutorial', 'piano+lesson', 'lofi+music', 'world+documentary', 'guitar+basics', 'chess+openings', 'space+news', 'bread+recipe'];
const visit = (how, q) => t.main(async ({ app, BrowserWindow }, [how, q]) => {
  const B = global.__bifrost, wait = (ms) => new Promise((r) => setTimeout(r, ms)); const { compile } = global.__require('./youtube-edit');
  const base = JSON.parse(JSON.stringify(global.__require('../shared/youtube-rules.json'))); global.__v = (global.__v || base.version) + 1; base.version = global.__v;
  if (how === 'was') { delete base.ask; delete base.page.switches; }
  B.youtubeRules.use(compile(base), true); global.__told.length = 0;
  let wc = null; const got = new Promise((r) => { const f = (_e, c) => { if (c.getType() === 'webview') { app.off('web-contents-created', f); wc = c; r(); } }; app.on('web-contents-created', f); });
  const errs = []; B.registry.lastFocused().send('open-url', { url: 'https://www.youtube.com/results?search_query=' + q, background: false }); await got;
  wc.on('console-message', (e) => { if (e.level === 'error' || /Trusted|Content Security|SyntaxError/i.test(e.message)) errs.push(e.message.slice(0, 140)); });
  const out = { clicks: [] };
  try {
    for (let i = 0; i < 60 && !(await wc.executeJavaScript(`document.querySelectorAll('ytd-video-renderer a#video-title').length > 4`).catch(() => false)); i++) await wait(250);
    await wait(1500);
    out.flag = await wc.executeJavaScript(`ytcfg.get('EXPERIMENT_FLAGS').web_streaming_watch`);
    if (how === 'asked') global.__require('./youtube-ads').askingFor(wc).seen = true;
    for (let i = 0; i < 3; i++) {
      const r = await Promise.race([wc.executeJavaScript(`new Promise((done) => {
        const a = [...document.querySelectorAll('ytd-video-renderer a#video-title')].filter((a) => !/shorts/.test(a.href))[${i}]; if (!a) return done(null);
        const q = (s) => document.querySelector(s), seen = (e) => !!e && e.getClientRects().length > 0, want = (a.getAttribute('title') || a.textContent).trim().slice(0, 24); const at = {}; const t0 = performance.now(); let n = 0;
        performance.clearResourceTimings(); a.click();
        const look = () => { const now = performance.now() - t0;
          for (const e of performance.getEntriesByType('resource')) { const m = /youtubei\\/v1\\/(player|get_watch|next)\\?/.exec(e.name); if (m && !(m[1] in at)) { at[m[1]] = Math.round(e.responseEnd - t0); at[m[1] + 'Sent'] = Math.round(e.startTime - t0); } }
          if (!at.watch && location.pathname === '/watch') at.watch = Math.round(now);
          if (!at.said && seen(q('#movie_player .ytp-error, yt-playability-error-supported-renderers #container, ytd-watch-flexy yt-player-error-message-renderer'))) at.said = Math.round(now);
          const h = q('ytd-watch-metadata h1'); if (!at.title && h && h.innerText.trim().startsWith(want.slice(0, 12))) at.title = Math.round(now);
          if (now > 5000) return done(at); (++n % 3 ? requestAnimationFrame : (f) => setTimeout(f, 8))(look); };
        look(); })`), wait(9000).then(() => ({ late: true }))]);
      out.clicks.push(r); await wc.executeJavaScript('void history.back()'); await wait(1800);
    }
  } catch (e) { out.err = e.message; }
  out.told = global.__told.slice(0, 24); out.errs = [...new Set(errs)].slice(0, 6);
  const B2 = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().startsWith('bifrost://ui')); await B2.webContents.executeJavaScript(`window.__wbTest.command('closeTab')`).catch(() => {});
  return out;
}, [how, q]);
const all = {};
try {
  for (let r = 0; r < Number(process.env.ROUNDS || 7); r++) for (const how of ['was', 'now', 'asked'].sort(() => Math.random() - 0.5)) {
    const o = await visit(how, QUERIES[r % QUERIES.length]);
    for (const c of o.clicks) if (c && !c.late) (all[how] ||= []).push(c);
    if (r < 2 || o.err) { log(how, 'switch', o.flag, o.err || '', 'console', JSON.stringify(o.errs)); for (const c of o.clicks) log('   ', JSON.stringify(c)); if (r < 1) for (const x of o.told) log('      told', JSON.stringify(x)); }
  }
} catch (e) { log('FAILED', (e.stack || e.message).slice(0, 600)); }
for (const [k, l] of Object.entries(all)) { const keys = [...new Set(l.flatMap((x) => Object.keys(x)))]; log('SUM', k.padEnd(6), JSON.stringify({ n: l.length, ...Object.fromEntries(keys.map((f) => [f, [med(l.map((x) => x[f])), l.filter((x) => x[f] != null).length]])) })); }
await t.close().catch(() => {}); process.exit(0);
