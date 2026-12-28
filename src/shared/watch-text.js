// Bifrost — pages you watch (main/watch.js): what a page said and what it says now, and whether the difference is one to
// tell you about. A page is read as lines (preload/watch.js); here they're compared the way you'd compare them: whatever
// moved, aged ("3 minutes ago"), or only counts (views, likes) is the same page, and what never holds still isn't news.
// Nothing here loads or shows anything; used by the main process, the window and the Watching page.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WBWatch = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const OFF = '\u0001';    // after a line: it's a button that can't be pressed
  const T = '\u23f1';      // where a time, an age or a countdown was
  const N = '\u2116';      // where a number was

  // ---------------------------------------------------------------- one line
  // How it reads, whatever its spaces, quotes and capitals.
  const norm = (s) => String(s).normalize('NFKC').replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, '').replace(/[\u2018\u2019\u02bc`\u00b4]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase();

  const SOME = "(?:\\d+(?:[.,]\\d+)?|an?|one|two|three|a few|few|several|a couple(?: of)?)";
  const UNIT = '(?:seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|wks?|months?|mos?|years?|yrs?|[smhdwy])';
  const SPAN = `${SOME} ?${UNIT}\\.?(?:,? (?:and )?\\d+ ?${UNIT}\\.?)*`;
  const AGO = new RegExp(`\\b(?:about |around |over |almost |nearly |less than |more than )?${SPAN} (?:ago|earlier)\\b|\\bjust now\\b|\\b(?:a )?moments? ago\\b`, 'g');
  const TOGO = new RegExp(`\\bin (?:about |another )?${SPAN}\\b|\\b${SPAN} (?:left|remaining|to go|from now)\\b|\\b\\d+ ?d(?:ays?)?,?:? ?\\d+ ?h(?:(?:ou)?rs?)?(?:,?:? ?\\d+ ?m(?:in(?:ute)?s?)?)?(?:,?:? ?\\d+ ?s(?:ec(?:ond)?s?)?)?\\b`, 'g');
  // ("3h" on its own, or between dots, is how long ago)
  const BARE = /(^|[·•|] ?)\d+ ?(?:s|m|min|h|hr|d|w|mo|y)(?= ?(?:[·•|]|$))/g;
  const CLOCK = '\\d{1,2}:\\d{2}(?::\\d{2})?(?: ?[ap]\\.?m\\b\\.?)?';
  const DAYS = new RegExp(`\\b(?:today|yesterday|tomorrow|tonight)\\b(?:,? (?:at )?(?:${CLOCK}|\\d{1,2} ?[ap]\\.?m\\b\\.?))?|\\bas soon as (?:${CLOCK}|\\d{1,2} ?[ap]m\\b|\\d+ ?(?:min|hour|hr)(?:ute)?s?\\b)`, 'g');
  const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
  const WEEKDAY = '(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?';
  const DATE = new RegExp(`\\b(?:${WEEKDAY},? )?(?:${MONTH} \\d{1,2}(?:st|nd|rd|th)?(?:,? \\d{4})?|\\d{1,2}(?:st|nd|rd|th)? ${MONTH}(?:,? \\d{4})?|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/.]\\d{1,2}[/.]\\d{2,4}|\\d{1,2}/\\d{1,2})(?:,?(?: at| t|t)? ?${CLOCK})?|\\b${WEEKDAY}(?:,? (?:at )?${CLOCK})`, 'g');
  const SECONDS = /\b\d{1,3}:\d{2}:\d{2}\b(?! ?[ap]\.?m)/g;
  const has = (re, s) => { re.lastIndex = 0; const r = re.test(s); re.lastIndex = 0; return r; };

  // What it says apart from how long ago something was. (dates: a date in it counts as that too: "yesterday" is "Dec 27" a
  // day later)
  const ageless = (n, dates = false) => { const s = n.replace(AGO, T).replace(BARE, `$1${T}`).replace(DAYS, T); return dates ? s.replace(DATE, T) : s; };
  const relative = (n) => has(AGO, n) || has(DAYS, n) || has(BARE, n);

  // How long the words for it say: { ms, rough (its smallest part) }.
  const SIZE = { s: 1e3, m: 6e4, h: 36e5, d: 864e5, w: 6048e5, mo: 2592e6, y: 31536e6 };
  function lasting(words) {
    if (/just now|moment/.test(words)) return { ms: 0, rough: 6e4 };
    let ms = 0, rough = 0;
    for (const [, q, u] of words.matchAll(/(\d+(?:[.,]\d+)?|\ban?\b|one|two|three|few|several|couple)(?: of)?:? ?([a-z]+)/g)) {
      const size = SIZE[/^mo/.test(u) ? 'mo' : u[0]];
      if (!size || !/^(?:s|secs?|seconds?|m|mins?|minutes?|h|hrs?|hours?|d|days?|w|wks?|weeks?|mos?|months?|y|yrs?|years?)$/.test(u)) continue;
      ms += size * (/^\d/.test(q) ? parseFloat(q.replace(',', '.')) : { two: 2, couple: 2, three: 3, few: 3, several: 5 }[q] || 1);
      rough = size;
    }
    return rough ? { ms, rough } : null;
  }
  // How long ago the first age in it is; null when it has none.
  function ageOf(text) {
    AGO.lastIndex = 0;
    const m = AGO.exec(norm(text));
    AGO.lastIndex = 0;
    return m ? lasting(m[0]) : null;
  }
  // Two countdowns that ran on, or two different waits? ("3 days left", then "2 days left", is the first; "ships in 3
  // days", then "ships in 5 days", isn't)
  function ranOn(x, y, passed) {
    const a = [], b = [];
    const p = x.replace(TOGO, (m) => { a.push(lasting(m)); return T; }), q = y.replace(TOGO, (m) => { b.push(lasting(m)); return T; });
    return a.length > 0 && p === q && a.length === b.length && a.every((u, i) => u && b[i] && (passed == null || Math.abs((u.ms - b[i].ms) - passed) <= Math.max(u.rough, b[i].rough) * 1.2));
  }

  // The time of day, and the date, it was read at, when it says them: a clock on the page, or when the page was made.
  // (yours, or the world's: a site's own time zone isn't known)
  function clockless(n, at) {
    const near = (h, m) => { const d = new Date(at); return [[d.getHours(), d.getMinutes()], [d.getUTCHours(), d.getUTCMinutes()]].some(([a, b]) => { const diff = Math.abs((h * 60 + m) - (a * 60 + b)); return Math.min(diff, 1440 - diff) <= 2; }); };
    const d = new Date(at), days = [[d.getFullYear(), d.getMonth(), d.getDate()], [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()]];
    const today = (y, m, day) => days.some(([a, b, c]) => (y == null || y === a) && m === b && day === c);
    const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    let s = n.replace(/\b(\d{1,2}):(\d{2})(?::\d{2})?( ?[ap]\.?m\b\.?)?/g, (all, h, m, ap) => { h = Number(h); if (ap) h = (h % 12) + (/p/.test(ap) ? 12 : 0); return h < 24 && near(h, Number(m)) ? T : all; });
    s = s.replace(new RegExp(`\\b(${MONTH}) (\\d{1,2})(?:st|nd|rd|th)?(?:,? (\\d{4}))?`, 'g'), (all, mo, day, y) => (today(y ? Number(y) : null, MON.indexOf(mo.slice(0, 3)), Number(day)) ? T : all));
    s = s.replace(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? (${MONTH})(?:,? (\\d{4}))?`, 'g'), (all, day, mo, y) => (today(y ? Number(y) : null, MON.indexOf(mo.slice(0, 3)), Number(day)) ? T : all));
    s = s.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (all, y, m, day) => (today(Number(y), Number(m) - 1, Number(day)) ? T : all));
    s = s.replace(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})\b/g, (all, a, b, y) => { y = Number(y) < 100 ? 2000 + Number(y) : Number(y); return today(y, a - 1, Number(b)) || today(y, b - 1, Number(a)) ? T : all; });
    return s === n ? s : s.replace(new RegExp(`\\b${WEEKDAY}\\b,? ?(?=${T})`, 'g'), '');
  }

  // Two lines with a clock in them that's kept time between the two looks, in whatever part of the world it's for. (now, there:
  // a whole number of quarter hours from here, both times the same)
  function keptTime(x, ta, y, tb) {
    const re = /\b(\d{1,2}):(\d{2})(?::(\d{2}))?( ?[ap]\.?m\b\.?)?/g, u = [...x.matchAll(re)], v = [...y.matchAll(re)];
    if (!u.length || u.length !== v.length || ageless(x.replace(re, T), true) !== ageless(y.replace(re, T), true)) return false;
    const off = (m, at) => { const h = Number(m[1]); if (h > 23 || Number(m[2]) > 59) return null; const s = ((m[4] ? h % 12 + (/p/.test(m[4]) ? 12 : 0) : h) * 60 + Number(m[2])) * 60 + (m[3] ? Number(m[3]) : 30), day = m[4] || h > 12 ? 86400 : 43200; return [(((s - at / 1000) % day) + day) % day, day]; };
    const far = (a, by) => Math.min(a % by, by - (a % by));
    return u.every((m, i) => { const a = off(m, ta), b = off(v[i], tb); return !!a && !!b && far(a[0], 900) <= 95 && far(b[0], 900) <= 95 && far(Math.abs(a[0] - b[0]), Math.min(a[1], b[1])) <= 95; });
  }

  // A line that only says when the page was last made ("Last update: 10:45 am EST Dec 28, 2026"): it says so, or it's a time
  // that's just been. (Not a date to come, or long gone; nor one later today: that's when something starts.)
  const HOURS = { est: -5, edt: -4, cst: -6, cdt: -5, mst: -7, mdt: -6, pst: -8, pdt: -7, et: 0, ct: 0, mt: 0, pt: 0, utc: 0, gmt: 0, bst: 1, cet: 1, cest: 2, ist: 5.5 };
  const ZONE = new RegExp(`\\b(${Object.keys(HOURS).join('|')})\\b`), SAYS_SO = /\b(?:last|latest|updated?|refreshed|modified|changed|generated|published|observed|issued|reported|retrieved|checked|as of|current)\b/;
  const WHEN_WORDS = /\b(?:last|latest|updated?|updates?|refreshed|modified|changed|generated|published|posted|observed|issued|reported|retrieved|checked|current|local|page|data|as|of|at|on|time|date|the|was|were|is)\b/g;
  function stamp(n, at) {
    const today = clockless(n, at);
    let s = clockless(today, at - 864e5);
    if (has(DATE, s)) return false;
    const yesterday = today === n && s !== n;
    const m = /\b(\d{1,2}):(\d{2})(?::\d{2})?(?: ?([ap])\.?m\b)?/.exec(n), dated = s !== n || has(DAYS, n);
    s = s.replace(DAYS, T).replace(new RegExp(CLOCK, 'g'), T);
    if (!s.includes(T) || /[\p{L}\d]/u.test(s.replace(ZONE, '').replace(new RegExp(`\\b${WEEKDAY}\\b`, 'g'), '').replace(WHEN_WORDS, ''))) return false;
    if (SAYS_SO.test(n) || yesterday) return true;
    if (!m || !dated) return false;
    const z = ZONE.exec(n), d = new Date(at), shift = z && HOURS[z[1]] ? HOURS[z[1]] * 60 : z && /^(?:utc|gmt)$/.test(z[1]) ? 0 : -d.getTimezoneOffset();
    const now = (((d.getUTCHours() * 60 + d.getUTCMinutes() + shift) % 1440) + 1440) % 1440, then = ((Number(m[1]) % (m[3] ? 12 : 24)) + (m[3] === 'p' ? 12 : 0)) * 60 + Number(m[2]);
    return then - now <= 10;
  }

  // What only counts who came by: views, likes, comments. (Not what there is of something: seats, tickets, results.)
  const COUNTED = "(?:views?|viewers?|viewing|watching|watchers?|likes?|dislikes?|loves?|reactions?|followers?|following|subscribers?|members?|online|users?|visitors?|visits?|hits|reads?|comments?|replies|answers?|editors?|shares?|reposts?|retweets?|quotes?|saves?|saved|favou?rites?|stars?|forks?|votes?|upvotes?|downvotes?|downloads?|plays?|streams?|ratings?|reviews?|sold|bought|claps?|listeners?|listening|people (?:are |have )?(?:viewing|watching|looking|here|online|bought|interested|added)[a-z ]*)";
  const HOW_MANY = '\\d[\\d.,]*\\+? ?(?:[kmb]\\b|thousand|million|billion)?\\+?';
  const COUNT = new RegExp(`\\b\\d+ points? (?=by\\b)|\\b${HOW_MANY} people's carts\\b|\\b${HOW_MANY}(?: [a-z]+)? ${COUNTED}\\b|\\b${COUNTED} ?[:(]? ?${HOW_MANY}\\)?|\\(${HOW_MANY}\\)|\\bno (?:comments?|replies|answers?|reviews?|ratings?|views?|votes?|likes?)\\b`, 'g');
  // ("Jane Doe57": how many comments, stuck to a name; "discuss": none yet)
  const countless = (n) => n.replace(/^\d+(?:\.\d+)? ?[kmb]$/, N).replace(/(\p{L}{4}|(?:\d|[ap]m) (?:utc|gmt|[ecmp][sd]?t))\d{1,5}$/u, `$1${N}`).replace(/(^|\| )discuss$/, `$1${N}`).replace(COUNT, N).replace(SECONDS, T);

  // What kind of line it is: its words, with any number, age, date or made-up code for the ones in it.
  const shape = (s) => ageless(norm(s), true).replace(TOGO, T).replace(/\b(?=[a-z]*\d)(?=\d*[a-z])[a-z0-9]{6,}\b/g, N).replace(/\d+(?:[.,:]\d+)*/g, N);
  // What it says, apart from how long ago and how many came by: the same in two looks moments apart.
  const gist = (s) => countless(ageless(norm(s)).replace(TOGO, T));

  // A line that's only about the one before it: how many, how long ago, and who ("20 points by geox 40 minutes ago | 2 comments").
  function byline(t) {
    const n = norm(t), s = countless(ageless(n, true)).replace(TOGO, T);
    return n.length < 200 && s !== n && /^(?:(?:[a-z]+ )?(?:by|via) \S+(?: \S+){0,2})?$/.test(s.replace(/[\u2116\u23f1]/g, ' ').replace(/[^\p{L}\d@/._-]+/gu, ' ').trim());
  }

  // How alike two lines are, 0 to 1: by the pairs of letters in them.
  function alike(a, b) {
    a = norm(a).slice(0, 400); b = norm(b).slice(0, 400);
    if (a === b) return 1;
    if (a.length < 2 || b.length < 2) return 0;
    const seen = new Map();
    for (let i = 0; i < a.length - 1; i++) { const g = a.slice(i, i + 2); seen.set(g, (seen.get(g) || 0) + 1); }
    let hit = 0;
    for (let i = 0; i < b.length - 1; i++) { const g = b.slice(i, i + 2), n = seen.get(g); if (n) { hit++; seen.set(g, n - 1); } }
    return (2 * hit) / (a.length + b.length - 2);
  }

  const ARRIVES = /\b(?:get it|arriv(?:es?|ing)|deliver(?:y|ed)|pick ?up|shipping)\b/;
  // Whether two lines that aren't the same letter for letter still say the same. (page: of a whole page, where what only
  // counts doesn't matter; ta, tb: when each was read)
  function same(a, b, { page = false, ta = 0, tb = 0 } = {}) {
    const x = norm(a), y = norm(b);
    if (x === y) return true;
    // (another time for something still to come isn't its age)
    if (ta && tb) { const u = whenIs(x, ta), v = whenIs(y, tb); if (u.length === v.length && u.some((t, i) => t !== v[i] && (t > ta + 6e5 || v[i] > tb + 6e5))) return false; }
    let p = ageless(x), q = ageless(y);
    if (p === q) return true;
    if ((relative(x) || relative(y)) && ageless(x, true) === ageless(y, true)) return true;
    if (ranOn(p, q, ta && tb ? tb - ta : null)) return true;
    if (ta && tb) { p = clockless(p, ta); q = clockless(q, tb); if ((p === q && p.includes(T)) || keptTime(x, ta, y, tb)) return true; }
    if (page) {
      // (when it would get there, a day later each day)
      if (ARRIVES.test(x) && ARRIVES.test(y) && ageless(x, true) === ageless(y, true)) return true;
      p = countless(p); q = countless(q);
      if (p === q || (ta && tb && stamp(x, ta) && stamp(y, tb)) || drifted(p, q)) return true;
    }
    return false;
  }
  // Thousands of something, and a few more now; or a search that finds one or two others.
  function drifted(a, b) {
    const big = /\b\d{1,3}(?:,\d{3})+\b/g, some = /\b(\d+)(?=\+? (?:results?|items?|products?|listings?|matches|jobs?)\b)/g;
    for (const [re, least, by] of [[big, 1e4, 0.01], [big, 1e3, 0.004], [some, 50, 0.05]]) {
      const x = a.match(re), y = b.match(re);
      if (!x || !y || x.length !== y.length || a.replace(re, N) !== b.replace(re, N)) continue;
      if (x.every((s, i) => { const u = Number(s.replace(/,/g, '')), v = Number(y[i].replace(/,/g, '')); return u === v || (u >= least && v >= least && Math.abs(u - v) <= u * by); })) return true;
    }
    return false;
  }

  // "Today at 2:00 PM", "tomorrow, 5 pm": when that is.
  const DAY_AND_TIME = /\b(today|tonight|tomorrow|yesterday)\b,? (?:at )?(\d{1,2})(?::(\d{2}))? ?(?:([ap])\.?m\b)?/g;
  function whenIs(n, at) {
    return [...n.matchAll(DAY_AND_TIME)].filter((m) => m[3] || m[4]).map(([, day, h, m, ap]) => {
      const d = new Date(at);
      d.setDate(d.getDate() + (day === 'tomorrow' ? 1 : day === 'yesterday' ? -1 : 0));
      d.setHours((Number(h) % (ap ? 12 : 24)) + (ap === 'p' ? 12 : 0), Number(m || 0), 0, 0);
      return d.getTime();
    });
  }

  // A part, or a page, as a number: the same as the page works out for itself (preload/watch.js).
  const hash = (s) => { let x = 5381; for (let i = 0; i < s.length; i++) x = ((x * 33) ^ s.charCodeAt(i)) >>> 0; return x; };
  const hashOf = (snap, page) => (page ? hash(snap.lines.join('\n')) : hash(snap.lines.join('\n') + '|' + (snap.pic || []).join()) || 1);

  // ---------------------------------------------------------------- numbers and prices
  const SIGN = "(?:US|CA|AU|NZ|HK|S|R|MX)?[$\u20ac\u00a3\u00a5\u20b9\u20a9\u20bd\u20ba\u20aa\u0e3f\u20ab\u20b4\u20a6]", CODE = '(?:USD|EUR|GBP|INR|CAD|AUD|JPY|CHF|SEK|NOK|DKK|PLN|CZK|HUF|RON|TRY|BRL|MXN|ZAR|SGD|HKD|NZD|KRW|CNY|RMB|Rs\\.?|kr\\.?|z\u0142|K\u010d|Ft|lei)';
  const DIGITS = "\\d(?:[\\d.,']|[ \\u00a0\\u202f](?=\\d{3}(?!\\d)))*";
  const MONEY = new RegExp(`(?:${SIGN}|\\b${CODE}) ?-?${DIGITS}|-?${DIGITS} ?(?:${SIGN}|${CODE}(?![a-z]))`, 'i');
  const PLAIN = new RegExp(`-?${DIGITS}(?: ?%)?`);
  // 1,299.00 · 1.299,00 € · 1 299 kr · 3.299 (a price a gallon) → a number
  function toNumber(s, euro = false) {
    let t = String(s).replace(/^[^\d-]+(?=-?\d)/, '').replace(/[^\d.,-]/g, '').replace(/[.,]+$/, '');
    const neg = /^-/.test(t);
    t = t.replace(/-/g, '');
    const dot = t.lastIndexOf('.'), comma = t.lastIndexOf(',');
    let dec = -1;
    if (dot >= 0 && comma >= 0) dec = Math.max(dot, comma);
    else if (dot >= 0) { if (t.indexOf('.') === dot && !(t.length - dot === 4 && euro)) dec = dot; }
    else if (comma >= 0) { if (t.indexOf(',') === comma && t.length - comma !== 4) dec = comma; }
    const v = parseFloat(dec < 0 ? t.replace(/[.,]/g, '') : t.slice(0, dec).replace(/[.,]/g, '') + '.' + t.slice(dec + 1).replace(/[.,]/g, ''));
    return Number.isFinite(v) ? (neg ? -v : v) : null;
  }
  // The number a text is about: its first price that isn't what it was, or what you save; else the number most likely to
  // be it ("CS 37300: 0 seats" is about the seats). { v, s (as written), money }
  const NOT_IT = /(?:\bwas|\bwere|\breg(?:ular)?(?:ly)?|\blist(?: price)?|\bmsrp|\brrp|\borig(?:inal(?:ly)?)?|\bcompare at|\bbefore|\bsaved?|\bup to)\W{0,3}(?:price\W{0,3})?$/i, LESS = /^ ?(?:off|less|back|cash ?back|discount|savings?|coupon)\b/i;
  function number(text) {
    // (cells and lines apart: "95" and "100" next to each other aren't 95 100)
    const t = String(text || '').replace(/([$\u20ac\u00a3\u00a5\u20b9])[\t\n]+(?=\d)/g, '$1').replace(/[\t\n]+/g, ' \u00b7 ');
    let m = null;
    for (let at = 0, i = 0; i < 6; i++) {
      const x = MONEY.exec(t.slice(at));
      if (!x) break;
      x.index += at;
      if (!m) m = x;
      at = x.index + x[0].length;
      if (!NOT_IT.test(t.slice(Math.max(0, x.index - 24), x.index)) && !LESS.test(t.slice(at, at + 16))) { m = x; break; }
    }
    if (m) { const v = toNumber(m[0], /\u20ac|EUR|R\$|kr|BRL|DKK|NOK|SEK|PLN|TRY/i.test(m[0])); if (v != null) return { v, s: m[0].trim().replace(/[.,]+$/, ''), money: true }; }
    let p = null, most = -Infinity;
    for (let at = 0, i = 0; i < 12; i++) {
      const x = PLAIN.exec(t.slice(at));
      if (!x) break;
      const from = at + x.index, to = from + x[0].length, lead = t.slice(0, from), rest = t.slice(to), of = rest.replace(/^ ?(?:\/|of|out of) ?[\d.,]+/, '');
      at = to;
      // (how many of something, or how much; not a course, a room, a year, a time, or a thing's own number)
      const likely = (/%$/.test(x[0]) || /^\+? ?(?:[a-z]+ )?(?:left|available|seats?|spots?|tickets?|in stock|remaining|open|items?|results?|points?|pts|\p{L}{3,})/iu.test(of) ? 2 : 0) + (of !== rest ? 0.5 : 0) + (/(?:^|[^\d])[:=]\s*$/.test(lead) ? 1 : 0)
        - (/\b[A-Z]{2,5}[ -]?$|#\s*$|\bno\.? ?$|\p{L}$/u.test(lead) ? 3 : 0) - (/\p{L}\s*$/u.test(lead) ? 1 : 0) - (/^:\d|^\p{L}{1,2}\b/u.test(rest) || /\d:$/.test(lead) ? 2 : 0) - (/^(?:19|20)\d\d$/.test(x[0].trim()) ? 2 : 0);
      if (likely > most) { most = likely; p = x[0]; }
    }
    const v = p == null || most <= -2 ? null : toNumber(p);
    return v == null ? null : { v, s: p.trim().replace(/[.,]+$/, ''), money: false };
  }

  // ---------------------------------------------------------------- a page then and now
  // a, b: { lines, at (each one's place), places, time }. noise: what doesn't count on this page ({ places, shapes }).
  // Answers what's different: { pairs: [{ from, to, label, place }], added: [{ text, place }], removed: [{ text, place }],
  // big: most of it }, or null when it says the same. (after: what's right before each, to know the spot by)
  function diff(a, b, { page = false, noise = null } = {}) {
    const placeOf = (s, i) => (s.places && s.at ? s.places[s.at[i]] || '' : '');
    // Letter for letter first: nearly every line is. (of several that say the same, "Pending", the one after the same line)
    const kept = new Uint8Array(b.lines.length), goneFlag = new Uint8Array(a.lines.length).fill(1);
    for (const key of [(s, i) => `${i ? s.lines[i - 1] : ''}\n${s.lines[i]}`, (s, i) => s.lines[i]]) {
      const left = new Map(), next = new Map();
      for (let i = 0; i < a.lines.length; i++) if (goneFlag[i]) { const k = key(a, i), l = left.get(k); if (l) l.push(i); else left.set(k, [i]); }
      for (let j = 0; j < b.lines.length; j++) {
        if (kept[j]) continue;
        const k = key(b, j), l = left.get(k), n = next.get(k) || 0;
        if (l && n < l.length) { goneFlag[l[n]] = 0; kept[j] = 1; next.set(k, n + 1); }
      }
    }
    let gone = [], fresh = [];
    for (let i = 0; i < goneFlag.length; i++) if (goneFlag[i]) gone.push(i);
    for (let j = 0; j < kept.length; j++) if (!kept[j]) fresh.push(j);
    if (!gone.length && !fresh.length) return null;
    // Then what still says the same (another age, another count).
    const opts = { page, ta: a.time, tb: b.time };
    if (gone.length && fresh.length) {
      // (looked for among those of its kind; of a whole page also by what's left without its counts: "1 comment", "2 comments",
      // "discuss" are of three kinds)
      const by = new Map(), back = new Set(), kinds = (t) => (page ? [shape(t), '=' + gist(t)] : [shape(t)]);
      for (const i of gone) for (const k of kinds(a.lines[i])) { const l = by.get(k); if (l) l.push(i); else by.set(k, [i]); }
      fresh = fresh.filter((j) => {
        for (const k of kinds(b.lines[j])) {
          const i = (by.get(k) || []).find((x) => !back.has(x) && same(a.lines[x], b.lines[j], opts));
          if (i != null) { back.add(i); kept[j] = 1; return false; }
        }
        return true;
      });
      gone = gone.filter((i) => !back.has(i));
      for (const i of back) goneFlag[i] = 0;
      // (an age that turned into a date has another shape)
      if (gone.length && fresh.length && gone.length * fresh.length < 40000) {
        const aged = gone.filter((i) => relative(norm(a.lines[i])));
        for (const i of aged) { const j = fresh.find((x) => same(a.lines[i], b.lines[x], opts)); if (j != null) { fresh.splice(fresh.indexOf(j), 1); gone.splice(gone.indexOf(i), 1); goneFlag[i] = 0; kept[j] = 1; } }
      }
    }
    const before = (s, i, same) => { for (let k = i - 1; k >= 0 && k > i - 40; k--) if (same(k)) return gist(s.lines[k]).slice(0, 60); return ''; };
    const afterA = (i) => before(a, i, (k) => !goneFlag[k]), afterB = (j) => before(b, j, (k) => kept[k]);
    // What never holds still here.
    if (noise) {
      const quiet = (t, p, after) => (noise.places && noise.places[p]) || (noise.shapes && noise.shapes[shape(t)]) || (noise.spots && noise.spots[p + '|' + after]);
      gone = gone.filter((i) => !quiet(a.lines[i], placeOf(a, i), afterA(i)));
      fresh = fresh.filter((j) => !quiet(b.lines[j], placeOf(b, j), afterB(j)));
    }
    if (!gone.length && !fresh.length) return null;
    // Which of the new took the place of which of the old: by what they say, where they are, and what's before them.
    const rankA = [], rankB = [];
    { let r = 0; for (let i = 0; i < goneFlag.length; i++) { rankA[i] = r; if (!goneFlag[i]) r++; } }
    { let r = 0; for (let j = 0; j < kept.length; j++) { rankB[j] = r; if (kept[j]) r++; } }
    const pairs = [], usedA = new Set(), usedB = new Set();
    const pair = (i, j) => { usedA.add(i); usedB.add(j); pairs.push({ i, j }); };
    if (gone.length && fresh.length && gone.length * fresh.length <= 90000) {
      const cand = [];
      for (const i of gone) for (const j of fresh) {
        const far = Math.abs(rankA[i] - rankB[j]);
        if (far > 40) continue;
        const like = alike(a.lines[i], b.lines[j]), there = placeOf(a, i) === placeOf(b, j);
        const s = like * 0.65 + (there ? 0.2 : 0) + (far === 0 ? 0.15 : far <= 2 ? 0.07 : 0);
        if (s >= 0.5) cand.push([s, i, j]);
      }
      cand.sort((x, y) => y[0] - x[0]);
      for (const [, i, j] of cand) if (!usedA.has(i) && !usedB.has(j)) pair(i, j);
      // (nothing alike, but one for one in the same spot: "Sold out", then "Add to cart")
      const spots = new Map();
      const spot = (r, p) => { const k = r + '|' + p; let s = spots.get(k); if (!s) spots.set(k, (s = { a: [], b: [] })); return s; };
      for (const i of gone) if (!usedA.has(i)) spot(rankA[i], placeOf(a, i)).a.push(i);
      for (const j of fresh) if (!usedB.has(j)) spot(rankB[j], placeOf(b, j)).b.push(j);
      for (const s of spots.values()) if (s.a.length && s.a.length === s.b.length) s.a.forEach((i, k) => pair(i, s.b[k]));
    }
    // (what's right before a line, when that's a name for it: "Price", "Status:"; or right after it, in a list of prices with
    // what each is of under it)
    const firstAt = (p) => b.lines.findIndex((_, k) => placeOf(b, k) === p);
    const label = (j) => {
      const own = b.lines[j], here = placeOf(b, j), over = here.split('>').slice(0, -1).join('>');
      const name = (t, k) => (t.length <= 32 && !t.includes('\t') && !/[.!?]$/.test(t) && !/\d/.test(t) && own.length <= 60 && own.split(/\s+/).length <= 5 && (/:$/.test(t) || (placeOf(b, k).split('>').slice(0, -1).join('>') === over && t.split(/\s+/).length <= 4)) ? t.replace(/\s*:$/, '') : '');
      for (let k = j - 1; k >= 0 && k >= j - 2; k--) {
        const t = b.lines[k], there = placeOf(b, k);
        // (past another number that's new too: the old price, before this one)
        if (!kept[k] && !(t.length <= 24 && /\d/.test(t))) return '';
        if (!kept[k] || /(^|>)h[12]\b[^>]*$/.test(there)) continue;
        const says = name(t, k);
        if (!says || /:$/.test(t) || there === here || firstAt(there) < firstAt(here)) return says;
        return j + 1 < b.lines.length && kept[j + 1] && placeOf(b, j + 1) === there ? name(b.lines[j + 1], j + 1) : '';
      }
      return '';
    };
    pairs.sort((x, y) => x.j - y.j);
    // (whose, how old and how many, of something in a list that's new or gone: its name says it all)
    // (a tag or two may be between them)
    const ofOther = (s, i, other) => { if (!page || !byline(s.lines[i])) return false; for (let k = i - 1; k >= 0 && k >= i - 3 && !byline(s.lines[k]); k--) if (other(k)) return true; return false; };
    const newOne = (j) => ofOther(b, j, (k) => !kept[k]), goneOne = (i) => ofOther(a, i, (k) => goneFlag[k]);
    // (nor does one of many in a list turn into another altogether: that one's gone, and this one's new)
    const crowd = (s) => { const n = new Map(); s.lines.forEach((_, k) => { const p = placeOf(s, k); n.set(p, (n.get(p) || 0) + 1); }); return n; };
    const many = page ? [crowd(a), crowd(b)] : null, long = (t) => t.trim().split(/\s+/).length >= 4;
    for (let k = pairs.length - 1; page && k >= 0; k--) {
      const { i, j } = pairs[k], p = placeOf(b, j);
      if (Math.max(many[0].get(p) || 0, many[1].get(p) || 0) >= 3 && long(a.lines[i]) && long(b.lines[j]) && !byline(b.lines[j]) && alike(a.lines[i], b.lines[j]) < 0.5) { pairs.splice(k, 1); usedA.delete(i); usedB.delete(j); }
    }
    const out = {
      pairs: pairs.filter(({ i, j }) => !((newOne(j) || goneOne(i)) && byline(a.lines[i]) && byline(b.lines[j]))).map(({ i, j }) => ({ from: a.lines[i], to: b.lines[j], label: label(j), place: placeOf(b, j), after: afterB(j) })),
      added: fresh.filter((j) => !usedB.has(j) && !newOne(j)).map((j) => ({ text: b.lines[j], place: placeOf(b, j), after: afterB(j) })),
      removed: gone.filter((i) => !usedA.has(i) && !goneOne(i)).map((i) => ({ text: a.lines[i], place: placeOf(a, i), after: afterA(i) })),
    };
    if (page) {
      // Numbers with nothing said of them, one of many in the same place: a price among those of things a shop picks afresh
      // each time, how many voted for each of a list. (What they belong to is a line of its own, and told when it's new.)
      const only = (t) => /^[^\p{L}]*\d[^\p{L}]*$|^free(?: to play)?$/iu.test(t);
      const listed = (l) => Math.max(many[0].get(l.place) || 0, many[1].get(l.place) || 0) >= 3;
      out.added = out.added.filter((l) => !(only(l.text) && listed(l)));
      out.removed = out.removed.filter((l) => !(only(l.text) && listed(l)));
      // (…a whole column of them: a shop's other things, by their prices alone)
      const says = (s, k) => k >= 0 && k < s.lines.length && /\p{L}{2}/u.test(s.lines[k]) && !byline(s.lines[k]);
      const nameless = (s, place) => { let n = 0, m = 0; s.lines.forEach((t, k) => { if (placeOf(s, k) !== place || !only(t)) return; n++; if (!says(s, k - 1) && !(MONEY.test(t) && says(s, k + 1))) m++; }); return n >= 3 && m >= n * 0.6; };
      const known = new Map();
      out.pairs = out.pairs.filter((p) => { if (!listed(p) || !only(p.from) || !only(p.to)) return true; if (!known.has(p.place)) known.set(p.place, nameless(b, p.place)); return !known.get(p.place); });
      const ticks = out.pairs.filter((p) => listed(p) && /^\d+$/.test(p.from) && /^\d+$/.test(p.to) && Math.abs(p.to - p.from) <= Math.max(3, p.from * 0.02));
      if (ticks.length) out.pairs = out.pairs.filter((p) => !(ticks.includes(p) && ticks.filter((q) => q.place === p.place).length > 1));
      if (!out.pairs.length && !out.added.length && !out.removed.length) return null;
    }
    const n = gone.length + fresh.length;
    out.big = n > 30 && n > (a.lines.length + b.lines.length) * 0.5;
    return out;
  }

  // Of two looks at a page that's different, what both of them saw: that's what changed. The rest came and went between
  // them (loose), and so isn't news. (part: one part of a page, not a whole one: a number in it counts even while it keeps
  // moving, the price at an auction, say)
  function agree(x, y, { part = false } = {}) {
    if (!x || !y) return { real: null, loose: [...items(x), ...items(y)] };
    const now = (d) => new Set([...d.pairs.map((p) => gist(p.to)), ...d.added.map((l) => gist(l.text))]);
    const then = (d) => new Set([...d.pairs.map((p) => gist(p.from)), ...d.removed.map((l) => gist(l.text))]);
    const xn = now(x), xt = then(x), yn = now(y), yt = then(y);
    const real = { pairs: [], added: [], removed: [], big: x.big && y.big }, loose = [];
    // (still moving, but the same kind of thing: other numbers in it)
    const kinds = (d) => new Set([...d.pairs.map((p) => shape(p.to)), ...d.added.map((l) => shape(l.text))]);
    const xk = part ? kinds(x) : null, yk = part ? kinds(y) : null;
    for (const p of y.pairs) (xn.has(gist(p.to)) || (part && xk.has(shape(p.to))) ? real.pairs : loose).push(p);
    for (const l of y.added) (xn.has(gist(l.text)) || (part && xk.has(shape(l.text))) ? real.added : loose).push(l);
    for (const l of y.removed) (xt.has(gist(l.text)) ? real.removed : loose).push(l);
    for (const p of x.pairs) if (!yn.has(gist(p.to)) && !(part && yk.has(shape(p.to)))) loose.push(p);
    for (const l of x.added) if (!yn.has(gist(l.text)) && !(part && yk.has(shape(l.text)))) loose.push(l);
    for (const l of x.removed) if (!yt.has(gist(l.text))) loose.push(l);
    return { real: real.pairs.length || real.added.length || real.removed.length ? real : null, loose };
  }
  const items = (d) => (d ? [...d.pairs, ...d.added, ...d.removed] : []);

  // What came and went between two looks isn't told of again: by what kind of line it is, when only its numbers move; by its
  // place on the page, when that has a name of its own and is given over to it (an ad, a "you may also like"); else by the
  // spot it's in, right after what's before it. all: what's there of the page, to tell how much of a place it is.
  function learn(noise, loose, snap = null) {
    const out = { places: Object.assign({}, noise && noise.places), shapes: Object.assign({}, noise && noise.shapes), spots: Object.assign({}, noise && noise.spots) };
    if (!loose || !loose.length) return out;
    const here = new Map(), all = new Map();
    if (snap && snap.at) for (const p of snap.at) { const s = snap.places[p] || ''; all.set(s, (all.get(s) || 0) + 1); }
    for (const l of loose) { const p = l.place || ''; here.set(p, (here.get(p) || 0) + (l.from != null || l.text != null ? 1 : 0)); }
    const bare = new RegExp(`[${N}${T}\\s.,:%()/-]`, 'g');
    for (const l of loose) {
      const t = l.text != null ? l.text : l.to, k = shape(t), p = l.place || '';
      if (/[\u2116\u23f1]/.test(k) && k.replace(bare, '').length >= 3 && (l.from == null || shape(l.from) === k)) { out.shapes[k] = 1; continue; }
      if (/[.#]/.test(p.split('>').pop()) && here.get(p) >= (all.get(p) || 1) * 0.8) out.places[p] = 1;
      else out.spots[p + '|' + (l.after || '')] = 1;
    }
    const cap = (o) => { const k = Object.keys(o); for (const x of k.slice(0, Math.max(0, k.length - 400))) delete o[x]; return o; };
    cap(out.places); cap(out.shapes); cap(out.spots);
    return out;
  }

  // ---------------------------------------------------------------- what you asked to be told of
  const says = (snap, text) => { const want = norm(text); return !!want && norm(snap.lines.join(' ').replace(/[\t\u0001]/g, ' ')).includes(want); };
  const valueOf = (snap) => number(snap.plain != null ? snap.plain : snap.lines.join('\n'));
  // base: how it was ({ snap, had, v }); snap: how it is. Answers { hit: what to tell, turn: it's worth another look, told or not }.
  function see(want, base, snap, { page = false, noise = null } = {}) {
    const w = want || { type: 'any' };
    if (w.type === 'below' || w.type === 'above') {
      const now = valueOf(snap), was = base.v, on = (v) => (w.type === 'below' ? v < w.n : v > w.n), further = (v, u) => (w.type === 'below' ? v < u : v > u);
      if (!now) return { hit: null, turn: false };
      const hit = on(now.v) && (was == null || !on(was) || further(now.v, was)) ? { type: 'number', from: base.s || '', to: now.s, v: now.v, was: was == null ? null : was, n: w.n, way: w.type } : null;
      return { hit, turn: !!hit || (was != null && on(was) !== on(now.v)) };
    }
    if (w.type === 'says' || w.type === 'unsays') {
      const now = says(snap, w.text), had = !!base.had, turned = now !== had;
      return { hit: turned && now === (w.type === 'says') ? { type: w.type, text: w.text, line: now ? lineWith(snap, w.text) : instead(base.snap, snap, w.text, page, noise) } : null, turn: turned };
    }
    // (an "updated 3 days ago" you picked: it's news when it's suddenly less long ago)
    if (!page && snap.lines.length <= 3) {
      const x = ageOf(base.snap.lines.join(' ')), y = ageOf(snap.lines.join(' '));
      if (x && y && base.snap.time && snap.time) {
        const moved = (snap.time - y.ms) - (base.snap.time - x.ms);
        if (moved > Math.max(x.rough, y.rough, 6e4) * 1.5) { const p = { from: base.snap.lines.join(' '), to: snap.lines.join(' '), label: '', place: '' }; return { hit: { type: 'any', pairs: [p], added: [], removed: [] }, turn: true }; }
      }
    }
    const d = diff(base.snap, snap, { page: page || !counts(base.snap), noise });
    if (d) return { hit: Object.assign({ type: 'any' }, d), turn: true };
    if (!page && (base.snap.pic || snap.pic) && String(base.snap.pic || '') !== String(snap.pic || '')) return { hit: { type: 'picture', pairs: [], added: [], removed: [] }, turn: true };
    return { hit: null, turn: false };
  }
  // (a count you picked, views or likes, is what you want to know of; one next to a price or a name isn't)
  const counts = (snap) => snap.lines.every((l) => !/\p{L}{3}/u.test(countless(norm(l))));
  const lineWith = (snap, text) => { const want = norm(text); return snap.lines.find((l) => norm(l).includes(want)) || ''; };
  // (what's there in its place: "Sold out" is gone, and it says "Add to cart")
  function instead(was, snap, text, page, noise) {
    const d = was && diff(was, snap, { page, noise });
    if (!d) return '';
    const want = norm(text), p = d.pairs.find((x) => norm(x.from).includes(want));
    return p ? p.to : (d.added[0] || {}).text || '';
  }

  // ---------------------------------------------------------------- pages that aren't the page
  const HUMAN = /just a moment|attention required|are you (?:a )?(?:human|robot)|whether you(?:'re| are) (?:a )?human|(?:code|characters?) (?:is |are )?(?:shown )?in the image|unusual behaviou?r|(?:confirm|make sure|sure) (?:that )?you(?:'re| are) (?:a )?(?:human|not a robot)|performing security verification|verify(?:ing)? (?:that )?you(?:'re| are)? (?:a )?human|robot check|captcha|checking (?:if the site connection is secure|your browser)|unusual (?:traffic|activity)|press (?:and|&) hold|pardon our interruption|security (?:check|verification)|prove you'?re (?:not a robot|human)|enable javascript and cookies to continue/;
  const DENIED = /access (?:to this page (?:has been )?|is )?denied|request blocked|you have been blocked|forbidden/;
  const LOGIN_URL = /(?:^|[/.?&_-])(?:log-?in|sign-?in|sso|saml2?|oauth2?|adfs|cas|idp|auth(?:enticate|orize)?|session\/new|account\/begin|servicelogin)(?:$|[/.?&=_-])/i;
  const LOGIN = /(?:session|login) (?:has )?(?:expired|timed out|ended)|(?:been|were) (?:signed|logged) out|(?:please|must|need to) (?:sign|log) ?in|(?:sign|log) ?in (?:to|with) (?:continue|view|see|access|your)|^(?:sign|log) ?in$/;
  const SICK = /something went wrong|an? (?:unexpected )?error (?:has )?occurred|temporarily (?:unavailable|down|offline)|(?:under|scheduled|undergoing) maintenance|service unavailable|bad gateway|gateway time-?out|internal server error|too many requests|rate limit(?:ed)?|try again (?:later|in a)|(?:could not|couldn't|can't) be (?:loaded|displayed|reached)|database error|site is down/;
  const OFFLINE = new Set([-106, -105, -137, -21, -109, -130]);   // no connection, no DNS, the network changed, no way there, a proxy that doesn't answer
  // Why what was loaded isn't the page you're watching, or '' when it is. got: { error, status, url, title, password (it asks for one), snap }
  // base: how the page was, when that's known.
  function trouble(got, base = null) {
    if (got.error) return OFFLINE.has(got.error) ? 'offline' : 'down';
    const lines = got.snap ? got.snap.lines : [], few = lines.length < 60, text = norm(lines.slice(0, 80).join(' ')), title = norm(got.title || '');
    const was = base && base.snap ? base.snap.page || base.snap : null;
    const common = was && was.lines.length ? (() => { const s = new Set(lines); return was.lines.filter((l) => s.has(l)).length / was.lines.length; })() : 1;
    const lost = !was || common < 0.6;
    if (few && lost && (HUMAN.test(title) || HUMAN.test(text))) return 'human';
    if (few && lost && was && /(?:you have|request has|you've) been blocked/.test(text)) return 'refused';
    const st = got.status || 200;
    const askedBefore = !!(base && base.password);
    const moved = base && base.url ? !samePlace(base.url, got.url) : false;
    if (st === 401 || (!askedBefore && lost && ((got.password && (moved || got.part === false || common < 0.4)) || (moved && LOGIN_URL.test(got.url || '')) || (few && (LOGIN.test(text) || LOGIN.test(title)))))) return 'signin';
    if (st === 404 || st === 410) return 'missing';
    if (st === 429) return 'busy';
    if (st === 403) return lost ? (DENIED.test(text + ' ' + title) || few ? 'refused' : '') : '';
    if (st >= 500) return lost ? 'down' : '';
    if (few && lost && was && (SICK.test(text) || SICK.test(title) || DENIED.test(title))) return 'down';
    if (!lines.length && (!was || was.lines.length)) return 'empty';
    return '';
  }
  const samePlace = (a, b) => { try { const x = new URL(a), y = new URL(b); return x.hostname.replace(/^www\./, '') === y.hostname.replace(/^www\./, '') && x.pathname.replace(/\/$/, '') === y.pathname.replace(/\/$/, ''); } catch { return a === b; } };

  // Where a page can be read, when it draws what it says itself, as a picture: Google's documents, sheets and slides, which
  // have a plain page of the same for that.
  function readable(url) {
    const m = /^https:\/\/docs\.google\.com\/(document|spreadsheets|presentation)\/((?:u\/\d+\/)?d\/(?!e\/)[\w-]+)/.exec(url || '');
    if (!m) return url;
    if (m[1] === 'document') return `https://docs.google.com/document/${m[2]}/mobilebasic`;
    if (m[1] === 'presentation') return `https://docs.google.com/presentation/${m[2]}/htmlpresent`;
    const gid = /[#?&]gid=(\d+)/.exec(url);
    return `https://docs.google.com/spreadsheets/${m[2]}/gviz/tq?tqx=out:html${gid ? `&gid=${gid[1]}` : ''}`;
  }

  // ---------------------------------------------------------------- in words
  const clip = (s, n = 90) => { s = String(s).replace(/\t+/g, ' \u00b7 ').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '\u2026' : s; };
  const bare = (s, n) => clip(String(s).replace(/\u0001/g, ''), n);
  const show = (s, n) => (String(s).endsWith(OFF) ? clip(String(s).slice(0, -1), n) + ' (can\u2019t be pressed)' : clip(s, n));
  // Of a long line where only a bit is different: that bit, with a few words around it.
  function bit(from, to) {
    const a = String(from).replace(/\t/g, ' \u00b7 ').split(/\s+/), b = String(to).replace(/\t/g, ' \u00b7 ').split(/\s+/);
    let i = 0, j = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
    const lead = Math.max(0, i - 4);
    // (2:00 PM, 5 kg, 95 %: the unit belongs to it)
    const unit = j && a.length - j > i && b.length - j > i && b[b.length - j].length <= 3 && /^[a-z%.]+$/i.test(b[b.length - j]) ? ' ' + b[b.length - j] : '';
    const mid = (l) => { const t = l.slice(i, l.length - j).join(' '); return t && t + unit; };
    return { from: mid(a), to: mid(b), before: (lead ? '\u2026' : '') + b.slice(lead, i).join(' '), same: i + j };
  }
  function pairText({ from, to, label }) {
    if (from.endsWith(OFF) && norm(from.slice(0, -1)) === norm(to)) return `\u201c${clip(to, 50)}\u201d can be pressed now`;
    if (to.endsWith(OFF) && norm(to.slice(0, -1)) === norm(from)) return `\u201c${clip(from, 50)}\u201d can\u2019t be pressed any more`;
    if (from.endsWith(OFF)) from = from.slice(0, -1);
    if (to.endsWith(OFF)) to = to.slice(0, -1);
    const name = /^([^\t:]{1,40}:)(?!(?<=\d:)\d) ?(?=\S)/.exec(from);   // ("Status: ", not "at 5:" of 5:00)
    if (name && to.startsWith(name[1]) && to.length > name[0].length && !/^\d/.test(name[1])) { label = name[1].slice(0, -1); from = from.slice(name[0].length); to = to.slice(name[1].length).trim(); }
    const x = bit(from, to), long = from.length > 44 || to.length > 44 || from.includes('\t');
    // ("Price $129.99", then "Price $99.99": the word once, and by how much)
    if (!long && x.before && x.from && x.to && moved(x.from, x.to)) return `${label ? clip(label, 32) + ': ' : ''}${x.before} ${x.from} \u2192 ${x.to}${moved(x.from, x.to)}`;
    if (long && x.same && x.from.length <= 44 && x.to.length <= 60) {
      if (!x.from) return x.before ? clip(`${x.before} ${x.to}`, 110) : show(to, 110);
      if (!x.to) return x.before ? `${clip(x.before, 60)}: \u201c${clip(x.from, 50)}\u201d is gone` : `\u201c${clip(x.from, 50)}\u201d is gone from \u201c${show(to, 60)}\u201d`;
      return `${x.before ? clip(x.before, 60) + ' ' : ''}${clip(x.from, 44)} \u2192 ${clip(x.to, 60)}`;
    }
    return `${label ? clip(label, 32) + ': ' : ''}${show(from, 60)} \u2192 ${show(to, 80)}${moved(from, to)}`;
  }
  // (one price that became another, and nothing else: by how much)
  function moved(from, to) {
    const a = number(from), b = number(to);
    if (!a || !b || !a.money || !b.money || norm(a.s) !== norm(from) || norm(b.s) !== norm(to)) return '';
    return by(a.v, b.v);
  }
  const by = (was, v) => { const pct = was ? Math.round(Math.abs(v - was) / Math.abs(was) * 100) : 0; return pct >= 1 ? ` (${v < was ? 'down' : 'up'} ${pct}%)` : ''; };
  // What changed, in a line or a few: what a notification says, and the list.
  function tell(change, { max = 3 } = {}) {
    const c = change || {};
    if (c.type === 'number') return [`${c.from ? c.from + ' \u2192 ' : ''}${c.to}${c.was != null ? by(c.was, c.v) : ''}`];
    if (c.type === 'says') return [`It says \u201c${clip(c.text, 50)}\u201d now${c.line && norm(c.line) !== norm(c.text) ? `: ${show(c.line, 90)}` : ''}`];
    if (c.type === 'unsays') return [`\u201c${clip(c.text, 50)}\u201d is gone${c.line ? `. Now: ${show(c.line, 80)}` : ''}`];
    if (c.type === 'gone') return [`${c.text ? `\u201c${clip(c.text, 60)}\u201d` : 'What you\u2019re watching'} is gone from the page${c.line ? `. There now: ${show(c.line, 80)}` : ''}`];
    if (c.type === 'top') return [`New at the top: ${show(c.text, 110)}`];
    if (c.type === 'picture') return ['The picture is a different one'];
    if (c.type === 'file') return [c.from && c.to && c.from !== c.to ? `The file is a new one (${c.from} \u2192 ${c.to})` : 'The file is a new one'];
    // What most people wait for first, then what's new, what's different, and what's gone. (new lines one after another are
    // one thing: "New: Round 4", its start and its rooms)
    const told = [], counts = (s) => /[$\u20ac\u00a3\u00a5\u20b9]|sold|stock|avail|cart|open|clos|post|round|grade|score|seat|spot|ticket|cancel|delay|result/i.test(s);
    const runs = (list, name, rank) => {
      let last = null;
      for (const l of list || []) {
        const t = show(l.text, 90);
        if (!t) continue;
        if (last && l.after && l.after === last.after) last.says.push(t); else told.push(last = { after: l.after, says: [name + t], rank });
        if (rank && counts(l.text)) last.rank = Math.min(last.rank, name === 'New: ' ? 0 : rank);
      }
    };
    runs(c.added, 'New: ', 1);
    for (const p of c.pairs || []) told.push({ says: [pairText(p)], rank: counts(p.from + p.to) ? 0 : 2 });
    runs(c.removed, 'Gone: ', 3);
    const out = told.sort((x, y) => x.rank - y.rank).flatMap((x) => x.says);
    if (c.big && out.length > max) return ['Most of the page is different now', ...out.slice(0, max - 1)];
    return out.length > max ? out.slice(0, max).concat(`and ${out.length - max} more`) : out;
  }

  const EVERY = [[0, 'As it happens, while its tab is open'], [1, 'Every minute'], [5, 'Every 5 minutes'], [15, 'Every 15 minutes'], [30, 'Every 30 minutes'], [60, 'Every hour'], [180, 'Every 3 hours'], [720, 'Every 12 hours'], [1440, 'Every day']];
  const everyText = (m) => (EVERY.find(([k]) => k === m) || [0, m % 60 ? `Every ${m} minutes` : `Every ${m / 60} hours`])[1];
  function wantText(want, value = '') {
    const w = want || {};
    if (w.type === 'below' || w.type === 'above') return `when it goes ${w.type} ${value || w.s || w.n}`;
    if (w.type === 'says') return `when it says \u201c${clip(w.text, 40)}\u201d`;
    if (w.type === 'unsays') return `when it stops saying \u201c${clip(w.text, 40)}\u201d`;
    return 'when anything changes';
  }
  // Why a page can't be looked at, and what you can do about it.
  const WHY = {
    offline: ['You\u2019re offline', ''],
    down: ['The site isn\u2019t answering', 'Bifrost keeps trying.'],
    busy: ['The site asked for fewer visits', 'Bifrost waits longer between looks.'],
    signin: ['It asks you to sign in', 'Open it and sign in, and Bifrost goes on watching.'],
    human: ['It asks whether you\u2019re human', 'Open it and answer, and Bifrost goes on watching.'],
    refused: ['The site won\u2019t show it to Bifrost', 'Open it to see whether it still shows for you.'],
    missing: ['The page isn\u2019t there any more', 'The site says it can\u2019t be found.'],
    empty: ['The page came up empty', 'Bifrost keeps trying.'],
    lost: ['What you picked isn\u2019t on the page any more', 'The page may have been rebuilt: pick it again.'],
    closed: ['Waiting for its tab', 'It\u2019s watched while the page is open in a tab.'],
    restless: ['It\u2019s different every time', 'So there\u2019s no telling when it really changes. A smaller part may work.'],
  };

  // "Sold out" and its like, in what you picked: the words whose going is the news.
  const WAITING = /\b(?:sold out|out of stock|(?:currently |temporarily )?unavailable|not (?:yet )?(?:available|published|posted|released)|coming soon|notify me(?: when (?:it's )?(?:available|in stock))?|join (?:the )?wait ?list|no (?:appointments|openings|seats|spots|tickets|results)(?: (?:available|left|found))?|back ?ordered|pre-?order|closed|pending|tba|tbd)\b/i;
  const waiting = (text) => { const m = WAITING.exec(String(text || '').replace(/\s+/g, ' ')); return m ? m[0] : ''; };

  return { OFF, norm, gist, hashOf, same, shape, alike, ageOf, number, toNumber, diff, agree, learn, see, says, valueOf, trouble, samePlace, readable, tell, clip, bare, show, EVERY, everyText, wantText, WHY, waiting };
});
