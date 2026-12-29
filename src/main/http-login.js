'use strict';
// A server that asks for a name and a password by itself (HTTP Basic, Digest, NTLM: routers, home servers, some company
// sites), or a proxy that does. The window asks you (ui/js/prompts.js), over the tab it's for; the network keeps what you
// gave it until Bifrost quits, as in Chrome, and nothing of it is written down.
const { app } = require('electron');

let ctx = null;
const asking = new Map();   // number -> { n, key, wc, main, nav, answers: [callback], ctl, user, stop }
const given = new Map();    // key -> { user, pass, at }: just answered (another request that asked at the same moment); a proxy's, for every session
const refused = new WeakMap();   // webContents -> Set of keys you said no to, for what's in the page (until it goes to another)
let last = 0;

const hostPort = (u) => { try { const x = new URL(u); return `${x.hostname}:${x.port || (x.protocol === 'https:' ? 443 : 80)}`; } catch { return ''; } };
const isLocal = (host) => /^(?:localhost|127(?:\.\d+){3}|\[?::1\]?)$|\.localhost$/i.test(host);

function windowOf(wc) {
  if (wc && wc.getType() === 'webview') { const host = wc.hostWebContents, win = host && require('electron').BrowserWindow.fromWebContents(host); return win ? ctx.registry.get(win.id) : null; }
  return ctx.registry.lastFocused();
}
const sessions = new WeakMap(); let sessionCount = 0;
const sessionId = (ses) => { if (!sessions.has(ses)) sessions.set(ses, ++sessionCount); return sessions.get(ses); };

function close(a, user, pass) {
  if (!asking.delete(a.n)) return;
  for (const cb of a.answers) { try { if (user === undefined) cb(); else cb(user, pass); } catch { /* the request is gone */ } }
}
// It isn't wanted any more (the page went elsewhere, or somebody gave the same answer in another tab).
function dismiss(a, user, pass) {
  close(a, user, pass);
  if (a.ctl) a.ctl.send('login-gone', a.n);
}

function watch(wc) {
  const mine = (f) => [...asking.values()].filter((a) => a.wc === wc && f(a)).forEach((a) => dismiss(a));
  const start = (e) => { if (e.isMainFrame && !e.isSameDocument) refused.delete(wc); };
  const went = (e, url, code) => { mine(() => true); if (code === 401 && !wc.isDestroyed()) blank(url); };   // (what the last page wanted, and its frames)
  const stopped = () => mine((a) => a.main);        // (you stopped it loading)
  // You didn't sign in, and the server has nothing to say about it: Bifrost's own page does (views.js), with a way back to it.
  const blank = (url) => wc.once('dom-ready', async () => {
    const nothing = await wc.executeJavaScriptInIsolatedWorld(1013, [{ code: '!document.body || !(document.body.innerText.trim() || document.body.querySelector("img, svg, canvas, iframe, form, video, input"))' }]).catch(() => false);
    const ctl = nothing && !wc.isDestroyed() && wc.getURL() === url && wc.getType() === 'webview' ? windowOf(wc) : null;
    if (ctl) ctl.send('login-none', { wcId: wc.id, url });
  });
  wc.on('did-start-navigation', start); wc.on('did-navigate', went); wc.on('did-stop-loading', stopped); wc.once('destroyed', () => mine(() => true));
}
const watched = new WeakSet();

function onLogin(event, wc, details, auth, callback) {
  const page = wc && !wc.isDestroyed() && ['webview', 'window'].includes(wc.getType()) ? wc : null;
  if (!auth.isProxy) {
    // Only pages ask. A picture or a script from another site doesn't get to: its question would look like the page's own.
    if (!page || !(details.isRequestForNavigation || hostPort(details.url) === hostPort(page.getURL()))) return;
  }
  const key = [auth.isProxy ? 'proxy' : sessionId(page.session), auth.host, auth.port, auth.realm, auth.scheme].join('|');
  const had = given.get(key);
  if (details.firstAuthAttempt !== false && had && (auth.isProxy || Date.now() - had.at < 5000)) { event.preventDefault(); callback(had.user, had.pass); return; }
  // (Bifrost's own requests don't ask: the first page will)
  if (!page || (!details.isRequestForNavigation && refused.has(page) && refused.get(page).has(key))) return;
  const ctl = windowOf(page);
  if (!ctl) return;
  event.preventDefault();
  const same = [...asking.values()].find((a) => a.key === key && a.wc === page);
  if (same) { same.answers.push(callback); return; }
  if (!watched.has(page)) { watched.add(page); watch(page); }
  const a = { n: ++last, key, wc: page, main: !!details.isMainFrame, answers: [callback], ctl };
  asking.set(a.n, a);
  let site = '', insecure = false;
  try { const u = new URL(details.url); site = u.host; insecure = u.protocol === 'http:' && !isLocal(u.hostname); } catch { site = auth.host; }
  if (page.getType() === 'window' && ctl.win && !ctl.win.isDestroyed()) ctl.win.focus();   // (a small window has nowhere to ask)
  ctl.request('js-dialog', {
    n: a.n, wcId: page.id, type: 'login', proxy: !!auth.isProxy, url: details.url,
    site: auth.isProxy ? `${auth.host}:${auth.port}` : site,
    insecure: auth.scheme === 'basic' && (auth.isProxy ? !isLocal(auth.host) : insecure),
    wrong: details.firstAuthAttempt === false, user: had ? had.user : '',
  }, 7 * 24 * 3600e3).then((r) => {
    if (!asking.has(a.n)) return;
    if (r && typeof r.user === 'string') {
      const user = r.user, pass = String(r.pass || '');
      given.set(key, { user, pass, at: Date.now() });
      close(a, user, pass);
      // (the same server's question in other tabs)
      for (const b of [...asking.values()]) if (b.key === key) dismiss(b, user, pass);
      // (only the name is kept, to have it there if the password was wrong)
      const g = given.get(key);
      if (!auth.isProxy) setTimeout(() => { g.pass = ''; }, 5000);
    } else {
      if (!page.isDestroyed()) { if (!refused.has(page)) refused.set(page, new Set()); refused.get(page).add(key); }
      close(a);
    }
  }, () => close(a));
}

// Signed out of them again, with the rest of what's cleared: all of a session's, or one site's (the network only forgets them all).
async function forget(ses, url = '') {
  const mine = [...given.keys()].filter((k) => k.startsWith(`${sessionId(ses)}|${url ? new URL(url).hostname + '|' : ''}`));
  for (const k of mine) given.delete(k);
  if (mine.length || !url) await ses.clearAuthCache().catch(() => {});
}

function init(context) {
  ctx = context;
  app.on('login', (event, wc, details, auth, callback) => {
    try { onLogin(event, wc, details || {}, auth || {}, callback); } catch (e) { console.error('[login]', e.message); }
  });
}

module.exports = { init, forget };
