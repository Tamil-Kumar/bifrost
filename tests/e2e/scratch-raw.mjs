// keys on a Mac with nothing attached to the pages (the test driver keeps them thinking they have the keyboard): only the main process is spoken to
import { startSite, sleep, xinput, ELECTRON, APP, OUT, PROFILES, freePort } from './lib.mjs';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
const say = (...a) => console.log('[raw]', ...a);
const sc = (n) => { spawnSync('screencapture', ['-x', `${OUT}/${n}.png`]); };
const MACOS = process.platform === 'darwin';
const site = await startSite(undefined, { routes: { '/box': (q, r) => { r.setHeader('content-type', 'text/html'); r.end('<title>Box</title><body style="font:16px sans-serif"><textarea id=a rows=6 cols=60>one two three four</textarea><p>words on the page'); }, '/links': (q, r) => { r.setHeader('content-type', 'text/html'); r.end('<title>Links</title><body style="margin:0"><a href="/box?from" style="display:block;height:400px;background:#dde">a link</a>'); } } });
const x = xinput(), OY = MACOS ? 31 : 0;
const click = async (a, b) => { await x.cmd('move', a, b + OY); await sleep(40); await x.cmd('down', 1); await sleep(30); await x.cmd('up', 1); };
async function start(name, settings = {}) {
  const dir = PROFILES + '/' + name; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(dir + '/settings.json', JSON.stringify({ onboarding: { done: true }, ...settings }));
  const port = await freePort();
  const p = spawn(ELECTRON, [`--inspect=127.0.0.1:${port}`, APP, '--profile=' + dir, '--use-mock-keychain'], { env: { ...process.env, BIFROST_TEST: '1' }, stdio: 'ignore' });
  let ws; for (let i = 0; i < 60 && !ws; i++) { await sleep(300); try { ws = (await (await fetch(`http://127.0.0.1:${port}/json`)).json())[0].webSocketDebuggerUrl; } catch { /* soon */ } }
  const s = new WebSocket(ws); await new Promise((r) => { s.onopen = r; });
  let id = 0; const wait = new Map(); s.onmessage = (m) => { const d = JSON.parse(m.data); if (wait.has(d.id)) { wait.get(d.id)(d.result); wait.delete(d.id); } };
  const ev = async (expression) => { const r = await new Promise((res) => { wait.set(++id, res); s.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: `(async () => { const { webContents, BrowserWindow, app, screen } = global.__require('electron'); ${expression} })()`, awaitPromise: true, returnByValue: true } })); }); return r.exceptionDetails ? 'ERR ' + (r.exceptionDetails.exception || {}).description : r.result.value; };
  for (let i = 0; i < 60; i++) { if (await ev('return !!(global.__bifrost && global.__bifrost.registry && global.__bifrost.registry.list().length && global.__bifrost.registry.list()[0].uiReady)') === true) break; await sleep(300); }
  await ev(`const w = BrowserWindow.getAllWindows()[0]; w.setContentBounds({ x: 0, y: ${OY}, width: 1280, height: 800 }); app.focus({ steal: true }); w.focus();`); await sleep(2000);
  return { ev, ui: (code) => ev(`return await global.__bifrost.registry.list()[0].win.webContents.executeJavaScript(${JSON.stringify(code)}, true)`), guest: (m, code) => ev(`const g = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && w.getURL().includes('${m}')); return g ? await g.executeJavaScript(${JSON.stringify(code)}) : 'no page'`), close: async () => { s.send(JSON.stringify({ id: ++id, method: 'Runtime.evaluate', params: { expression: 'global.__require("electron").app.exit(0)' } })); await sleep(1500); p.kill(); } };
}
const M = MACOS ? { c: 'Control_L', s: 'Shift_L', a: 'Alt_L', m: 'Mac_Control' } : { c: 'Control_L', s: 'Shift_L', a: 'Alt_L', m: 'Super_L' };
const press = async (mods, k) => { for (const q of mods) { await x.keyDown(M[q]); await sleep(15); } await x.key(k); await sleep(20); for (const q of [...mods].reverse()) await x.keyUp(M[q]); await sleep(15); };
const KEYS = [
  ['c', 't', 'newTab'], ['c', 'l', 'focusAddress'], ['c', 'k', 'launcher'], ['m', 'space', 'launcher'], ['sc', 'p', 'commandPalette'], ['c', 'f', 'find'], ['c', 'g', 'findNext'], ['sc', 'g', 'findPrev'],
  ['c', 'bracketleft', 'back'], ['c', 'bracketright', 'forward'], ['c', 'Left', 'back'], ['c', 'Right', 'forward'], ['c', 'r', 'reload'], ['sc', 'r', 'hardReload'], ['sc', 'h', 'home'],
  ['c', 'equal', 'zoomIn'], ['sc', 'equal', 'zoomIn'], ['c', 'minus', 'zoomOut'], ['c', '0', 'zoomReset'], ['c', 'd', 'bookmarkPage'], ['ac', 'r', 'readerMode'], ['sc', 's', 'screenshot'], ['m', 'm', 'muteTab'],
  ['m', 'Tab', 'nextTab'], ['ms', 'Tab', 'prevTab'], ['ac', 'Right', 'nextTab'], ['sc', 'bracketright', 'nextTab'], ['c', '1', 'tab1'], ['c', '9', 'lastTab'], ['sc', 'backslash', 'splitWithNext'], ['c', 'backslash', 'splitPick'],
  ['mc', 'Right', 'focusNextPane'], ['mc', 's', 'toggleSidebar'], ['sc', 'b', 'toggleBookmarksBar'], ['sc', 'f', 'toggleCompact'], ['sc', 'o', 'panelBookmarks'], ['c', 'y', 'panelHistory'], ['sc', 'j', 'panelDownloads'],
  ['c', 'comma', 'openSettings'], ['sc', 'BackSpace', 'clearData'], ['ms', 'z', 'zap'], ['ms', 'w', 'watchPage'], ['ms', 'a', 'toggleWebDarkSite'], ['ms', 'd', 'toggleWebDark'], ['ac', 'u', 'viewSource'], ['ac', 'i', 'devtools'],
  ['', 'F12', 'devtools'], ['', 'F5', 'reload'], ['', 'F6', 'focusAddress'], ['', 'F3', 'findNext'], ['mc', 'f', 'fullscreen'], ['m', '1', 'workspace1'], ['ac', 'Down', 'nextWorkspace'], ['s', 'Escape', 'taskManager'], ['c', 'p', 'print'], ['c', 's', 'savePage'],
  ['c', 'w', 'closeTab'], ['sc', 't', 'reopenTab'], ['c', 'n', 'newWindow'], ['sc', 'n', 'newPrivateWindow'], ['sc', 'w', 'closeWindow'],
];
if (!process.env.MORE) {
const b = await start('raw');
// commands, told apart by how they came (from main: a reserved key or the menu; from the window itself), and not run
await b.ev(`const c = global.__bifrost.registry.list()[0]; const send = c.send; global.__cmds = []; c.send = function (ch, ...a) { if (ch === 'command') { global.__cmds.push(a[0] + (a[1] && a[1].wcId != null ? ' reserved' : ' menu')); return; } return send.call(c, ch, ...a); };`);
await b.ev(`global.__bifrost.registry.lastFocused().send('open-url', { url: '${site.url}/box', background: false })`); await sleep(2500);
// (the window's own, and the page's hand-me-downs: a click listener on what main.js calls)
await b.ui(`(async () => { const st = await import('bifrost://ui/js/state.js'); window.__ran = []; st.on('ran', (id) => window.__ran.push(id + ' window')); })()`);
const got = async () => [...(await b.ev('return global.__cmds.splice(0)') || []), ...(await b.ui('window.__ran.splice(0)') || [])];
const text = () => b.guest('/box', 'JSON.stringify([a.value, a.selectionStart, a.selectionEnd, document.activeElement.id, document.hasFocus()])');
const all = async (label, prepare, skip = new Set()) => {
  await prepare(); const bad = [], how = {};
  for (const [mods, k, want] of KEYS) {
    if (skip.has(mods + '+' + k)) continue;
    await got(); await press([...mods], k); await sleep(190); const g = await got();
    if (g.length !== 1 || g[0].split(' ')[0] !== want) bad.push(`${mods}+${k} ${want}: ${JSON.stringify(g)}`); else { const w = g[0].split(' ')[1]; how[w] = (how[w] || 0) + 1; }
    if (g.some((q) => / window$/.test(q))) { await press([], 'Escape'); await sleep(150); await press([], 'Escape'); await prepare(); }
  }
  say('keys', label, JSON.stringify(how), bad.length ? '\n   ' + bad.join('\n   ') : '');
};
await click(800, 500); await sleep(400); await x.key('q'); await sleep(200); say('on the page, nothing to write in:', await text());
await all('on a page', async () => { await click(800, 500); await sleep(300); });
await click(420, 130); await sleep(300); await x.key('q'); await sleep(200); say('in its box:', await text()); await press([], 'BackSpace');
const edit = async (label, mods, k) => { await got(); await press([...mods], k); await sleep(220); say('editing', label, await text(), JSON.stringify(await got())); };
await edit('⌘←', 'c', 'Left'); await edit('⌥→', 'a', 'Right'); await edit('⇧⌘→', 'sc', 'Right'); await edit('⌘X', 'c', 'x'); await edit('⌘V', 'c', 'v'); await edit('⌘V', 'c', 'v'); await edit('⌘Z', 'c', 'z'); await edit('⇧⌘Z', 'sc', 'z');
await edit('⌘A', 'c', 'a'); await edit('⌘C', 'c', 'c'); await edit('⌘→', 'c', 'Right'); await edit('⌥⌫', 'a', 'BackSpace'); await edit('⌘⌫', 'c', 'BackSpace'); await edit('⌘←, at the start', 'c', 'Left'); await edit('⌥R', 'a', 'r');
await all('writing in a page', async () => { await click(420, 130); await sleep(250); });
// Command-Q where a page takes every key
await b.guest('/box', 'addEventListener("keydown", (e) => e.preventDefault(), true), 1'); await click(800, 500); await sleep(300); await got(); await press(['c'], 'k'); await sleep(250); say('⌘K, a page that takes it', JSON.stringify(await got())); await press(['c'], 't'); await sleep(250); say('⌘T, all the same', JSON.stringify(await got()));
let alive = true; await b.ev(`app.on('will-quit', () => { global.__quitting = 1; })`); await press(['c'], 'q'); await sleep(2500); try { await Promise.race([b.ev('return 1'), sleep(1500).then(() => { throw new Error('gone'); })]); } catch { alive = false; } say('⌘Q, a page that takes every key:', alive ? 'still there' : 'quit');
}
// the mouse and the touchpad in pages
const n = await start('raw2');
await n.ev(`global.__bifrost.registry.lastFocused().send('open-url', { url: '${site.url}/links', background: false })`); await sleep(2200);
const tabsNow = () => n.ui(`(() => { const S = window.__wbTest.state, w = S.workspaces.find((q) => q.id === S.activeWorkspaceId); return JSON.stringify([S.tabs.map((t) => t.url.replace(/^.*:\\d+/, '')), S.tabs.findIndex((t) => t.id === w.activeTabId), !!document.querySelector('.menu-layer')]); })()`);
await click(800, 600); await sleep(500); say('tabs', await tabsNow());
await n.guest('/links', `globalThis.__m = []; for (const k of ['mousedown', 'mouseup', 'auxclick']) addEventListener(k, (e) => __m.push(k + e.button), true), 1`);
await x.keyDown('Control_L'); await sleep(40); await click(500, 300); await sleep(60); await x.keyUp('Control_L'); await sleep(900); say('⌘-click', await tabsNow());
await x.keyDown('Control_L'); await x.keyDown('Shift_L'); await sleep(40); await click(500, 300); await sleep(60); await x.keyUp('Shift_L'); await x.keyUp('Control_L'); await sleep(900); say('⇧⌘-click', await tabsNow());
await n.ui(`window.__wbTest.command('tab2')`); await sleep(500);
await x.cmd('move', 500, 300 + OY); await x.cmd('down', 2); await x.cmd('up', 2); await sleep(900); say('the wheel pressed on it', await tabsNow());
await n.ui(`window.__wbTest.command('tab2')`); await sleep(500);
await x.keyDown('Mac_Control'); await sleep(40); await click(500, 300); await sleep(60); await x.keyUp('Mac_Control'); await sleep(700); say('⌃-click', await tabsNow()); sc('raw-menu'); await x.key('Escape'); await sleep(400);
await x.cmd('move', 520, 300 + OY); await x.cmd('down', 3); await x.cmd('up', 3); await sleep(700); say('a right click', await tabsNow()); await x.key('Escape'); await sleep(400);
await click(500, 300); await sleep(1500); say('a click on it', await tabsNow()); await n.guest('/box', `globalThis.__m = []; for (const k of ['mousedown', 'mouseup', 'auxclick']) addEventListener(k, (e) => __m.push(k + e.button), true), 1`);
await x.cmd('move', 500, 500 + OY); await x.cmd('down', 8); await x.cmd('up', 8); await sleep(1200); say('the mouse’s Back button', await tabsNow(), await n.guest('/box', 'JSON.stringify(globalThis.__m || null)'));
await x.cmd('down', 9); await x.cmd('up', 9); await sleep(1200); say('its Forward button', await tabsNow());
// two fingers apart: who hears of it, the page or the window
const hear = `window.__w = window.__w || (addEventListener('wheel', (e) => window.__w.push([e.ctrlKey, +e.deltaY.toFixed(2), e.wheelDeltaY, e.deltaX, e.target.tagName, Math.round(e.clientX), Math.round(e.clientY), e.cancelable]), { passive: true, capture: true }), [])`;
const pages = (code) => n.ev(`const r = []; for (const g of webContents.getAllWebContents()) if (g.getType() === 'webview' && g.getURL().includes('/box')) r.push(await g.executeJavaScript(${JSON.stringify(code)})); return r`);
await pages(hear); await n.ui(hear);
const pinched = async (what) => { await sleep(700); say(what, 'page', JSON.stringify((await pages(`[visualViewport.scale, devicePixelRatio, window.__w.length, window.__w.splice(0).slice(0, 3)]`)).filter((q) => q[2])), 'window', JSON.stringify(await n.ui(`[visualViewport.scale, window.__w.splice(0).slice(0, 3)]`))); };
await pinched('before'); await x.cmd('move', 600, 300 + OY); await sleep(100);
await x.cmd('zoom', 'began', 0); for (let i = 0; i < 20; i++) { await x.cmd('zoom', 'changed', 0.06); await sleep(16); } await x.cmd('zoom', 'ended', 0); await pinched('two fingers apart'); sc('raw-zoomed');
await x.cmd('pad', 'began', 'none', 0, -20); for (let i = 0; i < 5; i++) { await x.cmd('pad', 'changed', 'none', 0, -20); await sleep(16); } await x.cmd('pad', 'ended', 'none', 0, 0); await pinched('two fingers up');
await x.keyDown('Mac_Control'); await x.cmd('pad', 'began', 'none', 0, -20); for (let i = 0; i < 5; i++) { await x.cmd('pad', 'changed', 'none', 0, -20); await sleep(16); } await x.cmd('pad', 'ended', 'none', 0, 0); await x.keyUp('Mac_Control'); await pinched('two fingers up with the Control key');
await x.cmd('zoom', 'began', 0); for (let i = 0; i < 8; i++) { await x.cmd('zoom', 'changed', -0.06); await sleep(16); } await x.cmd('zoom', 'ended', 0); await pinched('two fingers together, 0.6');
await x.cmd('zoom', 'began', 0); for (let i = 0; i < 2; i++) { await x.cmd('zoom', 'changed', 0.04); await sleep(16); } await x.cmd('zoom', 'ended', 0); await pinched('two fingers a little apart');
await x.cmd('wheel', 'down', 1); await pinched('the mouse’s wheel'); await x.keyDown('Mac_Control'); await x.cmd('wheel', 'down', 2); await x.keyUp('Mac_Control'); await pinched('the mouse’s wheel with the Control key');
await pages(`window.__taken = 0; addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); window.__taken++; } }, { passive: false }); 1`);
await x.cmd('zoom', 'began', 0); for (let i = 0; i < 20; i++) { await x.cmd('zoom', 'changed', 0.06); await sleep(16); } await x.cmd('zoom', 'ended', 0); await pinched('two fingers apart, the page takes it'); say('taken', JSON.stringify(await pages('window.__taken')));
await n.close();
x.close(); site.stop(); process.exit(0);
