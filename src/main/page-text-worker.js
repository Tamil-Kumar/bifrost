'use strict';
// The text of pages you've read, in a file of its own (pages.db), kept and searched on a thread of its own: nothing in
// Bifrost waits for it. See page-text.js.
const { parentPort, workerData } = require('node:worker_threads');
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');

const MAX_PAGES = workerData.maxPages || 8000, MAX_CHARS = workerData.maxChars || 80e6;
let db = null, q = null, chars = 0, pages = 0;

function open() {
  if (db) return;
  try { start(); } catch (e) {
    if (!/malformed|not a database/i.test(e.message)) throw e;
    // (a file that can't be read any more: it starts again)
    for (const x of ['', '-wal', '-shm']) fs.rmSync(workerData.file + x, { force: true });
    start();
  }
  tidy();   // (what's left beside it when Bifrost ended all of a sudden)
}
function start() {
  const d = new DatabaseSync(workerData.file);
  try { ready(d); } catch (e) { try { d.close(); } catch { /* it wasn't open */ } throw e; }
  db = d;
}
// (secure_delete: what's taken out of the file is written over)
function ready(d) {
  d.exec(`PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 2000; PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS pages (id INTEGER PRIMARY KEY, url TEXT NOT NULL UNIQUE, title TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, first INTEGER NOT NULL, sum TEXT NOT NULL, len INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS pages_at ON pages(at);
    CREATE VIRTUAL TABLE IF NOT EXISTS said USING fts5(title, body, tokenize = 'unicode61 remove_diacritics 2');`);
  const p = (s) => d.prepare(s);
  q = {
    get: p('SELECT id, sum, len FROM pages WHERE url = ?'),
    add: p('INSERT INTO pages (url, title, at, first, sum, len) VALUES (?, ?, ?, ?, ?, ?)'),
    touch: p('UPDATE pages SET at = ?, title = ? WHERE id = ?'),
    change: p('UPDATE pages SET at = ?, title = ?, sum = ?, len = ? WHERE id = ?'),
    text: p('INSERT INTO said (rowid, title, body) VALUES (?, ?, ?)'),
    untext: p('DELETE FROM said WHERE rowid = ?'),
    drop: p('DELETE FROM pages WHERE id = ?'),
    oldest: p('SELECT id, len FROM pages ORDER BY at LIMIT 50'),
    range: p('SELECT id, len FROM pages WHERE (at >= ? AND at < ?) OR (first >= ? AND first < ?)'),
    find: p(`SELECT p.url, p.title, p.at, bm25(said, 3.0, 1.0) AS r, snippet(said, 1, char(1), char(2), '…', 16) AS snip
      FROM said JOIN pages p ON p.id = said.rowid WHERE said MATCH ? ORDER BY r LIMIT 40`),
  };
  const s = p('SELECT COUNT(*) AS n, COALESCE(SUM(len), 0) AS c FROM pages').get();
  pages = s.n; chars = s.c;
}
const tx = (fn) => { db.exec('BEGIN'); try { fn(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } };
function drop(rows) { tx(() => { for (const r of rows) { q.untext.run(r.id); q.drop.run(r.id); pages--; chars -= r.len; } }); }
// Taken out for good: of the words' index too, which otherwise only notes that they're gone. (Page by page that's 40 ms each once
// there are thousands; from some number on, writing the whole index again is quicker.)
function forget(rows) {
  if (!rows.length) return;
  const few = rows.length <= 25, each = (on) => db.exec(`INSERT INTO said(said, rank) VALUES ('secure-delete', ${on})`);
  if (few) each(1);
  try { drop(rows); } finally { if (few) each(0); }
  if (!few) db.exec("INSERT INTO said(said) VALUES ('optimize')");
  tidySoon();
}
// Everything: the tables themselves, and the file is written again without them.
function clear() {
  db.exec('PRAGMA secure_delete = OFF; DROP TABLE said; DROP TABLE pages;');
  ready(db);
  db.exec('VACUUM');
  tidy();
}
// What was written before is in a file of its own beside this one (-wal) till that's gone over: soon after something's forgotten.
let tidying = 0;
const tidy = () => { clearTimeout(tidying); if (db) db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); };
const tidySoon = () => { clearTimeout(tidying); tidying = setTimeout(() => { try { tidy(); } catch { /* the next time */ } }, 400); };
// The site a page is on is one of these, or a part of one.
const onSite = (url, hosts) => { let h = ''; try { h = new URL(url).hostname; } catch { return false; } return hosts.some((x) => h === x || h.endsWith('.' + x)); };

function put({ url, title, text, sum, at }) {
  const have = q.get.get(url);
  if (have && have.sum === sum) { q.touch.run(at, title, have.id); return; }
  tx(() => {
    let id;
    if (have) { id = have.id; q.untext.run(id); q.change.run(at, title, sum, text.length, id); chars -= have.len; } else { id = Number(q.add.run(url, title, at, at, sum, text.length).lastInsertRowid); pages++; }
    q.text.run(id, title, text);
    chars += text.length;
  });
  while (pages > MAX_PAGES || chars > MAX_CHARS) { const old = q.oldest.all(); if (!old.length) break; drop(old); }
}

// Every word you typed (the last one may still be being typed); in quotes, the words as they are, together.
function match(text, exact) {
  const clean = (s) => '"' + s.replace(/"/g, ' ').trim() + '"';
  if (exact) return clean(text) + '*';
  const words = (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).slice(0, 12);
  if (!words.length) return '';
  return words.map((w, i) => clean(w) + (i === words.length - 1 ? '*' : '')).join(' ');
}
function find({ text, exact, limit }) {
  const m = match(text, exact);
  if (!m) return [];
  const now = Date.now();
  // (how well it fits, and a page read lately before one from long ago)
  return q.find.all(m).map((r) => Object.assign({}, r, { s: -r.r * (1 + 0.6 * Math.exp(-(now - r.at) / (21 * 864e5))) })).sort((a, b) => b.s - a.s).slice(0, limit).map((r) => ({ url: r.url, title: r.title, at: r.at, snip: r.snip }));
}

parentPort.on('message', (m) => {
  let r = null, error = null;
  try {
    open();
    if (m.do === 'put') put(m);
    else if (m.do === 'find') r = find(m);
    else if (m.do === 'forget') forget(m.urls.map((u) => q.get.get(u)).filter(Boolean));
    else if (m.do === 'forget-sites') forget(db.prepare('SELECT id, url, len FROM pages').all().filter((x) => onSite(x.url, m.hosts)));
    else if (m.do === 'forget-range') forget(q.range.all(m.start, m.end, m.start, m.end));
    else if (m.do === 'clear') clear();
    else if (m.do === 'stats') r = { pages, chars };
    else if (m.do === 'close') { tidy(); db.close(); db = null; }
  } catch (e) { error = String((e && e.message) || e); }
  if (m.id) parentPort.postMessage({ id: m.id, r, error });
});
