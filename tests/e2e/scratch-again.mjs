// Scratch (not for main): what 0.56.1 changed, on YouTube itself: the small window from full screen and for a paused video, sound in a
// peek, a sponsor skipped in the video and not in a preview, closing a page that's still loading, Zap while it loads, a private window's icons.
import { launch, sleep, OUT } from './lib.mjs';
const log = (...a) => console.log('YT', ...a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))));
const t = await launch({ profile: 'yta', width: 1440, height: 900, args: ['about:blank', '--mute-audio'], env: { BIFROST_READ_MS: '3000' }, settings: { onboarding: { done: true }, appearance: { theme: 'mocha' } } });
const VIDEO = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const g = (code) => t.guest('youtube.com', code).catch((e) => 'ERR ' + e.message.slice(0, 200));
const run = (code) => t.main(({ webContents }, code) => webContents.getAllWebContents().filter((w) => w.getType() === 'webview' && /youtube\.com/.test(w.getURL())).pop().executeJavaScript(code, true), code).catch((e) => 'ERR ' + e.message.slice(0, 200));
const send = (c, ...a) => t.main((_, [c, a]) => global.__bifrost.registry.lastFocused().send(c, ...a), [c, a]);
const card = () => t.ui(() => { const c = document.querySelector('#media-dock .media-card'); return c ? { title: c.querySelector('.m-title').textContent, playing: c.classList.contains('playing'), art: !!c.querySelector('.m-art img') } : null; });
const press = (cls) => t.ui((cls) => { const b = document.querySelector('#media-dock .' + cls); if (b) b.click(); return !!b; }, cls);
const pip = () => g('!!document.pictureInPictureElement');
const V = 'document.querySelector("#movie_player video")';
const until = async (fn, ms) => { const end = Date.now() + ms; let v; while (Date.now() < end) { v = await fn(); if (v && !String(v).startsWith('ERR')) return v; await sleep(100); } return null; };
const playing = () => until(() => g(`(() => { const v = ${V}; return !!v && !v.paused && v.currentTime > 0.5; })()`).then((x) => x === true), 30000);
const cmd = (id, a) => t.ui(([id, a]) => window.__wbTest.command(id, a), [id, a]);
const n = () => t.ui(() => window.__wbTest.state.tabs.length);
try {
  await sleep(3500);
  await t.main(() => { const S = global.__require('./sponsors'), own = S.segmentsFor; S.segmentsFor = async (id) => { const l = await own(id); return l.length ? l : id === 'dQw4w9WgXcQ' ? [{ id: 'mine', from: 6, to: 14, kind: 'sponsor', length: 213 }] : []; }; });
  await send('open-url', { url: VIDEO }); log('plays', !!(await playing()), await g('document.title'));
  await sleep(9000); log('skipped to', await g(`${V}.currentTime`), await t.ui(() => [...document.querySelectorAll('.toast-text')].map((e) => e.textContent)));
  const ids = await t.ui(() => window.__wbTest.state.tabs.map((x) => x.id));
  log('full screen', await run('document.getElementById("movie_player").requestFullscreen().then(() => 1, (e) => e.message)')); await sleep(2000);
  log('window in it', await t.ui(() => !!window.__wbTest.state.htmlFullscreenTab)); await t.shot('ya-full');
  await send('select-tab', ids[0]); await sleep(3000); log('from full screen, another tab: small window', await pip(), 'full screen left', await g('!document.fullscreenElement'), 'playing', await g(`!${V}.paused`), await card());
  await send('select-tab', ids[1]); await sleep(1500); log('back: small window', await pip());
  await send('select-tab', ids[0]); await sleep(1500); await press('m-play'); await sleep(900); log('paused from the player', await g(`${V}.paused`), 'small window', await pip());
  await press('m-pip'); await sleep(1200); const a = await pip(); await press('m-pip'); await sleep(1200); log('its button, paused:', a, '→', await pip());
  await press('m-play'); await sleep(900); log('on again', await g(`!${V}.paused`));
  await send('select-tab', ids[1]); await sleep(900); await cmd('closeTab'); await sleep(900);
  // Closing it while it loads.
  for (const ms of [250, 700, 1500]) { const k = await n(); await send('open-url', { url: VIDEO }); await until(async () => (await n()) === k + 1, 3000); await sleep(ms); const loading = await t.ui(() => window.__wbTest.state.tabs.at(-1).loading); const t0 = Date.now(); await cmd('closeTab'); await until(async () => (await n()) === k, 4000); log('closed', ms, 'ms after opening it, loading:', loading, 'took', Date.now() - t0, 'ms'); await sleep(500); }
  // Zap while it loads.
  await send('open-url', { url: VIDEO }); await until(() => g('location.href.length > 20').then((x) => x === true), 8000); await sleep(400);
  { const loading = await t.ui(() => window.__wbTest.state.tabs.at(-1).loading), t0 = Date.now(); await cmd('zap'); const ok = await until(() => t.ui(() => !!document.querySelector('.zap')), 15000); log('Zap there after', Date.now() - t0, 'ms', !!ok, 'loading:', loading); await cmd('zap'); }
  await cmd('closeTab'); await sleep(600);
  // In a peek.
  await t.ui((u) => import('./js/peek.js').then((P) => { P.open(u); }), VIDEO); log('in a peek, plays', !!(await playing()));
  await sleep(9000); log('skipped in the peek to', await g(`${V}.currentTime`)); await t.shot('ya-peek');
  await send('open-url', { url: 'bifrost://settings' }); await sleep(3000); log('another tab: player', await card(), 'small window', await pip());
  await press('m-main'); await sleep(1500); log('back to it: peek shown', await t.ui(() => window.__wbTest.state.peek && window.__wbTest.state.peek.shown), 'small window', await pip(), 'player', await card());
  const t0 = Date.now(); await t.ui(() => import('./js/peek.js').then((P) => P.close())); log('closed in', Date.now() - t0, 'ms');
  // A private window's icons.
  await cmd('newPrivateWindow'); await sleep(3500);
  const win = (code) => t.main((_, code) => { const c = [...global.__bifrost.registry.windows.values()].find((w) => w.isPrivate); return c ? c.win.webContents.executeJavaScript(code) : null; }, code);
  await t.main((_, url) => { [...global.__bifrost.registry.windows.values()].find((w) => w.isPrivate).send('open-url', { url }); }, 'https://www.youtube.com/'); await sleep(8000);
  log('a private window’s icon', await win('[...document.querySelectorAll(".tab img")].map((i) => [i.src.slice(0, 90), i.naturalWidth])'));
} catch (e) { log('ERR', e.stack.slice(0, 600)); }
await t.close(); process.exit(0);
