// Peek, the media player, picture-in-picture by itself, zapping, macros, searching what pages said and skipping
// sponsors: each used as you would, with the real pointer and keyboard.
import fs from 'node:fs';
import path from 'node:path';
import { launch, startSite, reporter, assert, sleep, xinput, ROOT, MAC } from './lib.mjs';

const R = reporter('extras');
const page = (title, body, head = '') => (req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(`<!doctype html><title>${title}</title>${head}<body style="font:18px sans-serif;margin:40px;background:#fff;color:#222">${body}`); };
const ROUTES = {
  '/peek-links.html': page('Links', '<h1>Links</h1><p><a id=l href="/peek-one.html">The first page</a></p><p style="margin-top:260px"><a id=m href="/peek-two.html">The second page</a></p><p><a id=u href="/peek-unsaved.html">Unsaved</a></p>' + '<p>text</p>'.repeat(40)),
  '/peek-one.html': page('First page', '<h1>The first page</h1><p><a id=next href="/peek-two.html">On to the second</a></p><p><input id=i placeholder="write here"></p><script>window.loads=(+sessionStorage.n||0)+1;sessionStorage.n=window.loads;window.keys=[];addEventListener("keydown",e=>keys.push(e.key))</script>'),
  '/peek-two.html': page('Second page', '<h1>The second page</h1><script>addEventListener("keydown",e=>{if(e.key==="Escape"&&window.eat){e.preventDefault();window.ate=1}})</script>'),
};
// (pages that take their time: one that isn't there yet, and two that are but go on loading)
const later = (ms, first, body) => (req, res) => { if (first) { res.writeHead(200, { 'content-type': 'text/html' }); res.write(first + ' '.repeat(3000)); } setTimeout(() => { try { if (!first) res.writeHead(200, { 'content-type': 'text/html' }); res.end(body); } catch { /* it was closed */ } }, ms); };
const FORM = '<textarea id=t rows=5 cols=50></textarea><script>addEventListener("beforeunload",e=>{if(document.getElementById("t").value){e.preventDefault();e.returnValue="x"}})</script>';
Object.assign(ROUTES, {
  '/peek-more.html': page('More links', '<p><a id=file href="/get.zip">A file</a></p><p><a id=slow href="/slow.html">A slow page</a></p><p><a id=ask href="/peek-ask.html">One that asks</a></p><p><a id=form href="/peek-form.html">A form</a></p><p><a id=video href="/video.html?peek">A video</a></p>'),
  '/get.zip': (req, res) => { res.writeHead(200, { 'content-type': 'application/zip', 'content-disposition': 'attachment; filename="extras.zip"' }); res.end('PK'); },
  '/slow.html': later(7000, '', '<title>Slow</title>'),
  '/drip.html': later(9000, '<title>Drip</title><h1>Drip</h1><div class="ad-strip" style="height:90px;background:#fc0">An ad</div>', 'done'),
  '/drip-form.html': later(9000, '<title>Drip form</title>' + FORM, 'done'),
  '/peek-ask.html': page('Asks', '<h1>Asks</h1><script>setTimeout(()=>navigator.geolocation.getCurrentPosition(()=>{},()=>{}),200)</script>'),
  '/peek-form.html': page('A form', FORM),
});
const site = await startSite(undefined, { routes: ROUTES });
const CLIP = fs.readFileSync(path.join(ROOT, 'tests', 'site', 'media', 'player.webm'));
// (in pieces, as a video site sends it: it can be skipped in)
const clip = (req, res) => {
  const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || ''), from = m ? Number(m[1]) : 0, to = m && m[2] ? Number(m[2]) : CLIP.length - 1;
  res.writeHead(m ? 206 : 200, Object.assign({ 'content-type': 'video/webm', 'accept-ranges': 'bytes', 'content-length': to - from + 1 }, m ? { 'content-range': `bytes ${from}-${to}/${CLIP.length}` } : {}));
  res.end(CLIP.subarray(from, to + 1));
};
const PICTURE = fs.readFileSync(path.join(ROOT, 'tests', 'site', 'icons', 'blue.png'));
// SponsorBlock's server, and a YouTube-like page: a player with a 40-second video, a sponsor from 3 to 9, a reminder at 20.
const asked = [];
Object.assign(ROUTES, {
  match: (req, res, url) => {
    if (!url.pathname.startsWith('/api/skipSegments/')) return false;
    asked.push(url.pathname + url.search);
    const seg = (from, to, category, UUID) => ({ segment: [from, to], category, actionType: 'skip', UUID, videoDuration: 40, votes: 3, locked: 0 });
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify([{ videoID: 'aaaaaaaaaaa', segments: [seg(0, 30, 'sponsor', 'other')] }, { videoID: 'bifrostTest', segments: [seg(3, 9, 'sponsor', 'one'), seg(3.2, 8, 'sponsor', 'same'), seg(20, 23, 'interaction', 'two')] }]));
  },
  '/watch': page('A video - YouTube', '<div id="movie_player" class="html5-video-player" style="position:relative;width:640px"><video id=v src="/clip.webm" width=640 height=360></video><div class="ytp-progress-bar" style="position:relative;height:5px;background:#888"></div></div>'),
  // Pages to read, and find by what they said; one that asks for a password, and one from a site that's left out.
  '/read-bridge.html': page('A short note', '<nav>Menu words zebra</nav><main><h1>Bridges</h1><p>' + 'The rainbow bridge of the old stories burned under the weight of giants. '.repeat(12) + '</p><p style="margin-top:1600px">Its keeper slept <b>less than a bird</b>, and heard the grass grow at night.</p><textarea>secret draft walrus</textarea></main>'),
  '/read-login.html': page('Sign in', '<main><p>' + 'Your platypus balance is private here. '.repeat(20) + '</p><input type=password></main>'),
  '/read-cook.html': page('Dinner', '<main><p>' + 'Simmer the lentils with cumin until the keeper of the kitchen says stop. '.repeat(12) + '</p></main>'),
  // Things to take out: a banner with a name, promos alike, an ad in a frame, one that holds the page, a card among others.
  '/zap.html': page('News', '<div id="wall" class="css-1x9k2f"><div class="modal-box"><h2>Subscribe now</h2><p>Only today</p></div></div><div class="top-banner"><a href="#"><img src="/icons/blue.png" width=700 height=60 alt="Buy this"></a></div><h1>The news</h1><p id=story>A story that stays.</p><div class="promo"><b>One</b></div><p>More story.</p><div class="promo"><b>Two</b></div><div class="promo"><b>Three</b></div><iframe src="/b.html" width=500 height=120></iframe>' + '<p>And more of it.</p>'.repeat(60) + '<script>window.clicks=0;addEventListener("click",()=>clicks++,true)</script>', '<style>#wall{display:none;position:fixed;inset:0;background:rgba(0,0,0,.5);place-items:center}.walled #wall{display:grid}.walled body{overflow:hidden}.modal-box{background:#fff;padding:60px}.promo{background:#fde;padding:24px;margin:14px 0}</style>'),
  '/clip.webm': clip,
  '/video.html': page('The video page', '<video id=v src="/clip.webm" width=640 height=360 controls></video><script>const v=document.getElementById("v");window.pips=0;v.addEventListener("enterpictureinpicture",()=>pips++)</script>'),
  '/framed.html': page('Framed', '<h1>Someone’s blog</h1><iframe id=f src="/video.html" width=760 height=460 allow="picture-in-picture; autoplay"></iframe>'),
  // (a music site: what it plays isn't in its page, and it takes the media keys)
  '/music.html': page('Music', '<h1 id=h>Music</h1><script>const a=new Audio("/clip.webm");let n=1;const meta=()=>navigator.mediaSession.metadata=new MediaMetadata({title:"Song "+n,artist:"The Band",artwork:[{src:"/icons/blue.png",sizes:"128x128"}]});navigator.mediaSession.setActionHandler("nexttrack",()=>{n++;meta();a.currentTime=0;a.play()});navigator.mediaSession.setActionHandler("previoustrack",()=>{n--;meta();a.currentTime=0;a.play()});navigator.mediaSession.setActionHandler("play",()=>a.play());navigator.mediaSession.setActionHandler("pause",()=>a.pause());window.go=()=>{meta();return a.play()}</script>'),
  // (a call: what you hear comes live from somewhere else)
  '/call.html': page('A call', '<audio id=a></audio><script>go=async()=>{const c=new AudioContext(),o=c.createOscillator(),d=c.createMediaStreamDestination();o.connect(d);o.start();a.srcObject=d.stream;await a.play();return 1}</script>'),
  '/own-filters.html': page('Filters', '<style>.x::before{content:"BEFORE"}</style><p class=x>text</p><p class=y>why</p><p class=shared>shared</p>'),
  '/private.html': page('Secret song', '<h1>S</h1><script>const a=new Audio("/clip.webm");navigator.mediaSession.metadata=new MediaMetadata({title:"T",artwork:[{src:"/art-privatething.png",sizes:"128x128"}]});go=()=>a.play().then(()=>1)</script>', '<link rel=icon href="/fav-privatething.png">'),
  '/art-privatething.png': (req, res) => { res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'max-age=86400' }); res.end(PICTURE); },
  '/fav-privatething.png': (req, res) => { res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'max-age=86400' }); res.end(PICTURE); },
  '/silent.html': page('Silent', '<video id=v src="/clip.webm" width=640 height=360 autoplay muted loop></video>'),
});
const t = await launch({ profile: 'extras', env: { BIFROST_READ_MS: '700', BIFROST_SPONSORS: site.url }, args: [site.url + '/peek-links.html'] });
const x = xinput();
const set = (p, v) => t.main((_, [p, v]) => global.__bifrost.settings.set(p, v), [p, v]);
const open = (url, background = false) => t.main((_, [url, background]) => global.__bifrost.registry.lastFocused().send('open-url', { url, background }), [url, background]);
const until = async (fn, ms, label) => { const end = Date.now() + 3 * ms; let v; while (Date.now() < end) { v = await fn(); if (v) return v; await sleep(60); } throw new Error('timed out waiting for ' + label); };
const cmd = (id, args) => t.ui(([id, args]) => window.__wbTest.command(id, args), [id, args]);
const tabs = () => t.ui(() => window.__wbTest.state.tabs.map((tb) => ({ id: tb.id, url: tb.url, title: tb.title, ws: tb.workspaceId, splitId: tb.splitId })));
const active = () => t.ui(() => { const s = window.__wbTest.state; const w = s.workspaces.find((x) => x.id === s.activeWorkspaceId); const tb = w && s.tabs.find((x) => x.id === w.activeTabId); return tb ? tb.url : ''; });
const peek = () => t.ui(() => { const p = window.__wbTest.state.peek; if (!p) return null; const r = p.tab.wv ? p.tab.wv.getBoundingClientRect() : null; return { url: p.tab.url, title: p.tab.title, loading: p.tab.loading, shown: p.shown, r: r && { x: r.x, y: r.y, w: r.width, h: r.height } }; });
// Where an element of a page is on the screen.
const at = async (urlPart, id) => {
  const r = await t.guest(urlPart, `(() => { const r = document.getElementById(${JSON.stringify(id)}).getBoundingClientRect(); return { x: r.x + Math.min(30, r.width / 2), y: r.y + r.height / 2 }; })()`);
  const v = await t.ui((u) => { const s = window.__wbTest.state; const tb = [...s.tabs, ...(s.peek ? [s.peek.tab] : [])].filter((x) => x.url.includes(u) && x.wv).pop(); const r = tb.wv.getBoundingClientRect(); return { x: r.x, y: r.y }; }, urlPart);
  return { x: v.x + r.x, y: v.y + r.y };
};
const click = async (p, mods = [], button = 1) => { for (const m of mods) await x.keyDown(m); await sleep(mods.length ? 50 : 0); await x.click(p.x, p.y, button); await sleep(50); for (const m of mods) await x.keyUp(m); };
// (as if you'd clicked in the page)
const run = (part, code) => t.main(({ webContents }, [part, code]) => webContents.getAllWebContents().filter((w) => w.getType() === 'webview' && w.getURL().includes(part)).pop().executeJavaScript(code, true), [part, code]);
const press = async (key, mods = []) => { for (const m of mods) await x.keyDown(m); await x.key(key); for (const m of [...mods].reverse()) await x.keyUp(m); };

const pick = async (part) => { const id = (await tabs()).find((tb) => tb.url.includes(part)).id; await t.main((_, id) => global.__bifrost.registry.lastFocused().send('select-tab', id), id); await sleep(350); };

try {
  await sleep(1500);

  await R.step('Peek: Shift+click opens a link over the page, in reach of the keyboard; Esc closes it and Enter keeps it as a tab, without loading it again', async () => {
    const n = (await tabs()).length;
    await click(await at('/peek-links.html', 'l'), ['Shift_L']);
    await until(async () => { const p = await peek(); return p && p.shown && /First page/.test(p.title); }, 5000, 'the peek');
    await sleep(900); await t.shot('peek-open');
    assert((await tabs()).length === n && /peek-links/.test(await active()), 'the peek is in the list of tabs');
    // (over the page, with room round it)
    const stage = await t.ui(() => { const r = document.getElementById('stage').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    const p = await peek();
    assert(p.r.x > stage.x + 10 && p.r.y > stage.y + 20 && p.r.x + p.r.w < stage.x + stage.w - 10 && p.r.w > stage.w * 0.7, 'where it is: ' + JSON.stringify([p.r, stage]));
    await sleep(400);
    // Writing in it keeps Esc and Enter; the page hears its keys.
    await click(await at('/peek-one.html', 'i'));
    await x.key('a'); await x.key('Return'); await x.key('Escape'); await sleep(300);
    assert(await peek(), 'Enter or Esc in a field did something to the peek');
    assert((await t.guest('/peek-one.html', 'keys.join()')).startsWith('a,Enter,Escape'), 'keys in the page: ' + await t.guest('/peek-one.html', 'keys.join()'));
    await click({ x: p.r.x + p.r.w - 60, y: p.r.y + p.r.h - 60 });
    await x.key('Escape');
    await until(async () => !(await peek()), 3000, 'Esc to close it');
    assert((await tabs()).length === n && /peek-links/.test(await active()), 'after Esc');
    await sleep(300);
    assert(await t.ui(() => !document.querySelector('.peek-layer, .peek-scrim, webview.peek')), 'something of it is left');
    // Again, and Enter as soon as it's there.
    await click(await at('/peek-links.html', 'l'), ['Shift_L']);
    await until(async () => { const p = await peek(); return p && /First page/.test(p.title) && !p.loading; }, 5000, 'the peek again');
    await sleep(350);
    const loads = await t.guest('/peek-one.html', 'loads');
    await x.key('Return');
    await until(async () => (await tabs()).length === n + 1, 3000, 'Enter to keep it');
    await sleep(400);
    assert(/peek-one/.test(await active()), 'the kept tab isn’t in front');
    const list = (await tabs()).map((tb) => tb.url.split('/').pop());
    assert(list.indexOf('peek-one.html') === list.indexOf('peek-links.html') + 1, 'the kept tab isn’t next to its page: ' + list);
    assert(await t.guest('/peek-one.html', 'loads') === loads, 'keeping it loaded it again');
    const r = await t.ui(() => { const s = window.__wbTest.state; const tb = s.tabs.find((x) => /peek-one/.test(x.url)); const a = tb.wv.getBoundingClientRect(), b = document.getElementById('stage').getBoundingClientRect(); return [a.width - b.width, a.height - b.height, tb.wv.className, tb.pane.el.parentElement.id]; });
    assert(!r[0] && !r[1] && r[2] === 'view' && r[3] === 'panes', 'the kept page isn’t the tab’s size: ' + r);
    await t.shot('peek-kept');
    await cmd('closeTab'); await sleep(400);
  });

  await R.step('Peek: a link in it goes on in the same window; Ctrl+W, a click beside it, and Esc the page wanted for itself; another tab in front and back', async () => {
    const n = (await tabs()).length;
    await click(await at('/peek-links.html', 'l'), ['Shift_L']);
    await until(async () => { const p = await peek(); return p && /First page/.test(p.title) && !p.loading; }, 5000, 'the peek');
    await sleep(350);
    await click(await at('/peek-one.html', 'next'), ['Shift_L']);
    await until(async () => { const p = await peek(); return p && /Second page/.test(p.title) && !p.loading; }, 5000, 'the second page in it');
    await sleep(300);
    assert(await t.ui(() => { const b = document.querySelector('.peek-head .peek-btn'); return !b.hidden; }), 'no way back in it');
    // Back is its own.
    await cmd('back');
    await until(async () => /First page/.test((await peek()).title), 4000, 'back in it');
    await cmd('forward');
    await until(async () => /Second page/.test((await peek()).title), 4000, 'forward in it');
    await sleep(500);
    // Esc that the page takes for itself.
    await t.guest('/peek-two.html', 'window.eat = 1');
    await x.key('Escape'); await sleep(300);
    assert(await peek() && await t.guest('/peek-two.html', 'window.ate') === 1, 'an Esc the page used closed the peek');
    await t.guest('/peek-two.html', 'window.eat = 0');
    // Another tab: it goes with its page, and is there again with it.
    await open(site.url + '/b.html'); await sleep(700);
    let p = await peek();
    assert(p && !p.shown && await t.ui(() => document.querySelector('.peek-layer').hidden && getComputedStyle(document.querySelector('webview.peek')).visibility === 'hidden'), 'the peek is over another tab');
    await cmd('closeTab'); await sleep(500);
    p = await peek();
    assert(p && p.shown, 'the peek isn’t back with its page');
    await x.key('Escape');
    await until(async () => !(await peek()), 3000, 'Esc after coming back');
    // Ctrl+W.
    await click(await at('/peek-links.html', 'm'), ['Shift_L']);
    await until(async () => { const p = await peek(); return p && /Second page/.test(p.title) && !p.loading; }, 5000, 'another');
    await sleep(350);
    await press('w', ['Control_L']);
    await until(async () => !(await peek()), 3000, 'Ctrl+W');
    assert((await tabs()).length === n, 'Ctrl+W closed a tab');
    // A click beside it.
    await sleep(300);
    await click(await at('/peek-links.html', 'l'), ['Shift_L']);
    p = await until(async () => { const p = await peek(); return p && /First page/.test(p.title) && !p.loading && p; }, 5000, 'one more');
    await sleep(300);
    await click({ x: p.r.x - 20, y: p.r.y + 200 });
    await until(async () => !(await peek()), 3000, 'a click beside it');
    // The page under it closing takes it along.
    await open(site.url + '/peek-links.html?2'); await sleep(900);
    await click(await at('/peek-links.html?2', 'l'), ['Shift_L']);
    await until(async () => { const p = await peek(); return p && !p.loading; }, 5000, 'one over the other tab');
    await t.ui(() => { const s = window.__wbTest.state; const w = s.workspaces.find((x) => x.id === s.activeWorkspaceId); const el = document.querySelector(`.tab[data-id="${w.activeTabId}"] .tab-close`); el.click(); });
    await until(async () => !(await peek()) && (await tabs()).length === n, 3000, 'the peek to close with its page');
    assert(await t.ui(() => document.querySelectorAll('#views webview').length === window.__wbTest.state.tabs.filter((x) => x.wv).length), 'a page is left behind');
    await sleep(500);
  });

  await R.step('Peek: beside the page, from the link’s menu; and a new window, when Shift+click is set to that', async () => {
    const n = (await tabs()).length;
    await click(await at('/peek-links.html', 'l'), [], 3);
    const item = () => t.ui(() => { const e = [...document.querySelectorAll('.menu [role="menuitem"]')].find((m) => /^Peek at link/.test(m.textContent.trim())); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await until(item, 3000, 'the link’s menu'); await sleep(300);
    await click(await item());
    await until(async () => { const p = await peek(); return p && /First page/.test(p.title) && !p.loading; }, 5000, 'the peek');
    await sleep(300);
    const b = await t.ui(() => { const e = document.querySelector('.peek-btn[aria-label="Open beside this page"]'); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await click(b);
    await until(async () => (await tabs()).filter((x) => x.splitId).length === 2, 3000, 'the split');
    await sleep(500);
    await t.shot('peek-split');
    await cmd('closeTab'); await sleep(500);
    assert((await tabs()).length === n, 'tabs after the split');
    await set('tabs.shiftClick', 'window');
    const wins = () => t.main(() => global.__bifrost.registry.windows.size);
    const w0 = await wins();
    await click(await at('/peek-links.html', 'l'), ['Shift_L']);
    await until(async () => (await wins()) === w0 + 1, 5000, 'the new window');
    assert(!(await peek()), 'a peek as well');
    await t.main(() => { [...global.__bifrost.registry.windows.values()].sort((a, b) => b.id - a.id)[0].win.close(); });
    await sleep(700);
    // (there's no window manager here to give the keyboard back)
    await t.main(() => { const c = [...global.__bifrost.registry.windows.values()][0]; c.win.focus(); c.win.webContents.focus(); }); await sleep(300);
    await click({ x: 900, y: 700 }); await sleep(200);
    await set('tabs.shiftClick', 'peek');
  });
  await R.step('Peek: Ctrl+F, Ctrl+D and Reader are for the page you see in it; the find bar of the page under it waits', async () => {
    const bar = () => t.ui(() => { const b = document.querySelector('.findbar'); return b && !b.hidden ? b.querySelector('input').value + ' ' + b.querySelector('.find-count').textContent : ''; });
    await press('f', ['Control_L']); await sleep(300); for (const k of 'text') await x.key(k);
    // (from where you are in it)
    await until(async () => /^text \d+\/40$/.test(await bar()), 3000, 'the page’s own find (' + await bar() + ')');
    await click(await at('/peek-links.html', 'l'), ['Shift_L']);
    await until(async () => { const p = await peek(); return p && /First page/.test(p.title) && !p.loading; }, 5000, 'the peek'); await sleep(400);
    assert(!(await bar()), 'the find bar of the page under it is over the peek');
    await press('f', ['Control_L']); await sleep(300); for (const k of 'first') await x.key(k);
    await until(async () => (await bar()) === 'first 1/1', 3000, 'its own find');
    await x.key('Escape'); await sleep(300);
    assert(await peek() && !(await bar()), 'Esc in the find bar');
    await press('d', ['Control_L']);
    await until(() => t.main((_, u) => global.__bifrost.db.db.prepare('SELECT COUNT(*) AS n FROM bookmarks WHERE url = ?').get(u).n === 1, site.url + '/peek-one.html'), 3000, 'its bookmark');
    assert(await t.main((_, u) => global.__bifrost.db.db.prepare('SELECT COUNT(*) AS n FROM bookmarks WHERE url = ?').get(u).n, site.url + '/peek-links.html') === 0, 'the page under it was bookmarked');
    await sleep(400); await x.key('Escape'); await sleep(400);
    await t.ui(() => document.querySelector('.peek-btn[aria-label="Close"]').click());
    await until(async () => !(await peek()), 3000, 'it to close');
    await until(async () => (await bar()).startsWith('text'), 2000, 'the page’s find bar to be back');
    await x.key('Escape'); await sleep(300);
    await click({ x: 900, y: 700 }); await sleep(200);
  });
  const peekAt = async (id, what) => {
    await click(await at('/peek-more.html', id), ['Shift_L']);
    if (what) await until(async () => { const p = await peek(); return p && p.shown && p.url.includes(what) && !p.loading; }, 5000, 'the peek at ' + what);
    await sleep(350);
  };
  const noPeek = (why) => until(async () => !(await peek()), 3000, why);
  await R.step('Peek: a file to download, and a page that isn’t there yet, close at once; what its page asked goes with it; what you’ve written in it isn’t lost', async () => {
    await open(site.url + '/peek-more.html'); await sleep(900);
    await peekAt('slow'); await sleep(300);
    assert((await peek()).loading, 'the slow page is there already');
    const t0 = Date.now(); await x.key('Escape'); await noPeek('Esc');
    assert(Date.now() - t0 < 700, 'closing one that isn’t there yet took ' + (Date.now() - t0) + ' ms');
    await sleep(300);
    const files = () => t.main(() => global.__bifrost.db.db.prepare("SELECT COUNT(*) AS n FROM downloads WHERE url LIKE '%/get.zip'").get().n);
    const n = await files();
    await peekAt('file');
    await until(async () => (await files()) === n + 1, 4000, 'the file');
    await noPeek('the empty peek to go');
    await sleep(300);
    // Its page asks where you are: the question goes with it.
    const asks = () => t.ui(() => !!document.querySelector('.perm'));
    await peekAt('ask', '/peek-ask');
    await until(asks, 4000, 'its question');
    await t.ui(() => document.querySelector('.peek-btn[aria-label="Close"]').click());
    await noPeek('it to close');
    await until(async () => !(await asks()), 1500, 'its question to go with it');
    // You've written in it: the tab under it doesn't close without asking.
    await peekAt('form', '/peek-form');
    await click(await at('/peek-form.html', 't')); await x.key('h'); await x.key('i'); await sleep(250);
    const wrote = () => t.guest('/peek-form.html', 'document.getElementById("t").value');
    const leave = () => t.ui(() => [...document.querySelectorAll('.dialog')].some((d) => /Leave site/.test(d.textContent)));
    await t.ui(() => { const s = window.__wbTest.state, w = s.workspaces.find((x) => x.id === s.activeWorkspaceId); document.querySelector(`.tab[data-id="${w.activeTabId}"] .tab-close`).click(); });
    await until(leave, 3000, '“Leave site?” for what’s written in it');
    await sleep(300); await x.key('Escape'); await until(async () => !(await leave()), 2000, 'it to stay'); await sleep(200);
    assert(await peek() && await wrote() === 'hi', 'what was written is gone');
    // Nor is it gone when you peek at something else somewhere else: it's a tab, beside its page.
    await open(site.url + '/peek-links.html?3'); await sleep(900);
    await click(await at('/peek-links.html?3', 'l'), ['Shift_L']);
    await until(async () => { const p = await peek(); return p && /peek-one/.test(p.url) && !p.loading; }, 5000, 'the other peek');
    await until(async () => (await tabs()).some((tb) => /peek-form/.test(tb.url)), 2000, 'the one written in to be a tab');
    assert(await wrote() === 'hi', 'what was written is gone with another peek');
    const list = (await tabs()).map((tb) => tb.url.split('/').pop());
    assert(list.indexOf('peek-form.html') === list.indexOf('peek-more.html') + 1, 'it isn’t beside its page: ' + list);
    await sleep(300); await x.key('Escape'); await noPeek('the other one to close');
    await cmd('closeTab'); await sleep(300);
    await pick('/peek-form.html'); await t.guest('/peek-form.html', 'document.getElementById("t").value = ""'); await cmd('closeTab'); await sleep(300);
  });

  await R.step('Peek: in full screen, keys are for it; the window is back when a page in full screen closes itself, a peek’s or a tab’s; it goes with its space', async () => {
    await pick('/peek-more.html');
    const full = () => t.ui(() => { const s = window.__wbTest.state; return { at: s.htmlFullscreenTab ? s.htmlFullscreenTab.url : '', cls: document.documentElement.classList.contains('html-fs') }; });
    await peekAt('video', '/video.html?peek');
    await run('/video.html?peek', 'v.play().then(() => v.requestFullscreen()).then(() => 1)');
    await until(async () => /peek/.test((await full()).at), 4000, 'full screen'); await sleep(700);
    assert(!(await t.guest('/video.html?peek', 'pips')), 'it went into the small window as it went into full screen');
    await cmd('muteTab'); await sleep(200);
    const muted = await t.ui(() => { const p = window.__wbTest.state.peek; return [!!p.tab.muted, !!p.over.muted]; });
    assert(muted[0] && !muted[1], 'Mute was for the page under it: ' + muted);
    await run('/video.html?peek', 'setTimeout(() => close(), 50), 1');
    await noPeek('it to close itself');
    await until(async () => { const f = await full(); return !f.at && !f.cls; }, 2000, 'the window to be back');
    await open(site.url + '/video.html?tab'); await sleep(900);
    await run('/video.html?tab', 'v.requestFullscreen().then(() => 1)');
    await until(async () => /tab/.test((await full()).at), 4000, 'a tab in full screen'); await sleep(500);
    await t.ui(() => import('./js/tabs.js').then((T) => { T.closeTab(window.__wbTest.state.htmlFullscreenTab); }));
    await until(async () => { const f = await full(); return !f.at && !f.cls; }, 2000, 'the window to be back after the tab');
    await sleep(600);
    // Its space deleted: it goes too.
    await t.ui(() => import('./js/tabs.js').then((T) => { T.addWorkspace({ name: 'Peeks' }); })); await sleep(400);
    await open(site.url + '/peek-links.html?space'); await sleep(900);
    await click(await at('/peek-links.html?space', 'l'), ['Shift_L']);
    await until(async () => { const p = await peek(); return p && !p.loading; }, 5000, 'a peek in the other space');
    await t.ui(() => import('./js/tabs.js').then((T) => { T.removeWorkspace(window.__wbTest.state.activeWorkspaceId); }));
    await noPeek('it to go with its space');
    assert(await t.ui(() => document.querySelectorAll('#views webview').length === window.__wbTest.state.tabs.filter((x) => x.wv).length && !document.querySelector('.peek-layer')), 'a page is left behind');
    await sleep(400); await pick('/peek-more.html'); await cmd('closeTab'); await sleep(300);
  });

  await R.step('closing a tab that’s still loading takes no time, and still asks about what you’ve written in it', async () => {
    const n = (await tabs()).length;
    for (const [url, ms] of [['/slow.html', 500], ['/drip.html', 900]]) {
      await open(site.url + url); await sleep(ms);
      const t0 = Date.now(); await press('w', ['Control_L']);
      await until(async () => (await tabs()).length === n, 3000, url + ' to close');
      assert(Date.now() - t0 < 600, `${url} took ${Date.now() - t0} ms to close`);
      await sleep(300);
    }
    await open(site.url + '/drip-form.html'); await sleep(1100);
    await click(await at('/drip-form.html', 't')); await x.key('h'); await x.key('i'); await sleep(200);
    await press('w', ['Control_L']);
    await until(() => t.ui(() => [...document.querySelectorAll('.dialog')].some((d) => /Leave site/.test(d.textContent))), 2000, '“Leave site?”');
    await sleep(300);
    await t.ui(() => [...document.querySelectorAll('.dialog .btn.primary')].pop().click());
    await until(async () => (await tabs()).length === n, 2000, 'it to close');
    await sleep(300);
  });

  await R.step('Zap: click something and it’s gone from the site for good; its page doesn’t hear the click; more or less of it, all like it, Undo, Done', async () => {
    const see = (sel) => t.guest('/zap.html', `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? [r.x, r.y, r.width, r.height] : null; })()`);
    const over = async (sel, dx = 0.5, dy = 0.5) => { const r = await see(sel); const v = await t.ui(() => { const s = window.__wbTest.state; const w = s.workspaces.find((x) => x.id === s.activeWorkspaceId); const r = s.tabs.find((x) => x.id === w.activeTabId).wv.getBoundingClientRect(); return { x: r.x, y: r.y }; }); return { x: v.x + r[0] + r[2] * dx, y: v.y + r[1] + r[3] * dy }; };
    const filters = () => t.main(() => global.__bifrost.settings.get('privacy.adblock.customFilters'));
    await open(site.url + '/zap.html'); await sleep(900);
    const before = await t.main(() => global.__bifrost.adblock.engineKey);
    await press('z', ['Alt_L', 'Shift_L']); await sleep(400);
    // The picture is all of its banner: the banner goes.
    const p = await over('.top-banner img');
    await x.move(p.x - 40, p.y); await x.move(p.x, p.y); await sleep(300);
    await t.shot('zap-aim');
    await x.click(p.x, p.y);
    await until(async () => !(await see('.top-banner')), 2000, 'the banner to go');
    assert(/^127\.0\.0\.1##\.top-banner$/m.test(await filters()), 'My filters: ' + await filters());
    assert(await t.guest('/zap.html', 'clicks') === 0, 'the page heard the click');
    // One promo by itself, then all like it.
    await sleep(500);
    await x.move((await over('.promo b')).x, (await over('.promo b')).y); await sleep(250);
    await x.key('a'); await sleep(200); await t.shot('zap-all');
    const q = await over('.promo b'); await x.click(q.x, q.y);
    await until(async () => t.guest('/zap.html', '[...document.querySelectorAll(".promo")].every((e) => !e.offsetWidth)'), 2000, 'all the promos to go');
    assert(await see('#story'), 'the story went too');
    // The frame.
    await sleep(500);
    const f = await over('iframe'); await x.move(f.x, f.y); await sleep(200); await x.click(f.x, f.y);
    await until(async () => !(await see('iframe')), 2000, 'the frame to go');
    // Undo, from what's said about it; then done.
    await x.key('Escape'); await sleep(200);
    const undo = await t.ui(() => { const b = [...document.querySelectorAll('.toast')].pop().querySelector('.toast-btn'); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await x.click(undo.x, undo.y);
    await until(() => see('iframe'), 2000, 'the frame to be back');
    const s = await over('#story'); await x.click(s.x, s.y); await sleep(200);
    assert(await t.guest('/zap.html', 'clicks') === 1 && await see('#story'), 'Esc didn’t end it');
    // The ad blocker's lists weren't built again for it.
    assert(await t.main(() => global.__bifrost.adblock.engineKey) === before, 'the ad blocker was built again');
    // For good: the page again, from its first paint.
    await cmd('reload'); await sleep(900);
    assert(!(await see('.top-banner')) && !(await see('.promo')) && await see('#story') && await see('iframe'), 'after a reload');
    // One that covers the page and holds it: gone, and the page scrolls.
    await t.guest('/zap.html', 'document.documentElement.classList.add("walled")'); await sleep(200);
    await cmd('zap'); await sleep(400);
    const w = await over('#wall', 0.8, 0.8); await x.move(w.x, w.y); await sleep(150); await x.click(w.x, w.y);
    await until(async () => !(await see('#wall')), 2000, 'the wall to go');
    await x.key('Escape'); await sleep(200);
    assert(await t.guest('/zap.html', 'getComputedStyle(document.body).overflowY') === 'auto', 'the page is still held');
    // Its site's popover brings it all back.
    const sb = await t.ui(() => { const r = document.getElementById('site-btn').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await x.click(sb.x, sb.y);
    const row = await until(() => t.ui(() => { const e = document.querySelector('[data-row="zap"]'); if (!e) return null; const b = e.querySelector('button'); const r = b.getBoundingClientRect(); return { text: e.textContent, x: r.x + r.width / 2, y: r.y + r.height / 2 }; }), 3000, 'the popover');
    assert(/3 things gone/.test(row.text), 'the popover: ' + row.text);
    await sleep(500); await t.shot('zap-popover');
    const row2 = await t.ui(() => { const r = document.querySelector('[data-row="zap"] button').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await x.click(row2.x, row2.y);
    await until(() => see('.promo'), 3000, 'it all to be back');
    assert(!/127\.0\.0\.1##/.test(await filters()), 'left in My filters: ' + await filters());
    // …which can be undone.
    const again = () => t.ui(() => { const e = [...document.querySelectorAll('.toast')].find((x) => /Everything is back/.test(x.textContent)); const b = e && e.querySelector('.toast-btn'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    // (it moves up as the ones above it go)
    let was = null;
    const still = await until(async () => { const b = await again(); const same = b && was && Math.abs(b.y - was.y) < 1; was = b; await sleep(150); return same && b; }, 5000, 'its Undo');
    await x.click(still.x, still.y);
    await until(async () => !(await see('.promo')), 2000, 'Undo of having it back');
    await cmd('closeTab'); await sleep(300);
  });

  await R.step('Zap: at once on a page that’s still loading; filters of your own that it doesn’t do go to the ad blocker; having a site’s back leaves other sites’', async () => {
    await open(site.url + '/drip.html'); await sleep(900);
    let t0 = Date.now(); await cmd('zap');
    await until(() => t.ui(() => !!document.querySelector('.zap')), 3000, 'Zap');
    assert(Date.now() - t0 < 700, 'it took ' + (Date.now() - t0) + ' ms, with the page still loading');
    const v = await t.ui(() => { const r = window.__wbTest.state.tabs.find((x) => /drip/.test(x.url)).wv.getBoundingClientRect(); return { x: r.x, y: r.y }; });
    await x.move(v.x + 300, v.y + 100); await sleep(200); await x.click(v.x + 300, v.y + 100);
    await until(() => t.guest('/drip.html', '!document.querySelector(".ad-strip").offsetWidth').catch(() => false), 3000, 'the ad to go');
    await x.key('Escape'); await sleep(200); await cmd('closeTab'); await sleep(300);
    await set('privacy.adblock.customFilters', '127.0.0.1##.x::before\n127.0.0.1##.y\nexample.com,127.0.0.1##.shared\n! mine');
    const shown = (sel, before) => t.guest('/own-filters.html', `getComputedStyle(document.querySelector('${sel}')${before ? ', "::before"' : ''}).display !== 'none'`);
    await open(site.url + '/own-filters.html'); await sleep(900);
    await until(async () => { if (!(await shown('.x', true))) return true; await cmd('reload'); await sleep(900); return false; }, 15000, 'the ad blocker to take what’s drawn before something');
    assert(!(await shown('.y')) && !(await shown('.shared')), 'the plain ones');
    assert(JSON.stringify(await t.ui(() => window.wb.invoke('zap:clear', '127.0.0.1'))) === '["127.0.0.1##.y","127.0.0.1##.shared"]', 'what would take it out again');
    assert(await t.main(() => global.__bifrost.settings.get('privacy.adblock.customFilters')) === '127.0.0.1##.x::before\nexample.com##.shared\n! mine', 'My filters after: ' + await t.main(() => global.__bifrost.settings.get('privacy.adblock.customFilters')));
    await set('privacy.adblock.customFilters', ''); await cmd('closeTab'); await sleep(300);
  });

  await R.step('Macros: made of what’s open, run by its key and by its name in the launcher, without opening anything twice; edited in Settings', async () => {
    const st = () => t.ui(() => { const s = window.__wbTest.state; const w = s.workspaces.find((x) => x.id === s.activeWorkspaceId); return { space: w.name, spaces: s.workspaces.map((x) => x.name), tabs: s.tabs.filter((t) => t.workspaceId === w.id).map((t) => ({ url: t.url.split('/').pop() || t.url, split: !!t.splitId, group: (s.groups.find((g) => g.id === t.groupId) || {}).title || null })), all: s.tabs.length, at: (s.tabs.find((t) => t.id === w.activeTabId) || {}).url }; });
    const macros = () => t.main(() => global.__bifrost.settings.get('macros'));
    // By hand: a space of its own, three pages, two side by side, in a group; and what a command does.
    await set('macros', [{ id: 'm1', name: 'Debate', keys: [MAC ? 'Ctrl+Alt+E' : 'Ctrl+Alt+D'], steps: [{ do: 'space', name: 'Rounds' }, { do: 'open', urls: ['127.0.0.1:' + site.port + '/article.html', site.url + '/a.html', site.url + '/b.html'] }, { do: 'split', count: 2 }, { do: 'command', id: 'toggleBookmarksBar' }] }]);
    await sleep(300);
    const bar = () => t.main(() => global.__bifrost.settings.get('appearance.showBookmarksBar'));
    const bar0 = await bar();
    await press(MAC ? 'e' : 'd', ['Control_L', 'Alt_L']);   // (⌥⌘D is the Dock's)
    await until(async () => { const s = await st(); return s.space === 'Rounds' && s.tabs.length === 3 && s.tabs.filter((x) => x.split).length === 2; }, 6000, 'the macro');
    await sleep(700); await t.shot('macro-ran');
    let s = await st();
    assert(s.tabs.map((x) => x.url).join() === 'article.html,a.html,b.html' && s.tabs[1].split && s.tabs[2].split && /a\.html$/.test(s.at), 'what it opened: ' + JSON.stringify(s));
    assert(await bar() === !bar0, 'its command didn’t run');
    // Again, from the launcher, by name, from another space: the same pages.
    await press('1', [MAC ? 'Mac_Control' : 'Alt_L']); await sleep(500);
    assert((await st()).space !== 'Rounds', 'still in its space');
    await press('t', ['Control_L']); await sleep(500);
    for (const k of 'debate') await x.key(k);
    await until(() => t.ui(() => { const r = document.querySelector('.rrow'); return r && r.dataset.type === 'command' && /Debate/.test(r.textContent); }), 3000, 'it to be the first result');
    await t.shot('macro-launcher');
    await x.key('Return');
    await until(async () => (await st()).space === 'Rounds', 4000, 'it from the launcher');
    await sleep(700);
    s = await st();
    assert(s.tabs.length === 3 && await bar() === bar0, 'run again: ' + JSON.stringify(s));
    // One made of what's open.
    await cmd('macroFromSpace'); await sleep(500);
    const made = (await macros())[1];
    assert(made && made.name === 'Rounds' && made.steps.map((x) => x.do).join() === 'space,open,split' && made.steps[1].urls.length === 3 && /b\.html$/.test(made.steps[1].urls[2]), 'made of what’s open: ' + JSON.stringify(made));
    // Settings.
    await cmd('openSettings', { section: 'macros' }); await sleep(1600);
    await t.guest('bifrost://settings', 'document.querySelector(".mc-item[data-id=m1] .mc-open").click()'); await sleep(400);
    await t.shot('macro-settings');
    assert(await t.guest('bifrost://settings', 'document.querySelectorAll(".mc-item.open .mc-step").length') === 4, 'its steps in Settings');
    await t.guest('bifrost://settings', `(() => { const f = document.querySelector('.mc-item.open .mc-urls'); f.value += '\\n${site.url}/colors.html'; f.dispatchEvent(new Event('change')); [...document.querySelectorAll('.mc-item.open .mc-add button')].find((b) => /group/.test(b.textContent)).click(); })()`); await sleep(400);
    await t.guest('bifrost://settings', `(() => { const f = document.querySelector('.mc-item.open .mc-step:last-child .field'); f.value = 'Round'; f.dispatchEvent(new Event('change')); })()`); await sleep(300);
    const m1 = (await macros())[0];
    assert(m1.steps.length === 5 && m1.steps[1].urls.length === 4 && m1.steps[4].do === 'group' && m1.steps[4].name === 'Round', 'edited: ' + JSON.stringify(m1));
    await t.guest('bifrost://settings', 'document.querySelector(".mc-item[data-id=m1] .mc-head .btn").click()');
    await until(async () => { const s = await st(); return s.tabs.filter((x) => x.group === 'Round').length === 4; }, 5000, 'the group');
    // Tidy up: its space goes.
    await set('macros', []);
    await t.ui(() => window.__wbTest.command('workspace1')); await sleep(400);
    for (const id of await t.ui(() => { const s = window.__wbTest.state; const w = s.workspaces.find((x) => x.name === 'Rounds'); return s.tabs.filter((x) => x.workspaceId === w.id).map((x) => x.id); })) await t.ui((id) => { const s = window.__wbTest.state; const tb = s.tabs.find((x) => x.id === id); s.tabs.splice(s.tabs.indexOf(tb), 1); if (tb.wv) tb.wv.remove(); if (tb.pane) tb.pane.el.remove(); }, id);
    await t.ui(() => { const s = window.__wbTest.state; s.workspaces.splice(s.workspaces.findIndex((x) => x.name === 'Rounds'), 1); window.__wbTest.render(); }); await sleep(300);
  });

  await R.step('the launcher finds a page by what it said, goes to those words, and forgets it with your history; not what asks for a password, nor what you typed', async () => {
    const said = (raw) => t.main((_, raw) => global.__bifrost.search.more({ raw, ctl: global.__bifrost.registry.lastFocused(), activeWcId: null, spaces: [] }).then((r) => r.items.filter((it) => it.type === 'said').map((it) => ({ title: it.title, page: it.page, url: it.url, snip: it.snip }))), raw);
    const stats = () => t.main(() => global.__bifrost.pageText.stats());
    for (const p of ['read-bridge', 'read-login', 'read-cook']) { await open(site.url + '/' + p + '.html'); await sleep(2600); }
    await pick('/peek-links.html');
    await until(async () => (await stats()).pages >= 2, 6000, 'the pages to be kept');
    let r = await said('keeper bird grass');
    assert(r.length === 1 && /read-bridge/.test(r[0].page) && /\u0001/.test(r[0].snip), 'by three of its words: ' + JSON.stringify(r));
    assert((await said('keeper')).length === 2 && (await said('lenti')).length === 1, 'by one word, and the start of one');
    assert(!(await said('platypus')).length && !(await said('walrus')).length && !(await said('zebra')).length, 'kept what it shouldn’t');
    assert((await said('"less than a bird')).length === 1 && !(await said('"bird a less')).length, 'the words as they are, after a quote mark');
    // In the launcher: the row, its words lit; and it goes to them in the page.
    for (const u of ['read-bridge', 'read-cook']) { await pick('/' + u); await cmd('closeTab'); await sleep(300); }
    await press('t', ['Control_L']); await sleep(500);
    for (const k of 'less than a bird') await x.key(k === ' ' ? 'space' : k);
    const row = await until(() => t.ui(() => { const r = document.querySelector('.rrow[data-type="said"]'); if (!r) return null; const b = r.getBoundingClientRect(); return { x: b.x + 200, y: b.y + b.height / 2, lit: [...r.querySelectorAll('.r-said b')].map((e) => e.textContent).join(' '), text: r.textContent }; }), 4000, 'it in the launcher');
    assert(/less than a bird/.test(row.lit) && /A short note/.test(row.text), 'its row: ' + JSON.stringify(row));
    await sleep(500); await t.shot('said-launcher');
    await click(row);
    await until(async () => /read-bridge/.test(await active()), 4000, 'the page');
    await until(async () => (await t.guest('/read-bridge.html', 'scrollY').catch(() => 0)) > 500, 5000, 'it to go to the words');
    await t.shot('said-page');
    // (how it got to them stays out of its address and your history)
    const urls = () => t.main(() => global.__bifrost.db.db.prepare("SELECT url FROM urls WHERE url LIKE '%read-bridge%'").all().map((r) => r.url));
    assert((await tabs()).some((tb) => tb.url === site.url + '/read-bridge.html') && (await urls()).join() === site.url + '/read-bridge.html', 'its address: ' + await active() + ', in history: ' + await urls());
    // Open already: its tab, at the words.
    await t.guest('/read-bridge.html', 'scrollTo(0, 0)'); await pick('/peek-links.html');
    await press('t', ['Control_L']); await sleep(500);
    for (const k of 'less than a bird') await x.key(k === ' ' ? 'space' : k);
    const row2 = await until(() => t.ui(() => { const r = document.querySelector('.rrow[data-type="said"]'); if (!r) return null; const b = r.getBoundingClientRect(); return { x: b.x + 200, y: b.y + b.height / 2 }; }), 4000, 'it in the launcher again');
    await sleep(500); await click(row2);
    await until(async () => /read-bridge/.test(await active()) && (await t.guest('/read-bridge.html', 'scrollY')) > 500, 4000, 'its tab, at the words');
    assert((await tabs()).filter((tb) => /read-bridge/.test(tb.url)).length === 1, 'it was opened twice');
    // Out of history, out of here.
    await t.main((_, u) => global.__bifrost.db.deleteUrl(u), site.url + '/read-cook.html'); await sleep(400);
    assert((await said('lentils')).length === 0, 'still there after leaving history');
    const onDisk = (word) => t.main(({ app }, word) => { const fs = global.__require('node:fs'); return ['', '-wal'].filter((e) => { try { return fs.readFileSync(app.getPath('userData') + '/pages.db' + e).includes(word); } catch { return false; } }).length; }, word);
    assert(await onDisk('rainbow bridge'), 'the words aren’t where this looks for them');
    await t.main(() => global.__bifrost.db.clearHistory()); await sleep(600);
    assert((await stats()).pages === 0, 'still there after history was cleared');
    assert(!(await onDisk('rainbow bridge')), 'cleared, its words can still be read on disk');
    // History that comes in (from another browser, or your other computers) takes nothing away, and stops nothing.
    await open(site.url + '/read-cook.html?in'); await sleep(200);
    assert(await t.main(() => global.__bifrost.db.importHistory([{ url: 'https://example.com/imported', title: 'Imported', visitCount: 1, lastVisitTime: Date.now() }])) === 1, 'importing history');
    await until(async () => (await stats()).pages === 1, 5000, 'a page that was open meanwhile to be kept');
    // A site you leave out: what was kept of it goes; as does everything when it's turned off, however that comes about.
    await set('privacy.pageText.excluded', ['http://www.127.0.0.1/x']); await sleep(400);
    assert((await stats()).pages === 0, 'a site left out is still there');
    await set('privacy.pageText.excluded', []);
    await cmd('reload'); await until(async () => (await stats()).pages === 1, 6000, 'it to be kept again');
    const whole = (on) => t.main((_, on) => { const s = JSON.parse(JSON.stringify(global.__bifrost.settings.get())); s.privacy.pageText.enabled = on; global.__bifrost.settings.replace(s); }, on);
    await whole(false); await sleep(500);
    assert((await stats()).pages === 0, 'turned off by settings that came in, and still there');
    await whole(true);
    await cmd('closeTab'); await sleep(300); await pick('/read-bridge.html');
    await set('privacy.pageText.enabled', false);
    await cmd('reload'); await sleep(2200);
    assert((await stats()).pages === 0, 'kept with it turned off');
    await set('privacy.pageText.enabled', true);
    await cmd('closeTab'); await sleep(300); await pick('/read-login.html'); await cmd('closeTab'); await sleep(300);
  });

  const media = () => t.ui(() => window.__wbTest.media());
  const card = () => t.ui(() => { const c = document.querySelector('#media-dock .media-card'); if (!c) return null; const q = (s) => c.querySelector(s); const box = (s) => { const e = q(s); const r = e.getBoundingClientRect(); return e.hidden ? null : { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width }; }; return { title: q('.m-title').textContent, sub: q('.m-sub').textContent, playing: c.classList.contains('playing'), play: box('.m-play'), next: box('.m-next'), prev: box('.m-prev'), mute: box('.m-mute'), vol: box('.m-vol'), seek: box('.m-seek'), main: box('.m-main'), x: box('.m-x'), pip: box('.m-pip'), nextLabel: q('.m-next').title, volAt: Number(q('.m-vol').value), seekAt: Number(q('.m-seek').value) }; });
  const play = (part, id = 'v') => t.main(({ webContents }, [part, code]) => webContents.getAllWebContents().find((w) => w.getType() === 'webview' && w.getURL().includes(part)).executeJavaScript(code, true), [part, `document.getElementById(${JSON.stringify(id)}).play().then(() => 1)`]);

  await R.step('the player in the sidebar: there for a tab you’re not looking at; pause, 10 seconds on, position, volume, mute, its tab, put away', async () => {
    await set('media.autoPip', false);
    await open(site.url + '/video.html'); await sleep(900);
    await play('/video.html'); await sleep(700);
    assert(!(await media()).on, 'the player is there for the tab in front');
    await pick('/peek-links.html');
    let c = await until(async () => { const c = await card(); return c && c.playing && c; }, 4000, 'the player');
    assert(c.title === 'The video page' && c.sub.startsWith('127.0.0.1') && c.nextLabel === 'Forward 10 seconds' && c.pip, 'the player: ' + JSON.stringify(c));
    await sleep(700); await t.shot('media-card');
    c = await card();
    const v = (code) => t.guest('/video.html', `(() => { const v = document.getElementById('v'); return ${code}; })()`);
    const t0 = await v('v.currentTime');
    await click(c.next); await sleep(400);
    assert(await v('v.currentTime') > t0 + 9.5, '10 seconds on: ' + t0 + ' → ' + await v('v.currentTime'));
    await click(c.play);
    await until(() => v('v.paused'), 2000, 'the pause');
    c = await until(async () => { const c = await card(); return c && !c.playing && c; }, 2000, 'the player to show the pause');
    await t.shot('media-paused');
    await click({ x: c.seek.x, y: c.seek.y });
    await until(async () => Math.abs(await v('v.currentTime') - 20) < 1.5, 2000, 'the middle of it');
    await click({ x: c.vol.x - c.vol.w / 4, y: c.vol.y });
    await until(async () => { const n = await v('v.volume'); return n > 0.15 && n < 0.35; }, 2000, 'a quarter of the volume (' + await v('v.volume') + ')');
    await click(c.mute); await sleep(250);
    assert(await t.ui(() => window.__wbTest.state.tabs.find((x) => /video\.html/.test(x.url)).muted), 'mute');
    assert((await card()).volAt === 0, 'muted, the volume still shows');
    await click(c.mute); await sleep(250);
    await click(c.play);
    await until(async () => !(await v('v.paused')), 2000, 'it to go on');
    await click(c.main);
    await until(async () => /video\.html/.test(await active()), 2000, 'its tab');
    await until(async () => !(await media()).on, 2000, 'the player to go, at its tab');
    await pick('/peek-links.html');
    c = await until(card, 3000, 'the player again'); await sleep(500); c = await card();
    await x.move(c.main.x, c.main.y); await sleep(150);
    await click(c.x);
    await until(async () => !(await media()).on && await v('v.paused'), 3000, 'it to stop and go');
  });

  await R.step('the player: a music site that plays out of its page, with its own next and previous; a video in a frame; not for a silent one', async () => {
    await open(site.url + '/music.html'); await sleep(900);
    await t.main(({ webContents }) => webContents.getAllWebContents().find((w) => w.getType() === 'webview' && /music/.test(w.getURL())).executeJavaScript('go().then(() => 1)', true));
    await sleep(300);
    await pick('/peek-links.html');
    let c = await until(async () => { const c = await card(); return c && c.playing && c.title === 'Song 1' && c; }, 5000, 'the song');
    assert(c.sub === 'The Band' && c.nextLabel === 'Next' && !c.pip, 'the song: ' + JSON.stringify(c));
    await until(() => t.ui(() => { const i = document.querySelector('.media-card .m-art img'); return !!i && i.naturalWidth > 0 && /blue\.png$/.test(i.src); }), 3000, 'its picture');
    await sleep(400);
    await click(c.next);
    await until(async () => (await card()).title === 'Song 2', 3000, 'the next song');
    await click(c.prev);
    await until(async () => (await card()).title === 'Song 1', 3000, 'the one before');
    await t.shot('media-song');
    await click(c.play);
    await until(async () => !(await card()).playing, 3000, 'the pause');
    await click({ x: c.vol.x, y: c.vol.y });
    await until(async () => Math.abs((await card()).volAt - 0.5) < 0.08, 2000, 'half the volume');
    await click(c.play);
    await until(async () => (await card()).playing, 3000, 'it to go on');
    await pick('/music.html'); await cmd('closeTab'); await sleep(500);
    assert(!(await media()).on, 'the player is left after its tab closed');
    // In a frame.
    await open(site.url + '/framed.html'); await sleep(1100);
    await t.main(({ webContents }) => { const w = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && /framed/.test(w.getURL())); return w.mainFrame.frames[0].executeJavaScript('document.getElementById("v").play().then(() => 1)', true); });
    await sleep(300);
    await pick('/peek-links.html');
    c = await until(async () => { const c = await card(); return c && c.playing && c; }, 4000, 'the video in the frame');
    await sleep(400);
    await click(c.play);
    await until(async () => !(await card()).playing, 3000, 'its pause');
    await pick('/framed.html'); await cmd('closeTab'); await sleep(400);
    await open(site.url + '/silent.html'); await sleep(1200);
    await pick('/peek-links.html'); await sleep(400);
    assert(!(await media()).on, 'the player is there for a silent video');
    await pick('/silent.html'); await cmd('closeTab'); await sleep(300);
  });

  await R.step('the player: not for a call; for what plays in a peek, and back to it; a paused video into the small window; not for what you paused at its tab', async () => {
    await open(site.url + '/call.html'); await sleep(900); await run('/call.html', 'go()'); await sleep(300);
    await pick('/peek-links.html'); await sleep(500);
    assert(!(await media()).on, 'the player is there for a call');
    await pick('/call.html'); await cmd('closeTab'); await sleep(300);
    // In a peek, with another tab in front.
    await open(site.url + '/peek-more.html'); await sleep(900);
    await peekAt('video', '/video.html?peek');
    await run('/video.html?peek', 'v.play().then(() => 1)'); await sleep(300);
    await pick('/peek-links.html');
    let c = await until(async () => { const c = await card(); return c && c.playing && c; }, 4000, 'the player for a peek'); await sleep(400); c = await card();
    await click(c.main);
    await until(async () => /peek-more/.test(await active()) && (await peek()).shown, 3000, 'the way back to it');
    await until(async () => !(await media()).on, 2000, 'the player to go');
    await run('/video.html?peek', 'v.pause(), 1'); await x.key('Escape'); await noPeek('it to close'); await cmd('closeTab'); await sleep(300);
    // Paused from the player, then into the small window from there.
    await pick('/video.html'); await play('/video.html'); await sleep(300);
    const n = await t.guest('/video.html', 'pips');
    await pick('/peek-links.html'); c = await until(card, 3000, 'the player'); await sleep(400); c = await card();
    await click(c.play); await until(async () => !(await card()).playing, 2000, 'the pause');
    const pip = await t.ui(() => { const r = document.querySelector('.media-card .m-pip').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await click(pip);
    await until(async () => (await t.guest('/video.html', 'pips')) === n + 1, 3000, 'a paused video in the small window');
    await click(pip); await until(async () => !(await t.guest('/video.html', '!!document.pictureInPictureElement')), 3000, 'it to go back');
    // Paused at its own tab: nothing to go on with from elsewhere.
    await pick('/video.html'); await play('/video.html'); await sleep(200);
    await pick('/peek-links.html'); await until(card, 3000, 'the player');
    await pick('/video.html'); await t.guest('/video.html', 'v.pause()'); await sleep(200);
    await pick('/peek-links.html'); await sleep(500);
    assert(!(await media()).on, 'the player is there for what was paused at its tab');
  });

  await R.step('sponsors in a YouTube video are skipped, said, and gone back to; one you go into yourself plays; its server isn’t told which video', async () => {
    await set('media.autoPip', false);
    await open(site.url + '/watch?v=bifrostTest'); await sleep(900);
    await play('/watch'); await sleep(200);
    const now = () => t.guest('/watch', 'document.getElementById("v").currentTime');
    let was = 0;
    await until(async () => { const n = await now(); if (n >= 9) return true; was = n; return false; }, 6000, 'the skip');
    assert(was < 3.35, 'the sponsor played till ' + was);
    const said = () => t.ui(() => { const e = [...document.querySelectorAll('.toast')].find((x) => /Skipped/.test(x.textContent)); if (!e) return null; const b = e.querySelector('.toast-btn'); const r = b.getBoundingClientRect(); return { text: e.querySelector('.toast-text').textContent, x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    let s = await until(said, 2000, 'it to be said');
    assert(s.text === 'Skipped a sponsor, 6 seconds', s.text);
    await sleep(350); await t.shot('sponsor-skipped');
    assert(await t.guest('/watch', '(() => { const b = document.querySelector(".ytp-progress-bar > div"); return b.children.length === 1 && Math.abs(parseFloat(b.children[0].style.left) - 7.5) < 0.1; })()'), 'its mark on the bar');
    s = await said(); await click(s);
    await until(async () => { const n = await now(); return n >= 3 && n < 5; }, 2000, 'going back to it');
    await sleep(2500);
    assert(await now() < 8, 'skipped again after going back');
    // Its request: four characters, of many videos.
    assert(asked.length === 1 && /^\/api\/skipSegments\/[0-9a-f]{4}\?/.test(asked[0]) && !/bifrostTest/.test(asked[0]), 'asked: ' + asked);
    // Another kind only when it's picked; and off is off.
    await t.guest('/watch', 'document.getElementById("v").currentTime = 19.5'); await sleep(1800);
    const n = await now(); assert(n > 20.5 && n < 22.5, 'a reminder was skipped, unasked: ' + n);
    await set('media.sponsors.categories', ['interaction']);
    await cmd('reload'); await sleep(1000); await play('/watch'); await sleep(300);
    await t.guest('/watch', 'document.getElementById("v").currentTime = 19.5');
    await until(async () => (await now()) >= 23, 2500, 'the reminder to be skipped');
    await set('media.sponsors.categories', ['sponsor']);
    await cmd('reload'); await sleep(1000); await play('/watch'); await sleep(300);
    await t.guest('/watch', 'document.getElementById("v").currentTime = 5'); await sleep(1200);
    assert(await now() < 7.5, 'one gone into was skipped');
    await set('media.sponsors.enabled', false);
    await cmd('reload'); await sleep(1000); await play('/watch'); await t.guest('/watch', 'document.getElementById("v").currentTime = 2.5'); await sleep(1500);
    assert(await now() < 5, 'skipped with it turned off');
    await set('media.sponsors.enabled', true);
    await cmd('closeTab'); await sleep(400);
  });

  await R.step('the player as a button: a narrow sidebar, and tabs across the top', async () => {
    await pick('/video.html'); await play('/video.html'); await sleep(200); await pick('/peek-links.html');
    await until(card, 3000, 'the player');
    await cmd('toggleSidebar'); await sleep(600);
    const mini = () => t.ui(() => { const e = document.querySelector('#media-dock .media-mini'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, on: e.classList.contains('playing') }; });
    const inPop = (s) => t.ui((s) => { const e = document.querySelector('.media-pop ' + s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, s);
    for (const layout of ['narrow', 'top']) {
      if (layout === 'top') { await cmd('toggleSidebar'); await cmd('toggleTabLayout'); await sleep(800); }
      const b = await until(mini, 3000, 'its button (' + layout + ')');
      assert(b.on, 'the button isn’t lit');
      await click(b);
      await until(() => inPop('.m-play'), 2000, 'the player from its button'); await sleep(500);
      await t.shot('media-' + layout);
      await click(await inPop('.m-play'));
      await until(() => t.guest('/video.html', 'document.getElementById("v").paused'), 2000, 'the pause');
      await click(await inPop('.m-play'));
      await until(async () => !(await t.guest('/video.html', 'document.getElementById("v").paused')), 2000, 'it to go on');
      await x.key('Escape'); await sleep(300);
      assert(!(await inPop('.m-play')), 'Esc didn’t close it');
    }
    await cmd('toggleTabLayout'); await sleep(600);
    assert(await card(), 'the player isn’t back in the sidebar');
  });

  await R.step('a video you leave playing goes on in a small window, and back when you return; not one that’s paused, nor when it’s turned off', async () => {
    const inPip = () => t.guest('/video.html', '!!document.pictureInPictureElement');
    await set('media.autoPip', true);
    await pick('/video.html'); await sleep(300);
    assert(!(await inPip()), 'in the small window with its tab in front');
    await pick('/peek-links.html');
    await until(inPip, 4000, 'the small window');
    assert(!(await t.guest('/video.html', 'document.getElementById("v").paused')), 'it stopped');
    await sleep(500);
    await pick('/video.html');
    await until(async () => !(await inPip()), 3000, 'it to go back');
    assert(!(await t.guest('/video.html', 'document.getElementById("v").paused')), 'it stopped as it went back');
    const n = await t.guest('/video.html', 'pips');
    // Paused: it stays where it is.
    await t.guest('/video.html', 'document.getElementById("v").pause()'); await sleep(200);
    await pick('/peek-links.html'); await sleep(900);
    assert(await t.guest('/video.html', 'pips') === n, 'a paused one went');
    await pick('/video.html'); await play('/video.html'); await sleep(200);
    // Quickly there and back.
    await pick('/peek-links.html'); await pick('/video.html'); await sleep(1200);
    assert(!(await inPip()), 'there and back quickly, it’s still in the small window');
    // From full screen, with the keyboard.
    await run('/video.html', 'v.currentTime = 0; v.play().then(() => v.requestFullscreen()).then(() => 1)');
    await until(() => t.ui(() => !!window.__wbTest.state.htmlFullscreenTab), 4000, 'full screen'); await sleep(MAC ? 1500 : 700);
    await press('Prior', ['Control_L']);
    await until(inPip, 4000, 'the small window after full screen');
    assert(!(await t.guest('/video.html', '!!document.fullscreenElement')) && !(await t.ui(() => document.documentElement.classList.contains('html-fs'))), 'still in full screen');
    await pick('/video.html'); await until(async () => !(await inPip()), 3000, 'it to go back after that');
    // Turned off.
    await set('media.autoPip', false);
    await pick('/peek-links.html'); await sleep(900);
    assert(!(await inPip()), 'off, it went anyway');
    await set('media.autoPip', true);
    await pick('/video.html'); await cmd('closeTab'); await sleep(400);
  });

  await R.step('a private window shows its pages’ icons and what they play, and leaves nothing of them on this computer', async () => {
    await cmd('newPrivateWindow');
    const win = (code) => t.main((_, code) => { const c = [...global.__bifrost.registry.windows.values()].find((w) => w.isPrivate); return c ? c.win.webContents.executeJavaScript(code) : null; }, code);
    await until(() => win('!!(window.__wbTest && window.__wbTest.state.tabs.length)').catch(() => false), 8000, 'the private window'); await sleep(700);
    await t.main((_, url) => { [...global.__bifrost.registry.windows.values()].find((w) => w.isPrivate).send('open-url', { url }); }, site.url + '/private.html');
    await until(() => win('[...document.querySelectorAll(".tab img")].some((i) => i.naturalWidth)'), 6000, 'its icon');
    await run('/private.html', 'go()'); await sleep(300);
    await t.main((_, url) => { [...global.__bifrost.registry.windows.values()].find((w) => w.isPrivate).send('open-url', { url }); }, site.url + '/a.html');
    await until(() => win('[...document.querySelectorAll(".m-art img")].some((i) => i.naturalWidth)'), 5000, 'the picture of what plays');
    await t.main(({ session }) => session.defaultSession.flushStorageData()); await sleep(1500);
    const left = (under = '') => t.main(({ app }, under) => {
      const fs = global.__require('node:fs'), path = global.__require('node:path'), out = [];
      const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); try { if (e.isDirectory()) walk(p); else if (e.isFile() && fs.readFileSync(p).includes('privatething')) out.push(p); } catch { /* in use */ } } };
      walk(path.join(app.getPath('userData'), under));
      return out;
    }, under);
    assert(!(await left()).length, 'left on disk: ' + await left());
    await set('tabs.confirmCloseWindow', false);   // (its question about closing several tabs)
    await t.main(() => { [...global.__bifrost.registry.windows.values()].find((w) => w.isPrivate).win.close(); });
    await until(() => t.main(() => global.__bifrost.registry.windows.size === 1), 5000, 'the private window to close');
    // (another window's icon is kept, where this looks; and goes with "Cached files")
    await open(site.url + '/private.html'); await sleep(1500);
    await t.main(({ session }) => session.defaultSession.flushStorageData());
    await until(async () => (await left('Cache')).length, 5000, 'an ordinary window’s icon in the cache');
    await t.main(() => global.__require('./clear-data').clear({ cache: true })); await sleep(700);
    assert(!(await left('Cache')).length, 'cached files cleared, and it’s still there: ' + await left('Cache'));
  });
} finally {
  x.close();
  const errs = (await t.pageLogs()).filter((l) => /pageerror|Uncaught/i.test(l));
  if (errs.length) console.log('page errors:\n  ' + errs.slice(0, 10).join('\n  '));
  await t.close();
  site.stop();
}
process.exit(R.summary() ? 1 : 0);
