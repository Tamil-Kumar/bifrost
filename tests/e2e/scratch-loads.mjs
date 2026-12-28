// Scratch (not for main): the one video that plays, opened ten times: does it play each time, and if not, what does YouTube say.
import { launch, sleep } from './lib.mjs';
const log = (...a) => console.log('YT', ...a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))));
const t = await launch({ profile: 'ytl', width: 1440, height: 900, args: ['about:blank', '--mute-audio'], env: { BIFROST_READ_MS: '3000' }, settings: { onboarding: { done: true }, appearance: { theme: 'mocha' }, media: { autoPip: false } } });
const send = (c, ...a) => t.main((_, [c, a]) => global.__bifrost.registry.lastFocused().send(c, ...a), [c, a]);
const g = (code) => t.guest('youtube.com', code).catch((e) => 'ERR ' + e.message.slice(0, 120));
await sleep(3500);
let last = 0;
for (let i = 0; i < 12; i++) {
  const t0 = Date.now(); let at = null;
  await send('open-url', { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', background: false });
  for (let k = 0; k < 60; k++) { await sleep(250); if ((await g('(() => { const v = document.querySelector("#movie_player video"); return !!v && !v.paused && v.currentTime > 0.2; })()')) === true) { at = Date.now() - t0; break; } }
  const say = await g('(() => { const p = document.getElementById("movie_player"); let s = null; try { s = p.getPlayerResponse().playabilityStatus; } catch {} const f = typeof ytInitialPlayerResponse === "object" && ytInitialPlayerResponse && ytInitialPlayerResponse.playabilityStatus; return { title: document.title.slice(0, 60), url: location.href.slice(0, 90), status: s && s.status, why: s && (s.reason || "").slice(0, 80), first: f && f.status, firstWhy: f && (f.reason || "").slice(0, 80), body: document.body ? document.body.innerText.slice(0, 160).replace(/\\s+/g, " ") : null, next: !!document.querySelector(".ytp-next-button[href^=http]") }; })()');
  log(i, at === null ? 'DID NOT PLAY' : at + ' ms', say);
  if (at !== null && i === 11) last = 1;
  if (i < 11) { await t.ui(() => window.__wbTest.command('closeTab')); await sleep(500); }
}
if (last) {
  const ids = await t.ui(() => window.__wbTest.state.tabs.map((x) => x.id)); await send('select-tab', ids[0]); await sleep(1500);
  const c = () => t.ui(() => { const c = document.querySelector('#media-dock .media-card'); return c ? [c.querySelector('.m-title').textContent, c.querySelector('.m-next').title, c.querySelector('.m-prev').title] : null; });
  log('card', await c()); await t.ui(() => document.querySelector('#media-dock .m-next').click()); await sleep(6000); log('after next', await g('location.href'), await c());
}
await t.close(); process.exit(0);
