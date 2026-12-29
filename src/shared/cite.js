/* Bifrost — "Cite page" (right-click): what a page says about itself, as an MLA 9 citation the way debate cards start:
     Smith 24 (Smith, John. “The Title.” The Atlantic, 5 Mar. 2024, www.theatlantic.com/… Accessed 28 Dec. 2026.) [Professor of Law at Yale]
   gather() runs in the page and brings back what's there to go by; cite() makes the citation of it. A page that doesn't say who
   wrote it, or when, gets a citation without that and is told so (missing): nothing is made up. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WBCite = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ------------------------------------------------------------------ in the page (as text: nothing outside of it is there)
  // name: whose page it is, when it's an author's own page that's read for what they do (doc: that page, parsed).
  function gather(doc = document, name = '') {
    const tidy = (s) => String(s || '').replace(/\u00ad|\u200b/g, '').replace(/\s+/g, ' ').trim();
    const words = (e) => tidy(doc === document ? e.innerText || e.textContent : e.textContent);
    const all = (sel, n = 40) => { try { return [...doc.querySelectorAll(sel)].slice(0, n); } catch { return []; } };
    const shown = (e) => { if (doc !== document) return true; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden'; };
    const metas = {};
    for (const m of all('meta[content]', 400)) {
      const k = (m.getAttribute('name') || m.getAttribute('property') || m.getAttribute('itemprop') || '').toLowerCase().trim(), v = tidy(m.getAttribute('content'));
      if (k && v && v.length < 3000) (metas[k] = metas[k] || []).length < 40 && metas[k].push(v);
    }
    // What it says for machines (JSON-LD), without the long parts.
    const ld = [];
    let room = 400000;
    for (const s of all('script[type*="ld+json" i]', 30)) {
      const src = s.textContent.replace(/^\s*(?:<!--|\/\*<!\[CDATA\[\*\/|<!\[CDATA\[)|(?:-->|\/\*\]\]>\*\/|\]\]>)\s*$/g, '');
      if (!src.trim() || (room -= src.length) < 0) continue;
      for (const t of [src, src.replace(/[\u0000-\u001f]+/g, ' ')]) { try { ld.push(JSON.parse(t, (k, v) => (typeof v === 'string' && v.length > 1500 ? (k === 'articleBody' ? '' : v.slice(0, 1500)) : v))); break; } catch { /* the next way, or not at all */ } }
    }
    const skip = 'nav, footer, aside, [class*="comment" i], [id*="comment" i], [class*="related" i], [class*="recommend" i], [class*="newsletter" i], [class*="most-" i], [class*="trending" i], [class*="recirc" i]';
    const h1s = all('h1', 12).filter((e) => shown(e) && !e.closest('nav, footer, [class*="cookie" i]')).map((e) => ({ e, text: words(e) })).filter((h) => h.text.length > 2 && h.text.length < 500);
    const article = doc.querySelector('article, [itemtype*="Article"], main, [role="main"]') || doc.body;
    // Who wrote it, as it's shown: near the top, not in what's around the article.
    const bylines = [], seen = new Set(), times = [];
    const headTop = doc === document && h1s.length ? Math.round(h1s[0].e.getBoundingClientRect().top + scrollY) : 0;
    for (const e of all('[rel~="author"], [itemprop~="author"], [class*="byline" i], [data-testid*="byline" i], [class*="author" i], [data-testid*="author" i], [id*="author" i], [class*="contributor" i], address', 120)) {
      if (!shown(e) || (e.closest(skip) && !e.closest('[class*="byline" i], [rel~="author"], [itemprop~="author"]'))) continue;
      const t = words(e);
      if (!t || t.length > 300 || seen.has(t)) continue;
      seen.add(t);
      const own = e.matches('a') ? [e] : [...e.querySelectorAll('a')];
      // (a line each: "By Jane Doe | Senior Reporter | March 5")
      const lines = doc === document ? (e.innerText || '').split(/\n+/).map(tidy).filter(Boolean) : [];
      bylines.push({
        text: lines.length > 1 ? lines.reduce((a, b) => a + (/(?:^|\s)(?:by|and|with|&|,)$/i.test(a) || /^(?:and\b|with\b|&|,)/i.test(b) ? ' ' : ' | ') + b) : t, sure: e.matches('[rel~="author"], [itemprop~="author"]'), by: /byline/i.test(`${e.className} ${e.dataset ? e.dataset.testid : ''}`), top: doc === document ? Math.round(e.getBoundingClientRect().top + scrollY) : 0,
        names: own.slice(0, 8).map((a) => ({ text: words(a), href: (doc === document ? a.href : a.getAttribute('href')) || '' })).filter((a) => a.text && a.text.length < 80),
      });
      if (bylines.length >= 24) break;
    }
    // "By Jane Doe", or a date, with nothing else to know it by: the lines around the headline.
    const DAY = /^(?:(?:published|posted|written|date)?[:\s]*(?:on\s+)?)?(?:\w{3,9}\.?,\s*)?(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+\d{4}|\d{1,2}\/\d{1,2}\/\d{2,4}|\d{4}-\d\d-\d\d)\b/i;
    if (doc === document && h1s.length) {
      const y = h1s[0].e.getBoundingClientRect().bottom;
      for (const e of all('p, span, div, a, em, strong', 1500)) {
        if (e.childElementCount > 3) continue;
        const t = tidy(e.textContent);
        if (t.length < 60 && times.length < 6 && DAY.test(t)) { const r = e.getBoundingClientRect(); if (r.height && r.top - y > -200 && r.top - y < 900) times.push({ text: t, at: '', article: true, pub: false, top: Math.round(r.top + scrollY) }); }
        if (t.length < 90 && /^(?:written\s+)?by[:\s]\s*[A-ZÀ-Þ]/i.test(t) && !seen.has(t)) { const r = e.getBoundingClientRect(); if (r.height && r.top - y > -160 && r.top - y < 700) { seen.add(t); bylines.push({ text: t, by: true, near: true, top: Math.round(r.top + scrollY), names: [...e.querySelectorAll('a')].map((a) => ({ text: words(a), href: a.href })) }); } }
      }
    }
    for (const e of all('time, [itemprop="datePublished"], [class*="publish" i], [class*="date" i], [class*="timestamp" i], [data-testid*="timestamp" i]', 80)) {
      if (e.closest(skip)) continue;
      const t = words(e), d = e.getAttribute('datetime') || e.getAttribute('content') || '';
      if ((t || d) && t.length < 140) times.push({ text: t, at: d, article: article && article.contains(e), pub: /publish/i.test(e.className + e.getAttribute('itemprop')), top: doc === document ? Math.round(e.getBoundingClientRect().top + scrollY) : 0 });
      if (times.length >= 26) break;
    }
    // What's said of whoever wrote it: boxes for that, and the article's last lines ("Jane Doe is a professor of…").
    const bios = [];
    for (const e of all('[class*="author" i], [class*="bio" i], [class*="contributor" i], [class*="byline" i], [class*="about-the" i], [class*="writer" i], [itemprop="description"], [itemprop="jobTitle"], [id*="author" i], [id*="bio" i]', 80)) {
      if (e.closest('[class*="comment" i]')) continue;
      const t = words(e);
      if (t.length > 8 && t.length < 1600 && !bios.includes(t)) bios.push(t);
      if (bios.length >= 24) break;
    }
    const lines = [...(article || doc).querySelectorAll(name ? 'p, li, h2, h3' : 'p, li, em, i, footer, small')];
    const own = lines.filter((e) => !e.closest('[class*="comment" i], [id*="comment" i], [class*="related" i], nav'));
    const near = name ? own.slice(0, 80) : own.slice(-24).concat(own.slice(0, 6));
    const last = name ? name.split(' ').pop().toLowerCase() : '';
    for (const e of near) { const t = words(e); if (t.length > 20 && t.length < 1200 && (!last || t.toLowerCase().includes(last)) && /\b(?:is|was|are|serves|teaches|covers|writes|works|reports|has|holds|directs|leads|joined)\b/.test(t) && !bios.includes(t)) bios.push(t); }
    const canonical = doc.querySelector('link[rel="canonical"]'), edited = doc.querySelector('#footer-info-lastmod');
    // (a page that doesn't say what language it's in: English has these words in it)
    const sample = tidy(own.slice(0, 40).map((e) => e.textContent).join(' ').slice(0, 4000)).toLowerCase(), english = (sample.match(/\b(?:the|and|of|to|that|with|for)\b/g) || []).length > sample.split(' ').length * 0.08;
    return {
      url: doc === document ? location.href : '', canonical: canonical ? canonical.href : '', title: tidy(doc.title), lang: (doc.documentElement.lang || (sample.length > 200 && !english ? 'other' : '')).toLowerCase(), edited: edited ? words(edited) : '',
      metas, ld, h1s: h1s.map((h) => h.text).slice(0, 4), headTop, bylines, times, bios: bios.slice(0, 40),
    };
  }

  // ------------------------------------------------------------------ words
  const ENTITIES = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…', eacute: 'é' };
  const decode = (s) => String(s).replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z]+));/gi, (m, d, x, n) => { try { return d ? String.fromCodePoint(Number(d)) : x ? String.fromCodePoint(parseInt(x, 16)) : ENTITIES[n.toLowerCase()] || m; } catch { return m; } });
  const tidy = (s) => (typeof s === 'string' || typeof s === 'number' ? decode(decode(s)).replace(/<[^>]{1,200}>/g, '').replace(/\u00ad|\u200b/g, '').replace(/\s+/g, ' ').trim() : '');
  const list = (x) => (Array.isArray(x) ? x : x === undefined || x === null ? [] : [x]);
  const plain = (s) => tidy(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const orgKey = (s) => plain(s).replace(/\b(?:the|inc|llc|ltd|co|corp|corporation|company|media|group|publishing|publications|com|org|net|www|online|digital|news)\b/g, ' ').replace(/\s+/g, ' ').trim() || plain(s);
  const sameOrg = (a, b) => { const x = orgKey(a), y = orgKey(b); return !!x && !!y && (x === y || x.replace(/ /g, '') === y.replace(/ /g, '') || ` ${x} `.includes(` ${y} `) || ` ${y} `.includes(` ${x} `)); };
  const hostOf = (u) => { try { return new URL(u).hostname.replace(/^(?:www|m|amp|mobile)\./, ''); } catch { return ''; } };

  // ------------------------------------------------------------------ names
  const ROLE = /\b(?:professor|prof\.|lecturer|fellow|scholar|researcher|scientist|economist|historian|philosopher|physicist|psychologist|sociologist|epidemiologist|biologist|engineer|attorney|lawyer|solicitor|barrister|judge|senator|representative|congress(?:man|woman)|ambassador|secretary|minister|director|president|chair(?:man|woman|person)?|dean|provost|founder|co-?founder|chief|ceo|partner|manager|editor|reporter|correspondent|columnist|journalist|writer|author|novelist|contributor|critic|producer|photographer|anchor|host|analyst|strategist|consultant|advis[eo]r|specialist|expert|teacher|student|candidate|physician|doctor|surgeon|nurse|ph\.?d|m\.?d|j\.?d|associate|assistant|intern|officer|general|colonel|veteran|activist|organizer|entrepreneur|investor|developer|designer|architect|nominee|laureate|coordinator|policy lead)s?\b/i;
  const ORG = /\b(?:news|newsroom|press|team|staff|board|agency|agencies|institut(?:es?|ion)|universit(?:y|ies)|colleges?|schools?|departments?|association|society|council|committee|cent(?:er|re)s?|foundation|inc|llc|ltd|group|network|organi[sz]ation|government|ministry|office|bureau|services?|company|magazine|times|post|journal|tribune|gazette|herald|reuters|afp|bbc|npr|cnn|contributors|editors|wire|commission|union|project|coalition|alliance|initiative|library|museum|administration|authority|federation|bank|fund|partnership|media|daily|weekly|review|report|today|online|desk|developers|wikipedia|wikimedia|academ(?:y|ies)|endowment|international|rights|nations|parliament|congress|senate|insider|progress|security|research|sciences?|studies|policy|affairs|health|education|forum|clinics?|hospitals?|party|campaign|movement|league|club|program(?:me)?s?|unit|intelligence|parenthood|corp(?:oration)?|llp|trusts|laborator(?:y|ies)|supreme|embassy|survey|police|army|navy|air force|white house|national|american|european|united|global|federal)\b|\bgood morning\b|\bamerica$/i;
  // (…even where the page has it down as a person; "Press" and "Fund" are people's names too)
  const SURELY = /\b(?:staff|team|editorial board|editors|newsroom|news|institut(?:es?|ion)|university|college|association|society|council|committee|cent(?:er|re)s?|foundation|inc|llc|ltd|organi[sz]ation|ministry|department|commission|coalition|alliance|federation|endowment|academy|network|agency|group|magazine|project|initiative|campaign|international|rights|nations|forum|clinic|research|progress|parenthood|corp(?:oration)?|laborator(?:y|ies)|supreme court|white house)\b/i;
  // "Centers for Disease Control and Prevention": one name, whatever's in it.
  const UNIT = /^(?:departments?|ministry|cent(?:er|re)s?|institutes?|academ(?:y|ies)|council|committee|commission|association|society|agency|office|bureau|union|board|organi[sz]ation|coalition|alliance|foundation|endowment|fund|federation|university|college|school|campaign|league|network|project|program(?:me)?|partnership|library|museum|group)$/i;
  const wholeOrg = (s) => { const w = s.replace(/^the /i, '').split(' '), i = w.findIndex((x) => /^(?:for|of|on|to|against)$/.test(x)); return i > 0 && i < 7 && UNIT.test(w[i - 1]) && w.slice(0, i).every((x) => /^[\p{Lu}&]/u.test(x)) && (!s.includes(',') || /, (?:and|&) /.test(s)); };
  const CHROME = /^(?:follow|author|share|subscribe|privacy|policy|terms|conditions|sign|log|view|read|profile|photos?|images?|getty|videos?|comments?|contact|home|menu|search|newsletters?|latest|advertisement|cookies?|click|here|continue|reading|updated|published|min|minutes|ago)$/i;   // (what's around a name, not in one)
  const NOBODY = /^(?:admin(?:istrator)?|staff|editor|editors|guest(?: (?:author|post|contributor|writer))?|contributor|webmaster|author|authors|unknown|anonymous|user|none|null|undefined|n\/?a|web ?team|web ?admin|website|default|super ?user|root|by|see all|view (?:all|profile|bio)|read more|follow|share|contact|email|more|about|posted|updated)$/i;
  const PARTICLES = new Set(['van', 'von', 'der', 'den', 'de', 'del', 'della', 'di', 'da', 'dos', 'das', 'du', 'la', 'le', 'bin', 'ibn', 'al', 'el', 'ter', 'ten', 'st.', 'st', 'san', 'af', 'zu']);
  const SUFFIX = /^(?:jr|sr|ii|iii|iv)\.?$/i, DEGREE = /^(?:ph\.? ?d|m\.? ?d|j\.? ?d|m\.? ?a|b\.? ?a|m\.? ?s|m\.? ?sc|b\.? ?sc|m\.? ?b\.? ?a|m\.? ?p\.? ?h|m\.? ?p\.? ?p|ed\.? ?d|esq|r\.? ?n|d\.? ?o|d\.? ?phil|ll\.? ?[mb]|c\.? ?f\.? ?a|mfa|mph|facp|dvm|rd|lcsw)\.?$/i;
  // What's written after a name with nothing between: what they are ("Jane Doe Senior Reporter"), who for, or where from.
  const JOB = /^(?:reporters?|correspondents?|writers?|editors?|columnists?|journalists?|contributors?|producers?|photographers?|analysts?|professor|economist|fellow|researcher|critic|anchor|director|president|ceo)$/i;
  const KIND = /^(?:senior|staff|chief|contributing|associate|assistant|managing|executive|deputy|special|national|political|opinion|white|investigative|breaking|health|education|business|science|technology|former)$/i;
  const NOT_NAMES = /^(?:our|your|my|this|women|men|people|citizens|students|doctors|teachers|parents|moms|mothers|young|black|concerned|public|common|fair|clean|open|free|human|civil|first|third|new|world)$/i;
  const HAN = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
  const cased = (w) => w.toLowerCase().replace(/(^|[-'’.])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/^Mc(\p{L})/u, (_, c) => 'Mc' + c.toUpperCase()).replace(/['’]S$/u, "'s");

  // "Jane Q. Doe, Ph.D." → { first: 'Jane Q.', last: 'Doe', suffix: '', name: 'Jane Q. Doe' }; { org } for one that isn't a person; null
  // for none. sure: it's said to be a person; turned: it's written "Doe, Jane".
  function person(raw, { sure = false, turned = false, org = false } = {}) {
    let s = tidy(raw).replace(/^(?:(?:story|written|posted|published|reported|text|words|article|analysis|opinion|review(?:ed)?|authored)\s+)?(?:by|par|por)[:\s]+/i, '').replace(/^(?:authors?|from)\s*:\s*/i, '');
    s = s.replace(/\S+@\S+/g, '').replace(/\s*(?:\||•|·|–|—|\bupdated\b|\bpublished\b|\bposted\b|@|\bon (?=[A-Z][a-z]+ \d)).*$/i, '').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,;:.–—-]+|[\s,;:–—-]+$/g, '').trim();
    if (!s || s.length > 90 || /https?:|www\.|\.(?:com|org|net)\b|[<>{}=_#]|\d{2,}/i.test(s) || NOBODY.test(s) || /^(?:staff|guest) (?:writer|reporter|contributor)s?$/i.test(s)) return null;
    if (org) return { org: s, name: s };
    let parts = s.split(/\s*,\s*/).filter(Boolean), suffix = '';
    const initials = parts.length === 2 && !/\s/.test(parts[0]) && DEGREE.test(parts[1]);   // ("Smith, J.D.": his names, not a degree)
    parts = parts.filter((p) => { if (DEGREE.test(p) && !initials) return false; if (SUFFIX.test(p)) { suffix = p; return false; } return true; });
    if (!parts.length) return null;
    if (parts.length > 1 && (turned || initials || (!/\s/.test(parts[0]) && parts[1].split(' ').length <= 3 && !ROLE.test(parts[1]) && !ORG.test(parts[1])))) s = parts[1] + ' ' + parts[0];
    else s = parts[0];
    const lastWords = parts.length > 1 && s !== parts[0] ? parts[0].split(' ').length : 0;
    s = s.replace(/^(?:(?:the(?=\s+(?:rev|hon))|dr|prof|professor|mr|mrs|ms|sir|dame|rev|hon|u\.?s(?=\.?\s+(?:sen|rep))|sen|senator|rep|representative|congress(?:man|woman)|gov|governor|president|secretary|ambassador|lt|col|colonel|gen|capt|captain|admiral)\.?\s+)+(?=\S+\s+\S)/i, '');
    let job = '';
    if (!lastWords) {
      if (/^\S+ [^/]+\/./.test(s)) s = s.split('/')[0].trim();
      const a = s.split(' '), r = a.findIndex((x, i) => i > 1 && JOB.test(x));
      if (r > 1 && !a.slice(1, r).some((x) => /^(?:of|for|to|on|and)$/.test(x))) {
        let k = 2;
        while (k < r && (PARTICLES.has(a[k - 1].toLowerCase()) || /^\p{Lu}\.?$/u.test(a[k - 1]))) k++;
        if (k === 2 && r > 3 && !KIND.test(a[2]) && KIND.test(a[3])) k = 3;
        job = a.slice(k).join(' '); s = a.slice(0, k).join(' ');
      }
      const key = ' ' + plain(s), house = HOUSES.find((o) => key.endsWith(' ' + o)), n = house ? s.split(' ').length - house.split(' ').length : 0;
      if (n > 1) s = s.split(' ').slice(0, n).join(' ').replace(/(?: (?:the|for|of|at|from|via|special|to))+$/i, '');
      const at = /^(\S+ \S+(?: \S+){0,2}?) (for|of|at|in|from|via|special to) (.+)$/i.exec(s);
      if (at && !ORG.test(at[1]) && !NOT_NAMES.test(at[1].split(' ')[0]) && at[1].split(' ').every((x) => /^\p{Lu}/u.test(x) || PARTICLES.has(x.toLowerCase()))
        && (!/^for$/i.test(at[2]) || (!/^america$/i.test(at[3]) && (ORG.test(at[3]) || OUTLETS.has(plain(at[3])) || /^the /i.test(at[3]) || /^\p{Lu}{2,}\b/u.test(at[3]) || /\.\w{2,3}$/.test(at[3]))))) s = at[1];
      if (/^the \S/i.test(s) || OUTLETS.has(plain(s)) || (sure && SURELY.test(s))) return { org: s, name: s };
    }
    if (HAN.test(s)) return { first: '', last: s, suffix: '', name: s };
    if (/^[a-z][a-z.-]*$/.test(s)) return null;   // ("jsmith": what they sign in as)
    let w = s.split(' ').filter((x, i) => !i || !DEGREE.test(x) || /^[A-Z]\.?$/.test(x));   // (first, it's a name: J.D. Vance)
    if (SUFFIX.test(w[w.length - 1])) suffix = w.pop();
    if (!w.length || w.every((x) => CHROME.test(x))) return null;
    if (!sure && (ORG.test(s) || (w.length === 1 && !lastWords))) return ORG.test(s) || /^[A-Z]{2,6}$/.test(s) ? { org: s, name: s } : w[0].length > 1 && /^\p{Lu}/u.test(w[0]) ? { first: '', last: w[0], suffix: '', name: w[0], weak: true } : null;
    if (w.some((x) => CHROME.test(x)) || (w.length > 1 && w[w.length - 1].replace(/\W/g, '').length < 2 && !HAN.test(s))) return null;
    // ("Friends of the Earth": who it's by, but nobody's name)
    if (w.length > 2 && w.slice(1, -1).some((x) => /^(?:for|of|on|to|in|against|without)$/i.test(x)) && w.every((x) => /^\p{Lu}/u.test(x) || /^(?:for|of|on|to|in|against|without|the|and)$/.test(x))) return { org: s, name: s };
    if (w.length > 6 || (!sure && !w.every((x, i) => /^(?:["“‘(]|[dlo]['’])?\p{Lu}/u.test(x) || PARTICLES.has(x.toLowerCase()) || (i && /^(?:y|e|and)$/.test(x))))) return null;
    // (JOHN SMITH, or john smith where it's sure to be one)
    if (w.every((x) => x === x.toUpperCase() || /^Ma?c\p{Lu}+$/u.test(x)) && w.some((x) => /\p{L}{3}/u.test(x))) w = w.map((x) => (/^(?:\p{L}\.?){1,2}$/u.test(x) ? x : cased(x)));
    else if (sure && w.every((x) => x === x.toLowerCase())) w = w.map(cased);
    let k = lastWords ? w.length - lastWords : w.length - 1;
    if (!lastWords) while (k > 1 && PARTICLES.has(w[k - 1].toLowerCase())) k--;
    if (w.length === 1) k = 0;
    const last = w.slice(k).join(' '), first = w.slice(0, k).join(' ');
    return { sure, job, first, last, suffix: suffix && /^[js]r$/i.test(suffix) ? suffix + '.' : suffix, name: [first, last].filter(Boolean).join(' ') };
  }
  // "By Jane Doe, John Smith and Ann Lee, Staff Writers" → each; what they are, when it's said there: { people, role }
  function people(raw, o = {}) {
    let s = tidy(raw).replace(/^(?:(?:story|written|posted|published|reported|words|article|authored)\s+)?(?:by|par|por)[:\s]+/i, '').replace(/^(?:authors?|contributors?|from)\s*[:|]\s*/i, '').replace(/\s*(?:\||•|·|\s-\s|\bupdated\b|\bpublished\b|\b\d+[- ]?min(?:ute)?s?\b|\b(?:medically |fact[- ])?(?:reviewed|checked|edited|translated|illustrated|photographed) by\b|\b(?:photo(?:graph)?|illustration|graphic|video)s? by\b).*$/i, '').replace(DAYS, '');
    if (!s || s.length > 400) return { people: [], role: '' };
    if (wholeOrg(s)) return { people: [{ org: s, name: s }], role: '' };
    const one = s.split(/\s*,\s*/);
    // ("Doe, Jane": one, turned round)
    if (o.turned || (one.length === 2 && !/\s/.test(one[0]) && !/\band\b|&|;/.test(s) && person(s, o))) { const p = person(s, o); return { people: p ? [p] : [], role: '' }; }
    const out = [];
    let role = '';
    for (const part of s.split(/\s*(?:;|,?\s+(?:and|with|&)\s+|,|\s&\s|\s\/\s)\s*/i)) {
      if (!part || DEGREE.test(part)) continue;
      if (SUFFIX.test(part) && out.length) { out[out.length - 1].suffix = /^[js]r$/i.test(part) ? part + '.' : part; continue; }
      // (John Dean is somebody; an associate dean, what somebody is)
      const named = /^\p{Lu}[\p{L}'’-]+ (?:\p{Lu}\.? )?(?:Dean|Judge)$/u.test(part) && !KIND.test(part.split(' ')[0]) && !/^(?:vice|academic|law|federal|retired|district|circuit)\b/i.test(part);
      if (out.length && ROLE.test(part) && !named) { role = role || part; continue; }
      const p = person(part, o);
      if (p) { role = role || p.job || ''; out.push(p); }
    }
    // ("Jane Doe, Politico": one word next to a whole name isn't somebody else)
    return { people: out.some((p) => p.first && !p.org) ? out.filter((p) => !p.weak) : out, role };
  }
  const key = (p) => plain(p.name);
  function once(l) {
    const out = [];
    for (const p of l) if (!out.some((q) => key(q) === key(p) || (q.last && p.last && plain(q.last) === plain(p.last) && plain(q.first)[0] === plain(p.first)[0]))) out.push(p);
    return out;
  }

  // ------------------------------------------------------------------ dates
  const MONTHS = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
  const monthOf = (s) => ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(String(s).slice(0, 3).toLowerCase()) + 1;
  const NAMED = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
  // → { y, m, d } (m and d: 0 when it doesn't say), or null.
  function date(raw, now = Date.now()) {
    const s = tidy(raw), good = (y, m = 0, d = 0) => { y = Number(y); m = Number(m) || 0; d = Number(d) || 0; return y >= 1500 && y <= new Date(now).getFullYear() + 1 && y !== 1970 && m <= 12 && d <= 31 ? { y, m, d: m ? d : 0 } : null; };
    const local = (t) => { const x = new Date(t); return Number.isNaN(x.getTime()) || t > now + 864e5 * 370 ? null : good(x.getFullYear(), x.getMonth() + 1, x.getDate()); };
    if (!s) return null;
    if (/^\d{13}$/.test(s)) return local(Number(s));
    if (/^1\d{9}$/.test(s)) return local(Number(s) * 1000);
    let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*(Z|UTC|GMT|[+-]\d{2}:?\d{2})?)?/i.exec(s);
    if (m) {
      // (late in the evening in New York is the next day in UTC: the day it was here, unless it's no time at all, or in the page's own time zone)
      const utc = m[4] !== undefined && m[7] && /^(?:Z|UTC|GMT|[+-]00:?00)$/i.test(m[7]) && !(Number(m[4]) === 0 && Number(m[5]) === 0);
      return utc ? local(Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5])) : good(m[1], m[2], m[3]);
    }
    if ((m = /^(\d{4})(\d{2})(\d{2})(?:T|$)/.exec(s)) && Number(m[2]) <= 12) return good(m[1], m[2], m[3]);
    if ((m = /^(\d{4})[-/](\d{1,2})$/.exec(s))) return good(m[1], m[2]);
    if ((m = /^(\d{4})$/.exec(s))) return good(m[1]);
    if ((m = new RegExp(`\\b(${NAMED})\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, 'i').exec(s))) return good(m[3], monthOf(m[1]), m[2]);
    if ((m = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${NAMED}),?\\s+(\\d{4})\\b`, 'i').exec(s))) return good(m[3], monthOf(m[2]), m[1]);
    if ((m = /\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/.exec(s))) return Number(m[1]) > 12 ? good(m[3], m[2], m[1]) : good(m[3], m[1], m[2]);
    if ((m = new RegExp(`\\b(${NAMED})\\s+(\\d{4})\\b`, 'i').exec(s))) return good(m[2], monthOf(m[1]));
    if ((m = /\b(\d{1,2})\/(\d{1,2})\/(\d{2})\b/.exec(s)) && Number(m[1]) <= 12) return good(2000 + Number(m[3]), m[1], m[2]);
    return null;
  }
  const DAYS = new RegExp(`\\s*,?\\s*(?:(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\\.?,?\\s*)?(?:${NAMED}\\s+\\d{1,2}|\\d{1,2}\\s+${NAMED}\\s+\\d{4}|\\d{1,2}[/.]\\d{1,2}[/.]\\d{2,4}).*$`, 'i');   // ("Jane Doe March 5, 2024 9:00 AM")
  const dated = (d) => [d.d || '', d.m ? MONTHS[d.m - 1] : '', d.y].filter(Boolean).join(' ');

  // ------------------------------------------------------------------ titles
  const SMALL = new Set('a an the and but for nor or so yet as at by in of on per to via with from into onto than upon amid among between against during without within through toward towards about after before behind below beneath beside besides beyond despite except inside like near outside since throughout under underneath until versus vs. vs'.split(' '));
  const KEEP = new Set('up off out over down'.split(' '));   // (part of the verb as often as not: as the page has it)
  // MLA has titles in capitals whatever the page does: "Why the Fed raised rates again" → "Why the Fed Raised Rates Again".
  function titled(s, lang) {
    if (lang && !/^en\b/.test(lang)) return s;
    if (/[^\u0000-\u024f\u2000-\u206f\u20a0-\u20bf\u2190-\u2bff]/.test(s)) return s;
    let w = s.split(' ');
    const long = w.slice(1).filter((x) => /^\W*\p{L}{2,}/u.test(x) && !SMALL.has(x.toLowerCase()) && !KEEP.has(x.toLowerCase()));
    if (s.length > 12 && s === s.toUpperCase() && w.length > 2) w = w.map((x) => (/\d|\./.test(x) ? x : x.toLowerCase()));
    else if (long.length && long.filter((x) => /^\W*\p{Lu}/u.test(x)).length >= long.length * 0.75) return s;   // (it does already)
    // (iPhone and remoteStorage are written like that, first or not)
    const cap = (x) => (/^[^\p{L}]*\p{Ll}\p{L}*\p{Lu}/u.test(x) ? x : x.replace(/^([^\p{L}\p{N}]*)(\p{L})/u, (_, a, b) => a + b.toUpperCase()));
    return w.map((x, i) => {
      const bare = x.toLowerCase().replace(/^[^\p{L}]+|[^\p{L}.]+$/gu, ''), first = i === 0 || i === w.length - 1 || /[:?!.–—]["”’]?$/.test(w[i - 1]) || /^["“‘(]/.test(x);
      if (/\p{Lu}/u.test(x.slice(1)) || KEEP.has(bare)) return first ? cap(x) : x;
      if (!first && SMALL.has(bare)) return x.toLowerCase();
      return cap(x).replace(/-(\p{L}+)/gu, (m, a) => (SMALL.has(a) ? m : '-' + a[0].toUpperCase() + a.slice(1)));
    }).join(' ');
  }
  // “Title.”: marks in it are single ones, and one that ends with its own ? or ! has no period after it.
  function quoted(t) {
    t = t.replace(/[“”„«»]/g, (c) => (c === '”' || c === '»' ? '’' : '‘')).replace(/(^|[\s(—–-])"/g, '$1‘').replace(/"/g, '’').replace(/(^|[\s(—–-])'/g, '$1‘').replace(/'/g, '’').replace(/\s*[.…]+$/, (m) => (/…|\.\./.test(m) ? '…' : ''));
    return `“${/[?!…]’?$/.test(t) ? t : /[^s]’$/.test(t) ? t.slice(0, -1) + '.’' : t + '.'}”`;
  }

  // ------------------------------------------------------------------ what they are
  const sentences = (t) => tidy(t).replace(/\b(Dr|Mr|Mrs|Ms|Prof|St|Jr|Sr|Ph|U|S|D|No|Inc|Gen|Sen|Rep|Gov|vs|Univ|[A-Z])\.(?=\s)/g, '$1\u0001').split(/(?<=[.!?]["”’]?)\s+(?=["“‘]?\p{Lu})/u).map((s) => s.replace(/\u0001/g, '.').trim());
  const cut = (s, n) => { if (s.length <= n) return s; const c = s.slice(0, n); return c.slice(0, Math.max(c.lastIndexOf(' '), n * 0.6)).replace(/[,;:\s]+$/, '') + '…'; };
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const VERBS = 'serves|served|works|worked|teaches|taught|covers|writes|reports|directs|leads|runs|holds|studies|researches|specializes|heads|chairs|edits|practices';
  // After "is": that it's a job ("wrong about the president" isn't, nor is "a hypocrite, says the senator").
  const OPENS = /^(?:an? |the |one of |both |currently |also |now |(?:professor|director|president|senior|associate|assistant|vice|executive|chief|editor|editorial|staff|head|co-?\w*|founder|founding|chair|dean|former|distinguished|emerit(?:us|a)|adjunct|visiting|clinical|research|managing|deputy|policy|political|national|general|principal|lead|contributing|legal|program|fellow|reporter|writer|journalist|economist|lawyer|attorney|author|scholar|partner|member|ceo)s?\b)/i;
  const isJob = (t) => OPENS.test(t) && ROLE.test(t.replace(/[,;]?\s(?:who|whom|that|which|whose|because|says?|said|told|claims?|according|argues?|and (?:the|his|her) \w+ (?:is|was|has|knows?|will|should|must|can))\b.*$/i, ''));
  const jobIn = (t) => t.replace(/^(?:(?:currently|also|now|both) )+/i, '').replace(/^(?:an?|the) (?=\S)/i, '').trim();
  // "Jane Doe and John Roe are professors of law at Yale."
  function together(texts, [a, b]) {
    const n = (p) => `(?:(?:dr|prof|mr|ms|mrs)\\.? )?(?:${esc(p.name)}|${esc(p.last)})`, re = new RegExp(`^(?:${n(a)} and ${n(b)}|${n(b)} and ${n(a)}) are (.{8,280}?)\\.?$`, 'iu');
    for (const t of texts) for (const l of sentences(t)) { const m = re.exec(l); if (m && isJob(m[1])) { const s = jobIn(m[1]); return s[0].toUpperCase() + s.slice(1); } }
    return '';
  }
  // "Jane Doe is a professor of law at Yale. She…" → "Professor of law at Yale". people: whose it may be about; page: it's about one
  // of them all the same (their own page).
  function said(texts, p, page) {
    if (!p.last) return '';
    const own = [p.name, p.first && `${p.first.split(' ')[0]} ${p.last}`, p.last].filter(Boolean).map((n) => esc(n).replace(/ /g, '(?: \\S{1,12})? '));
    const who = `(?:(?:dr|prof|professor|sen|rep|gov|gen|mr|ms|mrs)\\.? )?(?:${own.join('|')}${page ? '|he|she|they|i' : ''}|the (?:author|writer))`;
    const re = new RegExp(`^(?:about(?: the author)?:? |author:? |by )?${who}(?:,? (?:jr|sr|ph\\.?d|m\\.?d|j\\.?d)\\.?)*(?: \\([^)]{1,60}\\))?(,[^,]{3,120},)? (is|was|has been|am|has (?:covered|taught|reported|written|served|worked)|${VERBS}) (.{8,})$`, 'iu');
    let best = '';
    for (const t of texts) {
      const l = sentences(t.replace(/^about the authors?\s*/i, ''));
      for (let i = 0; i < l.length; i++) {
        const m = re.exec(l[i]);
        if (!m || l[i].length > 700) continue;
        const be = /^(?:is|was|am)$/i.test(m[2]);
        // ("Doe is wrong about this": not what she is)
        if (be ? !isJob(m[3]) : !ROLE.test(m[3]) && !/^(?:covers|teaches|studies|researches|writes about|reports (?:on|for|from)|has (?:covered|taught|reported))\b/i.test(`${m[2]} ${m[3]}`)) continue;
        let s = (be ? jobIn(m[3]) : `${m[2]} ${m[3]}`).trim();
        const next = l[i + 1];
        if (next && s.length + next.length < 240 && new RegExp(`^(?:he|she|they|${who})\\b`, 'iu').test(next) && ROLE.test(next) && !/follow|email|contact|twitter|@/i.test(next)) s += ' ' + next;
        s = s.replace(/\s*(?:Follow|Contact|Email|Reach|Read more|View|You can (?:follow|reach)).*$/, '').replace(/[.\s]+$/, '');
        if (s.length < 6 || /^(?:reading|writing|seen|shown|pictured)\b/i.test(s)) continue;
        s = cut(s, 280);
        s = s[0].toUpperCase() + s.slice(1);
        if (be ? !best || !best.be : !best) best = { s, be };
        if (be) return s;
      }
    }
    return best ? best.s : '';
  }
  // A line that's only what somebody does: "Staff Writer", "Professor of Economics, University of Oxford".
  function roleLine(texts, p) {
    for (const t of texts) {
      if (t.length > 220) continue;
      let s = t;
      for (const n of [p.name, p.first && `${p.first.split(' ')[0]} ${p.last}`]) if (n) s = s.replace(new RegExp(`(?:\\bby\\s+)?${esc(n)}`, 'ig'), ' ');
      s = s.replace(/\S+@\S+|https?:\S+/g, ' ').replace(/^[\s|•·]+/, '').replace(/^(?:about the author|by|written by|author|authors)\b[:|\s]*/i, '').replace(/\s*(?:\||•|·).*$/, '').replace(/\b(?:follow|published|updated|posted|view (?:all|bio|profile)|see all|read more|more (?:from|by)|\d+ (?:min|hours?|days?)).*$/i, '').replace(/^[\s,;:–—-]+|[\s,;:.–—-]+$/g, '').replace(/\s+/g, ' ');
      const at = ROLE.exec(s);
      // (what somebody does starts with it, or nearly: "Breaking news reporter, NPR"; on its own it's a job at a paper)
      if (s.length < 6 || s.length > 140 || !at || s.slice(0, at.index).split(' ').length > 5) continue;
      if (!/,| of | at | for | in | [–-] /.test(s) && !(/\b(?:writer|reporter|editor|columnist|correspondent|contributor|producer|analyst|journalist|critic|fellow|anchor)s?$/i.test(s) && s.split(' ').length <= 5)) continue;
      if (/[.!?] |\b(?:is|are|was|were|be|been|has|have|had|to|will|can|could|would|should|may|might|how|why|what|when|who|which|by|said|says|this|that|we|you|our|your|his|her|their)\b/i.test(s) || !/^\p{Lu}|^\p{Ll}+ \p{L}/u.test(s) || NOBODY.test(s)) continue;
      if (new RegExp(`\\b${NAMED}\\s+\\d`, 'i').test(s)) continue;
      return s[0].toUpperCase() + s.slice(1);
    }
    return '';
  }

  // ------------------------------------------------------------------ JSON-LD
  // Papers and institutes by their names, as they don't all say them.
  const KNOWN = {
    'arxiv.org': 'arXiv', 'x.com': 'X', 'twitter.com': 'X', 'youtube.com': 'YouTube', 'reddit.com': 'Reddit', 'medium.com': 'Medium', 'ncbi.nlm.nih.gov': 'PubMed Central', 'pmc.ncbi.nlm.nih.gov': 'PubMed Central', 'pubmed.ncbi.nlm.nih.gov': 'PubMed', 'jstor.org': 'JSTOR',
    'nytimes.com': 'The New York Times', 'washingtonpost.com': 'The Washington Post', 'wsj.com': 'The Wall Street Journal', 'latimes.com': 'Los Angeles Times', 'usatoday.com': 'USA Today', 'bostonglobe.com': 'The Boston Globe', 'chicagotribune.com': 'Chicago Tribune', 'csmonitor.com': 'The Christian Science Monitor',
    'theguardian.com': 'The Guardian', 'ft.com': 'Financial Times', 'economist.com': 'The Economist', 'theatlantic.com': 'The Atlantic', 'newyorker.com': 'The New Yorker', 'time.com': 'Time', 'newsweek.com': 'Newsweek', 'forbes.com': 'Forbes', 'bloomberg.com': 'Bloomberg', 'businessinsider.com': 'Business Insider', 'axios.com': 'Axios',
    'politico.com': 'Politico', 'politico.eu': 'Politico', 'thehill.com': 'The Hill', 'vox.com': 'Vox', 'slate.com': 'Slate', 'salon.com': 'Salon', 'reason.com': 'Reason', 'nationalreview.com': 'National Review', 'thenation.com': 'The Nation', 'newrepublic.com': 'The New Republic', 'jacobin.com': 'Jacobin', 'motherjones.com': 'Mother Jones', 'propublica.org': 'ProPublica',
    'npr.org': 'NPR', 'pbs.org': 'PBS', 'cnn.com': 'CNN', 'nbcnews.com': 'NBC News', 'cbsnews.com': 'CBS News', 'abcnews.go.com': 'ABC News', 'foxnews.com': 'Fox News', 'cnbc.com': 'CNBC', 'reuters.com': 'Reuters', 'apnews.com': 'AP News', 'aljazeera.com': 'Al Jazeera',
    'foreignaffairs.com': 'Foreign Affairs', 'foreignpolicy.com': 'Foreign Policy', 'theconversation.com': 'The Conversation', 'thediplomat.com': 'The Diplomat', 'warontherocks.com': 'War on the Rocks', 'nationalinterest.org': 'The National Interest', 'lawfaremedia.org': 'Lawfare', 'justsecurity.org': 'Just Security',
    'brookings.edu': 'Brookings', 'heritage.org': 'The Heritage Foundation', 'cato.org': 'Cato Institute', 'csis.org': 'Center for Strategic and International Studies', 'rand.org': 'RAND', 'cfr.org': 'Council on Foreign Relations', 'aei.org': 'American Enterprise Institute', 'americanprogress.org': 'Center for American Progress', 'epi.org': 'Economic Policy Institute',
    'pewresearch.org': 'Pew Research Center', 'carnegieendowment.org': 'Carnegie Endowment for International Peace', 'atlanticcouncil.org': 'Atlantic Council', 'hrw.org': 'Human Rights Watch', 'amnesty.org': 'Amnesty International', 'plato.stanford.edu': 'Stanford Encyclopedia of Philosophy', 'iep.utm.edu': 'Internet Encyclopedia of Philosophy',
    'hbr.org': 'Harvard Business Review', 'scientificamerican.com': 'Scientific American', 'wired.com': 'Wired', 'arstechnica.com': 'Ars Technica', 'theverge.com': 'The Verge', 'technologyreview.com': 'MIT Technology Review', 'britannica.com': 'Encyclopædia Britannica', 'congress.gov': 'Congress.gov', 'whitehouse.gov': 'The White House',
  };
  const OUTLETS = new Set(Object.values(KNOWN).map(plain));
  const HOUSES = [...new Set([...OUTLETS].map((s) => s.replace(/^the /, '')).filter((s) => s.includes(' ')).concat('associated press', 'reuters', 'afp', 'ap', 'upi', 'agence france presse', 'bloomberg news', 'bloomberg opinion', 'bbc', 'bbc news', 'cnn', 'cnn business', 'cnbc', 'msnbc', 'nbc', 'cbs', 'abc', 'npr', 'pbs', 'pbs newshour', 'fox business', 'politico', 'propublica', 'kaiser health news', 'kff health news', 'tribune news service'))].sort((a, b) => b.length - a.length);
  const ARTICLE = /Article|Posting|Report|Review|WebPage|CreativeWork|Book|Thesis|Recipe|HowTo|VideoObject|PodcastEpisode|Dataset|Analysis|Opinion|Background/;
  function nodes(ld) {
    const out = [], ids = new Map();
    const walk = (x, deep) => {
      if (!x || typeof x !== 'object' || deep > 8 || out.length > 400) return;
      if (Array.isArray(x)) { x.forEach((y) => walk(y, deep + 1)); return; }
      if (x['@type']) out.push(x);
      if (typeof x['@id'] === 'string' && Object.keys(x).length > 2) ids.set(x['@id'], x);
      for (const k in x) if (typeof x[k] === 'object') walk(x[k], deep + 1);
    };
    walk(ld, 0);
    const full = (x) => (x && typeof x === 'object' && typeof x['@id'] === 'string' && ids.has(x['@id']) ? Object.assign({}, ids.get(x['@id']), x) : x);
    return { all: out, full };
  }
  const typeOf = (x) => list(x && x['@type']).join(' ');
  const nameOf = (x) => tidy(typeof x === 'string' ? x : x && (typeof x.name === 'object' ? list(x.name)[0] : x.name || [x.givenName, x.familyName].filter(Boolean).join(' ')));
  function jobOf(x, full) {
    if (!x || typeof x !== 'object') return '';
    const job = list(x.jobTitle).map(nameOf).filter(Boolean)[0] || '', at = list(x.affiliation || x.worksFor).map((o) => nameOf(full(o))).filter(Boolean)[0] || '';
    if (!job) return at && !/^https?:/.test(at) ? at : '';
    return !at || plain(job).includes(plain(at)) ? job : `${job}, ${at}`;
  }

  // ------------------------------------------------------------------ the citation
  // raw: gather()'s. now: when. extra: { bio: gather() of the author's own page, video: { title, author, date }, pdf: { title, author, date } }
  // → { text, html, lead, quals, missing: ['author', 'date'], look: an address worth reading for what the author is ('' none), who }
  function cite(raw, { now = Date.now(), bio = null, video = null, pdf = null } = {}) {
    const M = raw.metas || {}, meta = (...names) => { for (const n of names) if (M[n] && M[n][0]) return tidy(M[n][0]); return ''; }, metaAll = (...names) => names.flatMap((n) => M[n] || []).map(tidy).filter(Boolean);
    const host = hostOf(raw.url), lang = raw.lang || (meta('og:locale') || '').toLowerCase().replace('_', '-');
    const wiki = /(?:^|\.)wikipedia\.org$/.test(host);

    // A page that changed without loading anew keeps what the last one said of itself: then only what it shows counts.
    const pathOf = (u) => { try { return decodeURI(new URL(u, raw.url).pathname).replace(/\/+$/, '').toLowerCase(); } catch { return ''; } };
    const claims = [meta('og:url'), raw.canonical].filter((u) => /^https?:|^\//.test(u)).map(pathOf), here = pathOf(raw.url);
    const overlap = (a, b) => { const x = new Set(plain(a).split(' ').filter((w) => w.length > 2)), y = plain(b).split(' ').filter((w) => w.length > 2); return x.size && y.length ? y.filter((w) => x.has(w)).length / Math.min(x.size, y.length) : 0; };
    const h1 = raw.h1s || [], og = meta('og:title', 'twitter:title');
    const stale = claims.length > 0 && !claims.includes(here) && og && overlap(og, raw.title) < 0.4 && !h1.some((t) => overlap(og, t) >= 0.4);

    const { all, full } = nodes(stale ? [] : raw.ld || []);
    const score = (n) => { const t = typeOf(n); return (/Article|Posting|Report|Review|Opinion|Analysis/.test(t) ? 4 : /VideoObject|PodcastEpisode|Book|Thesis/.test(t) ? 2 : 0) + (n.author || n.creator ? 3 : 0) + (n.datePublished ? 2 : 0) + (n.headline ? 1 : 0) + (pathOf(n.url || list(n.mainEntityOfPage)[0]?.['@id'] || '') === here ? 2 : 0); };
    const main = all.filter((n) => ARTICLE.test(typeOf(n)) && !(/WebPage|CreativeWork/.test(typeOf(n)) && !n.author && !n.datePublished && !n.headline)).sort((a, b) => score(b) - score(a))[0] || {};

    // ---- the site, and who's behind it
    const journal = stale ? '' : meta('citation_journal_title', 'citation_conference_title', 'prism.publicationname', 'dc.source'), scholar = !!(journal || (!stale && M.citation_title));
    const publisher = nameOf(full(list(main.publisher)[0])) || nameOf(full(list(main.sourceOrganization)[0]));
    const isPart = list(main.isPartOf).map(full).find((x) => x && /Periodical|WebSite|Blog/.test(typeOf(x)));
    const web = all.find((n) => /^WebSite$/.test(typeOf(n)) && nameOf(n));
    const siteName = (s) => { s = tidy(s).replace(/^https?:\/\/(?:www\.)?/, '').replace(/^@/, ''); const p = s.split(/\s+[|–—-]\s+|\s*\|\s*/); return p[0].length > 1 && p[0].length < 70 ? p[0].replace(/\s*[®™]/g, '').replace(/,?\s+(?:Inc|LLC|Ltd|Co|Corp)\.?$/i, '').replace(/^the(?= \p{Lu})/u, 'The') : ''; };
    const ends = raw.title.split(/\s+[|–—\-·:»]\s+|\s*\|\s*/).filter(Boolean), hostKey = host.replace(/\.[a-z.]{2,6}$/, '').replace(/[^a-z0-9]/g, '');
    const known = KNOWN[host] || KNOWN[host.split('.').slice(-2).join('.')];
    // (the title's own end or start, when it looks like the address: "Headline | The Atlantic", theatlantic.com)
    const fromTitle = ends.length > 1 ? [ends[ends.length - 1], ends[0]].map((s) => s.trim()).find((s) => { const k = plain(s).replace(/ /g, ''), short = s.split(/\s+/).map((w) => w[0]).join('').toLowerCase(); return k.length > 1 && s.length < 60 && (hostKey.includes(k) || k.includes(hostKey) || hostKey.includes(k.replace(/^the/, '')) || (short.length > 1 && hostKey.split(/[^a-z]/).includes(short))); }) : '';
    const site = wiki ? 'Wikipedia' : known || siteName(journal ? '' : meta('og:site_name')) || siteName(nameOf(isPart)) || siteName(fromTitle) || siteName(meta('application-name', 'apple-mobile-web-app-title', 'al:ios:app_name').length > 3 && sameOrg(meta('application-name', 'apple-mobile-web-app-title'), hostKey) ? meta('application-name', 'apple-mobile-web-app-title') : '') || siteName(nameOf(web)) || siteName(publisher) || host;
    // (a publication on Medium is where it's in, and Medium who's behind it)
    const guest = known === 'Medium' && publisher && !sameOrg(publisher, 'Medium') ? siteName(publisher) : '';
    const place = journal || guest || site;

    // ---- its title
    const bare = (s) => {
      let p = tidy(s), again = true;
      while (again) {
        again = false;
        const m = /^(.*\S)\s*(?:\s[|–—\-·:»]|\|)\s+([^|–—]+)$/.exec(p);
        if (m && m[1].length > 5 && (sameOrg(m[2], site) || (publisher && sameOrg(m[2], publisher)) || plain(m[2]).replace(/ /g, '') === hostKey || (fromTitle && m[2] === fromTitle))) { p = m[1]; again = true; }
      }
      const f = /^([^|–—:]+)\s*[|–—:]\s+(.+)$/.exec(p);
      return f && sameOrg(f[1], site) && plain(f[1]).split(' ').length <= 4 && f[2].length > 8 && plain(f[1]) !== plain(p) && (sameOrg(f[1], hostKey) || f[1] === fromTitle) ? f[2] : p;
    };
    // (the headline is the one that's like what the page is called; a blog's name on every page of it isn't)
    const alike = (a, b) => { const x = new Set(plain(a).split(' ')), y = new Set(plain(b).split(' ')); let n = 0; for (const k of y) if (x.has(k)) n++; return (2 * n) / (x.size + y.size || 1); };
    const called = [...ends].sort((a, b) => b.length - a.length)[0] || '', calls = [called, bare(raw.title), og && !stale ? bare(og) : '', !stale && tidy(main.headline)].filter(Boolean);
    const head = h1.filter((t) => t.length > 2 && !sameOrg(t, site)).map((t) => [t, Math.max(...calls.map((n) => alike(t, n)))]).filter(([t, k]) => k >= 0.4 || (calls.every((n) => overlap(t, n) >= 0.6) && plain(t).split(' ').length >= 5)).sort((a, b) => b[1] - a[1]).map(([t]) => t)[0] || '';
    const ogBare = stale ? '' : bare(og);
    let title = pdf && pdf.title ? pdf.title : video ? video.title : !stale && meta('citation_title', 'dc.title', 'dcterms.title') || (head && head.length < 300 ? head : '') || ogBare || tidy(nameOf({ name: main.headline })) || (/\s\|\s.*\s\|\s/.test(raw.title) ? called : '') || bare(raw.title) || (h1[0] || '') || host;
    title = titled(bare(tidy(title)).replace(/\s+([,.;:!?])/g, '$1'), lang);

    // ---- who wrote it
    let who = [], role = '';
    const isSite = (p) => p.sure && p.first && !/\.(?:org|gov|edu|int)$/.test(host) ? false : p.org ? sameOrg(p.org, site) || sameOrg(p.org, host.split('.').slice(-2)[0]) || (publisher && sameOrg(p.org, publisher)) : plain(p.name) === plain(site) || (p.weak && (sameOrg(p.name, site) || hostKey.includes(plain(p.name).replace(/ /g, ''))));
    const take = (l) => { const c = once(l.filter(Boolean)); const own = c.filter((p) => !isSite(p)); if (own.length) who = own.some((p) => !p.org) ? own.filter((p) => !p.org) : own.slice(0, 2); return !!who.length; };
    const authorNodes = list(main.author || main.creator).map(full).flatMap((a) => (a && Array.isArray(a.name) ? a.name.map((n) => Object.assign({}, a, { name: n })) : [a]));
    const fromLd = () => {
      const l = authorNodes.flatMap((a) => {
        const n = nameOf(a), t = typeOf(a);
        if (!n) return [];
        if (/Organization/.test(t) && !/^(?:by )?\p{Lu}\p{L}+ (?:\p{Lu}\.? )?\p{Lu}\p{L}+$/u.test(n)) return [person(n, { org: true })];
        const g = people(n, { sure: /Person/.test(t) && !/,|\band\b|&/.test(n) });
        if (g.role) role = role || g.role;
        return g.people;
      });
      return take(l);
    };
    const shownBy = () => {
      const l = (raw.bylines || []).slice().sort((a, b) => (b.sure ? 2 : 0) + (b.by ? 1 : 0) - (a.sure ? 2 : 0) - (a.by ? 1 : 0) || a.top - b.top);
      for (const b of l) {
        // (well below the headline it's as likely somebody else: one that comments, or wrote something else)
        if (raw.headTop && !b.sure && (b.top < raw.headTop - 600 || b.top > raw.headTop + 1400) && !/^(?:by|written by|about the author)\b/i.test(b.text)) continue;
        const links = b.names.flatMap((n) => people(n.text).people).filter((p) => p.first && !p.org);
        if (links.length && links.length <= 6 && take(links)) return true;
        const g = people(b.text);
        if (g.people.some((p) => p.first && !p.org) && take(g.people.filter((p) => p.first && !p.org))) { role = role || g.role; return true; }
      }
      return false;
    };
    if (video) take([video.author ? { org: video.author, name: video.author } : null]);
    else if (pdf) { const g = people(pdf.author || ''); take(g.people); } else if (wiki) who = [];
    else {
      const cited = stale ? [] : metaAll('citation_author', 'citation_authors', 'bepress_citation_author');
      const dc = stale ? [] : metaAll('dc.creator', 'dcterms.creator', 'dc.contributor');
      if (cited.length) take(cited.flatMap((c) => c.split(/\s*;\s*/)).map((c) => person(c, { sure: true, turned: /^[^,]+,\s*[^,]+$/.test(c) && (!DEGREE.test(c.split(',')[1].trim()) || !/\s/.test(c.split(',')[0].trim())) })));
      if (!who.length && dc.length && scholar) take(dc.map((c) => person(c, { sure: true, turned: /^[^,]+,\s*[^,]+$/.test(c) })));
      if (!who.length || who.every((p) => p.org || p.weak)) { const had = who; who = []; if (!fromLd() || who.every((p) => p.org || p.weak)) { const ldWho = who; who = []; const said2 = stale ? [] : metaAll('author', 'article:author', 'og:article:author', 'parsely-author', 'sailthru.author', 'byl', 'dc.creator', 'dcterms.creator', 'article.author', 'twitter:creator:name', 'cxenseparse:author', 'author_name').filter((s) => !/^https?:|^@/.test(s)); if (!take(said2.flatMap((s) => { const g = people(s); role = role || g.role; return g.people; })) || who.every((p) => p.org || p.weak)) { const metaWho = who; who = []; if (!shownBy()) who = metaWho.length ? metaWho : ldWho.length ? ldWho : had; } } }
      if (stale && !who.length) shownBy();
    }
    who = who.slice(0, 30);
    if (who.length && !who[0].org) title = title.replace(new RegExp(`\\s+(?:[|–—-]|by)\\s+${esc(who[0].name)}\\s*$`, 'i'), '') || title;

    // ---- when
    const first = (...l) => { for (const s of l.flat()) { const d = date(s, now); if (d) return d; } return null; };
    const published = () => {
      if (video) return first(video.date);
      if (pdf) return first(pdf.date);
      if (wiki) return first(main.dateModified, raw.edited);
      const cited = first(metaAll('citation_publication_date', 'citation_date', 'citation_cover_date'), metaAll('citation_online_date'), metaAll('citation_year'));
      if (cited && !stale) return cited;
      if (!stale) {
        const d = first(list(main.datePublished), metaAll('article:published_time', 'og:article:published_time', 'article:published', 'parsely-pub-date', 'sailthru.date', 'datepublished', 'publishdate', 'publicationdate', 'content_publishdate', 'article:post_date', 'dateposted', 'release_date', 'publish-date', 'publish_date', 'publication_date', 'pubdate', 'date', 'dc.date', 'dc.date.issued', 'dcterms.date', 'dcterms.issued', 'dcterms.created', 'dc.date.created', 'cxenseparse:recs:publishtime', 'originalpublicationdate', 'article.published', 'published_at', 'ptime', 'last-published'), list(main.dateCreated), all.map((n) => n.datePublished));
        if (d) return d;
      }
      const times = (raw.times || []).filter((x) => !/updat|modif/i.test(x.text)), near = times.filter((x) => x.pub).concat(times.filter((x) => x.article), times);
      const shown = first(near.flatMap((x) => [x.at, x.text]));
      if (shown) return shown;
      const u = /\/((?:19|20)\d{2})[/-](\d{1,2})(?:[/-](\d{1,2}))?(?:\/|-|$)/.exec(here);
      const inUrl = u && date(u[3] ? `${u[1]}-${u[2]}-${u[3]}` : `${u[1]}-${u[2]}`, now);
      if (inUrl) return inUrl;
      return stale ? null : first(list(main.dateModified), metaAll('article:modified_time', 'og:updated_time', 'last-modified', 'dcterms.modified'), (raw.times || []).flatMap((x) => [x.at, x.text]));
    };
    const when = published();

    // ---- what they are
    const main1 = who.find((p) => !p.org), texts = (raw.bios || []).concat((raw.bylines || []).map((b) => b.text)), institutions = stale ? [] : metaAll('citation_author_institution', 'citation_author_affiliation');
    const qualsOf = (p, i) => {
      const node = authorNodes.find((a) => a && typeof a === 'object' && overlap(nameOf(a), p.name) > 0.6) || all.find((n) => /Person/.test(typeOf(n)) && overlap(nameOf(n), p.name) > 0.6);
      const own = node ? [tidy(node.description)].filter(Boolean) : [];
      const alone = who.length === 1;
      let q = said(own, p, true) || said(texts, p, false);
      if (!q && bio && i === 0) {
        const B = nodes(bio.ld || []), me = B.all.find((n) => /Person/.test(typeOf(n)) && (overlap(nameOf(n), p.name) > 0.6 || typeof n.jobTitle === 'string')), about = [me && tidy(me.description), tidy((bio.metas['og:description'] || [])[0]), tidy((bio.metas.description || [])[0])].filter(Boolean);
        q = said(about, p, true) || said(bio.bios || [], p, true) || jobOf(me, B.full) || roleLine((bio.bios || []).slice(0, 12), p);
      }
      if (!q) q = jobOf(node, full) || (institutions.length ? institutions[institutions.length === who.length ? i : 0] || '' : '');
      if (!q && alone) q = role || roleLine(texts, p);
      // (of several: what comes right after their own name, and isn't about the next one)
      if (!q) for (const t of texts) { const k = t.toLowerCase().indexOf(p.name.toLowerCase()), r = k < 0 ? '' : roleLine([t.slice(k + p.name.length)], p); if (r && !who.some((o) => o !== p && o.last && r.includes(o.last))) { q = r; break; } }
      q = tidy(q).replace(/[\[\]]/g, '').replace(/[\s.,;]+$/, '');
      return plain(q) === plain(p.name) || q.length < 3 || orgKey(q) === orgKey(site) ? '' : cut(q, 300);
    };
    const folks = who.filter((p) => !p.org), each = folks.slice(0, 3).map((p, i) => [p, qualsOf(p, i)]).filter(([, q]) => q);
    const same = each.length > 1 && each.every(([, q]) => q === each[0][1]);
    const quals = !each.length ? (folks.length === 2 ? together(texts, folks) : '') : folks.length === 1 || same ? each[0][1] : each.map(([p, q]) => `${p.last}: ${q}`).join('; ');

    // Their own page on the same site, for when this one doesn't say (Cite page reads it then).
    let look = '';
    if (main1 && !quals && !bio && !video && !pdf) {
      const near = [...authorNodes.map((a) => a && typeof a === 'object' && overlap(nameOf(a), main1.name) > 0.6 ? list(a.url)[0] || list(a.sameAs)[0] || '' : ''), ...(raw.bylines || []).flatMap((b) => b.names.filter((n) => overlap(n.text, main1.name) > 0.6).map((n) => n.href)), ...metaAll('article:author').filter((s) => /^https?:/.test(s))];
      const base = (h) => h.split('.').slice(/\.(?:co|com|org|ac|gov|edu)\.[a-z]{2}$/.test(h) ? -3 : -2).join('.');
      look = near.map((u) => { try { return new URL(u, raw.url).href; } catch { return ''; } }).find((u) => /^https?:/.test(u) && base(hostOf(u)) === base(host) && pathOf(u) !== here && pathOf(u).length > 1) || '';
    }

    // ---- put together
    const flip = (p) => (p.org ? p.org.replace(/^The /i, '') : p.first ? `${p.last}, ${p.first}${p.suffix ? ', ' + p.suffix : ''}` : p.last), straight = (p) => (p.org ? p.org : [p.first, p.last].filter(Boolean).join(' ') + (p.suffix ? ', ' + p.suffix : ''));
    const names = !who.length ? '' : who.length === 1 ? flip(who[0]) : who.length === 2 ? `${flip(who[0])}${who[0].first ? ',' : ''} and ${straight(who[1])}` : `${flip(who[0])}, et al.`;
    const short = (p) => (p.org ? p.org.replace(/^The /i, '') : p.last);
    const lead = `${!who.length ? place : who.length === 1 ? short(who[0]) : who.length === 2 ? `${short(who[0])} and ${short(who[1])}` : `${short(who[0])} et al.`} ${when ? String(when.y).slice(-2) : 'n.d.'}`;
    const doi = stale ? '' : (meta('citation_doi', 'dc.identifier.doi', 'prism.doi', 'bepress_citation_doi') || (/^(?:doi:\s*)?(10\.\d{4,9}\/\S+)$/i.exec(meta('dc.identifier')) || [])[1] || '').replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, '');
    const arxiv = /^arxiv\.org$/.test(host) ? meta('citation_arxiv_id') : '';
    const where = (() => {
      if (doi && /^10\./.test(doi) && scholar && !arxiv) return 'https://doi.org/' + doi;
      let u = raw.url;
      try {
        const x = new URL(raw.url), c = raw.canonical && !stale ? new URL(raw.canonical, raw.url) : null;
        if (c && hostOf(c.href) === host && /^https?:$/.test(c.protocol) && c.pathname.length > 1 && (pathOf(c.href) === here || overlap(c.pathname, x.pathname) > 0.5)) u = c.href;
        else { x.hash = ''; for (const k of [...x.searchParams.keys()]) if (/^(?:utm_|mc_|fb|gclid|igsh|si$|ref|source$|cmp|s_|ito$|smid|smtyp|partner|share|taid|campaign|outputType)/i.test(k)) x.searchParams.delete(k); u = x.href; }
        if (/(?:^|\.)youtube\.com$/.test(host) && x.searchParams.get('v')) u = 'https://www.youtube.com/watch?v=' + x.searchParams.get('v');
      } catch { /* as it is */ }
      return u.replace(/^https?:\/\//, '').replace(/\/$/, '');
    })();
    const vol = stale ? '' : meta('citation_volume', 'prism.volume'), no = stale ? '' : meta('citation_issue', 'prism.number'), from = stale ? '' : meta('citation_firstpage', 'prism.startingpage'), to = stale ? '' : meta('citation_lastpage', 'prism.endingpage');
    const pages = !from || !/^\w{1,8}$/.test(from) ? '' : !to || to === from ? `p. ${from}` : /^\d+$/.test(from + to) && to.length === from.length && to.length > 2 && from.slice(0, -2) === to.slice(0, -2) ? `pp. ${from}-${to.slice(-2)}` : `pp. ${from}-${to}`;
    const backer = wiki ? 'Wikimedia Foundation' : guest ? 'Medium' : journal || !publisher || sameOrg(publisher, site) || /^https?:/.test(publisher) || known === 'YouTube' ? '' : siteName(publisher);
    const today = new Date(now);
    const after = [
      video ? `uploaded by ${video.author}` : '', arxiv ? `arXiv:${arxiv.replace(/^arXiv:/i, '')}` : '', journal && vol ? `vol. ${vol}` : '', journal && no ? `no. ${no}` : '', backer && !who.some((p) => p.org && sameOrg(p.org, backer)) ? backer : '',
      when ? dated(when) : '', journal ? pages : '', where,
    ].filter(Boolean).join(', ');
    // (a video's channel is said as who uploaded it; the citation starts with its title)
    const before = `${names && !video ? names.replace(/\.?$/, '.') + ' ' : ''}${quoted(title)} `;
    const end = doi && journal && /^https:\/\/doi/.test(where) ? '.' : `. Accessed ${dated({ y: today.getFullYear(), m: today.getMonth() + 1, d: today.getDate() })}.`;
    const html = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const tail = `, ${after}${end})${quals ? ` [${quals}]` : ''}`;
    return {
      text: `${lead} (${before}${place}${tail}`, html: `${html(`${lead} (${before}`)}<i>${html(place)}</i>${html(tail)}`,
      lead, quals, title, place, look, who: main1 ? main1.name : '', missing: [!who.length && !wiki && 'author', !when && 'date'].filter(Boolean),
    };
  }

  return { gather, cite, person, people, date, titled, quoted, said };
});
