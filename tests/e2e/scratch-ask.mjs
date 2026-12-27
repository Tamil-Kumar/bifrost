// Scratch (not for main): what YouTube's page sends for a video's data (player, get_watch), how it's packed, and what comes back when the
// request asks for playback without ads (params), on a machine YouTube gives no streams to: structure only.
import { launch, sleep } from './lib.mjs';
const log = (...a) => console.log('YT', ...a);
const t = await launch({ profile: 'ytq', width: 1440, height: 900, args: ['about:blank'], settings: { onboarding: { done: true }, privacy: { adblock: { enabled: false } }, webStyles: { dark: false, recolor: false, matchTheme: false } } });
await sleep(3000);
const run = (how) => t.main(async ({ BrowserWindow }, how) => {
  const zlib = global.__require('node:zlib'), wait = (ms) => new Promise((q) => setTimeout(q, ms));
  const cap = (p, ms, what) => Promise.race([p, wait(ms).then(() => { throw new Error('too long: ' + what); })]);
  const w = new BrowserWindow({ show: false, width: 1400, height: 900, webPreferences: { partition: 'persist:ask-' + how.name, sandbox: true, contextIsolation: true } });
  const wc = w.webContents, d = wc.debugger; await wc.loadURL('about:blank'); d.attach('1.3'); const seen = [], asked = new Map();
  const add = (b64) => { const was = b64 ? Buffer.from(b64.replace(/-/g, '+').replace(/_/g, '/').replace(/%3D/gi, '='), 'base64') : Buffer.alloc(0); return Buffer.concat([was, Buffer.from(how.params, 'base64')]).toString('base64'); };
  d.on('message', async (_e, m, p) => {
    if (m !== 'Fetch.requestPaused') return;
    const send = (a, b) => d.sendCommand(a, b).catch((e) => seen.push({ failed: a, why: e.message }));
    const isReq = p.responseStatusCode === undefined && !p.responseErrorReason, path = new URL(p.request.url).pathname;
    try {
      if (isReq) {
        if (p.resourceType === 'Document') { seen.push({ doc: p.request.url }); if (how.pp) { const u = new URL(p.request.url); u.searchParams.set('pp', add(u.searchParams.get('pp') || '')); return send('Fetch.continueRequest', { requestId: p.requestId, url: u.href }); } return send('Fetch.continueRequest', { requestId: p.requestId }); }
        const H = Object.fromEntries(Object.entries(p.request.headers).map(([k, v]) => [k.toLowerCase(), v]));
        const parts = (p.request.postDataEntries || []).map((e) => (e.bytes ? Buffer.from(e.bytes, 'base64') : null));
        const o = { ask: path, type: p.resourceType, method: p.request.method, enc: H['content-encoding'] || '', ct: H['content-type'] || '', has: p.request.hasPostData, parts: parts.map((b) => (b ? b.length : 'none')), magic: parts[0] ? parts[0].slice(0, 3).toString('hex') : '' };
        let body = parts.every(Boolean) && parts.length ? Buffer.concat(parts) : null, gz = body && body[0] === 0x1f && body[1] === 0x8b, j = null;
        if (body) { try { j = JSON.parse((gz ? zlib.gunzipSync(body) : body).toString('utf8')); } catch (e) { o.unread = e.message; } }
        if (j) {
          const pr = j.playerRequest || j; const cp = (pr.playbackContext || {}).contentPlaybackContext || {};
          Object.assign(o, { keys: Object.keys(j), inner: j.playerRequest ? Object.keys(j.playerRequest) : null, client: j.context && j.context.client && j.context.client.clientName, params: j.params || null, innerParams: j.playerRequest ? j.playerRequest.params || null : undefined, pb: pr.playbackContext ? Object.keys(pr.playbackContext) : null, cp: Object.keys(cp), currentUrl: cp.currentUrl, inline: { noAd: cp.isInlinePlaybackNoAd, muted: cp.isInlineMuted } });
          if (how.params && how.body) { const set = (x) => { if (x) x.params = add(x.params || ''); }; if (j.playerRequest) set(j.playerRequest); else set(j); const out = Buffer.from(JSON.stringify(j)); const post = (gz ? zlib.gzipSync(out) : out).toString('base64'); asked.set(p.networkId, 1); o.changed = j.playerRequest ? j.playerRequest.params : j.params; seen.push(o); return send('Fetch.continueRequest', { requestId: p.requestId, postData: post }); }
        }
        seen.push(o); return send('Fetch.continueRequest', { requestId: p.requestId });
      }
      const r = await d.sendCommand('Fetch.getResponseBody', { requestId: p.requestId }).catch(() => null);
      if (r) {
        const text = r.base64Encoded ? Buffer.from(r.body, 'base64').toString('utf8') : r.body; const o = { answer: path, status: p.responseStatusCode, size: text.length, play: (/"playabilityStatus":\{"status":"([A-Z_]+)"/.exec(text) || [])[1], ads: ['adPlacements', 'adSlots', 'playerAds'].filter((k) => text.includes('"' + k + '":')), mute: /"muteOnStart":\s*true/.test(text), streams: text.includes('"serverAbrStreamingUrl"') };
        seen.push(o);
      }
      return send('Fetch.continueRequest', { requestId: p.requestId });
    } catch (e) { seen.push({ err: e.message }); send('Fetch.continueRequest', { requestId: p.requestId }); }
  });
  const pats = ['*youtube.com/youtubei/v1/player*', '*youtube.com/youtubei/v1/get_watch*'].flatMap((u) => [{ urlPattern: u, requestStage: 'Request' }, { urlPattern: u, requestStage: 'Response' }]);
  pats.push({ urlPattern: '*www.youtube.com/watch?*', resourceType: 'Document', requestStage: 'Request' });
  d.sendCommand('Fetch.enable', { patterns: pats }).catch(() => {}); d.sendCommand('Network.enable', {}).catch(() => {}); d.sendCommand('Network.setBypassServiceWorker', { bypass: true }).catch(() => {});
  const out = { name: how.name };
  try {
    await cap(wc.loadURL('https://www.youtube.com/results?search_query=blender+tutorial').catch((e) => { out.load1 = e.message; }), 40000, 'search'); await wait(4000);
    out.clicked = await cap(wc.executeJavaScript(`(() => { const a = [...document.querySelectorAll('ytd-video-renderer a#video-title, yt-lockup-view-model a[href^="/watch"]')].find((a) => !/shorts/.test(a.href)); if (!a) return null; const h = a.getAttribute('href'); a.click(); return h; })()`), 10000, 'click');
    await wait(6000);
    out.after = await cap(wc.executeJavaScript(`({ href: location.pathname + location.search, title: (document.querySelector('ytd-watch-metadata h1') || {}).innerText || '', err: (document.querySelector('.ytp-error-content-wrap, yt-player-error-message-renderer') || {}).innerText || '' })`), 10000, 'after');
    // a watch page opened itself
    await cap(wc.loadURL('https://www.youtube.com/watch?v=aqz-KE-bpKQ').catch((e) => { out.load2 = e.message; }), 40000, 'watch'); await wait(6000);
    out.direct = await cap(wc.executeJavaScript(`(() => { let P = null; try { P = ytInitialPlayerResponse; } catch {} let E = null; try { E = ytInitialData.currentVideoEndpoint; } catch {} return { href: location.href, play: P && P.playabilityStatus && P.playabilityStatus.status, keys: P && Object.keys(P).filter((k) => /ad/i.test(k)), mute: P && P.playerConfig && P.playerConfig.audioConfig && P.playerConfig.audioConfig.muteOnStart, endpoint: E && [E.commandMetadata && E.commandMetadata.webCommandMetadata && E.commandMetadata.webCommandMetadata.url, E.watchEndpoint && E.watchEndpoint.playerParams], title: (document.querySelector('ytd-watch-metadata h1') || {}).innerText || '' }; })()`), 10000, 'direct');
  } catch (e) { out.err = e.message; }
  out.seen = seen; w.destroy(); return out;
}, how);
try {
  for (const how of [{ name: 'plain' }, { name: 'eafg', params: 'eAFgAQ', body: true, pp: true }, { name: 'oaeb', params: 'oAEBogYBLg', body: true, pp: true }]) {
    const r = await run(how); const { seen, ...rest } = r; log(JSON.stringify(rest)); for (const s of seen) log('  ' + how.name, JSON.stringify(s));
  }
} catch (e) { log('FAILED', (e.stack || e.message).slice(0, 500)); }
await t.close().catch(() => {}); process.exit(0);
