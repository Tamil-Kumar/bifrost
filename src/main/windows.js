'use strict';
// Browser windows: creation, title bar, bounds persistence, and the hardening applied to every <webview>.
const { BrowserWindow, webContents, screen, dialog, nativeTheme, app, session } = require('electron');
const path = require('node:path');
const crypto = require('node:crypto');
const ctx = require('./context');
const guests = require('./guests');
const themes = require('../shared/themes');
const timing = require('./timing');

const PRELOAD_UI = path.join(__dirname, '..', 'preload', 'ui.js');
const PRELOAD_TAB = path.join(__dirname, '..', 'preload', 'tab.js');
const IS_WIN = process.platform === 'win32';
const CAPTION_HEIGHT = 40;
// The toolbar height setting moves Windows' caption buttons with it.
function captionHeight() {
  const v = ctx.settings ? ctx.settings.get('appearance.sizes.toolbarHeight') : -1;
  return typeof v === 'number' && v >= 0 ? Math.max(28, Math.min(64, Math.round(v))) : CAPTION_HEIGHT;
}

// A Mac's window buttons are the system's, over the window's top left corner (ui/browser.css leaves them the room): in the
// middle of the caption row, whatever its height.
const MAC = process.platform === 'darwin';
const LIGHTS = 14;   // (how tall they are)
const lightsAt = () => ({ x: 12, y: Math.round((captionHeight() - LIGHTS) / 2) });

class WindowController {
  constructor({ isPrivate, key, restoreState }) {
    this.isPrivate = !!isPrivate;
    this.key = key || crypto.randomUUID();
    this.restoreState = restoreState || null; // UI state to restore (tabs, workspaces…)
    this.pendingUrls = [];
    this.tabs = [];
    this.requests = new Map();
    this.reqSeq = 0;
    this.closeConfirmed = false;
    this.win = null;
    this.id = 0;
    this.partition = null;
  }

  send(channel, ...args) {
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send(channel, ...args);
  }

  // Ask the UI to do something and wait for its answer (e.g. an extension creating a tab).
  request(method, args = {}, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const id = ++this.reqSeq;
      const t = setTimeout(() => { this.requests.delete(id); reject(new Error('UI did not answer ' + method)); }, timeoutMs);
      this.requests.set(id, { resolve, reject, t });
      this.send('ui-request', { id, method, args });
    });
  }

  resolveRequest(id, error, result) {
    const r = this.requests.get(id);
    if (!r) return;
    this.requests.delete(id);
    clearTimeout(r.t);
    if (error) r.reject(new Error(error)); else r.resolve(result);
  }
}

function themeColors() {
  const a = ctx.settings.get('appearance');
  const t = themes.resolve(a, { systemDark: nativeTheme.shouldUseDarkColors });
  return t;
}

function visibleBounds(b) {
  if (!b) return null;
  const displays = screen.getAllDisplays();
  const ok = displays.some((d) => {
    const w = d.workArea;
    return b.x < w.x + w.width - 80 && b.x + b.width > w.x + 80 && b.y >= w.y - 20 && b.y < w.y + w.height - 60;
  });
  return ok ? b : null;
}

function defaultBounds() {
  const wa = screen.getPrimaryDisplay().workArea;
  const width = Math.min(1440, Math.round(wa.width * 0.86));
  const height = Math.min(940, Math.round(wa.height * 0.88));
  return { x: wa.x + Math.round((wa.width - width) / 2), y: wa.y + Math.round((wa.height - height) / 2), width, height };
}

function create({ isPrivate = false, urls = [], key = null, restoreState = null, bounds = null, maximized = false, show = true, whenPainted = false } = {}) {
  const ctl = new WindowController({ isPrivate, key, restoreState });
  ctl.pendingUrls = urls.slice();
  const a = ctx.settings.get('appearance');
  const t = themeColors();
  const saved = !bounds && !isPrivate ? ctx.db.kvGet('windowBounds') : null;
  const b = visibleBounds(bounds) || visibleBounds(saved && saved.bounds) || defaultBounds();
  if (!bounds && ctx.registry.list().length) { b.x += 28; b.y += 28; }

  const useSystemFrame = a.useSystemTitleBar;
  ctl.systemFrame = !!useSystemFrame;
  ctl.lightsY = lightsAt().y;
  const opts = {
    x: b.x, y: b.y, width: b.width, height: b.height,
    minWidth: 520, minHeight: 360,
    show: false,
    title: 'Bifrost',
    backgroundColor: isPrivate ? '#1a1325' : t.mantle,
    icon: path.join(__dirname, '..', '..', 'assets', 'icons', process.platform === 'win32' ? 'icon.ico' : 'icon-256.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: PRELOAD_UI,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webviewTag: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  };
  // With an auto-hiding top bar, Windows' own caption buttons (drawn by the system over the corner) would
  // stay on screen over the page; Bifrost draws its own in the top bar instead, so they hide with it.
  ctl.ownCaption = IS_WIN && !useSystemFrame && !!a.topbarAutoHide;
  if (!useSystemFrame) {
    if (ctl.ownCaption) {
      opts.frame = false;
    } else if (IS_WIN) {
      opts.titleBarStyle = 'hidden';
      opts.titleBarOverlay = { color: t.mantle, symbolColor: t.text, height: captionHeight() };
    } else if (MAC) {
      opts.titleBarStyle = 'hidden';
      opts.trafficLightPosition = lightsAt();
    } else {
      opts.frame = false;
    }
  }
  if (IS_WIN && !useSystemFrame && (a.windowMaterial === 'mica' || a.windowMaterial === 'acrylic')) {
    opts.backgroundMaterial = a.windowMaterial;
    opts.backgroundColor = '#00000000';
  }

  const win = new BrowserWindow(opts);
  timing.once('window-made');
  ctl.win = win;
  ctl.id = win.id;
  ctl.partition = isPrivate ? 'private-' + ctl.key : 'persist:main';
  ctl.ses = isPrivate ? session.fromPartition(ctl.partition, { cache: true }) : ctx.mainSession;
  if (isPrivate) ctx.setupBrowsingSession(ctl.ses, { isPrivate: true });
  ctx.registry.addWindow(ctl);

  win.webContents.on('will-attach-webview', (e, webPreferences, params) => {
    if (params.partition !== ctl.partition) { e.preventDefault(); return; }
    delete webPreferences.preloadURL;
    // An extension's side panel, or a website in it (announced by the UI just before), isn't a tab. A website
    // gets what a page in a tab gets from the tab preload (the user agent its site needs, notifications it can
    // ask for, Bifrost's dialogs, the pop-up blocker, site styles, browser shortcuts the page lets through), and
    // the ad blocker's, in its frames too.
    const i = (ctl.pendingPanels || []).findIndex((p) => p.url === params.src && Date.now() - p.at < 10000);
    const panel = i >= 0 ? ctl.pendingPanels.splice(i, 1)[0] : null;
    if (panel && (panel.web || !ctl.isPrivate)) {
      ctl.attachingPanels = (ctl.attachingPanels || []).slice(-8).concat({ panel, instanceId: params.instanceId, url: params.src });
      delete webPreferences.preload;
      Object.assign(webPreferences, {
        nodeIntegration: false, nodeIntegrationInSubFrames: !!panel.web, nodeIntegrationInWorker: false, contextIsolation: true, sandbox: true,
        webSecurity: true, allowRunningInsecureContent: false, webviewTag: false, navigateOnDragDrop: false, spellcheck: ctx.settings.get('advanced.spellcheck'),
      });
      if (panel.web) Object.assign(webPreferences, { preload: PRELOAD_TAB, plugins: true, enableWebSQL: false, safeDialogs: true, safeDialogsMessage: 'Stop this site from showing more dialogs', scrollBounce: true });
      return;
    }
    // A tab coming back with its back/forward history starts with no page at all, because history
    // can only be restored into a webContents that has never loaded anything (the UI restores it next).
    if (/^about:blank#wb-restore$/.test(params.src || '')) params.src = '';
    // (the address it starts with, for when it's attached: told its colors before its first page, web-theme.js)
    if (!ctl.attachSrc) ctl.attachSrc = new Map();
    ctl.attachSrc.set(params.instanceId, params.src || '');
    if (ctl.attachSrc.size > 50) ctl.attachSrc.delete(ctl.attachSrc.keys().next().value);
    // nodeIntegrationInSubFrames only makes preloads run in iframes too (the ad blocker's hiding rules and
    // page scripts, extensions' content); tabs are sandboxed, so no Node.js is exposed anywhere.
    Object.assign(webPreferences, {
      preload: PRELOAD_TAB,
      nodeIntegration: false, nodeIntegrationInSubFrames: true, nodeIntegrationInWorker: false,
      contextIsolation: true, sandbox: true, webSecurity: true, allowRunningInsecureContent: false,
      // (a link or a file dropped on a page that doesn't take it opens in its tab, as in Chrome)
      webviewTag: false, plugins: true, enableWebSQL: false, navigateOnDragDrop: true,
      spellcheck: ctx.settings.get('advanced.spellcheck'),
      safeDialogs: true, safeDialogsMessage: 'Stop this site from showing more dialogs',
      scrollBounce: true, backgroundThrottling: !!require('./perf').current().backgroundThrottling,
    });
    // Windows: clicking the mouse wheel and moving scrolls the page, as in Chrome there.
    if (process.platform === 'win32' && ctx.settings.get('advanced.middleClickAutoscroll') !== false) webPreferences.enableBlinkFeatures = 'MiddleClickAutoscroll';
  });
  win.webContents.on('did-attach-webview', (e, guest) => {
    // (which one this is: by the <webview> it's for, else by the address it's loading)
    const list = ctl.attachingPanels || [];
    let i = list.findIndex((a) => a.instanceId != null && a.instanceId === guest.viewInstanceId);
    if (i < 0) { let url = ''; try { url = guest.getURL(); } catch { /* gone */ } i = list.findIndex((a) => a.url === url); }
    const panel = i >= 0 ? list.splice(i, 1)[0].panel : null;
    guests.tellLess(guest);
    guests.watchVisibility(guest);
    const src = ctl.attachSrc ? ctl.attachSrc.get(guest.viewInstanceId) : undefined;
    if (ctl.attachSrc) ctl.attachSrc.delete(guest.viewInstanceId);
    if (MAC) guest.on('enter-html-full-screen', () => { guest.__wbFull = true; });   // (outOfFullScreen)
    if (panel) guests.setupPanel(guest, ctl, panel);
    else guests.setup(guest, ctl, src);
  });

  // Extension shortcuts work while the browser UI has focus too.
  win.webContents.on('before-input-event', (e, input) => {
    if (input.key === 'Escape' && guests.escWasInPage()) { e.preventDefault(); return; }
    if (ctx.extensions && ctx.extensions.commands && ctx.extensions.commands.handleKey(input, ctl)) e.preventDefault();
  });

  // The UI itself never navigates or opens windows.
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  // On screen as soon as it's made, in the theme's own color, and its UI fills in: nothing of it waits to be
  // drawn first (Bifrost is there the moment it's opened). A window made to take another's place (rebuild)
  // waits until it's painted: the one it replaces is still up.
  const reveal = () => {
    if (win.isDestroyed()) return;
    if (maximized || (!bounds && saved && saved.maximized && !ctx.registry.list().some((c) => c !== ctl))) win.maximize();
    win.show();
    timing.once('shown');
  };
  win.once('ready-to-show', () => { timing.once('ui-painted'); if (show && whenPainted) reveal(); });
  win.webContents.once('dom-ready', () => timing.once('ui-dom'));
  win.webContents.once('did-finish-load', () => timing.once('ui-loaded'));
  const menu = () => { if (MAC) require('./menubar').update(); };   // (Enter or Exit Full Screen)
  win.on('focus', () => { ctx.registry.focus(win.id); ctl.send('window-focus', true); menu(); });
  win.on('blur', () => ctl.send('window-focus', false));
  win.on('enter-full-screen', () => { ctl.send('fullscreen', true); menu(); });
  win.on('leave-full-screen', () => { ctl.send('fullscreen', false); menu(); });
  // A Mac slides a window into full screen. A page that's out of it again before the window is there, or gone, would leave
  // the window in it: it's brought back then.
  if (MAC) {
    let full = false, byPage = false, pageIn = false;
    win.on('enter-html-full-screen', () => { byPage = byPage || !full; pageIn = true; });
    win.on('leave-html-full-screen', () => { pageIn = false; });
    win.on('enter-full-screen', () => { full = true; setTimeout(() => { if (byPage && !pageIn && !win.isDestroyed() && win.isFullScreen()) win.setFullScreen(false); }, 100); });
    win.on('leave-full-screen', () => { full = byPage = false; setImmediate(outOfFullScreen, win); });
    // (on its way back already, with its buttons: the toolbar makes room for them now, not once it's there)
    win.on('resize', () => { if (full && !win.isFullScreen()) { full = false; ctl.send('fullscreen', false); } });
  }
  win.on('maximize', () => ctl.send('maximized', true));
  win.on('unmaximize', () => ctl.send('maximized', false));
  win.on('enter-html-full-screen', () => ctl.send('html-fullscreen', true));
  win.on('leave-html-full-screen', () => ctl.send('html-fullscreen', false));
  // The mouse's back and forward buttons (and the Back/Forward keys some keyboards have), as in any browser.
  win.on('app-command', (e, command) => {
    // (when it happened: the window may only get to it a while later, see commands.js's duplicateNav)
    if (command === 'browser-backward') { e.preventDefault(); ctl.send('command', 'back', { source: 'mouse', at: Date.now() }); }
    else if (command === 'browser-forward') { e.preventDefault(); ctl.send('command', 'forward', { source: 'mouse', at: Date.now() }); }
  });

  const saveBounds = debounce(() => {
    if (win.isDestroyed() || isPrivate || win.isFullScreen() || win.isMinimized()) return;
    ctx.db.kvSet('windowBounds', { bounds: win.isMaximized() ? (ctx.db.kvGet('windowBounds') || {}).bounds || win.getNormalBounds() : win.getNormalBounds(), maximized: win.isMaximized() });
  }, 500);
  win.on('resize', saveBounds);
  win.on('move', saveBounds);
  win.on('maximize', saveBounds);
  win.on('unmaximize', saveBounds);

  win.on('close', (e) => {
    if (ctx.quitting || ctl.closeConfirmed || ctl.rebuilding) return;
    e.preventDefault();
    if (ctl.closing) return;
    ctl.closing = true;
    (async () => {
      // Pages with changes that aren't saved get to say so first, as when closing a tab. (A window that
      // doesn't answer in time closes anyway.)
      let dirty = 0;
      try { dirty = Number(await ctl.request('unload-dirty', {}, 4000)) || 0; } catch { dirty = 0; }
      if (dirty > 0) {
        const r = await dialog.showMessageBox(win, {
          type: 'question', buttons: ['Leave', 'Stay'], defaultId: 0, cancelId: 1, noLink: true,
          message: dirty === 1 ? 'Leave site?' : `Leave ${dirty} sites?`, detail: 'Changes you made may not be saved.',
        });
        if (r.response !== 0) return;
      }
      const liveTabs = ctl.tabs.length;
      const others = ctx.registry.list().filter((c) => c !== ctl && !c.isPrivate).length;
      // Closing the last window keeps its tabs for next time, so only confirm when they'd be lost.
      const losing = isPrivate || others > 0;
      if (losing && liveTabs > 1 && ctx.settings.get('tabs.confirmCloseWindow')) {
        const r = await dialog.showMessageBox(win, {
          type: 'question', buttons: ['Close window', 'Cancel'], defaultId: 0, cancelId: 1,
          message: `Close ${liveTabs} tabs?`, detail: isPrivate ? 'Private tabs can’t be restored.' : 'You can reopen them from History.',
          checkboxLabel: 'Don’t ask again', checkboxChecked: false,
        });
        if (r.checkboxChecked) ctx.settings.set('tabs.confirmCloseWindow', false);
        if (r.response !== 0) return;
      }
      ctl.closeConfirmed = true;
      if (!win.isDestroyed()) win.close();
    })().catch((err) => { console.error('[windows] closing', err); ctl.closeConfirmed = true; if (!win.isDestroyed()) win.close(); })
      .finally(() => { ctl.closing = false; });
  });
  // Windows signing out or shutting down: close straight away (no questions that would hold it up).
  win.on('query-session-end', () => { ctx.quitting = true; });
  win.on('session-end', () => { ctx.quitting = true; });
  win.on('closed', () => {
    require('./edges').stop(ctl);
    for (const r of ctl.requests.values()) { clearTimeout(r.t); r.reject(new Error('window closed')); }
    const others = ctx.registry.list().filter((c) => c !== ctl && !c.isPrivate).length;
    if (!isPrivate && others > 0 && !ctx.quitting && !ctl.rebuilding) ctx.sessionStore.removeWindow(ctl.key);
    ctx.registry.removeWindow(ctl.id);
    if (isPrivate) clearPrivateSession(ctl.ses);
  });

  const q = new URLSearchParams({ id: String(ctl.id), key: ctl.key });
  if (isPrivate) q.set('private', '1');
  win.loadURL('bifrost://ui/browser.html?' + q.toString());
  if (show && !whenPainted) reveal();
  return ctl;
}

async function clearPrivateSession(ses) {
  try { await ses.clearStorageData(); await ses.clearCache(); } catch { /* best effort */ }
}

// Reopens a window just as it is (tabs, spaces, splits, size), for a frame change that only takes effect
// when a window is made: on Windows, the auto-hiding top bar draws its own caption buttons (see create).
// Pages reload. Private windows keep their frame until they're closed (their tabs can't be saved).
async function rebuild(ctl) {
  if (!ctl || ctl.isPrivate || !ctl.win || ctl.win.isDestroyed() || ctl.rebuilding) return null;
  let ui = null;
  try { ui = await ctl.request('session-state', {}, 4000); } catch { /* use the saved copy */ }
  if (!ui) { const saved = ctx.sessionStore.state.windows[ctl.key]; ui = saved && saved.ui; }
  if (!ui || !Array.isArray(ui.workspaces)) return null;
  const win = ctl.win;
  const maximized = win.isMaximized();
  const fullscreen = win.isFullScreen();
  const bounds = win.getNormalBounds();
  const focused = win.isFocused();
  ctl.rebuilding = true;
  ctl.closeConfirmed = true;
  const next = create({ key: ctl.key, restoreState: ui, bounds, maximized, whenPainted: true });
  next.win.once('ready-to-show', () => {
    if (fullscreen) next.win.setFullScreen(true);
    if (focused) next.win.focus();
    if (!win.isDestroyed()) win.close();
  });
  return next;
}

// Windows whose frame doesn't match the settings any more (top bar auto-hide switched on Windows).
function rebuildMismatched() {
  if (!IS_WIN) return;
  const a = ctx.settings.get('appearance');
  const want = !a.useSystemTitleBar && !!a.topbarAutoHide;
  for (const ctl of ctx.registry.list()) if (!ctl.isPrivate && !!ctl.ownCaption !== want && !a.useSystemTitleBar) rebuild(ctl);
}

function updateTitleBars() {
  const t = themeColors();
  for (const ctl of ctx.registry.list()) {
    if (MAC && !ctl.win.isDestroyed() && !ctl.systemFrame) { const p = lightsAt(); if (p.y !== ctl.lightsY) { ctl.lightsY = p.y; ctl.win.setWindowButtonPosition(p); } }
    if (!IS_WIN || ctl.win.isDestroyed() || ctl.ownCaption) continue;
    ctl.captionColors = { background: ctl.isPrivate ? '#221a30' : t.mantle, symbol: t.text };
    applyOverlay(ctl);
  }
}

function setCaptionColors(ctl, colors) {
  if (!IS_WIN || ctl.win.isDestroyed() || ctl.ownCaption) return;
  ctl.captionColors = colors;
  applyOverlay(ctl);
}

// A Mac's window slides out of full screen. Electron tells the window's page and the tab's that they're out as that starts, when
// they still count as in it, and not again: the tab's page goes on thinking so until you're back at it, and the window's, for
// good: the mouse is the web page's all over the window. Being given its zoom, a page is told how things are: the same again.
function outOfFullScreen(win) {
  if (win.isDestroyed()) return;
  for (const wc of webContents.getAllWebContents()) if (wc === win.webContents || (wc.__wbFull && wc.hostWebContents === win.webContents)) { wc.__wbFull = false; wc.setZoomLevel(wc.getZoomLevel()); }
}

// A window made before the top bar was set to auto-hide still has Windows' caption buttons: while the bar
// is hidden they're shrunk to nothing and painted in the page's colors (a new window gets Bifrost's own).
// A Mac's just go, and come back.
function setCaptionHidden(ctl, hidden) {
  if (MAC && !ctl.win.isDestroyed() && !ctl.systemFrame && !!hidden !== !!ctl.captionHidden) {
    ctl.captionHidden = !!hidden;
    ctl.win.setWindowButtonVisibility(!hidden);
    if (!hidden) ctl.win.setWindowButtonPosition(lightsAt());   // (back, they'd be where the system has them)
  }
  if (!IS_WIN || ctl.win.isDestroyed() || ctl.ownCaption) return;
  ctl.captionHidden = !!hidden;
  applyOverlay(ctl);
}

function applyOverlay(ctl) {
  const c = ctl.captionColors || {};
  const hidden = ctl.captionHidden;
  try {
    ctl.win.setTitleBarOverlay(hidden
      ? { color: '#00000000', symbolColor: '#00000000', height: 1 }
      : { color: c.background || themeColors().mantle, symbolColor: c.symbol || themeColors().text, height: captionHeight() });
  } catch { /* system frame */ }
}

function debounce(fn, ms) {
  let t = null;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

// Opens URLs in the most recent normal window (or a new one).
function openUrls(urls, { newWindow = false } = {}) {
  const ctl = !newWindow && ctx.registry.lastFocused({ private: false });
  if (ctl) {
    for (const url of urls) ctl.send('open-url', { url, background: false });
    if (ctl.win.isMinimized()) ctl.win.restore();
    ctl.win.focus();
    return ctl;
  }
  // (a Mac with no window open: the last ones you closed come back with it, as when Bifrost starts)
  return !newWindow && ctx.openFirst ? ctx.openFirst(urls) : create({ urls });
}

module.exports = { create, openUrls, updateTitleBars, setCaptionColors, setCaptionHidden, rebuild, rebuildMismatched, WindowController, CAPTION_HEIGHT, captionHeight };
