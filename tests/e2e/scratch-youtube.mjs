// Scratch (not for main): how long YouTube's pages take in Bifrost, and what each thing Bifrost does there costs.
// YT lines in the log. PAGE=watch|home|search, VARIANTS=a,b,c, RUNS (measured loads each), ROUNDS.
import { launch, sleep } from './lib.mjs';
import fs from 'node:fs';
const PAGES = {
  watch: 'https://www.youtube.com/watch?v=' + (process.env.VIDEO || 'aqz-KE-bpKQ'),
  home: 'https://www.youtube.com/',
  search: 'https://www.youtube.com/results?search_query=big+buck+bunny',
};
const off = { privacy: { adblock: { enabled: false, youtubeSkip: false } } };
const V = {
  default: {}, bare: { settings: off, bare: true }, noblock: { settings: off }, noyt: { settings: { privacy: { adblock: { youtubeSkip: false } } } },
  nodoc: { x: 'nodoc' }, noscript: { x: 'noscript' }, nojson: { x: 'nojson' }, nonet: { x: 'nonet' }, nothen: { x: 'nothen' }, notick: { x: 'notick' }, nowatch: { x: 'nowatch' },
  none: { x: 'nodoc,noscript,nojson,nonet,nothen,notick,nowatch' },
  dark: { settings: { webStyles: { dark: true } } }, recolor: { settings: { webStyles: { dark: true, recolor: true, matchTheme: true } } },
  recolornone: { settings: { webStyles: { dark: true, recolor: true, matchTheme: true } }, x: 'nodoc,noscript,nojson,nonet,nothen,notick,nowatch' },
};
const page = process.env.PAGE || 'watch', url = PAGES[page];
const list = (process.env.VARIANTS || 'default,bare,noblock,noyt').split(',');
const RUNS = Number(process.env.RUNS || 5), ROUNDS = Number(process.env.ROUNDS || 1), WARM = Number(process.env.WARM || 3), TRACE = process.env.TRACE !== '0';
const log = (...a) => console.log('YT', page, ...a);
const med = (l) => { const s = l.filter((x) => x != null && !Number.isNaN(x)).sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
const all = {};
const merge = (a, b) => { const o = structuredClone(a); for (const [k, v] of Object.entries(b || {})) o[k] = v && typeof v === 'object' && !Array.isArray(v) ? merge(o[k] || {}, v) : v; return o; };

async function run(name, round) {
  const v = V[name];
  const t = await launch({ profile: 'yt-' + name, fresh: round === 0, width: 1440, height: 900, env: { BF_YT: v.x || '' }, args: ['about:blank'], settings: merge({ onboarding: { done: true }, appearance: { theme: 'mocha' } }, v.settings) });
  try {
    await sleep(2500);
    await t.main((_, url) => global.__bifrost.registry.lastFocused().send('open-url', { url, background: false }), 'https://www.youtube.com/robots.txt');
    await sleep(3500);
    if (v.bare) await t.main(({ webContents }) => { const wc = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && /youtube/.test(w.getURL())); const wr = wc.session.webRequest; wr.onBeforeRequest(null); wr.onBeforeSendHeaders(null); wr.onHeadersReceived(null); });
    for (let i = 0; i < WARM + RUNS; i++) {
      const trace = TRACE && round === 0 && i === WARM + RUNS - 1;
      const r = await t.main(async ({ webContents, contentTracing, app }, [url, trace, tf]) => {
        const wait = (ms) => new Promise((q) => setTimeout(q, ms));
        const wc = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && /youtube/.test(w.getURL()));
        if (!wc) return { err: 'no tab' };
        global.__ytHeld = []; global.__ytEvents = {};
        let own = false; if (!wc.debugger.isAttached()) { wc.debugger.attach('1.3'); own = true; }
        await wc.debugger.sendCommand('Performance.enable', { timeDomain: 'threadTicks' }).catch(() => {});
        const metrics = async () => { try { return Object.fromEntries((await wc.debugger.sendCommand('Performance.getMetrics')).metrics.map((m) => [m.name, m.value])); } catch { return {}; } };
        if (trace) await contentTracing.startRecording({ included_categories: ['devtools.timeline', 'v8', 'disabled-by-default-v8.compile', 'loading', 'blink.user_timing'] });
        const m0 = await metrics(), c0 = process.cpuUsage(), t0 = Date.now();
        wc.loadURL(url).catch(() => {});
        // (ready: what you came for is there)
        const want = `(() => { if (location.href.includes('robots')) return null; const v = document.querySelector('video'); return { url: location.href.slice(0, 60), video: v ? v.readyState : -1, title: !!document.querySelector('ytd-watch-metadata h1 yt-formatted-string, ytd-watch-metadata #title'), items: document.querySelectorAll('ytd-rich-item-renderer, ytd-video-renderer, yt-lockup-view-model, ytd-compact-video-renderer').length, bar: !!document.querySelector('ytd-masthead #search, ytd-masthead yt-searchbox, ytd-masthead input') }; })()`;
        const at = {}; let s = null;
        while (Date.now() - t0 < 15000) {
          await wait(60);
          s = await wc.executeJavaScript(want).catch(() => null); if (!s) continue;
          const n = Date.now() - t0;
          if (!at.bar && s.bar) at.bar = n; if (!at.title && s.title) at.title = n; if (!at.items && s.items > 3) at.items = n; if (!at.video && s.video >= 2) at.video = n;
          if (n > 5000 && (at.items || n > 9000)) break;
        }
        await wait(800);
        const m1 = await metrics(), c1 = process.cpuUsage(c0);
        const nav = await wc.executeJavaScript(`new Promise((done) => {
          const n = performance.getEntriesByType('navigation')[0] || {}, f = performance.getEntriesByName('first-contentful-paint')[0]; let lcp = 0, lt = 0, ln = 0;
          try { new PerformanceObserver((l) => { for (const e of l.getEntries()) lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); } catch {}
          try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.startTime < 6000) { lt += e.duration; ln++; } }).observe({ type: 'longtask', buffered: true }); } catch {}
          const res = performance.getEntriesByType('resource'), big = res.filter((e) => /base\\.js|kevlar_base|desktop_polymer/.test(e.name)).map((e) => [e.name.split('/').slice(-1)[0].slice(0, 24), Math.round(e.startTime), Math.round(e.responseEnd), Math.round(e.transferSize / 1024), Math.round(e.decodedBodySize / 1024)]);
          setTimeout(() => done({ ttfb: Math.round(n.responseStart), docEnd: Math.round(n.responseEnd), doc: Math.round((n.decodedBodySize || 0) / 1024), dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd), fcp: f ? Math.round(f.startTime) : 0, lcp: Math.round(lcp), lt: Math.round(lt), ln, res: res.length, big, ads: (() => { try { const r = window.ytInitialPlayerResponse; return r ? Object.keys(r).filter((k) => /ad|no_ads/i.test(k)) : null; } catch { return null; } })(), status: (() => { try { return window.ytInitialPlayerResponse.playabilityStatus.status; } catch { return null; } })(), title: document.title.slice(0, 40) }), 200);
        })`).catch((e) => ({ err: String(e.message || e) }));
        if (trace) await contentTracing.stopRecording(tf);
        const features = await wc.executeJavaScriptInIsolatedWorld(999, [{ code: 'globalThis.__bfFeatures || 0' }]).catch(() => null);
        if (own) try { wc.debugger.detach(); } catch { /* gone */ }
        const d = (k) => (m1[k] != null && m0[k] != null ? Math.round((m1[k] - m0[k]) * 1000) : null);
        return { at, nav, task: d('TaskDuration'), script: d('ScriptDuration'), compile: d('V8CompileDuration'), style: d('RecalcStyleDuration'), layout: d('LayoutDuration'), main: Math.round((c1.user + c1.system) / 1000), held: global.__ytHeld, events: global.__ytEvents, features, last: s };
      }, [url, trace, '/tmp/yt-trace.json']);
      if (r.err || !r.nav || r.nav.err) { log(name, 'load', i, 'FAILED', JSON.stringify(r).slice(0, 300)); continue; }
      if (i === 0) log(name, 'FIRST (cold)', JSON.stringify({ at: r.at, nav: r.nav, task: r.task, compile: r.compile }).slice(0, 900));
      if (i >= WARM) { (all[name] ||= []).push(r); log(name, 'load', i, JSON.stringify({ at: r.at, ttfb: r.nav.ttfb, docEnd: r.nav.docEnd, fcp: r.nav.fcp, lcp: r.nav.lcp, dcl: r.nav.dcl, load: r.nav.load, lt: r.nav.lt, task: r.task, script: r.script, compile: r.compile, style: r.style, layout: r.layout, main: r.main })); }
      if (i === WARM + RUNS - 1) {
        log(name, 'held', JSON.stringify(r.held)); log(name, 'events', JSON.stringify(r.events), 'features', r.features, 'big', JSON.stringify(r.nav.big), 'ads', JSON.stringify(r.nav.ads), r.nav.status, r.nav.title, 'last', JSON.stringify(r.last));
        if (trace) {
          try {
            const ev = JSON.parse(fs.readFileSync('/tmp/yt-trace.json', 'utf8')).traceEvents, by = new Map();
            for (const e of ev) { if (e.ph !== 'X' || !e.args || !e.args.data) continue; const u = e.args.data.url || ''; if (!/^(v8\.compile|EvaluateScript|v8\.produceCache|v8\.parseOnBackground|v8\.compileModule)$/.test(e.name)) continue; const k = e.name + ' ' + (u.split('/').slice(-2).join('/').slice(0, 46) || '(inline)'); const o = by.get(k) || { ms: 0, n: 0, x: '' }; o.ms += e.dur / 1000; o.n++; const q = e.args.data; if (e.name === 'v8.compile') o.x = [q.streamed ? 'streamed' : q.notStreamedReason || '', q.consumedCacheSize ? 'cache ' + Math.round(q.consumedCacheSize / 1024) + 'K' : 'no cache', q.cacheRejected ? 'REJECTED' : ''].join(' '); by.set(k, o); }
            log(name, 'trace', [...by].sort((a, b) => b[1].ms - a[1].ms).slice(0, 16).map(([k, o]) => `\n     ${o.ms.toFixed(0).padStart(5)} ms x${o.n} ${k} ${o.x}`).join(''));
          } catch (e) { log(name, 'trace', 'failed', e.message); }
        }
      }
    }
    // Going to another video from this one, as you do: a click in the page.
    if (page === 'watch') for (let i = 0; i < 4; i++) {
      const r = await t.main(async ({ webContents }) => {
        const wc = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && /youtube/.test(w.getURL())); global.__ytHeld = [];
        const c0 = process.cpuUsage();
        const o = await wc.executeJavaScript(`new Promise((done) => { const a = [...document.querySelectorAll('ytd-watch-next-secondary-results-renderer a[href^="/watch"], #related a[href^="/watch"]')].find((x) => x.offsetHeight > 20 && !x.href.includes('list=')); if (!a) return done(null); const t = performance.now(); let fin = 0, pl = 0; const v = document.querySelector('video'); const end = () => done({ nav: Math.round(fin), data: Math.round(pl), to: a.getAttribute('href').slice(0, 24) }); addEventListener('yt-navigate-finish', () => { fin = performance.now() - t; if (pl) end(); }, { once: true }); if (v) v.addEventListener('loadeddata', () => { pl = performance.now() - t; if (fin) end(); }, { once: true }); a.click(); setTimeout(end, 8000); })`, true).catch((e) => ({ err: e.message }));
        const c = process.cpuUsage(c0);
        return { o, main: Math.round((c.user + c.system) / 1000), held: global.__ytHeld };
      });
      log(name, 'click', i, JSON.stringify(r).slice(0, 700)); if (r.o) (all[name + ' click'] ||= []).push(r.o); await sleep(2500);
    }
  } catch (e) { log(name, 'FAILED', (e.stack || e.message).slice(0, 400)); }
  await t.close().catch(() => {});
}
for (let r = 0; r < ROUNDS; r++) for (const name of r % 2 ? [...list].reverse() : list) await run(name, r);
for (const name of list) {
  const l = all[name] || []; const g = (f) => med(l.map(f));
  log('SUM', name.padEnd(9), JSON.stringify({ n: l.length, bar: g((x) => x.at.bar), title: g((x) => x.at.title), items: g((x) => x.at.items), video: g((x) => x.at.video), ttfb: g((x) => x.nav.ttfb), docEnd: g((x) => x.nav.docEnd), fcp: g((x) => x.nav.fcp), lcp: g((x) => x.nav.lcp), dcl: g((x) => x.nav.dcl), load: g((x) => x.nav.load), long: g((x) => x.nav.lt), task: g((x) => x.task), script: g((x) => x.script), compile: g((x) => x.compile), style: g((x) => x.style), layout: g((x) => x.layout), main: g((x) => x.main) }));
  const c = all[name + ' click']; if (c) log('SUM', name.padEnd(9), 'click', JSON.stringify({ n: c.length, nav: med(c.map((x) => x.nav || null)), data: med(c.map((x) => x.data || null)) }));
}
process.exit(0);
