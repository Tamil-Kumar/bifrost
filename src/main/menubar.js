'use strict';
// A Mac's menu bar, and the menu of Bifrost's icon in the Dock: Bifrost's commands, each with its shortcut as you have
// it. There, a key goes to the page first (or the box you're typing in), and to the menu when that had no use for it,
// as in other browsers: so every shortcut is in the menu, and the ones with no place in it are items that don't show.
// (Windows and Linux have Bifrost's own menu alone: ui/js/appmenu.js.)
const { app, Menu, BrowserWindow, systemPreferences } = require('electron');
const ctx = require('./context');
const { shortcutMap, parseAccelerator } = require('../shared/defaults');

// ------------------------------------------------------------ shortcuts
// Bifrost's form of a shortcut ("Ctrl" is Command and "Meta" the Control key: shared/defaults.js) → a menu's ('' for a
// key no menu takes; the page hands those on itself: preload/tab.js).
const KEYS = {
  ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down', Enter: 'Return', Equal: '=', Minus: '-', Comma: ',', Period: '.', Slash: '/', Backslash: '\\',
  Backquote: '`', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", NumpadAdd: 'numadd', NumpadSubtract: 'numsub', NumpadMultiply: 'nummult', NumpadDivide: 'numdiv', NumpadDecimal: 'numdec',
};
function menuKey(acc) {
  const c = parseAccelerator(acc);
  if (!c) return '';
  const k = KEYS[c.code] || (/^(?:Key([A-Z])|Digit(\d))$/.exec(c.code) || []).slice(1).find(Boolean) || (/^Numpad(\d)$/.test(c.code) ? 'num' + c.code.slice(6) : '')
    || (/^(?:F\d+|Space|Tab|Escape|Backspace|Delete|Home|End|PageUp|PageDown)$/.test(c.code) ? c.code : '');
  if (!k) return '';
  if (k === '=' && c.shift) return [c.ctrl && 'Command', c.meta && 'Control', c.alt && 'Alt', 'Plus'].filter(Boolean).join('+');
  return [c.ctrl && 'Command', c.meta && 'Control', c.alt && 'Alt', c.shift && 'Shift', k].filter(Boolean).join('+');
}
const has = (acc) => !!menuKey(acc);

// ------------------------------------------------------------ running one
// With no window open, these open one first; the rest have nothing to work on.
const OPENS = new Set(['newTab', 'launcher', 'commandPalette', 'focusAddress', 'home', 'openSettings', 'openAbout', 'openHistory', 'panelHistory', 'openTabHistory', 'openBookmarks', 'panelBookmarks',
  'openDownloads', 'panelDownloads', 'openExtensions', 'openWatching', 'taskManager', 'clearData', 'importData']);

function run(id, args) {
  const front = BrowserWindow.getFocusedWindow();
  if (id === 'newPrivateWindow') { ctx.windows.create({ isPrivate: true }); return; }
  // (with none open, the last ones you closed come back as they were, as with a click on the Dock icon)
  if (id === 'newWindow') { if (ctx.registry.lastFocused({ private: false })) ctx.windows.create(); else ctx.openFirst(); return; }
  let ctl = front ? ctx.registry.get(front.id) : null;
  // A pop-up a page opened, or a window of the system's (developer tools, a file to choose).
  if ((front && !ctl) || (!front && /^close/.test(id))) {
    if (/^close(Tab|Window)$/.test(id)) { Menu.sendActionToFirstResponder('performClose:'); return; }
    if (front && id === 'reload') { front.webContents.reload(); return; }
    if (front && id === 'print') { front.webContents.print(); return; }
    if (!OPENS.has(id) && id !== 'reopenTab') return;
  }
  if (!ctl) ctl = ctx.registry.lastFocused();
  if (!ctl) {
    if (id === 'newTab') ctx.openFirst();
    else if (id === 'reopenTab') ctx.openFirst([], { last: true });
    else if (OPENS.has(id)) ctx.openFirst().runs = [id, args || {}];
    return;
  }
  if (!front) { if (ctl.win.isMinimized()) ctl.win.restore(); ctl.win.focus(); }
  ctl.send('command', id, args || {});
}

// ------------------------------------------------------------ what's in it
function template() {
  const s = ctx.settings.get(), a = s.appearance, map = shortcutMap(s);
  const left = new Map(Object.entries(map).map(([id, l]) => [id, (l || []).filter(has)]));
  const hidden = (id, acc) => ({ label: id, accelerator: menuKey(acc), visible: false, click: () => run(id) });
  // (a command's other shortcuts are right after it)
  const item = (label, id, extra = {}, taken = true) => {
    const [first, ...more] = left.get(id) || [];
    if (taken) left.delete(id);
    return [Object.assign({ label, click: () => run(id, extra.args) }, first ? { accelerator: menuKey(first) } : null, extra, { args: undefined }), ...more.map((acc) => hidden(id, acc))];
  };
  const tick = (label, id, on) => item(label, id, { type: 'checkbox', checked: !!on });
  const line = { type: 'separator' };
  const menu = (label, ...items) => ({ label, submenu: items.flat() });
  const bar = [
    menu('Bifrost',
      item('About Bifrost', 'openAbout'),
      { label: 'Check for Updates…', click: () => { run('openSettings', { section: 'updates' }); ctx.updater.check({ download: true }).catch(() => {}); } },
      line,
      item('Settings…', 'openSettings'),
      item('Import from Another Browser…', 'importData'),
      item('Clear Browsing Data…', 'clearData'),
      line,
      { role: 'services' },
      line,
      { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' },
      line,
      { role: 'quit' }),
    menu('File',
      item('New Tab', 'newTab'),
      item('New Window', 'newWindow'),
      item('New Private Window', 'newPrivateWindow'),
      item('Reopen Closed Tab', 'reopenTab'),
      line,
      item('Open Launcher', 'launcher'),
      item('Open Location…', 'focusAddress'),
      line,
      item('Close Tab', 'closeTab'),
      item('Close Window', 'closeWindow'),
      line,
      item('Save Page As…', 'savePage'),
      item('Print…', 'print')),
    menu('Edit',
      { role: 'undo' }, { role: 'redo' },
      line,
      { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'pasteAndMatchStyle' }, { role: 'delete' }, { role: 'selectAll' },
      line,
      item('Copy Page Address', 'copyUrl'),
      line,
      item('Find in Page…', 'find'),
      item('Find Next', 'findNext'),
      item('Find Previous', 'findPrev')),
    menu('View',
      tick('Sidebar', 'toggleSidebar', a.tabLayout !== 'horizontal' && !a.sidebarCollapsed),
      tick('Bookmarks Bar', 'toggleBookmarksBar', a.showBookmarksBar),
      tick('Compact Toolbar', 'toggleCompact', a.compactToolbar),
      line,
      item('Stop', 'stop'),
      item('Reload Page', 'reload'),
      item('Reload Without Cache', 'hardReload'),
      line,
      item('Actual Size', 'zoomReset'),
      item('Zoom In', 'zoomIn'),
      item('Zoom Out', 'zoomOut'),
      line,
      item('Reader View', 'readerMode'),
      item('Translate Page', 'translatePage'),
      tick('Dark Mode for Websites', 'toggleWebDark', s.webStyles.dark),
      line,
      // (one of the two: fullScreen() below)
      item('Exit Full Screen', 'fullscreen', { role: 'togglefullscreen', id: 'exitFull', visible: false, acceleratorWorksWhenHidden: false }, false)[0],
      item('Enter Full Screen', 'fullscreen', { role: 'togglefullscreen', id: 'enterFull', acceleratorWorksWhenHidden: false }),
      line,
      item('View Page Source', 'viewSource'),
      item('Developer Tools', 'devtools'),
      item('Task Manager', 'taskManager')),
    menu('History',
      item('Back', 'back'),
      item('Forward', 'forward'),
      item('Home', 'home'),
      line,
      item('History Panel', 'panelHistory'),
      item('Show All History', 'openHistory'),
      item('Your Tabs as They Were', 'openTabHistory')),
    menu('Bookmarks',
      item('Bookmark This Page…', 'bookmarkPage'),
      line,
      item('Bookmarks Panel', 'panelBookmarks'),
      item('Bookmark Manager', 'openBookmarks')),
    menu('Tab',
      item('Next Tab', 'nextTab'),
      item('Previous Tab', 'prevTab'),
      line,
      item('Duplicate Tab', 'duplicateTab'),
      item('Pin or Unpin Tab', 'pinTab'),
      item('Mute or Unmute Tab', 'muteTab'),
      item('Put Tab to Sleep', 'sleepTab'),
      item('Close Other Tabs', 'closeOtherTabs'),
      line,
      item('Split View With a Tab You Pick…', 'splitPick'),
      item('Split View With the Next Tab', 'splitWithNext'),
      item('Close Split View', 'unsplit'),
      line,
      item('New Space…', 'newWorkspace'),
      item('Next Space', 'nextWorkspace'),
      item('Previous Space', 'prevWorkspace')),
    menu('Tools',
      item('Command Palette…', 'commandPalette'),
      line,
      item('Downloads', 'panelDownloads'),
      item('Extensions', 'openExtensions'),
      item('Pages You’re Watching', 'openWatching'),
      line,
      item('Take a Screenshot…', 'screenshot'),
      item('Picture in Picture', 'pictureInPicture'),
      item('Cite This Page', 'citePage'),
      item('Watch This Page…', 'watchPage'),
      item('Zap Something…', 'zap')),
    Object.assign(menu('Window', { role: 'minimize' }, { role: 'zoom' }, line, { role: 'front' }), { role: 'window' }),
    Object.assign(menu('Help',
      { label: 'Keyboard Shortcuts', click: () => run('openSettings', { section: 'keyboard' }) },
      { label: 'Bifrost on GitHub', click: () => ctx.windows.openUrls(['https://github.com/Tamil-Kumar/bifrost']) }), { role: 'help' }),
  ];
  // What's left: tabs and spaces by number, and commands with a key you gave them.
  const view = bar.find((m) => m.label === 'View').submenu;
  for (const [id, accs] of left) view.push(...accs.map((acc) => hidden(id, acc)));
  return bar;
}

let said = '';
function build() {
  const t = template();
  const now = JSON.stringify(t);
  if (now === said) return;
  said = now;
  Menu.setApplicationMenu(Menu.buildFromTemplate(t));
  fullScreen();
}

// Enter or Exit Full Screen, as the window in front is.
function fullScreen() {
  const m = Menu.getApplicationMenu(), w = BrowserWindow.getFocusedWindow(), on = !!w && w.isFullScreen();
  const enter = m && m.getMenuItemById('enterFull'), exit = m && m.getMenuItemById('exitFull');
  if (enter && exit) { enter.visible = !on; exit.visible = on; }
}

function init() {
  // (or macOS adds an Enter Full Screen of its own, which goes on saying that in full screen)
  systemPreferences.setUserDefault('NSFullScreenMenuItemEverywhere', 'boolean', false);
  build();
  app.dock.setMenu(Menu.buildFromTemplate([
    { label: 'New Window', click: () => { run('newWindow'); app.focus({ steal: true }); } },
    { label: 'New Private Window', click: () => { run('newPrivateWindow'); app.focus({ steal: true }); } },
  ]));
  let t = null;
  ctx.settings.on('changed', ({ path: p }) => { if (!p || /^(keyboard|macros|appearance|webStyles)/.test(p)) { clearTimeout(t); t = setTimeout(build, 60); } });
}

module.exports = { init, build, fullScreen, has, menuKey, run, template };
