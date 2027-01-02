import { launch, startSite, sleep, xinput, OUT } from './lib.mjs';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
const say = (...a) => console.log('[mac]', ...a);
const part = async (name, fn) => { if (process.env.PARTS && !process.env.PARTS.split(',').includes(name)) return; try { await fn(); } catch (e) { say('FAILED', name, String(e && e.stack || e).slice(0, 700)); } };
const sc = (n) => { spawnSync('screencapture', ['-x', `${OUT}/${n}.png`]); };
const x = xinput();
say('modes', await x.cmd('modes'));
say('mode', await x.cmd('mode', 1920, 1080)); await sleep(1500);
const site = await startSite(undefined, { routes: { '/box': (q, r) => { r.setHeader('content-type', 'text/html'); r.end('<title>Box</title><body style="font:16px sans-serif"><textarea id=a rows=6 cols=60 autofocus>one two three four</textarea><p>words on the page'); } } });
const t = await launch({ profile: 'mac', width: 1280, height: 800, settings: { onboarding: { done: true }, gestures: { enabled: true } } });
say('work area', JSON.stringify(await t.main(({ screen }) => screen.getPrimaryDisplay())));
const go = (u) => t.ui((u) => { const S = window.__wbTest.state, w = S.workspaces.find((q) => q.id === S.activeWorkspaceId), tb = S.tabs.find((q) => q.id === w.activeTabId); tb.wv.loadURL(u).catch(() => {}); }, u);
await sleep(2500); sc('01-start');
const M = { c: 'Control_L', s: 'Shift_L', a: 'Alt_L', m: 'Mac_Control' };
const press = async (mods, k) => { for (const q of mods) { await x.keyDown(M[q]); await sleep(15); } await x.key(k); await sleep(20); for (const q of [...mods].reverse()) await x.keyUp(M[q]); await sleep(15); };
// the commands a key gets to, not run
const hold = (on) => t.main((_e, on) => { const c = global.__bifrost.registry.list()[0]; if (!c.__send) c.__send = c.send; global.__cmds = []; c.send = on ? function (ch, ...a) { if (ch === 'command') { global.__cmds.push(a[0]); return; } return c.__send.call(c, ch, ...a); } : c.__send; }, on);
const ran = () => t.ui(async () => { const st = await import('bifrost://ui/js/state.js'); if (!window.__ran) { window.__ran = []; st.on('ran', (id) => window.__ran.push(id)); } return window.__ran.splice(0); });
await go(site.url + '/box'); await sleep(2000);
await ran(); await hold(true);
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
const keysAt = async (label, cx, cy) => {
  const bad = [];
  await x.click(cx, cy); await sleep(400);
  for (const [mods, k, want] of KEYS) {
    if (label === 'writing' && (k === 'Left' || k === 'Right') && mods === 'c') continue;
    await t.main(() => { global.__cmds = []; }); await ran();
    await press([...mods], k); await sleep(170);
    const got = [...await t.main(() => global.__cmds), ...(await ran()).map((i) => 'ui:' + i)];
    if (got.length !== 1 || got[0].replace('ui:', '') !== want) bad.push(`${mods}+${k} ${want}: ${JSON.stringify(got)}`);
  }
  say('keys', label, bad.length ? '\n   ' + bad.join('\n   ') : 'all ' + KEYS.length);
};
await part('back', async () => {
  await t.main(({ webContents }) => { global.__nav = []; for (const w of webContents.getAllWebContents()) if (w.getType() === 'webview') w.on('did-start-navigation', (e) => global.__nav.push(e.url + ' ' + e.isSameDocument)); });
  await x.click(800, 500); await sleep(300); await press(['c'], 'Left'); await sleep(600);
  say('⌘← on a page', JSON.stringify(await t.main(() => [global.__nav, global.__cmds])), JSON.stringify(await ran()));
  await go(site.url + '/box'); await sleep(1500);
});
await part('keys', () => keysAt('on a page', 800, 500));
await go(site.url + '/box'); await sleep(1500);
// writing in a page: the Mac's own editing keys
const box = () => t.guest('/box', 'JSON.stringify([a.value, a.selectionStart, a.selectionEnd, document.activeElement.id])');
await x.click(420, 130); await sleep(300);
await part('editing', async () => {
const edit = async (label, mods, k) => { await t.main(() => { global.__cmds = []; }); await press([...mods], k); await sleep(200); say('editing', label, await box(), JSON.stringify(await t.main(() => global.__cmds))); };
await edit('⌘←', 'c', 'Left'); await edit('⌥→', 'a', 'Right'); await edit('⇧⌘→', 'sc', 'Right'); await edit('⌘X', 'c', 'x'); await edit('⌘V', 'c', 'v'); await edit('⌘V', 'c', 'v'); await edit('⌘Z', 'c', 'z'); await edit('⇧⌘Z', 'sc', 'z');
await edit('⌘A', 'c', 'a'); await edit('⌘C', 'c', 'c'); await edit('⌘→', 'c', 'Right'); await edit('⌥⌫', 'a', 'BackSpace'); await edit('⌘⌫', 'c', 'BackSpace'); await edit('⌘←, at the start', 'c', 'Left');
await keysAt('writing', 420, 130);
});
await hold(false); await ran();
// the window's own boxes: the launcher
await part('launcher', async () => {
await press(['c'], 't'); await sleep(900); sc('02-launcher');
for (const c of 'mars rover') await x.key(c === ' ' ? 'space' : c);
await sleep(900); sc('03-launcher-typed');
const q = () => t.ui(() => { const i = document.querySelector('.launcher-layer input'); return i ? [i.value, i.selectionStart, i.selectionEnd] : null; });
const inBox = async (label, mods, k) => { await ran(); await press([...mods], k); await sleep(250); say('launcher', label, JSON.stringify(await q()), JSON.stringify(await ran())); };
await inBox('⌘←', 'c', 'Left'); await inBox('⌥→', 'a', 'Right'); await inBox('⌘A', 'c', 'a'); await inBox('⌘C', 'c', 'c'); await inBox('⌘→', 'c', 'Right'); await inBox('⌘V', 'c', 'v'); await inBox('⌘Z', 'c', 'z'); await inBox('⌃N', 'm', 'n'); await inBox('⌃P', 'm', 'p');
await press([], 'Escape'); await sleep(200); await press([], 'Escape'); await sleep(500);
});
// the menu bar
await part('menus', async () => {
await x.click(700, 500); await sleep(300);
for (const [n, mx] of [['bifrost', 60], ['file', 110], ['edit', 150], ['view', 195], ['history', 250], ['bookmarks', 325], ['tab', 390], ['tools', 430], ['window', 485], ['help', 540]]) { await x.cmd('move', mx, 12); await sleep(60); await x.cmd('down', 1); await x.cmd('up', 1); await sleep(700); sc('04-menu-' + n); await x.key('Escape'); await sleep(350); }
});
// no window open
await part('nowindow', async () => {
say('windows', await t.main(({ BrowserWindow }) => BrowserWindow.getAllWindows().length));
await press(['c'], 't'); await sleep(600); await press([], 'Escape'); await sleep(300);
await t.main(() => global.__require('./menubar').run('closeWindow')); await sleep(1500);
say('closed', await t.main(({ BrowserWindow, app }) => [BrowserWindow.getAllWindows().length, app.isReady()])); sc('05-no-window');
await press(['c'], 'comma'); await sleep(3500); sc('06-settings-reopened');
say('opened', JSON.stringify(await t.main(({ BrowserWindow }) => { const c = global.__bifrost.registry.list(); return [BrowserWindow.getAllWindows().length, c.map((q) => q.tabs.map((a) => a.url))]; })));
await t.main(() => global.__require('./menubar').run('closeWindow')); await sleep(1500);
await t.main(({ app }) => app.emit('activate', {}, false)); await sleep(2500);
say('dock', JSON.stringify(await t.main(() => global.__bifrost.registry.list().map((q) => q.tabs.map((a) => a.url)))));
});
say('log', t.logs.filter((l) => !/DevTools listening|Debugger/.test(l)).slice(-40).join('\n'));
await t.close();

// every layout, as it is on the screen
const LAY = {
  'vertical': {}, 'right': { sidebarSide: 'right' }, 'collapsed': { sidebarCollapsed: true }, 'collapsed-right': { sidebarCollapsed: true, sidebarSide: 'right' }, 'autohide-side': { sidebarAutoHide: true },
  'autohide-side-right': { sidebarAutoHide: true, sidebarSide: 'right' }, 'autohide-top': { topbarAutoHide: true }, 'autohide-both': { topbarAutoHide: true, sidebarAutoHide: true }, 'autohide-both-right': { topbarAutoHide: true, sidebarAutoHide: true, sidebarSide: 'right' },
  'horizontal': { tabLayout: 'horizontal' }, 'horizontal-autohide': { tabLayout: 'horizontal', topbarAutoHide: true }, 'compact': { compactToolbar: true }, 'compact-horizontal': { compactToolbar: true, tabLayout: 'horizontal' }, 'tall': { sizes: { toolbarHeight: 60 } }, 'low': { sizes: { toolbarHeight: 30 } },
  'systembar': { useSystemTitleBar: true }, 'compact-right': { compactToolbar: true, sidebarSide: 'right' },
};
for (const [n, ap] of Object.entries(LAY)) await part('layouts', async () => {
  const w = await launch({ profile: 'lay-' + n, width: 1100, height: 640, settings: { onboarding: { done: true }, appearance: ap } });
  const pr = await w.app.firstWindow().catch(() => null); void pr;
  await w.ui((u) => { const S = window.__wbTest.state, q = S.workspaces.find((z) => z.id === S.activeWorkspaceId), tb = S.tabs.find((z) => z.id === q.activeTabId); tb.wv.loadURL(u).catch(() => {}); }, site.url + '/index.html');
  await x.move(600, 300); await sleep(2200);
  spawnSync('screencapture', ['-x', '-R', '0,0,1120,700', `${OUT}/lay-${n}.png`]);
  if (/autohide/.test(n)) { await x.move(600, 2); await sleep(900); spawnSync('screencapture', ['-x', '-R', '0,0,1120,700', `${OUT}/lay-${n}-top.png`]); await x.move(/right/.test(n) ? 1098 : 1, 300); await sleep(900); spawnSync('screencapture', ['-x', '-R', '0,0,1120,700', `${OUT}/lay-${n}-side.png`]); }
  await w.close();
});
x.close(); site.stop();
process.exit(0);
