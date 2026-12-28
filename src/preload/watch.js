// Pages you watch, the part in the page (main/watch.js runs it there, in a world of Bifrost's own): pointing at a part of it,
// finding that part again in a page loaded afresh, what the page says as lines, and lighting up what's different in it. The
// page isn't changed and hears nothing of it. Used in your tab while you pick, and in the page Bifrost loads out of sight.
(function watch() {
  if (globalThis.__bifrostWatch) return true;
  const OFF = '\u0001';   // (after a line: a button that can't be pressed. shared/watch-text.js)
  const SKIP = new Set(['script', 'style', 'noscript', 'template', 'head', 'link', 'meta', 'title', 'svg', 'math', 'canvas', 'video', 'audio', 'object', 'embed', 'datalist', 'map']);
  const isEl = (n) => !!n && n.nodeType === 1;
  const tidy = (s) => String(s || '').replace(/[\s\u200b\ufeff]+/g, ' ').trim();
  const styleOf = (e) => (e.ownerDocument.defaultView || window).getComputedStyle(e);

  // ---- the page as it's shown: through web components and frames of the site's own
  function frameDoc(e) { try { return e.localName === 'iframe' || e.localName === 'frame' ? e.contentDocument : null; } catch { return null; } }
  function kids(e) {
    if (e.localName === 'slot') { const a = e.assignedNodes({ flatten: true }); return a.length ? a : [...e.childNodes]; }
    if (e.shadowRoot) return [...e.shadowRoot.childNodes];
    if (e.localName === 'iframe' || e.localName === 'frame') { const d = frameDoc(e); return d && d.body ? [d.body] : []; }
    if (e.localName === 'details' && !e.open) return [...e.children].filter((c) => c.localName === 'summary').slice(0, 1);
    return [...e.childNodes];
  }
  function up(n) {
    if (n.assignedSlot) return n.assignedSlot;
    const p = n.parentNode;
    if (!p) return null;
    if (p.nodeType === 11) return p.host || null;
    if (p.nodeType === 9) { try { return p.defaultView && p.defaultView.frameElement; } catch { return null; } }
    return p;
  }
  // (put out of sight, but there for screen readers: 1px, clipped, or far off to the side)
  function tucked(e, cs) {
    if (cs.position !== 'absolute' && cs.position !== 'fixed') return false;
    if (e.offsetWidth <= 1 && e.offsetHeight <= 1) return true;
    if (/rect\((0|1)(px)?[, ]+(0|1)/.test(cs.clip) || /inset\((50|100)%/.test(cs.clipPath)) return true;
    const r = e.getBoundingClientRect();
    return r.right < -500 || (r.bottom + (e.ownerDocument.defaultView.scrollY || 0)) < -500;
  }
  const gone = (e, cs) => cs.display === 'none' || cs.contentVisibility === 'hidden' || ((cs.overflowX !== 'visible' || cs.overflowY !== 'visible') && cs.display !== 'contents' && !cs.display.startsWith('table') && cs.display !== 'inline' && (e.offsetHeight < 2 || e.offsetWidth < 2) && e.localName !== 'body' && e.localName !== 'html');

  // ---- a name for where a line is, the same each time the page is loaded
  // Names a site gives things, not ones its tools make up afresh with every release, or that come and go with what you do.
  // (nor ones that only say how it looks: flex, mt-4, text-sm)
  const LOOKS = /^(?:(?:inline-)?(?:flex|grid|block|table)|inline|hidden|contents|relative|absolute|fixed|sticky|static|container|clearfix|truncate|uppercase|lowercase|capitalize|italic|underline|antialiased|sr-only|visually-hidden|group|peer|(?:w|h|m[trblxyse]?|p[trblxyse]?|gap|space|size|text|font|bg|border|rounded|shadow|items|justify|self|content|place|leading|tracking|overflow|z|top|left|right|bottom|inset|max|min|col|row|order|basis|grow|shrink|flex|grid|opacity|transition|duration|delay|ease|cursor|select|ring|fill|stroke|align|float|d|g|gx|gy|fs|fw|lh)-.+)$/;
  const named = (s) => typeof s === 'string' && !LOOKS.test(s) && s.length > 1 && s.length < 60 && !/\d{3,}|^\d/.test(s) && !/^(css|sc|jsx|svelte|emotion|chakra|styled|r|jss|tw)-/.test(s) && !/[a-z]\d[a-z]|\d[a-z]\d/i.test(s) && !/[a-z]{2}[A-Z][a-z]?[A-Z][a-z]?[A-Z]/.test(s) && !/__[A-Za-z0-9_-]{5,}$/.test(s)
    && !(/^_?[A-Za-z0-9]{5,10}$/.test(s) && !/[aeiouy]/i.test(s)) && !/^(is|has|js)-|(^|[-_])(active|open|opened|show|shown|visible|hover|focus|selected|loaded|loading|current|expanded|collapsed|disabled|even|odd|first|last|new|old|unread|read)$/i.test(s) && !/[:[\]/!@]/.test(s);
  // (one of many made alike isn't a name for it: story_kqwn, story_pmdt)
  const oneOfMany = (e) => { const m = /^(.*[a-z][_:.-])[^_:.-]+$/i.exec(e.id); return !!m && [e.previousElementSibling, e.nextElementSibling].some((s) => s && s.localName === e.localName && s.id !== e.id && s.id.startsWith(m[1])); };
  const nameCache = new WeakMap();
  function nameOf(e) {
    let n = nameCache.get(e);
    if (n == null) {
      const id = e.id && named(e.id) && !oneOfMany(e) ? '#' + e.id : '', c = id ? '' : [...e.classList].find(named);
      n = e.localName + id + (c ? '.' + c : '');
      nameCache.set(e, n);
    }
    return n;
  }
  const placeCache = new WeakMap();
  function placeOf(e) {
    let p = placeCache.get(e);
    if (p == null) {
      const out = [];
      for (let n = e, i = 0; isEl(n) && i < 5 && n.localName !== 'body' && n.localName !== 'html'; n = up(n), i++) out.unshift(nameOf(n));
      p = out.join('>') || e.localName;
      placeCache.set(e, p);
    }
    return p;
  }

  // ---- what it says, as lines: what's on a line of its own on the page is one here; a table's row is one, its cells apart
  const MOST = 5000, LONGEST = 2000;
  function read(root, most = MOST) {
    const lines = [], at = [], places = [], index = new Map(), els = [];
    let cur = '', bare = '', curEl = null, size = 0, cells = null, lastSize = 0, full = false;
    const plain = [];   // (what isn't struck through: of a price that was and one that is, the one that is)
    const place = (e) => { const p = placeOf(e); let i = index.get(p); if (i == null) { i = places.length; places.push(p); index.set(p, i); } return i; };
    const flush = () => {
      const t = tidy(cur), b = tidy(bare).slice(0, LONGEST), e = curEl;
      cur = ''; bare = ''; lastSize = 0; curEl = null;
      if (!t || !e || full) return;
      if (cells) cells.push({ t, b, e }); else put(t, b, e);
    };
    const put = (t, b, e) => {
      // (a page of data in one line, a chapter in one paragraph: a line for each thing it says)
      if (t.length > LONGEST) { for (const s of t.split(/(?<=[.!?;,}\]])\s*/)) if (s && !full) put(s.slice(0, LONGEST), '', e); if (b) plain.push(b); return; }
      if (lines.length >= most || size > 600000) { full = true; return; }
      lines.push(t); at.push(place(e)); els.push(e); size += t.length;
      if (b) plain.push(b);
    };
    const add = (text, e, cs, struck) => {
      // (an icon written as its name in a font of them, or as a sign of its own)
      if (/icon|symbol|awesome|glyph/i.test(cs.fontFamily.split(',')[0])) return;
      text = text.replace(/[\ue000-\uf8ff]/g, '');
      // (text kept as it was written, a file of it say, has lines of its own)
      if (text.includes('\n') && /^(?:pre|break-spaces)/.test(cs.whiteSpace)) { text.split('\n').forEach((s, i) => { if (i) flush(); if (s) add(s, e, cs, struck); }); return; }
      if (!/\S/.test(text)) { space(); return; }
      const px = parseFloat(cs.fontSize) || 16;
      // (cents set small after the price: $129⁹⁹)
      if (/^\s*\d{2}\s*$/.test(text) && /\d$/.test(cur) && !/[.,]\d*$/.test(cur.split(/\s/).pop()) && (cs.verticalAlign === 'super' || cs.verticalAlign === 'text-top' || (lastSize && px <= lastSize * 0.72))) { cur += '.'; if (!struck) bare += '.'; }
      cur += text;
      if (!struck) bare += text; else if (bare) bare += ' ';
      lastSize = px;
      if (!curEl) curEl = block(e);
    };
    const space = () => { if (cur && !/\s$/.test(cur)) cur += ' '; if (bare && !/\s$/.test(bare)) bare += ' '; };
    // (a price in pieces, each a box of its own right next to the other: one thing all the same)
    const joined = (e) => {
      if (e.childElementCount < 2 || e.childElementCount > 8 || e.textContent.length > 60 || !/\d/.test(e.textContent)) return false;
      let last = null;
      for (const c of e.children) {
        if (!/\S/.test(c.textContent) || tucked(c, styleOf(c))) continue;
        const g = c.ownerDocument.createRange();
        g.selectNodeContents(c);
        const r = g.getBoundingClientRect();
        if (!r.width) continue;
        if (last && (r.left - last.right > 4 || r.left < last.left || r.top > last.bottom || r.bottom < last.top)) return false;
        last = r;
      }
      return !!last;
    };
    const block = (e) => { let n = e; for (let i = 0; i < 12 && isEl(n); i++) { const d = styleOf(n).display; if (d !== 'inline' && d !== 'contents') return n; const p = up(n); if (!isEl(p)) return n; n = p; } return n; };
    const walk = (e, struck, hidden, piece = false) => {
      if (full) return;
      const tag = e.localName;
      if (SKIP.has(tag)) return;
      const cs = styleOf(e);
      if (gone(e, cs)) return;
      if (tag === 'br' || tag === 'hr') { flush(); return; }
      hidden = cs.visibility !== 'visible';
      struck = struck || cs.textDecorationLine.includes('line-through') || tag === 'del' || tag === 's' || tag === 'strike';
      if (tag === 'input' || tag === 'select' || tag === 'textarea') {
        if (hidden) return;
        const type = (e.type || '').toLowerCase();
        let v = '';
        if (/^(submit|button|reset)$/.test(type)) v = e.value;
        else if (tag === 'select' && e.selectedOptions && e.selectedOptions[0] && (e === root || root.contains(e) && root !== document.body)) v = e.selectedOptions[0].textContent;
        else if (e === root && type !== 'password') v = e.value;
        if (v && /\S/.test(v)) { flush(); curEl = e; cur = bare = v; if (e.disabled) cur = tidy(cur) + OFF; flush(); }
        return;
      }
      const d = cs.display, inline = d === 'inline' || d === 'contents' || d.startsWith('ruby'), boxed = d.startsWith('inline-');
      const button = tag === 'button' || e.getAttribute('role') === 'button';
      // (a point or a sign put in its place in the middle of a line is part of it: Amazon's $258.00)
      if (cs.position === 'absolute' && !button && cur && !/\s$/.test(cur) && /^[^\p{L}\d]{1,2}$/u.test(e.textContent)) piece = true;
      const own = (!inline && !boxed && !piece) || button;   // (a button says something of its own)
      const pieces = /flex|grid/.test(d) && joined(e);
      const row = d === 'table-row' && !cells;
      if (own) flush();
      else if (boxed && cur && !/\s$/.test(cur) && !(/[\d.,$\u20ac\u00a3\u00a5\u20b9]$/.test(cur) && /^\s*[\d.,%$\u20ac\u00a3\u00a5\u20b9]/.test(e.textContent || ''))) space();
      const press = button && (e.disabled || e.getAttribute('aria-disabled') === 'true');
      if (row) cells = [];
      const before = row ? cells : null;
      const list = kids(e);
      // (said twice, once for the eye and once for screen readers: once here, the whole of it)
      let spoken = null;
      if (list.length > 1 && list.some((c) => isEl(c) && c.getAttribute('aria-hidden') === 'true')) spoken = list.find((c) => isEl(c) && !SKIP.has(c.localName) && c.getAttribute('aria-hidden') !== 'true' && /\S/.test(c.textContent || '') && tucked(c, styleOf(c))) || null;
      const start = lines.length;
      let cell = -1;
      for (const c of list) {
        if (c.nodeType === 3) { if (!hidden) add(c.nodeValue, e, cs, struck); continue; }
        if (!isEl(c)) continue;
        if (spoken) { if (c === spoken) add(c.textContent, e, cs, struck); if (c === spoken || c.getAttribute('aria-hidden') === 'true') continue; }
        if (row) { cell++; const n = cells.length; walk(c, struck, hidden); flush(); for (let i = n; i < cells.length; i++) cells[i].c = cell; continue; }
        if (tucked(c, styleOf(c)) && !SKIP.has(c.localName)) continue;
        walk(c, struck, hidden, pieces || (piece && d === 'block'));
      }
      if (row) {
        flush();
        cells = null;
        // (a row of a table that lays out the page has whole parts of it for cells: each its own lines)
        const by = new Map();
        for (const x of before) by.set(x.c, (by.get(x.c) || []).concat(x));
        const total = before.reduce((n, x) => n + x.t.length, 0);
        if (before.length && total <= 500 && [...by.values()].every((l) => l.length <= 4)) put([...by.values()].map((l) => l.map((x) => x.t).join(' ')).join('\t'), before.map((x) => x.b).filter(Boolean).join(' '), e);
        else for (const x of before) put(x.t, x.b, x.e);
      } else if (own || d === 'table-cell') flush();
      else if (boxed && cur && !/\s$/.test(cur) && !/[\d.,$\u20ac\u00a3\u00a5\u20b9]$/.test(cur)) space();
      if (press && own && !cells && lines.length > start && !lines[lines.length - 1].endsWith(OFF)) lines[lines.length - 1] += OFF;
      else if (press && cur && !cur.endsWith(OFF)) cur = cur.trimEnd() + OFF;
    };
    if (root && root.isConnected) walk(root, false, false);
    flush();
    return { lines, at, places, plain: plain.join('\n'), els };
  }

  // A whole page, without what a shop or a paper puts beside it, other things each time: "Recommended for you", "Customers
  // also bought", "Most read". (Not when that's most of the page: then it's what the page is.)
  const BESIDE = /^(?:you (?:may|might) (?:also )?(?:like|love|enjoy|be interested)|you['\u2019]?ll (?:also )?love|(?:customers|people|shoppers|others|readers|viewers|guests)\b.{0,40}\b(?:also|frequently|buy|bought|viewed|loved)\b|what (?:other items|others are|customers)\b|(?:recommended|suggested|sponsored|related|trending|similar|more like this|recently viewed|keep shopping|inspired by|frequently bought|based on your|picked for you|just for you|top picks|most (?:read|popular|viewed|watched)|popular (?:right )?now|featured (?:products|items|deals)|best ?sellers|products related|explore (?:more|related)|compare (?:with )?similar|from our (?:advertisers|partners|sponsors)|advertisement|today['\u2019]?s deals|deals (?:for you|related)|more (?:from|to (?:explore|love|read|consider)|items|stories))\b)/i;
  function whole() {
    const r = read(document.body || document.documentElement);
    let boxes = [];
    for (const e of document.querySelectorAll('h2,h3,h4,h5,h6,[role="heading"],[class*="title" i],[class*="header" i],[class*="heading" i]')) {
      if (e.childElementCount > 4 || e.textContent.length > 300) continue;
      const t = tidy(e.textContent);
      if (!t || t.length > 90 || !BESIDE.test(t)) continue;
      let box = null;
      for (let n = e.parentElement, i = 0; n && i < 7 && !/^(body|html|main|article|table|form)$/.test(n.localName); n = n.parentElement, i++) { box = n; if (n.getElementsByTagName('a').length >= 3 || tidy(n.textContent).length > t.length + 120) break; }
      if (box && !boxes.some((b) => b.contains(box))) boxes.push(box);
    }
    if (!boxes.length) return r;
    boxes = boxes.filter((b) => r.els.filter((e) => b.contains(e)).length <= r.els.length * 0.5);
    const keep = r.els.map((e) => !boxes.some((b) => b.contains(e))), only = (l) => l.filter((_, i) => keep[i]);
    return Object.assign(r, { lines: only(r.lines), at: only(r.at), els: only(r.els) });
  }

  // The pictures in a part, by where they're from (what's after a ? is often made up afresh each time).
  function pictures(root) {
    const out = [];
    const where = (u) => { try { const x = new URL(u, location.href); return x.protocol === 'data:' ? 'data:' + u.length + ':' + u.slice(-40) : x.origin + x.pathname; } catch { return ''; } };
    const look = (e) => {
      if (out.length >= 20 || !isEl(e)) return;
      if (e.localName === 'img' && e.getClientRects().length) out.push(where(e.currentSrc || e.src));
      const bg = /url\("([^"]+)"\)/.exec(styleOf(e).backgroundImage || '');
      if (bg) out.push(where(bg[1]));
      for (const c of kids(e)) if (isEl(c)) look(c);
    };
    look(root);
    return out.filter(Boolean);
  }

  // ---- naming a part, so it's found again in a page loaded afresh
  const esc = (s) => CSS.escape(s);
  const words = (e, max = 200) => tidy(read(e, 12).lines.join(' ').replace(/[\t\u0001]/g, ' ')).slice(0, max);
  const ATTRS = ['data-testid', 'data-test-id', 'data-test', 'data-qa', 'data-cy', 'itemprop', 'data-component', 'data-name', 'name', 'aria-label', 'role', 'title'];
  function own(e) {
    const tag = esc(e.localName), out = [];
    if (e.id && named(e.id)) out.push('#' + esc(e.id));
    for (const a of ATTRS) { const v = e.getAttribute(a); if (v && v.length < 80 && !(/^(title|aria-label)$/.test(a) ? /\d|["\\\n]/ : /\d{4,}|["\\\n]/).test(v)) out.push(`${a === 'role' || a === 'name' ? tag : ''}[${a}="${v}"]`); }
    const cls = [...e.classList].filter(named).slice(0, 12).map((k) => [k, e.ownerDocument.getElementsByClassName(k).length || 1e6]).sort((a, b) => a[1] - b[1]).slice(0, 3).map(([k]) => '.' + esc(k));
    if (cls.length) { out.push(cls[0]); if (cls[1]) out.push(cls.slice(0, 2).join('')); if (cls[2]) out.push(cls.join('')); }
    if (e.localName.includes('-') || e.localName === 'h1' || e.localName === 'main' || e.localName === 'table') out.push(tag);
    return out;
  }
  const all = (root, sel) => { try { return [...root.querySelectorAll(sel)]; } catch { return []; } };
  // Ways to say which it is in its document (or component), the surest first.
  function waysTo(e, root) {
    const out = [], only = (s) => { const l = all(root, s); return l.length === 1 && l[0] === e; };
    const mine = own(e), tag = esc(e.localName);
    for (const s of mine) if (only(s)) out.push(s);
    for (let n = e.parentElement, i = 0; n && n.localName !== 'body' && i < 14 && out.length < 4; n = n.parentElement, i++) {
      for (const p of own(n).slice(0, 4)) for (const s of mine.concat(tag)) { const x = p + ' ' + s; if (out.length < 4 && only(x)) { out.push(x); break; } }
    }
    let tail = '';
    for (let n = e, i = 0; n && i < 24; n = n.parentElement, i++) {
      if (n.localName === 'body' || n.localName === 'html') { out.push('body > ' + tail); break; }
      const same = n.parentElement ? [...n.parentElement.children].filter((k) => k.localName === n.localName) : [n];
      const step = esc(n.localName) + (same.length > 1 ? `:nth-of-type(${same.indexOf(n) + 1})` : '');
      tail = tail ? step + ' > ' + tail : step;
      if (i && n.id && named(n.id) && only(`#${esc(n.id)} > ${tail.split(' > ').slice(1).join(' > ')}`)) { out.push(`#${esc(n.id)} > ${tail.split(' > ').slice(1).join(' > ')}`); }
      if (!n.parentElement) out.push(tail);   // (the top of a component)
    }
    return [...new Set(out)].slice(0, 6);
  }

  // The thing it's in (or is) that's one of several alike: a table's row, a list's item, a card.
  const sig = (e) => e.localName + [...e.classList].filter(named).sort().map((c) => '.' + c).join('');
  function akin(a, b) {
    if (a.localName !== b.localName) return false;
    const x = [...a.classList].filter(named), y = [...b.classList].filter(named);
    if (!x.length && !y.length) return true;
    const both = x.filter((c) => y.includes(c)).length;
    return both > 0 && both >= Math.min(x.length, y.length) * 0.5;
  }
  const head = (tr) => tr.localName === 'tr' && !!tr.children.length && [...tr.children].every((c) => c.localName === 'th');
  const siblings = (e) => (e.parentElement ? [...e.parentElement.children].filter((k) => akin(k, e) && !head(k)) : [e]);
  // (never one of several: a page's own parts, a heading; and a paragraph or a word only when it has a name)
  const NEVER = new Set(['td', 'th', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'input', 'img', 'br', 'hr', 'blockquote', 'pre', 'nav', 'header', 'footer', 'main', 'aside', 'form', 'table', 'ul', 'ol']);
  const WORDS = new Set(['p', 'span', 'b', 'strong', 'em', 'i', 'small']);
  function itemOf(e) {
    for (let n = e, i = 0; isEl(n) && i < 10; n = n.parentElement, i++) {
      if (!n.parentElement || n.localName === 'body' || ((NEVER.has(n.localName) || (WORDS.has(n.localName) && ![...n.classList].some(named))) && !/^(listitem|row|article)$/.test(n.getAttribute('role') || ''))) continue;
      if (head(n)) return null;
      const like = siblings(n);
      if (like.length < (/^(tr|li|article)$/.test(n.localName) || /^(listitem|row|article)$/.test(n.getAttribute('role') || '') ? 2 : 3)) continue;
      const r = read(n);
      if (r.lines.length > 25 || r.lines.join('').length > 1500) return null;
      if (r.lines.length) return n;
    }
    return null;
  }
  // What an item is called: its heading, its link, its first cell; whatever in it isn't a number, a price or a state.
  const NAMELESS = /^[\s\d.,:/%$\u20ac\u00a3\u00a5\u20b9#()+-]*$|^(?:sold out|in stock|out of stock|add to cart|add to bag|buy now|new|sale|view|details|open|closed|pending|graded|submitted|missing|late|n\/a|yes|no|tba|tbd|\u2014)$/i;
  // (when it was isn't its name, where it has another: Wikipedia's "17:59, 28 December 2026", then the article)
  const WHEN = /\b(?:(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*|(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?|today|yesterday|tonight|just now|ago|an?|at|on|[ap]\.?m|st|nd|rd|th|sec(?:ond)?s?|min(?:ute)?s?|h(?:ou)?rs?|days?|weeks?|months?|years?|utc|gmt|[ecmp][sd]?t)\b/gi;
  const onlyWhen = (t) => /\d/.test(t) && !/\p{L}{2}/u.test(t.replace(/(\d)(st|nd|rd|th|am|pm)\b/gi, '$1').replace(WHEN, ''));
  function called(item) {
    const out = [];
    const say = (e) => { const t = tidy(e.textContent).slice(0, 160); if (t && !NAMELESS.test(t) && /\p{L}{2}/u.test(t) && !out.includes(t)) out.push(t); };
    for (const s of ['th', 'h1,h2,h3,h4,h5,h6', '[itemprop="name"]', 'a[href]', 'td,[role="cell"],[role="gridcell"]', 'strong,b']) for (const e of all(item, s).slice(0, 4)) say(e);
    if (!out.length) for (const l of read(item).lines) for (const c of l.split('\t')) if (!NAMELESS.test(c) && /\p{L}{2}/u.test(c)) { out.push(tidy(c).slice(0, 160)); break; }
    return out.length > 1 && onlyWhen(out[0]) ? out.filter((t) => !onlyWhen(t)).concat(out.filter(onlyWhen)) : out;
  }
  const low = (s) => tidy(s).toLowerCase();
  function pathIn(item, e) {
    if (item === e) return '';
    for (const s of own(e)) { const l = all(item, s); if (l.length === 1 && l[0] === e) return s; }
    const steps = [];
    for (let n = e; n && n !== item; n = n.parentElement) { const same = [...n.parentElement.children].filter((k) => k.localName === n.localName); steps.unshift(`${esc(n.localName)}:nth-of-type(${same.indexOf(n) + 1})`); }
    return ':scope > ' + steps.join(' > ');
  }

  // What's just before it that says what it is ("Price", a table's column), and the heading it's under.
  function labelOf(e) {
    const cell = e.closest && e.closest('td');
    if (cell && cell.parentElement) {
      const table = cell.closest('table'), th = table && all(table, 'tr').find((r) => r.children.length > cell.cellIndex && [...r.children].some((c) => c.localName === 'th'));
      const h = th && th.children[cell.cellIndex];
      if (h && h !== cell && h.localName === 'th') return tidy(h.textContent).slice(0, 40);
    }
    const said = e.getAttribute('aria-label');
    if (said && said.length <= 40 && !/\d/.test(said)) return tidy(said);
    for (let n = e, i = 0; isEl(n) && i < 3; n = n.parentElement, i++) {
      let p = n.previousSibling;
      while (p && !/\S/.test(p.textContent || '')) p = p.previousSibling;
      if (p) { const t = tidy(p.textContent); return t && t.length <= 40 && !/\d{2}/.test(t) ? t.replace(/\s*:$/, '') : ''; }
    }
    return '';
  }
  function headingOf(e) {
    for (let n = e, i = 0; isEl(n) && i < 12; n = n.parentElement, i++) {
      for (let p = n.previousElementSibling, k = 0; p && k < 12; p = p.previousElementSibling, k++) {
        const x = /^h[1-4]$/.test(p.localName) ? p : all(p, 'h1,h2,h3,h4').pop();
        if (x && tidy(x.textContent)) return tidy(x.textContent).slice(0, 120);
      }
    }
    return '';
  }

  const rootOf = (e) => e.getRootNode();
  function describe(e) {
    const steps = [];
    for (let n = e; n;) {
      const root = rootOf(n);
      steps.unshift({ ways: waysTo(n, root), kind: root.nodeType === 11 ? 'part' : 'page' });
      n = root.nodeType === 11 ? root.host : (() => { try { return root.defaultView && root.defaultView !== window ? root.defaultView.frameElement : null; } catch { return null; } })();
    }
    const d = { steps, tag: e.localName, label: labelOf(e), heading: headingOf(e), text: words(e, 300) };
    const item = itemOf(e);
    if (item) {
      const like = siblings(item), i = like.indexOf(item), names = called(item);
      // (a name no other here has; two of them together, if that's what it takes)
      const others = like.filter((x) => x !== item).map((x) => called(x).map(low));
      // (nor one that has what's picked in it, and so changes with it: "Price $129.99")
      const mine = low(d.text), whole = low(words(item)) === mine;
      if (!whole && mine) for (let k = names.length - 1; k >= 0; k--) if (low(names[k]).includes(mine) && low(names[k]) !== mine) names.splice(k, 1);
      let key = names.find((k) => !others.some((o) => o.includes(low(k)))) || '', key2 = '';
      if (!key && names.length > 1 && !others.some((o) => o.includes(low(names[0])) && o.includes(low(names[1])))) { key = names[0]; key2 = names[1]; }
      d.item = { ways: waysTo(item.parentElement, rootOf(item)), sig: sig(item), key, key2, i, n: like.length, path: pathIn(item, e) };
      // (the first of a list, itself or by its name: what's new comes above it)
      d.item.all = !!key && low(words(item)) === low(key);
      d.item.top = i === 0 && !!key && (item === e || !d.text || low(d.text).includes(low(key)));
      if (d.item.top) d.item.known = like.slice(0, 10).map((x) => called(x)[0]).filter(Boolean);
    }
    // (what it's in, for what's there in its place once it's gone)
    const around = [];
    for (let n = e.parentElement, i = 0; n && n.localName !== 'body' && i < 6 && around.length < 3; n = n.parentElement, i++) { if (words(n, 400).length > d.text.length + 1) around.push(waysTo(n, rootOf(n)).slice(0, 3)); }
    d.around = around;
    return d;
  }

  function pairsOf(s) { const m = new Map(); s = low(s).slice(0, 300); for (let i = 0; i < s.length - 1; i++) { const g = s.slice(i, i + 2); m.set(g, (m.get(g) || 0) + 1); } return m; }
  function alike(a, b) {
    a = low(a).slice(0, 300); b = low(b).slice(0, 300);
    if (a === b) return 1;
    if (a.length < 2 || b.length < 2) return 0;
    const x = pairsOf(a);
    let hit = 0;
    for (let i = 0; i < b.length - 1; i++) { const g = b.slice(i, i + 2), n = x.get(g); if (n) { hit++; x.set(g, n - 1); } }
    return (2 * hit) / (a.length + b.length - 2);
  }
  const numeric = (s) => /^[^\p{L}]*\d[^\p{L}]*$/u.test(tidy(s));

  function inner(root, steps) {
    for (let i = 0; i < steps.length - 1; i++) {
      let to = null;
      for (const w of steps[i].ways) { const l = all(root, w); if (l.length === 1) { to = l[0]; break; } if (l.length && !to) to = l[0]; }
      if (!to) return null;
      const next = to.shadowRoot || frameDoc(to);
      if (!next) return null;
      root = next;
    }
    return root;
  }
  // { e, sure } · { gone } it's not there, though what it was in is · null: nothing of it is
  function find(d) {
    const root = inner(document, d.steps);
    if (!root) return null;
    if (d.item) {
      const it = d.item;
      let box = null;
      for (const w of it.ways) { const l = all(root, w); if (l.length === 1) { box = l[0]; break; } if (l.length && !box) box = l[0]; }
      const tag = it.sig.split('.')[0], cls = it.sig.split('.').slice(1);
      const fits = (k) => k.localName === tag && !head(k) && (!cls.length || cls.filter((c) => k.classList.contains(c)).length >= Math.ceil(cls.length * 0.5));
      let list = box ? [...box.children].filter(fits) : [];
      if (!list.length) { const any = all(root, tag + (cls[0] ? '.' + esc(cls[0]) : '')).filter(fits); if (any.length && (cls.length || any.length <= 400)) list = any; }
      if (list.length) {
        let to = null, sure = 1;
        if (it.key) {
          const named = list.filter((x) => { const c = called(x).map(low); return c.includes(low(it.key)) && (!it.key2 || c.includes(low(it.key2))); });
          to = named.length > 1 ? named.reduce((a, b) => (alike(words(b), d.text) > alike(words(a), d.text) ? b : a)) : named[0] || null;
          // (its name was all of it, with what changes in it: "CS 37300: 0 seats")
          if (!to && it.all) {
            const by = list.map((x) => [alike(words(x), d.text), x]).sort((a, b) => b[0] - a[0]);
            if (by[0] && by[0][0] >= 0.7 && (!by[1] || by[0][0] - by[1][0] >= 0.08) && (list[it.i] === by[0][1] || list.length !== it.n)) { to = by[0][1]; sure = 0.8; }
          }
          if (!to) {
            // (called something a little different now: "Homework 5 (revised)". Not another that was there with it)
            const others = (it.known || []).map(low), near = list.filter((x) => !called(x).some((c) => others.includes(low(c)))).map((x) => [Math.max(0, ...called(x).map((c) => alike(c, it.key))), x]).sort((a, b) => b[0] - a[0])[0];
            if (near && near[0] >= 0.8 && !/\d/.test(it.key)) { to = near[1]; sure = 0.8; }
          }
          if (!to) {
            for (const w of d.steps[d.steps.length - 1].ways) if (/^[#[]/.test(w) && !w.includes(':nth-of-type')) { const l = all(root, w); if (l.length === 1 && !d.item.all) return { e: l[0], sure: 0.7, top: null, first: false }; }
            return { gone: true, top: list[0], first: !!it.top };
          }
        } else to = list[it.i] || null;
        if (to) {
          const e = it.path ? all(to, it.path)[0] || null : to;
          if (e) return { e, sure, top: list[0] !== to ? list[0] : null, first: !!it.top };
          return { gone: true, top: null, first: false };
        }
      }
    }
    const last = d.steps[d.steps.length - 1].ways;
    let best = null;
    last.forEach((w, k) => {
      const l = all(root, w);
      for (const e of l.slice(0, 40)) {
        const t = words(e, 300), like = alike(t, d.text);
        const sure = (l.length === 1 ? (/^[#[]/.test(w) ? 3 : w.startsWith('body') ? 0.6 : 1.8) : 0.4) - k * 0.05 + like * 2 + (d.label && labelOf(e) === d.label ? 1.2 : 0) + (d.heading && headingOf(e) === d.heading ? 0.6 : 0) + (e.localName === d.tag ? 0.3 : 0) + (numeric(t) === numeric(d.text) ? 0.4 : 0);
        if (!best || sure > best.score) best = { e, score: sure, like };
      }
    });
    if (best && best.score >= 1.9) return { e: best.e, sure: best.score >= 2.6 ? 1 : 0.5 };
    // Nothing where it was: something that says just the same, or has the same name before it.
    const again = d.text && d.text.length > 2 ? all(root, d.tag).filter((e) => e.getClientRects().length && words(e, 300) === d.text) : [];
    if (again.length === 1) return { e: again[0], sure: 0.9 };
    if (d.label) { const l = all(root, d.tag).filter((e) => e.getClientRects().length && labelOf(e) === d.label && (!d.heading || headingOf(e) === d.heading)); if (l.length === 1) return { e: l[0], sure: 0.7 }; }
    return best ? { gone: true, weak: true } : { gone: true };
  }
  function nearby(d) {
    const root = inner(document, d.steps);
    if (root) for (const ways of d.around || []) for (const w of ways) { const l = all(root, w); if (l.length === 1) return read(l[0]).lines.slice(0, 40); }
    return [];
  }

  // ---- pointing at it (the pane over the page is the window's: ui/js/point.js)
  let path = [], step = 0, px = -1, py = -1;
  function deepest(x, y) {
    let root = document, dx = 0, dy = 0, e = null;
    for (let i = 0; i < 20; i++) {
      const hit = root.elementFromPoint(x - dx, y - dy);
      if (!hit || hit === e) break;
      e = hit;
      if (e.shadowRoot) { root = e.shadowRoot; continue; }
      const doc = frameDoc(e);
      if (doc) { const r = e.getBoundingClientRect(); dx += r.left + e.clientLeft; dy += r.top + e.clientTop; root = doc; continue; }
      break;
    }
    return e;
  }
  // Where it is in the window of the page (a frame's own place added).
  function boxOf(e) {
    const r = e.getBoundingClientRect();
    let { left, top } = r;
    for (let w = e.ownerDocument.defaultView; w && w !== window;) { let f = null; try { f = w.frameElement; } catch { f = null; } if (!f) break; const b = f.getBoundingClientRect(); left += b.left + f.clientLeft; top += b.top + f.clientTop; w = f.ownerDocument.defaultView; }
    return { left, top, width: r.width, height: r.height, right: left + r.width, bottom: top + r.height };
  }
  // (whether it's a piece of a word, or of a price, there: with no space around it)
  function glued(t, u) {
    if (t.length > 40) return false;
    const i = u.indexOf(t);
    return i < 0 ? u.length <= t.length + 24 : /\S/.test(u[i - 1] || ' ') || /\S/.test(u[i + t.length] || ' ');
  }
  // Where what it says is: a line of a wide block is only as wide as its words.
  function wordsBox(e) {
    const b = boxOf(e);
    try {
      const g = e.ownerDocument.createRange();
      g.selectNodeContents(e);
      const r = g.getBoundingClientRect(), own = e.getBoundingClientRect();
      if (r.width > 4 && r.height > 4 && r.width <= own.width + 2) { b.left += r.left - own.left; b.top += r.top - own.top; b.width = r.width; b.height = r.height; b.right = b.left + r.width; b.bottom = b.top + r.height; }
    } catch { /* the block, then */ }
    return b;
  }
  const target = () => (path[step] && path[step].isConnected ? path[step] : null);
  const foreign = (e) => (e.localName === 'iframe' || e.localName === 'frame') && !frameDoc(e) && /^https?:/.test(e.src || '') ? e.src : '';
  function state() {
    const e = target();
    if (!e) return { box: null, text: '' };
    const b = boxOf(e);
    return { box: [b.left / innerWidth, b.top / innerHeight, b.width / innerWidth, b.height / innerHeight], text: words(e, 120), other: foreign(e) };
  }
  function aim(fx, fy) {
    px = fx; py = fy;
    let leaf = fx < 0 ? null : deepest(fx * innerWidth, fy * innerHeight);
    if (leaf && (leaf.localName === 'html' || leaf.localName === 'body')) leaf = null;
    if (leaf && leaf === path[0]) return state();
    path = [];
    for (let e = leaf; isEl(e) && !(e.localName === 'body' && e.ownerDocument === document) && e.localName !== 'html'; e = up(e)) if (e.localName !== 'slot' && e.localName !== 'body') path.push(e); else if (e.localName === 'body') { e = e.ownerDocument.documentElement; }
    step = 0;
    // (a price in its strong in its span, the cents of it, a letter of a word: the whole of it. Something with nothing to
    // read, an icon in its button: what it's in)
    for (let i = 0; i + 1 < path.length && i < 8; i++) {
      const e = path[i], a = e.getBoundingClientRect(), b = path[i + 1].getBoundingClientRect(), t = words(e, 200);
      if (!t && (e.localName === 'img' || !styleOf(e).backgroundImage.startsWith('none')) && a.width >= 48 && a.height >= 48) break;
      const u = words(path[i + 1], 200);
      const piece = !t ? i < 4 : t === u ? styleOf(e).display === 'inline' || b.width * b.height <= Math.max(1, a.width * a.height) * 3 : glued(t, u);
      if (!piece || path[i + 1].localName === 'tr') break;
      step = i + 1;
    }
    if (!words(path[step] || document.body, 40)) step = 0;
    return state();
  }

  // ---- what main asks for
  const out = (r) => ({ lines: r.lines, at: r.at, places: r.places });
  function partOf(e) {
    const r = read(e), o = out(r);
    o.plain = r.plain;
    if (!r.lines.length) o.pic = pictures(e);
    return o;
  }
  const hashOf = (p) => hash(p.lines.join('\n') + '|' + (p.pic || []).join()) || 1;
  const hash = (s) => { let x = 5381; for (let i = 0; i < s.length; i++) x = ((x * 33) ^ s.charCodeAt(i)) >>> 0; return x; };
  let flash = null;
  const ticks = { last: null, spots: new Map() }, moving = () => [...ticks.spots.values()].filter((s) => s.n >= 3);
  const api = {
    aim, again: () => { path = []; return aim(px, py); },
    wider: (n) => { step = Math.max(0, Math.min(path.length - 1, step + n)); return state(); },
    scroll: (dy) => {
      const s = document.scrollingElement || document.documentElement;
      let e = path[0] || s;
      for (; isEl(e) && e.localName !== 'body' && e.localName !== 'html'; e = up(e)) if (/(auto|scroll)/.test(styleOf(e).overflowY) && e.scrollHeight > e.clientHeight + 2) break;
      const to = isEl(e) && e.localName !== 'body' && e.localName !== 'html' ? e : isEl(e) && e.ownerDocument !== document ? e.ownerDocument.scrollingElement : s;
      (to || s).scrollBy({ top: dy, behavior: 'instant' });
      path = [];
      return aim(px, py);
    },
    // The part that's lit: how to find it again, and what it says. (Words you've marked: the part they're in.)
    take: () => {
      let e = target();
      if (!e) return null;
      const src = foreign(e);
      if (src) return { frame: src };
      const snap = partOf(e);
      if (!snap.lines.length && !(snap.pic && snap.pic.length)) return { empty: true };
      const b = boxOf(e);
      const pick = describe(e);
      return { pick, snap, near: nearby(pick), box: [b.left / innerWidth, b.top / innerHeight, b.width / innerWidth, b.height / innerHeight] };
    },
    marked: () => {
      const s = getSelection();
      if (!s || !s.rangeCount || s.isCollapsed) return false;
      let n = s.getRangeAt(0).commonAncestorContainer;
      if (n.nodeType !== 1) n = n.parentElement;
      if (!n || n.localName === 'body' || n.localName === 'html') return false;
      path = [];
      for (let e = n; isEl(e) && e.localName !== 'body' && e.localName !== 'html'; e = up(e)) path.push(e);
      step = 0;
      return state();
    },
    size: () => [innerWidth, innerHeight],
    since: () => performance.timeOrigin,
    type: () => document.contentType || 'text/html',
    page: () => { const r = whole(); return Object.assign(out(r), { url: location.href, title: document.title }); },
    // Whether it's ready to be read: how much there is so far, and each of the parts (0: not there). What ticks on by itself
    // (a clock, a countdown) isn't waited for.
    ready: (ds) => {
      const page = ds ? read(document.body || document.documentElement) : whole(), had = new Map();
      for (const l of ticks.last || []) had.set(l, (had.get(l) || 0) + 1);
      if (ticks.last && document.readyState === 'complete') page.lines.forEach((l, i) => {
        const n = had.get(l);
        if (n) { had.set(l, n - 1); return; }
        const p = page.places[page.at[i]], after = i ? page.lines[i - 1] : '', k = p + '|' + after, s = ticks.spots.get(k) || { place: p, after, n: 0 };
        s.n++; s.text = l;
        ticks.spots.set(k, s);
      });
      ticks.last = page.lines;
      const going = new Set(moving().map((s) => s.text)), still = (l) => !going.has(l);
      const parts = (ds || []).map((d) => { const f = find(d); if (!f || !f.e) return 0; const p = partOf(f.e); if (going.size && p.lines.some(still)) p.lines = p.lines.filter(still); return hashOf(p); });
      const text = going.size ? page.lines.filter(still).join('\n') : page.lines.join('\n');
      return { state: document.readyState, n: page.lines.length, len: text.length, sig: hash(text), parts, login: all(document, 'input[type="password"]').some((e) => e.getClientRects().length > 0) };
    },
    // The page as it is now, or parts of it. (calm: in a tab of yours, once it has nothing better to do)
    look: (ds, calm) => {
      if (calm) return new Promise((done) => requestIdleCallback(() => done(api.look(ds)), { timeout: 1500 }));
      // (of a page only parts of which are watched, enough to tell it's that page)
      const page = Object.assign(out(ds ? read(document.body || document.documentElement, 400) : whole()), { url: location.href, title: document.title });
      const got = { url: page.url, title: page.title, password: all(document, 'input[type="password"]').some((e) => e.getClientRects().length > 0), page: { lines: page.lines, at: page.at, places: page.places } };
      got.reads = (ds || []).map((d) => {
        const f = find(d), r = { near: nearby(d) };
        if (f && f.e) r.part = Object.assign(partOf(f.e), { sure: f.sure });
        else if (f && f.gone) r.gone = true;
        // (another above it now: what that is, and the part of it that was picked)
        if (f && f.first && f.top) { const e = d.item.path ? all(f.top, d.item.path)[0] : f.top; r.top = { text: tidy(read(f.top).lines.join(' ').replace(/[\t\u0001]/g, ' ')).slice(0, 300), key: called(f.top)[0] || '', snap: e ? partOf(e) : null }; }
        return r;
      });
      got.moving = moving().slice(0, 40).map(({ text, place, after }) => ({ text, place, after }));
      return got;
    },
    // Of another site's frame in the page: what it says, when it's one to read (not a counter's, or a player's).
    framed: () => {
      try { if (window.frameElement) return null; } catch { /* another site's: that's what this is for */ }
      if (innerWidth < 200 || innerHeight < 90 || document.querySelector('video')) return null;
      const r = read(document.body || document.documentElement, 1500);
      return r.lines.join('').length > 20 ? out(r) : null;
    },
    // Down the page and back, a screen at a time: what's only there once you get to it.
    stroll: async () => {
      const s = document.scrollingElement || document.documentElement, nap = (ms) => new Promise((r) => setTimeout(r, ms));
      for (let y = 0, i = 0; i < 12 && y < s.scrollHeight - innerHeight + 4; i++) { y += innerHeight * 0.9; s.scrollTo({ top: y, behavior: 'instant' }); await nap(260); }
      s.scrollTo({ top: 0, behavior: 'instant' });
      return true;
    },
    // Light on what's different (lines: what to look for, d: the part), scrolled to. Answers whether any of it was found.
    // (look.only: not unless the page says it, all of it that's told)
    show: (d, lines, look) => {
      if (flash) flash();
      const spots = [];
      let part = null;
      if (d) { const f = find(d); if (f && f.e) part = f.e; }
      const want = new Set((lines || []).map((l) => low(l.replace(/[\t\u0001]/g, ' '))).filter(Boolean));
      for (const where of want.size ? [part, document.body] : []) {
        if (!where || spots.length) continue;
        const r = read(where);
        r.lines.forEach((l, i) => { const t = low(l.replace(/[\t\u0001]/g, ' ')); if (spots.length < 24 && want.has(t) && r.els[i].getClientRects().length) spots.push(r.els[i]); });
      }
      // (a price in the middle of a line)
      if (!spots.length && part) { const t = low(words(part, 2000)); if ([...want].some((l) => t.includes(l))) spots.push(part); }
      if (look && look.only && spots.length < Math.min(want.size, 3)) return false;
      if (!spots.length && part) spots.push(part);
      const list = spots.filter((e, i) => !spots.some((o, k) => k !== i && o !== e && o.contains(e)));
      if (!list.length) return false;
      const first = list[0], b = boxOf(first);
      if (b.top < 60 || b.bottom > innerHeight - 40) first.scrollIntoView({ block: b.height > innerHeight * 0.7 ? 'start' : 'center', behavior: look && look.smooth ? 'smooth' : 'instant' });
      flash = light(list, look || {});
      return true;
    },
  };
  // The light, over the page, in a layer of its own: on the lines, for as long as it takes to see them.
  function light(list, { color = '#cba6f7', glow = true, moves = true, hold = 2600 } = {}) {
    const host = document.createElement('bifrost-light');
    host.setAttribute('popover', 'manual');
    host.setAttribute('aria-hidden', 'true');
    Object.assign(host.style, { all: 'initial', position: 'fixed', inset: '0', width: '100vw', height: '100vh', border: '0', padding: '0', margin: '0', background: 'none', pointerEvents: 'none', overflow: 'hidden', maxWidth: 'none', maxHeight: 'none' });
    const root = host.attachShadow({ mode: 'closed' });
    const c = /^#[0-9a-f]{6}$/i.test(color) ? color : '#cba6f7';
    const boxes = list.map(() => { const x = document.createElement('div'); Object.assign(x.style, { position: 'absolute', left: '0', top: '0', borderRadius: '8px', background: c + '24', boxShadow: `0 0 0 2px ${c}` + (glow ? `, 0 0 30px 4px ${c}8c, inset 0 0 26px -8px ${c}80` : '') }); root.append(x); return x; });
    (document.body || document.documentElement).append(host);
    try { host.showPopover(); } catch { host.style.zIndex = '2147483647'; }
    let on = true;
    const put = () => {
      if (!on) return;
      list.forEach((e, i) => { const b = e.isConnected ? wordsBox(e) : null; const x = boxes[i]; if (!b || !b.width) { x.style.display = 'none'; return; } x.style.display = ''; x.style.transform = `translate(${(b.left - 5).toFixed(1)}px, ${(b.top - 4).toFixed(1)}px)`; x.style.width = (b.width + 10).toFixed(1) + 'px'; x.style.height = (b.height + 8).toFixed(1) + 'px'; });
      requestAnimationFrame(put);
    };
    put();
    const end = () => { if (!on) return; on = false; host.remove(); if (flash === end) flash = null; };
    const fade = () => { if (!on) return; for (const x of boxes) x.animate([{ opacity: 1 }, { opacity: 0 }], { duration: moves ? 420 : 80, easing: 'ease-out', fill: 'forwards' }); setTimeout(end, moves ? 430 : 90); };
    if (moves) for (const x of boxes) x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
    setTimeout(fade, hold);
    return end;
  }

  globalThis.__bifrostWatch = (what, ...args) => (api[what] ? api[what](...args) : null);
  return true;
})
