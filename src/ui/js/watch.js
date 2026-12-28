// Bifrost browser UI — pages you watch (main/watch.js does the watching). "Tell me when this changes": you point at a part of
// the page (point.js), or take all of it, and say what to be told of; meanwhile Bifrost has already had a first look at it
// by itself, so what it can't see is said before you rely on it. Then the bell in the address bar on such a page, and the one
// on the toolbar when something changed that you haven't seen. (Read in the first time it's needed: main.js, commands.js.)
import { S, on, emit, activeTab, peekTab, setting } from './state.js';
import { h, timeAgo, faviconEl } from './util.js';
import { icon } from './icons.js';
import { popover, showMenu } from './menus.js';
import { toast } from './prompts.js';
import { lap } from '/_/common/light.js';
import * as V from './views.js';
import { point, say, end, draw, pointing } from './point.js';
import { W, wantForm, everySelect, change, needs, pickable, going, wants } from '/_/common/watch-box.js';

const wb = window.wb;
const web = (t) => !!t && /^https?:/i.test(t.url || '');
const bare = window.WBDefaults.pageOf;
const low = (t) => t.charAt(0).toLowerCase() + t.slice(1);
const openList = () => emit('command', 'openWatching');

// ---------------------------------------------------------------- picking it
// marked: words you've marked in the page: the part they're in. instead: one that's watched, whose part is picked again.
// now: what's at fx, fy is it, without another click.
export async function start(tab, { fx, fy, now = false, marked = false, instead = 0 } = {}) {
  if (S.isPrivate) { toast({ text: 'A private window keeps nothing, so it can’t watch pages', iconName: 'bell', timeout: 3500 }); return; }
  if (!web(tab) || !tab.wv) { toast({ text: 'Bifrost can watch pages on the web', iconName: 'bell', timeout: 2500 }); return; }
  const ask = (what, a, b) => V.guest(tab, 'watch', { do: what, a, b });
  const first = await ask('start').catch(() => null);
  if (!first) { toast({ text: 'This page can’t be read, so it can’t be watched', iconName: 'bell', timeout: 3000 }); return; }
  // (a file, or a page that draws its words as a picture: there's no part of it to point at)
  if (first.file) { const got = await V.guest(tab, 'watchFile').catch(() => null); if (got) box(tab, got, { instead }); return; }
  if (first.whole) { const got = await ask('page').catch(() => null); if (got) box(tab, got, { instead }); return; }
  const whole = h('button.btn.small', { type: 'button', onclick: () => all() }, 'All of the page');
  const c = await point(tab, {
    fx, fy, name: 'watch', says: instead ? 'Click the part to watch' : 'Click what to watch', label: 'Watch: click the part of this page to be told about', extra: [whole], done: 'Cancel',
    ask: (what, a, b) => (what === 'start' ? Promise.resolve(true) : what === 'end' ? Promise.resolve(null) : ask(what, a, b)),
    keys: (e) => { if (e.key.toLowerCase() !== 'w') return false; all(); return true; },
    take: (got) => {
      if (!got || got.empty) { c.says.textContent = got ? 'There’s nothing to read there' : 'Click what to watch'; return; }
      choose(got, c.main);
    },
  });
  if (!c) return;
  const choose = (got, anchor) => {
    c.held = true;
    c.pane.classList.add('held');   // (still, from here on: the box opens at it)
    c.main.getBoundingClientRect();
    const wider = got.kind === 'part' && !got.frame ? async (by) => { const st = await ask('wider', by).catch(() => null); if (!st || !st.box || pointing() !== c) return null; draw(c, st); return ask('take').catch(() => null); } : null;
    box(tab, got, { anchor, instead, wider, closed: (added, reason) => { if (pointing() !== c) return; if (added || reason === 'escape') { end(); return; } c.held = false; c.pane.classList.remove('held'); c.pane.focus({ preventScroll: true }); } });
  };
  async function all() { if (c.held) return; const got = await ask('page').catch(() => null); if (got && pointing() === c && !c.held) { c.main.classList.add('off'); choose(got, c.tip); } }
  if (marked) { const st = await ask('marked').catch(() => null); if (pointing() !== c) return; if (st && st.box) { c.at = [st.box[0], st.box[1]]; draw(c, st); now = true; } }
  if (now) say({ do: 'take' });
}

// ---------------------------------------------------------------- what to be told of
// got: what was picked (main/watch.js call). wider(by): a bigger or a smaller part, picked instead.
let open = null;
function box(tab, got, { anchor = null, closed = () => {}, wider = null, instead = 0 } = {}) {
  if (open) open.close();
  const was = instead ? (S.watches || []).find((x) => x.id === instead) : null;
  const usual = () => String(was ? was.every : setting('watching.every') || 15);
  let live = usual() === '0', seen = null, added = false, shut = false;
  const ask = wantForm(got, was && was.want, () => draw());
  const every = everySelect(usual(), got.kind !== 'file');
  every.addEventListener('change', () => { live = every.value === '0'; draw(); });
  const size = (by, name, label) => h('button.icon-btn', { type: 'button', title: label, 'aria-label': label, onclick: async (e) => {
    e.currentTarget.blur();
    const next = await wider(by);
    if (!next || !next.id) return;
    // (no more in it than there was)
    const same = next.text && next.text === got.text;
    wb.invoke('watch:drop', same ? next.id : got.id).catch(() => {});
    if (same) return;
    got = next; seen = null; every.value = usual(); live = every.value === '0';
    ask.offer(got); draw(); tryOut();
    if (open) open.reposition();
  } }, icon(name));
  const state = h('div.wt-state', { role: 'status' });
  const go = h('button.btn.primary.wt-go', { type: 'submit' }, 'Watch');
  const main = h('form.wt', { onsubmit: (e) => { e.preventDefault(); add(); } },
    h('div.wt-what', null, ask.quote, wider ? h('div.wt-size', null, size(1, 'plus', 'A bigger part'), size(-1, 'minus', 'A smaller part')) : null),
    h('div.wt-when', null, h('b', null, 'Tell me when'), ask.list),
    h('div.wt-row', null, h('span', null, 'Look'), every), state,
    h('div.wt-foot', null, S.watches && S.watches.length ? null : h('small', null, 'Bifrost looks while it’s open.'), go));

  const why = () => (seen && !seen.ok && !live ? seen.says || ['The page can’t be read', ''] : null);
  function draw() {
    const bad = why();
    state.className = 'wt-state' + (bad ? ' bad' : seen && !live ? ' ok' : '');
    if (live) state.replaceChildren(icon('eye'), h('span', null, (seen && !seen.ok ? `${(seen.says || [''])[0]}. So it’s watched` : 'It’s watched') + ' in this tab, as it changes there: keep it open.'));
    else if (!seen) state.replaceChildren(h('span.spinner'), h('span', null, 'Seeing whether Bifrost can read it by itself…'));
    else if (bad) state.replaceChildren(icon('warn'), h('span', null, bad.filter(Boolean).join('. ').replace(/([^.])$/, '$1.')));
    else state.replaceChildren(icon('check'), h('span', null, seen.text ? `By itself, Bifrost sees “${seen.text}” there.` : 'Bifrost can read it by itself, so this tab can be closed.'));
    go.disabled = !!bad;
  }
  // (what can't be seen from outside this tab can be watched in it)
  const inTab = (reason) => got.kind !== 'file' && !['down', 'offline', 'busy', 'missing', 'full', 'gone'].includes(reason);
  function settle(r) {
    if (seen || !r) return;
    seen = r;
    if (!r.ok && inTab(r.why)) { live = true; every.value = '0'; }
    draw();
  }
  function tryOut() { const id = got.id; wb.invoke('watch:try', id).then((r) => { if (got.id === id) settle(r); }, () => { if (got.id === id) settle({ ok: false }); }); }
  // Said is done: the box goes, and its first look, if that's still on, goes on without it.
  async function add() {
    const want = ask.value(), often = Number(every.value);
    if (!want || added || why()) return;
    added = true;
    if (!shut) pop.close('added');
    let wait = null;
    const slow = setTimeout(() => { wait = toast({ text: `Bifrost is having a first look at ${W.clip(got.title, 40)}…`, iconName: 'bell', timeout: 60000 }); }, 600);
    const go = (n) => wb.invoke('watch:add', got.id, { want, every: n, instead }).catch(() => null);
    let r = await go(often);
    // (it can't be read from outside this tab: then it's watched in it)
    const here = !!r && !r.ok && often > 0 && inTab(r.why);
    if (here) r = await go(0);
    clearTimeout(slow);
    if (wait) wait.dismiss();
    if (!r || !r.ok) {
      wb.invoke('watch:drop', got.id).catch(() => {});
      toast({ text: `Couldn’t watch it: ${low(((r && r.says) || ['the page can’t be read'])[0])}`, iconName: 'warn', timeout: 7000 });
      return;
    }
    const what = got.text ? `“${W.clip(got.text, 40)}”` : W.clip(got.title, 50);
    toast({ text: here ? `Bifrost can’t read ${what} by itself, so it’s watched in this tab: keep it open.` : `Watching ${what}. You’ll be told ${W.wantText(want, want.s)}.`, iconName: 'bell', timeout: here ? 9000 : 6000, actions: [{ label: 'What’s watched', action: openList }] });
    setTimeout(() => { const b = document.querySelector('.addr-btn.watchb'); if (b && b.getClientRects().length) lap(b, null, { area: 'toasts', duration: 900 }); }, 260);
  }
  draw();
  const shown = (el) => el && el.isConnected && el.getClientRects().length;
  if (!shown(anchor)) anchor = [document.querySelector('.addr-btn.watchb:not([hidden])'), document.querySelector('.addr-btn.star'), document.querySelector('.title-pill')].find(shown) || null;
  const pop = popover(main, anchor ? { anchor, side: 'bottom', align: anchor.closest('.zap') ? 'start' : 'end' } : { x: window.innerWidth / 2 - 160, y: 90 }, { className: 'wt-pop', focus: false, onClose: (reason) => {
    shut = true;
    if (open === pop) open = null;
    if (!added) wb.invoke('watch:drop', got.id).catch(() => {});
    closed(added, reason);
  } });
  open = pop;
  requestAnimationFrame(() => go.focus({ preventScroll: true, focusVisible: false }));
  tryOut();
  return pop;
}

// ---------------------------------------------------------------- one that's watched
function menu(w, at) {
  showMenu([
    { label: 'Look now', icon: 'reload', disabled: w.busy, action: () => lookNow(w) },
    { label: 'Change what to be told of…', icon: 'sliders', action: () => change(w, document.querySelector('[data-tb="watching"]:not([hidden])')) },
    pickable(w) ? { label: pickable(w) + '…', icon: 'edit', action: () => again(w.id) } : null,
    { label: w.paused ? 'Go on watching' : 'Pause', icon: w.paused ? 'play' : 'pause', action: () => wb.invoke('watch:set', w.id, { paused: !w.paused }).catch(() => {}) },
    '-',
    { label: 'Stop watching', icon: 'trash', action: () => remove(w) },
  ].filter(Boolean), at);
}
async function lookNow(w) {
  const r = await wb.invoke('watch:now', w.id).catch(() => null);
  if (!r) return;
  if (r.changed) return;   // (it's been told already)
  toast({ text: r.state !== 'ok' && W.WHY[r.state] ? W.WHY[r.state][0] : `Nothing’s changed on ${W.clip(w.title, 40)}`, iconName: r.state !== 'ok' ? 'warn' : 'check', timeout: 3000 });
}
async function remove(w) {
  if (!await wb.invoke('watch:remove', w.id).catch(() => null)) return;
  toast({ text: `Stopped watching ${W.clip(w.title, 40)}`, iconName: 'bell', timeout: 7000, actions: [{ label: 'Undo', action: () => wb.invoke('watch:undo', w.id).catch(() => {}) }] });
}
// (its page first, in front, then the part of it)
export async function again(id) {
  const w = (S.watches || []).find((x) => x.id === id);
  if (!w) return;
  await wb.invoke('watch:open', w.id, 0).catch(() => null);
  const t = activeTab();
  if (t && bare(t.url) === bare(w.url)) start(t, { instead: w.id });
}

function row(w, close) {
  const news = w.unseen ? w.last : null, bad = needs(w);
  const el = h('div.wl-row' + (news ? '.news' : bad ? '.bad' : ''), { role: 'button', tabIndex: 0, dataset: { id: w.id } },
    faviconEl(w.url, '', icon, 'fav'),
    h('div.wl-main', null, h('div.wl-title', { title: w.title }, w.title),
      news ? h('div.wl-news.new', null, news.text.map((x) => h('div', null, W.clip(x, 90)))) : h('div.wl-now', null, w.now || (w.kind === 'page' ? 'All of the page' : w.kind === 'file' ? 'The file' : '')),
      h('div.wl-sub', null, news ? timeAgo(news.time) + (w.unseen > 1 ? ` · ${w.unseen} changes` : '') : going(w))),
    h('button.icon-btn', { type: 'button', title: 'More', 'aria-label': 'More', onclick: (e) => { e.stopPropagation(); menu(w, { anchor: e.currentTarget, side: 'bottom', align: 'end' }); } }, icon('dotsH')));
  const go = () => { close(); wb.invoke('watch:open', w.id, news ? news.id : 0).catch(() => {}); };
  el.addEventListener('click', go);
  el.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === el) { e.preventDefault(); go(); } });
  return el;
}

// The bell's list, on the toolbar: what's changed first.
let listed = null;
export function showList(anchor) {
  if (listed) { listed.pop.close(); return; }
  const body = h('div.wl');
  const close = () => { if (listed) listed.pop.close(); };
  const fill = () => {
    const all = (S.watches || []).slice().sort((a, b) => (b.unseen > 0) - (a.unseen > 0) || needs(b) - needs(a) || ((b.last && b.last.time) || b.created) - ((a.last && a.last.time) || a.created));
    body.replaceChildren(
      h('div.wl-head', null, h('b', null, 'Watching'), all.some((w) => w.unseen) ? h('button.btn.small', { type: 'button', onclick: () => wb.invoke('watch:seen', 'all').catch(() => {}) }, 'All seen') : null),
      h('div.wl-list', null, all.length ? all.slice(0, 8).map((w) => row(w, close)) : h('p.dl-empty', null, 'Nothing’s being watched')),
      h('button.dl-all', { type: 'button', onclick: () => { close(); openList(); } }, all.length > 8 ? `All ${all.length} pages` : 'Pages you’re watching', icon('chevronRight')));
  };
  fill();
  const tick = setInterval(fill, 30e3);   // (its ages)
  const pop = popover(body, anchor ? { anchor, side: 'bottom', align: 'end' } : { x: window.innerWidth - 400, y: 60 }, { className: 'wl-pop', onClose: () => { clearInterval(tick); listed = null; } });
  listed = { pop, fill };
}

// The bell in the address bar, on a page that's watched: how it's going, and changing or stopping it.
let about = null;
export function showPage(tab, anchor) {
  if (about) { about.pop.close(); return; }
  const url = bare(tab && tab.url), body = h('div.wl.here');
  const close = () => { if (about) about.pop.close(); };
  const fill = () => {
    const mine = (S.watches || []).filter((w) => bare(w.url) === url);
    if (!mine.length) { close(); return; }
    body.replaceChildren(h('div.wl-head', null, h('b', null, 'Watching this page'), h('button.btn.small', { type: 'button', onclick: () => { close(); start(tab); } }, icon('plus'), 'Another part')),
      ...mine.map((w) => h('div.wl-here' + (needs(w) ? '.bad' : ''), null,
        h('blockquote' + (w.now ? '' : '.of'), null, w.now || (w.kind === 'page' ? 'All of the page' : w.kind === 'file' ? 'The file' : 'It isn’t on the page now')),
        h('p', null, wants(w) + '. ' + going(w).replace(/([^.…])$/, '$1.') + (needs(w) && W.WHY[w.state][1] ? ' ' + W.WHY[w.state][1] : '')),
        h('div.wl-do', null,
          h('button.btn.small', { type: 'button', disabled: w.busy, onclick: () => lookNow(w) }, 'Look now'),
          h('button.btn.small', { type: 'button', onclick: () => { close(); change(w, anchor); } }, 'Change…'),
          h('button.btn.small', { type: 'button', onclick: () => remove(w) }, 'Stop')))));
  };
  const tick = setInterval(fill, 30e3);
  const pop = popover(body, { anchor, side: 'bottom', align: 'end' }, { className: 'wl-pop', onClose: () => { clearInterval(tick); about = null; } });
  about = { pop, fill };
  fill();
}

// ---------------------------------------------------------------- keeping up
let told = '';
export function take(list) {
  S.watches = Array.isArray(list) ? list : [];
  emit('watches');
  if (listed) listed.fill();
  if (about) about.fill();
  // (it's on screen: you've seen it)
  seenHere();
}
// A page that changed, in front of you, loaded since: nothing left to tell.
function seenHere() {
  const t = activeTab();
  if (!t || !S.focused || !S.watches) return;
  for (const w of S.watches) if (w.unseen && w.last && t.loadedAt > w.last.time && bare(t.url) === bare(w.url)) { const k = w.id + ':' + w.last.id; if (told !== k) { told = k; wb.invoke('watch:seen', w.id).catch(() => {}); } }
}
on('active', seenHere);
on('navigated', (t) => { t.loadedAt = Date.now(); if (t === activeTab() || t === peekTab()) seenHere(); });
// A tab that's watched in itself, closed: it waits for the page to be open again.
on('tab-closing', (t) => {
  const w = (S.watches || []).find((x) => x.every === 0 && !x.paused && bare(x.url) === bare(t.url));
  if (w && !S.tabs.some((o) => o !== t && bare(o.url) === bare(w.url))) toast({ text: `${W.clip(w.title, 40)} was watched in that tab. It goes on once the page is open again.`, iconName: 'bell', timeout: 6000 });
});
