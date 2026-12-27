// Bifrost browser UI — the light round the address bar (or the title pill in its place) while the page in front loads:
// Look & feel → While a page loads. Two lights, opposite each other, run along its edge at a steady pace. They're moved
// by the compositor, and only that strip of the window is drawn again as they go: a light round the whole page had all
// of it drawn at every frame, and pages came in noticeably later for it. And they come on when a page takes longer than
// a moment: one that's there by then has the computer to itself (the tab's spinner has said it's loading). Where
// there's no address bar on screen, or where Glow doesn't move, there's the bar over the page (browser.css
// .pane-progress), as for a page beside it.
import { S, on, activeTab, setting } from './state.js';
import { h, anim, dur } from './util.js';

const root = document.documentElement;
const PACE = 430;      // px a second along the edge…
const LAP = [1300, 2600];   // …but a lap takes from this long to this long (ms), whatever its size
const MOMENT = 300;    // (ms)
let run = null;        // { host, el, anims, size, tab }
let soon = 0;          // about to come on, unless the page is there first

const wanted = () => setting('appearance.loadingStyle') === 'light' && root.classList.contains('glow-moves') && anim('loadingIndicator');

// The address bar, or the title pill, if it's on screen.
function hostEl() {
  if (S.htmlFullscreenTab || (root.classList.contains('topbar-autohide') && !root.classList.contains('topbar-peek'))) return null;
  for (const el of document.querySelectorAll('#toolbar .address, #toolbar .title-pill')) if (el.offsetWidth > 60) return el;
  return null;
}

// Each light goes along the top from the left end to the right one, and back along the bottom. The box is in two halves,
// top and bottom, each cutting off what's outside it, with a piece of light for each of the two lights in it: as one
// goes out past the end of a half, its other piece is coming in at that end of the other, so it goes round.
function start(host, tab) {
  const half = (cls) => h('div.ll-half.' + cls, null, h('i.run'), h('i.run.b'));
  const band = (cls) => h('div.ll-band.' + cls, null, half('top'), half('low'));
  const el = h('div.load-light', { 'aria-hidden': 'true' }, band('soft'), band('line'));
  host.append(el);
  run = { host, el, tab, anims: [], size: null, w: 0, h: 0, began: performance.now() };
  const lay = () => {
    const w = host.clientWidth, hgt = host.clientHeight;
    if (!run || run.el !== el || !w || !hgt || (w === run.w && hgt === run.h)) return;
    run.w = w; run.h = hgt;
    for (const a of run.anims) a.cancel();
    const lap = dur(Math.max(LAP[0], Math.min(LAP[1], (2 * w / PACE) * 1000))), gone = performance.now() - run.began;
    const r = Math.min(90, w / 3), out = (w + r) / (2 * w), back = (2 * w - r) / (2 * w);
    el.style.setProperty('--r', r + 'px');
    const way = (low) => [[0, 0], [w + r, out], [-r, out], [-r, back], [0, 1]].map(([x, offset]) => ({ transform: `translateX(${low ? w - x : x}px)`, offset }));
    run.anims = [...el.querySelectorAll('.run')].map((b) => {
      const low = b.parentElement.classList.contains('low');
      return b.animate(way(low), { duration: lap, iterations: Infinity, delay: -gone - (low !== b.classList.contains('b') ? lap / 2 : 0) });
    });
  };
  run.size = new ResizeObserver(lay);
  run.size.observe(host);
  lay();
}

function stop(there = false) {
  if (!run) return;
  const { el, size, host } = run;
  run = null;
  size.disconnect();
  // (it fades where it is, browser.css, then goes; the page is there: its whole edge lights up, and goes out)
  el.classList.add('done');
  setTimeout(() => el.remove(), 320);
  if (!there) return;
  const lit = h('div.load-there', { 'aria-hidden': 'true' });
  lit.addEventListener('animationend', () => lit.remove());
  host.append(lit);
}

// The light where it belongs, or none. The page it's for doesn't have the bar over it as well ("lit").
function sync() {
  const t = activeTab();
  const host = t && t.loading && wanted() ? hostEl() : null;
  for (const el of document.querySelectorAll('.pane.lit')) if (!host || !t.pane || el !== t.pane.el) el.classList.remove('lit');
  if (host && t.pane) t.pane.el.classList.add('lit');
  if (run && run.host === host && run.tab === t) return;
  stop(!!run && run.tab === t && !t.loading && !t.error && !t.crashed);
  clearTimeout(soon);
  if (!host) return;
  // (from when it began to load: a tab gone to while its page loads has it at once)
  const since = t.loadingSince ? performance.now() - t.loadingSince : 0;
  if (since >= MOMENT) start(host, t);
  else soon = setTimeout(() => { const el = activeTab() === t && t.loading && wanted() ? hostEl() : null; if (el && !run) start(el, t); }, MOMENT - since);
}

export function init() {
  on('tab', (t, patch) => {
    if (!('loading' in patch)) return;
    if (!t.loading) t.loadingSince = 0; else if (!t.loadingSince) t.loadingSince = performance.now();
    if (t === activeTab()) sync();
  });
  for (const ev of ['active', 'workspace', 'settings', 'toolbar-built']) on(ev, sync);
  // (the top bar coming out or going in, with a page loading)
  new MutationObserver(() => { if (run || (activeTab() || {}).loading) sync(); }).observe(root, { attributes: true, attributeFilter: ['class'] });
}
