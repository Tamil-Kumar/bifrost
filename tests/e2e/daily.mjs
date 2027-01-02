// Everyday browsing: what you type in the address bar, pages with unsaved changes ("Leave site?"),
// downloads, dialogs pages open, websites in dark mode, and getting your tabs back after a restart.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launch, startSite, reporter, assert, sleep, ELECTRON, ROOT, PROFILES, MAC } from './lib.mjs';

// A small site of our own for this suite.
const DIR = path.join(PROFILES, '..', 'daily-site');
fs.rmSync(DIR, { recursive: true, force: true });
fs.mkdirSync(DIR, { recursive: true });
const page = (title, body) => `<!doctype html><meta charset="utf-8"><title>${title}</title><body>${body}</body>`;
fs.writeFileSync(DIR + '/index.html', page('Daily home', '<h1>Daily</h1><a id="go" href="next.html">next</a> <a id="dl" href="files/report.bin">report</a>'));
fs.writeFileSync(DIR + '/next.html', page('Next page', '<p>next</p>'));
fs.writeFileSync(DIR + '/dirty.html', page('Unsaved draft', `<textarea id="t"></textarea> <a id="go" href="next.html">next</a>
<script>let dirty = false; document.getElementById('t').addEventListener('input', () => { dirty = true; });
addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });</script>`));
fs.writeFileSync(DIR + '/dialogs.html', page('Dialogs', '<p>dialogs</p>'));
fs.writeFileSync(DIR + '/scheme.html', page('Scheme', '<p id="s"></p><script>const m = matchMedia("(prefers-color-scheme: dark)"); const show = () => { document.getElementById("s").textContent = m.matches ? "dark" : "light"; }; show(); m.addEventListener("change", show);</script>'));
fs.mkdirSync(DIR + '/files');
fs.writeFileSync(DIR + '/files/report.bin', Buffer.alloc(300 * 1024, 7));
fs.writeFileSync(DIR + '/zone.html', page('Drop zone', `<div id="z" style="position:fixed;inset:0">Drop files here</div><script>
const z = document.getElementById('z'); z.addEventListener('dragover', (e) => e.preventDefault());
z.addEventListener('drop', (e) => { e.preventDefault(); document.title = 'Got ' + [...e.dataTransfer.files].map((f) => f.name).join(', '); });</script>`));
// Files on this computer to open with Bifrost, in a folder with spaces in its name (as in C:\Users\Sam Lee\…).
const FILES = DIR + '/My files';
const PDF = FILES + '/Lecture notes #1.pdf';
const PAGE = FILES + '/a page.html';
fs.mkdirSync(FILES);
fs.copyFileSync(path.join(ROOT, 'tests', 'site', 'notes.pdf'), PDF);
fs.writeFileSync(PAGE, page('A page from a file', '<p>from a file</p>'));
const fileUrl = (p) => pathToFileURL(p).href;

// A file that comes slowly (2 MB at about 160 KB a second), so a download of it is still going while it's
// looked at: with its size, or (?nosize) without.
const slow = (req, res, url) => {
  const SIZE = 2 * 1024 * 1024, CHUNK = 16 * 1024;
  const sized = !url.search.includes('nosize');
  res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="${sized ? 'slow.bin' : 'nosize.bin'}"`, ...(sized ? { 'content-length': SIZE } : {}) });
  let sent = 0;
  const timer = setInterval(() => {
    if (sent >= SIZE) { clearInterval(timer); res.end(); return; }
    res.write(Buffer.alloc(Math.min(CHUNK, SIZE - sent), 1));
    sent += CHUNK;
  }, 100);
  req.on('close', () => clearInterval(timer));
};
const site = await startSite(DIR, { routes: { '/slow.bin': slow } });
const PROFILE = path.join(PROFILES, 'daily');
const DOWNLOADS = path.join(PROFILES, '..', 'daily-downloads');
fs.rmSync(DOWNLOADS, { recursive: true, force: true });
fs.mkdirSync(DOWNLOADS, { recursive: true });
const R = reporter('daily');
let t = await launch({ profile: PROFILE, args: [site.url + '/index.html'], env: { BIFROST_TEST: '1' } });
// (Playwright would try to answer pages' dialogs itself; Bifrost does that here.)
const quietDialogs = () => { const q = (p) => p.on('dialog', () => {}); for (const p of t.app.context().pages()) q(p); t.app.context().on('page', q); };
quietDialogs();
const cmd = (id, args) => t.ui(([id, args]) => window.__wbTest.command(id, args), [id, args]);
const setSetting = (p, v) => t.main((_, [p, v]) => global.__bifrost.settings.set(p, v), [p, v]);
const activeUrl = () => t.ui(() => { const S = window.__wbTest.state; const w = S.workspaces.find((x) => x.id === S.activeWorkspaceId); const a = w && S.tabs.find((x) => x.id === w.activeTabId); return a ? a.url || '' : ''; });
const tabCount = () => t.ui(() => document.querySelectorAll('.tab[data-id]').length);
// (A page waiting on a dialog can't answer: give up on it after a while instead of waiting forever.)
const inTab = (match, code) => Promise.race([t.guest(match, code), sleep(3000).then(() => { throw new Error('the page did not answer'); })]);
const openTab = (url) => t.main((_, url) => global.__bifrost.registry.lastFocused().send('open-url', { url, background: false }), url);
// Clicks a button in the dialog that says `text` (not in one that's on its way out).
const clickIn = (text, label) => t.ui(([text, label]) => { const d = [...document.querySelectorAll('.dialog-layer')].reverse().find((l) => new RegExp(text).test(l.textContent)); const b = d && [...d.querySelectorAll('.dialog-actions .btn')].find((x) => x.textContent.trim() === label); if (!b) throw new Error('no ' + label + ' in ' + text); b.click(); return true; }, [text, label]);
async function waitFor(fn, ms = 8000, label = '') {
  const end = Date.now() + 3 * ms;
  let last;
  while (Date.now() < end) { try { last = await fn(); if (last) return last; } catch (e) { last = e.message; } await sleep(100); }
  throw new Error('timed out' + (label ? ' waiting for ' + label : '') + ': ' + JSON.stringify(last));
}
// Clicks inside the active page, as a person would (so the page counts as interacted with).
async function clickPage(x = 300, y = 200) {
  await t.main(({ webContents }, [x, y]) => {
    const wc = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && !w.isDestroyed() && w.__wbVisible !== false && w.getURL().includes('dirty.html'));
    if (!wc) throw new Error('no dirty page');
    wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
    wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
  }, [x, y]);
}
async function typeInPage(text) {
  await t.main(({ webContents }, text) => {
    const wc = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && w.getURL().includes('dirty.html'));
    wc.focus();
    for (const ch of text) { wc.sendInputEvent({ type: 'keyDown', keyCode: ch }); wc.sendInputEvent({ type: 'char', keyCode: ch }); wc.sendInputEvent({ type: 'keyUp', keyCode: ch }); }
  }, text);
}
async function typeInAddress(text) {
  await cmd('focusAddress');
  await t.until(() => document.activeElement && document.activeElement.id === 'address-input', null, 3000, 'address focused');
  await t.win.keyboard.type(text);   // (straight away: the first key must not be lost)
  await sleep(450);
  // Enter goes in the way a key from the keyboard does: once the page loads it takes the keyboard, and a
  // key-up sent through the test driver would then wait forever for the window to answer for it.
  await t.main(({ BrowserWindow }) => {
    const wc = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().startsWith('bifrost://ui')).webContents;
    wc.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' });
    wc.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' });
  });
}

try {
  await waitFor(() => t.ui(() => [...document.querySelectorAll('.tab .tab-title')].some((e) => e.textContent === 'Daily home')), 10000, 'start page');
  if (process.env.TRACE2) await t.ui(() => {
    window.__dlog = [];
    new MutationObserver((ms) => { for (const m of ms) { for (const n of m.addedNodes) if (n.classList && n.classList.contains('dialog-layer')) window.__dlog.push(Math.round(performance.now()) + ' + ' + n.textContent.slice(0, 80)); for (const n of m.removedNodes) if (n.classList && n.classList.contains('dialog-layer')) window.__dlog.push(Math.round(performance.now()) + ' - ' + n.textContent.slice(0, 40)); } }).observe(document.getElementById('overlay-root'), { childList: true });
  });

  await R.step('the address bar: addresses go there, words search, internal pages open', async () => {
    const port = new URL(site.url).port;
    const cases = [
      [`127.0.0.1:${port}/next.html`, `http://127.0.0.1:${port}/next.html`],
      [`localhost:${port}/next.html`, `http://localhost:${port}/next.html`],
      [`  ${site.url}/index.html  `, `${site.url}/index.html`],
      ['bifrost://history', 'bifrost://history/'],
      ['about:blank', 'about:blank'],
    ];
    for (const [typed, want] of cases) {
      await typeInAddress(typed);
      let got = '';
      await waitFor(async () => (got = await activeUrl()) === want, 8000, typed + ' -> ' + want).catch((e) => { throw new Error(e.message + ' (got ' + got + ')'); });
    }
    // Words (and a question) search with the default engine instead of being taken for an address.
    for (const typed of ['weather tomorrow', 'what is 2+2?', 'bifrost']) {
      await typeInAddress(typed);
      let got = '';
      await waitFor(async () => {
        got = await activeUrl();
        let q = '';
        try { q = new URL(got).searchParams.get('q') || ''; } catch { /* not yet */ }
        return q === typed;
      }, 8000, 'search for ' + typed).catch((e) => { throw new Error(e.message + ' (got ' + got + ')'); });
    }
    await typeInAddress(site.url + '/index.html');
    await waitFor(async () => (await activeUrl()) === site.url + '/index.html', 8000, 'back home');
  });

  await R.step('a page with unsaved changes asks before a link takes you away (and you can stay)', async () => {
    await typeInAddress(site.url + '/dirty.html');
    await waitFor(async () => /dirty\.html$/.test(await activeUrl()), 8000, 'dirty page');
    await sleep(300);
    await clickPage(40, 20);
    await typeInPage('draft');
    await waitFor(() => inTab('dirty.html', 'document.getElementById("t").value === "draft"'), 4000, 'typed');
    const asked = [];
    await t.main(() => { global.__unloadAsked = 0; global.__unloadAnswer = () => { global.__unloadAsked++; return global.__unloadNext || 'stay'; }; });
    await inTab('dirty.html', 'document.getElementById("go").click(); true');
    await waitFor(() => t.main(() => global.__unloadAsked), 4000, 'asked');
    await sleep(500);
    assert(/dirty\.html$/.test(await activeUrl()), 'stayed on the page');
    asked.push(await inTab('dirty.html', 'document.getElementById("t").value'));
    assert(asked[0] === 'draft', 'the draft is still there');
    await t.main(() => { global.__unloadNext = 'leave'; });
    await inTab('dirty.html', 'document.getElementById("go").click(); true');
    await waitFor(async () => /next\.html$/.test(await activeUrl()), 6000, 'left for the next page');
    await t.main(() => { global.__unloadAnswer = null; global.__unloadNext = null; });
  });

  await R.step('closing a tab with unsaved changes asks first; other tabs just close', async () => {
    await openTab(site.url + '/dirty.html');
    await waitFor(async () => /dirty\.html$/.test(await activeUrl()), 8000, 'dirty page');
    await sleep(500);
    await clickPage(40, 20);
    await typeInPage('more');
    await waitFor(() => inTab('dirty.html', 'document.getElementById("t").value === "more"'), 4000, 'typed');
    // Closing the window would ask too: it counts the pages with changes.
    const dirty = await t.main(() => global.__bifrost.registry.lastFocused().request('unload-dirty', {}, 4000));
    assert(dirty === 1, 'pages with unsaved changes in the window: ' + dirty);
    const before = await tabCount();
    await cmd('closeTab');
    await t.until(() => [...document.querySelectorAll('.dialog')].some((d) => /Leave site\?/.test(d.textContent)), null, 4000, 'Leave site? dialog');
    await t.shot('daily-01-leave-site');
    // Stay: the tab and what you typed are still there.
    await clickIn('Leave site\\?', 'Stay');
    await sleep(400);
    assert(await tabCount() === before, 'the tab stayed');
    assert(await inTab('dirty.html', 'document.getElementById("t").value') === 'more', 'with its draft');
    // Leave: it closes.
    await cmd('closeTab');
    await t.until(() => [...document.querySelectorAll('.dialog')].some((d) => /Leave site\?/.test(d.textContent)), null, 4000, 'asked again');
    await clickIn('Leave site\\?', 'Leave');
    await waitFor(async () => (await tabCount()) === before - 1, 4000, 'closed');
    // A page without changes closes straight away.
    await openTab(site.url + '/next.html');
    await waitFor(async () => /next\.html$/.test(await activeUrl()), 8000, 'next');
    await sleep(300);
    const n = await tabCount();
    await cmd('closeTab');
    await waitFor(async () => (await tabCount()) === n - 1, 3000, 'closed without asking');
    assert(!(await t.ui(() => !!document.querySelector('.dialog'))), 'no dialog');
  });

  await R.step('a download saves the file and shows in Downloads', async () => {
    await setSetting('downloads.askWhereToSave', false);
    await setSetting('downloads.folder', DOWNLOADS);
    await typeInAddress(site.url + '/index.html');
    await waitFor(async () => /index\.html$/.test(await activeUrl()), 8000, 'home');
    await inTab('index.html', 'document.getElementById("dl").click(); true');
    const file = await waitFor(() => { const f = DOWNLOADS + '/report.bin'; try { return fs.statSync(f).size === 300 * 1024 ? f : ''; } catch { return ''; } }, 15000, 'downloaded file');
    assert(file, 'saved');
    const item = await waitFor(() => t.main(() => global.__bifrost.downloads.list()).then((l) => l.find((d) => /report\.bin$/.test(d.filename || '') && d.state === 'completed') || null), 5000, 'finished in the downloads list');
    assert(item.received === 300 * 1024, 'all of it: ' + JSON.stringify(item));
    assert(/index\.html$/.test(await activeUrl()), 'the page stayed where it was');
  });

  await R.step('the side panel’s downloads: a bar and the percentage as one goes (a bar alone when its size isn’t known), Cancel, Restart from the beginning instead of the old one, and Remove from downloads', async () => {
    await setSetting('downloads.showOnStart', false);
    await setSetting('downloads.askWhereToSave', false);
    await setSetting('downloads.folder', DOWNLOADS);
    await cmd('panelDownloads');
    await t.until(() => document.querySelector('.p-foot') && /All downloads/.test(document.body.textContent), null, 4000, 'the downloads panel');
    const rows = (which = 'slow\\.bin|nosize\\.bin') => t.ui((which) => [...document.querySelectorAll('.p-dl')].filter((r) => new RegExp(which).test(r.querySelector('.p-title').textContent)).map((r) => {
      const bar = r.querySelector('.dl-bar');
      return {
        id: Number(r.dataset.id), name: r.querySelector('.p-title').textContent, cls: r.className,
        width: bar ? parseFloat(bar.firstChild.style.width) : null, indeterminate: bar ? bar.classList.contains('indeterminate') : null,
        now: bar ? bar.getAttribute('aria-valuenow') : null, pct: (r.querySelector('.p-dl-pct') || {}).textContent ?? null,
        status: r.querySelector('.p-dl-status').textContent, buttons: [...r.querySelectorAll('.p-dl-actions button')].map((b) => b.title),
      };
    }), which);
    const click = (id, title) => t.ui(([id, title]) => { const b = [...document.querySelectorAll(`.p-dl[data-id="${id}"] .p-dl-actions button`)].find((x) => x.title === title); if (!b) throw new Error('no ' + title); b.click(); return true; }, [id, title]);
    const start = (q = '') => t.main((_, url) => { global.__bifrost.mainSession.downloadURL(url); }, site.url + '/slow.bin' + q);
    const listed = () => t.main(() => global.__bifrost.downloads.list().filter((d) => /slow|nosize/.test(d.filename || '')).map((d) => ({ id: d.id, state: d.state, received: d.received })));
    try {
      await start();
      // Going: a bar as far along as it is, the percentage beside it, the size, speed and time left.
      const first = await waitFor(async () => { const r = (await rows())[0]; return r && /active/.test(r.cls) && r.width > 0 && /\bof\b/.test(r.status) ? r : null; }, 8000, 'the download going in the panel');
      assert(first.name === 'slow.bin' && first.pct === Math.floor(first.width) + '%' && first.now === String(Math.floor(first.width)) && !first.indeterminate, 'its bar and percentage: ' + JSON.stringify(first));
      assert(JSON.stringify(first.buttons) === '["Cancel","Restart","Cancel and remove from downloads"]', 'Cancel, Restart, Remove: ' + JSON.stringify(first.buttons));
      const later = await waitFor(async () => { const r = (await rows()).find((x) => x.id === first.id); return r && r.width >= first.width + 5 ? r : null; }, 8000, 'the bar to move along');
      assert(/\d+(\.\d+)? ?[KM]B\/s/.test(later.status) && /left/.test(later.status), 'speed and time left: ' + later.status);
      await t.shot('daily-downloads-panel');
      // Restart: from the beginning, instead of the old one (no cancelled copy left in the list).
      await click(first.id, 'Restart');
      let seen = null;
      const again = await waitFor(async () => { const r = seen = await rows(); return r.length === 1 && r[0].id !== first.id && /active/.test(r[0].cls) && r[0].width < later.width ? r[0] : null; }, 8000, 'it started over').catch(async (e) => { throw new Error(e.message + ' rows ' + JSON.stringify(seen) + ' list ' + JSON.stringify(await listed()) + ' files ' + fs.readdirSync(DOWNLOADS).join(',')); });
      const l1 = await listed();
      assert(l1.length === 1 && l1[0].id === again.id, 'one download of it in the list: ' + JSON.stringify(l1));
      assert(again.name === 'slow.bin', 'the same name (what it had of the file went with it): ' + again.name);
      // Cancel: it stops, says so, can be restarted (not cancelled again), and nothing of it is left in the folder.
      await click(again.id, 'Cancel');
      const stopped = await waitFor(async () => { const r = (await rows())[0]; return r && /stopped/.test(r.cls) ? r : null; }, 8000, 'it cancelled');
      assert(stopped.status === 'Cancelled' && stopped.width === null && JSON.stringify(stopped.buttons) === '["Restart","Remove from downloads"]', 'cancelled: ' + JSON.stringify(stopped));
      assert(!fs.readdirSync(DOWNLOADS).some((f) => /^slow/.test(f)), 'nothing of it left: ' + fs.readdirSync(DOWNLOADS).join(', '));
      await click(stopped.id, 'Restart');
      const third = await waitFor(async () => { const r = await rows(); return r.length === 1 && r[0].id !== stopped.id && /active/.test(r[0].cls) ? r[0] : null; }, 8000, 'the cancelled one to start over');
      await click(third.id, 'Cancel');
      await waitFor(async () => { const r = (await rows())[0]; return r && /stopped/.test(r.cls); }, 8000, 'cancelled again');
      // Its size unknown: a bar going back and forth, no percentage.
      await start('?nosize');
      const unsized = await waitFor(async () => (await rows()).find((r) => r.name === 'nosize.bin' && /active/.test(r.cls) && /\d/.test(r.status)) || null, 8000, 'the download without a size');
      assert(unsized.indeterminate === true && unsized.pct === '' && unsized.now === null && !/\bof\b/.test(unsized.status), 'a bar alone: ' + JSON.stringify(unsized));
      await click(unsized.id, 'Cancel');
      await waitFor(async () => (await rows()).find((r) => r.name === 'nosize.bin' && /stopped/.test(r.cls)), 8000, 'it cancelled');
      // Remove from downloads: a cancelled one; one still going (cancelled with it: nothing of it left); a
      // finished one, whose file stays where it is.
      const gone = (id) => waitFor(async () => !(await rows('.')).some((r) => r.id === id) && !(await t.main((_, id) => global.__bifrost.downloads.list().some((d) => d.id === id), id)), 8000, 'it out of the list');
      await click(unsized.id, 'Remove from downloads');
      await gone(unsized.id);
      await start();
      const going = await waitFor(async () => (await rows('^slow')).find((r) => /active/.test(r.cls) && r.width > 0) || null, 8000, 'another going');
      await click(going.id, 'Cancel and remove from downloads');
      await gone(going.id);
      assert(!fs.readdirSync(DOWNLOADS).some((f) => /^slow/.test(f)), 'nothing of it left: ' + fs.readdirSync(DOWNLOADS).join(', '));
      await t.main((_, url) => { global.__bifrost.mainSession.downloadURL(url); }, site.url + '/files/report.bin');
      const done = await waitFor(async () => (await rows('^report')).find((r) => /done/.test(r.cls)) || null, 8000, 'a finished one');
      assert(JSON.stringify(done.buttons) === `["Show in ${MAC ? 'Finder' : 'folder'}","Remove from downloads (the file stays)"]`, 'finished: ' + JSON.stringify(done.buttons));
      const file = await t.main((_, id) => (global.__bifrost.downloads.list().find((d) => d.id === id) || {}).path, done.id);
      await click(done.id, 'Remove from downloads (the file stays)');
      await gone(done.id);
      assert(file && fs.existsSync(file), 'its file stays: ' + file);
    } finally {
      await t.main(() => { for (const d of global.__bifrost.downloads.list()) if (d.state === 'progressing') global.__bifrost.downloads.action(d.id, 'cancel'); });
      await setSetting('downloads.showOnStart', true);
    }
  });

  await R.step('Bifrost’s own pages, with something in each: all there, and nothing goes wrong in them', async () => {
    await t.main(({ app }, u) => {
      global.__wrong = [];
      app.on('web-contents-created', (_, wc) => wc.on('console-message', (d) => { if (d.level === 'error' && /^bifrost:/.test(wc.getURL())) global.__wrong.push(wc.getURL() + ' ' + d.message); }));
      const B = global.__bifrost;
      B.db.createBookmark({ parentId: 2, title: 'A bookmark', url: u + '/next.html' });
      B.mainSession.downloadURL(u + '/files/report.bin');
    }, site.url);
    await waitFor(() => t.main(() => global.__bifrost.downloads.list().some((d) => /report/.test(d.filename || '') && d.state === 'completed')), 8000, 'a finished download');
    const n = await tabCount();
    for (const [name, says] of [['about', /Bifrost/], ['bookmarks', /A bookmark/], ['downloads', /report.*\.bin/], ['extensions', /Extensions/], ['history', /Daily/], ['tasks', /processes/], ['watching', /Watch/], ['welcome', /Welcome to Bifrost/]]) {
      await openTab(`bifrost://${name}/`);
      await waitFor(async () => says.test(await inTab(`bifrost://${name}`, 'document.readyState === "complete" && document.body.innerText')), 8000, name);
      await sleep(500);
      await t.shot('daily-page-' + name);
      if (name === 'downloads') {
        const show = MAC ? 'Show in Finder' : 'Show in folder';
        assert(await inTab('bifrost://downloads', `[...document.querySelectorAll('button')].some((b) => b.textContent === ${JSON.stringify(show)})`), 'no “' + show + '” with a finished one');
        await inTab('bifrost://downloads', `[...document.querySelectorAll('body *')].filter((e) => /^report.*\\.bin$/.test(e.textContent.trim())).pop().dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 400, clientY: 300 }))`);
        await waitFor(() => inTab('bifrost://downloads', `(document.querySelector('.menu') || {}).innerText || ''`).then((v) => v.includes(show)), 3000, 'its menu');
      }
      await cmd('closeTab');
      await waitFor(async () => await tabCount() === n, 4000, name + ' to close');
    }
    const wrong = await t.main(() => global.__wrong);
    assert(!wrong.length, wrong.join('\n'));
  });

  await R.step('prompt(), confirm() and alert() from a page get answers', async () => {
    await typeInAddress(site.url + '/dialogs.html');
    await waitFor(async () => /dialogs\.html$/.test(await activeUrl()), 8000, 'dialogs page');
    // The page asks; Bifrost shows its own dialog; typing an answer gives it back to the page.
    await inTab('dialogs.html', 'setTimeout(() => { window.__answer = prompt("Your name?", "Ada"); }, 0); true');
    await t.until(() => [...document.querySelectorAll('.dialog')].some((d) => /Your name\?/.test(d.textContent)), null, 4000, 'prompt dialog');
    await t.shot('daily-02-prompt');
    await t.ui(() => { const l = [...document.querySelectorAll('.dialog-layer')].find((x) => /Your name\?/.test(x.textContent)); const i = l.querySelector('input.field'); if (i.value !== 'Ada') throw new Error('default value: ' + i.value); i.value = 'Grace'; });
    await clickIn('Your name\\?', 'OK');
    await waitFor(() => inTab('dialogs.html', 'window.__answer'), 4000, 'answer');
    assert(await inTab('dialogs.html', 'window.__answer') === 'Grace', 'prompt answered');
    await inTab('dialogs.html', 'setTimeout(() => { window.__ok = confirm("Delete it?"); }, 0); true');
    await t.until(() => [...document.querySelectorAll('.dialog')].some((d) => /Delete it\?/.test(d.textContent)), null, 4000, 'confirm dialog');
    await clickIn('Delete it\\?', 'Cancel');
    await waitFor(() => inTab('dialogs.html', 'window.__ok === false'), 4000, 'confirm answered');
    await inTab('dialogs.html', 'setTimeout(() => { alert("Saved!"); window.__alerted = true; }, 0); true');
    await t.until(() => [...document.querySelectorAll('.dialog')].some((d) => /Saved!/.test(d.textContent)), null, 4000, 'alert dialog');
    await clickIn('Saved!', 'OK');
    await waitFor(() => inTab('dialogs.html', 'window.__alerted === true'), 4000, 'alert closed');
  });

  await R.step('websites are light where dark mode for websites is off, in a dark theme too (they were dark like it, and turning dark mode off did nothing to a site’s own dark theme); dark with it on, or always if you say so', async () => {
    await typeInAddress(site.url + '/scheme.html');
    let got = '';
    await waitFor(async () => /scheme\.html$/.test(got = await activeUrl()), 8000, 'scheme page').catch(async (e) => { throw new Error(e.message + ' (got ' + got + '; focus ' + (await t.ui(() => document.activeElement && (document.activeElement.id || document.activeElement.tagName))) + '; address ' + (await t.ui(() => document.getElementById('address-input').value)) + ')' + (process.env.TRACE2 ? '\n' + (await t.ui(() => (window.__dlog || []).join('\n'))) : '')); });
    const shown = () => inTab('scheme.html', 'document.getElementById("s").textContent');
    await setSetting('appearance.webTheme', 'dark');
    await waitFor(async () => (await shown()) === 'dark', 4000, 'always dark');
    await setSetting('appearance.theme', 'mocha');
    await setSetting('appearance.webTheme', 'browser');
    await waitFor(async () => (await shown()) === 'light', 4000, 'light in a dark theme, dark mode off');
    await setSetting('webStyles.dark', true);
    await waitFor(async () => (await shown()) === 'dark', 4000, 'dark with dark mode on');
    await setSetting('webStyles.dark', false);
    await waitFor(async () => (await shown()) === 'light', 4000, 'light again with it off');
    await setSetting('appearance.theme', 'latte');
    await setSetting('appearance.webTheme', 'system');
  });

  // Bifrost started again with something to open (by Windows for a file opened with it, by a file manager, by
  // another app's link): it hands it to the running Bifrost and quits.
  const laterStart = (args) => new Promise((resolve) => {
    const p = spawn(ELECTRON, [ROOT, `--profile=${PROFILE}`, ...args], { env: { ...process.env, BIFROST_TEST: '1' }, stdio: 'ignore' });
    const timer = setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* gone */ } resolve(null); }, 20000);
    p.on('exit', (code) => { clearTimeout(timer); resolve(code); });
  });
  const tabUrls = () => t.ui(() => window.__wbTest.state.tabs.map((x) => x.url));
  const activeTitle = () => t.ui(() => { const S = window.__wbTest.state; const w = S.workspaces.find((x) => x.id === S.activeWorkspaceId); const a = w && S.tabs.find((x) => x.id === w.activeTabId); return a ? a.title || '' : ''; });

  await R.step('files opened with Bifrost (Explorer, a file manager) open in it: a PDF in a folder with spaces, handed over as Windows does (--single-argument, and cut at each space as process.argv has it) shows in a tab; a page; one that isn’t there opens nothing', async () => {
    const before = (await tabUrls()).length;
    assert(await laterStart(['--single-argument', ...PDF.split(' ')]) === 0, 'the later start quit');
    await waitFor(async () => (await activeUrl()) === fileUrl(PDF), 10000, 'the PDF in front');
    // (Chromium's PDF viewer has it: its title is the file's name, and the viewer is in the page)
    await waitFor(async () => (await activeTitle()) === 'Lecture notes #1.pdf', 8000, 'the PDF\'s title');
    const viewer = await t.main(({ webContents }, url) => {
      const wc = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && w.getURL() === url);
      return wc ? wc.mainFrame.framesInSubtree.map((f) => f.url) : null;
    }, fileUrl(PDF));
    assert(viewer && viewer.some((u) => /^chrome-extension:\/\/[a-z]+\/index\.html/.test(u)), 'the PDF viewer: ' + JSON.stringify(viewer));
    await t.shot('daily-pdf-opened');
    // A Linux file manager hands over the path as it is (or a file:// address).
    await laterStart([PAGE]);
    await waitFor(async () => (await activeUrl()) === fileUrl(PAGE), 10000, 'the page in front');
    await laterStart(['--single-argument', FILES + '/not there.pdf']);
    await sleep(1500);
    const after = await tabUrls();
    assert(after.length === before + 2, 'two tabs opened, no more: ' + JSON.stringify(after));
  });

  // Files dragged in from another app (Explorer, a file manager) onto the window, at x, y of the window's page
  // (target 'ui') or of a tab's page (target: a part of its address).
  const dragFiles = (target, x, y, files) => t.main(async ({ webContents }, [target, x, y, files]) => {
    const all = webContents.getAllWebContents().filter((w) => !w.isDestroyed());
    const wc = target === 'ui' ? all.find((w) => w.getURL().startsWith('bifrost://ui/browser')) : all.find((w) => w.getType() === 'webview' && w.getURL().includes(target));
    if (!wc) throw new Error('nothing to drop on: ' + target);
    const mine = !wc.debugger.isAttached();
    if (mine) wc.debugger.attach('1.3');
    try {
      // (Explorer lets a file be copied, linked or moved: Bifrost copies)
      const data = { items: [], files, dragOperationsMask: 1 | 2 | 16 };
      for (const type of ['dragEnter', 'dragOver', 'drop']) await wc.debugger.sendCommand('Input.dispatchDragEvent', { type, x, y, data, modifiers: 0 });
    } finally { if (mine) wc.debugger.detach(); }
    return true;
  }, [target, x, y, files]);
  const centerOf = (sel) => t.ui((sel) => { const el = typeof sel === 'string' ? document.querySelector(sel) : null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) }; }, sel);

  await R.step('files dropped on the window open: on a tab in it, on the tab list in new tabs at the end, on a page in a new tab next to it (one that takes files gets them instead), on the address bar in the tab in front; a folder opens nothing', async () => {
    // On a tab: that tab opens the first, the rest next to it.
    await openTab(site.url + '/next.html');
    await waitFor(async () => /next\.html$/.test(await activeUrl()), 8000, 'next');
    // (the new tab's row done moving into place before it's aimed at)
    await sleep(500);
    const tabAt = await t.ui(() => { const S = window.__wbTest.state; const w = S.workspaces.find((x) => x.id === S.activeWorkspaceId); const el = document.querySelector(`.tab[data-id="${w.activeTabId}"]`); const b = el.getBoundingClientRect(); return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) }; });
    let n = (await tabUrls()).length;
    await dragFiles('ui', tabAt.x, tabAt.y, [PDF]);
    await waitFor(async () => (await activeUrl()) === fileUrl(PDF), 8000, 'the PDF in the tab it was dropped on');
    assert((await tabUrls()).length === n, 'no new tab: ' + JSON.stringify(await tabUrls()));
    // On the tab list, below the tabs: new tabs at the end, the first in front.
    const listAt = await t.ui(() => { const b = document.getElementById('tablist-wrap').getBoundingClientRect(); return { x: Math.round(b.x + b.width / 2), y: Math.round(b.bottom - 12) }; });
    await dragFiles('ui', listAt.x, listAt.y, [PAGE, PDF]);
    await waitFor(async () => (await tabUrls()).length === n + 2, 8000, 'two new tabs');
    let urls = await tabUrls();
    assert(JSON.stringify(urls.slice(-2)) === JSON.stringify([fileUrl(PAGE), fileUrl(PDF)]) && (await activeUrl()) === fileUrl(PAGE), 'at the end, the first in front: ' + JSON.stringify([urls, await activeUrl()]));
    // A folder: nothing.
    n = urls.length;
    await dragFiles('ui', listAt.x, listAt.y, [FILES]);
    await sleep(1000);
    assert((await tabUrls()).length === n, 'a folder opened: ' + JSON.stringify(await tabUrls()));
    // On a page that doesn't take files: a new tab next to it, in front (as Chrome does now).
    await openTab(site.url + '/next.html?drop');
    await waitFor(async () => /next\.html\?drop$/.test(await activeUrl()), 8000, 'a page');
    await sleep(500);
    await dragFiles('next.html?drop', 300, 200, [PDF]);
    await waitFor(async () => (await activeUrl()) === fileUrl(PDF), 8000, 'the PDF dropped on the page, in front');
    urls = await tabUrls();
    const at = urls.findIndex((u) => /next\.html\?drop$/.test(u));
    assert(at >= 0 && urls[at + 1] === fileUrl(PDF), 'next to the page, which stays: ' + JSON.stringify(urls));
    // On a page that takes files: it gets them; nothing opens.
    await openTab(site.url + '/zone.html');
    await waitFor(async () => /zone\.html$/.test(await activeUrl()), 8000, 'the drop zone');
    await sleep(500);
    n = (await tabUrls()).length;
    await dragFiles('zone.html', 300, 200, [PDF, PAGE]);
    await waitFor(async () => (await activeTitle()) === 'Got Lecture notes #1.pdf, a page.html', 8000, 'the page got the files');
    assert((await tabUrls()).length === n && /zone\.html$/.test(await activeUrl()), 'nothing opened: ' + JSON.stringify(await tabUrls()));
    // On the address bar: the tab in front opens it.
    const addr = await centerOf('#address-input');
    await dragFiles('ui', addr.x, addr.y, [PAGE]);
    await waitFor(async () => (await activeUrl()) === fileUrl(PAGE), 8000, 'the page, in the tab in front');
    assert((await tabUrls()).length === n, 'no new tab: ' + JSON.stringify(await tabUrls()));
  });

  await R.step('after a restart, the tabs come back where they were', async () => {
    await typeInAddress(site.url + '/next.html');
    await waitFor(async () => /next\.html$/.test(await activeUrl()), 8000, 'next');
    await openTab(site.url + '/index.html');
    await waitFor(async () => /index\.html$/.test(await activeUrl()), 8000, 'home');
    await sleep(1500);   // (the session is saved shortly after changes)
    const before = await t.ui(() => [...document.querySelectorAll('.tab[data-id] .tab-title')].map((e) => e.textContent));
    await t.app.close();
    t = await launch({ profile: PROFILE, fresh: false, env: { BIFROST_TEST: '1' } });
    quietDialogs();
    const after = await waitFor(async () => {
      const titles = await t.ui(() => [...document.querySelectorAll('.tab[data-id] .tab-title')].map((e) => e.textContent));
      return titles.length >= before.length ? titles : null;
    }, 15000, 'tabs back');
    assert(JSON.stringify(after.slice(0, before.length)) === JSON.stringify(before), 'same tabs: ' + JSON.stringify({ before, after }));
    assert(/index\.html$/.test(await activeUrl()), 'the same tab active: ' + await activeUrl());
  });

  await R.step('while Bifrost is still starting (Widevine isn’t there yet) the window already works: its tabs are listed, its own pages open at once, a web page asked for waits, and they all start once it has', async () => {
    await sleep(1500);
    await t.app.close();
    // (a start that takes this much longer, as one that waits for Widevine does)
    t = await launch({ profile: PROFILE, fresh: false, env: { BIFROST_TEST: '1', BIFROST_START_HOLD_MS: '14000' } });
    quietDialogs();
    const started = () => t.main(() => !!global.__bifrost.isStarted);
    const guests = () => t.main(({ webContents }) => webContents.getAllWebContents().filter((w) => !w.isDestroyed() && w.getType() === 'webview').map((w) => w.getURL()));
    const look = () => t.ui(() => { const S = window.__wbTest.state; return { ready: !!S.ready, tabs: document.querySelectorAll('.tab[data-id]').length, views: document.querySelectorAll('#views webview').length, address: (document.getElementById('address-input') || {}).value || '' }; });
    let l = await look();
    assert(!(await started()), 'Bifrost had started before the window could be looked at (a slow machine?)');
    assert(l.ready && l.tabs >= 2, 'the window, with its tabs: ' + JSON.stringify(l));
    assert(l.views === 0 && !(await guests()).length, 'a web page started before Bifrost had: ' + JSON.stringify([l, await guests()]));
    // One of Bifrost's own pages: at once.
    await cmd('openSettings');
    await waitFor(async () => (await guests()).some((u) => u.startsWith('bifrost://settings')), 4000, 'Settings, while still starting');
    assert(!(await started()), 'Bifrost had started by then');
    // A web page asked for in it: once Bifrost has started.
    await typeInAddress(site.url + '/next.html');
    await sleep(700);
    const mid = await guests();
    assert(!(await started()), 'Bifrost had started by then');
    assert(!mid.some((u) => /^https?:/.test(u)), 'a web page started before Bifrost had: ' + JSON.stringify(mid));
    await waitFor(started, 20000, 'Bifrost started');
    await waitFor(async () => (await guests()).some((u) => /next\.html$/.test(u)), 8000, 'the page asked for while starting');
    assert(/next\.html$/.test(await activeUrl()), 'the tab it was asked for in: ' + await activeUrl());
    // …and the tabs that were there: theirs too, when you go to one.
    await cmd('prevTab');
    await waitFor(async () => (await guests()).some((u) => /index\.html$/.test(u)), 8000, 'a tab from before, loaded');
  });
} finally {
  const failed = R.summary();
  if (process.env.TRACE2) console.log((await t.ui(() => window.__dlog || []).catch(() => [])).join('\n'));
  const errors = t.logs.filter((l) => /\[ui (error|pageerror)\]/.test(l));
  if (errors.length) console.log('\nUI errors:\n' + errors.join('\n').slice(0, 3000));
  await t.app.close().catch(() => {});
  site.stop();
  process.exitCode = failed ? 1 : 0;
}
