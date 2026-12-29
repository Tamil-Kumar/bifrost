// Bifrost browser UI — the result list shared by the launcher and the address bar, the search
// requests behind it, and what happens when a result is chosen.
import { S, emit, activeTab, setting, tabById, accelFor } from './state.js';
import { h, highlight, displayUrl, faviconEl, copyText, keycaps, hostOf } from './util.js';
import { icon, ICONS } from './icons.js';
import { toast } from '/_/common/dialogs.js';
import { glide } from '/_/common/light.js';
import * as T from './tabs.js';
import * as V from './views.js';

const graphs = () => import('./graph.js');   // (read in with the first equation)

const wb = window.wb;

const GLYPH = { bookmark: 'star', history: 'clock', tab: 'window', suggestion: 'search', search: 'search', engine: 'search', url: 'globe', command: 'bolt',
  answer: 'calc', closed: 'rotate', remote: 'laptop', download: 'download', space: 'layers', clip: 'link', said: 'text' };
const BADGE = { bookmark: 'Bookmark', history: 'History', tab: 'Switch to tab', suggestion: 'Suggestion', search: 'Search', engine: 'Search', url: 'Open', command: 'Command',
  answer: 'Copy', closed: 'Reopen', remote: 'Other computer', download: 'Download', space: 'Switch to space', clip: 'Copied link', said: 'In the page' };
const PAGES = new Set(['bookmark', 'history', 'tab', 'closed', 'remote', 'said']);   // (results that are a page: its site's icon)

// The window's other spaces, for the launcher to find by name.
function spacesArg() {
  return S.workspaces.filter((w) => w.id !== S.activeWorkspaceId)
    .map((w) => ({ id: w.id, name: w.name || '', icon: w.icon || '', color: w.color || '', tabCount: S.tabs.reduce((n, t) => n + (t.workspaceId === w.id ? 1 : 0), 0) }));
}
const bytes = (n) => (!n ? '' : n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : n < 1073741824 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1073741824).toFixed(2) + ' GB');
// How a download is, under its name.
function downloadLine(it) {
  if (it.exists === false && it.state === 'completed') return 'Deleted from your computer';
  const st = { interrupted: 'Didn’t finish', cancelled: 'Cancelled', progressing: 'Downloading' }[it.state];
  let host = '';
  try { host = new URL(it.url).hostname.replace(/^www\./, ''); } catch { /* none */ }
  return [st, host, bytes(it.size)].filter(Boolean).join(' · ');
}
const CMD_ICON = { Tabs: 'window', Groups: 'tag', Workspaces: 'layers', 'Split view': 'split', Navigation: 'compass', Page: 'file', Window: 'window', Panels: 'sidebar', Pages: 'book', Tools: 'wrench' };

// Two-pass search: the instant in-memory answer, then web suggestions and older history. Settings →
// Launcher → Typing delay holds the first pass until you pause (0: every key); Suggestion delay, the second.
// answers: false, no answer to a sum (the address bar: Enter there searches what you typed, "what is 2+2?" too).
export function makeSearcher(onResults, { answers = true } = {}) {
  let seq = 0, timer = null, typing = null;
  return {
    run(raw) {
      const my = ++seq;
      const act = activeTab();
      const args = { raw, activeWcId: act ? act.wcId : null, spaces: spacesArg(), answers };
      clearTimeout(timer);
      clearTimeout(typing);
      const wait = raw.trim() ? Math.max(0, Math.min(1000, Number(setting('launcher.typingDelayMs')) || 0)) : 0;
      const first = () => wb.invoke('search:query', args).then((r) => { if (my === seq) onResults(r, false, raw); }).catch(() => {});
      if (wait) typing = setTimeout(first, wait); else first();
      if (raw.trim()) {
        timer = setTimeout(() => {
          wb.invoke('search:more', args).then((r) => { if (my === seq) onResults(r, true, raw); }).catch(() => {});
        }, wait + Math.max(0, setting('launcher.suggestDelayMs') ?? 90));
      }
    },
    cancel() { seq++; clearTimeout(timer); clearTimeout(typing); },
    // The first pass for raw, now (no typing delay): for Enter pressed before the results for what's in
    // the box arrived. Resolves to the results, or null if something newer was asked for meanwhile.
    now(raw) {
      const my = ++seq;
      const act = activeTab();
      clearTimeout(timer);
      clearTimeout(typing);
      return wb.invoke('search:query', { raw, activeWcId: act ? act.wcId : null, spaces: spacesArg(), answers }).then((r) => (my === seq ? r : null), () => null);
    },
  };
}

// What a result searches the web for: a suggestion, what you typed, or a search you've made before (its page of results, in
// your history, your bookmarks or a tab). '' when it isn't a web search.
export function searchOf(it) {
  if (!it) return '';
  if (it.type === 'suggestion' || it.type === 'search' || it.type === 'engine') return String(it.query || it.title || '').trim();
  if (!PAGES.has(it.type)) return '';
  const engines = setting('search.engines') || [], own = engines.find((e) => e.id === setting('search.defaultEngine')) || engines[0];
  return window.WBEngine.searchedFor(it.url, own && own.url);
}

// What a web search in the results puts in the box while you're on it: its text, after the prefix or the engine's
// keyword it was found with ("yt cats" and on “cats playing piano”: “yt cats playing piano”). raw: what was typed to
// find it, q: what that says (shared/engine.js parseQuery). null: it isn't a web search.
export function searchText(it, q, raw) {
  const text = searchOf(it), own = (q && q.text) || '';
  if (!text) return null;
  if (text.toLowerCase() === own.toLowerCase()) return raw;   // (what you typed, as you typed it)
  if (!q || !(q.engine || q.only)) return text;
  if (!own) return raw + text;   // (a source's prefix, and nothing after it yet)
  const typed = raw.trimEnd();
  return (typed.endsWith(own) ? typed.slice(0, typed.length - own.length) : '') + text;
}

// The box over the results (the launcher's, the address bar's). It has what you typed in it, and that's what the
// results are for; while you're on a web search in them, by the keys or by pointing at it, it has that search's text,
// as in other browsers: typing goes on from there, and moving on to anything else puts back what you typed.
export class SearchBox {
  constructor(input) {
    this.input = input;
    this.typed = '';       // what you typed: the results on screen are for it, or will be
    this.filled = false;   // it has a search's text in it instead
    this.timer = 0;
    this.composing = false;   // (an input method's in the middle of a word: nothing touches the box)
    input.addEventListener('compositionstart', () => { this.composing = true; clearTimeout(this.timer); });
    input.addEventListener('compositionend', () => { this.composing = false; });
  }
  // What's in it is yours: you typed, or it was set.
  type() { clearTimeout(this.timer); this.filled = false; this.typed = this.input.value; return this.typed; }
  // You went to another result in the list (by: 'keys' or 'pointer'), or it has new results (by: null).
  follow(list, by) {
    clearTimeout(this.timer);
    const go = () => {
      if (this.composing) return;
      const text = list.userMoved && setting('launcher.fillSearches') !== false ? searchText(list.current(), list.query, list.raw) : null;
      this.put(text === null ? this.typed : text);
    };
    // (passing over results on the way to another doesn't run through them all in the box)
    if (by === 'pointer') this.timer = setTimeout(go, 60); else go();
  }
  still() { clearTimeout(this.timer); }
  put(text) {
    this.filled = text !== this.typed;
    const { input } = this;
    if (input.value === text) return;
    input.value = text;
    input.setSelectionRange(text.length, text.length);
    input.scrollLeft = input.scrollWidth;
  }
}

// look: () => what to show (the launcher's settings: showUrls, showFolders, showBadges, favicons); without
// it, everything (the address bar's list).
export class ResultList {
  constructor({ onPick, onDelete, onSelect = null, className = '', look = null } = {}) {
    this.el = h('ul.results' + (className ? '.' + className : ''), { role: 'listbox' });
    this.items = [];
    this.sel = 0;
    this.query = null;
    this.raw = '';         // what was typed to get them
    this.ptr = null;       // where the pointer was last seen over them, on the screen
    this.quiet = true;     // you're typing: the pointer has to go a little way before it selects (from there: [x, y])
    this.onPick = onPick;
    this.onDelete = onDelete;
    this.onSelect = onSelect;
    this.look = look;
    this.el.addEventListener('mousedown', (e) => e.preventDefault()); // keep focus in the input
  }

  set(items, query, raw = '') {
    const prevKey = this.items[this.sel] && keyOf(this.items[this.sel]);
    const userMoved = this.userMoved;
    this.items = items || [];
    this.query = query || null;
    this.raw = raw;
    let sel = 0;
    // Keep the selection on the same result when results refresh (e.g. suggestions arrive).
    if (userMoved && prevKey) { const i = this.items.findIndex((it) => keyOf(it) === prevKey); if (i >= 0) sel = i; else this.userMoved = false; }
    this.sel = Math.min(sel, Math.max(0, this.items.length - 1));
    this.render();
    this.warm();
  }

  // Connect ahead to the highlighted result's site, so opening it starts sooner (main/predictor.js).
  warm() {
    clearTimeout(this.warmT);
    this.warmT = setTimeout(() => {
      const it = this.current();
      if (it && typeof it.url === 'string' && /^https?:/i.test(it.url)) window.wb.send('net:preconnect', it.url);
    }, 120);
  }

  render() {
    const tokens = this.query && this.query.text ? this.query.text.toLowerCase().split(/\s+/).filter(Boolean) : [];
    const showScores = setting('launcher.showScores');
    const look = (this.look && this.look()) || {};
    const rows = this.items.map((it, i) => this.row(it, i, tokens, showScores, look));
    // An equation's graph, under its answer. (It isn't a result: the keys go past it.)
    const g = this.items.findIndex((it) => it.graph);
    if (g >= 0 && setting('launcher.answerGraph') !== false) {
      if (!this.graph) this.graph = h('li.r-graph', { role: 'presentation' });
      rows.splice(g + 1, 0, this.graph);
      const raw = this.raw;
      graphs().then((m) => m.draw(this.graph, raw, () => this.raw === raw && this.graph && this.graph.isConnected));
    } else this.graph = null;
    this.el.replaceChildren(...rows);
    this.highlightSel(false);
  }

  // The rest of an answer, under it: "Factored  (x − 2)(x − 3) = 0", in one line.
  detail(it, i, look) {
    return h('li.rrow.row.detail', { role: 'option', dataset: { type: it.type, index: String(i) } },
      h('span.r-label', null, it.label), h('span.r-title.title', null, it.title, it.note ? h('span.r-note', null, it.note) : null),
      h('span.r-meta.meta', null, look.showBadges !== false ? h('span.r-badge.badge', null, BADGE.answer) : null, i < 9 && (look.quickPick === 'alt' || look.quickPick === 'ctrl') ? h('kbd.r-num', { 'aria-hidden': 'true' }, String(i + 1)) : null));
  }

  // (Each part also has the class Waypoint gave it, for custom CSS written for Waypoint: .row, .title…)
  row(it, i, tokens, showScores, look = {}) {
    if (it.detail) return this.detail(it, i, look);
    const li = h('li.rrow.row', { role: 'option', dataset: it.type === 'tab' && it.tab ? { type: it.type, index: String(i), tab: String(it.tab.tabId) } : { type: it.type, index: String(i) } });
    li.append(iconFor(it, look.favicons));
    const title = h('span.r-title.title');
    if (it.type === 'engine' && !it.title) { title.classList.add('ghost'); title.textContent = 'Type to search ' + it.engineName; }
    else if (it.type === 'answer') title.textContent = it.title;   // (an answer isn't what you typed: nothing in it lit up)
    else title.append(highlight(it.title || displayUrl(it.url) || '', tokens));
    const sub = h('span.r-sub.sub');
    if (it.type === 'search' || it.type === 'engine') sub.append(h('span.r-url.url', null, 'Search ' + (it.engineName || 'the web')));
    else if (it.type === 'url') sub.append(h('span.r-url.url', null, 'Open this address'));
    else if (it.type === 'command') sub.append(h('span.r-url.url', null, it.category || 'Command'));
    else if (it.type === 'answer') sub.append(h('span.r-url.url', null, [it.asked, it.note].filter(Boolean).join(' · ')));
    else if (it.type === 'download') sub.append(h('span.r-url.url', null, downloadLine(it)));
    else if (it.type === 'space') sub.append(h('span.r-url.url', null, it.tabCount === 1 ? '1 tab' : (it.tabCount || 0) + ' tabs'));
    else if (it.type === 'said') sub.append(h('span.r-url.url', null, hostOf(it.page).replace(/^www\./, '')), saidLine(it.snip));
    else if (it.type === 'clip') sub.append(h('span.r-url.url', null, 'The link you copied'));
    else if (it.type !== 'suggestion') {
      if (look.showFolders !== false && it.folder && it.folder.length) sub.append(h('span.r-folder.folder', null, icon('folder'), h('span.r-ftext.ftext', null, it.folder.slice(-2).join(' › '))));
      if (look.showUrls !== false) sub.append(h('span.r-url.url', null, displayUrl(it.url)));
    }
    li.append(h('span.r-main.main', null, title, sub));
    const meta = h('span.r-meta.meta');
    if (it.tab && it.type !== 'tab' && it.type !== 'command' && setting('launcher.switchToOpenTab') !== false) meta.append(h('span.r-flag.flag', { title: 'Already open: switches to that tab' }, icon('external')));
    if (it.type === 'command') {
      const acc = accelFor(it.command);
      if (acc) meta.append(keycaps(acc));
    } else if (it.type !== 'suggestion' && look.showBadges !== false) {
      const badge = (it.type === 'tab' && look.tabBadge) || (it.type === 'remote' && it.device ? 'On ' + it.device : '') || BADGE[it.type] || '';
      meta.append(h('span.r-badge.badge', null, badge));
    }
    if (showScores && Number.isFinite(it.score) && it.breakdown) {
      const b = it.breakdown, f = (n) => (Number.isFinite(n) ? n.toFixed(2) : '');
      meta.append(h('span.r-score.score', { title: `match ${f(b.m)} · visits ${f(b.v)} · recency ${f(b.r)}\nsource ×${f(b.sw)} · domain ×${f(b.df)} · folder ×${f(b.ff)}` + (b.p ? `\nopened before for this ×${f(1 + (setting('launcher.wPicks') ?? 1) * b.p)}` : '') }, f(it.score)));
    }
    // (the launcher: Alt+1…9 or Ctrl+1…9 opens the first nine; the numbers show while that key is held)
    if (i < 9 && (look.quickPick === 'alt' || look.quickPick === 'ctrl')) meta.append(h('kbd.r-num', { 'aria-hidden': 'true' }, String(i + 1)));
    li.append(meta);
    // (Settings → Launcher → "Pointing at a result selects it")
    if (look.hoverSelects !== false) li.addEventListener('mousemove', (e) => this.pointAt(i, e));
    li.addEventListener('click', (e) => this.onPick && this.onPick(it, howFromEvent(e), e));
    li.addEventListener('auxclick', (e) => { if (e.button === 1) { e.preventDefault(); this.onPick && this.onPick(it, 'background', e); } });
    return li;
  }

  // The pointer selects what it's moved onto; not the row that turns up under it as you type (Chromium says it moved
  // then too), nor one it's nudged onto meanwhile.
  pointAt(i, e) {
    const at = [e.screenX, e.screenY], was = this.ptr;
    this.ptr = at;
    if (was ? was[0] === at[0] && was[1] === at[1] : !(e.movementX || e.movementY)) return;
    if (this.quiet) {
      if (this.quiet === true) this.quiet = was || [at[0] - e.movementX, at[1] - e.movementY];
      if (Math.hypot(at[0] - this.quiet[0], at[1] - this.quiet[1]) < 8) return;
      this.quiet = false;
    }
    // (the first one, selected before you point at it: now it's you who's on it)
    if (this.sel === i) { if (!this.userMoved) { this.userMoved = true; if (this.onSelect) this.onSelect(this.current(), 'pointer'); } return; }
    this.sel = i;
    this.userMoved = true;
    this.highlightSel(false, 'pointer');
  }

  // moved: you went there from another row, by the 'keys' or the 'pointer' (its bar goes there too, light.js), rather
  // than new results.
  highlightSel(scroll = true, moved = null) {
    const rows = [...this.el.children].filter((e) => e !== this.graph);
    let was = null;
    for (let i = 0; i < rows.length; i++) {
      const on = i === this.sel;
      if (!on && rows[i].classList.contains('sel')) was = rows[i];
      rows[i].classList.toggle('sel', on);
      rows[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    if (scroll && rows[this.sel]) rows[this.sel].scrollIntoView({ block: 'nearest' });
    if (moved && was && ((this.look && this.look()) || {}).animations !== false) glide(rows[this.sel], was, { pseudo: '::before', area: 'launcher', duration: 140, streak: 'y' });
    if (this.onSelect) this.onSelect(this.current(), moved);
  }

  // (past the last result, the first: or, with Settings → Launcher → "Wrap around" off, stay on the last)
  move(d) {
    if (!this.items.length) return;
    const n = this.items.length;
    const wrap = !this.look || (this.look() || {}).wrap !== false;
    this.sel = wrap ? (this.sel + d + n) % n : Math.max(0, Math.min(n - 1, this.sel + d));
    this.userMoved = this.quiet = true;
    this.highlightSel(true, 'keys');
    this.warm();
  }
  page(d) {
    if (!this.items.length) return;
    this.sel = Math.max(0, Math.min(this.items.length - 1, this.sel + d * 6));
    this.userMoved = this.quiet = true;
    this.highlightSel(true, 'keys');
    this.warm();
  }
  to(i) {
    if (!this.items.length) return;
    this.sel = Math.max(0, Math.min(this.items.length - 1, i));
    this.userMoved = this.quiet = true;
    this.highlightSel(true, 'keys');
    this.warm();
  }
  current() { return this.items[this.sel] || null; }
  reset() { this.userMoved = false; this.sel = 0; this.quiet = true; }
}

function keyOf(it) { return it.type + '|' + (it.key || it.url || it.command || it.title); }

// favicons (Settings → Launcher → Site icons): 'browser' (Bifrost's own icons of sites you've been to),
// 'google' or 'duckduckgo' (any site's, from that service), 'none' (the source's icon: star, clock…).
const ICON_SERVICE = {
  google: (host) => 'https://www.google.com/s2/favicons?sz=64&domain=' + encodeURIComponent(host),
  duckduckgo: (host) => 'https://icons.duckduckgo.com/ip3/' + encodeURIComponent(host) + '.ico',
};
function iconFor(it, favicons = 'browser') {
  const box = h('span.r-ico.ico');
  if (it.type === 'space') {
    box.append(icon(ICONS[it.icon] ? it.icon : 'layers'));
    if (it.color) box.style.color = it.color;
    return box;
  }
  const local = PAGES.has(it.type);
  let host = '';
  try { host = /^https?:/i.test(it.url || '') ? new URL(it.url).hostname : ''; } catch { /* not an address */ }
  if (local && it.url && favicons !== 'none') {
    box.classList.add('fav');
    if (ICON_SERVICE[favicons] && host) {
      // (an open tab's own icon first, as Waypoint did)
      const own = it.type === 'tab' && /^(https?|data|bifrost):/i.test(it.favicon || '') ? it.favicon : '';
      box.append(faviconEl(it.url, own || ICON_SERVICE[favicons](host), icon, 'fav'));
    } else box.append(faviconEl(it.url, it.favicon, icon, 'fav', { hi: true }));
  } else if (it.type === 'command') {
    box.append(icon(commandIcon(it)));
  } else {
    box.append(icon(GLYPH[it.type] || 'globe'));
  }
  return box;
}

// What a page said, the words you typed lit in it.
function saidLine(snip) {
  const el = h('span.r-said');
  let on = false;
  for (const part of String(snip || '').split(/([\u0001\u0002])/)) { if (part === '\u0001') on = true; else if (part === '\u0002') on = false; else if (part) el.append(on ? h('b', null, part) : part); }
  return el;
}

function commandIcon(it) {
  if (/^macro/.test(it.command)) return 'macro';
  const byId = { citePage: 'quote', newTab: 'plus', closeTab: 'close', reopenTab: 'rotate', openSettings: 'sliders', screenshot: 'camera', readerMode: 'reader', translatePage: 'translate', print: 'print', savePage: 'save', devtools: 'code', find: 'search', bookmarkPage: 'star', toggleVim: 'vim', cycleTheme: 'palette', taskManager: 'cpu', newPrivateWindow: 'mask', pictureInPicture: 'pip', zap: 'bolt', watchPage: 'bell', openWatching: 'bell', mediaPlayPause: 'play', mediaNext: 'skipNext', mediaPrev: 'skipPrev', mediaTab: 'volume', speed: 'gauge', speedUp: 'gauge', speedDown: 'gauge', speedNormal: 'gauge', screenshotPage: 'camera', openTabHistory: 'rotate', toggleAnimations: 'sparkle', toggleGlow: 'orbit', zoomIn: 'zoomIn', zoomOut: 'zoomOut', panelHistory: 'clock', panelBookmarks: 'book', panelDownloads: 'download', panelToggle: 'sidebar', panelAddPage: 'sidebar', openExtensions: 'puzzle', importData: 'import', clearData: 'trash', muteTab: 'volumeOff', pinTab: 'pin', sleepTab: 'moon', copyUrl: 'link' };
  const name = byId[it.command] || CMD_ICON[it.category] || 'bolt';
  return ICONS[name] ? name : 'bolt';
}

// Modifier keys pick where a result opens.
export function howFromEvent(e, fallback = null) {
  if (e.shiftKey && (e.ctrlKey || e.metaKey)) return 'window';
  if (e.shiftKey) return 'split';
  if (e.ctrlKey || e.metaKey) return 'background';
  if (e.altKey) return 'newtab';
  return fallback;
}

// Opens a chosen result. how: 'current' | 'newtab' | 'background' | 'window' | 'private' | 'split'.
// typed: what was typed to find it (the launcher learns what you pick for it; search.js picks).
export function openResult(it, how = 'current', typed = '') {
  if (!it) return;
  // The launcher's own: a sum's answer is copied; a space is switched to; a download's file opens (as the
  // Downloads panel opens it); a tab you closed comes back with its back and forward.
  if (it.type === 'answer') {
    copyText(it.copy);
    toast({ text: 'Copied ' + it.title, iconName: 'copy', timeout: 1600 });
    return;
  }
  if (it.type === 'space') { T.switchWorkspace(it.spaceId); return; }
  if (it.type === 'download') {
    wb.invoke('search:download', it.downloadId, 'open').catch((e) => toast({ text: String((e && e.message) || e).replace(/^Error invoking remote method '[^']+': (?:Error: )?/, ''), iconName: 'warn', timeout: 3000 }));
    return;
  }
  if (it.type === 'closed' && !it.tab && (how === 'newtab' || how === 'background')) {
    const plainly = () => T.openUrl(it.url, { where: how });
    wb.invoke('closed:take', it.closedId).then((data) => { if (data && data.url) T.reopenClosed(data, { active: how !== 'background' }); else plainly(); }).catch(plainly);
    return;
  }
  if (!S.isPrivate && (it.type === 'command' || it.type === 'bookmark' || it.type === 'history' || it.type === 'tab')) {
    wb.send('search:picked', { raw: String(typed || ''), url: it.url || '', command: it.type === 'command' ? it.command : undefined });
  }
  if (it.type === 'command') { emit('command', it.command, { source: 'launcher' }); return; }
  // A tab result switches to that tab (for split view: puts it beside this one; for a new window: opens its
  // address there). A bookmark or history result that's open in a tab switches to it (Settings → Launcher →
  // "Jump to tabs that are already open").
  const away = how === 'window' || how === 'private';
  if (it.tab && !away && (it.type === 'tab' || ((how === 'current' || how === 'newtab') && setting('launcher.switchToOpenTab') !== false))) {
    if (it.tab.windowId === S.windowId) {
      const t = tabById(it.tab.tabId);
      if (t) {
        // (what a page said: to those words in it)
        if (how !== 'split') { T.selectTab(t); if (it.type === 'said' && t.wv && t.url === it.page && it.url !== it.page) V.loadUrl(t, it.url); return; }
        // (the tab in front itself, beside itself: a copy of it)
        if (t !== activeTab()) { T.splitWith(t); return; }
      }
    } else if (how !== 'split') {
      wb.invoke('search:focus-tab', it.tab).catch(() => {});
      return;
    }
  }
  if (!it.url) return;
  const act = activeTab();
  // A blank new tab is reused instead of leaving it behind.
  if (how === 'newtab' && act && /^bifrost:\/\/(newtab|blank)/.test(act.url) && !act.canGoBack && !act.loading) how = 'current';
  T.openUrl(it.url, { where: how, typed: it.type === 'url', allowScript: it.type === 'bookmark', opener: how === 'background' || how === 'split' ? act : null });
}
