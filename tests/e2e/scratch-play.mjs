// Scratch (not for main): videos YouTube does play on this machine, opened by their address and clicked in its search: how long till they play, with YouTube
// untouched, 0.54.0's way (ads taken out of the answers) and now (asked for without). And what an answer asked for without ads has that others don't.
// Times and structure only; silent.
import { launch, sleep } from './lib.mjs';
const log = (...a) => console.log('YT', ...a);
const med = (l) => { const s = l.filter((x) => x != null && !Number.isNaN(x)).sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
const t = await launch({ profile: 'ytp', width: 1440, height: 900, args: ['about:blank', '--mute-audio'], settings: { onboarding: { done: true }, appearance: { theme: 'mocha' }, webStyles: { dark: false, recolor: false, matchTheme: false } } });
await sleep(4000);
await t.main(() => {
  const { Asking } = global.__require('./youtube-ask'); global.__told = []; global.__shape = {};
  const out = Asking.prototype.out, back = Asking.prototype.back, zlib = global.__require('node:zlib');
  const T = () => Date.now() - (global.__t0 || 0);
  Asking.prototype.out = function (id, body, page) { const r = out.call(this, id, body, page); const j = this.jobs.get(id); let ask = null; try { const b = body, o = JSON.parse((b[0] === 0x1f ? zlib.gunzipSync(b) : b).toString()); const q = o.playerRequest || o; ask = { keys: Object.keys(q).join(), url: q.playbackContext && q.playbackContext.contentPlaybackContext && q.playbackContext.contentPlaybackContext.currentUrl, params: q.params }; } catch { /* none */ } global.__told.push({ t: T(), out: r ? (r === (j && j.body) ? 'as the page asked' : 'with more') : 'as it is', video: j && j.video, way: j && j.way, ask }); return r; };
  Asking.prototype.back = function (id, code, text) {
    const j = this.jobs.get(id), w = j && j.way; const r = back.call(this, id, code, text); const status = (/"playabilityStatus"\s*:\s*\{\s*"status"\s*:\s*"(\w+)"/.exec(text) || [])[1];
    if (j && status === 'OK') { try { const o = JSON.parse(text); const p = o.playabilityStatus ? o : o.map((x) => x.playerResponse).find(Boolean); const paths = {}; const walk = (x, at, d) => { if (!x || typeof x !== 'object' || d > 4) return; for (const k of Object.keys(x)) { const v = x[k], q = Array.isArray(x) ? at + '[]' : at + '.' + k; if (!Array.isArray(x)) paths[q] = typeof v === 'object' && v ? (Array.isArray(v) ? 'list ' + v.length : 'object') : typeof v === 'boolean' || typeof v === 'number' ? String(v) : typeof v === 'string' && /^https:\/\/[^ ]+\?/.test(v) && /[tT]racking|Stats|stats|ptracking/.test(at + k) ? 'to ' + [...new URL(v).searchParams].map(([a, b]) => a + '=' + (a === 'vm' || a === 'of' ? Buffer.from(b, 'base64').toString('hex').slice(0, 28) : /^(ei|cl|plid|cpn|fexp|subscribed|seq|vis|uga|osid|expire|ip|sig|mt|rt|event)$/.test(a) ? '*' : b.slice(0, 24))).sort().join('&') : typeof v; walk(v, q, d + 1); } }; walk(p, '', 0); global.__shape[(w < 0 ? 'plain ' : 'way' + w + ' ') + j.video] = paths; } catch (e) { global.__shape.err = e.message; } }
    global.__told.push({ t: T(), back: code, size: text.length, status, way: w, ads: /"(adPlacements|adSlots|playerAds)"\s*:\s*\[\s*\{/.test(text), mute: /"muteOnStart"\s*:\s*true/.test(text), again: !!(r && r.again) }); return r;
  };
});
const visit = (how, id, q) => t.main(async ({ app, BrowserWindow }, [how, id, q]) => {
  const B = global.__bifrost, wait = (ms) => new Promise((r) => setTimeout(r, ms)); const { compile } = global.__require('./youtube-edit');
  const base = JSON.parse(JSON.stringify(global.__require('../shared/youtube-rules.json'))); global.__v = (global.__v || base.version) + 1; base.version = global.__v;
  if (how === 'was') { delete base.ask; delete base.page.switches; }
  if (how.startsWith('p:')) base.ask.params = [how.slice(2)];
  B.youtubeRules.use(compile(base), true); B.settings.set('privacy.adblock.youtubeSkip', how !== 'plain'); await wait(200); global.__told.length = 0; global.__t0 = Date.now();
  let wc = null; const errs = []; const got = new Promise((r) => { const f = (_e, c) => { if (c.getType() === 'webview') { app.off('web-contents-created', f); wc = c; c.setAudioMuted(true); c.on('console-message', (e) => { if (e.level === 'error') errs.push(e.message.slice(0, 140)); }); r(); } }; app.on('web-contents-created', f); });
  B.registry.lastFocused().send('open-url', { url: q ? 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q) : 'https://www.youtube.com/watch?v=' + id, background: false }); await got;
  const out = { how, id, pings: [] };
  wc.debugger.on('message', (_e, m, p) => { if (m === 'Network.requestWillBeSent') { const x = /\/api\/stats\/(playback|delayplay|watchtime)\?/.exec(p.request.url); if (x && out.pings.length < 6) { const q = {}; for (const [a, b] of new URL(p.request.url).searchParams) q[a] = b.slice(0, 40); out.pings.push([x[1], q]); } } });
  if (how === 'plain') { try { wc.debugger.attach('1.3'); wc.debugger.sendCommand('Network.enable', {}).catch(() => {}); } catch (e) { out.dbg = e.message; } }
  if (how.startsWith('p:')) setTimeout(() => { const A = global.__require('./youtube-ads').askingFor(wc); A.seen = true; A.at = 0; }, 400);
  if (how === 'second') setTimeout(() => { const A = global.__require('./youtube-ads').askingFor(wc); A.seen = true; A.at = 1; }, 400);
  const watch = `new Promise((done) => { const at = window.__at = {}; const t0 = window.__from || 0; const p = () => document.getElementById('movie_player'); let was = '';
    const look = () => { const now = Math.round(performance.now() - t0), m = p(); if (!at.steps) at.steps = [];
      if (m && m.getPlayerState) { const v = m.querySelector('video'); const ad = m.classList.contains('ad-showing'); let vid = ''; try { vid = m.getVideoData().video_id; } catch {} let st = m.getPlayerState();
        const s = [st, ad ? 'ad' : '', vid === '${id}' ? '' : 'other', v ? v.readyState : '-', v && v.buffered.length ? 'data' : '', v && v.muted ? 'muted' : ''].join(' ').replace(/ +/g, ' ').trim(); if (s !== was) { was = s; if (at.steps.length < 40) at.steps.push(now + ': ' + s); }
        const h1 = document.querySelector('ytd-watch-metadata h1'); if (!at.title && h1 && /never gonna/i.test(h1.innerText)) at.title = now; if (!at.related && document.querySelectorAll('#related yt-lockup-view-model, #related ytd-compact-video-renderer, ytd-playlist-panel-video-renderer').length > 3) at.related = now;
        if (!at.playing && st === 1 && !ad && vid === '${id}' && v && v.currentTime > 0.05) { at.playing = now; at.muted = v.muted || m.isMuted(); at.quality = (m.getAvailableQualityLevels() || []).join(); at.levels = m.getPlaybackQuality(); }
        const e = document.querySelector('#movie_player .ytp-error, yt-playability-error-supported-renderers #container'); if (!at.said && e && e.getClientRects().length) at.said = now; }
      if (document.querySelector('.ytSnackbarContainerOpened, tp-yt-paper-toast[opened]') && !at.toast) { at.toast = now; at.toastText = document.querySelector('.ytSnackbarContainerOpened, tp-yt-paper-toast[opened]').innerText.slice(0, 60); }
      if ((at.playing && at.title && now > at.playing + 800) || (at.playing && now > at.playing + 6000) || now > 24000) return done(at); setTimeout(look, 25); }; look(); })`;
  try {
    if (q) {
      for (let i = 0; i < 60 && !(await wc.executeJavaScript(`!!document.querySelector('ytd-video-renderer a#video-title[href*="${id}"]')`).catch(() => false)); i++) await wait(200);
      await wait(1500); global.__told.length = 0; global.__t0 = Date.now();
      out.click = await wc.executeJavaScript(`(() => { const a = document.querySelector('ytd-video-renderer a#video-title[href*="${id}"]'); if (!a) return false; window.__from = performance.now(); a.click(); return true; })()`);
      if (!out.click) out.err = 'not in the results';
    } else { for (let i = 0; i < 100 && !(await wc.executeJavaScript(`location.pathname === '/watch'`).catch(() => false)); i++) await wait(30); }
    if (!out.err) Object.assign(out, await Promise.race([wc.executeJavaScript(watch), wait(28000).then(() => ({ late: true }))]));
    if (q && out.playing) { out.small = await wc.executeJavaScript(`(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); const b = document.querySelector('#movie_player .ytp-miniplayer-button'); const m = () => { const e = document.querySelector('ytd-miniplayer'); return !!e && (e.hasAttribute('active') || e.hasAttribute('enabled')); }; const P = document.getElementById('movie_player').getPlayerResponse().playabilityStatus; const o = { said: P.miniplayer ? P.miniplayer.miniplayerRenderer.playbackMode : 'nothing', button: b ? getComputedStyle(b).display : 'none there' }; document.dispatchEvent(new KeyboardEvent('keydown', { key: 'i', code: 'KeyI', keyCode: 73, which: 73, bubbles: true })); await w(1500); o.path = location.pathname; o.active = m(); return o; })()`).catch((e) => e.message); }
    out.page = await wc.executeJavaScript(`(() => { let P = null; try { P = document.getElementById('movie_player').getPlayerResponse(); } catch {} const g = (typeof ytInitialPlayerResponse === 'object' && ytInitialPlayerResponse) || {}; return { first: g.playabilityStatus && g.playabilityStatus.status, noads: 'no_ads' in g, ads: 'adSlots' in g, now: P && P.playabilityStatus && P.playabilityStatus.status, keys: P ? Object.keys(P).join() : '' }; })()`);
  } catch (e) { out.err = e.message; }
  out.told = global.__told.slice(0, 10); out.errs = [...new Set(errs)].slice(0, 4);
  const B2 = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().startsWith('bifrost://ui')); await B2.webContents.executeJavaScript(`window.__wbTest.command('closeTab')`).catch(() => {}); await wait(300);
  return out;
}, [how, id, q]);
const LIST = [['dQw4w9WgXcQ', 'rick astley never gonna give you up official'], ['9bZkp7q19f0', 'psy gangnam style official'], ['kJQP7kiw5Fk', 'luis fonsi despacito official'], ['fJ9rUzIMcZQ', 'queen bohemian rhapsody official'], ['JGwWNGJdvx8', 'ed sheeran shape of you official'], ['hT_nvWreIhg', 'onerepublic counting stars official'], ['L_jWHffIx5E', 'smash mouth all star official'], ['djV11Xbc914', 'a-ha take on me official'], ['YQHsXMglC9A', 'adele hello official'], ['60ItHLz5WEA', 'alan walker faded'], ['OPf0YbXqDm0', 'mark ronson uptown funk'], ['jNQXAC9IVRw', 'me at the zoo'], ['aqz-KE-bpKQ', 'big buck bunny 60fps 4k'], ['kXYiU_JCYtU', 'linkin park numb official'], ['CevxZvSJLk8', 'katy perry roar official']];
const all = {}; const ok = [];
try {
  ok.push(['dQw4w9WgXcQ', 'rick astley never gonna give you up official', true]);
  for (const [id, q] of []) { const o = await visit('plain', id); log('is it given', id, JSON.stringify({ first: o.page && o.page.first, ads: o.page && o.page.ads, playing: o.playing || null, said: o.said || null, err: o.err, steps: (o.steps || []).slice(0, 12) })); if (o.page && o.page.first === 'OK') ok.push([id, q, !!o.page.ads]); if (ok.length >= 6) break; }
  log('GIVEN', JSON.stringify(ok));
  for (let r = 0; r < Number(process.env.ROUNDS || 4); r++) for (const [id, q] of ok.slice(0, 5)) for (const mode of ['click']) for (const how of ['p:eAE', 'p:YAE', 'p:YAF4AaIGAS4', 'p:YAHIAQE', 'p:yAEB', 'p:oAEBogYBLg', 'p:eAFgAQ'].sort(() => Math.random() - 0.5)) {
    
    const o = await visit(how, id, mode === 'click' ? q : ''); (all[mode + ' ' + how] ||= []).push(o);
    log('WAY', how, JSON.stringify({ playing: o.playing || null, said: o.said, told: o.told.filter((x) => 'back' in x).map((x) => [x.way, x.status, x.ads ? 'ads' : 'no ads', x.mute ? 'mute' : '']) }));
    if (false && r < 3 || (how === 'now' && mode === 'open') || (how === 'was' && o.playing > 4000)) log(mode, how, id, JSON.stringify({ playing: o.playing || null, muted: o.muted, said: o.said, toast: o.toast, toastText: o.toastText, err: o.err, page: o.page && { first: o.page.first, noads: o.page.noads, now: o.page.now }, title: o.title, related: o.related, small: o.small, pings: r < 3 ? o.pings : undefined, level: o.levels, steps: (o.steps || []).slice(0, 16), told: o.told.map(({ ask, ...x }) => x), errs: o.errs }));
    if (r < 1 && how === 'now' && o.told[0]) log('   asked with', JSON.stringify(o.told[0].ask));
  }
} catch (e) { log('FAILED', (e.stack || e.message).slice(0, 600)); }
for (const [k, l] of Object.entries(all)) log('SUM', k.padEnd(12), JSON.stringify({ title: med(l.map((x) => x.title)), related: med(l.map((x) => x.related)), small: l.map((x) => x.small && [x.small.said === 'nothing' ? 'no' : 'yes', x.small.active].join()), n: l.length, played: l.filter((x) => x.playing).length, playing: med(l.map((x) => x.playing)), all: l.map((x) => x.playing || (x.said ? 'said ' + x.said : 'none')) }));
// The same video asked for as the page does: what's in that answer and not in the other.
try { for (let i = 0; i < 0; i++) { await t.main(() => { const { Asking } = global.__require('./youtube-ask'); if (!Asking.prototype.wayWas) { Asking.prototype.wayWas = Asking.prototype.way; } Asking.prototype.way = () => -1; }); const o = await visit('now', 'dQw4w9WgXcQ', 'rick astley never gonna give you up official'); log('PLAIN PINGS', JSON.stringify(o.pings)); log('as the page asks', JSON.stringify({ playing: o.playing || null, told: o.told.map(({ ask, ...x }) => x) })); } } catch (e) { log('FAILED plain', e.message); }
const shape = await t.main(() => global.__shape);
const ids = [...new Set(Object.keys(shape).map((k) => k.split(' ')[1]))];
for (const id of ids) { const a = shape['plain ' + id], b = shape['way0 ' + id], b1 = shape['way1 ' + id]; if (a && b1) log('SHAPE1', id, 'missing', JSON.stringify(Object.keys(a).filter((k) => !(k in b1) && !/adSlots|playerAds|adPlacements/.test(k))), 'more', JSON.stringify(Object.keys(b1).filter((k) => !(k in a))), 'other', JSON.stringify(Object.keys(b1).filter((k) => k in a && a[k] !== b1[k] && !/^\.(trackingParams|responseContext|streamingData\.(adaptive|formats))/.test(k)).slice(0, 20).map((k) => [k, a[k], b1[k]]))); if (!a || !b) continue; const gone = Object.keys(a).filter((k) => !(k in b)), more = Object.keys(b).filter((k) => !(k in a)), other = Object.keys(b).filter((k) => k in a && a[k] !== b[k] && !/^\.(trackingParams|responseContext|streamingData\.(adaptive|formats))/.test(k)); log('SHAPE', id, 'missing', JSON.stringify(gone.slice(0, 60)), 'more', JSON.stringify(more.slice(0, 60)), 'other', JSON.stringify(other.slice(0, 40).map((k) => [k, a[k], b[k]]))); }
log('SHAPES', JSON.stringify(Object.keys(shape)));
await t.close().catch(() => {}); process.exit(0);
