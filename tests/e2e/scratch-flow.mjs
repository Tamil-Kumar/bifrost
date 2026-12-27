// Scratch (not for main): how the answer to a click inside YouTube (get_watch) arrives: is the video's own part there before the rest of
// it, and what holding the answer till all of it is there costs. Times only.
import { launch, sleep } from './lib.mjs';
const log = (...a) => console.log('YT', ...a);
const t = await launch({ profile: 'ytf', width: 1440, height: 900, args: ['about:blank'], settings: { onboarding: { done: true }, privacy: { adblock: { enabled: false } }, webStyles: { dark: false, recolor: false, matchTheme: false } } });
await sleep(3000);
const run = (how) => t.main(async ({ BrowserWindow }, how) => {
  const wait = (ms) => new Promise((q) => setTimeout(q, ms)); const cap = (p, ms, what) => Promise.race([p, wait(ms).then(() => { throw new Error('too long: ' + what); })]);
  const w = new BrowserWindow({ show: false, width: 1400, height: 900, webPreferences: { partition: 'persist:flow', sandbox: true, contextIsolation: true, backgroundThrottling: false } });
  const wc = w.webContents, d = wc.debugger; await wc.loadURL('about:blank'); d.attach('1.3'); const out = { name: how.name, clicks: [] }; const send = (a, b) => d.sendCommand(a, b).catch(() => null);
  const reqs = new Map();
  const look = (r, buf, ts) => { if (!buf || !buf.length) return; r.chunks.push([Math.round((ts - r.t0) * 1000), buf.length]); r.text += buf.toString('latin1'); if (!r.player) { const i = r.text.indexOf('"watchNextResponse"'); if (i > 0) { r.player = Math.round((ts - r.t0) * 1000); r.playerAt = i; } } if (!r.status && r.text.includes('"playabilityStatus"')) r.status = Math.round((ts - r.t0) * 1000); };
  d.on('message', async (_e, m, p) => {
    if (m === 'Network.requestWillBeSent' && /youtubei\/v1\/(player|get_watch)\b/.test(p.request.url)) reqs.set(p.requestId, { u: p.request.url.replace(/^.*v1\//, '').slice(0, 14), type: p.type, t0: p.timestamp, chunks: [], text: '' });
    const r = p && reqs.get(p.requestId); if (!r) return;
    if (m === 'Network.responseReceived') { r.head = Math.round((p.timestamp - r.t0) * 1000); r.proto = p.response.protocol; const x = await send('Network.streamResourceContent', { requestId: p.requestId }); if (x && x.bufferedData) look(r, Buffer.from(x.bufferedData, 'base64'), p.timestamp); else r.nostream = !x; }
    if (m === 'Network.dataReceived') look(r, p.data ? Buffer.from(p.data, 'base64') : null, p.timestamp);
    if (m === 'Network.loadingFinished') { r.end = Math.round((p.timestamp - r.t0) * 1000); }
  });
  send('Network.enable', {}); send('Network.setBypassServiceWorker', { bypass: true });
  try {
    await cap(wc.loadURL('https://www.youtube.com/results?search_query=' + how.q).catch(() => {}), 40000, 'search'); await wait(3500);
    for (let i = 0; i < 5; i++) {
      reqs.clear();
      await cap(wc.executeJavaScript(`(() => { const a = [...document.querySelectorAll('ytd-video-renderer a#video-title')].filter((a) => !/shorts/.test(a.href))[${i}]; if (!a) return null; a.click(); return a.getAttribute('href'); })()`), 8000, 'click'); await wait(4500);
      out.clicks.push([...reqs.values()].map(({ text, t0, chunks, ...r }) => Object.assign(r, { size: text.length, n: chunks.length, chunks: chunks.slice(0, 12) })));
      await cap(wc.executeJavaScript('void history.back()'), 5000, 'back'); await wait(2500);
    }
  } catch (e) { out.err = e.message; }
  w.destroy(); return out;
}, how);
try {
  for (const q of ['blender+tutorial', 'lofi+music', 'piano+lesson']) for (const how of [{ name: 'as it comes' }]) {
    const r = await run({ ...how, q }); log(r.name, r.err || ''); for (const c of r.clicks) log('  ', JSON.stringify(c));
  }
} catch (e) { log('FAILED', (e.stack || e.message).slice(0, 500)); }
await t.close().catch(() => {}); process.exit(0);
