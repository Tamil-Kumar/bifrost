/* Bifrost browser — the launcher's search and ranking engine (ported from the Waypoint launcher extension).
   Pure functions over prepared data; the main process supplies bookmarks, history, tabs and commands. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WBEngine = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ------------------------------------------------------------ url utils
  function hostOf(u) {
    try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return ''; }
  }

  function normUrl(u) {
    try {
      const x = new URL(u);
      x.hash = '';
      let s = x.href.replace(/^https?:\/\/(www\.)?/, '');
      if (s.endsWith('/')) s = s.slice(0, -1);
      return s;
    } catch (_) { return u; }
  }

  // An address without the words in its page it goes to (#:~:text=…): those are for getting there, not part of where it is.
  function bareUrl(u) {
    const i = String(u || '').indexOf('#'), j = i < 0 ? -1 : u.indexOf(':~:', i);
    return j < 0 ? u : u.slice(0, j === i + 1 ? i : j);
  }

  function displayUrl(u) {
    let s = (u || '').replace(/^https?:\/\/(www\.)?/, '');
    if (s.endsWith('/')) s = s.slice(0, -1);
    try { s = decodeURI(s); } catch (_) { /* keep encoded */ }
    return s;
  }

  function pathKey(u) {
    try {
      const x = new URL(u);
      if (!/^https?:$/.test(x.protocol)) return null;
      return x.hostname.replace(/^www\./, '').toLowerCase() + x.pathname.replace(/\/+$/, '');
    } catch (_) { return null; }
  }

  const TLDS = /\.(com|org|net|io|dev|app|edu|gov|co|uk|de|fr|jp|ai|me|tv|gg|xyz|info|us|ca|au|in|ru|nl|it|es|ch|se|no|fi|be|at|pl|br|mx|ly|so|sh|rs|to|fm|cc|tech|site|online|blog|page|wiki|news|link|life|world|club|store|shop|zone|space)$/i;

  function looksLikeUrl(t) {
    if (!t || /\s/.test(t)) return false;
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) return true;
    if (/^(about|bifrost|chrome|view-source|data|file|mailto):/i.test(t)) return true;
    if (/^localhost(:\d+)?(\/|$)/i.test(t)) return true;
    if (/^\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/|$)/.test(t)) return true;
    if (/^\[[0-9a-f:]+\](:\d+)?(\/|$)/i.test(t)) return true;
    const m = /^([^\s/:?#]+)(:\d+)?([/?#].*)?$/i.exec(t);
    if (!m || !m[1].includes('.')) return false;
    // A dotted word ending in a known TLD, or with a path/port, is an address ("node.js" alone is a search).
    return TLDS.test(m[1]) || !!m[2] || !!m[3];
  }

  function toUrl(t) {
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(t) || /^(about|bifrost|chrome|view-source|data|file|mailto):/i.test(t)) return t;
    if (/^(localhost|\d{1,3}(\.\d{1,3}){3}|\[)/i.test(t)) return 'http://' + t;
    return 'https://' + t;
  }

  function fillTemplate(tpl, text) {
    const enc = encodeURIComponent(text);
    return tpl.includes('%s') ? tpl.split('%s').join(enc) : tpl + enc;
  }

  // What a page of web search results was a search for (google.com/search?q=blue+shoes: "blue shoes"): Google's, or those of
  // the search engine you use (tpl: its address, with %s). '' for any other page.
  function searchedFor(url, tpl) {
    try {
      const u = new URL(url), site = (x) => x.host.replace(/^www\./, '') + x.pathname.replace(/\/+$/, '');
      if (!/^https?:$/.test(u.protocol)) return '';
      const words = (k) => (u.searchParams.get(k) || '').replace(/\s+/g, ' ').trim();
      if (/^google\.(?:com?\.)?[a-z]{2,3}\/search$/.test(site(u))) return words('q');
      const e = new URL(tpl), k = [...e.searchParams].find(([, v]) => v === '%s');
      return k && site(e) === site(u) ? words(k[0]) : '';
    } catch (_) { return ''; }
  }

  // The same search, however many times it was made: Google gives each one an address of its own (ei=, sca_esv=…), and so do its
  // next pages. What was searched for and where ("google.com||blue shoes"; pictures are another search than web pages), for the
  // launcher and History to show it once. '' for any other page. (x: the address, as a URL)
  const SEARCHES = [
    [/^google\.(?:com?\.)?[a-z]{2,3}$/, '/search', 'q'], [/^(?:[a-z]{2}\.)?bing\.com$/, '/search', 'q'], [/^duckduckgo\.com$/, '', 'q'], [/^search\.brave\.com$/, '/search', 'q'],
    [/^ecosia\.org$/, '/search', 'q'], [/^kagi\.com$/, '/search', 'q'], [/^search\.yahoo\.com$/, '/search', 'p'], [/^youtube\.com$/, '/results', 'search_query'],
  ];
  function searchKey(url) {
    let x = url;
    if (typeof url === 'string') { try { x = new URL(url); } catch (_) { return ''; } }
    if (!x.search || !/^\/(?:search|results)?\/?$/.test(x.pathname)) return '';
    const host = x.hostname.replace(/^www\./, '').toLowerCase(), path = x.pathname.replace(/\/+$/, '');
    const e = SEARCHES.find((s) => s[1] === path && s[0].test(host));
    const words = e ? (x.searchParams.get(e[2]) || '').replace(/\s+/g, ' ').trim().toLowerCase() : '';
    if (!words) return '';
    const kind = x.searchParams.get('udm') || x.searchParams.get('tbm') || x.searchParams.get('iax') || '';
    return `${host}|${kind === 'isch' ? '2' : kind}|${words}`;
  }

  // ------------------------------------------------------------- matching
  const isLetter = (c) => (c < 128 ? (c > 96 && c < 123) || (c > 47 && c < 58) || (c > 64 && c < 91) : /[\p{L}\p{N}]/u.test(String.fromCharCode(c)));
  const isWordStart = (s, i) => i === 0 || !isLetter(s.charCodeAt(i - 1));

  // Writing without spaces between words (Chinese, Japanese, Thai…): a word can start anywhere in it.
  const RUNS_ON = /[\u0E00-\u0E7F\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/;
  // Words that are in any sentence: a page doesn't have to have them, and having them says nothing of it.
  const LITTLE = new Set(('a about an and any are as at be been but by can could did do does for from get had has have he her his how i if in into is it its just me my no not of on or our ' +
    'she should so some than that the their them then there these they this to too up us was we were what when where which who why will with would you your').split(' '));
  // Where a word typed is in a text: 2 at its start, 1 where a word starts, 0 inside one (three letters or more: "hub" finds
  // GitHub, but the "i" of "eliminated" isn't the word "i"), -1 nowhere.
  function place(s, tok) {
    let i = s.indexOf(tok);
    if (i <= 0) return i === 0 ? 2 : -1;
    for (let n = 0; i !== -1 && n < 40; n++, i = s.indexOf(tok, i + 1)) if (isWordStart(s, i)) return 1;
    return tok.length > 2 || RUNS_ON.test(tok) ? 0 : -1;
  }

  // Letters in order with others between ("gthb": GitHub, "gcal": Google Calendar): from where a word starts, and on in the same
  // word or to where another starts. How close together they are, 0 to 1; 0 = no match. In a text of any length every word's
  // letters are there somewhere, so only a title's beginning is looked at, and only for letters that go together.
  // (anywhere: in any order of things, for commands after ">", where there's nothing else to find)
  function fuzzyRatio(tok, s, anywhere) {
    let best = 0;
    const end = Math.min(s.length, 100);
    for (let start = s.indexOf(tok[0]); start !== -1 && start + tok.length <= end; start = s.indexOf(tok[0], start + 1)) {
      if (!anywhere && !isWordStart(s, start)) continue;
      let j = start + 1, k = 1, left = false, before = true;
      for (; j < end && k < tok.length && j - start < tok.length * 4; j++) {
        const word = isLetter(s.charCodeAt(j)), starts = word && !before;
        before = word;
        if (!word || starts) left = true;
        if (s[j] === tok[k] && (anywhere || !left || starts)) { k++; left = false; }
      }
      if (k === tok.length) best = Math.max(best, tok.length / (j - start));
    }
    return best;
  }

  // Lowercased title, display address, host and keys, computed once per entry.
  const LONG = 200;
  function prep(o) {
    if (o.key !== undefined) return o;
    const url = o.url || '';
    let x = null;
    try { x = new URL(url); } catch (_) { x = null; }
    if (x) {
      const host = x.hostname.replace(/^www\./, '').toLowerCase();
      let k = x.href.split('#')[0].replace(/^https?:\/\/(www\.)?/, '');
      if (k.endsWith('/')) k = k.slice(0, -1);
      o.key = k;
      o.host = host;
      o.pk = /^https?:$/.test(x.protocol) ? host + x.pathname.replace(/\/+$/, '') : null;
      const sk = searchKey(x);
      if (sk) o.sk = sk;
    } else {
      o.key = url; o.host = ''; o.pk = null;
    }
    o.ul = displayUrl(url).toLowerCase();
    // (a search for a whole page of text has nearly any word in it: what it starts with is what it's about)
    o.tl = (o.title || '').slice(0, LONG).toLowerCase();
    return o;
  }

  // How well what's typed fits an entry, 0 to 1. Every word has to be found, but for the little ones, which only add to it.
  const SORTED = new WeakMap();
  function sorted(tokens) {
    let w = SORTED.get(tokens);
    if (w) return w;
    // (the ones that count first, longest first: what isn't it is out at the first of them)
    const big = tokens.filter((t) => !LITTLE.has(t)).sort((a, b) => b.length - a.length), words = big.length ? big.concat(tokens.filter((t) => LITTLE.has(t))) : tokens;
    w = { words, big: big.length || tokens.length, spare: big.length > 3 ? 0 : 1 };
    SORTED.set(tokens, w);
    return w;
  }
  function matchPrepped(tokens, full, o, fuzzy) {
    if (!tokens.length) return 0;
    const t = o.tl, host = o.host, { words, big, spare } = sorted(tokens);
    // (an address's own words; what's after its "?" is mostly codes, and a page of search results says what it is in its title)
    if (o.up === undefined) { const u = o.ul || '', q = u.indexOf('?'); o.up = o.sk ? host : q < 0 ? u : u.slice(0, q); o.uq = o.sk || q < 0 ? '' : u.slice(q, q + LONG); }
    let sum = 0, all = 0, loose = 0;
    // (every word as it's written first: most entries are out before anything slower is tried)
    for (let n = 0; n < words.length; n++) {
      const tok = words[n], w = n < big ? 1 : 0.25, ti = place(t, tok);
      let best = ti === 2 ? 1 : ti === 1 ? 0.9 : ti === 0 ? 0.65 : 0;
      if (host.startsWith(tok)) best = Math.max(best, 0.95);
      else if (best < 0.6) {
        const ui = place(o.up, tok);
        if (ui >= 0) best = Math.max(best, ui ? 0.6 : 0.45);
        else if (o.uq && tok.length > 2 && place(o.uq, tok) > 0) best = Math.max(best, 0.5);
      }
      if (!best && n < big) { if (!fuzzy || tok.length < 2 || (++loose > spare && fuzzy !== 'any')) return 0; }
      sum += best * w; all += w;
    }
    // (one word of a few may be spelled loosely, not all of a sentence)
    if (loose) for (let n = 0; n < big; n++) {
      const tok = words[n];
      if (place(t, tok) >= 0 || place(o.up, tok) >= 0 || (o.uq && tok.length > 2 && place(o.uq, tok) > 0)) continue;
      const f = Math.max(fuzzyRatio(tok, t, fuzzy === 'any'), fuzzyRatio(tok, host));
      if (!f) return 0;
      sum += 0.15 + 0.3 * f;
    }
    let m = sum / all;
    if (t === full.slice(0, LONG)) m += 0.2;
    else if (full && t.startsWith(full)) m += 0.1;
    return Math.min(1, m);
  }

  // ---------------------------------------------------------------- query
  function parseQuery(raw, L, engines) {
    let q = (raw || '').replace(/^\s+/, '');
    const res = { raw: raw || '', text: '', tokens: [], only: null, engine: null, isUrl: false };
    const prefixes = Object.entries(L.prefixes || {}).filter(([, p]) => p).sort((a, b) => b[1].length - a[1].length);
    for (const [src, pre] of prefixes) {
      if (q.startsWith(pre)) { res.only = src; q = q.slice(pre.length).replace(/^\s+/, ''); break; }
    }
    if (!res.only) {
      const m = q.match(/^(\S+)\s+([\s\S]*)$/);
      if (m) {
        const kw = m[1].toLowerCase();
        const eng = (engines || []).find((e) => e.keyword && e.keyword.toLowerCase() === kw && e.url);
        if (eng) { res.engine = eng; q = m[2]; }
      }
    }
    res.text = q.trim();
    // (without the marks around them: "what's new?")
    res.tokens = res.text.toLowerCase().split(/\s+/).map((w) => w.replace(/^["'“”‘’(]+(?=.)|(?<=[\p{L}\p{N}])["'“”‘’)?!,;:.]+$/gu, '')).filter(Boolean);
    res.isUrl = !res.engine && !res.only && looksLikeUrl(res.text);
    return res;
  }

  // -------------------------------------------------------------- boosts
  const COMPILED = new WeakMap();
  function compiled(L) {
    let c = COMPILED.get(L.boosts || L);
    if (c) return c;
    const b = L.boosts || { domains: [], folders: [] };
    c = {
      domains: (b.domains || []).map((d) => ({ dom: String(d.domain || '').toLowerCase().trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, ''), factor: Number(d.factor) }))
        .filter((d) => d.dom && Number.isFinite(d.factor)),
      folders: (b.folders || []).map((x) => ({ name: String(x.folder || '').toLowerCase().trim(), factor: Number(x.factor) }))
        .filter((x) => x.name && Number.isFinite(x.factor)),
    };
    COMPILED.set(L.boosts || L, c);
    return c;
  }

  function domainFactorHost(h, L) {
    let f = 1;
    for (const d of compiled(L).domains) if (h === d.dom || h.endsWith('.' + d.dom)) f *= d.factor;
    return f;
  }

  function folderFactor(path, L) {
    if (!path || !path.length) return 1;
    const list = compiled(L).folders;
    if (!list.length) return 1;
    const parts = path.map((p) => String(p).toLowerCase());
    let f = 1;
    for (const b of list) if (parts.includes(b.name)) f *= b.factor;
    return f;
  }

  function folderAllowed(b, L) {
    const F = L.bookmarkFolders || { mode: 'all' };
    if (F.mode !== 'selected') return true;
    const ids = (F.ids || []).map(Number);
    return !!(b.ancestors && b.ancestors.some((id) => ids.includes(Number(id))));
  }

  // ---------------------------------------------------------------- picks
  // What you opened from the launcher (or the address bar's list), learned so it comes up first:
  // ctx.picks = { byKey: Map(key -> { n, last, pk }), byInput: Map(what you'd typed -> Map(key -> { n, last })) }.
  // A pick counts as PICK_VISITS visits of the page (you chose it; a visit may be any link), and for what you
  // type, what you picked when you typed the same (or the start of it, or more) is raised (Firefox's
  // "adaptive history", Chrome's shortcuts).
  const PICK_VISITS = 3;
  const PICK_HALF = 864e5 * 30;   // a pick a month old counts half
  function pickOf(key, ctx) { return (key && ctx.picks && ctx.picks.byKey && ctx.picks.byKey.get(key)) || null; }
  // For the text typed: key → how strongly it was picked for that text (0…1).
  function learnedFor(full, ctx) {
    const P = ctx.picks;
    if (!full || !P || !P.byInput || !P.byInput.size) return null;
    const holder = ctx.cache || ctx;
    if (holder._learned && holder._learned.full === full && holder._learned.P === P) return holder._learned.map;
    const now = Date.now();
    const map = new Map();
    for (const [input, keys] of P.byInput) {
      if (!(input.startsWith(full) || full.startsWith(input))) continue;
      const closeness = Math.min(full.length, input.length) / Math.max(full.length, input.length);
      for (const [key, e] of keys) {
        const s = closeness * Math.min(1, Math.log1p(e.n || 0) / Math.log1p(4)) * Math.pow(0.5, Math.max(0, now - (e.last || 0)) / PICK_HALF);
        if (s > (map.get(key) || 0)) map.set(key, s);
      }
    }
    holder._learned = { full, P, map };
    return map;
  }

  // -------------------------------------------------------------- scoring
  // ctx: { bookmarks:[prepped], visitIndex: Map(key -> history entry), tabs:[prepped], tabByKey: Map, commands:[prepped], activeTab: {windowId, wcId},
  //        redirects: Map(bookmark key -> { key, pk } of where opening it ends up), picks (see above) }
  // use: how much a bookmark is used (bookmarkUsage: its page and the pages under it), in place of its
  // own page's history entry. learned: how much it was picked for what's typed (learnedFor).
  function makeScorer(L, ctx) {
    const now = Date.now();
    const wSum = (L.wMatch + L.wVisits + L.wRecency) || 1;
    const sat = Math.log1p(Math.max(1, L.visitsSaturation));
    const half = 864e5 * Math.max(0.1, L.recencyHalfLifeDays);
    const learn = L.learnPicks !== false;
    const wPicks = Number.isFinite(L.wPicks) ? Math.max(0, L.wPicks) : 1;
    return function score(src, m, o, path, fallbackTs, h, use, learned) {
      let vc, ts;
      if (use) { vc = use.visits || 0; ts = use.last || fallbackTs || 0; }
      else {
        if (h === undefined) h = ctx.visitIndex.get(o.key);
        vc = h ? h.visitCount || 0 : 0;
        ts = (h && h.lastVisitTime) || 0;
        const p = learn ? pickOf(o.key, ctx) : null;
        if (p) { vc += PICK_VISITS * (p.n || 0); ts = Math.max(ts, p.last || 0); }
        ts = ts || fallbackTs || 0;
      }
      const v = vc ? Math.min(1, Math.log1p(vc) / sat) : 0;
      const r = ts ? Math.pow(0.5, Math.max(0, now - ts) / half) : 0;
      const base = m * (L.wMatch + L.wVisits * v + L.wRecency * r) / wSum;
      const sw = L.sources[src].weight;
      const df = o.host ? domainFactorHost(o.host, L) : 1;
      const ff = folderFactor(path, L);
      const p = learn && learned ? (use && use.keys ? Math.max(...use.keys.map((k) => learned.get(k) || 0)) : learned.get(o.key) || 0) : 0;
      return { score: base * sw * df * ff * (1 + wPicks * p), breakdown: { m, v, r, sw, df, ff, p } };
    };
  }

  // Each search in the history, all the times it was made together: sk → { own: the one to go back to (the latest that isn't a
  // next page of it), visits, last, keys }.
  function searchesMade(ctx, L) {
    const holder = ctx.cache || ctx, learn = !L || L.learnPicks !== false, was = holder._searches;
    if (was && was.index === ctx.visitIndex && was.size === ctx.visitIndex.size && was.learn === learn) return was.map;
    const map = new Map();
    for (const h of ctx.visitIndex.values()) {
      prep(h);
      if (!h.sk) continue;
      const p = learn ? pickOf(h.key, ctx) : null, n = (h.visitCount || 0) + (p ? PICK_VISITS * (p.n || 0) : 0), last = Math.max(h.lastVisitTime || 0, (p && p.last) || 0);
      const g = map.get(h.sk);
      if (!g) { map.set(h.sk, { own: h, visits: n, last, keys: [h.key] }); continue; }
      g.visits += n; g.last = Math.max(g.last, last); g.keys.push(h.key);
      const next = (o) => /[?&]start=[1-9]/.test(o.url), a = next(h), b = next(g.own);
      if (a === b ? (h.lastVisitTime || 0) > (g.own.lastVisitTime || 0) : b) g.own = h;
    }
    holder._searches = { index: ctx.visitIndex, size: ctx.visitIndex.size, learn, map };
    return map;
  }

  // Results of the sources beyond Waypoint's: a tab you closed, a tab on another computer, a download, a space.
  function closedItem(c, sc) {
    return { type: 'closed', title: c.title || displayUrl(c.url), url: c.url, key: c.key, sk: c.sk, closedId: c.closedId, favicon: c.favicon, when: c.closed, score: sc.score, breakdown: sc.breakdown };
  }
  function remoteItem(r, sc) {
    return { type: 'remote', title: r.title || displayUrl(r.url), url: r.url, key: r.key, sk: r.sk, device: r.device, favicon: r.favicon, score: sc.score, breakdown: sc.breakdown };
  }
  function downloadItem(d, sc) {
    return { type: 'download', title: d.title, url: d.url, path: d.path, downloadId: d.id, state: d.state, exists: d.exists, size: d.size, when: d.time, key: 'dl:' + d.id, score: sc.score, breakdown: sc.breakdown };
  }
  function spaceItem(w, sc) {
    return { type: 'space', title: w.title, spaceId: w.id, icon: w.icon, color: w.color, tabCount: w.tabCount, key: 'space:' + w.id, score: sc.score, breakdown: sc.breakdown };
  }
  // Made ready for matching: a download by its file name and site, a space by its name.
  function prepDownload(d) {
    const o = prep({ url: d.url || '', title: d.filename || '' });
    return Object.assign(o, { key: 'dl:' + d.id, id: d.id, path: d.path || '', state: d.state, exists: d.exists !== false, size: d.total || d.received || 0, time: d.ended || d.started || 0 });
  }
  function prepSpace(w) {
    return { key: 'space:' + w.id, id: w.id, title: String(w.name || ''), tl: String(w.name || '').toLowerCase(), ul: '', host: '', icon: w.icon, color: w.color, tabCount: w.tabCount || 0 };
  }

  function searchLocal(q, L, ctx) {
    if (!q.text || q.engine) return [];
    const S = L.sources;
    const want = (src) => S[src] && S[src].enabled && S[src].max > 0 && (!q.only || q.only === src);
    const full = q.text.toLowerCase();
    const score = makeScorer(L, ctx);
    const learned = L.learnPicks !== false ? learnedFor(full, ctx) : null;
    const out = [];

    if (want('bookmarks')) {
      for (const b of ctx.bookmarks) {
        if (!folderAllowed(b, L)) continue;
        const m = matchPrepped(q.tokens, full, prep(b), L.fuzzy);
        if (!m) continue;
        // (a bookmark counts as used whenever its site is: its own page, the pages under it, and where it
        // sends you; not just the one address saved in it)
        const sc = score('bookmarks', m, b, b.path, b.dateAdded, undefined, bookmarkUsage(b, ctx, L), learned);
        out.push({ type: 'bookmark', title: b.title || displayUrl(b.url), url: b.url, key: b.key, sk: b.sk, folder: b.path, bookmarkId: b.id, favicon: b.favicon, bookmarked: true, score: sc.score, breakdown: sc.breakdown });
      }
    }
    if (want('history')) {
      let made = null;
      for (const h of ctx.visitIndex.values()) {
        const m = matchPrepped(q.tokens, full, prep(h), L.fuzzy);
        if (!m) continue;
        // (a search made several times is one result, as used as all of them)
        const g = h.sk ? (made || (made = searchesMade(ctx, L))).get(h.sk) : null;
        if (g && g.own !== h) continue;
        const sc = score('history', m, h, null, h.lastVisitTime, h, g && g.keys.length > 1 ? g : undefined, learned);
        out.push({ type: 'history', title: h.title || displayUrl(h.url), url: h.url, key: h.key, sk: h.sk, favicon: h.favicon, score: sc.score, breakdown: sc.breakdown });
      }
    }
    if (want('tabs')) {
      for (const t of ctx.tabs) {
        const m = matchPrepped(q.tokens, full, prep(t), L.fuzzy);
        if (!m) continue;
        const sc = score('tabs', m, t, null, t.lastActive, undefined, undefined, learned);
        out.push({ type: 'tab', title: t.title || displayUrl(t.url), url: t.url, key: t.key, sk: t.sk, tab: t.ref, favicon: t.favicon, score: sc.score, breakdown: sc.breakdown });
      }
    }
    // Tabs you closed (a pick reopens one with its back and forward): ranked as the page, from when it closed.
    if (want('closed')) {
      for (const c of ctx.closed || []) {
        const m = matchPrepped(q.tokens, full, c, L.fuzzy);
        if (!m) continue;
        const h = ctx.visitIndex.get(c.key);
        const sc = score('closed', m, c, null, c.closed, undefined, { visits: h ? h.visitCount || 0 : 0, last: Math.max(c.closed || 0, (h && h.lastVisitTime) || 0) }, learned);
        out.push(closedItem(c, sc));
      }
    }
    // Tabs open on your other computers (sync): ranked as the page, from when that computer last said.
    if (want('remote')) {
      for (const r of ctx.remote || []) {
        const m = matchPrepped(q.tokens, full, r, L.fuzzy);
        if (!m) continue;
        const h = ctx.visitIndex.get(r.key);
        const sc = score('remote', m, r, null, r.updated, undefined, { visits: h ? h.visitCount || 0 : 0, last: Math.max(r.updated || 0, (h && h.lastVisitTime) || 0) }, learned);
        out.push(remoteItem(r, sc));
      }
    }
    // Downloads: by file name (and the site it came from), the newest first.
    if (want('downloads')) {
      for (const d of ctx.downloads || []) {
        const m = matchPrepped(q.tokens, full, d, L.fuzzy);
        if (!m) continue;
        const sc = score('downloads', m, d, null, d.time, undefined, { visits: 0, last: d.time }, learned);
        out.push(downloadItem(d, sc));
      }
    }
    // This window's other spaces, by name: like commands, they wait for nothing.
    if (want('spaces')) {
      const base = L.wMatch / ((L.wMatch + L.wVisits + L.wRecency) || 1);
      for (const w of ctx.spaces || []) {
        const m = matchPrepped(q.tokens, full, w, L.fuzzy);
        if (!m) continue;
        const sc = m * L.sources.spaces.weight * base;
        out.push(spaceItem(w, { score: sc, breakdown: { m, v: 0, r: 0, sw: L.sources.spaces.weight, df: 1, ff: 1, p: 0 } }));
      }
    }
    // Mixed in with everything else, commands rank like a page you've never visited and wait for
    // two typed characters; after the ">" prefix they're all there is.
    const palette = q.only === 'commands';
    if (want('commands') && (palette || full.replace(/\s+/g, '').length >= 2)) {
      const base = palette ? 2 : L.wMatch / ((L.wMatch + L.wVisits + L.wRecency) || 1);
      const wPicks = Number.isFinite(L.wPicks) ? Math.max(0, L.wPicks) : 1;
      for (const c of ctx.commands) {
        const m = matchPrepped(q.tokens, full, palette && c.palette ? c.palette : c, palette && L.fuzzy ? 'any' : L.fuzzy);
        if (!m) continue;
        // (among everything else, a command its letters are only scattered through isn't what was meant: "exa"
        // brought up "Next tab" and "Split view with the next tab". After ">", every match counts)
        if (!palette && m < 0.37) continue;
        // (a command you run from here comes up first for what you typed to find it)
        const p = learned ? learned.get('cmd:' + c.id) || 0 : 0;
        // (a macro's whole name is as good as its key: nothing comes before it)
        const s = c.macro && full === c.tl ? 1000 : m * L.sources.commands.weight * base * (1 + wPicks * p) * (c.macro ? 2 : 1);
        out.push({ type: 'command', title: c.title, command: c.id, category: c.category, keys: c.keys, key: 'cmd:' + c.id, score: s, breakdown: { m, v: 0, r: 0, sw: L.sources.commands.weight, df: 1, ff: 1, p } });
      }
    }
    return out;
  }

  function wantsSuggestions(q, L) {
    const S = L.sources.suggestions;
    return !!(q.text && S && S.enabled && S.max > 0 && (!q.only || q.only === 'suggestions') && !q.isUrl);
  }

  // ---------------------------------------------------------------- rank
  function rank(q, L, local, suggestions, ctx, defaultEngine) {
    const S = L.sources;
    const engine = q.engine || defaultEngine;
    const engineTpl = engine.url, engineName = engine.name;

    // Merge duplicates by URL (a search made again: by what was searched for); the best-scoring copy wins and inherits flags.
    const byUrl = new Map();
    for (const it of local) {
      if (it.score < L.minScore || (it.breakdown && (it.breakdown.df === 0 || it.breakdown.ff === 0))) continue;
      const k = it.sk || it.key || normUrl(it.url);
      const prev = byUrl.get(k);
      if (!prev) { byUrl.set(k, it); continue; }
      const win = prev.score >= it.score ? prev : it;
      const lose = win === prev ? it : prev;
      win.bookmarked = !!(win.bookmarked || lose.bookmarked);
      if (!win.tab && lose.tab) win.tab = lose.tab;
      win.folder = win.folder || lose.folder;
      win.favicon = win.favicon || lose.favicon;
      byUrl.set(k, win);
    }

    const counts = { bookmark: 0, history: 0, tab: 0, command: 0, closed: 0, remote: 0, download: 0, space: 0 };
    const cap = (src) => (S[src] ? S[src].max : 0);
    const caps = { bookmark: S.bookmarks.max, history: S.history.max, tab: S.tabs.max, command: q.only === 'commands' ? 50 : S.commands.max,
      closed: cap('closed'), remote: cap('remote'), download: cap('downloads'), space: cap('spaces') };
    const merged = [...byUrl.values()].sort((a, b) => b.score - a.score).filter((it) => {
      if (counts[it.type] >= caps[it.type]) return false;
      counts[it.type]++;
      return true;
    });

    // Results already open in a tab switch to it.
    if (ctx && ctx.tabByKey) {
      for (const it of merged) {
        if (!it.tab && it.type !== 'command' && it.type !== 'download' && it.type !== 'space') {
          const t = ctx.tabByKey.get(it.key || normUrl(it.url)) || (it.sk && ctx.tabByKey.get('search ' + it.sk));
          if (t && !(ctx.activeTab && t.ref.wcId === ctx.activeTab.wcId)) it.tab = t.ref;
        }
      }
    }

    const sugg = [];
    if (wantsSuggestions(q, L)) {
      const seen = new Set([q.text.toLowerCase()]);
      for (const str of suggestions || []) {
        const key = String(str).toLowerCase().trim();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        if (sugg.length >= S.suggestions.max) break;
        const m = Math.max(0, 1 - sugg.length * L.suggestionDecay);
        const sc = m * S.suggestions.weight;
        if (sc < L.minScore) continue;
        sugg.push({ type: 'suggestion', title: str, query: str, url: fillTemplate(engineTpl, str), engineName, score: sc, breakdown: { m, v: 0, r: 0, sw: S.suggestions.weight, df: 1, ff: 1 } });
      }
    }

    let list = merged.concat(sugg).sort((a, b) => b.score - a.score).slice(0, q.only === 'commands' ? 50 : L.maxResults);
    if (!q.text && !q.engine) return list;
    // A sum or a conversion's answer (shared/calc.js, worked out by the caller): first, whatever else matches.
    // The rest of it (the same in decimals; a curve's foci) comes under it, a line each: more, with a label.
    const given = ctx && ctx.answer;
    const answers = given ? [{ type: 'answer', title: given.text, copy: given.copy, kind: given.kind, note: given.note || '', asked: given.asked || q.text, graph: !!given.draw, query: q.text, key: 'answer:' + q.text, score: Infinity },
      ...(given.more || []).map((m, i) => ({ type: 'answer', detail: true, label: m.label, title: m.text, copy: m.copy, kind: given.kind, note: m.note || '', query: q.text, key: `answer:${q.text}:${i}`, score: Infinity }))] : [];
    if (q.only === 'answers') return answers;

    if (q.engine) {
      list = sugg.slice(0, L.maxResults);
      list.unshift({ type: 'engine', title: q.text, query: q.text, url: q.text ? fillTemplate(engineTpl, q.text) : null, engineName, score: Infinity });
      return list;
    }
    if (q.only === 'commands') return list;
    if (!q.only) list.unshift(...answers);
    const searchRow = { type: 'search', title: q.text, query: q.text, url: fillTemplate(engineTpl, q.text), engineName, score: 0 };
    let pos;
    if (q.only && q.only !== 'suggestions') pos = list.length;
    else if (L.searchRowPosition === 'top') pos = 0;
    else if (L.searchRowPosition === 'bottom') pos = list.length;
    else {
      pos = 0;
      while (pos < list.length && list[pos].type !== 'suggestion' && list[pos].score >= L.autoThreshold) pos++;
    }
    // (after the answer, if there's one)
    list.splice(q.only ? pos : Math.max(answers.length, pos), 0, searchRow);
    const named = list.findIndex((it) => it.type === 'command' && it.score === 1000);
    if (named > 0) list.unshift(...list.splice(named, 1));
    // ("12.5/4" could be an address too: after its answer)
    if (q.isUrl) list.splice(q.only ? 0 : answers.length, 0, { type: 'url', title: displayUrl(toUrl(q.text)), url: toUrl(q.text), score: Infinity });
    return list;
  }

  // -------------------------------------------------------- empty state
  function subtreeVisits(ctx) {
    const holder = ctx.cache || ctx;
    if (holder._subtree && holder._subtree.index === ctx.visitIndex && holder._subtree.size === ctx.visitIndex.size) return holder._subtree.map;
    const map = new Map();
    for (const h of ctx.visitIndex.values()) {
      const key = h.pk !== undefined ? h.pk : pathKey(h.url);
      if (!key) continue;
      const vc = h.visitCount || 0, last = h.lastVisitTime || 0;
      const parts = key.split('/');
      let acc = '';
      for (let i = 0; i < parts.length; i++) {
        acc = i === 0 ? parts[0] : acc + '/' + parts[i];
        const e = map.get(acc);
        if (e) { e.visits += vc; if (last > e.last) e.last = last; }
        else map.set(acc, { visits: vc, last });
      }
    }
    holder._subtree = { index: ctx.visitIndex, size: ctx.visitIndex.size, map };
    return map;
  }

  // Visits to a bookmark and every page under it; bookmarks with a query string count only themselves.
  // A bookmark whose address sends you somewhere else (a sign-in, mail.example.com → its inbox) counts
  // the visits there too (ctx.redirects: noted as you open it).
  function usageAt(key, pk, exact, ctx, picks) {
    let u = { visits: 0, last: 0 };
    if (!exact && pk) {
      const e = subtreeVisits(ctx).get(pk);
      if (e) u = { visits: e.visits, last: e.last };
    }
    if (!u.visits && !u.last) {
      const h = key && ctx.visitIndex.get(key);
      if (h) u = { visits: h.visitCount || 0, last: h.lastVisitTime || 0 };
    }
    if (picks) {
      // (opened from here: its own page, or a page under it, such as the tab it's open in)
      const p = !exact && pk ? subtreePicks(ctx).get(pk) : pickOf(key, ctx);
      if (p) u = { visits: u.visits + PICK_VISITS * p.n, last: Math.max(u.last, p.last) };
    }
    return u;
  }
  function bookmarkUsage(b, ctx, L) {
    prep(b);
    const picks = !L || L.learnPicks !== false;
    const exact = /\?./.test((b.url || '').split('#')[0]);
    const u = usageAt(b.key, b.pk, exact, ctx, picks);
    const to = ctx.redirects && ctx.redirects.get(b.key);
    // (unless it ends up somewhere already counted: under the bookmark's own address)
    if (to && to.key !== b.key && !(b.pk && to.pk && !exact && (to.pk === b.pk || to.pk.startsWith(b.pk + '/')))) {
      const v = usageAt(to.key, to.pk, exact, ctx, picks);
      return { visits: u.visits + v.visits, last: Math.max(u.last, v.last) };
    }
    return u;
  }
  // Picks of each page and every page under it, by path ("github.com/me" holds picks of github.com/me/repo).
  function subtreePicks(ctx) {
    const holder = ctx.cache || ctx;
    const P = ctx.picks && ctx.picks.byKey;
    if (!P || !P.size) return new Map();
    if (holder._subPicks && holder._subPicks.P === P && holder._subPicks.size === P.size) return holder._subPicks.map;
    const map = new Map();
    for (const e of P.values()) {
      if (!e.pk) continue;
      const parts = e.pk.split('/');
      let acc = '';
      for (let i = 0; i < parts.length; i++) {
        acc = i === 0 ? parts[0] : acc + '/' + parts[i];
        const x = map.get(acc);
        if (x) { x.n += e.n || 0; if ((e.last || 0) > x.last) x.last = e.last || 0; }
        else map.set(acc, { n: e.n || 0, last: e.last || 0 });
      }
    }
    holder._subPicks = { P, size: P.size, map };
    return map;
  }

  function emptyState(L, ctx) {
    const n = L.maxResults;
    const mode = L.emptyState;
    const withTab = (it) => {
      const t = ctx.tabByKey && (ctx.tabByKey.get(it.key || normUrl(it.url)) || (it.sk && ctx.tabByKey.get('search ' + it.sk)));
      if (t && !(ctx.activeTab && t.ref.wcId === ctx.activeTab.wcId)) it.tab = t.ref;
      return it;
    };
    if (mode === 'tabs') {
      return ctx.tabs.filter((t) => !(ctx.activeTab && t.ref.wcId === ctx.activeTab.wcId))
        .sort((a, b) => (b.lastActive || 0) - (a.lastActive || 0)).slice(0, n)
        .map((t) => ({ type: 'tab', title: t.title || displayUrl(t.url), url: t.url, key: t.key, tab: t.ref, favicon: t.favicon, score: 0 }));
    }
    if (mode === 'history') {
      const seen = new Set(), once = (h) => !prep(h).sk || (!seen.has(h.sk) && !!seen.add(h.sk));
      return [...ctx.visitIndex.values()].sort((a, b) => (b.lastVisitTime || 0) - (a.lastVisitTime || 0)).filter(once).slice(0, n)
        .map((h) => withTab({ type: 'history', title: h.title || displayUrl(h.url), url: h.url, key: h.key, sk: h.sk, favicon: h.favicon, score: 0 }));
    }
    if (mode === 'bookmarks') {
      const firsts = new Map();
      for (const b of ctx.bookmarks) {
        prep(b);
        if (!(folderAllowed(b, L) && (!b.host || domainFactorHost(b.host, L) !== 0) && folderFactor(b.path, L) !== 0)) continue;
        const prev = firsts.get(b.key);
        if (!prev || (b.dateAdded || 0) < (prev.dateAdded || 0)) firsts.set(b.key, b);
      }
      return [...firsts.values()]
        .map((b) => { const u = bookmarkUsage(b, ctx, L); return { b, u, w: u.visits * (b.host ? domainFactorHost(b.host, L) : 1) * folderFactor(b.path, L) }; })
        .sort((a, b) => b.w - a.w || b.u.last - a.u.last || (b.b.dateAdded || 0) - (a.b.dateAdded || 0))
        .slice(0, n)
        .map(({ b, u }) => withTab({ type: 'bookmark', title: b.title || displayUrl(b.url), url: b.url, key: b.key, folder: b.path, bookmarkId: b.id, favicon: b.favicon, bookmarked: true, score: 0, visits: u.visits }));
    }
    return [];
  }

  // Before anything is typed: what the launcher setting asks for, and, when that's empty (no bookmarks
  // yet, say), recent tabs and then recent history, so there's always something useful to pick.
  function startState(L, ctx) {
    if (L.emptyState === 'none') return [];
    let list = emptyState(L, ctx);
    for (const mode of ['tabs', 'history']) {
      if (list.length >= Math.min(4, L.maxResults) || mode === L.emptyState) continue;
      const seen = new Set(list.map((it) => it.key));
      list = list.concat(emptyState(Object.assign({}, L, { emptyState: mode }), ctx).filter((it) => !seen.has(it.key)));
    }
    return list.slice(0, L.maxResults);
  }

  // A source prefix with nothing after it ("> ", "% "…): everything from that source, in a useful order.
  function browse(only, L, ctx) {
    if (only === 'commands') {
      return ctx.commands.map((c) => ({ type: 'command', title: c.title, command: c.id, category: c.category, keys: c.keys, key: 'cmd:' + c.id, score: 0 }));
    }
    if (only === 'tabs' || only === 'history' || only === 'bookmarks') {
      return emptyState(Object.assign({}, L, { emptyState: only, maxResults: 50 }), ctx);
    }
    const none = { score: 0, breakdown: null };
    if (only === 'closed') return (ctx.closed || []).slice().sort((a, b) => (b.closed || 0) - (a.closed || 0)).slice(0, 50).map((c) => closedItem(c, none));
    if (only === 'remote') return (ctx.remote || []).slice(0, 50).map((r) => remoteItem(r, none));
    if (only === 'downloads') return (ctx.downloads || []).slice().sort((a, b) => b.time - a.time).slice(0, 50).map((d) => downloadItem(d, none));
    if (only === 'spaces') return (ctx.spaces || []).map((w) => spaceItem(w, none));
    return [];
  }

  return {
    hostOf, normUrl, bareUrl, displayUrl, pathKey, looksLikeUrl, toUrl, fillTemplate, searchedFor, searchKey,
    prep, prepDownload, prepSpace, matchPrepped, fuzzyRatio, parseQuery, searchLocal, wantsSuggestions, rank, emptyState, startState, browse,
    bookmarkUsage, folderAllowed, domainFactorHost, folderFactor, learnedFor, PICK_VISITS,
  };
});
