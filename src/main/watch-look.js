'use strict';
// A page as it is now, loaded out of sight and read (watch.js): in a view of its own that's in no window, with your
// sign-ins, your ad blocker and your styles, so what's read is what you'd see. It makes no sound, opens nothing, asks
// nothing, saves nothing, isn't in your history, and is gone as soon as it's been read. The hard part is knowing when it's
// all there: pages put themselves together over seconds, and half of one read too soon looks like news.
const { WebContentsView, webContents } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const crypto = require('node:crypto');
const ctx = require('./context');

const PRELOAD_TAB = path.join(__dirname, '..', 'preload', 'tab.js');
const WORLD = 1015;
const TEST = process.env.BIFROST_TEST === '1';
const POLL = 400;
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
// (a page that's stuck answers nothing, ever: it's not waited for)
const within = (p, ms) => Promise.race([Promise.resolve(p).catch(() => null), nap(ms).then(() => null)]);

// The part of it that runs in the page (preload/watch.js), there and in the tab you pick in.
let script = null;
const inPage = () => script || (script = `(${fs.readFileSync(path.join(__dirname, '..', 'preload', 'watch.js'), 'utf8').replace(/^\/\/.*\n/gm, '').trim()})()`);
async function askIn(run, what, args) {
  const call = `globalThis.__bifrostWatch ? globalThis.__bifrostWatch(${[what, ...args].map((a) => JSON.stringify(a === undefined ? null : a)).join(', ')}) : 'none'`;
  let r = await run(call);
  if (r === 'none') { await run(inPage()); r = await run(call); }
  return r === 'none' || r === undefined ? null : r;
}
const ask = (wc, what, ...args) => askIn((code) => require('./guests').runNow(wc, WORLD, code), what, args);

// What such a page mustn't do is refused where it would do it (permissions.js, downloads.js: wc.__bifrostOut). Its videos
// and sounds aren't fetched at all.
// (webContents id -> its view: held here, or it would be tidied away, page and all, in the middle of a look)
const out = new Map();
let hooked = false;
function hook() {
  if (hooked) return;
  hooked = true;
  require('./webrequest').hubFor(ctx.mainSession).before.unshift((d) => (out.size && d.resourceType === 'media' && out.has(d.webContentsId) ? { cancel: true } : undefined));
}

async function open(width, height, made) {
  const view = new WebContentsView({ webPreferences: {
    session: ctx.mainSession, preload: PRELOAD_TAB, offscreen: true, backgroundThrottling: false,
    sandbox: true, contextIsolation: true, nodeIntegration: false, nodeIntegrationInSubFrames: true, webSecurity: true,
    webviewTag: false, plugins: false, spellcheck: false, disableDialogs: true, autoplayPolicy: 'document-user-activation-required',
  } });
  const wc = view.webContents;
  made(wc);
  wc.__bifrostOut = true;
  out.set(wc.id, view);
  wc.setFrameRate(8);
  wc.setAudioMuted(true);
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  const web = (e) => { if (!/^https?:/i.test(e.url)) e.preventDefault(); };
  wc.on('will-navigate', web);
  wc.on('will-redirect', web);
  wc.on('will-frame-navigate', (e) => { if (!/^(https?|about|data|blob):/i.test(e.url)) e.preventDefault(); });
  wc.on('will-prevent-unload', (e) => e.preventDefault());
  // (its size: a view in no window has none of its own. A page has to be there first)
  await wc.loadURL('about:blank');
  wc.debugger.attach('1.3');
  await wc.debugger.sendCommand('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false, screenWidth: Math.max(width, 1920), screenHeight: Math.max(height, 1080) });
  // (a site's worker answers from what it kept last time, and only then looks for something newer: asked past it)
  await wc.debugger.sendCommand('Network.enable', { maxTotalBufferSize: 0, maxResourceBufferSize: 0 }).then(() => wc.debugger.sendCommand('Network.setBypassServiceWorker', { bypass: true })).catch(() => {});
  return wc;
}
function close(wc) {
  const id = wc.id;
  try { wc.debugger.detach(); } catch { /* gone */ }
  try { wc.close(); } catch { /* gone */ }
  setTimeout(() => { try { if (!wc.isDestroyed()) { if (ownProcess(wc)) wc.forcefullyCrashRenderer(); wc.close(); } } catch { /* gone */ } }, 3000).unref();
  if (ctx.adblock) ctx.adblock.forget(id);
  require('./predictor').finish(id);
  setTimeout(() => out.delete(id), 5000).unref();
}

// Its process, when no tab of yours is in it too.
function ownProcess(wc) {
  const pid = wc.getOSProcessId();
  return pid && !webContents.getAllWebContents().some((o) => o !== wc && !o.isDestroyed() && o.getOSProcessId() === pid) ? pid : 0;
}
// Behind whatever you're doing: it gives way to all others.
function giveWay(wc) {
  try { const pid = ownProcess(wc); if (pid) os.setPriority(pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* as it is */ }
}

// picks: the parts to read ([null]: all of the page). was: how each was last time (hashes: watch-text.js), so one that's the
// same needs no waiting, and one that isn't gets time to become what it was. size: about how much there was on the page.
// most: how long it may take.
// Answers { status, url, title, password, page, reads: [{ part, gone, near, top }] }, or { error }, or { file }.
async function look(url, { picks = [null], was = [], size = 0, width = 1280, height = 900, most = 45000, stopped = () => false } = {}) {
  hook();
  const began = Date.now(), whole = !picks[0];
  const st = { there: false, status: 0, error: 0, ready: 0, loaded: 0, file: null };
  let wc = null;
  try {
    if (!await within(open(width, height, (x) => { wc = x; }), 15000)) return { error: -1000, url };
    const ua = require('./useragent');
    wc.on('did-start-navigation', (e) => { if (e.isMainFrame && !e.isSameDocument) { ua.applyForUrl(wc, e.url); st.ready = 0; st.loaded = 0; } });
    wc.on('did-navigate', (_e, _u, code) => { st.there = true; st.status = code || 0; st.error = 0; giveWay(wc); });
    wc.on('dom-ready', () => { st.ready = st.ready || Date.now(); });
    wc.on('did-finish-load', () => { st.ready = st.ready || Date.now(); st.loaded = Date.now(); });
    wc.on('did-fail-load', (_e, code, desc, at, main) => { if (main && code !== -3) { st.error = code; st.why = desc + ' ' + at; } });
    wc.on('render-process-gone', (_e, d) => { st.error = st.error || -1000; st.why = 'gone: ' + d.reason; });
    wc.__bifrostFile = (item) => { if (!st.there) st.file = item; };   // (the address itself is one: not one its page saves)
    ua.applyForUrl(wc, url);
    wc.loadURL(url, { extraHeaders: 'Cache-Control: no-cache\nPragma: no-cache\n' }).catch(() => {});

    let last = null, same = 0, walked = false;
    for (;;) {
      await nap(POLL);
      if (stopped()) return { stopped: true };
      if (st.file) return { file: st.file };
      if (st.error || wc.isDestroyed()) { if (TEST) console.warn('[watch] look: error', st.error, st.why, url); return { error: st.error || -1000, url }; }
      const now = Date.now();
      if (now - began > most) { if (!st.ready) return { error: -118, url }; break; }
      if (!st.ready) continue;
      const r = await within(ask(wc, 'ready', whole ? null : picks), 6000);
      if (!r) continue;
      const sig = whole ? String(r.sig) : r.parts.join();
      same = sig === last ? same + 1 : 0;
      last = sig;
      const there = whole ? r.n > 0 && r.len >= size * 0.6 : r.parts.every((p) => p);
      const known = whole ? r.sig === was[0] : there && r.parts.every((p, i) => p === was[i]);
      const age = now - st.ready, since = st.loaded ? now - st.loaded : 0;
      // As it was: that's it. Something else: only once it's stopped changing, and had the time to turn into what it was.
      if (known && same >= 1) break;
      if (there && same >= 2 && (since > (was.length ? 3000 : 1200) || age > 9000)) break;
      if (there && age > 15000) break;   // (it never holds still)
      if (!there && !whole && !walked && !r.login && since > 2500 && same >= 1) { walked = true; same = 0; await stroll(wc); continue; }
      if (!there && same >= 3 && since > 1500 && ((!whole && r.login) || st.status >= 400)) break;   // (it asks who you are, or says it isn't there)
      if (!there && same >= 3 && since > (whole ? 7000 : 6000)) break;
      if (!there && age > 22000) break;
    }
    const got = await within(ask(wc, 'look', whole ? null : picks), 10000);
    if (!got) return { error: st.error || -118, url };
    if (whole) await frames(wc, got.page);
    return Object.assign(got, { status: st.status, took: Date.now() - began });
  } catch (e) {
    if (TEST) console.warn('[watch] look', e.stack);
    return { error: -1000, url };
  } finally { if (wc && !wc.isDestroyed()) close(wc); }
}
const stroll = (wc) => { const f = wc.mainFrame; return f ? askIn((code) => require('./guests').runIn(wc, f, WORLD, code, 8000), 'stroll', []).catch(() => null) : null; };

// What other sites' frames in a page say (a sheet, a calendar in it), after what the page does.
async function frames(wc, page) {
  let list = [];
  try { list = wc.mainFrame.framesInSubtree.filter((f) => f !== wc.mainFrame && /^https?:/i.test(f.url)); } catch { return; }
  for (const f of list.slice(0, 12)) {
    const r = await askIn((code) => require('./guests').runIn(wc, f, WORLD, code, 1500), 'framed', []).catch(() => null);
    if (!r || !r.lines || !r.lines.length || page.lines.length > 5000) continue;
    let host = '';
    try { host = new URL(f.url).hostname; } catch { host = ''; }
    const base = page.places.length;
    page.places.push(...r.places.map((p) => `[${host}]>${p}`));
    page.lines.push(...r.lines);
    page.at.push(...r.at.map((i) => base + i));
  }
}

// A file (a PDF, a picture, a spreadsheet): what's in it isn't read, only whether it's the same one.
async function lookAtFile(url) {
  try {
    const res = await ctx.mainSession.fetch(url, { cache: 'no-cache', credentials: 'include', signal: AbortSignal.timeout(60000) });
    if (!res.ok) return { status: res.status, url: res.url, title: '' };
    const type = (res.headers.get('content-type') || '').split(';')[0].trim();
    const sum = crypto.createHash('sha256');
    let size = 0;
    for await (const chunk of res.body) { size += chunk.length; sum.update(chunk); if (size > 200e6) break; }
    return { status: res.status, url: res.url, file: { type, size, sum: sum.digest('hex') } };
  } catch (e) {
    const code = /ERR_INTERNET_DISCONNECTED/.test(e.message) ? -106 : /ERR_NAME_NOT_RESOLVED/.test(e.message) ? -105 : /ERR_NETWORK_CHANGED/.test(e.message) ? -21 : -118;
    return { error: code, url };
  }
}

module.exports = { look, lookAtFile, ask, within, WORLD };
