// Bifrost — History: every visit, grouped by day, searchable, with bulk delete; and your tabs as they were (tabs.js).
import { boot, wb, h, icon, faviconEl, displayUrl, hostOf, debounce, showMenu, confirmDialog, toast, openUrl, command, timeAgo, copyLink, segmented } from '/_/common/page.js';
import * as Then from './tabs.js';

const PAGE = 150;
let rows = [];          // loaded visits
let before = null;      // paging cursor
let loading = false;
let done = false;
const selected = new Set();   // the visits' ids
let shown = [];         // the rows: a visit each, or a search with every time you made it that day
let list, search, bulk, countEl, remote, clear, tabs, seg;
let view = 'pages';   // or 'tabs'
let devices = new Map();   // sync: computer id → name (visits from your other computers say where they were)

const { dayLabel } = Then;

function build() {
  search = h('input.field', { type: 'search', placeholder: 'Search history', spellcheck: 'false', autofocus: true });
  countEl = h('span.chip.accent');
  bulk = h('div.bulk', { hidden: true }, countEl,
    h('button.btn.small', { type: 'button', onclick: () => { selected.clear(); render(); } }, 'Cancel'),
    h('button.btn.small.danger', { type: 'button', onclick: removeSelected }, icon('trash'), 'Remove'));
  list = h('div.hist');
  remote = h('div.hist.remote', { hidden: true });
  tabs = Then.build();
  tabs.hidden = true;
  seg = segmented([['pages', 'Pages', icon('clock')], ['tabs', 'Tabs', icon('layers')]], view, (v) => { history.replaceState(null, '', v === 'tabs' ? '#tabs' : '#'); show(v); });
  clear = h('button.btn', { type: 'button', onclick: () => command('openSettings', { section: 'clear' }) }, icon('trash'), 'Clear browsing data…');
  document.body.append(h('div.pg', null,
    h('header.pg-head', null,
      h('h1.pg-title', null, h('span.pg-ico', null, icon('clock')), 'History'),
      seg,
      h('div.pg-spacer'),
      bulk,
      h('label.pg-search', null, icon('search'), search),
      clear),
    remote,
    list,
    tabs));
  search.addEventListener('input', debounce(() => { if (view === 'tabs') Then.find(search.value); else { reload(); drawRemote(); } }, 150));
  window.addEventListener('scroll', () => { if (view === 'pages' && window.innerHeight + window.scrollY > document.body.scrollHeight - 600) more(); }, { passive: true });
}

// The pages you visited, or the tabs you had.
function show(v) {
  view = v;
  const t = v === 'tabs';
  seg.choose(v);
  tabs.hidden = !t; list.hidden = t; bulk.hidden = t || !selected.size;
  search.placeholder = t ? 'Search the tabs you had' : 'Search history';
  if (t) { remote.hidden = true; Then.find(search.value); } else { drawRemote(); reload(); }
}

async function reload() {
  rows = []; before = null; done = false; selected.clear();
  await more(true);
}

async function more(reset = false) {
  if (loading || (done && !reset)) return;
  loading = true;
  const got = await wb.invoke('history:visits', { text: search.value.trim(), before: before || Date.now() + 1, limit: PAGE }).catch(() => []);
  loading = false;
  rows = reset ? got : rows.concat(got);
  if (got.length) before = got[got.length - 1].time;
  done = got.length < PAGE;
  render();
}

// A search you made several times in a day is one row, where the last time was: { v, ids: its visits, times: when it was made }.
// (Its next pages are in it too, but aren't another time, nor where the row goes.)
function grouped(list) {
  const out = [], seen = new Map();
  for (const v of list) {
    const key = v.search ? `${dayLabel(v.time)}|${v.source || ''}|${v.search}` : null, g = key && seen.get(key);
    if (g) {
      g.ids.push(v.id);
      if (!v.next) { g.times.push(v.time); if (g.v.next) g.v = Object.assign({}, v, { time: g.v.time }); }
      continue;
    }
    const row = { v, ids: [v.id], times: v.next ? [] : [v.time] };
    if (key) seen.set(key, row);
    out.push(row);
  }
  return out;
}
const isSelected = (g) => g.ids.some((id) => selected.has(id));
function count() {
  countEl.textContent = shown.filter(isSelected).length + ' selected';
  bulk.hidden = !selected.size || view === 'tabs';
}

function render() {
  shown = grouped(rows);
  // (more of a search that's selected may have been read since)
  for (const g of shown) if (g.ids.length > 1 && isSelected(g)) for (const id of g.ids) selected.add(id);
  count();
  if (!rows.length) {
    list.replaceChildren(h('div.empty-state', null, icon('clock'), h('div', null, search.value ? 'Nothing in your history matches.' : 'Pages you visit show up here.')));
    return;
  }
  const out = [];
  let day = '';
  for (const g of shown) {
    const d = dayLabel(g.v.time);
    if (d !== day) { day = d; out.push(h('div.card-title.day', null, d)); }
    out.push(item(g));
  }
  if (!done) out.push(h('div.more', null, h('button.btn.small', { type: 'button', onclick: () => more() }, 'Load more')));
  list.replaceChildren(...out);
}

const clock = (t) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const removeVisits = async (ids) => { for (const id of ids) await wb.invoke('history:delete-visit', id).catch(() => {}); };
function item(g) {
  const { v, ids } = g, many = ids.length > 1;
  const cb = h('input.hcheck', { type: 'checkbox', checked: isSelected(g), title: 'Select' });
  cb.addEventListener('change', () => { for (const id of ids) if (cb.checked) selected.add(id); else selected.delete(id); count(); row.classList.toggle('sel', cb.checked); });
  const time = clock(v.time);
  const link = h('a.li-main', { href: v.url, title: v.url }, h('span.li-title', null, v.title || displayUrl(v.url)), h('span.li-sub', null, hostOf(v.url).replace(/^www\./, '') || displayUrl(v.url)));
  const from = v.source ? h('span.chip.from', { title: 'Visited on ' + (devices.get(v.source) || 'another computer') }, icon('laptop'), devices.get(v.source) || 'Another computer') : null;
  const again = g.times.length > 1 ? h('span.chip.times', { title: 'Searched at ' + g.times.map(clock).filter((t, i, l) => l.indexOf(t) === i).reverse().join(', ') }, `${g.times.length} times`) : null;
  const row = h('div.li' + (isSelected(g) ? '.sel' : ''), null, cb, h('span.li-meta.time', null, time), faviconEl(v.url, v.favicon, icon, 'fav', { hi: true }), link, again, from,
    h('div.li-actions', null,
      h('button.icon-btn', { type: 'button', title: 'More from this site', onclick: () => { search.value = hostOf(v.url).replace(/^www\./, ''); reload(); } }, icon('search')),
      h('button.icon-btn', { type: 'button', title: 'Remove from history', onclick: async () => { await removeVisits(ids); rows = rows.filter((r) => !ids.includes(r.id)); shown = shown.filter((x) => x !== g); row.remove(); } }, icon('close'))));
  row.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    showMenu([
      { label: 'Open in new tab', icon: 'plus', action: () => openUrl(v.url, { background: true }) },
      { label: 'Open in new window', icon: 'window', action: () => openUrl(v.url, { newWindow: true }) },
      { label: 'Copy link', icon: 'link', action: () => copyLink(v.url) },
      '-',
      { label: 'More from this site', icon: 'search', action: () => { search.value = hostOf(v.url).replace(/^www\./, ''); reload(); } },
      { label: many ? `Remove these ${ids.length} visits` : 'Remove this visit', icon: 'close', action: async () => { await removeVisits(ids); reload(); } },
      { label: v.search ? 'Remove this search from every day' : 'Remove every visit to this page', icon: 'trash', danger: true, action: async () => { await wb.invoke('history:delete-url', v.url); reload(); } },
    ], { x: e.clientX, y: e.clientY });
  });
  return row;
}

async function removeSelected() {
  const ids = [...selected], n = shown.filter(isSelected).length;
  if (n > 20 && !(await confirmDialog(`Remove ${n} pages from history?`, { ok: 'Remove', danger: true }))) return;
  await removeVisits(ids);
  toast({ text: `Removed ${n} ${n === 1 ? 'page' : 'pages'}`, iconName: 'trash' });
  reload();
}

// Tabs open on your other computers (sync), above your history.
let remoteTabs = [];
const collapsed = new Set();
function drawRemote() {
  const any = remoteTabs.length && !search.value.trim() && view === 'pages';
  remote.hidden = !any;
  if (!any) return;
  remote.replaceChildren(h('div.card-title.day', null, 'Tabs on your other computers'), ...remoteTabs.map((d) => {
    const tabs = d.windows.flatMap((w) => w.tabs);
    const open = !collapsed.has(d.id);
    const head = h('div.rd-head', null,
      h('button.rd-toggle', { type: 'button', 'aria-expanded': String(open), onclick: () => { if (open) collapsed.add(d.id); else collapsed.delete(d.id); drawRemote(); } },
        icon(open ? 'chevronDown' : 'chevronRight'), icon('laptop'), h('b', null, d.name), h('span.li-sub', null, `${tabs.length} tab${tabs.length === 1 ? '' : 's'} · ${timeAgo(d.updated)}`)),
      tabs.length > 1 ? h('button.rd-all', { type: 'button', title: 'Open all of them in new tabs', onclick: () => { for (const t of tabs) openUrl(t.url, { background: true }); } }, 'Open all') : null);
    const rows = open ? tabs.map((t) => {
      const link = h('a.li-main', { href: t.url, title: t.url }, h('span.li-title', null, t.title || displayUrl(t.url)), h('span.li-sub', null, (hostOf(t.url).replace(/^www\./, '') || displayUrl(t.url)) + (t.space ? ' · ' + t.space : '')));
      const row = h('div.li.rd-tab', null, faviconEl(t.url, t.icon, icon, 'fav', { hi: true }), link);
      row.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        showMenu([
          { label: 'Open in new tab', icon: 'plus', action: () => openUrl(t.url, { background: true }) },
          { label: 'Open in new window', icon: 'window', action: () => openUrl(t.url, { newWindow: true }) },
          { label: 'Copy link', icon: 'link', action: () => copyLink(t.url) },
        ], { x: e.clientX, y: e.clientY });
      });
      return row;
    }) : [];
    return h('div.rd', { dataset: { device: d.id } }, head, ...rows);
  }));
}
async function loadRemote() {
  const [info, tabs] = await Promise.all([wb.invoke('sync:info').catch(() => null), wb.invoke('sync:tabs').catch(() => [])]);
  devices = new Map(((info && info.devices) || []).map((d) => [d.id, d.name]));
  remoteTabs = tabs || [];
  drawRemote();
}

await boot({ title: 'History' });
build();
await loadRemote();
if (location.hash === '#tabs') show('tabs'); else await reload();
window.addEventListener('hashchange', () => { const v = location.hash === '#tabs' ? 'tabs' : 'pages'; if (v !== view) show(v); });
wb.on('tab-history-changed', debounce(() => { if (view === 'tabs') Then.refresh(); }, 300));
wb.on('history-changed', debounce(() => { if (view === 'pages' && !selected.size) reload(); }, 400));
wb.on('sync-changed', debounce(async () => { await loadRemote(); if (view === 'pages' && !selected.size) render(); }, 300));
search.focus();
