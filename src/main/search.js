'use strict';
// The launcher and address bar search service: keeps a warm, prepared index of bookmarks and recent
// history in memory (updated as you browse), so every keystroke is answered without touching the disk.
const { net, clipboard } = require('electron');
const E = require('../shared/engine');
const Calc = require('../shared/calc');
const { COMMANDS, keysOf } = require('../shared/defaults');
const ctx = require('./context');

const SUGGEST = {
  google: (q) => 'https://suggestqueries.google.com/complete/search?client=firefox&oe=utf-8&q=' + encodeURIComponent(q),
  duckduckgo: (q) => 'https://duckduckgo.com/ac/?type=list&q=' + encodeURIComponent(q),
};

class SearchService {
  constructor() {
    this.visitIndex = new Map();
    this.bookmarks = null;
    this.cache = {};
    this.commands = COMMANDS.filter((c) => !/^(tab[1-8]|workspace[1-9])$/.test(c.id)).map((c) => E.prep({ id: c.id, title: c.title, words: c.words, category: c.category, url: '', keys: keysOf(c) }));
    // Commands match on their names (and a few on other words for them); in the palette (after ">") their category counts too
    // ("tabs", "page").
    for (const c of this.commands) { c.tl = `${c.title} ${c.words}`.trim().toLowerCase(); c.palette = Object.assign({}, c, { tl: `${c.tl} ${c.category.toLowerCase()}` }); }
    this.withMacros = null;   // (the commands and your macros, made ready again when those change)
    this.historySize = 0;
    // Bookmarks whose address sends you on somewhere else (mail.example.com → its inbox, a sign-in page and
    // back): their key → where they end up ({ key, pk }), so visits there count for the bookmark. Noted as
    // you open them (guests.js), kept with the profile.
    this.redirects = new Map();
    this.bmKeys = null;
    // What you open from the launcher or the address bar's list, and for what you'd typed (engine.js picks):
    // it comes up first next time. Kept with the profile (never from a private window); clearing history
    // clears it.
    this.picks = { byKey: new Map(), byInput: new Map() };
  }

  init() {
    // The pages you've been to (thousands, each made ready for matching) are read when the launcher first
    // needs them, or a moment after Bifrost has started, whichever is first: not while it's starting.
    this.historyLoaded = false;
    this.warming = null;
    const warm = setTimeout(() => this.warmHistory(), 3000);
    if (warm.unref) warm.unref();
    try {
      const saved = ctx.db.kvGet('launcherRedirects', {}) || {};
      for (const [k, v] of Object.entries(saved)) if (v && typeof v.key === 'string') this.redirects.set(k, { key: v.key, pk: typeof v.pk === 'string' ? v.pk : null });
    } catch { /* none yet */ }
    this.loadPicks();
    // The launcher's other sources, read when it first asks and again only once they change: tabs you
    // closed, downloads, tabs on your other computers.
    this.closedCache = null;
    this.downloadCache = null;
    this.remoteCache = null;
    ctx.db.on('closed-changed', () => { this.closedCache = null; });
    try { const dl = require('./downloads'); for (const ev of ['created', 'done', 'erased']) dl.events.on(ev, () => { this.downloadCache = null; }); } catch { /* none */ }
    ctx.db.on('visit', (e) => {
      if (this.warming) this.warming.since.push(e);
      if (!this.historyLoaded) return;   // (read with the rest, when they are)
      const h = E.prep({ url: e.url, title: e.title || '', visitCount: e.visitCount, lastVisitTime: e.lastVisitTime, favicon: e.favicon });
      this.visitIndex.delete(h.key);
      this.visitIndex.set(h.key, h);
      this.cache = {};
      if (this.visitIndex.size > this.historySize + 200) this.trim();
    });
    ctx.db.on('title', ({ url, title }) => {
      const key = E.prep({ url }).key;
      const h = this.visitIndex.get(key);
      if (h) { h.title = title; h.tl = title.toLowerCase(); }
    });
    ctx.db.on('history-changed', (e) => {
      // (history cleared: so is where bookmarks were seen to go; a page that left history, likewise)
      if (!e || e.all) { this.redirects.clear(); this.forgetPicks(); }
      else if (e.urls && e.urls.length) {
        const gone = new Set(e.urls.map((u) => E.prep({ url: u }).key));
        for (const [k, v] of this.redirects) if (gone.has(v.key)) this.redirects.delete(k);
        this.forgetPicks(gone);
      }
      this.saveRedirects();
      this.warming = null;   // (what was being read is out of date: read when next needed)
      if (this.historyLoaded) this.loadHistory();
    });
    ctx.db.on('bookmarks-changed', () => { this.bookmarks = null; this.bmKeys = null; this.cache = {}; });
  }

  // A page opened at startUrl was shown at url (server redirects in between): for a bookmark's address, where
  // it ends up, so the visits there count as using the bookmark.
  noteRedirect(startUrl, url) {
    if (!startUrl || !url || !/^https?:/i.test(startUrl)) return;
    const a = E.prep({ url: startUrl }), b = E.prep({ url });
    if (!a.key || !b.key || a.key === b.key) return;
    if (!this.bmKeys) this.bmKeys = new Set(this.getBookmarks().map((x) => x.key));
    if (!this.bmKeys.has(a.key)) return;
    const prev = this.redirects.get(a.key);
    if (prev && prev.key === b.key) return;
    this.redirects.delete(a.key);
    this.redirects.set(a.key, { key: b.key, pk: b.pk });
    while (this.redirects.size > 500) this.redirects.delete(this.redirects.keys().next().value);
    this.cache = {};
    this.saveRedirects();
  }

  // ------------------------------------------------------------------ picks
  loadPicks() {
    const P = { byKey: new Map(), byInput: new Map() };
    try {
      const saved = ctx.db.kvGet('launcherPicks', null);
      if (saved && typeof saved === 'object') {
        for (const [k, e] of Object.entries(saved.keys || {})) if (e && e.n > 0) P.byKey.set(k, { n: Math.min(1000, e.n | 0), last: Number(e.last) || 0, pk: typeof e.pk === 'string' ? e.pk : null });
        for (const [input, keys] of Object.entries(saved.inputs || {})) {
          const m = new Map();
          for (const [k, e] of Object.entries(keys || {})) if (e && e.n > 0) m.set(k, { n: Math.min(1000, e.n | 0), last: Number(e.last) || 0 });
          if (m.size) P.byInput.set(input, m);
        }
      }
    } catch { /* none yet */ }
    this.picks = P;
  }

  savePicks() {
    clearTimeout(this.pickT);
    this.pickT = setTimeout(() => {
      const keys = Object.fromEntries(this.picks.byKey);
      const inputs = {};
      for (const [input, m] of this.picks.byInput) inputs[input] = Object.fromEntries(m);
      try { ctx.db.kvSet('launcherPicks', { keys, inputs }); } catch { /* closing */ }
    }, 1500);
  }

  // You opened it from the launcher or the address bar's list ({ raw: what was typed, url, key, command }).
  picked({ raw, url, key, command, ctl }) {
    if (ctl && ctl.isPrivate) return;
    if (ctx.settings.get('launcher.learnPicks') === false) return;
    let k, pk = null;
    if (command) k = 'cmd:' + command;
    else {
      if (typeof url !== 'string' || !/^(https?|file):/i.test(url)) return;
      const p = E.prep({ url });
      k = p.key; pk = p.pk;
    }
    if (!k) return;
    const now = Date.now();
    const P = this.picks;
    // (a fresh Map each time: the engine's caches notice the change)
    const byKey = new Map(P.byKey);
    const e = byKey.get(k);
    byKey.delete(k);
    byKey.set(k, { n: Math.min(1000, (e ? e.n : 0) + 1), last: now, pk });
    while (byKey.size > 3000) byKey.delete(byKey.keys().next().value);
    const byInput = new Map(P.byInput);
    const L = this.options();
    const q = E.parseQuery(String(raw || ''), L, this.engines());
    const input = (q.text || '').toLowerCase().replace(/\s+/g, ' ').slice(0, 40);
    if (input) {
      const m = new Map(byInput.get(input) || []);
      const ie = m.get(k);
      m.delete(k);
      m.set(k, { n: Math.min(1000, (ie ? ie.n : 0) + 1), last: now });
      while (m.size > 12) m.delete(m.keys().next().value);
      byInput.delete(input);
      byInput.set(input, m);
      while (byInput.size > 1500) byInput.delete(byInput.keys().next().value);
    }
    this.picks = { byKey, byInput };
    this.cache = {};
    this.savePicks();
  }

  // gone: keys that left history (or all of it).
  forgetPicks(gone = null) {
    if (!gone) this.picks = { byKey: new Map(), byInput: new Map() };
    else {
      const byKey = new Map([...this.picks.byKey].filter(([k]) => !gone.has(k)));
      const byInput = new Map();
      for (const [input, m] of this.picks.byInput) {
        const left = new Map([...m].filter(([k]) => !gone.has(k)));
        if (left.size) byInput.set(input, left);
      }
      this.picks = { byKey, byInput };
    }
    this.cache = {};
    this.savePicks();
  }

  saveRedirects() {
    clearTimeout(this.saveT);
    this.saveT = setTimeout(() => { try { ctx.db.kvSet('launcherRedirects', Object.fromEntries(this.redirects)); } catch { /* closing */ } }, 1500);
  }

  loadHistory() {
    // Settings → Launcher → History pages indexed; unset, the performance profile's amount.
    const own = Math.round(Number(ctx.settings.get('launcher.historyIndex')) || 0);
    this.historySize = own > 0 ? Math.max(500, Math.min(200000, own)) : require('./perf').current().historyIndexSize || 10000;
    const rows = ctx.db.recentHistory(this.historySize);
    this.visitIndex = new Map();
    for (let i = rows.length - 1; i >= 0; i--) {
      const h = E.prep(rows[i]);
      this.visitIndex.set(h.key, h);
    }
    this.cache = {};
    this.historyLoaded = true;
  }
  ensureHistory() { if (!this.historyLoaded) { this.warming = null; try { this.loadHistory(); } catch (e) { console.error('[search] history', e); } } }
  // The same in the background, a few hundred pages at a time, so nothing waits on it (the launcher, asked
  // before it's done, reads them all at once: ensureHistory).
  warmHistory() {
    if (this.historyLoaded || this.warming) return;
    let rows;
    try {
      const own = Math.round(Number(ctx.settings.get('launcher.historyIndex')) || 0);
      this.historySize = own > 0 ? Math.max(500, Math.min(200000, own)) : require('./perf').current().historyIndexSize || 10000;
      rows = ctx.db.recentHistory(this.historySize);
    } catch (e) { console.error('[search] history', e); return; }
    const w = this.warming = { rows, index: new Map(), i: rows.length - 1, since: [] };
    const step = () => {
      if (this.warming !== w) return;   // (read all at once meanwhile)
      for (let n = 0; n < 400 && w.i >= 0; n++, w.i--) { const h = E.prep(w.rows[w.i]); w.index.set(h.key, h); }
      if (w.i >= 0) { setTimeout(step, 4); return; }
      // (pages visited while it was being read)
      for (const e of w.since) { const h = E.prep({ url: e.url, title: e.title || '', visitCount: e.visitCount, lastVisitTime: e.lastVisitTime, favicon: e.favicon }); w.index.delete(h.key); w.index.set(h.key, h); }
      this.visitIndex = w.index;
      this.cache = {};
      this.historyLoaded = true;
      this.warming = null;
    };
    step();
  }

  trim() {
    const extra = this.visitIndex.size - this.historySize;
    if (extra <= 0) return;
    let i = 0;
    for (const k of this.visitIndex.keys()) { if (i++ >= extra) break; this.visitIndex.delete(k); }
  }

  getBookmarks() {
    if (!this.bookmarks) this.bookmarks = ctx.db.flatBookmarks().map((b) => E.prep(b));
    return this.bookmarks;
  }

  // Search context for one window: open tabs from every normal window (private windows see only their own;
  // with Settings → Launcher → "Only tabs in this window", every window does).
  context(ctl, activeWcId) {
    this.ensureHistory();
    const tabs = [];
    const tabByKey = new Map();
    const own = ctl && (ctl.isPrivate || ctx.settings.get('launcher.sources.tabs.currentWindowOnly'));
    for (const { ctl: c, tab } of ctx.registry.allTabs({ onlyWindow: own ? ctl : null })) {
      if (!tab.url || /^bifrost:\/\/(newtab|blank)/.test(tab.url)) continue;
      const t = E.prep({ url: tab.url, title: tab.title || '', favicon: tab.favicon, lastActive: tab.lastActive || 0, ref: { windowId: c.id, tabId: tab.id, wcId: tab.wcId } });
      tabs.push(t);
      if (!tabByKey.has(t.key)) tabByKey.set(t.key, t);
      if (t.sk && !tabByKey.has('search ' + t.sk)) tabByKey.set('search ' + t.sk, t);   // (the same search, at another address)
    }
    return { bookmarks: this.getBookmarks(), visitIndex: this.visitIndex, redirects: this.redirects, picks: this.picks, tabs, tabByKey, commands: this.commandsNow(), activeTab: activeWcId != null ? { wcId: activeWcId } : null, cache: this.cache,
      closed: this.closedList(ctl), downloads: this.downloadList(ctl), remote: this.remoteList(ctl) };
  }

  // Bifrost's commands, and your macros by their names.
  commandsNow() {
    const list = ctx.settings.get('macros') || [];
    if (!list.length) return this.commands;
    const sig = JSON.stringify(list.map((m) => m && [m.id, m.name]));
    if (!this.withMacros || this.withMacros.sig !== sig) {
      const mine = list.filter((m) => m && m.id && m.name).map((m) => Object.assign(E.prep({ id: 'macro:' + m.id, title: String(m.name), category: 'Macro', url: '', keys: [] }), { macro: true, tl: String(m.name).toLowerCase() }));
      for (const c of mine) c.palette = Object.assign({}, c, { tl: c.tl + ' macro' });
      this.withMacros = { sig, list: mine.concat(this.commands) };
    }
    return this.withMacros.list;
  }

  // Tabs you closed in normal windows (a private window's stay in it), the newest first.
  closedList(ctl) {
    if (!ctl || ctl.isPrivate) return [];
    if (!this.closedCache) {
      try {
        this.closedCache = ctx.db.closedTabs(25).filter((c) => c && typeof c.url === 'string' && c.url)
          .map((c) => E.prep({ url: c.url, title: String(c.title || ''), favicon: c.favicon, closed: c.closed || 0, closedId: c.closedId }));
      } catch { this.closedCache = []; }
    }
    return this.closedCache;
  }
  // Downloads of normal windows (a private window's aren't kept).
  downloadList(ctl) {
    if (!ctl || ctl.isPrivate) return [];
    if (!this.downloadCache) {
      try { this.downloadCache = require('./downloads').list().filter((d) => !d.private && d.filename).slice(0, 300).map((d) => E.prepDownload(d)); } catch { this.downloadCache = []; }
    }
    return this.downloadCache;
  }
  // Tabs on your other computers, while sync and its tabs are on (not in a private window).
  remoteList(ctl) {
    if (!ctl || ctl.isPrivate || !ctx.sync || !ctx.settings.get('sync.enabled') || !ctx.settings.get('sync.tabs')) return [];
    if (!this.remoteHooked) { this.remoteHooked = true; ctx.sync.on('changed', () => { this.remoteCache = null; }); }
    if (!this.remoteCache) {
      const out = [];
      try {
        for (const d of ctx.sync.remoteTabs()) for (const w of d.windows) for (const t of w.tabs) out.push(E.prep({ url: t.url, title: t.title, favicon: t.icon, device: d.name, updated: d.updated }));
      } catch { /* sync not ready */ }
      this.remoteCache = out;
    }
    return this.remoteCache;
  }
  // The window's other spaces, as its UI sent them.
  static spacesFrom(list) {
    if (!Array.isArray(list)) return [];
    return list.slice(0, 60).filter((w) => w && typeof w.id === 'string' && typeof w.name === 'string')
      .map((w) => E.prepSpace({ id: w.id, name: w.name.slice(0, 200), icon: typeof w.icon === 'string' ? w.icon : '', color: typeof w.color === 'string' ? w.color : '', tabCount: Number(w.tabCount) || 0 }));
  }

  // Before anything's typed (Settings → Launcher → "The link you copied"): a web address you copied, unless
  // it's the page you're on. (Electron's clipboard answers in a promise.)
  async copiedLink(activeWcId) {
    let text = '';
    try { text = String((await clipboard.readText()) || '').trim(); } catch { return null; }
    if (!text || text.length > 2048 || /\s/.test(text) || !E.looksLikeUrl(text)) return null;
    const url = E.toUrl(text);
    if (!/^https?:\/\//i.test(url)) return null;
    const key = E.normUrl(url);
    for (const { tab } of ctx.registry.allTabs({ includePrivate: true })) if (tab.wcId === activeWcId && tab.url && E.normUrl(tab.url) === key) return null;
    return { type: 'clip', title: E.displayUrl(url), url, key: 'clip:' + key, score: Infinity };
  }

  // The graph under an equation's answer, for a picture w by h (shared/plot.js); null when there's none. Asked for once the answer's
  // on screen: what you type waits for nothing of it.
  graph({ raw, w, h }) {
    const L = this.options(), q = E.parseQuery(String(raw || ''), L, this.engines()), exact = L.answerForm === 'exact';
    if (L.answers === false || L.answerGraph === false || q.engine) return null;
    const a = Calc.answer(q.text, { force: q.only === 'answers', exact });
    try { return a && a.draw ? require('../shared/plot').plot(a.draw, a.at, { w: Number(w) || 600, h: Number(h) || 190, exact }) : null; } catch (e) { console.error('[calc] graph', e); return null; }
  }

  engines() { return ctx.settings.get('search.engines') || []; }
  defaultEngine() {
    const s = ctx.settings.get('search');
    return s.engines.find((e) => e.id === s.defaultEngine) || s.engines[0] || { name: 'Google', url: 'https://www.google.com/search?q=%s' };
  }

  options() {
    // A shallow copy: the settings object itself must not change here.
    const L = Object.assign({}, ctx.settings.get('launcher'));
    const s = ctx.settings.get('search');
    // Suggestions follow the search settings too.
    if (!s.suggestions || s.suggestionProvider === 'none') L.sources = Object.assign({}, L.sources, { suggestions: Object.assign({}, L.sources.suggestions, { enabled: false }) });
    return L;
  }

  describe(q) {
    return { text: q.text, only: q.only, engine: q.engine ? { name: q.engine.name, keyword: q.engine.keyword } : null, isUrl: q.isUrl };
  }

  // Instant pass: in-memory only. spaces: the window's other spaces (its UI knows them). answers: false for
  // the address bar (no answer to a sum there: Enter searches what you typed).
  query({ raw, ctl, activeWcId, spaces = null, answers = true, suggestions = null, extraHistory = null, more = false }) {
    const L = this.options();
    const q = E.parseQuery(raw, L, this.engines());
    const c = this.context(ctl, activeWcId);
    c.spaces = SearchService.spacesFrom(spaces);
    if (!q.text && !q.engine) {
      const items = q.only ? E.browse(q.only, L, c) : E.startState(L, c);
      const res = { query: this.describe(q), items };
      if (q.only || L.clipboardLink === false) return res;
      return this.copiedLink(activeWcId).then((clip) => (clip ? Object.assign(res, { items: [clip].concat(items).slice(0, L.maxResults) }) : res), () => res);
    }
    // (a sum, an equation or a conversion: its answer first; after "=", a plain number or a constant too)
    if (answers && L.answers !== false && !q.engine && (!q.only || q.only === 'answers')) c.answer = Calc.answer(q.text, { force: q.only === 'answers', exact: L.answerForm === 'exact' });
    let local = E.searchLocal(q, L, c);
    if (extraHistory && extraHistory.length) {
      const extraCtx = Object.assign({}, c, { visitIndex: new Map(extraHistory.map((h) => { const p = E.prep(h); return [p.key, p]; })) });
      const older = E.searchLocal(Object.assign({}, q, { only: 'history' }), L, extraCtx).filter((it) => !this.visitIndex.has(it.key));
      local = local.concat(older);
    }
    if (!suggestions && E.wantsSuggestions(q, L)) suggestions = this.held(q, ctl);
    const res = { query: this.describe(q), items: E.rank(q, L, local, suggestions || [], c, this.defaultEngine()) };
    return more ? res : this.withSaid(res, q, this.heldSaid(q, ctl), L);
  }

  // The last search's suggestions that fit this one too, when it goes on from that ("weat", then "weath"): they stay
  // while its own come, rather than going and coming back at every key.
  held(q, ctl) {
    const last = this.lastSuggested;
    if (!last || last.ctl !== ctl || last.engine !== (q.engine ? q.engine.keyword : '') || Date.now() - last.at > 60000) return null;
    const text = q.text.toLowerCase();
    return last.list.filter((x) => x.toLowerCase().startsWith(text));
  }

  // Second pass: web suggestions and older history from the database.
  async more({ raw, ctl, activeWcId, spaces = null, answers = true }) {
    const L = this.options();
    const q = E.parseQuery(raw, L, this.engines());
    const [suggestions, extraHistory, said] = await Promise.all([
      E.wantsSuggestions(q, L) ? this.suggest(q.text, q.engine) : Promise.resolve(null),
      q.text && q.text.length >= 2 && !q.engine && (!q.only || q.only === 'history') && L.sources.history.enabled
        ? Promise.resolve(ctx.db.searchHistory(q.text, 150)) : Promise.resolve(null),
      this.said(q, L, ctl),
    ]);
    if (suggestions && suggestions.length) this.lastSuggested = { list: suggestions, engine: q.engine ? q.engine.keyword : '', ctl, at: Date.now() };
    const res = this.query({ raw, ctl, activeWcId, spaces, answers, suggestions, extraHistory, more: true });
    res.hadSuggestions = !!suggestions;
    this.lastSaid = said && said.length ? { list: said, ctl, text: q.text.toLowerCase(), only: q.only, at: Date.now() } : null;
    return this.withSaid(res, q, said, L);
  }

  // Pages you've read that say what you typed (page-text.js): found on a thread of their own. After the quote mark (the
  // source's prefix), only those, with the words just as you typed them.
  async said(q, L, ctl) {
    const S = L.sources.said;
    if (!ctx.pageText || !S || !S.enabled || q.engine || q.isUrl || (q.only && q.only !== 'said') || (ctl && ctl.isPrivate)) return null;
    const text = q.text.replace(/"+$/, '').trim();
    if (text.length < 3) return null;
    const found = ctx.pageText.find(text, { exact: q.only === 'said', limit: q.only === 'said' ? 30 : Math.max(1, S.max) + 8 });
    const rows = await Promise.race([found.catch(() => []), new Promise((r) => setTimeout(() => r([]), 300))]);
    return rows.map((r) => ({ type: 'said', title: r.title || E.displayUrl(r.url), url: r.open, page: r.url, key: E.normUrl(r.url), snip: r.snip, at: r.at, score: 0 }));
  }

  // …under the rest: a page that's among them already isn't said twice. Searched for by a few words, as you'd remember what
  // a page said, they come sooner, after the web search.
  withSaid(res, q, said, L) {
    if (!said || !said.length) return res;
    const have = new Set(res.items.map((it) => it.key || (it.url && E.normUrl(it.url))));
    const mine = said.filter((it) => !have.has(it.key)).slice(0, q.only === 'said' ? 30 : L.sources.said.max);
    if (!mine.length) return res;
    const byKey = this.context(null, null).tabByKey;
    for (const it of mine) { const t = byKey.get(it.key); if (t) it.tab = t.ref; }
    const at = q.only === 'said' ? 0 : q.tokens.length >= 3 ? res.items.findIndex((it) => it.type === 'search') + 1 : 0;
    if (q.only === 'said' || at > 0) res.items.splice(at, 0, ...mine); else res.items.push(...mine);
    return res;
  }
  // (the last ones that still say it, as you type on: they stay while the new ones come)
  heldSaid(q, ctl) {
    const last = this.lastSaid, text = q.text.toLowerCase();
    if (!last || last.ctl !== ctl || last.only !== q.only || Date.now() - last.at > 60000 || !text.startsWith(last.text)) return null;
    return last.list.filter((it) => { const all = (it.title + ' ' + it.snip.replace(/[\u0001\u0002]/g, '')).toLowerCase(); return q.tokens.every((w) => all.includes(w)); });
  }

  async suggest(text, engine) {
    const s = ctx.settings.get('search');
    let provider = s.suggestionProvider;
    if (engine && engine.suggest !== undefined) provider = engine.suggest || 'none';
    const make = SUGGEST[provider];
    if (!make || !text) return null;
    try {
      const ac = new AbortController();
      const t = setTimeout(() => ac.abort(), 1500);
      const r = await net.fetch(make(text), { signal: ac.signal, credentials: 'omit', cache: 'no-store' });
      clearTimeout(t);
      if (!r.ok) return null;
      const data = await r.json();
      return Array.isArray(data && data[1]) ? data[1].filter((x) => typeof x === 'string').slice(0, 10) : null;
    } catch { return null; }
  }
}

module.exports = { SearchService };
