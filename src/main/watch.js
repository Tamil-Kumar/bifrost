'use strict';
// Pages you watch ("Tell me when this changes"): a part of a page you pointed at, or all of it. Bifrost loads the page by
// itself now and then, out of sight (watch-look.js), and compares it with how it was (shared/watch-text.js). What's
// different is only told of once a second look, moments later, says the same: what came and went between the two is that
// page's own noise, and is learned. A page that can't be read (you're signed out, the site is down, it asks whether you're
// human) is never taken for a change; you're told when it stays that way. Then the system's own notification, and a mark on
// the window till you've seen it. Nothing runs while nothing is watched.
const { EventEmitter } = require('node:events');
const { Notification, nativeImage, net, powerMonitor, webContents } = require('electron');
const ctx = require('./context');
const { pageOf } = require('../shared/defaults');
const W = require('../shared/watch-text');
const L = require('./watch-look');

const TEST = process.env.BIFROST_TEST === '1';
const MIN = 60e3, HOUR = 60 * MIN;
const MOST = 200, KEEP = 100;              // pages watched; changes kept of each
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
const pace = (ms) => (TEST && process.env.BIFROST_WATCH_PACE ? ms * Number(process.env.BIFROST_WATCH_PACE) : ms);   // (tests don't wait minutes)
const web = (url) => /^https?:/i.test(url || '');
const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
const TOLD_AT_ONCE = new Set(['signin', 'human', 'missing', 'lost', 'refused']);
const ONE_AT_A_TIME = new Set(['web.whatsapp.com', 'messages.google.com']);   // (open a second time, they stop in the first)

class Watcher extends EventEmitter {
  constructor() {
    super();
    this.all = null;             // id -> what's watched (its last look, a page's whole text, stays in the database)
    this.trials = new Map();     // what you've picked and not started watching yet
    this.nextTrial = 1;
    this.timer = null;
    this.running = null;         // the id being looked at
    this.asleep = false;
    this.shown = new Map();      // notifications still up
    this.removed = new Map();    // the last ones removed, for Undo
  }

  // ------------------------------------------------------------ what's watched
  init() {
    if (this.all) return;
    const db = ctx.db.db;
    this.q = {
      list: db.prepare('SELECT id, created, url, data FROM watches ORDER BY created DESC, id DESC'),
      base: db.prepare('SELECT base FROM watches WHERE id = ?'),
      add: db.prepare('INSERT INTO watches (created, url, data, base) VALUES (?, ?, ?, ?) RETURNING id'),
      save: db.prepare('UPDATE watches SET data = ?, url = ? WHERE id = ?'),
      saveBase: db.prepare('UPDATE watches SET base = ? WHERE id = ?'),
      del: db.prepare('DELETE FROM watches WHERE id = ?'),
      changes: db.prepare('SELECT id, time, seen, data FROM watch_changes WHERE watch_id = ? ORDER BY time DESC, id DESC LIMIT ?'),
      change: db.prepare('SELECT id, watch_id, time, seen, data FROM watch_changes WHERE id = ?'),
      addChange: db.prepare('INSERT INTO watch_changes (watch_id, time, seen, data) VALUES (?, ?, ?, ?) RETURNING id'),
      delChange: db.prepare('DELETE FROM watch_changes WHERE id = ?'),
      trim: db.prepare('DELETE FROM watch_changes WHERE watch_id = ? AND id NOT IN (SELECT id FROM watch_changes WHERE watch_id = ? ORDER BY time DESC, id DESC LIMIT ?)'),
      count: db.prepare('SELECT COUNT(*) AS n FROM watch_changes WHERE watch_id = ?'),
      unseen: db.prepare('SELECT watch_id AS id, COUNT(*) AS n FROM watch_changes WHERE seen = 0 GROUP BY watch_id'),
      oldest: db.prepare('SELECT MIN(time) AS t FROM watch_changes WHERE watch_id = ? AND seen = 0'),
      see: db.prepare('UPDATE watch_changes SET seen = 1 WHERE watch_id = ? AND seen = 0'),
      seeAll: db.prepare('UPDATE watch_changes SET seen = 1 WHERE seen = 0'),
    };
    this.all = new Map();
    const unseen = new Map(this.q.unseen.all().map((r) => [Number(r.id), Number(r.n)]));
    for (const r of this.q.list.all()) {
      let d = null;
      try { d = JSON.parse(r.data); } catch { continue; }
      this.all.set(Number(r.id), Object.assign(d, { id: Number(r.id), created: r.created, url: r.url, unseen: unseen.get(Number(r.id)) || 0 }));
    }
    try {
      powerMonitor.on('suspend', () => { this.asleep = true; clearTimeout(this.timer); });
      // (the network takes a moment to come back)
      powerMonitor.on('resume', () => { this.asleep = false; this.wait = Date.now() + 20e3; this.plan(); });
    } catch { /* not here */ }
    ctx.settings.on('changed', ({ path }) => { if (!path || path.startsWith('watching')) this.plan(); });
    ctx.registry.on('tabs-changed', () => { if (this.live && !this.running) this.plan(); });
    this.wait = Date.now() + pace(12e3);   // (Bifrost has only just started: what you're opening goes first)
    this.plan();
    if (this.all.size) this.tellWindows();
  }
  get enabled() { return ctx.settings.get('watching.enabled') !== false; }
  get(id) { this.init(); return this.all.get(Number(id)) || null; }
  save(w) { if (ctx.quitting || !this.all.has(w.id)) return; const { id, created, url, unseen, busy, asked, nudged, ...data } = w; if (data.state === 'offline') data.state = 'ok'; this.q.save.run(JSON.stringify(data), url, id); }
  baseOf(w) { const r = this.q.base.get(w.id); try { return JSON.parse(r.base) || {}; } catch { return {}; } }
  saveBase(w, base) { if (!ctx.quitting && this.all.has(w.id)) this.q.saveBase.run(JSON.stringify(base), w.id); }

  // How it's told to the windows and the Watching page.
  view(w) {
    const last = this.q.changes.all(w.id, 1)[0];
    let news = null;
    if (last) { try { const d = JSON.parse(last.data); news = { id: Number(last.id), time: last.time, seen: !!last.seen, type: d.type, text: W.tell(d, { max: 2 }) }; } catch { news = null; } }
    return { id: w.id, url: w.url, title: w.title, host: hostOf(w.url), kind: w.kind, picture: !!w.picture, now: w.now || '', number: w.num || null, want: w.want, every: w.every, paused: !!w.paused, state: w.state || 'ok', since: w.since || 0, looked: w.looked || 0, next: w.next || 0, created: w.created, unseen: w.unseen, unseenFrom: w.unseen ? Number(this.q.oldest.get(w.id).t) || 0 : 0, busy: !!w.busy, last: news, many: this.countOf(w.id), often: (w.often || 0) >= 5, tabOnly: this.tabOnly(w), quiet: ['shapes', 'places', 'spots'].reduce((n, k) => n + Object.keys((w.noise && w.noise[k]) || {}).length, 0) };
  }
  tabOnly(w) { return ONE_AT_A_TIME.has(hostOf(w.url)); }
  countOf(id) { return Number(this.q.count.get(id).n); }
  list() { this.init(); return [...this.all.values()].map((w) => this.view(w)); }
  tellWindows() {
    if (this.telling) return;
    this.telling = setTimeout(() => {
      this.telling = null;
      if (ctx.quitting) return;
      const list = this.list();
      for (const ctl of ctx.registry.list()) if (!ctl.isPrivate) ctl.send('watches', list);
      for (const wc of webContents.getAllWebContents()) if (!wc.isDestroyed() && wc.getType() === 'webview' && wc.getURL().startsWith('bifrost://watching')) wc.send('watches', list);
    }, 60);
  }
  changes(id, n = KEEP) {
    this.init();
    return this.q.changes.all(Number(id), n).map((r) => { let d = {}; try { d = JSON.parse(r.data); } catch { d = {}; } return { id: Number(r.id), time: r.time, seen: !!r.seen, text: W.tell(d, { max: 12 }), v: typeof d.v === 'number' ? d.v : null, type: d.type }; });
  }

  // ------------------------------------------------------------ picking it (ui/js/watch.js)
  // What the window asks of the page while you point at a part of it, and what you took: kept here till you say what to be
  // told of, while a first look, the way every later one goes, already sees whether that works.
  async call(guest, ctl, { do: what, a = 0, b = 0 } = {}) {
    if (!web(guest.getURL())) return null;
    if (ctl.isPrivate) return { isPrivate: true };
    if (what === 'start') {
      const type = await L.ask(guest, 'type');
      if (!type) return null;
      return /html|xml|json|^text\//.test(type) ? { ok: true, whole: W.readable(guest.getURL()) !== guest.getURL() } : { ok: true, file: true };
    }
    if (what === 'aim') return L.ask(guest, 'aim', Number(a) || 0, Number(b) || 0);
    if (what === 'again' || what === 'marked') return L.ask(guest, what);
    if (what === 'wider' || what === 'scroll') return L.ask(guest, what, Number(a) || 0);
    if (what !== 'take' && what !== 'page') return null;
    this.init();
    const page = await L.ask(guest, 'page'), took = what === 'take' ? await L.ask(guest, 'take') : {};
    if (!page || !took || took.empty) return took && took.empty ? { empty: true } : null;
    const inner = await L.ask(guest, 'size') || [1280, 900];
    const url = guest.getURL(), now = Date.now();
    const t = { id: this.nextTrial++, url, title: tidy(guest.getTitle()) || hostOf(url), width: clamp(inner[0], 900, 1920), height: clamp(inner[1], 600, 1400), kind: took.pick ? 'part' : 'page', pick: took.pick || null, look: took.frame || W.readable(url), page: Object.assign(page, { time: now }), snap: took.pick ? Object.assign(took.snap, { time: now }) : null, near: took.near || [], wcId: guest.id, first: null };
    if (took.frame) { t.title = hostOf(took.frame); }
    this.trials.set(t.id, t);
    if (this.trials.size > 8) this.trials.delete(this.trials.keys().next().value);
    t.first = this.first(t);
    const snap = t.snap || t.page, n = t.snap ? W.valueOf(t.snap) : null;
    return { id: t.id, kind: t.kind, title: t.title, url, text: t.snap ? W.bare(t.snap.lines.join('\t'), 220) : '', lines: snap.lines.length, picture: !!(t.snap && !t.snap.lines.length), number: n && { v: n.v, s: n.s, money: n.money }, waiting: t.snap ? W.waiting(t.snap.lines.join(' ')) : W.waiting(t.page.lines.slice(0, 200).join(' ')), box: took.box || null, frame: took.frame || '' };
  }
  // A file (a PDF, a picture) open in a tab.
  file(guest, ctl) {
    if (ctl.isPrivate) return { isPrivate: true };
    const url = guest.getURL();
    const t = { id: this.nextTrial++, url, title: tidy(guest.getTitle()) || url.split(/[?#]/)[0].split('/').pop() || hostOf(url), kind: 'file', wcId: guest.id };
    this.trials.set(t.id, t);
    t.first = this.first(t);
    return { id: t.id, kind: 'file', title: t.title, url, text: '', lines: 0 };
  }

  // The first look: whether Bifrost sees by itself what you see.
  async first(t) {
    if (ONE_AT_A_TIME.has(hostOf(t.url))) return { ok: false, why: 'one' };
    if (t.kind === 'file') {
      const got = await L.lookAtFile(t.url);
      return got.file ? { ok: true, got } : { ok: false, why: W.trouble(got) || 'down' };
    }
    const seen = t.snap || t.page, size = t.page.lines.join('\n').length;
    t.at = Date.now();
    const got = await L.look(t.look || t.url, { picks: [t.pick], was: [W.hashOf(seen, !t.pick)], size: t.look !== t.url ? 0 : size, width: t.width, height: t.height, stopped: () => !this.trials.has(t.id) && !t.adding });
    if (got.stopped) return { ok: false, why: 'stopped' };
    if (got.file) return { ok: false, why: 'unseen' };
    const why = W.trouble(Object.assign({ snap: got.page, part: t.pick ? !!(got.reads && got.reads[0] && got.reads[0].part) : true }, got), t.look !== t.url ? null : { snap: t.page, url: t.url, password: false });
    if (why) return { ok: false, why, got };
    if (t.pick) {
      const r = got.reads[0];
      if (!r.part) return { ok: false, why: 'unseen', got };
      const same = r.part.lines.length === t.snap.lines.length && r.part.lines.every((l, i) => W.same(l, t.snap.lines[i], { page: true }));
      return { ok: true, got, text: same ? '' : W.bare(r.part.lines.join('\t'), 160) };
    }
    if (t.look === t.url) {
      const has = new Set(got.page.lines), both = t.page.lines.filter((l) => has.has(l)).length;
      if (t.page.lines.length >= 4 && both < t.page.lines.length * 0.25) return { ok: false, why: 'unseen', got };
    }
    return { ok: true, got };
  }
  async tryOut(id) { const t = this.trials.get(Number(id)); if (!t) return null; const r = await t.first; return { ok: r.ok, why: r.why || '', says: r.why ? this.whyText(r.why) : null, text: r.text || '' }; }
  drop(id) { this.trials.delete(Number(id)); return true; }
  whyText(why) {
    if (why === 'unseen') return ['That isn’t there when Bifrost opens the page by itself', 'It may only be there after a search, a click or a form.'];
    if (why === 'one') return ['This site can only be open once at a time', ''];
    return W.WHY[why] || W.WHY.down;
  }

  // Watched from now on. want: { type, n, text }; every: minutes, 0 for "while its tab is open".
  // instead: one of them whose part is picked again.
  async add(id, { want = null, every = 15, title = '', instead = 0 } = {}) {
    this.init();
    const t = this.trials.get(Number(id)), old = instead ? this.get(instead) : null;
    if (!t) return { ok: false, why: 'gone' };
    if (!old && this.all.size >= MOST) return { ok: false, why: 'full', says: [`${MOST} pages are being watched`, 'Remove one you don’t need any more.'] };
    every = Number(every);
    if (!W.EVERY.some(([m]) => m === every)) every = 15;
    want = clean(want);
    t.adding = true;
    let base, got = null;
    if (every === 0) base = this.baseFrom({ kind: t.kind, want }, { url: t.url, page: t.page, reads: [{ part: t.snap, near: t.near }] });
    else {
      const r = await t.first;
      if (!r.ok) { t.adding = false; return { ok: false, why: r.why, says: this.whyText(r.why) }; }
      got = r.got;
      base = this.baseFrom({ kind: t.kind, want }, got);
    }
    this.trials.delete(t.id);
    const now = Date.now();
    const ticking = every && got && got.moving && got.moving.length ? W.learn(null, got.moving.map((m) => ({ text: m.text, place: m.place, after: W.gist(m.after).slice(0, 60) })), got.page) : null;
    const w = { title: tidy(title) || (old && old.title) || t.title, kind: t.kind, picture: !!(t.snap && !t.snap.lines.length), pick: t.pick, look: t.look && t.look !== t.url ? t.look : '', want, every, width: t.width, height: t.height, state: 'ok', since: now, fails: 0, looked: now, next: now + (t.kind === 'page' && every ? 0 : pace(every === 0 ? 15e3 : 25e3)), settling: t.kind === 'page' && every && want.type === 'any' ? (now - t.at > 20e3 ? 'old' : 1) : 0, noise: ticking };
    this.keep(w, base);
    if (old) {
      Object.assign(old, { settling: 0, often: 0 }, w, { url: t.url, streak: null, restless: 0, told: '' });
      this.save(old); this.saveBase(old, base); this.tellWindows(); this.plan();
      return { ok: true, watch: this.view(old) };
    }
    const row = this.q.add.get(now, t.url, JSON.stringify(w), JSON.stringify(base));
    Object.assign(w, { id: Number(row.id), created: now, url: t.url, unseen: 0 });
    this.all = new Map([[w.id, w], ...this.all]);
    ctx.settings.set('watching.every', every || ctx.settings.get('watching.every') || 15);
    this.tellWindows();
    this.plan();
    return { ok: true, watch: this.view(w) };
  }

  // ------------------------------------------------------------ what you change about it
  set(id, patch = {}) {
    const w = this.get(id);
    if (!w) return null;
    if (patch.title !== undefined) w.title = tidy(patch.title).slice(0, 200) || w.title;
    if (patch.every !== undefined && W.EVERY.some(([m]) => m === Number(patch.every)) && !(w.every === 0 && this.tabOnly(w))) {
      const inTab = w.every === 0;
      w.every = Number(patch.every);
      // (from its tab to by itself: whether that works shows at once)
      w.next = Math.min(w.next || Infinity, Date.now() + pace(w.every === 0 ? 1000 : inTab ? 0 : w.every * MIN));
      if (w.state === 'closed') w.state = 'ok';
    }
    if (patch.want !== undefined) {
      w.want = clean(patch.want);
      const base = this.baseOf(w);
      if (base.snap) { this.facts(w, base, base.snap); this.saveBase(w, base); }
    }
    if (patch.paused !== undefined) { w.paused = !!patch.paused; if (!w.paused) w.next = Date.now(); }
    if (patch.noise === null) w.noise = null;
    this.save(w); this.tellWindows(); this.plan();
    return this.view(w);
  }
  remove(id) {
    const w = this.get(id);
    if (!w) return null;
    const { unseen, busy, asked, nudged, ...keep } = w;
    const back = { w: keep, base: (this.q.base.get(w.id) || {}).base, changes: this.q.changes.all(w.id, KEEP).map((c) => [c.time, c.seen, c.data]) };
    this.all.delete(w.id);
    this.q.del.run(w.id);
    for (const [k, n] of this.shown) if (n.watch === w.id) { try { n.close(); } catch { /* gone */ } this.shown.delete(k); }
    this.tellWindows(); this.plan();
    this.removed.set(w.id, back);
    if (this.removed.size > 20) this.removed.delete(this.removed.keys().next().value);
    return true;
  }
  // (one that was removed, back as it was)
  undoRemove(was) {
    const back = this.removed.get(Number(was));
    this.removed.delete(Number(was));
    if (!back) return null;
    const { id, created, url, ...data } = back.w;
    const row = this.q.add.get(created, url, JSON.stringify(data), back.base);
    const w = Object.assign(data, { id: Number(row.id), created, url, unseen: back.changes.filter((c) => !c[1]).length });
    for (const [time, seen, text] of back.changes.reverse()) this.q.addChange.get(w.id, time, seen, text);
    this.all.set(w.id, w);
    this.all = new Map([...this.all].sort((a, b) => b[1].created - a[1].created));
    this.tellWindows(); this.plan();
    return this.view(w);
  }
  seen(id) {
    this.init();
    if (id === 'all') { this.q.seeAll.run(); for (const w of this.all.values()) w.unseen = 0; }
    else { const w = this.get(id); if (!w || !w.unseen) return false; this.q.see.run(w.id); w.unseen = 0; }
    this.tellWindows();
    return true;
  }
  // "Don't tell me about this": what changed that time is part of the page's noise.
  ignore(id, changeId) {
    const w = this.get(id), c = this.q.change.get(Number(changeId));
    if (!w || !c || Number(c.watch_id) !== w.id) return false;
    let d = {};
    try { d = JSON.parse(c.data); } catch { return false; }
    // (one line of a kind only: its numbers. Anything else: the spot it's in, or the place that's all such)
    const last = this.baseOf(w), noise = W.learn(w.noise, [...(d.pairs || []), ...(d.added || []), ...(d.removed || [])], last.snap);
    w.noise = noise;
    this.q.delChange.run(c.id);
    w.unseen = Number((this.q.unseen.all().find((r) => Number(r.id) === w.id) || {}).n || 0);
    this.save(w); this.tellWindows();
    return true;
  }

  // ------------------------------------------------------------ when
  get live() { for (const w of this.all.values()) if (w.every === 0 && !w.paused) return true; return false; }
  // (one you've asked for now is looked at even while it's paused, or all of them are)
  due(w) { return w.busy || ((w.paused || !this.enabled) && !w.asked) ? Infinity : w.next || 0; }
  plan() {
    clearTimeout(this.timer);
    this.timer = null;
    if (!this.all || !this.all.size || this.running || this.asleep || ctx.quitting) return;
    let at = Infinity;
    const now = Date.now();
    for (const w of this.all.values()) {
      // (planned by a clock that's been set back since)
      if (w.next - now > 1.5 * Math.max(w.every, 360) * MIN) w.next = now;
      at = Math.min(at, this.due(w));
    }
    if (at === Infinity) return;
    this.timer = setTimeout(() => this.run().catch((e) => console.error('[watch]', e)), Math.max(0, Math.min(Math.max(at, this.wait || 0) - Date.now(), 6 * HOUR)));
    this.timer.unref();
  }
  async run() {
    if (this.running || this.asleep || ctx.quitting) return;
    try {
      for (;;) {
        const now = Date.now();
        if (now < (this.wait || 0) - 50) break;
        const w = [...this.all.values()].filter((x) => this.due(x) <= now).sort((a, b) => this.due(a) - this.due(b))[0];
        if (!w || this.asleep || ctx.quitting) break;
        this.running = w.id;
        await this.check(w);
        await nap(w.asked ? 100 : 600);   // (many at once don't take the machine over)
      }
    } finally { this.running = null; this.plan(); }
  }
  later(w, ms) { w.next = Date.now() + pace(ms * (0.96 + Math.random() * 0.08)); }
  // Now, whatever its turn: when it's done, says how it went.
  async now(id) {
    const w = this.get(id);
    if (!w) return null;
    const before = w.changed || 0;
    if (!w.busy) {
      w.next = 0;
      w.asked = true;
      this.wait = 0;
      if (!this.running) this.run().catch(() => {});
    }
    for (let i = 0; i < 1200 && (w.busy || w.next === 0) && this.all.has(w.id); i++) await nap(100);
    w.asked = false;
    return { changed: (w.changed || 0) > before, state: w.state, view: this.view(w) };
  }

  // ------------------------------------------------------------ a look
  async look(w, base) {
    if (w.every === 0) return this.lookInTab(w);
    if (w.kind === 'file') return L.lookAtFile(w.url);
    const seen = base.snap || { lines: [] };
    return L.look(w.look || w.url, { picks: [w.pick], was: base.gone ? [0] : [W.hashOf(seen, !w.pick)], size: base.size || 0, width: w.width, height: w.height, stopped: () => ctx.quitting || this.asleep || !this.all.has(w.id) });
  }
  // …in the tab it's open in, which changes by itself: nothing is loaded.
  async lookInTab(w) {
    const at = pageOf(w.url);
    const t = ctx.registry.allTabs().find((x) => x.tab.wcId != null && pageOf(x.tab.url) === at && !x.tab.discarded);
    const guest = t && webContents.fromId(t.tab.wcId);
    if (!guest || guest.isDestroyed()) return { closed: true };
    const got = await L.within(L.ask(guest, 'look', w.pick ? [w.pick] : null, true), 8000);
    return got ? Object.assign(got, { status: 200 }) : { closed: true };
  }

  // What a look is kept as, to compare the next with.
  baseFrom(w, got) {
    if (w.kind === 'file') return { file: got.file, url: got.url };
    const r = w.kind === 'part' ? got.reads[0] : null, snap = r ? r.part : got.page;
    snap.time = Date.now();
    const base = { snap, url: got.url, password: !!got.password, size: got.page.lines.join('\n').length };
    if (r) { base.page = { lines: got.page.lines.slice(0, 200) }; base.near = r.near || []; }
    this.facts(w, base, snap);
    return base;
  }
  facts(w, base, snap) {
    const n = W.valueOf(snap);
    base.v = n ? n.v : null;
    base.s = n ? n.s : '';
    base.had = !!(w.want && w.want.text) && W.says(snap, w.want.text);
  }
  // (what it says now, and the number in it, for the lists)
  keep(w, base) {
    w.now = w.kind === 'part' && base.snap && base.snap.lines.length ? W.bare(base.snap.lines.join('\t'), 200) : '';
    w.num = w.now && base.v != null ? { v: base.v, s: base.s } : null;
  }

  // What one look says, against how it was: { hit, turn }.
  judge(w, base, got) {
    if (w.kind === 'file') return got.file.sum === base.file.sum ? { hit: null, turn: false } : { hit: { type: 'file', from: bytes(base.file.size), to: bytes(got.file.size) }, turn: true };
    const opts = { page: w.kind === 'page', noise: w.noise };
    if (w.kind === 'page') { got.page.time = Date.now(); return W.see(w.want, base, got.page, opts); }
    const r = got.reads[0], was = base.snap;
    // (what you picked was the newest of a list, and there's another above it: that's the news. One that was there before,
    // and yours is gone: it's the newest again, which isn't)
    if ((!w.want || w.want.type === 'any') && r.top && r.top.snap && r.top.key) {
      if (!(w.pick.item.known || []).some((k) => W.norm(k) === W.norm(r.top.key))) return { hit: { type: 'top', text: r.top.key }, turn: true };
      if (!r.part) return { hit: null, turn: true };
    }
    if (!r.part) {
      if (base.gone) return { hit: null, turn: false };
      // (waiting for a price, or for words, there's nothing to tell till it's back)
      if (w.want && w.want.type !== 'any' && !(w.want.type === 'unsays' && base.had)) return { hit: null, turn: true };
      const d = W.diff({ lines: base.near || [] }, { lines: r.near || [] }), line = d ? (d.pairs[0] && d.pairs[0].to) || (d.added[0] && d.added[0].text) || '' : '';
      const said = w.want && w.want.type === 'unsays' && base.had;
      return { hit: said ? { type: 'unsays', text: w.want.text, line } : { type: 'gone', text: W.bare(was.lines.join('\t'), 120), line }, turn: true };
    }
    r.part.time = Date.now();
    if (base.gone) {
      if (!w.want || w.want.type === 'any') return { hit: { type: 'any', pairs: [], added: [{ text: r.part.lines.join('\t'), place: '' }], removed: [] }, turn: true };
      return Object.assign(W.see(w.want, { snap: { lines: [] }, v: null, had: false }, r.part, opts), { turn: true });
    }
    return W.see(w.want, base, r.part, opts);
  }

  // Why this look can't be gone by, if it can't.
  whyNot(w, base, got) {
    if (got.closed) return 'closed';
    if (w.kind === 'file') return got.file ? '' : W.trouble(got) || 'down';
    if (got.file) return 'down';
    const was = w.kind === 'part' ? base.page : base.snap;
    const part = w.kind === 'part' ? !!(got.reads && got.reads[0] && got.reads[0].part) : true;
    const why = W.trouble(Object.assign({ snap: got.page, part }, got), { snap: was, url: base.url, password: base.password });
    if (why) return why;
    if (part || base.gone || (got.reads[0].top && got.reads[0].top.snap)) return '';
    // (the part is gone: is the page still that page, or another altogether?)
    const has = new Set(got.page.lines), both = was && was.lines.length ? was.lines.filter((l) => has.has(l)).length / was.lines.length : 1;
    return both < 0.35 ? 'lost' : '';
  }

  async check(w) {
    w.busy = true;
    this.tellWindows();
    try {
      const base = this.baseOf(w);
      if (w.every !== 0 && !online()) { this.offline(w); return; }
      const got = await this.look(w, base);
      if (!this.all.has(w.id)) return;
      if (got.stopped) { this.later(w, 30e3); return; }
      const why = this.whyNot(w, base, got);
      if (why) { await this.trouble(w, why, base); return; }
      // (what ticks on in the page while it's looked at isn't news)
      if (got.moving && got.moving.length) w.noise = W.learn(w.noise, got.moving.map((m) => ({ text: m.text, place: m.place, after: W.gist(m.after).slice(0, 60) })), got.page);
      const one = this.judge(w, base, got);
      if (w.settling) {
        // (seconds after the first: what's different is what this page never says twice, or says because you've been. When
        // the first is older than that, or was read too soon and much of it is different, it's this one that counts)
        const d = one.hit && one.hit.pairs ? [...one.hit.pairs, ...one.hit.added, ...one.hit.removed] : [];
        const over = w.settling === 'old' || (d.length > 8 && d.length > got.page.lines.length * 0.15);
        if (d.length && !over) w.noise = W.learn(w.noise, d, got.page);
        w.settling = !over ? 0 : w.settling === 'old' ? 1 : w.settling < 3 ? w.settling + 1 : 0;
        this.calm(w, base, got);
        w.next = w.settling ? Date.now() : Math.min(w.next, Date.now() + pace(25e3));
        this.save(w);
        return;
      }
      if (!one.turn) { this.calm(w, base, got); return; }
      // Something is different. Again, from the start, before anything is said of it.
      await nap(pace(w.every === 0 ? 2500 : w.every === 1 ? 3500 : 7000));
      const again = await this.look(w, base);
      if (!this.all.has(w.id)) return;
      if (again.stopped || this.whyNot(w, base, again)) { this.later(w, MIN); this.save(w); return; }
      const two = this.judge(w, base, again);
      if (!two.turn) { this.calm(w, base, again); this.quieten(w, one.hit, again); return; }
      let hit = two.hit;
      if (one.hit && two.hit && two.hit.pairs && one.hit.pairs && two.hit.type === 'any') {
        const { real, loose } = W.agree(one.hit, two.hit, { part: w.kind === 'part' });
        if (loose.length) w.noise = W.learn(w.noise, loose, w.kind === 'part' ? again.reads[0].part : again.page);
        if (!real) {
          // (different each time it's looked at)
          w.restless = (w.restless || 0) + 1;
          this.settled(w);
          if (w.kind === 'part' && w.restless >= 3) { w.state = 'restless'; w.since = Date.now(); }
          this.save(w);
          return;
        }
        hit = Object.assign(real, { type: 'any' });
      } else if (!one.hit !== !two.hit) { this.settled(w); this.save(w); return; }
      w.restless = 0;
      this.report(w, base, hit, again);
    } catch (e) {
      console.error('[watch]', w.url, e);
      this.later(w, 5 * MIN);
    } finally {
      w.busy = false;
      if (this.all.has(w.id)) { if (!w.next || w.next <= Date.now()) this.later(w, 10e3); this.tellWindows(); }
    }
  }

  settled(w, state = w.state === 'restless' ? 'restless' : 'ok') {
    w.fails = 0;
    if (state === 'ok') w.told = '';
    if (w.state !== state) { w.state = state; w.since = Date.now(); }
    w.looked = Date.now();
    this.later(w, w.every === 0 ? 15e3 : w.every * MIN);
  }
  // It says what it said. (Its ages and counts are kept up with, so the next look is compared with this one.)
  calm(w, base, got) {
    this.settled(w, base.lost && !got.reads[0].part ? 'lost' : 'ok');
    w.streak = null;
    w.often = 0;
    if (w.kind !== 'file' && !base.gone) {
      const next = this.baseFrom(w, got), page = w.kind === 'page';
      if (W.hashOf(next.snap, page) !== W.hashOf(base.snap, page) || next.url !== base.url || next.had !== base.had || String(next.near) !== String(base.near)) this.saveBase(w, next);
      this.keep(w, next);
    }
    this.save(w);
  }
  // (one look saw something the next didn't)
  quieten(w, hit, got) {
    if (!hit || !hit.pairs || w.kind !== 'page') return;
    w.noise = W.learn(w.noise, [...hit.pairs, ...hit.added], got.page);
    this.save(w);
  }

  report(w, base, hit, got) {
    // (the newest of a list: the one that's on top now is what's watched from here on)
    const r = w.kind === 'part' ? got.reads[0] : null, top = r && r.top && r.top.snap && r.top.key && (hit ? hit.type === 'top' : !r.part) ? r.top : null;
    if (top) {
      w.pick = Object.assign({}, w.pick, { text: top.snap.lines.join(' ').slice(0, 300), item: Object.assign({}, w.pick.item, { key: top.key, key2: '', i: 0, known: [...new Set([top.key, ...(w.pick.item.known || [])])].slice(0, 40) }) });
      r.part = top.snap;
    }
    const now = Date.now(), gone = w.kind === 'part' && !got.reads[0].part;
    // How it is now is what the next look is compared with.
    const next = gone ? Object.assign({}, base, { gone: true, near: got.reads[0].near || [], had: false }) : this.baseFrom(w, got);
    this.saveBase(w, next);
    this.settled(w);
    if (gone) { w.now = ''; w.num = null; } else this.keep(w, next);
    if (!hit) { this.save(w); return; }   // (what you're waiting for is off again: nothing to tell, and it can come again)
    // On a whole page, a number that's another one every time: told of twice, then left at that. (Never a price.)
    if (w.kind === 'page' && hit.type === 'any') {
      const was = w.streak || {}, tired = [];
      w.streak = {};
      hit.pairs = hit.pairs.filter((p) => {
        const kind = W.shape(p.to), k = `${p.place}|${kind}|${kind.length < 4 ? p.after : ''}`;
        if (W.shape(p.from) !== kind || (W.number(p.to) || {}).money) return true;
        w.streak[k] = Math.max(w.streak[k] || 0, (was[k] || 0) + 1);
        if (w.streak[k] < 3) return true;
        tired.push(p);
        return false;
      });
      if (tired.length) w.noise = W.learn(w.noise, tired, got.page);
      if (!hit.pairs.length && !hit.added.length && !hit.removed.length) { this.save(w); return; }
    } else w.streak = null;
    w.changed = now;
    w.often = w.kind === 'page' && hit.type === 'any' ? (w.often || 0) + 1 : 0;
    const id = Number(this.q.addChange.get(w.id, now, 0, JSON.stringify(short(hit))).id);
    this.q.trim.run(w.id, w.id, KEEP);
    w.unseen++;
    this.save(w);
    this.emit('change', w, hit);
    this.notify(w, W.tell(hit).join('\n'), id);
  }

  offline(w) { w.state = 'offline'; this.later(w, 45e3); }
  async trouble(w, why, base) {
    const now = Date.now();
    if (why === 'closed') { if (w.state !== 'closed') { w.state = 'closed'; w.since = now; } w.next = now + pace(15e3); this.save(w); return; }
    if (why === 'offline') { this.offline(w); return; }
    w.fails = (w.fails || 0) + 1;
    // (once is nothing: it's tried again soon)
    if (w.fails === 1 && !w.asked) { this.later(w, Math.min(w.every * MIN, 2 * MIN)); this.save(w); return; }
    if (w.state !== why) { w.state = why; w.since = now; }
    // (a site that's down is asked less and less, but never so little that you'd miss it coming back)
    const most = why === 'busy' ? 120 : now - w.since < 3 * HOUR ? 15 : 60;
    this.later(w, Math.max(w.every, TOLD_AT_ONCE.has(why) ? 15 : Math.min(5 * 2 ** Math.min(w.fails - 2, 5), most)) * MIN);
    if (why === 'lost' && base && !base.gone) this.saveBase(w, Object.assign(base, { gone: true, lost: true }));
    const tell = TOLD_AT_ONCE.has(why) || (now - w.since > 12 * HOUR && w.fails >= 6);
    if (tell && w.told !== why && !w.asked) {
      w.told = why;
      const [a, b] = W.WHY[why];
      this.notify(w, `Bifrost can’t watch it: ${a.charAt(0).toLowerCase() + a.slice(1)}. ${b}`, 0);
    }
    this.save(w);
  }
  // You're on the page, or on its site when it asked who you are: Bifrost can try again.
  visited(url) {
    if (!this.all || !this.all.size) return;
    const now = Date.now(), at = pageOf(url), host = hostOf(url);
    let any = false;
    for (const w of this.all.values()) {
      if (w.paused || w.state === 'ok' || w.state === 'restless' || now < (w.nudged || 0) + pace(20e3)) continue;
      if (pageOf(w.url) !== at && !((w.state === 'signin' || w.state === 'human') && hostOf(w.url) === host)) continue;
      w.nudged = now;
      w.next = Math.min(w.next || Infinity, now + pace(8e3));
      any = true;
    }
    if (any) this.plan();
  }

  // ------------------------------------------------------------ telling you
  icon(w) {
    try { const row = ctx.db.siteIcon(require('./icons').siteKey(w.url)); if (row && row.data && /^image\/(png|jpeg)$/.test(row.mime)) { const img = nativeImage.createFromBuffer(Buffer.from(row.data)); if (!img.isEmpty()) return img; } } catch { /* none */ }
    return undefined;
  }
  notify(w, body, changeId) {
    const toast = () => { const ctl = ctx.registry.lastFocused({ private: false }); if (ctl) ctl.send('toast', { text: `${W.clip(w.title, 40)}: ${body.split('\n')[0]}`, iconName: 'bell', timeout: 12000, actions: [{ label: 'Show', invoke: ['watch:open', w.id, changeId || 0] }] }); };
    this.emit('told', { id: w.id, title: w.title, body, changeId });
    if (!Notification.isSupported()) { toast(); return; }
    // (Linux's notifications can take < for markup)
    const plain = (s) => (process.platform === 'linux' ? s.replace(/</g, '‹').replace(/>/g, '›') : s);
    const n = new Notification({ title: plain(W.clip(w.title, 80)), body: plain(body), icon: this.icon(w), silent: ctx.settings.get('watching.sound') === false });
    n.watch = w.id;
    const key = `${w.id}:${changeId}`;
    this.shown.set(key, n);
    if (this.shown.size > 60) this.shown.delete(this.shown.keys().next().value);
    n.on('click', () => { this.shown.delete(key); this.open(w.id, changeId).catch(() => {}); });
    n.on('close', () => this.shown.delete(key));
    n.on('failed', (_e, err) => { this.shown.delete(key); console.warn('[watch] a notification didn’t show:', err); toast(); });
    n.show();
  }

  // The page, in a tab, as it is now, with what changed lit up.
  async open(id, changeId = 0) {
    const w = this.get(id);
    if (!w) return false;
    let ctl = ctx.registry.lastFocused({ private: false });
    if (!ctl) { ctl = ctx.windows.create(); for (let i = 0; i < 100 && !ctl.uiReady; i++) await nap(100); }
    if (ctl.win.isMinimized()) ctl.win.restore();
    ctl.win.show(); ctl.win.focus();
    const got = await ctl.request('open-watched', { url: w.url }, 20000).catch(() => null);
    this.seen(w.id);
    const guest = got && got.wcId != null ? webContents.fromId(got.wcId) : null;
    if (!guest) return false;
    const again = () => ctl.request('open-watched', { url: w.url, reload: true }, 20000).catch(() => null);
    if (w.kind === 'file') { if (got.there) await again(); return true; }
    let c = null;
    const row = changeId ? this.q.change.get(Number(changeId)) : null;
    try { c = row ? JSON.parse(row.data) : null; } catch { c = null; }
    const lines = c ? [...(c.pairs || []).map((p) => p.to), ...(c.added || []).map((l) => l.text), ...(c.line ? [c.line] : []), ...(c.type === 'top' ? [c.text] : c.type === 'number' ? [c.to] : [])].slice(0, 40) : [];
    const theme = require('../shared/themes').resolve(ctx.settings.get('appearance'), { systemDark: require('electron').nativeTheme.shouldUseDarkColors });
    const look = { color: theme.accent || theme.mauve, glow: ctx.settings.get('appearance.glow') !== 'off', moves: ctx.settings.get('animations.enabled') !== false };
    // (its tab has been open all along: what you've done in it is kept when it's from after what changed, says so already, or
    // changes by itself. Not when it's one Bifrost can't read any more: you're to see what it says now)
    if (got.there) {
      const light = (o) => L.within(L.ask(guest, 'show', w.pick, lines, Object.assign({}, look, o)), 4000);
      const current = w.every === 0 || (['ok', 'restless', 'offline'].includes(w.state) && (w.changed || 0) < (await L.within(L.ask(guest, 'since'), 4000) || 0));
      if (current) { await light(); return true; }
      if (lines.length && await light({ only: true })) return true;
      await again();
    }
    // (there's nothing to light up when it's all gone, nor on a page that draws its words as a picture)
    if (w.look || (!w.pick && !lines.length)) return true;
    // (as soon as it's there: pages take their time)
    for (let i = 0; i < 40; i++) {
      await nap(i < 10 ? 200 : 400);
      if (guest.isDestroyed() || (pageOf(guest.getURL()) !== pageOf(w.url) && i > 20)) return true;
      if (guest.isLoadingMainFrame() && i < 12) continue;
      if (await L.ask(guest, 'show', w.pick, lines, look).catch(() => null)) return true;
    }
    return true;
  }
}

const tidy = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const clamp = (n, a, b) => Math.max(a, Math.min(b, Math.round(Number(n) || a)));
const bytes = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);
const online = () => { try { return net.isOnline(); } catch { return true; } };
function clean(want) {
  const w = want || {};
  if ((w.type === 'below' || w.type === 'above') && Number.isFinite(Number(w.n))) return { type: w.type, n: Number(w.n), s: tidy(w.s).slice(0, 40) };
  if ((w.type === 'says' || w.type === 'unsays') && tidy(w.text)) return { type: w.type, text: tidy(w.text).slice(0, 300) };
  return { type: 'any' };
}
// (what's kept of a change: enough to say what it was and to find it on the page)
function short(hit) {
  const cut = (t) => String(t).slice(0, 600), h = Object.assign({}, hit);
  if (h.pairs) h.pairs = h.pairs.slice(0, 40).map((p) => ({ from: cut(p.from), to: cut(p.to), label: p.label, place: p.place, after: p.after }));
  for (const k of ['added', 'removed']) if (h[k]) h[k] = h[k].slice(0, 60).map((l) => ({ text: cut(l.text), place: l.place, after: l.after }));
  return h;
}

// (made the first time it's asked for)
const watcher = () => ctx.watcher || (ctx.watcher = new Watcher());

module.exports = { watcher };
