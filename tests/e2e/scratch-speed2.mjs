// Scratch (not for main): video speed on something live, in Shorts, in a player in another site's page, and a picture of a whole page; each as a new visitor.
import { launch, sleep, startSite, xinput } from './lib.mjs';
const log = (...a) => console.log('YT', ...a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))));
const x = xinput();
let t;
const web = (code, frame) => t.main(({ webContents }, [code, frame]) => { const tb = global.__bifrost.registry.lastFocused().tabs.find((x) => x.active), w = tb && webContents.fromId(tb.wcId); if (!w) return 'none'; return frame ? w.mainFrame.frames[0].executeJavaScript(code, true) : w.executeJavaScript(code, true); }, [code, frame]).catch((e) => 'ERR ' + e.message.slice(0, 160));
const at = () => t.ui(() => { const s = window.__wbTest.state, w = s.workspaces.find((x) => x.id === s.activeWorkspaceId), r = s.tabs.find((x) => x.id === w.activeTabId).wv.getBoundingClientRect(); return [r.x, r.y]; });
const click = async (px, py) => { const o = await at(); await x.click(o[0] + px, o[1] + py); };
const until = async (fn, ms) => { const end = Date.now() + ms; let v; while (Date.now() < end) { v = await fn(); if (v && !String(v).startsWith('ERR')) return v; await sleep(150); } return null; };
const button = () => t.ui(() => { const b = document.querySelector('.addr-btn.speedb'); return b.hidden ? 'hidden' : 'shown ' + b.textContent; });
const set = (r) => t.ui(async (r) => { const S = await import('./js/speed.js'), s = window.__wbTest.state, w = s.workspaces.find((x) => x.id === s.activeWorkspaceId); return S.set(s.tabs.find((x) => x.id === w.activeTabId), r).then(() => 1); }, r);
const start = async (name, url) => { t = await launch({ profile: name, width: 1440, height: 900, args: ['about:blank', '--mute-audio'], settings: { onboarding: { done: true } } }); await sleep(3500); await t.main((_, url) => global.__bifrost.registry.lastFocused().send('open-url', { url }), url); };
const step = async (name, url, fn) => { try { await start(name, url); await fn(); } catch (e) { log(name, 'ERR', e.message.slice(0, 200)); } await t.close().catch(() => {}); };
const S = '(document.querySelector("#shorts-player video")||document.querySelector("ytd-shorts video")||document.querySelector("video"))', V = 'document.querySelector("#movie_player video")';
await step('live', 'https://www.youtube.com/@LofiGirl/live', async () => {
  const L = `(()=>{const v=${V};const p=document.querySelector("#movie_player");return{rate:v.playbackRate,youtube:p.getPlaybackRate(),duration:Math.round(v.duration),behind:Math.round((v.seekable.end(v.seekable.length-1)-v.currentTime)*10)/10,said:!!document.querySelector("#movie_player .ytp-time-display.ytp-live"),at:Math.round(v.currentTime)}})()`;
  log('live plays', !!(await until(() => web(`(()=>{const v=${V};return !!v&&!v.paused&&v.readyState>2})()`).then((r) => r === true), 30000)), await web('document.title')); await sleep(3000);
  log(await web(L)); await set(1.5); await sleep(900); log('1.5× while live', await web(L), await button()); await web(V + '.currentTime-=60'); await sleep(3500); log('a minute behind', await web(L)); await sleep(20000); log('20 s later', await web(L));
});
await step('shorts', 'https://www.youtube.com/shorts/', async () => {
  await until(() => web(`(()=>{const v=${S};return !!v&&v.currentTime>0.5})()`).then((r) => r === true), 30000); log('shorts', await web('location.pathname'), await web(`(()=>{const v=${S};return{paused:v.paused,at:v.currentTime,loop:v.loop,muted:v.muted,auto:v.autoplay,box:v.getBoundingClientRect().width}})()`), await button());
  await click(60, 500); await x.key('d'); await x.key('d'); await sleep(600); log('D twice', await web(S + '.playbackRate'), await button()); await x.key('Down'); await sleep(4000); log('the next one', await web('location.pathname'), await web(S + '.playbackRate'), await web(`[...document.querySelectorAll("video")].map(v=>[v.playbackRate,v.paused])`));
});
const site = await startSite(undefined, { routes: { '/course.html': (q, s) => { s.writeHead(200, { 'content-type': 'text/html' }); s.end('<!doctype html><title>Course</title><h1 id=h>Lecture</h1><iframe width=800 height=450 src="https://www.youtube.com/embed/dQw4w9WgXcQ?mute=1" allow="autoplay; fullscreen" referrerpolicy="strict-origin-when-cross-origin"></iframe>'); } } });
await step('course', site.url + '/course.html', async () => {
  await sleep(6000); await click(400, 330); await sleep(6000);
  const F = `(()=>{const v=document.querySelector("video");return v?{paused:v.paused,at:Math.round(v.currentTime),rate:v.playbackRate}:document.body.innerText.slice(0,120)})()`;
  log('embedded', await web(F, true), await button()); await click(500, 60); await x.key('d'); await x.key('d'); await sleep(700); log('D from the page around it', await web(F, true), await button()); await click(400, 330); await sleep(300); await click(400, 330); await sleep(300); await x.key('d'); await sleep(500); log('D in it', await web(F, true), await button());
});
await step('page', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', async () => {
  await sleep(9000); const t0 = Date.now();
  log('whole page', await t.main(async ({ webContents }) => { const w = webContents.fromId(global.__bifrost.registry.lastFocused().tabs.find((x) => x.active).wcId); const r = await global.__require('./guests').guestAction(w.id, 'shotTake', { full: true }); return [r.width, r.height, r.short, r.data ? r.data.length : 0]; }), Date.now() - t0, 'ms', 'scroll', await web('scrollY'));
});
x.close(); site.stop(); process.exit(0);
