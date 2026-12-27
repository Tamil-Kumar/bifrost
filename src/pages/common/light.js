// Bifrost — the light (Look & feel → Glow) and how it moves, for the window and Bifrost's own pages. One light, in
// the theme's colors, marks where you are: the tab in front, the page you work in beside another, what you just
// opened, the row or the option you're on. It goes there from where you were (glide), circles what you've opened
// for as long as it's open and in use (ring, rests), and is still otherwise. The looks are in base.css ("light")
// and ui/browser.css.
import { h, anim, dur } from './util.js';

// Three lights in the theme's colors, for the edge of something you opened (the launcher, a dialog, Ctrl+Tab's
// list): a layer turning under a ring-shaped mask, over the same, blurred, for their glow.
export function ring(cls = '') {
  const band = () => h('div.ring-band', null, h('i'));
  return h('div.ring' + (cls ? '.' + cls : ''), { 'aria-hidden': 'true' }, h('div.ring-glow', null, band()), band());
}

// They circle while it's in use: left open and not used for a while, they rest (class "resting"), so it doesn't keep
// the graphics card drawing; anything you do in it sets them going again. Returns what stops the watching.
export const REST_MS = 15000;
export function rests(layer, target = layer) {
  let t = 0;
  const wake = () => { layer.classList.remove('resting'); clearTimeout(t); t = setTimeout(() => layer.classList.add('resting'), REST_MS); };
  for (const type of ['keydown', 'pointermove', 'wheel']) target.addEventListener(type, wake, { capture: true, passive: true });
  wake();
  return () => { clearTimeout(t); for (const type of ['keydown', 'pointermove', 'wheel']) target.removeEventListener(type, wake, { capture: true }); };
}

// The page's root says what the styles go by: "glow" while Glow is on, "glow-moves" while its lights may circle.
// (moves: animations are on; plain: the performance profile without effects)
export function glowClasses(root, glow, { moves = true, plain = false } = {}) {
  const on = glow !== 'off' && !plain;
  root.classList.toggle('glow', on);
  root.classList.toggle('glow-moves', on && glow !== 'still' && moves);
}

// The mark on what you're on (a row's highlight, a tab's bar, the option that's chosen) goes to its new place from
// where it was, rather than going out there and coming on here. to: what has it now. from: what had it, or where
// that was (a DOMRect). pseudo: the pseudo-element that draws it (its transform-origin: the top left, or, with
// `streak`, the middle: a thin bar, drawn longer on the way).
export function glide(to, from, { pseudo = undefined, area = 'tabSwitch', duration = 150, streak = null } = {}) {
  if (!to || !from || to === from || !anim(area)) return null;
  const a = from.getBoundingClientRect ? from.getBoundingClientRect() : from, b = to.getBoundingClientRect();
  if (!a.width || !a.height || !b.width || !b.height) return null;
  let frames;
  if (streak) {
    const y = streak === 'y';
    const dx = a.left + a.width / 2 - (b.left + b.width / 2), dy = a.top + a.height / 2 - (b.top + b.height / 2);
    const way = Math.abs(y ? dy : dx);
    if (way < 1) return null;
    const k = 1 + Math.min(4, way / ((y ? b.height : b.width) * 1.4));
    const at = (f, s) => `translate(${(y ? (Math.abs(dx) > b.width ? dx * f : 0) : dx * f).toFixed(1)}px, ${(y ? dy * f : (Math.abs(dy) > b.height ? dy * f : 0)).toFixed(1)}px) scale${y ? 'Y' : 'X'}(${s.toFixed(3)})`;
    frames = [{ transform: at(1, 1) }, { transform: at(0.42, k), offset: 0.38 }, { transform: at(0, 1) }];
  } else {
    if (Math.abs(a.left - b.left) < 1 && Math.abs(a.top - b.top) < 1 && Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1) return null;
    frames = [{ transform: `translate(${(a.left - b.left).toFixed(1)}px, ${(a.top - b.top).toFixed(1)}px) scale(${(a.width / b.width).toFixed(4)}, ${(a.height / b.height).toFixed(4)})` }, { transform: 'none' }];
  }
  try { return to.animate(frames, { duration: dur(duration), easing: 'cubic-bezier(.2, .8, .2, 1)', pseudoElement: pseudo }); } catch { return null; }
}

// Something opening unrolls from where it was opened: the edge it grows from ('top', 'bottom', 'left' or 'right';
// 'middle', like a shutter). What unrolls is its panel (background, edge, shadow and glow), on a copy of it underneath,
// and what's in it comes on over that (all of it together, or, with content: false, as the cascade below has it). It's in
// place, and there for the pointer, from the start: what's clipped away isn't, and a quick click on an item would go
// through to what's behind, and close the menu.
const PAST = '-90px';   // (its shadow and glow aren't cut off past the other edges)
const PANEL = ['background', 'border', 'borderRadius', 'boxShadow', 'backdropFilter'];
const unrolling = new WeakMap();   // element -> { fit, end }
export function unroll(el, from = 'top', { duration = 190, area = 'menus', shift = 6, content = true } = {}) {
  if (!anim(area)) return;
  settled(el);
  const cut = { top: `inset(${PAST} ${PAST} 88% ${PAST})`, bottom: `inset(88% ${PAST} ${PAST} ${PAST})`, left: `inset(${PAST} 88% ${PAST} ${PAST})`, right: `inset(${PAST} ${PAST} ${PAST} 88%)`, middle: `inset(44% ${PAST} 44% ${PAST})` }[from];
  const off = { top: `translateY(${-shift}px)`, bottom: `translateY(${shift}px)`, left: `translateX(${-shift}px)`, right: `translateX(${shift}px)`, middle: 'scale(.985)' }[from];
  const panel = h('div.unroll-panel', { 'aria-hidden': 'true' }), look = getComputedStyle(el);
  for (const k of PANEL) panel.style[k] = look[k];
  const fit = () => { const r = el.getBoundingClientRect(); Object.assign(panel.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); return r; };
  const box = fit();
  el.before(panel);
  el.classList.add('unrolling');
  // (what's in it can still come in, and make it bigger)
  const size = new ResizeObserver(fit);
  size.observe(el);
  const end = () => { if ((unrolling.get(el) || {}).end !== end) return; unrolling.delete(el); size.disconnect(); panel.remove(); el.classList.remove('unrolling'); };
  unrolling.set(el, { fit, end });
  try {
    panel.animate([{ opacity: 0, clipPath: cut, transform: off }, { opacity: 1, offset: 0.4 }, { opacity: 1, clipPath: `inset(${PAST} ${PAST} ${PAST} ${PAST})`, transform: 'none' }],
      { duration: dur(duration), easing: 'cubic-bezier(.16, 1, .3, 1)' }).finished.then(end, end);
    if (!content) return;
    // (from when the edge is past the end of it: the further it has to go, the later)
    const far = /left|right/.test(from) ? box.width : box.height / (from === 'middle' ? 2 : 1), at = Math.min(0.33, 0.1 + far / 3400);
    el.animate([{ opacity: 0 }, { opacity: 0, offset: at }, { opacity: 1, offset: at + 0.36 }, { opacity: 1 }], { duration: dur(duration) });
  } catch { end(); }
}
// It's closing, or gone somewhere else, before it was all there: its panel is its own again, or goes along.
export function settled(el) { const u = unrolling.get(el); if (u) u.end(); }
export function moved(el) { const u = unrolling.get(el); if (u) u.fit(); }

// What's in it comes on one after another, behind the edge that unrolls, all within a moment however many there are: it
// can be used from the first. (Only faded in: sliding each a few pixels too had the menu's first frame take a third longer.)
export function cascade(els, { area = 'menus', duration = 120, over = 90, delay = 20 } = {}) {
  if (!anim(area)) return;
  const list = [...els].slice(0, 64);   // (more than there's room for on a screen)
  const step = list.length > 1 ? Math.min(14, over / list.length) : 0, time = dur(duration);
  // (to what each is by itself: one that can't be used is fainter)
  list.forEach((el, i) => { try { el.animate([{ opacity: 0 }, {}], { duration: time, delay: dur(delay + i * step), easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'backwards' }); } catch { /* as it is */ } });
}

// Something you did is done (a page is bookmarked, a download has finished): its button flashes once.
export function spark(el, { area = 'buttons', color = 'var(--accent)' } = {}) {
  if (!el || !el.isConnected || !anim(area)) return;
  const flash = h('span.spark', { 'aria-hidden': 'true', style: { '--spark': color } });
  el.append(flash);
  try {
    flash.animate([{ opacity: 1, transform: 'scale(.5)' }, { opacity: 0, transform: 'scale(1.3)' }], { duration: dur(560), easing: 'cubic-bezier(.16, 1, .3, 1)' }).finished.catch(() => {}).then(() => flash.remove());
    const ic = el.querySelector('svg.i');
    if (ic) ic.animate([{ transform: 'scale(.6)' }, { transform: 'scale(1.22)', offset: 0.42 }, { transform: 'none' }], { duration: dur(400), easing: 'cubic-bezier(.2, .8, .2, 1)' });
  } catch { flash.remove(); }
}
