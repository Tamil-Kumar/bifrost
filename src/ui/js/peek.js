// Bifrost browser UI — Peek: Shift+click a link and its page opens over the one you're on, in a window of its own.
// Esc, or a click beside it, closes it; Enter keeps it as a tab. It's a tab that isn't in the list yet (state.js
// S.peek): it belongs to the page it was opened from, goes out of sight with it, and closes with it. Its <webview>
// sits in the stage like every other one (views.js layout), so keeping it as a tab doesn't load it again.
import { S, on, emit, activeTab, makeTab, peekTab, setting } from './state.js';
import { h, animate, anim, dur, faviconEl, displayUrl, pageName } from './util.js';
import { icon } from './icons.js';
import { lap } from '/_/common/light.js';
import * as T from './tabs.js';
import * as V from './views.js';

const wb = window.wb;
const stage = document.getElementById('stage');
let ui = null;   // { layer, card, pane, scrim, fav, title, site, back }

export const canPeek = (url) => /^(https?|file):/i.test(url || '');

function build() {
  const btn = (name, label, act) => h('button.peek-btn', { type: 'button', title: label, 'aria-label': label.replace(/ \(.*/, ''), onclick: act }, icon(name));
  const scrim = h('div.peek-scrim', { onpointerdown: (e) => { if (e.button === 0) { e.preventDefault(); close(); } } });
  const fav = h('span.peek-fav'), title = h('span.peek-title'), site = h('span.peek-site');
  const back = btn('back', 'Back', () => { const t = peekTab(); if (t) V.goBack(t); });
  const head = h('div.peek-head', { ondblclick: (e) => { if (!e.target.closest('button')) keep(); } },
    back, fav, title, site,
    btn('split', 'Open beside this page', () => keep({ split: true })),
    btn('maximize', 'Keep as a tab (Enter)', () => keep()),
    btn('close', 'Close (Esc)', () => close()));
  const pane = h('div.peek-pane');
  const card = h('div.peek-card', { role: 'dialog', tabIndex: -1 }, head, pane);
  card.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Enter' && !e.target.closest('button')) { e.preventDefault(); e.stopPropagation(); keep(); }
  });
  const layer = h('div.peek-layer', null, card);
  ui = { layer, card, pane, scrim, fav, title, site, back };
}

function draw(tab) {
  const name = tab.title || displayUrl(tab.url).replace(/^https?:\/\//, '') || 'Loading';
  ui.title.textContent = name;
  let host = '';
  try { host = new URL(tab.pendingUrl || tab.url).host.replace(/^www\./, ''); } catch { host = ''; }
  ui.site.textContent = tab.title ? pageName(tab.url) || host : '';
  ui.card.setAttribute('aria-label', 'Peek: ' + name);
  ui.back.hidden = !tab.canGoBack;
  const sig = tab.url + '|' + tab.favicon;
  if (ui.favSig !== sig) { ui.favSig = sig; ui.fav.replaceChildren(faviconEl(tab.url, tab.favicon, icon, 'fav')); }
}

// from: where the link is, in the window (it opens out of there, and closes into it).
export function open(url, over = activeTab(), from = null) {
  if (!over || !canPeek(url)) return null;
  // (a link in the page you're peeking at: the same window goes there)
  if (S.peek && S.peek.tab === over) { V.loadUrl(over, url); V.focusView(over); return over; }
  if (S.peek) putAway(S.peek);
  if (!ui) build();
  const tab = makeTab({ url, workspaceId: over.workspaceId, openerId: over.id });
  S.peek = { tab, over, from, shown: false };
  ui.favSig = null;
  stage.append(ui.layer);
  document.getElementById('views').append(ui.scrim);
  V.ensureView(tab);
  tab.wv.classList.add('peek');
  tab.wv.addEventListener('dom-ready', tab.peekReady = () => ready(tab));
  draw(tab);
  V.layout();
  emit('peek', tab);
  ui.card.focus({ preventScroll: true });   // (Esc and Enter, till the page is there to hear them)
  appear(tab, from);
  return tab;
}

function ready(tab) {
  if (!S.peek || S.peek.tab !== tab) return;
  V.call(tab, 'send', 'tab-peek', true);
  const a = document.activeElement;
  if (S.peek.shown && (!a || a === document.body || a === ui.card)) V.focusView(tab);
}

// It grows out of the link, and the light goes round its edge from the side the link is on.
function parts(tab) { return [ui.card, tab.wv].filter(Boolean); }
function origin(el, from) {
  const r = el.getBoundingClientRect();
  return from ? `${(from.x - r.left).toFixed(0)}px ${(from.y - r.top).toFixed(0)}px` : '50% 50%';
}
function appear(tab, from) {
  if (!anim('dialogs')) return;
  const r = ui.card.getBoundingClientRect();
  for (const el of parts(tab)) animate(el, [{ opacity: 0, transform: 'scale(.72)', transformOrigin: origin(el, from) }, { opacity: 1, offset: 0.45 }, { opacity: 1, transform: 'none', transformOrigin: origin(el, from) }], { duration: 260, easing: 'cubic-bezier(.16, 1, .3, 1)', exact: true }, 'dialogs');
  animate(ui.scrim, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 }, 'dialogs');
  lap(ui.card, from || { x: r.left + r.width / 2, y: r.top }, { area: 'dialogs', duration: 820, box: r });
}

function drop() {
  const p = S.peek;
  if (!p) return;
  S.peek = null;
  emit('tab-closing', p.tab, { quiet: true });   // (what it was asking goes with it)
  V.destroyView(p.tab);
  emit('peek', null);
}
// (at once: its page is gone)
function gone() { drop(); ui.layer.remove(); ui.scrim.remove(); }

let closing = false;
export async function close({ ask = true, focus = true } = {}) {
  const p = S.peek;
  if (!p || closing) return;
  const { tab, over, from } = p;
  if (ask && tab.wcId != null && !tab.crashed) {
    closing = true;
    try {
      if (await V.guest(tab, 'unloadCheck').catch(() => false)) {
        const { confirmDialog } = await import('/_/common/dialogs.js');
        if (!await confirmDialog('Changes you made may not be saved.', { title: 'Close this page?', ok: 'Close', cancel: 'Stay' })) return;
      }
    } finally { closing = false; }
    if (S.peek !== p) return;
  }
  if (p.shown && anim('dialogs')) {
    const { layer, scrim } = ui;
    const opt = { duration: 130, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards', exact: true };
    const all = parts(tab).map((el) => el.animate([{ opacity: 1, transform: 'none', transformOrigin: origin(el, from) }, { opacity: 0, transform: 'scale(.8)', transformOrigin: origin(el, from) }], { ...opt, duration: dur(130) }));
    all.push(scrim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: dur(130), fill: 'forwards' }));
    if (focus) V.focusView(over);
    await Promise.race([Promise.all(all.map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, dur(130) + 120))]);
    if (S.peek === p) drop();
    for (const a of all) a.cancel();
    if (!S.peek) { layer.remove(); scrim.remove(); }
  } else {
    gone();
    if (focus) V.focusView(over);
  }
  V.layout();
}

// There's one at a time: another page's goes as you open this one, unless you've written in it. Then it's a tab, beside its page.
async function putAway(p) {
  const { tab, over } = p;
  S.peek = null;
  tab.wv.classList.add('hidden');
  if (tab.pane) document.getElementById('panes').append(tab.pane.el);
  if (tab.wcId != null && !tab.crashed && await V.guest(tab, 'unloadCheck').catch(() => false) && S.tabs.includes(over)) { toTab(p); V.layout(); return; }
  emit('tab-closing', tab, { quiet: true });
  V.destroyView(tab);
}

// It's a tab now, beside the one it was opened from.
function toTab({ tab, over }) {
  tab.workspaceId = over.workspaceId;   // (its page may have gone to another space meanwhile)
  tab.wv.classList.remove('peek');
  if (tab.peekReady) { tab.wv.removeEventListener('dom-ready', tab.peekReady); tab.peekReady = null; }
  V.call(tab, 'send', 'tab-peek', false);
  if (tab.pane) document.getElementById('panes').append(tab.pane.el);
  T.placeTab(tab, { opener: over });
  emit('structure', { added: tab });
}
// …with its page growing into the tab's place.
export function keep({ split = false } = {}) {
  const p = S.peek;
  if (!p) return null;
  const { tab } = p;
  const was = tab.wv && tab.wv.getBoundingClientRect();
  S.peek = null;
  toTab(p);
  ui.layer.remove(); ui.scrim.remove();
  if (split) T.splitWith(tab); else T.selectTab(tab, { focus: false });
  V.focusView(tab);
  emit('peek', null);
  const r = tab.wv.getBoundingClientRect();
  if (was && was.width && r.width) {
    animate(tab.wv, [{ transformOrigin: '0 0', transform: `translate(${(was.left - r.left).toFixed(1)}px, ${(was.top - r.top).toFixed(1)}px) scale(${(was.width / r.width).toFixed(4)}, ${(was.height / r.height).toFixed(4)})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.16, 1, .3, 1)', exact: true }, 'dialogs');
  }
  return tab;
}

export function init() {
  on('tab', (tab) => { if (S.peek && S.peek.tab === tab) draw(tab); });
  // (where layout has put it: out of sight with its page, or back with it)
  on('layout', () => {
    if (!S.peek) return;
    const { tab, shown } = S.peek;
    ui.layer.hidden = ui.scrim.hidden = !shown;
    if (tab.pane && tab.pane.el.parentElement !== ui.pane) ui.pane.append(tab.pane.el);
  });
  on('tab-closing', (t) => { if (S.peek && S.peek.over === t) gone(); });
  // (its page closed itself, or was only a file to download: tabs.js closeTab)
  on('peek-close', () => close({ ask: false }));
  on('guest-message', (t, channel, args) => {
    if (channel !== 'wb-peek-key' || !S.peek || S.peek.tab !== t) return;
    if (args[0] === 'Enter') keep(); else close();
  });
  // Something else was asked for in the page underneath (an address, a search): it's what you want to see.
  on('leaving', (t) => { if (S.peek && S.peek.over === t) close({ focus: false }); });
}

// A Shift+click on a link in a page (main/guests.js: Chromium would open a window): true when it's a peek.
export function fromClick(url, opener) {
  const p = opener && opener.lastPointer;
  if (!p || !p.shift || performance.now() - p.at > 4000 || setting('tabs.shiftClick') === 'window' || !canPeek(url)) return false;
  const r = opener.wv && opener.wv.getBoundingClientRect();
  return !!open(url, opener, r && p.fx != null ? { x: r.left + p.fx * r.width, y: r.top + p.fy * r.height } : null);
}
