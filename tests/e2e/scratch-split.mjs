// Scratch (not for main): YouTube's page with one of its own switches off (asking for a video's data together with the rest of its page): what it
// asks for then on a click, when the video's data is there, and whether its page comes out the same. Times and structure only.
import { launch, sleep } from './lib.mjs';
const log = (...a) => console.log('YT', ...a);
const t = await launch({ profile: 'yts', width: 1440, height: 900, args: ['about:blank'], settings: { onboarding: { done: true }, privacy: { adblock: { enabled: false } }, webStyles: { dark: false, recolor: false, matchTheme: false } } });
await sleep(3000);
const run = (how) => t.main(async ({ BrowserWindow }, how) => {
  const wait = (ms) => new Promise((q) => setTimeout(q, ms)); const cap = (p, ms, what) => Promise.race([p, wait(ms).then(() => { throw new Error('too long: ' + what); })]);
  const w = new BrowserWindow({ show: false, width: 1400, height: 900, webPreferences: { partition: 'persist:split', sandbox: true, contextIsolation: true, backgroundThrottling: false } });
  const wc = w.webContents, d = wc.debugger; await wc.loadURL('about:blank'); d.attach('1.3'); const out = { name: how.name, edits: 0, clicks: [], errors: [] }; const send = (a, b) => d.sendCommand(a, b).catch(() => null);
  const reqs = new Map(); let t0 = 0;
  const look = (r, buf, ts) => { if (!buf || !buf.length) return; r.size += buf.length; r.text = (r.text + buf.toString('latin1')).slice(-200000); if (!r.status && r.text.includes('"playabilityStatus"')) r.status = Math.round((ts - t0) * 1000); };
  d.on('message', async (_e, m, p) => {
    if (m === 'Fetch.requestPaused') {
      const r = await send('Fetch.getResponseBody', { requestId: p.requestId }); if (!r) return send('Fetch.continueRequest', { requestId: p.requestId });
      const was = r.base64Encoded ? Buffer.from(r.body, 'base64').toString('utf8') : r.body; let now = was; for (const f of how.off) now = now.replaceAll('"' + f + '":true', '"' + f + '":false');
      if (now === was) return send('Fetch.continueRequest', { requestId: p.requestId }); out.edits++;
      return send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: p.responseStatusCode, responseHeaders: p.responseHeaders.filter((h) => !/^content-(length|encoding)$/i.test(h.name)), body: Buffer.from(now).toString('base64') });
    }
    if (m === 'Network.requestWillBeSent' && /youtubei\/v1\/(player|get_watch|next)\b/.test(p.request.url)) { if (!t0) t0 = p.timestamp; reqs.set(p.requestId, { u: p.request.url.replace(/^.*v1\//, '').split('?')[0], sent: Math.round((p.timestamp - t0) * 1000), size: 0, text: '' }); }
    if (m === 'Runtime.exceptionThrown') out.errors.push(String((p.exceptionDetails.exception && p.exceptionDetails.exception.description) || p.exceptionDetails.text).slice(0, 160));
    const r = p && reqs.get(p.requestId); if (!r) return;
    if (m === 'Network.responseReceived') { r.head = Math.round((p.timestamp - t0) * 1000); const x = await send('Network.streamResourceContent', { requestId: p.requestId }); if (x && x.bufferedData) look(r, Buffer.from(x.bufferedData, 'base64'), p.timestamp); }
    if (m === 'Network.dataReceived') look(r, p.data ? Buffer.from(p.data, 'base64') : null, p.timestamp);
    if (m === 'Network.loadingFinished') r.end = Math.round((p.timestamp - t0) * 1000);
  });
  if (how.off.length) send('Fetch.enable', { patterns: [{ urlPattern: '*www.youtube.com/*', resourceType: 'Document', requestStage: 'Response' }] });
  send('Network.enable', {}); send('Network.setBypassServiceWorker', { bypass: true }); send('Runtime.enable', {});
  const state = `(() => { const q = (s) => document.querySelector(s); return { path: location.pathname, title: ((q('ytd-watch-metadata h1') || {}).innerText || '').trim().slice(0, 50), owner: !!(q('ytd-watch-metadata #owner #channel-name a, ytd-watch-metadata #owner a') || {}).textContent, related: document.querySelectorAll('#related ytd-compact-video-renderer, #related yt-lockup-view-model').length, player: !!q('#movie_player'), pr: (() => { try { return 1; } catch { return 0; } })(), comments: !!q('ytd-comments') }; })()`;
  try {
    await cap(wc.loadURL('https://www.youtube.com/results?search_query=' + how.q).catch(() => {}), 40000, 'search'); await wait(3500);
    for (let i = 0; i < 4; i++) {
      reqs.clear(); t0 = 0;
      await cap(wc.executeJavaScript(`(() => { const a = [...document.querySelectorAll('ytd-video-renderer a#video-title')].filter((a) => !/shorts/.test(a.href))[${i}]; if (!a) return null; a.click(); return a.getAttribute('href'); })()`), 8000, 'click'); await wait(4500);
      out.clicks.push({ reqs: [...reqs.values()].map(({ text, ...r }) => r), page: await cap(wc.executeJavaScript(state), 8000, 'state') });
      await cap(wc.executeJavaScript('void history.back()'), 5000, 'back'); await wait(2500);
    }
    // from a watch page opened itself, on to one next to it
    reqs.clear(); t0 = 0; await cap(wc.loadURL('https://www.youtube.com/watch?v=aqz-KE-bpKQ').catch(() => {}), 40000, 'watch'); await wait(4000); out.direct = { reqs: [...reqs.values()].map(({ text, ...r }) => r), page: await cap(wc.executeJavaScript(state), 8000, 'state') };
    reqs.clear(); t0 = 0; await cap(wc.executeJavaScript(`(() => { const a = document.querySelector('#related a[href^="/watch"]'); if (a) a.click(); return !!a; })()`), 8000, 'next'); await wait(4500); out.next = { reqs: [...reqs.values()].map(({ text, ...r }) => r), page: await cap(wc.executeJavaScript(state), 8000, 'state') };
  } catch (e) { out.err = e.message; }
  w.destroy(); return out;
}, how);
try {
  for (const q of ['blender+tutorial', 'piano+lesson']) for (const how of [{ name: 'as it is', off: [] }, { name: 'web_streaming_watch off', off: ['web_streaming_watch'] }, { name: 'both off', off: ['web_streaming_watch', 'web_streaming_fast'] }]) {
    const r = await run({ ...how, q }); log(r.name, 'edits', r.edits, r.err || '', 'errors', JSON.stringify([...new Set(r.errors)].slice(0, 4))); for (const c of r.clicks) log('  ', JSON.stringify(c)); log('   opened itself', JSON.stringify(r.direct)); log('   then the next', JSON.stringify(r.next));
  }
} catch (e) { log('FAILED', (e.stack || e.message).slice(0, 500)); }
await t.close().catch(() => {}); process.exit(0);
