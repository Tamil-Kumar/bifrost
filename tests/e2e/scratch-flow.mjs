// Scratch (not for main): how the answer to a click inside YouTube (get_watch) arrives: is the video's own part there before the rest of
// it, and what holding the answer till all of it is there costs. Times only.
import { launch, sleep } from './lib.mjs';
const log = (...a) => console.log('YT', ...a);
const t = await launch({ profile: 'ytf', width: 1440, height: 900, args: ['about:blank'], settings: { onboarding: { done: true }, privacy: { adblock: { enabled: false } }, webStyles: { dark: false, recolor: false, matchTheme: false } } });
await sleep(3000);
const run = (how) => t.main(async ({ BrowserWindow }, how) => {
  const wait = (ms) => new Promise((q) => setTimeout(q, ms)); const cap = (p, ms, what) => Promise.race([p, wait(ms).then(() => { throw new Error('too long: ' + what); })]);
  const w = new BrowserWindow({ show: false, width: 1400, height: 900, webPreferences: { partition: 'persist:flow', sandbox: true, contextIsolation: false, backgroundThrottling: false } });
  const wc = w.webContents, d = wc.debugger; await wc.loadURL('about:blank'); d.attach('1.3'); const out = { name: how.name, clicks: [] }; const send = (a, b) => d.sendCommand(a, b).catch(() => {});
  d.on('message', async (_e, m, p) => { if (m !== 'Fetch.requestPaused') return; if (p.responseStatusCode !== undefined) await send('Fetch.getResponseBody', { requestId: p.requestId }); send('Fetch.continueRequest', { requestId: p.requestId }); });
  if (how.hold) send('Fetch.enable', { patterns: ['*youtube.com/youtubei/v1/player*', '*youtube.com/youtubei/v1/get_watch*'].map((urlPattern) => ({ urlPattern, requestStage: 'Response' })) });
  send('Network.enable', {}); send('Network.setBypassServiceWorker', { bypass: true });
  try {
    await cap(wc.loadURL('https://www.youtube.com/results?search_query=' + how.q).catch(() => {}), 40000, 'search'); await wait(3500);
    await wc.executeJavaScript(`(() => { window.__f = []; const o = XMLHttpRequest.prototype.open, s = XMLHttpRequest.prototype.send;
      XMLHttpRequest.prototype.open = function (m, u) { this.__u = String(u); return o.apply(this, arguments); };
      XMLHttpRequest.prototype.send = function () { if (/get_watch|v1\\/player/.test(this.__u)) { const r = { u: this.__u.replace(/^.*v1\\//, '').slice(0, 20), t0: performance.now(), n: 0 }; window.__f.push(r); const look = () => { const x = this.responseText || ''; r.n++; if (!r.first) r.first = performance.now() - r.t0; if (!r.player && /"watchNextResponse"|"playerResponse"[\\s\\S]*\\}\\s*\\}\\s*,/.test(x)) { r.player = performance.now() - r.t0; r.playerSize = x.length; } }; this.addEventListener('progress', look); this.addEventListener('load', () => { look(); r.end = performance.now() - r.t0; r.size = this.responseText.length; }); } return s.apply(this, arguments); }; })()`);
    for (let i = 0; i < 4; i++) {
      await cap(wc.executeJavaScript(`(() => { window.__f.length = 0; const a = [...document.querySelectorAll('ytd-video-renderer a#video-title')].filter((a) => !/shorts/.test(a.href))[${i}]; if (!a) return null; a.click(); return a.getAttribute('href'); })()`), 8000, 'click'); await wait(4500);
      out.clicks.push(await cap(wc.executeJavaScript('window.__f.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === "number" ? Math.round(v) : v])))'), 8000, 'read'));
      await cap(wc.executeJavaScript('history.back()'), 5000, 'back'); await wait(2500);
    }
  } catch (e) { out.err = e.message; }
  w.destroy(); return out;
}, how);
try {
  for (const q of ['blender+tutorial', 'lofi+music', 'piano+lesson']) for (const how of [{ name: 'as it comes' }, { name: 'held', hold: true }]) {
    const r = await run({ ...how, q }); log(r.name, r.err || ''); for (const c of r.clicks) log('  ', JSON.stringify(c));
  }
} catch (e) { log('FAILED', (e.stack || e.message).slice(0, 500)); }
await t.close().catch(() => {}); process.exit(0);
