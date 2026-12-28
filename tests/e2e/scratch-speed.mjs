// Scratch (not for main): 0.57's video speed and clean links, on YouTube itself.
import { launch, sleep, startSite, xinput } from './lib.mjs';
const log = (...a) => console.log('YT', ...a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))));
const t = await launch({ profile: 'yts', width: 1440, height: 900, args: ['about:blank', '--mute-audio'], settings: { onboarding: { done: true }, appearance: { theme: 'mocha' } } });
const VIDEO = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const x = xinput();
const web = (code) => t.main(({ webContents }, code) => { const tb = global.__bifrost.registry.lastFocused().tabs.find((x) => x.active), w = tb && webContents.fromId(tb.wcId); return w ? w.executeJavaScript(code, true) : 'none'; }, code).catch((e) => 'ERR ' + e.message.slice(0, 160));
const at = () => t.ui(() => { const s = window.__wbTest.state, w = s.workspaces.find((x) => x.id === s.activeWorkspaceId), r = s.tabs.find((x) => x.id === w.activeTabId).wv.getBoundingClientRect(); return [r.x, r.y]; });
const key = async (k, type = 'press', modifiers = []) => { for (const m of modifiers) await x.keyDown(m); if (type === 'down') await x.keyDown(k); else if (type === 'up') await x.keyUp(k); else await x.key(k); for (const m of modifiers) await x.keyUp(m); };
const mouse = async (type, px, py) => { const o = await at(); await x.move(o[0] + px, o[1] + py); if (type === 'mouseDown') await x.down(); if (type === 'mouseUp') await x.up(); };
const V = '(document.querySelector("#shorts-player video")||document.querySelector("#movie_player video"))';
const until = async (fn, ms) => { const end = Date.now() + ms; let v; while (Date.now() < end) { v = await fn(); if (v && !String(v).startsWith('ERR')) return v; await sleep(150); } return null; };
const playing = () => until(() => web(`(() => { const v = ${V}; return !!v && !v.paused && v.currentTime > 0.5; })()`).then((x) => x === true), 30000);
const both = () => web(`(() => { const v = ${V}, p = document.getElementById('movie_player'); return { video: v && v.playbackRate, youtube: p && p.getPlaybackRate && p.getPlaybackRate(), pitch: v && v.preservesPitch, at: v && Math.round(v.currentTime * 10) / 10 }; })()`);
const button = () => t.ui(() => { const b = document.querySelector('.addr-btn.speedb'); return b.hidden ? 'hidden' : 'shown ' + b.textContent; });
const kept = () => t.main(() => global.__bifrost.db.allSiteSettings());
const open = (url) => t.main((_, url) => global.__bifrost.registry.lastFocused().send('open-url', { url }), url);
const set = (r) => t.ui(async (r) => { const S = await import('./js/speed.js'), s = window.__wbTest.state, w = s.workspaces.find((x) => x.id === s.activeWorkspaceId); return S.set(s.tabs.find((x) => x.id === w.activeTabId), r); }, r);
try {
  await sleep(3500);
  await open(VIDEO); log('plays', !!(await playing()), await web('document.title'), await button());
  await web('window.__r=[];' + V + '.addEventListener("ratechange",e=>__r.push([Math.round(performance.now()),e.target.playbackRate]))');
  log('to begin with', await both()); await t.main(({ webContents }) => { webContents.fromId(global.__bifrost.registry.lastFocused().tabs.find((x) => x.active).wcId).focus(); });
  { const p = await web('(()=>{const r=document.querySelector("#title h1, h1.ytd-watch-metadata").getBoundingClientRect();return[r.right+20,r.y+8]})()'); await mouse('mouseDown', ...p); await mouse('mouseUp', ...p); await sleep(300); }
  for (let i = 0; i < 5; i++) { await key('d'); await sleep(120); } await sleep(500); log('D five times', await both(), await button(), await kept(), 'changes', await web('__r.splice(0)'));
  await web('document.querySelector(".ytp-settings-button").click()'); await sleep(600); log('its menu says', await web('[...document.querySelectorAll(".ytp-menuitem")].map(e=>e.innerText.replace(/\\n/g," ")).filter(x=>/speed|1\\./i.test(x))')); await web('document.querySelector(".ytp-settings-button").click()');
  await key('period', 'press', ['Shift_L']); await sleep(700); log('YouTube’s own Shift+>', await both(), await button(), await kept());
  await set(3); await sleep(900); const a = await both(); await sleep(3000); const b = await both(); log('3×', a, 'went', Math.round((b.at - a.at) / 3 * 100) / 100, 'a second', b, await button(), 'changes', await web('__r.splice(0)'));
  await set(1.25); await sleep(500); await key('g', 'down'); await sleep(500); log('G held', await both()); await key('g', 'up'); await sleep(400); log('let go', await both());
  const r = await web(`(()=>{const r=${V}.getBoundingClientRect();return[Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)]})()`);
  await mouse('mouseMove', ...r); await mouse('mouseDown', ...r); await sleep(1400); const h = await both(); await mouse('mouseUp', ...r); await sleep(1000); log('held with the mouse', h, 'after', await both(), 'paused', await web(V + '.paused'), await kept());
  if (await web(V + '.paused')) await web(V + '.play()');
  // The next video.
  const next = await web('(()=>{const a=[...document.querySelectorAll("#related a[href^=\\"/watch\\"]")].find(a=>a.offsetWidth>100&&!/list=/.test(a.href));if(a)a.click();return a?a.href:""})()'); await sleep(2500); log('next one', next, !!(await playing()), await both(), 'changes', await web('window.__r?__r.splice(0):0'), await button());
  await key('s'); await sleep(700); log('S', await both(), await button(), await kept());
  await key('x'); await sleep(500); log('X', await both());
  // Share → Copy.
  await web('[...document.querySelectorAll("button")].find(b=>/^Share$/i.test(b.innerText.trim())||/^share$/i.test(b.getAttribute("aria-label")||""))?.click()'); await sleep(2500);
  log('the link it gives', await web('document.querySelector("#share-url")?.value||""'));
  const c = await web('(()=>{const b=[...document.querySelectorAll("#copy-button button, yt-copy-link-renderer button, button")].find(b=>/^copy$/i.test(b.innerText.trim())||/^copy$/i.test(b.getAttribute("aria-label")||""));if(!b)return null;const r=b.getBoundingClientRect();return[Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)]})()');
  if (Array.isArray(c)) { await mouse('mouseDown', ...c); await mouse('mouseUp', ...c); await sleep(900); log('copied', await t.main(async ({ clipboard }) => String(await clipboard.readText()))); } else log('no Copy button', c);
  // Shorts.
  await open('https://www.youtube.com/shorts'); await sleep(7000); { const o = await at(); await x.move(o[0] + 40, o[1] + 400); await x.down(); await x.up(); } log('shorts', await web('location.pathname'), await playing(), await both(), await button()); await key('d'); await key('d'); await sleep(600); log('D twice', await web(V + '.playbackRate'), await button()); await key('Down'); await sleep(3500); log('the next one', await web(V + '.playbackRate')); await key('s'); await sleep(400);
  // Live.
  await open('https://www.youtube.com/@LofiGirl/live'); log('live plays', !!(await playing()), await web('document.title')); await sleep(3000);
  const L = `(()=>{const v=${V};return{rate:v.playbackRate,duration:v.duration,behind:Math.round((v.seekable.end(v.seekable.length-1)-v.currentTime)*10)/10,said:!!document.querySelector("#movie_player .ytp-time-display.ytp-live")}})()`;
  log(await web(L)); await set(1.5); await sleep(900); log('1.5× while live', await web(L), await button()); await web(V + '.currentTime-=60'); await sleep(3500); log('a minute behind', await web(L)); await set(1);
  // In another site's page.
  const site = await startSite(undefined, { routes: { '/course.html': (q, s) => { s.writeHead(200, { 'content-type': 'text/html' }); s.end('<!doctype html><title>Course</title><h1>Lecture</h1><iframe width=800 height=450 src="https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&mute=1" allow="autoplay; fullscreen" referrerpolicy="strict-origin-when-cross-origin"></iframe>'); } } });
  await open(site.url + '/course.html'); await sleep(9000); const fr = (code) => t.main(({ webContents }, code) => { const w = webContents.getAllWebContents().filter((w) => w.getType() === 'webview' && /course/.test(w.getURL())).pop(); return w.mainFrame.frames[0].executeJavaScript(code); }, code).catch((e) => 'ERR ' + e.message.slice(0, 100));
  log('embedded', await fr(`(()=>{const v=document.querySelector("video");return v?{paused:v.paused,at:v.currentTime,rate:v.playbackRate}:document.body.innerText.slice(0,120)})()`), await button()); await key('d'); await key('d'); await sleep(700); log('D from the page around it', await fr('document.querySelector("video")?.playbackRate'), await button(), await kept());
  const s0 = Date.now(), shot = await t.main(async ({ webContents }) => { const w = webContents.getAllWebContents().filter((w) => w.getType() === 'webview' && /youtube\.com\/watch/.test(w.getURL())).pop(); const r = await global.__require('./guests').guestAction(w.id, 'shotTake', { full: true }); return [r.width, r.height, r.short, r.data ? r.data.length : 0]; }).catch((e) => 'ERR ' + e.message.slice(0, 200)); log('whole page picture', shot, Date.now() - s0, 'ms');
  site.stop();
} catch (e) { log('ERR', e.stack.slice(0, 600)); }
await t.close(); process.exit(0);
