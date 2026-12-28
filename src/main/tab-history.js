'use strict';
// Your tabs as they were: what's open in every window (its spaces, groups, splits and pinned tabs), noted every ten minutes
// while it changes, just before many tabs go at once, and as Bifrost closes. The History page shows them by day and
// brings back any of it (pages/history/tabs.js). Everything of the last day is kept, then one an hour for a week and one a
// day after that. Private windows are never in it, and it goes with your history: pages you delete there leave it too.
const crypto = require('node:crypto');
const ctx = require('./context');

const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;
const EVERY = Number(process.env.BIFROST_TABS_EVERY_MS) || 10 * MIN;
const MANY = 3;   // this many tabs gone at once, and how it was before is worth keeping

// (Bifrost's own pages aren't something you'd want back)
const skip = (url) => !url || /^(about|bifrost):/i.test(url) || url.length > 8000;
const num = (v) => (Number.isFinite(v) ? v : 0);
// (addresses compared without the place on the page)
const plain = (url) => String(url || '').split('#')[0];

// What's kept of a window's state (ui/js/state.js serialize): short, with its pages apart from it.
function layoutOf(ui) {
  const spaces = (ui.workspaces || []).filter((w) => w && w.id), groups = (ui.groups || []).filter((g) => g && g.id), splits = (ui.splits || []).filter((s) => s && s.id);
  const at = (list, id) => list.findIndex((x) => x.id === id);
  const tabs = (ui.tabs || []).filter((t) => t && !skip(t.url));
  return {
    a: at(spaces, ui.activeWorkspaceId),
    s: spaces.map((w) => [w.id, String(w.name || '').slice(0, 100), w.icon || '', w.color || '']),
    g: groups.map((g) => [String(g.title || '').slice(0, 100), g.color || '', g.collapsed ? 1 : 0]),
    p: splits.map((s) => [s.orientation === 'column' ? 1 : 0, (s.sizes || []).map((n) => Math.round(num(n) * 1000) / 1000)]),
    t: tabs.map((t) => ({ url: t.url, title: String(t.title || '').slice(0, 300), favicon: /^https?:/i.test(t.favicon || '') ? t.favicon : '', w: Math.max(0, at(spaces, t.workspaceId)), pin: t.pinned ? 1 : 0, g: at(groups, t.groupId), p: at(splits, t.splitId), on: (spaces.find((w) => w.id === t.workspaceId) || {}).activeTabId === t.id ? 1 : 0 })),
  };
}
function stateOf(windows, time) {
  const wins = windows.filter((w) => w && w.ui && Array.isArray(w.ui.workspaces)).map((w) => layoutOf(w.ui)).filter((l) => l.t.length);
  const urls = new Set(wins.flatMap((l) => l.t.map((t) => plain(t.url))));
  // (what makes it another state: which tabs, where; not which one you're at, nor what a page calls itself)
  const sig = crypto.createHash('sha1').update(JSON.stringify(wins.map((l) => [l.s.map((s) => s.slice(0, 2)), l.g.map((g) => g[0]), l.t.map((t) => [plain(t.url), t.w, t.pin, t.g, t.p])]))).digest('hex').slice(0, 20);
  return { wins, urls, sig, time, tabs: wins.reduce((n, l) => n + l.t.length, 0) };
}

class TabHistory {
  constructor() { this.last = { sig: '', time: 0 }; this.now = null; this.timer = null; this.pruned = 0; }

  get on() { return ctx.settings.get('privacy.tabHistory.enabled') !== false; }

  // A moment after Bifrost has started, or when the History page asks.
  init() {
    if (this.q) return;
    const db = ctx.db.db;
    this.q = {
      page: db.prepare(`INSERT INTO tab_pages (url, title, favicon) VALUES (?, ?, ?) ON CONFLICT(url) DO UPDATE SET
        title = CASE WHEN excluded.title != '' THEN excluded.title ELSE title END, favicon = CASE WHEN excluded.favicon != '' THEN excluded.favicon ELSE favicon END RETURNING id`),
      add: db.prepare('INSERT INTO tab_states (time, sig, tabs, layout) VALUES (?, ?, ?, ?)'),
      last: db.prepare('SELECT time, sig FROM tab_states ORDER BY time DESC, id DESC LIMIT 1'),
      list: db.prepare('SELECT id, time, tabs, layout FROM tab_states ORDER BY time DESC, id DESC'),
      get: db.prepare('SELECT id, time, tabs, layout FROM tab_states WHERE id = ?'),
      pages: db.prepare('SELECT id, url, title, favicon FROM tab_pages'),
      del: db.prepare('DELETE FROM tab_states WHERE id = ?'),
      delPage: db.prepare('DELETE FROM tab_pages WHERE id = ?'),
      delUrl: db.prepare('DELETE FROM tab_pages WHERE url = ? OR url LIKE ? ESCAPE \'\\\''),
    };
    this.readLast();
    // (as it was when Bifrost last closed, or was closed for it: its own note of that can have been cut short)
    const before = ctx.sessionStore.before;
    if (this.on && before && before.length) this.write(stateOf(before, Math.max(...before.map((w) => w.savedAt || 0)) || Date.now()));
    ctx.sessionStore.before = null;
    ctx.sessionStore.onSave = () => this.saw();
    ctx.db.on('history-changed', (e) => { if (e && (e.all || (e.urls && e.urls.length))) this.forget(e.all ? null : e.urls); });
    ctx.db.on('history-deleted', (e) => { if (e && e.kind === 'range') this.forgetRange(e.start, e.end); });
    ctx.settings.on('changed', ({ path }) => { if ((!path || path.startsWith('privacy.tabHistory'))) { if (!this.on) this.forget(null); else this.prune(); } });
    setTimeout(() => this.prune(), 20e3).unref();
  }
  readLast() { const r = this.q.last.get(); this.last = r ? { sig: r.sig, time: r.time } : { sig: '', time: 0 }; }

  // The windows' state was saved: a few times a minute while you use it, not at all while nothing changes.
  saw() {
    if (!this.on || !this.q || ctx.quitting) return;
    const now = stateOf(Object.values(ctx.sessionStore.state.windows), Date.now()), was = this.now;
    if (was && was.tabs && was.sig !== this.last.sig && was.sig !== now.sig) {
      let gone = 0;
      for (const u of was.urls) if (!now.urls.has(u)) gone++;
      if (gone >= MANY) this.write(was);
    }
    this.now = now;
    if (!now.tabs || now.sig === this.last.sig) { clearTimeout(this.timer); this.timer = null; return; }
    const wait = this.last.time + EVERY - Date.now();
    if (wait <= 0) this.write(now);
    else if (!this.timer) { this.timer = setTimeout(() => { this.timer = null; if (this.now && this.now.tabs) this.write(this.now); }, wait); this.timer.unref(); }
  }
  // As Bifrost closes.
  finish() {
    if (!this.q || !this.on) return;
    try { const now = stateOf(Object.values(ctx.sessionStore.state.windows), Date.now()); if (now.tabs) this.write(now); } catch (e) { console.warn('[tab history]', e.message); }
  }

  write(state) {
    if (!state.tabs || state.sig === this.last.sig) return;
    clearTimeout(this.timer); this.timer = null;
    try {
      ctx.db.tx(() => {
        const layout = state.wins.map((l) => ({ a: l.a, s: l.s, g: l.g, p: l.p, t: l.t.map((t) => [this.q.page.get(t.url, t.title, t.favicon).id, t.w, t.pin, t.g, t.p, t.on]) }));
        this.q.add.run(state.time, state.sig, state.tabs, JSON.stringify(layout));
      });
      this.last = { sig: state.sig, time: state.time };
      this.changed();
      if (Date.now() - this.pruned > 6 * HOUR && this.pruned) this.prune();
    } catch (e) { console.warn('[tab history] not kept:', e.message); }
  }
  changed() { require('./api').broadcastToPages('tab-history-changed', {}); }

  // Fewer of them the older they are (of an hour's, and of a day's: the last, and the one with the most tabs), and no
  // pages that none of them has any more.
  prune(now = Date.now()) {
    if (!this.q) return 0;
    this.pruned = Date.now();
    const keepFor = Math.max(1, Number(ctx.settings.get('privacy.tabHistory.days')) || 60) * DAY;
    const lots = new Map(), drop = [];
    for (const r of this.q.list.all()) {
      const age = now - r.time;
      if (age < DAY) continue;
      if (age > keepFor) { drop.push(r.id); continue; }
      const d = new Date(r.time), key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` + (age < 8 * DAY ? ' ' + d.getHours() : '');
      if (!lots.has(key)) lots.set(key, []);
      lots.get(key).push(r);
    }
    for (const list of lots.values()) {   // (newest first)
      const most = list.reduce((a, b) => (b.tabs > a.tabs ? b : a));
      for (const r of list) if (r !== list[0] && r !== most) drop.push(r.id);
    }
    if (drop.length) ctx.db.tx(() => { for (const id of drop) this.q.del.run(id); });
    this.sweep();
    if (drop.length) this.changed();
    return drop.length;
  }
  sweep() {
    const used = new Set();
    for (const r of this.q.list.all()) for (const l of JSON.parse(r.layout)) for (const t of l.t) used.add(t[0]);
    const gone = this.q.pages.all().filter((p) => !used.has(p.id));
    if (gone.length) ctx.db.tx(() => { for (const p of gone) this.q.delPage.run(p.id); });
  }

  // (a state's tab whose page is gone isn't shown: read, below)
  forget(urls) {
    if (!this.q) return;
    if (!urls) ctx.db.db.exec('DELETE FROM tab_states; DELETE FROM tab_pages;');
    else ctx.db.tx(() => { for (const u of urls) this.q.delUrl.run(plain(u), plain(u).replace(/[\\%_]/g, '\\$&') + '#%'); });
    // (what's open now is noted again when it next changes)
    this.now = null; this.readLast();
    if (!urls) { clearTimeout(this.timer); this.timer = null; }
    this.changed();
  }
  forgetRange(start, end) {
    if (!this.q) return;
    ctx.db.db.prepare('DELETE FROM tab_states WHERE time >= ? AND time < ?').run(start, end);
    this.sweep();
    this.now = null; this.readLast();
    this.changed();
  }
  remove(id) { this.q.del.run(Number(id)); this.readLast(); this.sweep(); this.changed(); return true; }

  // ------------------------------------------------------------ for the History page
  pages() { return new Map(this.q.pages.all().map((p) => [p.id, p])); }
  // Newest first; with text, those that had a tab with it in its name or address (and how many of them).
  list(text = '') {
    const words = String(text).toLowerCase().split(/\s+/).filter(Boolean), pages = this.pages();
    const hits = words.length ? new Set([...pages.values()].filter((p) => { const s = (p.title + ' ' + p.url).toLowerCase(); return words.every((w) => s.includes(w)); }).map((p) => p.id)) : null;
    const out = [];
    for (const r of this.q.list.all()) {
      const wins = JSON.parse(r.layout);
      let tabs = 0, found = 0;
      const spaces = new Set();
      wins.forEach((l, i) => { for (const t of l.t) { if (!pages.has(t[0])) continue; tabs++; spaces.add(i + ':' + t[1]); if (hits && hits.has(t[0])) found++; } });
      if (!tabs || (hits && !found)) continue;
      out.push({ id: r.id, time: r.time, tabs, spaces: spaces.size, windows: wins.filter((l) => l.t.some((t) => pages.has(t[0]))).length, found });
    }
    return out;
  }
  // One of them: its windows, each with its spaces, each with its tabs, and which of those are open now.
  read(id) {
    const r = this.q.get.get(Number(id));
    if (!r) return null;
    const pages = this.pages(), open = new Set(ctx.registry.allTabs().map(({ tab }) => plain(tab.url)));
    const windows = JSON.parse(r.layout).map((l) => ({
      spaces: l.s.map(([sid, name, icon, color], i) => ({
        id: sid, name, icon, color, active: l.a === i,
        tabs: l.t.filter((t) => t[1] === i && pages.has(t[0])).map((t) => { const p = pages.get(t[0]), g = l.g[t[3]]; return { url: p.url, title: p.title, favicon: p.favicon, pinned: !!t[2], group: g ? { n: t[3], title: g[0], color: g[1], collapsed: !!g[2] } : null, split: l.p[t[4]] ? { n: t[4], column: !!l.p[t[4]][0], sizes: l.p[t[4]][1] } : null, active: !!t[5], open: open.has(plain(p.url)) }; }),
      })).filter((s) => s.tabs.length),
    })).filter((w) => w.spaces.length);
    return { id: r.id, time: r.time, windows };
  }
  // A window just as it was, to open (state.js restore), with ids of its own.
  windowState(win) {
    const id = (p) => p + crypto.randomBytes(6).toString('hex');
    const ui = { version: 1, activeWorkspaceId: null, workspaces: [], tabs: [], groups: [], splits: [] };
    for (const s of win.spaces) {
      const w = { id: id('w'), name: s.name, icon: s.icon, color: s.color || null, activeTabId: null }, groups = new Map(), splits = new Map();
      ui.workspaces.push(w);
      if (s.active || !ui.activeWorkspaceId) ui.activeWorkspaceId = w.id;
      for (const t of s.tabs) {
        const tab = { id: id('t'), workspaceId: w.id, url: t.url, title: t.title, favicon: t.favicon, pinned: t.pinned, groupId: null, splitId: null };
        if (t.group && !t.pinned) { if (!groups.has(t.group.n)) { const g = { id: id('g'), title: t.group.title, color: t.group.color, collapsed: t.group.collapsed, workspaceId: w.id }; groups.set(t.group.n, g); ui.groups.push(g); } tab.groupId = groups.get(t.group.n).id; }
        if (t.split) { if (!splits.has(t.split.n)) splits.set(t.split.n, { id: id('s'), tabIds: [], orientation: t.split.column ? 'column' : 'row', sizes: t.split.sizes, workspaceId: w.id }); const sp = splits.get(t.split.n); sp.tabIds.push(tab.id); tab.splitId = sp.id; }
        if (t.active) w.activeTabId = tab.id;
        ui.tabs.push(tab);
      }
      // (a split some of whose pages you've deleted since: what's left of it stands on its own)
      for (const sp of splits.values()) { if (sp.tabIds.length > 1) { if (sp.sizes.length !== sp.tabIds.length) sp.sizes = []; ui.splits.push(sp); } else for (const t of ui.tabs) if (t.splitId === sp.id) t.splitId = null; }
      if (!w.activeTabId) w.activeTabId = ui.tabs.find((t) => t.workspaceId === w.id).id;
    }
    return ui;
  }
}

module.exports = { TabHistory, _stateOf: stateOf };
