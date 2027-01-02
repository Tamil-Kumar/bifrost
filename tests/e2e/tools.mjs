// Video speed, pictures of part of a page, your tabs as they were, and links without their tracking: each used as you would,
// with the real pointer and keyboard.
import fs from 'node:fs';
import path from 'node:path';
import { launch, startSite, reporter, assert, sleep, xinput, ROOT, OUT } from './lib.mjs';

const R = reporter('tools');
const page = (title, body, head = '') => (req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(`<!doctype html><title>${title}</title>${head}<body style="font:18px sans-serif;margin:40px;background:#fff;color:#222">${body}`); };
const CLIP = fs.readFileSync(path.join(ROOT, 'tests', 'site', 'media', 'player.webm'));
const clip = (req, res) => {
  const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || ''), from = m ? Number(m[1]) : 0, to = m && m[2] ? Number(m[2]) : CLIP.length - 1;
  res.writeHead(m ? 206 : 200, Object.assign({ 'content-type': 'video/webm', 'accept-ranges': 'bytes', 'content-length': to - from + 1 }, m ? { 'content-range': `bytes ${from}-${to}/${CLIP.length}` } : {}));
  res.end(CLIP.subarray(from, to + 1));
};
const VIDEO = '<video id=v src="/clip.webm" width=640 height=360 controls></video>';
const KEYS = '<script>window.keys=[];addEventListener("keydown",e=>keys.push(e.key));window.rates=[];const v=document.getElementById("v");if(v)v.addEventListener("ratechange",()=>rates.push(v.playbackRate))</script>';
const ROUTES = {
  '/clip.webm': clip,
  '/video.html': page('A video', VIDEO + '<p id=p>Words under it.</p><p><input id=i placeholder="write here"></p>' + KEYS),
  '/other.html': page('Another video', VIDEO + KEYS),
  '/plain.html': page('No video', '<h1>Only words</h1><p id=p>Nothing plays here.</p>' + KEYS),
  // (a site that puts its own speed back each time)
  '/fight.html': page('It says no', VIDEO + '<script>v.addEventListener("ratechange",()=>{window.n=(window.n||0)+1;if(v.playbackRate!==1)v.playbackRate=1})</script>' + KEYS),
  // (one with a speed menu of its own)
  '/menu.html': page('Its own menu', VIDEO + '<p><button id=b onclick="v.playbackRate=1.75">1.75</button> <button id=n onclick="v.src=\'/clip.webm?2\';v.play()">Next</button></p>' + KEYS),
  '/shadow.html': page('In a component', '<x-player id=h></x-player><script>customElements.define("x-player",class extends HTMLElement{connectedCallback(){const r=this.attachShadow({mode:"open"});r.innerHTML=\'<video id=v src="/clip.webm" width=640 height=360></video>\';window.v=r.getElementById("v")}})</script>'),
  '/music.html': page('Music', '<h1 id=h>Music</h1><script>window.a=new Audio("/clip.webm");window.v=a</script>'),
  // Links to copy, and a site's own buttons for it (the new way and the old one).
  '/links.html': page('Links', '<p><a id=l href="https://shop.example/thing?id=7&utm_source=mail&fbclid=IwAR1">A thing</a></p><p><a id=c href="https://shop.example/clean?id=8">A clean one</a></p><p><button id=b onclick="navigator.clipboard.writeText(location.origin+\'/watch?v=1&igsh=AbC&t=42\').then(()=>window.done=1)">Copy link</button> <button id=u onclick="navigator.clipboard.writeText(\'https://shop.example/?id=1&utm_source=mail\')">Copy campaign link</button> <button id=o onclick="f.focus();f.select();document.execCommand(\'copy\')">Copy link</button> <input id=f size=60 ></p><script>f.value=location.origin+"/reel/abc?igsh=MzRl"</script><p><button id=w onclick="navigator.clipboard.writeText(\'See https://a.example/?utm_source=1\')">Copy words</button></p>'),
  // Something to take a picture of: blocks of plain color where they can be found again, words to blur, and more below.
  '/shot.html': page('Picture me', '<style>body{margin:0!important}i{position:absolute;display:block}</style><i style="left:100px;top:100px;width:300px;height:200px;background:#0a0"></i><i style="left:400px;top:100px;width:200px;height:200px;background:#00a"></i><p style="position:absolute;left:120px;top:340px;font:20px monospace">secret: hunter2-hunter2-hunter2</p><i style="left:0;top:2600px;width:100%;height:80px;background:#a00"></i><div style="height:2680px"></div>'),
  // A long one that leaves things out till you're near them: parts that fade in, ones only drawn then, and pictures that load
  // then, by the browser's own way and by a script. 300 each, from the top: gold, sky, gold, sky… then two pictures, green and red.
  '/late.html': page('It comes as you go', `<style>body{margin:0!important}b,i,img{display:block;height:300px}b{background:#fc0;opacity:0;transition:opacity .4s}b.on{opacity:1}i{background:#0cf;content-visibility:auto;contain-intrinsic-size:auto 300px}img{width:300px}</style>${'<b></b><i></i>'.repeat(5)}<img loading=lazy src="/late.svg?c=green"><img data-src="/late.svg?c=red" src="data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=" style="height:300px"><script>const o=new IntersectionObserver(l=>{for(const e of l)if(e.isIntersecting){e.target.classList.add('on');if(e.target.dataset.src)e.target.src=e.target.dataset.src}});document.querySelectorAll('b,img[data-src]').forEach(e=>o.observe(e))</script>`),
  '/late.svg': (req, res, url) => setTimeout(() => { res.writeHead(200, { 'content-type': 'image/svg+xml' }); res.end(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="${url.searchParams.get('c')}"/></svg>`); }, 200),
  // (a part of it scrolls, not the page)
  '/inner.html': page('Inside', `<style>body{margin:0!important}</style><div style="height:100vh;overflow:auto">${'<p style="margin:60px">A line</p>'.repeat(40)}</div>`),
  '/framed.html': page('Framed', '<h1 id=h>Someone’s lecture</h1><iframe id=f src="/other.html" width=760 height=460 allow="autoplay; fullscreen"></iframe>' + KEYS),
};
const site = await startSite(undefined, { routes: ROUTES });
const local = site.url.replace('127.0.0.1', 'localhost');   // (another site)
const t = await launch({ profile: 'tools', env: { BIFROST_TABS_EVERY_MS: '400' }, args: [site.url + '/plain.html'] });
const x = xinput();
const set = (p, v) => t.main((_, [p, v]) => global.__bifrost.settings.set(p, v), [p, v]);
const get = (p) => t.main((_, p) => global.__bifrost.settings.get(p), p);
const open = (url, background = false) => t.main((_, [url, background]) => global.__bifrost.registry.lastFocused().send('open-url', { url, background }), [url, background]);
const until = async (fn, ms, label) => { const end = Date.now() + 3 * ms; let v; while (Date.now() < end) { v = await fn(); if (v) return v; await sleep(60); } throw new Error('timed out waiting for ' + label); };
const cmd = (id, args) => t.ui(([id, args]) => window.__wbTest.command(id, args), [id, args]);
const tabs = () => t.ui(() => window.__wbTest.state.tabs.map((tb) => ({ id: tb.id, url: tb.url, title: tb.title, ws: tb.workspaceId, speed: tb.speed })));
const toasts = () => t.ui(() => [...document.querySelectorAll('.toast')].map((e) => e.textContent).join(' | '));
// Where an element of a page is on the screen.
const at = async (urlPart, id, code = '') => {
  const r = await t.guest(urlPart, code || `(() => { const r = document.getElementById(${JSON.stringify(id)}).getBoundingClientRect(); return { x: r.x + Math.min(30, r.width / 2), y: r.y + r.height / 2 }; })()`);
  const v = await t.ui((u) => { const s = window.__wbTest.state; const tb = [...s.tabs, ...(s.peek ? [s.peek.tab] : [])].filter((x) => x.url.includes(u) && x.wv).pop(); const r = tb.wv.getBoundingClientRect(); return { x: r.x, y: r.y }; }, urlPart);
  return { x: v.x + r.x, y: v.y + r.y };
};
const click = async (p, mods = [], button = 1) => { for (const m of mods) await x.keyDown(m); await sleep(mods.length ? 50 : 0); await x.click(p.x, p.y, button); await sleep(50); for (const m of mods) await x.keyUp(m); };
const run = (part, code) => t.main(({ webContents }, [part, code]) => webContents.getAllWebContents().filter((w) => w.getType() === 'webview' && w.getURL().includes(part)).pop().executeJavaScript(code, true), [part, code]);
const press = async (key, mods = []) => { for (const m of mods) await x.keyDown(m); await x.key(key); for (const m of [...mods].reverse()) await x.keyUp(m); };
const inUi = (sel) => until(() => t.ui((sel) => { const e = document.querySelector(sel); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel), 2500, sel);
const goTo = async (url, ready = 'document.readyState==="complete"') => { await open(url); const part = url.replace(/^https?:\/\/[^/]+/, ''); await until(() => t.guest(part, ready).catch(() => false), 6000, 'the page ' + part); await sleep(250); return part; };
const rate = (part) => t.guest(part, 'Math.round(v.playbackRate*100)/100');
const isRate = (part, want, label) => until(async () => (await rate(part)) === want, 2500, `${label || 'speed'} ${want}`).catch(async (e) => { throw new Error(`${e.message} (it’s ${await rate(part)})`); });
const button = () => t.ui(() => { const b = document.querySelector('.addr-btn.speedb'); return b.hidden ? null : b.textContent; });
const box = () => t.ui(() => { const b = document.querySelector('.sp-pop'); return b ? { on: (b.querySelector('.sp-pick.on') || {}).textContent, num: (b.querySelector('.sp-num') || {}).value, scope: (b.querySelector('.sp-for .on') || {}).textContent, text: b.textContent } : null; });

try {
  await sleep(1500);

  await R.step('video speed: D, A and S change it, it’s said over the video and in the address bar, and kept for the site; not while you type', async () => {
    assert(await button() === null, 'a speed button on a page with nothing to play');
    const p = await goTo(site.url + '/video.html');
    await run(p, 'v.play()'); await until(() => t.guest(p, 'v.currentTime>0.2'), 4000, 'the video');
    await until(async () => await button() === '', 3000, 'the speed button');
    await click(await at(p, 'p'));
    await x.key('d'); await isRate(p, 1.1);
    await t.shot('speed-said');
    await x.key('d'); await x.key('d'); await isRate(p, 1.3);
    await x.key('a'); await isRate(p, 1.2);
    await until(async () => await button() === '1.2×', 3000, 'the speed in the address bar');
    assert((await t.guest(p, 'keys.join()')) === '', 'the page heard the keys: ' + await t.guest(p, 'keys.join()'));
    // Another page of the site plays at it from its start; another site doesn't.
    const q = await goTo(site.url + '/other.html');
    await run(q, 'v.play()'); await isRate(q, 1.2, 'the site’s next video at');
    assert((await t.guest(q, '[...new Set(rates)].join()')) === '1.2', 'speeds on the way: ' + await t.guest(q, 'rates.join()'));
    await goTo(local + '/video.html'); await run('localhost', 'v.play()'); await sleep(500);
    assert(await rate('localhost') === 1, 'another site’s at ' + await rate('localhost'));
    await cmd('closeTab'); await sleep(200); await cmd('closeTab'); await sleep(300);
    // Typing is typing, and S is normal speed (which keeps nothing).
    await click(await at(p, 'i')); await x.key('d'); await x.key('s'); await sleep(250);
    assert(await t.guest(p, 'i.value') === 'ds' && await rate(p) === 1.2, 'typing: ' + await t.guest(p, 'i.value') + ', ' + await rate(p));
    await click(await at(p, 'p')); await x.key('s'); await isRate(p, 1);
    await until(async () => await button() === '', 2000, 'nothing said at normal speed');
    await until(async () => !(await t.main(() => global.__bifrost.db.siteSettings('127.0.0.1').speed)), 1500, 'normal speed to keep nothing');
    await cmd('closeTab'); await sleep(300);
  });

  await R.step('video speed: the box (its speeds, small steps, a typed one), and what it’s kept for: this site, this tab or every site; still there after a restart', async () => {
    const p = await goTo(site.url + '/video.html');
    await run(p, 'v.play()'); await until(async () => await button() === '', 3000, 'the speed button');
    await click(await inUi('.addr-btn.speedb')); await until(box, 3000, 'the box'); await sleep(350);
    await t.shot('speed-box');
    let b = await box();
    assert(b.on === '1' && b.num === '1' && b.scope === 'This site' && /127\.0\.0\.1/.test(b.text) && /slower/.test(b.text), 'the box: ' + JSON.stringify(b));
    await click(await inUi('.sp-pick[data-v="1.5"]')); await isRate(p, 1.5);
    await click(await inUi('.sp-step:last-child')); await isRate(p, 1.6);
    await click(await inUi('.sp-step:nth-child(2)')); await isRate(p, 1.59);
    await click(await inUi('.sp-num')); await press('a', ['Control_L']); await x.key('1'); await x.key('period'); await x.key('3'); await x.key('Return'); await isRate(p, 1.3);
    b = await box(); assert(!b.on && b.num === '1.3', 'after typing: ' + JSON.stringify(b));
    // Only this tab: the site’s other pages keep the site’s.
    await click(await inUi('.sp-for [data-k="tab"]')); await sleep(250);
    await click(await inUi('.sp-pick[data-v="2"]')); await isRate(p, 2);
    assert((await box()).scope === 'This tab', 'kept for: ' + (await box()).scope);
    await x.key('Escape'); await until(async () => !(await box()), 2000, 'Esc to close it');
    const q = await goTo(site.url + '/other.html'); await run(q, 'v.play()'); await isRate(q, 1.3, 'another tab of the site at');
    // For every site: here, and where nothing else is kept.
    await cmd('speed'); await until(box, 3000, 'the box, from its command'); await sleep(200);
    await click(await inUi('.sp-for [data-k="all"]')); await sleep(300);
    await click(await inUi('.sp-pick[data-v="1.75"]')); await isRate(q, 1.75);
    await x.key('Escape');
    assert(await get('media.speed.rate') === 1.75 && !(await t.main(() => global.__bifrost.db.siteSettings('127.0.0.1').speed)), 'kept: ' + await get('media.speed.rate'));
    await goTo(local + '/video.html'); await run('localhost', 'v.play()'); await isRate('localhost', 1.75, 'another site at');
    const own = await t.guest('//127.0.0.1:' + new URL(site.url).port + '/video.html', 'v.playbackRate');
    assert(own === 2, `the tab with its own speed is at ${own}: ` + JSON.stringify(await tabs()));
    // (and back to one for each site)
    await click(await inUi('.addr-btn.speedb')); await until(box, 3000, 'the box'); await sleep(200);
    await click(await inUi('.sp-for [data-k="site"]')); await sleep(200); await click(await inUi('.sp-pick[data-v="1.25"]')); await isRate('localhost', 1.25);
    await x.key('Escape'); await set('media.speed.rate', 1); await sleep(200);
    await isRate(q, 1, 'the site with nothing kept, back at');
    assert(await t.main(() => global.__bifrost.db.siteSettings('localhost').speed) === 1.25, 'the other site’s speed');
    assert((await tabs()).some((tb) => tb.url.includes('/video.html') && tb.speed === 2), 'the tab’s own isn’t in the session');
    for (let i = 0; i < 3; i++) { await cmd('closeTab'); await sleep(200); }
    await t.main(() => global.__bifrost.db.clearSiteSettings('localhost'));
  });

  await R.step('video speed: G held is three times as fast; Z and X go back and on, W and Shift+W a mark, R repeats from it, Shift+Z and Shift+X a frame, Shift+F full screen', async () => {
    const p = await goTo(site.url + '/video.html');
    await run(p, 'v.play()'); await until(() => t.guest(p, 'v.currentTime>0.3'), 4000, 'the video');
    await click(await at(p, 'p')); await x.key('d'); await isRate(p, 1.1);
    await x.keyDown('g'); await isRate(p, 3.3, 'while G is held'); await sleep(300);
    assert(await button() === '1.1×', 'the button while it’s held: ' + await button());
    await x.keyUp('g'); await isRate(p, 1.1, 'let go');
    await x.key('s'); await isRate(p, 1);
    await run(p, 'v.pause();v.currentTime=10'); await sleep(200);
    const now = () => t.guest(p, 'Math.round(v.currentTime*1000)/1000');
    await x.key('x'); await x.key('x'); await sleep(200); assert(Math.abs(await now() - 20) < 0.1, 'on to ' + await now());
    await x.key('z'); await sleep(200); assert(Math.abs(await now() - 15) < 0.1, 'back to ' + await now());
    const f = await now(); await press('x', ['Shift_L']); await sleep(200);
    assert(await now() > f && await now() - f < 0.09, 'a frame on: ' + (await now() - f));
    await press('z', ['Shift_L']); await sleep(200); assert(Math.abs(await now() - f) < 0.02, 'a frame back: ' + (await now() - f));
    await press('w', ['Shift_L']); await run(p, 'v.currentTime=30'); await sleep(150); await x.key('w'); await sleep(200);
    assert(Math.abs(await now() - 15) < 0.1, 'back at the mark: ' + await now());
    await run(p, 'v.currentTime=16'); await sleep(150); await x.key('r'); await sleep(200);
    assert(Math.abs(await now() - 15) < 0.1, 'repeating starts at ' + await now());
    await run(p, 'window.most=0;v.addEventListener("timeupdate",()=>{most=Math.max(most,v.currentTime)});window.turns=0;v.addEventListener("seeked",()=>turns++);v.play()');
    await until(() => t.guest(p, 'turns>=3'), 6000, 'it going round');
    assert(await t.guest(p, 'most') < 16.15, 'it went on to ' + await t.guest(p, 'most'));
    await t.shot('speed-loop');
    await x.key('r'); await until(() => t.guest(p, 'v.currentTime>16.6'), 4000, 'it going on');
    await press('f', ['Shift_L']); await until(() => t.guest(p, 'document.fullscreenElement===v'), 3000, 'full screen'); await sleep(700);
    await x.key('d'); await isRate(p, 1.1, 'in full screen'); await t.shot('speed-full');
    await press('f', ['Shift_L']); await until(() => t.guest(p, '!document.fullscreenElement'), 3000, 'out of full screen'); await sleep(500);
    await x.key('s'); await isRate(p, 1);
    await cmd('closeTab'); await sleep(300);
  });

  await R.step('video speed: on a site that puts its own back, in a web component, where nothing’s in the page, and in a frame; one picked in the site’s own menu is yours', async () => {
    let p = await goTo(site.url + '/fight.html');
    await run(p, 'v.play()'); await until(() => t.guest(p, 'v.currentTime>0.2'), 4000, 'the video');
    await click(await at(p, 'h', 'new Object({x:900,y:20})')); await x.key('d'); await x.key('d'); await sleep(800);
    // (the page is told its own; what plays goes at yours)
    const went = await t.guest(p, 'new Promise(r=>{const a=v.currentTime,b=performance.now();setTimeout(()=>r((v.currentTime-a)/((performance.now()-b)/1000)),1500)})');
    assert(went > 1.12 && went < 1.3 && await t.guest(p, 'v.playbackRate') === 1, `it plays at ${went}, and says ${await t.guest(p, 'v.playbackRate')}`);
    const n = await t.guest(p, 'n'); await sleep(700); assert(await t.guest(p, 'n') - n < 3, 'it goes on arguing: ' + (await t.guest(p, 'n') - n));
    assert(await button() === '1.2×', 'the button: ' + await button());
    await cmd('closeTab'); await sleep(200);
    p = await goTo(site.url + '/shadow.html'); await run(p, 'v.play()'); await isRate(p, 1.2, 'in a web component');
    await click(await at(p, 'h', 'new Object({x:900,y:20})')); await x.key('d'); await isRate(p, 1.3); await cmd('closeTab'); await sleep(200);
    p = await goTo(site.url + '/music.html'); await run(p, 'v.play()'); await isRate(p, 1.3, 'music that isn’t in the page');
    // (the keys are for videos: a page with only sound keeps them)
    await click(await at(p, 'h')); await x.key('d'); await sleep(300); assert(await rate(p) === 1.3, 'D on a page with only sound: ' + await rate(p));
    await until(async () => await button() === '1.3×', 2000, 'the button for sound'); await cmd('closeTab'); await sleep(200);
    p = await goTo(site.url + '/framed.html');
    await run(p, 'f.contentWindow.v.play()'); await until(() => t.guest(p, 'f.contentWindow.v.playbackRate===1.3'), 4000, 'the video in the frame');
    await until(async () => await button() === '1.3×', 2000, 'the button for the frame');
    await click(await at(p, 'h')); await x.key('d'); await until(() => t.guest(p, 'Math.abs(f.contentWindow.v.playbackRate-1.4)<.001'), 3000, 'D in the page around it');
    assert((await t.guest(p, 'keys.join()')) === '', 'the page heard it');
    await x.keyDown('g'); await until(() => t.guest(p, 'f.contentWindow.v.playbackRate>4'), 3000, 'G held'); await x.keyUp('g'); await until(() => t.guest(p, 'Math.abs(f.contentWindow.v.playbackRate-1.4)<.001'), 3000, 'G let go');
    await cmd('closeTab'); await sleep(200);
    p = await goTo(site.url + '/menu.html'); await run(p, 'v.play()'); await isRate(p, 1.4); await sleep(2100);
    await click(await at(p, 'b')); await sleep(300); assert(await rate(p) === 1.75, 'its menu: ' + await rate(p));
    await until(async () => await t.main(() => global.__bifrost.db.siteSettings('127.0.0.1').speed) === 1.75, 2000, 'its menu’s speed kept');
    await run(p, 'v.playbackRate=1'); await isRate(p, 1.75, 'the page by itself');
    await click(await at(p, 'n')); await sleep(600); await isRate(p, 1.75, 'the next one');
    await t.main(() => global.__bifrost.db.clearSiteSettings('127.0.0.1')); await isRate(p, 1, 'once the site’s settings are cleared');
    await cmd('closeTab'); await sleep(300);
  });

  await R.step('video speed: an extension that sets speeds itself has them to itself; the box offers Bifrost’s instead', async () => {
    const id = await t.main(async (_, dir) => { const e = await global.__bifrost.extensions.loadUnpacked(dir); const sp = global.__require('./speed'); sp.OTHERS.push([e.id, 'Sets speeds']); sp.extensionsChanged(); return e.id; }, path.join(ROOT, 'tests', 'fixtures', 'ext-speed'));
    const p = await goTo(site.url + '/video.html');
    await run(p, 'v.play()'); await until(() => t.guest(p, 'v.currentTime>0.2'), 4000, 'the video');
    await click(await at(p, 'p')); await x.key('d'); await isRate(p, 1.1, 'the extension’s'); await sleep(1300);
    assert(await rate(p) === 1.1 && await t.guest(p, 'document.documentElement.dataset.ext') === '1.1', 'both took the key: ' + await rate(p));
    await until(async () => await button() === '1.1×', 2000, 'its speed on the button');
    await click(await inUi('.addr-btn.speedb')); await until(box, 3000, 'the box'); await sleep(300); await t.shot('speed-other');
    assert(/Sets speeds is on/.test((await box()).text), 'the box: ' + (await box()).text);
    await click(await inUi('.sp-pop .btn.primary')); await until(async () => /Sets speeds is off/.test(await toasts()), 4000, 'it said');
    await t.ui(() => [...document.querySelectorAll('.toast button')].find((b) => b.textContent === 'Reload this one').click()); await sleep(900);
    await until(() => t.guest(p, 'document.readyState==="complete"&&!!window.v'), 4000, 'the page again');
    await run(p, 'v.play()'); await until(() => t.guest(p, 'v.currentTime>0.2'), 4000, 'the video');
    await click(await at(p, 'p')); await x.key('d'); await x.key('d'); await isRate(p, 1.2, 'Bifrost’s'); await sleep(1200); await isRate(p, 1.2);
    await t.main((_, id) => global.__bifrost.extensions.remove(id), id);
    await x.key('s'); await isRate(p, 1); await cmd('closeTab'); await sleep(300);
  });

  await R.step('video speed: from the player for another tab and a right-click; not on a site it’s left out for, not with Vim keys; a private window’s own are gone with it; reset with the site in Settings', async () => {
    const p = await goTo(site.url + '/video.html');
    await run(p, 'v.play()'); await until(async () => await button() === '', 3000, 'the button');
    await goTo(site.url + '/plain.html?2');
    await until(() => t.ui(() => { const c = document.querySelector('.media-card'); return c && c.isConnected && c.textContent.includes('A video'); }), 4000, 'the player'); await sleep(400);
    await click(await inUi('.m-speed')); await until(box, 3000, 'the box from the player'); await sleep(300); await t.shot('speed-player');
    await click(await inUi('.sp-pick[data-v="1.5"]')); await isRate(p, 1.5); await x.key('Escape'); await sleep(200);
    await until(() => t.ui(() => document.querySelector('.m-speed').textContent === '1.5×'), 2000, 'the speed in the player');
    await cmd('closeTab'); await sleep(300);
    await run(p, 'document.exitPictureInPicture&&document.pictureInPictureElement?document.exitPictureInPicture():0').catch(() => {}); await sleep(300);
    await click(await at(p, 'v', '(()=>{const r=v.getBoundingClientRect();return{x:r.x+300,y:r.y+150}})()'), [], 3);
    await until(() => t.ui(() => [...document.querySelectorAll('.menu-item')].some((e) => /^Speed/.test(e.textContent))), 3000, 'Speed in the menu');
    await t.ui(() => [...document.querySelectorAll('.menu-item')].find((e) => /^Speed/.test(e.textContent)).click());
    await until(() => t.ui(() => [...document.querySelectorAll('.menu-item')].some((e) => /^0\.75×/.test(e.textContent))), 3000, 'its speeds'); await sleep(250); await t.shot('speed-menu');
    await t.ui(() => [...document.querySelectorAll('.menu-item')].find((e) => /^0\.75×/.test(e.textContent)).click()); await isRate(p, 0.75);
    // Keys that aren't its to take.
    const words = await at(p, 'p');
    await set('media.speed.skipSites', ['127.0.0.1']); await sleep(200); await click(words); await x.key('d'); await sleep(250);
    assert(await rate(p) === 0.75 && await t.guest(p, 'keys.join()') === 'd', 'a site left out: ' + await rate(p));
    await set('media.speed.skipSites', []); await set('keyboard.vim.enabled', true); await sleep(300); await x.key('d'); await sleep(300);
    assert(await rate(p) === 0.75, 'D is Vim’s with Vim keys on: ' + await rate(p));
    await set('keyboard.vim.enabled', false); await sleep(200); await x.key('d'); await isRate(p, 0.85);
    // Off altogether, the video is the site's again.
    await set('media.speed.enabled', false); await isRate(p, 1, 'off'); assert(await button() === null, 'the button with it off'); await set('media.speed.enabled', true); await isRate(p, 0.85);
    // In the side panel, a site's video has the same keys, and what they do is kept for the site.
    await cmd('closeTab'); await sleep(200);
    await t.main((_, url) => global.__bifrost.settings.set('panels.web', [{ id: 'vid', url, title: 'Video' }]), site.url + '/other.html'); await sleep(300);
    await t.ui(async () => { const P = await import('./js/panels.js'); P.open('web:vid', { focus: true }); }); await until(() => t.guest('/other.html', 'document.readyState==="complete"').catch(() => false), 6000, 'the side panel’s page'); await sleep(600);
    await run('/other.html', 'v.muted=true;v.width=300;v.height=170;v.play()'); await isRate('/other.html', 0.85, 'the site’s, in the side panel');
    const inPanel = await t.ui(() => { const r = [...document.querySelectorAll('.panel-webview')].find((e) => e.getClientRects().length).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height - 60 }; });
    await click(inPanel); await x.key('d'); await isRate('/other.html', 0.95, 'D in the side panel'); await until(async () => await t.main(() => global.__bifrost.db.siteSettings('127.0.0.1').speed) === 0.95, 2000, 'it kept'); await x.key('a'); await isRate('/other.html', 0.85, 'A in the side panel'); await until(async () => await t.main(() => global.__bifrost.db.siteSettings('127.0.0.1').speed) === 0.85, 2000, 'that kept');
    await cmd('panelToggle'); await set('panels.web', []); await sleep(300); await goTo(site.url + '/video.html'); await run(p, 'v.play()'); await isRate(p, 0.85);
    // A private window: starts with the site's, and what's changed there stays there.
    await cmd('newPrivateWindow'); await until(() => t.main(() => [...global.__bifrost.registry.windows.values()].some((w) => w.isPrivate && w.uiReady)), 8000, 'a private window'); await sleep(900);
    const kept = await t.main(async (_, url) => {
      const w = [...global.__bifrost.registry.windows.values()].find((w) => w.isPrivate); w.send('open-url', { url, background: false });
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); await sleep(1500);
      const tab = w.tabs.find((x) => x.url === url), g = global.__require('electron').webContents.fromId(tab.wcId);
      await g.executeJavaScript('v.muted=true;v.play()', true); await sleep(500);
      const a = await g.executeJavaScript('v.playbackRate'); global.__require('./speed').set(g, 2, 'site'); await sleep(300);
      return [a, await g.executeJavaScript('v.playbackRate'), global.__bifrost.db.siteSettings('127.0.0.1').speed];
    }, site.url + '/other.html');
    assert(kept.join() === '0.85,2,0.85', 'in a private window: ' + kept);
    await set('tabs.confirmCloseWindow', false); await t.main(() => { [...global.__bifrost.registry.windows.values()].find((w) => w.isPrivate).win.close(); }); await sleep(900);
    assert(await rate(p) === 0.85, 'the private window’s reached this one');
    await t.main(() => global.__bifrost.db.clearSiteSettings('127.0.0.1')); await isRate(p, 1, 'reset');
    await cmd('closeTab'); await sleep(300);
  });

  await R.step('clean links: the page’s address, a link and a site’s own Copy link button leave out their tracking; words are copied as they are; and off, everything is', async () => {
    const clip = () => t.main(async ({ clipboard }) => String(await clipboard.readText()));
    const empty = () => t.main(({ clipboard }) => clipboard.writeText('-'));
    const copied = async (want, label) => { let got; for (let i = 0; i < 30; i++) { got = await clip(); if (got !== '-') break; await sleep(80); } assert(got === want, `${label}: ${got}`); await empty(); };
    await empty();
    const dirty = site.url + '/links.html?a=1&utm_source=x&gclid=y', p = await goTo(dirty);
    await cmd('copyUrl'); await copied(site.url + '/links.html?a=1', 'the page’s address'); assert(/without its tracking/.test(await toasts()), 'it said: ' + await toasts());
    await press('l', ['Control_L']); await sleep(300); await press('c', ['Control_L']); await copied(site.url + '/links.html?a=1', 'from the address bar');
    await press('Home'); await press('End', ['Shift_L']); await press('Left', ['Shift_L']); await press('c', ['Control_L']); await copied(dirty.slice(0, -1), 'part of it, from the address bar');
    await x.key('Escape'); await x.key('Escape');
    const menu = async (id, label) => {
      await click(await at(p, id), [], 3);
      await until(() => t.ui(() => [...document.querySelectorAll('.menu-item')].some((e) => /^Copy link address/.test(e.textContent))), 3000, 'the menu'); await sleep(150);
      const has = await t.ui((l) => { const b = [...document.querySelectorAll('.menu-item')].find((e) => e.textContent.startsWith(l)); if (b) b.click(); return !!b; }, label);
      if (!has) await x.key('Escape');
      return has;
    };
    assert(await menu('l', 'Copy link address'), 'the menu'); await copied('https://shop.example/thing?id=7', 'a link'); await sleep(250);
    assert(await menu('l', 'Copy whole link address'), 'no way to copy it whole'); await copied('https://shop.example/thing?id=7&utm_source=mail&fbclid=IwAR1', 'a link, whole'); await sleep(250);
    assert(!(await menu('c', 'Copy whole link address')), 'a clean link offered whole as well'); await sleep(250);
    await click(await at(p, 'b')); await copied(site.url + '/watch?v=1&t=42', 'the site’s button'); assert(await t.guest(p, 'window.done') === 1, 'the site didn’t hear it was copied');
    await click(await at(p, 'o')); await copied(site.url + '/reel/abc', 'the site’s button, the old way');
    await click(await at(p, 'u')); await copied('https://shop.example/?id=1&utm_source=mail', 'a button that makes campaign links for another site');
    await click(await at(p, 'w')); await copied('See https://a.example/?utm_source=1', 'words');
    await sleep(500); await click(await at(p, 'f')); await press('a', ['Control_L']); await sleep(450); await press('c', ['Control_L']); await copied(site.url + '/reel/abc?igsh=MzRl', 'what you select and copy yourself');
    await set('privacy.cleanLinks', false); await sleep(200);
    await cmd('copyUrl'); await copied(dirty, 'off'); await click(await at(p, 'b')); await copied(site.url + '/watch?v=1&igsh=AbC&t=42', 'the site’s button, off');
    await set('privacy.cleanLinks', true);
    await cmd('openHistory'); await until(() => t.guest('bifrost://history', '!!document.querySelector(".li")').catch(() => false), 5000, 'History'); await sleep(300);
    await t.guest('bifrost://history', '(()=>{const r=[...document.querySelectorAll(".li")].find(e=>e.querySelector("a").href.includes("utm_source"));r.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,clientX:300,clientY:200}));setTimeout(()=>[...document.querySelectorAll(".menu-item")].find(e=>/^Copy link/.test(e.textContent)).click(),200)})()');
    await copied(site.url + '/links.html?a=1', 'from History');
    await cmd('closeTab'); await sleep(200); await cmd('closeTab'); await sleep(300);
  });

  // (the picture kept last, or what's on the clipboard: its size, and colors in it)
  const picture = (file, pts) => t.main(async ({ nativeImage, clipboard }, [file, pts]) => {
    let img;
    if (file) img = nativeImage.createFromPath(file); else { for (const it of await clipboard.read()) if (it.types.includes('image/png')) img = nativeImage.createFromBuffer(Buffer.from(await (await it.getType('image/png')).arrayBuffer())); }
    if (!img || img.isEmpty()) return null;
    const { width, height } = img.getSize(), b = img.toBitmap();
    return { width, height, px: pts.map(([x, y]) => { const i = (y * width + x) * 4; return [b[i + 2], b[i + 1], b[i]].join(); }) };
  }, [file, pts]);
  const d = await t.main(() => global.__require('./guests').screenshotDir());
  const shots = () => { return fs.existsSync(d) ? fs.readdirSync(d).map((f) => path.join(d, f)).sort((a, b) => fs.statSync(a).mtimeMs - fs.statSync(b).mtimeMs) : []; };
  const drag = async (a, b, mods = []) => { await x.move(a.x, a.y); await sleep(40); for (const m of mods) await x.keyDown(m); await x.down(); for (let i = 1; i <= 8; i++) { await x.move(a.x + (b.x - a.x) * i / 8, a.y + (b.y - a.y) * i / 8); await sleep(12); } await x.up(); for (const m of mods) await x.keyUp(m); await sleep(80); };
  const sel = () => t.ui(() => { const e = document.querySelector('.shot-size'); return e && !e.closest('[hidden]') ? e.textContent : null; });
  const near = (px, want, by = 6) => px.split(',').every((v, i) => Math.abs(v - want[i]) <= by);

  await R.step('screenshots: drag over a part, move and stretch it; an arrow, a box, a pen, words and a blur are in the picture that’s copied and kept', async () => {
    const p = await goTo(site.url + '/shot.html'); await sleep(300);
    const o = await at(p, '', 'new Object({x:0,y:0})'), pt = (px, py) => ({ x: o.x + px, y: o.y + py });
    await t.main(({ clipboard }) => clipboard.writeText('-')); const had = shots().length;
    await press('s', ['Control_L', 'Shift_L']); await until(() => inUi('.shot-tip'), 4000, 'the still'); await sleep(500); await t.shot('shot-pick');
    await drag(pt(150, 150), pt(500, 450)); assert(await sel() === '350 × 300', 'the part: ' + await sel());
    await drag(pt(300, 250), pt(280, 230)); await drag(pt(480, 430), pt(530, 480)); assert(await sel() === '400 × 350', 'moved and stretched: ' + await sel());   // (130,130 to 530,480)
    await sleep(300); await t.shot('shot-part');
    await x.key('1'); await drag(pt(170, 200), pt(300, 200));
    await x.key('2'); await click(await inUi('.shot-color[title="Yellow"]')); await drag(pt(420, 150), pt(510, 230));
    await x.key('3'); await click(await inUi('.shot-color[title="Blue"]')); await drag(pt(160, 260), pt(260, 280));
    await x.key('4'); await click(await inUi('.shot-color[title="White"]')); await x.click(pt(180, 160).x, pt(180, 160).y); await sleep(200); for (const k of 'here') await x.key(k); await x.key('Return');
    await x.key('5'); await drag(pt(140, 345), pt(500, 385)); await sleep(200); await t.shot('shot-marked');
    await until(() => t.ui(() => document.querySelectorAll('.shot-marks > [data-mark]').length === 5), 2000, 'five marks');
    // Undo and redo, and one taken away.
    await press('z', ['Control_L']); await press('z', ['Control_L']); await until(() => t.ui(() => document.querySelectorAll('.shot-marks > [data-mark]').length === 3), 2000, 'undo'); await press('y', ['Control_L']); await press('y', ['Control_L']);
    await until(() => t.ui(() => document.querySelectorAll('.shot-marks > [data-mark]').length === 5), 2000, 'all five again after undo and redo');
    await x.key('Escape'); await x.key('Return');
    await until(async () => /copied and saved/.test(await toasts()), 5000, 'it said');
    const file = shots().pop(); assert(shots().length === had + 1 && /127\.0\.0\.1 \d{4}-\d\d-\d\d /.test(file), 'kept as ' + file);
    // (in the picture: its corner is 130,130 of the page)
    const at2 = (px, py) => [px - 130, py - 130], got = await picture(file, [at2(135, 135), at2(420, 290), at2(500, 330), at2(265, 200), at2(420, 190), at2(525, 330)]);
    assert(got.width === 400 && got.height === 350, 'its size: ' + JSON.stringify(got));
    assert(near(got.px[0], [0, 170, 0]) && near(got.px[1], [0, 0, 170]) && near(got.px[2], [255, 255, 255]), 'the page in it: ' + got.px);
    assert(near(got.px[3], [255, 59, 78]) && near(got.px[4], [255, 194, 26]), 'the marks in it: ' + got.px);
    const clip = await picture('', [at2(135, 135)]); assert(clip && clip.width === 400 && near(clip.px[0], [0, 170, 0]), 'on the clipboard: ' + JSON.stringify(clip));
    // Nothing of the blurred words is left: a row through them has only gentle steps, where the page's had sharp ones.
    const row = (await picture(file, Array.from({ length: 330 }, (_, i) => at2(145 + i, 364)))).px.map((c) => Number(c.split(',')[1]));
    const steps = row.slice(1).map((v, i) => Math.abs(v - row[i]));
    assert(Math.max(...steps) < 30 && Math.min(...row) > 60, `the words can be made out: steps of ${Math.max(...steps)}, down to ${Math.min(...row)}`);
    fs.copyFileSync(file, path.join(OUT, 'shot-result.png'));
    assert(await t.ui(() => !document.querySelector('.shot')), 'it’s still there');
  });

  await R.step('screenshots: Enter takes what’s visible, and all of a long page fits; Copy keeps no file; Esc and a click close it; a macro’s step still asks nothing', async () => {
    const p = '/shot.html', o = await at(p, '', 'new Object({x:0,y:0})'), pt = (px, py) => ({ x: o.x + px, y: o.y + py }), size = await t.guest(p, '[innerWidth,innerHeight]');
    let had = shots().length;
    await t.main(({ clipboard }) => clipboard.writeText('-'));
    await press('s', ['Control_L', 'Shift_L']); await until(() => inUi('.shot-tip'), 4000, 'the still');
    await x.key('Return'); await until(sel, 2000, 'the visible part'); assert(await sel() === size.join(' × '), `the visible part: ${await sel()}, the page ${size}`); await sleep(300); await t.shot('shot-visible');
    await press('c', ['Control_L']); const c = await until(() => picture('', [[250, 200]]), 5000, 'the picture on the clipboard'); assert(c.width === size[0] && c.height === size[1] && near(c.px[0], [0, 170, 0]), 'copied: ' + JSON.stringify(c));
    assert(shots().length === had, 'Copy kept a file');
    // The whole page: it scrolls in the window, and what's marked at its end is there in the picture.
    await cmd('screenshotPage'); await until(sel, 6000, 'the whole page'); await sleep(400);
    const whole = (await sel()).split(' × ').map(Number); assert(whole[1] === 2680, 'its size: ' + whole); await t.shot('shot-whole');
    await x.move(pt(400, 300).x, pt(400, 300).y); await x.wheel('down', 40); await sleep(400); await t.shot('shot-whole-end');
    await x.key('Return'); await until(() => shots().length === had + 1, 5000, 'the file');
    const w = await until(() => picture(shots().pop(), [[300, 2640], [250, 200]]), 4000, 'the file to be written'); assert(w.height === 2680 && near(w.px[0], [170, 0, 0]) && near(w.px[1], [0, 170, 0]), 'the whole page: ' + JSON.stringify(w));
    // Closing it: Esc, twice with a tool in hand; a right-click; the keyboard's the page's again.
    await press('s', ['Control_L', 'Shift_L']); await until(() => inUi('.shot-tip'), 4000, 'the still'); await drag(pt(100, 100), pt(300, 300)); await x.key('1'); await x.key('Escape');
    assert(await sel(), 'Esc with a tool in hand closed it'); await x.key('Escape'); await sleep(150); assert(await t.ui(() => !document.querySelector('.shot')), 'Esc didn’t close it');
    await press('s', ['Control_L', 'Shift_L']); await until(() => inUi('.shot-tip'), 4000, 'the still'); await x.click(pt(300, 300).x, pt(300, 300).y); await sleep(150); assert(await inUi('.shot-tip'), 'a click chose something');
    await x.click(pt(300, 300).x, pt(300, 300).y, 3); await sleep(200); assert(await t.ui(() => !document.querySelector('.shot')), 'a right-click didn’t close it');
    had = shots().length; await cmd('screenshot', { source: 'macro' }); await until(() => shots().length === had + 1, 5000, 'a macro’s'); assert(await t.ui(() => !document.querySelector('.shot')), 'a macro’s asked');
    // It goes with its tab.
    await cmd('screenshot'); await until(() => inUi('.shot-tip'), 4000, 'the still'); await cmd('prevTab'); await sleep(400); assert(await t.ui(() => !document.querySelector('.shot')), 'it stayed on another tab');
    await cmd('nextTab'); await sleep(300); await cmd('closeTab'); await sleep(300);
  });

  await R.step('screenshots: the whole page has in it what the page only loads, draws or fades in as you come near, and is where it was after; given up and taken again; a PDF, or a page where a part scrolls, is said to be only the visible part', async () => {
    const p = await goTo(site.url + '/late.html'), had = shots().length;
    await t.guest(p, 'scrollTo(0, 500)'); await sleep(300);
    await cmd('screenshotPage'); await until(() => t.ui(() => !!document.querySelector('.shot.taking')), 3000, 'it being taken'); await x.key('Escape'); await sleep(100);
    assert(await t.ui(() => !document.querySelector('.shot')), 'Esc didn’t end it');
    await cmd('screenshotPage'); await until(sel, 9000, 'the whole page'); await sleep(200); await x.key('Return'); await until(() => shots().length === had + 1, 5000, 'the file');
    const spots = Array.from({ length: 12 }, (_, i) => [150, 300 * i + 150]), w = await until(() => picture(shots().pop(), spots), 4000, 'the file to be written');
    const want = [...Array(5).fill([[255, 204, 0], [0, 204, 255]]).flat(), [0, 128, 0], [255, 0, 0]], wrong = want.map((c, i) => near(w.px[i], c) ? '' : `${i}: ${w.px[i]}`).filter(Boolean);
    assert(w.height === 3600 && !wrong.length, `${w.height} high; ${wrong.join(' | ')}`);
    const after = await until(async () => { const a = await t.guest(p, '[scrollY, getComputedStyle(document.querySelector("i")).contentVisibility, document.querySelectorAll("[style*=content]").length].join()'); return a === '500,auto,0' && a; }, 3000, 'the page as it was').catch(async () => { throw new Error('the page after: ' + await t.guest(p, '[scrollY, getComputedStyle(document.querySelector("i")).contentVisibility].join()')); });
    assert(after, 'the page after');
    for (const u of ['/inner.html', '/notes.pdf']) {
      await open(site.url + u); await sleep(u.endsWith('pdf') ? 2500 : 800);
      await cmd('screenshotPage'); await until(sel, 9000, 'its picture'); await until(async () => /Only the visible part of this page/.test(await toasts()), 2000, 'it said for ' + u); await x.key('Escape'); await sleep(200);
      await t.ui(() => { for (const b of document.querySelectorAll('.toast [aria-label="Dismiss"], .toast .toast-x')) b.click(); }); await until(async () => !/Only the visible/.test(await toasts()), 8000, 'that to go');
      await cmd('closeTab'); await sleep(200);
    }
    await cmd('closeTab'); await sleep(300);
  });

  await R.step('tabs as they were: kept as they change and before many go, shown by day, and brought back where they were, all or a space, or as a window; with Undo', async () => {
    const H = 'bifrost://history', his = (code) => t.guest(H, code).catch(() => null);
    const names = () => t.ui(() => { const s = window.__wbTest.state; return s.workspaces.map((w) => w.name + ': ' + s.tabs.filter((x) => x.workspaceId === w.id).map((x) => (x.pinned ? '*' : '') + x.url.replace(/^https?:\/\/[^/]+/, '') + (x.groupId ? '@' + (s.groups.find((g) => g.id === x.groupId).title || '') : '')).join(' ')); });
    // Two spaces: one with a pinned tab and a group.
    await t.ui(async (u) => {
      const T = await import('./js/tabs.js'), St = await import('./js/state.js'), s = window.__wbTest.state;
      const w = T.addWorkspace({ name: 'School', icon: 'book', color: 'blue' }, { switchTo: false });
      T.openTab({ url: u + '/video.html?pin', title: 'Pinned', workspaceId: w.id, pinned: true, active: false, lazy: true });
      const a = T.openTab({ url: u + '/plain.html?a', title: 'Essay notes', workspaceId: w.id, active: false, lazy: true }), b = T.openTab({ url: u + '/plain.html?b', title: 'Sources', workspaceId: w.id, active: false, lazy: true });
      St.createGroup([a, b], { title: 'Essay', color: 'green' });
      for (const n of [1, 2, 3]) T.openTab({ url: u + '/plain.html?home' + n, title: 'Home ' + n, active: false, lazy: true });
      St.emit('structure');
    }, site.url);
    const was = await names();
    await until(() => t.main(() => global.__bifrost.tabHistory.list()[0]?.tabs >= 7), 9000, 'it to be noted');
    // (that was yesterday)
    await t.main(() => { const db = global.__bifrost.db.db; db.exec('UPDATE tab_states SET time = time - 86400000'); global.__bifrost.tabHistory.readLast(); });
    // The space goes, and most of the rest.
    await t.ui(async () => { const T = await import('./js/tabs.js'), s = window.__wbTest.state; T.removeWorkspace(s.workspaces.find((w) => w.name === 'School').id); for (const x of s.tabs.filter((x) => /home[12]/.test(x.url))) T.closeTab(x); });
    await sleep(1500);
    await cmd('openTabHistory'); await until(() => his('!!document.querySelector(".then-item")'), 6000, 'the page'); await sleep(500);
    const days = await his('[...document.querySelectorAll(".then-day")].map(e=>e.textContent)'); assert(days.includes('Yesterday'), 'days: ' + days);
    await his('(()=>{let y=false;for(const e of document.querySelector(".then-rail").children){if(e.textContent==="Yesterday")y=true;else if(y&&e.matches(".then-item")){e.click();return}}})()');
    await until(() => his('/^Yesterday/.test(document.querySelector(".then-head h2").textContent)'), 3000, 'yesterday’s'); await sleep(300); await t.shot('tabs-then');
    const seen = await his('document.querySelector(".then").innerText'); assert(/School/.test(seen) && /Essay notes/.test(seen) && /Essay\n/.test(seen) && /Home 1/.test(seen) && /5 that aren’t open|Bring back the 5/.test(seen), 'what it shows: ' + seen);
    // Bring back only the space.
    await his('[...document.querySelectorAll(".then-space")].find(e=>/School/.test(e.textContent)).querySelector("button").click()');
    await until(async () => (await names()).some((n) => n === was.find((x) => x.startsWith('School'))), 4000, 'the space: ' + was.find((x) => x.startsWith('School'))).catch(async (e) => { throw new Error(e.message + ', not ' + JSON.stringify(await names()) + ' ' + await toasts()); });
    assert((await names())[0].includes('home3') && !(await names())[0].includes('home1'), 'more than the space came back: ' + (await names())[0]);
    assert(await t.ui(() => window.__wbTest.state.tabs.filter((x) => /plain\.html\?[ab]$/.test(x.url)).every((x) => x.sleeping)), 'they loaded by themselves');
    await until(async () => /3 tabs are back in School/.test(await toasts()), 3000, 'it said');
    await t.ui(() => [...document.querySelectorAll('.toast button')].find((b) => b.textContent === 'Undo').click()); await sleep(400);
    assert(!(await names()).some((n) => n.startsWith('School')), 'Undo left it: ' + await names());
    // All that's missing.
    await sleep(300); await his('document.querySelector(".then-do .primary").click()'); await until(async () => (await names()).length === 2 && /home1.*home2|home2.*home1/.test((await names())[0]), 4000, 'all of it');
    await until(() => his('/All of them are open/.test(document.querySelector(".then-do").textContent)'), 4000, 'nothing left to bring back');
    // As a window of its own.
    const wins = () => t.main(() => global.__bifrost.registry.list().length); const n = await wins();
    await his('[...document.querySelectorAll(".then-do .btn")].find(e=>/new window/.test(e.textContent)).click()'); await until(async () => (await wins()) === n + 1, 8000, 'a window');
    const other = await until(() => t.main(() => { const l = global.__bifrost.registry.list(), w = l[l.length - 1]; return w.uiReady && w.tabs.length >= 6 ? w.request('session-state', {}) : null; }), 8000, 'its tabs');
    assert(other.workspaces.map((w) => w.name).includes('School') && other.groups[0].title === 'Essay' && other.tabs.filter((x) => x.pinned).length === 1, 'the window: ' + JSON.stringify(other.workspaces));
    await set('tabs.confirmCloseWindow', false); await t.main(() => { const l = global.__bifrost.registry.list(); l[l.length - 1].win.close(); }); await until(async () => (await wins()) === n, 5000, 'it to close');
    // Finding one.
    await his('(()=>{const s=document.querySelector("input[type=search]");s.value="essay notes";s.dispatchEvent(new Event("input"))})()');
    await until(() => his('/1 found/.test(document.querySelector(".then-item").textContent)'), 3000, 'the times it was open'); await t.shot('tabs-found');
    await his('(()=>{const s=document.querySelector("input[type=search]");s.value="nothing like it";s.dispatchEvent(new Event("input"))})()');
    await until(() => his('/No tab you had matches/.test(document.querySelector(".then").textContent)'), 3000, 'nothing found');
  });

  await R.step('tabs as they were: what you delete from history leaves them, clearing history clears them, private windows are never in them, and off, there are none', async () => {
    const count = (like) => t.main((_, like) => global.__bifrost.db.db.prepare('SELECT COUNT(*) AS n FROM tab_pages WHERE url LIKE ?').get(like).n, like), states = () => t.main(() => global.__bifrost.tabHistory.list().length);
    assert(await count('%home1') === 1, 'to begin with');
    await t.main((_, u) => { const db = global.__bifrost.db; db.addVisit({ url: u, title: 'x' }); db.deleteUrl(u); }, site.url + '/plain.html?home1');
    assert(await count('%home1') === 0 && !(await t.main(() => global.__bifrost.tabHistory.list('home1').length)), 'a page deleted from history is still there');
    await cmd('newPrivateWindow'); await until(() => t.main(() => global.__bifrost.registry.list().some((w) => w.isPrivate && w.uiReady)), 8000, 'a private window'); await sleep(700);
    await t.main((_, url) => global.__bifrost.registry.list().find((w) => w.isPrivate).send('open-url', { url }), site.url + '/plain.html?secret'); await sleep(1500);
    assert(await count('%secret') === 0, 'a private window’s'); await t.main(() => { global.__bifrost.registry.list().find((w) => w.isPrivate).win.close(); }); await sleep(600);
    // Thinned out as they get older.
    const kept = await t.main(() => {
      const h = global.__bifrost.tabHistory, db = global.__bifrost.db.db, D = 86400000, now = new Date(2026, 5, 15, 12).getTime(), page = db.prepare('SELECT id FROM tab_pages LIMIT 1').get().id;
      db.exec('DELETE FROM tab_states');
      const add = (time, tabs) => db.prepare('INSERT INTO tab_states (time, sig, tabs, layout) VALUES (?, ?, ?, ?)').run(time, 'x' + time, tabs, JSON.stringify([{ a: 0, s: [['w', 'Home', '', '']], g: [], p: [], t: [[page, 0, 0, -1, -1, 1]] }]));
      for (let i = 0; i < 6; i++) { add(now - i * 600000, 3); add(now - 3 * D - i * 600000 + 300000, i === 3 ? 9 : 3); add(now - 30 * D - i * 600000, 3); add(now - 100 * D - i * 600000, 3); }
      h.prune(now);
      const rows = db.prepare('SELECT time, tabs FROM tab_states').all();
      return [rows.filter((r) => now - r.time < D).length, rows.filter((r) => now - r.time >= D && now - r.time < 8 * D).length, rows.filter((r) => now - r.time >= 8 * D && now - r.time < 60 * D).length, rows.filter((r) => now - r.time > 60 * D).length, rows.some((r) => r.tabs === 9)].join();
    });
    assert(/^6,[23],1,0,true$/.test(kept), 'kept after thinning: ' + kept);
    await t.main(() => global.__require('./clear-data').clear({ history: true })); assert(await states() === 0 && await count('%') === 0, 'after clearing history: ' + await states());
    await open(site.url + '/plain.html?after'); await until(async () => await states() > 0, 6000, 'what’s open since');
    await set('privacy.tabHistory.enabled', false); await sleep(200); assert(await states() === 0, 'turned off, there’s still ' + await states());
    await open(site.url + '/plain.html?off'); await sleep(1500); assert(await states() === 0, 'it goes on while it’s off');
    await set('privacy.tabHistory.enabled', true);
  });
} finally {
  x.close();
  const errs = (await t.pageLogs()).filter((l) => /pageerror|Uncaught/i.test(l));
  if (errs.length) console.log('page errors:\n  ' + errs.slice(0, 10).join('\n  '));
  await t.close();
}

// Ended without a moment to put anything away, and starting with a new tab: how it was is there all the same. And a speed
// kept for one tab is still that tab's.
try {
  await R.step('tabs as they were: there after a crash, though Bifrost starts with a new tab; and a tab’s own speed comes back with it', async () => {
    const again = (more = {}) => launch(Object.assign({ profile: 'tools-again' }, more));
    let b = await again({ args: [site.url + '/video.html'] });
    await sleep(1500);
    await b.ui(async (u) => { const T = await import('./js/tabs.js'), Sp = await import('./js/speed.js'); T.openTab({ url: u + '/plain.html?kept', title: 'Kept', active: false, lazy: true }); await Sp.set(window.__wbTest.state.tabs.find((x) => /video/.test(x.url)), 1.5, 'tab'); }, site.url);
    await b.main(() => { global.__bifrost.db.db.exec('DELETE FROM tab_states; DELETE FROM tab_pages'); clearTimeout(global.__bifrost.tabHistory.timer); });   // (as if the ten minutes weren't up)
    await sleep(2600);
    b.app.process().kill('SIGKILL'); await sleep(1200);
    b = await again({ fresh: false }); await sleep(2200);
    await b.guest('/video.html', 'v.play()'); await sleep(500);
    assert(await b.guest('/video.html', 'v.playbackRate') === 1.5, 'the tab’s speed: ' + await b.guest('/video.html', 'v.playbackRate'));
    await b.main(() => { global.__bifrost.db.db.exec('DELETE FROM tab_states; DELETE FROM tab_pages'); clearTimeout(global.__bifrost.tabHistory.timer); global.__bifrost.settings.set('tabs.restoreOnStartup', 'newtab'); global.__bifrost.settings.saveNow(); });
    await sleep(600); b.app.process().kill('SIGKILL'); await sleep(1200);
    b = await again({ fresh: false }); await sleep(2500);
    const got = await b.main(() => { const h = global.__bifrost.tabHistory; return h.list().map((x) => h.read(x.id).windows.flatMap((w) => w.spaces.flatMap((s) => s.tabs.map((t) => t.url.split('/').pop()))).join(' ')); });
    assert(got.some((l) => /video\.html/.test(l) && /plain\.html\?kept/.test(l)), 'kept: ' + JSON.stringify(got));
    assert(await b.ui(() => !window.__wbTest.state.tabs.some((x) => /kept/.test(x.url))), 'it was to start with a new tab');
    await b.close();
  });
} finally { site.stop(); }
process.exit(R.summary() ? 1 : 0);
