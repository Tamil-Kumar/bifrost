'use strict';
// Where the mouse pointer is, for the auto-hiding top bar and sidebar.
//
// Pointer events in the page can't do this everywhere: at the window's top edge Windows does its own hit-testing
// (resizing, the title bar), drag regions swallow mouse events, and over a web page the browser UI hears
// nothing at all. So while a window has an auto-hiding bar, this polls the real pointer position and
// sends it to that window's UI (in its own coordinates), which decides when to slide bars in and out.
//
// Except on Wayland, which tells a window nothing of where the pointer is once it's outside the window, nor where
// the window is on the screen (screen.getCursorScreenPoint() can't be trusted there): there the window follows
// its own pointer events instead, with strips along its edges over the page, and each page says where the pointer
// left it (ui/js/flyouts.js, preload/tab.js). mode() says which. BIFROST_EDGES=events|poll picks one (tests).
const { app, screen } = require('electron');

const POLL_MS = 33;
const watching = new Map();   // ctl -> { timer, last }

// Whether Bifrost's windows are Wayland windows (not X11, even through XWayland). Chromium picks Wayland when
// the session has one, unless told x11 (main/index.js does, with "Run natively on Wayland" off).
function onWayland() {
  if (process.platform !== 'linux') return false;
  const forced = String(app.commandLine.getSwitchValue('ozone-platform') || '').toLowerCase();
  if (forced) return forced === 'wayland';
  const hint = String(app.commandLine.getSwitchValue('ozone-platform-hint') || process.env.ELECTRON_OZONE_PLATFORM_HINT || 'auto').toLowerCase();
  if (hint === 'x11') return false;
  return !!process.env.WAYLAND_DISPLAY || String(process.env.XDG_SESSION_TYPE || '').toLowerCase() === 'wayland';
}

let modeNow = null;
function mode() {
  if (!modeNow) {
    const env = String(process.env.BIFROST_EDGES || '').toLowerCase();
    modeNow = env === 'events' || env === 'poll' ? env : onWayland() ? 'events' : 'poll';
  }
  return modeNow;
}

function tick(ctl) {
  const w = watching.get(ctl);
  const win = ctl.win;
  if (!w || !win || win.isDestroyed()) { stop(ctl); return; }
  if (!win.isVisible() || win.isMinimized()) return;
  let p, cb;
  try { p = screen.getCursorScreenPoint(); cb = win.getContentBounds(); } catch { return; }
  const x = p.x - cb.x;
  let y = p.y - cb.y;
  // (a Mac's menu bar is right over a window at the top of the screen: a pointer thrown up there is at the window's top)
  if (process.platform === 'darwin' && y < 0) {
    const d = screen.getDisplayMatching(cb);
    if (p.y >= d.bounds.y && cb.y - d.workArea.y <= 2) y = 0;
  }
  // A few pixels outside count as inside: the resize border around the window, and a maximized window's
  // top edge, which can sit just above the screen.
  const inside = x >= -8 && y >= -8 && x <= cb.width + 8 && y <= cb.height + 8;
  const key = inside ? Math.round(x) + ',' + Math.round(y) : 'out';
  if (key === w.last) return;
  w.last = key;
  ctl.send('pointer', { x, y, inside, w: cb.width, h: cb.height, focused: win.isFocused() });
}

function start(ctl) {
  if (watching.has(ctl)) return;
  const w = { last: '', timer: null };
  watching.set(ctl, w);
  w.timer = setInterval(() => tick(ctl), POLL_MS);
}

function stop(ctl) {
  const w = watching.get(ctl);
  if (!w) return;
  clearInterval(w.timer);
  watching.delete(ctl);
}

// The UI says whether it has an auto-hiding bar (and follows its own pointer events instead, in events mode).
function set(ctl, on) { if (on && mode() === 'poll') start(ctl); else stop(ctl); }

module.exports = { set, stop, mode, onWayland };
