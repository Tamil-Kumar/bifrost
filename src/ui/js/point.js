// Bifrost browser UI — pointing at a part of a page (Zap: zap.js; watching one: watch.js). A pane over the page takes the
// pointer and the keys, so the page hears nothing of it, and the light is on what a click would take, as the page says
// (the page's own part: preload/zap.js, preload/watch.js).
import { S, on, visibleTabs, peekTab } from './state.js';
import { h, anim } from './util.js';
import { lap } from '/_/common/light.js';
import * as V from './views.js';

let cur = null;   // what's going on, while you're pointing

export const kbd = (k) => h('kbd', null, k);
export const pointing = () => cur;

// Starts, or, for the same thing on the same tab again, ends. o: name (what it's for, one at a time), label (for screen
// readers), says (what to do), extra (more to have on the bar, before Done), done (its button's words), ask(what, a, b) (of
// the page), keys(e) (keys of its own: true when it took it), drawn(state), take(state) (you clicked), ended().
export async function point(tab, { fx, fy, ...o }) {
  if (cur) { const same = cur.tab === tab && cur.o.name === o.name; end(); if (same) return null; }
  if (!await o.ask('start').catch(() => null)) return false;
  const main = h('div.zap-box.main.off'), says = h('b', null, o.says);
  const done = h('button.btn.small', { type: 'button', onclick: () => end() }, o.done || 'Done');
  const tip = h('div.zap-tip', { role: 'status' }, says, h('span.zap-keys', null, kbd('↑'), kbd('↓'), 'More or less'), ...(o.extra || []), done);
  const pane = h('div.zap', { tabIndex: -1, role: 'application', 'aria-label': o.label }, main, tip);
  const c = cur = { tab, o, pane, main, tip, says, also: [], at: null, asked: false, next: null, state: null, held: false };
  document.getElementById('stage').append(pane);
  place();
  pane.addEventListener('pointermove', (e) => { if (!c.held && !e.target.closest('.zap-tip')) aim(e); });
  pane.addEventListener('pointerleave', () => { if (cur === c && !c.held) say({ do: 'aim', a: -1, b: -1 }); });
  pane.addEventListener('pointerdown', (e) => { if (!e.target.closest('.zap-tip')) e.preventDefault(); });
  pane.addEventListener('click', async (e) => { if (c.held || e.target.closest('.zap-tip')) return; aim(e); await say({ do: 'take' }); });
  pane.addEventListener('contextmenu', (e) => { e.preventDefault(); end(); });
  pane.addEventListener('wheel', (e) => { e.preventDefault(); if (!c.held) say({ do: 'scroll', a: e.deltaY }); }, { passive: false });
  pane.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const k = e.key;
    if (k === 'Escape') end();
    else if (c.held) return;
    else if (k === 'ArrowUp' || k === 'ArrowDown') say({ do: 'wider', a: k === 'ArrowUp' ? 1 : -1 });
    else if (k === 'Enter' && !e.target.closest('button')) say({ do: 'take' });
    else if (!(o.keys && o.keys(e))) return;
    e.preventDefault(); e.stopPropagation();
  });
  pane.focus({ preventScroll: true });
  const r = pane.getBoundingClientRect();
  lap(tip, { x: r.left + r.width / 2, y: r.top }, { area: 'menus', duration: 700, inside: true });
  if (fx >= 0) { c.at = [fx, fy]; say({ do: 'aim', a: fx, b: fy }); }
  return c;
}

function place() {
  if (!cur) return;
  const s = document.getElementById('stage').getBoundingClientRect(), r = cur.tab.wv.getBoundingClientRect();
  Object.assign(cur.pane.style, { left: r.left - s.left + 'px', top: r.top - s.top + 'px', width: r.width + 'px', height: r.height + 'px' });
}
function aim(e) {
  const r = cur.pane.getBoundingClientRect();
  cur.at = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  say({ do: 'aim', a: cur.at[0], b: cur.at[1] });
}
// One question at a time: what's asked meanwhile waits, and of where the pointer is, only the last counts.
export function say(q) {
  const c = cur;
  if (!c) return Promise.resolve();
  if (c.asked) { const last = c.next && c.next[c.next.length - 1]; if (last && last.do === q.do && q.do === 'aim') Object.assign(last, q); else if (last && last.do === 'scroll' && q.do === 'scroll') last.a += q.a; else (c.next = c.next || []).push(q); return c.busy; }
  c.asked = true;
  c.busy = (async () => {
    for (let n = q; n && cur === c; n = c.next && c.next.shift()) {
      const st = await c.o.ask(n.do, n.a, n.b).catch(() => null);
      if (cur !== c) return;
      if (n.do === 'take') { c.o.take(st, c); continue; }
      if (st) draw(c, st);
    }
    c.asked = false; c.next = null;
  })();
  return c.busy;
}

function put(el, b) {
  const w = cur.pane.clientWidth, hgt = cur.pane.clientHeight;
  const l = Math.max(2, b[0] * w - 3), t = Math.max(2, b[1] * hgt - 3), r = Math.min(w - 2, (b[0] + b[2]) * w + 3), m = Math.min(hgt - 2, (b[1] + b[3]) * hgt + 3);
  el.style.transform = `translate(${l.toFixed(1)}px, ${t.toFixed(1)}px)`;
  el.style.width = Math.max(4, r - l).toFixed(1) + 'px';
  el.style.height = Math.max(4, m - t).toFixed(1) + 'px';
}
export function draw(c, st) {
  c.state = st;
  c.main.classList.toggle('off', !st.box);
  for (const e of c.also) e.remove();
  c.also = (st.also || []).map((b) => { const e = h('div.zap-box.also'); put(e, b); c.pane.insertBefore(e, c.main); return e; });
  if (st.box) put(c.main, st.box);
  if (c.o.drawn) c.o.drawn(st, c);
  if (c.at) c.tip.classList.toggle('down', c.at[1] * c.pane.clientHeight < 96);
}
// What was lit goes out, brightly.
export function flash(c, moves = anim('buttons')) {
  for (const e of c.also) e.remove();
  c.also = [];
  c.main.classList.add('off');
  if (!moves) return null;
  const f = c.main.cloneNode();
  f.classList.remove('off');
  c.pane.insertBefore(f, c.main);
  return f;
}

export function end() {
  const c = cur;
  if (!c) return;
  cur = null;
  c.pane.remove();
  if (c.tab.wv && c.tab.wcId != null) { c.o.ask('end').catch(() => {}); if (!c.quiet) V.focusView(c.tab); }
  if (c.o.ended) c.o.ended(c);
}

export function init() {
  // (it's for the page it was started on)
  on('layout', () => { if (!cur) return; if (!cur.tab.wv || !(visibleTabs().includes(cur.tab) || cur.tab === peekTab()) || S.htmlFullscreenTab) end(); else place(); });
  on('navigated', (t) => { if (cur && cur.tab === t) end(); });
  on('tab', (t, p) => { if (cur && cur.tab === t && ('crashed' in p || 'error' in p) && (t.crashed || t.error)) end(); });
  window.addEventListener('resize', () => place());
}
