/* Bifrost — the launcher's answers: sums, percentages, unit conversions and number bases, worked out as you
   type ("12*7.5", "15% of 240", "2^10", "sqrt(2)", "5 km to mi", "72 f in c", "1.5 gb in mb", "255 to hex",
   "0xff"). A small parser of its own: nothing typed is ever run as code. answer(text) is null for anything that
   isn't one: a plain number, a date, a phone number, words. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WBCalc = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ------------------------------------------------------------------ units
  // Each name: its kind and what one of it is in that kind's base unit (m, kg, l, m², m/s, s, byte, rad).
  // Temperatures convert through kelvin with their own functions.
  const U = Object.create(null);
  function unit(kind, factor, names) { const [sym] = names; for (const n of names) U[n] = { kind, factor, sym }; }
  unit('length', 1e-9, ['nm', 'nanometer', 'nanometers', 'nanometre', 'nanometres']);
  unit('length', 1e-6, ['µm', 'um', 'micrometer', 'micrometers', 'micron', 'microns']);
  unit('length', 1e-3, ['mm', 'millimeter', 'millimeters', 'millimetre', 'millimetres']);
  unit('length', 1e-2, ['cm', 'centimeter', 'centimeters', 'centimetre', 'centimetres']);
  unit('length', 1, ['m', 'meter', 'meters', 'metre', 'metres']);
  unit('length', 1e3, ['km', 'kilometer', 'kilometers', 'kilometre', 'kilometres']);
  unit('length', 0.0254, ['in', 'inch', 'inches']);
  unit('length', 0.3048, ['ft', 'foot', 'feet']);
  unit('length', 0.9144, ['yd', 'yard', 'yards']);
  unit('length', 1609.344, ['mi', 'mile', 'miles']);
  unit('length', 1852, ['nmi', 'nautical']);
  unit('mass', 1e-6, ['mg', 'milligram', 'milligrams']);
  unit('mass', 1e-3, ['g', 'gram', 'grams', 'gramme', 'grammes']);
  unit('mass', 1, ['kg', 'kilo', 'kilos', 'kilogram', 'kilograms']);
  unit('mass', 1e3, ['t', 'tonne', 'tonnes', 'ton', 'tons']);
  unit('mass', 0.028349523125, ['oz', 'ounce', 'ounces']);
  unit('mass', 0.45359237, ['lb', 'lbs', 'pound', 'pounds']);
  unit('mass', 6.35029318, ['st', 'stone', 'stones']);
  unit('volume', 1e-3, ['ml', 'milliliter', 'milliliters', 'millilitre', 'millilitres']);
  unit('volume', 1e-2, ['cl', 'centiliter', 'centiliters', 'centilitre', 'centilitres']);
  unit('volume', 0.1, ['dl', 'deciliter', 'deciliters', 'decilitre', 'decilitres']);
  unit('volume', 1, ['l', 'liter', 'liters', 'litre', 'litres']);
  unit('volume', 1e3, ['m3', 'm³']);
  unit('volume', 0.00492892159375, ['tsp', 'teaspoon', 'teaspoons']);
  unit('volume', 0.01478676478125, ['tbsp', 'tablespoon', 'tablespoons']);
  unit('volume', 0.0295735295625, ['floz']);
  unit('volume', 0.2365882365, ['cup', 'cups']);
  unit('volume', 0.473176473, ['pt', 'pint', 'pints']);
  unit('volume', 0.946352946, ['qt', 'quart', 'quarts']);
  unit('volume', 3.785411784, ['gal', 'gallon', 'gallons']);
  unit('area', 1e-6, ['mm2', 'mm²']);
  unit('area', 1e-4, ['cm2', 'cm²']);
  unit('area', 1, ['m2', 'm²', 'sqm']);
  unit('area', 1e6, ['km2', 'km²']);
  unit('area', 0.00064516, ['in2', 'in²']);
  unit('area', 0.09290304, ['ft2', 'ft²', 'sqft']);
  unit('area', 0.83612736, ['yd2', 'yd²']);
  unit('area', 2589988.110336, ['mi2', 'mi²']);
  unit('area', 1e4, ['ha', 'hectare', 'hectares']);
  unit('area', 4046.8564224, ['acre', 'acres', 'ac']);
  unit('speed', 1, ['mps']);
  unit('speed', 1 / 3.6, ['kmh', 'kph']);
  unit('speed', 0.44704, ['mph']);
  unit('speed', 0.3048, ['fps']);
  unit('speed', 1852 / 3600, ['kn', 'kt', 'knot', 'knots']);
  unit('time', 1e-3, ['ms', 'millisecond', 'milliseconds']);
  unit('time', 1, ['s', 'sec', 'secs', 'second', 'seconds']);
  unit('time', 60, ['min', 'mins', 'minute', 'minutes']);
  unit('time', 3600, ['h', 'hr', 'hrs', 'hour', 'hours']);
  unit('time', 86400, ['d', 'day', 'days']);
  unit('time', 604800, ['wk', 'week', 'weeks']);
  unit('time', 2629746, ['mo', 'month', 'months']);
  unit('time', 31556952, ['yr', 'yrs', 'year', 'years']);
  unit('data', 1 / 8, ['bit', 'bits']);
  unit('data', 1, ['b', 'byte', 'bytes']);
  unit('data', 1e3, ['kb', 'kilobyte', 'kilobytes']);
  unit('data', 1e6, ['mb', 'megabyte', 'megabytes']);
  unit('data', 1e9, ['gb', 'gigabyte', 'gigabytes']);
  unit('data', 1e12, ['tb', 'terabyte', 'terabytes']);
  unit('data', 1e15, ['pb', 'petabyte', 'petabytes']);
  unit('data', 1024, ['kib', 'kibibyte', 'kibibytes']);
  unit('data', 1048576, ['mib', 'mebibyte', 'mebibytes']);
  unit('data', 1073741824, ['gib', 'gibibyte', 'gibibytes']);
  unit('data', 1099511627776, ['tib', 'tebibyte', 'tebibytes']);
  unit('data', 125, ['kbit', 'kilobit', 'kilobits']);
  unit('data', 125e3, ['mbit', 'megabit', 'megabits']);
  unit('data', 125e6, ['gbit', 'gigabit', 'gigabits']);
  unit('angle', Math.PI / 180, ['deg', 'degree', 'degrees', '°']);
  unit('angle', 1, ['rad', 'radian', 'radians']);
  const TEMP = Object.create(null);
  for (const n of ['c', '°c', 'celsius']) TEMP[n] = { sym: '°C', toK: (v) => v + 273.15, fromK: (k) => k - 273.15 };
  for (const n of ['f', '°f', 'fahrenheit']) TEMP[n] = { sym: '°F', toK: (v) => (v - 32) * 5 / 9 + 273.15, fromK: (k) => (k - 273.15) * 9 / 5 + 32 };
  for (const n of ['k', 'kelvin']) TEMP[n] = { sym: 'K', toK: (v) => v, fromK: (k) => k };
  const BASES = { hex: 16, hexadecimal: 16, bin: 2, binary: 2, oct: 8, octal: 8, dec: 10, decimal: 10 };
  const SEPARATORS = new Set(['to', 'in', 'as', 'into']);

  // How a unit is written in an answer.
  const SHOW = { m3: 'm³', mm2: 'mm²', cm2: 'cm²', m2: 'm²', km2: 'km²', in2: 'in²', ft2: 'ft²', yd2: 'yd²', mi2: 'mi²', mps: 'm/s', kmh: 'km/h', fps: 'ft/s', floz: 'fl oz', b: 'B', kb: 'kB', mb: 'MB', gb: 'GB', tb: 'TB', pb: 'PB', kib: 'KiB', mib: 'MiB', gib: 'GiB', tib: 'TiB', kbit: 'kbit', mbit: 'Mbit', gbit: 'Gbit', l: 'L', ml: 'mL', cl: 'cL', dl: 'dL', '°': '°' };

  // ------------------------------------------------------------------ functions and constants
  const CONST = { pi: Math.PI, 'π': Math.PI, e: Math.E, tau: 2 * Math.PI, 'τ': 2 * Math.PI, phi: (1 + Math.sqrt(5)) / 2 };
  const FN = {
    sqrt: (x) => Math.sqrt(x), cbrt: (x) => Math.cbrt(x), abs: (x) => Math.abs(x),
    round: (x, d = 0) => { const p = 10 ** Math.max(0, Math.min(12, Math.round(d))); return Math.round(x * p) / p; },
    floor: (x) => Math.floor(x), ceil: (x) => Math.ceil(x), trunc: (x) => Math.trunc(x),
    sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
    ln: Math.log, log: (x, b) => (b === undefined ? Math.log10(x) : Math.log(x) / Math.log(b)), log2: Math.log2, log10: Math.log10, exp: Math.exp,
    min: (...a) => Math.min(...a), max: (...a) => Math.max(...a), pow: (x, y) => x ** y,
  };

  // ------------------------------------------------------------------ text to tokens
  // Words for symbols and units of more than one word, before the text is split.
  function normalize(text) {
    return String(text).toLowerCase()
      .replace(/[\u2212\u2013]/g, '-').replace(/[×✕·]/g, '*').replace(/÷/g, '/').replace(/\*\*/g, '^')
      .replace(/->|→|=>/g, ' to ')
      .replace(/\bfl\.?\s*oz\b|\bfluid\s+ounces?\b/g, 'floz')
      .replace(/\b(?:sq\.?|square)\s*(mm|cm|m|km|in|ft|yd|mi)\b/g, '$12')
      .replace(/\bsquare\s+(?:millimet(?:er|re)s?)\b/g, 'mm2').replace(/\bsquare\s+(?:centimet(?:er|re)s?)\b/g, 'cm2')
      .replace(/\bsquare\s+(?:met(?:er|re)s?)\b/g, 'm2').replace(/\bsquare\s+(?:kilomet(?:er|re)s?)\b/g, 'km2')
      .replace(/\bsquare\s+inch(?:es)?\b/g, 'in2').replace(/\bsquare\s+f(?:oo|ee)t\b/g, 'ft2').replace(/\bsquare\s+yards?\b/g, 'yd2').replace(/\bsquare\s+miles?\b/g, 'mi2')
      .replace(/\bcubic\s+met(?:er|re)s?\b/g, 'm3')
      .replace(/\bkm\s*\/\s*h\b|\bkm\s*\/\s*hr\b|\bkilomet(?:er|re)s?\s+(?:per|an|a)\s+hour\b/g, 'kmh')
      .replace(/\bmiles?\s+(?:per|an|a)\s+hour\b/g, 'mph')
      .replace(/\bm\s*\/\s*s\b|\bmet(?:er|re)s?\s+(?:per|a)\s+second\b/g, 'mps')
      .replace(/\bft\s*\/\s*s\b|\bf(?:oo|ee)t\s+(?:per|a)\s+second\b/g, 'fps')
      .replace(/\bdeg(?:rees?)?\s+(celsius|fahrenheit|kelvin|c|f)\b/g, '$1')
      .replace(/°\s*([cf])\b/g, '°$1')
      .trim();
  }

  function tokenize(s) {
    const out = [];
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      let m;
      const rest = s.slice(i);
      if ((m = rest.match(/^0x[0-9a-f]+/))) { out.push({ t: 'num', v: parseInt(m[0].slice(2), 16), base: 16, src: m[0] }); i += m[0].length; continue; }
      if ((m = rest.match(/^0b[01]+/))) { out.push({ t: 'num', v: parseInt(m[0].slice(2), 2), base: 2, src: m[0] }); i += m[0].length; continue; }
      if ((m = rest.match(/^0o[0-7]+/))) { out.push({ t: 'num', v: parseInt(m[0].slice(2), 8), base: 8, src: m[0] }); i += m[0].length; continue; }
      // (1,234,567 has thousands in it; "max(1,2)" doesn't)
      if ((m = rest.match(/^(?:\d{1,3}(?:,\d{3})+(?![\d,])|\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/))) {
        // ("1.2.3": a version number, not a number)
        if (/^\.\d/.test(rest.slice(m[0].length))) return null;
        out.push({ t: 'num', v: Number(m[0].replace(/,/g, '')), src: m[0] });
        i += m[0].length;
        continue;
      }
      if ((m = rest.match(/^[a-zµπτ°][a-z0-9µ²³°]*/))) { out.push({ t: 'id', v: m[0] }); i += m[0].length; continue; }
      if ('+-*/^%()!,'.includes(c)) { out.push({ t: 'op', v: c }); i++; continue; }
      return null;   // anything else: not a sum
    }
    return out;
  }

  // ------------------------------------------------------------------ tokens to a number
  // A value: { v, pct } (pct: written as a percentage, v is its number: "10%" is { v: 10, pct: true }).
  const plain = (x) => (x.pct ? x.v / 100 : x.v);
  function parse(tokens) {
    let i = 0, depth = 0, ops = 0;
    const peek = () => tokens[i];
    const isOp = (v) => tokens[i] && tokens[i].t === 'op' && tokens[i].v === v;
    const isWord = (v) => tokens[i] && tokens[i].t === 'id' && tokens[i].v === v;
    const startsTerm = (tk) => !!tk && (tk.t === 'num' || (tk.t === 'op' && tk.v === '(') || (tk.t === 'id' && (CONST[tk.v] !== undefined || FN[tk.v])));
    function fail() { throw new Error('not a sum'); }

    function expr() {
      let a = term();
      for (;;) {
        if (isOp('+') || isOp('-')) {
          const op = tokens[i++].v; ops++;
          const b = term();
          // ("100 + 10%": ten percent more; "80 - 25%": a quarter less)
          if (b.pct && !a.pct) a = { v: op === '+' ? a.v * (1 + b.v / 100) : a.v * (1 - b.v / 100) };
          else a = { v: op === '+' ? plain(a) + plain(b) : plain(a) - plain(b) };
        } else return a;
      }
    }
    function term() {
      let a = unary();
      for (;;) {
        if (isOp('*') || isOp('/') || isWord('mod') || (isOp('%') && startsTerm(tokens[i + 1]))) {
          const op = tokens[i++].v; ops++;
          const b = unary();
          const x = plain(a), y = plain(b);
          a = { v: op === '*' ? x * y : op === '/' ? x / y : ((x % y) + y) % y };
        } else if (isWord('of') && a.pct) {
          // ("50% of 50% of 80": of what follows, all of it)
          i++; ops++;
          a = { v: (a.v / 100) * plain(term()) };
        } else if (startsTerm(peek()) && !(peek().t === 'num' && tokens[i - 1] && tokens[i - 1].t === 'num')) {
          // (side by side: "2pi", "2(3+4)", "(1+2)(3+4)"; never two numbers: "555 1234" isn't a sum)
          ops++;
          a = { v: plain(a) * plain(unary()) };
        } else return a;
      }
    }
    function unary() {
      if (isOp('-')) { i++; const x = unary(); return { v: -x.v, pct: x.pct }; }
      if (isOp('+')) { i++; return unary(); }
      return power();
    }
    function power() {
      const a = postfix();
      if (isOp('^')) { i++; ops++; return { v: plain(a) ** plain(unary()) }; }
      return a;
    }
    function postfix() {
      let a = primary();
      for (;;) {
        if (isOp('!')) {
          i++; ops++;
          const n = plain(a);
          if (!Number.isInteger(n) || n < 0 || n > 170) fail();
          let f = 1;
          for (let k = 2; k <= n; k++) f *= k;
          a = { v: f };
        } else if (isOp('%') && !startsTerm(tokens[i + 1])) {
          // (a percentage on its own isn't a sum: "50%" alone is a search; "50% of 80", "80 - 50%" are)
          i++;
          if (a.pct) fail();
          a = { v: a.v, pct: true };
        } else if (isWord('deg') || isWord('°') || isWord('degrees')) {
          // ("sin(30°)": in degrees)
          i++;
          a = { v: plain(a) * Math.PI / 180 };
        } else return a;
      }
    }
    function primary() {
      const tk = tokens[i];
      if (!tk) fail();
      if (tk.t === 'num') { i++; return { v: tk.v }; }
      if (tk.t === 'op' && tk.v === '(') {
        if (++depth > 40) fail();
        i++;
        const a = expr();
        if (!isOp(')')) fail();
        i++; depth--;
        return a;
      }
      if (tk.t === 'id' && CONST[tk.v] !== undefined) { i++; return { v: CONST[tk.v] }; }
      if (tk.t === 'id' && FN[tk.v]) {
        i++; ops++;
        if (!isOp('(')) fail();
        i++;
        const args = [];
        if (!isOp(')')) {
          for (;;) {
            args.push(plain(expr()));
            if (isOp(',')) { i++; continue; }
            break;
          }
        }
        if (!isOp(')')) fail();
        i++;
        return { v: FN[tk.v](...args) };
      }
      fail();
    }

    const v = expr();
    if (i !== tokens.length) fail();
    return { value: plain(v), ops };
  }

  function evaluate(text) {
    const tokens = tokenize(normalize(text));
    if (!tokens || !tokens.length) return null;
    try { const r = parse(tokens); return Number.isFinite(r.value) ? r : null; } catch { return null; }
  }

  // ------------------------------------------------------------------ writing numbers
  // At most 12 significant digits (6 for a conversion), thousands grouped in what's shown and not in what's
  // copied; very large and very small ones with an exponent.
  function numText(x, digits = 12, group = true) {
    if (Object.is(x, -0)) x = 0;
    const ax = Math.abs(x);
    if (ax !== 0 && (ax >= 1e21 || ax < 1e-9)) return x.toExponential(Math.min(digits, 10) - 1).replace(/\.?0+e/, 'e');
    let s = Number(x.toPrecision(digits)).toString();
    if (/e/.test(s)) s = Number(x.toPrecision(digits)).toFixed(Math.max(0, digits - 1 - Math.floor(Math.log10(ax || 1)))).replace(/\.?0+$/, '');
    if (!group) return s;
    const [int, frac] = s.split('.');
    const g = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return frac ? g + '.' + frac : g;
  }

  // ------------------------------------------------------------------ the answer
  // { text: what to show, copy: what Enter copies, kind: 'math' | 'unit' | 'base' } or null. force: the
  // launcher's "=" prefix (a plain number, a constant: answered too).
  function answer(raw, { force = false } = {}) {
    // ("what is 2+2", "2+2=")
    const text = String(raw || '').trim().replace(/^(?:what\s+is|what's|calculate|calc|convert)\s+/i, '').replace(/\s*=\s*$/, '').replace(/\?+$/, '').trim();
    if (!text || text.length > 200) return null;
    // (dates, phone numbers, versions: not sums; nor "9/11", "24/7", "50/50", searches far more often than
    // fractions: "9 / 11" or "=9/11" is one)
    if (!force && (/^\+?\d+(?:-\d+)+$/.test(text) || /^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/.test(text) || /^\d{1,2}\/\d{1,2}$/.test(text))) return null;
    const s = normalize(text);
    const tokens = tokenize(s);
    if (!tokens || !tokens.length) return null;
    return conversion(tokens) || math(tokens, force);
  }

  function math(tokens, force) {
    let r;
    try { r = parse(tokens); } catch { return null; }
    if (!Number.isFinite(r.value)) return null;
    const literal = tokens.length === 1 && tokens[0].t === 'num' && tokens[0].base;
    if (!r.ops && !force && !literal) return null;
    return { text: numText(r.value), copy: numText(r.value, 12, false), kind: 'math' };
  }

  function conversion(tokens) {
    // The last "to"/"in"/"as" with a unit (or a number base) after it, and an amount and a unit before it.
    for (let k = tokens.length - 2; k >= 1; k--) {
      const sep = tokens[k];
      if (sep.t !== 'id' || !SEPARATORS.has(sep.v)) continue;
      const after = tokens.slice(k + 1);
      if (after.length !== 1 || after[0].t !== 'id') continue;
      const to = after[0].v;
      const before = tokens.slice(0, k);
      if (BASES[to]) {
        let r;
        try { r = parse(before); } catch { continue; }
        if (!Number.isInteger(r.value) || Math.abs(r.value) > Number.MAX_SAFE_INTEGER) return null;
        return baseAnswer(r.value, BASES[to]);
      }
      const last = before[before.length - 1];
      if (!last || last.t !== 'id' || before.length < 2) continue;
      const from = last.v;
      let amount;
      try { amount = parse(before.slice(0, -1)).value; } catch { continue; }
      if (!Number.isFinite(amount)) continue;
      if (TEMP[from] && TEMP[to]) {
        const v = TEMP[to].fromK(TEMP[from].toK(amount));
        return { text: numText(v, 6) + ' ' + TEMP[to].sym, copy: numText(v, 6, false), kind: 'unit' };
      }
      const a = U[from], b = U[to];
      if (a && b && a.kind === b.kind) {
        const v = amount * a.factor / b.factor;
        const sym = SHOW[b.sym] || b.sym;
        return { text: numText(v, 6) + (sym === '°' ? sym : ' ' + sym), copy: numText(v, 6, false), kind: 'unit' };
      }
    }
    return null;
  }

  function baseAnswer(n, base) {
    const neg = n < 0;
    const digits = Math.abs(n).toString(base).toUpperCase();
    const prefix = { 16: '0x', 2: '0b', 8: '0o', 10: '' }[base];
    const shown = base === 10 ? numText(n) : (neg ? '-' : '') + prefix + digits;
    return { text: shown, copy: (neg ? '-' : '') + (base === 10 ? String(Math.abs(n)) : digits), kind: 'base' };
  }

  return { answer, evaluate, numText, normalize, tokenize };
});
