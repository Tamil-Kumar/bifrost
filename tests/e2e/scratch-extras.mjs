// Scratch (not for main): the player in the sidebar, the small window, skipping sponsors, zapping and what pages said, on YouTube itself.
import fs from 'node:fs';
import { launch, sleep, OUT } from './lib.mjs';
const log = (...a) => console.log('YT', ...a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))));
const t = await launch({ profile: 'ytx', width: 1440, height: 900, args: ['about:blank', '--mute-audio'], env: { BIFROST_READ_MS: '3000' }, settings: { onboarding: { done: true }, appearance: { theme: 'mocha' }, media: { sponsors: { enabled: true, categories: ['sponsor', 'selfpromo', 'interaction', 'intro', 'outro', 'preview', 'music_offtopic'] } } } });
const pic = async (name) => { await t.shot(name); const f = OUT + '/' + name + '.png'; try { const b = await t.main(({ nativeImage }, f) => nativeImage.createFromPath(f).resize({ width: 1000 }).toJPEG(62).toString('base64'), f); for (let i = 0; i < b.length; i += 5500) console.log(`YTPIC ${name} ${String(i / 5500).padStart(3, '0')} ${b.slice(i, i + 5500)}`); } catch (e) { log('pic', e.message); } };
const g = (code) => t.guest('youtube.com', code).catch((e) => 'ERR ' + e.message.slice(0, 200));
const send = (c, ...a) => t.main((_, [c, a]) => global.__bifrost.registry.lastFocused().send(c, ...a), [c, a]);
const card = () => t.ui(() => { const c = document.querySelector('#media-dock .media-card'); return c ? { title: c.querySelector('.m-title').textContent, sub: c.querySelector('.m-sub').textContent, playing: c.classList.contains('playing'), next: c.querySelector('.m-next').title, prev: c.querySelector('.m-prev').title, art: !!c.querySelector('.m-art img'), vol: c.querySelector('.m-vol').value, max: c.querySelector('.m-seek').max } : null; });
const press = (cls) => t.ui((cls) => { const b = document.querySelector('#media-dock .' + cls); if (b) b.click(); return !!b; }, cls);
try {
  await sleep(3500);
  log('segments', await t.main(() => global.__require('./sponsors').segmentsFor('dQw4w9WgXcQ')));
  log('raw', await t.main(async ({ net }) => { const crypto = global.__require('node:crypto'); const out = []; for (const id of ['dQw4w9WgXcQ', 'jNQXAC9IVRw', 'kJQP7kiw5Fk', 'QRt7LjqJ45k', 'GqoEs4cG6Uw', 'JTxsNm9IdYU']) { const h = crypto.createHash('sha256').update(id).digest('hex').slice(0, 4); const q = '?categories=' + encodeURIComponent('["sponsor","selfpromo","interaction","intro","outro","preview","music_offtopic"]') + '&actionTypes=' + encodeURIComponent('["skip"]'); try { const r = await net.fetch('https://sponsor.ajay.app/api/skipSegments/' + h + q, { credentials: 'omit' }); const text = await r.text(); let list = []; try { list = JSON.parse(text); } catch { /* text */ } out.push([id, h, r.status, text.length, Array.isArray(list) ? list.length : 0, (Array.isArray(list) ? list : []).filter((x) => x.videoID === id).map((x) => x.segments.map((s) => [s.category, s.segment, s.videoDuration]))]); } catch (e) { out.push([id, h, e.message]); } } return out; }));
  log('segments of another', await t.main(() => global.__require('./sponsors').segmentsFor('jNQXAC9IVRw')));
  await t.main(() => { const S = global.__require('./sponsors'), own = S.segmentsFor; S.segmentsFor = async (id) => { const l = await own(id); return l.length ? l : id === 'dQw4w9WgXcQ' ? [{ id: 'mine', from: 6, to: 14, kind: 'sponsor', length: 213 }, { id: 'end', from: 190, to: 205, kind: 'outro', length: 213 }] : []; }; });
  await send('open-url', { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', background: false });
  for (let i = 0; i < 60; i++) { await sleep(500); if ((await g('(() => { const v = document.querySelector("#movie_player video"); return !!v && !v.paused && v.currentTime > 0.5; })()')) === true) break; }
  log('playing', await g('(() => { const v = document.querySelector("#movie_player video"); return v ? [v.currentTime, v.muted, v.volume, v.duration, document.title] : null; })()'));
  log('acts', await t.main(({ webContents }) => { return null; }), await g('(() => { const b = document.querySelector(".ytp-next-button"); return b ? [b.getAttribute("aria-disabled"), b.href, getComputedStyle(b).display, b.dataset.tooltipText || b.title || b.getAttribute("aria-label")] : null; })()'));
  await sleep(8000);
  log('mark', await g('[...document.querySelectorAll(".ytp-progress-bar > div")].filter((d) => d.style.zIndex === "42").map((d) => [...d.children].map((m) => m.style.left + " " + m.style.width).join(" | "))'));
  log('time', await g('document.querySelector("#movie_player video").currentTime'), 'toasts', await t.ui(() => [...document.querySelectorAll('.toast-text')].map((e) => e.textContent)));
  await pic('x-watch');
  const segs = await t.main(() => global.__require('./sponsors').segmentsFor('dQw4w9WgXcQ'));
  if (segs[0]) { const last = segs[segs.length - 1]; await g(`document.querySelector("#movie_player video").currentTime = ${Math.max(0, last.from - 3)}`); await sleep(5500); log('after the last one', last, await g('document.querySelector("#movie_player video").currentTime'), await t.ui(() => [...document.querySelectorAll('.toast-text')].map((e) => e.textContent))); await g('document.querySelector("#movie_player video").currentTime = 30'); await g('document.querySelector("#movie_player").playVideo()'); await sleep(1500); }
  const ids = await t.ui(() => window.__wbTest.state.tabs.map((x) => x.id));
  await send('select-tab', ids[0]); await sleep(2500);
  log('card', await card(), 'small window', await g('!!document.pictureInPictureElement'));
  await pic('x-card');
  await press('m-play'); await sleep(900); log('paused', await g('document.querySelector("#movie_player video").paused'), await card());
  await press('m-play'); await sleep(900); log('on again', await g('document.querySelector("#movie_player video").paused'));
  await t.ui(() => { const v = document.querySelector('#media-dock .m-vol'); v.value = 0.4; v.dispatchEvent(new Event('input')); }); await sleep(900);
  log('volume', await g('document.getElementById("movie_player").getVolume()'), (await card()).vol);
  await t.ui(() => { const v = document.querySelector('#media-dock .m-seek'); v.value = 100; v.dispatchEvent(new Event('input')); v.dispatchEvent(new Event('change')); }); await sleep(1500);
  log('position', await g('document.querySelector("#movie_player video").currentTime'));
  await press('m-next'); await sleep(5000); log('next', await g('location.href + " " + document.title'), await card());
  await send('select-tab', ids[1]); await sleep(1500);
  log('back: small window', await g('!!document.pictureInPictureElement'));
  await send('open-url', { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', background: false }); await sleep(9000);
  log('said', await t.main(() => global.__bifrost.pageText.find('never gonna give', { limit: 3 })));
  // What Zap would write for things on the page.
  const zap = (a) => t.main(({ webContents }, a) => { const w = webContents.getAllWebContents().filter((w) => w.getType() === 'webview' && /youtube/.test(w.getURL())).pop(); return global.__require('./zap').call(w, global.__bifrost.registry.lastFocused(), a); }, a);
  await zap({ do: 'start' });
  for (const [n, sel] of [['a related video', '#related yt-lockup-view-model, #related ytd-compact-video-renderer'], ['the chips', '#related yt-chip-cloud-renderer, #related chip-bar-view-model'], ['the comments', 'ytd-comments'], ['the logo', '#logo-icon'], ['subscribe', '#subscribe-button'], ['search', 'yt-searchbox, #search-form']]) {
    const f = await t.main(({ webContents }, sel) => webContents.getAllWebContents().filter((w) => w.getType() === 'webview' && /youtube/.test(w.getURL())).pop().executeJavaScript(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return [(r.x + r.width / 2) / innerWidth, (r.y + Math.min(20, r.height / 2)) / innerHeight]; })()`), sel);
    if (!f || f[1] > 1) { log('zap', n, 'not on screen', f); continue; }
    const st = await zap({ do: 'aim', a: f[0], b: f[1] }); const got = await zap({ do: 'take' }); log('zap', n, st && st.like, got && got.lines, got && got.count); await sleep(400);
  }
  await pic('x-zapped');
} catch (e) { log('ERR', e.stack.slice(0, 600)); }
await t.close(); process.exit(0);
