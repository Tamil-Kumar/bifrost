'use strict';
// What YouTube's answers become before its page sees them (main/youtube-ads.js holds them as they arrive): plain
// text in, text out, the same text when there's nothing to change. As AdGuard's app does it:
//  · the player's data (youtubei/v1/player and get_watch, a watch page or playlist asked for by the page): its
//    ads, adPlacements, adSlots and playerAds, renamed no_ads, so the player has none to play (YouTube Premium's
//    answers have none either);
//  · a watch page itself: the same, in the player's data it starts with (ytInitialPlayerResponse = {…}), and
//    nowhere else in it. (Its own tab does that as it comes, so it isn't held till all of it is there: inPage, below);
//  · Shorts (youtubei/v1/reel/…): the reels that are ads taken out of the lists of them;
//  · the player's script (s/player/…/base.js): its check that a video came with no ads (which tells YouTube
//    you block them) made to pass.
// The same rules say how a video's data is asked for in the first place (youtube-ask.js), and which of YouTube's own switches its pages
// are given another way (its pages' settings, in a script at their start: preload/adblock.js).
// Which answers, and what's done to each, is data: shared/youtube-rules.json, which main/youtube-rules.js keeps
// up to date, so what YouTube changes (a key's name, an address, that check's wording) can be followed without
// a new version of Bifrost. The data only says which of the few things below to do, to which answers; it is
// checked before it's used (compile() throws on anything it doesn't know), and it can't reach past YouTube:
// whose answers these are is decided here.

const { fields, bytes, objectEnd } = require('./youtube-ask');

const HOSTS = /(^|\.)(youtube\.com|youtube-nocookie\.com|youtubekids\.com)$/i;
const FORMAT = 1;
const KEY = /^[A-Za-z_$][\w$]{0,60}$/;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const need = (ok, what) => { if (!ok) throw new Error('YouTube rules: ' + what); };
const text = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max;
const list = (v, max) => Array.isArray(v) && v.length > 0 && v.length <= max;

// The things that can be done to an answer. Each is made from its description once, and is then text → text.
const OPS = {
  // JSON keys renamed (wherever they are in it): { do: 'rename', keys: [...], to }
  rename(o) {
    need(list(o.keys, 20) && o.keys.every((k) => KEY.test(k)), 'rename: its keys');
    need(KEY.test(o.to), 'rename: what to');
    const re = new RegExp('"(' + o.keys.map(esc).join('|') + ')"(?=\\s*:)', 'g');
    const to = '"' + o.to + '"';
    return (t) => t.replace(re, () => to);
  },
  // Others, done inside the object a script gives a name (name = {…}), and nowhere else in the text:
  // { do: 'inside', after: name, edits: [...] }
  inside(o, nested) {
    need(!nested, 'inside: inside another');
    need(text(o.after, 80) && /^[\w$.]+$/.test(o.after), 'inside: after what');
    const inner = steps(o.edits, true);
    const start = new RegExp(esc(o.after) + '\\s*=\\s*\\{', 'g');
    return (t) => {
      const re = new RegExp(start.source, 'g');
      let out = t;
      let m;
      while ((m = re.exec(out))) {
        const from = m.index + m[0].length - 1;
        const end = objectEnd(out, from);
        if (end < 0) break;
        const was = out.slice(from, end + 1);
        const now = inner(was);
        if (now !== was) out = out.slice(0, from) + now + out.slice(end + 1);
        re.lastIndex = from + now.length;
      }
      return out;
    };
  },
  // Items taken out of every list of that name in a JSON answer, the ones where a path of keys leads to
  // something: { do: 'prune', list, where: [...], has } (has: text the answer has when there's any to take out)
  prune(o) {
    need(KEY.test(o.list), 'prune: which list');
    need(list(o.where, 8) && o.where.every((k) => KEY.test(k)), 'prune: which items');
    need(o.has == null || text(o.has, 100), 'prune: has');
    const hit = (e) => { let v = e; for (const k of o.where) { if (!v || typeof v !== 'object') return false; v = v[k]; } return !!v; };
    const walk = (x, depth) => {
      if (!x || typeof x !== 'object' || depth > 12) return 0;
      let n = 0;
      if (Array.isArray(x)) { for (const y of x) n += walk(y, depth + 1); return n; }
      for (const k of Object.keys(x)) {
        const v = x[k];
        if (!v || typeof v !== 'object') continue;
        if (k === o.list && Array.isArray(v) && v.some(hit)) { x[k] = v.filter((e) => !hit(e)); n += v.length - x[k].length; }
        n += walk(x[k], depth + 1);
      }
      return n;
    };
    return (t) => {
      if (o.has && !t.includes(o.has)) return t;
      // (an answer can start with )]}' to keep other sites from reading it as a script)
      let pre = '';
      if (t.startsWith(")]}'")) { const nl = t.indexOf('\n'); pre = nl >= 0 ? t.slice(0, nl + 1) : ")]}'"; }
      let obj;
      try { obj = JSON.parse(t.slice(pre.length)); } catch { return t; }
      return walk(obj, 0) ? pre + JSON.stringify(obj) : t;
    };
  },
  // A pattern in a script, replaced: { do: 'replace', has, find, with } (has: text the script has when the
  // pattern can be there; it isn't looked for otherwise)
  replace(o) {
    need(text(o.has, 100), 'replace: has');
    need(text(o.find, 400), 'replace: find');
    need(typeof o.with === 'string' && o.with.length <= 200, 'replace: with');
    let re;
    try { re = new RegExp(o.find, 'g'); } catch { need(false, 'replace: its pattern'); }
    return (t) => (t.includes(o.has) ? t.replace(re, o.with) : t);
  },
};

// A list of them, one after another. One that fails leaves the text as it had it.
function steps(edits, nested) {
  need(list(edits, 12), 'what to do to an answer');
  const fns = edits.map((o) => {
    need(o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(OPS, o.do), 'something to do that isn’t known' + (o && o.do ? ' (' + String(o.do).slice(0, 30) + ')' : ''));
    return OPS[o.do](o, nested);
  });
  return (t) => { let out = t; for (const fn of fns) { try { out = fn(out); } catch { /* as it was */ } } return out; };
}

// What's done to a page, as its own tab can do it while the page is still coming (preload/adblock.js pageData): keys renamed
// inside what a script gives a name: [{ after, rename: [{ keys, to }] }]. null when the rules ask for anything else: then a page
// is held till it's all there, and changed here.
function pageParts(edits) {
  if (!edits || !edits.every((o) => o.do === 'inside' && KEY.test(o.after) && o.edits.every((e) => e.do === 'rename'))) return null;
  return edits.map((o) => ({ after: o.after, rename: o.edits.map((e) => ({ keys: e.keys.slice(), to: e.to })) }));
}

// How videos are asked for: { requests: [which are held as they go out], path: which of them are for a video's data, params: [what's added
// to theirs, one way after another], leave: [the fields that say one is a preview's], ads: [the keys of an answer's ads] }. null without.
const pattern = (p) => text(p, 120) && /^\/[\w\-./*?=&%]*$/.test(p);
function asks(o) {
  if (o == null) return null;
  need(typeof o === 'object' && !Array.isArray(o), 'how videos are asked for');
  need(list(o.requests, 10) && o.requests.every(pattern), 'which requests to hold');
  need(text(o.path, 200), 'a request’s address');
  let path;
  try { path = new RegExp(o.path); } catch { need(false, 'a request’s address'); }
  need(list(o.params, 6) && o.params.every((x) => typeof x === 'string' && x.length <= 60), 'what’s added to a request');
  const params = o.params.map((x) => { const b = bytes(x); need(b && b.length && fields(b), 'what’s added to a request'); return b; });
  need(o.leave == null || (Array.isArray(o.leave) && o.leave.length <= 20 && o.leave.every((n) => Number.isSafeInteger(n) && n > 0)), 'which requests to leave');
  need(list(o.ads, 20) && o.ads.every((k) => KEY.test(k)), 'an answer’s ads');
  // (a list with something in it)
  return { requests: o.requests.slice(), path, params, leave: new Set(o.leave || []), adKeys: o.ads.slice(), ads: new RegExp('"(' + o.ads.map(esc).join('|') + ')"\\s*:\\s*\\[\\s*[^\\s\\]]') };
}

// A selector that only selects: nothing that could end the rule it's put in, or start another.
const selector = (s) => text(s, 300) && !/[{};@<\\\n\r]|\/\*/.test(s);

// The rules, checked and made ready: { format, version, hold: [{ pattern, page }], kindOf(url, resourceType), edit(kind, text),
// inPage, ask, page: { skip, hide, switches: [{ name, to }] }, raw }. (hold: page: a pattern for pages.) Throws when anything in them
// isn't as it should be.
function compile(raw) {
  need(raw && typeof raw === 'object' && !Array.isArray(raw), 'not an object');
  need(raw.format === FORMAT, 'made for another version of Bifrost (format ' + JSON.stringify(raw.format) + ')');
  need(Number.isSafeInteger(raw.version) && raw.version > 0, 'no version');
  need(list(raw.hold, 30) && raw.hold.every(pattern), 'which answers to hold');
  need(raw.edits && typeof raw.edits === 'object' && !Array.isArray(raw.edits), 'no edits');
  const kinds = Object.keys(raw.edits);
  need(kinds.length > 0 && kinds.length <= 12 && kinds.every((k) => /^[a-z]{1,20}$/.test(k)), 'the kinds of answers');
  const edits = {};
  for (const k of kinds) edits[k] = steps(raw.edits[k], false);
  need(list(raw.answers, 30), 'which answers are which');
  const answers = raw.answers.map((a) => {
    need(a && typeof a === 'object' && Object.prototype.hasOwnProperty.call(edits, a.kind), 'an answer of a kind with no edits');
    need(text(a.path, 200), 'an answer’s address');
    need(a.from == null || a.from === 'page' || a.from === 'data', 'who asked for an answer');
    let re;
    try { re = new RegExp(a.path); } catch { need(false, 'an answer’s address'); }
    return { kind: a.kind, re, from: a.from || '' };
  });
  const page = raw.page && typeof raw.page === 'object' ? raw.page : {};
  for (const k of ['skip', 'hide']) need(page[k] == null || (Array.isArray(page[k]) && page[k].length <= 150 && page[k].every(selector)), 'what’s ' + (k === 'skip' ? 'pressed' : 'hidden') + ' in its pages');
  const switches = page.switches == null ? {} : page.switches;
  need(typeof switches === 'object' && !Array.isArray(switches) && Object.keys(switches).length <= 20 && Object.keys(switches).every((k) => KEY.test(k) && typeof switches[k] === 'boolean'), 'its pages’ switches');
  const ask = asks(raw.ask);

  // Which of these an answer is (from its address and what asked for it), or '' for one left as it is.
  function kindOf(url, resourceType) {
    let u;
    try { u = new URL(url); } catch { return ''; }
    if (!HOSTS.test(u.hostname)) return '';
    const from = resourceType === 'Document' ? 'page' : 'data';
    for (const a of answers) if ((!a.from || a.from === from) && a.re.test(u.pathname)) return a.kind;
    return '';
  }
  const edit = (kind, t) => (Object.prototype.hasOwnProperty.call(edits, kind) ? edits[kind](t) : t);
  const hold = raw.hold.map((pattern) => ({ pattern, page: kindOf('https://www.youtube.com' + pattern.replace(/[?*].*$/, ''), 'Document') === 'page' }));
  return { format: raw.format, version: raw.version, hold, kindOf, edit, inPage: pageParts(raw.edits.page), ask, page: { skip: (page.skip || []).slice(), hide: (page.hide || []).slice(), switches: Object.keys(switches).map((name) => ({ name, to: switches[name] })) }, raw };
}

module.exports = { compile, objectEnd, HOSTS, FORMAT };
