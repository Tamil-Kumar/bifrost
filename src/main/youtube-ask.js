'use strict';
// A video's data asked for without ads. main/youtube-ads.js holds these requests as they go out and their
// answers as they come; what's here says which are changed, and what to make of what comes back.
//
// YouTube chooses a video's ads as it answers for its data, and its servers then hold the video itself back for
// about as long as the ads would have played, played or not. So with its ads only taken out of the answer
// (youtube-edit.js) a video's page is there at once, and the video starts 2 to 15 seconds later. This asks for
// none instead: a few bytes added to the request's own "params", as other ad blockers do it, and the video
// starts like one that never had any. Which bytes is data (shared/youtube-rules.json "ask"), the likeliest
// first: YouTube stops honoring one now and then.
//  · Only from when YouTube has put ads in an answer: someone it shows none (Premium) has nothing changed.
//  · Only for the video you open: not for Shorts (they don't wait), nor for a preview that plays by itself
//    as you point at it (its own params say so), nor for YouTube's other apps.
//  · A page never gets an answer it wouldn't have had without this. One that says the video can't be played is
//    asked for again just as the page made it, and one with ads all the same the next way, before the page hears
//    of either. With no way left the ads are taken out as before, and the video starts late.
//  · A way that has failed for two videos in a row isn't used again till Bifrost starts again (or newer rules come).
//  · A video opened by its address has its data, ads and all, in its page: nothing could be asked. Its player is told to load it again
//    (preload/adblock.js), and that request goes out like any other. The page's own data is kept till it's answered, in case
//    YouTube won't say again what it said there.
const zlib = require('node:zlib');

const FAILS = 2;
const KEEP = 80;                  // videos (and requests) remembered
const MAX_BODY = 512 * 1024;
const MAX_PAGE = 4 * 1024 * 1024;

// The numbers of the fields a protobuf message has ("params" is one), or null when it isn't one.
function fields(buf) {
  const out = new Set();
  let i = 0;
  const number = () => {
    for (let v = 0, unit = 1, n = 0; n < 10 && i < buf.length; n++, unit *= 128) { const b = buf[i++]; v += (b & 127) * unit; if (b < 128) return v; }
    return -1;
  };
  while (i < buf.length) {
    const tag = number();
    if (tag < 8) return null;
    out.add(Math.floor(tag / 8));
    const kind = tag % 8;
    if (kind === 0) { if (number() < 0) return null; }
    else if (kind === 1) i += 8;
    else if (kind === 5) i += 4;
    else if (kind === 2) { const n = number(); if (n < 0) return null; i += n; }
    else return null;
    if (i > buf.length) return null;
  }
  return out;
}

// "params" as bytes (base64, either alphabet, written for an address or not), or null.
function bytes(params) {
  if (params == null || params === '') return Buffer.alloc(0);
  if (typeof params !== 'string' || params.length > 4000) return null;
  let s;
  try { s = decodeURIComponent(params); } catch { return null; }
  return /^[\w+/-]*=*$/.test(s) ? Buffer.from(s, 'base64') : null;
}

// A request for the data of a video about to play: { all, one, play, packed }: all of what it asks for, the part that's for the
// video (get_watch asks for the rest of the page too), how it's to be played, and whether it was sent compressed. null for others.
function read(body) {
  if (!body || !body.length || body.length > MAX_BODY) return null;
  const packed = body[0] === 0x1f && body[1] === 0x8b;
  let all;
  try { all = JSON.parse((packed ? zlib.gunzipSync(body, { maxOutputLength: 4 * MAX_BODY }) : body).toString('utf8')); } catch { return null; }
  if (!all || typeof all !== 'object') return null;
  const one = all.playerRequest && typeof all.playerRequest === 'object' ? all.playerRequest : all;
  const client = all.context && all.context.client;
  const play = one.playbackContext && one.playbackContext.contentPlaybackContext;
  if (!client || client.clientName !== 'WEB' || !play || typeof one.videoId !== 'string' || !one.videoId) return null;
  return { all, one, play, packed };
}

// The same request, its params with those bytes after its own.
function withBytes(r, own, more) {
  const one = Object.assign({}, r.one, { params: Buffer.concat([own, more]).toString('base64url') });
  const text = Buffer.from(JSON.stringify(r.one === r.all ? one : Object.assign({}, r.all, { playerRequest: one })));
  return r.packed ? zlib.gzipSync(text) : text;
}

// Where the object starting at text[i] ('{') ends (strings, with their escapes, stepped over), or -1.
function objectEnd(text, i) {
  let depth = 0;
  for (let k = i; k < text.length; k++) {
    const c = text.charCodeAt(k);
    if (c === 34) {   // "
      for (k++; k < text.length; k++) {
        const d = text.charCodeAt(k);
        if (d === 92) k++;          // \x
        else if (d === 34) break;
      }
    } else if (c === 123) depth++;   // {
    else if (c === 125 && --depth === 0) return k;   // }
  }
  return -1;
}
// The video's part of an answer (get_watch's has the rest of the page after it).
function videoPart(text) {
  const m = /"playerResponse"\s*:\s*\{/.exec(text);
  if (!m) return text;
  const from = m.index + m[0].length - 1, end = objectEnd(text, from);
  return end < 0 ? text : text.slice(from, end + 1);
}
const STATUS = /"playabilityStatus"\s*:\s*\{\s*"status"\s*:\s*"(\w+)"/;

// Data asked for this way is what YouTube uses where a video plays by itself (the one on a channel's page), and it's the same as you'd have
// had but for three things (compared field by field on YouTube), which are put right:
//  · it says to start without sound. You opened this one: it starts as you last had the player;
//  · it doesn't say the video may go on in the small player as you leave its page, which the page takes for a no;
//  · the addresses the player tells YouTube what you've watched at (your history, where you stopped) say that it played by itself, silent, on a
//    channel's page. This one is on its own page, and you started it.
const SMALL = ',"miniplayer":{"miniplayerRenderer":{"playbackMode":"PLAYBACK_MODE_ALLOW"}}';
// The object of that name in an answer, given to fn and what it makes of it put in its place.
function within(text, name, fn) {
  const m = new RegExp('"' + name + '"\\s*:\\s*\\{').exec(text);
  if (!m) return text;
  const from = m.index + m[0].length - 1, end = objectEnd(text, from);
  return end < 0 ? text : text.slice(0, from) + fn(text.slice(from, end + 1)) + text.slice(end + 1);
}
const AND = '(?:&|\\\\u0026)';     // (as JSON may write it)
const HERE = new RegExp('((?:\\?|' + AND + ')el=)profilepage(?=["&\\\\])', 'g');
const SELF = new RegExp('(\\?|' + AND + ')(?:autoplay|mos)=1(?:' + AND + '|(?="))', 'g');
const LAST = new RegExp('(?:\\?|' + AND + ')(?=")', 'g');
function asOpened(text) {
  let out = text.replace(/("muteOnStart"\s*:\s*)true/g, '$1false');
  out = within(out, 'playabilityStatus', (o) => (o.includes('"miniplayer"') ? o : o.replace(/("status"\s*:\s*"OK")/, '$1' + SMALL)));
  return within(out, 'playbackTracking', (o) => o.replace(HERE, '$1detailpage').replace(SELF, '$1').replace(SELF, '$1').replace(LAST, ''));
}

// A map that forgets its oldest.
const remember = (map, key, value) => { map.delete(key); map.set(key, value); if (map.size > KEEP) map.delete(map.keys().next().value); return value; };

// One for each profile's YouTube (its session).
class Asking {
  constructor() {
    this.rules = null;            // { params: [Buffer], leave: Set, ads: RegExp } (youtube-edit.js compile), or null: nothing's changed
    this.seen = false;            // YouTube has put ads in an answer
    this.at = 0;                  // the first of the ways still used
    this.fails = 0;               // videos in a row it has failed for
    this.failed = new Map();      // video → the ways that didn't work for it
    this.came = new Map();        // video → the way its data came last (-1: as the page asked, or with ads)
    this.jobs = new Map();        // requests on their way
    this.page = null;             // { video, text }: the data a page had of its video, while that's asked for again
    this.twice = true;            // YouTube says again what it said in a page
  }

  // The rules in use. Newer ones start over.
  use(rules) {
    if (rules === this.rules) return;
    this.rules = rules || null;
    this.at = 0;
    this.fails = 0;
    this.failed.clear();
  }

  // The way to ask for a video next (-1: as the page does).
  way(video) {
    if (!this.rules) return -1;
    const no = this.failed.get(video);
    for (let k = this.at; k < this.rules.params.length; k++) if (!no || !no.has(k)) return k;
    return -1;
  }

  // A way didn't work for a video. (Its fault, not the video's: the second in a row and it's done with.)
  not(video, way, itsFault) {
    remember(this.failed, video, this.failed.get(video) || new Set()).add(way);
    if (itsFault && way === this.at && ++this.fails >= FAILS) { this.at++; this.fails = 0; }
  }

  // A request on its way out (id: the same when it's asked again; page: the address the tab is on): what to send as its body
  // instead of its own, or null to send it as it is.
  out(id, body, page = '') {
    const before = this.jobs.get(id);
    if (before) { const next = before.next; before.next = null; return next; }
    if (!this.rules) return null;
    const r = read(body);
    if (!r) return null;
    // (a request the player makes by itself doesn't say which page it's for: the one that's open)
    if (/^(https?:\/\/[^/]+)?\/shorts\//.test(typeof r.play.currentUrl === 'string' && r.play.currentUrl ? r.play.currentUrl : page)) return null;
    const own = bytes(r.one.params), has = own && fields(own);
    if (!has || [...this.rules.leave].some((n) => has.has(n))) return null;
    const way = this.seen ? this.way(r.one.videoId) : -1;
    remember(this.jobs, id, { video: r.one.videoId, body, r, own, way, doubt: -1, tries: 0, next: null });
    return way < 0 ? null : withBytes(r, own, this.rules.params[way]);
  }

  // Its answer (code: the HTTP status): null when it's none of these, { again: true } when it's to be asked for again (out() then says
  // how), or { text } as the page gets it (its ads, if there are any, still in it: youtube-edit.js).
  back(id, code, text) {
    const job = this.jobs.get(id);
    if (!job) return null;
    if (!this.rules) { this.jobs.delete(id); return { text }; }
    const part = code >= 200 && code < 300 ? videoPart(text) : '';
    const status = (STATUS.exec(part) || ['', ''])[1];
    const ads = status === 'OK' && this.rules.ads.test(part);
    // (each way once, and as the page asks after each: it ends on that, whatever YouTube answers)
    const more = job.tries < this.rules.params.length * 2;
    const again = (way) => { job.tries++; job.way = way; job.next = way < 0 ? job.body : withBytes(job.r, job.own, this.rules.params[way]); return { again: true }; };
    if (job.way >= 0 && status !== 'OK') {
      this.not(job.video, job.way, false);
      if (more) { job.doubt = job.way; return again(-1); }
    } else if (job.way >= 0) {
      if (ads) this.not(job.video, job.way, true);
      else if (job.way === this.at) this.fails = 0;
    } else if (job.doubt >= 0) {
      // Fine as the page asks: it was the way of asking. If not, it's the video.
      if (status === 'OK') this.not(job.video, job.doubt, true);
      job.doubt = -1;
    }
    if (ads) {
      this.seen = true;
      const way = more ? this.way(job.video) : -1;
      if (way >= 0) return again(way);
    }
    this.jobs.delete(id);
    remember(this.came, job.video, ads ? -1 : job.way);
    const page = this.page && this.page.video === job.video && job.r.one === job.r.all ? this.page.text : '';
    if (page) this.page = null;
    if (page && status !== 'OK') { this.twice = false; return { text: page }; }   // (it did play a moment ago)
    return { text: job.way >= 0 ? asOpened(text) : text };
  }
  gone(id) { this.jobs.delete(id); }

  // A page came with ads in its video's data (text: that, without them): whether it's worth asking for the video again.
  hadAds(video, text) {
    this.seen = true;
    if (!this.twice || this.way(video) < 0) return false;
    this.page = typeof text === 'string' && text.length <= MAX_PAGE ? { video, text } : null;
    return true;
  }

  // A video whose data came, and then nothing of the video itself: whether it's worth asking for again. It is when it was asked for a way
  // of ours, which its servers may have stopped honoring: it's then asked for another. (Not when its data had ads: those are what it waits for.)
  stuck(video) {
    const way = this.came.get(video);
    if (way === undefined || way < 0) return false;
    this.came.delete(video);
    this.not(video, way, true);
    return true;
  }
}

module.exports = { Asking, read, fields, bytes, objectEnd };
