// Bifrost — History: your tabs as they were (main/tab-history.js). The times down the side, by day; and what was open at the
// one you pick: its spaces and groups, which of it is open now, and the way to have the rest back.
import { wb, h, icon, get, faviconEl, displayUrl, hostOf, showMenu, toast, openUrl, command, copyLink, highlight } from '/_/common/page.js';
import { glide } from '/_/common/light.js';

let box, rail, detail;
let list = [], text = '', at = null, turn = 0;

const start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
const daysAgo = (ts) => Math.round((start(new Date()) - start(new Date(ts))) / 86400000);
const dateOf = (ts) => { const d = new Date(ts); return d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); };
const clock = (ts) => new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
export function dayLabel(ts) { const n = daysAgo(ts); return n === 0 ? 'Today · ' + dateOf(ts) : n === 1 ? 'Yesterday · ' + dateOf(ts) : dateOf(ts); }
const when = (ts) => { const n = daysAgo(ts); return `${n === 0 ? 'Today' : n === 1 ? 'Yesterday' : dateOf(ts)}, ${clock(ts)}`; };
const tabsOf = (n) => `${n} tab${n === 1 ? '' : 's'}`;

export function build() {
  rail = h('nav.pg-nav.then-rail', { 'aria-label': 'Times' });
  detail = h('div.then', { 'aria-live': 'polite' });
  // Up and down the times with the arrow keys.
  rail.addEventListener('keydown', (e) => {
    const go = { ArrowDown: 1, ArrowUp: -1 }[e.key], b = go && document.activeElement.closest('.then-item');
    if (!b) return;
    const all = [...rail.querySelectorAll('.then-item')], to = all[all.indexOf(b) + go];
    if (to) { e.preventDefault(); to.focus(); to.click(); }
  });
  box = h('div.pg-body.then-body', null, rail, detail);
  return box;
}

export async function find(q) { text = String(q || '').trim(); await refresh(); }
export async function refresh() {
  const n = ++turn;
  const got = await wb.invoke('tabs-then:list', text).catch(() => []);
  if (n !== turn) return;
  list = got;
  if (!list.some((x) => x.id === at)) at = list.length ? list[0].id : null;
  drawRail();
  await open(at, true);
}

function drawRail() {
  box.classList.toggle('single', !list.length);
  rail.hidden = !list.length;
  const out = [];
  let day = null;
  for (const x of list) {
    const d = daysAgo(x.time);
    if (d !== day) { day = d; out.push(h('div.then-day', null, d === 0 ? 'Today' : d === 1 ? 'Yesterday' : new Date(x.time).toLocaleDateString(undefined, d < 7 ? { weekday: 'long' } : { weekday: 'short', month: 'short', day: 'numeric' }))); }
    out.push(h('button.nav-item.then-item' + (x.id === at ? '.on' : ''), { type: 'button', dataset: { id: x.id }, 'aria-current': x.id === at ? 'true' : undefined, onclick: () => open(x.id) }, h('span', null, clock(x.time)), h('span.then-n', null, text ? `${x.found} found` : tabsOf(x.tabs))));
  }
  rail.replaceChildren(...out);
}

async function open(id, same = false) {
  if (id !== at || !same) {
    const was = rail.querySelector('.then-item.on'), to = rail.querySelector(`.then-item[data-id="${id}"]`);
    at = id;
    if (to && to !== was) { if (was) { was.classList.remove('on'); was.removeAttribute('aria-current'); } to.classList.add('on'); to.setAttribute('aria-current', 'true'); glide(to, was, { pseudo: '::before', area: 'buttons', duration: 170 }); }
  }
  if (id == null) { detail.replaceChildren(empty()); return; }
  const state = await wb.invoke('tabs-then:read', id).catch(() => null);
  if (at !== id) return;
  if (!state) { detail.replaceChildren(empty()); return; }
  draw(state);
  if (!same) window.scrollTo({ top: 0, behavior: 'instant' });
}

function empty() {
  if (get('privacy.tabHistory.enabled') === false) return h('div.empty-state', null, icon('layers'), h('div', null, 'Your tabs aren’t being remembered.'), h('button.btn', { type: 'button', onclick: () => command('openSettings', { section: 'clear' }) }, 'Turn it on in Settings'));
  return h('div.empty-state', null, icon('layers'), h('div', null, text ? 'No tab you had matches.' : 'What you have open is noted every ten minutes while it changes. The first will be here soon.'));
}

async function bring(what, btn) {
  if (btn) btn.disabled = true;
  const r = await wb.invoke('tabs-then:bring', Object.assign({ id: at }, what)).catch(() => null);
  if (btn) btn.disabled = false;
  if (!r) toast({ text: 'They couldn’t be brought back', iconName: 'warn' });
  else if (r.added === 0) toast({ text: 'They’re all open already', iconName: 'info', timeout: 2500 });
  setTimeout(() => open(at, true), 250);
}

function draw(state) {
  const spaces = state.windows.flatMap((w, wi) => w.spaces.map((s, si) => ({ s, wi, si })));
  const tabs = spaces.flatMap((x) => x.s.tabs), missing = tabs.filter((t) => !t.open).length;
  const back = !missing ? h('span.li-sub', null, 'All of them are open') : h('button.btn.primary', { type: 'button', onclick: (e) => bring({}, e.currentTarget) }, icon('rotate'), missing === tabs.length ? 'Bring them back' : `Bring back the ${missing} that ${missing === 1 ? 'isn’t' : 'aren’t'} open`);
  const fresh = h('button.btn', { type: 'button', title: 'With its spaces, groups and split views, next to what you have open', onclick: (e) => bring({ to: 'window' }, e.currentTarget) }, icon('window'), state.windows.length > 1 ? 'Open in new windows' : 'Open in a new window');
  const gone = h('button.icon-btn', { type: 'button', title: 'Forget how they were then', 'aria-label': 'Forget how they were then', onclick: () => wb.invoke('tabs-then:remove', at).catch(() => {}) }, icon('trash'));
  const about = [tabsOf(tabs.length) + (spaces.length > 1 ? ` in ${spaces.length} spaces` : ''), state.windows.length > 1 ? `${state.windows.length} windows` : '', missing && missing < tabs.length ? `${tabs.length - missing} still open` : ''].filter(Boolean).join(', ');
  detail.replaceChildren(
    h('header.then-head', null, h('div', null, h('h2', null, when(state.time)), h('p', null, about)), h('div.then-do', null, back, fresh, gone)),
    ...spaces.map(({ s, wi, si }, i) => {
      const n = s.tabs.filter((t) => !t.open).length;
      const first = si === 0 && state.windows.length > 1 ? h('div.card-title', null, wi === 0 ? 'A window' : 'Another window') : null;
      const head = h('div.then-space', null, h('span.then-ico', { style: s.color ? { '--c': `var(--${s.color}, ${/^#/.test(s.color) ? s.color : 'var(--accent)'})` } : null }, icon(s.icon || 'compass')), h('b', null, s.name || 'Space'), h('span.li-sub', null, tabsOf(s.tabs.length)),
        spaces.length > 1 && n ? h('button.btn.small', { type: 'button', onclick: (e) => bring({ window: wi, space: si }, e.currentTarget) }, n === s.tabs.length ? 'Bring back' : `Bring back ${n}`) : null);
      const rows = [];
      let group = null;
      for (const t of s.tabs) {
        const g = t.group ? t.group.n : null;
        if (g !== group) { group = g; if (t.group) rows.push(h('div.then-group', { style: { '--c': `var(--${t.group.color || 'accent'}, var(--accent))` } }, t.group.title || 'Group')); }
        rows.push(row(t));
      }
      return h('section' + (i ? '.then-more' : ''), null, first, head, h('div.list', null, rows));
    }));
}

function row(t) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean), name = t.title || displayUrl(t.url), hay = (t.title + ' ' + t.url).toLowerCase();
  const hit = words.length && words.every((w) => hay.includes(w));
  const el = h('div.li.then-tab' + (t.group ? '.grouped' : '') + (words.length && !hit ? '.miss' : ''), t.group ? { style: { '--c': `var(--${t.group.color || 'accent'}, var(--accent))` } } : null,
    faviconEl(t.url, t.favicon, icon, 'fav', { hi: true }),
    h('a.li-main', { href: t.url, title: t.url }, h('span.li-title', null, hit ? highlight(name, words) : name), h('span.li-sub', null, hostOf(t.url).replace(/^www\./, '') || displayUrl(t.url))),
    t.pinned ? h('span.then-pin', { title: 'Was pinned' }, icon('pin')) : null, t.split ? h('span.then-pin', { title: 'Was side by side with another' }, icon('split')) : null,
    t.open ? h('span.chip', null, 'Open') : h('div.li-actions', null, h('button.icon-btn', { type: 'button', title: 'Open in a new tab', 'aria-label': 'Open in a new tab', onclick: () => { openUrl(t.url, { background: true }); setTimeout(() => open(at, true), 400); } }, icon('plus'))));
  el.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    showMenu([
      { label: 'Open in new tab', icon: 'plus', action: () => openUrl(t.url, { background: true }) },
      { label: 'Open in new window', icon: 'window', action: () => openUrl(t.url, { newWindow: true }) },
      { label: 'Copy link', icon: 'link', action: () => copyLink(t.url) },
    ], { x: e.clientX, y: e.clientY });
  });
  return el;
}
