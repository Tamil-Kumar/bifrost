// Bifrost browser UI — what's playing. A small player at the foot of the sidebar for the sound in a tab you're not
// looking at (its page says what it plays: preload/tab.js setupMedia), in a button's popover where there's no room for
// it (a narrow sidebar, tabs across the top); and a video you leave playing goes on in a small window of its own
// (picture-in-picture) till you're back at its tab.
import { S, on, setting, visibleTabs, peekTab, picture } from './state.js';
import { h, hostOf, faviconEl, animate, anim } from './util.js';
import { icon } from './icons.js';
import { popover } from './menus.js';
import { toast } from './prompts.js';
import { lap } from '/_/common/light.js';
import * as T from './tabs.js';
import * as V from './views.js';
import * as Speed from './speed.js';

const root = document.documentElement;
const STEP = 10;   // seconds, where a site has nothing to skip to
let card = null, mini = null, dock = null, pop = null;
let shownTab = null, shown = null;   // the tab in the player, and what its page last said
let ticker = 0, dragging = '', lastPip = -1e9;

// ------------------------------------------------------------ what's playing
const inSight = (t) => visibleTabs().includes(t) || t === peekTab();
// (a page you're peeking at plays on when you go to another tab: it's one of them)
const pages = () => (S.peek ? S.tabs.concat(S.peek.tab) : S.tabs);
// Of a page's frames, the one that plays (or did last).
function mediaOf(t) {
  let best = null;
  for (const m of (t.media && t.media.values()) || []) if (!best || (m.playing && !best.playing) || (m.playing === best.playing && m.since > best.since)) best = m;
  return best;
}
function pick() {
  const mode = setting('media.player');
  if (mode === 'off') return null;
  let best = null;
  for (const t of pages()) {
    const m = mediaOf(t);
    if (!m || !t.wv || !t.mediaOn || (mode !== 'always' && inSight(t))) continue;
    if (!best || (m.playing && !best.m.playing) || (m.playing === best.m.playing && m.since > best.m.since)) best = { t, m };
  }
  return best;
}
const now = (m) => { const at = m.time + (m.playing ? ((Date.now() - m.at) / 1000) * m.rate : 0); return m.duration ? Math.min(m.duration, at) : at; };
const clock = (s) => { s = Math.max(0, Math.floor(s)); const m = Math.floor(s / 60) % 60, hr = Math.floor(s / 3600), two = (n) => String(n).padStart(2, '0'); return (hr ? hr + ':' + two(m) : m) + ':' + two(s % 60); };

function tell(what, more = {}) {
  if (!shownTab || !shown) return;
  try { shownTab.wv.sendToFrame(shown.frame, 'tab-media', Object.assign({ do: what }, more)); } catch { /* the page went away */ }
}
export function act(what) {
  if (!shownTab) { const t = pages().map((t) => ({ t, m: mediaOf(t) })).filter((o) => o.m && o.t.wv).sort((a, b) => b.m.playing - a.m.playing || b.m.since - a.m.since)[0]; if (!t) return false; shownTab = t.t; shown = t.m; }
  if (what === 'toggle') tell('toggle', { playing: shown.playing });
  else if (what === 'tab') T.selectTab(shownTab);
  else if (what === 'next') { if (shown.next) tell('next'); else tell('seek', { to: now(shown) + STEP }); }
  else if (what === 'prev') { if (shown.prev) tell('prev'); else tell('seek', { to: Math.max(0, now(shown) - STEP) }); }
  if (!dock || !dock.isConnected) { shownTab = shown = null; }
  return true;
}

// ---------------------------------------------------------------- the player
let ui = null;
function build() {
  const btn = (cls, act) => h('button.m-btn.' + cls, { type: 'button', onclick: act });
  const art = h('span.m-art'), title = h('span.m-title'), sub = h('span.m-sub');
  const main = h('button.m-main', { type: 'button', title: 'Go to its tab', onclick: () => { if (pop) pop.close(); if (shownTab) T.selectTab(shownTab); } }, art, h('span.m-text', null, title, sub));
  const close = h('button.m-btn.m-x', { type: 'button', title: 'Stop and put away', 'aria-label': 'Stop and put away', onclick: () => { if (shown && shown.playing) tell('toggle', { playing: true }); if (shownTab) shownTab.mediaOn = false; if (pop) pop.close(); render(); } }, icon('close'));
  const prev = btn('m-prev', () => act('prev')), play = btn('m-play', () => act('toggle')), next = btn('m-next', () => act('next'));
  const pip = h('button.m-btn.m-pip', { type: 'button', title: 'Picture-in-picture', 'aria-label': 'Picture-in-picture', onclick: () => { if (shown.pip) tell('pip-out'); else V.guest(shownTab, 'pipAway', { frame: shown.frame, asked: true }).then(() => { lastPip = performance.now(); }).catch(() => {}); } }, icon('pip'));
  const speed = h('button.m-btn.m-speed', { type: 'button', 'aria-haspopup': 'dialog', onclick: (e) => { if (shownTab) Speed.open(shownTab, e.currentTarget); } }, icon('gauge'), h('span'));
  const mute = btn('m-mute', () => { if (shownTab) V.setMuted(shownTab, !shownTab.muted); });
  const slide = (cls, label, o) => {
    const el = h('input.m-range.' + cls, Object.assign({ type: 'range', min: 0, step: 'any', 'aria-label': label }, o));
    el.addEventListener('pointerdown', () => { dragging = cls; });
    for (const ev of ['pointerup', 'pointercancel', 'change']) el.addEventListener(ev, () => { dragging = ''; });
    return el;
  };
  const vol = slide('m-vol', 'Volume', { max: 1 }), seek = slide('m-seek', 'Position', { max: 1 });
  const setVol = (v) => { if (!shownTab) return; if (shownTab.muted && v) V.setMuted(shownTab, false); fill(vol, v); tell('volume', { to: v }); };
  vol.addEventListener('input', () => setVol(Number(vol.value)));
  const wheel = (e) => { e.preventDefault(); const v = Math.max(0, Math.min(1, Number(vol.value) - Math.sign(e.deltaY) * 0.05)); vol.value = v; setVol(v); };
  for (const el of [vol, mute]) el.addEventListener('wheel', wheel, { passive: false });
  seek.addEventListener('input', () => { fill(seek, Number(seek.value)); seek.title = clock(Number(seek.value)); });
  seek.addEventListener('change', () => { if (shown) { shown.time = Number(seek.value); shown.at = Date.now(); } tell('seek', { to: Number(seek.value) }); });
  card = h('div.media-card', { role: 'region', 'aria-label': 'Now playing' }, h('div.m-top', null, main, close), h('div.m-row', null, prev, play, next, h('span.m-gap'), speed, pip, mute, vol), seek);
  mini = h('button.media-mini.no-drag', { type: 'button', 'aria-haspopup': 'dialog', onclick: () => openPop(), onauxclick: (e) => { if (e.button === 1) { e.preventDefault(); act('toggle'); } } });
  dock = h('div#media-dock');
  ui = { art, title, sub, main, prev, play, next, speed, pip, mute, vol, seek };
}
function fill(el, v) { const max = Number(el.max) || 1; el.value = v; el.style.setProperty('--p', (Math.max(0, Math.min(1, v / max)) * 100).toFixed(2) + '%'); }
function openPop() {
  if (pop) { pop.close(); return; }
  if (!shownTab) return;
  pop = popover(card, { anchor: mini, side: root.dataset.layout === 'horizontal' ? 'bottom' : root.dataset.side === 'right' ? 'left' : 'right', align: 'end' }, { className: 'media-pop', onClose: () => { pop = null; if (mini) mini.setAttribute('aria-expanded', 'false'); } });
  mini.setAttribute('aria-expanded', 'true');
  draw(true);
}

function setIcon(btn, name, label) {
  if (btn.dataset.icon !== name) { btn.dataset.icon = name; btn.replaceChildren(icon(name)); }
  if (btn.title !== label) { btn.title = label; btn.setAttribute('aria-label', label); }
}
function setArt(el, t, m) {
  const sig = m.art + '|' + t.url.split('#')[0] + '|' + t.favicon;
  if (el.dataset.sig === sig) return;
  el.dataset.sig = sig;
  const plain = () => { el.classList.remove('pic'); el.replaceChildren(faviconEl(t.url, t.favicon, icon, 'fav')); };
  if (!m.art) { plain(); return; }
  const img = h('img', { alt: '', decoding: 'async', draggable: 'false' });
  img.addEventListener('error', () => { if (el.dataset.sig === sig) plain(); }, { once: true });
  img.addEventListener('load', () => { if (el.dataset.sig === sig) { el.classList.add('pic'); el.replaceChildren(img); } }, { once: true });
  img.src = picture(m.art);
  if (!el.firstChild) plain();
}

function draw(all) {
  const t = shownTab, m = shown;
  if (!t || !m) return;
  const name = m.title || t.title || hostOf(t.url), from = m.artist || hostOf(t.url).replace(/^www\./, '');
  const playing = m.playing;
  if (all) {
    for (const el of [card, mini]) el.classList.toggle('playing', playing);
    ui.title.textContent = name; ui.sub.textContent = from;
    ui.main.setAttribute('aria-label', `${name}, ${from}. Go to its tab`);
    setArt(ui.art, t, m); setArt(mini, t, m);
    mini.title = (playing ? 'Playing: ' : 'Paused: ') + name; mini.setAttribute('aria-label', mini.title);
    setIcon(ui.play, playing ? 'pause' : 'play', playing ? 'Pause' : 'Play');
    const steps = m.duration > STEP * 2;
    setIcon(ui.prev, m.prev ? 'skipPrev' : 'rewind', m.prev ? 'Previous' : `Back ${STEP} seconds`);
    setIcon(ui.next, m.next ? 'skipNext' : 'fastForward', m.next ? 'Next' : `Forward ${STEP} seconds`);
    ui.prev.hidden = !m.prev && !steps; ui.next.hidden = !m.next && !steps;
    ui.pip.hidden = !m.video && !m.pip; ui.pip.classList.toggle('on', !!m.pip);
    const o = setting('media.speed.enabled') ? Speed.of(t) : null, rate = o ? o.rate : m.rate, said = o && Math.abs(rate - 1) >= 0.005 ? window.WBDefaults.speedText(rate) : '';
    ui.speed.hidden = !o;
    ui.speed.classList.toggle('on', !!said);
    if (ui.speed.lastChild.textContent !== said) ui.speed.lastChild.textContent = said;
    ui.speed.title = said ? `Speed: ${said}` : 'Speed'; ui.speed.setAttribute('aria-label', ui.speed.title);
    const off = t.muted || m.muted;
    setIcon(ui.mute, off ? 'volumeOff' : 'volume', off ? 'Unmute' : 'Mute');
    if (dragging !== 'm-vol') fill(ui.vol, off ? 0 : m.volume);
    ui.seek.hidden = !m.duration;
    if (m.duration && Number(ui.seek.max) !== m.duration) ui.seek.max = m.duration;
  }
  if (m.duration && dragging !== 'm-seek') { const at = now(m); fill(ui.seek, at); ui.seek.title = `${clock(at)} of ${clock(m.duration)}`; ui.seek.setAttribute('aria-valuetext', ui.seek.title); }
}

// Where the player goes: at the foot of the sidebar; its button, where that's narrow, and at the end of tabs across the top.
function place() {
  const across = root.dataset.layout === 'horizontal', narrow = across || root.classList.contains('sidebar-collapsed');
  const what = narrow ? mini : card;
  const home = across ? document.querySelector('#hbar > .hbar-drag') : document.getElementById('sidebar-panels');
  if (!home) return false;
  if (narrow && card.parentElement === dock) card.remove();
  if (!narrow && pop) pop.close();
  const fresh = !dock.isConnected || dock.firstChild !== what;
  if (across ? dock.previousSibling !== home : dock.nextSibling !== home) { if (across) home.after(dock); else home.before(dock); }
  if (dock.firstChild !== what) dock.replaceChildren(what);
  dock.classList.toggle('narrow', narrow);
  return fresh;
}

export function render() {
  const p = pick();
  if (!p) {
    shownTab = shown = null;
    clearInterval(ticker); ticker = 0;
    if (pop) pop.close();
    if (dock && dock.isConnected) {
      const d = dock;
      if (anim('sidebar') && !d.classList.contains('narrow')) { const hgt = d.offsetHeight; animate(d, [{ height: hgt + 'px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 160, exact: true }, 'sidebar').then(() => { if (!shownTab) d.remove(); }); } else d.remove();
    }
    return;
  }
  if (!ui) build();
  shownTab = p.t; shown = p.m;
  const fresh = place();
  draw(true);
  if (fresh && dock.isConnected) {
    if (!dock.classList.contains('narrow')) { const hgt = dock.offsetHeight; animate(dock, [{ height: '0px', opacity: 0 }, { height: hgt + 'px', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.16, 1, .3, 1)', exact: true }, 'sidebar'); }
    const r = dock.firstChild.getBoundingClientRect();
    lap(dock.firstChild, { x: r.left, y: r.top + r.height / 2 }, { area: 'sidebar', inside: true, delay: 200 });
  }
  // (how far it's got, once a second, while that's on screen)
  const ticks = shown.playing && !!shown.duration;
  if (ticks && !ticker) ticker = setInterval(() => { if (!document.hidden && card.isConnected) draw(false); }, 1000);
  else if (!ticks && ticker) { clearInterval(ticker); ticker = 0; }
}
let queued = false;
function soon() { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; render(); }); }

// ------------------------------------------------- a video you leave playing
let sight = new Set();
function look() {
  const seen = new Set(visibleTabs());
  const pk = peekTab();
  if (pk) seen.add(pk);
  for (const t of sight) if (!seen.has(t)) left(t);
  for (const t of seen) if (!sight.has(t)) came(t);
  sight = seen;
}
function left(t) {
  const m = mediaOf(t);
  // (paused before you left it, it's not something to go on with from elsewhere)
  if (m && setting('media.player') !== 'always') t.mediaOn = m.playing;
  if (!setting('media.autoPip') || !t.wv || !m || !m.playing || !m.video || m.pip || m.muted || t.muted) return;
  V.guest(t, 'pipAway', { frame: m.frame }).then((r) => {
    if (r !== 'entered') return;
    lastPip = performance.now();
    t.pipAway = m.frame;
    if (inSight(t)) came(t);
  }).catch(() => {});
}
function came(t) {
  const frame = t.pipAway;
  t.pipAway = null;
  if (frame && t.wv) { try { t.wv.sendToFrame(frame, 'tab-media', { do: 'pip-out' }); } catch { /* gone */ } }
  const m = mediaOf(t);
  if (m && !m.playing) t.mediaOn = false;
}

const long = (s) => (s < 60 ? `${s} second${s === 1 ? '' : 's'}` : clock(s));
export function init() {
  on('guest-message', (t, channel, args, frame) => {
    // (a sponsor was skipped: main/sponsors.js)
    if (channel === 'wb-skipped') {
      const o = args[0] || {};
      if (inSight(t)) toast({ text: `Skipped ${String(o.kind || 'a sponsor').slice(0, 40)}, ${long(Math.max(1, Number(o.seconds) || 1))}`, iconName: 'skipNext', timeout: 5000, actions: [{ label: 'Go back', action: () => { try { t.wv.sendToFrame(frame, 'tab-unskip', String(o.id)); } catch { /* gone */ } } }] });
      return;
    }
    if (channel === 'wb-pip-left') {
      const was = t.pipAway;
      t.pipAway = null;
      // (its "back to tab": still playing, and not because another video took the small window)
      if (was && args[0] && args[0].playing && !inSight(t) && performance.now() - lastPip > 1500) T.selectTab(t);
      return;
    }
    if (channel !== 'wb-media' || !Array.isArray(frame)) return;
    const key = frame.join(':'), m = args[0];
    if (!t.media) t.media = new Map();
    const was = t.media.get(key);
    if (!m) t.media.delete(key);
    else {
      t.media.set(key, Object.assign({}, m, { frame, since: m.playing && !(was && was.playing) ? performance.now() : was ? was.since : performance.now() }));
      if (m.playing && (setting('media.player') === 'always' || !inSight(t))) t.mediaOn = true;
    }
    soon();
  });
  on('navigated', (t) => { if (t.media && t.media.size) { t.media.clear(); soon(); } });
  on('tab', (t, patch) => {
    if ('wcId' in patch && patch.wcId == null && t.media) { t.media = null; soon(); }
    if (t === shownTab && ('muted' in patch || 'title' in patch || 'favicon' in patch)) soon();
  });
  on('layout', () => { look(); if (shownTab || pages().some((t) => t.media && t.media.size)) soon(); });
  on('structure', () => { if (shownTab) soon(); });
  on('speed-of', (t) => { if (t === shownTab) soon(); });
  on('settings', (path) => { if (!path || /^(media|appearance)/.test(path)) soon(); });
}

// For tests.
export const _state = () => ({ tab: shownTab ? shownTab.url : null, playing: !!(shown && shown.playing), narrow: !!(dock && dock.classList.contains('narrow')), on: !!(dock && dock.isConnected), pip: pages().filter((t) => t.pipAway).map((t) => t.url) });
