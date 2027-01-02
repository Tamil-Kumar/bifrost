'use strict';
// How fast videos and sounds play: for a site (kept with its other settings), for every site (media.speed.rate), or for one
// tab (which its window keeps: ui/js/speed.js). The narrowest one there is counts. A page asks once something in it has
// a sound or a video (preload/tab.js setupSpeed), and hears of every change after that.
const { webContents } = require('electron');
const ctx = require('./context');
const { parseAccelerator, chordToString, chordToEvent, speedOf } = require('../shared/defaults');

// Extensions that set every video's speed themselves, again and again: with one of them on, Bifrost leaves it to them.
const OTHERS = [['jpbjcnkcffbooppibceonlgknpkniiff', 'Global Speed'], ['mjhlabbcmjflkpjknnicihkfnmbdfced', 'Global Speed'], ['nffaoalbilbmmfgbnbgppjihopabppdk', 'Video Speed Controller']];

const asked = new Map();   // guest id -> Set of its frames that asked

const site = (url) => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.hostname.replace(/^www\./, '') : ''; } catch { return ''; } };
const on = (list, host) => (list || []).some((h) => { h = String(h).trim().replace(/^www\./, '').toLowerCase(); return h && (host === h || host.endsWith('.' + h)); });
const S = () => ctx.settings.get('media.speed');

function other(ctl) {
  if (!ctx.extensions || !ctx.mainSession || (ctl && ctl.isPrivate)) return null;   // (extensions aren't in private windows)
  if (found !== undefined) return found;
  // (by its id; or by its name, for one that came another way than from a store)
  let all = [];
  try { all = ctx.mainSession.extensions.getAllExtensions(); } catch { /* not yet */ }
  const known = all.map((e) => { const o = OTHERS.find(([id]) => id === e.id), m = /^(Global Speed|Video Speed Controller)\b/i.exec(nameOf(e)); return o || m ? { id: e.id, name: o ? o[1] : m[1] } : null; }).filter(Boolean);
  return (found = known[0] || null);
}
const nameOf = (e) => { try { return String(ctx.extensions.localizeString(e, e.name) || ''); } catch { return String(e.name || ''); } };
let found;   // (undefined: to be looked for again)
function extensionsChanged() { const was = found; found = undefined; const now = other(null); if ((was && was.id) !== (now && now.id)) pushAll(); }

// What a tab plays at, and why. (A private window's own changes are gone with it.)
function info(guest) {
  const s = S(), at = ctx.registry.find(guest.id), ctl = at && at.ctl, host = site(guest.getURL());
  const kept = ctl && ctl.isPrivate && ctl.speeds ? ctl.speeds.get(host) : undefined;
  const own = !host ? null : kept !== undefined ? kept : speedOf(ctx.db.siteSettings(host).speed);
  const tab = at && at.tab.speed ? speedOf(at.tab.speed) : null;
  const all = speedOf(s.rate) || 1;
  const by = other(ctl);
  // (rate: null is the site's own business)
  const rate = tab || own || (all !== 1 ? all : null);
  const k = s.enabled && !by && s.keys && !on(s.skipSites, host) && !vimOn(host) ? keys() : null;
  return { keyNames: k && k.names, enabled: s.enabled, host, tab, site: own, all, rate, scope: tab ? 'tab' : own ? 'site' : !host ? 'tab' : s.scope === 'all' ? 'all' : 'site', by };
}

// The keys a page listens for: { "Shift+KeyW": "mark" }. None where they'd be the site's, or Vim's.
let keyMap = null;
function keys() {
  if (keyMap) return keyMap;
  const map = {}, names = {};
  for (const [act, acc] of Object.entries(S().map || {})) {
    const c = acc && parseAccelerator(acc);
    if (!c) continue;
    const e = chordToEvent(c);
    map[[e.ctrl && 'Ctrl', e.alt && 'Alt', e.shift && 'Shift', e.meta && 'Meta', e.code].filter(Boolean).join('+')] = act;
    names[act] = chordToString(c);
  }
  return (keyMap = { map, names });
}
function vimOn(host) {
  const v = ctx.settings.get('keyboard.vim');
  return v.enabled && !(v.excludedSites || []).some((e) => { const [h, ...some] = String(e).trim().split(/\s+/); return !some.length && on([h], host); });
}
function forPage(guest) {
  const s = S(), i = info(guest);
  const mine = s.enabled && !i.by;
  const k = mine && s.keys && !on(s.skipSites, i.host) && !vimOn(i.host) ? keys() : null;
  return { on: mine, rate: i.rate, keys: k && k.map, names: k && k.names, step: s.step, seek: s.seek, hold: s.hold, show: s.show, keepPitch: s.keepPitch, fade: ctx.settings.get('animations.enabled') !== false };
}

function push(guest, from) {
  const frames = asked.get(guest.id);
  if (!frames || guest.isDestroyed()) return;
  const c = forPage(guest);
  for (const f of frames) {
    try {
      if (f.detached || f.isDestroyed()) { frames.delete(f); continue; }
      f.send('tab-speed', from && f.processId === from.pid && f.routingId === from.rid ? Object.assign({ n: from.n }, c) : c);
    } catch { frames.delete(f); }
  }
}
function pushAll(host, but) {
  for (const id of [...asked.keys()]) {
    const g = webContents.fromId(id);
    if (!g || g.isDestroyed()) { asked.delete(id); continue; }
    if (g !== but && (!host || site(g.getURL()) === host)) push(g);
  }
}

// scope: 'site', 'all', 'tab', or 'auto' (whatever it's from now). from: the frame whose keys it was ({ pid, rid, n }), which
// has done it already.
function set(guest, rate, scope, from) {
  const i = info(guest), at = ctx.registry.find(guest.id), ctl = at && at.ctl;
  if (scope === 'auto') scope = i.scope;
  const r = speedOf(rate);
  if (r == null) return info(guest);
  const keep = (v) => {
    if (!i.host) return;
    if (ctl && ctl.isPrivate) (ctl.speeds = ctl.speeds || new Map()).set(i.host, v);
    else if ((v || null) !== (speedOf(ctx.db.siteSettings(i.host).speed) || null)) quietly(() => ctx.db.setSiteSetting(i.host, 'speed', v));
  };
  if (scope === 'site' && i.host) {
    // (the same as everywhere: nothing of its own to keep, unless what you change here is for every site)
    keep(r === i.all && S().scope !== 'all' ? null : r);
    push(guest, from);
    pushAll(i.host, guest);
  } else if (scope === 'all' && ctl && ctl.isPrivate) {
    keep(r);   // (a private window changes nothing outside it)
    push(guest, from);
  } else if (scope === 'all') {
    keep(null);
    quietly(() => ctx.settings.set('media.speed.rate', r));
    push(guest, from);
    pushAll('', guest);
  } else push(guest, from);   // (the tab's own: its window has said it, see tabs:sync)
  return info(guest);
}

// (its own changes, which it tells pages of itself)
let quiet = false;
function quietly(fn) { quiet = true; try { fn(); } finally { quiet = false; } }

function init() {
  const { ipcMain } = require('electron');
  ipcMain.handle('tab:speed', (event) => {
    const g = event.sender, f = event.senderFrame;
    if (!f || g.getType() !== 'webview') return null;
    let set = asked.get(g.id);
    if (!set) { asked.set(g.id, set = new Set()); g.once('destroyed', () => asked.delete(g.id)); }
    for (const x of set) { try { if (x.detached || x.isDestroyed()) set.delete(x); } catch { set.delete(x); } }
    set.add(f);
    return forPage(g);
  });
  ctx.settings.on('changed', ({ path }) => {
    if (path && !/^(media|keyboard\.vim|animations)/.test(path)) return;
    keyMap = null;
    if (!quiet) pushAll();
  });
  for (const ev of ['extension-loaded', 'extension-unloaded']) ctx.mainSession.extensions.on(ev, () => setImmediate(extensionsChanged));
  ctx.db.on('site-settings-changed', (e) => { if (!quiet && (!e || !e.key || e.key === 'speed')) pushAll(e && e.host); });
}

module.exports = { init, info, set, extensionsChanged, OTHERS, _site: site };
