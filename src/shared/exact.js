/* Bifrost — numbers kept as they are, for the launcher's answers (calc.js, solve.js): fractions, roots, π, e and logarithms,
   not rounded to decimals. A number is a sum of terms, each a fraction times powers of primes (2^(1/2) is √2, 2^(1/3)·3^(1/2) is
   ∛2√3) and of π, e and "ln2". Written that way it's always in simplest form, and two that are equal are written the same.
   Anything that can't be (sin 1, √(1 + √2), a number too big to take apart) throws NOT_EXACT, and is worked out in decimals. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WBExact = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const NOT_EXACT = new Error('not exact'), UNDEFINED = new Error('undefined');   // (made once: they're thrown as you type)
  const no = () => { throw NOT_EXACT; };
  const undef = () => { throw UNDEFINED; };

  // ------------------------------------------------------------------ fractions: { n, d }, d above 0, in lowest terms
  const absB = (a) => (a < 0n ? -a : a);
  function gcd(a, b) { a = absB(a); b = absB(b); while (b) [a, b] = [b, a % b]; return a; }
  function rat(n, d = 1n) {
    if (typeof n !== 'bigint') n = BigInt(n);
    if (typeof d !== 'bigint') d = BigInt(d);
    if (d === 0n) undef();
    if (d < 0n) { n = -n; d = -d; }
    const g = gcd(n, d);
    return g > 1n ? { n: n / g, d: d / g } : { n, d };
  }
  const R0 = rat(0), R1 = rat(1), HALF = rat(1, 2);
  const radd = (a, b) => rat(a.n * b.d + b.n * a.d, a.d * b.d);
  const rsub = (a, b) => rat(a.n * b.d - b.n * a.d, a.d * b.d);
  const rmul = (a, b) => rat(a.n * b.n, a.d * b.d);
  const rdiv = (a, b) => rat(a.n * b.d, a.d * b.n);
  const rneg = (a) => ({ n: -a.n, d: a.d });
  const rcmp = (a, b) => { const x = a.n * b.d - b.n * a.d; return x < 0n ? -1 : x > 0n ? 1 : 0; };
  const rfloor = (a) => { const q = a.n / a.d; return a.n < 0n && a.n % a.d ? q - 1n : q; };
  const bits = (b) => absB(b).toString(16).length * 4;
  function rpow(a, k) {   // (k: a whole number, a bigint)
    const e = absB(k);
    if (e > 20000n || Number(e) * Math.max(bits(a.n), bits(a.d)) > 8000 && !(absB(a.n) <= 1n && a.d === 1n)) no();
    return k < 0n ? rat(a.d ** e, a.n ** e) : { n: a.n ** e, d: a.d ** e };
  }
  function rnum(a) {
    const x = Number(a.n), y = Number(a.d);
    if (Number.isFinite(x) && Number.isFinite(y)) return x / y;
    const cut = BigInt(Math.max(0, Math.min(bits(a.n), bits(a.d)) - 200));
    return Number(a.n >> cut) / Number(a.d >> cut);
  }
  // "0.375", "2.5e3" → a fraction
  function parse(src) {
    const m = /^(\d*)\.?(\d*)(?:e([+-]?\d+))?$/i.exec(src.replace(/,/g, ''));
    if (!m || Math.abs(Number(m[3] || 0)) > 400) no();
    const e = Number(m[3] || 0) - m[2].length, n = BigInt((m[1] + m[2]) || '0');
    return e >= 0 ? rat(n * 10n ** BigInt(e)) : rat(n, 10n ** BigInt(-e));
  }

  // ------------------------------------------------------------------ primes and roots of whole numbers
  let primes = null;
  function sieve() {
    const N = 100000, no2 = new Uint8Array(N + 1);
    primes = [];
    for (let i = 2; i <= N; i++) { if (no2[i]) continue; primes.push(i); for (let j = i * i; j <= N; j += i) no2[j] = 1; }
  }
  // The whole k-th root of n, or null when it hasn't one.
  function iroot(n, k) {
    if (n < 2n) return n;
    const K = BigInt(k);
    let x = BigInt(Math.floor(Math.min(1e15, Number(n) ** (1 / k)))) + 1n;
    if (n >= 1n << 1000n || !Number.isFinite(Number(n))) x = 1n << BigInt(Math.ceil(bits(n) / k) + 1);
    if (x ** K < n) x = 1n << BigInt(Math.ceil(bits(n) / k) + 1);
    for (;;) { const y = ((K - 1n) * x + n / x ** (K - 1n)) / K; if (y >= x) break; x = y; }
    return x ** K === n ? x : null;
  }
  function factor(n) {   // n above 0 → [[prime, how many times]]
    const out = [];
    if (n === 1n) return out;
    if (!primes) sieve();
    const take = (p) => { let e = 0; while (n % p === 0n) { n /= p; e++; } if (e) out.push([p, e]); };
    // (small enough for plain numbers: many times as fast)
    let m = n <= 9007199254740991n ? Number(n) : 0;
    for (const p of primes) {
      if (m) {
        if (p * p > m) break;
        if (m % p) continue;
        take(BigInt(p)); m = Number(n);
      } else if (n % BigInt(p) === 0n) { take(BigInt(p)); if (n <= 9007199254740991n) m = Number(n); }
    }
    if (n > 1n) {
      if (n < 10000000000n) out.push([n, 1]);
      else {
        // (what's left has only big primes in it: a square or a cube of one at most is known for what it is)
        const two = iroot(n, 2), three = two ? null : iroot(n, 3), r = two || three;
        if (!r || r >= 10000000000n) no();
        out.push([r, two ? 2 : 3]);
      }
    }
    return out;
  }

  // ------------------------------------------------------------------ terms
  // { c: fraction, b: [[prime or name, exponent]], key }. A prime's exponent is from 0 up to 1: the whole part is in c.
  function mono(c, parts) {
    const m = new Map(), b = [];
    for (const [p, e] of parts) { const had = m.get(p); m.set(p, had ? radd(had, e) : e); }
    for (let [p, e] of m) {
      if (typeof p === 'bigint') { const k = rfloor(e); if (k) { c = rmul(c, rpow({ n: p, d: 1n }, k)); e = rsub(e, rat(k)); } }
      if (e.n) b.push([p, e]);
    }
    b.sort(([p], [q]) => (typeof p === typeof q ? (p < q ? -1 : 1) : typeof p === 'bigint' ? -1 : 1));
    return { c, b, key: b.map(([p, e]) => `${p}:${e.n}/${e.d}`).join('|') };
  }
  function of(...terms) {
    const x = new Map();
    for (const t of terms) {
      if (!t.c.n) continue;
      const had = x.get(t.key);
      if (!had) { x.set(t.key, t); continue; }
      const c = radd(had.c, t.c);
      if (c.n) x.set(t.key, { c, b: t.b, key: t.key }); else x.delete(t.key);
    }
    if (x.size > 60) no();
    return x;
  }
  const from = (r) => of({ c: typeof r === 'object' ? r : rat(r), b: [], key: '' });
  const atom = (name, e = R1) => of(mono(R1, [[name, e]]));
  const ZERO = from(0), ONE = from(1), PI = atom('π'), E = atom('e');

  const isZero = (x) => x.size === 0;
  const isRat = (x) => x.size === 0 || (x.size === 1 && x.has(''));
  const asRat = (x) => (x.size === 0 ? R0 : isRat(x) ? x.get('').c : null);
  const asInt = (x) => { const r = asRat(x); return r && r.d === 1n ? r.n : null; };
  const add = (x, y) => of(...x.values(), ...y.values());
  const neg = (x) => new Map([...x].map(([k, t]) => [k, { c: rneg(t.c), b: t.b, key: k }]));
  const sub = (x, y) => add(x, neg(y));
  const scale = (x, r) => (r.n ? new Map([...x].map(([k, t]) => [k, { c: rmul(t.c, r), b: t.b, key: k }])) : ZERO);
  function mul(x, y) {
    if (isRat(x)) return scale(y, asRat(x));
    if (isRat(y)) return scale(x, asRat(y));
    if (x.size * y.size > 400) no();
    const out = [];
    for (const s of x.values()) for (const t of y.values()) out.push(mono(rmul(s.c, t.c), s.b.concat(t.b)));
    return of(...out);
  }
  const baseNum = (p) => (typeof p === 'bigint' ? Number(p) : p === 'π' ? Math.PI : p === 'e' ? Math.E : Math.log(Number(p.slice(2))));
  function num(x) {
    let s = 0;
    for (const t of x.values()) { let v = rnum(t.c); for (const [p, e] of t.b) v *= baseNum(p) ** rnum(e); s += v; }
    return s;
  }
  const sign = (x) => (isZero(x) ? 0 : isRat(x) ? (asRat(x).n < 0n ? -1 : 1) : Math.sign(num(x)));
  const same = (x, y) => isZero(sub(x, y));

  // x = r·y for a fraction r? (ln 8 over ln 2 is 3)
  function ratio(x, y) {
    if (x.size !== y.size || !x.size) return null;
    let r = null;
    for (const [k, t] of x) { const u = y.get(k); if (!u) return null; const q = rdiv(t.c, u.c); if (r && rcmp(r, q)) return null; r = q; }
    return r;
  }
  function inv(x) {
    if (isZero(x)) undef();
    if (x.size === 1) { const [t] = x.values(); return of(mono(rdiv(R1, t.c), t.b.map(([p, e]) => [p, rneg(e)]))); }
    const terms = [...x.values()];
    // (a sum of logarithms is one: ln 2 + ln 5 is ln 10)
    const l = lnOf(terms);
    if (l && l.d === 1n && l.n > 1n) return of(mono(rdiv(R1, l.q), [['ln' + l.n, rat(-1)]]));
    // Square roots under a fraction go up into it: times the same with one prime's roots the other way round, till there's none.
    if (terms.some((t) => t.b.some(([p, e]) => typeof p !== 'bigint' || e.d !== 2n))) no();
    const p = terms.find((t) => t.b.length).b[0][0];
    const turned = new Map(terms.map((t) => [t.key, t.b.some(([q]) => q === p) ? { c: rneg(t.c), b: t.b, key: t.key } : t]));
    return mul(turned, inv(mul(x, turned)));
  }
  function div(x, y) {
    if (isZero(y)) undef();
    if (isRat(y)) return scale(x, rdiv(R1, asRat(y)));
    const r = ratio(x, y);
    return r ? from(r) : mul(x, inv(y));
  }

  // x to a fraction's power.
  function pow(x, q) {
    if (!q.n) return ONE;
    if (isZero(x)) return q.n < 0n ? undef() : ZERO;
    if (q.d === 1n) {
      const k = absB(q.n);
      if (x.size === 1) { const [t] = x.values(); return of(mono(rpow(t.c, q.n), t.b.map(([p, e]) => [p, rmul(e, q)]))); }
      if (k > 40n) no();
      let out = ONE;
      for (let i = 0n; i < k; i++) out = mul(out, x);
      return q.n < 0n ? inv(out) : out;
    }
    // (1.07^2.3456789 is a root a hundred million deep: in decimals, then)
    if (q.d > 400n || absB(q.n) > 2000n * q.d) no();
    if (sign(x) < 0) undef();
    if (x.size === 1) {
      const [t] = x.values(), parts = t.b.map(([p, e]) => [p, rmul(e, q)]);
      // (a perfect power first: √(10^30) needn't be taken apart)
      const n = iroot(t.c.n, Number(q.d)), d = iroot(t.c.d, Number(q.d));
      if (n !== null && d !== null) return of(mono(rpow({ n, d }, q.n), parts));
      for (const [p, e] of factor(t.c.n)) parts.push([p, rmul(rat(e), q)]);
      for (const [p, e] of factor(t.c.d)) parts.push([p, rmul(rat(-e), q)]);
      return of(mono(R1, parts));
    }
    // √(3 + 2√2) is 1 + √2
    if (q.d !== 2n || x.size !== 2 || !x.has('')) no();
    const a = x.get('').c, s = [...x.values()].find((t) => t.key), y2 = asRat(mul(of(s), of(s)));
    if (!y2) no();
    const left = rsub(rmul(a, a), y2);
    if (left.n < 0n) no();
    const rn = iroot(left.n, 2), rd = iroot(left.d, 2);
    if (rn === null || rd === null) no();
    const r = rat(rn, rd), u = pow(from(rmul(radd(a, r), HALF)), HALF), w = pow(from(rmul(rsub(a, r), HALF)), HALF);
    return pow(s.c.n < 0n ? sub(u, w) : add(u, w), rat(q.n));
  }
  const sqrt = (x) => pow(x, HALF);
  const cbrt = (x) => (sign(x) < 0 ? neg(pow(neg(x), rat(1, 3))) : pow(x, rat(1, 3)));

  // ------------------------------------------------------------------ logarithms, and the sines there are roots for
  // Terms that are all fractions of logarithms, as one: q·ln(n/d).
  function lnOf(terms) {
    if (!terms.length || !terms.every((t) => t.b.length === 1 && String(t.b[0][0]).startsWith('ln') && t.b[0][1].n === 1n && t.b[0][1].d === 1n)) return null;
    let l = 1n, whole = 0n;
    for (const t of terms) l = l * t.c.d / gcd(l, t.c.d);
    for (const t of terms) whole = gcd(whole, t.c.n * (l / t.c.d));
    let n = 1n, d = 1n;
    for (const t of terms) {
      const k = t.c.n * (l / t.c.d) / whole, p = BigInt(t.b[0][0].slice(2));
      if (absB(k) > 64n) return null;
      if (k > 0n) n *= p ** k; else d *= p ** -k;
    }
    return n > 1000000000n || d > 1000000000n ? null : { q: rat(whole, l), n, d };
  }
  function ln(x) {
    if (sign(x) <= 0) undef();
    if (x.size !== 1) no();
    const [t] = x.values(), out = [], put = (p, e) => out.push(mono(e, [['ln' + p, R1]]));
    for (const [p, e] of factor(t.c.n)) put(p, rat(e));
    for (const [p, e] of factor(t.c.d)) put(p, rat(-e));
    for (const [p, e] of t.b) { if (typeof p === 'bigint') put(p, e); else if (p === 'e') out.push({ c: e, b: [], key: '' }); else no(); }
    return of(...out);
  }
  function exp(x) {
    const parts = [];
    for (const t of x.values()) {
      if (!t.key) parts.push(['e', t.c]);
      else if (t.b.length === 1 && /^ln\d/.test(t.b[0][0]) && t.b[0][1].n === 1n && t.b[0][1].d === 1n) for (const [p, e] of factor(BigInt(t.b[0][0].slice(2)))) parts.push([p, rmul(t.c, rat(e))]);
      else no();
    }
    return of(mono(R1, parts));
  }
  // sin(q·π), for the angles whose sine is made of square roots: every 15° and every other 18°.
  const root = (n) => pow(from(n), HALF);
  let SINES = null;
  function sinPi(q) {
    if (!SINES) SINES = { '0/1': ZERO, '1/12': scale(sub(root(6), root(2)), rat(1, 4)), '1/10': scale(sub(root(5), ONE), rat(1, 4)), '1/6': from(HALF), '1/4': scale(root(2), HALF), '3/10': scale(add(root(5), ONE), rat(1, 4)), '1/3': scale(root(3), HALF), '5/12': scale(add(root(6), root(2)), rat(1, 4)), '1/2': ONE };
    q = rsub(q, rat(2n * rfloor(rmul(q, HALF))));   // (from 0 up to 2)
    let minus = false;
    if (rcmp(q, R1) >= 0) { q = rsub(q, R1); minus = true; }
    if (rcmp(q, HALF) > 0) q = rsub(R1, q);
    const s = SINES[`${q.n}/${q.d}`] || no();
    return minus ? neg(s) : s;
  }
  const turns = (x) => { if (isZero(x)) return R0; const t = x.size === 1 && x.get('π:1/1'); return t ? t.c : no(); };   // (x as a part of π)
  const sin = (x) => sinPi(turns(x));
  const cos = (x) => sinPi(radd(turns(x), HALF));
  const tan = (x) => div(sin(x), cos(x));
  // …and back: the angle whose sine (tangent) that is.
  function arc(x, back, there) {
    const a = back(num(x)) / Math.PI;
    if (!Number.isFinite(a)) undef();
    for (const d of [12, 10]) {
      const k = Math.round(a * d);
      if (Math.abs(a * d - k) > 1e-9) continue;
      const y = scale(PI, rat(k, d));
      try { if (same(there(y), x)) return y; } catch (e) { if (e !== NOT_EXACT && e !== UNDEFINED) throw e; }
    }
    return no();
  }
  const asin = (x) => arc(x, Math.asin, sin), atan = (x) => arc(x, Math.atan, tan);
  const acos = (x) => { if (Math.abs(num(x)) > 1 + 1e-12) undef(); return sub(scale(PI, HALF), asin(x)); };

  // ------------------------------------------------------------------ in writing
  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  const sup = (k) => String(k).replace(/[-\d]/g, (c) => SUP[c]);
  const digits = (n, group) => (group ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') : String(n));
  const lcm = (a, b) => a * b / gcd(a, b);

  // One term, without its sign: what's over the line and what's under it. i: times the square root of −1.
  function parts({ c, b }, { group = false, i = false } = {}) {
    const roots = new Map(), up = [], down = [];
    let under = '';   // (π's and e's own square roots, in with the rest: √(2π))
    for (const [p, e] of b) {
      if (typeof p === 'bigint') { const k = Number(e.d); roots.set(k, (roots.get(k) || 1n) * p ** e.n); continue; }
      const name = p.startsWith('ln') ? `ln(${p.slice(2)})` : p;
      let a = { n: absB(e.n), d: e.d };
      if (e.d === 2n && e.n > 0n && !p.startsWith('ln')) { under += p; a = { n: (e.n - 1n) / 2n, d: 1n }; if (!a.n) continue; }
      const s = a.d === 1n ? name + (a.n === 1n ? '' : sup(a.n)) : a.n === 1n && a.d === 2n ? '√' + name : `${name}^(${a.n}/${a.d})`;
      (e.n > 0n ? up : down).push(s);
    }
    if (under && !roots.has(2)) roots.set(2, '');
    const root = [...roots].sort((x, y) => x[0] - y[0]).map(([k, n]) => (k === 2 ? '√' : k === 3 ? '∛' : sup(k) + '√') + (k === 2 && under ? (n || under.length > 1 ? `(${n}${under})` : under) : n)).join('');
    // (π before the root: 2π√7, not 2√7π)
    const front = up.filter((s) => !/^(?:√|ln)/.test(s)).join(''), back = up.filter((s) => /^(?:√|ln)/.test(s)).join(''), head = (i ? 'i' : '') + front + root;
    const rest = head + (back.startsWith('ln') && (head || absB(c.n) !== 1n) ? ' ' : '') + back;
    return { up: (absB(c.n) === 1n && rest ? '' : digits(absB(c.n), group)) + rest, down: [...(c.d === 1n ? [] : [digits(c.d, group)]), ...down] };
  }
  const over = ({ up, down }) => up + (down.length ? '/' + (down.length > 1 ? `(${down.join('')})` : down[0]) : '');
  const plainRoots = (x) => [...x.values()].every((t) => t.b.every(([p]) => typeof p === 'bigint'));
  function ordered(x) {
    const l = [...x.values()].sort((s, t) => s.b.length - t.b.length || (s.b.length ? baseNum(s.b[0][0]) - baseNum(t.b[0][0]) : 0) || (s.key < t.key ? -1 : 1));
    // (what's added first: "√5 − 1", not "−1 + √5")
    const i = l[0].c.n < 0n ? l.findIndex((t) => t.c.n > 0n) : 0;
    if (i > 0) l.unshift(...l.splice(i, 1));
    return l;
  }
  const joined = (list) => list.map(([minus, s], i) => (i ? (minus ? ' − ' : ' + ') : minus ? '−' : '') + s).join('');
  const denominator = (x) => [...x.values()].reduce((d, t) => lcm(d, t.c.d), 1n);
  const overOne = (x, D, o) => joined(ordered(x).map((t) => [t.c.n < 0n, over(parts({ c: rmul(t.c, rat(D)), b: t.b }, o))]));

  // "5/2", "3√2/4", "(1 + √5)/2", "2π/3".
  function text(x, o = {}) {
    if (isZero(x)) return '0';
    const l = x.size > 1 ? lnOf([...x.values()]) : null;
    if (l) return (l.q.n < 0n ? '−' : '') + over({ up: (absB(l.q.n) === 1n ? '' : absB(l.q.n) + ' ') + `ln(${l.n}${l.d === 1n ? '' : '/' + l.d})`, down: l.q.d === 1n ? [] : [String(l.q.d)] });
    if (x.size === 1) { const [t] = x.values(); return (t.c.n < 0n ? '−' : '') + over(parts(t, o)); }
    const D = plainRoots(x) ? denominator(x) : 1n;
    return D === 1n ? overOne(x, 1n, o) : `(${overOne(x, D, o)})/${digits(D, o.group)}`;
  }
  // The two of c ± d: "(1 ± √5)/2", "±√3", and with i: "−1 ± 2i", "(1 ± i√3)/2".
  function plusMinus(c, d, { i = false } = {}) {
    if (sign(d) < 0) d = neg(d);
    const one = (D) => (d.size === 1 ? over(parts({ c: rmul([...d.values()][0].c, rat(D)), b: [...d.values()][0].b }, { i })) : `(${overOne(d, D, {})})${i ? 'i' : ''}`);
    if (isZero(c)) return '±' + one(1n);
    const D = plainRoots(c) && plainRoots(d) ? lcm(denominator(c), denominator(d)) : 1n, s = `${overOne(c, D, {})} ± ${one(D)}`;
    return D === 1n ? s : `(${s})/${D}`;
  }

  return {
    NOT_EXACT, UNDEFINED, rat, radd, rsub, rmul, rdiv, rneg, rcmp, rfloor, rpow, rnum, parse, gcd, lcm, iroot, factor,
    ZERO, ONE, PI, E, from, isZero, isRat, asRat, asInt, add, sub, neg, mul, div, inv, scale, pow, sqrt, cbrt, num, sign, same,
    ln, exp, sin, cos, tan, asin, acos, atan, text, plusMinus, sup, digits,
    hasLn: (x) => [...x.values()].some((t) => t.b.some(([p]) => String(p).startsWith('ln'))),
    hasE: (x) => [...x.values()].some((t) => t.b.some(([p]) => p === 'e')),
  };
});
