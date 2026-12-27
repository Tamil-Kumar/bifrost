// Zap, the part in the page (main/zap.js runs it there when you ask, in a world of Bifrost's own): what's under a place in it,
// how to find that again, and taking it out. The pointer, the keys and the light are the window's (ui/js/zap.js): the page
// hears nothing of them. Answers with what to light: { box, also, like, every }, in parts of the page's width and height.
(function zap(moves) {
  let path = [], at = 0, every = false, x = -1, y = -1;
  const target = () => (path[at] && path[at].isConnected ? path[at] : null);
  const area = (r) => r.width * r.height;
  const frac = (r) => [r.left / innerWidth, r.top / innerHeight, r.width / innerWidth, r.height / innerHeight];
  function state() {
    const e = target();
    if (!e) return { box: null, also: [], like: 0, every: false };
    const sel = alike(e), all = sel ? [...document.querySelectorAll(sel)] : [];
    if (all.length < 2 || all.length > 200) { every = false; return { box: frac(e.getBoundingClientRect()), also: [], like: 0, every }; }
    return { box: frac(e.getBoundingClientRect()), also: every ? all.filter((o) => o !== e).slice(0, 60).map((o) => o.getBoundingClientRect()).filter((r) => r.width && r.bottom > 0 && r.top < innerHeight).map(frac) : [], like: all.length, every };
  }
  function aim(fx, fy) {
    x = fx; y = fy;
    let leaf = fx < 0 ? null : document.elementFromPoint(fx * innerWidth, fy * innerHeight);
    if (leaf === document.documentElement || leaf === document.body) leaf = null;
    if (leaf && leaf === path[0]) return state();
    path = [];
    for (let e = leaf; e && e !== document.body && e !== document.documentElement; e = e.parentElement) path.push(e);
    at = 0;
    // (a picture in its link in its box, all the same size: the box, so nothing of it is left behind)
    for (let i = 0; i + 1 < path.length; i++) {
      const a = path[i].getBoundingClientRect(), b = path[i + 1].getBoundingClientRect();
      if (!(getComputedStyle(path[i]).display === 'inline' || area(b) <= Math.max(1, area(a)) * 1.12)) break;
      at = i + 1;
    }
    every = false;
    return state();
  }

  // ---- how to find it again
  // Names a site gives things, not ones its tools make up afresh with every release (css-1x9k2, sc-bdVaJa) or that come and
  // go with what you do (open, active).
  const esc = CSS.escape;
  const named = (s) => typeof s === 'string' && s.length > 1 && s.length < 60 && !/\d{3,}|^\d/.test(s) && !/^(css|sc|jsx|svelte|emotion|chakra|styled|r)-/.test(s) && !/[a-z]\d[a-z]|\d[a-z]\d/i.test(s) && !/[a-z]{2}[A-Z][a-z]?[A-Z][a-z]?[A-Z]/.test(s)
    && !(/^_?[A-Za-z0-9]{5,10}$/.test(s) && !/[aeiouy]/i.test(s)) && !/^(is|has|js)-|(^|[-_])(active|open|opened|show|shown|visible|hover|focus|selected|loaded|loading|current|expanded|collapsed)$/.test(s);
  const only = (sel) => { try { return document.querySelectorAll(sel).length === 1; } catch { return false; } };
  const ATTRS = ['data-testid', 'data-test-id', 'data-test', 'data-component', 'data-module', 'data-ad-slot', 'data-name', 'name', 'aria-label', 'role', 'title'];
  // What it's called, the best first: a kind of element of the site's own, what it says it is, its classes, the rarest first.
  function own(e) {
    const tag = esc(e.localName), out = [];
    if (e.localName.includes('-')) out.push(tag);
    for (const a of ATTRS) { const v = e.getAttribute(a); if (v && v.length < 80 && !/\d{4,}|["\\\n]/.test(v)) out.push(`${a === 'role' ? tag : ''}[${a}="${v}"]`); }
    if (/^(iframe|img)$/.test(e.localName)) { try { const u = new URL(e.src, location.href); if (/^https?:$/.test(u.protocol) && u.host !== location.host) out.push(`${tag}[src*="//${u.host}/"]`); } catch { /* no address */ } }
    const cls = [...e.classList].filter(named).slice(0, 12).map((k) => [k, document.getElementsByClassName(k).length]).sort((a, b) => a[1] - b[1]).slice(0, 2).map(([k]) => '.' + esc(k));
    if (cls.length) { out.push(cls[0]); if (cls[1]) out.push(cls.join('')); }
    return out;
  }
  // What it and others like it are called, when there are others.
  function alike(e) { return own(e).find((s) => { try { return document.querySelectorAll(s).length > 1; } catch { return false; } }) || ''; }
  function selectorFor(e) {
    const id = e.id && named(e.id) ? '#' + esc(e.id) : '';
    const mine = (id ? [id] : []).concat(own(e));
    for (const s of mine) if (only(s)) return s;
    // In something above it that has a name: the nearest it's the only one in.
    for (let n = e.parentElement, i = 0; n && n !== document.body && i < 14; n = n.parentElement, i++) {
      const names = (n.id && named(n.id) ? ['#' + esc(n.id)] : []).concat(own(n)).slice(0, 4);
      for (const up of names) for (const s of mine) if (only(up + ' ' + s)) return up + ' ' + s;
    }
    // Step by step from there: which of its kind it is, in what holds it.
    let tail = '';
    for (let n = e, i = 0; n && n !== document.documentElement && i < 12; n = n.parentElement, i++) {
      if (n === document.body) return 'body > ' + tail;
      if (i) for (const s of (n.id && named(n.id) ? ['#' + esc(n.id)] : []).concat(own(n))) if (only(s + ' > ' + tail)) return s + ' > ' + tail;
      const same = n.parentElement ? [...n.parentElement.children].filter((k) => k.localName === n.localName) : [n];
      const step = (own(n).find((s) => s.startsWith('.')) || esc(n.localName)) + (same.length > 1 ? `:nth-of-type(${same.indexOf(n) + 1})` : '');
      tail = tail ? step + ' > ' + tail : step;
      if (only(tail)) return tail;
    }
    return tail;
  }

  // ---- taking it out: what goes in My filters, and a label for it
  function take() {
    const e = target();
    if (!e) return null;
    const sel = every ? alike(e) : selectorFor(e);
    let hit = [];
    try { hit = [...document.querySelectorAll(sel)]; } catch { hit = []; }
    if (!hit.includes(e)) return null;
    // (a box over the page that had stopped it scrolling: the page scrolls again)
    const r = e.getBoundingClientRect(), pos = getComputedStyle(e).position;
    const lines = [sel];
    if (r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.5 && pos !== 'static' && pos !== 'relative') {
      for (const n of [document.documentElement, document.body]) if (/hidden|clip/.test(getComputedStyle(n).overflowY) && n.scrollHeight > innerHeight + 2) lines.push(n.localName + ':style(overflow: auto !important)');
    }
    for (const n of hit.slice(0, 60)) {
      try {
        const a = n.animate([{ opacity: 1 }, moves ? { opacity: 0, transform: 'scale(.96)' } : { opacity: 0 }], { duration: moves ? 180 : 60, fill: 'forwards', easing: 'ease-out' });
        setTimeout(() => a.cancel(), 700);
      } catch { /* it just goes */ }
    }
    const label = (e.innerText || e.getAttribute('aria-label') || e.getAttribute('alt') || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    path = []; at = 0; every = false;
    return { lines, count: hit.length, label };
  }
  globalThis.__bifrostZap = (what, a, b) => {
    switch (what) {
      case 'aim': return aim(a, b);
      case 'again': path = []; return aim(x, y);
      case 'wider': { const n = Math.max(0, Math.min(path.length - 1, at + a)); if (n !== at) { at = n; every = false; } return state(); }
      case 'every': every = !every; return state();
      case 'scroll': {
        // (whatever scrolls under the pointer, or the page)
        const s = document.scrollingElement || document.documentElement;
        let e = path[0] || s;
        for (; e && e !== document.body && e !== document.documentElement; e = e.parentElement) if (/(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 2) break;
        (e && e !== document.body && e !== document.documentElement ? e : s).scrollBy({ top: a, behavior: 'instant' });
        path = [];
        return aim(x, y);
      }
      case 'take': return take();
      case 'end': delete globalThis.__bifrostZap; return true;
      default: return null;
    }
  };
  return true;
})
