// Bifrost browser UI — Zap: point at something in a page, click, and it's gone from the site for good (main/zap.js keeps it,
// as a line in My filters). A pane over the page takes the pointer and the keys, so the page hears nothing of it, and the
// light is on what a click would take out, as the page says (preload/zap.js).
import { S, on, visibleTabs, peekTab } from './state.js';
import { h, anim, dur } from './util.js';
import { toast } from './prompts.js';
import { lap } from '/_/common/light.js';
import * as V from './views.js';

const wb = window.wb;
let cur = null;   // { tab, pane, main, also, tip, … } while you're picking

const ask = (tab, what, a, b) => V.guest(tab, 'zap', { do: what, a, b, moves: anim('buttons') });

export async function startZap(tab, { fx, fy } = {}) {
  if (cur) { const same = cur.tab === tab; end(); if (same) return; }
  if (!tab || !tab.wv || !/^https?:/i.test(tab.url)) { toast({ text: 'Zap works on web pages', iconName: 'bolt', timeout: 2000 }); return; }
  if (!await ask(tab, 'start').catch(() => null)) { toast({ text: 'Nothing can be zapped on this page', iconName: 'bolt', timeout: 2500 }); return; }
  const key = (k) => h('kbd', null, k);
  const main = h('div.zap-box.main.off'), says = h('b', null, 'Click what you want gone');
  const all = h('span.zap-keys', { hidden: true });
  const done = h('button.btn.small', { type: 'button', onclick: () => end() }, 'Done');
  const tip = h('div.zap-tip', { role: 'status' }, says, h('span.zap-keys', null, key('↑'), key('↓'), 'More or less'), all, done);
  const pane = h('div.zap', { tabIndex: -1, role: 'application', 'aria-label': 'Zap: click what you want gone from this site' }, main, tip);
  const c = cur = { tab, pane, main, tip, says, all, also: [], at: null, asked: false, next: null, like: 0 };
  document.getElementById('stage').append(pane);
  place();
  pane.addEventListener('pointermove', (e) => { if (!e.target.closest('.zap-tip')) aim(e); });
  pane.addEventListener('pointerleave', () => { if (cur === c) say({ do: 'aim', a: -1, b: -1 }); });
  pane.addEventListener('pointerdown', (e) => { if (!e.target.closest('.zap-tip')) e.preventDefault(); });
  pane.addEventListener('click', async (e) => { if (e.target.closest('.zap-tip')) return; aim(e); await take(); });
  pane.addEventListener('contextmenu', (e) => { e.preventDefault(); end(); });
  pane.addEventListener('wheel', (e) => { e.preventDefault(); say({ do: 'scroll', a: e.deltaY }); }, { passive: false });
  pane.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const k = e.key;
    if (k === 'Escape') end();
    else if (k === 'ArrowUp' || k === 'ArrowDown') say({ do: 'wider', a: k === 'ArrowUp' ? 1 : -1 });
    else if (k === 'Enter' && e.target !== done) take();
    else if (k.toLowerCase() === 'a' && c.like > 1) say({ do: 'every' });
    else return;
    e.preventDefault(); e.stopPropagation();
  });
  pane.focus({ preventScroll: true });
  const r = pane.getBoundingClientRect();
  lap(tip, { x: r.left + r.width / 2, y: r.top }, { area: 'menus', duration: 700, inside: true });
  if (fx >= 0) { c.at = [fx, fy]; say({ do: 'aim', a: fx, b: fy }); }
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
function say(q) {
  const c = cur;
  if (!c) return Promise.resolve();
  if (c.asked) { const last = c.next && c.next[c.next.length - 1]; if (last && last.do === q.do && q.do === 'aim') Object.assign(last, q); else if (last && last.do === 'scroll' && q.do === 'scroll') last.a += q.a; else (c.next = c.next || []).push(q); return c.busy; }
  c.asked = true;
  c.busy = (async () => {
    for (let n = q; n && cur === c; n = c.next && c.next.shift()) {
      const st = await ask(c.tab, n.do, n.a, n.b).catch(() => null);
      if (cur !== c) return;
      if (n.do === 'take') { gone(c, st); continue; }
      if (st) draw(c, st);
    }
    c.asked = false; c.next = null;
  })();
  return c.busy;
}
const take = () => say({ do: 'take' });

function put(el, b) {
  const w = cur.pane.clientWidth, hgt = cur.pane.clientHeight;
  const l = Math.max(2, b[0] * w - 3), t = Math.max(2, b[1] * hgt - 3), r = Math.min(w - 2, (b[0] + b[2]) * w + 3), m = Math.min(hgt - 2, (b[1] + b[3]) * hgt + 3);
  el.style.transform = `translate(${l.toFixed(1)}px, ${t.toFixed(1)}px)`;
  el.style.width = Math.max(4, r - l).toFixed(1) + 'px';
  el.style.height = Math.max(4, m - t).toFixed(1) + 'px';
}
function draw(c, st) {
  c.main.classList.toggle('off', !st.box);
  for (const e of c.also) e.remove();
  c.also = (st.also || []).map((b) => { const e = h('div.zap-box.also'); put(e, b); c.pane.insertBefore(e, c.main); return e; });
  if (st.box) put(c.main, st.box);
  c.like = st.like || 0;
  c.all.hidden = !(st.box && c.like > 1);
  if (!c.all.hidden) c.all.replaceChildren(h('kbd', null, 'A'), st.every ? 'Only this one' : `All ${c.like} like it`);
  if (c.at) c.tip.classList.toggle('down', c.at[1] * c.pane.clientHeight < 96);
}
function gone(c, got) {
  if (!got) { c.says.textContent = c.main.classList.contains('off') ? 'Click what you want gone' : 'That can’t be taken out on its own'; return; }
  c.says.textContent = 'Gone. Click anything else';
  if (anim('buttons')) {
    const flash = c.main.cloneNode();
    c.pane.insertBefore(flash, c.main);
    flash.animate([{ opacity: 1, filter: 'brightness(1.6)' }, { opacity: 0, filter: 'brightness(1)' }], { duration: dur(300), easing: 'ease-out' }).finished.catch(() => {}).then(() => flash.remove());
  }
  for (const e of c.also) e.remove();
  c.also = [];
  c.main.classList.add('off');
  c.all.hidden = true;
  const name = got.label ? `: “${got.label}”` : got.count > 1 ? `: ${got.count} things` : '';
  toast(got.once ? { text: `Gone till you load the page again${got.isPrivate ? ': a private window keeps nothing' : ''}`, iconName: 'bolt', timeout: 3500 }
    : { text: `Gone from ${got.host.replace(/^www\./, '')}${name}`, iconName: 'bolt', timeout: 7000, actions: got.lines.length ? [{ label: 'Undo', action: () => wb.invoke('zap:undo', got.lines).catch(() => {}) }] : [] });
  setTimeout(() => { if (cur === c && c.at) say({ do: 'again' }); }, 300);
}

function end() {
  const c = cur;
  if (!c) return;
  cur = null;
  c.pane.remove();
  if (c.tab.wv && c.tab.wcId != null) { ask(c.tab, 'end').catch(() => {}); V.focusView(c.tab); }
}

export function init() {
  // (it's for the page it was started on)
  on('layout', () => { if (!cur) return; if (!cur.tab.wv || !(visibleTabs().includes(cur.tab) || cur.tab === peekTab()) || S.htmlFullscreenTab) end(); else place(); });
  on('navigated', (t) => { if (cur && cur.tab === t) end(); });
  on('tab', (t, p) => { if (cur && cur.tab === t && ('crashed' in p || 'error' in p) && (t.crashed || t.error)) end(); });
  window.addEventListener('resize', () => place());
}
