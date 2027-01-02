'use strict';
// Setup for every page that runs in a tab (<webview> guests): new windows, keyboard shortcuts,
// context menus, history, per-site zoom and user agents, and navigation guards for internal pages.
const { app, webContents, webFrameMain, BrowserWindow, clipboard, nativeImage, shell, ipcMain, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const ctx = require('./context');
const { capture } = require('./capture');
const touchpad = require('./touchpad');
const protocol = require('./protocol');
const { compileShortcuts, findCommand, chordToEvent, VIM_KEYS } = require('../shared/defaults');
const ua = require('./useragent');
const bareUrl = (u) => require('../shared/engine').bareUrl(u);
const PRELOAD_TAB = require('node:path').join(__dirname, '..', 'preload', 'tab.js');
const MAC = process.platform === 'darwin';

// Shortcuts the page never gets to see (like Chrome's reserved keys). Everything else is offered to the
// page first and only runs if the page didn't handle it (see preload/tab.js).
const RESERVED = new Set(['newTab', 'closeTab', 'reopenTab', 'nextTab', 'prevTab', 'tab1', 'tab2', 'tab3', 'tab4', 'tab5', 'tab6', 'tab7', 'tab8', 'lastTab',
  'newWindow', 'newPrivateWindow', 'closeWindow', 'focusAddress', 'fullscreen', 'taskManager', 'nextWorkspace', 'prevWorkspace',
  'workspace1', 'workspace2', 'workspace3', 'workspace4', 'workspace5', 'workspace6', 'workspace7', 'workspace8', 'workspace9',
  'focusNextPane', 'focusPrevPane']);

// Ctrl+Tab's "quick press or held" choice (ui/js/tabswitch.js) needs to know when Ctrl, Alt or the
// Windows key go down and up, including while a page has focus.
const MODIFIERS = new Set(['Control', 'Alt', 'Meta']);
function forwardModifier(ctl, input) {
  if (!MODIFIERS.has(input.key) || input.isAutoRepeat || (input.type !== 'keyDown' && input.type !== 'keyUp')) return;
  ctl.send('modifier-key', { key: input.key, down: input.type === 'keyDown' });
}
// A Mac: while a page's full screen comes or goes, Electron asks the window about the page's Esc again and again until it
// takes it (webview_fullscreen.patch, a loop that never gets further), and Bifrost hangs. So the window takes one that a
// page was just asked about (windows.js).
let escInPage = false;
function pageKey(input) {
  if (!MAC || input.key !== 'Escape' || escInPage) return;
  escInPage = true;
  setImmediate(() => { escInPage = false; });
}
const escWasInPage = () => escInPage;
const timing = require('./timing');
const keyInfo = (input) => ({ key: input.key, at: Date.now(), mods: { control: !!input.control, alt: !!input.alt, meta: !!input.meta, shift: !!input.shift } });
// Ctrl+Tab with its list of tabs (tabs.ctrlTabMenu) stays on this page until Ctrl comes up, which it has to hear:
// Chromium ignores a page's key-ups until its next key-down once a shortcut was taken from it, so a repeat
// key-down of the keys still held (what holding a key sends anyway) goes in right after (the UI does the same,
// a moment later, for a tab Ctrl+Tab moved to: 'tab:held-keys').
function stillHeld(guest, input) {
  const mods = ['control', 'alt', 'meta'].filter((m) => input[m]);
  if (!mods.length) return;
  setImmediate(() => {
    if (guest.isDestroyed()) return;
    for (const m of mods) guest.sendInputEvent({ type: 'keyDown', keyCode: { control: 'Control', alt: 'Alt', meta: 'Meta' }[m], modifiers: [...mods, 'isAutoRepeat'] });
  });
}

let compiledAll = [], compiledReserved = [];
function compile() {
  compiledAll = compileShortcuts(ctx.settings.get());
  compiledReserved = compiledAll.filter((c) => RESERVED.has(c.id));
}

// Whether the keyboard is in a PDF: in Chromium's viewer for them (an extension of its own), or the paper in it.
const PDF_VIEWER = 'chrome-extension://mhjfbmdgcfjbbpaeojofohoefgiehjai/';
function inPdf(guest) { const f = guest.focusedFrame; return !!f && [f, f.parent].some((x) => !!x && x.url.startsWith(PDF_VIEWER)); }

const capturing = new Set();   // guests recording a shortcut (settings page): no browser shortcuts
const menuActions = new Map(); // context-menu id -> { items, guest }
let menuSeq = 0;

// Electron gives a <webview>'s page its window's visibility (document.hidden and visibilityState, which it
// pins on the page's document), whatever the <webview> itself is: every tab said "visible", the one in front
// or not. It does that with this message, on each page load and whenever the window is shown or hidden;
// here, each page gets its own: hidden when the window is, or when the page isn't on screen in it.
const VISIBILITY = 'GUEST_INSTANCE_VISIBILITY_CHANGE';
function watchVisibility(wc) {
  if (!wc || wc.__bfVis || typeof wc._sendInternal !== 'function') return;
  const send = wc._sendInternal;
  const v = { send, windowState: 'visible', told: 'visible' };
  wc.__bfVis = v;
  wc._sendInternal = function sendInternal(channel, ...args) {
    if (channel === VISIBILITY) {
      v.windowState = args[0] === 'hidden' ? 'hidden' : 'visible';
      v.told = visibilityOf(wc);
      args = [v.told];
    }
    return Reflect.apply(send, this, [channel, ...args]);
  };
  // (each new page starts out "visible", and Electron only says otherwise once the window has been hidden)
  wc.on('did-navigate', () => { v.told = 'visible'; retellVisibility(wc); });
}
function visibilityOf(wc) { return wc.__bfVis.windowState === 'hidden' || !pageShown(wc) ? 'hidden' : 'visible'; }
function retellVisibility(wc) {
  const v = wc.__bfVis;
  if (!v) return;
  const now = visibilityOf(wc);
  if (now === v.told) return;
  v.told = now;
  try { Reflect.apply(v.send, wc, [VISIBILITY, now]); } catch { /* gone */ }
}

// Whether a page is on screen, as its window last said (ui/js/views.js): one the window doesn't know of yet
// (it has just started loading) counts as shown until it says.
function pageShown(wc) {
  try {
    const win = wc.hostWebContents && BrowserWindow.fromWebContents(wc.hostWebContents);
    const ctl = win && ctx.registry.get(win.id);
    if (!ctl || !ctl.pagesKnown || !ctl.pagesKnown.has(wc.id)) return true;
    return ctl.pagesShown.has(wc.id);
  } catch { return true; }
}

function init() {
  compile();
  // Which of a window's pages are on screen, and each page told when that changes, so it sees what it
  // would in Chrome: hidden (watchVisibility above) and without the focus (preload/tab.js) behind another.
  require('./ipc').on('tabs:shown', 'ui', (event, d) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const ctl = win && ctx.registry.get(win.id);
    if (!ctl || !d) return;
    const ids = (a) => new Set((Array.isArray(a) ? a : []).filter(Number.isInteger));
    const known = ids(d.known), shown = ids(d.shown);
    const prevKnown = ctl.pagesKnown || new Set(), prevShown = ctl.pagesShown || new Set();
    // (what a page was told last: shown, unless the window had said otherwise)
    const told = (id) => !prevKnown.has(id) || prevShown.has(id);
    ctl.pagesKnown = known;
    ctl.pagesShown = shown;
    for (const id of known) {
      if (told(id) === shown.has(id)) continue;
      const wc = webContents.fromId(id);
      if (!wc || wc.isDestroyed()) continue;
      retellVisibility(wc);
      if (ctx.pageText) ctx.pageText.sight(wc, shown.has(id));
      // (and the preload, for document.hasFocus() and the window's blur and focus)
      let frames = [];
      try { frames = wc.mainFrame.framesInSubtree; } catch { continue; }
      for (const f of frames) { try { f.send('tab-shown', shown.has(id)); } catch { /* frame gone */ } }
    }
  });
  // What a page starts with, in one answer (preload/tab.js and adblock.js: the page waits for it before any of
  // its scripts run, so it's asked once): the user agent it should report, whether its tab is showing, your
  // styles for it, whether it may show notifications, the ad blocker's rules for it, and whether it's to look
  // at whether Catppuccin's style for it takes (styleCheck).
  ipcMain.on('tab:start', (event, url) => {
    const href = String(url || '');
    const out = { ua: null, shown: true, css: '', perm: null, adblock: null, recolor: null, look: pageLookWanted() };
    try { out.ua = uaFor(event.sender, href); } catch { out.ua = null; }
    try { out.perm = require('./permissions').notifyState(event); } catch { out.perm = null; }
    try { out.shown = pageShown(event.sender); } catch { out.shown = true; }
    try { out.css = cssFor(event, href); } catch { out.css = ''; }
    try { out.recolor = recolorFor(event, href); } catch { out.recolor = null; }
    try { out.darkMode = require('./web-theme').darkModeOn(event.sender); } catch { out.darkMode = false; }
    try { out.styleCheck = ctx.webStyles && !event.sender.__bifrostOut ? ctx.webStyles.styleCheckFor(href) : null; } catch { out.styleCheck = null; }
    try { if (ctx.adblock && /^https?:/i.test(href)) out.adblock = ctx.adblock.startFor(event, href); } catch (e) { console.warn('[adblock] cosmetics', e.message); }
    if (process.env.BIFROST_TEST === '1') global.__tabStarts = (global.__tabStarts || 0) + 1;
    event.returnValue = out;
  });
  // …and a frame inside a page, which doesn't wait (its ad blocker rules it asks for itself). A frame from another
  // site looks at whether Catppuccin's style for it takes too (Google's account menu, in every Google page).
  ipcMain.handle('tab:start-frame', (event, url) => {
    const out = { shown: true, css: '', perm: null, recolor: null };
    try { out.perm = require('./permissions').notifyState(event); } catch { out.perm = null; }
    try { out.shown = pageShown(event.sender); } catch { out.shown = true; }
    try { out.css = cssFor(event, String(url || '')); } catch { out.css = ''; }
    try { out.recolor = recolorFor(event, String(url || '')); } catch { out.recolor = null; }
    try { out.darkMode = require('./web-theme').darkModeOn(event.sender); } catch { out.darkMode = false; }
    try { out.styleCheck = frameStyleCheck(event, String(url || '')); } catch { out.styleCheck = null; }
    return out;
  });
  // Catppuccin for every site (preload/recolor.js): another site's stylesheet, which the page can't read itself,
  // read here for it (main/web-styles.js: only CSS, without cookies). What's been read already comes back at once
  // (the page waits for it); the rest when it's read.
  ipcMain.on('recolor:css-now', (event, url) => {
    let text = null;
    try { text = ctx.webStyles ? ctx.webStyles.cssNow(event, String(url || '')) : null; } catch { text = null; }
    event.returnValue = text;
  });
  // …several at once (the stylesheets a page has from other sites, as they load together: one wait, not one each)
  ipcMain.on('recolor:css-now-many', (event, urls) => {
    let out = null;
    try { out = Array.isArray(urls) && ctx.webStyles ? urls.slice(0, 300).map((u) => ctx.webStyles.cssNow(event, String(u || ''))) : null; } catch { out = null; }
    event.returnValue = out;
  });
  ipcMain.handle('recolor:css', (event, url) => (ctx.webStyles ? ctx.webStyles.cssFetch(event, String(url || '')) : null));
  // …what it read of a big stylesheet on an earlier page of the site, and keeping that (web-styles.js irGet/irPut).
  ipcMain.on('recolor:ir-get', (event, key) => {
    let v = null;
    try { v = ctx.webStyles ? ctx.webStyles.irGet(event, key) : null; } catch { v = null; }
    event.returnValue = v;
  });
  ipcMain.on('recolor:ir-put', (event, key, nodes, size) => { try { if (ctx.webStyles) ctx.webStyles.irPut(event, key, nodes, size); } catch { /* kept nothing */ } });
  // …and a picture it shows that may be an icon: given back in text's colors if it is one (web-styles.js).
  ipcMain.handle('recolor:icon', (event, url) => (ctx.webStyles ? ctx.webStyles.iconFetch(event, String(url || '')) : null));
  ipcMain.on('recolor:icons-now', (event, urls) => {
    let out = null;
    try { out = ctx.webStyles ? ctx.webStyles.iconsNow(event, urls) : null; } catch { out = null; }
    event.returnValue = out;
  });
  // …and in Chromium's dark mode, a sheet of icons in SVG it leaves dark (web-styles.js darkIconFetch).
  ipcMain.handle('recolor:dark-icon', (event, url) => (ctx.webStyles ? ctx.webStyles.darkIconFetch(event, String(url || '')) : null));
  ipcMain.handle('recolor:look', (event, arg) => (ctx.webStyles ? ctx.webStyles.lookAt(event, arg) : null));
  // …and a page Catppuccin's style for it doesn't take on (preload/recolor.js makeStyleWatch).
  ipcMain.on('tab:style-missed', (event) => { try { if (ctx.webStyles) ctx.webStyles.styleMissed(event); } catch (e) { console.warn('[styles] missed', e.message); } });

  // An address a site's own "Copy link" button copies (preload/tab.js), without what follows you in it (shared/links.js).
  const cleaned = (event, text) => {
    const L = require('../shared/links'), f = event.senderFrame;
    return ctx.settings.get('privacy.cleanLinks') === false || !f || !L.own(f.url, text) ? String(text || '') : L.cleanText(text);
  };
  ipcMain.handle('tab:clean-link', (event, text) => cleaned(event, text));
  ipcMain.on('tab:clean-link', (event, text) => { try { event.returnValue = cleaned(event, text); } catch { event.returnValue = ''; } });

  // Where the sponsors are in the YouTube video a page is on (sponsors.js).
  ipcMain.handle('tab:sponsors', (event, id) => {
    const f = event.senderFrame;
    if (!f || !/(^|\.)youtube(-nocookie)?\.com$/i.test(hostOf(f.url)) && process.env.BIFROST_TEST !== '1') return [];
    return require('./sponsors').segmentsFor(id);
  });

  let looking = pageLookWanted();
  ctx.settings.on('changed', ({ path }) => {
    if (!path || path.startsWith('keyboard') || path.startsWith('macros')) {
      compile();
      for (const wc of webContents.getAllWebContents()) {
        if (wc.getType() === 'webview' && !wc.isDestroyed()) wc.send('tab-config', tabConfig(wc.getURL()));
      }
    }
    if ((!path || path.startsWith('appearance')) && pageLookWanted() !== looking) {
      looking = pageLookWanted();
      for (const wc of webContents.getAllWebContents()) {
        if (wc.getType() === 'webview' && !wc.isDestroyed()) wc.send('tab-look', looking);
      }
    }
  });
  // A two-finger swipe in a tab (preload/tab.js): on to the window, which shows the arrow and goes back or
  // forward (ui/js/swipe.js) once the fingers lift (see swipeInput below).
  ipcMain.on('tab:ran', (event, id, r) => { const w = running.get(id); if (w && w.wcId === event.sender.id) w.done(r); });
  // Two fingers moving apart or together over a page on a Mac (preload/tab.js): how many steps bigger or smaller.
  ipcMain.on('tab:pinch', (event, n) => { const wc = event.sender; if (MAC && Number.isInteger(n) && wc.getType() === 'webview') zoomBy(wc, 0.5 * n); });
  ipcMain.on('tab:swipe', (event, msg) => {
    const wc = event.sender;
    if (!msg || typeof msg !== 'object') return;
    // Swiping turned off, or what's left of the touchpad coasting after a swipe (on the page it went to, say):
    // the page stops following this one, and the rest of its gesture, straight away (until the coasting is
    // over: endCoast).
    const coastingNow = msg.phase === 'start' && coasting.get(wc.id);
    if (ctx.settings.get('gestures.swipe') === false || coastingNow) {
      if (msg.phase === 'start') { try { event.senderFrame.send('tab-swipe-done', { ignore: true }); } catch { /* gone */ } }
      if (coastingNow) coastingNow.frames.add(event.senderFrame);
      return;
    }
    let host = null;
    try { if (wc.getType() === 'webview') host = wc.hostWebContents; } catch { /* gone */ }
    if (!host || host.isDestroyed()) return;
    const phase = ['start', 'move', 'end'].includes(msg.phase) ? msg.phase : null;
    if (!phase) return;
    // (tracked: the touchpad says when the fingers lift; they're down, or lifted just before the page said)
    const f = touchpad.fingers;
    const late = f !== null && f < 2 && !touchpad.lifting && Date.now() - touchpad.liftedAt < LATE;
    if (phase === 'start') swipes.set(wc.id, { frame: event.senderFrame, lifted: false, tracked: f !== null && (f >= 2 || touchpad.lifting || late), ended: false });
    else if (phase === 'end') swipes.delete(wc.id);
    const steps = Array.isArray(msg.steps) ? msg.steps.slice(0, 64).map(Number).filter(Number.isFinite) : [];
    // (down: the touchpad says it's fingers on it, so no leftover coasting from the swipe before, however soon)
    host.send('swipe', { wcId: wc.id, phase, dir: Math.sign(Number(msg.dir) || 0), steps, down: phase === 'start' && f !== null && f >= 2 });
    // (after a moment: should the touchpad only now be saying fingers came down again, it's a new swipe instead)
    if (phase === 'start' && late) {
      const s = swipes.get(wc.id);
      setTimeout(() => { if (swipes.get(wc.id) === s && !wc.isDestroyed() && touchpad.fingers !== null && touchpad.fingers < 2) liftSwipe(wc); }, LATE_CHECK);
    }
  });
  // A link was pressed (or hovered) in a tab, or a launcher result highlighted: connect ahead.
  ipcMain.on('tab:preconnect', (event, url) => {
    try { if (event.sender.getType() === 'webview' && typeof url === 'string') require('./predictor').preconnect(event.sender.session, url, 1); } catch { /* ignore */ }
  });
  // The user agent this page should report (navigator.userAgent), asked by the tab preload before the
  // page's own scripts run, so it matches what its request sent (see useragent.headerHook).
  // alert(), confirm() and prompt() from a page (preload/tab.js): shown by the window the tab is in, which
  // answers when you do. The page waits meanwhile (it asked synchronously, as these functions are).
  ipcMain.on('tab:js-dialog', async (event, d) => {
    const type = d && ['alert', 'confirm', 'prompt'].includes(d.type) ? d.type : 'alert';
    const none = type === 'confirm' ? false : type === 'prompt' ? null : undefined;
    const reply = (v) => { try { event.returnValue = v; } catch { /* gone */ } };
    try {
      const guest = event.sender;
      const ctl = guest.getType() === 'webview' ? ownerOf(guest) : null;
      if (!ctl) return reply(none);
      const frame = event.senderFrame;
      const r = await ctl.request('js-dialog', {
        wcId: guest.id, type,
        message: String((d && d.message) || '').slice(0, 20000),
        value: String((d && d.value) || '').slice(0, 4000),
        url: (frame && frame.url) || guest.getURL(), top: !!(frame && !frame.parent),
      }, 7 * 24 * 3600e3);
      if (guest.isDestroyed()) return;
      reply(type === 'confirm' ? r === true : type === 'prompt' ? (typeof r === 'string' ? r : null) : undefined);
    } catch { reply(none); }
  });
  // Keyboard config for the tab preload: browser shortcuts the page may override, and Vim keys.
  ipcMain.handle('tab:config', (event) => {
    if (event.sender.getType() !== 'webview') return null;
    return tabConfig((event.senderFrame && event.senderFrame.url) || event.sender.getURL());
  });
  // Pop-ups a page opens by itself (not in answer to a click or a key) are blocked by the tab preload,
  // unless you've allowed them for that site.
  ipcMain.on('tab:popup-allowed', (event) => {
    let ok = false;
    try { const host = hostOf((event.senderFrame && event.senderFrame.url) || event.sender.getURL()); ok = !!(host && ctx.db.siteSettings(host).popups); } catch { ok = false; }
    event.returnValue = ok;
  });
  // …and ones it opens in answer to a click, to a site on the ad blocker's domain list: pop-up ads
  // (adblock.js isAdPopup), blocked the same way.
  ipcMain.on('tab:popup-ad', (event, url) => {
    let ad = false;
    try {
      let top = '';
      try { top = (event.senderFrame && event.senderFrame.top && event.senderFrame.top.url) || event.sender.getURL(); } catch { top = event.sender.getURL(); }
      ad = !!(ctx.adblock && ctx.adblock.isAdPopup(top, String(url || '')));
    } catch { ad = false; }
    event.returnValue = ad;
  });
  // What a frame is styled with (main/web-styles.js: your userstyles, the site's own style from its info
  // popover, dark mode's brightness): asked for as the frame starts, before it draws anything, so a style is
  // there from the first paint; changes come after it (tab-site-css).
}

// The user agent a page should report (navigator.userAgent), set by the tab preload before the page's own
// scripts run, so it matches what its request sent (see useragent.headerHook). Tabs, and popup windows sites open
// (sign-in windows); never the browser's own windows.
function uaFor(sender, url) {
  if (!/^https?:/i.test(url)) return null;
  const ty = sender.getType();
  if (!(ty === 'webview' || sender.__bifrostOut || (ty === 'window' && !protocol.isInternal(sender.getURL())))) return null;
  const want = ua.forUrl(url);
  return want ? { ua: want, hints: !ua.noHints(want), safari: /Version\/[\d.]+ Safari/.test(want), firefox: /Firefox\//.test(want) } : null;
}

// What a frame is styled with (main/web-styles.js: your userstyles, the site's own style from its info popover,
// dark mode's brightness): there as the page starts, before it draws anything; changes come after it
// (tab-site-css).
function cssFor(event, url) {
  if ((event.sender.getType() !== 'webview' && !event.sender.__bifrostOut) || !ctx.webStyles) return '';
  const f = event.senderFrame;
  return ctx.webStyles.cssFor((f && f.url) || url, !f || !f.parent) || '';
}

// …and whether it's in Catppuccin's colors, and which (Catppuccin for every site: main/web-styles.js).
function recolorFor(event, url) {
  if (event.sender.getType() !== 'webview' || !ctx.webStyles) return null;
  const { page, top } = framePages(event, url);
  return ctx.webStyles.recolorFor(page, top);
}
function frameStyleCheck(event, url) {
  if (event.sender.getType() !== 'webview' || !ctx.webStyles) return null;
  const { page, top } = framePages(event, url);
  return ctx.webStyles.styleCheckFor(page, top);
}
// The page a frame is part of (itself, or the page that writes it: web-styles.js framePage), and the page it's in.
function framePages(event, url) {
  const f = event.senderFrame;
  let top = '';
  try { top = (f && f.top && f.top.url) || event.sender.getURL(); } catch { top = event.sender.getURL(); }
  return { page: ctx.webStyles.framePage(f, url), top: top || url };
}

// A site's style changed: every frame gets what's for it now (no reload).
function pushSiteCss() {
  if (ctx.webStyles) ctx.webStyles.pushAll();
}

function hostOf(url) { try { return new URL(url).hostname; } catch { return ''; } }

// Whether the window takes its colors from the page in front ("Match the page", "Blur the page"): only then do
// pages measure their colors for it (preload/tab.js).
function pageLookWanted() {
  const b = ctx.settings.get('appearance.blend');
  return b === 'page' || b === 'blur';
}

function tabConfig(url) {
  const vim = ctx.settings.get('keyboard.vim');
  const host = hostOf(url);
  let pass = null;
  for (const entry of vim.excludedSites || []) {
    const [h, ...keys] = String(entry).trim().split(/\s+/);
    if (!h || !host) continue;
    if (host === h || host.endsWith('.' + h)) { pass = keys.length ? keys : true; break; }
  }
  return {
    // (a Mac's menu bar takes its own once the page has let them through: menubar.js)
    shortcuts: compiledAll.filter((c) => !RESERVED.has(c.id) && !(MAC && require('./menubar').has(c.acc))).map((c) => ({ id: c.id, chord: chordToEvent(c.chord) })),
    vim: { enabled: vim.enabled, hintChars: vim.hintChars || 'asdfghjkl', scrollStep: vim.scrollStep, smoothScroll: vim.smoothScroll },
    keys: Object.assign({}, VIM_KEYS, vim.keys || {}),
    pass,
  };
}

function ownerOf(guest) {
  const host = guest.hostWebContents;
  if (!host) return null;
  const win = BrowserWindow.fromWebContents(host);
  return win ? ctx.registry.get(win.id) : null;
}

// Swipes in progress: guest webContents id -> { frame (the one the swipe is in), lifted, tracked, ended }. A page
// can't tell when the fingers leave the touchpad (it only sees the wheel), and nothing Chromium passes on says
// either: the scroll gesture's end (gestureScrollEnd) comes once the fingers have lifted and any coasting after a
// quick swipe is over too, a second or two later on Windows, and its wheel steps look the same for coasting and
// for fingers moving (one that doesn't move at all comes now and then while they do, too). Windows' precision
// touchpads say it themselves (touchpad.js): with one, a swipe goes the moment the fingers lift ('lift':
// ui/js/swipe.js), and the gesture's end means nothing while they're still down. Without one (or before it has
// said anything) a swipe waits for the gesture's end, as it always did.
const swipes = new Map();
// After a swipe let go: guest id -> its coasting ({ since, t }), steps still coming (onto the page it went to,
// say) until fingers touch the touchpad again, a moment goes by without any, or the gesture ends. A swipe that
// starts in it is what's left of that one.
const coasting = new Map();
const COAST_QUIET = 150;   // ms without a step: the coasting is over
const COAST_MAX = 4000;    // and over after this long in any case
const LATE = 500;          // a page that only says it's a swipe after the fingers lifted (a busy one): this long
const LATE_CHECK = 40;
// Tests move the fingers with Electron's own wheel events, each a little scroll gesture of its own, so they end
// the gesture themselves (global.__swipeManualRelease), and say what the touchpad would (global.__touchpad).
const manual = () => process.env.BIFROST_TEST === '1' && !!global.__swipeManualRelease;
function swipeInput(guest, input) {
  const id = guest.id, type = input.type;
  if (type === 'mouseWheel') { if (coasting.has(id)) coast(id); return; }
  // (touchpads whose coasting Chromium makes itself start it as the fingers lift: Linux, ChromeOS)
  if (type === 'gestureFlingStart') { const s = swipes.get(id); if (s && !s.lifted && !manual()) liftSwipe(guest); return; }
  if (type !== 'gestureScrollEnd' || manual()) return;
  endCoast(id);
  gestureEnded(guest);
}
// The gesture is over: so is the swipe, unless the touchpad says the fingers are still down (then it's over
// when they lift: it's only just seen them go, say, or the gesture turned into pinching).
function gestureEnded(guest) {
  const s = swipes.get(guest.id);
  if (!s) return;
  if (s.tracked && !s.lifted && touchpad.fingers >= 2) { s.ended = true; return; }
  releaseSwipe(guest);
}
function liftSwipe(guest) {
  const s = swipes.get(guest.id);
  if (!s || s.lifted) return;
  s.lifted = true;
  coast(guest.id, true);
  try { const host = guest.hostWebContents; if (host && !host.isDestroyed()) host.send('swipe', { wcId: guest.id, phase: 'lift' }); } catch { /* gone */ }
  if (s.ended) releaseSwipe(guest);
}
function eachSwipe(fn) {
  for (const [id, s] of [...swipes]) {
    const wc = webContents.fromId(id);
    if (wc && !wc.isDestroyed()) fn(wc, s);
  }
}
// The touchpad: fingers lifting let the swipe go; fingers touching it again end what's left of the coasting.
touchpad.on('lift', () => eachSwipe((wc, s) => { if (s.tracked && !s.lifted) liftSwipe(wc); }));
touchpad.on('down', () => { for (const id of [...coasting.keys()]) endCoast(id); });
// (it stopped saying: a swipe whose gesture is over doesn't wait for it)
touchpad.on('unknown', () => eachSwipe((wc, s) => { if (s.ended) releaseSwipe(wc); }));
function coast(id, fresh = false) {
  if (fresh) endCoast(id);
  let c = coasting.get(id);
  if (!c) { c = { since: Date.now(), t: null, frames: new Set() }; coasting.set(id, c); }
  clearTimeout(c.t);
  if (Date.now() - c.since > COAST_MAX) { endCoast(id); return; }
  c.t = setTimeout(() => { if (coasting.get(id) === c) endCoast(id); }, COAST_QUIET);
}
// The coasting is over: the frames that were told to ignore it (it looked like a swipe) hear that what comes
// next is a gesture of its own (fingers touching the touchpad again stop the coasting with no pause between).
function endCoast(id) {
  const c = coasting.get(id);
  if (!c) return;
  clearTimeout(c.t);
  coasting.delete(id);
  for (const f of c.frames) { try { if (!f.isDestroyed()) f.send('tab-swipe-done', { over: true }); } catch { /* gone */ } }
}
function releaseSwipe(guest) {
  const s = swipes.get(guest.id);
  swipes.delete(guest.id);
  try { if (s && s.frame && !s.frame.isDestroyed()) s.frame.send('tab-swipe-done'); } catch { /* frame gone */ }
  try { const host = guest.hostWebContents; if (host && !host.isDestroyed()) host.send('swipe', { wcId: guest.id, phase: 'release' }); } catch { /* gone */ }
}
if (process.env.BIFROST_TEST === '1') {
  // The fingers lifting (as the touchpad would say), and the gesture's end (gestureScrollEnd).
  global.__swipeLift = (id) => { const wc = webContents.fromId(id); if (wc && swipes.has(id)) liftSwipe(wc); return !!wc; };
  global.__swipeRelease = (id) => { const wc = webContents.fromId(id); endCoast(id); if (wc && swipes.has(id)) gestureEnded(wc); return !!wc; };
  global.__swipeCoasting = (id) => coasting.has(id);
  global.__swipeState = (id) => { const s = swipes.get(id); return s ? { lifted: s.lifted, tracked: s.tracked, ended: !!s.ended } : null; };
}

// What happens in a tab's page, Electron tells its window event by event, each a message to the window's process: four
// or more for every frame on the page, and one for every line it logs. The window uses about half of them
// (ui/js/views.js wire, panels.js), and only those are sent: the rest kept this process, which every request goes
// through, busy while pages loaded. (Electron's own forwarding is known by its source; were that to change, everything
// is sent, as before.)
const UNHEARD = ['did-frame-finish-load', 'did-frame-navigate', 'did-redirect-navigation', 'did-finish-load', 'will-navigate', 'will-frame-navigate', 'console-message', 'context-menu', 'devtools-focused', 'devtools-open-url'];
const PAGE_ONLY = { 'load-commit': 1, 'did-start-navigation': 2 };   // (frames' aren't used: where "is it the page itself" is, after the event)
function tellLess(guest) {
  const forwards = (name) => guest.listeners(name).filter((fn) => /GUEST_VIEW_INTERNAL_DISPATCH_EVENT/.test(Function.prototype.toString.call(fn)));
  try {
    for (const name of UNHEARD) for (const fn of forwards(name)) guest.removeListener(name, fn);
    for (const [name, at] of Object.entries(PAGE_ONLY)) {
      for (const fn of forwards(name)) {
        guest.removeListener(name, fn);
        guest.on(name, (e, ...a) => { if ((e && typeof e.isMainFrame === 'boolean' ? e.isMainFrame : a[at]) !== false) fn(e, ...a); });
      }
    }
  } catch (e) { console.warn('[tabs] events', e.message); }
}

// A tab's back and forward list, which the window asks for at every page it goes to (for the session, and to bring a
// sleeping tab back). Electron reads out all of it each time, every page with its saved state (its forms, how far it
// was scrolled), only for the addresses and titles: here, only what one step can have changed is read.
const KEPT = 50;   // (pages Chromium keeps in the list: past that, each new one pushes out the first)
const lists = new WeakMap();   // webContents -> { entries, index, steps } (steps: pages gone to since it was read)
const counted = new WeakSet();
function navigationEntries(guest) {
  const h = guest.navigationHistory, index = h.getActiveIndex(), n = h.length();
  const read = (i) => { const e = h.getEntryAtIndex(i); return { url: e.url, title: e.title }; };
  const last = lists.get(guest);
  let entries = null;
  if (last && last.steps <= 1 && index >= 0 && last.index >= 0) {
    const was = last.entries;
    if (n >= KEPT && index === n - 1 && last.index === n - 1 && was.length === n) {
      // (at the end of a full list: the same page, or one more and the first gone?)
      const before = h.getEntryAtIndex(index - 1).url;
      if (before === was[index - 1].url && before !== was[index].url) entries = was.slice();
      else if (before === was[index].url && before !== was[index - 1].url) { entries = was.slice(1); entries.push(null); entries[index - 1] = read(index - 1); }
    } else if (n < KEPT || n === was.length) {
      if (index === last.index + 1 && n === index + 1) entries = was.slice(0, index);     // on to another page
      else if (n === was.length) entries = was.slice();                                 // back, forward, or still there
      if (entries && last.index < n) entries[last.index] = read(last.index);            // (the title it ended up with)
    }
    if (entries) entries[index] = read(index);
  }
  if (!entries) entries = h.getAllEntries().map((e) => ({ url: e.url, title: e.title }));
  if (!counted.has(guest)) {
    counted.add(guest);
    const step = () => { const l = lists.get(guest); if (l) l.steps++; };
    guest.on('did-navigate', step);
    guest.on('did-navigate-in-page', (_e, _url, isMainFrame) => { if (isMainFrame !== false) step(); });
  }
  lists.set(guest, { entries, index, steps: 0 });
  return { index, entries };
}

function setup(guest, ctl, src) {
  const isPrivate = ctl.isPrivate;
  // (how long the first page took, from Bifrost starting: timing.js)
  if (timing.once('tab')) {
    guest.once('did-start-navigation', () => timing.once('page-start'));
    guest.once('dom-ready', () => timing.once('page-dom'));
    guest.once('did-stop-loading', () => { timing.once('page-loaded'); timing.report(); });
  }
  guest.on('input-event', (e, input) => swipeInput(guest, input));
  guest.once('destroyed', () => { swipes.delete(guest.id); endCoast(guest.id); });
  guest.__wbWindow = ctl.id;
  let lastUrl = '';
  let typedUrl = null;
  let navStart = null;   // where the page being loaded was asked for (before any server redirects)

  if (!isPrivate && ctx.extensions) ctx.extensions.addTab(guest, ctl.win);

  guest.setWindowOpenHandler((details) => onWindowOpen(guest, details));
  require('./web-theme').attach(guest, src);

  // A page with unsaved changes asks before you leave it (a link, reload, back): left alone, Electron would
  // just cancel the navigation without a word. The question has to be answered right here, so it's the
  // system's own dialog. (Closing the tab asks with Bifrost's, see unloadCheck.)
  guest.on('will-prevent-unload', (e) => {
    if (process.env.BIFROST_TEST === '1' && global.__unloadAnswer) { if (global.__unloadAnswer(guest) === 'leave') e.preventDefault(); return; }
    let win = null;
    try { win = BrowserWindow.fromWebContents(guest.hostWebContents) || ctl.win; } catch { win = ctl.win; }
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question', buttons: ['Leave', 'Stay'], defaultId: 0, cancelId: 1, noLink: true,
      title: 'Leave site?', message: 'Leave site?', detail: 'Changes you made may not be saved.',
    });
    if (choice === 0) e.preventDefault();
  });

  // Web content can't navigate itself (or its iframes) to internal pages.
  guest.on('will-navigate', (e) => {
    if (protocol.isInternal(e.url) && !protocol.isInternal(guest.getURL())) e.preventDefault();
  });
  guest.on('will-frame-navigate', (e) => {
    if (!e.isMainFrame && protocol.isInternal(e.url)) e.preventDefault();
  });
  // …nor get there through a server redirect (no server has a reason to send you to one).
  guest.on('will-redirect', (e) => {
    if (protocol.isInternal(e.url)) e.preventDefault();
  });

  // A page in full screen (a video, say): Esc always brings it back, like in Chrome, whatever the page
  // does with the key.
  let htmlFullscreen = false;
  guest.on('enter-html-full-screen', () => { htmlFullscreen = true; });
  guest.on('leave-html-full-screen', () => { htmlFullscreen = false; });
  guest.on('before-input-event', (e, input) => {
    pageKey(input);
    forwardModifier(ctl, input);
    if (input.type === 'keyDown' && htmlFullscreen && input.key === 'Escape' && !input.isAutoRepeat) {
      e.preventDefault();
      guest.executeJavaScript('document.fullscreenElement ? document.exitFullscreen().then(() => true, () => false) : false', true).catch(() => {});
      return;
    }
    // (a Mac's ⌘Q quits, whatever the page does with its keys)
    if (MAC && input.type === 'keyDown' && input.code === 'KeyQ' && input.meta && !input.control && !input.alt && !input.shift) { e.preventDefault(); app.quit(); return; }
    if (input.type !== 'keyDown' || capturing.has(guest.id)) return;
    if (ctx.extensions && ctx.extensions.commands && ctx.extensions.commands.handleKey(input, ctl)) { e.preventDefault(); return; }
    // (the rest go to the page first, and come back from its preload when it has no use for them; a PDF's viewer has none)
    const id = findCommand(inPdf(guest) ? compiledAll : compiledReserved, input);
    if (id) {
      e.preventDefault();
      ctl.send('command', id, { wcId: guest.id, ...keyInfo(input) });
      if ((id === 'nextTab' || id === 'prevTab') && ctx.settings.get('tabs.ctrlTabMenu')) stillHeld(guest, input);
    }
  });

  guest.on('context-menu', (e, params) => onContextMenu(guest, ctl, params));

  // History, title and favicon (never for private windows).
  const record = (url, transition) => {
    if (isPrivate || !/^https?:|^file:/i.test(url)) return;
    url = bareUrl(url);
    const typed = typedUrl && sameish(typedUrl, url);
    if (typed) typedUrl = null;
    ctx.db.addVisit({ url, title: guest.getTitle(), transition: typed ? 'typed' : transition, typed });
  };
  guest.on('did-start-navigation', (e) => {
    if (!e.isMainFrame || e.isSameDocument) return;
    navStart = e.url;
    ua.applyForUrl(guest, e.url);
  });
  guest.on('did-navigate', (e, url, code) => {
    // (a bookmark's address that sent you on: the launcher counts the visits where you ended up as using it)
    const start = navStart;
    navStart = null;
    if (start && !isPrivate && ctx.search && start !== url) { try { ctx.search.noteRedirect(start, url); } catch { /* not ready */ } }
    if (code && code >= 400 && code !== 404) { lastUrl = url; return; }
    record(url, 'link');
    lastUrl = url;
    applyZoom(guest, url);
    if (ctx.adblock) ctx.adblock.resetCount(guest.id);
    if (ctx.watcher && !isPrivate) ctx.watcher.visited(url);
  });
  guest.on('did-navigate-in-page', (e, url, isMainFrame) => {
    if (!isMainFrame) return;
    if (url.split('#')[0] === lastUrl.split('#')[0]) { lastUrl = url; return; } // fragment-only change
    lastUrl = url;
    record(url, 'link');
  });
  // (the page that's there, not one that's been asked for since: getURL says that already)
  const shownUrl = () => { try { return guest.mainFrame.url || guest.getURL(); } catch { return guest.getURL(); } };
  guest.on('page-title-updated', (e, title) => { if (!isPrivate) ctx.db.setTitle(bareUrl(shownUrl()), title); });
  guest.on('page-favicon-updated', (e, favicons) => { if (!isPrivate && favicons && favicons[0]) ctx.db.setFavicon(bareUrl(shownUrl()), favicons[0]); });
  // What it says, for the launcher to find it by (page-text.js).
  if (!isPrivate && ctx.pageText) ctx.pageText.attach(guest, pageShown);
  // Large icons for Speed Dial tiles (icons.js), looked for once a page has finished loading.
  if (!isPrivate) guest.on('did-stop-loading', () => { setTimeout(() => require('./icons').fromPage(guest).catch(() => {}), 400); });

  guest.on('zoom-changed', (e, dir) => zoomBy(guest, dir === 'in' ? 0.5 : -0.5));

  guest.on('destroyed', () => {
    capturing.delete(guest.id);
    if (ctx.adblock) ctx.adblock.forget(guest.id);
  });

  guest.__wbSetTyped = (url) => { typedUrl = url; };
}

function sameish(a, b) {
  const n = (u) => String(u).replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
  return n(a) === n(b);
}

// ------------------------------------------------------------------ new windows
function onWindowOpen(guest, { url, disposition, features, frameName }) {
  const ctl = ownerOf(guest);
  if (protocol.isInternal(url) && !protocol.isInternal(guest.getURL())) return { action: 'deny' };
  if (/^(javascript|data):/i.test(url) && !/^data:(image|video|audio|application\/pdf)/i.test(url)) {
    if (/^javascript:/i.test(url)) return { action: 'deny' };
  }
  // Real popups (window.open with size features: sign-in flows, payment windows) stay windows so
  // window.opener keeps working. Everything else becomes a tab, and so does anything a page from a local
  // file opens (it mustn't reach into another local file through it: file-guard.js).
  const fromFile = /^file:/i.test(guest.getURL());
  const wantsPopup = disposition === 'new-window' && /(width|height|left|top|popup)/i.test(features || '');
  const isPopup = wantsPopup && !fromFile;
  if (isPopup) {
    const size = {};
    for (const part of String(features).split(',')) {
      const [k, v] = part.split('=').map((s) => s && s.trim().toLowerCase());
      if (['width', 'height', 'left', 'top'].includes(k) && /^\d+$/.test(v || '')) size[k === 'left' ? 'x' : k === 'top' ? 'y' : k] = Math.max(k === 'width' || k === 'height' ? 200 : 0, Number(v));
    }
    return {
      action: 'allow',
      overrideBrowserWindowOptions: Object.assign({
        width: 520, height: 680, autoHideMenuBar: true, show: true,
        backgroundColor: '#ffffff',
        // The tab preload, for the user agent sign-in pages need (see uaFor).
        webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, plugins: true, preload: PRELOAD_TAB },
      }, size),
      outlivesOpener: false,
    };
  }
  if (ctl) {
    // foreground-tab: target=_blank or Ctrl+Shift+click · background-tab: Ctrl/middle click · new-window: Shift+click
    // (Settings → Tabs → Switch to links you open in a new tab turns the clicks round: the UI, openFromMain)
    if (ctx.googleAccounts) ctx.googleAccounts.noteOpen(url, guest.getURL());
    ctl.send('open-url', { url, background: disposition === 'background-tab', foreground: disposition === 'foreground-tab', newWindow: disposition === 'new-window' && !wantsPopup, openerWcId: guest.id });
  }
  return { action: 'deny' };
}

// An extension's side panel, or a website in it: its links open as tabs, browser and extension shortcuts keep
// working, and it gets the page context menu (Inspect included, for extension developers). A website's
// sign-in windows stay windows (as they do from a tab), and it gets a tab's user agent.
function setupPanel(guest, ctl, panel) {
  guest.__wbPanel = panel.id;
  if (panel.web) {
    guest.setWindowOpenHandler((details) => onWindowOpen(guest, details));
    guest.on('did-start-navigation', (e) => { if (e.isMainFrame && !e.isSameDocument) ua.applyForUrl(guest, e.url); });
    guest.on('will-frame-navigate', (e) => { if (!e.isMainFrame && protocol.isInternal(e.url)) e.preventDefault(); });
    ua.applyForUrl(guest, panel.url);
    // (dark mode and the scheme for websites, as in a tab: a website in the side panel stayed light in dark mode)
    require('./web-theme').attach(guest, panel.url);
  } else {
    guest.setWindowOpenHandler(({ url, disposition }) => {
      if (/^(https?|ftp|chrome-extension):/i.test(url)) ctl.send('open-url', { url, background: disposition === 'background-tab', newWindow: disposition === 'new-window' });
      return { action: 'deny' };
    });
  }
  guest.on('will-navigate', (e) => { if (protocol.isInternal(e.url)) e.preventDefault(); });
  guest.on('before-input-event', (e, input) => {
    pageKey(input);
    forwardModifier(ctl, input);
    if (input.type !== 'keyDown') return;
    if (ctx.extensions && ctx.extensions.commands && ctx.extensions.commands.handleKey(input, ctl)) { e.preventDefault(); return; }
    const id = findCommand(compiledReserved, input);
    if (id) {
      e.preventDefault();
      ctl.send('command', id, keyInfo(input));
      if ((id === 'nextTab' || id === 'prevTab') && ctx.settings.get('tabs.ctrlTabMenu')) stillHeld(guest, input);
    }
  });
  guest.on('context-menu', (e, params) => onContextMenu(guest, ctl, params));
}

// Popup windows created by window.open get the same protections.
function setupPopup(child) {
  child.setWindowOpenHandler((details) => {
    const ctl = ctx.registry.lastFocused();
    if (protocol.isInternal(details.url)) return { action: 'deny' };
    if (details.disposition === 'new-window' && /(width|height)/i.test(details.features || '')) {
      return { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 680, autoHideMenuBar: true, webPreferences: { sandbox: true, contextIsolation: true, preload: PRELOAD_TAB } } };
    }
    if (ctl) {
      if (ctx.googleAccounts) ctx.googleAccounts.noteOpen(details.url, child.getURL());
      ctl.send('open-url', { url: details.url, background: false });
    }
    return { action: 'deny' };
  });
  child.on('will-navigate', (e) => { if (protocol.isInternal(e.url)) e.preventDefault(); });
  child.on('will-redirect', (e) => { if (protocol.isInternal(e.url)) e.preventDefault(); });
  child.on('did-start-navigation', (e) => { if (e.isMainFrame && !e.isSameDocument) ua.applyForUrl(child, e.url); });
  showSiteInTitle(child);
}

// Windows without an address bar (popups, sign-in windows) say in their title bar which site they're on.
function showSiteInTitle(wc) {
  const update = () => {
    const win = BrowserWindow.fromWebContents(wc);
    if (!win || win.isDestroyed() || wc.isDestroyed()) return;
    let site = '';
    try {
      const u = new URL(wc.getURL());
      site = u.protocol === 'https:' ? u.host : u.protocol === 'http:' ? `Not secure · ${u.host}` : '';
    } catch { /* about:blank and the like */ }
    const title = wc.getTitle();
    const own = title && title !== wc.getURL() && !(site && title.startsWith(site)) ? title : '';
    win.setTitle(site ? (own ? `${site} — ${own}` : site) : own || 'Bifrost');
  };
  wc.on('page-title-updated', (e) => { e.preventDefault(); update(); });
  wc.on('did-navigate', update);
  wc.on('did-navigate-in-page', update);
  update();
}

// ------------------------------------------------------------------ zoom per site
function siteKey(url) { try { const u = new URL(url); return u.protocol === 'bifrost:' ? 'bifrost:' + u.hostname : u.hostname; } catch { return ''; } }

function applyZoom(guest, url) {
  const host = siteKey(url);
  if (!host) return;
  const s = ctx.db.siteSettings(host);
  const level = typeof s.zoom === 'number' ? s.zoom : 0;
  if (guest.getZoomLevel() !== level) guest.setZoomLevel(level);
}

function zoomBy(guest, delta) { setZoom(guest, Math.max(-7.6, Math.min(9, guest.getZoomLevel() + delta))); }

function setZoom(guest, level) {
  guest.setZoomLevel(level);
  const host = siteKey(guest.getURL());
  if (host) ctx.db.setSiteSetting(host, 'zoom', Math.abs(level) < 0.01 ? null : level);
  const ctl = ownerOf(guest);
  if (ctl) ctl.send('zoom-changed', { wcId: guest.id, level, factor: Math.pow(1.2, level) });
}

// A PDF is as big as its viewer makes it (which says how big): the page it's in has nothing to make bigger. by: 0 for its
// real size. Answers the level that comes to.
async function zoomPdf(frame, by) {
  const z = await frame.executeJavaScript(`(() => { const v = document.querySelector('pdf-viewer').viewport; ${by > 0 ? 'v.zoomIn()' : by < 0 ? 'v.zoomOut()' : 'v.setZoom(1)'}; return v.getZoom(); })()`, true).catch(() => 1);
  return Math.log(z || 1) / Math.log(1.2);
}

// ------------------------------------------------------------------ context menus
function onContextMenu(guest, ctl, params) {
  // (a link it may open in a new tab: the page's own)
  if (params.linkURL && ctx.googleAccounts) ctx.googleAccounts.noteOpen(params.linkURL, params.pageURL);
  let extItems = [];
  if (ctx.extensions && !ctl.isPrivate) {
    try { extItems = ctx.extensions.getContextMenuItems(guest, params) || []; } catch (e) { extItems = []; }
  }
  const id = ++menuSeq;
  const flat = [];
  const serialize = (items) => items.map((it) => {
    const idx = flat.push(it) - 1;
    return { id: idx, label: it.label, type: it.type, enabled: it.enabled !== false, checked: !!it.checked, icon: null, submenu: it.submenu ? serialize(it.submenu.items || it.submenu) : null };
  });
  const ext = serialize(extItems);
  menuActions.set(id, { items: flat, guest });
  if (menuActions.size > 20) menuActions.delete(menuActions.keys().next().value);
  const p = params;
  // Where the pointer is in the window (Chromium's own x and y for the click are relative to the whole
  // window in some versions and to the page in others: the window uses this to tell, see contextmenu.js).
  let cx = null, cy = null;
  try {
    const c = require('electron').screen.getCursorScreenPoint(), b = ctl.win.getContentBounds();
    cx = c.x - b.x; cy = c.y - b.y;
  } catch { /* no pointer */ }
  ctl.send('context-menu', {
    menuId: id, wcId: guest.id, x: p.x, y: p.y, cx, cy, source: p.menuSourceType || '',
    pageURL: p.pageURL, frameURL: p.frameURL, linkURL: p.linkURL, linkText: p.linkText, srcURL: p.srcURL,
    mediaType: p.mediaType, hasImageContents: p.hasImageContents, isEditable: p.isEditable, selectionText: p.selectionText,
    titleText: p.titleText, misspelledWord: p.misspelledWord, dictionarySuggestions: p.dictionarySuggestions,
    editFlags: p.editFlags, mediaFlags: p.mediaFlags, inputFieldType: p.inputFieldType, spellcheckEnabled: p.spellcheckEnabled,
    canGoBack: guest.navigationHistory.canGoBack(), canGoForward: guest.navigationHistory.canGoForward(),
    isInternal: protocol.isInternal(p.pageURL),
    extensions: ext,
  });
}

function runExtensionMenuItem(menuId, index) {
  const m = menuActions.get(menuId);
  if (!m) return;
  const item = m.items[index];
  if (item && typeof item.click === 'function') item.click(item, null, {});
}

// Actions the UI can't do through the <webview> element itself.
// Whether the page would ask "Leave site?" if it were closed now (it has unsaved changes): its beforeunload
// handlers are run the way Chromium runs them, from a world of Bifrost's own, and, as in Chrome, only a page
// you've interacted with gets to ask. A page that doesn't answer in time is closed anyway.
const UNLOAD_PROBE = `(() => {
  try {
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return false;
    const ev = document.createEvent('BeforeUnloadEvent');
    ev.initEvent('beforeunload', false, true);
    window.dispatchEvent(ev);
    return !!(ev.defaultPrevented || ev.returnValue);
  } catch (e) { return false; }
})()`;
function unloadCheck(guest) {
  if (guest.isCrashed()) return Promise.resolve(false);
  return Promise.race([
    runNow(guest, 1013, UNLOAD_PROBE).then((v) => !!v, () => false),
    new Promise((r) => setTimeout(() => r(false), 900)),
  ]);
}

// Runs something in a page as it is now, in a world of Bifrost's own. Electron's own way to waits for a page that's still
// loading to be done (closing one took the 0.9 s it's given to answer; Zap did nothing till then): that page's preload runs it
// instead (preload/tab.js 'tab-run'). A tab with no page yet has nothing to run it in.
const running = new Map();   // number -> { wcId, done }
let runs = 0;
function runNow(guest, world, code) {
  const f = guest.mainFrame;
  if (!f || !f.url) return Promise.resolve(null);
  if (!guest.isLoadingMainFrame()) return guest.executeJavaScriptInIsolatedWorld(world, [{ code }]);
  return runIn(guest, f, world, code);
}
// …or in one of its frames.
function runIn(guest, frame, world, code, ms = 2000) {
  return new Promise((resolve) => {
    const id = ++runs, done = (r) => { clearTimeout(late); running.delete(id); resolve(r); };
    const late = setTimeout(() => done(null), ms);   // (it went on to another page, or isn't one with a preload)
    running.set(id, { wcId: guest.id, done });
    try { frame.send('tab-run', id, world, code); } catch { done(null); }
  });
}

function guestAction(wcId, action, args = {}) {
  const guest = webContents.fromId(wcId);
  if (!guest || guest.isDestroyed() || guest.getType() !== 'webview') throw new Error('no such tab');
  switch (action) {
    case 'unloadCheck': return unloadCheck(guest);
    case 'copyImageAt': guest.copyImageAt(args.x, args.y); return true;
    case 'inspect': guest.inspectElement(args.x, args.y); return true;
    case 'replaceMisspelling': guest.replaceMisspelling(String(args.word || '')); return true;
    case 'addToDictionary': guest.session.addWordToSpellCheckerDictionary(String(args.word || '')); return true;
    case 'setZoom': case 'zoomBy': {
      const paper = guest.mainFrame.frames.find((f) => f.url.startsWith(PDF_VIEWER));
      if (paper) return zoomPdf(paper, action === 'setZoom' ? 0 : Number(args.delta) || 0);
      setZoom(guest, action === 'setZoom' ? Number(args.level) || 0 : Math.max(-7.6, Math.min(9, guest.getZoomLevel() + Number(args.delta || 0))));
      return guest.getZoomLevel();
    }
    case 'getZoom': return guest.getZoomLevel();
    case 'typed': if (guest.__wbSetTyped) guest.__wbSetTyped(String(args.url || '')); return true;
    case 'savePage': return savePage(guest);
    case 'download': guest.downloadURL(String(args.url)); return true;
    case 'copyText': clipboard.writeText(String(args.text || '')); return true;
    case 'pip': return guest.executeJavaScript(PIP_JS, true);
    // The video playing in it into a small window of its own, as you go to another tab (ui/js/media.js): in the frame it's
    // in, as if you'd asked the page (which a page needs before it may).
    case 'pipAway': {
      const f = Array.isArray(args.frame) ? webFrameMain.fromId(Number(args.frame[0]), Number(args.frame[1])) : guest.mainFrame;
      let top = null;
      try { top = f && f.top; } catch { top = null; }
      if (!top || top !== guest.mainFrame) return 'gone';
      return f.executeJavaScript(`(${PIP_AWAY})(${!!args.asked})`, true).catch(() => 'error');
    }
    case 'navigationEntries': return Object.assign(navigationEntries(guest), { zoom: guest.getZoomLevel() });
    case 'goToIndex': if (ctx.googleAccounts) ctx.googleAccounts.noteHistory(guest); guest.navigationHistory.goToIndex(Number(args.index)); return true;
    case 'restoreHistory': {
      if (ctx.googleAccounts) ctx.googleAccounts.noteHistory(guest);
      const entries = (args.entries || []).filter((e) => e && typeof e.url === 'string' && !/^javascript:/i.test(e.url)).slice(-50);
      if (!entries.length) return false;
      const want = Number(args.index);
      const index = Math.max(0, Math.min(entries.length - 1, Number.isFinite(want) ? want : entries.length - 1));
      lists.delete(guest);
      return guest.navigationHistory.restore({ entries: entries.map((e) => ({ url: e.url, title: e.title || '' })), index }).then(() => true, () => false);
    }
    case 'captureThumb': return capture(guest).then((img) => (img.isEmpty() ? null : img.resize({ width: Math.min(360, img.getSize().width) }).toDataURL()));
    case 'pageLook': return pageLook(guest, args);
    case 'memory': return guest.getOSProcessId();
    case 'captureKeyboard': if (args.on) capturing.add(guest.id); else capturing.delete(guest.id); return true;
    case 'isAudible': return guest.isCurrentlyAudible();
    case 'openExternal': if (/^(mailto|tel|https?):/i.test(args.url || '')) shell.openExternal(args.url); return true;
    case 'speedInfo': return require('./speed').info(guest);
    case 'speedSet': return require('./speed').set(guest, args.rate, String(args.scope || ''), args.from);
    case 'screenshot': return screenshot(guest, args);
    case 'shotTake': return takeShot(guest, args);
    case 'shotKeep': return keepShot(guest, args);
    case 'readerSnapshot': return readerSnapshot(guest);
    case 'cite': return require('./cite').page(guest, runNow, guest.mainFrame.frames.find((f) => f.url.startsWith(PDF_VIEWER)), /^https?:/i.test(args.as) ? args.as : '');
    case 'zap': return require('./zap').call(guest, ownerOf(guest), args);
    case 'watch': return require('./watch').watcher().call(guest, ownerOf(guest), args);
    case 'watchFile': return require('./watch').watcher().file(guest, ownerOf(guest));
    default: throw new Error('unknown action ' + action);
  }
}

// (asked: by the player's button, which takes a video that's paused or silent too)
const PIP_AWAY = `async (asked) => {
  if (document.pictureInPictureElement) return 'already';
  const on = (v) => !v.paused && !v.ended && !v.muted && v.volume > 0, size = (v) => v.clientWidth * v.clientHeight;
  const v = [...document.querySelectorAll('video')].filter((v) => v.readyState > 0 && v.videoWidth && !v.disablePictureInPicture && !(v.srcObject instanceof MediaStream) && (asked || on(v))).sort((a, b) => on(b) - on(a) || size(b) - size(a))[0];
  if (!v) return 'no-video';
  // (it had the whole screen: the page is on its way back from that)
  if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
  return v.requestPictureInPicture().then(() => 'entered', (e) => 'error: ' + e.message);
}`;
const PIP_JS = `(() => {
  const vids = [...document.querySelectorAll('video')].filter(v => v.readyState > 0);
  const v = vids.sort((a, b) => (b.clientWidth * b.clientHeight) - (a.clientWidth * a.clientHeight) + (b.paused ? 0 : 1e9) - (a.paused ? 0 : 1e9))[0];
  if (!v) return 'no-video';
  if (document.pictureInPictureElement) { document.exitPictureInPicture(); return 'exited'; }
  return v.requestPictureInPicture().then(() => 'entered', (e) => 'error: ' + e.message);
})()`;

async function savePage(guest) {
  const { dialog } = require('electron');
  const win = BrowserWindow.fromWebContents(guest.hostWebContents);
  const title = (guest.getTitle() || 'page').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 120) || 'page';
  const r = await dialog.showSaveDialog(win, {
    defaultPath: require('node:path').join(ctx.downloads ? ctx.downloads.folder() : require('electron').app.getPath('downloads'), title + '.html'),
    filters: [{ name: 'Web page, complete', extensions: ['html'] }, { name: 'Web page, single file (MHTML)', extensions: ['mhtml'] }],
  });
  if (r.canceled || !r.filePath) return false;
  await guest.savePage(r.filePath, r.filePath.toLowerCase().endsWith('.mhtml') ? 'MHTML' : 'HTMLComplete');
  return true;
}

// ------------------------------------------------------------------ screenshots
function screenshotDir() {
  let base;
  try { base = app.getPath('pictures'); } catch { base = app.getPath('downloads'); }
  return path.join(base, 'Bifrost Screenshots');
}

// The whole page, however much of it is out of sight, as plain pixels. It's taken a screenful at a time, each from its own
// place on the page without going there (so a bar that stays at the top is at the top once): asked for more than a
// screenful at once, a page in a window like Bifrost's gives what's visible, again and again, all the way down.
const MOST = 80e6;   // pixels: some 320 MB while it's worked on
// First it's gone through once, top to bottom: pages leave out what you're not near yet (pictures that load as you scroll,
// parts that are only drawn or fade in then), and their picture had holes there. Then it's at its top, where what's fixed in
// place is as it is when you open the page. Answers whether it's a part of the page that scrolls, and not the page.
const WAKE = `(async () => {
  const H = innerHeight, own = document.scrollingElement || document.documentElement, tall = Math.min(own.scrollHeight, 32000), held = globalThis.__bifrostShot = { from: [scrollX, scrollY], parts: [] };
  const nap = (ms) => new Promise((r) => setTimeout(r, ms)), drawn = () => Promise.race([nap(150), new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))]);
  const go = (y) => scrollTo({ left: 0, top: y, behavior: 'instant' });
  for (const e of document.querySelectorAll('body *')) if (getComputedStyle(e).contentVisibility === 'auto') held.parts.push([e, e.style.getPropertyValue('content-visibility'), e.style.getPropertyPriority('content-visibility')]);
  for (const [e] of held.parts) e.style.setProperty('content-visibility', 'visible', 'important');
  for (const e of document.querySelectorAll('img[loading="lazy"], iframe[loading="lazy"]')) e.loading = 'eager';
  if (tall > H * 1.1) for (let y = H * 0.9, end = performance.now() + 4000; y < tall && performance.now() < end; y += H * 0.9) { go(y); await drawn(); }
  if (scrollX || scrollY) go(0);
  await Promise.race([nap(2500), Promise.all([...document.images].filter((i) => !i.complete).map((i) => i.decode().catch(() => {})))]);
  await Promise.race([nap(900), Promise.all(document.getAnimations().filter((a) => a.playState === 'running' && a.effect && Number.isFinite(a.effect.getComputedTiming().endTime)).map((a) => a.finished.catch(() => {})))]);
  await drawn();
  if (own.scrollHeight > H * 1.1) return { inner: false };
  for (let e = document.elementFromPoint(innerWidth / 2, H / 2); e && e !== own && e !== document.body; e = e.parentElement) if (e.scrollHeight > e.clientHeight * 1.2 && e.clientHeight > H * 0.5 && e.clientWidth > innerWidth * 0.4 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return { inner: true };
  return { inner: false };
})()`;
// …and as it was, after.
const BACK = `(() => {
  const h = globalThis.__bifrostShot;
  delete globalThis.__bifrostShot;
  if (!h) return;
  for (const [e, v, p] of h.parts) { if (v) e.style.setProperty('content-visibility', v, p); else { e.style.removeProperty('content-visibility'); if (!e.getAttribute('style')) e.removeAttribute('style'); } }
  scrollTo({ left: h.from[0], top: h.from[1], behavior: 'instant' });
})()`;
// (one at a time in a page: another ends the one you gave up)
const taking = new WeakMap();
function fullPageCapture(guest) {
  const was = taking.get(guest), me = { stop: false };
  me.done = (async () => { if (was) { was.stop = true; await was.done.catch(() => {}); } return wholePage(guest, me); })();
  taking.set(guest, me);
  return me.done;
}
async function wholePage(guest, me) {
  const dbg = guest.debugger;
  let attached = false;
  if (!dbg.isAttached()) { dbg.attach('1.3'); attached = true; }
  try {
    const woke = await Promise.race([Promise.resolve(guest.isLoadingMainFrame() ? runIn(guest, guest.mainFrame, 1013, WAKE, 9000) : guest.executeJavaScriptInIsolatedWorld(1013, [{ code: WAKE }])).catch(() => null), new Promise((r) => setTimeout(() => r(null), 9500))]);
    const m = await dbg.sendCommand('Page.getLayoutMetrics');
    // (in the window's pixels: the page's own, times its zoom)
    const zoom = guest.getZoomFactor() || 1, size = { width: m.cssContentSize.width * zoom, height: m.cssContentSize.height * zoom }, seen = { clientWidth: m.cssLayoutViewport.clientWidth * zoom, clientHeight: m.cssLayoutViewport.clientHeight * zoom };
    // (in steps of 20, a whole number of the screen's pixels at any size of them)
    const step = (n) => Math.max(20, Math.floor(n / 20) * 20), tw = step(seen.clientWidth), th = step(seen.clientHeight);
    const W = Math.max(1, Math.min(Math.round(size.width), 10000)), all = Math.max(1, Math.round(size.height));
    let H = all, k = 0, out = null, w = 0, h = 0;
    for (let y = 0; y < H; y += th) {
      for (let x = 0; x < W; x += tw) {
        if (me.stop) throw new Error('given up');
        const clip = { x, y, width: Math.min(tw, W - x), height: Math.min(th, H - y), scale: 1 };
        // (a page that's out of sight by now isn't drawn, and never answers)
        const r = await Promise.race([dbg.sendCommand('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, fromSurface: true, clip }), new Promise((_, no) => setTimeout(() => no(new Error('it took too long')), 8000))]);
        const img = nativeImage.createFromBuffer(Buffer.from(r.data, 'base64')), part = img.getSize(), px = img.toBitmap();
        if (!out) {
          k = part.width / clip.width;
          H = Math.min(all, Math.floor(16000 / Math.max(1, k)) * 2, Math.floor(MOST / (W * k * k)));
          w = Math.round(W * k); h = Math.round(H * k);
          out = Buffer.alloc(w * h * 4, 255);
        }
        const x0 = Math.round(x * k), y0 = Math.round(y * k), n = Math.min(part.width, w - x0) * 4;
        for (let i = 0; i < part.height && y0 + i < h; i++) px.copy(out, ((y0 + i) * w + x0) * 4, i * part.width * 4, i * part.width * 4 + n);
      }
    }
    return { data: out, width: w, height: h, short: H < all, part: !!(woke && woke.inner) };
  } finally {
    Promise.resolve(runNow(guest, 1013, BACK)).catch(() => {});
    if (attached) { try { dbg.detach(); } catch { /* already detached */ } }
  }
}

// What the page looks like right now, for "Match the page" and "Blur the page" (ui/js/ambient.js): the
// colors along its edges (the one most of each edge shares), the average color of its left part (what a
// blurred copy shows behind the sidebar), and with `thumb`, a small picture of it to blur.
// An edge that isn't mostly one color (a gradient, a picture: a header image that fades into a blue page)
// has no color the bars could take to be one surface with it. The one most of it shares was then a matter of
// chance, often from its middle, matching no part of it. Such an edge gives the color at the end where the
// bars meet the page (the top of a side, the left of the top), and says it's `mixed`: the page keeps its
// frame (ui/js/theme.js).
async function pageLook(guest, { thumb = false } = {}) {
  // "Match the page" needs only the page's edges: three thin strips of it are read back, not the whole page
  // (made small here, that was a moment of this process's time, longer the bigger the screen, every time the
  // page was scrolled). "Blur the page" needs all of it.
  if (!thumb) return pageEdges(guest);
  const img = await capture(guest);
  if (!img || img.isEmpty()) return null;
  const small = img.resize({ width: 120, quality: 'good' });
  const { width: w, height: h } = small.getSize();
  if (w < 8 || h < 8) return null;
  const rgb = pixels(small);
  const mean = (x0, x1, y0 = 0, y1 = h) => {
    const s = [0, 0, 0];
    let n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const c = rgb(x, y); s[0] += c[0]; s[1] += c[1]; s[2] += c[2]; n++; }
    return hexOf(s.map((v) => v / n));
  };
  // (in from the right: the page's scrollbar is there)
  const out = edgesOf({ left: [rgb, 0], right: [rgb, w - 4], top: [rgb, 0] }, w, h);
  out.ambient = { left: mean(0, Math.ceil(w * 0.3)), right: mean(Math.floor(w * 0.7), w), top: mean(0, w, 0, Math.ceil(h * 0.3)) };
  // The picture behind the bars ("Blur the page"): small enough (a pixel per 30-70 px of page) that rows
  // of text and icons along the page's edge average out to their colors. At the 120 px above, they showed
  // through the blur as grey smudges.
  const pic = 'data:image/jpeg;base64,' + img.resize({ width: 32, quality: 'best' }).toJPEG(88).toString('base64');
  return { edges: out, thumb: pic };
}

// The same edges from strips of the page as wide as two pixels of it made 120 pixels wide (its left edge, its
// right one in from the scrollbar, its top), each read back on its own.
async function pageEdges(guest) {
  let W = 0, H = 0;
  try { [W, H] = await guest.executeJavaScriptInIsolatedWorld(1014, [{ code: '[innerWidth, innerHeight]' }]); } catch { return null; }
  if (!(W >= 8 && H >= 8)) return null;
  const w = 120, h = Math.max(8, Math.round(H * w / W));
  const cell = W / w;   // (a pixel of the small page, in the page's own)
  const strip = async (x, y, width, height, sw, sh) => {
    const img = await capture(guest, { x: Math.round(x), y: Math.round(y), width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) });
    return img && !img.isEmpty() ? pixels(img.resize({ width: sw, height: sh, quality: 'good' })) : null;
  };
  const [L, R, T] = await Promise.all([strip(0, 0, cell * 2, H, 2, h), strip(cell * (w - 4), 0, cell * 2, H, 2, h), strip(0, 0, W, cell * 2, w, 2)]);
  if (!L || !R || !T) return null;
  return { edges: edgesOf({ left: [L, 0], right: [R, 0], top: [T, 0] }, w, h), thumb: null };
}

// A small image's pixels: (x, y) → [r, g, b] (at its edge for a point past it).
function pixels(img) {
  const { width: w, height: h } = img.getSize();
  const px = img.toBitmap();   // BGRA
  return (x, y) => { const i = (Math.min(h - 1, y) * w + Math.min(w - 1, x)) * 4; return [px[i + 2], px[i + 1], px[i]]; };
}
const hexOf = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
// The color most of these pixels share (to within a little), averaged over those pixels.
function dominant(pts) {
  const groups = new Map();
  for (const c of pts) {
    const k = (c[0] >> 4) * 256 + (c[1] >> 4) * 16 + (c[2] >> 4);
    const g = groups.get(k) || { n: 0, s: [0, 0, 0] };
    g.n++; g.s[0] += c[0]; g.s[1] += c[1]; g.s[2] += c[2];
    groups.set(k, g);
  }
  const best = [...groups.values()].sort((a, b) => b.n - a.n)[0];
  return best.s.map((v) => v / best.n);
}
// An edge's color: the one most of it shares, when most of it does (within a little: antialiasing, a texture);
// otherwise the one most of its first part shares (its end where the bars meet the page).
const near = (a, b) => Math.abs(a[0] - b[0]) <= 22 && Math.abs(a[1] - b[1]) <= 22 && Math.abs(a[2] - b[2]) <= 22;
function edgeOf(pts, firstPart) {
  const d = dominant(pts);
  if (pts.filter((c) => near(c, d)).length >= pts.length * 0.6) return { color: hexOf(d), mixed: false };
  return { color: hexOf(dominant(firstPart)), mixed: true };
}
// The three edges of a page made w×h pixels: each [pixels, the first of its two columns (rows, for the top)].
function edgesOf({ left, right, top }, w, h) {
  const FIRST = 0.2;
  const column = ([get, x], part = 1) => Array.from({ length: Math.max(1, Math.round((h - 2) * part)) }, (_, i) => get(x, i + 1)).concat(Array.from({ length: Math.max(1, Math.round((h - 2) * part)) }, (_, i) => get(x + 1, i + 1)));
  const row = ([get, y], part = 1) => Array.from({ length: Math.max(1, Math.round((w - 2) * part)) }, (_, i) => get(i + 1, y)).concat(Array.from({ length: Math.max(1, Math.round((w - 2) * part)) }, (_, i) => get(i + 1, y + 1)));
  const l = edgeOf(column(left), column(left, FIRST));
  const r = edgeOf(column(right), column(right, FIRST));
  const t = edgeOf(row(top), row(top, FIRST));
  return { left: l.color, right: r.color, top: t.color, mixed: { left: l.mixed, right: r.mixed, top: t.mixed } };
}

// A picture of the page, for the window to pick a part of and draw on (ui/js/shot.js): what's on the screen as plain pixels, or
// the whole page.
// bg: the color behind the page where it has none of its own (its window's: white, for a web page), which its picture leaves
// out: seen through, on most pages.
function onto(data, bg) {
  const [r, g, b] = Array.isArray(bg) && bg.length === 3 ? bg.map((v) => Math.max(0, Math.min(255, Number(v) || 0))) : [255, 255, 255];
  for (let i = 3; i < data.length; i += 4) {
    const a = data[i];
    if (a === 255) continue;
    const k = 255 - a;
    data[i - 3] = Math.min(255, data[i - 3] + (b * k + 127) / 255); data[i - 2] = Math.min(255, data[i - 2] + (g * k + 127) / 255); data[i - 1] = Math.min(255, data[i - 1] + (r * k + 127) / 255); data[i] = 255;
  }
  return data;
}
async function takeShot(guest, { full = false, bg = null } = {}) {
  if (full) {
    // (a PDF's viewer shows a screenful of it: there's no whole page to take)
    const r = guest.mainFrame.frames.some((f) => f.url.startsWith(PDF_VIEWER)) ? null : await fullPageCapture(guest).catch((e) => { console.warn('[screenshot] the whole page:', e.message); return null; });
    if (r && r.data) { onto(r.data, bg); return r; }
    const seen = await takeShot(guest, { bg });
    return Object.assign(seen, { part: true });   // (only what's visible)
  }
  const img = await capture(guest);
  if (!img || img.isEmpty()) throw new Error('there was nothing to capture');
  const { width, height } = img.getSize(), data = img.toBitmap();
  return data.length === width * height * 4 ? { data: onto(data, bg), width, height } : { png: img.toPNG() };
}
// The picture, copied and/or kept in Pictures/Bifrost Screenshots. png: what the window made of it.
async function keepShot(guest, { png, copy = true, save = true } = {}) {
  const bytes = Buffer.from(png instanceof ArrayBuffer ? new Uint8Array(png) : png || []);
  if (bytes.length < 60 || bytes.readUInt32BE(0) !== 0x89504e47) throw new Error('there was no picture');
  let copied = false, file = null;
  // (this Electron's clipboard takes items, as the web's does: the picture as a PNG. It refuses write({ image })
  // as it was written before, and the screenshot was saved but never copied)
  if (copy) {
    try {
      const { ClipboardItem } = require('electron');
      await clipboard.write([new ClipboardItem({ 'image/png': new Blob([bytes], { type: 'image/png' }) })]);
      copied = true;
    } catch (e) { console.warn('[screenshot] not copied:', e.message); }
  }
  if (save || !copied) {
    try { file = await saveShot(guest, bytes); } catch (e) {
      // (no room for it, or a folder that can't be written to: the copy is still good)
      if (!copied) throw e;
      console.warn('[screenshot] not saved:', e.message);
      return { file: null, copied, failed: true };
    }
  }
  return { file, copied };
}
async function saveShot(guest, bytes) {
  const dir = screenshotDir();
  fs.mkdirSync(dir, { recursive: true });
  let host = 'page';
  try { host = new URL(guest.getURL()).hostname.replace(/^www\./, '') || 'page'; } catch { /* keep */ }
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}.${pad(d.getMinutes())}.${pad(d.getSeconds())}`;
  const name = `${host.replace(/[^\w.-]+/g, '_')} ${stamp}`;
  let file = path.join(dir, name + '.png');
  for (let i = 2; fs.existsSync(file); i++) file = path.join(dir, `${name} (${i}).png`);   // (two in a second)
  await fs.promises.writeFile(file, bytes);
  return file;
}
// All at once, with nothing asked (a macro's step).
async function screenshot(guest, { full = false, bg = null } = {}) {
  const r = await takeShot(guest, { full, bg });
  return keepShot(guest, { png: r.png || nativeImage.createFromBitmap(r.data, { width: r.width, height: r.height }).toPNG() });
}

// ------------------------------------------------------------------ reader view
// The page's HTML is read in an isolated world (page scripts can't fake it) and handed to the reader page.
const readerStore = new Map(); // token -> { html, url, title, says (of itself, for Cite page), t }

async function readerSnapshot(guest) {
  const url = guest.getURL();
  if (!/^https?:/i.test(url)) throw new Error('not a web page');
  const res = await guest.executeJavaScriptInIsolatedWorld(1001, [{ code: 'document.documentElement ? document.documentElement.outerHTML : ""' }], true);
  const says = await runNow(guest, 1013, `(${require('../shared/cite').gather})()`).catch(() => null);
  const token = crypto.randomUUID();
  for (const [k, v] of readerStore) if (Date.now() - v.t > 30 * 60e3) readerStore.delete(k);
  readerStore.set(token, { html: String(res || '').slice(0, 8e6), url, title: guest.getTitle(), says, t: Date.now() });
  return token;
}

async function readerData(token, url) {
  const d = token && readerStore.get(token);
  if (d) return { html: d.html, url: d.url, title: d.title, says: d.says };
  // (what it can't show, said to the page in words: a thrown error was printed as one in the main process too)
  if (!/^https?:/i.test(url)) return { error: 'There’s no page to show here. Reader view opens from an article: press ' + (MAC ? '⌥⌘R' : 'F9') + ' on one, or use the reader button in the address bar.' };
  let r;
  try { r = await ctx.mainSession.fetch(url, { headers: { accept: 'text/html,application/xhtml+xml' } }); } catch (e) { return { error: 'The page couldn’t be loaded (' + String(e && e.message || e).replace(/^net::/, '') + ').' }; }
  if (!r.ok) return { error: 'The page answered with an error (HTTP ' + r.status + ').' };
  return { html: (await r.text()).slice(0, 8e6), url: r.url || url, title: '' };
}

// The browser shortcut (a reserved one: new tab, close tab, switch tab…) a key press is, if any, for
// other things that take the keyboard (extension popups); with what the window needs to run it.
function browserShortcut(input) {
  if (!input || input.type !== 'keyDown') return null;
  const id = findCommand(compiledReserved, input);
  return id ? { id, args: keyInfo(input) } : null;
}

module.exports = { init, escWasInPage, setup, runNow, runIn, tellLess, setupPanel, setupPopup, watchVisibility, showSiteInTitle, guestAction, runExtensionMenuItem, ownerOf, applyZoom, setZoom, RESERVED, tabConfig, screenshotDir, readerData, pushSiteCss, browserShortcut };
