'use strict';
// bifrost:// serves the browser UI and internal pages from the app folder.
//   bifrost://ui/browser.html           -> src/ui/browser.html
//   bifrost://settings/                 -> src/pages/settings/index.html
//   bifrost://<any>/_/shared/x.js       -> src/shared/x.js  (shared files, same-origin for every page)
//   bifrost://<any>/_/common/x.css      -> src/pages/common/x.css
//   bifrost://<any>/_/assets/x.svg      -> assets/x.svg
//   bifrost://wallpaper/                -> the new tab background image chosen in settings
//   bifrost://<any>/_/favicon?url=…     -> a site's large icon (icons.js), same-origin for every page
//   bifrost://<any>/_/icon?src=…        -> a page's icon the window couldn't get by itself (icons.js ofPage)
//   bifrost://<any>/_/ext-icon?id=…     -> an extension's icon (extensions/index.js picture)
//   bifrost://ui/_/picture?in=…&src=…   -> a page's picture (its icon, what it plays) in a private window's own frame, through
//                                          that window's session (only for Bifrost's windows, not for pages)
const { protocol, net, session } = require('electron');
const crypto = require('node:crypto');
const ctx = require('./context');
const path = require('node:path');
const fs = require('node:fs');

const SCHEME = 'bifrost';
const ROOT = path.join(__dirname, '..');           // src/
const ASSETS = path.join(ROOT, '..', 'assets');
const PAGES = new Set(['newtab', 'settings', 'history', 'watching', 'bookmarks', 'downloads', 'extensions', 'about', 'reader', 'tasks', 'welcome', 'blank']);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.avif': 'image/avif',
};

const CSP_PAGE = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: http: bifrost: file:; media-src 'self' https:; connect-src 'self'; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self' bifrost://ui";
const CSP_UI = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https: http: bifrost: file:; media-src 'self' https: blob:; connect-src 'self'; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'";

let getWallpaper = () => '';

function registerSchemes() {
  protocol.registerSchemesAsPrivileged([
    { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: false, stream: true, codeCache: true } },
    // The ad blocker's stand-ins for blocked scripts and files (adblock.js): what a filter's "redirect" loads
    // instead. Like uBlock Origin's own, they load on any page whatever its Content Security Policy.
    { scheme: require('./adblock').RES_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, bypassCSP: true } },
  ]);
}

function safeJoin(base, rel) {
  const p = path.normalize(path.join(base, rel));
  return p === base || p.startsWith(base + path.sep) ? p : null;
}

function resolveFile(host, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname || '/'); } catch { return null; }
  if (rel.includes('\0')) return null;
  if (rel.startsWith('/_/')) {
    const sub = rel.slice(3);
    if (sub.startsWith('shared/')) return safeJoin(path.join(ROOT, 'shared'), sub.slice(7));
    if (sub.startsWith('common/')) return safeJoin(path.join(ROOT, 'pages', 'common'), sub.slice(7));
    if (sub.startsWith('assets/')) return safeJoin(ASSETS, sub.slice(7));
    if (sub.startsWith('readability/')) return safeJoin(path.join(ROOT, 'vendor', 'readability'), sub.slice(12));
    return null;
  }
  if (host === 'ui') {
    if (rel === '/' || rel === '') rel = '/browser.html';
    return safeJoin(path.join(ROOT, 'ui'), rel);
  }
  if (PAGES.has(host)) {
    if (rel === '/' || rel === '') rel = '/index.html';
    return safeJoin(path.join(ROOT, 'pages', host), rel);
  }
  return null;
}

// Bifrost's own files, kept once read (as long as they're the same file: its size and when it was written). Read
// at once, not a step at a time between the main process's other work: as Bifrost starts, a window's forty-odd
// files were each read in four steps (open, size, read, close), each waiting its turn behind the startup's
// work, and the window took a third of a second longer to show its tabs. (Small files only: the new tab's own
// picture, say, is read each time.)
const FILES = new Map();
let filesBytes = 0;
function fileBody(file) {
  let st;
  try { st = fs.statSync(file); } catch { return null; }
  if (!st.isFile()) return null;
  const had = FILES.get(file);
  if (had && had.mtime === st.mtimeMs && had.size === st.size) return had.body;
  let body;
  try { body = fs.readFileSync(file); } catch { return null; }
  if (st.size <= 4e6) {
    if (had) filesBytes -= had.size;
    FILES.set(file, { body, mtime: st.mtimeMs, size: st.size });
    filesBytes += st.size;
    for (const [k, v] of FILES) { if (filesBytes <= 24e6) break; FILES.delete(k); filesBytes -= v.size; }
  }
  return body;
}

// An answer: { data: a Buffer, statusCode, headers }.
const says = (statusCode, text = '') => ({ statusCode, headers: { 'content-type': 'text/plain' }, data: Buffer.from(text) });
const typeOf = (file) => MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';

async function wallpaper() {
  const p = getWallpaper();
  if (!p) return says(404);
  if (!/^https?:/i.test(p)) return { statusCode: 200, headers: { 'content-type': typeOf(p), 'cache-control': 'no-cache' }, data: await fs.promises.readFile(p) };
  const r = await net.fetch(p);
  return { statusCode: r.status, headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream' }, data: Buffer.from(await r.arrayBuffer()) };
}

const shown = (got, cache) => (got ? { statusCode: 200, headers: { 'content-type': got.type, 'cache-control': cache, 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" }, data: got.body } : says(404));

// Icons are only for Bifrost's own windows and pages. A web page can put any address in an <img> too: which sites have an icon
// here says where you've been, and one fetched for it would be asked for with your sign-ins. The windows are in a session
// of their own; the pages share theirs with the web's, and have this from their own address, which no site can read.
const KEY = crypto.randomUUID();
function answer(request, ses) {
  let url;
  try { url = new URL(request.url); } catch { return says(400, 'Bad request'); }
  const host = url.hostname;
  if (host === 'wallpaper') return wallpaper().catch(() => says(404));
  if (/^\/_\/(?:favicon|icon|ext-icon)$/.test(url.pathname) && ses !== session.defaultSession && url.searchParams.get('k') !== KEY) return says(404);
  if (url.pathname === '/_/favicon') return require('./icons').serve(request.url);
  if (url.pathname === '/_/icon') {
    const src = url.searchParams.get('src') || '', own = ses === ctx.mainSession || ses === session.defaultSession;
    return own && ctx.mainSession && /^https?:/i.test(src) ? require('./icons').ofPage(src).then((got) => shown(got, 'max-age=3600')) : says(404);
  }
  if (url.pathname === '/_/ext-icon') {
    const q = url.searchParams;
    return ctx.extensions && ctx.extensions.picture ? ctx.extensions.picture(q.get('id') || '', Number(q.get('tab')) || 0).then((got) => shown(got, 'no-cache')) : says(404);
  }

  const file = resolveFile(host, url.pathname);
  if (!file) return says(404, 'Not found');
  const body = fileBody(file);
  if (!body) return says(404, 'Not found');
  const ext = path.extname(file).toLowerCase();
  const headers = {
    'content-type': typeOf(file),
    'x-content-type-options': 'nosniff',
    'cache-control': 'no-cache',
  };
  if (ext === '.html') headers['content-security-policy'] = host === 'ui' ? CSP_UI : CSP_PAGE;
  return { statusCode: 200, headers, data: ext === '.html' && host !== 'ui' ? Buffer.from(body.toString().replace('<html', `<html data-icons="${KEY}"`)) : body };
}

async function picture(request) {
  const q = new URL(request.url).searchParams;
  const ctl = require('./registry').list().find((c) => c.isPrivate && c.partition === q.get('in') && !c.win.isDestroyed());
  const got = ctl && /^https?:/i.test(q.get('src') || '') ? await require('./icons').through(ctl.ses, q.get('src')) : null;
  return shown(got, 'no-store');
}

// Has `fn` answer a scheme's requests in a session: fn({ url, method, headers }) gives (or promises) an answer as above,
// which Chromium gets as it is. The newer way, protocol.handle, takes a Response: the first one loads the whole of
// Node's fetch, right as the window's own first file is asked for, and each goes through a stream. A window's sixty
// files took this process twice as long, and the window that much longer to show what's in it.
function serve(ses, scheme, fn) {
  if (typeof ses.protocol.registerBufferProtocol !== 'function') {
    ses.protocol.handle(scheme, async (r) => { const a = await fn({ url: r.url, method: r.method, headers: Object.fromEntries(r.headers) }); return new Response(a.data, { status: a.statusCode, headers: a.headers }); });
    return;
  }
  ses.protocol.registerBufferProtocol(scheme, (request, done) => {
    const failed = (e) => { console.warn('[' + scheme + ']', request.url.slice(0, 200), e && e.message); done(says(500)); };
    let a;
    try { a = fn(request); } catch (e) { failed(e); return; }
    if (a && typeof a.then === 'function') a.then(done).catch(failed); else done(a);
  });
}

// Registers the handler on a session (the UI's session and every browsing session).
const handled = new WeakSet();
function attach(ses, { windows = false } = {}) {
  if (handled.has(ses)) return;
  handled.add(ses);
  serve(ses, SCHEME, windows ? (r) => (r.url.startsWith('bifrost://ui/_/picture?') ? picture(r) : answer(r, ses)) : (r) => answer(r, ses));
}

function setWallpaperGetter(fn) { getWallpaper = fn; }

function isInternal(url) { return typeof url === 'string' && /^\s*bifrost:/i.test(url); }
function hostOf(url) { try { return new URL(url).hostname; } catch { return ''; } }

module.exports = { SCHEME, registerSchemes, attach, serve, isInternal, hostOf, setWallpaperGetter, PAGES };
