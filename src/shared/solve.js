/* Bifrost — equations in the launcher (calc.js hands over whatever has an unknown in it): one unknown ("2x+3=11",
   "x^3-6x^2+11x-6=0", "2^x=10", "|2x-1|=7", "sin(x)=1/2"), inequalities ("x^2-4>0"), lines and conics in x and y ("x^2+y^2=25",
   "y=x^2-4x+3", "x^2/9-y^2/16=1"), several at once ("x+y=10, x-y=2"), a formula for one of its letters ("solve v=d/t for t"),
   and factoring and expanding. Solutions are kept as they are (exact.js) wherever they can be: x = (1 ± √5)/2.
   A solution is only said when it's been put back into what was typed and found to fit; null: not something to solve. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./exact'), () => require('./calc'));
  else root.WBSolve = factory(root.WBExact, () => root.WBCalc);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (X, load) {
  'use strict';

  let theirs = null;
  const calc = () => theirs || (theirs = load());   // (it needs this one too, so not until it's asked something)

  const R = X.rat, TINY = 1e-9;
  const NOT_POLY = new Error('not a polynomial');
  const caught = (e) => e === X.NOT_EXACT || e === X.UNDEFINED || e === NOT_POLY || e instanceof RangeError;
  const attempt = (f, other = null) => { try { return f(); } catch (e) { if (caught(e)) return other; throw e; } };

  // ------------------------------------------------------------------ values: exact where that can be, and always in decimals
  const V = (x) => ({ x, v: X.num(x) }), approx = (v) => ({ x: null, v });
  const int = (n) => V(X.from(n));
  const both = (f, g) => (a, b) => { const x = a.x && b.x ? attempt(() => f(a.x, b.x)) : null; return x ? V(x) : approx(g(a.v, b.v)); };
  const vadd = both(X.add, (a, b) => a + b), vsub = both(X.sub, (a, b) => a - b), vmul = both(X.mul, (a, b) => a * b), vdiv = both(X.div, (a, b) => a / b);
  const one = (f, g) => (a) => { const x = a.x ? attempt(() => f(a.x)) : null; return x ? V(x) : approx(g(a.v)); };
  const vneg = one(X.neg, (a) => -a), vsqrt = one(X.sqrt, Math.sqrt), vabs = (a) => (a.v < 0 ? vneg(a) : a);
  const isZero = (a) => (a.x ? X.isZero(a.x) : Math.abs(a.v) < TINY);
  const vsign = (a) => (isZero(a) ? 0 : Math.sign(a.v));
  const half = (a) => vdiv(a, int(2)), sq = (a) => vmul(a, a);

  // ------------------------------------------------------------------ polynomials: "1,0" (x¹y⁰) → its coefficient
  const pconst = (x, n) => (X.isZero(x) ? new Map() : new Map([[Array(n).fill(0).join(), x]]));
  function padd(a, b) {
    const out = new Map(a);
    for (const [k, x] of b) { const s = out.has(k) ? X.add(out.get(k), x) : x; if (X.isZero(s)) out.delete(k); else out.set(k, s); }
    return out;
  }
  const pscale = (a, x) => { const out = new Map(); if (!X.isZero(x)) for (const [k, y] of a) out.set(k, X.mul(y, x)); return out; };
  const MINUS = X.from(-1);
  function pmul(a, b) {
    if (a.size * b.size > 4000) throw X.NOT_EXACT;
    let out = new Map();
    for (const [k, x] of a) {
      const e = k.split(',').map(Number), part = new Map();
      for (const [l, y] of b) part.set(l.split(',').map((n, i) => Number(n) + e[i]).join(), X.mul(x, y));
      out = padd(out, part);
    }
    return out;
  }
  const zeroKey = (k) => !/[1-9]/.test(k);
  const constOf = (p) => (p.size === 0 ? X.ZERO : p.size === 1 && zeroKey([...p.keys()][0]) ? [...p.values()][0] : null);
  const degreeIn = (p, i) => Math.max(0, ...[...p.keys()].map((k) => Number(k.split(',')[i])));
  const totalDegree = (p) => Math.max(0, ...[...p.keys()].map((k) => k.split(',').reduce((a, b) => a + Number(b), 0)));

  // Trees worked out as one polynomial over another: { n, d }. vars: its unknowns, in order. node(n): one of them, for a part of
  // the tree that's treated as one.
  function fractions(vars, node = null) {
    const C = calc(), N = vars.length, c = (x) => ({ n: pconst(x, N), d: pconst(X.ONE, N) }), fixed = (a) => { const n = constOf(a.n), d = constOf(a.d); return n && d ? X.div(n, d) : null; };
    const unknown = (i) => ({ n: new Map([[vars.map((_, j) => (i === j ? 1 : 0)).join(), X.ONE]]), d: pconst(X.ONE, N) });
    const tidy = (a) => { const d = constOf(a.d); if (d && X.isZero(d)) throw X.UNDEFINED; return d && !X.same(d, X.ONE) ? { n: pscale(a.n, X.inv(d)), d: pconst(X.ONE, N) } : a; };
    const sameD = (a, b) => a.d.size === b.d.size && [...a.d].every(([k, x]) => b.d.has(k) && X.same(x, b.d.get(k)));
    const mul = (a, b) => tidy({ n: pmul(a.n, b.n), d: pmul(a.d, b.d) });
    const add = (a, b) => tidy(sameD(a, b) ? { n: padd(a.n, b.n), d: a.d } : { n: padd(pmul(a.n, b.d), pmul(b.n, a.d)), d: pmul(a.d, b.d) });
    const neg = (a) => ({ n: pscale(a.n, MINUS), d: a.d }), only = (f) => (...l) => { const x = l.map(fixed); if (x.some((y) => !y)) throw NOT_POLY; return c(f(...x)); };
    const A = {
      num: (n) => c(X.from(n.r)), constant: (name) => c(C.EXACT.constant(name)), variable: (name) => unknown(vars.indexOf(name)),
      add, sub: (a, b) => add(a, neg(b)), neg, mul, div: (a, b) => { if (!b.n.size) throw X.UNDEFINED; return mul(a, { n: b.d, d: b.n }); },
      pow(a, b) {
        const e = fixed(b), x = fixed(a);
        if (!e) throw NOT_POLY;
        if (x) return c(C.EXACT.pow(x, e));
        const k = X.asInt(e);
        if (k === null) throw NOT_POLY;
        if (k > 16n || k < -16n) throw X.NOT_EXACT;
        const m = k < 0n ? { n: a.d, d: a.n } : a;
        let out = c(X.ONE);
        for (let i = 0; i < Math.abs(Number(k)); i++) out = mul(out, m);
        return out;
      },
      mod: only(C.EXACT.mod), fact: only(C.EXACT.fact), fn: (name, args) => only((...l) => C.EXACT.fn(name, l))(...args),
      node: node ? (n) => node(n, { c, unknown, mul }) : null,
    };
    return A;
  }
  const fractionOf = (tree, vars, node) => calc().run(tree, fractions(vars, node));

  // One unknown: its coefficients, from the constant up.
  function row(p, i = 0) {
    const out = [];
    for (const [k, x] of p) { const e = Number(k.split(',')[i]); out[e] = x; }
    for (let j = 0; j < out.length; j++) if (!out[j]) out[j] = X.ZERO;
    return out;
  }
  const trim = (a) => { a = a.slice(); while (a.length && X.isZero(a[a.length - 1])) a.pop(); return a; };

  // ------------------------------------------------------------------ whole-number polynomials: [c0, c1, …] of bigints
  const zg = (a) => a.reduce((g, c) => X.gcd(g, c), 0n) || 1n;
  function primitive(a) { a = a.slice(); while (a.length && a[a.length - 1] === 0n) a.pop(); if (!a.length) return a; let g = zg(a); if (a[a.length - 1] < 0n) g = -g; return a.map((c) => c / g); }
  function toWhole(a) {   // coefficients that are fractions → { p, by }: a = p·by
    const q = a.map((x) => X.asRat(x));
    if (q.some((x) => !x)) return null;
    const l = q.reduce((m, x) => X.lcm(m, x.d), 1n), z = q.map((x) => x.n * (l / x.d)), p = primitive(z);
    return { p, by: R(z[z.length - 1], p[p.length - 1] * l) };
  }
  // a over b when that comes out even (b primitive), or null.
  function zdiv(a, b) {
    a = a.slice();
    const out = [], n = b.length - 1, l = b[n];
    for (let i = a.length - 1; i >= n; i--) {
      if (a[i] % l) return null;
      const q = a[i] / l;
      out[i - n] = q;
      if (q) for (let j = 0; j <= n; j++) a[i - n + j] -= q * b[j];
    }
    return a.every((c) => c === 0n) ? out : null;
  }
  function zgcd(a, b) {
    a = primitive(a); b = primitive(b);
    while (b.length > 1) {
      let r = a.slice();
      const l = b[b.length - 1];
      while (r.length >= b.length) {
        const q = r[r.length - 1], s = r.length - b.length;
        r = r.map((c, i) => c * l - (i >= s ? q * b[i - s] : 0n));
        r.pop();
        while (r.length && r[r.length - 1] === 0n) r.pop();
      }
      a = b; b = primitive(r);
      if (!b.length) return a;
    }
    return b.length ? [1n] : a;
  }
  const deriv = (a) => a.slice(1).map((c, i) => c * BigInt(i + 1));

  // All its roots, in decimals, by the Aberth method: { re, im }. For ones that are all different.
  function rootsOf(c) {
    c = c.slice();
    while (c.length > 1 && !c[c.length - 1]) c.pop();
    const n = c.length - 1, a = c.map((x) => x / c[n]);
    if (n < 1) return [];
    const size = Math.max(...a.slice(0, n).map((x, i) => (x ? Math.abs(x) ** (1 / (n - i)) : 0)), 1e-300) || 1, z = [];
    for (let i = 0; i < n; i++) { const t = (2 * Math.PI * i) / n + 0.4; z.push([size * Math.cos(t), size * Math.sin(t)]); }
    const at = ([x, y]) => { let p = 0, q = 0, dp = 0, dq = 0; for (let i = n; i >= 0; i--) { [dp, dq] = [dp * x - dq * y + p, dp * y + dq * x + q]; [p, q] = [p * x - q * y + a[i], p * y + q * x]; } return [p, q, dp, dq]; };
    const over = (a1, b1, c1, d1) => { const m = c1 * c1 + d1 * d1; return m ? [(a1 * c1 + b1 * d1) / m, (b1 * c1 - a1 * d1) / m] : [0, 0]; };
    for (let turn = 0; turn < 500; turn++) {
      let most = 0;
      for (let i = 0; i < n; i++) {
        const [p, q, dp, dq] = at(z[i]);
        if (!p && !q) continue;
        const [u, w] = over(p, q, dp, dq);
        let s = 0, t = 0;
        for (let j = 0; j < n; j++) if (j !== i) { const [g, h] = over(1, 0, z[i][0] - z[j][0], z[i][1] - z[j][1]); s += g; t += h; }
        const [dx, dy] = over(u, w, 1 - (u * s - w * t), -(u * t + w * s));
        z[i] = [z[i][0] - dx, z[i][1] - dy];
        most = Math.max(most, Math.hypot(dx, dy) / (Math.hypot(...z[i]) || 1));
      }
      if (most < 1e-15) break;
    }
    return z.map(([re, im]) => {
      if (Math.abs(im) > 1e-7 * (Math.abs(re) + size * 1e-3)) return { re, im };
      // (a real one: put right with Newton's method along the line)
      let x = re;
      for (let k = 0; k < 4; k++) { const [p, , d] = at([x, 0]); if (!d || !Number.isFinite(p / d)) break; x -= p / d; }
      return { re: Math.abs(x - re) < 1e-5 * (1 + Math.abs(re)) ? x : re, im: 0 };
    });
  }

  // Into factors that can't be taken further with fractions: [{ p, m }], m how many times. Its roots say which there may be;
  // dividing says whether there are.
  function factored(p) {
    const out = [];
    let zeros = 0;
    while (p[0] === 0n) { p = p.slice(1); zeros++; }
    if (zeros) out.push({ p: [0n, 1n], m: zeros });
    if (p.length < 2) return out;
    // (each multiplicity on its own: roots that are the same are found badly)
    let g = zgcd(p, deriv(p)), rest = zdiv(p, g), m = 1;
    while (rest.length > 1) {
      const next = zgcd(rest, g), only = primitive(zdiv(rest, next));
      if (only.length > 1) for (const f of apart(only)) out.push({ p: f, m });
      g = zdiv(g, next); rest = next; m++;
    }
    const root = ({ p: f }) => (f.length === 2 ? -Number(f[0]) / Number(f[1]) : 0);   // (x itself first, then from the smallest root up)
    return out.sort((a, b) => a.p.length - b.p.length || (b.p[0] === 0n) - (a.p[0] === 0n) || root(a) - root(b) || Number(a.p[0] - b.p[0]));
  }
  function apart(p) {
    const n = p.length - 1;
    if (n < 2) return [p];
    const lead = Number(p[n]), all = rootsOf(p.map(Number)), units = [];
    for (const r of all) if (!r.im) units.push([-r.re, 1]); else if (r.im > 0) units.push([r.re * r.re + r.im * r.im, -2 * r.re, 1]);
    const times = (a, b) => { const o = Array(a.length + b.length - 1).fill(0); a.forEach((x, i) => b.forEach((y, j) => { o[i + j] += x * y; })); return o; };
    let found = null, tries = 0;
    const pick = (from, poly, left) => {
      if (found || tries > 3000) return;
      if (!left) {
        tries++;
        const c = poly.map((x) => x * lead);
        if (c.some((x) => Math.abs(x) > 4e15 || Math.abs(x - Math.round(x)) > 0.05)) return;
        const f = primitive(c.map((x) => BigInt(Math.round(x))));
        if (f.length === poly.length && zdiv(p, f)) found = f;
        return;
      }
      for (let i = from; i < units.length && !found; i++) if (units[i].length - 1 <= left) pick(i + 1, times(poly, units[i]), left - units[i].length + 1);
    };
    for (let k = 1; k <= n / 2 && !found; k++) pick(0, [1], k);
    return found ? [found, ...apart(primitive(zdiv(p, found)))] : [p];
  }

  // ------------------------------------------------------------------ an equation in one unknown that's a polynomial
  // Solutions: { re, im (null: a real one), m, pm (the two of c ± d: { c, d, i }), nest (roots in roots, in writing) }.
  function solveRow(a) {
    a = trim(a);
    if (!a.length) return { every: true, sols: [] };
    if (a.length === 1) return { sols: [] };
    if (a.length > 17) return null;
    const z = toWhole(a);
    if (z) {
      const factors = factored(z.p), sols = [];
      for (const f of factors) for (const s of irreducible(f.p)) sols.push(Object.assign(s, { m: f.m }));
      return { sols: sorted(sols), factors, by: z.by, whole: z.p };
    }
    // (√2x = 4, x² = π: by the same formulas, with what's there)
    const c = a.map(V), n = a.length - 1;
    if (n === 1) return { sols: [{ re: vdiv(vneg(c[0]), c[1]), im: null, m: 1 }] };
    if (n === 2) return { sols: sorted(quadratic(c[2], c[1], c[0])) };
    if (a.slice(1, n).every(X.isZero)) return { sols: sorted(powers(n, vdiv(vneg(c[0]), c[n]))) };
    return { sols: sorted(inDecimals(c.map((x) => x.v))) };
  }
  const sorted = (l) => l.sort((s, t) => (s.im ? 1 : 0) - (t.im ? 1 : 0) || s.re.v - t.re.v || (s.im ? t.im.v - s.im.v : 0));
  const inDecimals = (c) => rootsOf(c).map((r) => ({ re: approx(r.re), im: r.im ? approx(r.im) : null, m: 1 }));
  function quadratic(a, b, c) {
    const disc = vsub(sq(b), vmul(int(4), vmul(a, c))), s = vsign(disc), mid = vdiv(vneg(b), vmul(int(2), a));
    if (!s) return [{ re: mid, im: null, m: 2 }];
    const d = vabs(vdiv(vsqrt(vabs(disc)), vmul(int(2), a))), pm = mid.x && d.x ? { c: mid.x, d: d.x, i: s < 0 } : null;
    // (not one less the other when they're nearly the same: that would lose what's between them)
    if (s < 0) return [{ re: mid, im: d, m: 1, pm }, { re: mid, im: vneg(d), m: 1, pm }];
    const two = [vsub(mid, d), vadd(mid, d)];
    if (!two[0].x && mid.v) { const i = mid.v > 0 ? 0 : 1; two[i] = approx(c.v / a.v / two[1 - i].v); }
    return two.map((re) => ({ re, im: null, m: 1, pm }));
  }
  const rootSign = (k) => (k === 2 ? '√' : k === 3 ? '∛' : X.sup(k) + '√');
  // xᵏ = u: the real ones as they are, the rest in decimals.
  function powers(k, u) {
    const out = [], size = vabs(u), x = size.x ? attempt(() => X.pow(size.x, R(1, k))) : null, r = x ? V(x) : approx(size.v ** (1 / k));
    const inside = !x && size.x ? X.text(size.x) : null, nest = inside ? `${rootSign(k)}(${inside})` : null;
    const put = (v, n, pm) => out.push({ re: v, im: null, m: 1, nest: n, pm });
    if (u.v < 0) { if (k % 2) put(vneg(r), nest && '−' + nest); }
    else if (k % 2) put(r, nest);
    else { const pm = x ? { c: X.ZERO, d: x, i: false } : nest ? { nest: '±' + nest } : null; put(vneg(r), nest && '−' + nest, pm); put(r, nest, pm); }
    for (let i = 0; i < k; i++) {
      const t = ((u.v < 0 ? Math.PI : 0) + 2 * Math.PI * i) / k, re = r.v * Math.cos(t), im = r.v * Math.sin(t);
      if (Math.abs(im) > 1e-12 * r.v) out.push({ re: approx(Math.abs(re) < 1e-12 * r.v ? 0 : re), im: approx(im), m: 1 });
    }
    return out;
  }
  function irreducible(p) {
    const n = p.length - 1, at = (i) => int(p[i]);
    if (n === 1) return [{ re: V(X.from(R(-p[0], p[1]))), im: null }];
    if (n === 2) return quadratic(at(2), at(1), at(0));
    const k = p.reduce((g, c, i) => (c ? Number(X.gcd(BigInt(g), BigInt(i))) : g), 0);
    if (k > 1 && n / k <= 2) {
      const inner = irreducible(p.filter((_, i) => i % k === 0)), out = [];
      if (inner.every((s) => !s.im)) { for (const s of inner) out.push(...powers(k, s.re)); return out; }
    }
    // (the same, further along: (x + 1)³ = 2)
    const h = R(-p[n - 1], BigInt(n) * p[n]);
    if (h.n) {
      const by = [];   // p(x + h), by Horner's method
      let left = p.map((c) => R(c));
      while (left.length) { for (let i = left.length - 2; i >= 0; i--) left[i] = X.radd(left[i], X.rmul(left[i + 1], h)); by.push(left.shift()); }
      const e = by.reduce((g, c, i) => (c.n ? Number(X.gcd(BigInt(g), BigInt(i))) : g), 0);
      if (e > 1 && n / e <= 2) {
        const move = V(X.from(h)), t = (s) => s && `${X.text(move.x)} ${/^[−±]/.test(s) ? s[0] + ' ' + s.slice(1) : '+ ' + s}`, pms = new Map();
        const pm = (o) => { if (!o) return o; if (!pms.has(o)) pms.set(o, o.nest ? { nest: t(o.nest) } : { c: X.add(o.c, move.x), d: o.d, i: o.i }); return pms.get(o); };
        return irreducible(toWhole(by.map((c) => X.from(c))).p).map((s) => Object.assign(s, { re: vadd(s.re, move), nest: t(s.nest), pm: pm(s.pm) }));
      }
    }
    const all = inDecimals(p.map(Number));
    if (n === 3 && all.filter((s) => !s.im).length === 1) all.find((s) => !s.im).nest = cardano(p);
    return all;
  }
  // The one real root of a cubic, by Cardano's formula, in writing.
  function cardano([d, c, b, a]) {
    const u = R(3n * a * c - b * b, 3n * a * a), w = R(2n * b * b * b - 9n * a * b * c + 27n * a * a * d, 27n * a * a * a), shift = R(-b, 3n * a), h = X.rmul(w, R(-1, 2));
    return attempt(() => {
      const s = X.sqrt(X.from(X.radd(X.rmul(h, h), X.rpow(X.rmul(u, R(1, 3)), 3n))));
      const parts = [X.add(X.from(h), s), X.sub(X.from(h), s)].map((x) => (X.sign(x) < 0 ? [true, X.neg(x)] : [false, x])).sort((x, y) => x[0] - y[0]);
      let t = shift.n ? X.text(X.from(shift)) : '';
      for (const [neg, x] of parts) t += (t ? (neg ? ' − ' : ' + ') : neg ? '−' : '') + `∛(${X.text(x)})`;
      return t.length <= 64 ? t : null;
    });
  }

  // ------------------------------------------------------------------ in writing
  // How what's being written now is written: exact, or in decimals; near: some of it was rounded.
  let W = { exact: false, near: false };
  function decimals(v, digits) {
    if (Math.abs(v) < 1e-12) v = 0;
    return calc().minus(calc().numText(v, digits, false));
  }
  const endsIn = (x, digits) => { const r = x && X.asRat(x); if (!r) return false; let d = r.d; for (const p of [2n, 5n]) while (d % p === 0n) d /= p; return d === 1n && Number(X.rnum(r).toPrecision(digits)) === X.rnum(r); };
  function say(a, digits = 7) {
    if (W.exact && a.x) { const s = X.text(a.x); if (s.length <= 40) return s; }
    if (!endsIn(a.x, digits)) W.near = true;
    return decimals(a.v, digits);
  }
  const written = (exact, f) => { const had = W; W = { exact, near: false }; try { const text = f(); return { text, near: W.near }; } finally { W = had; } };
  const NAMED = /^[a-z]{2,}[₀-₉]*[(_]/;   // ("r ln(a/p)", and not "rln")
  const wraps = (s) => /[+−/ ]/.test(s.replace(/^−/, ''));
  // "2x", "−x", "(2/3)x", "(√3)x"; with what: '' it's just the number.
  function times(a, what) {
    const s = say(a);
    if (!what) return s;
    if (s === '1') return what;
    if (s === '−1') return '−' + what;
    const minus = s.startsWith('−'), t = minus && !/ [+−] /.test(s) ? s.slice(1) : s;
    return (minus && t !== s ? '−' : '') + (/^(?:[\d.]+|\d*π[²³⁴⁵⁶⁷⁸⁹]?)$/.test(t) ? t : `(${t})`) + (NAMED.test(what) ? ' ' : '') + what;
  }
  const sum = (list) => { let out = ''; for (const s of list) out += !out ? s : s.startsWith('−') ? ' − ' + s.slice(1) : ' + ' + s; return out || '0'; };
  // A polynomial, the highest powers first: terms [[value, "x²"]].
  const terms = (list) => sum(list.filter(([a]) => !isZero(a)).map(([a, what]) => times(a, what)));
  const rowText = (a, name) => terms(a.map((x, i) => [V(x), i ? name + (i > 1 ? X.sup(i) : '') : '']).reverse());
  function polyText(p, vars) {
    const l = [...p].map(([k, x]) => ({ e: k.split(',').map(Number), x }));
    l.sort((s, t) => t.e.reduce((a, b) => a + b, 0) - s.e.reduce((a, b) => a + b, 0) || t.e.join().localeCompare(s.e.join()));
    // (what's added first: "5f − 160", not "−160 + 5f")
    const i = l.findIndex((t) => X.sign(t.x) > 0);
    if (i > 0) l.unshift(...l.splice(i, 1));
    // (a letter that stands for more, ln(a/p), is apart from the others)
    return terms(l.map(({ e, x }) => [V(x), e.reduce((s, n, i) => (n ? s + (s && NAMED.test(vars[i]) ? ' ' : '') + vars[i] + (n > 1 ? X.sup(n) : '') : s), '')]));
  }
  const shifted = (name, h) => (isZero(h) ? name : `(${sum([name, say(vneg(h))])})`);
  const point = (a, b) => `(${say(a)}, ${say(b)})`;
  const line = (m, c) => (isZero(m) ? `y = ${say(c)}` : `y = ${terms([[m, 'x'], [c, '']])}`);
  const mark = ({ text, near }) => (near ? (text.includes(' = ') ? text.replace(/ = /g, ' ≈ ') : '≈ ' + text) : text);

  function factorText({ factors, by }, name) {
    const l = factors.map(({ p, m }) => { const s = written(true, () => rowText(p.map((c) => X.from(c)), name)).text; return (s === name ? s : `(${s})`) + (m > 1 ? X.sup(m) : ''); });
    const c = X.text(X.from(by));
    if (l.length === 1 && c === '1') return l[0].replace(/^\((.*)\)$/, '$1');
    return (c === '1' ? '' : c === '−1' ? '−' : c.includes('/') ? `(${c})` : c) + l.join('');
  }

  // "x = 2 or x = 3", "x = (1 ± √5)/2", "x = −2, 0 or 2", "x ≈ 1.618034 or x ≈ −0.618034".
  function listed(name, items) {
    const eq = (s) => (s.startsWith('≈ ') ? `${name} ≈ ${s.slice(2)}` : `${name} = ${s}`);
    if (items.length <= 2) return items.map(eq).join(' or ');
    const near = items.some((s) => s.startsWith('≈ ')), l = items.map((s) => s.replace(/^≈ /, ''));
    return `${name} ${near ? '≈' : '='} ${l.slice(0, -1).join(', ')} or ${l[l.length - 1]}`;
  }
  function solutionText(sols, name, exact) {
    const out = [], done = new Set(), digits = sols.length > 2 ? 6 : 9;
    let any = false;
    for (const s of sols) {
      if (s.pm && done.has(s.pm)) continue;
      if (exact && s.pm && (s.im || s.pm.nest || !X.isRat(s.pm.d) || (X.isZero(s.pm.c) && !X.isZero(s.pm.d) && sols.length === 2))) {
        done.add(s.pm); any = true;
        out.push(s.pm.nest || X.plusMinus(s.pm.c, s.pm.d, { i: s.pm.i }));
        continue;
      }
      if (s.im) {
        if (s.im.v < 0) continue;   // (with the other one)
        const re = Math.abs(s.re.v) < 1e-12 ? '' : decimals(s.re.v, 7), im = decimals(Math.abs(s.im.v), 7);
        out.push('≈ ' + (re ? re + ' ± ' : '±') + (im === '1' ? '' : im) + 'i');
        if (endsIn(s.re.x, 7) && endsIn(s.im.x, 7)) out[out.length - 1] = out[out.length - 1].slice(2);
        continue;
      }
      const x = exact && s.re.x ? X.text(s.re.x) : exact ? s.nest : null;
      const from = (t, ex) => (!s.per ? t : t === '0' ? every(s.per, ex) : `${t} + ${every(s.per, ex)}`);
      if (x && x.length <= 64) { any = true; out.push(from(x, true)); continue; }
      const r = written(false, () => from(say(s.re, digits), false));
      out.push((r.near ? '≈ ' : '') + r.text);
    }
    return { text: listed(name, out), exact: any };
  }
  // "2πn", "πn/2"
  const every = (per, exact) => (exact && per.x ? X.text(per.x).replace(/\/|$/, (c) => 'n' + c) : say(per) + 'n');

  // ------------------------------------------------------------------ equations with functions in them
  const hasVar = (n) => calc().some(n, (m) => m.k === 'var');
  const sig = (n) => (n.k === 'paren' ? sig(n.a) : n.k === 'num' ? `${n.r.n}/${n.r.d}` : `${n.k}:${n.name || ''}(${[n.a, n.b, ...(n.args || [])].filter(Boolean).map(sig).join()})`);
  const bare = (n) => { while (n.k === 'paren') n = n.a; return n; };
  const valueOf = (tree) => { const r = calc().valueOf(tree); return r && Number.isFinite(r.v) ? r : null; };
  // (∛ of a number below zero is one too, written as a power: x^(1/3))
  const realPow = (a, b) => {
    if (a >= 0 || Number.isInteger(b)) return a ** b;
    for (let d = 3; d < 40; d += 2) { const n = Math.round(b * d); if (Math.abs(b * d - n) < 1e-12) return (n % 2 ? -1 : 1) * (-a) ** b; }
    return NaN;
  };
  const valueAt = (tree, name, x) => { const C = calc(); try { return C.run(tree, Object.assign({}, C.DECIMALS, { variable: () => x, pow: realPow })); } catch { return NaN; } };
  const exactAt = (tree, x) => { const C = calc(); return attempt(() => C.run(tree, Object.assign({}, C.EXACT, { variable: () => x }))); };

  // bᵘ, with the unknown in u: as the smallest base it's a power of, and u as m·x + c. { base, m, c }
  function growth(n, name) {
    const b = n.k === 'fn' ? X.E : attempt(() => calc().run(n.a, calc().EXACT)), up = n.k === 'fn' ? n.args[0] : n.b;
    if (!b || X.sign(b) <= 0) return null;
    const f = attempt(() => fractionOf(up, [name])), l = f && constOf(f.d) ? row(f.n) : null;
    if (!l || l.length !== 2) return null;
    const m = X.asRat(l[1]), c = X.asRat(l[0]);
    if (!m || !c) return null;
    if (X.same(b, X.E)) return { base: X.E, m, c };
    const q = X.asRat(b);
    if (!q || X.same(b, X.ONE)) return null;
    return attempt(() => {
      const e = X.factor(q.n).concat(X.factor(q.d).map(([p, k]) => [p, -k])), g = e.reduce((s, [, k]) => Number(X.gcd(BigInt(s), BigInt(k))), 0) * (e[0][1] < 0 ? -1 : 1);
      let base = R(1);
      for (const [p, k] of e) base = X.rmul(base, X.rpow(R(p), BigInt(k / g)));
      return { base: X.from(base), m: X.rmul(m, R(g)), c: X.rmul(c, R(g)) };
    });
  }

  // The one function of the unknown it's made of, when it is one ("sin(x)² − sin(x)"; 4ˣ and 2ˣ are both of 2ˣ):
  // { node, inner(t): what's left to solve for each value t of it, plain: the unknown's in it by itself too }.
  function madeOf(tree, name) {
    const found = new Map();
    let plain = false, bad = false;
    const walk = (n) => {
      if (bad || !hasVar(n)) return;
      if (n.k === 'var') { plain = true; return; }
      if (n.k === 'fn' && n.name !== 'exp') { if (n.args.slice(1).some(hasVar)) bad = true; else found.set(sig(n), { fn: n }); return; }
      if (n.k === 'fn' || (n.k === '^' && hasVar(n.b))) {
        const g = n.k === '^' && hasVar(n.a) ? null : growth(n, name);
        if (!g) { bad = true; return; }
        const key = 'grows ' + X.text(g.base), had = found.get(key);
        if (had) had.list.push(g); else found.set(key, { list: [g], base: g.base });
        return;
      }
      if (n.k === '^') {
        const e = attempt(() => calc().run(n.b, calc().EXACT)), q = e && X.asRat(e);
        if (!q) { bad = true; return; }
        if (q.n > 5000n || q.n < -5000n) { bad = true; return; }
        if (q.d !== 1n || q.n > 16n || q.n < -16n) { found.set(sig(n), { root: n, q }); return; }
      }
      if (n.k === 'mod' || n.k === 'fact' || n.k === 'pct' || n.k === 'of') { bad = true; return; }
      for (const m of [n.a, n.b]) if (m) walk(m);
    };
    walk(tree);
    if (bad || found.size !== 1) return null;
    const [[key, g]] = found;
    if (g.list) {
      // (e²ˣ − 3eˣ: of eˣ. The step that all of them are a whole number of)
      let step = R(0);
      for (const { m } of g.list) { const a = m.n < 0n ? X.rneg(m) : m; step = R(X.gcd(step.n * a.d, a.n * step.d), step.d * a.d); }
      return {
        plain,
        node: (n, A) => {
          if (!((n.k === 'fn' && n.name === 'exp') || n.k === '^') || !hasVar(n) || (n.k === '^' && !hasVar(n.b))) return null;
          const { m, c } = growth(n, name), k = Number(X.rdiv(m, step).n), one = k < 0 ? { n: A.unknown(A.at).d, d: A.unknown(A.at).n } : A.unknown(A.at);
          let out = A.c(calc().EXACT.pow(g.base, X.from(c)));
          for (let i = 0; i < Math.abs(k); i++) out = A.mul(out, one);
          return out;
        },
        inner: (t) => {
          if (t.v <= 0) return [];
          const x = vdiv(one(X.ln, Math.log)(t), vmul(V(X.from(step)), one(X.ln, Math.log)(V(g.base))));
          if (!x.x || X.isRat(x.x) || !X.isRat(g.base) || !X.isRat(t.x)) return [{ x }];
          // (log₂ 10 as ln(10)/ln(2), not 1 + ln(5)/ln(2))
          return [{ x: approx(x.v), nest: `${step.d === 1n ? '' : step.d + ' '}ln(${X.text(t.x)})/ln(${X.text(X.pow(g.base, R(step.n)))})` }];
        },
      };
    }
    return { plain, name: g.fn && g.fn.name, arg: g.fn ? g.fn.args[0] : g.root.a, node: (n, A) => ((n.k === 'fn' || n.k === '^') && sig(n) === key ? A.unknown(A.at) : null), inner: g.fn ? (t) => undo(g.fn, t) : (t) => unroot(g, t) };
  }
  const vpow = (a, b) => { const x = a.x && b.x ? attempt(() => calc().EXACT.pow(a.x, b.x)) : null; return x ? V(x) : approx(a.v ** b.v); };
  function unroot({ root, q }, t) {
    const back = V(X.from(X.rdiv(R(1), q))), up = (a) => vpow(a, back), s = vsign(t);
    if (!s) return [{ u: root.a, t }];
    if (q.d % 2n === 0n) return s < 0 ? [] : [{ u: root.a, t: up(t) }];
    if (q.n % 2n === 0n) return s < 0 ? [] : [{ u: root.a, t: up(t) }, { u: root.a, t: vneg(up(t)) }];
    return [{ u: root.a, t: s < 0 ? vneg(up(vneg(t))) : up(t) }];
  }
  // f(u) = t: what u is, one or more of them; per: and every so much further.
  function undo(n, t) {
    const u = n.args[0], pi = V(X.PI), round = V(X.scale(X.PI, R(2))), is = (...l) => l.map((x) => ({ u, t: x })), s = vsign(t), inv = () => vdiv(int(1), t);
    const arc = (f, g, a) => one(f, g)(a), wave = (list) => list.map((x) => ({ u, t: x, per: round }));
    const far = (x) => Math.abs(x) > 1 + 1e-12;
    switch (n.name) {
      case 'sqrt': return s < 0 ? [] : is(sq(t));
      case 'cbrt': return is(vmul(t, sq(t)));
      case 'abs': return s < 0 ? [] : s ? is(t, vneg(t)) : is(t);
      case 'ln': return is(vpow(V(X.E), t));
      case 'log': case 'log2': case 'log10': {
        const b = n.name === 'log2' ? int(2) : n.args[1] ? valueOf(n.args[1]) : int(10);
        return !b || b.v <= 0 || b.v === 1 ? null : is(vpow(b, t));
      }
      case 'csc': return s ? undo({ name: 'sin', args: n.args }, inv()) : [];
      case 'sec': return s ? undo({ name: 'cos', args: n.args }, inv()) : [];
      case 'cot': return s ? undo({ name: 'tan', args: n.args }, inv()) : [{ u, t: half(pi), per: pi }];
      case 'sin': { if (far(t.v)) return []; const a = arc(X.asin, Math.asin, t); return Math.abs(Math.abs(t.v) - 1) < 1e-12 ? wave([a]) : wave([a, vsub(pi, a)]); }
      case 'cos': { if (far(t.v)) return []; const a = arc(X.acos, Math.acos, t); return !s ? wave([a, vsub(round, a)]) : Math.abs(Math.abs(t.v) - 1) < 1e-12 ? wave([a]) : wave([a, vneg(a)]); }
      case 'tan': return [{ u, t: arc(X.atan, Math.atan, t), per: pi }];
      case 'asin': return Math.abs(t.v) > Math.PI / 2 + 1e-12 ? [] : is(arc(X.sin, Math.sin, t));
      case 'acos': return t.v < -1e-12 || t.v > Math.PI + 1e-12 ? [] : is(arc(X.cos, Math.cos, t));
      case 'atan': return Math.abs(t.v) >= Math.PI / 2 - 1e-12 ? [] : is(arc(X.tan, Math.tan, t));
      default: return null;
    }
  }

  // tree = t for the unknown: real solutions [{ re, per }], or null when there's no telling this way.
  function solveFor(tree, t, name, depth = 0) {
    if (depth > 8) return null;
    const f = attempt(() => fractionOf(tree, [name]));
    if (f) {
      // (n/d = t: n − t·d = 0)
      const n = row(f.n), d = row(f.d), a = Array.from({ length: Math.max(n.length, d.length) }, (_, i) => vsub(V(n[i] || X.ZERO), vmul(t, V(d[i] || X.ZERO))));
      const got = a.every((x) => x.x) ? solveRow(a.map((x) => x.x)) : { sols: sorted(a.length === 2 ? [{ re: vdiv(vneg(a[0]), a[1]), im: null }] : a.length === 3 ? quadratic(a[2], a[1], a[0]) : inDecimals(a.map((x) => x.v))) };
      if (!got || got.every) return null;
      return got.sols.filter((s) => !s.im && Math.abs(d.reduce((v, x, i) => v + X.num(x) * s.re.v ** i, 0)) > TINY).map(({ re, nest }) => ({ re, nest }));
    }
    const g = madeOf(tree, name);
    if (!g) return null;
    if (g.plain) return withRoot(tree, t, name, g);
    const h = attempt(() => fractionOf(tree, ['#'], (n, A) => g.node(n, Object.assign({ at: 0 }, A))));
    if (!h) return null;
    const n = row(h.n), d = row(h.d), a = Array.from({ length: Math.max(n.length, d.length) }, (_, i) => vsub(V(n[i] || X.ZERO), vmul(t, V(d[i] || X.ZERO))));
    const got = a.every((x) => x.x) ? solveRow(a.map((x) => x.x)) : a.length === 2 ? { sols: [{ re: vdiv(vneg(a[0]), a[1]), im: null }] } : null;
    if (!got || got.every) return null;
    const out = [];
    for (const s of got.sols) {
      if (s.im || Math.abs(d.reduce((v, x, i) => v + X.num(x) * s.re.v ** i, 0)) < TINY) continue;
      const l = g.inner(s.re);
      if (!l) return null;
      for (const { x, nest, u, t: to, per } of l) {
        if (x) { out.push({ re: x, nest }); continue; }
        const more = solveFor(u, to, name, depth + 1);
        if (!more) return null;
        if (!per) { out.push(...more); continue; }
        const e = attempt(() => fractionOf(u, [name])), q = e && constOf(e.d) ? row(e.n) : null;
        if (!q || q.length !== 2 || more.length !== 1) return null;
        out.push({ re: more[0].re, per: vabs(vdiv(per, V(q[1]))) });
      }
    }
    return out;
  }
  // "√(x + 3) = x − 3", "|x − 1| = 2x": the unknown is in the root (or the bars) and outside of it. Squared, it's a polynomial;
  // what squaring adds is found out when it's put back in.
  function withRoot(tree, t, name, g) {
    if (!['sqrt', 'abs'].includes(g.name) || !t.x) return null;
    const got = attempt(() => {
      const f = fractionOf(tree, [name, '#'], (n, A) => g.node(n, Object.assign({ at: 1 }, A))), u = fractionOf(g.arg, [name]);
      const n = padd(f.n, pscale(f.d, X.neg(t.x))), parts = [new Map(), new Map()];
      for (const [k, x] of n) { const [i, j] = k.split(',').map(Number); if (j > 1) return null; parts[j].set(String(i), x); }
      const inside = g.name === 'abs' ? pmul(u.n, u.n) : pmul(u.n, u.d), under = pmul(u.d, u.d);
      const p = padd(pmul(pmul(parts[0], parts[0]), under), pscale(pmul(pmul(parts[1], parts[1]), inside), MINUS));
      return solveRow(row(p));
    });
    return got && !got.every ? got.sols.filter((s) => !s.im).map(({ re, nest }) => ({ re, nest })) : null;
  }

  // With |…| in it: between the places where what's in the bars changes sign, each is just itself or less itself, and all of it
  // a polynomial. { points, ranges: [from, to] (null: without end) }: it may hold all along one. |x − 1| = x − 1 does from 1.
  function byCases(tree, name, depth = 0) {
    const bars = [], spots = [];
    calc().some(tree, (n) => { if (n.k === 'fn' && n.name === 'abs' && hasVar(n)) bars.push(n); return false; });
    if (!bars.length || bars.length > 8 || depth > 3) return null;
    const put = (s) => { if (!spots.some((o) => Math.abs(o.re.v - s.re.v) < TINY * (1 + Math.abs(s.re.v)))) spots.push({ re: s.re, nest: s.nest }); };
    for (const n of bars) {
      const f = attempt(() => fractionOf(n.args[0], [name]));
      if (f) { for (const p of [f.n, f.d]) { const got = attempt(() => solveRow(row(p))); if (!got) return null; for (const s of got.sols) if (!s.im) put(s); } continue; }
      const z = byCases(n.args[0], name, depth + 1);
      if (!z) return null;
      z.points.forEach(put); z.ranges.forEach(([a, b]) => { if (a) put(a); if (b) put(b); });
    }
    spots.sort((s, t) => s.re.v - t.re.v);
    const points = [], ranges = [];
    for (let i = 0; i <= spots.length; i++) {
      const a = spots[i - 1] || null, b = spots[i] || null, mid = a && b ? (a.re.v + b.re.v) / 2 : a ? a.re.v + 1 + Math.abs(a.re.v) : b ? b.re.v - 1 - Math.abs(b.re.v) : 0;
      const open = (n) => { if (n.k !== 'fn' || n.name !== 'abs' || !hasVar(n)) return null; const u = fractionOf(n.args[0], [name], open); return valueAt(n.args[0], name, mid) < 0 ? { n: pscale(u.n, MINUS), d: u.d } : u; };
      const f = attempt(() => fractionOf(tree, [name], open)), got = f && attempt(() => solveRow(row(f.n)));
      if (!got) return null;
      const d = row(f.d);
      if (got.every) {
        // (but where it would divide by zero: |x|/x = 1 holds from 0, without 0)
        const holes = solveRow(d).sols.filter((s) => !s.im).map((s) => s.re.v), at = (s) => s && holes.some((v) => Math.abs(v - s.re.v) < TINY * (1 + Math.abs(v)));
        if (holes.some((v) => (!a || v > a.re.v + TINY) && (!b || v < b.re.v - TINY))) return null;
        const last = ranges[ranges.length - 1], ina = !!a && !at(a), inb = !!b && !at(b);
        if (last && last[1] === a && last[3] && ina) { last[1] = b; last[3] = inb; } else ranges.push([a, b, ina, inb]);
        continue;
      }
      for (const s of got.sols) if (!s.im && (!a || s.re.v >= a.re.v - TINY * (1 + Math.abs(a.re.v))) && (!b || s.re.v <= b.re.v + TINY * (1 + Math.abs(b.re.v))) && Math.abs(d.reduce((v, x, j) => v + X.num(x) * s.re.v ** j, 0)) > TINY) points.push({ re: s.re, nest: s.nest });
    }
    const inside = (v) => ranges.some(([a, b]) => (!a || v >= a.re.v - TINY * (1 + Math.abs(v))) && (!b || v <= b.re.v + TINY * (1 + Math.abs(v))));
    return { points: distinct(points.filter((s) => !inside(s.re.v))), ranges };
  }

  // Where f is nothing, looked for along the line from a to b.
  function scan(f, a, b, n, at) {
    const out = [], put = (x) => { if (!out.some((y) => Math.abs(x - y) < 1e-7 * (1 + Math.abs(x)))) out.push(x); };
    let x0 = at(0), y0 = f(x0), x1 = null, y1 = null, flat = 0;
    for (let i = 1; i <= n; i++) {
      const x = at(i / n), y = f(x);
      // (nothing over and over: it holds all along here, and points of it would say something else)
      flat = Math.abs(y) < 1e-13 ? flat + 1 : 0;
      if (flat > 3) return null;
      if (y === 0) put(x);
      else if (Number.isFinite(y0) && Number.isFinite(y) && y0 * y < 0) {
        let l = x0, h = x, fl = y0;
        for (let k = 0; k < 200 && h - l > 1e-16 * Math.max(1, Math.abs(l)); k++) { const m = (l + h) / 2; if (m <= l || m >= h) break; const v = f(m); if (v === 0) { l = h = m; break; } if (fl * v < 0) h = m; else { l = m; fl = v; } }
        // (across a pole it changes sign too, and is anything but small there)
        if (Math.abs(f((l + h) / 2)) < 1e-6 * Math.max(1, Math.min(Math.abs(y0), Math.abs(y)))) put((l + h) / 2);
      } else if (x1 !== null && [y1, y0, y].every(Number.isFinite) && Math.abs(y0) <= Math.abs(y1) && Math.abs(y0) <= Math.abs(y) && Math.abs(y0) < 0.4 * Math.max(Math.abs(y1), Math.abs(y))) {
        // (only touching)
        let l = x1, h = x;
        for (let k = 0; k < 120; k++) { const p = l + (h - l) * 0.381966, q = h - (h - l) * 0.381966; if (Math.abs(f(p)) < Math.abs(f(q))) h = q; else l = p; }
        if (Math.abs(f((l + h) / 2)) < 1e-13) put((l + h) / 2);
      }
      x1 = x0; y1 = y0; x0 = x; y0 = y;
    }
    return out.sort((p, q) => p - q);
  }
  // A decimal as a fraction, or as a part of π, when that solves it exactly.
  function known(tree, v) {
    for (let d = 1n; d <= 720n; d++) {
      const n = Math.round(v * Number(d));
      if (Math.abs(n / Number(d) - v) > 1e-9 * (1 + Math.abs(v))) continue;
      const x = X.from(R(n, d)), y = exactAt(tree, x);
      if (y && X.isZero(y)) return V(x);
      break;
    }
    for (const d of [12, 10]) { const n = Math.round((v / Math.PI) * d); if (n && Math.abs((n / d) * Math.PI - v) < 1e-9) { const x = X.scale(X.PI, R(n, d)), y = exactAt(tree, x); if (y && X.isZero(y)) return V(x); } }
    return approx(v);
  }
  function search(tree, name) {
    if (calc().some(tree, (n) => n.k === '^' && n.b.k === 'num' && n.b.v > 5000)) return null;
    const f = (x) => valueAt(tree, name, x);
    const outside = (n) => (n.k === 'var' ? true : n.k === 'fn' && ['sin', 'cos', 'tan', 'sec', 'csc', 'cot'].includes(n.name) ? false : [n.a, n.b, ...(n.args || [])].some((m) => m && outside(m)));
    if (!outside(tree)) {
      const T = 2 * Math.PI;
      if ([0.3, 1.7, 4.1].every((x) => { const p = f(x), q = f(x + T); return !Number.isFinite(p) || Math.abs(p - q) < 1e-7 * (1 + Math.abs(p)); })) {
        let l = (scan(f, 0, T, 2400, (s) => -1e-3 + s * (T + 5e-4)) || []).filter((x) => x < T - 1e-7).map((x) => (Math.abs(x) < 1e-7 ? 0 : x)), k = 1;
        if (!l.length || l.length > 12) return null;
        for (let m = l.length; m > 1; m--) if (l.length % m === 0 && l.every((x) => l.some((y) => Math.abs(((x + T / m) % T) - y) < 1e-6 || Math.abs(Math.abs(((x + T / m) % T) - y) - T) < 1e-6))) { k = m; break; }
        l = l.slice(0, l.length / k);
        return { sols: l.map((x) => ({ re: known(tree, x), per: V(X.scale(X.PI, R(2, k))) })), looked: '' };
      }
    }
    // (closer together near nothing, where most of them are)
    const l = scan(f, -100, 100, 6000, (s) => { const u = 2 * s - 1; return 100 * (0.15 * u + 0.85 * u * u * u) + 1.234e-7; });
    return l && l.length ? { sols: l.slice(0, 8).map((x) => ({ re: known(tree, x) })), looked: l.length > 8 ? 'The first of many from −100 to 100' : 'Looked for from −100 to 100' } : null;
  }

  // Put back in: does it fit?
  function fits(eq, name, v) {
    const l = valueAt(eq.l, name, v), r = valueAt(eq.r, name, v);
    return Math.abs(l - r) <= 1e-6 * (1 + Math.abs(l) + Math.abs(r)) + (Math.abs(v) > 1e4 ? 1e-9 * v * v : 0);
  }
  const difference = (eq) => ({ k: '-', a: eq.l, b: eq.r });
  // Turns that are the same but for half of them (0 and π, every 2π) are one: every π. The first is from 0.
  function folded(list) {
    const out = [];
    for (const s of list) {
      if (!s.per) { out.push(s); continue; }
      let re = s.re;
      const k = Math.floor(re.v / s.per.v + 1e-9);
      if (k) re = vsub(re, vmul(int(BigInt(k)), s.per));
      if (Math.abs(re.v) < 1e-12) re = int(0);
      const other = out.find((o) => o.per && Math.abs(o.per.v - s.per.v) < TINY && (Math.abs(Math.abs(o.re.v - re.v) - s.per.v / 2) < TINY || Math.abs(o.re.v - re.v) < TINY));
      if (!other) out.push({ re, per: s.per });
      else if (Math.abs(other.re.v - re.v) > TINY) { if (re.v < other.re.v) other.re = re; other.per = half(other.per); }
    }
    return out;
  }

  // ------------------------------------------------------------------ answers
  const NAMES = ['', 'Linear equation', 'Quadratic equation', 'Cubic equation', 'Quartic equation'];
  const item = (text, extra = {}) => { const t = String(text); return Object.assign({ text: t, copy: t.replace(/−/g, '-') }, extra); };
  // An answer: its first line, and the rest. lines: [text, label, note] (nothing: left out; what was typed isn't said again).
  function made(first, lines, note, src) {
    const same = (s) => calc().pretty(s).replace(/[\s()]/g, ''), own = same(src), seen = new Set([first]);
    const more = lines.filter(Boolean).filter(([t]) => t && !seen.has(t) && seen.add(t) && same(t) !== own).map(([t, label, said]) => item(t, { label, note: said || '' }));
    return item(first, { kind: 'solve', note: note || '', more: more.slice(0, 8) });
  }

  function solveOne(eq, name, { exact, src }) {
    const f = attempt(() => fractionOf(difference(eq), [name]));
    if (f) {
      const got = attempt(() => solveRow(row(f.n)));
      if (got) return polynomial(eq, name, got, trim(row(f.n)), row(f.d), { exact, src });
    }
    const got = solutions(eq, name);
    if (!got) return null;
    if (got.ranges && got.ranges.length) return stretches([...got.sols.map((s) => ({ a: s, b: s, ina: true, inb: true })), ...got.ranges.map(([a, b, ina, inb]) => ({ a, b, ina, inb }))].sort((p, q) => (p.a ? p.a.re.v : -Infinity) - (q.a ? q.a.re.v : -Infinity)), name, { exact, src });
    if (!got.sols.length) return made('No real solution', [], '', src);
    return told(got, name, { exact, src });
  }
  // Every solution there is of one with functions in it, in order: { sols, looked }. (null: it can't be told)
  function solutions(eq, name) {
    const tree = difference(eq), cases = attempt(() => byCases(tree, name));
    if (cases) return { sols: cases.points.filter((s) => fits(eq, name, s.re.v)), looked: '', ranges: cases.ranges };
    let l = attempt(() => solveFor(tree, int(0), name)), looked = '';
    if (l) l = l.filter((s) => fits(eq, name, s.re.v));
    else { const s = search(tree, name); if (!s) return null; l = s.sols; looked = s.looked; }
    return { sols: distinct(folded(l)), looked };
  }
  // …and where a part of one is nothing, when that's for sure and at so many places.
  function zerosOf(tree, name) {
    const f = attempt(() => fractionOf(tree, [name])), p = f && attempt(() => solveRow(row(f.n)));
    if (p) return p.every ? null : p.sols.filter((s) => !s.im);
    const got = solutions({ l: tree, r: { k: 'num', v: 0, r: R(0) } }, name);
    return !got || got.looked || (got.ranges && got.ranges.length) || got.sols.some((s) => s.per) ? null : got.sols;
  }
  const distinct = (l) => sorted(l.filter((s, i) => l.findIndex((o) => Math.abs(o.re.v - s.re.v) < TINY * (1 + Math.abs(s.re.v))) === i).map((s) => Object.assign({ im: null }, s)));
  // (at: what was found, for the graph of it: plot.js)
  const drawn = (a, at) => (a ? Object.assign(a, { at }) : a);
  function told({ sols, looked }, name, { exact, src }) {
    const e = solutionText(sols, name, true), d = solutionText(sols, name, false), first = exact && e.exact ? e.text : d.text;
    return drawn(made(first, [first === e.text ? [d.text, 'In decimals'] : e.exact && [e.text, 'Exactly'], inDegrees(sols, name)], [sols.some((s) => s.per) && 'n is any whole number', looked].filter(Boolean).join(' · '), src), { sols });
  }
  // Angles, when every solution is a part of π: "x = 30° + 360°n".
  function inDegrees(sols, name) {
    const of = (a) => { const q = a.x && attempt(() => X.asRat(X.scale(X.div(a.x, X.PI), R(180)))); return q ? decimals(X.rnum(q), 7) + '°' : null; };
    if (!sols.some((s) => !isZero(s.re) || s.per) || !sols.every((s) => of(s.re) && (!s.per || of(s.per)))) return null;
    return [listed(name, sols.map((s) => (!s.per ? of(s.re) : isZero(s.re) ? of(s.per) + 'n' : `${of(s.re)} + ${of(s.per)}n`))), 'In degrees'];
  }
  // One equation, and where its unknown is: "sin(x) = 1/2, 0 ≤ x < 2π".
  function between(eq, where, name, { exact, src }) {
    const f = attempt(() => fractionOf(difference(eq), [name])), p = f && attempt(() => solveRow(row(f.n)));
    if (p && p.every) return null;
    const got = p ? { sols: p.sols.filter((s) => !s.im && fits(eq, name, s.re.v)), looked: '' } : solutions(eq, name);
    if (!got || (got.ranges && got.ranges.length)) return null;
    const ok = (v) => where.every((q) => { const a = valueAt(q.l, name, v), b = valueAt(q.r, name, v), same = Math.abs(a - b) < TINY * (1 + Math.abs(a)); return same ? q.op.length > 1 : q.op[0] === '<' ? a < b : a > b; });
    const out = [];
    for (const s of got.sols) {
      if (!s.per) { if (ok(s.re.v)) out.push({ re: s.re, nest: s.nest }); continue; }
      if (ok(1e7) || ok(-1e7)) return null;   // (without an end there'd be no end of them)
      const n = Math.ceil(700 / s.per.v);
      if (!(n < 3000)) return null;
      for (let k = -n; k <= n; k++) { const v = s.re.v + k * s.per.v; if (ok(v)) out.push({ re: vadd(s.re, vmul(int(BigInt(k)), s.per)) }); if (out.length > 24) return null; }
    }
    return out.length ? told({ sols: distinct(out), looked: got.looked }, name, { exact, src }) : made('No solution there', [], '', src);
  }

  function polynomial(eq, name, got, a, den, { exact, src }) {
    if (got.every) return made(`True for every ${name}`, [], den.length > 1 ? 'Where it isn’t divided by zero' : '', src);
    const bad = (s) => !s.im && den.length > 1 && Math.abs(den.reduce((v, x, i) => v + X.num(x) * s.re.v ** i, 0)) < TINY * (1 + Math.abs(s.re.v)) ** (den.length - 1);
    const out = got.sols.filter(bad), sols = got.sols.filter((s) => !bad(s));
    const lost = out.length ? `${listed(name, [...new Set(out.map((s) => X.text(s.re.x || X.from(0))))])} would divide by zero` : '';
    if (!sols.length) return made('No solution', [], lost, src);
    const real = sols.filter((s) => !s.im), others = sols.filter((s) => s.im), shown = real.length ? real : others, n = a.length - 1;
    if (real.some((s) => !fits(eq, name, s.re.v))) return null;   // (it should: better nothing than something wrong)
    const e = solutionText(shown, name, true), d = solutionText(shown, name, false), first = exact && e.exact ? e.text : d.text;
    const lines = [first === e.text ? [d.text, 'In decimals'] : e.exact && [e.text, 'Exactly']];
    if (real.length && others.length) { const c = solutionText(others, name, exact); lines.push([c.text, 'Not real']); }
    if (got.factors && den.length === 1 && (got.factors.length > 1 || got.factors.some((f) => f.m > 1))) lines.push([`${factorText({ factors: got.factors, by: R(got.by.n < 0n ? -got.by.n : got.by.n) }, name)} = 0`, 'Factored']);
    if (n === 2 && den.length === 1) {
      const disc = X.sub(X.mul(a[1], a[1]), X.scale(X.mul(a[0], a[2]), R(4))), s = X.sign(disc);
      lines.push([written(exact, () => say(V(disc))).text, 'Discriminant', s > 0 ? 'above 0: two real solutions' : s ? 'below 0: none that are real' : 'one solution, counted twice']);
    }
    const twice = shown.filter((s) => s.m > 1 && !(s.im && s.im.v < 0)), word = (m) => (m === 2 ? 'twice' : m === 3 ? 'three times' : `${m} times`);
    const notes = [!real.length ? 'No real solutions' : den.length === 1 && n > 1 ? NAMES[n] || `Of degree ${n}` : '', twice.length ? (shown.length === 1 ? `Counts ${word(twice[0].m)}` : twice.map((s) => `${written(exact, () => say(s.re, 6)).text} counts ${word(s.m)}`).join(', ')) : '', lost];
    return drawn(made(first, lines, notes.filter(Boolean).join(' · '), src), { sols: real });
  }

  // Inequalities (and equations with them), all of one unknown and all to be so: where it changes from one to the other, and
  // what it is in between.
  const HOLDS = { '<': (d) => d < 0, '>': (d) => d > 0, '<=': (d) => d <= 0, '>=': (d) => d >= 0, '=': (d) => d === 0 };
  function inequality(list, name, { exact, src }) {
    const marks = [], put = (s, zero, q) => { const had = marks.find((m) => Math.abs(m.re.v - s.re.v) < TINY * (1 + Math.abs(s.re.v))); const m = had || { re: s.re, nest: s.nest, zero: new Set(), pole: new Set() }; if (!had) marks.push(m); if (zero) m[zero].add(q); };
    for (const q of list) {
      const tree = difference(q), f = attempt(() => fractionOf(tree, [name]));
      if (f) {
        for (const [p, kind] of [[f.n, 'zero'], [f.d, 'pole']]) { const got = attempt(() => solveRow(row(p))); if (!got) return null; for (const s of got.sols) if (!s.im) put(s, kind, q); }
        continue;
      }
      const cases = attempt(() => byCases(tree, name)), l = cases ? cases.points : attempt(() => solveFor(tree, int(0), name));
      if (!l || l.some((s) => s.per)) return null;
      for (const s of l) if (fits(q, name, s.re.v)) put(s, 'zero', q);
      if (cases) for (const [a, b, ina, inb] of cases.ranges) { if (a) put(a, ina ? 'zero' : 'pole', q); if (b) put(b, inb ? 'zero' : 'pole', q); }
      // (where a root or a logarithm begins)
      let bad = false;
      calc().some(tree, (n) => {
        const u = n.k === 'fn' && ['sqrt', 'ln', 'log', 'log2', 'log10', 'abs'].includes(n.name) ? n.args[0] : null;
        if (u && hasVar(u)) { const c = attempt(() => byCases(u, name)), z = c ? [...c.points, ...c.ranges.flatMap(([a, b]) => [a, b]).filter(Boolean)] : attempt(() => solveFor(u, int(0), name)); if (!z) bad = true; else for (const s of z) put(s, null, q); } else if (n.k === 'fn' && hasVar(n) && !['cbrt', 'exp', 'atan'].includes(n.name)) bad = true;
        else if (n.k === '/' && hasVar(n.b)) { const z = attempt(() => zerosOf(n.b, name)); if (!z) bad = true; else for (const s of z) put(s, 'pole', q); }
        return false;
      });
      if (bad) return null;
    }
    marks.sort((s, t) => s.re.v - t.re.v);
    if (marks.length > 12) return null;
    // (nothing but for rounding is nothing: |x| ≥ x holds all along)
    const gap = (q, x) => { const l = valueAt(q.l, name, x), r = valueAt(q.r, name, x); return Math.abs(l - r) <= 1e-13 * (1 + Math.abs(l) + Math.abs(r)) ? 0 : l - r; };
    const ok = (x) => list.every((q) => { const d = gap(q, x); return !Number.isNaN(d) && (q.op === '=' ? false : HOLDS[q.op](d)); });
    const on = (m) => list.every((q) => { if (m.pole.has(q)) return false; if (m.zero.has(q)) return HOLDS[q.op](0); const d = gap(q, m.re.v); return !Number.isNaN(d) && q.op !== '=' && HOLDS[q.op](d); });
    // From the left: each stretch between two of them, and each of them.
    const parts = [];
    let from = null;
    for (let i = 0; i <= marks.length; i++) {
      const a = marks[i - 1], b = marks[i], mid = a && b ? (a.re.v + b.re.v) / 2 : a ? a.re.v + 1 + Math.abs(a.re.v) : b ? b.re.v - 1 - Math.abs(b.re.v) : 0;
      if (ok(mid)) { if (!from) from = { a: a || null, ina: false }; } else if (from) { parts.push(Object.assign(from, { b: a, inb: false })); from = null; }
      if (!b) break;
      const hit = on(b), next = marks[i + 1], after = ok(next ? (b.re.v + next.re.v) / 2 : b.re.v + 1 + Math.abs(b.re.v));
      if (from && (!hit || !after)) { parts.push(Object.assign(from, { b, inb: hit })); from = null; if (after && !hit) from = { a: b, ina: false }; }
      else if (!from && hit) from = after ? { a: b, ina: true } : (parts.push({ a: b, b, ina: true, inb: true }), null);
      else if (!from && after) from = { a: b, ina: false };
    }
    if (from) parts.push(Object.assign(from, { b: null, inb: false }));
    return stretches(parts, name, { exact, src });
  }
  // Stretches of the line, from the left: [{ a, b (null: without end), ina, inb: with its end in it }].
  function stretches(parts, name, { exact, src }) {
    if (!parts.length) return made('No solution', [], '', src);
    if (parts.length === 1 && !parts[0].a && !parts[0].b) return made(`True for every ${name}`, [], '', src);
    const n = (m) => (W.exact && m.nest && !m.re.x ? m.nest : say(m.re, 6));
    const words = (ex) => written(ex, () => {
      if (parts.length > 1 && !parts[0].a && !parts[parts.length - 1].b && parts.every((p, i) => !i || (p.a === parts[i - 1].b && !p.ina && !parts[i - 1].inb))) return parts.slice(1).map((p) => `${name} ≠ ${n(p.a)}`).join(' and ');
      return parts.map((p) => (p.a === p.b ? `${name} = ${n(p.a)}` : !p.a ? `${name} ${p.inb ? '≤' : '<'} ${n(p.b)}` : !p.b ? `${name} ${p.ina ? '≥' : '>'} ${n(p.a)}` : `${n(p.a)} ${p.ina ? '≤' : '<'} ${name} ${p.inb ? '≤' : '<'} ${n(p.b)}`)).join(' or ');
    });
    const say2 = (ex) => { const r = words(ex); return { text: r.text, near: r.near }; }, main = say2(exact), other = say2(!exact);
    const interval = written(exact, () => parts.map((p) => (p.a && p.a === p.b ? `{${n(p.a)}}` : `${p.ina ? '[' : '('}${p.a ? n(p.a) : '−∞'}, ${p.b ? n(p.b) : '∞'}${p.inb ? ']' : ')'}`)).join(' ∪ ')).text;
    return drawn(made(main.text, [[other.text, exact ? 'In decimals' : 'Exactly'], [interval, 'As intervals']], main.near && !exact ? 'Rounded' : '', src), { parts });
  }

  // ------------------------------------------------------------------ lines and curves in x and y
  // Rows of an answer: [label, () => its text]; what's rounded in it says so.
  const rows = (exact, l) => l.filter(Boolean).map(([label, f, note]) => { const r = written(exact, f); return [mark(r), label, note]; });
  const at2 = (p, i, j) => V(p.get(`${i},${j}`) || X.ZERO);
  function curve(p, { exact, src, over }) {
    const deg = totalDegree(p), o = { exact, src };
    if (deg === 1) return straight(at2(p, 1, 0), at2(p, 0, 1), at2(p, 0, 0), o);
    if (deg === 2) return conic(p, Object.assign({ over }, o));
    // y = a polynomial of x
    const y = at2(p, 0, 1);
    if (over || isZero(y) || [...p.keys()].some((k) => { const [i, j] = k.split(',').map(Number); return j > 1 || (j && i); })) return null;
    const rest = new Map([...p].filter(([k]) => k !== '0,1')), a = row(pscale(rest, X.neg(X.inv(y.x)))), got = solveRow(a), turn = solveRow(a.slice(1).map((x, i) => X.scale(x, R(i + 1))));
    if (!got || !turn) return null;
    const f = (t) => a.reduceRight((s, c) => vadd(vmul(s, t), V(c)), int(0)), real = got.sols.filter((s) => !s.im), bend = (t) => a.reduce((s, c, i) => s + (i > 1 ? i * (i - 1) * X.num(c) * t ** (i - 2) : 0), 0);
    const first = mark(written(exact, () => (real.length ? `Crosses the x-axis at ${solutionText(real, 'x', exact).text}` : 'Never crosses the x-axis')));
    const tops = turn.sols.filter((s) => !s.im && Math.abs(bend(s.re.v)) > 1e-9);
    return made(first.replace(/^≈ /, ''), rows(exact, [
      got.factors && got.factors.length + got.factors.reduce((s, x) => s + x.m - 1, 0) > 1 && ['Factored', () => `y = ${factorText(got, 'x')}`],
      ['Crosses the y-axis', () => point(int(0), V(a[0]))],
      ...tops.slice(0, 4).map((s) => [bend(s.re.v) < 0 ? 'Local maximum' : 'Local minimum', () => point(s.re, f(s.re))]),
    ]), `${['', '', '', 'Cubic', 'Quartic'][a.length - 1] || `Of degree ${a.length - 1}`} function`, src);
  }

  // y = what else there may be, of x: where it crosses the axes, and for one polynomial over another, what it comes near to.
  function graph(tree, { exact, src }) {
    const zero = { k: 'num', v: 0, r: R(0) }, f = attempt(() => fractionOf(tree, ['x'])), lines = [], at0 = valueAt(tree, 'x', 0), x0 = exactAt(tree, X.ZERO);
    let sols = null, looked = '', first = '', kind = '';
    if (f) {
      let n = toWhole(trim(row(f.n))), d = toWhole(trim(row(f.d)));
      if (!n || !d || !n.p.length) return null;
      const g = zgcd(n.p, d.p), by = X.rdiv(n.by, d.by);
      if (g.length > 1) { n = { p: zdiv(n.p, g) }; d = { p: zdiv(d.p, g) }; }
      const real = (p) => (p.length > 1 ? solveRow(p.map((c) => X.from(c))).sols.filter((s) => !s.im) : []), poles = real(d.p), c = (p, k) => V(X.from(X.rmul(R(p[p.length - 1]), k)));
      sols = real(n.p); kind = 'Rational function';
      const holes = real(g).filter((s) => !poles.some((o) => Math.abs(o.re.v - s.re.v) < TINY)), value = (s) => { const w = (p) => p.reduceRight((t, a) => vadd(vmul(t, s.re), int(a)), int(0)); return vmul(V(X.from(by)), vdiv(w(n.p), w(d.p))); };
      sols = sols.filter((s) => !holes.some((o) => Math.abs(o.re.v - s.re.v) < TINY));
      if (d.p.length === 1) lines.push(['The same as', () => `y = ${rowText(n.p.map((k) => X.from(X.rmul(R(k), by))), 'x')}`, 'but for the hole']);
      if (poles.length) lines.push([poles.length > 1 ? 'Vertical asymptotes' : 'Vertical asymptote', () => solutionText(poles, 'x', W.exact).text]);
      const over = n.p.length - d.p.length;
      if (d.p.length > 1 && over < 0) lines.push(['Horizontal asymptote', () => 'y = 0']);
      else if (d.p.length > 1 && !over) lines.push(['Horizontal asymptote', () => `y = ${say(vdiv(c(n.p, by), c(d.p, R(1))))}`]);
      else if (d.p.length > 1 && over === 1) {
        const m = vdiv(c(n.p, by), c(d.p, R(1))), k = vdiv(vsub(V(X.from(X.rmul(R(n.p[n.p.length - 2]), by))), vmul(m, int(d.p[d.p.length - 2]))), c(d.p, R(1)));
        lines.push(['Slant asymptote', () => line(m, k)]);
      }
      if (holes.length) lines.push([holes.length > 1 ? 'Holes' : 'Hole', () => holes.map((s) => point(s.re, value(s))).join(' and ')]);
    } else {
      const got = solutions({ l: tree, r: zero }, 'x');
      // (none found by looking isn't none)
      if (got && !(got.ranges && got.ranges.length)) ({ sols, looked } = got);
    }
    const e = sols && sols.length ? solutionText(sols, 'x', exact) : null, other = e && solutionText(sols, 'x', !exact);
    if (e && e.text !== other.text && (exact || other.exact)) lines.unshift([exact ? 'In decimals' : 'Exactly', () => other.text]);
    if (Number.isFinite(at0)) lines.push(['Crosses the y-axis', () => point(int(0), x0 ? V(x0) : approx(at0))]);
    if (!sols && !Number.isFinite(at0)) return null;
    first = e ? `Crosses the x-axis at ${e.text}` : sols ? 'Never crosses the x-axis' : `Crosses the y-axis at y = ${written(exact, () => say(x0 ? V(x0) : approx(at0))).text}`;
    return made(first, rows(exact, lines), [kind, sols && sols.some((s) => s.per) && 'n is any whole number', looked].filter(Boolean).join(' · '), src);
  }

  function straight(a, b, c, { exact, src }) {
    if (isZero(b) || isZero(a)) return null;
    const m = vneg(vdiv(a, b)), k = vneg(vdiv(c, b)), form = mark(written(exact, () => line(m, k))), slope = mark(written(exact, () => say(m)));
    const own = (s) => calc().pretty(s).replace(/[\s()]/g, ''), first = own(form) === own(src) ? `Slope ${slope}` : form;
    return made(first, [first === form && [slope, 'Slope'], ...rows(exact, [['Crosses the x-axis', () => point(vneg(vdiv(c, a)), int(0))], ['Crosses the y-axis', () => point(int(0), k)]])], 'Line', src);
  }

  // Two points the same way from one: "(±5, 0)", "(2 ± √7, 1)", or the two of them.
  function pair(h, d, other, across) {
    const p = (s) => (across ? `(${s}, ${say(other)})` : `(${say(other)}, ${s})`);
    if (isZero(h)) return p('±' + (([s]) => (/ [+−] /.test(s) ? `(${s})` : s))([say(d)]));
    if (W.exact && h.x && d.x && !X.isRat(d.x)) return p(X.plusMinus(h.x, d.x));
    return `${p(say(vsub(h, d)))} and ${p(say(vadd(h, d)))}`;
  }
  const under = (a) => { const s = say(a); return s === '1' ? '' : '/' + (wraps(s) ? `(${s})` : s); };
  const twoLines = (m, h, k) => (isZero(h) && isZero(k) ? `y = ±${times(m, 'x')}` : `${line(m, vsub(k, vmul(m, h)))} and ${line(vneg(m), vadd(k, vmul(m, h)))}`);

  function conic(p, { exact, src, over }) {
    const A = at2(p, 2, 0), B = at2(p, 1, 1), C = at2(p, 0, 2), D = at2(p, 1, 0), E = at2(p, 0, 1), F = at2(p, 0, 0), done = (first, l, note) => { const t = written(exact, first); return made(t.text, rows(exact, l), [note, t.near && 'Rounded'].filter(Boolean).join(' · '), src); };
    if (!isZero(B)) return turned({ A, B, C, D, E, F }, { done, over });
    const zA = isZero(A), zC = isZero(C);
    if (zA || zC) return parabola(zC ? { a: A, b: D, e: E, f: F, up: true } : { a: C, b: E, e: D, f: F, up: false }, done);
    const h = vneg(vdiv(D, vmul(int(2), A))), k = vneg(vdiv(E, vmul(int(2), C))), K = vsub(vadd(vmul(A, sq(h)), vmul(C, sq(k))), F), s = vsign(K);
    const X2 = () => shifted('x', h) + '²', Y2 = () => shifted('y', k) + '²', p2 = vdiv(K, A), q2 = vdiv(K, C);
    if (vsign(A) === vsign(C)) {
      if (!s) return done(() => `Only the point ${point(h, k)}`, [], '');
      if (p2.v < 0) return made('No real points', [], 'Nothing squared adds up to less than zero', src);
      if (isZero(vsub(A, C))) {
        const r = vsqrt(p2);
        return done(() => `Circle: center ${point(h, k)}, radius ${say(r)}`, [['Standard form', () => `${X2()} + ${Y2()} = ${say(p2)}`], ['Area', () => say(vmul(V(X.PI), p2))], ['Circumference', () => say(vmul(V(X.scale(X.PI, R(2))), r))]], '');
      }
      const wide = p2.v > q2.v, a = vsqrt(wide ? p2 : q2), b = vsqrt(wide ? q2 : p2), c = vsqrt(vabs(vsub(p2, q2)));
      return done(() => `Ellipse: center ${point(h, k)}, ${say(vmul(int(2), vsqrt(p2)))} wide and ${say(vmul(int(2), vsqrt(q2)))} high`, [
        ['Standard form', () => `${X2()}${under(p2)} + ${Y2()}${under(q2)} = 1`],
        ['Vertices', () => (wide ? pair(h, a, k, true) : pair(k, a, h, false))], ['Co-vertices', () => (wide ? pair(k, b, h, false) : pair(h, b, k, true))],
        ['Foci', () => (wide ? pair(h, c, k, true) : pair(k, c, h, false))], ['Eccentricity', () => say(vdiv(c, a))], ['Area', () => say(vmul(V(X.PI), vmul(a, b)))]], '');
    }
    const m = vsqrt(vabs(vdiv(A, C)));
    if (!s) return done(() => twoLines(m, h, k), [['They cross at', () => point(h, k)]], 'Two lines');
    const across = p2.v > 0, a2 = across ? p2 : q2, b2 = vneg(across ? q2 : p2), a = vsqrt(a2), c = vsqrt(vadd(a2, b2));
    return done(() => `Hyperbola: center ${point(h, k)}, opens ${across ? 'left and right' : 'up and down'}`, [
      ['Standard form', () => (across ? `${X2()}${under(a2)} − ${Y2()}${under(b2)} = 1` : `${Y2()}${under(a2)} − ${X2()}${under(b2)} = 1`)],
      ['Vertices', () => (across ? pair(h, a, k, true) : pair(k, a, h, false))], ['Foci', () => (across ? pair(h, c, k, true) : pair(k, c, h, false))],
      ['Asymptotes', () => twoLines(m, h, k)], ['Eccentricity', () => say(vdiv(c, a))]], '');
  }

  // a·x² + b·x + e·y + f = 0 (up), or the same with x and y the other way round.
  function parabola({ a, b, e, f, up }, done) {
    const [u, w] = up ? ['x', 'y'] : ['y', 'x'], P = (s, t) => (up ? point(s, t) : point(t, s));
    if (isZero(e)) return null;
    const g = vneg(vdiv(a, e)), l = vneg(vdiv(b, e)), c = vneg(vdiv(f, e)), h = vneg(vdiv(l, vmul(int(2), g))), k = vadd(vadd(vmul(g, sq(h)), vmul(l, h)), c), q = vdiv(int(1), vmul(int(4), g));
    const z = quadratic(g, l, c).filter((s) => !s.im), way = up ? (g.v > 0 ? 'up' : 'down') : g.v > 0 ? 'right' : 'left';
    return done(() => `Parabola: vertex ${P(h, k)}, opens ${way}`, [
      ['Vertex form', () => `${w} = ${terms([[g, shifted(u, h) + '²'], [k, '']])}`],
      ['Focus', () => P(h, vadd(k, q))], ['Directrix', () => `${w} = ${say(vsub(k, q))}`], ['Axis of symmetry', () => `${u} = ${say(h)}`],
      [up ? 'Crosses the x-axis' : 'Crosses the y-axis', () => (!z.length ? 'Nowhere' : z.length === 1 ? P(z[0].re, int(0)) : z[0].pm ? pair(V(z[0].pm.c), V(z[0].pm.d), int(0), up) : `${P(z[0].re, int(0))} and ${P(z[1].re, int(0))}`)],
      [up ? 'Crosses the y-axis' : 'Crosses the x-axis', () => P(int(0), c)]], '');
  }

  // With xy in it: turned. Its own axes are found first.
  function turned({ A, B, C, D, E, F }, { done, over }) {
    const disc = vsub(sq(B), vmul(int(4), vmul(A, C))), s = vsign(disc);
    if (!s) return slanted({ A, B, C, D, E, F }, done);
    const h = vdiv(vsub(vmul(int(2), vmul(C, D)), vmul(B, E)), disc), k = vdiv(vsub(vmul(int(2), vmul(A, E)), vmul(B, D)), disc), K = vneg(vadd(F, half(vadd(vmul(D, h), vmul(E, k)))));
    const S = vsqrt(vadd(sq(vsub(A, C)), sq(B))), l = [half(vadd(vadd(A, C), S)), half(vsub(vadd(A, C), S))];
    const half2 = l.map((x) => vdiv(K, x));   // (half of each axis, squared; below zero: the curve doesn't meet it)
    // Along the axis for l: (B, 2(l − A)), or (2(l − C), B).
    const way = (x) => { const v = [B, vmul(int(2), vsub(x, A))], len2 = vadd(sq(v[0]), sq(v[1])); return { v, len2 }; };
    const ends = (x, r2) => { const { v, len2 } = way(x), t = vsqrt(vdiv(r2, len2)); return [[vsub(h, vmul(t, v[0])), vsub(k, vmul(t, v[1]))], [vadd(h, vmul(t, v[0])), vadd(k, vmul(t, v[1]))]].sort((p, q) => p[0].v - q[0].v); };
    const two = (e) => `${point(...e[0])} and ${point(...e[1])}`, angle = (i) => { const { v } = way(l[i]), t = (Math.atan2(v[1].v, v[0].v) * 180) / Math.PI; return ((t % 180) + 180) % 180; };
    const degrees = (i) => { const t = angle(i), near = Math.abs(t - Math.round(t)) > 1e-7; if (near) W.near = true; return decimals(t, 5) + '°'; };
    if (s < 0) {
      if (isZero(K)) return done(() => `Only the point ${point(h, k)}`, [], '');
      if (half2[0].v < 0) return done(() => 'No real points', [], '');
      const i = half2[0].v > half2[1].v ? 0 : 1, a2 = half2[i], b2 = half2[1 - i], c2 = vsub(a2, b2);
      return done(() => `Ellipse: center ${point(h, k)}, its long axis at ${degrees(i)}`, [['Vertices', () => two(ends(l[i], a2))], ['Co-vertices', () => two(ends(l[1 - i], b2))], ['Foci', () => two(ends(l[i], c2))], ['Eccentricity', () => say(vsqrt(vdiv(c2, a2)))]], '');
    }
    const r = vsqrt(disc), slopes = isZero(C) ? null : [vdiv(vsub(vneg(B), r), vmul(int(2), C)), vdiv(vadd(vneg(B), r), vmul(int(2), C))].sort((p, q) => q.v - p.v), through = (m) => line(m, vsub(k, vmul(m, h)));
    const lines = () => (slopes ? slopes.map(through) : [`x = ${say(h)}`, through(vneg(vdiv(A, B)))]).join(' and ');
    if (isZero(K)) return over ? null : done(lines, [['They cross at', () => point(h, k)]], 'Two lines');
    const i = half2[0].v > 0 ? 0 : 1, a2 = half2[i], c2 = vsub(a2, half2[1 - i]);
    return done(() => `Hyperbola: center ${point(h, k)}, its axis at ${degrees(i)}`, [['Vertices', () => two(ends(l[i], a2))], ['Foci', () => two(ends(l[i], c2))], ['Asymptotes', lines], ['Eccentricity', () => say(vsqrt(vdiv(c2, a2)))]], '');
  }
  // A parabola that's turned: g(px + qy)² + Dx + Ey + F = 0.
  function slanted({ A, B, C, D, E, F }, done) {
    const g = A.v < 0 ? int(-1) : int(1), p = vsqrt(vabs(A)), q0 = vsqrt(vabs(C)), q = vmul(g, B).v < 0 ? vneg(q0) : q0, N = vadd(sq(p), sq(q));
    const d = vdiv(vadd(vmul(D, p), vmul(E, q)), N), e = vdiv(vsub(vmul(E, p), vmul(D, q)), N);
    const back = (u, v) => [vdiv(vsub(vmul(p, u), vmul(q, v)), N), vdiv(vadd(vmul(q, u), vmul(p, v)), N)];
    if (isZero(e)) {
      const l = quadratic(g, d, F).filter((s) => !s.im);
      return done(() => (l.length ? l.map((s) => line(vneg(vdiv(p, q)), vdiv(s.re, q))).join(' and ') : 'No real points'), [], l.length > 1 ? 'Two lines' : l.length ? 'One line' : '');
    }
    const u = vneg(vdiv(d, vmul(int(2), g))), v = vdiv(vsub(vdiv(sq(d), vmul(int(4), g)), F), e), up = vneg(vdiv(e, vmul(int(4), g)));
    const top = back(u, v), focus = back(u, vadd(v, up)), axis = vneg(vdiv(p, q)), side = vdiv(q, p), base = back(u, vsub(v, up)), through = (m, [x, y]) => line(m, vsub(y, vmul(m, x)));
    return done(() => `Parabola: vertex ${point(...top)}`, [['Focus', () => point(...focus)], ['Directrix', () => through(side, base)], ['Axis of symmetry', () => through(axis, top)]], '');
  }

  // ------------------------------------------------------------------ several equations at once
  function system(eqs, vars, { exact, src }) {
    const N = vars.length, ps = [];
    for (const q of eqs) { const f = attempt(() => fractionOf(difference(q), vars)); if (!f) return null; ps.push(f); }
    const check = (at) => eqs.every((q) => { const C = calc(), A = Object.assign({}, C.DECIMALS, { variable: (n) => at[vars.indexOf(n)].v, pow: realPow }), l = attempt(() => C.run(q.l, A), NaN), r = attempt(() => C.run(q.r, A), NaN); return Math.abs(l - r) <= 1e-6 * (1 + Math.abs(l) + Math.abs(r)); });
    const tell = (list) => {
      const t = (ex) => written(ex, () => (list.length === 1 ? vars.map((n, i) => `${n} = ${say(list[0][i])}`).join(', ') : list.map((p) => `(${p.map((a) => say(a, 6)).join(', ')})`).join(' or ')));
      const a = t(exact), b = t(!exact), head = list.length === 1 ? '' : `(${vars.join(', ')}) = `;
      return drawn(made(mark({ text: head + a.text, near: a.near }), [[mark({ text: head + b.text, near: b.near }), exact ? 'In decimals' : 'Exactly']], N === 2 && list.length > 1 ? `${list.length} places where they meet` : N === 2 && ps.some((f) => totalDegree(f.n) > 1) ? 'the only place where they meet' : '', src), { points: list });
    };
    if (ps.every((f) => totalDegree(f.n) <= 1 && constOf(f.d))) {
      // By elimination.
      const key = (i) => vars.map((_, j) => (i === j ? 1 : 0)).join(), zero = vars.map(() => 0).join();
      const M = ps.map(({ n }) => [...vars.map((_, i) => n.get(key(i)) || X.ZERO), X.neg(n.get(zero) || X.ZERO)]);
      let r = 0;
      for (let c = 0; c < N; c++) {
        const i = M.findIndex((m, j) => j >= r && !X.isZero(m[c]));
        if (i < 0) continue;
        [M[r], M[i]] = [M[i], M[r]];
        const by = attempt(() => X.inv(M[r][c]));
        if (!by) return null;
        M[r] = M[r].map((x) => X.mul(x, by));
        for (let j = 0; j < M.length; j++) if (j !== r && !X.isZero(M[j][c])) { const f = M[j][c]; M[j] = M[j].map((x, l) => X.sub(x, X.mul(f, M[r][l]))); }
        r++;
      }
      if (M.slice(r).some((m) => !X.isZero(m[N]))) return made('No solution', [], N === 2 ? 'The lines are parallel' : 'They contradict each other', src);
      if (r < N) return made('More than one solution', [], N === 2 ? 'They’re the same line' : 'There aren’t enough different equations', src);
      const at = M.slice(0, N).map((m) => V(m[N]));
      return check(at) ? tell([at]) : null;
    }
    if (N !== 2 || eqs.length !== 2 || ps.some((f) => totalDegree(f.n) > 4)) return null;
    for (const flip of [false, true]) {
      const l = attempt(() => meet(ps.map((f) => f.n), flip));
      if (!l) continue;
      const good = l.map((p) => (flip ? [p[1], p[0]] : p)).filter((p) => p.every((a) => Number.isFinite(a.v)) && check(p));
      const own = good.filter((p, i) => good.findIndex((q) => q.every((a, j) => Math.abs(a.v - p[j].v) < 1e-7 * (1 + Math.abs(a.v)))) === i).sort((p, q) => p[0].v - q[0].v || p[1].v - q[1].v);
      return own.length ? tell(own) : made('No real solution', [], 'They never meet', src);
    }
    return null;
  }
  // Where two curves meet: [[x, y]]. flip: with x and y the other way round.
  function meet(ps, flip) {
    const at = flip ? 0 : 1;
    // Each as a polynomial in y whose coefficients are ones in x.
    const inY = ps.map((p) => { const out = []; for (const [k, x] of p) { const e = k.split(',').map(Number), j = e[at]; (out[j] = out[j] || new Map()).set(String(e[1 - at]), x); } for (let j = 0; j < out.length; j++) if (!out[j]) out[j] = new Map(); return out; });
    let [f, g] = inY[0].length <= inY[1].length ? inY : [inY[1], inY[0]];
    if (f.length > 3) return null;
    const val = (p, x) => row(p).reduceRight((s, c) => vadd(vmul(s, x), V(c)), int(0)), out = [];
    const both = (x, l) => { const c = l.map((p) => val(p, x)); while (c.length && isZero(c[c.length - 1])) c.pop(); return c.length === 2 ? [vneg(vdiv(c[0], c[1]))] : c.length === 3 ? quadratic(c[2], c[1], c[0]).filter((s) => !s.im).map((s) => s.re) : []; };
    if (f.length === 3) {
      // Two with y²: a·one − b·the other has none.
      const a = constOf(f[2]), b = g.length === 3 && constOf(g[2]);
      if (!a || !b) return null;
      const left = [0, 1].map((j) => padd(pscale(g[j] || new Map(), a), pscale(f[j] || new Map(), X.neg(b))));
      if (!left[1].size) {
        if (!left[0].size) return null;
        const got = solveRow(row(left[0]));
        if (!got) return null;
        for (const s of got.sols) if (!s.im) for (const y of both(s.re, f)) out.push([s.re, y]);
        return out;
      }
      g = f; f = left;
    }
    if (f.length !== 2) return null;
    // y = −f0/f1, put into the other one (times f1 as often as y is in it).
    let p = new Map();
    for (let j = 0; j < g.length; j++) { let t = g[j]; for (let i = 0; i < g.length - 1; i++) t = pmul(t, i < j ? pscale(f[0], MINUS) : f[1]); p = padd(p, t); }
    const got = solveRow(row(p));
    if (!got || got.every) return null;
    for (const s of got.sols) {
      if (s.im) continue;
      const d = val(f[1], s.re);
      if (isZero(d)) for (const y of both(s.re, g)) out.push([s.re, y]); else out.push([s.re, vneg(vdiv(val(f[0], s.re), d))]);
    }
    return out;
  }

  // ------------------------------------------------------------------ a formula for one of its letters
  function isolate(eq, want, vars, { src }) {
    const f = attempt(() => fractionOf(difference(eq), vars));
    const t = written(true, () => (f ? lettered(f.n, want, vars) : byParts(eq, want, vars))).text;
    return t ? made(`${want} = ${t}`, [], 'As a formula', src) : null;
  }
  // p = 0, for one of its letters, in writing.
  function lettered(p, want, vars) {
    const i = vars.indexOf(want), k = degreeIn(p, i), parts = [];
    for (const [key, x] of p) { const e = key.split(','), j = Number(e[i]); e[i] = '0'; (parts[j] = parts[j] || new Map()).set(e.join(), x); }
    if (!k || k > 3 || (k === 3 && (parts[1] || parts[2]))) return null;
    if (!parts[0]) { if (k > 1) return null; parts[0] = new Map(); }
    if (k === 2 && parts[1]) {
      // at² + bt + c = 0, in whole numbers and with a positive: (−b ± √(b² − 4ac))/2a, or without the 2s when b is even.
      const [c, b, a] = clear(parts, parts[2]), even = attempt(() => pscale(b, X.from(R(1, 2)))), plain = even && [...even.values()].every((x) => { const q = X.asRat(x); return q && q.d === 1n; });
      const h = plain ? even : b, d = padd(pmul(h, h), pscale(pmul(a, c), X.from(plain ? -1 : -4)));
      return quotient(`${polyText(pscale(h, MINUS), vars)} ± √(${polyText(d, vars)})`, polyText(plain ? a : pscale(a, X.from(2)), vars));
    }
    // (a letter that's in all of it, over and under the line, goes)
    let up = pscale(parts[0], MINUS), down = parts[k];
    for (let j = 0; up.size && j < vars.length; j++) {
      const least = Math.min(...[...up.keys(), ...down.keys()].map((key) => Number(key.split(',')[j])));
      if (least) [up, down] = [up, down].map((q) => new Map([...q].map(([key, x]) => { const e = key.split(','); e[j] = String(Number(e[j]) - least); return [e.join(), x]; })));
    }
    [up, down] = clear([up, down], down);
    const t = quotient(polyText(up, vars), polyText(down, vars));
    return k === 1 ? t : `${k === 2 ? '±' : ''}${rootSign(k)}${wrapped(t)}`;
  }
  // All of them times the same: no fractions in them, nothing they could all be divided by, and lead with a positive in it.
  function clear(list, lead) {
    let l = 1n, g = 0n;
    const each = (f) => list.forEach((p) => { if (p) for (const x of p.values()) for (const t of x.values()) f(t.c); });
    each((c) => { l = X.lcm(l, c.d); });
    each((c) => { g = X.gcd(g, c.n * (l / c.d)); });
    const by = X.from(R([...lead.values()].every((x) => X.sign(x) < 0) ? -l : l, g || 1n));
    return list.map((p) => p && pscale(p, by));
  }
  const quotient = (a, b) => (b === '1' ? a : `${/ [+−±] /.test(a) ? `(${a})` : a}/${/^(?:\d+|[^\d\s√(]|[^\d\s√(][²³⁴⁵⁶⁷⁸⁹]|[a-z]{2,}\([^()]*\)|(?:e|\d+)\^(?:\w|\([^()]*\)))$/.test(b) ? b : `(${b})`}`);
  const wrapped = (s) => (/^\w$/.test(s) ? s : `(${s})`);
  // With roots, powers and functions in it. ("t = 2π√(l/g)", for l; "a = pe^(rt)", for t, or for p)
  function byParts(eq, want, vars) {
    const tree = difference(eq), found = new Map(), has = (n) => calc().some(n, (m) => m.k === 'var' && m.name === want), known = new Map();
    let bad = false, out = false;
    const walk = (n) => {
      if (!hasVar(n)) return;
      if (n.k === 'fn' || (n.k === '^' && (hasVar(n.b) || !['num', 'neg'].includes(bare(n.b).k)))) {
        if (has(n)) { found.set(sig(n), n); return; }
        // (one it isn't in is as good as a letter)
        const u = n.k === 'fn' ? n.args.length === 1 && n.args[0] : n.a.k === 'num' || n.a.k === 'const' ? n.b : null, v = u && attempt(() => fractionOf(u, vars)), s = v && quotient(polyText(v.n, vars), polyText(v.d, vars));
        if (!s) bad = true; else known.set(sig(n), n.k === '^' || n.name === 'exp' ? `${n.k === '^' && n.a.k === 'num' ? calc().numText(n.a.v) : 'e'}^${wrapped(s)}` : n.name === 'sqrt' ? `√${wrapped(s)}` : `${n.name}(${s})`);
        return;
      }
      if (n.k === 'var') { if (n.name === want) out = true; return; }
      for (const m of [n.a, n.b]) if (m) walk(m);
    };
    walk(tree);
    if (bad || (out && found.size)) return null;
    vars = [...vars, ...known.values()];
    if (vars.length > 9 || found.size > 1) return null;
    const [[key, g] = []] = found, own = [...vars, '#'], names = [...known.keys()];
    const f = attempt(() => fractionOf(tree, own, (n, A) => { if (n.k !== 'fn' && n.k !== '^') return null; const s = sig(n), i = names.indexOf(s); return s === key ? A.unknown(vars.length) : i < 0 ? null : A.unknown(vars.length - names.length + i); }));
    if (f && !g) return lettered(f.n, want, own);
    if (!f || degreeIn(f.n, vars.length) !== 1 || degreeIn(f.n, vars.indexOf(want))) return null;
    const half = g.k === '^' && attempt(() => X.asRat(calc().run(g.b, calc().EXACT)));
    const u = g.k === '^' && !half ? g.b : g.k === '^' ? g.a : g.args[0];
    if (g.name === 'sqrt' || (half && half.n === 1n && half.d === 2n)) {
      // (n/d of the root: squared, that's what is in it)
      const up = new Map(), down = new Map();
      for (const [l, x] of f.n) { const e = l.split(','), at = e.pop(); (at === '0' ? up : down).set(e.join(), at === '0' ? X.neg(x) : x); }
      const v = attempt(() => fractionOf(u, vars));
      return v ? attempt(() => lettered(padd(pmul(v.n, pmul(down, down)), pscale(pmul(v.d, pmul(up, up)), MINUS)), want, vars)) : null;
    }
    const t = lettered(f.n, '#', own), base = g.k === '^' && !half && !has(g.a) ? bare(g.a) : null;
    if (!t || (g.args && g.args.length > 1)) return null;
    const name = g.name === 'exp' || (base && base.k === 'const' && base.name === 'e') ? `ln(${t})` : base && base.k === 'num' ? `log${sub(base.r)}(${t})` : { ln: `e^${wrapped(t)}`, log: `10^${wrapped(t)}`, log10: `10^${wrapped(t)}`, sin: `arcsin(${t})`, cos: `arccos(${t})`, tan: `arctan(${t})` }[g.name];
    const v = name && attempt(() => fractionOf(u, vars));
    if (!v) return null;
    const wide = (p) => new Map([...p].map(([l, x]) => [l + ',0', x])), p = padd(wide(v.n), pscale(pmul(wide(v.d), new Map([[own.map((n) => (n === '#' ? 1 : 0)).join(), X.ONE]])), MINUS));
    return lettered(p, want, [...vars, name]);
  }
  // "log₂"; "log_(3/2)"
  const sub = (r) => (r.d === 1n ? String(r.n).replace(/\d/g, (c) => '₀₁₂₃₄₅₆₇₈₉'[c]) : `_(${r.n}/${r.d})`);

  // ------------------------------------------------------------------ expressions: factored, multiplied out
  function expression(tree, name, vars, { verb, exact, src }) {
    if (!vars.length) return null;
    const f = attempt(() => fractionOf(tree, vars));
    if (!f) return null;
    const plain = constOf(f.d);
    if (vars.length > 1) {
      if (!plain) return null;
      if (verb === 'factor') { const s = attempt(() => together(f.n, vars)); return s ? made(s, [], 'Factored', src) : null; }
      return verb ? made(written(true, () => polyText(f.n, vars)).text, [], 'Multiplied out', src) : null;
    }
    let n = toWhole(trim(row(f.n))), d = toWhole(trim(row(f.d)));
    if (!n || !d || !n.p.length || n.p.length > 17 || d.p.length > 17) return null;
    const g = zgcd(n.p, d.p), by = X.rdiv(n.by, d.by);
    if (g.length > 1) { n = { p: zdiv(n.p, g) }; d = { p: zdiv(d.p, g) }; }
    const text = (p, c) => written(true, () => rowText(p.map((x) => X.from(X.rmul(R(x), c))), name)).text, fac = (p, c) => factorText({ factors: factored(p), by: c }, name), wrap = (s) => (/ [+−] /.test(s) && !/^\([^()]*\)[²³⁴⁵⁶⁷⁸⁹]*$/.test(s) ? `(${s})` : s);
    if (d.p.length > 1) {
      const up = R(by.n), low = R(by.d), a = text(n.p, up), b = text(d.p, low);
      return made(`${wrap(a)}/${wrap(b)}`, [n.p.length > 1 && [`${wrap(fac(n.p, up))}/${wrap(fac(d.p, low)).replace(/^(?!\([^()]*\)$)(.*)$/, '($1)').replace(/^\((x)\)$/, '$1')}`, 'Factored']], 'Simplified', src);
    }
    if (n.p.length === 1) return verb ? made(X.text(X.from(X.rmul(R(n.p[0]), by))), [], 'Simplified', src) : null;
    const wide = text(n.p, by), factors = factored(n.p), can = factors.length > 1 || factors.some((x) => x.m > 1) || !(by.n === 1n && by.d === 1n), fact = can ? fac(n.p, by) : null, got = solveRow(trim(row(f.n)));
    const real = got ? got.sols.filter((s) => !s.im) : [], zeros = got && n.p.length > 2 ? [solutionText(real.length ? real : got.sols, name, exact).text, real.length ? 'Zero where' : 'Zero where (not real)'] : null;
    if (verb === 'factor') return made(fact || wide, [[wide, 'Multiplied out'], zeros], fact ? 'Factored' : 'It has no factors with fractions in them', src);
    if (verb) return made(wide, [fact && [fact, 'Factored'], zeros], 'Multiplied out', src);
    if (n.p.length < 3) return null;
    const own = (s) => calc().pretty(s).replace(/[\s()]/g, '').replace(/−/g, '-'), typedWide = own(wide) === own(src);
    const first = typedWide ? fact : wide;
    return first ? made(first, [[typedWide ? wide : fact, typedWide ? 'Multiplied out' : 'Factored'], zeros], first === fact ? 'Factored' : 'Multiplied out', src) : zeros && made(zeros[0], [], 'Where it’s zero', src);
  }
  // x² − y², in two letters, with every term of the same degree: as one in x/y.
  function together(p, vars) {
    const n = totalDegree(p);
    if (vars.length !== 2 || [...p.keys()].some((k) => k.split(',').reduce((a, b) => a + Number(b), 0) !== n)) return null;
    const z = toWhole(trim(row(p))), out = [];
    if (!z) return null;
    const left = n - (z.p.length - 1);
    if (left) out.push(vars[1] + (left > 1 ? X.sup(left) : ''));
    for (const { p: f, m } of factored(z.p)) {
      const s = written(true, () => terms(f.map((c, i) => [int(c), [i && vars[0] + (i > 1 ? X.sup(i) : ''), f.length - 1 - i && vars[1] + (f.length - 1 - i > 1 ? X.sup(f.length - 1 - i) : '')].filter(Boolean).join('')]).reverse())).text;
      out.push((/ /.test(s) ? `(${s})` : s) + (m > 1 ? X.sup(m) : ''));
    }
    if (out.length < 2 && !/[²³⁴⁵⁶⁷⁸⁹]$/.test(out[0])) return null;
    const c = X.text(X.from(z.by));
    return (c === '1' ? '' : c === '−1' ? '−' : c.includes('/') ? `(${c})` : c) + out.join('');
  }
  function primesOf(n) {
    const l = attempt(() => X.factor(n));
    if (!l || n < 2n) return null;
    const s = l.map(([p, e]) => p + (e > 1 ? X.sup(e) : '')).join(' × ');
    return l.length === 1 && l[0][1] === 1 ? item(`${n} is prime`, { kind: 'solve', note: '', more: [] }) : item(s, { kind: 'solve', note: 'Prime factors', more: [] });
  }

  // ------------------------------------------------------------------ what was typed
  // What there is to draw of an answer: one unknown's, when it isn't only a line through a line; two letters' always.
  function tie(draw, a) {
    if (!a || !draw) return a;
    if (draw.name) {
      const sides = draw.expr ? [draw.expr] : draw.list.flatMap((q) => [q.l, q.r]), bend = (t) => { const f = attempt(() => fractionOf(t, [draw.name])); return !f || !constOf(f.d) || degreeIn(f.n, 0) > 1; };
      if (!sides.some(bend) || sides.length > 6) return a;
    }
    return Object.assign(a, { draw });
  }
  function answer(src, { force = false, exact = false } = {}) {
    const C = calc();
    let s = String(src).trim(), verb = '', want = '';
    let m = /^(solve|factor(?:ise|ize)?|expand|simplify|(?:roots|zeroe?s)(?=\s+of))\b\s*(?:of\s+)?/i.exec(s);
    if (m) { verb = m[1].toLowerCase().replace(/i[sz]e$/, '').replace(/^zeroe?s$/, 'roots'); s = s.slice(m[0].length); }
    if ((m = /^(?:for\s+)?([a-z])\s+(?:if|when|in)\s+(?=.*=)/i.exec(s)) || (verb && (m = /^for\s+([a-z])\s*[:,]?\s+/i.exec(s)))) { want = m[1].toLowerCase(); s = s.slice(m[0].length); }
    else if ((m = /\s+for\s+([a-z])$/i.exec(s)) && /[=<>]/.test(s)) { want = m[1].toLowerCase(); s = s.slice(0, m.index); }
    // ("sin(x) = 1/2 for 0 < x < 2π")
    s = s.replace(/\s+(?:for|where|when|with|if|on)\s+(?=[^=]*[<>≤≥])/i, ', ');
    const loose = !!want, text = loose ? s.replace(/[a-z]{2,3}(?![a-z(])/gi, (w) => (C.CONST[w.toLowerCase()] !== undefined || /^(?:and|sin|cos|tan|ln|log|abs)$/i.test(w) ? w : [...w].join(' '))) : s;
    if (verb === 'factor' && /^[\d,]+$/.test(s)) return primesOf(BigInt(s.replace(/,/g, '')));
    const tokens = C.tokenize(C.normalizeAlg(text), true);
    if (!tokens || !tokens.length || tokens.length > 90) return null;
    // (E = mc²: a letter there, not 2.718…)
    const letterE = loose && /(?:^|=)\s*e\s*(?:=|$)/i.test(text);
    const vars = [...new Set(tokens.filter((t) => t.t === 'id' && /^[a-zθ]$/.test(t.v) && (t.v !== 'e' || letterE)).map((t) => t.v))].sort();
    if (!vars.length || vars.length > (want ? 5 : 3) || (want && !vars.includes(want))) return null;
    const known = new Set(vars), tree = (l) => { try { return C.parseTree(l, known).tree; } catch (e) { return null; } };

    // Apart at the commas, "and" and semicolons between them.
    const parts = [[]];
    let depth = 0;
    for (const t of tokens) {
      if (t.t === 'op' && t.v === '(') depth++;
      if (t.t === 'op' && t.v === ')') depth--;
      if (!depth && ((t.t === 'op' && (t.v === ',' || t.v === ';')) || (t.t === 'id' && t.v === 'and'))) parts.push([]); else parts[parts.length - 1].push(t);
    }
    if (parts.some((p) => !p.length)) { if (parts[parts.length - 1].length || parts.length < 3) return null; parts.pop(); }
    const list = [];
    for (const p of parts) {
      const at = p.map((t, i) => (t.t === 'rel' ? i : -1)).filter((i) => i >= 0);
      if (at.length > 2 || (at.length === 2 && at.some((i) => p[i].v === '='))) return null;
      if (!at.length) {
        if (parts.length > 1) return null;
        const e = tree(p);
        if (!e || bare(e).k === 'var') return null;
        // ("solve x^2-5x+6": where it's nothing)
        if (verb === 'roots' || (verb === 'solve' && vars.length === 1 && p.length > 2)) { list.push({ l: e, r: { k: 'num', v: 0, r: R(0) }, op: '=', own: p }); continue; }
        // (without being asked to, only for what can't be anything else: "x^2-5x+6", "(x+1)(x-3)")
        if (!verb && !force && !(vars.length === 1 && tokens.some((t) => t.t === 'op' && t.v === '^') && tokens.some((t) => t.t === 'op' && '+-'.includes(t.v)) && tokens.some((t) => t.t === 'num'))
          && !(vars.length === 1 && /\)\s*\(|\d\s*\(/.test(text) && /[+-]/.test(text))) return null;
        return tie(vars.length === 1 && verb !== 'solve' ? { name: vars[0], expr: e } : null, expression(e, vars[0], vars, { verb: verb || (force && vars.length > 1 ? 'expand' : ''), exact, src }));
      }
      let from = 0;
      const sides = [...at, p.length].map((i) => { const e = p.slice(from, i); from = i + 1; return e; }), trees = sides.map((x) => (x.length ? tree(x) : null));
      if (trees.some((x) => !x)) return null;
      at.forEach((i, j) => list.push({ l: trees[j], r: trees[j + 1], op: p[i].v, own: sides }));
    }
    // "x = 5" is said, not asked.
    const simple = (n) => { n = bare(n); return n.k === 'num' || n.k === 'const' || (n.k === 'neg' && simple(n.a)) || (n.k === '/' && simple(n.a) && simple(n.b)) || (n.k === '*' && simple(n.a) && n.b.k === '^' && simple(n.b.a) && simple(n.b.b)); };   // (8.99*10^9)
    const told = (q) => (bare(q.l).k === 'var' && simple(q.r)) || (bare(q.r).k === 'var' && simple(q.l));
    if (list.every(told) && !verb && !(list.length > 1 && vars.length === 1 && list.some((q) => q.op !== '='))) return null;
    if (verb && verb !== 'solve' && verb !== 'roots') return null;
    const o = { exact, src: s, force };

    if (vars.length === 1) {
      const one = { name: vars[0], list };
      if (list.length === 1 && list[0].op === '=') return tie(one, solveOne(list[0], vars[0], o));
      const eqs = list.filter((q) => q.op === '=');
      if (eqs.length > 1) return null;
      return tie(one, eqs.length ? between(eqs[0], list.filter((q) => q.op !== '='), vars[0], o) : inequality(list, vars[0], o));
    }
    if (list.some((q) => q.op !== '=')) return null;
    if (list.length > 1) return tie(vars.length === 2 ? { vars, list } : null, system(list, vars, o));
    if (want) return isolate(list[0], want, vars, o);
    // ("y=sin(x)" is a function without a number in it; "x=y" isn't one)
    if (vars.join() !== 'x,y' || (!force && !/\d/.test(s) && !/^(?:y|f\s*\(x\))\s*=/i.test(s))) return null;
    const q = list[0], up = bare(q.l).k === 'var' && bare(q.l).name === 'y' ? q.r : bare(q.r).k === 'var' && bare(q.r).name === 'y' ? q.l : null;
    const f = attempt(() => fractionOf(difference(q), vars));
    if (up && !calc().some(up, (n) => n.k === 'var' && n.name === 'y') && (!f || (!constOf(f.d) && (totalDegree(f.n) > 2 || degreeIn(f.n, 0) > 1)))) return tie({ vars, list }, attempt(() => graph(up, { exact, src: s })));
    if (!f || !f.n.size || !degreeIn(f.n, 0) || !degreeIn(f.n, 1)) return null;
    return tie({ vars, list }, attempt(() => curve(f.n, { exact, src: s, over: !constOf(f.d) })));
  }

  return { answer, solveRow, rootsOf, factored, inside: { V, int, fractionOf, difference, valueAt, zerosOf, solveRow, row, realPow } };
});
