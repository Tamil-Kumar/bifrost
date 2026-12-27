'use strict';
// Bifrost — ad blocker element hiding and page scripts ("scriptlets"), in every frame of every page.
//
// Ghostery's own Electron preload asks for these over an async IPC round-trip, which lands after the page's
// scripts have started: too late for the scriptlets that defuse ads, and only in the top frame. Here a page
// waits for its own as it starts (with the rest of what it starts with, in one question to the main process),
// applies the styles and runs the scriptlets before any of the page's own scripts; frames inside it ask
// without waiting; and each then watches the DOM for new classes and ids as Ghostery's preload does.
//
// The DOM watcher below (between the two lines of dashes) is Ghostery's adblocker-content package, copied
// from src/vendor/adblocker/preload.js — Copyright (c) 2017-present Ghostery GmbH, MPL-2.0.
const { ipcRenderer, webFrame, contextBridge } = require('electron');

// ---------------------------------------------------------------------------------------------------------
// ../wb-cache/vendor-src/adblocker/packages/adblocker-content/src/index.ts
/*!
 * Copyright (c) 2017-present Ghostery GmbH. All rights reserved.
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
var SCRIPT_ID = "ghostery-adblocker-script";
var IGNORED_TAGS = /* @__PURE__ */ new Set(["br", "head", "link", "meta", "script", "style", "s"]);
function debounce(fn, {
  waitFor,
  maxWait
}) {
  let delayedTimer;
  let maxWaitTimer;
  const clear = () => {
    clearTimeout(delayedTimer);
    clearTimeout(maxWaitTimer);
    delayedTimer = void 0;
    maxWaitTimer = void 0;
  };
  const run = () => {
    clear();
    fn();
  };
  return [
    () => {
      if (maxWait > 0 && maxWaitTimer === void 0) {
        maxWaitTimer = setTimeout(run, maxWait);
      }
      clearTimeout(delayedTimer);
      delayedTimer = setTimeout(run, waitFor);
    },
    clear
  ];
}
function isElement(node) {
  return node.nodeType === 1;
}
function getElementsFromMutations(mutations) {
  const elements = [];
  for (const mutation of mutations) {
    if (mutation.type === "attributes") {
      if (isElement(mutation.target)) {
        elements.push(mutation.target);
      }
    } else if (mutation.type === "childList") {
      for (const addedNode of mutation.addedNodes) {
        if (isElement(addedNode) && addedNode.id !== SCRIPT_ID) {
          elements.push(addedNode);
        }
      }
    }
  }
  return elements;
}
function extractFeaturesFromDOM(roots = [document.documentElement]) {
  const ignoredTags = /* @__PURE__ */ new Set(["br", "head", "link", "meta", "script", "style", "s"]);
  const classes = /* @__PURE__ */ new Set();
  const hrefs = /* @__PURE__ */ new Set();
  const ids = /* @__PURE__ */ new Set();
  const seenElements = /* @__PURE__ */ new Set();
  for (const root of roots) {
    for (const element of [
      root,
      ...root.querySelectorAll(
        "[id]:not(html):not(body),[class]:not(html):not(body),[href]:not(html):not(body)"
      )
    ]) {
      if (seenElements.has(element)) {
        continue;
      }
      seenElements.add(element);
      if (ignoredTags.has(element.nodeName.toLowerCase())) {
        continue;
      }
      const id = element.getAttribute("id");
      if (typeof id === "string") {
        ids.add(id);
      }
      const classList = element.classList;
      for (const classEntry of classList) {
        classes.add(classEntry);
      }
      const href = element.getAttribute("href");
      if (typeof href === "string") {
        hrefs.add(href);
      }
    }
  }
  return {
    classes: Array.from(classes),
    hrefs: Array.from(hrefs),
    ids: Array.from(ids)
  };
}
var DOMMonitor = class {
  constructor(cb) {
    this.cb = cb;
    this.knownIds = /* @__PURE__ */ new Set();
    this.knownHrefs = /* @__PURE__ */ new Set();
    this.knownClasses = /* @__PURE__ */ new Set();
    this.observer = null;
  }
  queryAll(window2) {
    this.cb({ type: "elements", elements: [window2.document.documentElement] });
    this.handleUpdatedNodes([window2.document.documentElement]);
  }
  start(window2) {
    if (this.observer === null && window2.MutationObserver !== void 0) {
      const nodes = /* @__PURE__ */ new Set();
      const handleUpdatedNodesCallback = () => {
        this.handleUpdatedNodes(Array.from(nodes));
        nodes.clear();
      };
      const [debouncedHandleUpdatedNodes, cancelHandleUpdatedNodes] = debounce(
        handleUpdatedNodesCallback,
        {
          waitFor: 25,
          maxWait: 1e3
        }
      );
      this.observer = new window2.MutationObserver((mutations) => {
        getElementsFromMutations(mutations).forEach(nodes.add, nodes);
        if (nodes.size > 512) {
          cancelHandleUpdatedNodes();
          handleUpdatedNodesCallback();
        } else {
          debouncedHandleUpdatedNodes();
        }
      });
      this.observer.observe(window2.document.documentElement, {
        // Monitor some attributes
        attributes: true,
        attributeFilter: ["class", "id", "href"],
        childList: true,
        subtree: true
      });
    }
  }
  stop() {
    if (this.observer !== null) {
      this.observer.disconnect();
      this.observer = null;
    }
  }
  handleNewFeatures({
    hrefs,
    ids,
    classes
  }) {
    const newIds = [];
    const newClasses = [];
    const newHrefs = [];
    for (const id of ids) {
      if (this.knownIds.has(id) === false) {
        newIds.push(id);
        this.knownIds.add(id);
      }
    }
    for (const cls of classes) {
      if (this.knownClasses.has(cls) === false) {
        newClasses.push(cls);
        this.knownClasses.add(cls);
      }
    }
    for (const href of hrefs) {
      if (this.knownHrefs.has(href) === false) {
        newHrefs.push(href);
        this.knownHrefs.add(href);
      }
    }
    if (newIds.length !== 0 || newClasses.length !== 0 || newHrefs.length !== 0) {
      this.cb({
        type: "features",
        classes: newClasses,
        hrefs: newHrefs,
        ids: newIds
      });
      return true;
    }
    return false;
  }
  handleUpdatedNodes(elements) {
    if (elements.length !== 0) {
      this.cb({
        type: "elements",
        elements: elements.filter((e) => IGNORED_TAGS.has(e.nodeName.toLowerCase()) === false)
      });
      return this.handleNewFeatures(extractFeaturesFromDOM(elements));
    }
    return false;
  }
};

// ---------------------------------------------------------------------------------------------------------

function apply(first, href, isTop) {
  if (first.styles) { try { webFrame.insertCSS(first.styles, { cssOrigin: 'user' }); } catch { /* frame gone */ } }
  for (const script of first.scripts || []) {
    // Runs in the page's own world, now, before its scripts (and regardless of its Content Security Policy).
    try { webFrame.executeJavaScript(script).catch(() => {}); } catch { /* ignore */ }
  }
  // YouTube, or a YouTube player embedded in another page.
  if (first.youtube) youtubeAds(first.youtube);
  if (!first.watch) return;
  let monitor = null;
  const startWatching = () => {
    monitor = new DOMMonitor((update) => {
      if (update.type !== 'features') return;
      ipcRenderer.invoke('bifrost-adblock:features', href, { classes: update.classes, ids: update.ids, hrefs: update.hrefs })
        .then((styles) => { if (styles) webFrame.insertCSS(styles, { cssOrigin: 'user' }); })
        .catch(() => {});
    });
    monitor.queryAll(window);
    monitor.start(window);
  };
  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', startWatching, { once: true, passive: true });
  else startWatching();
  window.addEventListener('pagehide', () => { if (monitor) { monitor.stop(); monitor = null; } }, { once: true, passive: true });
}

// ---------------------------------------------------------------------------------------------------------
// YouTube. Its video ads are taken out of what it sends before the page sees it (main/youtube-ads.js), and
// what would tell it you block them is quieted here (quietDetection, below). One that gets through anyway (in a
// player embedded in another site, or a tab with DevTools open) is dealt with as it comes, and you don't see or
// hear it:
//  · A video ad is covered, picture and buttons, from the moment the player switches to it (a style, so
//    before any script here runs), muted and sped up, and skipped: "Skip" is pressed as soon as it's there,
//    an ad that's a stream of its own is run to its end, and one stitched into the video's own stream
//    ("SSAP") is passed with the player's own seek, the way uBlock Origin's YouTube fix does it. When it
//    can't tell which kind it is, the position is left alone (running the video's own stream to its end would
//    skip the video). Your sound and speed come back with the video.
//  · The ads in YouTube's pages are hidden: the home feed, search, next to the video, the masthead.
//  · Shorts: the reels marked as ads are taken out of the reels YouTube fetches (main/youtube-edit.js); an ad
//    reel that's in the page anyway is hidden and passed, and an ad's own video is muted and paused.

// The player while it shows an ad: a black cover over all of it. (Not when the player has said "ad" for so long
// that it's surely stuck saying it: data-bifrost-ad-stuck, below.)
const YT_COVER = `
:is(.html5-video-player.ad-showing, .html5-video-player.ad-interrupting):not([data-bifrost-ad-stuck])::after {
  content: "Skipping an ad\\2026" !important; position: absolute !important; inset: 0 !important;
  z-index: 2147483647 !important; display: flex !important; align-items: center !important;
  justify-content: center !important; background: #000 !important; color: rgba(255, 255, 255, 0.6) !important;
  font: 500 14px/1.4 Roboto, Arial, sans-serif !important; pointer-events: auto !important; cursor: default !important;
}
:is(.html5-video-player.ad-showing, .html5-video-player.ad-interrupting):not([data-bifrost-ad-stuck]) video { opacity: 0 !important; }
.ytp-ad-overlay-slot, .ytp-ad-overlay-container, .ytp-ad-image-overlay, .ytp-ad-text-overlay,
.ytp-ad-message-container, .ytp-ad-progress-list { visibility: hidden !important; }
`;

// The ads in YouTube's pages (with element hiding on): which ones comes with the rules (shared/youtube-rules.json
// "page.hide", through main/adblock.js), a rule each, so one this Chromium can't read costs only itself.
// #player-ads, the box next to the video its companion ads go in, is shrunk out of sight rather than taken out:
// uBlock Origin's lists leave it alone on YouTube, as they do the player's own ad box (the cover above is over
// that one).
const selectorOk = (s) => typeof s === 'string' && s.length > 0 && s.length <= 300 && !/[{};@<\\\n\r]|\/\*/.test(s);
const ytPageAds = (list) => (Array.isArray(list) ? list : []).filter(selectorOk).map((s) => s + ' { display: none !important; }').join('\n') + `
#player-ads { visibility: hidden !important; width: 1px !important; height: 1px !important; min-height: 0 !important;
  margin: 0 !important; padding: 0 !important; overflow: hidden !important; }
`;

// A reel in the Shorts player that is an ad (its content is an ad slot).
const AD_REEL = ':scope > :is(:has(> ytd-ad-slot-renderer), .ytd-shorts:has(> .ytd-reel-video-renderer > ytd-ad-slot-renderer))';

// A watch page has its video's data written in it (ytInitialPlayerResponse = {…}, in a script), ads and all: they're renamed in
// that script as it comes, once all of its text is there and before it runs (what watches a page hears of a script just before it
// runs). So the page isn't held back till the whole of it is there. The same as main/youtube-edit.js does to the answers it
// holds, and what's renamed comes from the same rules.
const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Where the object starting at text[i] ('{') ends: the index of its '}', or -1 (it isn't all there yet).
function objectEnd(text, i) {
  let depth = 0;
  for (let k = i; k < text.length; k++) {
    const c = text.charCodeAt(k);
    if (c === 34) {   // "
      for (k++; k < text.length; k++) { const d = text.charCodeAt(k); if (d === 92) k++; else if (d === 34) break; }
    } else if (c === 123) depth++;
    else if (c === 125 && --depth === 0) return k;
  }
  return -1;
}
// Any page of YouTube's own site starts with its settings (EXPERIMENT_FLAGS, in a script), and some of them are changed on the way
// (switches: the same rules'). onAds: told the video's id when its data came with ads in it (ads: what they're called).
function pageData({ parts, switches, ads, onAds }) {
  const names = (parts || []).map((p) => ({
    name: p.after, start: new RegExp(escaped(p.after) + '\\s*=\\s*\\{', 'g'),
    rename: p.rename.map((e) => ({ re: new RegExp('"(' + e.keys.map(escaped).join('|') + ')"(?=\\s*:)', 'g'), to: '"' + e.to + '"' })),
  }));
  const adsIn = ads ? new RegExp(ads) : null;
  let flags = (switches || []).map((x) => ({ re: new RegExp('("' + escaped(x.name) + '"\\s*:\\s*)' + !x.to), to: '$1' + x.to }));
  const change = (text) => {
    let out = text;
    if (flags.length && out.includes('"EXPERIMENT_FLAGS"') && /"EXPERIMENT_FLAGS"\s*:\s*\{/.test(out)) {
      for (const f of flags) out = out.replace(f.re, f.to);
      flags = [];
    }
    for (const p of names) {
      if (!out.includes(p.name)) continue;
      p.start.lastIndex = 0;
      for (let m; (m = p.start.exec(out));) {
        const from = m.index + m[0].length - 1, end = objectEnd(out, from);
        if (end < 0) break;
        const was = out.slice(from, end + 1);
        if (adsIn && onAds && adsIn.test(was)) {
          const of = /"videoDetails"\s*:\s*\{\s*"videoId"\s*:\s*"([\w-]+)"/.exec(was), ok = /"playabilityStatus"\s*:\s*\{\s*"status"\s*:\s*"OK"/.test(was);
          if (of && ok) onAds(of[1]);
        }
        let now = was;
        for (const e of p.rename) now = now.replace(e.re, () => e.to);
        if (now !== was) out = out.slice(0, from) + now + out.slice(end + 1);
        p.start.lastIndex = from + now.length;
      }
    }
    return out;
  };
  // (YouTube's pages take a script's text only from a Trusted Types policy: one of our own, made when there's something to change)
  let policy = null;
  const trusted = (text) => {
    if (!window.trustedTypes) return text;
    if (!policy) policy = window.trustedTypes.createPolicy('page', { createScript: (x) => x });
    return policy.createScript(text);
  };
  const look = (s) => {
    if (!s || s.localName !== 'script' || s.hasAttribute('src')) return;
    const was = s.textContent, now = change(was);
    if (now !== was) s.textContent = trusted(now);
  };
  const watch = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'characterData') look(r.target.parentNode);
      else if (r.target.localName === 'script') look(r.target);
      else for (const n of r.addedNodes) look(n);
    }
    // (nothing left to change: a page whose only change was in its settings, at its start)
    if (!names.length && !flags.length) watch.disconnect();
  });
  watch.observe(document, { childList: true, subtree: true, characterData: true });
  window.addEventListener('DOMContentLoaded', () => watch.disconnect(), { once: true });
}

// In the page's own world, where the player's methods are: has it load the video it has over again, from where it was to start, as
// soon as it can and you're looking. (It asks YouTube for the video's data again then, and that request asks for no ads: main/youtube-ask.js.)
// Not when it's playing or paused by now, or has some of the video already, or the page has gone on to another.
function loadAgain(id) {
  let turns = 0;
  const later = () => {
    if (!document.hidden) return void setTimeout(look, 50);
    document.addEventListener('visibilitychange', () => { turns = 0; setTimeout(look, 0); }, { once: true });
  };
  const look = () => {
    try {
      if (new URLSearchParams(location.search).get('v') !== id || ++turns > 1200) return;
      const p = document.getElementById('movie_player');
      const data = p && typeof p.getPlayerResponse === 'function' && typeof p.loadVideoById === 'function' ? p.getPlayerResponse() : null;
      if (document.hidden || !data || !data.videoDetails || data.videoDetails.videoId !== id) return later();
      const video = p.querySelector('video'), state = p.getPlayerState();
      if (state === 0 || state === 1 || state === 2 || (video && video.buffered.length)) return;
      const from = data.playerConfig && data.playerConfig.playbackStartConfig;
      const at = Math.max(Number(from && from.startSeconds) || 0, Number(p.getCurrentTime()) || 0);
      if (at > 0.5 && !data.videoDetails.isLive) p.loadVideoById(id, at); else p.loadVideoById(id);
    } catch { /* as it is */ }
  };
  look();
}

function youtubeAds(opts) {
  // (main/youtube-ads.js says whether there's a point: a way left to ask for a video without ads)
  const again = (what, id) => ipcRenderer.invoke('bifrost-adblock:youtube', what, id)
    .then((yes) => { if (yes) contextBridge.executeInMainWorld({ func: loadAgain, args: [id] }); }).catch(() => {});
  if (opts && (opts.data || opts.switches) && document.readyState === 'loading') {
    try { pageData({ parts: opts.data, switches: opts.switches, ads: opts.ask, onAds: (id) => again('ads', id) }); } catch { /* as it came */ }
  }
  try { webFrame.insertCSS(YT_COVER + (opts && opts.hide === false ? '' : ytPageAds(opts && opts.pageAds)), { cssOrigin: 'user' }); } catch { /* frame gone */ }
  quietDetection();
  // An ad's "Skip" button, under the names the rules give it ("page.skip").
  const skips = (opts && Array.isArray(opts.skip) ? opts.skip : []).filter((s) => { if (!selectorOk(s)) return false; try { document.createDocumentFragment().querySelector(s); return true; } catch { return false; } });
  const SKIP = skips.join(', ');
  const PLAYERS = '#movie_player, .html5-video-player';
  const isAd = (p) => p.classList.contains('ad-showing') || p.classList.contains('ad-interrupting');
  const watched = new WeakSet(), heard = new WeakSet(), mutedByUs = new WeakSet(), rateBefore = new WeakMap(), adSince = new WeakMap();
  // Ads, however many in a row, are past in seconds; a player that says "ad" for longer than this is stuck saying
  // it, and is left alone (you see and hear what it plays) rather than covering your video.
  const STUCK_MS = (opts && opts.stuckMs) || 120e3;
  const stuck = (p) => {
    if (!isAd(p)) { adSince.delete(p); if (p.hasAttribute('data-bifrost-ad-stuck')) p.removeAttribute('data-bifrost-ad-stuck'); return false; }
    if (!adSince.has(p)) adSince.set(p, Date.now());
    if (Date.now() - adSince.get(p) < STUCK_MS) return false;
    if (!p.hasAttribute('data-bifrost-ad-stuck')) p.setAttribute('data-bifrost-ad-stuck', '');
    return true;
  };
  // In the page's own world, where the players' methods are (they can't be seen from this one): for each
  // player (in the order of the same query here), what kind of ad it's showing, and the length of the video
  // it's in front of; one stitched into the stream is seeked past here. Nothing of the page is changed.
  const pageSide = () => {
    try {
      return contextBridge.executeInMainWorld({
        func: (sel) => [...document.querySelectorAll(sel)].map((p) => {
          if (!(p.classList.contains('ad-showing') || p.classList.contains('ad-interrupting')) || p.hasAttribute('data-bifrost-ad-stuck')) return { kind: 'none', len: 0 };
          let len = 0;
          try { const r = typeof p.getPlayerResponse === 'function' ? p.getPlayerResponse() : null; const n = Number(r && r.videoDetails && r.videoDetails.lengthSeconds); if (n > 0) len = n; } catch { /* no response */ }
          let info = null;
          try { const st = typeof p.getStatsForNerds === 'function' ? p.getStatsForNerds() : null; info = st && typeof st.debug_info === 'string' ? st.debug_info : null; } catch { /* no stats */ }
          if (info === null) return { kind: 'unknown', len };
          if (!/^SSAP,\s*AD/i.test(info)) return { kind: 'own-stream', len };
          try {
            const s = p.getProgressState();
            if (s && s.duration > 0 && s.current < s.duration - 0.25) { p.seekTo(s.duration); return { kind: 'seeked', len }; }
          } catch { /* no seek */ }
          return { kind: 'ssap', len };
        }),
        args: [PLAYERS],
      });
    } catch { return null; }
  };
  const quiet = (v) => {
    if (!v.muted) { v.muted = true; mutedByUs.add(v); }
    if (!rateBefore.has(v)) rateBefore.set(v, v.playbackRate || 1);
    try { if (v.playbackRate !== 16) v.playbackRate = 16; } catch { /* not allowed */ }
  };
  const pass = (p, v, k) => {
    // An ad in a stream of its own, to its end. Only a stream shorter than the video: one with the ad
    // stitched in is the video's own and longer (when the video's length isn't known, a few minutes at most).
    const d = v.duration;
    if ((k.kind === 'own-stream' || k.kind === 'unknown') && isFinite(d) && d > 0 && v.currentTime < d - 0.1
      && (k.len > 0 ? d < k.len - 1 : k.kind === 'own-stream' && d <= 180)) {
      try { v.currentTime = d - 0.05; } catch { /* not seekable yet */ }
    }
    const skip = SKIP ? p.querySelector(SKIP) || document.querySelector(SKIP) : null;
    if (skip) skip.click();
  };
  const restore = (v) => {
    if (mutedByUs.has(v)) { mutedByUs.delete(v); if (v.muted) v.muted = false; }
    if (rateBefore.has(v)) {
      const r = rateBefore.get(v);
      rateBefore.delete(v);
      // (unless YouTube has already set the video's own speed)
      try { if (v.playbackRate === 16) v.playbackRate = r; } catch { /* ignore */ }
    }
  };
  let nextAt = 0;
  const shorts = () => {
    for (const v of document.querySelectorAll('ytd-ad-slot-renderer video, ad-slot-renderer video')) {
      if (!v.muted) v.muted = true;
      if (!v.paused) { try { v.pause(); } catch { /* ignore */ } }
    }
    // The reel YouTube has on is an ad (it's hidden, so you'd see nothing play): on to the next one.
    const inner = document.getElementById('shorts-inner-container');
    if (!inner || Date.now() < nextAt) return;
    const on = [...inner.querySelectorAll(AD_REEL)].find((r) => r.hasAttribute('is-active') || r.querySelector('[is-active]'));
    if (!on) return;
    nextAt = Date.now() + 1000;
    const next = document.querySelector('#navigation-button-down button, #navigation-button-down [role="button"]');
    if (next) next.click();
    else if (on.nextElementSibling) on.nextElementSibling.scrollIntoView({ block: 'start' });
  };
  // A video that wants to play and gets nothing at all, for so long that its servers aren't sending it (they do hold one back that was
  // asked for in a way they've stopped honoring): it's asked for another way, once for each.
  const DRY_MS = (opts && opts.dryMs) || 7000;
  let dry = { id: '', since: 0 };
  const thirsty = () => {
    const v = location.pathname === '/watch' && !document.hidden && navigator.onLine ? document.querySelector('#movie_player video') : null;
    const id = v && !v.paused && !v.ended && v.readyState === 0 && !v.buffered.length ? new URLSearchParams(location.search).get('v') || '' : '';
    if (id !== dry.id) dry = { id, since: Date.now() };
    else if (id && Date.now() - dry.since > DRY_MS) { dry.since = Date.now(); again('stuck', id); }
  };
  const tick = () => {
    if (opts && opts.ask) thirsty();
    const list = document.querySelectorAll(PLAYERS);
    let ads = false;
    const off = new Set();
    for (const p of list) {
      if (!watched.has(p)) { watched.add(p); new MutationObserver(tick).observe(p, { attributes: true, attributeFilter: ['class'] }); }
      if (stuck(p)) off.add(p);
      else if (isAd(p)) ads = true;
    }
    const videos = [...list].map((p) => {
      const v = p.querySelector('video');
      if (v && !heard.has(v)) {
        // As soon as an ad's stream has a length (to run it to its end), and as it plays.
        heard.add(v);
        const on = () => { const q = v.closest(PLAYERS); if (q && isAd(q)) tick(); };
        for (const e of ['loadedmetadata', 'durationchange', 'playing', 'timeupdate']) v.addEventListener(e, on, { passive: true });
      }
      if (v && isAd(p) && !off.has(p)) quiet(v);
      return v;
    });
    // (muted first: one stitched into the stream is seeked past in there)
    const kinds = ads ? pageSide() : null;
    list.forEach((p, i) => {
      const v = videos[i];
      if (!v) return;
      if (isAd(p) && !off.has(p)) pass(p, v, (kinds && kinds[i]) || { kind: 'unknown', len: 0 });
      else restore(v);
    });
    for (const b of document.querySelectorAll('.ytp-ad-overlay-close-button')) b.click();
    if (location.pathname.startsWith('/shorts')) shorts();
  };
  setInterval(tick, 250);
  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', tick, { once: true });
  else tick();
}

// What tells YouTube you block its ads, in the page's own world (before its scripts), as AdGuard and uBlock
// Origin both do it: a callback YouTube hands a promise when it finds a video came without ads (one that
// mentions onAbnormalityDetected) does nothing, and the 17-second wait it starts then is cut short. Functions
// changed here still say they're the browser's own when a page asks (toString).
function quietDetection() {
  try {
    contextBridge.executeInMainWorld({
      func: () => {
        const fnToString = Function.prototype.toString;
        const own = new WeakMap();   // what's changed here -> the browser's own
        const change = (obj, key, apply) => {
          const was = obj[key];
          if (typeof was !== 'function') return;
          const now = new Proxy(was, { apply });
          own.set(now, was);
          try { obj[key] = now; } catch { /* left as it is */ }
        };
        change(Function.prototype, 'toString', (target, self, args) => Reflect.apply(target, own.get(self) || self, args));
        const told = new WeakMap();
        const tells = (fn) => {
          if (typeof fn !== 'function') return false;
          let v = told.get(fn);
          if (v === undefined) {
            try { v = Reflect.apply(fnToString, fn, []).includes('onAbnormalityDetected'); } catch { v = false; }
            told.set(fn, v);
          }
          return v;
        };
        change(Promise.prototype, 'then', (target, self, args) => {
          if (tells(args[0])) args[0] = function () {};
          return Reflect.apply(target, self, args);
        });
        change(window, 'setTimeout', (target, self, args) => {
          try { if (args[1] === 17000 && typeof args[0] === 'function' && Reflect.apply(fnToString, args[0], []).includes('[native code]')) args[1] = 17; } catch { /* as it was */ }
          return Reflect.apply(target, self, args);
        });
      },
      args: [],
    });
  } catch { /* no page world */ }
}

// ---------------------------------------------------------------------------------------------------------
// Start (last: what it runs is all declared above).
(() => {
  const href = location.href;
  if (!/^https?:/i.test(href)) return;
  const isTop = window === window.top;
  // The page itself waits for its rules (its scriptlets must run before its own scripts); frames inside it
  // don't hold anything up and apply theirs when they arrive.
  if (isTop) {
    // (with what else the page starts with, in one question: see pageStart in tab.js, which shares the answer)
    let start = globalThis.__bifrostStart && globalThis.__bifrostStart.href === href ? globalThis.__bifrostStart.data : undefined;
    if (start === undefined) {
      try { start = ipcRenderer.sendSync('tab:start', href); } catch { start = null; }
      try { globalThis.__bifrostStart = { href, data: start }; } catch { /* asked again */ }
    }
    const first = start && start.adblock;
    if (first) apply(first, href, true);
  } else {
    ipcRenderer.invoke('bifrost-adblock:start-frame', href).then((first) => { if (first) apply(first, href, false); }).catch(() => {});
  }
})();
