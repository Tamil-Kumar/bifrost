'use strict';
// What pages said: the text of a page you've had in front of you for a few seconds, kept on this computer so the launcher
// can find the page by it (Settings → Privacy & security → "Remember what pages say"). Never from a private window, a page
// that asks for a password or a card, or a site that's left out (mail and messages, to begin with); it goes with your
// history when you clear that. Reading it is a walk through the page's text while the page is idle, with nothing laid out
// for it; keeping and searching it is done on a thread of its own (page-text-worker.js).
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Worker } = require('node:worker_threads');
const { app } = require('electron');
const ctx = require('./context');

const READ_MS = Number(process.env.BIFROST_READ_MS) || 6000;   // in front of you this long: read
const WORLD = 999;       // (Bifrost's own world in each page, the preloads': one that's there already)
const MAX = 60000;       // characters kept of a page
const MIN = 200;         // …and a page that says less isn't worth finding
// (banks and health portals, by what they're called: whatever they show, it's not for keeping)
const PRIVATE_HOST = /(^|[.-])(bank|banking|onlinebanking|creditunion|paypal|venmo|mychart|patientportal|login|signin|accounts?|auth|sso)([.-]|$)|bank\.|(chase|wellsfargo|capitalone|bankofamerica|citi|usbank|discover|americanexpress|fidelity|schwab|vanguard)\.com$/i;

// In the page: its words, from its main part when it says which that is; nothing you've typed in it.
const READ = `(async () => {
  if (document.querySelector('input[type="password"], input[autocomplete^="cc-"]')) return null;
  const idle = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 1500 }) : setTimeout(r, 50)));
  await idle();
  const skip = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'svg', 'TEXTAREA', 'SELECT', 'NAV', 'IFRAME', 'CANVAS', 'VIDEO', 'AUDIO', 'BUTTON']);
  const main = document.querySelector('main, [role="main"], article');
  const root = main && main.textContent.length > 600 ? main : document.body;
  if (!root) return null;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, (n) => (n.nodeType === 1 && (skip.has(n.nodeName) || n.hidden || n.isContentEditable || n.getAttribute('aria-hidden') === 'true') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
  // (words in the same line of text are kept as they are: only a new block is a new word)
  const inline = new Set(['A', 'B', 'I', 'U', 'S', 'EM', 'STRONG', 'SPAN', 'CODE', 'SMALL', 'SUB', 'SUP', 'MARK', 'ABBR', 'CITE', 'Q', 'TIME', 'KBD', 'FONT', 'DFN', 'INS', 'DEL', 'VAR', 'SAMP']);
  const block = (e) => { while (e && inline.has(e.nodeName)) e = e.parentNode; return e; };
  const out = [];
  let len = 0, t = performance.now(), n, was = null;
  while (len < ${MAX} && (n = walk.nextNode())) {
    if (n.nodeType !== 3) { if (n.nodeName === 'BR') out.push(' '); continue; }
    const s = n.data.replace(/\\s+/g, ' ');
    if (!s) continue;
    const b = block(n.parentNode);
    const last = out.length ? out[out.length - 1] : ' ';
    if (b !== was || (/[\\p{L}\\p{N}]$/u.test(last) && /^[\\p{L}\\p{N}]/u.test(s))) { out.push(' '); was = b; }
    out.push(s); len += s.length;
    if (performance.now() - t > 6) { await idle(); t = performance.now(); }
  }
  return { url: location.href, title: document.title, text: out.join('').replace(/ {2,}/g, ' ').slice(0, ${MAX}).trim() };
})()`;

class PageText {
  constructor() { this.worker = null; this.waiting = new Map(); this.seq = 0; this.at = new WeakMap(); this.epoch = 0; }
  get on() { const s = ctx.settings.get('privacy.pageText'); return !!(s && s.enabled); }

  init() {
    const t = setTimeout(() => this.warm(), 8000);
    if (t.unref) t.unref();
    // (and a page open as you clear it isn't kept after all, till you go to it again: epoch)
    // (what leaves your history goes from here too, whichever of your computers it was taken out on)
    ctx.db.on('history-changed', (e) => { this.epoch++; if (!this.kept()) return; if (e.all) this.tell({ do: 'clear' }); else for (const u of e.urls || []) this.forget(u); });
    ctx.db.on('history-deleted', (e) => { this.epoch++; if (e.kind === 'range' && this.kept()) this.tell({ do: 'forget-range', start: e.start, end: e.end }); });
    // (turned off, what it kept goes)
    ctx.settings.on('changed', ({ path: p }) => { if (p && p.startsWith('privacy.pageText') && !this.on && this.kept()) this.tell({ do: 'clear' }); });
    app.on('will-quit', () => { if (this.worker) { try { this.worker.postMessage({ do: 'close' }); } catch { /* gone */ } } });
  }

  file() { return path.join(app.getPath('userData'), 'pages.db'); }
  kept() { return !!this.worker || fs.existsSync(this.file()); }

  // ---------------------------------------------------------------- the thread
  start() {
    if (this.worker) return this.worker;
    const w = this.worker = new Worker(path.join(__dirname, 'page-text-worker.js'), { workerData: { file: this.file() } });
    w.unref();
    w.on('message', ({ id, r, error }) => { const f = this.waiting.get(id); if (!f) return; this.waiting.delete(id); if (error) f.reject(new Error(error)); else f.resolve(r); });
    const lost = (e) => { if (e && e.message) console.warn('[pages]', e.message); if (this.worker !== w) return; this.worker = null; for (const f of this.waiting.values()) f.reject(new Error('stopped')); this.waiting.clear(); };
    w.on('error', lost);
    w.on('exit', () => lost());
    return w;
  }
  // (some time after Bifrost has started, so the launcher's first search doesn't wait for it to)
  warm() { if (this.on && !this.worker && this.kept()) this.tell({ do: 'stats' }); }
  tell(m) { try { this.start().postMessage(m); } catch (e) { console.warn('[pages]', e.message); } }
  ask(m) { return new Promise((resolve, reject) => { const id = ++this.seq; this.waiting.set(id, { resolve, reject }); try { this.start().postMessage(Object.assign({ id }, m)); } catch (e) { this.waiting.delete(id); reject(e); } }); }

  // ---------------------------------------------------------------- reading
  allowed(url) {
    let host = '';
    try { const u = new URL(url); if (!/^https?:$/.test(u.protocol)) return false; host = u.hostname; } catch { return false; }
    if (PRIVATE_HOST.test(host)) return false;
    return !(ctx.settings.get('privacy.pageText.excluded') || []).some((h) => { h = String(h).trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, ''); return h && (host === h || host.endsWith('.' + h)); });
  }
  // A tab's page (guests.js): looked at once it's been in front of you a while, again as it goes on (a page that adds to
  // itself, a chat), and as you leave it.
  attach(guest, shown) {
    const s = { t: 0, n: 0, last: 0, wait: false, shown };
    this.at.set(guest, s);
    const fresh = () => { clearTimeout(s.t); s.n = 0; s.last = 0; s.wait = false; s.epoch = this.epoch; if (this.on && this.allowed(guest.getURL())) this.soon(guest, s, READ_MS); };
    let was = '';
    guest.on('did-navigate', (_e, url) => { was = plain(url); fresh(); });
    guest.on('did-navigate-in-page', (_e, url, main) => { if (main === false || plain(url) === was) return; was = plain(url); fresh(); });
    guest.once('destroyed', () => clearTimeout(s.t));
  }
  soon(guest, s, ms) { clearTimeout(s.t); s.t = setTimeout(() => this.look(guest, s), ms); if (s.t.unref) s.t.unref(); }
  look(guest, s) {
    if (guest.isDestroyed() || !this.on) return;
    if (!s.shown(guest)) { s.wait = true; return; }
    this.read(guest, s).catch(() => {});
    if (++s.n < 4) this.soon(guest, s, 30000 * s.n);
  }
  // A page came in front of you, or went (guests.js 'tabs:shown').
  sight(guest, on) {
    const s = this.at.get(guest);
    if (!s || !this.on) return;
    if (on) { if (s.wait) { s.wait = false; this.soon(guest, s, Math.min(READ_MS, 4000)); } } else if (s.n && Date.now() - s.last > 20000) this.read(guest, s).catch(() => {});
  }
  async read(guest, s) {
    if (s.epoch !== this.epoch || guest.isDestroyed() || guest.isCrashed() || !this.allowed(guest.getURL())) return;
    s.last = Date.now();
    const got = await guest.executeJavaScriptInIsolatedWorld(WORLD, [{ code: READ }]);
    if (!got || typeof got.text !== 'string' || got.text.length < MIN || s.epoch !== this.epoch || !this.on || !this.allowed(got.url)) return;
    this.tell({ do: 'put', url: plain(got.url), title: String(got.title || '').slice(0, 300), text: got.text, sum: crypto.createHash('sha1').update(got.text).digest('base64').slice(0, 16), at: Date.now() });
  }

  // ---------------------------------------------------------------- finding
  async find(text, { exact = false, limit = 4 } = {}) {
    if (!this.on || !text || !this.kept()) return [];
    const rows = await this.ask({ do: 'find', text: String(text).slice(0, 200), exact, limit });
    return rows.map((r) => ({ url: r.url, title: r.title, at: r.at, snip: r.snip, open: withText(r.url, r.snip) }));
  }
  stats() { return this.ask({ do: 'stats' }); }
  // Once what it's been told so far is done (clearing as Bifrost quits waits for that, or it wouldn't be).
  settled(ms = 5000) { return this.worker ? Promise.race([this.stats().catch(() => null), new Promise((r) => setTimeout(r, ms))]) : Promise.resolve(); }
  forget(url) { this.tell({ do: 'forget', url: plain(url) }); }
}

const plain = (u) => String(u || '').replace(/#.*$/, '');
// Its address, at the words that were found: Chromium goes to them and marks them (a text fragment). Only the words that
// match next to each other, as they are in the page.
function withText(url, snip) {
  const m = /\u0001([^\u0001\u0002]+)\u0002(?:([^\u0001\u0002…]{1,3})\u0001([^\u0001\u0002]+)\u0002)?(?:([^\u0001\u0002…]{1,3})\u0001([^\u0001\u0002]+)\u0002)?/.exec(snip || '');
  if (!m || url.includes('#')) return url;
  const words = m.slice(1).filter((x) => x !== undefined).join('').trim();
  return words.length > 2 ? `${url}#:~:text=${encodeURIComponent(words).replace(/-/g, '%2D')}` : url;
}

module.exports = { PageText, withText, READ };
