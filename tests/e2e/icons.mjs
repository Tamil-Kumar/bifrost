// The icons of sites and extensions: in the tabs, the launcher and the toolbar, each its own and none of them lost.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { launch, startSite, reporter, assert, sleep, xinput } from './lib.mjs';

const R = reporter('icons');
// A square of one color, as a PNG.
function png(size, [r, g, b]) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const o = Buffer.alloc(12 + data.length); o.writeUInt32BE(data.length, 0); o.write(type, 4, 'latin1'); data.copy(o, 8); o.writeUInt32BE(crc(o.subarray(4, 8 + data.length)), 8 + data.length); return o; };
  const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; head[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: size }, () => [r, g, b]).flat())]);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(Buffer.concat(Array(size).fill(row)))), chunk('IEND', Buffer.alloc(0))]);
}
const RED = [220, 30, 30], BLUE = [30, 60, 220], GREEN = [20, 170, 60], GOLD = [230, 180, 20];
const asked = [];
const image = (size, color, headers = {}) => (q, r) => { asked.push(`${q.headers.host.split(':')[0]}${q.url} ${q.headers.cookie || ''}`); r.writeHead(200, { 'content-type': 'image/png', ...headers }); r.end(png(size, color)); };
const page = (title, icon, body = '') => (q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'set-cookie': 'in=yes; Path=/' }); r.end(`<!doctype html><title>${title}</title>${icon ? `<link rel="icon" href="${icon}">` : ''}<body><h1>${title}</h1>${body}</body>`); };
const fail = { n: 0 };
// Each name.localhost is a site of its own here.
const sites = {
  red: { '/': page('Red', '/red.png'), '/red.png': image(192, RED) },
  blue: { '/': (q, r) => setTimeout(() => page('Blue', '/blue.png')(q, r), 500), '/blue.png': image(256, BLUE) },
  // (gives its icon to its own pages only, as many servers do)
  own: { '/': page('Own', '/own.png'), '/own.png': image(32, GREEN, { 'cross-origin-resource-policy': 'same-origin' }) },
  // (…and only to somebody signed in)
  member: { '/': page('Member', '/m.png'), '/m.png': (q, r) => (/in=yes/.test(q.headers.cookie || '') ? image(32, GOLD)(q, r) : (r.writeHead(403), r.end())) },
  flaky: { '/': page('Flaky', '/f.png'), '/f.png': (q, r) => { if (fail.n++ < 2) { r.writeHead(503); return r.end(); } return image(32, GREEN)(q, r); } },
  nosy: { '/': page('Nosy') },
  drawn: { '/': page('Drawn', 'data:image/png;base64,' + Buffer.concat([png(64, GOLD), Buffer.alloc(3000)]).toString('base64')) },
  // (its pages send you to sign in somewhere else)
  course: { '/': (q, r) => { if (/in=yes/.test(q.headers.cookie || '') || /\?ok/.test(q.url)) return page('Course', '/c.png')(q, r); r.writeHead(302, { location: `http://login.localhost:${q.headers.host.split(':')[1]}/sso/signin` }); return r.end(); }, '/c.png': image(96, GREEN) },
  login: { '/sso/signin': (q, r) => page('Sign in', `http://${q.headers.host}/login.png`)(q, r), '/login.png': image(256, BLUE) },
};
const site = await startSite(undefined, { routes: { match: (q, r, url) => { const s = sites[q.headers.host.split('.')[0]]; if (!s) return false; const fn = s[url.pathname]; if (fn) return fn(q, r); r.writeHead(404); return r.end(); } } });
const U = (name, p = '/') => `http://${name}.localhost:${site.port}${p}`;

let t = await launch({ profile: 'icons', fresh: true, args: [site.url + '/a.html'], width: 1200, height: 800 });
const x = xinput();
await sleep(2000);
const until = async (fn, ms, label) => { const end = Date.now() + 3 * ms; let last; while (Date.now() < end) { last = await fn(); if (last) return last; await sleep(80); } throw new Error('timed out waiting for ' + label + ': ' + JSON.stringify(last)); };
const here = () => t.ui(() => { const S = window.__wbTest.state, w = S.workspaces.find((x) => x.id === S.activeWorkspaceId), tb = S.tabs.find((x) => x.id === w.activeTabId); return { title: tb.title, url: tb.url, loading: !!tb.loading }; });
const go = (u) => t.ui((u) => { const S = window.__wbTest.state, w = S.workspaces.find((x) => x.id === S.activeWorkspaceId), tb = S.tabs.find((x) => x.id === w.activeTabId); tb.wv.loadURL(u).catch(() => {}); }, u);
const at = (title) => until(async () => { const h = await here(); return h.title === title && !h.loading; }, 6000, 'the page ' + title);
const open = async (u, title) => { await go(u); await at(title); };
// What's drawn in a box for an icon: 'picture' (one that's there), or the letter.
const SEEN = `(el) => { if (!el) return 'nothing'; const i = el.querySelector('img'); return i ? (i.complete && i.naturalWidth ? 'picture ' + i.src : 'empty ' + i.src) : 'letter ' + el.textContent; }`;
const tabIcon = () => t.ui(`(() => { const S = window.__wbTest.state, w = S.workspaces.find((x) => x.id === S.activeWorkspaceId); return (${SEEN})(document.querySelector('.tab[data-id="' + w.activeTabId + '"] .fbox')); })()`);
const rowIcon = async (text, title) => {
  await t.ui((text) => window.__wbTest.command('launcher', { text }), text);
  const r = await until(() => t.ui(`(() => { const r = [...document.querySelectorAll('.launcher .rrow')].find((r) => r.querySelector('.fbox') && r.querySelector('.r-title').textContent === ${JSON.stringify(title)}); if (!r) return ''; const s = (${SEEN})(r.querySelector('.fbox')); return /^empty/.test(s) ? '' : s; })()`), 4000, 'the row ' + title);
  for (let i = 0; i < 3 && await t.ui(() => !!document.querySelector('.launcher-layer:not(.closing)')); i++) { await x.key('Escape'); await sleep(300); }
  return r;
};
const stored = (host) => t.main((_, h) => { const r = global.__bifrost.db.siteIcon(h); return r && r.data ? r.source.replace(/^.*\/\//, '') : null; }, host);

try {
  await R.step('going on quickly to another site doesn’t leave its icon on the one you left', async () => {
    await open(U('red'), 'Red'); await go(U('blue')); await at('Blue'); await sleep(2500);
    const red = await stored('red.localhost'), blue = await stored('blue.localhost');
    assert(blue && /^blue\./.test(blue), 'Blue has ' + blue);
    assert(!red || /^red\./.test(red), 'Red has ' + red);
    await open(U('red'), 'Red'); await sleep(1500);
    assert(/^red\./.test(await stored('red.localhost') || ''), 'Red has its own after another visit: ' + await stored('red.localhost'));
  });
  await R.step('a site that gives its icon only to its own pages, or only signed in, has it in the tab and the launcher', async () => {
    for (const [n, title] of [['own', 'Own'], ['member', 'Member']]) {
      await open(U(n), title); await sleep(1200);
      const tab = await tabIcon(), row = await rowIcon(title.toLowerCase(), title);
      assert(/^picture/.test(tab), `${title}’s tab shows ${tab}`);
      await open(site.url + '/b.html', 'Page B');
      assert(/^picture/.test(row), `${title}’s row shows ${row}`);
    }
    // (asked for too early, before the site had one: it's there as soon as it is)
    const late = await rowIcon('red', 'Red'), blue = await rowIcon('blue', 'Blue');
    assert(/^picture/.test(late) && /^picture/.test(blue), `Red’s row shows ${late}, Blue’s ${blue}`);
  });
  await R.step('an icon that didn’t come the first time comes later', async () => {
    await open(U('flaky'), 'Flaky');
    await until(async () => /^picture/.test(await tabIcon()), 12000, 'the icon');
  });
  await R.step('back and forward to another site: its icon is back with it', async () => {
    await open(U('red'), 'Red'); await until(async () => /red\.png|red\.localhost/.test(await tabIcon()), 3000, 'Red’s');
    await open(U('blue'), 'Blue'); await until(async () => /blue/.test(await tabIcon()), 3000, 'Blue’s');
    await t.ui(() => window.__wbTest.command('back')); await at('Red'); await sleep(900);
    assert(/^picture .*red/.test(await tabIcon()), 'back on Red: ' + await tabIcon());
    await t.ui(() => window.__wbTest.command('forward')); await at('Blue'); await sleep(900);
    assert(/^picture .*blue/.test(await tabIcon()), 'forward on Blue: ' + await tabIcon());
  });
  await R.step('looked up without your sign-in, a site doesn’t get the sign-in page’s icon', async () => {
    const r = await t.main((_, u) => { const I = global.__require('./icons'); return I.schedule(I.siteKey(u), u, null).then((b) => (b ? b.source : null)); }, U('course'));
    assert(!r || /course/.test(r), 'got ' + r);
  });
  await R.step('a page can’t ask Bifrost for icons (where you’ve been, or another site’s pictures); its own pages can', async () => {
    const src = encodeURIComponent(U('red', '/red.png?by=page')), red = encodeURIComponent(U('red'));
    await open(U('nosy'), 'Nosy'); asked.length = 0;
    const r = await t.guest('nosy.localhost', `Promise.all(['ui/_/icon?src=${src}', 'history/_/icon?src=${src}', 'newtab/_/favicon?cached=1&url=${red}', 'ui/_/favicon?url=${red}'].map((a) => new Promise((ok) => { const i = new Image(); i.onload = () => ok('had it'); i.onerror = () => ok('no'); i.src = 'bifrost://' + a; })).concat(fetch('bifrost://newtab/').then((r) => r.text()).then((x) => 'had it: ' + x.slice(0, 90), () => 'no')))`);
    assert(r.every((x) => x === 'no') && !asked.some((a) => /by=page/.test(a)), JSON.stringify(r) + ' ' + asked.join(' | '));
    await go('bifrost://history/'); await sleep(2000);
    const rows = await t.guest('bifrost://history', `[...document.querySelectorAll('.li')].map((e) => [e.textContent.trim().slice(0, 60), (${SEEN})(e.querySelector('.fbox'))])`);
    const row = rows.find((x) => /Red/.test(x[0]));
    assert(row && /^picture bifrost:.*favicon/.test(row[1]), JSON.stringify(rows).slice(0, 500));
  });
  await R.step('an icon the page draws itself is still there when the tab’s put back after a restart', async () => {
    await open(U('drawn'), 'Drawn'); await sleep(1200);
    assert(/^picture/.test(await tabIcon()), 'there: ' + await tabIcon());
    await t.ui((u) => window.__wbTest.command('newTab', { url: u }), site.url + '/a.html'); await sleep(2500);
    await t.close();
    t = await launch({ profile: 'icons', fresh: false, width: 1200, height: 800 }); await sleep(3000);
    const all = await t.ui(`[...document.querySelectorAll('.tab')].map((e) => [e.textContent.trim().slice(0, 20), (${SEEN})(e.querySelector('.fbox')).slice(0, 40)])`);
    const d = all.find((r) => /Drawn/.test(r[0]));
    assert(d && /^picture/.test(d[1]), JSON.stringify(all));
  });
  await R.step('extensions: whatever kind of picture their icon is, in the toolbar, its menu and the tab of a page of theirs', async () => {
    const dir = fs.mkdtempSync(path.join(process.env.HOME, 'icons-ext-')), ids = {};
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" fill="#c33"/></svg>';
    const ico = (() => { const p = png(32, GOLD), h = Buffer.alloc(22); h.writeUInt16LE(1, 2); h.writeUInt16LE(1, 4); h[6] = 32; h[7] = 32; h.writeUInt16LE(1, 10); h.writeUInt16LE(32, 12); h.writeUInt32LE(p.length, 14); h.writeUInt32LE(22, 18); return Buffer.concat([h, p]); })();
    const gif = Buffer.from('R0lGODlhAQABAIAAAP8AAP///yH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64');
    for (const [kind, file, body, more] of [['png', 'i.png', png(48, RED), {}], ['svg', 'i.svg', svg, {}], ['ico', 'i.ico', ico, {}], ['gif', 'i.gif', gif, {}], ['odd', 'pics/My Icon#1.png', png(48, BLUE), {}], ['none', '', '', {}], ['swaps', 'i.png', png(48, RED), { background: { service_worker: 'sw.js' } }]]) {
      const d = path.join(dir, kind); fs.mkdirSync(path.join(d, 'pics'), { recursive: true });
      if (file) fs.writeFileSync(path.join(d, file), body);
      fs.writeFileSync(path.join(d, 'on.png'), png(48, GREEN));
      fs.writeFileSync(path.join(d, 'page.html'), `<!doctype html><title>Page of ${kind}</title><link rel="icon" href="/on.png"><h1>Hi</h1>`);
      fs.writeFileSync(path.join(d, 'sw.js'), "chrome.action.setIcon({ path: chrome.runtime.getURL('on.png') });");
      const at = file.split('/').map(encodeURIComponent).join('/').replace(/%20/g, ' ');
      fs.writeFileSync(path.join(d, 'manifest.json'), JSON.stringify({ manifest_version: 3, name: 'Ext ' + kind, version: '1', action: {}, ...(file ? { icons: { 48: kind === 'odd' ? file : at } } : {}), ...more }));
      ids[kind] = await t.main(async (_, d) => (await global.__bifrost.extensions.loadUnpacked(d)).id, d);
    }
    await t.main((_, l) => global.__bifrost.settings.set('extensions.pinned', l), Object.values(ids)); await sleep(1500);
    const bar = await t.ui(`Object.fromEntries([...document.querySelectorAll('#ext-actions [data-ext]')].map((b) => [b.dataset.ext, (${SEEN})(b)]))`);
    for (const k of Object.keys(ids)) assert(k === 'none' ? /^letter E/.test(bar[ids[k]]) : /^picture/.test(bar[ids[k]] || ''), `${k} in the toolbar: ${bar[ids[k]]}`);
    await t.shot('icons-extensions');
    await open(`chrome-extension://${ids.png}/page.html`, 'Page of png'); await sleep(600);
    assert(/^picture/.test(await tabIcon()), 'its page’s tab: ' + await tabIcon());
  });
} finally {
  x.close(); await t.close(); site.stop();
}
process.exit(R.summary() ? 1 : 0);
