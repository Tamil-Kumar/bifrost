// Things for working at a desk: signing in to servers that ask for a password themselves (routers, home servers), a page's
// citation copied from its right-click menu, a search made many times shown once in History, and the calculator's graph.
import crypto from 'node:crypto';
import { launch, startSite, reporter, assert, sleep, xinput } from './lib.mjs';

const R = reporter('desk');
const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');
const seen = [];   // what the servers were sent
const basic = (user, pass, body, type = 'text/html; charset=utf-8', refusal = '<!doctype html><title>Refused</title><h1>Not allowed</h1>') => (req, res) => {
  const got = req.headers.authorization ? Buffer.from(req.headers.authorization.replace(/^Basic /, ''), 'base64').toString() : '';
  seen.push(req.url + ' ' + got);
  if (got === `${user}:${pass}`) { res.writeHead(200, { 'content-type': type }); return res.end(body); }
  res.writeHead(401, { 'www-authenticate': 'Basic realm="Bank of Everything: your card number", charset="UTF-8"', ...(refusal ? { 'content-type': 'text/html' } : {}) });
  return res.end(refusal);
};
const digest = (req, res) => {
  const m = Object.fromEntries([...(req.headers.authorization || '').matchAll(/(\w+)="?([^",]+)"?/g)].map((x) => [x[1], x[2]]));
  const ok = m.response && m.response === md5(`${md5('cam:cam:lens')}:${m.nonce}:${m.nc}:${m.cnonce}:${m.qop}:${md5('GET:' + m.uri)}`);
  if (ok) { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<!doctype html><title>Camera</title><h1>Camera</h1>'); }
  res.writeHead(401, { 'www-authenticate': `Digest realm="cam", qop="auth", nonce="${md5(String(Math.random()))}", algorithm=MD5` }); return res.end();
};
const html = (title, body) => (req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(`<!doctype html><title>${title}</title><body>${body}</body>`); };
const px = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
// An article as papers write them, its author's page (slow), one that's all in the page's words, and one that says nothing.
const article = `<!doctype html><html lang="en"><head><title>Why the Fed raised rates again | The Daily Ledger</title><meta property="og:site_name" content="The Daily Ledger"><meta property="og:title" content="Why the Fed raised rates again">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"NewsArticle","headline":"Why the Fed raised rates again","datePublished":"2024-03-05T09:00:00-05:00","author":[{"@type":"Person","name":"Jane Q. Doe","url":"/authors/jane"}],"publisher":{"@type":"Organization","name":"Ledger Media Group"}}</script></head>
<body><nav><a href="/x">By John Wrong</a></nav><article><h1>Why the Fed raised rates again</h1><p class="byline">By <a href="/authors/jane">Jane Q. Doe</a></p>${'<p>Words about rates, and why they are what they are, for a while.</p>'.repeat(9)}</article><div class="comments"><p class="author">Bob Commenter</p><p>Jane Doe is a fraud and an editor of nothing.</p></div></body></html>`;
const plainPage = `<!doctype html><html lang="en"><title>The case for trains</title><body><h1>The case for trains</h1><div>By Ann Lee and Bo Roe</div><div>Friday, June 7, 2024</div>${'<p>Trains go to places, and they come back from them as well.</p>'.repeat(8)}<p><em>Ann Lee is a professor of history at Purdue University. Bo Roe is a staff writer at Trains Weekly.</em></p><div class="related"><h3>By Carl Wrong</h3></div></body></html>`;
// A page of paper that says who wrote it.
const pdf = (() => {
  const o = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 400]>>', '<</Title(The growing danger of old maps)/Author(Jane Doe)/CreationDate(D:20190304120000Z)/Producer(x)>>'];
  let out = '%PDF-1.4\n'; const at = o.map((b, i) => { const n = out.length; out += `${i + 1} 0 obj${b}endobj\n`; return n; }), start = out.length;
  return out + `xref\n0 5\n0000000000 65535 f \n${at.map((n) => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size 5/Root 1 0 R/Info 4 0 R>>\nstartxref\n${start}\n%%EOF`;
})();
const other = await startSite(undefined, { routes: { '/pixel.png': basic('x', 'y', px, 'image/png'), '/frame': basic('fr', 'ame', '<title>In</title>framed') } });
const site = await startSite(undefined, { routes: {
  '/router': basic('admin', 'pa ss:é', '<!doctype html><title>Router</title><h1>Router</h1>'), '/router/more': basic('admin', 'pa ss:é', '<!doctype html><title>More</title>'),
  '/quiet': basic('a', 'b', '<!doctype html><title>Quiet</title>', undefined, ''), '/camera': digest,
  '/album': html('Album', '<h1>Album</h1><img src="/own1.png"><img src="/own2.png">'), '/own1.png': basic('al', 'bum', px, 'image/png'), '/own2.png': basic('al', 'bum', px, 'image/png'),
  '/borrowed': html('Borrowed', `<h1>Borrowed</h1><img id="i" src="${other.url}/pixel.png">`), '/framed': html('Framed', `<iframe src="${other.url}/frame"></iframe>`),
  '/article': (q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(article); }, '/trains': (q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(plainPage); }, '/nothing': html('Something here', '<h1>Something here</h1><p>Words.</p><input id="in" style="width:300px">'),
  '/authors/jane': (q, r) => setTimeout(() => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end('<!doctype html><title>Jane Q. Doe</title><h1>Jane Q. Doe</h1><p>Jane Q. Doe is a professor of economics at Purdue University.</p>'); }, 700),
  '/report.pdf': (q, r) => { r.writeHead(200, { 'content-type': 'application/pdf' }); r.end(pdf); },
  '/leaves': html('Leaves', `<iframe src="${other.url}/frame"></iframe><script>setTimeout(() => { location = '/a.html'; }, 1500)</script>`),
} });

let t = await launch({ profile: 'desk', args: [site.url + '/a.html'], width: 1200, height: 800 });
const x = xinput();
await sleep(2000);
const cmd = (id, args) => t.ui(([id, args]) => window.__wbTest.command(id, args), [id, args]);
const go = (path) => t.ui((u) => { const S = window.__wbTest.state, w = S.workspaces.find((x) => x.id === S.activeWorkspaceId), tb = S.tabs.find((x) => x.id === w.activeTabId); tb.wv.loadURL(u).catch(() => {}); }, path.startsWith('http') || path.startsWith('bifrost') ? path : site.url + path);
const here = () => t.ui(() => { const S = window.__wbTest.state, w = S.workspaces.find((x) => x.id === S.activeWorkspaceId), tb = S.tabs.find((x) => x.id === w.activeTabId); return { title: tb.title, url: tb.url, loading: !!tb.loading, error: tb.error && tb.error.code }; });
const box = () => t.ui(() => { const l = [...document.querySelectorAll('.dialog-layer:not(.closing)')].find((d) => d.querySelector('.login-box')); if (!l) return null; const i = l.querySelectorAll('.login-box input.field'); return { title: l.querySelector('h2').textContent, text: l.textContent, user: i[0].value, wrong: !!l.querySelector('.login-wrong'), note: !!l.querySelector('.login-note'), focus: document.activeElement === i[0] ? 'user' : document.activeElement === i[1] ? 'pass' : '', block: !!l.querySelector('.js-dialog-block') }; });
const until = async (fn, ms, label) => { const end = Date.now() + 3 * ms; let last; while (Date.now() < end) { last = await fn(); if (last) return last; await sleep(80); } throw new Error('timed out waiting for ' + label + ': ' + JSON.stringify(last)); };
const asked = () => until(async () => { const b = await box(); return b && b.focus && b; }, 5000, 'the sign-in box, with the cursor in it');   // (it's put there a moment after the box is)
const fill = (user, pass) => t.ui(([user, pass]) => { const i = document.querySelector('.dialog-layer:not(.closing) .login-box').querySelectorAll('input.field'); if (user !== null) i[0].value = user; i[1].value = pass; i[1].focus(); }, [user, pass]);
const at = (title) => until(async () => { const h = await here(); return h.title === title && !h.loading; }, 5000, 'the page ' + title);

try {
  await R.step('a router that asks for a password: the box says which server it is, a wrong password is said, the right one opens it, and it isn’t asked for again', async () => {
    await go('/router');
    let b = await asked();
    assert(b.title === 'Sign in to ' + new URL(site.url).host && !/Bank/.test(b.text) && !b.wrong && b.focus === 'user', JSON.stringify(b));
    assert(!b.note, 'a server on this computer isn’t warned about');
    for (const k of 'admin') await x.key(k);
    await x.key('Tab'); for (const k of 'nope') await x.key(k); await x.key('Return');
    b = await until(async () => { const n = await box(); return n && n.wrong && n.focus && n; }, 5000, 'being told it was wrong');
    assert(b.user === 'admin' && b.focus === 'pass', 'the name stays: ' + JSON.stringify(b));
    await fill(null, 'pa ss:é'); await x.key('Return');
    await at('Router');
    await go('/router/more'); await at('More');
    assert(!(await box()), 'asked again');
    const h = await t.main((_, u) => global.__bifrost.db.db.prepare('SELECT title FROM urls WHERE url = ?').get(u), site.url + '/router');
    assert(h && h.title === 'Router', 'in history as itself: ' + JSON.stringify(h));
  });

  await R.step('Digest works too; Cancel shows what the server says, or Bifrost’s own page with a way back to signing in when it says nothing', async () => {
    await go('/camera'); await asked();
    await fill('cam', 'lens'); await x.key('Return'); await at('Camera');
    await go('/quiet'); await asked(); await x.key('Escape');
    await until(async () => (await here()).error === 401, 5000, 'Bifrost’s own page');
    const page = await t.ui(() => { const e = document.querySelector('.pane-overlay.err'); return e && e.innerText; });
    assert(/You didn’t sign in/.test(page) && /Sign in/.test(page), page);
    await t.shot('desk-not-signed-in');
    await t.ui(() => [...document.querySelectorAll('.pane-overlay.err .btn')].find((b) => /Sign in/.test(b.textContent)).click());
    await asked(); await fill('a', 'b'); await x.key('Return'); await at('Quiet');
  });

  await R.step('pictures of the page’s own site ask once for all of them; ones from another site don’t ask at all; a frame says whose it is', async () => {
    seen.length = 0;
    await go('/album'); await asked();
    await fill('al', 'bum'); await x.key('Return');
    await until(async () => seen.filter((s) => / al:bum$/.test(s)).length === 2, 5000, 'both pictures');
    await sleep(300); assert(!(await box()), 'asked twice');
    await go('/borrowed'); await at('Borrowed'); await sleep(700);
    assert(!(await box()) && seen.some((s) => s.startsWith('/pixel.png')), 'a picture from elsewhere asked for a password');
    await go('/framed');
    const b = await asked();
    assert(b.title === 'Sign in to ' + new URL(other.url).host, b.title);
    await x.key('Escape'); await sleep(400);
    assert(!(await box()), 'asked again after Cancel');
  });

  await R.step('the question goes when its page does, waits while its tab is in the background, and one answer does for every tab that asked', async () => {
    await go('/leaves'); await asked();
    await at('Page A'); await until(async () => !(await box()), 3000, 'the box to go with its page');
    await t.main(() => global.__require('./clear-data').clear({ cookies: true }));   // (signed out of servers too: they ask again)
    const n = await t.ui(() => window.__wbTest.state.tabs.length);
    await t.main((_, u) => { const c = global.__bifrost.registry.lastFocused(); for (let i = 0; i < 2; i++) c.send('open-url', { url: u + '?' + i, background: true }); }, other.url + '/frame');
    await sleep(1500);
    assert(await t.ui(() => window.__wbTest.state.tabs.length) === n + 2 && !(await box()), 'a tab in the background asked over this one');
    const dots = await t.ui(() => window.__wbTest.state.tabs.filter((x) => x.attention).length);
    assert(dots === 2, 'the tabs that wait say so: ' + dots);
    await t.ui(() => { const S = window.__wbTest.state; window.__wbTest.command('nextTab'); }); await asked();
    await fill('fr', 'ame'); await x.key('Return');
    await until(() => t.ui(() => window.__wbTest.state.tabs.filter((x) => x.title === 'In').length === 2), 5000, 'both tabs to open');
    assert(!(await box()), 'asked in the other tab too');
  });
  const clip = () => t.main(({ clipboard }) => clipboard.readText()), rich = () => t.main(async ({ clipboard }) => { const [i] = await clipboard.read(); return i.types.includes('text/html') ? (await i.getType('text/html')).text() : ''; });
  const toast = (re) => until(() => t.ui((s) => { const e = [...document.querySelectorAll('.toast')].reverse().find((n) => new RegExp(s).test(n.textContent)); return e && e.textContent; }, re.source), 6000, 'the note ' + re);
  // (a click before a page's first picture is up goes nowhere, in any Chromium)
  const menuItem = async (px, py, name) => { await sleep(600); await x.click(px, py, 3); await until(() => t.ui(() => !!document.querySelector('.menu')), 3000, 'the menu'); await sleep(250); return t.ui((name) => { const m = [...document.querySelectorAll('.menu [role^="menuitem"], .menu .mi')].find((e) => e.textContent.trim().startsWith(name)); if (m) m.click(); return !!m; }, name); };
  const d = new Date(), today = `Accessed ${d.getDate()} ${['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'][d.getMonth()]} ${d.getFullYear()}.`, host = new URL(site.url).host;
  await R.step('right-click → Cite page: the citation in the clipboard, in italics where it can be, with what the author is from their own page', async () => {
    await go('/article'); await at('Why the Fed raised rates again | The Daily Ledger');
    await t.main(({ clipboard }) => clipboard.writeText('nothing yet'));
    assert(await menuItem(700, 420, 'Cite page'), 'no “Cite page” in the menu');
    await toast(/Citation copied/);
    const want = `Doe 24 (Doe, Jane Q. “Why the Fed Raised Rates Again.” The Daily Ledger, 5 Mar. 2024, ${host}/article. ${today}) [Professor of economics at Purdue University]`;
    assert(await clip() === want, await clip() + '\n want: ' + want);
    assert(/<i>The Daily Ledger<\/i>/.test(await rich()), await rich());
    await sleep(450); await t.shot('desk-cited');
    assert(await t.ui(() => document.querySelectorAll('.toast').length) === 1, 'one note at a time');
  });
  await R.step('…from a page that says it only in its words, with text selected; one that doesn’t say who or when says so, and can be put right by hand', async () => {
    await go('/trains'); await at('The case for trains');
    await t.guest('/trains', 'getSelection().selectAllChildren(document.querySelector("p")); true');
    const p = await t.guest('/trains', '(() => { const r = document.querySelector("p").getBoundingClientRect(); return [r.x + 40, r.y + r.height / 2]; })()'), wv = await t.ui(() => { const r = [...document.querySelectorAll('webview')].find((v) => v.getBoundingClientRect().width && v.getURL().includes('/trains')).getBoundingClientRect(); return [r.x, r.y]; });
    assert(await menuItem(wv[0] + p[0], wv[1] + p[1], 'Cite page'), 'not there with text selected');
    await until(async () => /^Lee and Roe 24 /.test(await clip()), 6000, 'the citation: ' + await clip());
    assert(await clip() === `Lee and Roe 24 (Lee, Ann, and Bo Roe. “The Case for Trains.” 127.0.0.1, 7 June 2024, ${host}/trains. ${today}) [Lee: Professor of history at Purdue University; Roe: Staff writer at Trains Weekly]`, await clip());
    await go('/nothing'); await at('Something here');
    await cmd('citePage');
    const note = await toast(/check it/);
    assert(/doesn’t say who wrote this or when/.test(note), note);
    await t.ui(() => [...document.querySelectorAll('.toast-btn')].pop().click()); await sleep(500);
    await t.ui(() => { const b = document.querySelector('.cite-edit textarea'); b.value = b.value.replace('n.d.', '26'); });
    await t.ui(() => [...document.querySelectorAll('.dialog-layer:not(.closing) .btn.primary')].pop().click()); await sleep(400);
    assert(/^127\.0\.0\.1 26 \(“Something Here\.”/.test(await clip()), 'put right by hand: ' + await clip());
    await go('bifrost://settings/'); await sleep(1200); await cmd('citePage'); await toast(/nothing to cite/);
  });
  await R.step('Reader view is cited as the article it was made from, from its own menu', async () => {
    await go('/article'); await at('Why the Fed raised rates again | The Daily Ledger'); await cmd('readerMode');
    await until(async () => { const h = await here(); return h.url.startsWith('bifrost://reader/') && !h.loading; }, 5000, 'Reader view');
    await t.main(({ clipboard }) => clipboard.writeText('nothing yet'));
    assert(await menuItem(700, 420, 'Cite page'), 'not in Reader view’s menu');
    await until(async () => await clip() !== 'nothing yet', 6000, 'the citation');
    assert(await clip() === `Doe 24 (Doe, Jane Q. “Why the Fed Raised Rates Again.” The Daily Ledger, 5 Mar. 2024, ${host}/article. ${today}) [Professor of economics at Purdue University]`, await clip());
    // (what's only to be told from where it is on the page)
    await go('/trains'); await at('The case for trains'); await cmd('readerMode'); await until(async () => { const h = await here(); return h.url.startsWith('bifrost://reader/') && !h.loading; }, 5000, 'Reader view');
    await cmd('citePage'); await until(async () => /^Lee and Roe 24 /.test(await clip()), 6000, 'the citation');
    assert(/ 7 June 2024, /.test(await clip()), await clip());
  });
  await R.step('a PDF is cited by what it says of itself, or by its name', async () => {
    await go('/report.pdf'); await sleep(3000);
    assert(await menuItem(700, 420, 'Cite page'), 'not in a PDF’s menu'); await until(async () => /report\.pdf/.test(await clip()), 6000, 'the PDF’s citation');
    assert(await clip() === `Doe 19 (Doe, Jane. “The Growing Danger of Old Maps.” 127.0.0.1, 4 Mar. 2019, ${host}/report.pdf. ${today})`, await clip());
    await go('/notes.pdf'); await sleep(2500);
    await cmd('citePage'); await until(async () => /notes\.pdf/.test(await clip()), 6000, 'the PDF’s citation');
    assert(/“Notes\.”/.test(await clip()), await clip());
  });

  const openL = async (text) => { await t.ui((text) => window.__wbTest.command('launcher', { text }), text); await until(() => t.ui(() => document.querySelectorAll('.launcher .rrow').length), 4000, 'results'); await sleep(600); };
  const shut = async () => { for (let i = 0; i < 3 && await t.ui(() => !!document.querySelector('.launcher-layer:not(.closing)')); i++) { await x.key('Escape'); await sleep(350); } };
  await R.step('the calculator’s graph: under the answer, gone past by the keys, read off by pointing at it, and off in Settings', async () => {
    await openL('y=x^3-4x');
    const g = () => t.ui(() => { const e = document.querySelector('.r-graph'), s = e && e.querySelector('svg'); if (!s) return null; const b = s.getBoundingClientRect(), a = document.querySelector('.rrow').getBoundingClientRect(), n = document.querySelectorAll('.rrow')[1].getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, between: b.top >= a.bottom - 1 && b.bottom <= n.top + 8, marks: [...s.querySelectorAll('.g-mark text')].map((m) => m.textContent), curves: s.querySelectorAll('.g-curve').length, at: s.querySelector('.g-at').style.display === 'none' ? '' : s.querySelector('.g-at text').textContent, said: s.getAttribute('aria-label') }; });
    let p = await until(g, 4000, 'the graph');
    assert(p.between && p.curves === 1 && p.w > 400 && p.marks.includes('(−2, 0)') && p.marks.includes('(2, 0)') && /Graph: /.test(p.said), JSON.stringify(p));
    await x.key('Down'); await sleep(250);
    const sel = await t.ui(() => { const s = document.querySelector('.launcher .sel'); return s.querySelector('.r-label') ? s.querySelector('.r-label').textContent : s.textContent; });
    assert(sel === 'Exactly' || sel === 'Factored', 'down goes to the line after it: ' + sel);
    for (let k = 8; k >= 0; k--) { await x.move(p.x + p.w * 0.72 + k * 5, p.y + 90); await sleep(20); }
    p = await until(async () => { const n = await g(); return n && n.at && n; }, 2000, 'what’s there');
    const m = /^x = (\S+),\s+y = (\S+)$/.exec(p.at.replace(/−/g, '-')), v = Number(m[1]);
    assert(Math.abs(v ** 3 - 4 * v - Number(m[2])) < 0.006, 'pointing at it says ' + p.at);
    await t.shot('desk-graph');
    await shut(); await openL('2x+3=11'); assert(!(await t.ui(() => !!document.querySelector('.r-graph'))), 'a graph where there’s nothing to see');
    await shut(); await t.main(() => global.__bifrost.settings.set('launcher.answerGraph', false)); await sleep(200);
    await openL('x^2+y^2=25'); assert(!(await t.ui(() => !!document.querySelector('.r-graph'))), 'there with it off');
    await shut(); await t.main(() => global.__bifrost.settings.set('launcher.answerGraph', true));
  });
  await R.step('a Google search made many times is one row in History, the side panel and the launcher; taking it out takes out all of it', async () => {
    const S = (q, more) => `https://www.google.com/search?q=${q}&${more}`;
    await t.main((_, l) => { const db = global.__bifrost.db, now = Date.now(); l.forEach(([url, title, ago]) => db.addVisit({ url, title, time: now - ago * 60000 })); },
      [[S('purdue+engineering', 'ei=a1'), 'purdue engineering - Google Search', 9], [S('purdue+engineering', 'ei=b2&sca_esv=1'), 'purdue engineering - Google Search', 6], [S('Purdue+Engineering', 'ei=c3&start=10'), 'purdue engineering - Google Search', 5], [S('purdue+engineering', 'ei=d4'), 'purdue engineering - Google Search', 4], [S('purdue+engineering', 'ei=d4&start=10'), 'purdue engineering - Google Search', 3], [S('purdue+maps', 'ei=e5'), 'purdue maps - Google Search', 2], [S('purdue+engineering', 'ei=z9'), 'purdue engineering - Google Search', 60 * 24 * 3]]);
    await go('bifrost://history/'); await sleep(900);
    const page = () => t.guest('bifrost://history', `[...document.querySelectorAll('.hist .li')].filter((r) => /purdue/.test(r.textContent)).map((r) => ({ text: r.querySelector('.li-title').textContent, times: (r.querySelector('.chip.times') || {}).textContent || '', href: r.querySelector('a').href }))`);
    let rows = await until(async () => { const r = await page(); return r.length && r; }, 4000, 'the rows');
    assert(rows.length === 3 && rows[0].text.startsWith('purdue maps') && rows[1].times === '3 times' && /ei=d4/.test(rows[1].href) && !rows[2].times, 'one a day: ' + JSON.stringify(rows));
    await t.shot('desk-history');
    await openL('purdue eng');
    const inL = () => t.ui(() => [...document.querySelectorAll('.launcher .rrow[data-type="history"]')].filter((r) => /purdue engineering/.test(r.textContent)).length);
    assert(await inL() === 1, 'in the launcher: ' + await inL());
    await shut(); await cmd('panelHistory'); await sleep(900);
    assert(/ei=d4$/.test(await t.ui(() => [...document.querySelectorAll('.p-row')].find((r) => /purdue engineering/.test(r.textContent)).title)), 'the side panel’s goes to the search, not its second page');
    const panel = await t.ui(() => [...document.querySelectorAll('.p-day')][0].parentElement.innerText.split('\n').filter((l) => /^purdue engineering/.test(l.trim())).length);
    await t.shot('desk-panel');
    assert(panel === 2, 'in the side panel, a day each: ' + panel);
    await cmd('panelHistory');
    // Today's three (and the pages after the first) go together; then the search altogether.
    await t.guest('bifrost://history', `[...document.querySelectorAll('.hist .li')].find((r) => /3 times/.test(r.textContent)).querySelector('.li-actions .icon-btn[title="Remove from history"]').click()`); await sleep(900);
    const left = () => t.main(() => global.__bifrost.db.db.prepare("SELECT url FROM urls WHERE url LIKE '%urdue+%ngineering%'").all().map((r) => r.url));
    assert((await left()).length === 1, 'left of it: ' + JSON.stringify(await left()));
    await t.main((_, u) => global.__bifrost.db.addVisit({ url: u, title: 'purdue engineering - Google Search' }), S('purdue+engineering', 'ei=q1'));
    await t.guest('bifrost://history', `wb.invoke('history:delete-url', ${JSON.stringify(S('purdue+engineering', 'ei=q1'))}).then(() => 1)`);
    assert((await left()).length === 0, 'every time it was made: ' + JSON.stringify(await left()));
  });
} finally {
  const err = t.logs.filter((l) => /TypeError|ReferenceError|\[login\]|\[cite\]|\[calc\]/.test(l)).concat((await t.pageLogs().catch(() => [])).filter((l) => /bifrost:.*(?:pageerror|TypeError)/.test(l)));
  if (err.length) console.log('logs:\n' + err.slice(0, 12).join('\n'));
  x.close(); await t.close(); site.stop(); other.stop();
  process.exit(R.summary() ? 1 : 0);
}
