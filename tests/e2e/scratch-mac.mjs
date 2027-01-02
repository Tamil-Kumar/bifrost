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
const who = () => t.main(({ webContents }) => { const w = webContents.getFocusedWebContents(); return w ? w.getType() + ' ' + w.getURL().slice(0, 40) : 'none'; });
const active = () => t.ui(() => { const a = document.activeElement; return a && (a.id || a.tagName) + ' ' + document.hasFocus(); });
await part('focus', async () => {
  await t.main(({ webContents }) => { global.__bi = []; for (const w of webContents.getAllWebContents()) if (!w.__l) { w.__l = true; w.on('before-input-event', (e, i) => { if (i.type === 'keyDown') global.__bi.push([w.getType(), i.code]); }); } });
  const at = async (label) => { await t.main(() => { global.__bi = []; }); await x.key('q'); await sleep(250); say('focus', label, '|', await who(), '|', await active(), '|', JSON.stringify(await t.main(() => global.__bi))); };
  await at('start');
  await go(site.url + '/index.html'); await sleep(1200); await at('another page');
  await x.click(800, 500); await sleep(400); await at('clicked its blank part');
  await go(site.url + '/box'); await sleep(1500); await at('another page');
  await x.click(800, 500); await sleep(400); await at('clicked its blank part');
  await x.click(420, 130); await sleep(400); await at('clicked its box');
  await x.click(800, 500); await sleep(400); await at('clicked its blank part');
  await x.click(800, 500); await sleep(1400); await at('and again');
  await go(site.url + '/box'); await sleep(1500);
});
await part('fs', async () => {
  const b = () => t.main(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; return [w.getBounds(), w.isFullScreen()]; });
  await t.main(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 60, y: 80, width: 900, height: 600 })); await sleep(500); say('bounds', JSON.stringify(await b()));
  await press(['m', 'c'], 'f'); await sleep(2500); say('full screen', JSON.stringify(await b())); await press(['m', 'c'], 'f'); await sleep(2500); say('back', JSON.stringify(await b()));
  // by its corner, with the mouse
  await t.main(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 60, y: 80, width: 900, height: 600 })); await sleep(400);
  await x.cmd('move', 959, 679); await sleep(200); await x.cmd('down', 1); for (let i = 1; i <= 10; i++) { await x.cmd('move', 959 + i * 10, 679 + i * 5); await sleep(20); } await x.cmd('up', 1); await sleep(500); say('dragged', JSON.stringify(await b()));
  await press(['m', 'c'], 'f'); await sleep(2500); await press(['m', 'c'], 'f'); await sleep(2500); say('back', JSON.stringify(await b()));
  // two presses on the bar, where it has nothing
  for (const [n, sel] of [['sidebar top', '#sidebar-top'], ['toolbar', '#toolbar']]) {
    const spot = await t.ui((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); for (let px = r.right - 2; px > r.left; px -= 2) { const e = document.elementFromPoint(px, r.top + 20); if (e && !e.closest('button, input, #address, .tab') && getComputedStyle(e).webkitAppRegion !== 'no-drag' && !document.elementFromPoint(px - 8, r.top + 20).closest('button, input, #address')) return [px - 4, r.top + 20, e.id || e.className]; } return null; }, sel);
    const o = (await b())[0]; if (!spot) { say('two presses', n, 'no room'); continue; }
    await x.cmd('move', o.x + spot[0], o.y + spot[1]); await sleep(150); await x.cmd('clicks', 1); await x.cmd('down', 1); await x.cmd('up', 1); await x.cmd('clicks', 2); await x.cmd('down', 1); await x.cmd('up', 1); await sleep(1200); say('two presses', n, JSON.stringify(spot), JSON.stringify(o), '->', JSON.stringify(await b()));
    await t.main(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; if (w.isMaximized()) w.unmaximize(); w.setBounds({ x: 60, y: 80, width: 900, height: 600 }); }); await sleep(600);
    // and dragged by it
    await x.cmd('move', 60 + spot[0], 80 + spot[1]); await sleep(150); await x.cmd('down', 1); for (let i = 1; i <= 8; i++) { await x.cmd('move', 60 + spot[0] + i * 10, 80 + spot[1] + i * 5); await sleep(20); } await x.cmd('up', 1); await sleep(500); say('dragged by', n, JSON.stringify(await b()));
    await t.main(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 60, y: 80, width: 900, height: 600 })); await sleep(300);
  }
  await t.main(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentBounds({ x: 0, y: 30, width: 1280, height: 800 })); await sleep(400);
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
// the View menu in full screen and out of it: the system's own words for it
await part('menufs', async () => {
  const view = async (n) => { await x.cmd("move", 228, 0); await sleep(1500); await x.cmd("move", 228, 12); await sleep(300); await x.cmd('down', 1); await sleep(40); await x.cmd('up', 1); await sleep(900); sc(n); await press([], 'Escape'); await sleep(300); await x.cmd('move', 700, 500); await sleep(500); };
  await view('menufs-1'); await press(['m', 'c'], 'f'); await sleep(3000); await view('menufs-2'); await press(['m', 'c'], 'f'); await sleep(3000); await view('menufs-3');
  const fs = () => t.main(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen());
  const fn = async () => { await x.keyDown('Fn'); await x.key('f'); await x.keyUp('Fn'); await sleep(3000); return fs(); };
  say('fn F', await fn(), await fn());
  // the menu bar's own item, by the mouse: the last one
  const pick = async () => { await x.cmd('move', 228, 12); await sleep(300); await x.cmd('down', 1); await sleep(40); await x.cmd('up', 1); await sleep(900); await press([], 'Up'); await sleep(200); sc('menufs-4'); await press([], 'Return'); await sleep(3000); return fs(); };
  say('from the menu', await pick()); await press(['m', 'c'], 'f'); await sleep(3000); say('and back', await fs());
  // a page in full screen, out with fn F
  await t.main(({ webContents }) => webContents.getAllWebContents().find((w) => w.getType() === 'webview' && /box/.test(w.getURL())).executeJavaScript('document.documentElement.requestFullscreen().then(() => 1)', true)); await sleep(3000);
  say('a page in it', await fs(), 'fn F', await fn(), 'the page', await t.main(({ webContents }) => webContents.getAllWebContents().find((w) => w.getType() === 'webview' && /box/.test(w.getURL())).executeJavaScript('!!document.fullscreenElement', true)), 'the window', await t.ui(() => [!!document.fullscreenElement, document.documentElement.className]));
});
// how macOS treats an item for full screen, written in different ways
await part('menuv', async () => {
  const see = async (n) => { await x.cmd("move", 228, 0); await sleep(1500); await x.cmd("move", 228, 12); await sleep(300); await x.cmd('down', 1); await sleep(40); await x.cmd('up', 1); await sleep(900); sc(n); await press([], 'Escape'); await sleep(300); await x.cmd('move', 700, 500); await sleep(500); };
  const V = {
    plain: { role: 'togglefullscreen' },
    nokey: { role: 'togglefullscreen', accelerator: '' },
    ours: { role: 'togglefullscreen', accelerator: 'Control+Command+F' },
    other: { role: 'togglefullscreen', accelerator: 'Control+Command+9' },
  };
  const put = (k, off) => t.main(({ Menu, BrowserWindow, systemPreferences }, [k, V, off]) => {
    systemPreferences.setUserDefault('NSFullScreenMenuItemEverywhere', 'boolean', !off);
    const label = BrowserWindow.getAllWindows()[0].isFullScreen() ? 'Exit Full Screen' : 'Enter Full Screen', T = (l, ...s) => ({ label: l, submenu: s });
    Menu.setApplicationMenu(Menu.buildFromTemplate([T('Bifrost', { role: 'quit' }), T('File', { role: 'close' }), T('Edit', { role: 'undo' }), T('View', { label: 'First' }, { type: 'separator' }, { label, ...V[k] }, { type: 'separator' }, { label: 'Last ' + k + (off ? ' off' : '') }, { label: 'hidden', accelerator: 'Control+Command+F', visible: false, click: () => BrowserWindow.getAllWindows()[0].setFullScreen(!BrowserWindow.getAllWindows()[0].isFullScreen()) }), T('History', { label: 'x' }), T('Window', { role: 'minimize' })]));
  }, [k, V, off]);
  for (const off of [false, true]) for (const k of Object.keys(V)) {
    await put(k, off); await sleep(600); await see(`mv-${k}${off ? '-off' : ''}-1`);
    await press(['m', 'c'], 'f'); await sleep(3000); await put(k, off); await sleep(600); await see(`mv-${k}${off ? '-off' : ''}-2`);
    say(k, off, 'in', await t.main(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen())); await press(['m', 'c'], 'f'); await sleep(3000); say('   out', await t.main(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen()));
    await x.keyDown('Fn'); await x.key('f'); await x.keyUp('Fn'); await sleep(3000); say('   fn F', await t.main(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen())); if (await t.main(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen())) { await press(['m', 'c'], 'f'); await sleep(3000); }
  }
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
  'autohide-side-collapsed': { sidebarAutoHide: true, sidebarCollapsed: true }, 'autohide-side-right': { sidebarAutoHide: true, sidebarSide: 'right' }, 'autohide-top': { topbarAutoHide: true }, 'autohide-both': { topbarAutoHide: true, sidebarAutoHide: true }, 'autohide-top-collapsed': { topbarAutoHide: true, sidebarCollapsed: true },
  'autohide-both-right': { topbarAutoHide: true, sidebarAutoHide: true, sidebarSide: 'right' }, 'horizontal': { tabLayout: 'horizontal' }, 'horizontal-autohide': { tabLayout: 'horizontal', topbarAutoHide: true }, 'compact-right': { compactToolbar: true, sidebarSide: 'right' },
  'tall': { sizes: { toolbarHeight: 60 } }, 'low': { sizes: { toolbarHeight: 30 } }, 'systembar': { useSystemTitleBar: true }, 'uiscale': { uiScale: 1.4, sidebarSide: 'right' },
};
await part('layouts', async () => {
  const w = await launch({ profile: 'lay', width: 1100, height: 640, settings: { onboarding: { done: true } } });
  const base = await w.main(() => JSON.parse(JSON.stringify(global.__bifrost.settings.get('appearance'))));
  await w.ui((u) => { const S = window.__wbTest.state, q = S.workspaces.find((z) => z.id === S.activeWorkspaceId), tb = S.tabs.find((z) => z.id === q.activeTabId); tb.wv.loadURL(u).catch(() => {}); }, site.url + '/index.html');
  await sleep(1500);
  const under = () => w.ui(() => [...document.querySelectorAll('button, input, .tab, #address, .panel-head *')].filter((e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width && r.height && c.visibility !== 'hidden' && r.left < 76 && r.right > 8 && r.top < 30 && r.bottom > 10 && e.checkVisibility({ checkOpacity: true }); }).map((e) => (e.id || e.className) + ' ' + Math.round(e.getBoundingClientRect().left)).slice(0, 6));
  const snap = (n) => spawnSync('screencapture', ['-x', '-R', '0,0,1120,380', `${OUT}/lay-${n}.png`]);
  for (const [n, ap] of Object.entries(LAY)) {
    if (n === 'systembar') continue;
    for (const panel of [false, true]) {
      await w.main((_e, a) => global.__bifrost.settings.set('appearance', a), { ...base, ...ap, sizes: { ...base.sizes, ...(ap.sizes || {}) } });
      await w.ui((on) => { if (document.documentElement.classList.contains('panel-open') !== on) window.__wbTest.command('panelBookmarks'); }, panel);
      await x.click(600, 420); await sleep(900); const a = await under(); snap(n + (panel ? '-panel' : ''));
      let b = [], c = [];
      if (/autohide/.test(n)) { await x.move(700, 2); await sleep(700); b = await under(); snap(n + (panel ? '-panel' : '') + '-top'); await x.move(600, 420); await sleep(900); await x.move(/right/.test(n) ? 1098 : 1, 300); await sleep(700); c = await under(); snap(n + (panel ? '-panel' : '') + '-side'); await x.move(600, 420); await sleep(700); }
      if (a.length + b.length + c.length) say('under the buttons', n, panel ? '(panel)' : '', JSON.stringify([a, b, c]));
    }
  }
  say('layouts done');
  await w.main((_e, a) => global.__bifrost.settings.set('appearance', a), base); await sleep(400);
  await w.ui(() => { if (document.documentElement.classList.contains('panel-open')) window.__wbTest.command('panelBookmarks'); });
  await press(['m', 'c'], 'f'); await sleep(2500); sc('fs-in'); await x.cmd('move', 700, 0); await sleep(1500); sc('fs-top'); await x.cmd('move', 700, 500); await sleep(600); await press(['m', 'c'], 'f'); await sleep(2500); sc('fs-out');
  // two presses on an empty part of the bar
  say('before', JSON.stringify(await w.bounds())); await x.move(700, 12); const spot = await w.ui(() => { const r = document.querySelector('#toolbar').getBoundingClientRect(); return [r.right - 200, r.top + 3]; }); await x.move(spot[0], spot[1]); await x.cmd('clicks', 1); await x.cmd('down', 1); await x.cmd('up', 1); await x.cmd('clicks', 2); await x.cmd('down', 1); await x.cmd('up', 1); await sleep(1200); say('after two presses', JSON.stringify(await w.bounds()));
  await w.close();
});
await part('systembar', async () => { const w = await launch({ profile: 'sysbar', width: 1100, height: 640, settings: { onboarding: { done: true }, appearance: { useSystemTitleBar: true } } }); await sleep(2000); spawnSync('screencapture', ['-x', '-R', '0,0,1120,380', `${OUT}/lay-systembar.png`]); await w.close(); });
// two fingers: back as they lift (with the helper that hears them)
await part('swipe', async () => {
  const w = await launch({ profile: 'swipe', width: 1100, height: 640, settings: { onboarding: { done: true } } });
  const go2 = (u) => w.ui((u) => { const S = window.__wbTest.state, q = S.workspaces.find((z) => z.id === S.activeWorkspaceId), tb = S.tabs.find((z) => z.id === q.activeTabId); tb.wv.loadURL(u).catch(() => {}); }, u);
  await go2(site.url + '/index.html'); await sleep(1500); await go2(site.url + '/box'); await sleep(1500);
  say('helper', JSON.stringify(await w.main(() => global.__touchpadState())));
  await w.main(({ webContents }) => { global.__nv = []; for (const g of webContents.getAllWebContents()) if (g.getType() === 'webview') g.on('did-start-navigation', (e) => global.__nv.push([Date.now() % 100000, e.url])); });
  const pad = async (p, m, dx, dy) => x.cmd('pad', p, m, dx, dy);
  const swipe = async (shot) => {
    await x.move(700, 400); await sleep(300);
    await pad('began', 'none', 0, 0); for (let i = 0; i < 14; i++) { await pad('changed', 'none', 16, 0); await sleep(10); }
    if (shot) { await sleep(60); sc('swipe-' + shot); say('held', JSON.stringify(await w.main(() => global.__touchpadState()))); }
    await pad('ended', 'none', 0, 0); const at = Date.now() % 100000; await pad('none', 'began', 12, 0); for (let i = 0; i < 40; i++) { await pad('none', 'changed', Math.round(12 * Math.pow(0.92, i)), 0); await sleep(14); } await pad('none', 'ended', 0, 0);
    const over = Date.now() % 100000; await sleep(900); return [at, over];
  };
  const [at, over] = await swipe('a'); say('swipe: lifted', at, 'coasting over', over, 'went', JSON.stringify(await w.main(() => global.__nv.splice(0))), JSON.stringify(await w.ui(() => window.__wbTest.swipeLast())));
  say('at', await w.ui(() => { const S = window.__wbTest.state; return S.tabs.map((q) => q.url); }));
  await w.close();
});
await part('fonts', async () => {
  const w = await launch({ profile: 'fonts', width: 1100, height: 640, settings: { onboarding: { done: true } } });
  fs.writeFileSync('/tmp/fonts.html', '<title>Fonts</title><body style="font-size:22px">' + ['sans-serif', 'serif', 'monospace', 'system-ui', 'ui-monospace', 'cursive', '"Cascadia Code", "JetBrains Mono", Consolas, monospace'].map((f) => `<p style='font-family:${f}'>${f.replace(/</g, '')}: Hamburgefonstiv 0O1lI {} => != 🙂</p>`).join(''));
  await w.ui((u) => { const S = window.__wbTest.state, q = S.workspaces.find((z) => z.id === S.activeWorkspaceId), tb = S.tabs.find((z) => z.id === q.activeTabId); tb.wv.loadURL(u).catch(() => {}); }, 'file:///tmp/fonts.html');
  await sleep(2000); spawnSync('screencapture', ['-x', '-R', '0,0,1120,700', `${OUT}/fonts.png`]); await w.close();
});
x.close(); site.stop();
process.exit(0);
