'use strict';
// Bifrost — Catppuccin for sites without a style of their own (Settings → Website styles → Catppuccin for
// every site; main/web-styles.js decides where, and with which colors).
//
// A site that none of your styles is for gets Catppuccin's colors all the same: every color in its stylesheets
// is swapped for one of Catppuccin's as the page loads, the way Dark Reader's "dynamic" mode does it, but with
// Catppuccin's palette instead of a generic dark one. Nothing of the page's own is changed: each of its
// stylesheets gets a stylesheet of Bifrost's after it (adopted, after the page's own, so it wins where both say
// something, and Content-Security-Policy can't block it) with the same selectors, in the same @media, @layer,
// @supports, @container and @scope, saying only their colors again, in Catppuccin's.
//
// Which color: by what it colors (a background, text, a border or line, a shadow), how light it is and how
// colorful. A background goes to Catppuccin's backgrounds (white to base, light grays to its surfaces; a dark
// one stays dark), text to its text colors (black to text, grays to its subtexts and overlays), so a light page
// turns dark and a dark one stays dark, in Catppuccin's colors either way (Latte: the other way around); a color
// that's a color (a link's blue, an error's red) to the Catppuccin color of the nearest hue (blue, red, peach,
// yellow, green, teal, sky, sapphire, lavender, mauve, pink), as it is for text and deepened for backgrounds;
// a faint tint (a hover's 5% black) to a tint of text's color, so it still shows. Text keeps 4.5:1 on base.
//
// Sites written with CSS variables (most are now) have them turned too: a variable used for a background gets a
// twin with its value as a background (--bfb-name), one used for text another (--bft-name), and so on, set in
// the same rules as it is, and a color that uses the variable uses the twin for what it colors. Variables that
// hold a color's numbers (Bootstrap's "255, 255, 255" for rgba(var(--x), .5), shadcn's "0 0% 100%" for
// hsl(var(--x))) get twins in numbers too.
//
// Also turned: colors in style="" attributes and the old bgcolor and <font color> ones, SVG fill and stroke
// attributes, stylesheets from other sites (read through the main process, which sends only CSS, without your
// cookies), styles a page's scripts add as it runs (CSS-in-JS: insertRule and the like are watched from the
// page's own world), the open shadow roots of web components, and frames.
//
// Pictures stay as they are (photos, logos), except icons, which Google draws as black glyphs on nothing (in a
// sprite, an <img>, an SVG) and which wouldn't show on a dark base: the main process reads such a picture and
// gives it back in text's colors (recolorIcon, svgText; web-styles.js iconFetch). An icon drawn as a mask over
// its background-color takes text's color; an SVG in three colors or more (a logo) keeps them; white on a
// one-color icon (Drive's files) is base. Text right over a picture keeps the page's own color (it was chosen
// for that picture), and text or an icon that still doesn't read on what's behind it gets base's or text's.
// A page drawn on a canvas (Google Docs) and an icon drawn as a mask that doesn't show: makeInk, which does
// the same for Chromium's dark mode.
//
// Self-contained (a sandboxed preload can't require local files); the color work at the top is exported for the
// tests when this file is loaded outside a page.
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    if (typeof module === 'object' && module) module.exports = makeCore();
    return;
  }
  try { startEngine(); } catch (e) { try { console.warn('[bifrost recolor]', e && e.message); } catch { /* no console */ } }
})();

// ===========================================================================================================
// The colors: parsing, OKLab, Catppuccin's palette, what each color becomes, and CSS values rewritten.
function makeCore() {
  // ---------------------------------------------------------------- names
  const NAMED = Object.create(null);   // (only these names in it: "constructor" is a word a value may have)
  ('aliceblue f0f8ff antiquewhite faebd7 aqua 00ffff aquamarine 7fffd4 azure f0ffff beige f5f5dc bisque ffe4c4 black 000000 ' +
    'blanchedalmond ffebcd blue 0000ff blueviolet 8a2be2 brown a52a2a burlywood deb887 cadetblue 5f9ea0 chartreuse 7fff00 ' +
    'chocolate d2691e coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c cyan 00ffff darkblue 00008b ' +
    'darkcyan 008b8b darkgoldenrod b8860b darkgray a9a9a9 darkgreen 006400 darkgrey a9a9a9 darkkhaki bdb76b darkmagenta 8b008b ' +
    'darkolivegreen 556b2f darkorange ff8c00 darkorchid 9932cc darkred 8b0000 darksalmon e9967a darkseagreen 8fbc8f ' +
    'darkslateblue 483d8b darkslategray 2f4f4f darkslategrey 2f4f4f darkturquoise 00ced1 darkviolet 9400d3 deeppink ff1493 ' +
    'deepskyblue 00bfff dimgray 696969 dimgrey 696969 dodgerblue 1e90ff firebrick b22222 floralwhite fffaf0 forestgreen 228b22 ' +
    'fuchsia ff00ff gainsboro dcdcdc ghostwhite f8f8ff gold ffd700 goldenrod daa520 gray 808080 green 008000 greenyellow adff2f ' +
    'grey 808080 honeydew f0fff0 hotpink ff69b4 indianred cd5c5c indigo 4b0082 ivory fffff0 khaki f0e68c lavender e6e6fa ' +
    'lavenderblush fff0f5 lawngreen 7cfc00 lemonchiffon fffacd lightblue add8e6 lightcoral f08080 lightcyan e0ffff ' +
    'lightgoldenrodyellow fafad2 lightgray d3d3d3 lightgreen 90ee90 lightgrey d3d3d3 lightpink ffb6c1 lightsalmon ffa07a ' +
    'lightseagreen 20b2aa lightskyblue 87cefa lightslategray 778899 lightslategrey 778899 lightsteelblue b0c4de lightyellow ffffe0 ' +
    'lime 00ff00 limegreen 32cd32 linen faf0e6 magenta ff00ff maroon 800000 mediumaquamarine 66cdaa mediumblue 0000cd ' +
    'mediumorchid ba55d3 mediumpurple 9370db mediumseagreen 3cb371 mediumslateblue 7b68ee mediumspringgreen 00fa9a ' +
    'mediumturquoise 48d1cc mediumvioletred c71585 midnightblue 191970 mintcream f5fffa mistyrose ffe4e1 moccasin ffe4b5 ' +
    'navajowhite ffdead navy 000080 oldlace fdf5e6 olive 808000 olivedrab 6b8e23 orange ffa500 orangered ff4500 orchid da70d6 ' +
    'palegoldenrod eee8aa palegreen 98fb98 paleturquoise afeeee palevioletred db7093 papayawhip ffefd5 peachpuff ffdab9 ' +
    'peru cd853f pink ffc0cb plum dda0dd powderblue b0e0e6 purple 800080 rebeccapurple 663399 red ff0000 rosybrown bc8f8f ' +
    'royalblue 4169e1 saddlebrown 8b4513 salmon fa8072 sandybrown f4a460 seagreen 2e8b57 seashell fff5ee sienna a0522d ' +
    'silver c0c0c0 skyblue 87ceeb slateblue 6a5acd slategray 708090 slategrey 708090 snow fffafa springgreen 00ff7f ' +
    'steelblue 4682b4 tan d2b48c teal 008080 thistle d8bfd8 tomato ff6347 turquoise 40e0d0 violet ee82ee wheat f5deb3 ' +
    'white ffffff whitesmoke f5f5f5 yellow ffff00 yellowgreen 9acd32 ' +
    // The system's colors, as a light page has them (with a dark color-scheme, which Bifrost sets, they'd be dark).
    'canvas ffffff canvastext 000000 field ffffff fieldtext 000000 buttonface efefef buttontext 000000 buttonborder 767676 ' +
    'linktext 0000ee visitedtext 551a8b activetext ff0000 graytext 6d6d6d mark ffff00 marktext 000000 ' +
    'highlight b4d5fe highlighttext 000000 selecteditem 0078d7 selecteditemtext ffffff windowtext 000000 ' +
    '-webkit-link 0000ee -webkit-activelink ff0000 activeborder 767676 appworkspace ffffff ' +
    'buttonhighlight dddddd buttonshadow 888888 captiontext 000000 inactiveborder ffffff inactivecaption ffffff ' +
    'inactivecaptiontext 7f7f7f infobackground fbfcc5 infotext 000000 menutext 000000 ' +
    'threeddarkshadow 666666 threedface c0c0c0 threedhighlight dddddd threedlightshadow c0c0c0 threedshadow 888888')
    .split(' ').forEach((w, i, a) => { if (i % 2 === 0) { const n = parseInt(a[i + 1], 16); NAMED[w] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; } });
  // (left as they are: they're not one color, or they're the page's own to say)
  const KEEP = new Set(['transparent', 'currentcolor', 'inherit', 'initial', 'unset', 'revert', 'revert-layer', 'none', 'auto', '-webkit-focus-ring-color', 'accentcolor', 'accentcolortext', 'invert']);

  // ---------------------------------------------------------------- color math (sRGB, OKLab)
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const gam = (c) => { const v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; return Math.max(0, Math.min(255, v * 255)); };
  function linToLab(R, G, B) {
    const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
    const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
    const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
    return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
  }
  const toLab = (r, g, b) => linToLab(lin(r), lin(g), lin(b));
  function labToLin(L, a, b) {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
  }
  const inGamut = (c) => c[0] >= -1e-4 && c[0] <= 1.0001 && c[1] >= -1e-4 && c[1] <= 1.0001 && c[2] >= -1e-4 && c[2] <= 1.0001;
  // (inGamut(labToLin(L, a, b)), asked some thirty times for each new color: without making an array each time)
  function fits(L, a, b) {
    let l = L + 0.3963377774 * a + 0.2158037573 * b, m = L - 0.1055613458 * a - 0.0638541728 * b, s = L - 0.0894841775 * a - 1.2914855480 * b;
    l = l * l * l; m = m * m * m; s = s * s * s;
    let v = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
    if (!(v >= -1e-4 && v <= 1.0001)) return false;
    v = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
    if (!(v >= -1e-4 && v <= 1.0001)) return false;
    v = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
    return v >= -1e-4 && v <= 1.0001;
  }
  // OKLab -> sRGB [0-255], keeping lightness and hue: chroma is cut until the color exists.
  function fromLab(L, a, b) {
    L = Math.max(0, Math.min(1, L));
    let c = labToLin(L, a, b);
    if (!inGamut(c)) {
      let lo = 0, hi = 1;
      for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (fits(L, a * mid, b * mid)) lo = mid; else hi = mid; }
      c = labToLin(L, a * lo, b * lo);
    }
    return [Math.round(gam(c[0])), Math.round(gam(c[1])), Math.round(gam(c[2]))];
  }
  // The most chroma a color of this lightness and hue can have.
  function maxChroma(L, h) {
    const ca = Math.cos(h), sa = Math.sin(h);
    let lo = 0, hi = 0.5;
    for (let i = 0; i < 16; i++) { const mid = (lo + hi) / 2; if (fits(L, ca * mid, sa * mid)) lo = mid; else hi = mid; }
    return lo;
  }
  const lum = (rgb) => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
  const ratio = (y1, y2) => (Math.max(y1, y2) + 0.05) / (Math.min(y1, y2) + 0.05);
  const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const mixLab = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  const hexRgb = (hex) => { const n = parseInt(String(hex).replace('#', '').slice(0, 6), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

  // ---------------------------------------------------------------- parsing
  const NUM = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i;
  // A number with its unit: { n, u } ('%', 'deg', …, or ''), or { none: true }, or null.
  function num(t) {
    if (!t) return null;
    if (/^none$/i.test(t)) return { n: 0, u: '', none: true };
    const m = NUM.exec(t);
    if (!m) return null;
    const u = t.slice(m[0].length).toLowerCase();
    if (u && !/^(%|deg|rad|grad|turn)$/.test(u)) return null;
    return { n: parseFloat(m[0]), u };
  }
  const hueDeg = (x) => (x.u === 'rad' ? x.n * 180 / Math.PI : x.u === 'grad' ? x.n * 0.9 : x.n * (x.u === 'turn' ? 360 : 1));
  // The parts inside a color function, and its alpha: [parts], alpha text (or null), how they were written.
  // (at the top level only: a variable's fallback has commas and spaces of its own. Google's
  // rgba(var(--gm3-sys-color-on-surface-rgb,31,31,31),.38), split at each comma, wasn't seen as a variable holding
  // the numbers: it was left pointing at a twin that's never set, and its dark gray was left on Mocha's base)
  function topSplit(s, comma) {
    const out = [];
    let depth = 0, start = 0;
    for (let j = 0; j <= s.length; j++) {
      const c = j < s.length ? s[j] : null;
      if (c === '(') depth++;
      else if (c === ')') depth--;
      else if (c === null || (depth === 0 && (comma ? c === ',' : /\s/.test(c)))) { const p = s.slice(start, j).trim(); if (comma || p) out.push(p); start = j + 1; }
    }
    return out;
  }
  function topIndex(s, ch, last = false) {
    let depth = 0, at = -1;
    for (let j = 0; j < s.length; j++) {
      const c = s[j];
      if (c === '(') depth++;
      else if (c === ')') depth--;
      else if (depth === 0 && c === ch) { at = j; if (!last) return j; }
    }
    return at;
  }
  function split(inner) {
    let body = inner.trim(), alpha = null, commas = false;
    const slash = topIndex(body, '/', true);
    if (slash >= 0) { alpha = body.slice(slash + 1).trim(); body = body.slice(0, slash).trim(); }
    let parts;
    if (topIndex(body, ',') >= 0) { commas = true; parts = topSplit(body, true); if (alpha == null && parts.length === 4) alpha = parts.pop(); } else parts = topSplit(body, false);
    return { parts, alpha, commas };
  }
  function alphaOf(t) {
    if (t == null || t === '') return 1;
    const x = num(t);
    if (!x || x.u && x.u !== '%') return NaN;
    return Math.max(0, Math.min(1, x.u === '%' ? x.n / 100 : x.n));
  }
  // rgb() etc. with numbers in them -> [r, g, b, a] (0-255, 0-1), or null (variables, calc(), relative colors).
  function fn(name, inner, wantAlpha = true) {
    if (/var\(|calc\(|env\(|attr\(|\bfrom\b/i.test(inner)) return null;
    const { parts, alpha } = split(inner);
    if (parts.length !== 3 && !(name === 'color' && parts.length === 4)) return null;
    const a = wantAlpha ? alphaOf(alpha) : 1;
    if (Number.isNaN(a)) return null;
    let rgb = null;
    if (name === 'rgb' || name === 'rgba') {
      const v = parts.map(num);
      if (v.some((x) => !x || (x.u && x.u !== '%'))) return null;
      rgb = v.map((x) => (x.u === '%' ? x.n * 2.55 : x.n));
    } else if (name === 'hsl' || name === 'hsla' || name === 'hwb') {
      const v = parts.map(num);
      if (v.some((x) => !x) || (v[1].u && v[1].u !== '%') || (v[2].u && v[2].u !== '%')) return null;
      const h = ((hueDeg(v[0]) % 360) + 360) % 360;
      const p = v[1].n / 100, q = v[2].n / 100;
      if (name === 'hwb') {
        let w = p, bl = q;
        if (w + bl >= 1) { const g = w / (w + bl) * 255; rgb = [g, g, g]; } else {
          const base = hslRgb(h, 1, 0.5);
          rgb = base.map((c) => (c / 255 * (1 - w - bl) + w) * 255);
        }
      } else rgb = hslRgb(h, Math.max(0, Math.min(1, p)), Math.max(0, Math.min(1, q)));
    } else if (name === 'oklab' || name === 'oklch' || name === 'lab' || name === 'lch') {
      const v = parts.map(num);
      if (v.some((x) => !x)) return null;
      const ok = name.startsWith('ok');
      let L = v[0].u === '%' ? v[0].n / 100 * (ok ? 1 : 100) : v[0].n;
      let A, B;
      if (name.endsWith('ch')) {
        const C = v[1].u === '%' ? v[1].n / 100 * (ok ? 0.4 : 150) : v[1].n;
        const h = hueDeg(v[2]) * Math.PI / 180;
        A = C * Math.cos(h); B = C * Math.sin(h);
      } else {
        A = v[1].u === '%' ? v[1].n / 100 * (ok ? 0.4 : 125) : v[1].n;
        B = v[2].u === '%' ? v[2].n / 100 * (ok ? 0.4 : 125) : v[2].n;
      }
      if (ok) rgb = labToLin(L, A, B).map((c) => gam(c));
      else rgb = cieLabRgb(L, A, B);
    } else if (name === 'color') {
      const space = parts[0].toLowerCase();
      const v = parts.slice(1).map(num);
      if (v.length !== 3 || v.some((x) => !x || (x.u && x.u !== '%'))) return null;
      const c = v.map((x) => (x.u === '%' ? x.n / 100 : x.n));
      if (space === 'srgb') rgb = c.map((x) => x * 255);
      else if (space === 'srgb-linear') rgb = c.map((x) => gam(x));
      else if (space === 'display-p3') {
        const l = c.map((x) => lin(x * 255));
        rgb = [1.2249401 * l[0] - 0.2249404 * l[1], -0.0420569 * l[0] + 1.0420571 * l[1], -0.0196376 * l[0] - 0.0786361 * l[1] + 1.0982735 * l[2]].map((x) => gam(x));
      } else if (space === 'xyz' || space === 'xyz-d65') rgb = xyzRgb(c[0], c[1], c[2]);
      else return null;
    } else return null;
    if (!rgb || rgb.some((x) => !Number.isFinite(x))) return null;
    return [clamp255(rgb[0]), clamp255(rgb[1]), clamp255(rgb[2]), a];
  }
  const clamp255 = (x) => Math.max(0, Math.min(255, Math.round(x)));
  function hslRgb(h, s, l) {
    const f = (n) => { const k = (n + h / 30) % 12; const a = s * Math.min(l, 1 - l); return (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255; };
    return [f(0), f(8), f(4)];
  }
  function xyzRgb(x, y, z) {
    return [3.2409699 * x - 1.5373832 * y - 0.4986108 * z, -0.9692436 * x + 1.8759675 * y + 0.0415551 * z, 0.0556301 * x - 0.2039770 * y + 1.0569715 * z].map((c) => gam(c));
  }
  function cieLabRgb(L, a, b) {
    // CIE Lab (D50) -> XYZ D50 -> D65 (Bradford) -> sRGB
    const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
    const e = 216 / 24389, k = 24389 / 27;
    const xr = fx ** 3 > e ? fx ** 3 : (116 * fx - 16) / k;
    const yr = L > k * e ? fy ** 3 : L / k;
    const zr = fz ** 3 > e ? fz ** 3 : (116 * fz - 16) / k;
    const X = xr * 0.3457 / 0.3585, Y = yr, Z = zr * (1 - 0.3457 - 0.3585) / 0.3585;
    const x = 0.9554734 * X - 0.0230985 * Y + 0.0632593 * Z, y = -0.0283697 * X + 1.0099956 * Y + 0.0210414 * Z, z = 0.0123140 * X - 0.0205077 * Y + 1.3303659 * Z;
    return xyzRgb(x, y, z);
  }
  // One color, written any way CSS allows -> [r, g, b, a], or null (not a color, or not one we can know here).
  function parse(text) {
    const t = String(text || '').trim();
    if (!t) return null;
    if (t[0] === '#') return hex(t.slice(1));
    const lt = t.toLowerCase();
    if (NAMED[lt]) return [...NAMED[lt], 1];
    const m = /^([a-z-]+)\(([\s\S]*)\)$/i.exec(t);
    return m ? fn(m[1].toLowerCase(), m[2]) : null;
  }
  function hex(h) {
    if (!/^[0-9a-f]+$/i.test(h)) return null;
    if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const n = parseInt(h.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1];
  }
  const fmtA = (a) => String(Math.round(a * 1000) / 1000);
  function format(c) {
    if (c[3] >= 0.9995) return '#' + ((1 << 24) | (c[0] << 16) | (c[1] << 8) | c[2]).toString(16).slice(1);
    return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${fmtA(c[3])})`;
  }

  // ---------------------------------------------------------------- the palette
  const NAMES = ['rosewater', 'flamingo', 'pink', 'mauve', 'red', 'maroon', 'peach', 'yellow', 'green', 'teal', 'sky', 'sapphire', 'blue', 'lavender',
    'text', 'subtext1', 'subtext0', 'overlay2', 'overlay1', 'overlay0', 'surface2', 'surface1', 'surface0', 'base', 'mantle', 'crust'];
  const NEUTRALS = ['text', 'subtext1', 'subtext0', 'overlay2', 'overlay1', 'overlay0', 'surface2', 'surface1', 'surface0', 'base', 'mantle', 'crust'];
  // The colors a color can become by its hue, and the hue (OKLab, degrees) each stands for on the web: a color goes
  // to the one whose hue it's nearest. (By where the web's colors are rather than where the palette's are:
  // Catppuccin's red leans pink, so a pure red, between it and peach, would otherwise go orange. Rosewater,
  // flamingo and maroon, paler reds and pinks, aren't among them.)
  const HUED = [['red', 25], ['peach', 55], ['yellow', 90], ['green', 145], ['teal', 180], ['sky', 210], ['sapphire', 232], ['blue', 262], ['lavender', 282], ['mauve', 305], ['pink', 335]];
  // A background this see-through or more is a tint of what's under it (a hover's shade; not a dark veil over a
  // picture, which is more opaque); a line, more so (a line is never a veil).
  const TINT_ALPHA = { b: 0.2, d: 0.6 };

  // palette: Catppuccin's 26 colors ('#rrggbb'), a flavor's or Bifrost's theme in them (shared/catppuccin.js).
  function prepare(palette) {
    const rgb = {}, lab = {};
    for (const k of NAMES) { rgb[k] = hexRgb(palette[k] || '#808080'); lab[k] = toLab(...rgb[k]); }
    const L = (k) => lab[k][0];
    const dark = L('base') < L('text');
    const ramp = NEUTRALS.map((k) => ({ k, lab: lab[k], L: L(k) })).sort((a, b) => a.L - b.L);
    const at = (a, b, t) => L(a) + (L(b) - L(a)) * t;
    // What lightness each kind of color goes to, by its own lightness (OKLab L), as points between which it's
    // drawn straight. Light backgrounds turn around (white to base, grays to the surfaces), dark ones stay dark,
    // darker than base (a light page's dark sidebar to mantle, black to crust); text the other way; lines to the
    // surfaces either way, a white one to base (as it was white on white). Latte the other way around.
    const curves = dark ? {
      b: [[0, L('crust')], [0.32, L('mantle')], [0.42, L('base')], [0.5, L('surface1')], [0.6, L('surface2')], [0.75, L('surface1')], [0.9, L('surface0')], [0.97, at('base', 'surface0', 0.35)], [1, L('base')]],
      t: [[0, L('text')], [0.36, L('text')], [0.5, L('subtext1')], [0.6, L('subtext0')], [0.7, L('overlay2')], [0.78, L('overlay1')], [0.84, L('subtext0')], [0.92, L('subtext1')], [1, L('text')]],
      d: [[0, L('surface0')], [0.3, L('surface0')], [0.45, L('surface1')], [0.55, L('surface2')], [0.7, L('surface1')], [0.86, at('surface0', 'surface1', 0.4)], [0.94, L('surface0')], [0.99, at('base', 'surface0', 0.6)], [1, L('base')]],
    } : {
      b: [[0, L('mantle')], [0.15, L('crust')], [0.3, L('surface0')], [0.45, L('surface1')], [0.55, L('surface2')], [0.65, L('surface2')], [0.8, L('surface1')], [0.88, L('surface0')], [0.94, L('crust')], [0.975, L('mantle')], [1, L('base')]],
      t: [[0, L('text')], [0.36, L('text')], [0.5, L('subtext1')], [0.6, L('subtext0')], [0.7, L('overlay2')], [0.78, L('overlay1')], [0.84, L('subtext0')], [0.92, L('subtext1')], [1, L('text')]],
      d: [[0, L('surface0')], [0.3, L('surface0')], [0.45, L('surface1')], [0.55, L('surface2')], [0.7, L('surface1')], [0.86, L('surface0')], [0.94, L('crust')], [0.99, L('mantle')], [1, L('base')]],
    };
    const hued = HUED.map(([k, deg]) => ({ k, lab: lab[k], rgb: rgb[k], C: Math.hypot(lab[k][1], lab[k][2]), h: deg * Math.PI / 180 }));
    const Y = (k) => lum(rgb[k]);
    return {
      palette, dark, rgb, lab, ramp, curves, hued,
      yBase: Y('base'), yText: Y('text'),
      // Backgrounds keep text 4.5:1 on them (dark) or 3.5:1 (light, whose surfaces are that close to its text).
      yBgMax: dark ? (Y('text') + 0.05) / 4.5 - 0.05 : 1,
      yBgMin: dark ? 0 : 3.5 * (Y('text') + 0.05) - 0.05,
      cache: new Map(),
      values: new Map(), known: 0, fresh: 0,   // what values become (cached): by what they're for, by the value; how many, how many of them new
    };
  }

  function curve(points, x) {
    if (x <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
      const [x1, y1] = points[i];
      if (x <= x1) { const [x0, y0] = points[i - 1]; return x1 === x0 ? y1 : y0 + (y1 - y0) * (x - x0) / (x1 - x0); }
    }
    return points[points.length - 1][1];
  }
  // The palette's grays at a lightness (between the two it's between; Catppuccin's grays are tinted).
  function rampAt(P, L) {
    const r = P.ramp;
    if (L <= r[0].L) return [L, r[0].lab[1], r[0].lab[2]];
    for (let i = 1; i < r.length; i++) {
      if (L <= r[i].L) {
        const a = r[i - 1], b = r[i];
        const t = b.L === a.L ? 1 : (L - a.L) / (b.L - a.L);
        return mixLab(a.lab, b.lab, t);
      }
    }
    const z = r[r.length - 1];
    return [L, z.lab[1], z.lab[2]];
  }
  function nearestHued(P, h) {
    let best = P.hued[0], bd = Infinity;
    const T = 2 * Math.PI;
    for (const x of P.hued) {
      let d = (((x.h - h) % T) + T) % T;
      if (d > Math.PI) d = T - d;
      if (d < bd) { bd = d; best = x; }
    }
    return best;
  }
  // Lightness moved (hue and chroma kept, as far as they go) until the color passes test.
  function lightnessUntil(lab, up, test) {
    let lo = lab[0], hi = up ? 1 : 0;
    if (test(fromLab(hi, lab[1], lab[2]))) {
      for (let i = 0; i < 16; i++) { const mid = (lo + hi) / 2; if (test(fromLab(mid, lab[1], lab[2]))) hi = mid; else lo = mid; }
      return fromLab(hi, lab[1], lab[2]);
    }
    return fromLab(hi, lab[1], lab[2]);
  }

  // What a color becomes: role 'b' background, 't' text (and icons), 'd' a border or line, 's' a shadow.
  // [r, g, b, a] -> [r, g, b, a]
  function mapColor(P, c, role) {
    const a = c[3] == null ? 1 : c[3];
    if (role === 't' && a > 0 && a < 1) {
      const key = 'A' + a + ',' + c[0] + ',' + c[1] + ',' + c[2];
      let out = P.cache.get(key);
      if (!out) { out = seeThroughText(P, c, a); if (P.cache.size > 20000) P.cache.clear(); P.cache.set(key, out); }
      return out.slice();
    }
    const tint = (role === 'b' || role === 'd') && a <= TINT_ALPHA[role] && a > 0;
    const key = (tint ? role.toUpperCase() : role) + c[0] + ',' + c[1] + ',' + c[2];
    let out = P.cache.get(key);
    if (!out) { out = mapRgb(P, c, tint ? 'tint' : role); if (P.cache.size > 20000) P.cache.clear(); P.cache.set(key, out); }
    // (a see-through shadow in crust, on a dark palette: twice as dark as it was, which is how a dark page's own
    // are; as faint as it was on white, a menu with nothing but a shadow around it — DuckDuckGo's "More" — was
    // lost on the page, base on base)
    if (role === 's' && P.dark && a > 0 && a < 1 && out[0] === P.rgb.crust[0] && out[1] === P.rgb.crust[1] && out[2] === P.rgb.crust[2]) return [out[0], out[1], out[2], Math.min(1, Math.round(a * 200) / 100)];
    return [out[0], out[1], out[2], a];
  }
  // See-through dark gray text (Material's rgba(0,0,0,.54) and .87): what it looked like on the page's white is
  // what's turned, as an opaque gray of that lightness would be (so it's as readable on base as that), and it stays
  // see-through: text's color, at whatever alpha gives that on base. A colored one, a light one (a dark page's) and
  // a nearly invisible one keep their alpha.
  function seeThroughText(P, c, a) {
    const full = mapRgb(P, c, 't');
    const lab = toLab(c[0], c[1], c[2]);
    if (lab[0] >= 0.6 || Math.hypot(lab[1], lab[2]) >= 0.03) return [full[0], full[1], full[2], a];
    const seen = [c[0] * a + 255 * (1 - a), c[1] * a + 255 * (1 - a), c[2] * a + 255 * (1 - a)];
    if (toLab(...seen)[0] > 0.78) return [full[0], full[1], full[2], a];
    const want = mapRgb(P, seen, 't');
    const base = P.rgb.base;
    let num = 0, den = 0;
    for (let i = 0; i < 3; i++) { const w = i === 0 ? 0.2126 : i === 1 ? 0.7152 : 0.0722; num += w * (want[i] - base[i]); den += w * (full[i] - base[i]); }
    const a2 = Math.abs(den) < 1 ? a : Math.min(1, Math.max(a, num / den));
    return [full[0], full[1], full[2], Math.round(a2 * 1000) / 1000];
  }

  function mapRgb(P, c, role) {
    const lab = toLab(c[0], c[1], c[2]);
    const [L] = lab;
    const C = Math.hypot(lab[1], lab[2]);
    const h = Math.atan2(lab[2], lab[1]);
    // How much of a color it is: its chroma, against the most it could have at its lightness (a pale blue is as
    // blue as a pale color gets), and enough of it to see (near white, a trace counts for a lot of that).
    const colorful = C < 0.012 ? 0 : smooth(0.15, 0.4, C / Math.max(0.01, maxChroma(L, h))) * smooth(0.012, 0.03, C);
    const hue = colorful > 0 ? nearestHued(P, h) : null;
    if (role === 'tint') {
      // A see-through one is a shade over what's under it: more contrast either way. Text's color does that on
      // Catppuccin's backgrounds (lighter on a dark one, darker on a light one); a colored one, its color.
      return colorful > 0.5 ? hue.rgb : P.rgb.text;
    }
    if (role === 's') {
      if (colorful > 0.5) return hue.rgb;
      // (an opaque light one is a line drawn as a shadow: inset 0 -1px 0 #ddd)
      if (L > 0.6 && C < 0.05) return mapRgb(P, c, 'd');
      return P.dark ? P.rgb.crust : P.rgb.text;
    }
    const Lt = curve(P.curves[role], L);
    const gray = rampAt(P, Lt);
    let out;
    if (role === 't') {
      const toward = colorful > 0 ? mixLab(gray, hue.lab, colorful) : gray;
      out = fromLab(...toward);
      // Text reads on base: 4.5:1 for a colored one (a link, an error), 3:1 for faint gray.
      const need = colorful > 0.5 ? 4.5 : 3;
      if (ratio(lum(out), P.yBase) < need) out = lightnessUntil(toLabArr(out), P.dark, (x) => ratio(lum(x), P.yBase) >= need);
      return out;
    }
    if (colorful > 0) {
      // A pale one (an alert's background): a wash of its Catppuccin color over the gray it would have been, as
      // Catppuccin's own styles tint a surface (lines a little more). A strong one (a button's, a badge's: colorful,
      // and not near white): its Catppuccin color's hue, as deep as that gray, nearly as colorful as it was.
      let toward = mixLab(gray, hue.lab, (role === 'd' ? 0.25 : 0.12) * colorful);
      const strong = Math.min(1, C / 0.12) * smooth(0.92, 0.75, L) * colorful;
      if (strong > 0) {
        const want = Math.min(hue.C, C) * 0.9;
        const ch = Math.hypot(hue.lab[1], hue.lab[2]) || 1;
        toward = mixLab(toward, [Lt + 0.03, hue.lab[1] / ch * want, hue.lab[2] / ch * want], strong);
      }
      out = fromLab(...toward);
    } else out = fromLab(...gray);
    if (role === 'b') {
      const y = lum(out);
      if (y > P.yBgMax) out = lightnessUntil(toLabArr(out), false, (x) => lum(x) <= P.yBgMax);
      else if (y < P.yBgMin) out = lightnessUntil(toLabArr(out), true, (x) => lum(x) >= P.yBgMin);
    }
    return out;
  }
  const toLabArr = (rgb) => toLab(rgb[0], rgb[1], rgb[2]);

  // ---------------------------------------------------------------- CSS values
  // What each property colors (properties not here are left alone).
  const ROLE = new Map(Object.entries({
    color: 't', 'background-color': 'b', 'background-image': 'b', background: 'b',
    'border-top-color': 'd', 'border-right-color': 'd', 'border-bottom-color': 'd', 'border-left-color': 'd',
    'border-block-start-color': 'd', 'border-block-end-color': 'd', 'border-inline-start-color': 'd', 'border-inline-end-color': 'd',
    'outline-color': 'd', 'column-rule-color': 'd', 'text-decoration-color': 't', 'text-emphasis-color': 't', 'caret-color': 't',
    '-webkit-text-fill-color': 't', '-webkit-text-stroke-color': 't', fill: 't', stroke: 't', 'stop-color': 't', 'flood-color': 't',
    'lighting-color': 't', 'accent-color': 't', 'box-shadow': 's', 'text-shadow': 's',
    // shorthands (when a variable is in them, the browser keeps them whole)
    border: 'd', 'border-top': 'd', 'border-right': 'd', 'border-bottom': 'd', 'border-left': 'd', 'border-color': 'd',
    'border-block': 'd', 'border-block-start': 'd', 'border-block-end': 'd', 'border-block-color': 'd',
    'border-inline': 'd', 'border-inline-start': 'd', 'border-inline-end': 'd', 'border-inline-color': 'd',
    outline: 'd', 'column-rule': 'd', 'text-decoration': 't', 'text-emphasis': 't', '-webkit-text-stroke': 't',
  }));
  // The shorthands a property can come from (one with a variable in it: the property itself reads as '').
  const SHORT = new Map(Object.entries({
    'background-color': ['background'], 'background-image': ['background'],
    'border-top-color': ['border-top', 'border-color', 'border'], 'border-right-color': ['border-right', 'border-color', 'border'],
    'border-bottom-color': ['border-bottom', 'border-color', 'border'], 'border-left-color': ['border-left', 'border-color', 'border'],
    'border-block-start-color': ['border-block-start', 'border-block-color', 'border-block'], 'border-block-end-color': ['border-block-end', 'border-block-color', 'border-block'],
    'border-inline-start-color': ['border-inline-start', 'border-inline-color', 'border-inline'], 'border-inline-end-color': ['border-inline-end', 'border-inline-color', 'border-inline'],
    'outline-color': ['outline'], 'column-rule-color': ['column-rule'], 'text-decoration-color': ['text-decoration'],
    'text-emphasis-color': ['text-emphasis'], '-webkit-text-stroke-color': ['-webkit-text-stroke'],
  }));
  const COLOR_FN = new Set(['rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'color']);
  const CLIP = new Set(['background-clip', '-webkit-background-clip']);
  // A variable used as a color function's numbers: the kind of numbers (rgb(var(--x)) wants "255 255 255").
  const FORM = { rgb: 'r', rgba: 'r', hsl: 'h', hsla: 'h', hwb: 'w', oklch: 'o', oklab: 'k', lch: 'c', lab: 'l' };
  const FORM_FN = { r: 'rgb', h: 'hsl', w: 'hwb', o: 'oklch', k: 'oklab', c: 'lch', l: 'lab' };
  // A variable's twin for a role (and form): --x -> --bfb-x (background), --bfbr-x (background, as rgb numbers).
  const twin = (name, code) => '--bf' + code + name.slice(1);

  function isIdentChar(c) { return (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || (c >= 48 && c <= 57) || c === 45 || c === 95 || c > 127 || c === 92; }
  // The end of the bracket that opens at i (s[i] === '('), quotes and nested brackets skipped.
  function closeOf(s, i) {
    let depth = 0;
    for (let j = i; j < s.length; j++) {
      const c = s.charCodeAt(j);
      if (c === 34 || c === 39) { j = quoteEnd(s, j) - 1; continue; }
      if (c === 92) { j++; continue; }
      if (c === 40) depth++;
      else if (c === 41) { depth--; if (depth === 0) return j + 1; }
    }
    return s.length;
  }
  function quoteEnd(s, i) {
    const q = s.charCodeAt(i);
    for (let j = i + 1; j < s.length; j++) {
      const c = s.charCodeAt(j);
      if (c === 92) { j++; continue; }
      if (c === q) return j + 1;
    }
    return s.length;
  }
  // The first top-level comma in s (not inside brackets or quotes), or -1.
  function topComma(s) {
    let depth = 0;
    for (let j = 0; j < s.length; j++) {
      const c = s.charCodeAt(j);
      if (c === 34 || c === 39) { j = quoteEnd(s, j) - 1; continue; }
      if (c === 40) depth++;
      else if (c === 41) depth--;
      else if (c === 44 && depth === 0) return j;
    }
    return -1;
  }
  // url()'s address, whole ('' when it can't be).
  function urlOf(inner, base) {
    let u = inner.trim();
    const q = u[0] === '"' || u[0] === "'" ? u[0] : '';
    if (q) u = u.slice(1, u.endsWith(q) ? -1 : undefined).replace(/\\(["'\\])/g, '$1');
    if (/^data:/i.test(u)) return u;
    try { return new URL(u, base || undefined).href; } catch { return ''; }
  }
  // (the addresses of the pictures a value has, for iconsNow: an SVG written into it is turned where it is, svgUrl)
  const URL_IN = /url\(\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^)"']*)\)/gi;
  function urlsIn(value, base) {
    const out = [];
    for (const m of value.matchAll(URL_IN)) if (!/^\s*["']?data:image\/svg/i.test(m[1])) { const u = urlOf(m[1], base); if (u) out.push(u); }
    return out;
  }
  function absUrl(inner, base) {
    let u = inner.trim();
    const q = u[0] === '"' || u[0] === "'" ? u[0] : '';
    if (q) u = u.slice(1, u.endsWith(q) ? -1 : undefined);
    if (!base || !u || /^(data:|[a-z][a-z0-9+.-]*:|#|\/\/)/i.test(u)) return null;
    try { return 'url("' + new URL(u, base).href.replace(/["\\\n]/g, (c) => '\\' + c.charCodeAt(0).toString(16) + ' ') + '")'; } catch { return null; }
  }

  // ---------------------------------------------------------------- shorthands: their colors alone
  // Bifrost's copy of a rule comes after the page's stylesheets, so a shorthand in it would set again everything
  // the shorthand sets (a border's width and style, a background picture's place, an underline's line) over the
  // page's later rules that change one of those: Gmail's toolbar buttons, whose borders a later rule takes away
  // (border-width: 0; or border: none, which the browser writes back as border-style: none…), got them back, in
  // the text's color. So a shorthand is written as its color longhand alone, and a background as its color and
  // its pictures (turned too): what else it says stays the page's own.
  const LONG = new Map(Object.entries({
    border: 'border-color', 'border-top': 'border-top-color', 'border-right': 'border-right-color', 'border-bottom': 'border-bottom-color',
    'border-left': 'border-left-color', 'border-block': 'border-block-color', 'border-block-start': 'border-block-start-color',
    'border-block-end': 'border-block-end-color', 'border-inline': 'border-inline-color', 'border-inline-start': 'border-inline-start-color',
    'border-inline-end': 'border-inline-end-color', outline: 'outline-color', 'column-rule': 'column-rule-color',
    'text-decoration': 'text-decoration-color', 'text-emphasis': 'text-emphasis-color', '-webkit-text-stroke': '-webkit-text-stroke-color',
  }));
  const WIDE = new Set(['inherit', 'initial', 'unset', 'revert', 'revert-layer']);
  const COLOR_WORD = new Set(['transparent', 'currentcolor', '-webkit-focus-ring-color', 'accentcolor', 'accentcolortext']);
  const COLOR_CALL = new Set([...COLOR_FN, 'color-mix', 'light-dark', 'contrast-color']);
  const IMAGE_CALL = /^(?:-webkit-)?(?:repeating-)?(?:linear|radial|conic)-gradient$|^-webkit-gradient$|^(?:-webkit-)?image-set$|^(?:-webkit-)?cross-fade$|^url$|^image$|^paint$|^-webkit-canvas$|^(?:-moz-)?element$/;
  // s's parts at its top level (not inside brackets or quotes): its layers (comma) or its words.
  function topParts(s, comma) {
    const out = [];
    let depth = 0, start = 0;
    const n = s.length;
    for (let j = 0; j <= n; j++) {
      const c = j < n ? s.charCodeAt(j) : -1;
      if (c === 34 || c === 39) { j = quoteEnd(s, j) - 1; continue; }
      if (c === 92) { j++; continue; }
      if (c === 40) depth++;
      else if (c === 41) depth--;
      else if (c === -1 || (depth === 0 && (comma ? c === 44 : c === 32 || (c >= 9 && c <= 13)))) {
        const p = s.slice(start, j).trim();
        if (comma || p) out.push(p);
        start = j + 1;
      }
    }
    return out;
  }
  function callName(t) {
    const k = t.indexOf('(');
    return k > 0 && t.charCodeAt(t.length - 1) === 41 ? t.slice(0, k).toLowerCase() : '';
  }
  const isVarWord = (t) => callName(t) === 'var';
  function isColorWord(t) {
    if (t.charCodeAt(0) === 35) return !!hex(t.slice(1));
    const f = callName(t);
    if (f) return COLOR_CALL.has(f);
    const w = t.toLowerCase();
    return !!NAMED[w] || COLOR_WORD.has(w);
  }
  function isImageWord(t) { const f = callName(t); return f ? IMAGE_CALL.test(f) : t.toLowerCase() === 'none'; }
  // A shorthand's declaration as its color longhand ([[property, value, part]]), or null when it isn't one that
  // has one. part '': value is the color (or the pictures) it says; 'p' (a border's…), 'q' (a background's) and
  // 'i' (a background's pictures): a variable in it may hold them, value is the shorthand's (colorPart, imagePart).
  function longhands(p, v) {
    const long = LONG.get(p);
    if (!long && p !== 'background') return null;
    const w = v.trim().toLowerCase();
    if (WIDE.has(w)) return long ? [[long, w, '']] : [['background-color', w, ''], ['background-image', w, '']];
    if (long) {
      let color = null, vars = false;
      for (const t of topParts(v, false)) { if (isVarWord(t)) vars = true; else if (!color && isColorWord(t)) color = t; }
      if (color) return [[long, color, '']];
      return vars ? [[long, v, 'p']] : [[long, 'currentcolor', '']];
    }
    const layers = topParts(v, true);
    const imgs = [];
    let color = null, vars = false;
    for (let i = 0; i < layers.length; i++) {
      let img = null;
      for (const t of topParts(layers[i], false)) {
        if (isVarWord(t)) vars = true;
        else if (!img && isImageWord(t)) img = t;
        else if (i === layers.length - 1 && !color && isColorWord(t)) color = t;
      }
      imgs.push(img || 'none');
    }
    if (vars) return [color ? ['background-color', color, ''] : ['background-color', v, 'q'], ['background-image', v, 'i']];
    return [['background-color', color || 'transparent', ''], ['background-image', imgs.join(', '), '']];
  }
  // The color in a shorthand's value where a variable may hold it (border: var(--w) solid var(--c)), turned for
  // role: the one written in it; or else its variables' (each has a twin, role + 'p', that holds the color in its
  // value, this again, or nothing when it has none: then the next one's); or else, where Bifrost knows none of
  // them, the last one's own value (a color, nearly always: if not, the browser takes it as none); or else the
  // browser's own (bg: a background's). def: a variable's own value, for its twin: nothing when it has none.
  function colorPart(P, value, role, o, def, bg) {
    const layers = topParts(value, true);
    const words = topParts(layers[layers.length - 1], false);
    if (def && words.length === 1 && WIDE.has(words[0].toLowerCase())) return words[0];
    const tail = def ? '' : words.filter(isVarWord).pop() || '';
    return colorChain(P, words, role, o, tail) || (def ? 'initial' : bg ? 'transparent' : 'currentcolor');
  }
  function colorChain(P, words, role, o, tail) {
    for (const t of words) if (!isVarWord(t) && isColorWord(t)) return rewrite(P, t, role, o);
    let out = tail;
    for (let i = words.length - 1; i >= 0; i--) {
      const ref = varName(words[i]);
      if (!ref) continue;
      const code = role + 'p';
      if (o.uses) o.uses.push([ref[0], code]);
      // (its fallback, for where it isn't set: the color in that, or else the next one's)
      let fb = out;
      if (ref[1] != null) { const fl = topParts(ref[1], true); fb = colorChain(P, topParts(fl[fl.length - 1], false), role, o, out); }
      out = 'var(' + twin(ref[0], code) + (fb ? ', ' + fb : '') + ')';
    }
    return out;
  }
  // A background's pictures where a variable may hold them: each layer's, as colorPart finds its color. (Where
  // Bifrost knows none of a layer's variables, the last one's own value: but not for the last of several layers,
  // which is nearly always the background's color, a variable's, and a color there makes the whole list wrong,
  // taking every layer's picture away: Docs' share button lost its own so. That one's none.)
  function imagePart(P, value, role, o, def) {
    const layers = topParts(value, true);
    if (def && layers.length === 1 && WIDE.has(layers[0].toLowerCase())) return layers[0];
    const out = [];
    layers.forEach((l, i) => {
      const words = topParts(l, false);
      const tail = def ? '' : layers.length > 1 && i === layers.length - 1 ? 'none' : words.filter(isVarWord).pop() || '';
      out.push(imageChain(P, words, role, o, tail) || 'none');
    });
    return out.join(', ');
  }
  function imageChain(P, words, role, o, tail) {
    for (const t of words) if (!isVarWord(t) && isImageWord(t)) return rewrite(P, t, role, o);
    let out = tail;
    for (let i = words.length - 1; i >= 0; i--) {
      const ref = varName(words[i]);
      if (!ref) continue;
      const code = role + 'i';
      if (o.uses) o.uses.push([ref[0], code]);
      const fb = ref[1] != null ? imageChain(P, topParts(topParts(ref[1], true)[0], false), role, o, out) : out;
      out = 'var(' + twin(ref[0], code) + (fb ? ', ' + fb : '') + ')';
    }
    return out;
  }
  // var(--name, fallback) -> [name, fallback (null when none)]; null when it isn't one.
  function varName(t) {
    if (!isVarWord(t)) return null;
    const inner = t.slice(t.indexOf('(') + 1, -1);
    const k = topComma(inner);
    const name = (k < 0 ? inner : inner.slice(0, k)).trim();
    return /^--[^\s,()]+$/.test(name) ? [name, k < 0 ? null : inner.slice(k + 1)] : null;
  }

  // A CSS value with its colors turned for role (and its variables pointed at their twins for it).
  // o: { base (the stylesheet's address, for its url()s), uses (an array: [name, code] of the variables it uses
  // gets pushed; null to not look), map (false: only look) }.
  function rewrite(P, s, role, o = {}) {
    let out = '';
    const n = s.length;
    let i = 0;
    while (i < n) {
      const c = s.charCodeAt(i);
      if (c === 34 || c === 39) { const j = quoteEnd(s, i); out += s.slice(i, j); i = j; continue; }
      if (c === 47 && s.charCodeAt(i + 1) === 42) { const j = s.indexOf('*/', i + 2); const e = j < 0 ? n : j + 2; out += s.slice(i, e); i = e; continue; }
      if (c === 35) {   // #
        let j = i + 1;
        while (j < n && isIdentChar(s.charCodeAt(j))) j++;
        const h = hex(s.slice(i + 1, j));
        out += h && o.map !== false ? format(mapColor(P, h, role)) : s.slice(i, j);
        i = j;
        continue;
      }
      // (a number's unit, like the "e" in 1e3 or the "px" in 10px, isn't a word on its own)
      if (isIdentChar(c) && !(c >= 48 && c <= 57) && !(i > 0 && /[\d.]/.test(s[i - 1]))) {
        let j = i;
        while (j < n && isIdentChar(s.charCodeAt(j))) { if (s.charCodeAt(j) === 92) j++; j++; }
        const word = s.slice(i, j);
        if (s.charCodeAt(j) === 40) {   // a function
          const k = closeOf(s, j);
          out += call(P, word, s.slice(j + 1, k - 1), role, o, s.slice(i, k));
          i = k;
          continue;
        }
        const lw = word.toLowerCase();
        out += o.map !== false && NAMED[lw] && !KEEP.has(lw) ? format(mapColor(P, [...NAMED[lw], 1], role)) : word;
        i = j;
        continue;
      }
      if (c >= 48 && c <= 57 || c === 46) {
        // a number with its unit, copied whole
        let j = i + 1;
        while (j < n && isIdentChar(s.charCodeAt(j)) || s[j] === '.') j++;
        out += s.slice(i, j);
        i = j;
        continue;
      }
      out += s[i];
      i++;
    }
    return out;
  }

  function call(P, word, inner, role, o, whole) {
    const name = word.toLowerCase();
    if (name === 'url') {
      if (o.map === false) return whole;
      const svg = svgUrl(P, inner);
      if (svg) return svg;
      // (a picture that's an icon: in text's colors, once the main process has made it so: o.icon)
      if (o.icon) { const href = urlOf(inner, o.base); if (o.hrefs) o.hrefs.push(href); const got = o.icon(href); if (got) return got; }
      return absUrl(inner, o.base) || whole;
    }
    if (name === 'var') return varRef(P, inner, role, '', o);
    if (COLOR_FN.has(name)) {
      const c = fn(name, inner);
      if (c) return o.map !== false ? format(mapColor(P, c, role)) : whole;
      if (!/var\(/i.test(inner)) return word + '(' + rewrite(P, inner, role, o) + ')';
      const form = FORM[name];
      const sp = split(inner);
      // (rgba(var(--x), .5): the numbers are in the variable, the alpha after the comma)
      if (sp.commas && sp.alpha == null && sp.parts.length === 2) { sp.alpha = sp.parts[1]; sp.parts = [sp.parts[0]]; }
      // rgb(var(--x)), rgb(var(--x) / .5), rgba(var(--x), .5): a variable holding the numbers.
      if (form && sp.parts.length === 1 && /^var\(/i.test(sp.parts[0]) && closeOf(sp.parts[0], 3) === sp.parts[0].length) {
        const v = varRef(P, sp.parts[0].slice(4, -1), role, form, o);
        return word + '(' + v + (sp.alpha != null ? (sp.commas ? ', ' : ' / ') + sp.alpha : '') + ')';
      }
      // rgb(255 255 255 / var(--tw-bg-opacity)): the numbers here, the alpha from a variable.
      if (sp.alpha != null && /var\(/i.test(sp.alpha) && !/var\(/i.test(sp.parts.join(' '))) {
        const c2 = fn(name, sp.parts.join(sp.commas ? ', ' : ' '), false);
        if (c2 && o.map !== false) {
          const m = mapColor(P, [c2[0], c2[1], c2[2], 1], role);
          return sp.commas ? `${name === 'rgba' || name === 'rgb' ? word : 'rgba'}(${m[0]}, ${m[1]}, ${m[2]}, ${sp.alpha})` : `rgb(${m[0]} ${m[1]} ${m[2]} / ${sp.alpha})`;
        }
      }
      return word + '(' + rewrite(P, inner, role, o) + ')';
    }
    // Anything else (gradients, color-mix(), light-dark(), image-set(), calc()): what's inside it.
    return word + '(' + rewrite(P, inner, role, o) + ')';
  }

  // An SVG picture written into the stylesheet (data:image/svg+xml: a select's arrow, a close button's ×, a
  // checkbox's tick, as Bootstrap draws them): its fills and strokes turned as an icon's (text's colors: a dark
  // arrow would vanish on a dark page). null when it isn't one, or has no colors to turn.
  function svgUrl(P, inner) {
    let u = inner.trim();
    const q = u[0] === '"' || u[0] === "'" ? u[0] : '';
    if (q) u = u.slice(1, u.endsWith(q) ? -1 : undefined).replace(/\\(["'\\])/g, '$1');
    const m = /^data:image\/svg\+xml(;[^,]*)?,/i.exec(u);
    if (!m) return null;
    let body = u.slice(m[0].length);
    try {
      if (/;base64/i.test(m[1] || '')) { const bin = atob(body.replace(/\s+/g, '')); body = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))); } else body = decodeURIComponent(body);
    } catch { return null; }
    body = svgText(P, body);
    if (body == null) return null;
    return 'url("data:image/svg+xml,' + body.replace(/[%#<>"\n\r\t]/g, (c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')) + '")';
  }
  // An SVG picture's text (one drawn as a background, or an <img>'s) with its colors as an icon's, text's: its
  // fills, strokes and stops, and what it draws in without saying (black; currentColor, which is black in a
  // picture) in text's color too. null: nothing to change, or it's art (a logo: three colors or more), kept.
  //   A sheet of icons (a sprite: Google's, for Docs' and Sheets' toolbars, is a thousand glyphs in one dark gray
  // and a few icons in colors, Google's products', some white) is art by its colors, and was kept whole: its glyphs
  // dark gray on a dark page. On a dark palette, its dark grays are turned (the glyphs: text's color, and what's
  // drawn in black without saying) and its colors and whites kept.
  const SVG_ATTR = /\b(fill|stroke|stop-color|flood-color|color)(\s*=\s*)(['"])([^'"]*)\3/gi;
  const SVG_PROP = /\b(fill|stroke|stop-color|flood-color)(\s*:\s*)([^;'"}<>]+)/gi;
  // (every color it says, as many times as it says it)
  function svgColors(body) {
    const colors = [];
    const grab = (v) => { const c = parse(String(v).trim()); if (c) colors.push(c); };
    body.replace(SVG_ATTR, (all, a, eq, qq, v) => { grab(v); return all; });
    body.replace(SVG_PROP, (all, a, colon, v) => { grab(v); return all; });
    return colors;
  }
  // A glyph's dark gray (Google's #444746, #5f6368, #1f1f1f, black), not a color, not a light gray or white.
  function darkGray(c) { if (!c || c[3] === 0) return false; const x = hueOf(c); return x.C < 0.04 && x.L < 0.6; }
  // Colors that are a sheet of icons: dark gray said as often as colors are, and as light grays and white are (a
  // picture of paper, a document's, a promo's, is mostly white and light gray: not one).
  function glyphSheet(colors) {
    let dark = 0, light = 0, colored = 0;
    for (const c of colors) {
      if (c[3] === 0) continue;
      const x = hueOf(c);
      if (x.colorful > 0.5) colored++;
      else if (x.C < 0.04) { if (x.L < 0.6) dark++; else light++; }
    }
    return dark > 0 && dark >= colored && dark >= light;
  }
  // body's colors through turn (a color -> the one it becomes, or null: kept), and what it draws in without
  // saying (black) as `ink` says, on its <svg> (unless that says). null: nothing changed.
  function svgTurn(body, turn, ink) {
    let changed = false;
    const one = (v) => { const c = parse(v.trim()); const m = c && turn(c); if (!m) return v; changed = true; return format(m); };
    body = body.replace(SVG_ATTR, (all, a, eq, qq, v) => a + eq + qq + one(v) + qq);
    body = body.replace(SVG_PROP, (all, a, colon, v) => a + colon + one(v));
    const root = /<svg\b[^>]*>/i.exec(body);
    if (root && ink) {
      const text = format(ink);
      let tag = root[0];
      if (!/\sfill\s*=/i.test(tag) && !/fill\s*:/i.test(tag)) tag = tag.replace(/^<svg\b/i, `<svg fill="${text}"`);
      if (!/\scolor\s*=/i.test(tag)) tag = tag.replace(/^<svg\b/i, `<svg color="${text}"`);
      if (tag !== root[0]) { body = body.slice(0, root.index) + tag + body.slice(root.index + root[0].length); changed = true; }
    }
    return changed ? body : null;
  }
  function svgText(P, body) {
    const colors = svgColors(body);
    let only = null;
    if (isArt(colors)) {
      if (!P.dark || !glyphSheet(colors)) return null;
      only = darkGray;
    }
    return svgTurn(body, (c) => (only && !only(c) ? null : mapColor(P, c, 't')), mapColor(P, [0, 0, 0, 1], 't'));
  }
  // The same sheet of icons for Chromium's dark mode, which leaves an SVG it draws a part of (a sprite) as it is
  // (one it draws whole, an icon of its own, it turns itself): its dark grays light, their lightness turned around
  // (black to [227, 227, 227], Chromium's text; Google's #444746 to about the #c4c7c5 of its own dark sheet),
  // colors and whites kept. Only a picture of many (one side twice the other, and longer than an icon); null for
  // anything else.
  function svgSheetDark(body) {
    const root = /<svg\b[^>]*>/i.exec(body);
    if (!root) return null;
    const num = (name) => { const m = new RegExp('\\s' + name + '\\s*=\\s*["\']?\\s*([\\d.]+)', 'i').exec(root[0]); return m ? parseFloat(m[1]) : NaN; };
    let w = num('width'), h = num('height');
    const vb = /\sviewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(root[0]);
    if (!(w > 0 && h > 0) && vb) { w = parseFloat(vb[1]); h = parseFloat(vb[2]); }
    if (!(w > 0 && h > 0) || Math.max(w, h) < 64 || Math.max(w, h) < Math.min(w, h) * 2) return null;
    // (colors and none dark gray: a strip of a spinner's frames, Google's four: nothing to do. A shape that says no
    // color, nor has a class or a style that might, is drawn in black unless the <svg> says otherwise: Purdue's
    // logo, its words so, its gold and gray by classes)
    const colors = svgColors(body);
    const bare = !/\sfill\s*=|fill\s*:/i.test(root[0]) && /<(?:path|rect|circle|ellipse|polygon|polyline|text)\b(?![^>]*\s(?:fill|class|style)\s*=)[^>]*>/i.test(body);
    if (colors.length && !colors.some(darkGray) && !bare) return null;
    const around = (c) => { const y = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255; const v = Math.round(227 - 209 * y ** 1.5); return [v, v, v, c[3] == null ? 1 : c[3]]; };
    return svgTurn(body, (c) => (darkGray(c) ? around(c) : null), around([0, 0, 0, 1]));
  }

  // The same for a picture of words that isn't an SVG (a lockup: Drive's "Google Drive" by its mark, in Google's
  // gray, a PNG), as the main process reads it (BGRA, its colors times its alpha): its dark grays light, as
  // svgSheetDark turns them, its colors kept. false where it isn't one: little of it see-through (a photo, a
  // banner), or hardly any dark gray in it.
  function rasterDark(px, w, h) {
    const n = w * h;
    if (!n || px.length < n * 4 || !seeThrough(px, n)) return false;
    let clear = 0, seen = 0, dark = 0;
    const grayOf = (i) => { const a = px[i * 4 + 3], k = 255 / a; return [Math.min(255, px[i * 4 + 2] * k), Math.min(255, px[i * 4 + 1] * k), Math.min(255, px[i * 4] * k), 1]; };
    for (let i = 0; i < n; i++) {
      const a = px[i * 4 + 3];
      if (a < 26) { clear++; continue; }
      seen++;
      if (a >= 128 && darkGray(grayOf(i))) dark++;
    }
    if (clear < n * 0.2 || !seen || dark < seen * 0.15) return false;
    for (let i = 0; i < n; i++) {
      const a = px[i * 4 + 3];
      if (!a) continue;
      const c = grayOf(i);
      if (!darkGray(c)) continue;
      const y = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
      const v = Math.round((227 - 209 * y ** 1.5) * a / 255);
      px[i * 4] = v; px[i * 4 + 1] = v; px[i * 4 + 2] = v;
    }
    return true;
  }

  // ---------------------------------------------------------------- a text caret
  // A text caret a page draws itself, a thin bar (Docs' .kix-cursor-caret, CodeMirror's .CodeMirror-cursor and
  // .cm-cursor, Ace's .ace_cursor, Monaco's .cursor): its border or background is text's color, not a line's or a
  // background's (Docs' black caret was a line's dark gray on Mocha's base: it didn't show). Known by its class: one
  // that is "cursor" or "caret", or ends in it (kix-cursor-caret, cm-dropCursor; not cursor-pointer, a utility).
  function caretClass(name) { return /(?:^|[-_])(?:cursor|caret)$/i.test(name) || /[a-z](?:Cursor|Caret)$/.test(name); }
  // A rule's selector is for one: a class of the element it styles is (in any of its selectors; not an element
  // in one, .kix-cursor .kix-cursor-name).
  function caretSel(sel) {
    if (!sel || !/cursor|caret/i.test(sel)) return false;
    for (let part of topSplit(sel, true)) {
      // (what's in parentheses isn't the element: :not(.cm-cursor), :is(.a .b))
      for (let k = 0; k < 8 && part.indexOf('(') >= 0; k++) part = part.replace(/\([^()]*\)/g, '\u0001');
      let depth = 0, start = 0;
      for (let i = 0; i < part.length; i++) {
        const ch = part[i];
        if (ch === '[') depth++;
        else if (ch === ']') depth--;
        else if (!depth && (ch === ' ' || ch === '>' || ch === '+' || ch === '~')) start = i + 1;
      }
      const re = /\.((?:[\w-]|\\.)+)/g;
      const subject = part.slice(start);
      let m;
      while ((m = re.exec(subject))) if (caretClass(m[1])) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- pictures
  // How much of a color a color is (0-1, as mapRgb has it) and its hue.
  function hueOf(c) {
    const lab = toLab(c[0], c[1], c[2]);
    const C = Math.hypot(lab[1], lab[2]);
    const h = Math.atan2(lab[2], lab[1]);
    return { L: lab[0], C, h, colorful: C < 0.012 ? 0 : smooth(0.15, 0.4, C / Math.max(0.01, maxChroma(lab[0], h))) * smooth(0.012, 0.03, C) };
  }
  // Colors that are art, a logo or a brand's mark (Google's four, a microphone in them): three hues or more.
  function isArt(colors) {
    const hues = new Set();
    for (const c of colors) {
      if (c[3] === 0) continue;
      const x = hueOf(c);
      if (x.colorful > 0.5) hues.add(Math.round((((x.h * 180 / Math.PI) + 360) % 360) / 30) % 12);
      if (hues.size >= 3) return true;
    }
    return false;
  }
  const isColor = (c) => !!c && hueOf(c).colorful > 0.5;

  // A sheet of icons in several colors, each icon on it (the pixels that touch, eight ways) looked at alone as
  // recolorIcon looks at a whole picture: one in grays that wouldn't show (dark on a dark palette, light on a
  // light one) turned whole; one with dark grays and a little color (a dark palette's) its dark grays turned; a
  // colored one kept, and a photo (opaque, bigger than an icon) and anything bigger than 128 pixels. A mask of
  // what to turn (1: all of it; 2: its dark grays), or null when nothing is.
  // Whether what's drawn is flat, as a glyph is (one color, its edges aside), not a photo, whose pixels each differ
  // from the next: of pairs of opaque pixels side by side (flat: [pairs, how many differ], steps counts pixel i
  // and the next), under three in ten differ.
  function steps(px, i, flat) {
    const o = i * 4;
    if (px[o + 7] !== 255) return;
    flat[0]++;
    if (px[o] !== px[o + 4] || px[o + 1] !== px[o + 5] || px[o + 2] !== px[o + 6]) flat[1]++;
  }
  const glyphy = (flat) => flat[0] < 50 || flat[1] <= flat[0] * 0.3;
  function iconParts(P, px, w, h) {
    const n = w * h;
    if (n > 1200000) return null;
    const id = new Int32Array(n).fill(-1);
    const stack = new Int32Array(n);
    const memo = new Map();
    const parts = [];
    for (let s = 0; s < n; s++) {
      if (id[s] !== -1 || !px[s * 4 + 3]) continue;
      const me = parts.length;
      const flat = [0, 0];
      let x0 = w, y0 = h, x1 = 0, y1 = 0, count = 0, seen = 0, neutral = 0, darkN = 0, sumL = 0, sp = 0;
      stack[sp++] = s;
      id[s] = me;
      while (sp) {
        const i = stack[--sp];
        const x = i % w, y = (i - x) / w;
        count++;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        const a = px[i * 4 + 3];
        if (a >= 128) {
          const k = 255 / a;
          const r = Math.min(255, px[i * 4 + 2] * k), g = Math.min(255, px[i * 4 + 1] * k), b = Math.min(255, px[i * 4] * k);
          const key = (r >> 3) << 10 | (g >> 3) << 5 | (b >> 3);
          let lab = memo.get(key);
          if (!lab) { lab = toLab(r, g, b); memo.set(key, lab); }
          if (a === 255 && x + 1 < w) steps(px, i, flat);
          seen++;
          if (Math.hypot(lab[1], lab[2]) < 0.04) { neutral++; if (lab[0] < 0.6) darkN++; }
          sumL += lab[0];
        }
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            if (xx < 0 || xx >= w) continue;
            const j = yy * w + xx;
            if (id[j] === -1 && px[j * 4 + 3]) { id[j] = me; stack[sp++] = j; }
          }
        }
      }
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1, side = Math.max(bw, bh);
      let turn = 0;
      if (seen >= 4 && side <= 128 && !(side > 48 && count > bw * bh * 0.92)) {
        if (neutral >= seen * 0.9) { const L = sumL / seen; if ((P.dark ? L < 0.62 : L > 0.6) && glyphy(flat)) turn = 1; }
        else if (P.dark && neutral >= seen * 0.4 && darkN >= neutral * 0.75) turn = 2;
      }
      parts.push(turn);
    }
    if (!parts.some((t) => t)) return null;
    const mask = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (id[i] >= 0) mask[i] = parts[id[i]];
    return mask;
  }

  // A picture that's an icon, drawn in text's colors where it wouldn't show as it is (a black glyph on a
  // see-through background, on a dark page; a white one on a light page): px, its pixels (BGRA, alpha
  // premultiplied, as Chromium keeps a picture), are changed in place, and true. false for anything else: a
  // photo, a logo, a picture with a background of its own, an icon that shows as it is.
  //   A sheet of icons (a sprite: Docs' comment icons, black glyphs beside green ticks and white ones) on a dark
  // palette: see-through, two in five of what's drawn gray or more, nearly all of that dark: its dark grays turned,
  // the rest kept. One with more color than that (Gmail's input tools': a gray keyboard among colored icons, which
  // stayed black on the dark toolbar): each icon on it looked at alone (iconParts).
  function seeThrough(px, n) {
    const q = Math.max(1, Math.floor(n / 4000));
    let k = 0, c = 0;
    for (let i = 0; i < n; i += q) { k++; if (px[i * 4 + 3] < 26) c++; }
    return c >= k * 0.15;
  }
  function recolorIcon(P, px, w, h) {
    const n = w * h;
    if (!n || px.length < n * 4) return false;
    // (an icon is see-through around its glyphs: a picture that isn't, a photo, isn't looked at any further — a
    // fifth of it at least; counted on a few thousand of its pixels first)
    if (!seeThrough(px, n)) return false;
    const step = n > 250000 ? Math.ceil(n / 250000) : 1;
    let clear = 0, looked = 0, seen = 0, neutral = 0, darkN = 0, sumL = 0;
    const flat = [0, 0];
    for (let i = 0; i < n; i += step) {
      looked++;
      const a = px[i * 4 + 3];
      if (a < 26) { clear++; continue; }
      if (a < 128) continue;
      const k = 255 / a;
      const lab = toLab(Math.min(255, px[i * 4 + 2] * k), Math.min(255, px[i * 4 + 1] * k), Math.min(255, px[i * 4] * k));
      seen++;
      if (Math.hypot(lab[1], lab[2]) < 0.04) { neutral++; if (lab[0] < 0.6) darkN++; }
      sumL += lab[0];
      if (a === 255 && (i + 1) % w) steps(px, i, flat);
    }
    if (seen < 6 || clear < looked * 0.2) return false;
    let only = false, mask = null;
    if (neutral < seen * 0.9) {
      if (P.dark && neutral >= seen * 0.4 && darkN >= neutral * 0.75) only = true;
      else if (!(mask = iconParts(P, px, w, h))) return false;
    } else {
      const L = sumL / seen;
      // (all grays, but not a sheet of glyphs that wouldn't show, taken whole: lighter on the whole — Gmail's input
      // tools', black glyphs beside light keys, stayed black — or not flat, as a glyph is (a photo in grays, a
      // round one with see-through corners): each icon on it alone)
      if ((P.dark ? L >= 0.62 : L <= 0.6) || !glyphy(flat)) { if (!(mask = iconParts(P, px, w, h))) return false; }
    }
    const memo = new Map();
    for (let i = 0; i < n; i++) {
      const o = i * 4, a = px[o + 3];
      if (!a || (mask && !mask[i])) continue;
      const k = 255 / a;
      const r = Math.min(255, Math.round(px[o + 2] * k)), g = Math.min(255, Math.round(px[o + 1] * k)), b = Math.min(255, Math.round(px[o] * k));
      // (all of it: 1; its dark grays: 2)
      const part = mask ? mask[i] : only ? 2 : 1;
      const key = ((r >> 2) << 12 | (g >> 2) << 6 | (b >> 2)) * 4 + part;
      let m = memo.get(key);
      if (m === undefined) { m = part === 2 && !darkGray([r, g, b, 1]) ? null : mapColor(P, [r, g, b, 1], 't'); memo.set(key, m); }
      if (!m) continue;
      px[o] = Math.round(m[2] * a / 255); px[o + 1] = Math.round(m[1] * a / 255); px[o + 2] = Math.round(m[0] * a / 255);
    }
    return true;
  }

  // A picture that's a page of a document (a preview of one: Docs' and Drive's, Classroom's attachments), looked
  // at small (d: 40x40 pixels, RGBA, or BGRA as the main process reads the screen): opaque, flat (a document's few
  // colors, not a photo's many: 200 at most, in 5-bit steps), an eighth of it or more white (the paper; a page
  // that's mostly a table has little left), half of it light (pale cells count), under half strong color (a
  // table's header), no wider than twice its height nor taller (not a banner). Looked for only on Google's apps
  // for documents, where pictures this big are previews (pictures, not canvases: kind()).
  function paperOf(d, w, h, bgra) {
    if (!d || !w || !h || w / h > 2.1 || h / w > 2.1) return false;
    const n = d.length / 4;
    let opaque = 0, light = 0, strong = 0, white = 0;
    const bins = new Set();
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 240) continue;
      opaque++;
      const r = bgra ? d[i + 2] : d[i], g = d[i + 1], b = bgra ? d[i] : d[i + 2];
      bins.add((r >> 3) << 10 | (g >> 3) << 5 | (b >> 3));
      const lab = toLab(r, g, b);
      const C = Math.hypot(lab[1], lab[2]);
      if (lab[0] > 0.78 && C < 0.1) light++;
      if (lab[0] > 0.95 && C < 0.025) white++;
      if (C > 0.1) strong++;
    }
    return opaque >= n * 0.95 && bins.size <= 200 && white >= n * 0.12 && light >= n * 0.45 && strong < n * 0.5;
  }

  // A picture's lightness turned around, its colors kept (a page drawn on a canvas, as Google Docs does: white
  // to bg, black to fg, a blue link a lighter blue): an SVG filter as a CSS filter value. bg, fg: [r, g, b].
  function inkFilter(bg, fg) {
    const Y = [0.2126, 0.7152, 0.0722];
    const rows = [];
    for (let c = 0; c < 3; c++) {
      const b = bg[c] / 255, t = fg[c] / 255, k = b - t - 1;
      rows.push([(c === 0 ? 1 : 0) + k * Y[0], (c === 1 ? 1 : 0) + k * Y[1], (c === 2 ? 1 : 0) + k * Y[2], 0, t]);
    }
    rows.push([0, 0, 0, 1, 0]);
    const values = rows.flat().map((x) => String(Math.round(x * 10000) / 10000)).join(' ');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg"><filter id="i" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${values}"/></filter></svg>`;
    return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '#i")';
  }

  // var(--x[, fallback]) -> var(--bf<code>-x, var(--x[, fallback turned])): the twin where Bifrost set one (the
  // variable was set in a stylesheet it read), else the variable as it is.
  function varRef(P, inner, role, form, o) {
    const k = topComma(inner);
    const name = (k < 0 ? inner : inner.slice(0, k)).trim();
    if (!/^--[^\s,()]+$/.test(name)) return 'var(' + rewrite(P, inner, role, o) + ')';
    const code = role + form;
    if (o.uses) o.uses.push([name, code]);
    let fb = '';
    if (k >= 0) {
      const f = inner.slice(k + 1);
      fb = ',' + (form ? (/var\(/i.test(f) ? rewrite(P, f, role, o) : parts(P, f, code, o)) : rewrite(P, f, role, o));
    }
    if (o.map === false) return 'var(' + inner + ')';
    return `var(${twin(name, code)}, var(${name}${fb}))`;
  }

  // A variable's value as color numbers ("255, 255, 255", "0 0% 100%", "0.98 0.01 250") turned, written the
  // same way; one that's another variable, pointed at its twin.
  function parts(P, value, code, o = {}) {
    const v = String(value).trim();
    const form = code.slice(1), role = code[0];
    if (/^var\(/i.test(v) && closeOf(v, 3) === v.length) return varRef(P, v.slice(4, -1), role, form, o);
    if (o.map === false) return v;
    const name = FORM_FN[form];
    const c = name && fn(name, v);
    if (!c) return v;
    const m = mapColor(P, c, role);
    const commas = v.includes(',');
    const sep = commas ? ', ' : ' ';
    const alpha = /\//.test(v) ? ' / ' + v.slice(v.lastIndexOf('/') + 1).trim() : '';
    const r3 = (x) => String(Math.round(x * 1000) / 1000);
    if (form === 'r') return [m[0], m[1], m[2]].join(sep) + alpha;
    const lab = toLab(m[0], m[1], m[2]);
    if (form === 'h' || form === 'w') {
      const [hh, ss, ll] = rgbHsl(m);
      if (form === 'w') {
        const w = Math.min(m[0], m[1], m[2]) / 255, bl = 1 - Math.max(m[0], m[1], m[2]) / 255;
        return [r3(hh), r3(w * 100) + '%', r3(bl * 100) + '%'].join(sep) + alpha;
      }
      // (shadcn writes "0 0% 100%"; some write the percentages without the %)
      const pct = /%/.test(v) ? '%' : '';
      return [r3(hh), r3(ss * 100) + pct, r3(ll * 100) + pct].join(sep) + alpha;
    }
    if (form === 'o' || form === 'k') {
      const pct = /^\s*[\d.]+%/.test(v);
      const Lp = pct ? r3(lab[0] * 100) + '%' : r3(lab[0]);
      if (form === 'k') return [Lp, r3(lab[1]), r3(lab[2])].join(sep) + alpha;
      const C = Math.hypot(lab[1], lab[2]);
      const H = ((Math.atan2(lab[2], lab[1]) * 180 / Math.PI) + 360) % 360;
      return [Lp, r3(C), r3(H)].join(sep) + alpha;
    }
    // lab()/lch() numbers: written as the browser would take them back (CIE Lab, from sRGB).
    const cl = rgbCieLab(m);
    if (form === 'l') return [r3(cl[0]), r3(cl[1]), r3(cl[2])].join(sep) + alpha;
    return [r3(cl[0]), r3(Math.hypot(cl[1], cl[2])), r3(((Math.atan2(cl[2], cl[1]) * 180 / Math.PI) + 360) % 360)].join(sep) + alpha;
  }
  function rgbHsl(c) {
    const r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let h = 0, s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h *= 60;
    }
    return [h, s, l];
  }
  function rgbCieLab(c) {
    const R = lin(c[0]), G = lin(c[1]), B = lin(c[2]);
    let x = 0.4123908 * R + 0.3575843 * G + 0.1804808 * B, y = 0.2126390 * R + 0.7151687 * G + 0.0721923 * B, z = 0.0193308 * R + 0.1191948 * G + 0.9505322 * B;
    // D65 -> D50
    const X = 1.0479298 * x + 0.0229468 * y - 0.0501922 * z, Y = 0.0296278 * x + 0.9904344 * y - 0.0170738 * z, Z = -0.0092430 * x + 0.0150552 * y + 0.7518742 * z;
    const e = 216 / 24389, k = 24389 / 27;
    const f = (t) => (t > e ? Math.cbrt(t) : (k * t + 16) / 116);
    const fx = f(X / (0.3457 / 0.3585)), fy = f(Y), fz = f(Z / ((1 - 0.3457 - 0.3585) / 0.3585));
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }

  // A variable's twin's value: the variable's own value, turned for code (role, and form when it holds numbers).
  // (role + 'p', role + 'i': the color in it, its pictures, colorPart and imagePart)
  function twinValue(P, value, code, o = {}) {
    const k = code[1];
    if (k === 'p') return colorPart(P, value, code[0], o, true);
    if (k === 'i') return imagePart(P, value, code[0], o, true);
    return code.length > 1 ? parts(P, value, code, o) : rewrite(P, value, code, o);
  }

  // The same, remembered (a site says the same colors thousands of times): the value turned, and the variables
  // it uses ([name, code]), pushed onto o.uses when that's given. kind 'v': a property's value for role; 't': a
  // twin's value for code; 'p', 'q', 'i': the color in a shorthand's value, a background's, a background's
  // pictures (longhands).
  function cached(P, kind, value, code, o = {}) {
    const hasUrl = value.indexOf('url(') >= 0 || value.indexOf('URL(') >= 0;
    // (by what it's for, then by the value as it is: one key made of both was put together, and gone through, each time)
    const use = hasUrl ? kind + code + '\u0001' + (o.base || '') + '\u0001' + (o.icon ? 'i' + (o.iv || 0) : '') : kind + code;
    let list = P.values.get(use);
    if (!list) P.values.set(use, (list = new Map()));
    let hit = list.get(value);
    if (!hit) {
      const uses = value.indexOf('var(') >= 0 ? [] : null;
      // (and the pictures it asked o.icon for, given to o.hrefs each time: icons(), which stylesheets use which)
      const opts = { base: o.base, uses, icon: hasUrl ? o.icon : null, hrefs: hasUrl && o.icon ? [] : null };
      const out = kind === 'v' ? rewrite(P, value, code, opts) : kind === 't' ? twinValue(P, value, code, opts)
        : kind === 'i' ? imagePart(P, value, code, opts, false) : colorPart(P, value, code, opts, false, kind === 'q');
      hit = { out, uses, hrefs: opts.hrefs && opts.hrefs.length ? opts.hrefs : null };
      if (++P.known > 50000) { P.values.clear(); P.values.set(use, (list = new Map())); P.known = 1; }
      P.fresh++;
      list.set(value, hit);
    }
    if (o.uses && hit.uses) for (const u of hit.uses) o.uses.push(u);
    if (o.hrefs && hit.hrefs) for (const h of hit.hrefs) o.hrefs.add(h);
    return hit.out;
  }

  // What's been worked out so (but for values with a picture's address in them, which are for one page), for the
  // site's next pages in the same colors, and taking it in there: { use: [value, what it becomes, the variables it uses, …] }.
  function lessons(P) {
    const out = {};
    let n = 0;
    for (const [use, list] of P.values) {
      if (use.indexOf('\u0001') >= 0) continue;
      const l = (out[use] = []);
      for (const [value, hit] of list) { l.push(value, hit.out, hit.uses || 0); n++; }
    }
    return n && n <= 20000 ? out : null;
  }
  function learn(P, all) {
    for (const use in all) {
      const l = all[use];
      let list = P.values.get(use);
      if (!list) P.values.set(use, (list = new Map()));
      for (let i = 0; i + 2 < l.length; i += 3) if (!list.has(l[i])) { list.set(l[i], { out: l[i + 1], uses: l[i + 2] || null, hrefs: null }); P.known++; }
    }
    P.fresh = 0;
  }

  // A rule's declarations as the browser writes them back (style.cssText: one call, where asking for each property
  // is two calls a property; Bootstrap's rules set thousands of variables) -> [property, value, important] for the
  // ones that color something, and every variable (all: every one).
  // (an icon drawn as a mask over its background-color, as Google draws many: that color is the icon's)
  const MASK = new Set(['mask', 'mask-image', '-webkit-mask', '-webkit-mask-image', '-webkit-mask-box-image']);
  function declarations(text, all) {
    const out = [];
    let masked = false;
    // (nearly always nothing in it can hide a ';': split as it is)
    const plain = !/["'{[\\]/.test(text);
    const list = plain ? text.split(';') : splitDecls(text);
    for (const decl of list) {
      const colon = decl.indexOf(':');
      if (colon < 0) continue;
      let p = decl.slice(0, colon).trim();
      if (!p) continue;
      if (!(p.charCodeAt(0) === 45 && p.charCodeAt(1) === 45)) {
        p = p.toLowerCase();
        if (MASK.has(p) && /url\(|image-set\(/i.test(decl)) masked = true;
        // (background-clip: text kept: that rule's background is its text's color, a gradient on letters; and a
        // picture as what's drawn, content: url(): Docs' icons are each Google's sheet of icons so, in a small box)
        if (!all && !ROLE.has(p) && p !== 'color-scheme' && p !== 'scrollbar-color' && !(CLIP.has(p) && /\btext\b/i.test(decl)) && !(p === 'content' && /url\(/i.test(decl))) continue;
      }
      let v = decl.slice(colon + 1);
      let imp = false;
      if (v.indexOf('!') >= 0) { const m = /!\s*important\s*$/i.exec(v); if (m) { imp = true; v = v.slice(0, m.index); } }
      v = v.trim();
      // (and background-clip: text inside the shorthand, which is how CSSOM writes it: "background: linear-gradient(…) text")
      if (p === 'background' && /text/i.test(v) && clipsText(v)) out.push(['background-clip', 'text', false]);
      // (a shorthand as its color longhand: longhands; keyframes, which replace the page's, are written whole)
      const lh = all ? null : longhands(p, v);
      if (lh) { for (const [lp, lv, part] of lh) out.push(part ? [lp, lv, imp, part] : [lp, lv, imp]); continue; }
      out.push([p, v, imp]);
    }
    if (masked && out.some((d) => d[0] === 'background-color')) out.push(['-bifrost-masked', '', false]);
    return out;
  }
  // A background shorthand's own "text" (not one inside a function or a string): its background-clip.
  function clipsText(v) {
    let s = v.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '');
    for (let k = 0; k < 8 && s.indexOf('(') >= 0; k++) s = s.replace(/\([^()]*\)/g, '');
    return /(^|[\s,/])text(?=$|[\s,/])/i.test(s);
  }
  function splitDecls(text) {
    const out = [];
    const n = text.length;
    let i = 0;
    while (i < n) {
      let j = i, depth = 0;
      for (; j < n; j++) {
        const c = text.charCodeAt(j);
        if (c === 34 || c === 39) { j = quoteEnd(text, j) - 1; continue; }
        if (c === 92) { j++; continue; }
        if (c === 40 || c === 91 || c === 123) depth++;
        else if (c === 41 || c === 93 || c === 125) depth--;
        else if (c === 59 && depth <= 0) break;
      }
      out.push(text.slice(i, j));
      i = j + 1;
    }
    return out;
  }

  // A rule whose color shorthand has a variable in it and a part of it said again after it in the same rule
  // (Wikipedia's fade under its menus: background: linear-gradient(…, var(--background-color-base, #fff));
  // background-repeat: no-repeat): the browser can't write the shorthand back, and writes its longhands with
  // nothing in them ("background-color: ;"), so what it said is lost to what reads it — the fade stayed white.
  // lost(body): whether a rule's text as the browser writes it has such colors. rawBlocks(text): a stylesheet's
  // own text's style rules with a variable in them, [selector, declarations], where they can be read again
  // (inside @media, @supports, @layer… too; not one with rules nested in it).
  const LOST = /(?:^|;)\s*(?:background-(?:color|image)|border-(?:top|right|bottom|left|block-start|block-end|inline-start|inline-end)-color|outline-color|text-decoration-color|column-rule-color|text-emphasis-color|-webkit-text-stroke-color)\s*:\s*(?:;|$)/i;
  const lost = (body) => LOST.test(body);
  const LOST_SHORT = /^(?:background|border(?:-(?:top|right|bottom|left|block|inline|block-start|block-end|inline-start|inline-end|color))?|outline|text-decoration|text-emphasis|column-rule|-webkit-text-stroke)$/;
  // (a rule's own text that the browser can't write back so: a color shorthand with a variable in it, and a part
  // of it said after it)
  function rawLost(body) {
    const list = splitDecls(body.replace(/\/\*[\s\S]*?\*\//g, ''));
    const shorts = [];
    for (const decl of list) {
      const colon = decl.indexOf(':');
      if (colon < 0) continue;
      const p = decl.slice(0, colon).trim().toLowerCase();
      for (const q of shorts) if (p.startsWith(q + '-') || (q === 'border' && /^border-(?:top|right|bottom|left|width|style|color|image|block|inline)/.test(p)) || (q === 'border-color' && /^border-[a-z-]+-color$/.test(p))) return true;
      if (LOST_SHORT.test(p) && decl.indexOf('var(', colon) >= 0) shorts.push(p);
    }
    return false;
  }
  function rawBlocks(text) {
    const out = [];
    const n = text.length;
    let i = 0, start = 0, depth = 0;
    const skip = (j) => {
      const c = text.charCodeAt(j);
      if (c === 47 && text.charCodeAt(j + 1) === 42) { const e = text.indexOf('*/', j + 2); return e < 0 ? n : e + 2; }
      if (c === 34 || c === 39) return quoteEnd(text, j);
      if (c === 92) return j + 2;
      return -1;
    };
    while (i < n) {
      const k = skip(i);
      if (k >= 0) { i = k; continue; }
      const c = text.charCodeAt(i);
      if (c === 123) {
        const prelude = text.slice(start, i).replace(/\/\*[\s\S]*?\*\//g, '').trim();
        // (an @-rule around others: inside it)
        if (prelude.charCodeAt(0) === 64) { depth++; i++; start = i; continue; }
        let d = 1, j = i + 1, nested = false;
        while (j < n && d) {
          const q = skip(j);
          if (q >= 0) { j = q; continue; }
          const e = text.charCodeAt(j);
          if (e === 123) { d++; nested = true; } else if (e === 125) d--;
          j++;
        }
        const body = text.slice(i + 1, j - 1);
        if (!nested && prelude && body.indexOf('var(') >= 0) out.push([prelude, body]);
        i = j; start = j;
        continue;
      }
      if (c === 125) { if (depth) depth--; i++; start = i; continue; }
      // (a statement: @import, @charset, @layer a, b;)
      if (c === 59) { i++; start = i; continue; }
      i++;
    }
    return out;
  }

  // scrollbar-color: "thumb track": the thumb a line, the track a background.
  function scrollbar(P, value, o) {
    const v = value.trim();
    const m = /^(\S+(?:\([^)]*\))?)\s+(\S+(?:\([^)]*\))?)$/.exec(v);
    if (!m) return rewrite(P, v, 'b', o);
    return rewrite(P, m[1], 'd', o) + ' ' + rewrite(P, m[2], 'b', o);
  }

  return {
    parse, format, prepare, mapColor, rewrite, twinValue, cached, lessons, learn, parts, scrollbar, declarations, twin, curve, rampAt, fromLab, toLab, lum, ratio,
    svgText, svgSheetDark, rasterDark, glyphSheet, svgColors, darkGray, isArt, isColor, hueOf, recolorIcon, inkFilter, paperOf, caretClass, caretSel,
    longhands, topParts, urlsIn, lost, rawLost, rawBlocks, ROLE, SHORT, LONG, NAMED, NAMES, KEEP, TINT_ALPHA, CLIP,
  };
}

// ===========================================================================================================
// The page side. Each of the page's stylesheets (its <style> and <link> ones, the ones it adopts, those in the
// open shadow roots of its web components) is read once into a short list of what it says about colors (its
// rules' selectors, the @-rules they're in, their color declarations and variables): enough to write Bifrost's
// stylesheet for it again without reading the page's (when a variable turns out to be used for a color, from a
// stylesheet read later, or the palette changes).
function startEngine() {
  const { ipcRenderer, contextBridge } = require('electron');
  const isTop = window.top === window;
  // (a frame of the page's own written by address, about:srcdoc, is part of its page: in its colors too)
  const blank = !isTop && /^about:(blank|srcdoc)$/.test(location.href);
  if (!/^(https?|file):$/.test(location.protocol) && !blank) return;
  const href = location.href;
  // (this page has Bifrost's script: its page, if it's a frame, needn't run an engine for it, makeEngine frameIn)
  try { Object.defineProperty(globalThis, '__bifrostRecolorStarted', { value: href, configurable: true }); } catch { /* there */ }

  // What the page starts with: one question for the page (shared with tab.js and adblock.js, in this world);
  // a frame asks without waiting, once for all three.
  function topStart() {
    const have = globalThis.__bifrostStart;
    if (have && have.href === href) return have.data;
    let data = null;
    try { data = ipcRenderer.sendSync('tab:start', href); } catch { data = null; }
    try { globalThis.__bifrostStart = { href, data }; } catch { /* asked again */ }
    return data;
  }
  function frameStart() {
    const have = globalThis.__bifrostFrameStart;
    if (have && have.href === href) return have.p;
    const p = ipcRenderer.invoke('tab:start-frame', href).catch(() => null);
    try { globalThis.__bifrostFrameStart = { href, p }; } catch { /* asked again */ }
    return p;
  }

  // (made the first time this page is to be in Catppuccin's colors: most pages never are, and then nothing of
  // this is done in them, in every frame of every page)
  let engine = null;
  // (Bifrost's other stylesheets in the page, makeInk's: not the page's, so not turned)
  const own = new WeakSet();
  // (the color work, made once for this page: the engine and makeInk use the same, and it keeps no page's state)
  let core = null;
  const coreOnce = () => core || (core = makeCore());
  const get = () => engine || (engine = makeEngine(coreOnce(), window, {
    main: true,
    own,
    // another site's stylesheet: what the main process has read already (at once), or read now
    cssNow: (url) => { try { return ipcRenderer.sendSync('recolor:css-now', url); } catch { return null; } },
    cssNowMany: (urls) => { try { return ipcRenderer.sendSync('recolor:css-now-many', urls); } catch { return null; } },
    css: (url) => ipcRenderer.invoke('recolor:css', url).catch(() => null),
    // what was read of a big stylesheet on an earlier page of this site (irOf's nodes), and keeping it for the next
    // (as JSON: the main process keeps and gives back text, which costs it nothing to pass on, where nodes by
    // the hundred thousand cost it a copy each way, and the page waits for the one back; size: its file's, 0 for one
    // that's known by all of its text)
    irGet: (key) => { try { const [size, t] = ipcRenderer.sendSync('recolor:ir-get', key) || []; return typeof t === 'string' ? { size, nodes: JSON.parse(t) } : null; } catch { return null; } },
    irPut: (key, nodes, size) => { try { ipcRenderer.send('recolor:ir-put', key, JSON.stringify(nodes), size); } catch { /* too big to send */ } },
    // a picture that may be an icon: it in text's colors (a data: address), or null; and those known already, at once
    // (undefined: not known yet)
    icon: (url) => ipcRenderer.invoke('recolor:icon', url).catch(() => null),
    iconsNow: (urls) => { try { return ipcRenderer.sendSync('recolor:icons-now', urls); } catch { return null; } },
    pageWorld: (func) => contextBridge.executeInMainWorld({ func }),
  }));
  // Pages drawn on a canvas and icons drawn as masks, made to show on a dark page (makeInk): in Catppuccin's
  // colors while the page is in them, in Chromium's dark mode's while that's on — and darkening this page: not
  // while it says it has a dark theme and is told dark, which Chromium leaves alone (it turned Classroom's white
  // pictures black on its white page).
  let ink = null;
  let recolorCfg = null, chromiumDark = false, darkChosen = false;
  const dark = makeDarkWatch(window, own, { light: () => { try { ipcRenderer.send('tab:dark-light', location.href); } catch { /* gone */ } }, changed: () => inkNow(), top: isTop });
  // (only when that changes: makeInk starts over each time it's told, and a page told twice as it started looked
  // at its pictures twice as often, using up its looks)
  let inkKey = '';
  const inkNow = () => {
    const m = recolorCfg && recolorCfg.palette ? { palette: recolorCfg.palette } : chromiumDark && !dark.leftAlone() ? { chromium: true } : null;
    const key = !m ? '' : m.chromium ? 'chromium' : 'palette ' + (recolorCfg.key || JSON.stringify(recolorCfg.palette));
    if (key === inkKey) return;
    inkKey = key;
    if (!ink && !m) return;
    if (!ink) ink = makeInk(coreOnce(), window, own, isTop ? (rects) => ipcRenderer.invoke('recolor:look', rects).catch(() => null) : null, (func, args) => contextBridge.executeInMainWorld({ func, args }), (url) => ipcRenderer.invoke('recolor:dark-icon', url).catch(() => null));
    ink.set(m);
  };
  const set = (cfg) => {
    recolorCfg = cfg && cfg.palette ? cfg : null;
    if (engine || recolorCfg) get().setConfig(cfg);
    inkNow();
  };
  // (on: true, false, or 'chosen': Bifrost's dark mode chosen for the site, main/web-theme.js)
  const setDark = (on) => { chromiumDark = !!on; darkChosen = on === 'chosen'; dark.set(chromiumDark && !recolorCfg, darkChosen); inkNow(); };
  // What's copied (Ctrl+C, Cut) is in the page's own colors: Chromium writes the colors the selection is shown in
  // into what's copied, and Catppuccin's light text (Catppuccin for every site's, or one of your styles'), pasted
  // into Google Sheets, became the cells' own color: white on Sheets' white, and dark on dark once dark mode turned
  // Sheets' canvas around. Bifrost's stylesheets are out of the way while it's written (right after the event),
  // and back before the next frame is drawn. (A page that writes what's copied itself, as Docs and Sheets do,
  // writes its own colors anyway.)
  let aside = null;
  const mine = (x) => x === globalThis.__bifrostSiteSheet || !!(engine && engine.ours(x));
  const back = () => {
    if (!aside) return;
    const was = aside;
    aside = null;
    try { document.adoptedStyleSheets = [...[...document.adoptedStyleSheets].filter((x) => !mine(x)), ...was.filter(mine)]; } catch { /* gone */ }
    if (engine) engine.arrange();
  };
  const copying = () => {
    if (aside) return;
    let cur;
    try { cur = [...document.adoptedStyleSheets]; } catch { return; }
    if (!cur.some(mine)) return;
    try { document.adoptedStyleSheets = cur.filter((x) => !mine(x)); } catch { return; }
    aside = cur;
    requestAnimationFrame(back);
    setTimeout(back, 100);
  };
  window.addEventListener('copy', copying, true);
  window.addEventListener('cut', copying, true);
  try { Object.defineProperty(globalThis, '__bifrostRecolor', { get: () => (engine ? engine.stats : null), configurable: true }); } catch { /* there */ }
  try { Object.defineProperty(globalThis, '__bifrostInk', { get: () => (ink ? ink.stats : null), configurable: true }); } catch { /* there */ }
  try { Object.defineProperty(globalThis, '__bifrostDark', { get: () => dark.stats, configurable: true }); } catch { /* there */ }
  // (tab.js calls this after it puts your styles for the site in: they go last)
  globalThis.__bifrostArrange = () => { if (engine) engine.arrange(); };
  ipcRenderer.on('tab-recolor', (_e, cfg) => { set(cfg); dark.set(chromiumDark && !recolorCfg, darkChosen); });
  ipcRenderer.on('tab-dark-mode', (_e, on) => setDark(on));
  ipcRenderer.on('tab-dark-recheck', () => dark.again());
  // Whether Catppuccin's style for this page takes (only where the main process says to look: makeStyleWatch).
  const watchStyle = (check) => {
    if (!check || !Array.isArray(check.colors)) return;
    const sw = makeStyleWatch(window, check, () => { try { ipcRenderer.send('tab:style-missed'); } catch { /* gone */ } });
    try { Object.defineProperty(globalThis, '__bifrostStyleCheck', { get: () => sw.stats, configurable: true }); } catch { /* there */ }
  };
  if (isTop) {
    const st = topStart();
    if (st && st.recolor) set(st.recolor);
    setDark(st ? st.darkMode : false);
    if (st) watchStyle(st.styleCheck);
  } else {
    frameStart().then((r) => {
      if (r && r.recolor && !(engine && engine.on())) set(r.recolor);
      setDark(r ? r.darkMode : false);
      if (r) watchStyle(r.styleCheck);
    });
  }
}

// (Below this point, functions only: the engine starts above, as this file is read, before a const here would be.)
// White, as an SVG two-tone with it gives it (data-bifrost-duo: it goes to base).
function duoWhite() { return '[fill="#fff" i],[fill="#ffffff" i],[fill="white" i],[fill="#fafafa" i],[fill="#fefefe" i]'; }
// The node a node is drawn in: the slot it's shown in, for a web component's light DOM; its parent; a shadow
// root's host.
function flatUp(n) { return n.assignedSlot || n.parentElement || (n.parentNode && n.parentNode.host) || null; }
// a is p or has it in it, drawn so (in a web component's shadow root, or shown in one's slot).
function holdsFlat(a, p) { for (let q = p, k = 0; q && k < 400; q = flatUp(q), k++) if (q === a) return true; return false; }
// The first element up from a node, in the tree it's drawn in, with a background of its own (mostly opaque, or a
// picture or a gradient): what the node is drawn on. null: none (the page's own).
function backdropEl(win, core, node) {
  for (let e = flatUp(node), k = 0; e && k < 80; e = flatUp(e), k++) {
    const st = win.getComputedStyle(e);
    if (st.backgroundImage && st.backgroundImage !== 'none') return e;
    const c = core.parse(st.backgroundColor);
    if (c && c[3] >= 0.6) return e;
  }
  return null;
}
// Whether a picture is what shows under text at a point of the page (x, y: the middle of its first line): the
// text on top there — under nothing that draws there (a link laid over a whole tile, as Apple's are) — and the
// picture under it before anything with a background of its own. A web component's shadow root that has the
// picture in it is looked into (what's at the point, from outside, shows its host for what's in it: Microsoft's
// welcome, its photo in one).
function pictureAt(win, core, el, x, y, pic) {
  const gcs = (e) => win.getComputedStyle(e);
  const SOLID = /^(img|video|canvas|svg|iframe|embed|object|input|textarea|select|button|picture)$/;
  const seeThrough = (e) => {
    if (e === el || holdsFlat(e, el) || holdsFlat(el, e) || SOLID.test(e.localName)) return false;
    const st = gcs(e);
    const c = core.parse(st.backgroundColor);
    return !(c && c[3] >= 0.05) && st.backgroundImage === 'none';
  };
  const root = el.getRootNode();
  let stack;
  try { stack = (root && root.elementsFromPoint ? root : win.document).elementsFromPoint(x, y); } catch { return false; }
  let i = 0;
  while (i < stack.length && i < 8 && seeThrough(stack[i])) i++;
  const top = stack[i];
  // (the text itself there, or what's in it; what it's in only when nothing was looked past. Text the pointer
  // goes through — pointer-events: none, Apple's tiles' words, so their links get the clicks — isn't among what's
  // at the point at all: then what's under it is looked at as it is)
  const ghost = gcs(el).pointerEvents === 'none' && !stack.includes(el);
  if (ghost) i = 0;
  else if (!top || !(top === el || holdsFlat(el, top) || (!i && holdsFlat(top, el)))) return false;
  const opened = new Set();
  for (let j = i, depth = 0; j < stack.length; j++) {
    const e = stack[j];
    if (e === pic) return true;
    if (e === el || holdsFlat(el, e) || opened.has(e)) continue;
    if (e.shadowRoot && depth < 4 && holdsFlat(e, pic)) {
      let inner;
      try { inner = e.shadowRoot.elementsFromPoint(x, y); } catch { return false; }
      opened.add(e);
      stack = inner;
      j = -1;
      depth++;
      continue;
    }
    const st = gcs(e);
    const c = core.parse(st.backgroundColor);
    if ((c && c[3] >= 0.5) || (st.backgroundImage !== 'none' && !holdsFlat(e, pic))) return false;
  }
  return false;
}

// What's behind 30 points across a page (6 across, 5 down): for each, the first background under it that's mostly
// opaque, as [r, g, b, a]; 'picture' where that's a picture (an <img>, a video, a background image that isn't a
// gradient); null where there's none at all (the browser's own). null for a page too small to tell, or not there.
// gradients: a gradient of opaque colors counts as their mean (else it's looked through, to what's under it): a
// page that says it's dark and is a light gradient where its dark theme doesn't reach is light (its dark theme's
// light text on it couldn't be read).
function pageBackdrops(win, { gradients = false } = {}) {
  const document = win.document;
  const W = win.innerWidth, H = win.innerHeight;
  if (W < 200 || H < 150 || !document.body) return null;
  const deepest = (x, y) => {
    let el = document.elementFromPoint(x, y);
    for (let k = 0; el && el.shadowRoot && k < 20; k++) { const inner = el.shadowRoot.elementFromPoint(x, y); if (!inner || inner === el) break; el = inner; }
    return el;
  };
  const up = (e) => e.parentElement || (e.parentNode instanceof win.ShadowRoot ? e.parentNode.host : null);
  const cv = pageBackdrops.cv || (pageBackdrops.cv = new win.OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true }));
  const rgba = (css) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = css; cv.fillRect(0, 0, 1, 1); return cv.getImageData(0, 0, 1, 1).data; };
  const out = [];
  // (what's past the end of a short page is <html>'s: the body's background, when <html> has none of its own, is
  // drawn all over the window, as CSS has it. Google's "unusual traffic" page's points were nothing, below its few
  // lines, and too few to tell)
  let canvas;
  const canvasBg = () => {
    if (canvas !== undefined) return canvas;
    canvas = null;
    try {
      const st = win.getComputedStyle(document.body);
      const p = rgba(st.backgroundColor);
      if (st.backgroundImage !== 'none' && !/gradient\(/.test(st.backgroundImage)) canvas = 'picture';
      else if (p[3] >= 150) canvas = [p[0], p[1], p[2], p[3]];
    } catch { /* none */ }
    return canvas;
  };
  for (let i = 1; i <= 6; i++) for (let j = 1; j <= 5; j++) {
    const el = deepest(Math.round(W * i / 7), Math.round(H * j / 6));
    if (!el) continue;
    if (/^(img|video|canvas|iframe|embed|object|picture)$/i.test(el.localName)) { out.push('picture'); continue; }
    let c = null;
    for (let e = el, k = 0; e && k < 80; e = up(e), k++) {
      const st = win.getComputedStyle(e);
      if (st.backgroundImage && st.backgroundImage !== 'none' && !/gradient\(/.test(st.backgroundImage)) { c = 'picture'; break; }
      if (gradients && /gradient\(/.test(st.backgroundImage)) {
        const stops = (st.backgroundImage.match(/rgba?\([^)]*\)/g) || []).map(rgba);
        if (stops.length && stops.every((s) => s[3] >= 150)) { c = [0, 1, 2].map((k) => Math.round(stops.reduce((n, s) => n + s[k], 0) / stops.length)).concat(255); break; }
      }
      const p = rgba(st.backgroundColor);
      if (p[3] >= 150) { c = [p[0], p[1], p[2], p[3]]; break; }
    }
    if (c === null && el === document.documentElement) c = canvasBg();
    out.push(c);
  }
  return out;
}

// The text in a page's view, each piece's color over what's behind it (the first mostly opaque background up from
// it; text over a picture isn't counted): { n, low: how many read at less than 2:1 }. null for a page not there.
function unreadText(win) {
  const document = win.document;
  if (!document.body) return null;
  const W = win.innerWidth, H = win.innerHeight;
  const cv = pageBackdrops.cv || (pageBackdrops.cv = new win.OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true }));
  const rgba = (css) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = css; cv.fillRect(0, 0, 1, 1); return cv.getImageData(0, 0, 1, 1).data; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const walk = document.createTreeWalker(document.body, 4);
  let n = 0, low = 0, k = 0;
  for (let t = walk.nextNode(); t && n < 60 && k < 3000; t = walk.nextNode(), k++) {
    if (!t.nodeValue.trim()) continue;
    const el = t.parentElement;
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom < 0 || r.top > H || r.right < 0 || r.left > W) continue;
    const st = win.getComputedStyle(el);
    if (st.visibility !== 'visible' || parseFloat(st.opacity) < 0.5) continue;
    const fg = rgba(st.color);
    if (fg[3] < 128) continue;
    let bg = null;
    for (let e = el, j = 0; e && j < 40; e = e.parentElement, j++) {
      const s = win.getComputedStyle(e);
      if (s.backgroundImage !== 'none' && !/gradient\(/.test(s.backgroundImage)) break;
      const p = rgba(s.backgroundColor);
      if (p[3] >= 150) { bg = p; break; }
    }
    if (!bg) continue;
    n++;
    const a = fg[3] / 255;
    const y1 = lum([0, 1, 2].map((i) => fg[i] * a + bg[i] * (1 - a))), y2 = lum(bg);
    if ((Math.max(y1, y2) + 0.05) / (Math.min(y1, y2) + 0.05) < 2) low++;
  }
  return { n, low };
}

// A picture read in the page itself, one the main process can't read (WebP: Google's image server gives Drive's
// "Google Drive" so, whatever it's asked), where its server lets pages read it (CORS, as Google's does): its
// pixels as the main process has them (BGRA, its colors times its alpha), and data(), a data: address made of
// them again once they're changed. null: it can't be read here either.
function pictureHere(win, url) {
  return new Promise((resolve) => {
    let im;
    try { im = new win.Image(); } catch { resolve(null); return; }
    const done = (v) => { im.onload = im.onerror = null; resolve(v); };
    im.crossOrigin = 'anonymous';
    im.onerror = () => done(null);
    im.onload = () => {
      try {
        const w = im.naturalWidth, h = im.naturalHeight;
        if (!w || !h || w * h > 1200000) { done(null); return; }
        const c = win.document.createElement('canvas');
        c.width = w; c.height = h;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(im, 0, 0);
        const d = g.getImageData(0, 0, w, h);
        const px = d.data;
        for (let i = 0; i < px.length; i += 4) { const a = px[i + 3], r = px[i]; px[i] = px[i + 2] * a / 255; px[i + 1] = px[i + 1] * a / 255; px[i + 2] = r * a / 255; }
        done({ w, h, px, data: () => {
          for (let i = 0; i < px.length; i += 4) { const a = px[i + 3]; if (!a) continue; const b = px[i]; px[i] = px[i + 2] * 255 / a; px[i + 1] = px[i + 1] * 255 / a; px[i + 2] = b * 255 / a; }
          g.putImageData(d, 0, 0);
          return c.toDataURL('image/png');
        } });
      } catch { done(null); }
    };
    im.src = url;
  });
}

// One of Catppuccin's styles is for this page, and Catppuccin for every site is on for its site (main/web-styles.js
// styleCheckFor: colors, Catppuccin's backgrounds): does the style take? Its backgrounds (pageBackdrops) are looked
// at a second after it's parsed, a second after that and once it's loaded; fewer than two in five of them
// Catppuccin's, or most of its text unreadable on them (a style that sets a page's backgrounds and not its text:
// Catppuccin's Google style on Google's "unusual traffic" page, its black text on Mocha's base), twice running,
// and it says so ('tab:style-missed'): Catppuccin for every site then turns the rest of
// the site (YouTube's style sets the variables YouTube used before, and YouTube stayed in its own black). A frame
// from another site looks too, once it's shown: Google's account menu, in every Google page, is one (Catppuccin's
// Google style is for it, written for the menu Google had before, and it stayed white); then that site's frames.
function makeStyleWatch(win, check, missed) {
  const stats = { looks: 0, share: null, said: false };
  const near = check.colors.map((h) => { const n = parseInt(String(h).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; });
  let misses = 0;
  const look = () => {
    if (stats.said) return;
    let pts = null;
    try { pts = pageBackdrops(win); } catch { pts = null; }
    if (!pts) return;
    const opaque = pts.filter((c) => Array.isArray(c));
    stats.looks++;
    if (opaque.length < 10) return;
    const ours = opaque.filter((c) => near.some((p) => Math.abs(p[0] - c[0]) <= 8 && Math.abs(p[1] - c[1]) <= 8 && Math.abs(p[2] - c[2]) <= 8)).length;
    stats.share = Math.round((ours / opaque.length) * 100) / 100;
    let tx = null;
    try { tx = unreadText(win); } catch { tx = null; }
    stats.text = tx;
    const unread = !!tx && tx.n >= 5 && tx.low >= tx.n * 0.6;
    if (ours / opaque.length < 0.4 || unread) { if (++misses >= 2) { stats.said = true; missed(); } } else misses = 0;
  };
  // (a second, and two later, after it's parsed; again once it's loaded; and a frame that's shown later, as a
  // menu is (it has no size until then): twice, after it's shown or changes its size, a few times at most)
  const go = () => { setTimeout(look, 1000); setTimeout(look, 2200); };
  if (win.document.readyState === 'loading') win.document.addEventListener('DOMContentLoaded', go, { once: true }); else go();
  if (win.document.readyState !== 'complete') win.addEventListener('load', () => setTimeout(look, 600), { once: true });
  let sized = 0, again = [];
  win.addEventListener('resize', () => {
    if (stats.said || sized >= 8) return;
    sized++;
    for (const t of again) clearTimeout(t);
    again = [setTimeout(look, 500), setTimeout(look, 1300)];
  });
  return { stats };
}

// Bifrost's dark mode for websites, in a page (Chromium's dark mode, main/web-theme.js), where Chromium on its own
// would leave it light:
//  · A page that says it has a dark theme of its own (color-scheme: dark, in a meta tag or on the page) is told
//    dark, and Chromium leaves it alone: its own dark theme is used. Some say so with none, or only part of one
//    (Google Classroom's pages stay white). The top page looks at itself as soon as it's drawn, and again as it
//    fills in (its backgrounds at 30 points across it, each the first one under the point that's mostly opaque; a
//    picture's don't count, none at all is the browser's own, dark when it's told dark): a quarter light or more,
//    twice running, and it says so (light: 'tab:dark-light'), and the main process tells it light instead, which
//    Chromium darkens; its site is remembered. Again after it moves to another of its own pages (again()).
//  · A page that says it's "only light" (Apple's) is one Chromium's dark mode never darkens, as in Chrome: Apple's
//    has its headings over light photos, which stay light, and they were white on them. Only where you chose
//    Bifrost's dark mode for its site does its meta tag say plain "light" (and :root's color-scheme the same),
//    as it was again when that's off.
// leftAlone(): whether Chromium leaves this page alone though its dark mode is on (told dark, says it's dark).
// set(on, chosen): dark mode on or off here; chosen: Bifrost's dark mode chosen for its site.
function makeDarkWatch(win, own, { light, changed, top }) {
  const document = win.document;
  const AT = [0, 300, 700, 1200, 2000, 3200, 5000, 7500, 11000];   // after DOMContentLoaded
  const AGAIN = [300, 800, 1600, 3000, 5000, 8000];                // after it moves to another of its pages
  const stats = { looks: 0, light: 0, said: 0, onlyLight: 0 };
  let on = false, chosen = false, timers = [], streak = 0, lastAt = 0, sent = false, mo = null, narrowed = false, sheet = null, wasLeft = null;
  const META = { attributes: true, attributeFilter: ['content'] };
  const told = () => { try { return win.matchMedia('(prefers-color-scheme: dark)').matches; } catch { return false; } };
  const metas = () => [...document.querySelectorAll('meta[name="color-scheme" i]')];
  const rootScheme = () => { try { return document.documentElement ? win.getComputedStyle(document.documentElement).colorScheme || '' : ''; } catch { return ''; } };
  const says = () => /(^|\s)dark(\s|$)/i.test(metas().map((m) => m.content || '').join(' ') + ' ' + rootScheme());
  const leftAlone = () => on && told() && says();
  const tellChanged = () => { const now = leftAlone(); if (now !== wasLeft) { wasLeft = now; try { changed(); } catch { /* fine */ } } };

  // ---- "only light"
  const unOnly = (m) => {
    if (!chosen || !/^color-scheme$/i.test(m.getAttribute('name') || '')) return;
    const c = m.getAttribute('content') || '';
    if (!/\bonly\b/i.test(c)) return;
    if (!m.hasAttribute('data-bifrost-cs')) m.setAttribute('data-bifrost-cs', c);
    m.setAttribute('content', c.replace(/\bonly\b/gi, ' ').replace(/\s+/g, ' ').trim() || 'light');
    stats.onlyLight++;
  };
  const reOnly = () => {
    for (const m of document.querySelectorAll('meta[data-bifrost-cs]')) { m.setAttribute('content', m.getAttribute('data-bifrost-cs')); m.removeAttribute('data-bifrost-cs'); }
    if (sheet) { try { document.adoptedStyleSheets = document.adoptedStyleSheets.filter((x) => x !== sheet); } catch { /* gone */ } }
  };
  const rootOnly = () => {
    if (!chosen) return;
    const cs = rootScheme();
    if (!/\bonly\b/i.test(cs) || !/light/i.test(cs)) return;
    if (!sheet) { sheet = new win.CSSStyleSheet(); own.add(sheet); }
    try { sheet.replaceSync(`:root{color-scheme:${cs.replace(/\bonly\b/gi, ' ').replace(/\s+/g, ' ').trim() || 'light'} !important}`); } catch { return; }
    try { if (!document.adoptedStyleSheets.includes(sheet)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; } catch { /* no document yet */ }
    stats.onlyLight++;
  };
  // (the parser adds the page's meta tags after this has started, and a script may write one later)
  const watchMetas = () => {
    if (mo) return;
    mo = new win.MutationObserver((records) => {
      if (!on) return;
      let any = false;
      for (const r of records) {
        if (r.type === 'attributes') { if (r.target.localName === 'meta') { unOnly(r.target); any = true; } continue; }
        for (const n of r.addedNodes) if (n.localName === 'meta' && /^color-scheme$/i.test(n.getAttribute('name') || '')) { unOnly(n); any = true; if (narrowed) mo.observe(n, META); }
      }
      if (any) tellChanged();
    });
    // (the document itself while it loads: its <html> may not be there yet; then only its head and its metas, as
    // watching every change to a page that changes all the time costs it time)
    mo.observe(document, { childList: true, subtree: true, ...META });
    const narrow = () => setTimeout(() => {
      mo.disconnect();
      narrowed = true;
      if (document.head) mo.observe(document.head, { childList: true });
      for (const m of metas()) mo.observe(m, META);
    }, 3000);
    if (document.readyState === 'complete') narrow(); else win.addEventListener('load', narrow, { once: true });
  };

  // ---- a page that says it's dark: is it?
  function sample() {
    const pts = pageBackdrops(win, { gradients: true });
    if (!pts) return null;
    let lights = 0, n = 0;
    for (const c of pts) {
      if (c === 'picture') continue;
      n++;
      if (c && 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] > 170) lights++;
    }
    return { light: lights, n };
  }
  function look() {
    tellChanged();
    if (!top || sent || !leftAlone()) { streak = 0; return; }
    stats.looks++;
    let r = null;
    try { r = sample(); } catch { r = null; }
    // (not laid out yet, or too small to tell)
    if (!r || r.n < 10) return;
    const now = Date.now();
    if (r.light >= Math.max(3, r.n * 0.25)) {
      stats.light++;
      // (twice running, apart: a page whose dark theme is still on its way isn't one without)
      if (streak && now - lastAt >= 250) { sent = true; stats.said++; light(); return; }
      if (!streak) { streak = 1; lastAt = now; }
    } else streak = 0;
  }
  // (looks to come; a page that moves to another of its addresses every moment as it loads, as Classroom does, gets
  // more of them, at most once a second, and keeps what it has already seen: starting over each time, it was told
  // light only once it stopped moving)
  let armedAt = 0;
  const arm = (times) => {
    for (const t of timers) clearTimeout(t);
    armedAt = Date.now();
    timers = times.map((ms) => setTimeout(look, ms));
  };
  const start = () => {
    if (!on) return;
    for (const m of metas()) unOnly(m);
    rootOnly();
    tellChanged();
    streak = 0;
    arm(AT);
  };
  try {
    const mq = win.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', () => { tellChanged(); if (on && told()) { sent = false; streak = 0; arm(AGAIN); } });
  } catch { /* no media */ }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  win.addEventListener('load', () => { if (on) { rootOnly(); look(); } }, { once: true });
  return {
    stats,
    leftAlone,
    set(v, ch) {
      v = !!v;
      ch = v && !!ch;
      if (v === on && ch === chosen) return;
      const wasOn = on;
      on = v;
      if (ch !== chosen) { chosen = ch; if (!chosen) reOnly(); }
      if (on) {
        watchMetas();
        for (const m of metas()) unOnly(m);
        if (!wasOn && document.readyState !== 'loading') start(); else rootOnly();
      } else { for (const t of timers) clearTimeout(t); reOnly(); }
      tellChanged();
    },
    again() { if (!on) return; sent = false; if (Date.now() - armedAt >= 1000) arm(AGAIN); },
  };
}

// In the page's own world (makeInk's mainWorld), while Bifrost turns its canvases around: m, the colors the
// canvas's filter takes white and black to ([base, text], 0-255), or null (off: drawn as the page says). Text in
// a light color (Sheets' cells in a light lavender) over a light backdrop (the last opaque rectangle filled under
// it on that canvas, or none: the canvas's white) is drawn in the color the filter takes to its own (the filter
// run backwards), so it comes out as it is, light, on the dark; light text over a dark fill is left as it is (it
// comes out dark on the light). Self-contained: it's sent to the page as its source.
function CANVAS_TEXT(m) {
  const P = window.CanvasRenderingContext2D && window.CanvasRenderingContext2D.prototype;
  if (!P) return;
  const KEY = '__bifrostText';
  let st = P.fillText[KEY];
  if (!st) {
    if (!m) return;
    st = { m: null };
    const fills = new WeakMap();   // context -> rectangles lately filled on it: [left, top, right, bottom, lightness]
    const Y = [0.2126, 0.7152, 0.0722];
    const lum = (c) => (Y[0] * c[0] + Y[1] * c[1] + Y[2] * c[2]) / 255;
    const parse = (v) => {
      if (typeof v !== 'string') return null;
      let x = /^#([0-9a-f]{6})$/i.exec(v);
      if (x) { const n = parseInt(x[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255]; }
      x = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)$/i.exec(v);
      return x ? [+x[1], +x[2], +x[3], x[4] === undefined ? 255 : Math.round(+x[4] * 255)] : null;
    };
    const at = (ctx, x, y) => { const t = ctx.getTransform(); return [t.a * x + t.c * y + t.e, t.b * x + t.d * y + t.f]; };
    const box = (ctx, x, y, w, h) => { const [x0, y0] = at(ctx, x, y), [x1, y1] = at(ctx, x + w, y + h); return [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)]; };
    // the color the filter takes to c: out = in + (b - t - 1)·lum(in) + t, run backwards
    const back = (c) => {
      const [b, t] = st.m;
      const o = [c[0] / 255, c[1] / 255, c[2] / 255], B = b.map((v) => v / 255), T = t.map((v) => v / 255);
      const Lb = Y[0] * B[0] + Y[1] * B[1] + Y[2] * B[2], Lt = Y[0] * T[0] + Y[1] * T[1] + Y[2] * T[2];
      const Lo = Y[0] * o[0] + Y[1] * o[1] + Y[2] * o[2];
      const L = (Lo - Lt) / (Lb - Lt);
      const v = o.map((oc, i) => Math.max(0, Math.min(255, Math.round((oc - T[i] + (1 + T[i] - B[i]) * L) * 255))));
      return 'rgb(' + v.join(',') + ')';
    };
    // (a canvas not turned yet that's drawn on says so, at most twice a second: makeInk looks at it just before
    // the next frames are drawn, so it's turned in the frame it's drawn in; Sheets' grid was shown white for half
    // a second and more as it loaded, till a look a second and a half later)
    const drawn = (ctx) => {
      const cv = ctx.canvas;
      if (!cv || !cv.setAttribute) return;
      const now = performance.now();
      if (cv.__bifrostDrawn && now - cv.__bifrostDrawn < 500) return;
      cv.__bifrostDrawn = now;
      if (cv.hasAttribute('data-bifrost-ink')) return;
      try { cv.setAttribute('data-bifrost-drawn', String(Math.round(now))); } catch { /* fine */ }
    };
    const fillRect = P.fillRect, clearRect = P.clearRect, fillText = P.fillText;
    P.fillRect = function (x, y, w, h) {
      if (st.m) {
        drawn(this);
        const c = parse(this.fillStyle);
        if (c && c[3] >= 250) {
          let list = fills.get(this);
          if (!list) fills.set(this, (list = []));
          list.push([...box(this, x, y, w, h), lum(c)]);
          if (list.length > 1000) list.splice(0, 300);
        }
      }
      return fillRect.call(this, x, y, w, h);
    };
    P.clearRect = function (x, y, w, h) {
      if (st.m) {
        const list = fills.get(this);
        if (list && list.length) { const r = box(this, x, y, w, h); fills.set(this, list.filter((f) => !(f[0] >= r[0] && f[1] >= r[1] && f[2] <= r[2] && f[3] <= r[3]))); }
      }
      return clearRect.call(this, x, y, w, h);
    };
    P.fillText = function (text, x, y, maxWidth) {
      const draw = () => (maxWidth === undefined ? fillText.call(this, text, x, y) : fillText.call(this, text, x, y, maxWidth));
      if (!st.m) return draw();
      drawn(this);
      const c = parse(this.fillStyle);
      if (!c || c[3] < 128 || lum(c) < 0.6) return draw();
      const [px, py] = at(this, x, y);
      let under = 1;
      const list = fills.get(this);
      if (list) for (let i = list.length - 1; i >= 0; i--) { const f = list[i]; if (px >= f[0] - 1 && px <= f[2] + 1 && py >= f[1] - 1 && py <= f[3] + 1) { under = f[4]; break; } }
      if (under < 0.6) return draw();
      const was = this.fillStyle;
      this.fillStyle = back(c);
      try { return draw(); } finally { this.fillStyle = was; }
    };
    Object.defineProperty(P.fillText, KEY, { value: st });
  }
  st.m = m;
}


// What a dark page doesn't show by itself: a page drawn on a canvas (Google Docs draws its pages so: black
// letters, on white or on nothing, which no stylesheet reaches and Chromium's dark mode leaves as they are) and
// icons drawn as a mask over a dark background-color (Google's: Chromium's dark mode keeps a dark background dark,
// and one in a rule Bifrost couldn't tell was a mask's is turned as a background). A canvas that's mostly white
// paper, or black ink on nothing, has its lightness turned around (core.inkFilter: white to the page's
// background, black to its text, colors kept); such an icon is drawn in text's color. Each is marked
// data-bifrost-ink (paper, ink, mask) for one stylesheet of Bifrost's. m: { palette } (Catppuccin's colors) or
// { chromium: true } (Chromium's dark mode: white goes to #121212), or null: off.
//   On Google's apps, a picture that's a preview of a document (Docs' and Drive's, Classroom's attachments: white
// paper) is turned as a canvas of paper is. It's read here when it can be (from this site, or with CORS); one
// from another site (most are) is looked at on the screen by the main process once it's all in view (look:
// recolor:look, the top frame's only), which says only whether it's paper.
//   In Chromium's dark mode, an inline SVG drawn only in light grays (white) on a light part of the page — a
// piece of the page drawn in its white, Classroom's rounded corner — is darkened (data-bifrost-ink="svg"):
// Chromium's dark mode turns a dark icon in an SVG light (it looks at it as at a picture) but leaves a light one
// as it is.
//   Text a page draws on a canvas in a light color over a light one (Sheets' cells in a light lavender on its
// white or pale fills) came out dark on dark once the canvas was turned around. While canvases are turned here (on
// Google's apps for documents from the start, elsewhere once one is), such text is drawn in the color that comes
// out as its own once turned around (CANVAS_TEXT, in the page's own world: mainWorld): light on the dark.
//   In Chromium's dark mode, icons drawn from a sheet of icons in SVG (a sprite: Docs' and Sheets' toolbars are
// Google's, a thousand glyphs in one dark gray): Chromium's dark mode turns an SVG it draws whole, and leaves one it
// draws a part of as it is (or draws whole, big, as Docs does), its dark gray glyphs on the toolbar it darkened.
// The main process makes the sheet's dark grays light (sprite: core.svgSheetDark, as a data: address, or null),
// and what draws it, the element or its ::before or ::after, is given that (data-bifrost-ink="sprite-1",
// "sprite-1-c", "sprite-1-before"…). And a text caret the
// page draws (Docs': a border, black; core.caretClass) is turned around after Chromium has drawn it: Chromium's
// dark mode draws a black line dark gray, and Docs' caret didn't show on its page.
function makeInk(core, win, own, look, mainWorld, sprite) {
  const document = win.document;
  const getComputedStyle = (el) => win.getComputedStyle(el);
  const ATTR = 'data-bifrost-ink';
  const BLEND = 'data-bifrost-blend';
  let batch = null;   // (setMark: the marks a look makes, element -> its mark, set once it's done)
  // (an icon's element: nothing in it but, as Google writes theirs, a space: &nbsp;)
  const MASKS = 'div,span,i,a,b,em,button,li,label';
  const blank = (el) => el.childElementCount === 0 && !el.textContent.trim();
  // (Google's apps for documents — Docs, Sheets, Slides, Drive, Classroom — where pictures this big are previews;
  // google.test: the tests' stand-in for them, a name no site on the web can have)
  const google = /^(docs|drive|classroom)\.google\.com$|\.google\.test$/i.test(win.location.hostname);
  const stats = { canvases: 0, papers: 0, fresh: 0, drawn: 0, masks: 0, svgs: 0, pictures: 0, looked: 0, sprites: 0, carets: 0, kept: 0, blends: 0, ms: 0 };
  let mode = null, sheet = null, mo = null, io = null, timer = 0, pending = [];
  const looked = new WeakMap();   // canvas -> how many times looked at (it may draw later)
  const watched = new WeakMap();  // element -> what it's watched for ('mask': laid out; 'pic': all in view)
  const svgSeen = new WeakSet();
  const picSeen = new WeakMap();  // picture -> how many times looked at on the screen
  const shown = new WeakMap();    // picture -> the part of it that shows, from its corner
  const rgb = (hex) => { const n = parseInt(String(hex).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  function css() {
    if (mode.chromium) {
      // (a part of the page that says it's only light, as CNN's sections do — color-scheme: light only — is one
      // Chromium's dark mode leaves as it is, light, in a page it darkens all around it: there its dark text
      // stood on the page's background darkened, and its light boxes stayed. What's in the page has the page's
      // color-scheme, whichever that is: a page that says it's only light all of it, as Apple's, is left light
      // all of it. What Bifrost keeps light (keep) more specific.)
      return `:where(:not(:root)){color-scheme:inherit!important}` +
        `canvas[${ATTR}],[${ATTR}="paper"]{filter:${core.inkFilter([18, 18, 18], [227, 227, 227])}!important}` +
        // (an SVG in light grays: a CSS filter of its own, as an SVG element doesn't draw at all with a filter
        // from a data: URL; white to about Chromium's dark gray for a page's white)
        `svg[${ATTR}="svg"]{filter:invert(.89)!important}` +
        `[${ATTR}="mask"]{filter:invert(1) hue-rotate(180deg)!important}` +
        // (a caret: what Chromium drew it as, dark gray for black, turned around, a little lighter)
        `[${ATTR}="caret"]{filter:invert(1) hue-rotate(180deg) brightness(1.25)!important}` +
        `[${ATTR}="keep"]{color-scheme:only light!important}` +
        `svg[${ATTR}="svgturn"]{filter:invert(1) hue-rotate(180deg)!important}` +
        `[${BLEND}]{mix-blend-mode:normal!important}` +
        [...sprites.values()].filter((e) => e.data).map((e) => spriteRule(e).join('')).join('');
    }
    const p = mode.palette;
    return `canvas[${ATTR}],[${ATTR}="paper"]{filter:${core.inkFilter(rgb(p.base), rgb(p.text))}!important}` +
      `[${ATTR}="mask"]{background-color:${p.subtext1}!important}` +
      `[${BLEND}]{mix-blend-mode:normal!important}`;
  }
  // (in Chromium's dark mode: unless it leaves this page alone, as one that says it's only light)
  const dark = () => !!mode && (mode.chromium ? !untouched() : core.lum(rgb(mode.palette.base)) < core.lum(rgb(mode.palette.text)));
  // Light text on a light part of a canvas, drawn so it comes out light once turned around (CANVAS_TEXT): with the
  // colors the canvas's filter (css()) takes white and black to, while it's on.
  let textKey = '', textAny = false;
  function canvasText() {
    if (!mainWorld) return;
    const m = mode && dark() && (google || textAny) ? (mode.chromium ? [[18, 18, 18], [227, 227, 227]] : [rgb(mode.palette.base), rgb(mode.palette.text)]) : null;
    const key = m ? JSON.stringify(m) : '';
    if (key === textKey) return;
    textKey = key;
    try { mainWorld(CANVAS_TEXT, [m]); } catch { /* fine */ }
  }
  const turnedOne = () => { if (!textAny) { textAny = true; canvasText(); } };
  // A canvas, looked at small: 'paper' (mostly opaque white or pale fills, little strong color), 'ink' (mostly
  // nothing, what's drawn dark gray), '' (anything else: a photo, a chart in colors, a game), or null: nothing
  // drawn yet (or only part of it), or it can't be read (a picture from another site drawn on it).
  // (a new one each time: one used again kept what was drawn on it last when the next canvas drew nothing on it,
  // a canvas with nothing drawn on it yet read as the one before it)
  const probeOf = () => (typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(40, 40).getContext('2d', { willReadFrequently: true }) : null);
  function kind(cv) {
    const probe = cv.width && cv.height ? probeOf() : null;
    if (!probe) return null;
    const r = cv.getBoundingClientRect();
    if (r.width < 200 || r.height < 100) return '';
    let d;
    try { probe.drawImage(cv, 0, 0, 40, 40); d = probe.getImageData(0, 0, 40, 40).data; } catch { return null; }
    let opaque = 0, light = 0, seen = 0, inky = 0, colored = 0, strong = 0, black = 0;
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3];
      if (a < 20) continue;
      seen++;
      if (a === 255 && !d[i] && !d[i + 1] && !d[i + 2]) black++;
      const lab = core.toLab(d[i], d[i + 1], d[i + 2]);
      const C = Math.hypot(lab[1], lab[2]);
      if (C > 0.06) colored++;
      if (C > 0.1) strong++;
      // (light: white, and the pale fills a document or a spreadsheet's cells have: Sheets' light red, its blue
      // for the column you're in)
      if (a > 230) { opaque++; if (lab[0] > 0.78 && C < 0.1) light++; }
      if (lab[0] < 0.45 && C < 0.06) inky++;
    }
    const n = 1600;
    // (nothing drawn on it yet, or not all of it: nothing, or, on a canvas without see-through (alpha: false, as
    // Sheets' grid is), black where it isn't drawn yet: Sheets draws its grid a piece at a time)
    if (!seen || black > n * 0.1) return null;
    if (opaque > n * 0.85 && light > n * 0.6 && strong < seen * 0.15) return 'paper';
    if (seen < n * 0.5 && inky > seen * 0.7 && colored < seen * 0.2) return 'ink';
    return '';
  }
  function canvasOne(cv) {
    if (!mode || cv.hasAttribute(ATTR)) return;
    const k = kind(cv);
    const times = (looked.get(cv) || 0) + 1;
    looked.set(cv, times);
    // (white paper needs turning on a dark page only; black ink on nothing, too)
    if (k && dark()) { cv.setAttribute(ATTR, k); stats.papers++; turnedOne(); return; }
    // (nothing on it yet: looked at again, a few times, as a page draws its canvases a little later; Sheets' grid
    // once the spreadsheet is in, which can be a while)
    if (k === null && times < 7) setTimeout(() => canvasOne(cv), [400, 1500, 4000, 10000, 20000, 40000][times - 1]);
  }
  // A canvas the page has just put in (Sheets' grid, for each sheet you switch to): looked at as soon as it's in,
  // and just before each of the next frames is drawn, half a second at most, so it's turned in the frame it's
  // drawn in (the page draws it then), not shown in its own white first: soon's look, for the rest of what came
  // in, is a quarter of a second later, and Sheets' grid flashed white each time.
  // The same for one the page has drawn on (CANVAS_TEXT says so: data-bifrost-drawn), as one it put in earlier
  // and draws on later (Sheets' grid as the spreadsheet comes in).
  // (a canvas that's drawn on all the time and isn't paper, a game's, a chart's: a few times, no more)
  const fresh = new WeakSet();
  const checking = new WeakSet();
  const draws = new WeakMap();
  function canvasNew(cv, again = false) {
    if (!mode || cv.hasAttribute(ATTR) || checking.has(cv)) return;
    if (fresh.has(cv) && !again) return;
    if (again) { const k = (draws.get(cv) || 0) + 1; draws.set(cv, k); if (k > 8) return; }
    fresh.add(cv);
    checking.add(cv);
    let n = 0;
    const check = () => {
      if (!mode || !cv.isConnected || cv.hasAttribute(ATTR)) { checking.delete(cv); return; }
      const r = cv.getBoundingClientRect();
      const k = r.width >= 200 && r.height >= 100 ? kind(cv) : null;
      if (k && dark()) { cv.setAttribute(ATTR, k); stats.papers++; stats.fresh++; if (again) stats.drawn++; turnedOne(); checking.delete(cv); return; }
      if (k === null && ++n < 30) win.requestAnimationFrame(check); else checking.delete(cv);
    };
    check();
  }
  // Watched till it's laid out (an icon in a toolbar that isn't shown yet: Docs') or all in view (a picture
  // looked at on the screen).
  function watch(el, what) {
    if (watched.get(el) === what) return;
    if (!io) {
      io = new win.IntersectionObserver((entries) => looking(() => {
        for (const e of entries) {
          const what = watched.get(e.target);
          if (!what || !mode) continue;
          // (an icon not shown before, a menu's: as scan looks at one)
          if (what === 'icon' && e.boundingClientRect.width > 0) {
            io.unobserve(e.target); watched.delete(e.target);
            maskOne(e.target, false);
            if (mode.chromium && !marked(e.target)) { caretOne(e.target); spriteOne(e.target); }
          }
          else if (what === 'blend' && e.boundingClientRect.width > 0) {
            io.unobserve(e.target); watched.delete(e.target);
            blendOne(e.target);
          }
          else if (what === 'pic' && e.intersectionRatio >= 0.9) {
            io.unobserve(e.target); watched.delete(e.target);
            // (the part of it that shows: a preview in a card with rounded corners is cut a little)
            const b = e.boundingClientRect, v = e.intersectionRect;
            shown.set(e.target, { dx: v.left - b.left, dy: v.top - b.top, w: v.width, h: v.height });
            onScreen(e.target);
          }
        }
      }), { threshold: [0, 0.9, 1] });
    }
    watched.set(el, what);
    io.observe(el);
  }
  // An icon drawn as a mask (a small element with nothing in it, a mask-image, a background-color) that doesn't
  // show on the page as it is.
  function maskOne(el, again, had = el.getAttribute(ATTR) === 'mask') {
    if (marked(el) && !had) return;
    if (had && !again) return;
    // (not laid out yet, or not shown — a menu's — looked at once it is: its box first. What isn't shown has no
    // styles kept, and asking for them has them worked out afresh, over every stylesheet, each time: Docs' hidden
    // menus have thousands of these, and looking at them took two seconds of each of its first loads and more)
    const r = el.getBoundingClientRect();
    if (!r.width) { watch(el, 'icon'); return; }
    if (r.width > 96 || r.height > 96) return;
    const cs = getComputedStyle(el);
    const m = cs.webkitMaskImage || cs.maskImage;
    if (!m || m === 'none' || !/url\(|image-set\(/i.test(m)) return;
    const c = core.parse(cs.backgroundColor);
    if (!c || c[3] < 0.3) return;
    let hide;
    if (mode.chromium) hide = core.toLab(c[0], c[1], c[2])[0] < 0.55 && core.hueOf(c).colorful < 0.5;
    else hide = core.ratio(core.lum(c), core.lum(rgb(mode.palette.base))) < 2.6;
    if (hide) { setMark(el, 'mask'); if (!had) stats.masks++; }
  }
  // An icon drawn from a sheet of icons in SVG, in Chromium's dark mode: given the sheet with its dark grays light,
  // once the main process has made it (each sheet once a page: a variable on the root that has it, and a rule for
  // all that draw it). Drawn as a background (a sprite's way) or as what's drawn, content: url() (Docs' and Sheets'
  // way: each icon an element as big as the sheet, in a box an icon's size), by the element or its ::before or
  // ::after: data-bifrost-ink="sprite-1", "sprite-1-before", "sprite-1-c" (content)…
  const sprites = new Map();   // a picture's address -> { n, data (undefined: asked; null: not one), waiting }
  let spriteN = 0;
  const spriteRule = (e) => {
    const n = e.n, at = (k) => [`[${ATTR}="sprite-${n}${k}"]`, `[${ATTR}="sprite-${n}${k}-before"]::before`, `[${ATTR}="sprite-${n}${k}-after"]::after`].join(',');
    return [`:root{--bifrost-sprite-${n}:url("${e.data}")}`, `${at('')}{background-image:var(--bifrost-sprite-${n})!important}`, `${at('-c')}{content:var(--bifrost-sprite-${n})!important}`];
  };
  const SPRITE_URL = /^url\("((?:data:image\/svg\+xml[;,]|https?:\/\/)[^"]*)"\)$/i;
  // (an element an icon's size, or in one: Docs' is as big as the sheet, its box 20x20; or not laid out yet)
  const iconSized = (el) => (el.offsetWidth <= 64 && el.offsetHeight <= 64) || (!!el.parentElement && el.parentElement.offsetWidth <= 64 && el.parentElement.offsetHeight <= 64);
  function spriteOne(el, cs) {
    if (!sprite || marked(el)) return;
    // (not shown yet, a menu's: looked at once it is, its styles not worked out afresh till then, maskOne)
    if (!cs && !el.getClientRects().length) { watch(el, 'icon'); return; }
    let sized = null;
    for (const where of ['', 'before', 'after']) {
      if (where && !(sized == null ? (sized = iconSized(el)) : sized)) return;
      const st = where ? win.getComputedStyle(el, '::' + where) : cs || getComputedStyle(el);
      for (const prop of ['backgroundImage', 'content']) {
        const img = st[prop];
        if (!img || img === 'none' || img === 'normal' || img.indexOf('url(') < 0) continue;
        // (one picture, an SVG: by its address, or a data: one)
        const m = SPRITE_URL.exec(img);
        if (!m || (!/^data:/i.test(m[1]) && !/\.svg(?:[?#]|$)/i.test(m[1]))) return;
        if (prop === 'content' && !where && !iconSized(el)) return;
        spriteFor(m[1], el, 'sprite-%' + (prop === 'content' ? '-c' : '') + (where ? '-' + where : ''));
        return;
      }
    }
  }
  // The sheet (or picture) at url with its dark grays light, from the main process once a page (null: not one):
  // el marked to draw it (mark: its kind, % for the sheet's number) once it's there.
  function spriteFor(url, el, mark) {
    let e = sprites.get(url);
    if (!e) {
      if (sprites.size >= 40) return;
      e = { n: ++spriteN, data: undefined, waiting: [] };
      sprites.set(url, e);
      sprite(url).then((data) => (data === 'here' ? pictureHere(win, url).then((p) => (p && core.rasterDark(p.px, p.w, p.h) ? p.data() : null)) : data)).then((data) => {
        e.data = typeof data === 'string' && /^data:image\/(svg\+xml|png);base64,/.test(data) ? data : null;
        const list = e.waiting;
        e.waiting = [];
        if (!e.data || !mode || !mode.chromium) return;
        for (const r of spriteRule(e)) { try { sheet.insertRule(r, sheet.cssRules.length); } catch { /* fine */ } }
        for (const [x, k] of list) if (x.isConnected && !x.hasAttribute(ATTR)) { x.setAttribute(ATTR, k.replace('%', e.n)); adoptIn(x); stats.sprites++; }
      }, () => { e.data = null; });
    }
    if (e.data === undefined) { if (e.waiting.length < 3000) e.waiting.push([el, mark]); return; }
    if (e.data) { setMark(el, mark.replace('%', e.n)); stats.sprites++; }
  }
  // A text caret the page draws (a bar with nothing in it, core.caretClass, drawn as a border or a background):
  // turned around once Chromium has drawn it. (Chromium's dark mode draws a line of any color dim: black and white
  // both #575757, a blue a dark blue; turned around, each is light)
  function caretOne(el, cs) {
    if (marked(el)) return;
    const cls = el.getAttribute('class');
    if (!cls || !/cursor|caret/i.test(cls) || !cls.split(/\s+/).some(core.caretClass)) return;
    cs = cs || getComputedStyle(el);
    let c = null;
    for (const side of ['Left', 'Right']) if (!c && parseFloat(cs['border' + side + 'Width']) > 0 && cs['border' + side + 'Style'] !== 'none') c = core.parse(cs['border' + side + 'Color']);
    if (!c || c[3] < 0.5) c = core.parse(cs.backgroundColor);
    if (!c || c[3] < 0.5) return;
    setMark(el, 'caret');
    stats.carets++;
  }
  // What's behind an element, as the page has it: light (true), dark or a picture (false).
  function lightBehind(el) {
    for (let e = flatUp(el), k = 0; e && k < 60; e = flatUp(e), k++) {
      const f = fillAt(e, false);
      if (f === 'picture') return false;
      if (f) return core.toLab(f[0], f[1], f[2])[0] > 0.75;
    }
    return true;
  }
  // (a stroke too thin to be seen, a fraction of a pixel once the SVG is drawn small: npm's logo, its near black
  // drawn with a light stroke a page's rule gives every path, 1 of its 780 units wide in 70 px — taken for a
  // light part, the logo was left dark on the dark page)
  function hairline(sh, cs) {
    if (!cs.stroke || cs.stroke === 'none') return true;
    const w = parseFloat(cs.strokeWidth);
    if (!(w > 0)) return true;
    let m = null;
    try { m = sh.getScreenCTM(); } catch { m = null; }
    return !!m && w * Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) < 0.5;
  }
  // An icon's SVG (64 px or smaller both ways: Chromium's dark mode turns its dark grays light and leaves its light
  // ones): in light grays only, on a light part of the page, darkened as the page is (data-bifrost-ink="svg": a
  // piece of the page drawn in its white, Classroom's rounded corner) — not one in a button or a link, an icon to
  // be seen (BBC's white menu icon, on a white button the page has in its colors for a dark theme, was turned dark
  // on the dark bar); in dark grays and light ones both (Notion's logo, a black N on a white tile: Chromium turned
  // both white, a white tile), in its own colors (data-bifrost-ink="keep").
  const SHAPES = 'path,rect,circle,ellipse,polygon,polyline,line,text,use';
  const SEEN_ICON = 'button,a[href],[role="button"],[role="link"],[role="menuitem"],[role="tab"],summary';
  function svgOne(svg) {
    if (svgSeen.has(svg) || marked(svg) || svg.ownerSVGElement) return;
    const r = svg.getBoundingClientRect();
    if (!r.width || !r.height) return;
    svgSeen.add(svg);
    // (an icon's size: a bigger one's colors Chromium leaves as they are, bigSvgOne)
    if (r.width > 64 || r.height > 64) return;
    let light = 0, dark = 0;
    const shapes = svg.querySelectorAll(SHAPES);
    if (shapes.length > 60) return;
    for (const sh of shapes) {
      const cs = getComputedStyle(sh);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      for (const [paint, op] of [[cs.fill, cs.fillOpacity], [hairline(sh, cs) ? 'none' : cs.stroke, cs.strokeOpacity]]) {
        if (!paint || paint === 'none') continue;
        if (/url\(/i.test(paint)) return;
        const c = core.parse(paint);
        if (!c) return;
        if (c[3] * (parseFloat(op) || 0) < 0.05) continue;
        // (a color, or a middle gray: the SVG is left to Chromium)
        const lab = core.toLab(c[0], c[1], c[2]);
        if (Math.hypot(lab[1], lab[2]) > 0.06) return;
        if (lab[0] >= 0.8) light++;
        else if (lab[0] < 0.5) dark++;
        else return;
      }
    }
    if (light && dark) { setMark(svg, 'keep'); stats.svgs++; return; }
    if (!light || svg.closest(SEEN_ICON) || (hostOfNode(svg) && hostOfNode(svg).closest(SEEN_ICON))) return;
    // (what it's in light, and what's drawn under it there too, as the page has it: a bar's background is often an
    // element of its own laid under its icons, or its ::before)
    if (!lightBehind(svg)) return;
    const b = backdropAt(svg, r);
    if (b !== undefined && (b === 'picture' || (b && core.toLab(b[0], b[1], b[2])[0] <= 0.75))) return;
    setMark(svg, 'svg');
    stats.svgs++;
  }
  const hostOfNode = (n) => { const r = n.getRootNode && n.getRootNode(); return r && r.host ? r.host : null; };
  // Text Chromium's dark mode makes unreadable. It darkens a page's light backgrounds and leaves the rest as they
  // are (one in a middle or a bright color, as Hacker News' orange bar and Purdue's gold buttons are; a photo),
  // and turns the page's dark text light: light on those (white on Purdue's gold, 1.9:1; only in a box with
  // rounded corners does Chromium keep it dark). Such text keeps the page's own colors (data-bifrost-ink="keep":
  // color-scheme: only light, which Chromium's dark mode leaves alone): on a background it leaves, where the
  // page's colors read better than its own; over a big picture, its own or one laid under it in what has its
  // background (Microsoft's welcome, over its light photo). (The rest of the page stays as Chromium has it.)
  // (Chromium's numbers, measured: a background brighter than 205 is darkened, text darker than 150 turned light,
  // both as (299 r + 587 g + 114 b) / 1000; the light it's turned to is about 100 − 0.8 L* of the dark.)
  // (a whole number, as Chromium's: Amazon's yellow, 205.3, it leaves)
  const bright = (c) => Math.floor((299 * Math.round(c[0]) + 587 * Math.round(c[1]) + 114 * Math.round(c[2])) / 1000);
  const yOfL = (L) => (L > 8 ? ((L + 16) / 116) ** 3 : L / 903.3);
  const lOfY = (Y) => (Y > 0.008856 ? 116 * Math.cbrt(Y) - 16 : 903.3 * Y);
  const turnedY = (c) => yOfL(100 - 0.8 * lOfY(core.lum(c)));
  let keepDone = new WeakSet();     // a text's element, told for good
  const keepRoots = new Set();      // shadow roots given the stylesheet, for what's marked in them
  let keepPending = false, keepTimer = 0, keepScrolls = 0, keepInputs = 0;
  // A page Chromium's dark mode leaves alone: one that says it's only light (Apple's), unless that's been taken
  // off (makeDarkWatch, where you chose dark mode for its site).
  const untouched = () => {
    try {
      const root = getComputedStyle(document.documentElement).colorScheme || '';
      const s = root && root !== 'normal' ? root : [...document.querySelectorAll('meta[name="color-scheme" i]')].map((m) => m.content || '').join(' ');
      return /\bonly\b/i.test(s) && /\blight\b/i.test(s) && !/\bdark\b/i.test(s);
    } catch { return false; }
  };
  // The color of a background (a gradient's: its colors' mean, when they're all mostly opaque), 'picture', or null.
  // (its layers from the top: the first gradient all of whose colors are mostly opaque is what shows, over the
  // rest — a bubble's white over the rainbow its border is drawn with, Drive's chat: the mean of all of their
  // colors was a middle one, which Chromium leaves, and its words were kept dark on the white it darkened)
  function fillOf(cs, e, big) {
    const bi = cs.backgroundImage;
    if (bi && bi !== 'none') {
      for (const layer of core.topParts(bi, true)) {
        if (/url\(/i.test(layer)) {
          if (!big) return 'picture';
          const r = e.getBoundingClientRect();
          if (r.width >= 200 && r.height >= 100) return 'picture';
          break;
        }
        const stops = (layer.match(/rgba?\([^)]*\)/g) || []).map((x) => core.parse(x)).filter(Boolean);
        if (stops.length && stops.every((x) => x[3] >= 0.6)) return [0, 1, 2].map((i) => stops.reduce((n, x) => n + x[i], 0) / stops.length);
      }
    }
    const c = core.parse(cs.backgroundColor);
    return c && c[3] >= 0.6 ? [c[0], c[1], c[2]] : null;
  }
  // An element's background, or one its ::before or ::after draws over all of it, laid under its content (a bar's
  // dark is often a ::before's: BBC's header).
  function fillAt(e, big) {
    const f = fillOf(getComputedStyle(e), e, big);
    if (f) return f;
    for (const which of ['::before', '::after']) {
      let st;
      try { st = win.getComputedStyle(e, which); } catch { continue; }
      if (!st || st.content === 'none' || st.content === 'normal' || !/^(absolute|fixed)$/.test(st.position)) continue;
      const w = parseFloat(st.width), h = parseFloat(st.height);
      if (!(w >= e.offsetWidth * 0.9 && h >= e.offsetHeight * 0.9)) continue;
      const p = fillOf(st, e, big);
      if (p) return p;
    }
    return null;
  }
  // What's behind a node, as the page has it, up the tree it's drawn in (a web component's text in the slot it's
  // shown in): [what, element]: the first mostly opaque background's color, or 'picture' (a background picture as
  // big as a photo), and the element that has it; [null, null]: none, the page's own.
  const NONE = [null, null];
  function backOf(node, memo) {
    const path = [];
    let out = NONE;
    for (let e = flatUp(node), k = 0; e && k < 80; e = flatUp(e), k++) {
      if (memo.has(e)) { out = memo.get(e); break; }
      path.push(e);
      const f = fillAt(e, true);
      if (f) { out = [f, e]; break; }
    }
    for (const e of path) memo.set(e, out);
    return out;
  }
  // What's drawn behind an element at its middle, as the page has it: whatever draws there under it, not only
  // what it's in (a bar's background is often an element of its own laid under its logo): a color, 'picture', null
  // (nothing: the page's own), or undefined (out of view: can't be told yet).
  function backdropAt(el, r) {
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x >= win.innerWidth || y >= win.innerHeight) return undefined;
    const root = el.getRootNode();
    let stack;
    try { stack = (root && root.elementsFromPoint ? root : document).elementsFromPoint(x, y); } catch { return undefined; }
    for (const e of stack) {
      if (e === el || el.contains(e)) continue;
      // (a <picture> around the picture itself is the same picture, not one under it: Drive's "Google Drive" is in
      // one, and was taken for a logo over a photo)
      if (e.localName === 'picture' && e.contains(el)) continue;
      if (/^(img|video|canvas|picture|iframe)$/.test(e.localName)) return 'picture';
      const f = fillAt(e, false);
      if (f) return f;
    }
    return null;
  }
  function keepMark(el) {
    setMark(el, 'keep');
    stats.kept++;
  }
  // A picture multiplied with what's behind it (mix-blend-mode: multiply, as Amazon's products are, their white
  // taken out over the light gray of their tiles; darken, color-burn): on the dark the tile is now, all of it went
  // dark, a black product lost in it. Drawn as it is instead (data-bifrost-blend), its white with it, as any other
  // photo of a product. Not one over a picture (the page's art), nor, in Chromium's dark mode, on a color it leaves.
  let blendSeen = new WeakSet();
  function blendOne(el) {
    if (blendSeen.has(el) || el.hasAttribute(BLEND)) return;
    // (not laid out, or not shown — a carousel's other pictures: once it is, its box first, as maskOne's)
    if (!el.getClientRects().length) { watch(el, 'blend'); return; }
    blendSeen.add(el);
    if (!/^(multiply|darken|color-burn)$/.test(getComputedStyle(el).mixBlendMode)) return;
    const [back] = backOf(el, new Map());
    if (back === 'picture' || (mode.chromium && back && bright(back) <= 205)) return;
    el.setAttribute(BLEND, '');
    adoptIn(el);
    stats.blends++;
  }
  // A look over the page (scan's, keepAgain's) reads all it decides by first and marks after, all at once: a mark
  // changes what the page's styles say, and each read after one worked them all out again, over every stylesheet
  // (Docs' toolbar has hundreds of icons drawn as masks, each marked between two reads: two seconds and more of
  // its first ones in Catppuccin's colors, more on a bigger document). batch: element -> its mark, while one is on.
  function setMark(el, v) {
    if (batch) { batch.set(el, v); return; }
    el.setAttribute(ATTR, v);
    adoptIn(el);
  }
  const marked = (el) => el.hasAttribute(ATTR) || (!!batch && batch.has(el));
  function looking(fn) {
    if (batch) { fn(); return; }
    batch = new Map();
    try { fn(); } finally {
      const b = batch;
      batch = null;
      for (const [el, v] of b) if (el.isConnected && el.getAttribute(ATTR) !== v) el.setAttribute(ATTR, v);
      for (const el of b.keys()) if (el.isConnected) adoptIn(el);
    }
  }
  // (an element in a shadow root: the stylesheet there too)
  function adoptIn(el) {
    const r = el.getRootNode();
    if (r && r !== document && r.adoptedStyleSheets && sheet && !keepRoots.has(r)) {
      keepRoots.add(r);
      try { r.adoptedStyleSheets = [...r.adoptedStyleSheets, sheet]; } catch { /* fine */ }
    }
  }
  const NOT_TEXT = new Set(['script', 'style', 'noscript', 'template', 'textarea', 'title', 'option']);
  function keepScan(root) {
    if (!mode || !mode.chromium) return;
    const texts = [], pics = [], els = new Set();
    const roots = [root];
    if (root.shadowRoot) roots.push(root.shadowRoot);
    if (root.localName === 'img' || root.localName === 'video') pics.push(root);
    let budget = 30000;
    while (roots.length && budget > 0) {
      const walk = document.createTreeWalker(roots.pop(), 5);
      for (let n = walk.nextNode(); n && budget > 0; n = walk.nextNode()) {
        budget--;
        if (n.nodeType === 1) {
          if (n.shadowRoot) roots.push(n.shadowRoot);
          if (n.localName === 'img' || n.localName === 'video') pics.push(n);
          continue;
        }
        if (!n.nodeValue.trim()) continue;
        // (the element its text takes its color from: the slot it's shown in, for a web component's)
        const el = flatUp(n);
        if (!el || els.has(el) || keepDone.has(el) || marked(el) || NOT_TEXT.has(el.localName) || el.namespaceURI !== 'http://www.w3.org/1999/xhtml') continue;
        els.add(el);
        if (texts.length < 4000) texts.push([n, el]);
      }
    }
    if (!texts.length) return;
    // (the page's pictures, for text added later over one that was there)
    if (root !== document) for (const p of document.querySelectorAll('img,video')) { if (pics.length > 400) break; pics.push(p); }
    const big = [];
    for (const p of pics) {
      if (big.length >= 80) break;
      const r = p.getBoundingClientRect();
      if (r.width < 200 || r.height < 100) continue;
      const st = getComputedStyle(p);
      if (st.visibility !== 'visible' || parseFloat(st.opacity) < 0.5) continue;
      big.push([p, r]);
    }
    const memo = new Map();
    const W = win.innerWidth, H = win.innerHeight;
    let tests = 0;
    for (const [n, el] of texts) {
      // (not shown, a menu's: looked at again later, once it may be — its box first, maskOne: what isn't shown has
      // its styles worked out afresh each time they're asked for. One with no box of its own whose text is laid
      // out in what it's in, display: contents, is shown)
      if (!el.getClientRects().length && el.localName !== 'slot' && !(el.parentElement && el.parentElement.getClientRects().length)) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' && el.localName !== 'slot') continue;
      const fg = core.parse(cs.color);
      // (text Chromium leaves as it is: light already, or see-through)
      if (!fg || fg[3] < 0.5 || bright(fg) >= 150) { keepDone.add(el); continue; }
      const [back, at] = backOf(n, memo);
      if (back === 'picture') { keepDone.add(el); keepMark(el); continue; }
      // (on a background Chromium leaves: told by its color, shown or not)
      if (back && bright(back) <= 205) {
        keepDone.add(el);
        const yb = core.lum(back), a = fg[3];
        const now = core.ratio(turnedY(fg), yb), was = core.ratio(core.lum([0, 1, 2].map((i) => fg[i] * a + back[i] * (1 - a))), yb);
        if (now < 3 && was > now + 0.5) keepMark(el);
        continue;
      }
      // (on a light one, or the page's own: over a picture laid under it, in what has that background? Apple's
      // tiles have theirs beside their text, on the page's white)
      const near = big.filter(([p]) => !at || holdsFlat(at, p));
      if (near.length) {
        let r = null;
        try { const range = document.createRange(); range.selectNodeContents(n); r = range.getClientRects()[0] || null; } catch { r = null; }
        // (not shown yet, as a menu's: looked at again once something's clicked)
        if (!r || !r.width || !r.height) continue;
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        const hit = near.find(([p, pr]) => x >= pr.left && x <= pr.right && y >= pr.top && y <= pr.bottom && !holdsFlat(el, p) && !holdsFlat(p, el));
        if (hit) {
          // (only what's in view can be told: the rest once it's scrolled to)
          if (x < 0 || y < 0 || x >= W || y >= H || ++tests > 300) { keepPending = true; continue; }
          if (pictureAt(win, core, el, x, y, hit[0])) { keepDone.add(el); keepMark(el); continue; }
        }
      }
      keepDone.add(el);
    }
  }
  // Looked at again: after the page is scrolled (what's come into view over a picture), and after something's
  // clicked or typed (a menu that opens: its text shown now), a moment after.
  const keepAgain = (pending) => {
    if (keepTimer || !mode || !mode.chromium) return;
    if (pending) { if (!keepPending || keepScrolls >= 40) return; keepScrolls++; } else if (++keepInputs > 200) return;
    keepTimer = setTimeout(() => {
      keepTimer = 0;
      keepPending = false;
      try { if (mode && mode.chromium && dark()) looking(() => { keepScan(document); bigScan(document); }); } catch { /* fine */ }
    }, pending ? 400 : 350);
  };
  const keepScrolled = () => keepAgain(true);
  const keepInput = () => keepAgain(false);

  // A big SVG (a logo: bigger than 64 px either way): Chromium's dark mode leaves its colors as they are (it turns
  // only an icon's, 64 px or smaller, as it turns text), so a logo in dark grays on what was light is lost on the
  // page it darkens (Stack Overflow's, near black on Chromium's black). Turned around (data-bifrost-ink="svgturn":
  // inverted and its hues turned back, so a color keeps its hue). Not one whose dark grays are all around light
  // ones (a badge, white letters on a black shape: they show), nor one on a background Chromium leaves, or on a
  // picture. (One in light grays on what was light, an icon's size: svgOne.)
  // An SVG picture (an <img>) as big, its dark grays on what was light: the same picture with them light, made by
  // the main process (core.svgSheetDark: Google's logos, "Workspace" in their gray) and drawn instead (sprite).
  // And a picture of words that isn't an SVG, as wide as a name (Drive's "Google Drive" by its mark, a PNG in
  // Google's gray, dim on the page Chromium darkened): the same (core.rasterDark).
  const SHAPES_ALL = 'path,rect,circle,ellipse,polygon,polyline,line,text,use,tspan';
  let bigSeen = new WeakSet();
  function bigSvgOne(svg) {
    if (bigSeen.has(svg) || marked(svg) || svg.ownerSVGElement) return;
    const r = svg.getBoundingClientRect();
    if (!r.width || !r.height) return;
    if (r.width <= 64 && r.height <= 64) { bigSeen.add(svg); return; }
    if (r.width > 640 || r.height > 320) { bigSeen.add(svg); return; }
    const back = backdropAt(svg, r);
    if (back === undefined) return;
    bigSeen.add(svg);
    if (back === 'picture') return;
    const darks = [], lights = [];
    const shapes = svg.querySelectorAll(SHAPES_ALL);
    if (!shapes.length || shapes.length > 400) return;
    for (const sh of shapes) {
      const cs = getComputedStyle(sh);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      for (const [paint, op] of [[cs.fill, cs.fillOpacity], [hairline(sh, cs) ? 'none' : cs.stroke, cs.strokeOpacity]]) {
        if (!paint || paint === 'none') continue;
        // (a gradient, a pattern: art)
        if (/url\(/i.test(paint)) return;
        const c = core.parse(paint);
        if (!c || c[3] * (parseFloat(op) || 0) < 0.05) continue;
        const x = core.hueOf(c);
        if (x.C >= 0.04) continue;
        (x.L < 0.6 ? darks : lights).push(sh);
      }
    }
    // (dark grays, with colors or not, on what Chromium darkens; with light grays too only where some of the dark
    // stands alone, not around them: Khan Academy's, a white leaf on a black hexagon and its name in black beside
    // it — the name was lost, and the hexagon; a badge, white letters on a black shape, shows as it is)
    if (!darks.length || (back && bright(back) <= 205)) return;
    if (lights.length) {
      const mids = lights.slice(0, 40).map((sh) => { const b = sh.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
      const alone = darks.slice(0, 200).some((sh) => {
        const b = sh.getBoundingClientRect();
        return b.width * b.height > 4 && !mids.some(([x, y]) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom);
      });
      if (!alone) return;
    }
    setMark(svg, 'svgturn');
    stats.svgs++;
  }
  function bigImgOne(img) {
    if (!sprite || bigSeen.has(img) || marked(img)) return;
    if (!img.complete) { img.addEventListener('load', () => { if (mode && mode.chromium) bigImgOne(img); }, { once: true }); return; }
    const r = img.getBoundingClientRect();
    if (!r.width || !r.height) return;
    if ((r.width <= 64 && r.height <= 64) || r.width > 640 || r.height > 320) { bigSeen.add(img); return; }
    const src = img.currentSrc || img.src || '';
    const svg = /^data:image\/svg\+xml[;,]/i.test(src) || /^https?:\/\/[^?#]*\.svg(?:[?#]|$)/i.test(src);
    // (or a picture of words, a lockup, as wide as a name and no taller than a heading: Drive's "Google Drive",
    // Gmail's name by its M; not a JPEG, a photo)
    const words = !svg && /^(https?:|data:image\/(png|webp|gif)[;,])/i.test(src) && !/\.jpe?g(?:[?#]|$)/i.test(src) && img.naturalWidth >= img.naturalHeight * 2 && r.height <= 120 && r.width >= 48 && img.naturalWidth <= 4000;
    if (!svg && !words) { bigSeen.add(img); return; }
    const back = backdropAt(img, r);
    if (back === undefined) return;
    bigSeen.add(img);
    if (back === 'picture' || (back && bright(back) <= 205)) return;
    spriteFor(src, img, 'sprite-%-c');
  }
  function bigScan(root) {
    if (!mode || !mode.chromium || !root || root.nodeType === undefined) return;
    const roots = [root];
    let k = 0;
    while (roots.length && k < 6000) {
      const r = roots.pop();
      const walk = document.createTreeWalker(r, 1);
      for (let e = r.nodeType === 1 ? r : walk.nextNode(); e && k < 6000; e = walk.nextNode()) {
        k++;
        if (e.shadowRoot) roots.push(e.shadowRoot);
        if (e.localName === 'svg') bigSvgOne(e);
        else if (e.localName === 'img') bigImgOne(e);
      }
    }
  }

  // A picture that may be a preview of a document (Google's apps for documents only), 90x60 or bigger: an <img>,
  // or an element with nothing in it whose background picture covers it. Read here when it can be; looked at on the screen when it can't.
  function picOne(el, cs) {
    if (!google || !dark() || marked(el) || picSeen.has(el)) return;
    const r = el.getBoundingClientRect();
    // (Classroom's attachments are about 120x80)
    if (r.width < 90 || r.height < 60 || r.width * r.height < 6000 || r.width / r.height > 2.1 || r.height / r.width > 2.1) return;
    if (el.localName === 'img') {
      if (!el.complete || !el.naturalWidth) { el.addEventListener('load', () => { if (mode) picOne(el); }, { once: true }); return; }
      const probe = probeOf();
      if (!probe) return;
      try {
        probe.drawImage(el, 0, 0, 40, 40);
        const d = probe.getImageData(0, 0, 40, 40).data;
        picSeen.set(el, 9);
        if (core.paperOf(d, r.width, r.height, false)) { setMark(el, 'paper'); stats.pictures++; }
        return;
      } catch { /* from another site: on the screen */ }
    } else {
      cs = cs || getComputedStyle(el);
      const size = String(cs.backgroundSize);
      if (!/url\(/i.test(cs.backgroundImage) || !/^(cover|contain|100%( 100%)?)$/.test(size)) return;
    }
    if (!look) return;
    picSeen.set(el, 0);
    watch(el, 'pic');
  }
  // Pictures all in view, looked at on the screen together (a moment after: drawn by then), at most 12 at a time.
  let screenList = [], screenTimer = 0;
  function onScreen(el) {
    screenList.push(el);
    if (!screenTimer) screenTimer = setTimeout(screenNow, 250);
  }
  async function screenNow() {
    screenTimer = 0;
    const list = screenList.splice(0, 12);
    if (screenList.length) screenTimer = setTimeout(screenNow, 300);
    const els = [], rects = [];
    const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
    for (const el of list) {
      if (!el.isConnected || el.hasAttribute(ATTR)) continue;
      const b = el.getBoundingClientRect();
      const p = shown.get(el) || { dx: 0, dy: 0, w: b.width, h: b.height };
      const r = { left: b.left + p.dx, top: b.top + p.dy, right: b.left + p.dx + p.w, bottom: b.top + p.dy + p.h };
      if (r.left < 0 || r.top < 0 || r.right > vw + 1 || r.bottom > vh + 1 || p.w < 40 || p.h < 30) { watch(el, 'pic'); continue; }
      els.push(el);
      rects.push({ x: r.left, y: r.top, w: p.w, h: p.h, bx: b.left, by: b.top });
    }
    if (!els.length || !mode) return;
    const out = await look({ rects: rects.map(({ x, y, w, h }) => ({ x, y, w, h })), vw: win.innerWidth });
    stats.looked += els.length;
    els.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      const moved = Math.abs(r.left - rects[i].bx) > 2 || Math.abs(r.top - rects[i].by) > 2;
      const v = Array.isArray(out) ? out[i] : null;
      // (not seen: the window hidden, the page moved; looked at again, three times at most)
      if (v == null || moved) {
        const n = (picSeen.get(el) || 0) + 1;
        picSeen.set(el, n);
        if (n < 3) setTimeout(() => { if (mode && el.isConnected) watch(el, 'pic'); }, 2000);
        return;
      }
      picSeen.set(el, 9);
      if (v && mode && dark()) { el.setAttribute(ATTR, 'paper'); stats.pictures++; }
    });
  }
  function scan(root, masks = true, again = false) {
    if (!mode) return;
    const t0 = performance.now();
    try {
      looking(() => {
        const canvases = root.localName === 'canvas' ? [root] : root.querySelectorAll ? root.querySelectorAll('canvas') : [];
        for (const cv of canvases) { stats.canvases++; canvasOne(cv); }
        if (masks && dark() && root.querySelectorAll) {
          const els = root.matches && root.matches(MASKS) && blank(root) ? [root] : [];
          let k = 0;
          for (const el of root.querySelectorAll(MASKS)) { if (++k > 20000) break; if (blank(el)) els.push(el); }
          const list = els.slice(0, 4000);
          // (looked at again as they are without Bifrost's mark, which changes their color: all unmarked first)
          const had = again ? new Set(list.filter((el) => el.getAttribute(ATTR) === 'mask')) : null;
          if (had) for (const el of had) el.removeAttribute(ATTR);
          for (const el of list) {
            maskOne(el, again, !!had && had.has(el));
            if (mode.chromium && !marked(el)) { caretOne(el); spriteOne(el); }
            if (google && el.localName === 'div' && !marked(el)) picOne(el);
          }
        }
        if (dark() && root.querySelectorAll) {
          const imgs = root.localName === 'img' ? [root] : root.querySelectorAll('img');
          for (let i = 0; i < imgs.length && i < 2000; i++) blendOne(imgs[i]);
          if (google) for (let i = 0; i < imgs.length && i < 600; i++) picOne(imgs[i]);
          if (mode.chromium) {
            const svgs = root.localName === 'svg' ? [root] : root.querySelectorAll('svg');
            for (let i = 0; i < svgs.length && i < 2000; i++) svgOne(svgs[i]);
            keepScan(root);
            bigScan(root);
          }
        }
      });
    } catch { /* gone */ }
    stats.ms += performance.now() - t0;
  }
  function soon(node) {
    pending.push(node);
    if (!timer) timer = setTimeout(() => {
      timer = 0;
      const list = pending;
      pending = [];
      if (list.length > 200) scan(document); else for (const n of list) if (n.isConnected) scan(n);
    }, 250);
  }
  function unmark() {
    try { for (const el of document.querySelectorAll(`[${ATTR}],[${BLEND}]`)) { el.removeAttribute(ATTR); el.removeAttribute(BLEND); } } catch { /* fine */ }
    for (const r of keepRoots) { try { for (const el of r.querySelectorAll(`[${ATTR}],[${BLEND}]`)) { el.removeAttribute(ATTR); el.removeAttribute(BLEND); } } catch { /* gone */ } }
    keepDone = new WeakSet();
    blendSeen = new WeakSet();
    bigSeen = new WeakSet();
    keepPending = false;
  }
  function arrange() {
    try {
      const cur = document.adoptedStyleSheets.filter((x) => x !== sheet);
      document.adoptedStyleSheets = mode ? [...cur, sheet] : cur;
    } catch { /* fine */ }
    if (!mode) {
      for (const r of keepRoots) { try { r.adoptedStyleSheets = r.adoptedStyleSheets.filter((x) => x !== sheet); } catch { /* gone */ } }
      keepRoots.clear();
    }
  }
  function set(m) {
    const was = mode;
    mode = m;
    canvasText();
    for (const [ev, fn] of [['scroll', keepScrolled], ['pointerup', keepInput], ['keyup', keepInput]]) {
      if (m && m.chromium) win.addEventListener(ev, fn, { passive: true, capture: true });
      else win.removeEventListener(ev, fn, { capture: true });
    }
    if (!m) {
      if (mo) { mo.disconnect(); mo = null; }
      if (io) { io.disconnect(); io = null; }
      if (was) { unmark(); arrange(); }
      return;
    }
    if (!sheet) { sheet = new CSSStyleSheet({ media: 'screen' }); if (own) own.add(sheet); }
    try { sheet.replaceSync(css()); } catch { /* fine */ }
    // (other colors: what was marked is looked at again)
    if (was) unmark();
    // Canvases from the start, as the page is parsed: Sheets draws its grid while its page is still coming in,
    // long before DOMContentLoaded, and it was shown white till then (the look at the rest of the page, for
    // icons, pictures and what's added later, waits for it: done while the page is parsed, it would slow it).
    let ready = document.readyState !== 'loading';
    if (!mo) {
      mo = new win.MutationObserver((records) => {
        for (const r of records) {
          if (r.type === 'attributes') { if (r.target.localName === 'canvas') canvasNew(r.target, true); continue; }
          for (const node of r.addedNodes) {
            if (node.nodeType !== 1) continue;
            if (ready) soon(node);
            if (node.localName === 'canvas') canvasNew(node);
            else if (node.firstElementChild) { const cvs = node.getElementsByTagName('canvas'); for (let i = 0; i < cvs.length && i < 20; i++) canvasNew(cvs[i]); }
          }
        }
      });
      try { mo.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-bifrost-drawn'] }); } catch { /* fine */ }
    }
    if (document.readyState === 'loading') arrange();
    const go = () => {
      if (!mode) return;
      ready = true;
      arrange();
      // (in Catppuccin's colors, icons drawn as masks are looked at once the page's stylesheets are turned: a
      // mask's rule says its color is an icon's, and most need nothing more)
      scan(document, !!mode.chromium);
      // (a page laid out late, its icons' styles in late — Docs' toolbar — looked at again a few times; and in
      // Catppuccin's colors, the masks looked at again as they are without Bifrost's mark: the page's
      // stylesheets may have been turned since)
      for (const t of [1500, 4000, 10000]) setTimeout(() => { if (mode) scan(document); }, t);
      if (!mode.chromium) setTimeout(() => { if (mode && !mode.chromium) scan(document, true, true); }, 5000);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go, { once: true }); else go();
  }
  return { set, stats };
}

// One document's engine: the page's (win: its window), or, run from the page's, a frame's the page writes into
// itself (an <iframe> with no address: Chromium runs no page script of Bifrost's in those; rich text editors
// write their documents so). env.main: the page's own (it has your styles for the site last, and a page world).
function makeEngine(core, win, env) {
  const document = win.document;
  const location = win.location;
  const CSSStyleSheet = win.CSSStyleSheet;
  const MutationObserver = win.MutationObserver;
  const getComputedStyle = (el) => win.getComputedStyle(el);
  const requestAnimationFrame = (fn) => win.requestAnimationFrame(fn);
  const cancelAnimationFrame = (id) => win.cancelAnimationFrame(id);
  const siteSheet = () => (env.main ? globalThis.__bifrostSiteSheet : null);

  const S = {
    on: false, cfg: null, P: null, hooked: false, listening: false,
    roots: [],                    // WeakRefs to the roots Bifrost styles (the document, open shadow roots)
    scopes: new WeakMap(),        // root -> { root, doc, list (its stylesheets, in order), base, mo }
    sources: new WeakMap(),       // a page's stylesheet -> what Bifrost read of it, and its own for it
    live: new Set(),              // the sources in use now
    ours: new WeakSet(),          // Bifrost's own stylesheets (never read as the page's)
    codes: new Map(),             // '--name' -> Set of what it's used as ('b', 't', 'd', 's'; 'br': rgb numbers…)
    defSources: new Map(),        // '--name' -> Set of sources that set it
    dirty: new Set(),             // sources whose stylesheets are to be written again
    twinDirty: new Set(),         // …whose variables' twins are (a variable found used for something new)
    seen: new WeakMap(),          // element -> its style="" as last seen (after Bifrost's own changes)
    applied: new WeakMap(),       // element -> Map of the properties Bifrost set in its style=""
    attrRules: new Map(),         // 'bgcolor\u0001#f60' -> the rule for it ('' when it isn't a color)
    pendingLinks: new Set(),      // <link rel=stylesheet>s not loaded yet
    xo: new Map(),                // another site's stylesheet address -> { state, text, ir, waiters }
    xoPending: 0, raf: 0, cover: null, canvas: false, domReady: false, inlineAgain: false, reading: null, rawCtx: null,
    stats: { ms: 0, updates: 0, rules: 0, chars: 0 },   // (the time spent here, how many rules read, how much written: in this world only)
    files: new Map(), hearing: null,   // a stylesheet's address -> what's said of its file (fileOf), and what hears of it
    used: new Map(),              // …-> the ones what was kept did for before that was said (heard)
    toPut: new Map(),             // …-> what was read of it, to be kept once its size is known
    recalled: null,               // the palette what was worked out before was taken in for (recall)
    readings: new Map(),          // what a big stylesheet is (irCached's key) -> { the source it was read into, when }
    icons: new Map(),             // a picture's address -> { data (it as an icon in text's colors, or null), users }
    iconGen: 0, iconOf: null, iconTimer: 0, iconN: 0,
    iconVars: new Map(),          // a big icon's variable -> the rule on the root that gives it (iconOf)
    imgRules: new Map(),          // an <img>'s src="" -> the rule giving it its picture in text's colors (null: asked)
    imgHref: new Map(),           // …and the picture it showed
    picSels: new Set(), picTimer: 0, picDone: new WeakSet(), picColors: new Map(),   // text over pictures (pictureText)
    fgTimer: 0, fgDone: new WeakSet(),   // what was looked at for reading on what's behind it (contrastPass)
    overDone: new WeakSet(), overPending: false, overTimer: 0,   // text over a picture beside it (overPictures)
    art: new WeakMap(),           // an <svg> -> whether it's art (a logo: its colors kept)
    kids: [],                     // WeakRefs to the <iframe>s whose documents this engine runs one for
    kidHeard: new WeakSet(),      // …and those it listens to (their load: another document)
  };
  const kidOf = new WeakMap();    // <iframe> -> { win, engine }

  // ---------------------------------------------------------------- reading a stylesheet
  const W = win;
  const isCustom = (p) => p.charCodeAt(0) === 45 && p.charCodeAt(1) === 45;
  const OURS = /^--(bf[btds][rhwokclpi]?-|bifrost-c-)/;
  const roleOf = (p) => core.ROLE.get(p) || (p === 'scrollbar-color' ? 'b' : null);

  // A rule's declarations that matter: its colors (and, with all, every declaration: keyframes are written whole),
  // and every variable it sets. [property, value, important]
  function declsOf(st, all) {
    let text = '';
    try { text = st.cssText; } catch { return []; }
    return text ? core.declarations(text, all) : [];
  }

  const RELEVANT = /color|background|border|outline|shadow|fill|stroke|decoration|emphasis|column-rule|--|scheme/i;
  const IMAGE_CONTENT = /content\s*:[^;]*url\(/i;
  const identOrString = (s) => (/^-?[_a-zA-Z][\w-]*$/.test(s) ? s : JSON.stringify(s));
  const group = (head, rules, base, depth) => {
    const kids = irOf(rules, base, 0, depth + 1);
    return kids.length ? { head, kids } : null;
  };

  // A stylesheet's rules (from the from'th) -> what Bifrost keeps of them: { sel, decls, kids } for a style rule,
  // { head, kids, base } for an @-rule around others (head '' for an @import's own), { decls } for declarations
  // nested after rules, { head, frames } for @keyframes.
  function irOf(rules, base, from = 0, depth = 0) {
    const out = [];
    if (depth > 30) return out;
    const n = rules.length;
    S.stats.rules += n - from;
    for (let i = from; i < n; i++) {
      let node = null;
      try { node = irRule(rules[i], base, depth); } catch { node = null; }
      if (node) out.push(node);
    }
    return out;
  }
  function irRule(r, base, depth) {
    switch (r.type) {
      case 1: {   // a style rule
        // (its text, in one call: "selector { declarations }", which is what nearly all are; one with rules
        // nested in it, or a quote in its selector, read the long way)
        let text = '';
        try { text = r.cssText; } catch { text = ''; }
        const open = text.indexOf('{');
        if (open > 0 && text.charCodeAt(text.length - 1) === 125) {
          const sel = text.slice(0, open);
          const body = text.slice(open + 1, -1);
          if (body.indexOf('{') < 0 && !/["'\\]/.test(sel)) {
            // (most of a framework's rules say nothing about colors: margins, flex, display…)
            if (!RELEVANT.test(body) && !IMAGE_CONTENT.test(body)) return null;
            if (core.lost(body)) return lostRule(sel.trim(), body);
            const decls = core.declarations(body, false);
            return decls.length ? { sel: sel.trim(), decls, kids: null } : null;
          }
        }
        const decls = declsOf(r.style);
        const kids = r.cssRules && r.cssRules.length ? irOf(r.cssRules, base, 0, depth + 1) : null;
        return decls.length || (kids && kids.length) ? { sel: r.selectorText, decls, kids: kids && kids.length ? kids : null } : null;
      }
      case 3: return imported(r, base, depth);
      case 4: return group('@media ' + r.media.mediaText, r.cssRules, base, depth);
      case 7: return keyframes(r);
      case 12: return group('@supports ' + r.conditionText, r.cssRules, base, depth);
      case 0: break;
      default: return null;   // @font-face, @page, @namespace, @counter-style…
    }
    if (W.CSSLayerBlockRule && r instanceof W.CSSLayerBlockRule) return group('@layer' + (r.name ? ' ' + r.name : ''), r.cssRules, base, depth);
    if (W.CSSContainerRule && r instanceof W.CSSContainerRule) return group('@container ' + r.conditionText, r.cssRules, base, depth);
    if (W.CSSScopeRule && r instanceof W.CSSScopeRule) return group('@scope' + (r.start ? ' (' + r.start + ')' : '') + (r.end ? ' to (' + r.end + ')' : ''), r.cssRules, base, depth);
    if (W.CSSStartingStyleRule && r instanceof W.CSSStartingStyleRule) return group('@starting-style', r.cssRules, base, depth);
    // A variable registered with a color for its value where nothing else sets it (@property --x { syntax: '<color>';
    // initial-value: #f1f3f4 }): that's where it's set, its twins registered as it is, with that turned as theirs
    // (it had no twin, and was the page's light gray everywhere).
    if (W.CSSPropertyRule && r instanceof W.CSSPropertyRule) {
      const iv = String(r.initialValue || '').trim();
      return iv && /^--/.test(r.name) && core.parse(iv) ? { property: r.name, inherits: !!r.inherits, decls: [[r.name, iv, false]] } : null;
    }
    if (r.style && r.selectorText === undefined) { const decls = declsOf(r.style); return decls.length ? { decls } : null; }
    return null;
  }
  function keyframes(r) {
    // (an animation that moves or fades something, which most are: nothing of it to say again)
    let text = '';
    try { text = r.cssText; } catch { return null; }
    if (!RELEVANT.test(text.slice(text.indexOf('{')))) return null;
    const frames = [];
    let colored = false;
    for (const k of r.cssRules) {
      const decls = declsOf(k.style, true);
      if (decls.some(([p]) => roleOf(p))) colored = true;
      frames.push({ key: k.keyText, decls });
    }
    return colored ? { head: '@keyframes ' + identOrString(r.name), frames } : null;
  }
  function imported(r, base, depth) {
    if (depth > 4) return null;
    const sh = r.styleSheet;
    if (!sh) return null;
    let rules = null;
    try { rules = sh.cssRules; } catch { rules = null; }
    const at = sh.href || base;
    let kids;
    if (rules) kids = irOf(rules, at, 0, depth + 1);
    else {
      const x = xoGet(at);
      if (x.state !== 'done') { S.partial = true; if (S.reading) x.waiters.add(S.reading); return null; }
      kids = xoIr(x, at, depth);
    }
    if (!kids || !kids.length) return null;
    let node = { head: '', kids, base: at };
    if (r.layerName != null) node = { head: '@layer' + (r.layerName ? ' ' + r.layerName : ''), kids: [node] };
    if (r.supportsText) node = { head: '@supports (' + r.supportsText + ')', kids: [node] };
    const m = r.media && r.media.mediaText;
    if (m && m !== 'all') node = { head: '@media ' + m, kids: [node] };
    return node;
  }

  // ---------------------------------------------------------------- what the browser can't write back
  // A rule whose color shorthand has a variable in it and a part of it after it (core.lost): its declarations
  // from its stylesheet's own text — a <style>'s, or the file's, read by the main process as another site's are
  // (until it's here, what the browser wrote of them; then these rules alone are read again, mend: the whole
  // stylesheet was, YouTube's 22,000 rules twice on a first visit). rawOf: a text's rules that are such, by their selectors as the
  // browser writes them (read back from a stylesheet of Bifrost's own), in order.
  function rawOf(text) {
    const idx = new Map();
    const blocks = core.rawBlocks(text).filter(([, body]) => core.rawLost(body));
    if (!blocks.length) return idx;
    const sheet = new CSSStyleSheet();
    try { sheet.replaceSync(blocks.map(([sel], k) => sel + '{--bf-raw:' + k + '}').join('\n')); } catch { return idx; }
    for (const r of sheet.cssRules) {
      if (r.type !== 1) continue;
      const k = parseInt(r.style.getPropertyValue('--bf-raw'), 10);
      if (!(k >= 0 && k < blocks.length)) continue;
      const body = blocks[k][1].replace(/\/\*[\s\S]*?\*\//g, '');
      const l = idx.get(r.selectorText);
      if (l) l.push(body); else idx.set(r.selectorText, [body]);
    }
    return idx;
  }
  function rawFor() {
    const ctx = S.rawCtx;
    if (ctx) { if (!ctx.idx) ctx.idx = rawOf(ctx.text); return ctx; }
    const src = S.reading;
    if (!src) return null;
    if (src.raw !== undefined) return src.raw;
    const sh = src.sheet, node = sh && sh.ownerNode;
    let text = '';
    if (node && node.localName === 'style') text = node.textContent || '';
    else if (sh && sh.href) {
      const x = xoGet(sh.href);
      if (x.state === 'wait') { x.menders.add(src); return 'wait'; }
      text = x.state === 'done' ? x.text : '';
    }
    src.raw = text ? { text, idx: rawOf(text), used: new Map() } : null;
    return src.raw;
  }
  function lostRule(sel, body) {
    const raw = rawFor(), wait = raw === 'wait';
    const node = { sel, decls: core.declarations(wait ? body : lostBody(raw, sel, body), false), kids: null };
    if (wait) (S.reading.lost || (S.reading.lost = [])).push([node, body]);
    return wait || node.decls.length ? node : null;
  }
  function mend(src) {
    const list = src.lost;
    src.lost = null;
    if (!list || !src.ir) return;
    S.reading = src;
    try { for (const [node, body] of list) node.decls = core.declarations(lostBody(rawFor(), node.sel, body), false); } finally { S.reading = null; }
    analyze(src, src.ir, true);
    S.dirty.add(src);
    if (src.whole) { const f = src.whole; src.whole = null; f(); }
  }
  function lostBody(raw, sel, body) {
    const list = raw && raw.idx.get(sel);
    if (!list) return body;
    const k = raw.used.get(sel) || 0;
    raw.used.set(sel, k + 1);
    return list[Math.min(k, list.length - 1)];
  }

  // ---------------------------------------------------------------- another site's stylesheets
  // A page can't read a stylesheet from another site (its rules are closed to scripts), so the main process
  // reads it for Bifrost (without your cookies, only CSS, and not from your own network for a site on the web:
  // main/web-styles.js). What it read before comes back at once; the rest, a moment later.
  // (now: what the main process said it has of it, asked along with others: collect)
  function xoGet(url, now) {
    let x = S.xo.get(url);
    if (x) return x;
    x = { state: 'wait', text: '', ir: null, waiters: new Set(), menders: new Set() };
    S.xo.set(url, x);
    const text = now !== undefined ? now : env.cssNow(url);
    if (typeof text === 'string') { x.state = 'done'; x.text = text; return x; }
    S.xoPending++;
    env.css(url).then((t) => {
      S.xoPending--;
      x.state = typeof t === 'string' ? 'done' : 'fail';
      x.text = typeof t === 'string' ? t : '';
      for (const src of x.waiters) { src.ir = null; src.count = -1; }
      if (S.on) for (const src of x.menders) { if (!x.waiters.has(src) && S.live.has(src)) mend(src); else { src.ir = null; src.count = -1; } }
      x.waiters.clear();
      x.menders.clear();
      if (S.on) update();
    }, () => { S.xoPending--; x.state = 'fail'; });
    return x;
  }
  // Its text read as a stylesheet of Bifrost's own (never adopted), its @imports first.
  function xoIr(x, url, depth = 0) {
    if (x.ir) return x.ir;
    const imports = [];
    const text = x.text.replace(/@import\s+(?:url\(\s*(['"]?)([^'")]+)\1\s*\)|(['"])([^'"]+)\3)\s*([^;{}]*);/gi, (m, q1, u1, q2, u2, cond) => { imports.push({ url: u1 || u2, cond: (cond || '').trim() }); return ''; });
    const nodes = [];
    let complete = true;
    for (const im of imports) {
      let abs;
      try { abs = new URL(im.url, url).href; } catch { continue; }
      if (depth > 3) continue;
      const y = xoGet(abs);
      if (y.state === 'wait') { complete = false; S.partial = true; if (S.reading) y.waiters.add(S.reading); continue; }
      if (y.state !== 'done') continue;
      const kids = xoIr(y, abs, depth + 1);
      if (!kids.length) continue;
      let node = { head: '', kids, base: abs };
      const layer = /^layer(?:\(([^)]*)\))?\s*/i.exec(im.cond);
      let rest = im.cond;
      if (layer) { node = { head: '@layer' + (layer[1] ? ' ' + layer[1].trim() : ''), kids: [node] }; rest = rest.slice(layer[0].length); }
      const sup = /^supports\(((?:[^()]|\([^()]*\))*)\)\s*/i.exec(rest);
      if (sup) { node = { head: '@supports (' + sup[1] + ')', kids: [node] }; rest = rest.slice(sup[0].length); }
      if (rest.trim()) node = { head: '@media ' + rest.trim(), kids: [node] };
      nodes.push(node);
    }
    // (another site's: the text is what it is, so its length and a hash of it say which)
    const parse = () => {
      const sheet = new CSSStyleSheet();
      try { sheet.replaceSync(text); } catch { return []; }
      const was = S.rawCtx;
      S.rawCtx = { text, idx: null, used: new Map() };
      try { return irOf(sheet.cssRules, url); } finally { S.rawCtx = was; }
    };
    const got = text.length > 20000 && complete ? irCached('x|' + url + '|' + hashOf(text), parse) : parse();
    for (const n of got) nodes.push(n);
    if (complete) x.ir = nodes;
    return nodes;
  }

  // ---------------------------------------------------------------- what was read before
  // Reading a big stylesheet's rules is most of what Catppuccin for every site costs a page (Bootstrap's 5,000:
  // 50 ms or more; YouTube's 22,000: 250; every page that has it). What's read of one (irOf's nodes: the same in any
  // colors) is kept by the main process for the site's next pages (only this site's pages see what its pages kept),
  // found by what the stylesheet is: one in the page, or from another site, by a hash of all of its text; one of the
  // site's own files by its address, how many rules it has and what three of them say, and its size, and only when the
  // browser had it already (its own cache, or the site said it's the same), not when it was just downloaded (it may have
  // changed: a site being worked on), when what's read is kept for next time instead. Where the page can't say yet
  // whether it was (S.files), what's kept is used, and it's read again once it turns out to have been downloaded. Only
  // big ones: a small one is read sooner than asked for.
  const IR_MIN = 300;
  function hashOf(text) {
    let h = 2166136261, g = 5381;
    for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); h = Math.imul(h ^ c, 16777619); g = (Math.imul(g, 33) + c) | 0; }
    return (h >>> 0).toString(36) + (g >>> 0).toString(36) + ':' + text.length;
  }
  // What the page's timing says of a stylesheet's file: when it was asked for, its size (0: not to be known), and
  // whether the browser had it (no more than a 304's headers came over the network). null: nothing yet. It's said a
  // moment after the stylesheet is there, which a fast page doesn't wait for, and getEntriesByName has a page's first 250
  // files only (YouTube's home page is past them when its player's stylesheet comes): an observer hears of all of them.
  const told = (e) => ({ at: e.startTime, size: e.decodedBodySize, had: e.transferSize <= 300 });
  function fileOf(href) {
    let f = S.files.get(href) || null;
    try { const all = win.performance.getEntriesByName(href, 'resource'), e = all[all.length - 1]; if (e && (!f || e.startTime > f.at)) f = told(e); } catch { /* as heard */ }
    return f;
  }
  function hearFiles() {
    if (S.hearing) return;
    try {
      S.hearing = new win.PerformanceObserver((list) => { if (S.on) for (const e of list.getEntries()) if (/^(link|css|other|early-hints)$/.test(e.initiatorType)) heard(e.name, told(e)); });
      S.hearing.observe({ type: 'resource', buffered: true });
    } catch { S.hearing = {}; }
  }
  // (a stylesheet read before its file's size was known: kept now; one that what was kept did for, and that turns out to
  // have been downloaded since, or to be another size: read again, once the page has time)
  function heard(href, f) {
    S.files.set(href, f);
    const put = S.toPut.get(href);
    if (put && f.at <= put.t) { S.toPut.delete(href); if (f.size) keep(put.key, put.nodes, f.size); }
    const used = S.used.get(href);
    if (!used) return;
    S.used.delete(href);
    const again = used.filter((u) => f.at > u.from && f.at <= u.t && !(f.had && f.size === u.size)).map((u) => u.src);
    if (again.length) idle(() => { if (!S.on) return; for (const src of again) { src.anew = true; src.count = -1; } update(); });
  }
  const idle = (fn) => { if (win.requestIdleCallback) win.requestIdleCallback(fn, { timeout: 2000 }); else setTimeout(fn, 300); };
  const keep = (key, nodes, size) => { idle(() => env.irPut(key, nodes, size)); };
  // (a rule around others, @media, @layer, by how many it has and its first: its own text would be all of theirs)
  function ruleKey(rules, n) {
    const t = (r, d = 0) => {
      try {
        if (r.cssRules && d < 3) return 'g' + r.cssRules.length + (r.cssRules.length ? t(r.cssRules[0], d + 1) : '');
        const c = r.cssText;
        return c.length + c.slice(0, 80);
      } catch { return '?'; }
    };
    return n + '|' + t(rules[0]) + '|' + t(rules[n >> 1]) + '|' + t(rules[n - 1]);
  }
  // (whether it has that many rules, near enough: those at the top and those just inside them; Bootstrap's 5,000 are in
  // 92. Only as many looked at as it takes to know: each is something the browser makes for a script that asks, and all of
  // YouTube's took longer than reading what's kept of them.)
  function isBig(rules, n) {
    if (n >= IR_MIN) return true;
    let k = 0;
    for (let i = 0; i < n && k < IR_MIN; i++) { k++; try { const own = rules[i].cssRules; if (own) k += own.length; } catch { /* fine */ } }
    return k >= IR_MIN;
  }
  // What the site's values become in these colors (core.cached), worked out on its earlier pages: with a big stylesheet
  // there are thousands, and most of the next page's are the same. Kept again once the page has been there a while, when a good
  // many are new.
  function recall() {
    if (S.recalled === S.P) return;
    const P = (S.recalled = S.P), key = 'v|' + (S.cfg && S.cfg.key);
    const had = env.irGet(key);
    if (had) core.learn(P, had.nodes);
    const again = (ms) => setTimeout(() => idle(() => {
      if (!S.on || S.P !== P) return;
      if (P.fresh > 100 && P.fresh > P.known / 20) { const all = core.lessons(P); if (all) env.irPut(key, all, 0); P.fresh = 0; }
      if (ms < 60000) again(ms * 6);
    }), ms);
    again(2500);
  }
  // What's kept of the stylesheet that key says, or what make() reads of it. (href, src: a file's; one read by this page
  // already, and there again since, a stylesheet taken out and put back: what was read then)
  function irCached(key, make, href = '', src = null, n = 0) {
    if (!env.irGet || !key) return make();
    recall();
    const f = href ? fileOf(href) : null, t = performance.now();
    if (!src || !src.anew) {
      const own = S.readings.get(key), was = own && own.src.deref();
      let had = null, from = -1;
      if (was && was !== src && was.ir && was.count === own.n && (!f || f.at <= own.t)) { had = { nodes: was.ir, size: f ? f.size : own.size }; from = own.t; }
      else if (!f || f.had) { had = env.irGet(key); if (had && f && f.size !== had.size) had = null; }
      if (had) {
        S.stats.cached = (S.stats.cached || 0) + 1;
        if (href) { const l = S.used.get(href), u = { src, t, from, size: had.size }; if (l) l.push(u); else S.used.set(href, [u]); }
        return had.nodes;
      }
    }
    // (nodes read while a stylesheet they import was still on its way aren't all of it: not kept)
    const was = S.partial;
    S.partial = false;
    let nodes;
    try { nodes = make(); } finally {
      if (nodes && !S.partial) {
        const whole = () => {
          if (src) S.readings.set(key, { src: new WeakRef(src), n, t, size: f ? f.size : 0 });
          const now = f || (href && fileOf(href));
          if (!href) keep(key, nodes, 0);
          else if (!now) S.toPut.set(href, { key, nodes, t });
          else if (now.size) keep(key, nodes, now.size);
        };
        // (some of it read again in a moment: mend)
        if (src && src.lost) src.whole = whole; else whole();
      }
      S.partial = was || S.partial;
    }
    return nodes;
  }

  // ---------------------------------------------------------------- the page's stylesheets
  function sourceOf(sheet) {
    let src = S.sources.get(sheet);
    if (!src) {
      let base = '';
      try { base = sheet.href || document.baseURI; } catch { base = location.href; }
      src = { sheet, base, pics: null, ir: null, count: -1, first: null, last: null, chunk: null, text: '', twins: null, twinText: '', defs: new Map(), added: null, raw: undefined, closed: null, anew: false, lost: null, whole: null };
      S.sources.set(sheet, src);
    }
    return src;
  }

  // (whether its rules are closed to the page: another site's stylesheet; found out once)
  function closedOf(src) {
    if (src.closed === null) { try { void src.sheet.cssRules; src.closed = false; } catch { src.closed = true; } }
    return src.closed;
  }

  // Reads it if it's new or changed since (rules added at its end, as CSS-in-JS adds them: only those). true
  // when there's something new.
  function read(src) {
    const sh = src.sheet;
    // (another site's, read already: its rules stay closed to the page, and asking for them throws, which costs
    // something every time, on every one of a page's stylesheets each time any of them loads)
    if (src.closed && src.ir) return false;
    let rules = null;
    if (!closedOf(src)) { try { rules = sh.cssRules; } catch { rules = null; src.closed = true; } }
    S.reading = src;
    try {
      if (!rules) {
        if (src.ir) return false;
        const url = sh.href;
        if (!url) return false;
        const x = xoGet(url);
        if (x.state !== 'done') { if (x.state === 'wait') x.waiters.add(src); return false; }
        src.ir = xoIr(x, url).slice();
        src.added = null;
        return true;
      }
      const n = rules.length;
      if (src.ir && n === src.count && rules[0] === src.first && (n === 0 || rules[n - 1] === src.last)) return false;
      if (src.ir && src.count > 0 && n > src.count && rules[0] === src.first && rules[src.count - 1] === src.last) {
        src.added = irOf(rules, src.base, src.count);
        for (const node of src.added) src.ir.push(node);
      } else {
        if (src.raw) src.raw.used = new Map();
        src.lost = src.whole = null;
        let key = '';
        if (n && isBig(rules, n)) {
          if (sh.href) key = 'h|' + sh.href + '|' + ruleKey(rules, n);
          else { const node = sh.ownerNode; const text = node && node.localName === 'style' ? node.textContent : ''; if (text.length > 20000) key = 's|' + hashOf(text) + '|' + n; }
        }
        src.ir = key ? irCached(key, () => irOf(rules, src.base, 0), sh.href || '', src, n).slice() : irOf(rules, src.base, 0);
        src.anew = false;
        src.added = null;
      }
      src.count = n;
      src.first = n ? rules[0] : null;
      src.last = n ? rules[n - 1] : null;
      return true;
    } finally { S.reading = null; }
  }

  // ---------------------------------------------------------------- variables
  // A variable is used for something (a background: 'b'…; a background's rgb numbers: 'br'…): it gets a twin
  // for that, wherever it's set; and so do the variables its value uses, for what that makes them.
  function addCode(name, code) {
    let set = S.codes.get(name);
    if (!set) S.codes.set(name, (set = new Set()));
    if (set.has(code)) return;
    set.add(code);
    const ds = S.defSources.get(name);
    if (ds) for (const src of ds) { S.twinDirty.add(src); for (const v of src.defs.get(name) || []) follow(v, code); }
    S.inlineAgain = true;
  }
  function follow(value, code) {
    if (value.indexOf('var(') < 0) return;
    const uses = [];
    core.cached(S.P, 't', value, code, { uses });
    for (const [n, c] of uses) addCode(n, c);
  }
  // What a stylesheet's rules (all of them, or the ones just added) set and use.
  function analyze(src, nodes, all) {
    if (all) {
      for (const name of src.defs.keys()) { const ds = S.defSources.get(name); if (ds) ds.delete(src); }
      src.defs = new Map();
      src.pics = null;
    }
    const visit = (list, base) => {
      for (const n of list) {
        const decls = n.decls;
        if (decls) {
          const caret = !!n.sel && core.caretSel(n.sel);
          // (as emitDecls writes it: a gradient on letters, an icon drawn as a mask, in text's colors)
          let letters = false;
          for (const d of decls) if (core.CLIP.has(d[0]) || d[0] === '-bifrost-masked') letters = true;
          for (const d of decls) {
            const p = d[0], v = d[1];
            if (isCustom(p)) {
              let vs = src.defs.get(p);
              if (!vs) src.defs.set(p, (vs = []));
              vs.push(v);
              let ds = S.defSources.get(p);
              if (!ds) S.defSources.set(p, (ds = new Set()));
              ds.add(src);
              const codes = S.codes.get(p);
              if (codes) for (const c of codes) follow(v, c);
            } else if (v.indexOf('var(') >= 0) {
              let role = roleOf(p);
              if (!role) continue;
              if (letters && BG.has(p)) role = 't';
              else if (caret) role = caretRole(role, p);
              const uses = [];
              core.cached(S.P, d[3] || 'v', v, role, { uses, base });
              for (const [name, code] of uses) addCode(name, code);
            }
            if (v.indexOf('url(') >= 0 && (p === 'background' || p === 'background-image' || p === 'content')) {
              for (const h of core.urlsIn(v, base)) (src.pics || (src.pics = new Set())).add(h);
              // (a rule that puts a picture behind something: text over it may be the page's to color, pictureText)
              if (n.sel && p !== 'content' && !/^\s*url\(\s*["']?data:image\/svg/i.test(v)) S.picSels.add(n.sel);
            }
          }
        }
        if (n.kids) visit(n.kids, n.base || base);
        if (n.frames) visit(n.frames, base);
      }
    };
    visit(nodes, src.base);
  }

  // ---------------------------------------------------------------- writing Bifrost's stylesheet for one
  // (a text caret's rule: its lines and background are text's, core.caretSel)
  const BG = new Set(['background', 'background-color', 'background-image']);
  const caretRole = (role, p) => (role === 'd' || BG.has(p) ? 't' : role);
  // twins: the variables' twins alone (src.twins), or all but them (src.chunk).
  function emitDecls(decls, base, sel, twins = false) {
    let s = '';
    const P = S.P;
    if (twins) {
      for (const d of decls) {
        if (!isCustom(d[0])) continue;
        const codes = S.codes.get(d[0]);
        if (codes) for (const c of codes) s += core.twin(d[0], c) + ':' + core.cached(P, 't', d[1], c, { base }) + (d[2] ? '!important' : '') + ';';
      }
      return s;
    }
    // (a gradient drawn on letters: background-clip: text — its colors are text's; and an icon drawn as a mask
    // over its background-color: that's its color, text's too; and a caret's)
    let letters = false;
    const caret = !!sel && core.caretSel(sel);
    for (const d of decls) if (core.CLIP.has(d[0]) || d[0] === '-bifrost-masked') letters = true;
    for (const d of decls) {
      const p = d[0], v = d[1], bang = d[2] ? '!important' : '';
      // (a shorthand's color longhand, where a variable may hold the color: core.longhands)
      const kind = d[3] || 'v';
      if (core.CLIP.has(p) || p === '-bifrost-masked') continue;
      if (letters && BG.has(p)) { s += p + ':' + core.cached(P, kind, v, 't', { base }) + bang + ';'; continue; }
      // (a caret's picture, a dropdown's: an icon still)
      if (caret && BG.has(p)) { s += p + ':' + core.cached(P, kind, v, 't', { base, icon: S.iconOf, iv: S.iconGen, hrefs: S.hrefs }) + bang + ';'; continue; }
      if (caret && core.ROLE.get(p) === 'd') { s += p + ':' + core.cached(P, kind, v, 't', { base }) + bang + ';'; continue; }
      if (p === 'background' || p === 'background-image') { s += p + ':' + core.cached(P, kind, v, 'b', { base, icon: S.iconOf, iv: S.iconGen, hrefs: S.hrefs }) + bang + ';'; continue; }
      // (a picture drawn as what's there, an icon's: Docs' and Sheets' toolbars draw theirs from Google's sheet of
      // icons so, each an element as big as the sheet, in a box an icon's size)
      if (p === 'content') { s += p + ':' + core.cached(P, 'v', v, 'b', { base, icon: S.iconOf, iv: S.iconGen, hrefs: S.hrefs }) + bang + ';'; continue; }
      if (isCustom(p)) continue;
      if (p === 'color-scheme') { s += 'color-scheme:' + (P.dark ? 'dark' : 'light') + bang + ';'; continue; }
      if (p === 'scrollbar-color') { s += p + ':' + core.scrollbar(P, v, { base }) + bang + ';'; continue; }
      s += p + ':' + core.cached(P, kind, v, core.ROLE.get(p), { base }) + bang + ';';
    }
    return s;
  }
  function emitNodes(nodes, base, twins = false) {
    let s = '';
    for (const n of nodes) {
      if (n.frames) {
        if (twins) continue;
        let body = '';
        for (const f of n.frames) {
          let b = '';
          for (const [p, v] of f.decls) { const role = roleOf(p); b += p + ':' + (role ? (p === 'scrollbar-color' ? core.scrollbar(S.P, v, { base }) : core.cached(S.P, 'v', v, role, { base })) : v) + ';'; }
          body += f.key + '{' + b + '}';
        }
        s += n.head + '{' + body + '}';
      } else if (n.sel !== undefined) {
        let body = emitDecls(n.decls, base, n.sel, twins);
        if (n.kids) body += emitNodes(n.kids, base, twins);
        if (body) s += n.sel + '{' + body + '}';
      } else if (n.head !== undefined) {
        const inner = emitNodes(n.kids, n.base || base, twins);
        if (inner) s += n.head ? n.head + '{' + inner + '}' : inner;
      } else if (n.property) {
        if (!twins) continue;
        const codes = S.codes.get(n.property);
        // (a color's pictures: none)
        if (codes) for (const c of codes) {
          if (c.length === 1 || c[1] === 'p') s += `@property ${core.twin(n.property, c)}{syntax:'<color>';inherits:${n.inherits};initial-value:${core.cached(S.P, 't', n.decls[0][1], c, { base })}}`;
          else if (c[1] === 'i') s += `@property ${core.twin(n.property, c)}{syntax:'*';inherits:${n.inherits};initial-value:none}`;
        }
      } else if (n.decls) s += emitDecls(n.decls, base, undefined, twins);
    }
    return s;
  }
  // Bifrost's stylesheets are for the screen only: a page prints in its own colors.
  function screenOnly(m) {
    m = String(m || '').trim();
    if (!m || /^all$/i.test(m)) return 'screen';
    const out = [];
    let depth = 0, start = 0;
    const qs = [];
    for (let i = 0; i <= m.length; i++) {
      const c = m[i];
      if (c === '(') depth++;
      else if (c === ')') depth--;
      else if ((c === ',' && depth === 0) || i === m.length) { qs.push(m.slice(start, i).trim()); start = i + 1; }
    }
    for (const q of qs) {
      if (!q || /^(only\s+)?print\b/i.test(q) || /^not\s+screen\b/i.test(q)) continue;
      if (/^(only\s+)?all\b/i.test(q)) out.push(q.replace(/^(only\s+)?all\b/i, 'screen'));
      else if (/^(only\s+)?screen\b/i.test(q) || /^not\s/i.test(q)) out.push(q);
      else out.push('screen and ' + q);
    }
    return out.length ? out.join(', ') : 'not all';
  }
  function mediaOf(sheet) { try { return sheet.media ? sheet.media.mediaText : ''; } catch { return ''; } }
  // A source's stylesheets, Bifrost's: its rules' colors (src.chunk) and its variables' twins (src.twins), apart:
  // a variable found used for something new, in a stylesheet read later, has its twins written again, not all
  // of the rules where it's set (Google's, a few megabytes of CSS, were written again five times and more as
  // Sheets loaded, each read again and the page's styles worked out again).
  function write(src) {
    if (src.pics) iconsNow(src.pics);
    S.hrefs = new Set();
    let text = '';
    try { text = src.ir ? emitNodes(src.ir, src.base) : ''; } finally { src.hrefs = S.hrefs; S.hrefs = null; }
    S.stats.chars += text.length;
    S.stats.writes = (S.stats.writes || 0) + 1;
    if (text.length > (S.stats.biggest || 0)) S.stats.biggest = text.length;
    src.added = null;
    writeTwins(src);
    if (!text) { if (src.chunk) { try { src.chunk.replaceSync(''); } catch { /* gone */ } } src.text = ''; return; }
    if (text === src.text && src.chunk) return;
    if (!src.chunk) { src.chunk = new CSSStyleSheet({ media: screenOnly(mediaOf(src.sheet)) }); S.ours.add(src.chunk); }
    try { src.chunk.replaceSync(text); } catch { /* left as it was */ }
    src.text = text;
  }
  function writeTwins(src) {
    const text = src.ir && src.defs.size ? emitNodes(src.ir, src.base, true) : '';
    S.stats.chars += text.length;
    if (!text) { if (src.twins) { try { src.twins.replaceSync(''); } catch { /* gone */ } } src.twinText = ''; return; }
    if (text === src.twinText && src.twins) return;
    if (!src.twins) { src.twins = new CSSStyleSheet({ media: screenOnly(mediaOf(src.sheet)) }); S.ours.add(src.twins); }
    try { src.twins.replaceSync(text); } catch { /* left as it was */ }
    src.twinText = text;
  }
  // Rules added at the end of one already written (CSS-in-JS): just those, added at the end of Bifrost's.
  function append(src) {
    const nodes = src.added;
    src.added = null;
    if (!src.chunk) { write(src); return; }
    if (src.pics) iconsNow(src.pics);
    S.hrefs = src.hrefs || new Set();
    try { appendNodes(src, nodes); } finally { src.hrefs = S.hrefs; S.hrefs = null; }
  }
  function appendNodes(src, nodes) {
    for (const n of nodes) {
      const t = emitNodes([n], src.base);
      if (t) try { src.chunk.insertRule(t, src.chunk.cssRules.length); src.text += t; } catch { /* a rule this Chromium can't read back */ }
      const w = src.defs.size ? emitNodes([n], src.base, true) : '';
      if (!w) continue;
      if (!src.twins) { src.twins = new CSSStyleSheet({ media: screenOnly(mediaOf(src.sheet)) }); S.ours.add(src.twins); src.twinText = ''; }
      try { src.twins.insertRule(w, src.twins.cssRules.length); src.twinText += w; } catch { /* a rule this Chromium can't read back */ }
    }
  }

  // ---------------------------------------------------------------- roots: the document and shadow roots
  function scopeFor(root) {
    let sc = S.scopes.get(root);
    if (sc) return sc;
    const doc = root === document;
    sc = { root, doc, list: [], base: doc ? S.docBase : S.shadowBase, mo: null, styles: new WeakSet() };
    S.scopes.set(root, sc);
    S.roots.push(new WeakRef(root));
    const mo = new MutationObserver((records) => onMutations(sc, records));
    try { mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'bgcolor', 'color', 'fill', 'stroke', 'text', 'media', 'disabled', 'rel', 'href', 'src'] }); } catch { /* not a node */ }
    sc.mo = mo;
    watchIn(sc, root);
    return sc;
  }
  function eachScope(fn) {
    let dead = false;
    for (const ref of S.roots) {
      const root = ref.deref();
      if (!root) { dead = true; continue; }
      const sc = S.scopes.get(root);
      if (sc) fn(sc);
    }
    if (dead) S.roots = S.roots.filter((r) => r.deref());
  }
  function addShadow(root) {
    if (!root || S.scopes.has(root)) return;
    const sc = scopeFor(root);
    collect(sc);
    addedAll(root);
    flush();
  }

  // The stylesheets a root has now, in order: read the new and changed ones.
  function collect(sc) {
    const root = sc.root;
    const list = [];
    const site = sc.doc ? siteSheet() : null;
    try { for (const sh of root.styleSheets) list.push(sh); } catch { /* none */ }
    try { for (const sh of root.adoptedStyleSheets) if (!S.ours.has(sh) && sh !== site && !(env.own && env.own.has(sh))) list.push(sh); } catch { /* none */ }
    if (list.length !== sc.list.length || list.some((x, i) => x !== sc.list[i])) S.liveChanged = true;
    sc.list = list;
    // (other sites' stylesheets new here: what the main process has of them, asked for together rather than
    // one at a time, the page waiting for each answer)
    if (env.cssNowMany) {
      let urls = null;
      for (const sh of list) {
        const src = sourceOf(sh);
        if (src.ir || !closedOf(src)) continue;
        const url = sh.href;
        if (url && !S.xo.has(url)) (urls || (urls = [])).push(url);
      }
      if (urls && urls.length > 1) {
        const texts = env.cssNowMany(urls);
        urls.forEach((u, i) => xoGet(u, Array.isArray(texts) && (typeof texts[i] === 'string' || texts[i] === null) ? texts[i] : undefined));
      }
    }
    for (const sh of list) {
      const src = sourceOf(sh);
      if (!S.live.has(src)) { S.live.add(src); S.liveChanged = true; }
      if (read(src)) {
        if (src.added) { analyze(src, src.added, false); if (!S.dirty.has(src)) append(src); }
        else { analyze(src, src.ir, true); S.dirty.add(src); }
      }
      for (const own of [src.chunk, src.twins]) {
        if (!own) continue;
        try { if (own.disabled !== sh.disabled) own.disabled = sh.disabled; } catch { /* fine */ }
        const m = screenOnly(mediaOf(sh));
        try { if (own.media.mediaText !== m) own.media.mediaText = m; } catch { /* fine */ }
      }
    }
  }
  // A root's (or a part of one just added) <style>s, watched for their text changing (which gives them a new
  // stylesheet), and its <link rel=stylesheet>s not loaded yet, waited for.
  function watchIn(sc, el) {
    try {
      const one = el.localName === 'style' || el.localName === 'link';
      const list = one ? [el] : el.querySelectorAll ? el.querySelectorAll('style, link') : [];
      for (const x of list) {
        if (x.localName === 'style') watchStyle(sc, x);
        else if (/(^|\s)stylesheet(\s|$)/i.test(x.rel || '') && !x.sheet && x.isConnected) trackLink(x);
      }
    } catch { /* gone */ }
  }
  function watchStyle(sc, st) {
    if (sc.styles.has(st)) return;
    sc.styles.add(st);
    try { sc.mo.observe(st, { childList: true, characterData: true, subtree: true }); } catch { /* fine */ }
  }
  function trackLink(l) {
    if (S.pendingLinks.has(l)) return;
    S.pendingLinks.add(l);
    const done = () => { S.pendingLinks.delete(l); if (S.on) update(); };
    l.addEventListener('load', done, { once: true });
    l.addEventListener('error', done, { once: true });
    kick();
  }

  // Everything written that's to be, and every root's stylesheets in order: the page's own, then Bifrost's
  // (the cover while the page loads, the base, one for each of the page's in its order), then your styles for
  // the site (tab.js's), last.
  function flush() {
    const writeAll = () => {
      for (const src of S.dirty) { write(src); S.twinDirty.delete(src); }
      S.dirty.clear();
      for (const src of S.twinDirty) writeTwins(src);
      S.twinDirty.clear();
    };
    writeAll();
    for (let k = 0; S.inlineAgain && k < 5; k++) { S.inlineAgain = false; reinline(false); writeAll(); }
    eachScope(arrange);
  }
  function arrange(sc) {
    const root = sc.root;
    let cur;
    try { cur = root.adoptedStyleSheets; } catch { return; }
    const site = sc.doc ? siteSheet() : null;
    const want = [];
    for (const sh of cur) if (!S.ours.has(sh) && sh !== site) want.push(sh);
    if (sc.doc && S.cover) want.push(S.cover);
    want.push(sc.base);
    for (const sh of sc.list) {
      const src = S.sources.get(sh);
      if (!src) continue;
      if (src.chunk && src.text) want.push(src.chunk);
      if (src.twins && src.twinText) want.push(src.twins);
    }
    if (site && cur.includes(site)) want.push(site);
    if (want.length === cur.length && want.every((x, i) => x === cur[i])) return;
    try { root.adoptedStyleSheets = want; } catch { /* a document that's gone */ }
  }

  // The page's stylesheets read again where they changed: in one root (a <style> or <link> came or went there),
  // or in all (a script changed one: that could be anywhere).
  function update(only) {
    if (!S.on) return;
    const t0 = performance.now();
    if (only) collect(only); else eachScope(collect);
    if (S.liveChanged) prune();
    flush();
    S.stats.ms += performance.now() - t0;
    S.stats.updates++;
    if (env.main && S.picSels.size && !S.picTimer) S.picTimer = setTimeout(pictureText, 300);
    if (S.domReady) fgSoon(800);
  }
  // Stylesheets no longer in any root: forgotten (their variables too).
  function prune() {
    S.liveChanged = false;
    const now = new Set();
    eachScope((sc) => { for (const sh of sc.list) { const src = S.sources.get(sh); if (src) now.add(src); } });
    for (const src of S.live) {
      if (now.has(src)) continue;
      for (const name of src.defs.keys()) { const ds = S.defSources.get(name); if (ds) { ds.delete(src); if (!ds.size) S.defSources.delete(name); } }
    }
    S.live = now;
  }

  // ---------------------------------------------------------------- style="" and the old color attributes
  const INLINE = [
    ['background-color', 'bgc', 'b'], ['background-image', 'bgi', 'b'], ['color', 'c', 't'],
    ['border-top-color', 'btc', 'd'], ['border-right-color', 'brc', 'd'], ['border-bottom-color', 'bbc', 'd'], ['border-left-color', 'blc', 'd'],
    ['outline-color', 'oc', 'd'], ['box-shadow', 'bs', 's'], ['text-shadow', 'ts', 's'], ['fill', 'f', 't'], ['stroke', 's', 't'],
    ['text-decoration-color', 'tdc', 't'], ['-webkit-text-fill-color', 'wtf', 't'], ['caret-color', 'cc', 't'], ['column-rule-color', 'crc', 'd'],
    ['accent-color', 'ac', 't'], ['stop-color', 'sc', 't'], ['border-color', 'bdc', 'd'],
  ];
  const TOKEN = new Map(INLINE.map(([p, t, r]) => [p, { t, r }]));
  const COLORISH = /color|background|border|outline|shadow|fill|stroke|--/i;

  // An element's style="": its colors given again, as Bifrost's (each a variable on the element, used by a rule
  // in the base stylesheet for elements marked data-bifrost-c with it: that rule wins over style="", as a rule
  // of the page's own that's !important would; what's !important in style="" is left as it is). Variables it
  // sets get their twins there too.
  function inline(el) {
    if (!el || !el.getAttribute) return;
    const raw = el.getAttribute('style');
    if (S.seen.get(el) === raw) return;
    const st = el.style;
    const want = new Map();
    const tokens = [];
    if (raw && st && COLORISH.test(raw)) {
      const base = document.baseURI;
      let shorts = null;
      // (a gradient on letters: its background is its text's color; a text caret's lines and background are text's
      // color too: Docs' caret is a border, its color in style="")
      const letters = /clip/i.test(raw) && /text/i.test(st.getPropertyValue('background-clip') + ' ' + st.getPropertyValue('-webkit-background-clip'));
      const cls = el.getAttribute('class');
      const caret = !!cls && /cursor|caret/i.test(cls) && cls.split(/\s+/).some(core.caretClass);
      const n = st.length;
      for (let i = 0; i < n; i++) {
        const p = st[i];
        if (isCustom(p)) {
          if (OURS.test(p)) continue;
          const codes = S.codes.get(p);
          if (codes) {
            const v = st.getPropertyValue(p);
            for (const c of codes) { const uses = []; want.set(core.twin(p, c), core.cached(S.P, 't', v, c, { uses, base })); for (const [nn, cc] of uses) addCode(nn, cc); }
          }
          continue;
        }
        let tok = TOKEN.get(p);
        if (!tok) continue;
        let prop = p;
        let kind = 'v';
        let v = st.getPropertyValue(p);
        if (!v) {
          // (a shorthand with a variable in it: its longhands wait for it. This one's color, from the shorthand,
          // core.longhands; a shorthand that's only colors, border-color: var(--x), whole)
          const sh = core.SHORT.get(p);
          if (!sh) continue;
          let found = null;
          for (const s of sh) { const sv = st.getPropertyValue(s); if (sv) { found = s; v = sv; break; } }
          if (!found) continue;
          if (core.LONG.has(found) || found === 'background') kind = p === 'background-image' ? 'i' : found === 'background' ? 'q' : 'p';
          else {
            if (!TOKEN.has(found) || (shorts && shorts.has(found))) continue;
            (shorts || (shorts = new Set())).add(found);
            prop = found;
            tok = TOKEN.get(found);
          }
        }
        if (st.getPropertyPriority(prop) === 'important') continue;
        const uses = [];
        let role = letters && (prop === 'background-image' || prop === 'background-color') ? 't' : tok.r;
        if (caret) role = caretRole(role, prop);
        const icon = (role === 'b' || caret) && (prop === 'background' || prop === 'background-image') ? S.iconOf : null;
        want.set('--bifrost-c-' + tok.t, core.cached(S.P, kind, v, role, { uses, base, icon, iv: S.iconGen }));
        for (const [nn, cc] of uses) addCode(nn, cc);
        tokens.push(tok.t);
      }
    }
    if (want.size && !tokens.length) tokens.push('v');
    const had = S.applied.get(el);
    if (had) for (const k of had.keys()) if (!want.has(k)) st.removeProperty(k);
    for (const [k, v] of want) if (st.getPropertyValue(k) !== v) st.setProperty(k, v);
    if (want.size) S.applied.set(el, want); else if (had) S.applied.delete(el);
    const t = tokens.join(' ');
    if (t) { if (el.getAttribute('data-bifrost-c') !== t) el.setAttribute('data-bifrost-c', t); } else if (el.hasAttribute('data-bifrost-c')) el.removeAttribute('data-bifrost-c');
    S.seen.set(el, el.getAttribute('style'));
  }

  // bgcolor="", <font color="">, <body text="">, SVG's fill="" and stroke="": a rule (of no weight: anything the
  // page says wins, as over the attribute) for each value that's on the page.
  const PRES = { bgcolor: ['background-color', 'b', ''], color: ['color', 't', 'font'], fill: ['fill', 't', ''], stroke: ['stroke', 't', ''], text: ['color', 't', 'body'] };
  const cssString = (v) => '"' + String(v).replace(/[\\"]/g, '\\$&').replace(/\n/g, '\\a ') + '"';
  function presentational(el, attr) {
    const spec = PRES[attr];
    if (!spec || (spec[2] && el.localName !== spec[2])) return;
    const v = el.getAttribute(attr);
    if (!v || v.length > 60) return;
    const key = attr + '\u0001' + v.toLowerCase();
    if (S.attrRules.has(key)) return;
    let c = core.parse(v);
    if (!c && /^[0-9a-f]{6}$/i.test(v.trim())) c = core.parse('#' + v.trim());
    if (!c) { S.attrRules.set(key, ''); return; }
    // (a color, not a gray, in an SVG that's art — a logo — is kept: data-bifrost-art, artIn)
    const keep = (attr === 'fill' || attr === 'stroke') && core.isColor(c) ? ':not([data-bifrost-art] *)' : '';
    const rule = `:where(${spec[2]}[${attr}=${cssString(v)} i]${keep}){${spec[0]}:${core.format(core.mapColor(S.P, c, spec[1]))}}`;
    S.attrRules.set(key, rule);
    for (const b of [S.docBase, S.shadowBase]) { try { b.insertRule(rule, b.cssRules.length); } catch { /* fine */ } }
  }
  const PRES_SEL = '[style],[bgcolor],font[color],body[text],[fill],[stroke],iframe,img';
  const one = (e) => {
    if (e.hasAttribute('style')) inline(e);
    for (const a of ['bgcolor', 'color', 'fill', 'stroke', 'text']) if (e.hasAttribute(a)) presentational(e, a);
    if ((e.hasAttribute('fill') || e.hasAttribute('stroke')) && e.ownerSVGElement) artIn(e.ownerSVGElement);
    if (e.localName === 'iframe') frameIn(e);
    else if (e.localName === 'img') imgIcon(e);
  };

  // An inline SVG drawn in three colors or more (a logo, Google's microphone): art, its colors kept (its grays
  // turned all the same: a chart's labels).
  function artIn(svg) {
    if (S.art.has(svg)) return;
    const colors = [];
    try {
      for (const e of [svg, ...svg.querySelectorAll('[fill],[stroke],[stop-color]')]) {
        for (const a of ['fill', 'stroke', 'stop-color']) { const c = core.parse(e.getAttribute(a) || ''); if (c) colors.push(c); }
      }
    } catch { /* fine */ }
    const art = core.isArt(colors);
    S.art.set(svg, art);
    if (art && !svg.hasAttribute('data-bifrost-art')) svg.setAttribute('data-bifrost-art', '');
    // (an icon in one color with white drawn on it, as Drive's files are: the white is on the color, and goes to
    // base, which reads on Catppuccin's colors in every flavor; text's, light in Mocha, didn't on its pastels. And
    // one in black and white, as Notion's logo, a black N on a white tile: both went to text's color, all one)
    if (!art && (colors.some(core.isColor) || colors.some(core.darkGray)) && colors.some((c) => c[3] !== 0 && core.hueOf(c).L > 0.95 && core.hueOf(c).C < 0.02)) {
      if (!svg.hasAttribute('data-bifrost-duo')) svg.setAttribute('data-bifrost-duo', '');
    }
  }

  // ---------------------------------------------------------------- what's behind something: a picture?
  // An element's background picture is a backdrop (a banner's photo, a pattern: text over it is the page's to
  // color) when it covers half the element or more; an icon in a corner of it is not (SpeechDrop's file cards:
  // a page icon at the bottom right, the file's name over the card, not over the icon). A picture whose size is
  // its own is looked at once it's loaded (both passes again then); until then it may be (null).
  const natural = new Map();   // a picture's address -> [width, height] (null: loading)
  function backdrop(cs, r) {
    const img = cs.backgroundImage;
    const m = /url\(\s*(["']?)(.*?)\1\s*\)/i.exec(img);
    if (!m) return false;
    const size = String(cs.backgroundSize).split(',')[0].trim();
    if (/cover|contain/.test(size)) return true;
    if (!/no-repeat/.test(String(cs.backgroundRepeat).split(',')[0])) return true;
    const area = r.width * r.height;
    if (!area) return false;
    const dims = size.split(/\s+/);
    const len = (v, full) => (/%$/.test(v) ? full * parseFloat(v) / 100 : /px$/.test(v) ? parseFloat(v) : NaN);
    let w = len(dims[0], r.width), h = len(dims[1] || 'auto', r.height);
    if (isNaN(w) || isNaN(h)) {
      const nat = natural.get(m[2]);
      if (nat === undefined && natural.size < 500) {
        natural.set(m[2], null);
        const pic = new win.Image();
        pic.onload = () => {
          natural.set(m[2], [pic.naturalWidth, pic.naturalHeight]);
          if (!S.on) return;
          S.picDone = new WeakSet(); S.fgDone = new WeakSet();
          if (!S.picTimer) S.picTimer = setTimeout(pictureText, 100);
          fgSoon(150);
        };
        pic.onerror = () => natural.set(m[2], [-1, -1]);
        pic.src = m[2];
      }
      if (!nat) return null;
      if (nat[0] < 0) return false;
      // (a picture with no size of its own, an SVG without one: drawn over the whole element)
      if (!nat[0] || !nat[1]) return true;
      if (isNaN(w) && isNaN(h)) { w = nat[0]; h = nat[1]; } else if (isNaN(w)) w = h * nat[0] / nat[1]; else h = w * nat[1] / nat[0];
    }
    return w * h >= area * 0.5;
  }

  // ---------------------------------------------------------------- text over pictures
  // Text right over a picture (a course's banner, a photo behind a headline) keeps the page's own color: it
  // was chosen for that picture, which isn't turned (white letters on a dark banner went dark in Latte). Its
  // color is read with Bifrost's stylesheets out of the way for a moment (no frame is drawn in between), and
  // given back to it by a rule of Bifrost's (data-bifrost-pic). Only text with nothing of its own between it
  // and the picture: a list on a white card over a background photo (Gmail's themes) is the page's as turned.
  function pictureText() {
    S.picTimer = 0;
    if (!S.on) return;
    const want = [];
    for (const sel of S.picSels) {
      let els;
      try { els = document.querySelectorAll(sel); } catch { S.picSels.delete(sel); continue; }
      for (const el of els) {
        if (S.picDone.has(el)) continue;
        // (its box first: what isn't shown has its styles worked out afresh each time they're asked for — Sheets'
        // hidden menus are full of its sheet of icons' rules: a quarter of a second of its first load. Looked at
        // again by the next look, once it's shown)
        const r = el.getBoundingClientRect();
        if (!r.width) continue;
        S.picDone.add(el);
        if (r.width < 120 || r.height < 40) continue;
        const cs = getComputedStyle(el);
        if (!/url\(/i.test(cs.backgroundImage) || backdrop(cs, r) !== true) continue;
        const walk = document.createTreeWalker(el, 4);
        const seen = new Set();
        for (let t = walk.nextNode(), k = 0; t && k < 300; t = walk.nextNode(), k++) {
          const p = t.parentElement;
          if (!p || seen.has(p) || !t.nodeValue.trim()) continue;
          seen.add(p);
          let open = true;
          for (let e = p; e && e !== el; e = e.parentElement) {
            const st = getComputedStyle(e);
            const c = core.parse(st.backgroundColor);
            if ((c && c[3] > 0.5) || st.backgroundImage !== 'none') { open = false; break; }
          }
          if (open) want.push(p);
        }
      }
    }
    ownColors(want);
  }
  // Text given back the page's own color (data-bifrost-pic), read with Bifrost's stylesheets out of the way.
  function ownColors(want) {
    if (!want.length) return;
    // (a copy: adoptedStyleSheets is the document's own list, the same one each time it's read, so what was read
    // of it was what it's set to next — Bifrost's stylesheets never came back, and the page was in its own colors
    // till they were put in again, up to ten seconds later)
    let cur;
    try { cur = [...document.adoptedStyleSheets]; } catch { return; }
    const colors = [];
    try {
      document.adoptedStyleSheets = cur.filter((x) => !S.ours.has(x));
      for (const e of want) colors.push(getComputedStyle(e).color);
    } finally { try { document.adoptedStyleSheets = cur; } catch { /* fine */ } }
    let added = false;
    want.forEach((e, i) => {
      const c = core.parse(colors[i]);
      if (!c) return;
      const v = c.join(',');
      if (!S.picColors.has(v)) { S.picColors.set(v, `:where([data-bifrost-pic="${v}"]){color:${core.format(c)}!important}`); added = true; }
      if (e.getAttribute('data-bifrost-pic') !== v) e.setAttribute('data-bifrost-pic', v);
      if (e.hasAttribute('data-bifrost-fg')) e.removeAttribute('data-bifrost-fg');
    });
    if (added) writeBases();
  }

  // ---------------------------------------------------------------- text over a picture beside it
  // Text drawn over a picture that isn't its own background (Apple's headlines: the photo an <img> in another
  // part of the tile, laid under the text): the page's own color too, as pictureText gives it. Turned as text on
  // the page's background, Apple's went light on its light photos. Text whose first line has a big picture (an
  // <img>, a <video>) under its middle, before anything with a background of its own, the text itself on top
  // there. (Its line, not its element's box: a paragraph's box goes on under a picture floated beside it, and
  // Wikipedia's first paragraphs, beside its photo, were given their own dark gray on Mocha's base.) Only what's
  // in view can be told (what's under a point is what's drawn there): the rest once it's scrolled to.
  function overPictures() {
    S.overTimer = 0;
    S.overPending = false;
    if (!S.on || !document.body) return;
    const pics = [];
    for (const p of document.querySelectorAll('img,video')) {
      if (pics.length >= 80) break;
      const r = p.getBoundingClientRect();
      if (r.width < 200 || r.height < 100) continue;
      // (one that shows: not a carousel's slide out of sight)
      const st = getComputedStyle(p);
      if (st.visibility !== 'visible' || parseFloat(st.opacity) < 0.5) continue;
      pics.push([p, r]);
    }
    if (!pics.length) return;
    const W = win.innerWidth, H = win.innerHeight;
    const want = [];
    const walk = document.createTreeWalker(document.body, 4);
    let n = 0, tests = 0;
    for (let t = walk.nextNode(); t && n < 3000 && tests < 200; t = walk.nextNode()) {
      const el = t.parentElement;
      if (!el || S.overDone.has(el) || !t.nodeValue.trim()) continue;
      n++;
      let r = null;
      try { const range = document.createRange(); range.selectNodeContents(t); r = range.getClientRects()[0] || null; } catch { r = null; }
      if (!r || !r.width || !r.height) continue;
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let hit = pics.find(([p, pr]) => cx >= pr.left && cx <= pr.right && cy >= pr.top && cy <= pr.bottom && !el.contains(p) && !p.contains(el));
      // (a picture in what has the background the text is on, if anything up from it has one: Microsoft's
      // "Business" is on its switch's own background, in a web component, and the photo is under that)
      if (hit) { const at = backdropEl(win, core, t); if (at) hit = pics.find(([p, pr]) => cx >= pr.left && cx <= pr.right && cy >= pr.top && cy <= pr.bottom && !el.contains(p) && !p.contains(el) && holdsFlat(at, p)); }
      if (!hit) { S.overDone.add(el); continue; }
      if (cx < 0 || cy < 0 || cx >= W || cy >= H) { S.overPending = true; continue; }
      S.overDone.add(el);
      if (el.hasAttribute('data-bifrost-pic') || el.closest('[data-bifrost-art]')) continue;
      // (text on a background of its own, a button's: on that, not on the picture)
      const own = core.parse(getComputedStyle(el).backgroundColor);
      if (own && own[3] >= 0.5) continue;
      tests++;
      // (the text on top there, and the picture under it: not one under the picture, nor one beside it whose
      // point is the picture's; Apple's tiles each have a link laid over all of it)
      if (pictureAt(win, core, el, cx, cy, hit[0])) want.push(el);
    }
    ownColors(want);
  }
  function overSoon(ms) { if (!S.overTimer && S.on) S.overTimer = setTimeout(overPictures, ms); }


  // ---------------------------------------------------------------- what still doesn't read
  // Text (and one-color SVG icons) that the turned colors left too close to what's behind them: white letters or
  // a glyph on a button whose color Catppuccin's makes lighter (Latte: white on its blue went dark on dark), a
  // color and a background from rules Bifrost couldn't connect, turned the same way. Each is given base's color
  // or text's, whichever reads on what's behind it (data-bifrost-fg). Looked at once the page is drawn, and for
  // what's added to it.
  const FG_MAX = 3000;
  function fgSoon(ms) { if (!S.fgTimer && S.on) S.fgTimer = setTimeout(contrastPass, ms); }
  function contrastPass() {
    S.fgTimer = 0;
    if (!S.on || !document.body) return;
    const t0 = performance.now();
    try { overPictures(); } catch { /* fine */ }
    const P = S.P;
    const memo = new Map();
    // What's behind an element: the first background of its own or an ancestor's (a gradient's first color);
    // null for a picture that covers it (text over one is the page's: pictureText), not for an icon in a corner.
    const behind = (el) => {
      const path = [];
      let out = P.rgb.base;
      for (let e = el, k = 0; e && k < 60; e = e.parentElement || (e.parentNode && e.parentNode.host) || null, k++) {
        if (memo.has(e)) { out = memo.get(e); break; }
        path.push(e);
        const cs = getComputedStyle(e);
        const img = cs.backgroundImage;
        if (img && img !== 'none') {
          // (one not loaded yet, whose size is its own: as a picture, till it is)
          if (/url\(/i.test(img) && backdrop(cs, e.getBoundingClientRect()) !== false) { out = null; break; }
          const m = /(?:rgba?|hsla?)\([^)]*\)/i.exec(img);
          const g = m && core.parse(m[0]);
          if (g && g[3] >= 0.5) { out = g; break; }
        }
        const c = core.parse(cs.backgroundColor);
        if (c && c[3] >= 0.5) { out = c; break; }
      }
      for (const e of path) memo.set(e, out);
      return out;
    };
    // (the color that reads where this doesn't: 'base' or 'text'; null when it reads, or neither would better)
    const low = (fg, bg) => {
      const a = fg[3] == null ? 1 : fg[3];
      if (a < 0.5) return null;
      const seen = [0, 1, 2].map((i) => fg[i] * a + bg[i] * (1 - a));
      const yb = core.lum(bg);
      const now = core.ratio(core.lum(seen), yb);
      if (now >= 2.4) return null;
      const rb = core.ratio(P.yBase, yb), rt = core.ratio(P.yText, yb);
      if (Math.max(rb, rt) < now + 1.5) return null;
      return rb > rt ? 'base' : 'text';
    };
    // (marked once all's read: a mark between two reads had the page's styles worked out again for the second)
    const fixes = [];
    const fix = (el, fg, bg) => {
      const k = low(fg, bg);
      if (k && el.getAttribute('data-bifrost-fg') !== k) fixes.push([el, k]);
    };
    let n = 0;
    const walk = document.createTreeWalker(document.body, 4);
    const done = S.fgDone;
    for (let t = walk.nextNode(); t && n < FG_MAX; t = walk.nextNode()) {
      const el = t.parentElement;
      if (!el || done.has(el) || !t.nodeValue.trim()) continue;
      // (not shown, a menu's: looked at once it is — what isn't shown has its styles worked out afresh each time)
      if (!el.getClientRects().length && !(el.parentElement && el.parentElement.getClientRects().length)) continue;
      done.add(el);
      n++;
      if (el.closest('[data-bifrost-pic],[data-bifrost-art]')) continue;
      const fg = core.parse(getComputedStyle(el).color);
      const bg = fg && behind(el);
      if (bg) fix(el, fg, bg);
    }
    for (const [el, k] of fixes) el.setAttribute('data-bifrost-fg', k);
    const svgs = [];
    for (const svg of document.querySelectorAll('svg')) {
      if (n >= FG_MAX || svgs.length >= 400) break;
      if (done.has(svg) || svg.hasAttribute('data-bifrost-art')) continue;
      if (!svg.getClientRects().length) continue;
      done.add(svg);
      n++;
      // (an icon drawn in one color: every shape the same fill, and no stroke or <use> or text in another: Notion's
      // logo, a white tile with its N drawn otherwise, was taken for one in its white and blended into the page)
      let fill = '';
      let one = true;
      for (const e of svg.querySelectorAll('path,circle,rect,polygon,ellipse,polyline,line,use,text')) {
        const st = getComputedStyle(e);
        for (const [f, op] of [[st.fill, st.fillOpacity], [st.stroke, st.strokeOpacity]]) {
          if (!f || f === 'none' || parseFloat(op) === 0) continue;
          if (fill && f !== fill) { one = false; break; }
          fill = f;
        }
        if (!one) break;
      }
      if (!one || !fill) continue;
      const fg = core.parse(fill);
      const bg = fg && behind(svg.parentElement || svg);
      if (bg) svgs.push([svg, fg, bg]);
    }
    // How each looked on the page as it was (read with Bifrost's stylesheets out of the way for a moment, as
    // pictureText does): one that blended into what's behind it is a piece of the page drawn in SVG, not an icon
    // (Classroom's rounded corner, in its page's white over a white card; turned as an icon's, it went light on
    // Mocha's base): it's given what's behind it now, to blend in still (data-bifrost-blend). One that read and
    // doesn't now gets base's color or text's (data-bifrost-fg).
    if (svgs.length) {
      let cur = null;
      const was = [], duos = [];
      try {
        // (a copy, as in pictureText)
        cur = [...document.adoptedStyleSheets];
        document.adoptedStyleSheets = cur.filter((x) => !S.ours.has(x));
        for (const [svg] of svgs) {
          // (in one color as the page has it, too: one in two, turned to one, isn't one to blend in)
          let own = '', oneOwn = true;
          const paints = [];
          for (const e of svg.querySelectorAll('path,circle,rect,polygon,ellipse,polyline,line,use,text')) {
            const st = getComputedStyle(e);
            for (const [f, op] of [[st.fill, st.fillOpacity], [st.stroke, st.strokeOpacity]]) {
              if (!f || f === 'none' || parseFloat(op) === 0) continue;
              if (own && f !== own) oneOwn = false;
              own = f;
              if (paints.length < 40) paints.push(f);
            }
          }
          // (white drawn with a dark color, the white given as fill="#fff" and the dark another way — Notion's logo,
          // its N in currentColor: both went to text's color, one flat tile — is two-tone, as artIn finds by its
          // attributes: its white to base)
          if (!oneOwn && !svg.hasAttribute('data-bifrost-duo') && svg.querySelector(duoWhite())) {
            const ps = paints.map((f) => core.parse(f)).filter((c) => c && c[3] >= 0.5);
            const white = (c) => core.hueOf(c).L > 0.95 && core.hueOf(c).C < 0.02;
            if (ps.some(white) && ps.some((c) => !white(c) && core.hueOf(c).L < 0.6)) duos.push(svg);
          }
          const shape = svg.querySelector('path,circle,rect,polygon,ellipse');
          const fg = oneOwn && shape && core.parse(getComputedStyle(shape).fill);
          let bg = [255, 255, 255, 1];
          for (let e = svg.parentElement, k = 0; e && k < 60; e = e.parentElement, k++) {
            const c = core.parse(getComputedStyle(e).backgroundColor);
            if (c && c[3] >= 0.5) { bg = c; break; }
          }
          was.push(fg && fg[3] >= 0.5 ? core.ratio(core.lum(fg), core.lum(bg)) : null);
        }
      } catch { /* fine */ } finally { if (cur) try { document.adoptedStyleSheets = cur; } catch { /* fine */ } }
      for (const d of duos) d.setAttribute('data-bifrost-duo', '');
      let added = false;
      svgs.forEach(([svg, fg, bg], i) => {
        const r = was[i];
        if (r == null) return;
        if (r < 1.25) {
          if (core.ratio(core.lum(fg), core.lum(bg)) < 1.25) return;
          const v = [bg[0], bg[1], bg[2]].map(Math.round).join(',');
          const key = 'blend\u0001' + v;
          if (!S.picColors.has(key)) { S.picColors.set(key, `:where(svg[data-bifrost-blend="${v}"] :is(path,circle,rect,polygon,ellipse,use)){fill:rgb(${v})!important}`); added = true; }
          if (svg.getAttribute('data-bifrost-blend') !== v) svg.setAttribute('data-bifrost-blend', v);
          return;
        }
        const k = r >= 1.6 && low(fg, bg);
        if (k && svg.getAttribute('data-bifrost-fg') !== k) svg.setAttribute('data-bifrost-fg', k);
      });
      if (added) writeBases();
    }
    S.stats.ms += performance.now() - t0;
  }

  // ---------------------------------------------------------------- icons that are pictures
  // A picture (a background's, an <img>'s) that's an icon drawn in one gray on nothing (a black glyph, as Google
  // draws most of theirs) doesn't show on Catppuccin's dark base: the main process reads it (without your
  // cookies) and, if it's that, gives it back in text's colors (web-styles.js iconFetch). Until then, and for
  // anything else (a photo, a logo), it's as it is.
  // (what a picture's url() becomes: url("data:…"), or, for a big one — Google's sheet of icons is 800 KB, in some
  // fifty rules — a variable on the root that has it, said once: var(--bifrost-icon-1))
  const ICONS_MAX = 600;
  const ICON_BIG = 32768;
  const mayBeIcon = (href) => !!href && href.length <= 200000 && /^(https?:|data:image\/(png|jpe?g|gif|webp|svg\+xml)[;,])/i.test(href);
  function iconIn(e, data) {
    if (data.length > ICON_BIG) {
      const name = '--bifrost-icon-' + ++S.iconN;
      const rule = `:root{${name}:url("${data.replace(/["\\\n\r]/g, '')}")}`;
      S.iconVars.set(name, rule);
      try { S.docBase.insertRule(rule, S.docBase.cssRules.length); } catch { /* fine */ }
      e.data = 'var(' + name + ')';
    } else e.data = 'url("' + data + '")';
    S.iconGen++;
  }
  // (a stylesheet about to be written: which of its pictures the main process knows already, on an earlier page, to be
  // icons or not, asked for together, at once. It's written once then, not again a moment later with its icons in, and
  // the page isn't drawn with them black first.)
  function iconsNow(hrefs) {
    if (!env.iconsNow || S.icons.size >= ICONS_MAX) return;
    const ask = [...hrefs].filter((h) => mayBeIcon(h) && !S.icons.has(h)).slice(0, ICONS_MAX - S.icons.size);
    const got = ask.length ? env.iconsNow(ask) : null;
    if (!Array.isArray(got)) return;
    ask.forEach((href, i) => {
      const data = got[i];
      if (data === undefined || data === 'here') return;
      const e = { data: null };
      S.icons.set(href, e);
      if (data) iconIn(e, data);
    });
  }
  function iconOf(href) {
    if (!mayBeIcon(href)) return null;
    let e = S.icons.get(href);
    if (e) return e.data;
    if (S.icons.size >= ICONS_MAX || !env.icon) return null;
    e = { data: null };
    S.icons.set(href, e);
    const icons = S.icons;
    env.icon(href, S.cfg && S.cfg.key).then((data) => (data === 'here' && S.P ? pictureHere(win, href).then((p) => (p && S.P && core.recolorIcon(S.P, p.px, p.w, p.h) ? p.data() : null)) : data)).then((data) => {
      if (!data || data === 'here' || !S.on || S.icons !== icons) return;
      iconIn(e, data);
      (S.iconsIn || (S.iconsIn = new Set())).add(href);
      // (all the icons that come in together: the page's stylesheets that use one of them written once again —
      // only those: Docs' big one was written again for each handful of its icons, its sheet of icons' rules)
      if (!S.iconTimer) S.iconTimer = setTimeout(() => {
        S.iconTimer = 0;
        const arrived = S.iconsIn || new Set();
        S.iconsIn = null;
        if (!S.on) return;
        const uses = (src) => !src.hrefs ? src.text.indexOf('url(') >= 0 : [...arrived].some((h) => src.hrefs.has(h));
        eachScope((sc) => {
          for (const sh of sc.list) { const src = S.sources.get(sh); if (src && src.text && uses(src)) S.dirty.add(src); }
          try { for (const el of sc.root.querySelectorAll('[style*="url("]')) { S.seen.delete(el); inline(el); } } catch { /* none */ }
        });
        for (const [src, rule] of [...S.imgRules]) if (rule === null) imgRule(src);
        flush();
      }, 120);
    }, () => {});
    return null;
  }
  S.iconOf = iconOf;
  // (an icon's size, at three times its size on the screen: bigger, a picture — a photo of a product, which was
  // downloaded again by the main process to be looked at; or a picture of words, as wide as a name or wider, no
  // taller than a heading: Drive's "Google Drive" by its mark, 966x156, Gmail's name by its M, its gray dim on
  // the dark base. Not a JPEG: a photo, never see-through)
  const IMG_ICON = 256, IMG_WORDS = 320;
  function imgIcon(img) {
    const src = img.getAttribute('src');
    if (!src || S.imgRules.has(src) || /\.jpe?g(?:[?#]|$)|^data:image\/jpe?g/i.test(src)) return;
    const look = () => {
      if (S.imgRules.has(src) || img.getAttribute('src') !== src) return;
      const w = img.naturalWidth, h = img.naturalHeight;
      if (!w || !h || !((w <= IMG_ICON && h <= IMG_ICON) || (h <= IMG_WORDS && w >= h * 2 && w <= IMG_WORDS * 8))) return;
      S.imgRules.set(src, null);
      S.imgHref.set(src, img.currentSrc || img.src);
      imgRule(src);
    };
    if (img.complete) look(); else img.addEventListener('load', look, { once: true });
  }
  // (its rule, once the main process has the icon: given by the address in src="", whatever srcset picked)
  function imgRule(src) {
    const data = iconOf(S.imgHref.get(src));
    if (!data) return;
    const rule = `:where(img[src=${cssString(src)}]){content:${data}}`;
    S.imgRules.set(src, rule);
    for (const b of [S.docBase, S.shadowBase]) { try { b.insertRule(rule, b.cssRules.length); } catch { /* fine */ } }
  }
  function added(el) {
    one(el);
    if (el.firstElementChild) { try { for (const e of el.querySelectorAll(PRES_SEL)) one(e); } catch { /* fine */ } }
    if (el.shadowRoot) addShadow(el.shadowRoot);
  }
  function addedAll(root) {
    try { for (const e of root.querySelectorAll(PRES_SEL)) added(e); } catch { /* none */ }
  }

  // A frame this page writes into itself (an <iframe> with no address, or about:blank: Bifrost's page script
  // doesn't run in those): an engine for its document from here, in the same colors (and another for the next
  // document it gets; none once it has an address of its own, whose page has Bifrost's script itself).
  // (an address on this page's own site: another site's frame can't be reached from here, and trying throws)
  const sameOrigin = (src) => { try { return new URL(src, document.baseURI).origin === location.origin; } catch { return false; } };
  function frameIn(f, again = false) {
    const src = (f.getAttribute('src') || '').trim();
    const ours = S.on && !f.hasAttribute('srcdoc') && (!src || /^about:blank$/i.test(src) || /^javascript:/i.test(src));
    let w = null;
    if (ours) { try { w = f.contentWindow; if (!w || !w.document) w = null; } catch { w = null; } }
    // A frame of this site with an address of its own that Bifrost's script didn't run in: its page touched it
    // before it loaded (as Docs does its "Open a file" picker's frame, and reCAPTCHA its box on Google's pages),
    // which made Chromium make the window of its first, empty page then; the page it loads from this site keeps
    // that window, as HTML says, and Electron runs no page script for it. The picker was left in its own light
    // colors, on Docs in Catppuccin's. Once it's loaded: an engine for it from here, as for a frame this page
    // writes itself. (One from another site can't be reached from here; nor needs to be: it has a window of its own.)
    else if (S.on && src && !f.hasAttribute('srcdoc') && sameOrigin(src)) {
      try {
        const cw = f.contentWindow;
        if (cw && cw.document && /^https?:$/.test(cw.location.protocol) && cw.document.readyState !== 'loading' && !cw.__bifrostRecolorStarted) w = cw;
      } catch { w = null; }
    }
    // (its load: what the page wrote into it is all there, in a document document.open() started over, which
    // drops what listened to it: an engine anew)
    if (!S.kidHeard.has(f)) { S.kidHeard.add(f); f.addEventListener('load', () => { if (S.on) frameIn(f, true); }); }
    const had = kidOf.get(f);
    if (had && had.win === w && !again) { had.engine.setConfig(S.cfg); return; }
    if (had) { try { had.engine.setConfig(null); } catch { /* its document went */ } kidOf.delete(f); }
    if (!w) return;
    let engine;
    try { engine = makeEngine(core, w, { main: false, cssNow: env.cssNow, cssNowMany: env.cssNowMany, css: env.css, irGet: env.irGet, irPut: env.irPut, icon: env.icon, iconsNow: env.iconsNow, pageWorld: null }); } catch { return; }
    kidOf.set(f, { win: w, engine });
    S.kids.push(new WeakRef(f));
    try { engine.setConfig(S.cfg); } catch { /* its document went */ }
  }
  function eachKid(fn) {
    S.kids = S.kids.filter((r) => { const f = r.deref(); const k = f && kidOf.get(f); if (k) { try { fn(k, f); } catch { /* gone */ } } return !!k; });
  }
  // Every style="" with a variable in it again (a variable turned out to be used for a color), or every one.
  function reinline(all) {
    eachScope((sc) => { try { for (const e of sc.root.querySelectorAll(all ? '[style]' : '[style*="--"]')) { S.seen.delete(e); inline(e); } } catch { /* none */ } });
  }

  function onMutations(sc, records) {
    if (!S.on) return;
    let sheets = false;
    const fresh = new Set();
    for (const r of records) {
      const t = r.target;
      if (r.type === 'attributes') {
        const a = r.attributeName;
        if (a === 'style') inline(t);
        else if (a === 'src') { if (t.localName === 'img') imgIcon(t); }
        else if (a === 'media' || a === 'disabled' || a === 'rel' || a === 'href') { if (t.localName === 'link' || t.localName === 'style') sheets = true; }
        else presentational(t, a);
        continue;
      }
      if (r.type === 'characterData' || (t && t.localName === 'style')) { sheets = true; continue; }
      const put = r.addedNodes, gone = sheets ? [] : r.removedNodes;
      for (let i = 0, n = put.length; i < n; i++) { const node = put[i]; if (node.nodeType === 1) fresh.add(node); }
      for (let i = 0, n = gone.length; i < n; i++) if (gone[i].localName === 'style' || gone[i].localName === 'link') { sheets = true; break; }
    }
    // (a page as it's read is a record for every element of it: only the outermost of those are looked through, not each
    // one's insides again for all that it's in)
    for (const node of fresh) {
      if (fresh.has(node.parentNode)) { if (node.shadowRoot) addShadow(node.shadowRoot); continue; }
      const ln = node.localName;
      if (ln === 'style' || ln === 'link' || (node.firstElementChild && node.querySelector('style,link'))) { sheets = true; watchIn(sc, node); }
      added(node);
    }
    if (sheets) update(sc); else flush();
    if (S.domReady) fgSoon(1200);
  }

  // ---------------------------------------------------------------- the base: what's under it all
  const rgbOf = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const fade = (hex, a) => core.format([...rgbOf(hex), a]);
  function baseText(doc) {
    const P = S.P, c = (k) => P.palette[k];
    let s = '';
    if (doc) {
      s += `:where(:root){color-scheme:${P.dark ? 'dark' : 'light'};accent-color:${c('mauve')}}`;
      s += `:where(html){color:${c('text')}${S.canvas ? ';background-color:' + c('base') : ''}}`;
      s += `:where(a:any-link){color:${c('blue')}}`;
      s += `:where(mark){background-color:${fade(c('yellow'), P.dark ? 0.3 : 0.35)};color:${c('text')}}`;
      // (a frame's own border is drawn in the text's color: light, now)
      s += `:where(iframe){border-color:${c('surface1')}}`;
    }
    s += `::selection{background-color:${fade(c('mauve'), P.dark ? 0.32 : 0.25)};color:${c('text')}}`;
    for (const [p, t] of INLINE) s += `:where([data-bifrost-c~="${t}"]){${p}:var(--bifrost-c-${t})!important}`;
    for (const r of S.attrRules.values()) if (r) s += r;
    for (const r of S.imgRules.values()) if (r) s += r;
    if (doc) for (const r of S.picColors.values()) s += r;
    if (doc) for (const r of S.iconVars.values()) s += r;
    // (white on an icon's one color: base; and what still didn't read, contrastPass)
    s += `:where([data-bifrost-duo]) :is(${duoWhite()}){fill:${c('base')}}`;
    for (const k of ['base', 'text']) s += `:where([data-bifrost-fg="${k}"]){color:${c(k)}!important}:where(svg[data-bifrost-fg="${k}"] :is(path,circle,rect,polygon,ellipse,use,text):not([fill="none" i])){fill:${c(k)}!important}`;
    return s;
  }
  function writeBases() {
    try { S.docBase.replaceSync(baseText(true)); } catch { /* fine */ }
    try { S.shadowBase.replaceSync(baseText(false)); } catch { /* fine */ }
  }

  // ---------------------------------------------------------------- while the page loads
  // Until its stylesheets have been turned (those it has by the time its document is read), the page's
  // background is Catppuccin's: no white flash. Stylesheets that load are turned in the frame they arrive in
  // (before it's drawn), from the browser's own animation frame.
  function kick() { if (!S.raf && S.on && (S.pendingLinks.size || S.cover)) S.raf = requestAnimationFrame(tick); }
  function tick() {
    S.raf = 0;
    if (!S.on) return;
    let changed = false;
    for (const l of S.pendingLinks) if (l.sheet || !l.isConnected) { S.pendingLinks.delete(l); changed = true; }
    if (changed) update();
    if (S.cover && S.domReady && !S.pendingLinks.size && !S.xoPending) uncover();
    kick();
  }
  function uncover() {
    if (!S.cover) return;
    S.cover = null;
    const sc = S.scopes.get(document);
    if (sc) arrange(sc);
    // A page that has no background of its own (the browser's white): Catppuccin's base under it.
    try {
      const none = (el) => { if (!el) return true; const cs = getComputedStyle(el); return cs.backgroundImage === 'none' && /^(transparent|rgba\(0, 0, 0, 0\))$/.test(cs.backgroundColor); };
      if (none(document.documentElement) && none(document.body)) { S.canvas = true; writeBases(); }
    } catch { /* not laid out */ }
  }

  // ---------------------------------------------------------------- the page's own world
  // Styles a page's scripts add as it runs (insertRule and the like: CSS-in-JS), stylesheets it adopts, and
  // shadow roots it opens are told to this world (an event on the document, once per turn of the page's
  // script; a shadow root's, on its host) so they're turned before they're drawn.
  function hooks() {
    if (S.hooked || !env.pageWorld) return;
    S.hooked = true;
    try {
      env.pageWorld(() => {
          let queued = false;
          const ping = () => { if (queued) return; queued = true; queueMicrotask(() => { queued = false; try { document.dispatchEvent(new Event('bifrost-recolor-css')); } catch { /* gone */ } }); };
          const wrap = (proto, name) => {
            const d = proto && Object.getOwnPropertyDescriptor(proto, name);
            if (!d || typeof d.value !== 'function') return;
            const f = d.value;
            const w = { [name](...a) { const r = Reflect.apply(f, this, a); ping(); return r; } }[name];
            try { Object.defineProperty(proto, name, { ...d, value: w }); } catch { /* sealed */ }
          };
          for (const n of ['insertRule', 'deleteRule', 'addRule', 'removeRule', 'replaceSync']) wrap(CSSStyleSheet.prototype, n);
          if (window.CSSGroupingRule) { wrap(CSSGroupingRule.prototype, 'insertRule'); wrap(CSSGroupingRule.prototype, 'deleteRule'); }
          const rd = Object.getOwnPropertyDescriptor(CSSStyleSheet.prototype, 'replace');
          if (rd && typeof rd.value === 'function') {
            const f = rd.value;
            try { Object.defineProperty(CSSStyleSheet.prototype, 'replace', { ...rd, value: { replace(...a) { const p = Reflect.apply(f, this, a); Promise.resolve(p).then(ping, () => {}); return p; } }.replace }); } catch { /* sealed */ }
          }
          for (const proto of [Document.prototype, window.ShadowRoot && ShadowRoot.prototype]) {
            const d = proto && Object.getOwnPropertyDescriptor(proto, 'adoptedStyleSheets');
            if (d && d.set) { const set = d.set; try { Object.defineProperty(proto, 'adoptedStyleSheets', { ...d, set(v) { set.call(this, v); ping(); } }); } catch { /* sealed */ } }
          }
          const as = Element.prototype.attachShadow;
          if (typeof as === 'function') {
            const w = { attachShadow(...a) {
              const r = Reflect.apply(as, this, a);
              const host = this;
              if (r && a[0] && a[0].mode === 'open') queueMicrotask(() => { try { host.dispatchEvent(new Event('bifrost-recolor-shadow', { bubbles: true, composed: true })); } catch { /* gone */ } });
              return r;
            } }.attachShadow;
            try { Object.defineProperty(Element.prototype, 'attachShadow', { value: w, writable: true, configurable: true }); } catch { /* sealed */ }
          }
      });
    } catch { /* no page world */ }
  }
  function listen() {
    if (S.listening) return;
    S.listening = true;
    document.addEventListener('bifrost-recolor-css', () => { if (S.on) update(); }, true);
    document.addEventListener('bifrost-recolor-shadow', (e) => {
      if (!S.on) return;
      const host = e.composedPath()[0];
      if (host && host.shadowRoot) addShadow(host.shadowRoot);
    }, true);
    document.addEventListener('load', (e) => {
      const t = e.target;
      if (!S.on || !t) return;
      if (t.localName === 'link') { S.pendingLinks.delete(t); update(); return; }
      // (a big picture in: what's over it is looked at again)
      if (t.localName === 'img' && t.naturalWidth >= 200) { S.overDone = new WeakSet(); overSoon(150); }
    }, true);
    win.addEventListener('scroll', () => { if (S.on && S.overPending) overSoon(250); }, { capture: true, passive: true });
    // (a click may show what wasn't, a menu: its text looked at, contrastPass, which leaves what isn't shown)
    win.addEventListener('pointerup', () => { if (S.on && S.domReady) fgSoon(450); }, { capture: true, passive: true });
    const ready = () => {
      S.domReady = true;
      if (!S.on) return;
      update();
      // (web components with shadow roots written into the page itself)
      findShadows();
      kick();
      setTimeout(() => { if (S.on && S.cover) uncover(); }, 2500);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready, { once: true });
    else ready();
    win.addEventListener('load', () => { if (S.on) { update(); if (S.cover) uncover(); } }, { once: true });
    // (and now and then, for what nothing says changed: a stylesheet's address changed, an item pushed onto
    // adoptedStyleSheets)
    let n = 0;
    const poll = () => {
      if (!S.on && !env.main) return;   // (a frame's engine, done with: there's a new one, or none)
      if (S.on && document.visibilityState === 'visible') update();
      setTimeout(poll, ++n < 15 ? 2000 : 10000);
    };
    setTimeout(poll, 2000);
  }

  // ---------------------------------------------------------------- on, off, other colors
  function start(cfg) {
    S.on = true;
    S.cfg = cfg;
    S.P = core.prepare(cfg.palette);
    hearFiles();
    S.docBase = new CSSStyleSheet({ media: 'screen' });
    S.shadowBase = new CSSStyleSheet({ media: 'screen' });
    S.ours.add(S.docBase);
    S.ours.add(S.shadowBase);
    writeBases();
    if (document.readyState !== 'loading') S.domReady = true;
    if (!S.domReady) {
      S.cover = new CSSStyleSheet({ media: 'screen' });
      try { S.cover.replaceSync(`html{background-color:${cfg.palette.base}!important;color:${cfg.palette.text}}`); } catch { /* fine */ }
      S.ours.add(S.cover);
    }
    const sc = scopeFor(document);
    arrange(sc);
    hooks();
    if (document.documentElement) addedAll(document);
    update();
    // (turned on in a page that's there already: its web components' shadow roots)
    if (S.domReady) findShadows();
    listen();
    kick();
  }
  function findShadows() {
    try { for (const e of document.querySelectorAll('*')) if (e.shadowRoot) addShadow(e.shadowRoot); } catch { /* fine */ }
  }
  function stop() {
    S.on = false;
    eachKid((k, f) => { k.engine.setConfig(null); kidOf.delete(f); });
    S.kids = [];
    if (S.raf) { cancelAnimationFrame(S.raf); S.raf = 0; }
    eachScope((sc) => {
      try { sc.mo.disconnect(); } catch { /* fine */ }
      try { sc.root.adoptedStyleSheets = sc.root.adoptedStyleSheets.filter((x) => !S.ours.has(x)); } catch { /* fine */ }
      try {
        for (const e of sc.root.querySelectorAll('[data-bifrost-c]')) {
          const had = S.applied.get(e);
          if (had) for (const k of had.keys()) e.style.removeProperty(k);
          e.removeAttribute('data-bifrost-c');
        }
      } catch { /* fine */ }
    });
    Object.assign(S, {
      cfg: null, P: null, roots: [], scopes: new WeakMap(), sources: new WeakMap(), live: new Set(), codes: new Map(), defSources: new Map(),
      dirty: new Set(), twinDirty: new Set(), seen: new WeakMap(), applied: new WeakMap(), attrRules: new Map(), pendingLinks: new Set(), cover: null, canvas: false,
      icons: new Map(), imgRules: new Map(), imgHref: new Map(), art: new WeakMap(), used: new Map(), toPut: new Map(), readings: new Map(),
      picSels: new Set(), picDone: new WeakSet(), picColors: new Map(), fgDone: new WeakSet(), overDone: new WeakSet(), overPending: false,
    });
    if (S.overTimer) { clearTimeout(S.overTimer); S.overTimer = 0; }
    if (S.fgTimer) { clearTimeout(S.fgTimer); S.fgTimer = 0; }
    try { for (const e of document.querySelectorAll('[data-bifrost-fg],[data-bifrost-duo],[data-bifrost-art],[data-bifrost-blend]')) { e.removeAttribute('data-bifrost-fg'); e.removeAttribute('data-bifrost-duo'); e.removeAttribute('data-bifrost-art'); e.removeAttribute('data-bifrost-blend'); } } catch { /* fine */ }
    if (S.picTimer) { clearTimeout(S.picTimer); S.picTimer = 0; }
    try { for (const e of document.querySelectorAll('[data-bifrost-pic]')) e.removeAttribute('data-bifrost-pic'); } catch { /* fine */ }
  }
  function setConfig(cfg) {
    if (!cfg || !cfg.palette) { if (S.on) stop(); return; }
    if (!S.on) { start(cfg); return; }
    if (S.cfg && S.cfg.key === cfg.key) return;
    S.cfg = cfg;
    S.P = core.prepare(cfg.palette);
    S.attrRules.clear();
    // (icons are made for a palette: asked for again; and what reads on what is looked at again)
    S.icons = new Map();
    S.iconVars = new Map();
    S.imgRules = new Map();
    S.fgDone = new WeakSet();
    try { for (const e of document.querySelectorAll('[data-bifrost-fg],[data-bifrost-blend]')) { e.removeAttribute('data-bifrost-fg'); e.removeAttribute('data-bifrost-blend'); } } catch { /* fine */ }
    for (const k of [...S.picColors.keys()]) if (k.startsWith('blend\u0001')) S.picColors.delete(k);
    fgSoon(800);
    S.seen = new WeakMap();
    eachScope((sc) => { for (const sh of sc.list) { const src = S.sources.get(sh); if (src) S.dirty.add(src); } });
    writeBases();
    eachScope((sc) => { try { for (const e of sc.root.querySelectorAll(PRES_SEL)) added(e); } catch { /* none */ } });
    flush();
    eachKid((k) => k.engine.setConfig(cfg));
  }

  return {
    setConfig, stats: S.stats, on: () => S.on,
    arrange: () => { if (S.on) { const sc = S.scopes.get(document); if (sc) arrange(sc); } },
    ours: (sh) => S.ours.has(sh),
  };
}
