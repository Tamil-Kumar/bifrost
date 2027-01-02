// Bifrost browser UI — the auto-hiding top bar and sidebar.
//
// They follow the mouse pointer. Where the main process can see it (Windows, X11), it reports where it is
// ('pointer', see main/edges.js) in this window's coordinates, because pointer events can't be trusted at the
// window edge (Windows resizes and drags there, and over a page the UI hears nothing). On Wayland nothing says
// where the pointer is once it's out of the window, nor where the window is (S.edges === 'events'): there the
// window follows its own pointer events, with thin strips along its edges over the page (#top-hot, #edge-hot),
// and each page says where the pointer left it and when it's back ('wb-pointer-edge', preload/tab.js).
//
// A bar slides in when the pointer reaches its edge (and stays there for appearance.flyout.showDelay), stays
// while the pointer is over it or a little past it, while a menu from it is open or while you type in it, and
// slides away hideDelay after that. On Linux, the pointer leaving the window by a bar's edge brings that bar out
// and keeps it out until the pointer is back in the window (or another window is used): on a tiling desktop the
// window's edge isn't the screen's — a gap or a panel lies past it, and the pointer went on past the edge.
import { S, on, setting } from './state.js';

const wb = window.wb;
const root = document.documentElement;
const SLACK = 18;     // px past a shown bar's edge that still count as "on it"

const cfg = () => Object.assign({ showDelay: 0, hideDelay: 300, edge: 6 }, setting('appearance.flyout') || {});
const menuOpen = () => !!document.querySelector('.menu-layer, .popover-layer:not(.passive), .launcher-layer, .dialog-layer');

function makeBar(name, el, side, zone, span, changed) {
  const cls = name + '-peek';
  const enabled = () => root.classList.contains(name + '-autohide');
  const shown = () => root.classList.contains(cls);
  let showT = null, hideT = null, pinned = false;   // pinned: shown by the keyboard (focus), not the pointer
  let held = false;                                  // held: out since the pointer left the window by its edge
  const show = (now) => {
    clearTimeout(hideT); hideT = null;
    if (shown() || showT) return;
    const d = now ? 0 : Math.max(0, Number(cfg().showDelay) || 0);
    const go = () => { showT = null; root.classList.add(cls); changed(); };
    if (d) showT = setTimeout(go, d); else go();
  };
  const hideNow = () => { root.classList.remove(cls); if (enabled()) changed(); };
  const hide = () => {
    clearTimeout(showT); showT = null;
    if (!shown() || hideT) return;
    hideT = setTimeout(function check() {
      hideT = null;
      if (held || pinned || el.contains(document.activeElement) || menuOpen()) { if (!held) hideT = setTimeout(check, 200); return; }
      hideNow();
    }, Math.max(0, Number(cfg().hideDelay) || 0));
  };
  return {
    name, el, enabled, shown, show, hide,
    held: () => held,
    // The pointer moved (in this window's coordinates; inside: in the window): is it where this bar should be?
    pointer(p) {
      if (!enabled()) return;
      if (!p.inside) { if (!held && !pinned) hide(); return; }
      held = false;
      if (zone(p, shown())) show(); else if (!pinned) hide();
    },
    // The pointer left the window (or the page, at the window's edge) by an edge, at p: out comes the bar whose
    // edge it is, and it stays out while the pointer is away.
    left(edge, p) {
      if (!enabled() || edge !== side() || !span(p)) return;
      held = true;
      show(true);
    },
    // The pointer is somewhere in the window that isn't this bar (over a page): no reason to stay.
    elsewhere() { if (!enabled()) return; held = false; if (!pinned) hide(); },
    // The window isn't the one in use any more: a bar held out for the pointer goes.
    release() { if (!held) return; held = false; if (enabled() && !pinned) hide(); },
    focusIn() { if (!enabled()) return; pinned = true; show(true); },
    focusOut() { pinned = false; if (enabled()) hide(); },
    reset() { clearTimeout(showT); clearTimeout(hideT); showT = hideT = null; pinned = false; held = false; root.classList.remove(cls); },
  };
}

export function init() {
  const sidebar = document.getElementById('sidebar');
  const topbar = document.getElementById('topbar');
  const content = document.getElementById('content');
  const edge = () => Math.max(2, Math.min(40, Number(cfg().edge) || 6));
  const events = S.edges === 'events';
  const linux = S.platform === 'linux';
  root.classList.toggle('edge-events', events);

  // (across the page's part of the window, not over the sidebar: the top bar's own span)
  const overContent = (p) => { const c = content.getBoundingClientRect(); return p.x >= c.left - 2 && p.x <= c.right + 2; };
  const top = makeBar('topbar', topbar, () => 'top', (p, isShown) => {
    if (!overContent(p)) return false;
    if (!isShown) return p.y <= edge();
    return p.y <= topbar.getBoundingClientRect().bottom + SLACK;
  }, overContent, () => buttons('topbar'));
  const side = makeBar('sidebar', sidebar, () => (root.dataset.side === 'right' ? 'right' : 'left'), (p, isShown) => {
    const right = root.dataset.side === 'right';
    if (!isShown) return right ? p.x >= p.w - edge() : p.x <= edge();
    const r = sidebar.getBoundingClientRect();
    return right ? p.x >= r.left - SLACK : p.x <= r.right + SLACK;
  }, () => root.dataset.layout !== 'horizontal', () => buttons('sidebar'));
  const bars = [top, side];
  const any = () => bars.some((b) => b.enabled());
  // The window's own buttons go with the bar they're over: Windows' with the top bar; a Mac's, over the window's top left
  // corner, with the top bar or the sidebar, whichever has it.
  function buttons(bar) {
    if (S.platform === 'win32') { if (bar === 'topbar') wb.send('window:caption-hidden', top.enabled() && !top.shown()); return; }
    if (S.platform !== 'darwin') return;
    const inSidebar = root.dataset.layout !== 'horizontal' && root.dataset.side !== 'right' && !root.classList.contains('sidebar-collapsed') && (!side.enabled() || side.shown());
    wb.send('window:caption-hidden', top.enabled() && !top.shown() && !inSidebar);
  }

  // Which edge of a box (the window, or a page in it) the pointer crossed going out from (x, y) that way (dx, dy):
  // the nearest, counting its last step a few times over toward the edges it was going to.
  const crossed = (x, y, dx, dy, box) => {
    const ahead = 3;
    const d = {
      top: (y - box.top) + Math.min(0, dy) * ahead,
      left: (x - box.left) + Math.min(0, dx) * ahead,
      right: (box.right - x) - Math.max(0, dx) * ahead,
      bottom: (box.bottom - y) - Math.max(0, dy) * ahead,
    };
    return Object.keys(d).sort((a, b) => d[a] - d[b])[0];
  };
  const windowBox = () => ({ top: 0, left: 0, right: innerWidth, bottom: innerHeight });

  // ------------------------------------------------------------ from the main process (Windows, X11)
  let wasInside = false, lastIn = null;
  wb.on('pointer', (p) => {
    if (events) return;
    // (Linux: out of the window by a bar's edge, the bar comes out and stays; so does a Mac's top bar, right under the
    // menu bar. Windows keeps its own ways)
    if ((linux || p.menuBar) && !p.inside && wasInside && lastIn && any()) {
      const at = { x: Math.max(0, Math.min(p.w, p.x)), y: Math.max(0, Math.min(p.h, p.y)), w: p.w, h: p.h };
      const edgeOut = p.y < 0 ? 'top' : p.x < 0 ? 'left' : p.x > p.w ? 'right' : p.y > p.h ? 'bottom' : crossed(lastIn.x, lastIn.y, p.x - lastIn.x, p.y - lastIn.y, { top: 0, left: 0, right: p.w, bottom: p.h });
      if (edgeOut) for (const b of bars) b.left(edgeOut, at);
    }
    wasInside = p.inside;
    if (p.inside) lastIn = { x: p.x, y: p.y };
    for (const b of bars) b.pointer(p);
  });

  // ------------------------------------------------------------ from this window's own events (Wayland)
  if (events) {
    let last = null, step = { dx: 0, dy: 0 }, overPage = false;
    // (over a page this window hears only the pointer arriving on its <webview>, once: the page says the rest —
    // where it goes out too, which way it was going — and a bar shown a moment before shouldn't take that one
    // event for the pointer staying near it)
    const onPage = (el) => !!el && el.localName === 'webview';
    const toPage = () => { last = null; step = { dx: 0, dy: 0 }; overPage = true; for (const b of bars) b.elsewhere(); };
    document.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || !any()) return;
      if (onPage(e.target)) { if (!overPage) toPage(); return; }
      overPage = false;
      if (last) step = { dx: e.clientX - last.x, dy: e.clientY - last.y };
      last = { x: e.clientX, y: e.clientY };
      const p = { x: e.clientX, y: e.clientY, inside: true, w: innerWidth, h: innerHeight };
      for (const b of bars) b.pointer(p);
    }, { capture: true, passive: true });
    document.addEventListener('pointerout', (e) => {
      if (e.pointerType !== 'mouse' || !any()) return;
      const to = e.relatedTarget;
      // Onto a page: nothing here to keep a bar for (its page says from here on, below).
      if (to) { if (onPage(to)) toPage(); return; }
      // Out of the window: from a page, the page says where; from here, this window knows.
      if (overPage) return;
      const p = { x: e.clientX, y: e.clientY, inside: false, w: innerWidth, h: innerHeight };
      const edgeOut = crossed(p.x, p.y, step.dx, step.dy, windowBox());
      for (const b of bars) { b.left(edgeOut, p); b.pointer(p); }
      last = null;
    }, { capture: true, passive: true });
  }

  // ------------------------------------------------------------ what a page says (both ways)
  // A page says where the pointer left it (as parts of its width and height) and when it's back. Left by the
  // page's edge where that edge is the window's (a hidden bar's place, or past it out of the window): the bar
  // comes out. Back on a page: the bars can go.
  const fromPage = (wv, info) => {
    if (!info || !wv || !any()) return;
    if (!info.left) { for (const b of bars) b.elsewhere(); return; }
    let r;
    try { r = wv.getBoundingClientRect(); } catch { return; }
    if (!r.width || !r.height) return;
    const p = { x: r.left + Number(info.fx || 0) * r.width, y: r.top + Number(info.fy || 0) * r.height, w: innerWidth, h: innerHeight };
    const pageEdge = crossed(p.x, p.y, Number(info.dx) || 0, Number(info.dy) || 0, r);
    // (only the window's own edges: the page's top is the window's with the top bar hidden — the frame's gap
    // between — its left the window's with the sidebar hidden; a page beside another in a split view isn't)
    const lim = Math.max(edge(), parseFloat(getComputedStyle(root).getPropertyValue('--gap')) || 8) + 2;
    const atWindow = { top: r.top <= lim, left: r.left <= lim, right: r.right >= innerWidth - lim, bottom: false };
    if (!atWindow[pageEdge]) return;
    // (near enough to that edge to have gone over it: a quick flick's last step can be far from it)
    const away = pageEdge === 'top' ? p.y - r.top : pageEdge === 'left' ? p.x - r.left : r.right - p.x;
    const going = pageEdge === 'top' ? -(Number(info.dy) || 0) : pageEdge === 'left' ? -(Number(info.dx) || 0) : (Number(info.dx) || 0);
    if (away > 24 + Math.max(0, going) * 4) return;
    for (const b of bars) b.left(pageEdge, p);
  };
  on('guest-message', (tab, channel, args) => { if (channel === 'wb-pointer-edge') fromPage(tab && tab.wv, args && args[0]); });
  on('pointer-edge', (el, info) => fromPage(el, info));
  // Another window in use (the pointer went on into it, on a desktop where focus follows it): bars held out go.
  wb.on('window-focus', (f) => { if (!f) for (const b of bars) b.release(); });

  for (const b of bars) {
    b.el.addEventListener('focusin', () => b.focusIn());
    b.el.addEventListener('focusout', () => setTimeout(() => { if (!b.el.contains(document.activeElement)) b.focusOut(); }, 0));
  }
  // Switching tabs from the sidebar: let it slide away once the pointer leaves.
  on('active', () => { for (const b of bars) if (b.shown() && !b.held()) b.hide(); });

  // Tell the main process whether to follow the pointer, and keep the window's own buttons in step.
  let lastAny = null;
  const sync = () => {
    const want = any() && !events;
    if (want !== lastAny) { lastAny = want; wb.send('window:edges', want); }
    for (const b of bars) if (!b.enabled()) b.reset();
    buttons('topbar');
  };
  on('settings', sync);
  sync();
}

// For tests: what the bars think.
export const _state = () => ({ top: root.classList.contains('topbar-peek'), side: root.classList.contains('sidebar-peek'), events: root.classList.contains('edge-events') });
