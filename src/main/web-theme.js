'use strict';
// Whether websites see a light or a dark preference (prefers-color-scheme): Bifrost's dark mode for websites
// (settings webStyles, main/web-styles.js) decides. Where it's on, a page is told it's dark and Chromium's own dark
// mode for web pages (the DevTools protocol's auto dark mode) darkens the rest, so a site with a dark theme of its
// own uses that (and Chromium leaves it alone). Where it's off, a page is told what appearance.webTheme says
// (offScheme):
//   browser  light (the default): dark mode for websites is what makes them dark. (It was "like Bifrost's
//            theme", and with a dark theme, turning dark mode off changed nothing on sites with a dark theme of
//            their own, on Catppuccin's styles or on pages in Catppuccin's colors: they were told dark anyway.)
//   system   as the computer is set
//   dark     sites with a dark theme of their own use it, dark mode or not
// What color Chromium draws its own widgets in (nativeTheme) still follows Bifrost's theme for browser (wanted).
// Pages are told through Chromium's own media emulation (it takes effect at once, in open tabs too, and
// stays with the tab as it moves from site to site); Bifrost's own pages follow Bifrost's theme instead.
// Chromium's widgets follow nativeTheme.themeSource, which is only changed when Bifrost's theme isn't
// "Match the system" (the window needs to know what the system really is then).
//
// A site that says it has a dark theme (color-scheme: dark, in a meta tag or on the page) but hasn't, or has
// only part of one (Google Classroom: its bar and menus dark, its pages white), Chromium leaves alone too, so
// it stays white. So the page looks at itself as soon as it's drawn, and again as it fills in (preload/recolor.js
// makeDarkWatch: its backgrounds at 30 points across it), and one that's a quarter light or more, twice running,
// says so ('tab:dark-light'): it's told light instead, at once, which Chromium then darkens like any other page.
// (This was done from here, 1.5, 4 and 9 seconds after the page was ready, and every move to another of a
// site's own pages started that over: Classroom, which moves as it loads, stayed white until it was reloaded.)
// Its site is remembered (web-dark-learned.json in the profile, for 30 days: it may get a dark theme; a private
// window's, until Bifrost closes), so its pages are dark from the start next time; Classroom is known already.
// You can choose Bifrost's dark mode for a site yourself too (darkSites: 'bifrost'). That darkens a page that says
// it's "only light" (Apple's) as well, which is otherwise left as it asks, as in Chrome: Apple's headings are over
// light photos, which Chromium's dark mode leaves light, and its headings were white on them.
//
// What a tab is told is said again on each of its pages (as the page starts, and through a redirect: told for
// where it ends up), not only when it changes: what Bifrost last told it is no proof the page has it.
//
// A page Bifrost gives Catppuccin's colors (Catppuccin for every site: main/web-styles.js recolorFor) is told
// dark or light by them, and Chromium's dark mode stays off on it: it's in those colors already. A page one of
// Catppuccin's styles is for (web-styles.js ctpStyledFor) is told dark in dark mode, for the style's dark flavor.
//
// Frames from other sites (in processes of their own) are attached to and told the same while dark mode is
// on (Google's account card stayed white in a dark Gmail), and while the page is told other than Chromium's own
// setting says (needKids: dark mode off in a dark Bifrost, the page told light; an embedded video or comments
// frame was dark on it, as Bifrost's theme). And each frame hears whether it's on ('tab-dark-mode',
// and 'tab:start'): what Chromium's dark mode doesn't reach, a page drawn on a canvas (Google Docs) and icons
// drawn as masks over a dark color, preload/recolor.js turns itself (makeInk).
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { nativeTheme, webContents } = require('electron');
const ctx = require('./context');
const themes = require('../shared/themes');
const TD = require('./tab-debugger');

const LEARNED_FILE = 'web-dark-learned.json';
const LEARN_FOR = 30 * 24 * 3600 * 1000;
// Sites known to say they have a dark theme that isn't one (Classroom's pages stay white): told light from the
// first visit.
const KNOWN = new Set(['classroom.google.com']);

function wanted() {
  const a = ctx.settings.get('appearance') || {};
  const mode = a.webTheme || 'browser';
  if (mode === 'light' || mode === 'dark') return mode;
  if (mode === 'browser' && a.theme !== 'auto') return themes.resolve(a, { systemDark: false }).dark ? 'dark' : 'light';
  return null;   // the system's
}

// What a site is told where dark mode for websites is off for it (above).
function offScheme() {
  const mode = (ctx.settings.get('appearance') || {}).webTheme || 'browser';
  if (mode === 'dark') return 'dark';
  if (mode === 'system') return null;   // (the computer's: nativeTheme follows the system then)
  return 'light';
}

const isOwnPage = (url) => /^(bifrost|chrome-extension|devtools|chrome):/i.test(String(url || ''));
const hostOf = (url) => { try { return /^https?:$/.test(new URL(url).protocol) ? new URL(url).hostname.toLowerCase() : ''; } catch { return ''; } };

// ---------------------------------------------------------------- sites whose own dark theme isn't one
const events = new EventEmitter();   // 'learned': the list changed (for Settings)
const learned = new Map();    // host -> when it was seen (normal windows: kept in the profile)
const learnedHere = new Set();   // …in a private window
let learnedFile = '';
let saveTimer = null;

function loadLearned(dir) {
  learnedFile = path.join(dir, LEARNED_FILE);
  try {
    const data = JSON.parse(fs.readFileSync(learnedFile, 'utf8'));
    for (const [h, at] of Object.entries((data && data.hosts) || {})) if (typeof at === 'number' && Date.now() - at < LEARN_FOR) learned.set(h, at);
  } catch { /* none yet */ }
}

function saveLearned() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (!learnedFile) return;
    const tmp = learnedFile + '.tmp';
    fs.promises.writeFile(tmp, JSON.stringify({ version: 1, hosts: Object.fromEntries(learned) }))
      .then(() => fs.promises.rename(tmp, learnedFile))
      .catch((e) => console.error('[web-theme] save failed', e));
  }, 500);
}

const persistent = (wc) => { try { return !wc || wc.session.isPersistent(); } catch { return true; } };
const isLearned = (host, wc) => !!host && (KNOWN.has(host) || learned.has(host) || (!persistent(wc) && learnedHere.has(host)));

function learn(host, wc) {
  if (!persistent(wc)) { learnedHere.add(host); return; }
  learned.set(host, Date.now());
  saveLearned();
  events.emit('learned', learnedList());
}

// For Settings: the sites, and forgetting one (looked at again the next time it's opened).
function learnedList() { return [...learned.keys()].sort(); }
function forget(host) {
  host = String(host || '').toLowerCase();
  if (!learned.delete(host) && !learnedHere.delete(host)) return learnedList();
  saveLearned();
  // (its open pages told dark again: they look at themselves again)
  for (const wc of tabs()) if (hostOf(wc.getURL()) === host) { emulate(wc, undefined, { force: true }); recheck(wc); }
  events.emit('learned', learnedList());
  return learnedList();
}

// A page that says it has a dark theme and is mostly light (preload/recolor.js makeDarkWatch): told light, and
// its site remembered. Only from a tab's own page, about the page it's showing, while Chromium's dark mode is on
// there and the page is told dark; told again even if Bifrost thinks it's told light already (it said it's dark).
function ownThemeLight(event, href) {
  const wc = event && event.sender;
  if (!wc || wc.isDestroyed() || wc.getType() !== 'webview') return;
  try { if (!event.senderFrame || event.senderFrame.parent) return; } catch { return; }
  const url = wc.getURL();
  const host = hostOf(url);
  if (!host || hostOf(href) !== host) return;
  const want = perTab(url, wc);
  if (!want.dark) return;
  if (!isLearned(host, wc)) learn(host, wc);
  emulate(wc, url, { force: true });
}

// A page that moved to another of its own pages (a site that draws itself: Classroom, Gmail) looks at itself again.
function recheck(wc) {
  try { wc.mainFrame.send('tab-dark-recheck'); } catch { /* gone */ }
}

// What a tab showing url is told: { scheme: 'dark' | 'light' | null (the system's), dark: Chromium's dark mode }.
// Always, when a scheme is wanted: Chromium's own setting (nativeTheme, see apply) doesn't reach web pages
// everywhere (on Linux it doesn't change prefers-color-scheme at all), and pages left on the system's scheme
// come out light in a dark browser. With dark mode on, a page is told it's dark (a site with a dark theme of its
// own uses it), except on a site whose own dark theme isn't one, or one you chose Bifrost's dark mode for: told
// light, and darkened by Chromium.
function perTab(url, wc) {
  if (isOwnPage(url)) return { scheme: null, dark: false };
  // A page in Catppuccin's colors (Catppuccin for every site, preload/recolor.js): told dark or light as they
  // are, so a site with a dark theme of its own starts from that; Chromium's dark mode stays off (they're its).
  const turned = ctx.webStyles ? ctx.webStyles.recolorFor(url) : null;
  if (turned) return { scheme: turned.dark ? 'dark' : 'light', dark: false };
  const how = ctx.webStyles ? ctx.webStyles.darkHow(url) : null;
  // A page one of Catppuccin's styles is for: told dark in dark mode, so the style is in its dark flavor, even on a
  // site told light for its own dark theme (the style was in its light flavor there, Latte, darkened by Chromium:
  // Desmos was). Chromium's dark mode stays on over it, as over any page: it leaves Catppuccin's dark colors as they
  // are, and darkens a style that's light anyway (Wikipedia's follows the site's own light or dark choice).
  if (ctx.webStyles && ctx.webStyles.ctpStyledFor(url)) return { scheme: how ? 'dark' : offScheme(), dark: !!how };
  const dark = !!how;
  // (chosen: you chose Bifrost's dark mode for the site, which darkens it even where it says it's "only light")
  if (how === 'bifrost' || (dark && isLearned(hostOf(url), wc))) return { scheme: 'light', dark: true, chosen: how === 'bifrost' };
  return { scheme: dark ? 'dark' : offScheme(), dark };
}

const state = new WeakMap();   // webContents -> what it's told ({ scheme, dark, kids })
const NONE = { scheme: null, dark: false };

// Whether a tab's frames from other sites are told too: they hear nothing of what the page's session says, and
// get Chromium's own setting (nativeTheme, Bifrost's theme), so while Chromium's dark mode is on, and while the page
// is told other than that. (On Linux, Chromium's setting doesn't reach pages at all: whenever it's told.)
function needKids(want) {
  if (want.dark) return true;
  if (!want.scheme) return false;
  if (process.platform === 'linux') return true;
  return want.scheme !== (nativeTheme.shouldUseDarkColors ? 'dark' : 'light');
}

// What one session is told (the page's, or a frame's from another site), as it changes from was to want.
// (now: both sent at once, not one after the other's answer)
async function tell(dbg, want, was, sessionId, now = false) {
  const a = want.scheme !== was.scheme ? dbg.sendCommand('Emulation.setEmulatedMedia', { features: want.scheme ? [{ name: 'prefers-color-scheme', value: want.scheme }] : [] }, sessionId) : null;
  if (a && !now) await a;
  const b = want.dark !== was.dark ? dbg.sendCommand('Emulation.setAutoDarkModeOverride', want.dark ? { enabled: true } : {}, sessionId) : null;
  await Promise.all([a, b].filter(Boolean));
}

// A frame from another site runs in a process of its own (Chromium's site isolation), which what the page's
// session says doesn't reach: Google's account card stayed white in a dark Gmail, an embedded form in a dark
// page. Each is attached as it starts (held until it's been told), and told the same; and the frames in it.
const kids = new WeakMap();      // webContents -> Set of its frames' sessions
const attaching = new WeakSet(); // webContents whose session attaches to its frames
const AUTO = { autoAttach: true, waitForDebuggerOnStart: true, flatten: true, filter: [{ type: 'iframe' }] };
function watchKids(wc) {
  if (kids.has(wc)) return;
  kids.set(wc, new Set());
  wc.debugger.on('message', (_e, method, params) => {
    if (method === 'Target.attachedToTarget') {
      const id = params && params.sessionId;
      if (!id) return;
      const dbg = wc.debugger;
      const frame = params.targetInfo && params.targetInfo.type === 'iframe';
      if (frame) kids.get(wc).add(id);
      // (its frames attached to first; then what it's told is said at once, and it goes on right after, without
      // waiting on those answers: it does them in order, so it's told before anything of it runs — while the main
      // process is busy, a frame held for three round trips held its page up, and a page that waits for it)
      (async () => {
        try {
          if (frame) {
            await dbg.sendCommand('Target.setAutoAttach', AUTO, id);
            tell(dbg, state.get(wc) || NONE, NONE, id, true).catch(() => {});
          }
        } catch { /* gone already */ } finally {
          // (always let it go on: a frame held is a frame that never shows)
          dbg.sendCommand('Runtime.runIfWaitingForDebugger', {}, id).catch(() => {});
        }
      })();
    } else if (method === 'Target.detachedFromTarget' && params && params.sessionId) {
      const set = kids.get(wc);
      if (set) set.delete(params.sessionId);
    }
  });
}
// …and let go: told as they were, no longer attached to.
async function letKidsGo(wc, was) {
  if (!attaching.has(wc)) return;
  attaching.delete(wc);
  await tellKids(wc, NONE, was);
  await wc.debugger.sendCommand('Target.setAutoAttach', { autoAttach: false, waitForDebuggerOnStart: false, flatten: true }).catch(() => {});
  const set = kids.get(wc);
  if (!set) return;
  for (const id of set) wc.debugger.sendCommand('Target.detachFromTarget', { sessionId: id }).catch(() => {});
  set.clear();
}
async function tellKids(wc, want, was) {
  const set = kids.get(wc);
  if (!set) return;
  await Promise.all([...set].map((id) => tell(wc.debugger, want, was, id).catch(() => set.delete(id))));
}

// Each frame of the tab hears whether Chromium's dark mode is on (preload/recolor.js: pages drawn on a canvas,
// icons drawn as masks, made to show), and 'chosen' where you chose it for the site (a page that says it's "only
// light" is darkened then, and only then, as Chrome never does).
const pageDark = (st) => (st && st.dark ? (st.chosen ? 'chosen' : true) : false);
function tellFrames(wc, want) {
  let frames = [];
  try { frames = wc.mainFrame.framesInSubtree; } catch { return; }
  for (const f of frames) { try { f.send('tab-dark-mode', pageDark(want)); } catch { /* gone */ } }
}
// …and a page asks as it starts (guests.js 'tab:start').
function darkModeOn(wc) { return pageDark(wc && state.get(wc)); }

// What's behind a page in its window (views.js): what shows before the page has drawn anything, and wherever it
// draws nothing of its own. The browser's white, but for a page Chromium's dark mode is on for (its dark gray,
// #121212, what it turns white into) or one in Catppuccin's colors (their base): a page with no background of its
// own had light text in dark mode over that white, unreadable, and every new tab flashed white before its page.
const backdrops = new WeakMap();   // webContents -> the color its window was last told ('' for the white)
// again: said again though it's what was said last (a page committed: the window may not have had its <webview>
// when it was first said — a website in the side panel stayed on the window's white, its light text on it).
function backdropFor(wc, url, want, again = false) {
  let color = '';
  if (!isOwnPage(url) && /^(https?|file):/i.test(String(url || ''))) {
    const turned = ctx.webStyles ? ctx.webStyles.recolorFor(url) : null;
    if (turned && turned.palette) color = turned.palette.base;
    else if (ctx.webStyles && want.dark && ctx.webStyles.ctpStyledFor(url)) color = ctx.webStyles.recolorPalette(url).palette.base;
    else if (want.dark) color = '#121212';
  }
  if (!again && backdrops.get(wc) === color) return;
  let ctl = null;
  try { ctl = require('./guests').ownerOf(wc); } catch { ctl = null; }
  // (no window to tell yet: told the next time, not taken as told)
  if (!ctl) return;
  backdrops.set(wc, color);
  ctl.send('tab-backdrop', { wcId: wc.id, color });
}

// force: say it all again though Bifrost last told it the same (a new page; a page that says it isn't).
async function emulate(wc, url, { force = false } = {}) {
  if (!wc || wc.isDestroyed()) return;
  const u = url == null ? wc.getURL() : url;
  const want = perTab(u, wc);
  want.kids = needKids(want);
  backdropFor(wc, u, want, force);
  const known = state.get(wc);
  const was = known && !force ? known : NONE;
  if (known && !force && was.scheme === want.scheme && was.dark === want.dark && !!was.chosen === !!want.chosen && was.kids === want.kids) return;
  state.set(wc, want);
  if (!known || want.dark !== known.dark || !!want.chosen !== !!known.chosen) tellFrames(wc, want);
  const dbg = wc.debugger;
  try {
    if (want.scheme || want.dark) {
      TD.use(wc, 'theme');
      // (its frames from other sites attached to as it starts, before what the page is told has been answered: a
      // frame that started in between wasn't held to be told first, and was drawn light once; and while the tests'
      // driver was attached too, one starting just as Bifrost attached could be left waiting, its page never loaded)
      let auto = null;
      if (want.kids) {
        watchKids(wc);
        if (!attaching.has(wc)) { attaching.add(wc); auto = dbg.sendCommand('Target.setAutoAttach', AUTO); auto.catch(() => {}); }
      }
      // (from scratch when forced: what it has may not be what Bifrost last said; NONE says both)
      await tell(dbg, want, force ? { scheme: undefined, dark: undefined } : was);
      // (frames from other sites: while Chromium's dark mode is on, or the page is told other than Chromium's own
      // setting says; else they get that, as the page did before Bifrost told it)
      if (want.kids) {
        if (auto) await auto;
        await tellKids(wc, want, was);
      } else await letKidsGo(wc, was);
    } else if (dbg.isAttached() && ((known && (known.scheme || known.dark)) || force)) {
      await tell(dbg, NONE, force ? { scheme: undefined, dark: undefined } : was);
      await letKidsGo(wc, was);
      TD.release(wc, 'theme');
    }
  } catch (e) {
    // (Someone else's debugging session, or the page went away: leave it be.)
    state.delete(wc);
  }
}

const tabs = () => webContents.getAllWebContents().filter((w) => !w.isDestroyed() && w.getType() === 'webview');

// Light or dark for Bifrost's own pages and the window (and what sites get by default): the theme's, or the
// system's. Set as Bifrost starts, before its window is made (index.js): set later, the window, its page loading
// by then, works all its colors out again.
function applyThemeSource() {
  const scheme = wanted();
  const a = ctx.settings.get('appearance') || {};
  const src = scheme && a.theme !== 'auto' ? scheme : 'system';
  if (nativeTheme.themeSource !== src) nativeTheme.themeSource = src;
}

function apply() {
  applyThemeSource();
  for (const wc of tabs()) emulate(wc);
}

// Every tab: told from its first page on, and again on each of its pages (dark mode can be on for one site and
// off for the next, and a page may not have what its tab was told: said again as it's committed), and through a
// redirect, for where it ends up (Classroom's account switch goes through Google's accounts site).
// src: the address it's about to load, when it's a new tab (its own address is nothing yet): told for that.
function attach(guest, src) {
  emulate(guest, src && !guest.getURL() ? src : undefined);
  guest.on('did-start-navigation', (details) => {
    if (!details || !details.isMainFrame || details.isSameDocument) return;
    emulate(guest, details.url);
  });
  guest.on('did-redirect-navigation', (details) => {
    if (!details || !details.isMainFrame || details.isSameDocument) return;
    emulate(guest, details.url);
  });
  guest.on('did-navigate', (_e, url) => emulate(guest, url, { force: true }));
  // A page that draws itself moves to another of its pages: it looks at itself again.
  guest.on('did-navigate-in-page', (_e, _url, isMainFrame) => { if (isMainFrame) recheck(guest); });
  // Opening DevTools on the tab ends Bifrost's session with it (the page goes back to the system's scheme,
  // and out of dark mode, while they're open); closing them, it's told again.
  try { guest.debugger.on('detach', () => { state.delete(guest); attaching.delete(guest); const set = kids.get(guest); if (set) set.clear(); }); } catch { /* fine */ }
  guest.on('devtools-closed', () => setTimeout(() => { if (!guest.isDestroyed()) emulate(guest, undefined, { force: true }); }, 100));
  guest.once('destroyed', () => state.delete(guest));
}

function init() {
  if (ctx.profile && ctx.profile.dir) loadLearned(ctx.profile.dir);
  require('electron').ipcMain.on('tab:dark-light', (event, href) => ownThemeLight(event, String(href || '')));
  apply();
  ctx.settings.on('changed', ({ path: p }) => { if (!p || p.startsWith('appearance')) apply(); });
  // (the system's light or dark changed: what frames get of it, with Bifrost's theme matching the system)
  nativeTheme.on('updated', () => { for (const wc of tabs()) emulate(wc); });
}

module.exports = { init, apply, applyThemeSource, attach, wanted, offScheme, learnedList, forget, events, darkModeOn, perTab };
