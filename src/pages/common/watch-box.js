// Bifrost — pages you watch: what the window (ui/js/watch.js) and the Watching page share. What to be told of ("Anything in
// it changes", "It goes below $100"…) as a form, changing that later, and how one that's watched is doing, in words.
import { h, anim, dur, timeAgo } from './util.js';
import { popover } from './menus.js';
import '/_/shared/watch-text.js';

export const W = window.WBWatch;
const wb = window.wb;

// (its styles, read in with it)
await new Promise((done) => {
  if ([...document.styleSheets].some((s) => String(s.href).endsWith('/_/common/watch.css'))) { done(); return; }
  document.head.append(h('link', { rel: 'stylesheet', href: '/_/common/watch.css', onload: done, onerror: done }));
});

let forms = 0;
// got: { kind, text, number, waiting, picture }; want: what it is now. Answers { list, quote, offer(got), value() }.
export function wantForm(got, was = null, changed = () => {}) {
  const want = Object.assign({ type: 'any' }, was), name = 'wt' + ++forms;
  let opts = [], made = false, way = want.type === 'above' ? 'above' : 'below';
  if (want.type === 'above') want.type = 'below';
  const choose = (type) => { want.type = type; for (const o of opts) { o.r.checked = o.type === type; o.el.classList.toggle('on', o.type === type); } if (made) changed(); };
  const opt = (type, ...said) => {
    const r = h('input', { type: 'radio', name, value: type }), el = h('label.wt-opt', { dataset: { type } }, r, h('span.wt-dot'), h('span.wt-say', null, ...said));
    const f = el.querySelector('input.field');
    // (typing in it, or its button, means it)
    el.addEventListener('focusin', (e) => { if (e.target === r || want.type === type) return; choose(type); if (e.target === f) requestAnimationFrame(() => f.select()); });
    r.addEventListener('change', () => { choose(type); if (f) { f.focus({ preventScroll: true }); f.select(); } });
    opts.push({ type, r, el });
    return el;
  };
  const field = (value, label, placeholder = '') => h('input.field.wt-field', { type: 'text', spellcheck: 'false', value, placeholder, 'aria-label': label });
  const says = field(want.type === 'says' ? want.text : '', 'Words that turn up');
  const gone = field(want.type === 'unsays' ? want.text : got.waiting || '', 'Words that go', 'Sold out');
  const limit = field(want.type === 'below' && want.s ? want.s : got.number ? got.number.s : '', 'Amount');
  limit.classList.add('wt-num');
  const flip = h('button.wt-way', { type: 'button', title: 'Below or above', onclick: () => { way = way === 'below' ? 'above' : 'below'; flip.textContent = way; } }, way);
  const list = h('div.wt-opts', { role: 'radiogroup', 'aria-label': 'Tell me when' }), quote = h('blockquote');
  // What can be told of what's picked: there's only a number to go below where there's a number.
  const offer = (now) => {
    if (now !== got) { got = now; if (!was) { limit.value = got.number ? got.number.s : ''; gone.value = got.waiting || ''; } }
    const page = got.kind === 'page', file = got.kind === 'file', pic = !!got.picture, words = !file && !pic, numeric = !page && words && (got.number || (was && want.type === 'below'));
    if ((want.type === 'below' && !numeric) || (!words && want.type !== 'any')) want.type = 'any';
    says.placeholder = page ? 'Round 4' : 'In stock';
    opts = [];
    list.replaceChildren(...[
      opt('any', page ? 'Anything on it changes' : file ? 'It’s a different file' : pic ? 'It’s a different picture' : 'Anything in it changes'),
      numeric ? opt('below', 'It goes ', flip, limit) : null,
      words ? opt('says', 'It says', says) : null,
      words ? opt('unsays', 'It stops saying', gone) : null].filter(Boolean));
    choose(want.type);
    quote.className = page || file || pic ? 'of' : '';
    quote.textContent = page ? 'All of the page' : file ? 'The file' : pic ? 'The picture' : got.text;
    quote.title = got.text || '';
  };
  // What it comes to; null, with the place to fill in shown, when there's something missing.
  const value = () => {
    const missing = (f) => { f.focus(); if (anim('buttons')) f.animate([{ transform: 'none' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: dur(220) }); return null; };
    if (want.type === 'below') { const n = W.number(limit.value); return n ? { type: way, n: n.v, s: limit.value.trim() } : missing(limit); }
    if (want.type === 'says' || want.type === 'unsays') { const f = want.type === 'says' ? says : gone; return f.value.trim() ? { type: want.type, text: f.value.trim() } : missing(f); }
    return { type: 'any' };
  };
  offer(got);
  made = true;
  return { list, quote, offer, value };
}

// live: it can be watched in its tab; only: nowhere else.
export function everySelect(value, live = true, only = false) {
  const el = h('select.field.wt-every', { 'aria-label': 'How often to look' }, W.EVERY.filter(([m]) => (m === 0 ? live : !only)).map(([m, label]) => h('option', { value: m }, label)));
  el.value = String(value);
  return el;
}

// Changing what one that's watched tells you of, and how often it's looked at.
export function change(w, anchor) {
  const ask = wantForm({ kind: w.kind, text: w.now, number: w.number, waiting: W.waiting(w.now), picture: w.picture }, w.want);
  const every = everySelect(w.every, w.kind !== 'file', w.tabOnly);
  const save = h('button.btn.primary.wt-go', { type: 'submit' }, 'Save');
  const main = h('form.wt', { onsubmit: async (e) => {
    e.preventDefault();
    const want = ask.value();
    if (!want) return;
    await wb.invoke('watch:set', w.id, { want, every: Number(every.value) }).catch(() => null);
    pop.close('saved');
  } }, h('div.wt-what', null, ask.quote), h('div.wt-when', null, h('b', null, 'Tell me when'), ask.list), h('div.wt-row', null, h('span', null, 'Look'), every), h('div.wt-foot', null, save));
  const pop = popover(main, anchor && anchor.isConnected ? { anchor, side: 'bottom', align: 'end' } : { x: window.innerWidth / 2 - 160, y: 90 }, { className: 'wt-pop', focus: false });
  requestAnimationFrame(() => save.focus({ preventScroll: true, focusVisible: false }));
  return pop;
}

// ---------------------------------------------------------------- how one is doing
// It wants something of you: signing in, picking it again.
export const needs = (w) => !w.paused && ['signin', 'human', 'missing', 'lost', 'refused', 'restless'].includes(w.state);
// Whether its part is better picked again (it's gone, or never the same; or there's always something new on a whole page),
// and what that's called.
export const pickable = (w) => (w.paused || w.kind === 'file' ? '' : ['missing', 'lost', 'restless'].includes(w.state) ? 'Pick it again' : w.often ? 'Pick a part of it' : '');
export function going(w) {
  if (w.paused) return 'Paused';
  if (w.busy) return 'Looking…';
  if (w.state !== 'ok' && W.WHY[w.state]) return W.WHY[w.state][0];
  if (w.every === 0) return 'Watched in its tab';
  const now = Date.now(), mins = Math.max(1, Math.round((w.next - now) / 60e3));
  return `Looked ${timeAgo(w.looked)}${w.next > now ? `, again in ${mins < 60 ? `${mins} min` : `${Math.round(mins / 60)} h`}` : ''}`;
}
export const wants = (w) => `Tells you ${W.wantText(w.want, w.want && w.want.s)}`;
