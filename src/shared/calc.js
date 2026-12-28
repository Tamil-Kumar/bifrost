/* Bifrost — the launcher's answers: sums, percentages, unit conversions and number bases, worked out as you
   type ("12*7.5", "15% of 240", "2^10", "sqrt(2)", "5 km to mi", "72 f in c", "1.5 gb in mb", "255 to hex",
   "0xff"); and equations ("x^2-5x+6=0", "x^2+y^2=25": solve.js). A small parser of its own: nothing typed is ever run as
   code. Sums are worked out twice, in decimals and, where they can be, as they are (exact.js: 1/2 + 1/3 is 5/6, √8 is 2√2).
   answer(text) is null for anything that isn't one: a plain number, a date, a phone number, words. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./exact'), () => require('./solve'));
  else root.WBCalc = factory(root.WBExact, () => root.WBSolve);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (X, load) {
  'use strict';

  let theirs = null;
  const solver = () => theirs || (theirs = load());   // (equations: read in when the first one is typed)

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
  const whole = (...a) => { if (!a.every((x) => Number.isSafeInteger(x))) throw new Error('whole numbers only'); return a.map(BigInt); };
  const choose = (n, k, order) => {
    const [N, K] = whole(n, k);
    if (N < 0n || K < 0n || N > 5000n) throw new Error('out of range');
    if (K > N) return 0n;
    let r = 1n;
    const m = order || K <= N - K ? K : N - K;
    for (let i = 1n; i <= m; i++) { r *= N - m + i; if (!order) r /= i; }
    return r;
  };
  const gcd = (...a) => whole(...a).reduce((x, y) => X.gcd(x, y)), lcm = (...a) => whole(...a).reduce((x, y) => (x && y ? X.lcm(x, y) : 0n));
  const FN = {
    sqrt: (x) => Math.sqrt(x), cbrt: (x) => Math.cbrt(x), abs: (x) => Math.abs(x),
    round: (x, d = 0) => { const p = 10 ** Math.max(0, Math.min(12, Math.round(d))); return Math.round(x * p) / p; },
    floor: (x) => Math.floor(x), ceil: (x) => Math.ceil(x), trunc: (x) => Math.trunc(x),
    sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
    sec: (x) => 1 / Math.cos(x), csc: (x) => 1 / Math.sin(x), cot: (x) => 1 / Math.tan(x),
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
    ln: Math.log, log: (x, b) => (b === undefined ? Math.log10(x) : Math.log(x) / Math.log(b)), log2: Math.log2, log10: Math.log10, exp: Math.exp,
    min: (...a) => Math.min(...a), max: (...a) => Math.max(...a), pow: (x, y) => x ** y,
    gcd: (...a) => Number(gcd(...a)), lcm: (...a) => Number(lcm(...a)), ncr: (n, k) => Number(choose(n, k)), npr: (n, k) => Number(choose(n, k, true)),
  };
  // (these can go without brackets: "sin 30°", "√2", "ln x")
  const BARE = new Set(['sqrt', 'cbrt', 'sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'ln', 'log']), WAVES = new Set(['sin', 'cos', 'tan', 'sec', 'csc', 'cot']);

  // ------------------------------------------------------------------ text to tokens
  const SUPER = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };
  const PARTS = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5', '⅙': '1/6', '⅚': '5/6', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' };
  const lifted = (m) => `^(${[...m].map((c) => SUPER[c]).join('')})`;
  // How sums are written, whatever they were copied from.
  function signs(text) {
    return String(text).toLowerCase()
      .replace(/[\u2212\u2013]/g, '-').replace(/[×✕·]/g, '*').replace(/÷/g, '/').replace(/\*\*/g, '^')
      .replace(/√/g, ' sqrt ').replace(/∛/g, ' cbrt ').replace(/[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]/g, (c) => ` ${PARTS[c]} `);
  }
  // Words for symbols and units of more than one word, before the text is split.
  function normalize(text) {
    return signs(text)
      .replace(/([\d)!πe])([⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+)/g, (_, a, m) => a + lifted(m))
      .replace(/->|→|=>/g, ' to ')
      .replace(/\b(to|as|in|into)\s+an?\s+(?=fraction|decimal)/g, '$1 ').replace(/\b(to|as|in|into)\s+(?:simplest|simplified|exact)\s+form\b/g, '$1 exact').replace(/\bdecimal\s+form\b/g, 'decimal')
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
  // …and for an equation, where a letter is an unknown and never a unit.
  function normalizeAlg(text) {
    return signs(text).replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, lifted).replace(/≤|=</g, '<=').replace(/≥|=>/g, '>=').replace(/==/g, '=').replace(/\by\s*\(\s*x\s*\)\s*=|\b[fgh]\s*\(\s*x\s*\)\s*=/g, 'y=').trim();
  }
  // "xy", "sinx", "2πx": a run of letters as names and unknowns; null when it's a word.
  function letters(run) {
    if (CONST[run] !== undefined || FN[run] || run === 'and' || run === 'mod' || run === 'of' || run === 'deg' || run === 'degrees') return [run];
    if (/^[a-z]$/.test(run)) return run === 'i' ? null : [run];
    if (/^[xyzπ]+$/.test(run)) return [...run];
    const m = /^(sin|cos|tan|ln|log|sqrt)([xyzπ])$/.exec(run);
    return m ? [m[1], m[2]] : null;
  }

  function tokenize(s, alg = false) {
    const out = [];
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      let m;
      const rest = s.slice(i);
      if (!alg) {
        if ((m = rest.match(/^0x[0-9a-f]+/))) { out.push({ t: 'num', v: parseInt(m[0].slice(2), 16), base: 16, src: m[0] }); i += m[0].length; continue; }
        if ((m = rest.match(/^0b[01]+/))) { out.push({ t: 'num', v: parseInt(m[0].slice(2), 2), base: 2, src: m[0] }); i += m[0].length; continue; }
        if ((m = rest.match(/^0o[0-7]+/))) { out.push({ t: 'num', v: parseInt(m[0].slice(2), 8), base: 8, src: m[0] }); i += m[0].length; continue; }
      }
      // (1,234,567 has thousands in it; "max(1,2)" doesn't. In an equation, "2e" is 2 times e)
      if ((m = rest.match(/^(?:\d{1,3}(?:,\d{3})+(?!\d|,\d)|\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/))) {
        // ("1.2.3": a version number, not a number)
        if (/^\.\d/.test(rest.slice(m[0].length))) return null;
        out.push({ t: 'num', v: Number(m[0].replace(/,/g, '')), src: m[0] });
        i += m[0].length;
        continue;
      }
      if (alg) {
        if ((m = rest.match(/^(?:log2|log10)(?![\d])/)) || (m = rest.match(/^[a-zπτ°]+/))) {
          const l = m[0] === '°' || /^log\d/.test(m[0]) ? [m[0]] : letters(m[0]);
          if (!l || (/^\d/.test(rest.slice(m[0].length)) && !BARE.has(l[l.length - 1]))) return null;   // (a word; "x2")
          for (const v of l) out.push({ t: 'id', v });
          i += m[0].length;
          continue;
        }
        if ((m = rest.match(/^[<>]=?|^=/))) { out.push({ t: 'rel', v: m[0] }); i += m[0].length; continue; }
        if (';&|'.includes(c)) { out.push({ t: 'op', v: c === '&' ? ';' : c }); i++; continue; }
      } else if ((m = rest.match(/^[a-zµπτ°][a-z0-9µ²³°]*/))) { out.push({ t: 'id', v: m[0] }); i += m[0].length; continue; }
      if ('+-*/^%()!,'.includes(c)) { out.push({ t: 'op', v: c }); i++; continue; }
      return null;   // anything else: not a sum
    }
    return out;
  }

  // ------------------------------------------------------------------ tokens to a tree
  // Nodes: { k: 'num', v, r (as a fraction), dec (written with a point) }, { k: 'const' | 'var', name }, { k: 'fn', name, args },
  // { k: 'neg' | 'pct' | 'fact' | 'deg' | 'paren', a }, { k: '+' | '-' | '*' | '/' | '^' | 'mod' | 'of', a, b }.
  function parseTree(tokens, vars = null) {
    let i = 0, depth = 0, ops = 0, bars = 0;
    const peek = () => tokens[i];
    const isOp = (v) => tokens[i] && tokens[i].t === 'op' && tokens[i].v === v;
    const isWord = (v) => tokens[i] && tokens[i].t === 'id' && tokens[i].v === v;
    const isVar = (tk) => !!vars && tk.t === 'id' && vars.has(tk.v);
    const startsTerm = (tk) => !!tk && (tk.t === 'num' || (tk.t === 'op' && (tk.v === '(' || (tk.v === '|' && !bars))) || (tk.t === 'id' && (CONST[tk.v] !== undefined || !!FN[tk.v] || isVar(tk))));
    function fail() { throw new Error('not a sum'); }
    const small = (tk) => !!tk && tk.t === 'num' && /^\d{1,6}$/.test(tk.src);

    function expr() {
      let a = term();
      while (isOp('+') || isOp('-')) { const k = tokens[i++].v; ops++; a = { k, a, b: term() }; }
      return a;
    }
    function term() {
      let a = unary();
      for (;;) {
        if (isOp('*') || isOp('/') || isWord('mod') || (isOp('%') && startsTerm(tokens[i + 1]))) {
          const op = tokens[i++].v; ops++;
          a = { k: op === '%' ? 'mod' : op, a, b: unary() };
        } else if (isWord('of') && isPct(a)) {
          // ("50% of 50% of 80": of what follows, all of it)
          i++; ops++;
          a = { k: 'of', a, b: term() };
        } else if (startsTerm(peek()) && !(peek().t === 'num' && tokens[i - 1] && (tokens[i - 1].t === 'num' || isVar(tokens[i - 1])))) {
          // (side by side: "2pi", "2(3+4)", "(1+2)(3+4)"; never two numbers: "555 1234" isn't a sum)
          ops++;
          a = { k: '*', a, b: unary() };
        } else return a;
      }
    }
    const isPct = (n) => n.k === 'pct' || ((n.k === 'neg' || n.k === 'paren') && isPct(n.a));
    function unary() {
      if (isOp('-')) { i++; if (++depth > 200) fail(); return { k: 'neg', a: unary() }; }
      if (isOp('+')) { i++; return unary(); }
      return power();
    }
    function power() {
      const a = postfix();
      if (isOp('^')) { i++; ops++; return { k: '^', a, b: unary() }; }
      return a;
    }
    function postfix() {
      let a = primary();
      for (;;) {
        if (isOp('!')) { i++; ops++; a = { k: 'fact', a }; }
        else if (isOp('%') && !startsTerm(tokens[i + 1])) {
          // (a percentage on its own isn't a sum: "50%" alone is a search; "50% of 80", "80 - 50%" are)
          i++;
          if (isPct(a)) fail();
          a = { k: 'pct', a };
        } else if (isWord('deg') || isWord('°') || isWord('degrees')) { i++; a = { k: 'deg', a }; }   // ("sin(30°)": in degrees)
        else return a;
      }
    }
    function primary() {
      const tk = tokens[i];
      if (!tk) fail();
      if (tk.t === 'num') {
        i++;
        const n = { k: 'num', v: tk.v, r: tk.base ? X.rat(tk.v) : X.parse(tk.src), dec: !tk.base && /[.e]/.test(tk.src) };
        // ("2 1/2": two and a half)
        if (!vars && small(tk) && small(tokens[i]) && tokens[i + 1] && tokens[i + 1].t === 'op' && tokens[i + 1].v === '/' && small(tokens[i + 2]) && tokens[i].v > 0 && tokens[i].v < tokens[i + 2].v) {
          const r = X.radd(n.r, X.rat(tokens[i].v, tokens[i + 2].v));
          i += 3;
          return { k: 'num', v: X.rnum(r), r, dec: false, mixed: true };
        }
        return n;
      }
      // (where a number should be, a bar opens: ||x| − 3|)
      if (tk.t === 'op' && (tk.v === '(' || tk.v === '|')) {
        if (++depth > 40) fail();
        i++;
        const bar = tk.v === '|', had = bars;
        bars = bar ? 1 : 0;
        const a = expr();
        if (!isOp(bar ? '|' : ')')) fail();
        bars = had;
        i++; depth--;
        if (bar) { ops++; return { k: 'fn', name: 'abs', args: [a] }; }
        return { k: 'paren', a };
      }
      if (tk.t !== 'id') fail();
      if (isVar(tk)) { i++; return { k: 'var', name: tk.v }; }
      if (CONST[tk.v] !== undefined) { i++; return { k: 'const', name: tk.v }; }
      if (!FN[tk.v]) fail();
      i++; ops++;
      // ("sin² x")
      let to = null;
      if (isOp('^') && WAVES.has(tk.v) && tokens[i + 1]) { i++; to = postfix(); }
      let args = [];
      if (isOp('(')) {
        if (++depth > 40) fail();
        i++;
        const had = bars;
        bars = 0;
        if (!isOp(')')) for (;;) { args.push(expr()); if (isOp(',')) { i++; continue; } break; }
        if (!isOp(')')) fail();
        bars = had;
        i++; depth--;
      } else if (BARE.has(tk.v) && startsTerm(peek())) {
        // ("sin 2x" is of 2x, "√2x" of 2)
        let a = tk.v === 'sqrt' || tk.v === 'cbrt' ? postfix() : power();
        if (tk.v !== 'sqrt' && tk.v !== 'cbrt') while (startsTerm(peek()) && !(peek().t === 'id' && FN[peek().v]) && !(peek().t === 'op' && peek().v === '(') && !(peek().t === 'num')) a = { k: '*', a, b: power() };
        args = [a];
      } else fail();
      const n = { k: 'fn', name: tk.v, args };
      return to ? { k: '^', a: n, b: to } : n;
    }

    const tree = expr();
    if (i !== tokens.length) fail();
    return { tree, ops };
  }

  // ------------------------------------------------------------------ a tree to a value
  // In whichever numbers A works with. A value: { v, pct } (pct: written as a percentage, v is its number: "10%" is { v: 10,
  // pct: true }).
  function run(tree, A) {
    const plain = (x) => (x.pct ? A.div(x.v, A.num({ v: 100, r: X.rat(100) })) : x.v);
    const at = (n) => {
      const hit = A.node && A.node(n);
      if (hit) return { v: hit };
      switch (n.k) {
        case 'num': return { v: A.num(n) };
        case 'const': return { v: A.constant(n.name) };
        case 'var': return { v: A.variable(n.name) };
        case 'paren': return at(n.a);
        case 'neg': { const x = at(n.a); return { v: A.neg(x.v), pct: x.pct }; }
        case 'pct': return { v: at(n.a).v, pct: true };
        case 'fact': return { v: A.fact(plain(at(n.a))) };
        case 'deg': return { v: A.div(A.mul(plain(at(n.a)), A.constant('π')), A.num({ v: 180, r: X.rat(180) })) };
        case 'of': return { v: A.mul(plain(at(n.a)), plain(at(n.b))) };
        case 'fn': return { v: A.fn(n.name, n.args.map((a) => plain(at(a)))) };
        case '+': case '-': {
          const a = at(n.a), b = at(n.b);
          // ("100 + 10%": ten percent more; "80 - 25%": a quarter less)
          if (b.pct && !a.pct) { const part = A.mul(a.v, plain(b)); return { v: n.k === '+' ? A.add(a.v, part) : A.sub(a.v, part) }; }
          return { v: n.k === '+' ? A.add(plain(a), plain(b)) : A.sub(plain(a), plain(b)) };
        }
        case '*': return { v: A.mul(plain(at(n.a)), plain(at(n.b))) };
        case '/': return { v: A.div(plain(at(n.a)), plain(at(n.b))) };
        case '^': return { v: A.pow(plain(at(n.a)), plain(at(n.b))) };
        case 'mod': return { v: A.mod(plain(at(n.a)), plain(at(n.b))) };
        default: throw new Error('not a sum');
      }
    };
    return plain(at(tree));
  }

  const DECIMALS = {
    num: (n) => n.v, constant: (name) => CONST[name], variable: () => { throw new Error('an unknown'); },
    add: (a, b) => a + b, sub: (a, b) => a - b, mul: (a, b) => a * b, div: (a, b) => a / b, neg: (a) => -a, pow: (a, b) => a ** b,
    mod: (a, b) => ((a % b) + b) % b, fn: (name, args) => FN[name](...args),
    fact(n) {
      if (!Number.isInteger(n) || n < 0 || n > 170) throw new Error('out of range');
      let f = 1;
      for (let k = 2; k <= n; k++) f *= k;
      return f;
    },
  };

  const no = () => { throw X.NOT_EXACT; };
  const ratOf = (x) => X.asRat(x) || no();
  const intOf = (x) => { const n = X.asInt(x); return n === null || n > 9007199254740991n || n < -9007199254740991n ? no() : Number(n); };
  const down = (x) => { const r = X.asRat(x); return X.from(X.rat(r ? X.rfloor(r) : BigInt(Math.floor(X.num(x))))); };
  // A logarithm that comes out: log₂ 8, log₄ 8.
  const logTo = (x, b) => { const r = X.div(X.ln(x), X.ln(b)); return X.isRat(r) ? r : no(); };
  const less = (a, b) => X.sign(X.sub(a, b)) < 0;
  const EXACT_FN = {
    sqrt: X.sqrt, cbrt: X.cbrt, abs: (x) => (X.sign(x) < 0 ? X.neg(x) : x),
    round: (x, d) => { const p = X.from(X.rat(10n ** BigInt(Math.max(0, Math.min(12, d === undefined ? 0 : intOf(d)))))); return X.div(down(X.add(X.mul(x, p), X.from(X.rat(1, 2)))), p); },
    floor: down, ceil: (x) => X.neg(down(X.neg(x))), trunc: (x) => (X.sign(x) < 0 ? X.neg(down(X.neg(x))) : down(x)),
    sin: X.sin, cos: X.cos, tan: X.tan, asin: X.asin, acos: X.acos, atan: X.atan,
    sec: (x) => X.inv(X.cos(x)), csc: (x) => X.inv(X.sin(x)), cot: (x) => X.div(X.cos(x), X.sin(x)),
    ln: X.ln, exp: X.exp, log: (x, b = X.from(10)) => logTo(x, b), log2: (x) => logTo(x, X.from(2)), log10: (x) => logTo(x, X.from(10)),
    min: (...a) => a.reduce((x, y) => (less(y, x) ? y : x)), max: (...a) => a.reduce((x, y) => (less(x, y) ? y : x)), pow: (x, y) => exactPow(x, y),
    gcd: (...a) => X.from(X.rat(gcd(...a.map(intOf)))), lcm: (...a) => X.from(X.rat(lcm(...a.map(intOf)))),
    ncr: (n, k) => X.from(X.rat(choose(intOf(n), intOf(k)))), npr: (n, k) => X.from(X.rat(choose(intOf(n), intOf(k), true))),
  };
  function exactPow(x, y) {
    const q = X.asRat(y);
    if (q) return X.pow(x, q);
    return X.same(x, X.E) ? X.exp(y) : X.exp(X.mul(y, X.ln(x)));   // (e^(ln 5))
  }
  const EXACT = {
    num: (n) => X.from(n.r),
    constant: (name) => (name === 'e' ? X.E : name === 'phi' ? X.scale(X.add(X.ONE, X.sqrt(X.from(5))), X.rat(1, 2)) : name === 'tau' || name === 'τ' ? X.scale(X.PI, X.rat(2)) : X.PI),
    variable: no, add: X.add, sub: X.sub, mul: X.mul, div: X.div, neg: X.neg, pow: exactPow,
    mod: (a, b) => X.sub(a, X.mul(b, down(X.div(a, b)))),
    fn: (name, args) => (EXACT_FN[name] ? EXACT_FN[name](...args) : no()),
    fact(x) { const n = intOf(x); if (n < 0 || n > 170) no(); let f = 1n; for (let k = 2n; k <= n; k++) f *= k; return X.from(X.rat(f)); },
  };

  // A tree as it is and in decimals: { x (null: only decimals will do), v }; null when it isn't a number at all (1/0, √−1).
  function valueOf(tree) {
    let x = null, v;
    try { v = run(tree, DECIMALS); } catch { return null; }
    try { x = run(tree, EXACT); } catch (e) { if (e === X.UNDEFINED) return null; if (e !== X.NOT_EXACT && !(e instanceof RangeError)) return Number.isFinite(v) ? { x: null, v } : null; }
    if (x) {
      const y = X.num(x);
      // (the same thing, or one of them isn't right)
      if (Number.isFinite(v) && Math.abs(y - v) > 1e-6 * (1 + Math.abs(v))) x = null; else v = y;
    }
    // (only an exact number can be bigger than a decimal one goes)
    return Number.isFinite(v) || (x && X.asInt(x) !== null) ? { x, v } : null;
  }
  const some = (n, f) => f(n) || [n.a, n.b, ...(n.args || [])].some((m) => m && some(m, f));

  function evaluate(text) {
    const tokens = tokenize(normalize(text));
    if (!tokens || !tokens.length) return null;
    try { const { tree, ops } = parseTree(tokens), r = valueOf(tree); return r && Number.isFinite(r.v) ? { value: r.v, ops } : null; } catch { return null; }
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
  // (as shown: −3, 1.5 × 10³⁰; and as copied)
  const minus = (s) => s.replace(/(\d)e([+-]\d+)/g, (_, d, n) => `${d} × 10${X.sup(Number(n))}`).replace(/-/g, '−'), plainMinus = (s) => s.replace(/−/g, '-');
  const typed = (s) => plainMinus(pretty(s)).replace(/[\s*()]/g, '');
  // What was typed, as it would be written: "x² − 5x + 6 = 0".
  function pretty(s) {
    return String(s).trim().replace(/\*\*/g, '^').replace(/\^\(?(-?\d+)\)?/g, (_, n) => X.sup(n)).replace(/(\d)\s*\*\s*(?=[a-z(])/gi, '$1').replace(/\*/g, '×').replace(/\bsqrt\s*\((\w+)\)/gi, '√$1').replace(/\bsqrt\s*(?=\()/gi, '√').replace(/\bpi\b/gi, 'π')
      .replace(/>=/g, '≥').replace(/<=/g, '≤').replace(/\s*([=<>≤≥])\s*/g, ' $1 ').replace(/([\w)²³⁴⁵⁶⁷⁸⁹π!|])\s*([+\-−])\s*(?=[\w(√π.|])/g, '$1 $2 ').replace(/-/g, '−').replace(/\s+/g, ' ');
  }

  // ------------------------------------------------------------------ the answer
  // { text: what to show, copy: what Enter copies, asked: what was typed, as it's written, kind: 'math' | 'unit' | 'base' | 'solve', note: said beside what you typed,
  //   more: [{ label, text, copy }] } or null: more is the rest of it, a line each (the same in decimals; an ellipse's foci).
  // force: the launcher's "=" prefix (a plain number, a constant: answered too). exact: fractions and roots stay as they are;
  // otherwise in decimals.
  let last = null;
  function answer(raw, { force = false, exact = false } = {}) {
    // (asked twice for each thing you type: at once, and again when the web's suggestions are in)
    const key = `${force}|${exact}|${raw}`;
    if (last && last.key === key) return last.a;
    const a = work(String(raw || ''), force, exact);
    if (a) a.asked = a.kind === 'math' || a.kind === 'solve' ? pretty(raw) : String(raw).trim();
    last = { key, a };
    return a;
  }
  function work(raw, force, exact) {
    if (raw.length > 200) return null;
    // ("what is 2+2", "2+2=")
    const text = raw.trim().replace(/^(?:what\s+is|what's|calculate|calc|convert)\s+/i, '').replace(/\?+$/, '').trim(), sum = text.replace(/\s*=\s*$/, '').trim();
    if (!sum) return null;
    // (dates, phone numbers, versions: not sums; nor "9/11", "24/7", "50/50", searches far more often than
    // fractions: "9 / 11" or "=9/11" is one)
    if (!force && (/^\+?\d+(?:-\d+)+$/.test(sum) || /^\d{1,4}([-/.])\d{1,2}\1\d{1,4}$/.test(sum) || /^\d{1,2}\/\d{1,2}$/.test(sum))) return null;
    const simplify = /^simplify\s+/i.exec(sum), tokens = tokenize(normalize(simplify ? sum.slice(simplify[0].length) : sum));
    const a = tokens && tokens.length ? conversion(tokens) || math(tokens, force || !!simplify, exact || !!simplify, simplify ? sum.slice(simplify[0].length) : sum) : null;
    if (a) return a;
    // An unknown in it: read in only then. (nearly everything you type has none)
    if (!/[=<>≤≥^²³⁴(|]|^(?:solve|factor|expand|simplify|roots|zeros)/i.test(text) || !/[a-z]|^factor/i.test(text)) return null;
    try { return solver().answer(sum, { force, exact }); } catch (e) { console.error('[calc]', e); return null; }
  }

  // A number, as shown: { exact, decimal } in writing (null: there's no such form worth showing).
  function forms({ x, v }) {
    const n = x && X.asInt(x);
    if (n !== null && n !== undefined) {
      const long = X.digits(n, true);
      // (whole numbers in full while there's room: 100! isn't)
      const near = Number.isFinite(v) ? numText(v) : `${n < 0n ? '-' : ''}${String(n < 0n ? -n : n).replace(/^(\d)(\d{8}).*$/, '$1.$2').replace(/\.?0+$/, '')}e+${String(n < 0n ? -n : n).length - 1}`;
      return Math.abs(v) < 1e21 ? { exact: long, decimal: long } : { exact: long.length <= 60 ? long : null, decimal: near };
    }
    const s = x && !X.hasLn(x) && !X.hasE(x) ? X.text(x, { group: X.isRat(x) }) : null;
    return { exact: s && s.length <= 48 ? s : null, decimal: numText(v) };
  }
  // (a fraction whose decimals end within what's shown)
  const ends = (x) => { const r = x && X.asRat(x); if (!r) return false; let d = r.d; for (const p of [2n, 5n]) while (d % p === 0n) d /= p; return d === 1n && r.d < 1000000000000n; };

  function line(text, extra) { const shown = minus(text); return Object.assign({ text: shown, copy: plainMinus(text).replace(/(\d),(?=\d{3})/g, '$1') }, extra); }

  function math(tokens, force, exact, src) {
    let r, tree, ops;
    try { ({ tree, ops } = parseTree(tokens)); r = valueOf(tree); } catch { return null; }
    if (!r) return null;
    const literal = tokens.length === 1 && tokens[0].t === 'num' && tokens[0].base;
    if (!ops && !force && !literal) return null;
    const f = forms(r), dec = some(tree, (n) => !!n.dec), q = r.x && X.asRat(r.x);
    // (typed with a point in it, it's told with one: 49.99 × 1.07 isn't wanted as 534893/10000)
    // (nor √2.1234567 as √21234567/3163)
    if (dec && !q && f.exact && /\d{5}/.test(f.exact)) f.exact = null;
    const first = exact && f.exact && !(dec && q) ? 'exact' : 'decimal', other = first === 'exact' ? 'decimal' : 'exact';
    let second = f[other] && f[other] !== f[first] ? f[other] : null;
    if (second && other === 'exact' && (typed(second) === typed(src) || (q && ((dec && (ends(r.x) || q.d > 1000n)) || q.d > 1000000n)))) second = null;
    const waves = some(tree, (n) => n.k === 'fn' && WAVES.has(n.name) && n.args.some((a) => !some(a, (m) => m.k === 'deg' || (m.k === 'const' && m.name !== 'e'))) && !(n.args[0] && n.args[0].k === 'num' && !n.args[0].v));
    const more = second ? [line(second, { label: other === 'exact' ? 'Exactly' : 'In decimals' })] : [];
    return line(f[first], { kind: 'math', more, note: waves ? 'In radians: for degrees, sin(30°)' : '' });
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
      const amountOf = (l) => { try { return valueOf(parseTree(l).tree); } catch { return null; } };
      if (FRACTION.has(to)) return fraction(before, amountOf(before));
      if (BASES[to]) {
        const r = amountOf(before);
        if (!r) continue;
        if (BASES[to] === 10 && !Number.isInteger(r.v)) return line(numText(r.v), { kind: 'math' });
        if (!Number.isSafeInteger(r.v)) return null;
        return baseAnswer(r.v, BASES[to]);
      }
      const last = before[before.length - 1];
      if (!last || last.t !== 'id' || before.length < 2) continue;
      const from = last.v;
      const got = amountOf(before.slice(0, -1)), amount = got ? got.v : NaN;
      if (!Number.isFinite(amount)) continue;
      if (TEMP[from] && TEMP[to]) return measure(TEMP[to].fromK(TEMP[from].toK(amount)), ' ' + TEMP[to].sym);
      const a = U[from], b = U[to];
      if (a && b && a.kind === b.kind) {
        const sym = SHOW[b.sym] || b.sym;
        return measure(amount * a.factor / b.factor, sym === '°' ? sym : ' ' + sym);
      }
    }
    return null;
  }
  const measure = (v, unitName) => ({ text: minus(numText(v, 6)) + unitName, copy: numText(v, 6, false), kind: 'unit' });

  // "0.375 to fraction"; and for 0.3333, what it's likely short for.
  const FRACTION = new Set(['fraction', 'fractions', 'frac', 'exact', 'radical', 'radicals']);
  function fraction(tokens, r) {
    if (!r || !r.x) return null;
    const s = X.text(r.x, { group: true }), q = X.asRat(r.x), more = [], tk = tokens.length === 1 ? tokens[0] : null;
    if (s.length > 60) return null;
    const places = tk && tk.t === 'num' && /^\d*\.(\d{3,})$/.exec(tk.src || '');
    if (places && q && q.d > 100n) {
      const off = 1 / 10 ** places[1].length;
      for (let d = 1; d <= 99; d++) { const n = Math.round(r.v * d); if (Math.abs(n / d - r.v) < off && BigInt(d) !== q.d) { more.push(line(`${n}/${d}`, { label: `About, to ${places[1].length} places` })); break; } }
    }
    return line(s, { kind: 'math', more });
  }

  function baseAnswer(n, base) {
    const neg = n < 0;
    const digits = Math.abs(n).toString(base).toUpperCase();
    const prefix = { 16: '0x', 2: '0b', 8: '0o', 10: '' }[base];
    const shown = base === 10 ? minus(numText(n)) : (neg ? '−' : '') + prefix + digits;
    return { text: shown, copy: (neg ? '-' : '') + (base === 10 ? String(Math.abs(n)) : digits), kind: 'base' };
  }

  return { answer, evaluate, numText, normalize, normalizeAlg, tokenize, parseTree, run, valueOf, some, forms, line, minus, pretty, DECIMALS, EXACT, CONST };
});
