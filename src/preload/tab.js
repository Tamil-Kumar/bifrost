'use strict';
// Preload for every tab (<webview> guests). Sandboxed and self-contained: no other local files.
//  - Internal pages (bifrost://) get the `wb` bridge to the browser.
//  - Web pages get: browser shortcuts the page didn't handle, and Vim-style keyboard control.
// Nothing here is reachable from the page's own scripts (context isolation).
const { contextBridge, ipcRenderer, webFrame } = require('electron');
// Errors from the main process arrive as "Error invoking remote method 'x': Error: message"; keep the message.
const rethrow = (e) => { throw new Error(String((e && e.message) || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); };
// The extension system's own channels (crx-*) are only for extension pages.
const ours = (channel) => typeof channel === 'string' && !channel.startsWith('crx-');

const isTop = window.top === window;
const isInternal = location.protocol === 'bifrost:';
const isWeb = /^(https?|file):$/.test(location.protocol);

// What a page starts with (its user agent, whether its tab is showing, your styles for it, the ad blocker's
// rules): the page itself waits for it, once, before any of its scripts run. The wait is for the main process,
// which is at its busiest just then (every request of the page goes through it), so it's one question, asked by
// whichever of the tab's two page scripts runs first (this one and adblock.js; they share this world) and kept
// for the other. Frames inside the page don't wait: they ask, and take the answer when it comes.
function pageStart() {
  const have = globalThis.__bifrostStart;
  if (have && have.href === location.href) return have.data;
  let data = null;
  try { data = ipcRenderer.sendSync('tab:start', location.href); } catch { data = null; }
  try { globalThis.__bifrostStart = { href: location.href, data }; } catch { /* asked again */ }
  return data;
}
const start = isTop && isWeb ? pageStart() : null;
// (one question for the frame, shared with recolor.js the same way)
function frameStartOnce() {
  const have = globalThis.__bifrostFrameStart;
  if (have && have.href === location.href) return have.p;
  const p = ipcRenderer.invoke('tab:start-frame', location.href).catch(() => null);
  try { globalThis.__bifrostFrameStart = { href: location.href, p }; } catch { /* asked again */ }
  return p;
}
const frameStart = !isTop && isWeb ? frameStartOnce() : null;

// What the main process runs in a page that's still loading, or in a frame of one (main/guests.js runNow).
if (isTop || isWeb) ipcRenderer.on('tab-run', (_e, id, world, code) => { webFrame.executeJavaScriptInIsolatedWorld(world, [{ code }]).catch(() => null).then((r) => ipcRenderer.send('tab:ran', id, r)); });

if (isInternal && isTop) {
  contextBridge.exposeInMainWorld('wb', {
    invoke: (channel, ...args) => (ours(channel) ? ipcRenderer.invoke(channel, ...args).catch(rethrow) : Promise.reject(new Error('Not allowed: ' + channel))),
    send: (channel, ...args) => { if (ours(channel)) ipcRenderer.send(channel, ...args); },
    on: (channel, fn) => {
      const h = (_e, ...args) => fn(...args);
      ipcRenderer.on(channel, h);
      return () => ipcRenderer.removeListener(channel, h);
    },
    toHost: (channel, ...args) => ipcRenderer.sendToHost(channel, ...args),
    platform: process.platform,
  });
}

// The tab's user agent changes with the site, but only takes effect from the next page; this page gets
// the right one here, before any of its scripts run (so it matches what its request sent).
if (isTop && /^https?:$/.test(location.protocol)) {
  try {
    const u = start && start.ua;
    if (u && u.ua && u.ua !== navigator.userAgent) {
      contextBridge.executeInMainWorld({
        func: (u) => {
          const N = Navigator.prototype;
          const def = (name, value) => { try { Object.defineProperty(N, name, { get: function () { return value; }, configurable: true, enumerable: true }); } catch { /* sealed */ } };
          def('userAgent', u.ua);
          def('appVersion', u.ua.replace(/^Mozilla\//, ''));
          if (u.firefox) { def('vendor', ''); def('productSub', '20100101'); def('oscpu', /Windows/.test(u.ua) ? 'Windows NT 10.0; Win64; x64' : /Mac OS X/.test(u.ua) ? 'Intel Mac OS X 10.15' : 'Linux x86_64'); }
          if (u.safari) { def('vendor', 'Apple Computer, Inc.'); def('platform', 'MacIntel'); }
          if (!u.hints) def('userAgentData', undefined);
        },
        args: [u],
      });
    }
  } catch { /* keep the default */ }
}

// Pop-ups: a page opens another window only in answer to something you did (a click, a key), like in
// Chrome. One it tries to open by itself is blocked, and the window says so, with a way to open it anyway
// (or to allow them on that site).
// (And, in the same trip into the page's own world, what the media player in the sidebar needs from there: see setupMedia.)
const mediaHooks = { run: null, changed: () => {}, found: 'wb-m' + Math.random().toString(36).slice(2) };
if (/^(https?|file):$/.test(location.protocol)) {
  try {
    contextBridge.executeInMainWorld({
      func: (blocked, ad, media, mediaChanged, found, link) => {
        // The buttons a site gives the system's media keys (next, previous), and what it plays in an element that isn't in
        // the page (new Audio(), as music sites do), which nothing outside the page can get at.
        try {
          const acts = new Map(), heard = new WeakSet();
          let loose = null, said = false;
          const changed = () => { if (said) return; said = true; setTimeout(() => { said = false; mediaChanged(); }, 0); };
          const wrap = (proto, name, after) => {
            const native = proto && proto[name];
            if (typeof native !== 'function') return;
            proto[name] = new Proxy(native, { apply(target, self, args) { const r = Reflect.apply(target, self, args); try { after(self, args); } catch { /* not ours to break */ } return r; } });
          };
          wrap(window.MediaSession && MediaSession.prototype, 'setActionHandler', (_s, [name, fn]) => { if (typeof fn === 'function') acts.set(String(name), fn); else acts.delete(String(name)); changed(); });
          // (what plays where nothing outside hears of it, in an element of its own or inside a web component, is handed out:
          // an event carries it from one world into the other. See setupSpeed.)
          const tellOf = EventTarget.prototype.dispatchEvent, Carry = MouseEvent, Plain = CustomEvent, rootOf = Node.prototype.getRootNode, told = new WeakSet();
          wrap(HTMLMediaElement.prototype, 'play', (el) => {
            if (!told.has(el) && rootOf.call(el) !== document) { told.add(el); if (el.isConnected) tellOf.call(el, new Plain(found, { composed: true })); else tellOf.call(window, new Carry(found, { relatedTarget: el })); }
            if (el.isConnected) return;
            const on = () => { if (el.paused || el.muted || !el.volume || el.duration < 8) { if (loose === el) changed(); return; } loose = el; changed(); };
            if (!heard.has(el)) { heard.add(el); for (const type of ['playing', 'pause', 'ended', 'volumechange', 'durationchange', 'seeked', 'emptied']) el.addEventListener(type, on); }
          });
          media((what, arg) => {
            const player = /(^|\.)youtube\.com$/.test(location.hostname) ? document.getElementById('movie_player') : null;
            switch (what) {
              // (YouTube gives the system no next for a video by itself, but its player has one)
              case 'acts': { const out = [...acts.keys()]; if (player) for (const [name, cls] of [['nexttrack', 'next'], ['previoustrack', 'prev']]) if (!acts.has(name) && player.querySelector(`.ytp-${cls}-button[href^="http"]:not([aria-disabled="true"])`)) out.push(name); return out; }
              case 'act': {
                const fn = acts.get(arg);
                if (fn) { fn({ action: arg }); return true; }
                const b = player && player.querySelector(arg === 'nexttrack' ? '.ytp-next-button[href^="http"]' : arg === 'previoustrack' ? '.ytp-prev-button[href^="http"]' : ':not(*)');
                if (b) b.click();
                return !!b;
              }
              case 'loose': return loose ? { playing: !loose.paused && !loose.ended, muted: loose.muted, volume: loose.volume, duration: loose.duration, time: loose.currentTime, rate: loose.playbackRate } : null;
              case 'toggle': if (loose.paused) loose.play().catch(() => {}); else loose.pause(); return true;
              case 'seek': loose.currentTime = arg; return true;
              // (YouTube keeps a volume of its own, which it'd go back to with the next video)
              case 'volume': if (player && typeof player.setVolume === 'function') { player.setVolume(Math.round(arg * 100)); return true; } if (loose) { loose.volume = arg; return true; } return false;
              case 'getVolume': return player && typeof player.getVolume === 'function' ? player.getVolume() / 100 : null;
              // (and a speed of its own, which its menu shows and its captions keep time by: up to the most it knows)
              case 'speed': {
                if (!player || typeof player.setPlaybackRate !== 'function') return false;
                const all = typeof player.getAvailablePlaybackRates === 'function' ? player.getAvailablePlaybackRates() : [], to = Math.min(arg, Math.max(2, ...all));
                if (player.getPlaybackRate() !== to) player.setPlaybackRate(to);
                return true;
              }
              // Netflix stops with an error when its video is moved from outside: its own player does it.
              case 'goTo': {
                const n = window.netflix, api = n && n.appContext && n.appContext.state.playerApp.getAPI().videoPlayer;
                if (!api) return false;
                const ids = api.getAllPlayerSessionIds(), p = api.getVideoPlayerBySessionId(ids.find((x) => /^watch/.test(x)) || ids[0]);
                if (!p) return false;
                p.seek(Math.round(arg * 1000));
                return true;
              }
              default: return null;
            }
          });
        } catch { /* a page without them */ }
        // (a site's own "Copy link": the address without what follows you in it, shared/links.js)
        try {
          const C = window.Clipboard && Clipboard.prototype, write = C && C.writeText;
          if (typeof write === 'function') {
            C.writeText = new Proxy(write, { apply(target, self, args) {
              const s = args[0];
              if (typeof s !== 'string' || s.length > 8000 || !/^\s*https?:\/\/\S+[?#/]\S*\s*$/i.test(s)) return Reflect.apply(target, self, args);
              return link(s).then((to) => Reflect.apply(target, self, [typeof to === 'string' && to ? to : s]), () => Reflect.apply(target, self, args));
            } });
          }
        } catch { /* a page without one */ }
        const native = window.open;
        if (typeof native !== 'function') return;
        const wrapped = new Proxy(native, {
          apply(target, self, args) {
            let url = '';
            try { url = args[0] ? new URL(String(args[0]), location.href).href : ''; } catch { url = String(args[0] || ''); }
            const ua = navigator.userActivation;
            if (ua && !ua.isActive) {
              if (!blocked(url)) return null;
            } else if (url && ad(url)) return null;
            return Reflect.apply(target, self, args);
          },
        });
        try { Object.defineProperty(window, 'open', { value: wrapped, writable: true, configurable: true, enumerable: true }); } catch { /* sealed */ }
      },
      // Returns true when the site is allowed pop-ups after all.
      args: [(url) => {
        let allowed = false;
        try { allowed = !!ipcRenderer.sendSync('tab:popup-allowed', url); } catch { allowed = false; }
        if (!allowed) { try { ipcRenderer.sendToHost('wb-popup-blocked', url, location.href); } catch { /* host gone */ } }
        return allowed;
      // Returns true when it's a pop-up ad (a site on the ad blocker's domain list): it's blocked.
      }, (url) => {
        if (!/^https?:/i.test(url)) return false;
        let isAd = false;
        try { isAd = !!ipcRenderer.sendSync('tab:popup-ad', url); } catch { isAd = false; }
        if (isAd) { try { ipcRenderer.sendToHost('wb-popup-blocked', url, location.href, 'ad'); } catch { /* host gone */ } }
        return isAd;
      }, (run) => { mediaHooks.run = run; }, () => mediaHooks.changed(), mediaHooks.found, (s) => ipcRenderer.invoke('tab:clean-link', s)],
    });
  } catch { /* old Electron */ }
}

// Notifications, as in any browser. A site you haven't answered yet is told "not decided" (the page's
// Notification.permission says 'default', the Permissions API 'prompt'), so it asks you: Electron itself
// would say "denied", and sites then tell you to unblock them in your browser's settings instead of asking
// (what claude.ai did). What you answer, in the prompt or with the address bar's permissions button, reaches
// the page straight away. A click on one of its notifications brings its tab to the front.
if (/^https?:$/.test(location.protocol) && typeof Notification === 'function') {
  const name = (v) => (v === 'allow' ? 'granted' : v === 'block' ? 'denied' : 'default');
  const read = () => { let v = null; try { v = ipcRenderer.sendSync('tab:perm-state'); } catch { v = null; } return name(v); };
  let push = null;
  ipcRenderer.on('tab-perm', (_e, d) => { if (d && push) { try { push(name(d.notifications)); } catch { /* page gone */ } } });
  // The page knows from the start (part of what it starts with). A frame inside it isn't held up for it: it
  // knows when its answer comes, or the moment it asks, if that's sooner (most never do).
  if (frameStart) frameStart.then((r) => { if (r && push) { try { push(name(r.perm), true); } catch { /* page gone */ } } });
  try {
    contextBridge.executeInMainWorld({
      func: (initial, hooks) => {
        const N = window.Notification;
        if (typeof N !== 'function') return;
        let state = initial;   // (null: not known yet, in a frame)
        const statuses = [];
        const cur = () => { if (state === null) state = hooks.read(); return state; };
        const permState = () => (cur() === 'default' ? 'prompt' : cur());
        // (first: a frame's answer arriving, which changes nothing the frame was told before)
        const set = (s, first) => {
          if (first && state !== null) return;
          if (s === state) return;
          const known = state !== null;
          state = s;
          if (known) for (const st of statuses) { try { st.dispatchEvent(new Event('change')); } catch { /* gone */ } }
        };
        hooks.listen(set);
        try { Object.defineProperty(N, 'permission', { get: () => cur(), configurable: true, enumerable: true }); } catch { /* sealed */ }
        const nativeRequest = N.requestPermission;
        if (typeof nativeRequest === 'function') {
          const requestPermission = function requestPermission(cb) {
            const p = Promise.resolve(Reflect.apply(nativeRequest, N, [])).then(() => { set(hooks.read()); return cur(); }, () => cur());
            if (typeof cb === 'function') p.then((r) => { try { cb(r); } catch { /* the page's */ } });
            return p;
          };
          try { Object.defineProperty(N, 'requestPermission', { value: requestPermission, writable: true, configurable: true }); } catch { /* sealed */ }
        }
        const P = navigator.permissions;
        if (P && typeof P.query === 'function') {
          const nativeQuery = P.query;
          const query = function query(desc) {
            return Reflect.apply(nativeQuery, P, [desc]).then((st) => {
              const name = desc && desc.name;
              if (name === 'notifications' || name === 'push') {
                try { Object.defineProperty(st, 'state', { get: permState, configurable: true, enumerable: true }); statuses.push(st); } catch { /* sealed */ }
              }
              return st;
            });
          };
          try { Object.defineProperty(P, 'query', { value: query, writable: true, configurable: true }); } catch { /* sealed */ }
        }
        // (push messages need the same permission: Electron can't receive them, but a site that checks first
        // is told the same as for notifications)
        const PM = window.PushManager;
        if (PM && PM.prototype && typeof PM.prototype.permissionState === 'function') {
          const nativeState = PM.prototype.permissionState;
          try { Object.defineProperty(PM.prototype, 'permissionState', { value: function permissionState(opts) { return Promise.resolve(Reflect.apply(nativeState, this, [opts])).then(permState, permState); }, writable: true, configurable: true }); } catch { /* sealed */ }
        }
        // (the page's notifications: a click also brings its tab to the front)
        const Wrapped = new Proxy(N, {
          construct(target, args, newTarget) {
            const n = Reflect.construct(target, args, newTarget === Wrapped ? target : newTarget);
            try { n.addEventListener('click', () => { try { hooks.clicked(); } catch { /* gone */ } }); } catch { /* not one */ }
            return n;
          },
        });
        try { Object.defineProperty(window, 'Notification', { value: Wrapped, writable: true, configurable: true, enumerable: false }); } catch { /* sealed */ }

        // The ones the page shows through its service worker (registration.showNotification): Electron drops
        // those without a word, so Bifrost shows them (main/notifications.js), and a click on one reaches the
        // worker. (The ones the worker shows itself go the same way: preload/sw.js.)
        const SWR = window.ServiceWorkerRegistration;
        if (!SWR || !SWR.prototype || typeof SWR.prototype.showNotification !== 'function') return;
        const define = (obj, key, value) => { try { Object.defineProperty(obj, key, { value, writable: true, configurable: true }); } catch { /* sealed */ } };
        const fail = (method, message) => new TypeError(`Failed to execute '${method}' on 'ServiceWorkerRegistration': ${message}`);
        const prep = (options) => {
          const o = options === undefined || options === null ? {} : options;
          if (typeof o !== 'object' && typeof o !== 'function') throw fail('showNotification', "The provided value is not of type 'NotificationOptions'.");
          const url = (v) => { if (v === undefined || v === null || v === '') return ''; try { return new URL(String(v), document.baseURI).href; } catch { return ''; } };
          const out = {
            body: o.body === undefined ? '' : String(o.body), tag: o.tag === undefined ? '' : String(o.tag),
            icon: url(o.icon), badge: url(o.badge), image: url(o.image), dir: o.dir === 'ltr' || o.dir === 'rtl' ? o.dir : 'auto',
            lang: o.lang === undefined ? '' : String(o.lang), requireInteraction: !!o.requireInteraction, renotify: !!o.renotify,
            silent: o.silent === undefined || o.silent === null ? null : !!o.silent,
            timestamp: o.timestamp === undefined ? Date.now() : Number(o.timestamp),
            actions: Array.from(o.actions || [], (a) => ({ action: String(a && a.action), title: String(a && a.title), icon: url(a && a.icon) })),
            data: o.data === undefined ? null : structuredClone(o.data),
          };
          if (out.renotify && !out.tag) throw fail('showNotification', 'Notifications which set the renotify flag must specify a non-empty tag.');
          if (out.silent && o.vibrate !== undefined && [].concat(o.vibrate).length) throw fail('showNotification', 'Silent notifications must not specify vibration patterns.');
          return out;
        };
        const make = (d, scope) => {
          const n = new EventTarget();
          try { Object.setPrototypeOf(n, N.prototype); } catch { /* a plain one, then */ }
          const o = (d && d.options) || {};
          const props = {
            title: String(d.title || ''), body: o.body || '', tag: o.tag || '', icon: o.icon || '', badge: o.badge || '', image: o.image || '',
            dir: o.dir || 'auto', lang: o.lang || '', requireInteraction: !!o.requireInteraction, renotify: !!o.renotify,
            silent: o.silent === undefined ? null : o.silent, timestamp: Number(o.timestamp) || 0,
            actions: Object.freeze((o.actions || []).map((a) => Object.freeze({ ...a }))), vibrate: Object.freeze([]), data: o.data === undefined ? null : o.data,
          };
          for (const [k, v] of Object.entries(props)) { try { Object.defineProperty(n, k, { value: v, enumerable: true }); } catch { /* sealed */ } }
          for (const k of ['onclick', 'onshow', 'onerror', 'onclose']) define(n, k, null);
          define(n, 'close', function close() { hooks.swClose({ scope, id: d.id }); });
          return n;
        };
        define(SWR.prototype, 'showNotification', function showNotification(title, options) {
          if (!arguments.length) return Promise.reject(fail('showNotification', '1 argument required, but only 0 present.'));
          if (!this.active) return Promise.reject(fail('showNotification', 'No active registration available on the ServiceWorkerRegistration.'));
          if (cur() !== 'granted') return Promise.reject(fail('showNotification', 'No notification permission has been granted for this origin.'));
          let o;
          try { o = prep(options); } catch (e) { return Promise.reject(e); }
          return Promise.resolve(hooks.swShow({ scope: this.scope, title: String(title), options: o })).then((r) => {
            if (r && r.error === 'permission') throw fail('showNotification', 'No notification permission has been granted for this origin.');
            return undefined;
          });
        });
        define(SWR.prototype, 'getNotifications', function getNotifications(filter) {
          const scope = this.scope;
          const tag = filter && filter.tag !== undefined ? String(filter.tag) : '';
          return Promise.resolve(hooks.swList({ scope, tag })).then((items) => Array.from(items || [], (d) => make(d, scope)));
        });
      },
      args: [start ? name(start.perm) : frameStart ? null : read(), {
        read,
        clicked: () => { try { ipcRenderer.send('tab:notification-click'); } catch { /* gone */ } },
        listen: (fn) => { push = fn; },
        swShow: (d) => ipcRenderer.invoke('tab:sw-notify-show', d).catch(() => ({})),
        swList: (d) => ipcRenderer.invoke('tab:sw-notify-list', d).catch(() => []),
        swClose: (d) => { try { ipcRenderer.send('tab:sw-notify-close', d); } catch { /* gone */ } },
      }],
    });
  } catch { /* the page sees Electron's own answer */ }
}

// Whether the page has the focus, as in Chrome: a tab behind another doesn't (document.hasFocus(), a blur on
// its window), and gets it back when it comes to the front. Chromium tells every page in a focused window
// it has the focus, the tab in front or not, so a page couldn't tell you'd gone to another tab, and sites
// that notify you only then (chat sites such as claude.ai) never did. (Whether it's hidden, Electron tells
// it itself: main/guests.js.) The window says which pages are showing (ui/js/views.js → main/guests.js).
if (isWeb) {
  const shown = !start || start.shown !== false;
  let tell = null, told = false;
  ipcRenderer.on('tab-shown', (_e, v) => { told = true; if (tell) { try { tell(v !== false); } catch { /* page gone */ } } });
  // (a frame: showing until its answer says otherwise, unless the window has said since)
  if (frameStart) frameStart.then((r) => { if (r && r.shown === false && !told && tell) { try { tell(false); } catch { /* page gone */ } } });
  try {
    contextBridge.executeInMainWorld({
      func: (initial, hooks) => {
        const D = Document.prototype;
        const nativeFocus = D.hasFocus;
        if (typeof nativeFocus !== 'function') return;
        let shown = initial;
        const focused = () => shown && Reflect.apply(nativeFocus, document, []);
        try { Object.defineProperty(D, 'hasFocus', { value: function hasFocus() { return shown && Reflect.apply(nativeFocus, this, []); }, writable: true, configurable: true }); } catch { return; }
        // (while it's behind another tab, the window's own focus changes change nothing for it)
        const mute = (e) => { if (!shown && e.isTrusted && e.target === window) e.stopImmediatePropagation(); };
        window.addEventListener('focus', mute, true);
        window.addEventListener('blur', mute, true);
        hooks.listen((v) => {
          if (v === shown) return;
          const was = focused();
          shown = v;
          const now = focused();
          if (was && !now) window.dispatchEvent(new FocusEvent('blur'));
          if (!was && now) window.dispatchEvent(new FocusEvent('focus'));
        });
      },
      args: [shown, { listen: (fn) => { tell = fn; } }],
    });
  } catch { /* the page sees Chromium's answer */ }
}

// Your styles for this page (main/web-styles.js: your userstyles, the site's own style from its info popover,
// dark mode's brightness). Applied the way Stylus applies a userstyle: after the page's own styles, so they win
// where both say something, and as a constructed stylesheet, which a site's Content-Security-Policy can't block
// (a <style> element would be). Asked for as the frame starts, so the page is styled from its first paint.
if (isWeb) setupSiteCss();

function setupSiteCss() {
  let sheet = null;
  // (Catppuccin for every site, recolor.js, puts its own stylesheets before this one: yours win)
  const arrange = () => { try { if (typeof globalThis.__bifrostArrange === 'function') globalThis.__bifrostArrange(); } catch { /* fine */ } };
  const adopt = () => {
    if (!sheet) return;
    try {
      const list = document.adoptedStyleSheets;
      if (!list.includes(sheet)) document.adoptedStyleSheets = [...list, sheet];
    } catch { /* no document yet */ }
    arrange();
  };
  const apply = (css) => {
    css = typeof css === 'string' ? css : '';
    if (!css.trim()) {
      if (sheet) { try { document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet); } catch { /* gone */ } }
      sheet = null;
      globalThis.__bifrostSiteSheet = null;
      return;
    }
    if (!sheet) { sheet = new CSSStyleSheet(); globalThis.__bifrostSiteSheet = sheet; }
    try { sheet.replaceSync(css); } catch { /* (an @import line can't be in a constructed sheet; the rest still applies) */ }
    adopt();
  };
  // (the page: there from its first paint; a frame in it: when its answer comes, unless a newer one has)
  let pushed = false;
  if (start) apply(start.css);
  else if (frameStart) frameStart.then((r) => { if (r && !pushed) apply(r.css); });
  ipcRenderer.on('tab-site-css', (_e, css) => { pushed = true; apply(css); });
  // A page that sets its own constructed stylesheets can replace the whole list; put ours back.
  for (const ev of ['DOMContentLoaded', 'load']) window.addEventListener(ev, adopt);
  let n = 0;
  const timer = setInterval(() => { adopt(); if (++n >= 15) clearInterval(timer); }, 1000);
}

// alert(), confirm() and prompt() show Bifrost's own dialog (in the window, over this tab) instead of a
// bare system box, and prompt() works at all (Electron has none). The page waits for the answer, as it
// does in any browser. The page's functions stay what they were underneath; only calling them is routed.
// As in Chrome, a page that's on its way out, or a frame from another site inside a page (an ad, say),
// gets no dialogs: they answer straight away (OK for alert, Cancel for confirm and prompt).
if (/^(https?|file|data|blob):$/.test(location.protocol)) {
  let leaving = false;
  window.addEventListener('pagehide', () => { leaving = true; }, true);
  window.addEventListener('pageshow', () => { leaving = false; }, true);
  let foreign = false;
  if (!isTop) { try { foreign = window.top.location.origin !== location.origin; } catch { foreign = true; } }
  try {
    contextBridge.executeInMainWorld({
      func: (ask) => {
        const wrap = (name, run) => {
          const native = window[name];
          if (typeof native !== 'function') return;
          try { Object.defineProperty(window, name, { value: new Proxy(native, { apply: (target, self, args) => run(args) }), writable: true, configurable: true, enumerable: true }); } catch { /* sealed */ }
        };
        const text = (args, i) => (args.length > i && args[i] !== undefined ? String(args[i]) : '');
        wrap('alert', (a) => { ask('alert', text(a, 0), ''); });
        wrap('confirm', (a) => ask('confirm', text(a, 0), '') === true);
        wrap('prompt', (a) => { const r = ask('prompt', text(a, 0), text(a, 1)); return typeof r === 'string' ? r : null; });
      },
      args: [(type, message, value) => ((leaving || foreign) ? (type === 'confirm' ? false : type === 'prompt' ? null : undefined) : ipcRenderer.sendSync('tab:js-dialog', { type, message, value }))],
    });
  } catch { /* the system's dialogs, then */ }
}

// Pressing a link (or resting on one) connects ahead to its site, so it opens sooner (main/predictor.js).
if (isTop && /^https?:$/.test(location.protocol)) {
  const sent = new Map();   // origin -> when
  let hoverT = null;
  const warm = (a) => {
    let o;
    try { const u = new URL(a.href, location.href); if (!/^https?:$/.test(u.protocol)) return; o = u.origin; } catch { return; }
    const now = Date.now();
    if (now - (sent.get(o) || 0) < 10000) return;
    sent.set(o, now);
    try { ipcRenderer.send('tab:preconnect', o); } catch { /* gone */ }
  };
  const linkOf = (e) => e.target && e.target.closest && e.target.closest('a[href]');
  document.addEventListener('mousedown', (e) => { const a = linkOf(e); if (a) warm(a); }, { capture: true, passive: true });
  document.addEventListener('mouseover', (e) => { const a = linkOf(e); clearTimeout(hoverT); if (a) hoverT = setTimeout(() => warm(a), 120); }, { capture: true, passive: true });
}

// Two-finger swipes on a touchpad go back and forward (ui/js/swipe.js shows the arrow and goes). Like Chrome,
// only a sideways swipe the page itself has no use for counts: one where nothing under the pointer can
// scroll any further that way, and that the page didn't take for itself. A mouse wheel's steps (whole
// notches), Shift+wheel and pinch-zooming (Ctrl+wheel) never count. Every frame watches its own part.
// Once a swipe has started, every sideways step is reported (either way: going back cancels) until the
// browser says the gesture is over ('tab-swipe-done'), the touchpad's coasting included; the page itself can't
// tell when the fingers lift. A swipe the browser has no use for (swiping off, or what's left of the coasting
// after one: main/guests.js) is over at once, and the rest of its gesture isn't one either.
{
  const IDLE = 150;    // ms without movement between gestures (to tell what a new one is)
  const HOLD = 4000;   // a swipe the browser never ended: give up on it
  const DECIDE = 12;   // px of movement before telling which way a gesture goes
  let mode = 'idle', sumX = 0, sumY = 0, path = [], prevented = false, deciding = false, endT = null, pending = [], flushT = null;
  const notch = (v) => v !== 0 && Math.abs(v) % 120 === 0;
  const send = (msg) => { try { ipcRenderer.send('tab:swipe', msg); } catch { /* gone */ } };
  let zoom = 1;
  const dip = (v) => v * zoom;  // CSS px at the page's zoom -> screen (DIP) px, so the distance feels the same at any zoom
  // Sent at most every 16 ms, each step on its own.
  const flush = () => { flushT = null; if (pending.length && mode === 'swipe') send({ phase: 'move', steps: pending.map((v) => Math.round(dip(v) * 100) / 100) }); pending = []; };
  const reset = () => { clearTimeout(endT); clearTimeout(flushT); endT = flushT = null; mode = 'idle'; sumX = sumY = 0; path = []; prevented = false; deciding = false; pending = []; };
  const finish = () => {
    if (mode === 'swipe') { clearTimeout(flushT); flush(); send({ phase: 'end' }); }
    reset();
  };
  ipcRenderer.on('tab-swipe-done', (_e, d) => {
    // (the coasting it was told to ignore is over: what comes next is new, even without a pause before it)
    if (d && d.over) { if (mode === 'other') reset(); return; }
    if (mode !== 'swipe') return;
    reset();
    if (d && d.ignore) { mode = 'other'; endT = setTimeout(finish, IDLE); }
  });
  // Can anything on the way from the pointer to the page scroll further sideways in direction d (-1 left,
  // 1 right)? A scroller that stops scrolls from going on to the page (overscroll-behavior) counts as yes.
  const atEdge = (n, d, cs) => {
    const max = n.scrollWidth - n.clientWidth;
    const rtl = cs.direction === 'rtl';
    const lo = rtl ? -max : 0, hi = rtl ? 0 : max;
    return d < 0 ? n.scrollLeft <= lo + 0.5 : n.scrollLeft >= hi - 0.5;
  };
  const scrollsX = (els, d) => {
    const doc = document.documentElement, body = document.body;
    for (const n of els) {
      if (!(n instanceof Element) || n === doc || n === body) continue;
      if (n.scrollWidth <= n.clientWidth + 1) continue;
      const cs = getComputedStyle(n);
      if (!/^(auto|scroll|overlay)$/.test(cs.overflowX)) continue;
      if (!atEdge(n, d, cs)) return true;
      if (cs.overscrollBehaviorX === 'contain' || cs.overscrollBehaviorX === 'none') return true;
    }
    const rcs = getComputedStyle(doc);
    if (rcs.overscrollBehaviorX === 'contain' || rcs.overscrollBehaviorX === 'none') return true;   // the page opted out
    const se = document.scrollingElement || doc;
    const ox = rcs.overflowX !== 'visible' ? rcs.overflowX : body ? getComputedStyle(body).overflowX : 'visible';
    return se.scrollWidth > se.clientWidth + 1 && ox !== 'hidden' && ox !== 'clip' && !atEdge(se, d, rcs);
  };
  window.addEventListener('wheel', (e) => {
    if (mode === 'swipe') {
      clearTimeout(endT);
      endT = setTimeout(finish, HOLD);
      if (e.ctrlKey) return;
      pending.push(e.deltaX);
      if (!flushT) flushT = setTimeout(flush, 16);
      return;
    }
    clearTimeout(endT);
    endT = setTimeout(finish, IDLE);
    if (mode === 'other') return;
    if (mode === 'idle') {
      if (e.ctrlKey || e.shiftKey || e.altKey || e.metaKey || e.deltaMode !== 0 || notch(e.wheelDeltaX) || notch(e.wheelDeltaY)) { mode = 'other'; return; }
      mode = 'undecided';
      try { zoom = webFrame.getZoomFactor() || 1; } catch { zoom = 1; }
    }
    sumX += e.deltaX; sumY += e.deltaY;
    if (!path.length) path = e.composedPath();
    setTimeout(() => { if (e.defaultPrevented) prevented = true; }, 0);
    if (deciding || Math.abs(sumX) + Math.abs(sumY) < DECIDE) return;
    deciding = true;
    // Once the page has had the event: did it take it for itself?
    setTimeout(() => {
      deciding = false;
      if (mode !== 'undecided') return;
      const d = Math.sign(sumX);
      if (prevented || !d || Math.abs(sumX) < 1.5 * Math.abs(sumY) || scrollsX(path, d)) { mode = 'other'; return; }
      mode = 'swipe';
      clearTimeout(endT);
      endT = setTimeout(finish, HOLD);
      send({ phase: 'start', dir: d });
      pending = [sumX];
      flush();
    }, 0);
  }, { capture: true, passive: true });
  // Leaving the page (going back, say) ends any swipe on it.
  window.addEventListener('pagehide', finish);
}

if (process.platform === 'darwin') setupPinch();

// A Mac: two fingers moving apart on the touchpad make the page bigger, moving together smaller, by the steps ⌘+ has.
// The page hears of them first, as the wheel with Ctrl held (Chromium's way, so that a map zooms itself), and keeps
// what it takes for itself. (Electron leaves the zooming itself out on a Mac; elsewhere it says so: 'zoom-changed' in
// main/guests.js.) The wheel with the Control key really held is scrolling, as in Chrome on a Mac.
function setupPinch() {
  const STEP = 9.1;   // (a step of ⌘+, 1.095 times, in the wheel's measure: 100 × its logarithm)
  let held = false, sum = 0, last = -1e9, going = false;
  const key = (e) => { if (e.key === 'Control') held = e.type === 'keydown'; };
  addEventListener('keydown', key, { capture: true, passive: true });
  addEventListener('keyup', key, { capture: true, passive: true });
  addEventListener('blur', () => { held = false; });
  addEventListener('wheel', (e) => {
    if (!e.ctrlKey || held || !e.isTrusted || e.deltaX || !e.deltaY) return;
    setTimeout(() => {
      if (e.defaultPrevented) return;
      if (e.timeStamp - last > 300) { sum = 0; going = false; }
      last = e.timeStamp;
      sum -= e.deltaY;
      // (the first step takes twice as much: two fingers scrolling are never quite as far apart)
      const n = Math.trunc(sum / (going ? STEP : 2 * STEP));
      if (!n) return;
      going = true;
      sum -= n * STEP;
      try { ipcRenderer.send('tab:pinch', n); } catch { /* gone */ }
    }, 0);
  }, { capture: true, passive: true });
}

if (isTop) setupKeys();

// You clicking into the page, in any of its frames: the window makes it the tab in front if it was the one beside it
// in split view, and the address bar knows the page didn't just grab the keyboard by itself. And whether Shift was
// held (a link opened in a new tab by it goes in front or behind: openFromMain).
window.addEventListener('pointerdown', (e) => {
  if (!e.isTrusted) return;
  const o = { shift: e.shiftKey, button: e.button };
  if (isTop) { o.fx = e.clientX / (innerWidth || 1); o.fy = e.clientY / (innerHeight || 1); }   // (where the link is: a peek opens out of there)
  try { ipcRenderer.sendToHost('wb-pointer', o); } catch { /* host gone */ }
}, { capture: true, passive: true });
if (isTop) setupPointerEdges();

// The pointer leaving the page, where (as parts of the page's width and height, and which way it was going), and
// coming back. An auto-hiding top bar or sidebar comes out when the pointer leaves the page by its edge — out of
// the window too, as on a tiling desktop, where a gap or a panel lies past its edge — and the window can't always
// tell by itself: over a page its own page hears nothing, and on Wayland nothing says where the pointer is once
// it's out of the window (ui/js/flyouts.js). Said only as it leaves and comes back, not as it moves.
function setupPointerEdges() {
  let lx = -1, ly = -1, dx = 0, dy = 0, out = false;
  const say = (o) => { try { ipcRenderer.sendToHost('wb-pointer-edge', o); } catch { /* host gone */ } };
  addEventListener('mousemove', (e) => {
    if (!e.isTrusted) return;
    if (lx >= 0) { dx = e.clientX - lx; dy = e.clientY - ly; }
    lx = e.clientX; ly = e.clientY;
    if (out) { out = false; say({ left: false }); }
  }, { capture: true, passive: true });
  addEventListener('mouseout', (e) => {
    if (!e.isTrusted || e.relatedTarget || out) return;
    // (into a frame from another site in the page isn't leaving it: the page hears that the same way)
    const at = document.elementFromPoint(Math.max(0, e.clientX), Math.max(0, e.clientY));
    if (at && (at.localName === 'iframe' || at.localName === 'frame' || at.localName === 'embed' || at.localName === 'object')) return;
    out = true;
    const w = innerWidth || 1, h = innerHeight || 1;
    say({ left: true, fx: e.clientX / w, fy: e.clientY / h, dx, dy });
  }, { capture: true, passive: true });
}
if (isTop && /(^|\.)youtube\.com$/i.test(location.hostname)) setupShortsSpace();

// Fade while you type (Look & feel; ui/js/typing.js fades the sidebar and toolbar): says when you're writing here, in
// a document, an email, a chat or a box of text (not a search or a sign-in: a line you fill in), from the third key
// on, and when that's over: the mouse moved, nothing typed for a while, or the keyboard went elsewhere. Only that is
// said, not what was typed. In frames too; a blank one the page writes itself has no page script of its own, so the
// page round it listens there (Google Docs takes its keys in one). The mouse can be over the page round a frame, so
// the window asks the page itself to listen for it meanwhile ('tab-typing').
function setupTyping() {
  const STILL_MS = 4000;
  const quiet = { capture: true, passive: true };
  let keys = 0, last = -1e9, said = 0, timer = 0, sx = null, sy = 0, watching = false;
  const say = (on) => { try { ipcRenderer.sendToHost('wb-typing', on); } catch { /* host gone */ } };
  const moved = (e) => {
    if (!e.isTrusted) return;
    if (sx === null) { sx = e.screenX; sy = e.screenY; return; }
    if (Math.abs(e.screenX - sx) + Math.abs(e.screenY - sy) > 3) stop();
  };
  const watch = () => { if (watching) return; watching = true; sx = null; addEventListener('mousemove', moved, quiet); };
  const unwatch = () => { watching = false; removeEventListener('mousemove', moved, quiet); };
  const stop = () => {
    clearTimeout(timer); timer = 0; keys = 0; said = 0;
    unwatch();
    say(false);
  };
  const gone = () => { if (said) stop(); };
  const check = () => { const idle = performance.now() - last; if (idle >= STILL_MS) stop(); else timer = setTimeout(check, STILL_MS - idle + 20); };
  const writing = (doc) => {
    let a = doc.activeElement;
    while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement;
    return !!a && (a.isContentEditable || a.localName === 'textarea' || !!a.editContext || doc.designMode === 'on');
  };
  const onKey = (e) => {
    if (!e.isTrusted || ((e.ctrlKey || e.altKey || e.metaKey) && !e.getModifierState('AltGraph'))) return;
    if (e.key.length !== 1 && e.key !== 'Backspace' && e.key !== 'Enter' && e.key !== 'Process' && !e.isComposing) return;
    const now = performance.now();
    if (!said && now - last > 1500) keys = 0;
    last = now;
    if (++keys < 3) return;
    if (!said) {
      if (!writing((e.target && e.target.ownerDocument) || document)) { keys = 0; return; }
      timer = setTimeout(check, STILL_MS);
      watch();
    } else if (now - said < 3000) return;
    said = now;
    say(true);
  };
  const hear = (w) => { w.addEventListener('keydown', onKey, quiet); w.addEventListener('blur', gone); };   // (again changes nothing)
  hear(window);
  const blank = () => {
    const f = document.activeElement;
    if (!f || f.localName !== 'iframe' || f.hasAttribute('srcdoc') || !/^(about:blank|javascript:.*)?$/is.test(f.getAttribute('src') || '')) return;
    try { if (f.contentWindow.document) hear(f.contentWindow); } catch { /* not this page's own */ }
  };
  addEventListener('blur', () => setTimeout(blank, 0));
  addEventListener('pointerup', () => setTimeout(blank, 0), quiet);
  if (isTop) ipcRenderer.on('tab-typing', (_e, on) => { if (on) watch(); else if (!said) unwatch(); });
}
if (isWeb || location.protocol === 'about:') setupTyping();

// What's playing here, for the media player in the sidebar (ui/js/media.js), which can pause it, skip, seek and set its
// volume; and whether it's a video to put in a small window of its own when you go to another tab. Only sound counts: a
// silent video going round at the top of a page, or a beep, isn't "playing". Nothing is watched before something plays.
function setupMedia() {
  const EVENTS = ['playing', 'pause', 'ended', 'emptied', 'volumechange', 'durationchange', 'seeked', 'ratechange'];
  let el = null, watching = false, sent = '', timer = 0, looks = [];
  const run = (what, arg) => { try { return mediaHooks.run ? mediaHooks.run(what, arg) : null; } catch { return null; } };
  // (nor is a call, whose sound comes live from the others in it: there's nothing in one to pause or go on with)
  const counts = (m) => !m.paused && !m.muted && m.volume > 0 && !(m.duration < 8) && !(m.srcObject instanceof MediaStream);
  const num = (n) => (Number.isFinite(n) ? n : null);
  const say = (o) => { const s = o ? JSON.stringify(o) : ''; if (s === sent) return; sent = s; try { ipcRenderer.sendToHost('wb-media', o); } catch { /* host gone */ } };
  const tell = () => {
    timer = 0;
    if (el && !el.isConnected && el.paused) el = null;
    const loose = el ? null : run('loose');
    if (!el && !loose) { say(null); return; }
    const m = el ? { playing: !el.paused && !el.ended, muted: el.muted, volume: el.volume, duration: el.duration, time: el.currentTime, rate: el.playbackRate } : loose;
    const own = run('getVolume'), acts = run('acts') || [];
    const meta = navigator.mediaSession && navigator.mediaSession.metadata;
    let art = '';
    for (const a of (meta && meta.artwork) || []) { const size = parseInt(a.sizes, 10) || 0; if (!art || (size >= 96 && size <= 512)) art = a.src; }
    if (art) { try { art = new URL(art, location.href).href; } catch { art = ''; } }
    if (!/^https?:/i.test(art)) art = '';
    const r = el && el.localName === 'video' ? el.getBoundingClientRect() : null;
    say({
      playing: m.playing, muted: m.muted, volume: typeof own === 'number' ? own : m.volume, duration: num(m.duration), live: m.duration === Infinity, time: num(m.time) || 0, rate: m.rate || 1, at: Date.now(),
      title: String((meta && meta.title) || '').slice(0, 300), artist: String((meta && meta.artist) || '').slice(0, 300), art,
      next: acts.includes('nexttrack'), prev: acts.includes('previoustrack'),
      video: !!(r && r.width >= 160 && r.height >= 90 && el.videoWidth && !el.disablePictureInPicture), pip: !!el && document.pictureInPictureElement === el,
    });
  };
  const soon = () => { if (!timer) timer = setTimeout(tell, 50); };
  // (a page says what it's playing, its name and its picture, some time after it starts, without an event for it)
  const lookAgain = () => { for (const t of looks) clearTimeout(t); looks = [400, 1500, 4000, 9000].map((ms) => setTimeout(soon, ms)); };
  const onEvent = (e) => {
    const m = e.target;
    if (!(m instanceof HTMLMediaElement)) return;
    if (m !== el) { if (!counts(m)) return; el = m; }
    soon();
    if (e.type === 'playing' || e.type === 'durationchange') lookAgain();
  };
  const watch = () => {
    if (watching) return;
    watching = true;
    for (const type of EVENTS) addEventListener(type, onEvent, { capture: true, passive: true });
    addEventListener('enterpictureinpicture', soon, true);
    addEventListener('leavepictureinpicture', (e) => {
      const m = e.target;
      soon();
      // (closed with its ×, it's paused; its "back to tab" leaves it playing)
      setTimeout(() => { try { ipcRenderer.sendToHost('wb-pip-left', { playing: !!m && !m.paused }); } catch { /* host gone */ } }, 200);
    }, true);
    addEventListener('pagehide', () => { el = null; say(null); });
  };
  addEventListener('play', (e) => { watch(); if (e.target instanceof HTMLMediaElement) onEvent(e); }, { capture: true, passive: true });
  mediaHooks.changed = () => { if (!watching && !run('loose')) return; watch(); soon(); lookAgain(); };
  ipcRenderer.on('tab-media', (_e, d) => {
    if (!d) return;
    const seek = (to) => { if (/(^|\.)netflix\.com$/.test(location.hostname) && run('goTo', to)) return; if (el) el.currentTime = to; else run('seek', to); };
    switch (d.do) {
      case 'toggle':
        // (the site's own way first: one that hands you back the page's state with it, as YouTube does)
        if (el) { if (el.paused) el.play().catch(() => run('act', 'play')); else el.pause(); }
        else if (!run('act', d.playing ? 'pause' : 'play')) run('toggle');
        break;
      case 'next': run('act', 'nexttrack'); break;
      case 'prev': run('act', 'previoustrack'); break;
      case 'seek': if (Number.isFinite(d.to)) seek(d.to); break;
      case 'volume': { const v = Math.max(0, Math.min(1, Number(d.to) || 0)); if (!run('volume', v) && el) el.volume = v; if (el && el.muted && v) el.muted = false; break; }
      case 'pip-out': if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {}); break;
      default:
    }
    soon();
  });
}
if (isWeb) setupMedia();

// Sponsors in a YouTube video, skipped as it gets to them (main/sponsors.js says where they are), and marked on its
// progress bar. The window says what was skipped, with a way back; one you go into yourself is left to play.
function setupSponsors() {
  const KIND = { sponsor: ['#00d400', 'a sponsor'], selfpromo: ['#ffff00', 'self-promotion'], interaction: ['#cc00ff', 'a reminder to subscribe'], intro: ['#00ffff', 'the intro'], outro: ['#0202ed', 'the end cards'], preview: ['#008fd6', 'a recap'], music_offtopic: ['#ff9900', 'a part without music'] };
  let id = '', parts = [], timer = 0, mine = 0, bar = null;
  const left = new Set();   // (played: you went back to it, or into it)
  const videoId = () => {
    const u = new URL(location.href), m = /^\/(?:embed|live)\/([\w-]{11})/.exec(u.pathname);
    return m ? m[1] : u.pathname === '/watch' ? u.searchParams.get('v') || '' : '';
  };
  // (the page's own video: not one of the previews that play as you point at others)
  const main = (e) => { const v = e && e.target; return v instanceof HTMLVideoElement && v.closest('#movie_player') ? v : null; };
  const player = (v) => v.closest('.html5-video-player') || document.getElementById('movie_player');
  const inAd = (v) => { const p = player(v); return !!p && (p.classList.contains('ad-showing') || p.classList.contains('ad-interrupting')); };
  const fits = (v, s) => !s.length || !Number.isFinite(v.duration) || Math.abs(v.duration - s.length) < 4;
  function look(v) {
    const now = videoId();
    if (now !== id) {
      id = now; parts = []; left.clear(); clearTimeout(timer); mark(null);
      if (id) ipcRenderer.invoke('tab:sponsors', id).then((list) => { if (id !== now || !Array.isArray(list)) return; parts = list; if (parts.length) { mark(v); at(v); } }).catch(() => {});
    }
  }
  function at(v) {
    if (!parts.length || v.paused || inAd(v)) return;
    const t = v.currentTime;
    for (const s of parts) {
      if (left.has(s.id) || t >= s.to - 0.4 || !fits(v, s)) continue;
      if (t >= s.from) { skip(v, s); return; }
      // (on the dot: the player only says where it is a few times a second)
      const ms = ((s.from - t) / (v.playbackRate || 1)) * 1000;
      if (ms < 900) { clearTimeout(timer); timer = setTimeout(() => { if (parts.includes(s) && !left.has(s.id) && !v.paused && v.currentTime >= s.from - 0.15 && v.currentTime < s.to) skip(v, s); }, ms); }
      return;
    }
  }
  function skip(v, s) {
    clearTimeout(timer);
    mine = Date.now();
    const from = v.currentTime;
    v.currentTime = Math.min(s.to, Number.isFinite(v.duration) ? Math.max(0, v.duration - 0.05) : s.to);
    try { ipcRenderer.sendToHost('wb-skipped', { id: s.id, kind: (KIND[s.kind] || KIND.sponsor)[1], seconds: Math.round(s.to - from) }); } catch { /* host gone */ }
  }
  // Where they are, along the progress bar.
  function mark(v) {
    if (bar) { bar.remove(); bar = null; }
    const p = v && player(v), rail = p && p.querySelector('.ytp-progress-bar');
    const all = v && v.duration;
    if (!rail || !Number.isFinite(all) || !parts.length) return;
    bar = document.createElement('div');
    bar.style.cssText = 'position:absolute;inset:0;z-index:42;pointer-events:none;overflow:hidden';
    for (const s of parts) {
      if (!fits(v, s)) continue;
      const m = document.createElement('div');
      m.style.cssText = `position:absolute;top:0;bottom:0;left:${(s.from / all * 100).toFixed(3)}%;width:${((Math.min(s.to, all) - s.from) / all * 100).toFixed(3)}%;background:${(KIND[s.kind] || KIND.sponsor)[0]};opacity:.75`;
      bar.append(m);
    }
    rail.append(bar);
  }
  const o = { capture: true, passive: true };
  addEventListener('playing', (e) => { const v = main(e); if (v) { look(v); at(v); } }, o);
  addEventListener('timeupdate', (e) => { if (!parts.length) return; const v = main(e); if (v) { if (videoId() !== id) look(v); else at(v); } }, o);
  addEventListener('durationchange', (e) => { const v = main(e); if (v) { look(v); if (parts.length && !inAd(v)) mark(v); } }, o);
  addEventListener('seeking', (e) => {
    const v = main(e);
    if (!v || !parts.length || Date.now() - mine < 1000 || inAd(v)) return;
    clearTimeout(timer);
    for (const s of parts) if (v.currentTime > s.from + 0.3 && v.currentTime < s.to) left.add(s.id);
  }, o);
  ipcRenderer.on('tab-unskip', (_e, sid) => {
    const s = parts.find((x) => x.id === sid), v = document.querySelector('#movie_player video');
    if (!s || !v) return;
    left.add(s.id);
    mine = Date.now();
    v.currentTime = s.from;
  });
}
if (/(^|\.)youtube(-nocookie)?\.com$/i.test(location.hostname) || (isWeb && /^\/(watch|embed\/[\w-]{11})$/.test(location.pathname) && location.hostname === '127.0.0.1')) setupSponsors();

// The older way a site's "Copy link" button does it: it selects the address in a box and copies that (in answer to your
// click: what you select and copy yourself is copied as it is).
if (isWeb) {
  let clicked = -1e9;
  addEventListener('click', (e) => { if (e.isTrusted) clicked = performance.now(); }, { capture: true, passive: true });
  addEventListener('copy', (e) => {
    if (!e.isTrusted || e.defaultPrevented || !e.clipboardData || performance.now() - clicked > 400) return;
    const a = document.activeElement, field = a && /^(INPUT|TEXTAREA)$/.test(a.tagName) ? a : null;
    let text = '';
    try { text = field && field.selectionStart !== field.selectionEnd ? field.value.slice(field.selectionStart, field.selectionEnd) : String(getSelection()); } catch { return; }
    if (text.length > 8000 || !/^\s*https?:\/\/\S+[?#/]\S*\s*$/i.test(text)) return;
    let to = '';
    try { to = ipcRenderer.sendSync('tab:clean-link', text); } catch { return; }
    if (to && to !== text) { e.preventDefault(); e.clipboardData.setData('text/plain', to); }
  });
}

// How fast videos and sounds here play (main/speed.js), and the keys for it: slower, faster, normal, much faster while a
// key is held, back and forward, a frame at a time, a mark to go back to or to repeat from, full screen. A page is asked
// nothing, and nothing's asked about it, before something in it has a video or a sound.
function setupSpeed() {
  const YT = /(^|\.)youtube(-nocookie)?\.com$/.test(location.hostname);
  const AGAIN = new Set(['faster', 'slower', 'back', 'forward', 'frameBack', 'frameForward']);   // (go on while the key's held)
  const known = new WeakMap();   // element -> what's known of it
  let refs = [], cfg = null, asked = false, listening = false, framed = false;
  let held = null, eaten = new Set(), touched = -1e9, pressed = false, turn = 0, waiting = 0, sendTimer = 0, liveTimer = 0, sayTimer = 0, said = '';
  const toHost = (ch, ...a) => { try { ipcRenderer.sendToHost(ch, ...a); } catch { /* host gone */ } };
  const page = (what, arg) => { try { return mediaHooks.run ? mediaHooks.run(what, arg) : null; } catch { return null; } };
  const same = (a, b) => Math.abs(a - b) < 0.001;
  const speed = (r) => Math.max(0.07, Math.min(16, Math.round(r * 100) / 100));
  const each = (fn) => { refs = refs.filter((r) => { const m = r.deref(); if (m) fn(m); return !!m; }); };

  const player = (m) => (YT ? m.closest('.html5-video-player') : null);
  const inAd = (m) => { const p = player(m); return !!p && (p.classList.contains('ad-showing') || p.classList.contains('ad-interrupting')); };
  const call = (m) => m.srcObject instanceof MediaStream;
  // (a silent picture that goes round and round isn't something you're watching)
  const gif = (m) => m.localName === 'video' && m.loop && m.muted && !m.controls && (m.autoplay || !(m.webkitAudioDecodedByteCount > 0));
  // Something live can't be played faster than it happens: only as far as it's behind.
  const live = (m) => m.duration > 1e8 || (YT && !!m.closest('#movie_player') && !!document.querySelector('#movie_player .ytp-time-display.ytp-live'));
  const behind = (m) => { try { return m.seekable.length ? m.seekable.end(m.seekable.length - 1) - m.currentTime : 0; } catch { return 0; } };

  function put(m, k, r) {
    k.mine = r;
    // (YouTube is told, so its own menu and captions go with it)
    if (YT && held !== m && m.closest('#movie_player')) page('speed', r);
    try {
      if (!same(m.playbackRate, r)) m.playbackRate = r;
      if (held !== m && !same(m.defaultPlaybackRate, r)) m.defaultPlaybackRate = r;
      if (m.preservesPitch !== !!cfg.keepPitch && (k.pitch || !cfg.keepPitch)) { m.preservesPitch = !!cfg.keepPitch; k.pitch = !cfg.keepPitch; }
    } catch { /* faster than it can play */ }
  }
  function fit(m) {
    const k = known.get(m);
    if (!cfg || !k || call(m) || inAd(m) || k.leave > Date.now() || (gif(m) && held !== m)) return;
    let r = cfg.on ? cfg.rate : null;
    if (held === m) r = speed((r || k.was || 1) * cfg.hold);
    if (r == null) {
      if (k.mine == null) return;
      const back = k.was || 1;
      put(m, k, back);
      k.mine = null; k.was = 0;
      return;
    }
    if (r > 1 && live(m)) {
      if (behind(m) < 10) r = 1;
      if (!liveTimer) liveTimer = setInterval(() => { let any = false; each((x) => { if (!x.paused && live(x)) { any = true; fit(x); } }); if (!any) { clearInterval(liveTimer); liveTimer = 0; } }, 2000);
    }
    put(m, k, r);
  }

  function meet(m) {
    let k = known.get(m);
    if (!k) { known.set(m, k = { mine: null, was: 0, pitch: false, fresh: 0, times: [], leave: 0, mark: null, loop: null, shield: false, fps: 0 }); refs.push(new WeakRef(m)); }
    return k;
  }
  function ask() {
    if (asked) return;
    asked = true;
    listen();
    ipcRenderer.invoke('tab:speed').then((c) => { if (c) take(c); }).catch(() => {});
  }
  function take(c) {
    // (what you've just changed here is on its way there: an older answer isn't news)
    if (waiting && c.n !== waiting) c.rate = cfg ? cfg.rate : c.rate; else waiting = 0;
    cfg = c;
    if (held && !cfg.on) letGo();
    each(fit);
    say();
  }
  function onMedia(e) {
    const m = e.target;
    if (!(m instanceof HTMLMediaElement)) return;
    const k = meet(m);
    ask();
    if (e.type === 'loadstart' || e.type === 'emptied') { k.fresh = Date.now(); k.mark = k.loop = null; k.fps = 0; k.shown = 0; }
    if (e.type === 'ratechange') changed(m, k); else fit(m);
    if (e.type === 'playing') measure(m, k);
    say();
  }
  // Its speed isn't what it was made: you chose another in the site's own menu (or with its keys), which is then yours; or
  // the site put its own back, and it's made yours again.
  function changed(m, k) {
    const r = m.playbackRate, now = Date.now();
    if ((k.mine != null && same(r, k.mine)) || !cfg || inAd(m) || call(m)) return;
    if (held !== m && (!cfg.on || cfg.rate == null)) { k.mine = null; k.was = 0; return; }
    // (with the button still down: a slider of the site's, or its own "hold to go faster". What's left once it's up is what counts)
    if (k.leave > now || (pressed && now - touched > 300 && held !== m)) { k.during = !!pressed; return; }
    if (held !== m && now - touched < 400 && now - k.fresh > 2000 && (YT || !same(r, 1)) && m === main().m) { change(m, speed(r), false); return; }
    k.times = k.times.filter((t) => now - t < 3000).concat(now);
    if (k.times.length > 12) { k.leave = now + 15000; return; }
    if (k.times.length > 3 && !k.shield) { k.shield = true; shield(m); }
    fit(m);
  }
  // A site that won't have it any other way than its own is told it got it: its page reads and sets a speed of its own.
  function shield(m) {
    const name = 'wb-s' + Math.random().toString(36).slice(2);
    try {
      contextBridge.executeInMainWorld({
        func: (name) => {
          addEventListener(name, (e) => {
            e.stopImmediatePropagation();
            const at = e.composedPath()[0], el = at instanceof HTMLMediaElement ? at : e.relatedTarget;
            if (!(el instanceof HTMLMediaElement)) return;
            for (const p of ['playbackRate', 'defaultPlaybackRate']) { let v = 1; Object.defineProperty(el, p, { configurable: true, enumerable: true, get: () => v, set: (x) => { x = Number(x); if (x >= 0) v = x; } }); }
          }, { capture: true, once: true });
        },
        args: [name],
      });
      if (m.isConnected) m.dispatchEvent(new CustomEvent(name, { composed: true })); else dispatchEvent(new MouseEvent(name, { relatedTarget: m }));
    } catch { /* it keeps its own */ }
  }

  // What the keys and the speed box are for: the video you're watching (the biggest one in sight, one that plays before one
  // that doesn't), or else what you hear. keys: whether it's one the keys are for.
  function seen(m) {
    const r = m.getBoundingClientRect(), w = Math.min(r.right, innerWidth) - Math.max(r.left, 0), h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
    return w > 0 && h > 0 ? w * h : 0;
  }
  function main() {
    let best = null, top = 0, keys = false;
    each((m) => {
      if (call(m) || !m.readyState || gif(m)) return;
      let score = 0, k = false;
      if (m.localName === 'video' && (m === document.pictureInPictureElement || (seen(m) >= 200 * 110 && known.get(m).out !== true))) {
        const a = m === document.pictureInPictureElement ? 1e9 : seen(m);
        k = !m.paused || m.played.length > 0 || a > innerWidth * innerHeight * 0.3;
        score = a + (m.paused ? 0 : 2e9) + (m.muted ? 0 : 1e9);
      } else if (!m.paused && !m.muted && m.volume > 0 && !(m.duration < 8)) score = 2;
      if (score > top) { best = m; top = score; keys = k; }
    });
    return { m: best, keys };
  }
  // (in a frame, whether you can see it is for the page around it to say)
  let watcher = null;
  function mind(m) {
    if (isTop || !m || known.get(m).minded) return;
    known.get(m).minded = true;
    watcher = watcher || new IntersectionObserver((list) => { for (const e of list) { const k = known.get(e.target); if (k) k.out = !(e.intersectionRatio > 0.2); } say(); }, { threshold: [0, 0.2, 0.6] });
    watcher.observe(m);
  }
  function say() {
    clearTimeout(sayTimer);
    const now = () => {
      const t = main();
      mind(t.m);
      const o = t.m ? { rate: held === t.m || inAd(t.m) ? (cfg && cfg.on && cfg.rate) || known.get(t.m).was || 1 : Math.round(t.m.playbackRate * 100) / 100, video: t.m.localName === 'video', keys: !!(t.keys && cfg && cfg.keys), sub: !isTop } : null;
      const s = JSON.stringify(o);
      if (s !== said) { said = s; toHost('wb-speed', o); }
    };
    sayTimer = setTimeout(now, 60);
  }

  // ------------------------------------------------------------ what the keys do
  function change(m, r, telling = true) {
    r = speed(r);
    if (!cfg) return;
    cfg.rate = r;
    waiting = ++turn;
    each(fit);
    if (telling) show(m, text(r));
    // (told at once, and then no more than ten times a second while a key's held)
    unsent = [r, waiting];
    if (!sendTimer) { send(); sendTimer = setTimeout(() => { sendTimer = 0; send(); }, 100); }
    setTimeout((n) => { if (waiting === n) waiting = 0; }, 2000, waiting);
    say();
  }
  let unsent = null;
  function send() { if (unsent) { const u = unsent; unsent = null; toHost('wb-speed-set', ...u); } }
  addEventListener('pagehide', () => { send(); if (said && said !== 'null') { said = ''; toHost('wb-speed', null); } });
  const text = (r) => String(Math.round(r * 100) / 100) + '×';
  const clock = (s) => { s = Math.max(0, s); const t = Math.floor(s), hr = Math.floor(t / 3600), two = (n) => String(n).padStart(2, '0'); return (hr ? hr + ':' + two(Math.floor(t / 60) % 60) : Math.floor(t / 60)) + ':' + two(t % 60); };
  const goTo = (m, to) => {
    to = Math.max(0, Number.isFinite(m.duration) ? Math.min(to, m.duration - 0.05) : to);
    if (/(^|\.)netflix\.com$/.test(location.hostname) && page('goTo', to)) return;
    m.currentTime = to;
  };
  // How many pictures a second a video has, from its first few as it plays (for going one at a time).
  function measure(m, k) {
    if (k.fps || !m.requestVideoFrameCallback || !cfg || !cfg.keys) return;
    const at = [];
    const next = (_n, d) => { at.push(d.mediaTime); if (at.length < 14 && !m.paused) { m.requestVideoFrameCallback(next); return; } const gaps = at.slice(1).map((t, i) => t - at[i]).filter((g) => g > 0.004).sort((a, b) => a - b); if (gaps.length > 5) k.fps = 1 / gaps[Math.floor(gaps.length / 3)]; };
    m.requestVideoFrameCallback(next);
  }
  let run = { by: 0, at: 0, m: null };
  function act(a, m, code) {
    const k = known.get(m), name = (x) => (cfg.names && cfg.names[x]) || '';
    const now = cfg.rate || (k.mine == null ? m.playbackRate : k.mine) || 1;
    switch (a) {
      case 'faster': change(m, now + cfg.step); break;
      case 'slower': change(m, now - cfg.step); break;
      case 'normal': change(m, 1); break;
      case 'hold':
        if (held) break;
        if (k.mine == null) k.was = m.playbackRate;
        held = m; k.code = code;
        fit(m);
        show(m, text(m.playbackRate), true);
        break;
      case 'back': case 'forward': {
        const by = a === 'back' ? -cfg.seek : cfg.seek, t = Date.now();
        run = { by: run.m === m && t - run.at < 900 && (run.by < 0) === (by < 0) ? run.by + by : by, at: t, m };
        goTo(m, m.currentTime + by);
        show(m, (run.by < 0 ? '−' : '+') + Math.abs(run.by) + ' s');
        break;
      }
      case 'frameBack': case 'frameForward':
        if (!m.paused) m.pause();
        goTo(m, m.currentTime + (a === 'frameBack' ? -1 : 1) / (k.fps || 30));
        show(m, a === 'frameBack' ? 'A frame back' : 'A frame on');
        break;
      case 'mark': k.mark = m.currentTime; show(m, 'Marked ' + clock(k.mark)); break;
      case 'toMark':
        if (k.mark == null) { show(m, name('mark') ? `${name('mark')} marks a spot first` : 'No spot marked'); break; }
        goTo(m, k.mark); show(m, 'Back to ' + clock(k.mark));
        break;
      case 'loop': {
        if (k.loop) { k.loop = null; show(m, 'Goes on'); break; }
        if (k.mark == null || Math.abs(m.currentTime - k.mark) < 0.2) { show(m, name('mark') ? `${name('mark')} marks where it starts` : 'No spot marked'); break; }
        k.loop = [Math.min(k.mark, m.currentTime), Math.max(k.mark, m.currentTime)];
        if (!k.loops) { k.loops = true; m.addEventListener('timeupdate', () => round(m, k)); }
        goTo(m, k.loop[0]);
        show(m, `Repeats ${clock(k.loop[0])} to ${clock(k.loop[1])}`);
        break;
      }
      case 'fullscreen': {
        const b = YT && document.querySelector('.ytp-fullscreen-button');
        if (b) b.click();
        else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else if (m.localName === 'video' && m.requestFullscreen) m.requestFullscreen().catch(() => {});
        break;
      }
      default:
    }
  }
  // (to the end of the part, on the dot: a video says where it is only a few times a second)
  function round(m, k) {
    if (!k.loop) return;
    const left = (k.loop[1] - m.currentTime) / (m.playbackRate || 1);
    clearTimeout(k.turn);
    if (left <= 0.02) goTo(m, k.loop[0]);
    else if (left < 0.4) k.turn = setTimeout(() => { if (k.loop && !m.paused && m.currentTime >= k.loop[1] - 0.1) goTo(m, k.loop[0]); }, left * 1000);
  }
  function letGo() {
    const m = held;
    if (!m) return;
    held = null;
    fit(m);
    show(m, text(m.playbackRate));
    say();
  }

  // ------------------------------------------------------------ the keys
  const editable = (el) => !!el && (el.isContentEditable || /^(TEXTAREA|SELECT)$/.test(el.tagName) || (el.tagName === 'INPUT' && !/^(button|checkbox|file|image|radio|range|reset|submit)$/i.test(el.type || 'text')) || /^(textbox|searchbox|combobox|spinbutton|application)$/.test((el.getAttribute && el.getAttribute('role')) || ''));
  const active = () => { let a = document.activeElement; while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement; return a; };
  function onKey(e) {
    if (!e.isTrusted || e.isComposing || !cfg || !cfg.keys) return;
    const a = cfg.keys[[e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Meta', e.code].filter(Boolean).join('+')];
    if (!a) return;
    const at = e.composedPath()[0], on = active();
    if (editable(at) || editable(on) || document.designMode === 'on' || document.pointerLockElement || (at && at.localName === 'canvas') || (on && on.localName === 'canvas')) return;
    const t = main();
    if (!t.keys && !framed) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    eaten.add(e.code);
    if (e.repeat && !AGAIN.has(a)) return;
    // (the video's in a frame of the page: it's told there)
    if (!t.keys) { toHost('wb-speed-key', a, e.code); return; }
    act(a, t.m, e.code);
  }
  function onKeyUp(e) {
    if (held && known.get(held).code === e.code) letGo();
    if (!eaten.delete(e.code)) return;
    if (framed && cfg && cfg.keys) toHost('wb-speed-key', 'up', e.code);
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  function listen() {
    if (listening) return;
    listening = true;
    const quiet = { capture: true, passive: true };
    const touch = (e) => { if (e.isTrusted) touched = Date.now(); };
    for (const type of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(type, touch, quiet);
    addEventListener('pointerdown', (e) => { if (e.isTrusted && e.button === 0) pressed = true; }, quiet);
    const up = (e) => {
      if (!e.isTrusted || !pressed) return;
      pressed = false;
      setTimeout(() => each((m) => {
        const k = known.get(m);
        if (!k.during || pressed) return;
        k.during = false;
        if (cfg && cfg.on && cfg.rate != null && k.mine != null && !same(m.playbackRate, k.mine) && !inAd(m) && m === main().m) change(m, m.playbackRate, false); else fit(m);
      }), 400);
    };
    for (const type of ['pointerup', 'pointercancel']) addEventListener(type, up, quiet);
    addEventListener('keydown', onKey, true);
    addEventListener('keypress', (e) => { if (eaten.has(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    addEventListener('keyup', onKeyUp, true);
    addEventListener('blur', () => { letGo(); eaten.clear(); });
    // (paused as you go on to another part of the site: a moment later it's gone, or it isn't)
    for (const type of ['pause', 'ended']) addEventListener(type, () => setTimeout(say, 600), quiet);
    let still = 0;
    addEventListener('scroll', () => { clearTimeout(still); still = setTimeout(say, 200); }, quiet);
  }

  // ------------------------------------------------------------ what it says, over the video
  let face = null, faceTimer = 0;
  function show(m, what, stay) {
    if (!cfg || !cfg.show) return;
    if (!face) {
      const host = document.createElement('div');
      host.popover = 'manual';
      const box = document.createElement('div'), sheet = new CSSStyleSheet();
      sheet.replaceSync(':host{all:initial;position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none;color-scheme:only light}div{padding:.28em .55em .32em;border-radius:.4em;background:rgb(13 13 20/.86);color:#fff;font:650 26px/1.15 "Segoe UI Variable Display","Segoe UI",system-ui,sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap}');
      const root = host.attachShadow({ mode: 'closed' });
      root.adoptedStyleSheets = [sheet];
      root.append(box);
      face = { host, box, fade: null };
    }
    const { host, box } = face, r = m.localName === 'video' && m.isConnected ? m.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth };
    if (face.fade) { face.fade.cancel(); face.fade = null; }
    clearTimeout(faceTimer);
    box.textContent = what;
    box.style.fontSize = r.width < 420 ? '17px' : '26px';
    const inset = r.width < 420 ? 10 : 24;
    host.style.left = Math.max(8, Math.max(0, r.left) + inset) + 'px';
    host.style.top = Math.max(8, Math.max(0, r.top) + inset) + 'px';
    try {
      // (put up again each time: over a video that has taken the whole screen since)
      if (host.isConnected && host.matches(':popover-open')) host.hidePopover();
      if (!host.isConnected) (document.body || document.documentElement).append(host);
      host.showPopover();
    } catch { return; }
    if (stay) return;
    const gone = () => { host.remove(); };
    if (!cfg.fade || matchMedia('(prefers-reduced-motion: reduce)').matches) { faceTimer = setTimeout(gone, 1000); return; }
    const f = face.fade = box.animate([{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: 1100, easing: 'ease-out', fill: 'forwards' });
    f.finished.then(() => { if (face.fade === f) { gone(); f.cancel(); face.fade = null; } }, () => {});
  }

  const heard = { capture: true, passive: true }, KINDS = ['loadstart', 'loadedmetadata', 'play', 'playing', 'emptied', 'ratechange', 'volumechange'];
  for (const type of KINDS) addEventListener(type, onMedia, heard);
  // (one that isn't in the page itself: see mediaHooks)
  addEventListener(mediaHooks.found, (e) => {
    e.stopImmediatePropagation();
    const at = e.composedPath()[0], m = at instanceof HTMLMediaElement ? at : e.relatedTarget;
    if (!(m instanceof HTMLMediaElement) || known.has(m)) return;
    for (const type of KINDS) m.addEventListener(type, onMedia, heard);
    onMedia({ target: m, type: 'play' });
  }, true);
  ipcRenderer.on('tab-speed', (_e, c) => { if (c) take(c); });
  ipcRenderer.on('tab-speed-do', (_e, a, code) => {
    if (a === 'up') { if (held && known.get(held).code === code) letGo(); return; }
    const t = main();
    if (t.m && cfg && cfg.on) act(a, t.m, code);
  });
  // (a video in a frame of this page: its keys work with the keyboard in the page around it too)
  if (isTop) ipcRenderer.on('tab-speed-frames', (_e, on) => { framed = !!on; if (framed) ask(); });
  // (back on it with Back: what's kept can have changed since)
  addEventListener('pageshow', (e) => { if (e.persisted && asked) { said = ''; asked = false; setTimeout(ask, 50); } });
}
if (isWeb) setupSpeed();

function setupKeys() {
  let cfg = null;           // { shortcuts: [{id, chord}], vim: {...}, keys: {action: seq}, pass: null|true|[keys] }
  const toHost = (ch, ...a) => { try { ipcRenderer.sendToHost(ch, ...a); } catch { /* host gone */ } };

  ipcRenderer.invoke('tab:config', location.href).then((c) => { cfg = c; buildKeymap(); }).catch(() => {});
  ipcRenderer.on('tab-config', (_e, c) => { cfg = c; buildKeymap(); if (vimOff()) exitHints(); });
  // ------------------------------------------------------------ shortcuts
  function chordOf(e) { return { ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey, meta: e.metaKey, code: e.code }; }
  function sameChord(a, b) { return a.code === b.code && a.ctrl === b.ctrl && a.alt === b.alt && a.shift === b.shift && a.meta === b.meta; }

  // Browser shortcuts run only if the page didn't handle the key itself (like Chrome).
  window.addEventListener('keydown', (e) => {
    if (!e.isTrusted || !cfg || e.isComposing) return;
    const hit = (cfg.shortcuts || []).find((s) => sameChord(s.chord, chordOf(e)));
    if (!hit) return;
    const at = Date.now();
    setTimeout(() => { if (!e.defaultPrevented) toHost('wb-command', hit.id, { key: e.key, at }); }, 0);
  }, false);

  // A Mac: the mouse's Back and Forward buttons, unless the page uses them (elsewhere the system tells the window: main/windows.js).
  if (process.platform === 'darwin') window.addEventListener('mouseup', (e) => {
    if (!e.isTrusted || (e.button !== 3 && e.button !== 4)) return;
    const at = Date.now();
    setTimeout(() => { if (!e.defaultPrevented) toHost('wb-command', e.button === 3 ? 'back' : 'forward', { at }); }, 0);
  }, false);

  // A page in a peek window (ui/js/peek.js): Esc closes it and Enter keeps it as a tab, unless the page uses the key, or
  // you're writing in it or on something Enter presses.
  let peek = false;
  ipcRenderer.on('tab-peek', (_e, on) => { peek = !!on; });
  window.addEventListener('keydown', (e) => {
    if (!peek || !e.isTrusted || e.isComposing || e.repeat || (e.key !== 'Escape' && e.key !== 'Enter') || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || hints) return;
    const a = deepActive();
    if (e.key === 'Enter' ? a && a !== document.body && a !== document.documentElement : isEditable(a)) return;
    setTimeout(() => { if (!e.defaultPrevented) toHost('wb-peek-key', e.key); }, 0);
  }, false);

  // ------------------------------------------------------------------ vim
  let keymap = new Map();    // "j" | "g g" | "Ctrl+v" -> action
  let prefixes = new Set();
  let buffer = [];
  let bufferTimer = null;
  let insertLocked = false;  // explicit insert mode ('i'), until Escape
  let passNext = false;
  let hints = null;

  function buildKeymap() {
    keymap = new Map();
    prefixes = new Set();
    if (!cfg || !cfg.keys) return;
    for (const [action, seq] of Object.entries(cfg.keys)) {
      const parts = parseSeq(seq);
      if (!parts.length) continue;
      keymap.set(parts.join(' '), action);
      for (let i = 1; i < parts.length; i++) prefixes.add(parts.slice(0, i).join(' '));
    }
  }

  // "gg" -> ["g","g"], "Ctrl+v" -> ["Ctrl+v"], "g$" -> ["g","$"]
  function parseSeq(seq) {
    if (!seq) return [];
    if (/^(Ctrl|Alt|Meta)\+/.test(seq)) return [seq];
    return [...seq];
  }

  function keyName(e) {
    if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(e.key)) return null;
    let k = e.key;
    if (k === ' ') k = 'Space';
    const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.metaKey && 'Meta'].filter(Boolean);
    return mods.length ? mods.join('+') + '+' + (k.length === 1 ? k.toLowerCase() : k) : k;
  }

  function vimOff() {
    return !cfg || !cfg.vim || !cfg.vim.enabled || cfg.pass === true;
  }

  function isEditable(el) {
    if (!el) return false;
    if (el.isContentEditable) return true;
    const tag = el.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') return !/^(button|checkbox|color|file|hidden|image|radio|range|reset|submit)$/i.test(el.type || 'text');
    return false;
  }

  function deepActive() {
    let a = document.activeElement;
    while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement;
    return a;
  }

  window.addEventListener('keydown', onVimKey, true);
  // Swallow keypress/keyup for keys Vim handled so pages don't react to half of a key.
  const swallowed = new Set();
  window.addEventListener('keypress', (e) => { if (swallowed.has(e.code)) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  window.addEventListener('keyup', (e) => { if (swallowed.delete(e.code)) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);

  function consume(e) {
    e.preventDefault();
    e.stopImmediatePropagation();
    swallowed.add(e.code);
  }

  function onVimKey(e) {
    if (!e.isTrusted || e.isComposing || vimOff()) return;
    if (hints) { onHintKey(e); return; }
    const k = keyName(e);
    if (!k) return;
    if (passNext) { passNext = false; hud(''); return; }
    if (insertLocked) {
      if (k === 'Escape') { insertLocked = false; hud(''); consume(e); }
      return;
    }
    if (isEditable(deepActive())) {
      if (k === 'Escape') { const a = deepActive(); if (a && a.blur) a.blur(); consume(e); }
      return;
    }
    // Per-site pass-through keys ("youtube.com f k j l").
    if (Array.isArray(cfg.pass) && cfg.pass.includes(k) && !buffer.length) return;
    // Modifier chords other than our own mappings belong to the page/browser.
    if ((e.ctrlKey || e.altKey || e.metaKey) && !keymap.has(k)) { buffer = []; return; }

    buffer.push(k);
    const seq = buffer.join(' ');
    clearTimeout(bufferTimer);
    if (keymap.has(seq) && !(prefixes.has(seq))) {
      const action = keymap.get(seq);
      buffer = [];
      consume(e);
      run(action, e);
      return;
    }
    if (prefixes.has(seq)) {
      consume(e);
      bufferTimer = setTimeout(() => {
        // A complete mapping that's also a prefix runs when no longer key follows.
        if (keymap.has(seq)) run(keymap.get(seq));
        buffer = [];
      }, 900);
      return;
    }
    buffer = [];
    // Unmapped key: if it started a sequence, retry it alone.
    if (seq.includes(' ')) { const single = k; if (keymap.has(single)) { consume(e); run(keymap.get(single), e); } }
  }

  // ---------------------------------------------------------------- actions
  function step() { return (cfg && cfg.vim && cfg.vim.scrollStep) || 70; }
  function smooth() { return cfg && cfg.vim && cfg.vim.smoothScroll ? 'smooth' : 'instant'; }

  function isScrollable(el, axis) {
    if (!el || el === document.body || el === document.documentElement) return false;
    const s = getComputedStyle(el);
    const ov = axis === 'x' ? s.overflowX : s.overflowY;
    if (!/(auto|scroll|overlay)/.test(ov)) return false;
    return axis === 'x' ? el.scrollWidth > el.clientWidth + 2 : el.scrollHeight > el.clientHeight + 2;
  }

  // The element to scroll: the focused element's scroll container, else the biggest scroll area on
  // screen (web apps often scroll an inner panel), else the page.
  function scroller(axis = 'y') {
    for (let el = deepActive(); el; el = el.parentElement) if (isScrollable(el, axis)) return el;
    const root = document.scrollingElement || document.documentElement;
    const pageScrolls = axis === 'x' ? root.scrollWidth > innerWidth + 2 : root.scrollHeight > innerHeight + 2;
    if (pageScrolls) return root;
    let best = null, bestArea = 0;
    const center = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    for (let el = center; el; el = el.parentElement) if (isScrollable(el, axis)) return el;
    for (const el of document.querySelectorAll('div, main, section, article, ul')) {
      if (!isScrollable(el, axis)) continue;
      const r = el.getBoundingClientRect();
      const area = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
      if (area > bestArea) { bestArea = area; best = el; }
    }
    return best || root;
  }

  function scrollBy(dx, dy) { const el = scroller(dx ? 'x' : 'y'); el.scrollBy({ left: dx, top: dy, behavior: smooth() }); }
  function viewH(el) { return el === document.scrollingElement || el === document.documentElement ? innerHeight : el.clientHeight; }

  function run(action) {
    switch (action) {
      case 'scrollDown': return scrollBy(0, step());
      case 'scrollUp': return scrollBy(0, -step());
      case 'scrollLeft': return scrollBy(-step(), 0);
      case 'scrollRight': return scrollBy(step(), 0);
      case 'halfPageDown': { const el = scroller(); return el.scrollBy({ top: viewH(el) / 2, behavior: smooth() }); }
      case 'halfPageUp': { const el = scroller(); return el.scrollBy({ top: -viewH(el) / 2, behavior: smooth() }); }
      case 'pageDown': { const el = scroller(); return el.scrollBy({ top: viewH(el) * 0.9, behavior: smooth() }); }
      case 'pageUp': { const el = scroller(); return el.scrollBy({ top: -viewH(el) * 0.9, behavior: smooth() }); }
      case 'top': { const el = scroller(); return el.scrollTo({ top: 0, behavior: smooth() }); }
      case 'bottom': { const el = scroller(); return el.scrollTo({ top: el.scrollHeight, behavior: smooth() }); }
      case 'hints': return startHints('click');
      case 'hintsNewTab': return startHints('newtab');
      case 'hintsCopy': return startHints('copy');
      case 'hintsSplit': return startHints('split');
      case 'insertMode': insertLocked = true; return hud('Insert mode  ·  Esc to leave', true);
      case 'passNext': passNext = true; return hud('Next key goes to the page', true);
      case 'copyUrl': toHost('wb-copy', location.href); return hud('Copied the page address');
      case 'focusInput': return focusFirstInput();
      case 'upUrl': return goUp(false);
      case 'rootUrl': return goUp(true);
      case 'help': return toHost('wb-command', 'vimHelp');
      default: return toHost('wb-command', 'vim:' + action);
    }
  }

  function goUp(root) {
    const u = new URL(location.href);
    if (root) { u.pathname = '/'; u.search = ''; u.hash = ''; }
    else {
      u.hash = ''; u.search = '';
      const parts = u.pathname.replace(/\/+$/, '').split('/');
      parts.pop();
      u.pathname = parts.join('/') + '/';
    }
    if (u.href !== location.href) location.href = u.href;
  }

  function focusFirstInput() {
    const inputs = [...document.querySelectorAll('input, textarea, [contenteditable=""], [contenteditable="true"]')].filter((el) => isEditable(el) && visibleRect(el));
    if (!inputs.length) return hud('No text field on this page');
    inputs[0].focus();
    if (inputs[0].select) try { inputs[0].select(); } catch { /* not selectable */ }
  }

  // ------------------------------------------------------------------ HUD
  let hudHost = null, hudEl = null, hudTimer = null;
  function ensureOverlayRoot() {
    if (hudHost && hudHost.isConnected) return hudHost.__root;
    hudHost = document.createElement('bifrost-ui');
    hudHost.style.cssText = 'all: initial; position: fixed; inset: 0; pointer-events: none; z-index: 2147483647;';
    const root = hudHost.attachShadow({ mode: 'closed' });
    hudHost.__root = root;
    const style = document.createElement('style');
    style.textContent = `
      .hud { position: fixed; right: 14px; bottom: 14px; font: 600 12px/1.3 system-ui, "Segoe UI", sans-serif; color: #cdd6f4;
        background: rgba(17,17,27,.92); border: 1px solid #45475a; padding: 6px 10px; border-radius: 8px; box-shadow: 0 6px 20px rgba(0,0,0,.35);
        opacity: 0; transform: translateY(4px); transition: opacity .12s, transform .12s; }
      .hud.on { opacity: 1; transform: none; }
      .hint { position: fixed; font: 700 11px/1 ui-monospace, "Cascadia Code", Consolas, monospace; color: #11111b; background: #f9e2af;
        border: 1px solid #df8e1d; border-radius: 4px; padding: 2px 4px; box-shadow: 0 2px 6px rgba(0,0,0,.35); text-transform: uppercase; letter-spacing: .5px; }
      .hint b { color: #a5adcb; font-weight: 700; }
      .hint.dim { opacity: .25; }`;
    root.appendChild(style);
    (document.documentElement || document).appendChild(hudHost);
    return root;
  }

  function hud(text, sticky) {
    if (!text) { if (hudEl) hudEl.classList.remove('on'); return; }
    const root = ensureOverlayRoot();
    if (!hudEl || !hudEl.isConnected) { hudEl = document.createElement('div'); hudEl.className = 'hud'; root.appendChild(hudEl); }
    hudEl.textContent = text;
    requestAnimationFrame(() => hudEl.classList.add('on'));
    clearTimeout(hudTimer);
    if (!sticky) hudTimer = setTimeout(() => hudEl && hudEl.classList.remove('on'), 1600);
  }

  // ---------------------------------------------------------------- hints
  const CLICKABLE = 'a[href], button, input:not([type=hidden]), select, textarea, summary, label[for], [onclick], [contenteditable=""], [contenteditable="true"], ' +
    '[role=button], [role=link], [role=checkbox], [role=radio], [role=tab], [role=menuitem], [role=menuitemcheckbox], [role=option], [role=switch], [role=treeitem], [tabindex]:not([tabindex="-1"]), video, audio, details';

  function visibleRect(el) {
    const rects = el.getClientRects();
    for (const r of rects) {
      if (r.width < 3 || r.height < 3) continue;
      if (r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) continue;
      const s = getComputedStyle(el);
      if (s.visibility === 'hidden' || s.opacity === '0' || s.pointerEvents === 'none') return null;
      return r;
    }
    return null;
  }

  function collectTargets(mode) {
    const out = [];
    const seen = new Set();
    const roots = [document];
    for (let i = 0; i < roots.length; i++) {
      const root = roots[i];
      for (const el of root.querySelectorAll('*')) if (el.shadowRoot) roots.push(el.shadowRoot);
      for (const el of root.querySelectorAll(CLICKABLE)) {
        if (seen.has(el)) continue;
        if ((mode === 'newtab' || mode === 'copy' || mode === 'split') && !(el.tagName === 'A' && el.href)) continue;
        if (el.disabled) continue;
        const r = visibleRect(el);
        if (!r) continue;
        // Skip elements covered by something else (menus, modals).
        const cx = Math.min(innerWidth - 1, Math.max(0, r.left + Math.min(r.width / 2, 12))), cy = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
        const top = root.elementFromPoint ? root.elementFromPoint(cx, cy) : document.elementFromPoint(cx, cy);
        if (top && top !== el && !el.contains(top) && !top.contains(el)) {
          const alt = document.elementFromPoint(Math.min(innerWidth - 1, r.left + 2), Math.min(innerHeight - 1, r.top + 2));
          if (alt && alt !== el && !el.contains(alt)) continue;
        }
        seen.add(el);
        out.push({ el, r });
      }
    }
    // Drop elements nested inside another target at the same spot (an <a> wrapping a <button>).
    return out.filter((t) => !out.some((o) => o !== t && o.el.contains(t.el) && Math.abs(o.r.left - t.r.left) < 2 && Math.abs(o.r.top - t.r.top) < 2));
  }

  // Shortest unique labels over the hint alphabet (like Vimium).
  function labels(n, chars) {
    chars = (chars || 'asdfghjkl').split('');
    if (n <= 0) return [];
    let out = [''];
    let offset = 0;
    while (out.length - offset < n || out.length === 1) {
      const s = out[offset++];
      for (const c of chars) out.push(s + c);
    }
    return out.slice(offset, offset + n).map((s) => s.split('').reverse().join('')).sort();
  }

  function startHints(mode) {
    const targets = collectTargets(mode);
    if (!targets.length) return hud('No links on screen');
    const root = ensureOverlayRoot();
    const layer = document.createElement('div');
    root.appendChild(layer);
    const names = labels(targets.length, cfg.vim.hintChars);
    hints = { mode, typed: '', items: targets.map((t, i) => {
      const tag = document.createElement('div');
      tag.className = 'hint';
      tag.textContent = names[i];
      tag.style.left = Math.max(0, t.r.left - 4) + 'px';
      tag.style.top = Math.max(0, t.r.top - 4) + 'px';
      layer.appendChild(tag);
      return { el: t.el, label: names[i], tag };
    }), layer };
    hud(mode === 'newtab' ? 'Open link in a new tab' : mode === 'copy' ? 'Copy link address' : mode === 'split' ? 'Open link in split view' : 'Follow link', true);
  }

  function exitHints() {
    if (!hints) return;
    hints.layer.remove();
    hints = null;
    hud('');
  }

  function onHintKey(e) {
    consume(e);
    if (e.key === 'Escape') return exitHints();
    if (e.key === 'Backspace') hints.typed = hints.typed.slice(0, -1);
    else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) hints.typed += e.key.toLowerCase();
    else return;
    const matches = hints.items.filter((h) => h.label.startsWith(hints.typed));
    for (const h of hints.items) {
      const on = h.label.startsWith(hints.typed);
      h.tag.classList.toggle('dim', !on);
      h.tag.innerHTML = '';
      const b = document.createElement('b');
      b.textContent = on ? h.label.slice(0, hints.typed.length) : '';
      h.tag.append(b, on ? h.label.slice(hints.typed.length) : h.label);
    }
    if (!matches.length) return exitHints();
    if (matches.length === 1 && matches[0].label === hints.typed) {
      const { el } = matches[0];
      const mode = hints.mode;
      exitHints();
      activate(el, mode);
    }
  }

  function activate(el, mode) {
    const href = el.tagName === 'A' ? el.href : '';
    if (mode === 'newtab' && href) return toHost('wb-open', { url: href, background: true });
    if (mode === 'split' && href) return toHost('wb-open', { url: href, split: true });
    if (mode === 'copy' && href) { toHost('wb-copy', href); return hud('Copied the link address'); }
    if (isEditable(el)) { el.focus(); return; }
    if (el.tagName === 'SELECT') { el.focus(); try { el.showPicker(); } catch { /* not supported */ } return; }
    if (el.tagName === 'VIDEO' || el.tagName === 'AUDIO') { el.paused ? el.play() : el.pause(); return; }
    el.focus({ preventScroll: true });
    for (const type of ['pointerover', 'mouseover', 'pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
      el.dispatchEvent(new (type.startsWith('pointer') ? PointerEvent : MouseEvent)(type, { bubbles: true, cancelable: true, composed: true, view: window }));
    }
    el.click();
  }

  window.addEventListener('scroll', () => { if (hints) exitHints(); }, true);
  window.addEventListener('resize', () => { if (hints) exitHints(); });
  window.addEventListener('blur', () => { buffer = []; });
}

// The page's colors at its edges (left, right, top), for "Match the page" (Look & feel → Sidebar and
// toolbar): the window around the page takes the color next to it, so the two blend. What's drawn there:
// the first element under that point with an opaque background, else the page's own background, else the
// page's default (white, or dark for a page that asks for dark). Measured as the page loads and whenever
// it might change (its theme switching, resizing, scrolling to something else); the window hears of the
// colors when they change ("wb-page-color", a quick first guess) and of every such moment
// ("wb-page-moved": it then looks at the page's real pixels, ui/js/ambient.js). Only while the window wants
// them (start.look, 'tab-look'): otherwise nothing of this runs, in any page.
if (isTop && /^(https?|file):$/.test(location.protocol)) {
  let looking = !start || start.look !== false;
  const parse = (c) => {
    const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)/i.exec(c || '');
    if (!m) return null;
    const a = m[4] == null ? 1 : m[5] ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    return { r: Math.round(+m[1]), g: Math.round(+m[2]), b: Math.round(+m[3]), a };
  };
  const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
  // (a background that's a picture or a gradient has no color its styles could say: none's guessed, and the
  // window waits for its pixels)
  const pictured = (el) => { const bg = el ? getComputedStyle(el).backgroundImage : 'none'; return !!bg && bg !== 'none'; };
  const canvas = () => {
    for (const el of [document.documentElement, document.body]) {
      const c = el && parse(getComputedStyle(el).backgroundColor);
      if (c && c.a >= 0.5) return c;
      if (pictured(el)) return null;
    }
    const scheme = document.documentElement ? getComputedStyle(document.documentElement).colorScheme || '' : '';
    const dark = /dark/.test(scheme) && (!/light/.test(scheme) || matchMedia('(prefers-color-scheme: dark)').matches);
    return dark ? { r: 18, g: 18, b: 18, a: 1 } : { r: 255, g: 255, b: 255, a: 1 };
  };
  const at = (x, y) => {
    let el = document.elementFromPoint(x, y);
    for (; el && el.nodeType === 1 && el !== document.documentElement && el !== document.body; el = el.parentElement) {
      const c = parse(getComputedStyle(el).backgroundColor);
      if (c && c.a >= 0.85) return c;
      if (pictured(el)) return null;
    }
    return canvas();
  };
  // The color most of a few points along an edge share (none, where one of them is a picture).
  const edge = (points) => {
    const n = new Map();
    for (const [x, y] of points) { const c = at(x, y); if (!c) return ''; const k = hex(c); n.set(k, (n.get(k) || 0) + 1); }
    return [...n].sort((a, b) => b[1] - a[1])[0][0];
  };
  let last = '', timer = 0;
  const measure = () => {
    timer = 0;
    if (!looking || !document.documentElement) return;
    const w = window.innerWidth, h = window.innerHeight;
    if (!w || !h) return;
    const sb = Math.max(0, w - document.documentElement.clientWidth);   // the page's scrollbar, on the right
    const colors = {
      left: edge([[1, h * 0.3], [1, h * 0.5], [1, h * 0.75]]),
      right: edge([[w - sb - 2, h * 0.3], [w - sb - 2, h * 0.5], [w - sb - 2, h * 0.75]]),
      top: edge([[w * 0.25, 1], [w * 0.5, 1], [w * 0.75, 1]]),
    };
    try { ipcRenderer.sendToHost('wb-page-moved'); } catch { /* host gone */ }
    const key = JSON.stringify(colors);
    if (key === last) return;
    last = key;
    try { ipcRenderer.sendToHost('wb-page-color', colors); } catch { /* host gone */ }
  };
  const soon = (ms = 150) => { if (!looking) return; clearTimeout(timer); timer = setTimeout(measure, ms); };
  ipcRenderer.on('tab-look', (_e, on) => { looking = !!on; if (looking) { last = ''; soon(0); } });
  document.addEventListener('DOMContentLoaded', () => {
    soon(0);
    // A theme switch (a class or attribute on <html> or <body>) changes it at once.
    const mo = new MutationObserver(() => soon(120));
    mo.observe(document.documentElement, { attributes: true });
    if (document.body) mo.observe(document.body, { attributes: true });
  });
  window.addEventListener('load', () => { soon(0); setTimeout(() => soon(0), 800); setTimeout(() => soon(0), 2500); });
  window.addEventListener('resize', () => soon(250));
  window.addEventListener('scroll', () => soon(400), { passive: true, capture: true });
  window.addEventListener('pageshow', () => soon(0));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') soon(50); });
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => soon(150)); } catch { /* old */ }
}

// ------------------------------------------------------------ the pointer over a page in full screen
// A video's player hides the pointer when its controls go (cursor: none; YouTube's, a few seconds after it goes
// into full screen with the mouse still). On Windows the pointer stayed on screen till the mouse moved. Chromium
// shows the pointer of the page it last saw the mouse over and only looks again when the mouse moves, and a window
// going into full screen can leave that the window's own page (Bifrost's) with this page told the mouse has
// left, so this page doesn't even say it wants no pointer; or the change can come while the window is still
// changing, and go nowhere. So while a page is in full screen it says, whenever that changes, whether it wants no
// pointer where the pointer is: the window hides it over the tab too ('wb-pointer-hidden': ui/js/views.js). And
// the first time in a few seconds after going into full screen, the page's pointer is told again: for a moment a
// see-through picture (invisible too), then the page's own, two changes, which do get through. Nothing shows,
// either way. (Linux's never lost it: the window isn't moved there.) In a frame too: a video from another site,
// played in full screen from where it's shown, says it from its own frame.
if (isWeb) {
  const BLANK = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNgYGBgAAAABQABeqhXUAAAAABJRU5ErkJggg==';
  let px = -1, py = -1, sheet = null, until = 0, timer = 0, told = false, telling = false, said = false;
  addEventListener('mousemove', (e) => { if (e.isTrusted) { px = e.clientX; py = e.clientY; } }, { capture: true, passive: true });
  // (where the pointer is, as far as the page knows; the middle of the screen when it hasn't moved over it)
  const wants = () => {
    const x = px >= 0 ? Math.min(px, innerWidth - 1) : innerWidth / 2, y = py >= 0 ? Math.min(py, innerHeight - 1) : innerHeight / 2;
    let el = document.elementFromPoint(x, y);
    while (el && el.shadowRoot) { const inner = el.shadowRoot.elementFromPoint(x, y); if (!inner || inner === el) break; el = inner; }
    return el ? getComputedStyle(el).cursor : '';
  };
  const say = (hidden) => {
    if (hidden === said) return;
    said = hidden;
    try { ipcRenderer.sendToHost('wb-pointer-hidden', hidden); } catch { /* host gone */ }
  };
  // (this page's own full screen, not a frame's in it: that frame's page says)
  const ours = () => { const f = document.fullscreenElement; return !!f && f.localName !== 'iframe' && f.localName !== 'frame'; };
  const tellAgain = async () => {
    if (!sheet) { sheet = new CSSStyleSheet(); sheet.replaceSync(`*,*::before,*::after{cursor:url("${BLANK}") 0 0,none!important}`); }
    telling = true;
    try {
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      // (time for a frame and for Chromium's own update of the pointer, 50 ms after a change)
      await new Promise((r) => setTimeout(r, 150));
    } finally {
      try { document.adoptedStyleSheets = document.adoptedStyleSheets.filter((x) => x !== sheet); } catch { /* page gone */ }
      telling = false;
    }
  };
  const watch = () => {
    timer = 0;
    if (!ours()) { say(false); return; }
    if (!telling) {
      let hidden = false;
      try { hidden = wants() === 'none'; } catch { /* not laid out */ }
      say(hidden);
      // (once: later on, the window's settled, and what the page says gets through)
      if (hidden && !told && Date.now() < until) { told = true; tellAgain().catch(() => {}); }
    }
    timer = setTimeout(watch, 250);
  };
  document.addEventListener('fullscreenchange', () => {
    clearTimeout(timer); timer = 0;
    if (!ours()) { say(false); return; }
    // (the picture in the page's memory before it's needed, so the first change is the picture, not its stand-in)
    try { new Image().src = BLANK; } catch { /* fine */ }
    until = Date.now() + 5000; told = false;
    timer = setTimeout(watch, 400);
  });
}

// ------------------------------------------------------------ YouTube Shorts
// Space plays and pauses the Short on screen, as it does a video on YouTube's other pages. Shorts only hear it
// while their player has the keyboard (K works from anywhere): otherwise Space lands on the page, which can't
// scroll, and nothing happens. Not while you're typing, or with a button (or the like) chosen: Space is theirs.
function setupShortsSpace() {
  const THEIRS = 'input, textarea, select, button, summary, a[href], [role="button"], [role="checkbox"], [role="switch"], ' +
    '[role="radio"], [role="tab"], [role="menuitem"], [role="option"], [role="slider"], [role="textbox"], [role="combobox"]';
  const focused = () => { let a = document.activeElement; while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement; return a; };
  const onScreen = (v) => { const r = v.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight; };
  // The Short on screen: the active reel's video, else the Shorts player's (one player goes from reel to reel).
  const shortVideo = () => {
    for (const sel of ['ytd-reel-video-renderer[is-active] video', '[is-active] video', '#shorts-player video']) {
      for (const v of document.querySelectorAll(sel)) if (v.closest('ytd-shorts') && onScreen(v)) return v;
    }
    return null;
  };
  let ours = false;
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || !e.isTrusted || e.isComposing || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    if (!location.pathname.startsWith('/shorts/')) return;
    const a = focused();
    if (a && (a.isContentEditable || (a !== document.body && a.closest && a.closest(THEIRS)))) return;
    const v = shortVideo();
    if (!v) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    ours = true;
    if (e.repeat) return;
    try {
      if (v.paused) { const p = v.play(); if (p && p.catch) p.catch(() => {}); } else v.pause();
    } catch { /* left as it was */ }
  }, true);
  // (and its coming up, which YouTube could take for Space too)
  window.addEventListener('keyup', (e) => { if (e.code === 'Space' && ours) { ours = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
}
