// Pages you watch, used as you would: pointing at a price, right-clicking “Sold out”, all of a page; then the page changes,
// and you're told, once, with what's different. As much of it is about what must not be told: ads, ages and counts, a page
// that asks you to sign in or whether you're human, a site that's down. (what the system would show: fixtures/fake-libnotify.c)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { launch, startSite, reporter, assert, sleep, xinput, ROOT, PROFILES, MAC, standIn } from './lib.mjs';

const R = reporter('watch');
const LIB = path.join(PROFILES, 'fake-libnotify-watch'), LOG = path.join(LIB, 'shown.jsonl'), CTL = path.join(LIB, 'ctl');
fs.mkdirSync(LIB, { recursive: true });
for (const f of [LOG, CTL]) fs.rmSync(f, { force: true });
let faked = MAC;
if (!MAC) try {
  const flags = execFileSync('pkg-config', ['--cflags', '--libs', 'gobject-2.0'], { encoding: 'utf8' }).trim().split(/\s+/);
  execFileSync('gcc', ['-shared', '-fPIC', '-o', path.join(LIB, 'libnotify.so.4'), path.join(ROOT, 'tests', 'fixtures', 'fake-libnotify.c'), ...flags]);
  faked = true;
} catch (e) { console.log('  (the stand-in for libnotify couldn’t be built, so toasts are looked at instead: ' + e.message.split('\n')[0] + ')'); }

// ------------------------------------------------------------------ a site whose pages change when told to
const S = { price: '$129.99', stock: 'Sold out', round: 2, grade: '—', news: '', seats: 0, list: ['Third', 'Second', 'First'], mode: 'ok' }, hits = {};
let n = 0;
const html = (res, title, body, { status = 200, headers = {} } = {}) => { res.writeHead(status, Object.assign({ 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }, headers)); res.end(`<!doctype html><meta charset=utf-8><title>${title}</title><body style="font:18px sans-serif;margin:40px;background:#fff;color:#222">${body}`); };
const QUOTES = ['Stay hungry', 'Less is more', 'Know thyself', 'Carpe diem', 'Time flies'];
const site = await startSite(undefined, { routes: { match(req, res, url) {
  const p = url.pathname;
  hits[p] = (hits[p] || 0) + 1;
  if (S.mode === 'human') return html(res, 'Just a moment...', '<h1>Checking your browser</h1><p>Verify you are human by completing the action below.</p>', { status: 403 });
  if (S.mode === 'down') return html(res, 'Error', '<h1>503 Service Unavailable</h1>', { status: 503 });
  if (p === '/shop') return html(res, 'Blue headphones', `<nav><a href=/shop>Shop</a> <a href=/pairings>Pairings</a></nav><h1>Blue headphones</h1><p id=words>Wireless, with a case that charges.</p><p>Price <b id=price>${S.price}</b> <button id=stock${S.stock === 'Sold out' ? ' disabled' : ''}>${S.stock}</button></p><p>${1200 + 7 * ++n} people viewed this today</p><p>Updated ${n} minutes ago</p>`);
  if (p === '/pairings') return html(res, 'Postings', `<h1>Millard Classic</h1><ul id=rounds>${Array.from({ length: S.round }, (_, i) => `<li><a href=/round/${i + 1}>Round ${i + 1}</a></li>`).join('')}</ul><p class=ad>${QUOTES[++n % 5]}</p><p>${900 + n * 3} views</p>${S.news ? `<p>${S.news}</p>` : ''}`);
  if (p === '/login') { if (req.method === 'POST' || url.searchParams.get('as')) { res.writeHead(302, { 'set-cookie': 'who=tamil; Path=/', location: '/grades' }); return res.end(); } return html(res, 'Sign in', '<h1>Sign in</h1><form method=post action=/login><input name=u> <input type=password name=p> <button>Sign in</button></form>'); }
  if (p === '/grades') { if (!/who=tamil/.test(req.headers.cookie || '')) { res.writeHead(302, { location: '/login?next=/grades' }); return res.end(); } return html(res, 'Grades', `<h1>Grades</h1><table><tr><th>Work</th><th>Score</th><th>Out of</th></tr><tr><td>Homework 4</td><td>91</td><td>100</td></tr><tr><td>Homework 5</td><td id=g>${S.grade}</td><td>100</td></tr></table>`); }
  if (p === '/search') { if (req.method === 'POST') return html(res, 'Results', `<h1>Results</h1><ul><li id=r><span>CS 37300: ${S.seats} seats</span></li><li><span>MA 26100: 3 seats</span></li></ul><script>setInterval(()=>fetch('/seats.txt').then(r=>r.text()).then(t=>{document.querySelector('#r span').textContent='CS 37300: '+t+' seats'}),200)</script>`); return html(res, 'Search', '<h1>Search</h1><form method=post><input name=q value=cs> <button id=go>Search</button></form>'); }
  if (p === '/seats.txt') { res.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' }); return res.end(String(S.seats)); }
  if (p === '/pushy') return html(res, 'Pushy', `<h1>Pushy</h1><p id=q>${S.price}</p><video src=/clip.webm autoplay></video><script>addEventListener('beforeunload',e=>{e.preventDefault();e.returnValue='x'});alert('hi');confirm('sure?');window.open('/shop');Notification.requestPermission();location.href='/get.zip'</script>`);
  if (p === '/get.zip') { res.writeHead(200, { 'content-type': 'application/zip', 'content-disposition': 'attachment; filename=get.zip' }); return res.end('PK'); }
  if (p === '/news') return html(res, 'Announcements', `<h1>Announcements</h1><ul>${S.list.map((v) => `<li class=item><a href=/news/${v}>${v} announcement</a> <small>${++n} views</small></li>`).join('')}</ul>`);
  // (a page whose script never lets go)
  if (p === '/stuck') return html(res, 'Stuck', '<h1>Stuck</h1><script>setTimeout(()=>{for(;;);},300)</script>');
  // (one you have to be signed in for)
  if (p === '/syllabus.pdf' && !/who=tamil/.test(req.headers.cookie || '')) { res.writeHead(403, { 'content-type': 'text/html' }); return res.end('<h1>Not signed in</h1>'); }
  if (p === '/syllabus.pdf') { res.writeHead(200, { 'content-type': 'application/pdf', 'cache-control': 'no-store' }); return res.end('%PDF-1.4 ' + S.round + ' '.repeat(900)); }
  return false;
} } });

const x = xinput();
let t = null;
const start = async (o = {}) => { t = await launch(Object.assign({ profile: 'watch', env: Object.assign({ BIFROST_WATCH_PACE: '0.02' }, faked ? { LD_LIBRARY_PATH: LIB, FAKE_NOTIFY_LOG: LOG, FAKE_NOTIFY_CTL: CTL } : {}) }, o)); if (MAC) await standIn(t, LOG, CTL); await sleep(1200); };
const until = async (fn, ms, label) => { const end = Date.now() + 3 * ms; let v; while (Date.now() < end) { v = await fn(); if (v) return v; await sleep(80); } throw new Error('timed out waiting for ' + label); };
const open = (url) => t.main((_, url) => global.__bifrost.registry.lastFocused().send('open-url', { url }), url);
const goTo = async (p) => { await open(site.url + p); await until(() => t.guest(p, 'document.readyState==="complete"').catch(() => false), 8000, p); await until(() => t.ui((p) => { const s = window.__wbTest.state, w = s.workspaces.find((q) => q.id === s.activeWorkspaceId); return s.tabs.find((tb) => tb.id === w.activeTabId).url.includes(p); }, p), 3000, p + ' in front'); await sleep(250); };
const at = async (part, sel) => { const r = await t.guest(part, `(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, left: r.x, top: r.y }; })()`); const v = await t.ui((u) => { const tb = window.__wbTest.state.tabs.filter((q) => q.url.includes(u) && q.wv).pop(), b = tb.wv.getBoundingClientRect(); return { x: b.x, y: b.y }; }, part); return Object.assign(r, { x: r.x + v.x, y: r.y + v.y, left: r.left + v.x, top: r.top + v.y }); };
const inUi = (sel) => until(() => t.ui((sel) => { const e = document.querySelector(sel); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel), 5000, sel);
const click = async (p, b = 1) => { await x.move(p.x - 3, p.y - 2); await sleep(30); await x.click(p.x, p.y, b); };
const press = async (key, mods = []) => { for (const m of mods) await x.keyDown(m); await x.key(key); for (const m of [...mods].reverse()) await x.keyUp(m); };
const pane = () => until(() => t.ui(() => !!document.querySelector('.zap')), 4000, 'the pane to point with');
const box = () => t.ui(() => { const b = document.querySelector('.wt'); return b && { quote: b.querySelector('blockquote').textContent, on: b.querySelector('.wt-opt.on').dataset.type, opts: [...b.querySelectorAll('.wt-opt')].map((o) => o.dataset.type), num: (b.querySelector('.wt-num') || {}).value, every: b.querySelector('.wt-every').value, state: b.querySelector('.wt-state') ? b.querySelector('.wt-state').className.replace('wt-state', '').trim() : '', says: b.querySelector('.wt-state') ? b.querySelector('.wt-state').textContent : '' }; });
const boxed = async (state = 'ok') => { await until(box, 4000, 'the box'); return until(async () => { const b = await box(); return b && (!state || b.state === state) && !/…$/.test(b.says) && b; }, 12000, 'the first look (' + JSON.stringify(await box()) + ')'); };
const noBox = () => until(async () => !(await box()) && !(await t.ui(() => !!document.querySelector('.zap'))), 6000, 'the box to close');
const list = () => t.main(() => { const w = global.__bifrost.watcher; return w ? w.list() : []; });
const newest = async () => (await list())[0];
const shown = () => (fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.event === 'show') : []);
const tell = (line) => { fs.writeFileSync(CTL + '.tmp', line + '\n'); fs.renameSync(CTL + '.tmp', CTL); };
// (what's been told since, by the system or in the window)
const told = async () => (faked ? shown().map((e) => `${e.summary}: ${e.body}`) : t.main(() => global.toldYou || []));
const hear = () => t.main(() => { const w = global.__require('./watch').watcher(); w.init(); if (!global.toldYou) { global.toldYou = []; w.on('told', (e) => global.toldYou.push(`${e.title}: ${e.body}`)); } });
const next = async (from, ms, label) => until(async () => (await told())[from], ms, label);
// A look at one now, and what came of it.
// (one that's going on already would have begun before what's changed for it)
const look = async (id) => { await until(() => t.main((_, id) => !global.__bifrost.watcher.get(id).busy, id), 60000, 'the look before it'); const from = (await told()).length, r = await t.main((_, id) => global.__bifrost.watcher.now(id), id); return { state: r.state, changed: r.changed, told: (await told()).slice(from) }; };
const settled = (id) => until(() => t.main((_, id) => !global.__bifrost.watcher.get(id).settling, id), 20000, 'its first looks');
const bell = () => t.ui(() => { const b = document.querySelector('[data-tb="watching"]'); return b && !b.hidden ? b.querySelector('.tb-badge').textContent : null; });
const here = () => t.ui(() => { const b = document.querySelector('.addr-btn.watchb'); return !!b && !b.hidden; });
const stopAll = () => t.main(() => { const w = global.__bifrost.watcher; if (w) for (const one of [...w.all.values()]) w.remove(one.id); });
const page = (code) => t.guest('bifrost://watching', code);

try {
  await start({ args: [site.url + '/shop'] });

  await R.step('nothing of it is there till there’s something to watch', async () => {
    assert(await t.main(() => !global.__bifrost.watcher), 'the watcher’s been made');
    assert(await bell() === null && !(await here()), 'a bell with nothing watched');
    await hear();
  });

  await R.step('Alt+Shift+W, a click on the price, Watch: the light’s on what a click takes, and Bifrost has read it by itself before you say so', async () => {
    await press('w', ['Alt_L', 'Shift_L']); await pane();
    const p = await at('/shop', '#price');
    await x.move(p.x - 60, p.y - 40); await sleep(60); await x.move(p.x, p.y);
    const lit = await until(() => t.ui(() => { const b = document.querySelector('.zap-box.main'); if (b.classList.contains('off')) return null; const r = b.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }), 3000, 'the light');
    await sleep(250);
    const now = await t.ui(() => { const r = document.querySelector('.zap-box.main').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    assert(Math.abs(now.x - (p.left - 3)) < 4 && Math.abs(now.y - (p.top - 3)) < 4 && Math.abs(now.w - (p.w + 6)) < 6, 'the light isn’t on the price: ' + JSON.stringify([lit, now, p]));
    await click(p);
    const b = await boxed();
    assert(b.quote === '$129.99' && b.on === 'any' && b.opts.join() === 'any,below,says,unsays' && b.num === '$129.99' && b.every === '15', 'the box: ' + JSON.stringify(b));
    await x.key('Return'); await noBox();
    const w = await until(newest, 5000, 'it to be watched');
    assert(w.kind === 'part' && w.now === '$129.99' && w.title === 'Blue headphones' && w.state === 'ok', 'watched: ' + JSON.stringify(w));
    assert(/Watching “\$129\.99”/.test(await t.ui(() => [...document.querySelectorAll('.toast')].map((e) => e.textContent).join())), 'nothing said it’s watched');
    await until(here, 3000, 'the bell in the address bar');
    assert(await bell() === null, 'the toolbar’s bell, before anything has changed');
  });

  await R.step('the price drops: you’re told once, by the system, with the old one and the new; a click on that opens the page as it is now, with the light on it', async () => {
    await goTo('/pairings');
    const from = (await told()).length, w = await newest();
    S.price = '$99.99';
    const said = await next(from, 40000, 'the notification');
    assert(said === 'Blue headphones: $129.99 → $99.99 (down 23%)', 'told: ' + said);
    await until(async () => await bell() === '1', 3000, 'the toolbar’s bell');
    await look(w.id); await look(w.id);
    assert((await told()).length === from + 1, 'told again: ' + (await told()).slice(from).join(' | '));
    if (faked) tell(`click ${shown().length}`); else await t.main((_, id) => global.__bifrost.watcher.open(id), w.id);
    await until(() => t.ui(() => { const s = window.__wbTest.state, v = s.workspaces.find((q) => q.id === s.activeWorkspaceId); return s.tabs.find((tb) => tb.id === v.activeTabId).url.includes('/shop'); }), 6000, 'the page in front');
    await until(() => t.guest('/shop', 'document.getElementById("price").textContent === "$99.99" && !!document.querySelector("bifrost-light")').catch(() => false), 8000, 'the page as it is now, lit');
    await until(async () => await bell() === null, 3000, 'the bell to go once you’ve seen it');
    assert(await t.ui(() => window.__wbTest.state.tabs.filter((tb) => tb.url.includes('/shop')).length) === 1, 'another tab was opened');
    await until(() => t.guest('/shop', '!document.querySelector("bifrost-light")'), 6000, 'the light to go out');
  });

  await R.step('what you’ve done in its tab stays when the page says it already', async () => {
    await t.guest('/shop', 'window.mine = 1');
    await t.main((_, id) => global.__bifrost.watcher.open(id), (await newest()).id);
    await sleep(700);
    assert(await t.guest('/shop', 'window.mine') === 1, 'the page was loaded again');
  });

  await R.step('right-click “Sold out” → Tell me when this changes; “It stops saying”, filled in already', async () => {
    await stopAll(); await goTo('/shop');
    const p = await at('/shop', '#stock');
    await click(p, 3);
    const mi = await until(() => t.ui(() => { const e = [...document.querySelectorAll('.menu-item')].find((m) => /Tell me when this changes/.test(m.textContent)); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + 40, y: r.y + r.height / 2 }; }), 4000, 'the menu');
    await click(mi);
    const b = await boxed();
    assert(b.quote === 'Sold out', 'picked: ' + b.quote);
    await click(await inUi('.wt-opt[data-type="unsays"]')); await sleep(150);
    assert((await box()).on === 'unsays' && await t.ui(() => document.querySelector('.wt-opt.on .field').value) === 'Sold out', 'not chosen');
    await x.key('Return'); await noBox();
    const w = await until(newest, 5000, 'it to be watched'), from = (await told()).length;
    assert(w.want.type === 'unsays' && w.want.text === 'Sold out', JSON.stringify(w.want));
    S.stock = 'Add to cart';
    assert(await next(from, 40000, 'the notification') === 'Blue headphones: “Sold out” is gone. Now: Add to cart', 'told: ' + (await told())[from]);
    S.stock = 'Sold out'; const back = await look(w.id);
    assert(!back.told.length && back.state === 'ok', 'told that it’s sold out again: ' + back.told);
    S.stock = 'Add to cart'; assert((await look(w.id)).told.length === 1, 'the second time it’s back isn’t told');
  });

  await R.step('goes below: not when it’s only lower, not when it’s higher, and again after it’s been back up', async () => {
    await stopAll(); S.price = '$129.99'; S.stock = 'Sold out'; await goTo('/shop?b');
    await press('w', ['Alt_L', 'Shift_L']); await pane(); await click(await at('/shop?b', '#price')); await boxed();
    await click(await inUi('.wt-opt[data-type="below"] .wt-num')); await sleep(200);
    for (const k of ['1', '0', '0']) await x.key(k);   // (what was there is selected)
    await sleep(80); assert((await box()).num === '100' && (await box()).on === 'below', JSON.stringify(await box()));
    await x.key('Return'); await noBox();
    const w = await until(newest, 5000, 'it to be watched');
    const at100 = async (v) => { S.price = v; return (await look(w.id)).told.join(); };
    assert(!(await at100('$119.99')) && !(await at100('$139.99')), 'told above it');
    assert(await at100('$99.50') === 'Blue headphones: $139.99 → $99.50 (down 29%)', 'told: ' + (await told()).pop());
    assert(!(await at100('$99.50')) && !(await at100('$109.00')), 'told again');
    assert(await at100('$98.00') === 'Blue headphones: $109.00 → $98.00 (down 10%)', 'told: ' + (await told()).pop());
  });

  await R.step('the keyboard alone: W takes all of the page, arrows go through what to be told of, Escape gives it up', async () => {
    await stopAll(); await goTo('/pairings');
    await press('w', ['Alt_L', 'Shift_L']); await pane(); await x.key('w');
    let b = await boxed();
    assert(b.quote === 'All of the page' && b.opts.join() === 'any,says,unsays', JSON.stringify(b));
    await t.ui(() => document.querySelector('.wt-opt.on input').focus()); await x.key('Down'); await sleep(120);
    assert((await box()).on === 'says', 'the arrow: ' + (await box()).on);
    await x.key('Escape'); await noBox();
    assert(!(await list()).length, 'watched all the same');
    // (nor is anything kept of what you didn't go on with)
    await until(() => t.main(() => global.__bifrost.watcher.trials.size === 0), 3000, 'the trial to be dropped');
  });

  await R.step('all of a page: other ads, ages and counts aren’t told; a new round is', async () => {
    await press('w', ['Alt_L', 'Shift_L']); await pane(); await x.key('w'); await boxed(); await x.key('Return'); await noBox();
    const w = await until(newest, 5000, 'it to be watched'); await settled(w.id);
    for (let i = 0; i < 4; i++) { const r = await look(w.id); assert(!r.told.length && r.state === 'ok', `look ${i + 1}: ` + JSON.stringify(r)); }
    S.round = 3; assert((await look(w.id)).told.join() === 'Postings: New: Round 3', 'told: ' + (await told()).pop());
    S.news = 'Round 4 is at 2:00 PM'; assert((await look(w.id)).told.join() === 'Postings: New: Round 4 is at 2:00 PM', 'told: ' + (await told()).pop());
    assert(!(await look(w.id)).told.length, 'and again');
  });

  await R.step('the newest of a list: another above it is told, and is the one watched from then on; one taken down isn’t news', async () => {
    await stopAll(); await goTo('/news');
    await press('w', ['Alt_L', 'Shift_L']); await pane(); await click(await at('/news', '.item a')); const b = await boxed();
    assert(b.quote === 'Third announcement', 'picked: ' + b.quote);
    await x.key('Return'); await noBox(); const w = await until(newest, 5000, 'it to be watched');
    assert(!(await look(w.id)).told.length, 'told of nothing new');
    S.list = ['Fourth', 'Third', 'Second']; assert((await look(w.id)).told.join() === 'Announcements: New at the top: Fourth announcement', 'told: ' + (await told()).pop());
    assert((await newest()).now === 'Fourth announcement', 'now: ' + (await newest()).now);
    S.list = ['Third', 'Second', 'First']; assert(!(await look(w.id)).told.length, 'told of one that was there before');
    S.list = ['Fifth', 'Third', 'Second']; assert((await look(w.id)).told.join() === 'Announcements: New at the top: Fifth announcement', 'told: ' + (await told()).pop());
  });

  await R.step('signed out, asked whether you’re human, or down: never taken for a change, and said when it stays that way; signed in again, it goes on', async () => {
    await stopAll(); S.grade = '—'; await open(site.url + '/login?as=1'); await until(() => t.guest('/grades', 'document.readyState==="complete"').catch(() => false), 8000, 'the grades'); await sleep(300);
    const p = await at('/grades', '#g'); await click(p, 3);
    await click(await until(() => t.ui(() => { const e = [...document.querySelectorAll('.menu-item')].find((m) => /Tell me when this changes/.test(m.textContent)); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + 40, y: r.y + r.height / 2 }; }), 4000, 'the menu'));
    await boxed(); await x.key('Return'); await noBox();
    const w = await until(newest, 5000, 'it to be watched');
    await t.main(async (_, url) => { await global.__bifrost.mainSession.cookies.remove(url, 'who'); }, site.url);
    const from = (await told()).length;
    await t.main((_, id) => { const w = global.__bifrost.watcher; w.get(id).next = 0; w.plan(); }, w.id);
    const said = await next(from, 20000, 'word that it can’t be read');
    assert(said === 'Grades: Bifrost can’t watch it: it asks you to sign in. Open it and sign in, and Bifrost goes on watching.', said);
    assert(await until(bell, 3000, 'the bell') === '!', 'the bell: ' + await bell());
    await t.main(async (_, url) => { await global.__bifrost.mainSession.cookies.set({ url, name: 'who', value: 'tamil' }); }, site.url);
    S.grade = '95'; assert((await look(w.id)).told.join() === 'Grades: — → 95', 'told: ' + (await told()).pop());
    for (const mode of ['human', 'down']) { S.mode = mode; S.grade = '12'; const r = await look(w.id); assert(!r.told.length && r.state === mode, mode + ': ' + JSON.stringify(r)); S.mode = 'ok'; S.grade = '95'; assert((await look(w.id)).state === 'ok', 'not ok after ' + mode); }
  });

  await R.step('what’s only there after a search is watched in its own tab, as it happens there', async () => {
    await stopAll(); await goTo('/search'); await t.guest('/search', 'document.getElementById("go").click()'); await until(() => t.guest('/search', 'document.title==="Results"').catch(() => false), 5000, 'the results'); await sleep(300);
    await press('w', ['Alt_L', 'Shift_L']); await pane(); await click(await at('/search', '#r span'));
    const b = await until(async () => { const v = await box(); return v && v.every === '0' && v; }, 15000, 'it to turn to the tab');
    assert(/isn’t there when Bifrost opens the page by itself\. So it’s watched in this tab/.test(b.says) && b.num === '0', JSON.stringify(b));
    await x.key('Return'); await noBox();
    const posts = hits['/search'], from = (await told()).length;
    S.seats = 2;
    assert(await next(from, 15000, 'the notification') === 'Results: CS 37300: 0 seats → 2 seats', 'told: ' + (await told())[from]);
    assert(hits['/search'] === posts, 'the page was loaded again');
  });

  await R.step('a page out of sight opens nothing, asks nothing, plays nothing, saves nothing, isn’t in your history, and is gone after', async () => {
    await stopAll(); S.price = '$129.99';
    const before = await t.main(({ BrowserWindow }) => ({ wins: BrowserWindow.getAllWindows().length, tabs: global.__bifrost.registry.allTabs().length }));
    const got = await t.main((_, url) => global.__require('./watch-look').look(url, {}), site.url + '/pushy');
    assert(got.page && got.page.lines.includes('$129.99'), JSON.stringify(got).slice(0, 300));
    await sleep(500);
    const after = await t.main(({ BrowserWindow, webContents }) => ({ wins: BrowserWindow.getAllWindows().length, tabs: global.__bifrost.registry.allTabs().length, out: webContents.getAllWebContents().filter((w) => w.__bifrostOut).length, downloads: global.__bifrost.downloads.list().length, history: global.__bifrost.db.db.prepare("SELECT COUNT(*) AS n FROM urls WHERE url LIKE '%/pushy'").get().n }));
    assert(after.wins === before.wins && after.tabs === before.tabs && after.out === 0 && after.downloads === 0 && Number(after.history) === 0, JSON.stringify([before, after]));
    assert(!(await t.ui(() => !!document.querySelector('.dialog'))) && !hits['/clip.webm'], 'a dialog, or its video');
  });

  await R.step('a page that’s stuck, one taken off the list while it’s being looked at, and two stopped one after the other', async () => {
    await stopAll();
    const t0 = Date.now(), got = await t.main((_, url) => global.__require('./watch-look').look(url, { most: 5000 }), site.url + '/stuck');
    assert((got.error || !got.page) && Date.now() - t0 < 25000, JSON.stringify(got).slice(0, 200));
    await until(() => t.main(({ webContents }) => webContents.getAllWebContents().filter((w) => w.__bifrostOut).length === 0), 8000, 'it to be gone');
    const r = await t.main(async (_, url) => {
      const w = global.__bifrost.watcher, nap = (ms) => new Promise((r) => setTimeout(r, ms)), db = global.__bifrost.db.db;
      const add = (name) => { const base = { snap: { lines: ['$1.00'], at: [0], places: ['p'], plain: '$1.00', time: Date.now() }, url, password: false, size: 60, v: 1, s: '$1.00', had: false, page: { lines: ['Blue headphones'] }, near: [] }; const data = { title: name, kind: 'part', pick: { steps: [{ ways: ['#price'], kind: 'page' }], tag: 'b', label: '', heading: '', text: '$1.00', around: [] }, look: '', want: { type: 'any' }, every: 1440, width: 1280, height: 900, state: 'ok', next: Date.now() + 8e7 }; const row = w.q.add.get(Date.now(), url, JSON.stringify(data), JSON.stringify(base)); w.all.set(Number(row.id), Object.assign(data, { id: Number(row.id), created: Date.now(), url, unseen: 0 })); return Number(row.id); };
      const a = add('One'), b = add('Two'), c = add('Three'), n = global.toldYou.length;
      w.now(a); await nap(300); w.remove(a); await nap(9000);
      const after = { told: global.toldYou.slice(n), rows: Number(db.prepare('SELECT COUNT(*) AS n FROM watch_changes WHERE watch_id = ?').get(a).n) };
      w.remove(b); w.remove(c); w.undoRemove(b);
      return Object.assign(after, { titles: w.list().map((v) => v.title) });
    }, site.url + '/shop');
    assert(!r.told.length && r.rows === 0, 'told of one that was stopped: ' + JSON.stringify(r));
    assert(r.titles.join() === 'Two', 'the one brought back: ' + r.titles);
  });

  await R.step('the bells: this page’s says how it’s going; the toolbar’s lists what’s changed, and is quiet once you’ve seen it', async () => {
    await stopAll(); S.price = '$129.99'; await goTo('/shop?c');
    await press('w', ['Alt_L', 'Shift_L']); await pane(); await click(await at('/shop?c', '#price')); await boxed(); await x.key('Return'); await noBox();
    const w = await until(newest, 5000, 'it to be watched');
    await click(await inUi('.addr-btn.watchb'));
    const says = await until(() => t.ui(() => { const p = document.querySelector('.wl.here'); return p && p.textContent; }), 3000, 'its box');
    assert(/\$129\.99Tells you when anything changes\. Look/.test(says), says);
    await x.key('Escape'); await sleep(250);
    await goTo('/pairings'); S.price = '$89.00'; await look(w.id);
    await click(await inUi('[data-tb="watching"]'));
    const row = await until(() => t.ui(() => { const r = document.querySelector('.wl-row.news'); return r && r.textContent; }), 3000, 'the list');
    assert(/^Blue headphones\$129\.99 → \$89\.00 \(down 32%\)just now/.test(row), row);
    await click(await inUi('.wl-row.news'));
    await until(() => t.guest('/shop?c', 'document.getElementById("price").textContent === "$89.00"').catch(() => false), 8000, 'the page');
    await until(async () => await bell() === null, 3000, 'the bell to go');
  });

  await R.step('Watching: look now, pause, change, rename, leave out, stop, and back', async () => {
    await stopAll(); S.round = 3; S.news = ''; await goTo('/pairings');
    await press('w', ['Alt_L', 'Shift_L']); await pane(); await x.key('w'); await boxed(); await x.key('Return'); await noBox();
    const w = await until(newest, 5000, 'it to be watched'); await settled(w.id);
    S.round = 4; await look(w.id);
    await t.ui(() => window.__wbTest.command('openWatching'));
    await until(() => page('document.querySelectorAll(".wa").length === 1 && /New: Round 4/.test(document.querySelector(".wa-change.new").textContent)').catch(() => false), 6000, 'its card, with what’s new');
    await t.shot('watching-page');
    const doing = () => page('document.querySelector(".wa-doing").textContent');
    const button = (re, sel = '.wa-do .btn') => page(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find((e) => ${re}.test(e.textContent)); if (!b) return false; b.click(); return true; })()`);
    const more = async (re) => { await page('document.querySelector(".wa-do .icon-btn").click()'); await until(() => page('!!document.querySelector(".menu-item")'), 3000, 'the menu'); assert(await button(re, '.menu-item'), 'not in the menu: ' + re); };
    S.round = 5; await button('/Look now/'); await until(() => page('/New: Round 5/.test(document.querySelector(".wa-change").textContent)'), 15000, 'the look');
    await more('/^Pause/'); await until(async () => await doing() === 'Paused.', 3000, 'it to pause');
    const h = hits['/pairings']; await sleep(1500); assert(hits['/pairings'] === h && (await newest()).paused, 'looked at while paused');
    await more('/Go on watching/'); await until(async () => /^Look/.test(await doing()), 5000, 'it to go on');
    await button('/Change/'); await until(() => page('!!document.querySelector(".wt")'), 3000, 'the box');
    await page('(() => { const o = document.querySelector(".wt-opt[data-type=says]"); o.querySelector("input[type=radio]").click(); o.querySelector(".field").value = "Round 7"; document.querySelector(".wt-every").value = "60"; document.querySelector(".wt-go").click(); })()');
    await until(async () => { const v = await newest(); return v.want.type === 'says' && v.want.text === 'Round 7' && v.every === 60; }, 3000, 'it to be changed');
    S.round = 6; assert(!(await look(w.id)).told.length, 'told of round 6'); S.round = 7; assert((await look(w.id)).told.join() === 'Postings: It says “Round 7” now', 'told: ' + (await told()).pop());
    await t.main((_, id) => global.__bifrost.watcher.set(id, { want: { type: 'any' } }), w.id);
    S.news = 'Lunch is served'; assert((await look(w.id)).told.length === 1, 'the news isn’t told');
    await until(() => page('/Lunch/.test(document.querySelector(".wa-change").textContent)'), 3000, 'it on the page'); await page('document.querySelector(".wa-change .icon-btn").click()');
    await until(async () => (await newest()).quiet > 0, 3000, 'it to be left out');
    S.news = 'Dinner is served'; assert(!(await look(w.id)).told.length, 'told of what’s left out');
    S.round = 8; assert(/Round 8/.test((await look(w.id)).told.join()), 'the rest isn’t told any more');
    await more('/Stop watching/'); await until(async () => !(await list()).length, 3000, 'it to stop');
    await until(() => page('/Nothing’s being watched/.test(document.body.textContent)'), 3000, 'the empty page');
    await page('[...document.querySelectorAll(".toast button")].find((b) => b.textContent === "Undo").click()');
    const back = await until(newest, 3000, 'it to be back');
    assert(back.title === 'Postings' && back.many >= 4, JSON.stringify(back));
  });

  await R.step('switched off, nothing is looked at; asked for, it still is', async () => {
    const w = await newest();
    await t.main(() => global.__bifrost.settings.set('watching.enabled', false));
    await t.main((_, id) => { const v = global.__bifrost.watcher; v.get(id).next = 0; v.plan(); }, w.id);
    const h = hits['/pairings']; await sleep(1200); assert(hits['/pairings'] === h, 'looked at');
    await until(() => page('!document.querySelector(".wa-off").hidden'), 3000, 'the page to say so');
    await look(w.id); assert(hits['/pairings'] > h, 'not looked at when asked');
    await t.main(() => global.__bifrost.settings.set('watching.enabled', true));
  });

  await R.step('a file (a PDF), behind a sign-in: a new one is told', async () => {
    await stopAll(); await open(site.url + '/login?as=1'); await until(() => t.guest('/grades', 'document.readyState==="complete"').catch(() => false), 8000, 'signed in'); await goTo('/syllabus.pdf');
    await press('w', ['Alt_L', 'Shift_L']);
    const b = await boxed(); assert(b.quote === 'The file' && b.opts.join() === 'any', JSON.stringify(b));
    await x.key('Return'); await noBox();
    const w = await until(newest, 5000, 'it to be watched'); assert(!(await look(w.id)).told.length, 'told of the same file');
    S.round = 1; assert(/The file is a new one/.test((await look(w.id)).told.join()), 'a new one isn’t told');
  });

  await R.step('a private window watches nothing', async () => {
    const r = await t.main(async () => { const w = global.__require('./watch').watcher(); const f = global.__bifrost.registry.allTabs().find((q) => /^http/.test(q.tab.url) && q.tab.wcId != null); return w.call(global.__require('electron').webContents.fromId(f.tab.wcId), { isPrivate: true }, { do: 'start' }); });
    assert(r && r.isPrivate, JSON.stringify(r));
  });

  await R.step('started again, it goes on, and what changed while Bifrost was closed is told', async () => {
    await stopAll(); S.price = '$129.99'; await goTo('/shop?d');
    await press('w', ['Alt_L', 'Shift_L']); await pane(); await click(await at('/shop?d', '#price')); await boxed(); await x.key('Return'); await noBox();
    await until(newest, 5000, 'it to be watched');
    const errors = (await t.pageLogs()).filter((l) => /pageerror/.test(l) && !/127\.0\.0\.1/.test(l)).concat(t.logs.filter((l) => /\[watch\]|TypeError|ReferenceError/.test(l)));
    assert(!errors.length, errors.slice(0, 5).join('\n'));
    await t.close(); await sleep(500);
    S.price = '$79.00';
    const from = faked ? shown().length : 0;
    await start({ fresh: false, args: [] }); if (!faked) await hear();
    assert(await next(from, 45000, 'the notification') === 'Blue headphones: $129.99 → $79.00 (down 39%)', 'told: ' + (await told())[from]);
    await until(async () => await bell() === '1', 4000, 'the bell');
  });

  await R.step('the launcher finds it by other words for it; where nothing on the system shows notifications, Bifrost says it itself', async () => {
    await t.ui(() => window.__wbTest.command('launcher')); await sleep(500);
    for (const c of 'notify') await x.key(c);
    const rows = await until(async () => { const r = await t.ui(() => [...document.querySelectorAll('.launcher .rrow')].map((e) => e.textContent)); return r.some((v) => /^Watch this page/.test(v)) && r; }, 4000, 'it in the launcher');
    assert(rows.filter((v) => /watch/i.test(v)).length === 1, rows.join(' | '));
    await x.key('Escape'); await sleep(200);
    if (faked) fs.writeFileSync(CTL + '.none', '');
    S.price = '$74.00';
    try {
      const w = await newest(); await t.main((_, id) => global.__bifrost.watcher.now(id), w.id);
      if (faked) await until(() => t.ui(() => [...document.querySelectorAll('.toast')].some((e) => /^Blue headphones: \$79\.00 → \$74\.00 \(down 6%\)Show/.test(e.textContent.trim()))), 4000, 'it said in the window (' + await t.ui(() => [...document.querySelectorAll('.toast')].map((e) => e.textContent).join(' | ')) + ')');
    } finally { fs.rmSync(CTL + '.none', { force: true }); }
  });
} finally {
  const failed = R.summary();
  x.close();
  if (t) await t.close();
  site.stop();
  process.exit(failed ? 1 : 0);
}
