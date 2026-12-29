// The launcher's equations (shared/solve.js) and exact numbers (shared/exact.js). What's said is checked by other means than it
// was worked out by: solutions are put back in, exact forms are worked out again from their writing, points on a curve are measured
// against its foci and its directrix, and inequalities are tried at points all along the line.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../../src/shared/calc.js');
const X = require('../../src/shared/exact.js');

let pass = 0, fail = 0;
function check(name, fn) { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + (e.message || e)); } }
const assert = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
const exact = (q, o) => C.answer(q, Object.assign({ exact: true }, o)), decimal = (q, o) => C.answer(q, o);
const rows = (a) => Object.fromEntries((a ? a.more : []).map((m) => [m.label, m.text]));
function table(list, f = (q) => { const a = exact(q); return a && a.text; }) { const bad = list.filter(([q, want]) => f(q) !== want).map(([q, want]) => `${q} → ${JSON.stringify(f(q))}, not ${JSON.stringify(want)}`); assert(!bad.length, bad.join('\n      ')); }
// (the same numbers every time)
let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), nz = (a, b) => { for (;;) { const n = int(a, b); if (n) return n; } };
const near = (a, b, by = 1e-6) => Math.abs(a - b) <= by * (1 + Math.abs(a) + Math.abs(b));

// An answer's own writing, worked out by JavaScript: "(1 + √5)/2", "2π√7/3", "ln(5)/3".
const DOWN = { '⁰': 0, '¹': 1, '²': 2, '³': 3, '⁴': 4, '⁵': 5, '⁶': 6, '⁷': 7, '⁸': 8, '⁹': 9 };
function worth(text) {
  let s = text.replace(/−/g, '-').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+(?!√)/g, (m) => `**${[...m].map((c) => DOWN[c]).join('')}`).replace(/([⁰¹²³⁴⁵⁶⁷⁸⁹]+)√(\d+)/g, (_, k, n) => ` (${n}**(1/${[...k].map((c) => DOWN[c]).join('')}))`)
    .replace(/√(\d+)/g, ' Math.sqrt($1)').replace(/∛(\d+)/g, ' Math.cbrt($1)').replace(/√\(/g, ' Math.sqrt(').replace(/∛\(/g, ' Math.cbrt(').replace(/√π/g, ' Math.sqrt(Math.PI)').replace(/ln\(/g, ' Math.log(').replace(/π/g, ' Math.PI ').replace(/\be\b/g, ' Math.E ');
  s = s.replace(/([\d)I])\s*(?=\s(?:Math|\())/g, '$1*').replace(/(\d|\)|PI)\s*(?=\()/g, (m, a) => (a === 'PI' ? 'PI*' : `${a}*`)).replace(/(Math\.(?:sqrt|cbrt|log))\*\(/g, '$1(').replace(/(sqrt|cbrt|log)\*/g, '$1');
  return Function(`return (${s});`)();   // eslint-disable-line no-new-func
}
// "x = 2 or x = (1 ± √5)/2" → its numbers
function solved(text) {
  const out = [];
  for (const part of text.replace(/^\w (?:=|≈) /, '').split(/,\s+(?![^(]*\))| or (?:\w (?:=|≈) )?/)) for (const s of part.includes('±') ? [part.replace(/^±/, '−').replace('±', '−'), part.replace(/^±/, '').replace('±', '+')] : [part]) out.push(worth(s));
  return out.sort((a, b) => a - b);
}

check('fractions and roots stay as they are, in simplest form', () => table([
  ['1/2+1/3', '5/6'], ['12/18+0', '2/3'], ['-3/4 * 2', '−3/2'], ['sqrt(8)', '2√2'], ['sqrt(72)+sqrt(2)', '7√2'], ['√50', '5√2'], ['sqrt(3)/sqrt(12)', '1/2'], ['1/sqrt(2)', '√2/2'], ['1/(1+sqrt(2))', '√2 − 1'], ['1/(sqrt(2)+sqrt(3)+sqrt(5))', '(3√2 + 2√3 − √30)/12'],
  ['cbrt(54)', '3∛2'], ['54^(1/3)', '3∛2'], ['32^(1/4)', '2⁴√2'], ['sqrt(1/3)', '√3/3'], ['sqrt(3+2sqrt(2))', '1 + √2'], ['(1+sqrt(5))/2', '(1 + √5)/2'], ['(1+sqrt(2))^3', '7 + 5√2'],
  ['2pi/3', '2π/3'], ['pi/2+pi/3', '5π/6'], ['sin(60°)', '√3/2'], ['cos(pi/5)', '(1 + √5)/4'], ['tan(15°)', '2 − √3'], ['asin(1/2)', 'π/6'], ['atan(1)', 'π/4'], ['sin(pi)', '0'], ['log(8,4)', '3/2'], ['2^100', '1,267,650,600,228,229,401,496,703,205,376'], ['1/3 of 6', null],
  ['simplify 12/18', '2/3'], ['simplify sqrt(75)', '5√3'], ['0.375 to fraction', '3/8'], ['1.25 as a fraction', '5/4'], ['2 1/2 + 3/4', '13/4'], ['10 choose 3', null], ['ncr(10,3)', '120'], ['gcd(12,18)', '6'], ['lcm(4,6)', '12'],
]));
check('the other form of it is there too; in decimals, the decimals are first', () => {
  assert(rows(exact('sqrt(8)'))['In decimals'] === '2.82842712475' && decimal('sqrt(8)').text === '2.82842712475' && rows(decimal('sqrt(8)')).Exactly === '2√2', JSON.stringify([exact('sqrt(8)'), decimal('sqrt(8)')]));
  assert(decimal('100/8').text === '12.5' && rows(decimal('100/8')).Exactly === '25/2' && !decimal('2+2').more.length, '100/8');
  // (typed with a point: told with one; and what was typed isn't said back)
  assert(exact('49.99*1.07').text === '53.4893' && !exact('49.99*1.07').more.length && exact('0.1+0.2').text === '0.3', 'money');
  assert(!decimal('10 / 3').more.length && !decimal('sqrt(2)').more.length, JSON.stringify([decimal('10 / 3'), decimal('sqrt(2)')]));
  assert(rows(decimal('0.3333 to a fraction'))['About, to 4 places'] === '1/3', JSON.stringify(decimal('0.3333 to a fraction')));
  assert(decimal('123456789*987654321').text === '121,932,631,112,635,269', 'all its digits: ' + decimal('123456789*987654321').text);
  assert(decimal('tan(90°)') === null && decimal('sin(pi)').text === '0', 'where there’s none, and where it’s nothing');
});
check('sums made at random, exactly and in decimals, come to the same', () => {
  const make = (d) => { if (!d || rnd() < 0.2) return rnd() < 0.35 ? `sqrt(${int(2, 40)})` : String(int(1, 30)); const op = '+-*/'[int(0, 3)]; return `(${make(d - 1)}${op}${make(d - 1)})`; };
  let n = 0;
  for (let i = 0; i < 1500; i++) {
    const q = make(3), v = Function(`return ${q.replace(/sqrt/g, 'Math.sqrt')}`)(), a = exact(q);   // eslint-disable-line no-new-func
    if (!Number.isFinite(v) || Math.abs(v) < 1e-9 || !a) continue;
    const e = a.more.length ? a.text : null;
    if (e) { n++; assert(near(worth(e.replace(/,/g, '')), v, 1e-7), `${q} = ${v}, and says ${e}, which is ${worth(e.replace(/,/g, ''))}`); }
  }
  assert(n > 700, 'only ' + n + ' of them exact');
});

check('one unknown: every kind there is', () => table([
  ['2x+3=11', 'x = 4'], ['3(x-2)=5x+4', 'x = −5'], ['x/3+x/4=7', 'x = 12'], ['5 = 2t - 1', 't = 3'], ['x^2-5x+6=0', 'x = 2 or x = 3'], ['x²=9', 'x = −3 or x = 3'], ['x^2-x-1=0', 'x = (1 ± √5)/2'], ['x^2=2x+1', 'x = 1 ± √2'], ['x^2+2x+5=0', 'x = −1 ± 2i'], ['x^2+x+1=0', 'x = (−1 ± i√3)/2'], ['x^2-6x+9=0', 'x = 3'], ['x^2=0', 'x = 0'],
  ['x^3-6x^2+11x-6=0', 'x = 1, 2 or 3'], ['x^3=2', 'x = ∛2'], ['x^3=-27', 'x = −3'], ['6x^3-5x^2-2x+1=0', 'x = −1/2, 1/3 or 1'], ['x^3+x+1=0', 'x = ∛((√93 − 9)/18) − ∛((9 + √93)/18)'], ['x^4-5x^2+4=0', 'x = −2, −1, 1 or 2'], ['x^4-2x^2-1=0', 'x = ±√(1 + √2)'], ['x^4-10x^2+1=0', 'x = ±(√2 + √3) or x = ±(√3 − √2)'],
  ['1/x+1/(x+1)=1', 'x = (1 ± √5)/2'], ['(x^2-1)/(x-1)=2', 'No solution'], ['2/(x-1)=3/(x+1)', 'x = 5'], ['x=x+1', 'No solution'], ['2x+4=2(x+2)', 'True for every x'], ['sqrt(2)x=4', 'x = 2√2'], ['x^2=pi', 'x = ±√π'],
  ['|2x-1|=7', 'x = −3 or x = 4'], ['|x-1|=2x', 'x = 1/3'], ['|x-1|=x-1', 'x ≥ 1'], ['|x-3|+|x+2|=5', '−2 ≤ x ≤ 3'], ['||x-2|-3|=1', 'x = −2, 0, 4 or 6'], ['|x|/x=1', 'x > 0'], ['sqrt(x+3)=x-3', 'x = 6'], ['sqrt(x)=-2', 'No real solution'], ['sqrt(x+1)+sqrt(x-1)=2', 'x = 5/4'], ['x^(2/3)=4', 'x = −8 or x = 8'], ['2^x=32', 'x = 5'], ['2^x=10', 'x = ln(10)/ln(2)'], ['e^(3x)=5', 'x = ln(5)/3'], ['4^x-3*2^x+2=0', 'x = 0 or x = 1'], ['ln(x)=2', 'x = e²'], ['log(x)=3', 'x = 1000'],
  ['sin(x)=1/2', 'x = π/6 + 2πn or x = 5π/6 + 2πn'], ['sinx=0', 'x = πn'], ['cos(2x)=1/2', 'x = π/6 + πn or x = 5π/6 + πn'], ['tan x = 1', 'x = π/4 + πn'], ['sin(x)=cos(x)', 'x = π/4 + πn'], ['sin(x)=2', 'No real solution'], ['sin(x)=1/2 for 0<=x<2pi', 'x = π/6 or x = 5π/6'], ['cos(2x)=0, 0≤x≤pi', 'x = π/4 or x = 3π/4'], ['2x+1=5, x>4', 'No solution there'], ['(x+1)^3=2', 'x = ∛2 − 1'], ['(1+x)^30=2', 'x = −1 − ³⁰√2 or x = ³⁰√2 − 1'], ['15% of x = 30', 'x = 200'], ['solve x^2-5x+6', 'x = 2 or x = 3'], ['x=cos(x)', 'x ≈ 0.739085133'],
  ['solve 2x+3=7 for x', 'x = 2'], ['solve for x: 3x=12', 'x = 4'], ["what's x if 2x+1=9", 'x = 4'], ['roots of x^2-4', 'x = −2 or x = 2'],
]));
check('angles are in degrees too, when they are parts of π', () => { assert(rows(exact('sin(x)=1/2'))['In degrees'] === 'x = 30° + 360°n or x = 150° + 360°n' && !rows(exact('sin(x)=1/3'))['In degrees'] && !rows(exact('x^2=2'))['In degrees'], JSON.stringify(rows(exact('sin(x)=1/2')))); });
check('inequalities, one or more', () => table([
  ['2x+3<=7', 'x ≤ 2'], ['-2x>4', 'x < −2'], ['x^2-4>0', 'x < −2 or x > 2'], ['x^2<2', '−√2 < x < √2'], ['x^2+1<0', 'No solution'], ['x^2>=0', 'True for every x'], ['(x-1)^2>0', 'x ≠ 1'], ['(x-1)^2<=0', 'x = 1'], ['(x-1)/(x+2)<=0', '−2 < x ≤ 1'], ['1/x>2', '0 < x < 1/2'], ['|x-2|≥5', 'x ≤ −3 or x ≥ 7'], ['|x|>=x', 'True for every x'], ['1/|x|>2', '−1/2 < x < 0 or 0 < x < 1/2'], ['1<2x+3<=7', '−1 < x ≤ 2'], ['x^2<9 and x>0', '0 < x < 3'], ['sqrt(x-1)<2', '1 ≤ x < 5'], ['x^2=4, x>0', 'x = 2'],
]));
check('lines and conics, with everything about them', () => {
  table([['2x+3y=6', 'y = −(2/3)x + 2'], ['y=2x+3', 'Slope 2'], ['x^2+y^2=25', 'Circle: center (0, 0), radius 5'], ['x^2+y^2-4x+6y-12=0', 'Circle: center (2, −3), radius 5'], ['x^2/25+y^2/9=1', 'Ellipse: center (0, 0), 10 wide and 6 high'], ['x^2/9-y^2/16=1', 'Hyperbola: center (0, 0), opens left and right'], ['y=x^2-4x+3', 'Parabola: vertex (2, −1), opens up'], ['x=y^2', 'Parabola: vertex (0, 0), opens right'], ['xy=4', 'Hyperbola: center (0, 0), its axis at 45°'], ['x^2+y^2=0', 'Only the point (0, 0)'], ['x^2+y^2=-4', 'No real points'], ['x^2-y^2=0', 'y = ±x'], ['f(x)=x^2-1', 'Parabola: vertex (0, −1), opens up'], ['y=(x+1)/(x-2)', 'Hyperbola: center (2, 1), its axis at 45°'], ['y=2^x-8', 'Crosses the x-axis at x = 3']]);
  const r = rows(exact('y=(2x^2-3x+1)/(x^2-1)')), s = rows(exact('y=(x^2+1)/(x-1)')), o = rows(exact('y=(x^2-1)/(x-1)'));
  assert(r['Vertical asymptote'] === 'x = −1' && r['Horizontal asymptote'] === 'y = 2' && r.Hole === '(1, 1/2)' && s['Slant asymptote'] === 'y = x + 1' && o['The same as'] === 'y = x + 1' && o.Hole === '(1, 2)', JSON.stringify([r, s, o]));
  const h = rows(exact('9x^2-4y^2-18x+16y-43=0'));
  assert(h['Standard form'] === '(x − 1)²/4 − (y − 2)²/9 = 1' && h.Vertices === '(−1, 2) and (3, 2)' && h.Foci === '(1 ± √13, 2)' && h.Asymptotes === 'y = (3/2)x + 1/2 and y = −(3/2)x + 7/2' && h.Eccentricity === '√13/2', JSON.stringify(h));
  const p = rows(exact('y=x^2-4x+3'));
  assert(p['Vertex form'] === 'y = (x − 2)² − 1' && p.Focus === '(2, −3/4)' && p.Directrix === 'y = −5/4' && p['Crosses the x-axis'] === '(1, 0) and (3, 0)', JSON.stringify(p));
  const c = rows(exact('y=x^3-4x'));
  assert(c.Factored === 'y = x(x + 2)(x − 2)' && c['Local maximum'] === '(−2√3/3, 16√3/9)', JSON.stringify(c));
});
check('several at once, formulas, factoring and multiplying out', () => table([
  ['x+y=10, x-y=2', 'x = 6, y = 4'], ['2x+y=5; x-3y=6', 'x = 3, y = −1'], ['x+y=1,000, x-y=10', 'x = 505, y = 495'], ['x+y+z=6, x+y-z=0, x-y=1', 'x = 2, y = 1, z = 3'], ['x+y=5, x+y=6', 'No solution'], ['x+y=5, 2x+2y=10', 'More than one solution'], ['y=x^2, y=x+2', '(x, y) = (−1, 1) or (2, 4)'], ['x^2+y^2=25 and y=x+1', '(x, y) = (−4, −3) or (3, 4)'], ['xy=6, x^2+y^2=13', '(x, y) = (−3, −2) or (−2, −3) or (2, 3) or (3, 2)'], ['x^2+y^2=4, x+y=10', 'No real solution'],
  ['solve v=d/t for t', 't = d/v'], ['solve a=1/2 b h for b', 'b = 2a/h'], ['solve 3x+2y=6 for y', 'y = (6 − 3x)/2'], ['solve t=2pi sqrt(l/g) for l', 'l = gt²/(4π²)'], ['solve t=2pi sqrt(l/g) for g', 'g = 4π²l/t²'], ['solve a=p e^(rt) for t', 't = ln(a/p)/r'], ['solve a=p e^(rt) for p', 'p = a/e^(rt)'], ['solve d=vt+1/2 a t^2 for t', 't = (−v ± √(2ad + v²))/a'], ['solve 1/f=1/u+1/v for v', 'v = fu/(u − f)'], ['solve pv=nrt for t', 't = pv/(nr)'], ['solve e=mc^2 for m', 'm = e/c²'], ['solve a=pi r^2 for r', 'r = ±√(a/π)'], ['solve v=pi r^2 h for r', 'r = ±√(v/(πh))'], ['solve v=4/3 pi r^3 for r', 'r = ∛(3v/(4π))'], ['solve f=9/5 c+32 for c', 'c = (5f − 160)/9'],
  ['factor x^2-5x+6', '(x − 2)(x − 3)'], ['factor 2x^2-8', '2(x + 2)(x − 2)'], ['factor x^2-y^2', '(x + y)(x − y)'], ['factor x^2+1', 'x² + 1'], ['expand (x+1)^3', 'x³ + 3x² + 3x + 1'], ['expand (x+y)^2', 'x² + 2xy + y²'], ['simplify (x^2-1)/(x-1)', 'x + 1'], ['x^2-9', '(x + 3)(x − 3)'], ['(x+2)(x-5)', 'x² − 3x − 10'], ['factor 360', '2³ × 3² × 5'], ['factor 97', '97 is prime'],
]));

// ------------------------------------------------------------------ by other means
const poly = (c, x) => c.reduceRight((s, a) => s * x + a, 0), times = (a, b) => { const o = Array(a.length + b.length - 1).fill(0); a.forEach((x, i) => b.forEach((y, j) => { o[i + j] += x * y; })); return o; };
const writing = (c) => c.map((a, i) => (a ? `${a < 0 ? '-' : '+'}${Math.abs(a)}${i ? `x^${i}` : ''}` : '')).reverse().join('').replace(/^\+/, '') + '=0';
check('polynomials made from their roots have those, all of them; exactly, and in decimals', () => {
  for (let i = 0; i < 700; i++) {
    let c = [nz(-3, 3)]; const want = [];
    for (let k = int(1, 4); k > 0; k--) { if (rnd() < 0.7) { const q = int(1, 4), p = int(-9, 9); c = times(c, [-p, q]); want.push(p / q); } else { const b = int(-4, 4), d = int(-9, 5), disc = b * b - 4 * d; c = times(c, [d, b, 1]); if (disc >= 0) want.push((-b - Math.sqrt(disc)) / 2, (-b + Math.sqrt(disc)) / 2); } }
    const q = writing(c), real = [...new Set(want.map((x) => x.toFixed(7).replace(/^-(0\.0+)$/, '$1')))].map(Number).sort((a, b) => a - b);
    for (const a of [exact(q), decimal(q)]) {
      if (!a) { assert(/^[+-]?\d*x\^1=0$/.test(q) || c.length === 1, `${q}: nothing`); continue; }
      if (!real.length) { assert(/No real/.test(a.note), `${q}: ${a.text}`); continue; }
      const got = solved(a.text);
      assert(got.length === real.length && got.every((x, j) => near(x, real[j], 2e-5)), `${q}: ${a.text}; its roots are ${real}`);
    }
  }
});
check('polynomials at random: as many real roots as Sturm counts, and each fits', () => {
  // (Sturm's theorem: the signs along a chain of remainders say how many there are)
  const count = (c) => {
    const F = (n) => X.rat(n), top = (p) => { while (p.length && !p[p.length - 1].n) p.pop(); return p; }, chain = [top(c.map(F)), top(c.slice(1).map((a, i) => F(a * (i + 1))))];
    while (chain[chain.length - 1].length > 1) { let r = chain[chain.length - 2].slice(); const d = chain[chain.length - 1]; while (r.length >= d.length) { const k = X.rdiv(r[r.length - 1], d[d.length - 1]), s = r.length - d.length; r = r.map((a, i) => (i >= s ? X.rsub(a, X.rmul(k, d[i - s])) : a)); r.pop(); top(r); } if (!r.length) break; chain.push(r.map(X.rneg)); }
    const turns = (end) => { const s = chain.map((p) => Math.sign(Number(p[p.length - 1].n)) * (end < 0 && (p.length - 1) % 2 ? -1 : 1)); return s.slice(1).filter((x, i) => x !== s[i]).length; };
    return turns(-1) - turns(1);
  };
  for (let i = 0; i < 700; i++) {
    const n = int(2, 7), c = Array.from({ length: n + 1 }, () => int(-12, 12)); if (!c[n]) c[n] = 1;
    if (c.filter(Boolean).length < 2) continue;
    const q = writing(c), a = decimal(q), k = count(c);
    assert(a, q + ': nothing');
    if (!k) { assert(/No real/.test(a.note), `${q}: ${a.text}, none expected`); continue; }
    const got = solved(a.text);
    assert(got.length === k, `${q}: ${a.text}; there are ${k}`);
    const e = exact(q), said = solved(e.text);
    assert(said.length === k && said.every((x, j) => near(x, got[j], 2e-5)), `${q}: ${e.text}, and ${a.text}`);
    for (const x of said) assert(Math.abs(poly(c, x)) < 2e-3 * c.reduce((s, b, j) => s + Math.abs(b) * Math.max(1, Math.abs(x)) ** j, 0), `${q}: ${x} gives ${poly(c, x)}`);
  }
});
check('conics at random, turned ones too: points on them are the right way from the foci, or the focus and the directrix', () => {
  const pts = (t) => t.replace(/±/g, '±').match(/\((?:[^()]|\([^()]*\))*\)/g).flatMap((p) => { const [a, b] = p.slice(1, -1).split(/,\s*/); const all = (s) => (s.includes('±') ? [s.replace(/^±/, '−').replace('±', '−'), s.replace(/^±/, '').replace('±', '+')] : [s]); return all(a).flatMap((x) => all(b).map((y) => [worth(x), worth(y)])); });
  const line = (t) => { const [l, r] = t.split(' = '); if (l === 'x') return (x) => Math.abs(x - worth(r)); if (!r.includes('x')) return (_, y) => Math.abs(y - worth(r)); const [, m, k] = /^(.*?)x(?: ([+−] .*))?$/.exec(r), M = m === '' ? 1 : m === '−' ? -1 : worth(m), K = k ? worth(k.replace(' ', '')) : 0; return (x, y) => Math.abs(M * x - y + K) / Math.hypot(M, 1); };
  const kinds = {};
  for (let i = 0; i < 900; i++) {
    const [A, C2] = [int(-5, 5), int(-5, 5)], B = rnd() < 0.5 ? 0 : rnd() < 0.3 && A * C2 > 0 && Number.isInteger(2 * Math.sqrt(A * C2)) ? 2 * Math.sqrt(A * C2) : int(-6, 6), D = int(-8, 8), E = int(-8, 8), F = int(-20, 20);
    const side = (n, s) => (n ? `${n < 0 ? '-' : '+'}${Math.abs(n)}${s}` : ''), q = (side(A, 'x^2') + side(B, 'xy') + side(C2, 'y^2') + side(D, 'x') + side(E, 'y') + side(F, '')).replace(/^\+/, '') + '=0';
    const f = (x, y) => A * x * x + B * x * y + C2 * y * y + D * x + E * y + F;
    if (!A && !B && !C2) continue;
    if (!/x/.test(q) || !/y/.test(q)) continue;
    // Where lines across the plane meet it.
    const on = [];
    for (let k = -14; k <= 14 && on.length < 24; k++) for (const across of [true, false]) {
      const t = k * 0.7 + 0.13, [a, b, c] = across ? [C2, B * t + E, A * t * t + D * t + F] : [A, B * t + D, C2 * t * t + E * t + F], d = b * b - 4 * a * c;
      const r = Math.abs(a) < 1e-12 ? (b ? [-c / b] : []) : d > 0 ? [(-b - Math.sqrt(d)) / (2 * a), (-b + Math.sqrt(d)) / (2 * a)] : [];
      for (const u of r) if (Math.abs(u) < 60) on.push(across ? [t, u] : [u, t]);
    }
    for (const a of [exact(q), decimal(q)]) {
      assert(a, q + ': nothing');
      const kind = /^(\w+)/.exec(a.text)[1], r = rows(a); kinds[kind] = (kinds[kind] || 0) + 1;
      const from = (p, o) => Math.hypot(p[0] - o[0], p[1] - o[1]), strip = (s) => s.replace(/≈ /g, '');
      if (kind === 'Circle') { const [, c, rad] = /center (\(.*\)), radius (.*)$/.exec(a.text); for (const p of on) assert(near(from(p, pts(c)[0]), worth(rad), 1e-5), `${q}: ${a.text}, and ${p} is on it`); assert(on.length || worth(rad) < 0.7, q); }
      else if (kind === 'Ellipse' || kind === 'Hyperbola') {
        const foci = pts(strip(r.Foci)), v = pts(strip(r.Vertices)), two = from(v[0], v[1]);
        assert(foci.length === 2 && v.length === 2, `${q}: ${JSON.stringify(r)}`);
        for (const p of on) { const [s, t] = foci.map((o) => from(p, o)); assert(near(kind === 'Ellipse' ? s + t : Math.abs(s - t), two, 2e-4), `${q}: ${JSON.stringify(r)}; ${p} is ${s} and ${t} from the foci, ${two} between the vertices`); }
        for (const p of v) assert(Math.abs(f(...p)) < 1e-3 * (1 + p[0] ** 2 + p[1] ** 2) * 20, `${q}: vertex ${p}`);
        if (kind === 'Hyperbola') { const l = r.Asymptotes.replace(/≈/g, '=').replace(/^y = ±(.*)$/, 'y = $1 and y = −$1').split(' and ').map(line), far = 1e6; for (const g of l) { let best = Infinity; for (const s of [-1, 1]) for (const across of [true, false]) { const t = s * far, [a1, b1, c1] = across ? [C2, B * t + E, A * t * t + D * t + F] : [A, B * t + D, C2 * t * t + E * t + F], d = b1 * b1 - 4 * a1 * c1, z = Math.abs(a1) < 1e-12 ? [-c1 / b1] : d > 0 ? [(-b1 - Math.sqrt(d)) / (2 * a1), (-b1 + Math.sqrt(d)) / (2 * a1)] : []; for (const u of z) best = Math.min(best, across ? g(t, u) : g(u, t)); } assert(best < 2 + (a.text.includes('.') || JSON.stringify(r).includes('≈') ? 2 : 0), `${q}: asymptotes ${r.Asymptotes}: ${best} away`); } }
      } else if (kind === 'Parabola') { const o = pts(strip(r.Focus))[0], g = line(r.Directrix.replace('≈', '=')); for (const p of on) assert(near(from(p, o), g(...p), 1e-4), `${q}: ${JSON.stringify(r)}; ${p}: ${from(p, o)} and ${g(...p)}`); assert(on.length, q); }
      else if (kind === 'No') assert(!on.length, `${q}: no points, and ${on[0]} is`);
      else if (kind === 'Only') { const [o] = pts(a.text); assert(Math.abs(f(...o)) < 1e-3, `${q}: ${a.text}`); }
      else { const l = a.text.replace(/≈/g, '=').replace(/^y = ±(.*)$/, 'y = $1 and y = −$1').split(' and ').map(line); assert(on.length, q + ': ' + a.text); for (const p of on) assert(Math.min(...l.map((g) => g(...p))) < 1e-3, `${q}: ${a.text}, and ${p} is on it`); }
    }
  }
  assert(['Circle', 'Ellipse', 'Hyperbola', 'Parabola'].every((k) => kinds[k] > 8), JSON.stringify(kinds));
});
check('a formula for one of its letters, with numbers put in, is that letter', () => {
  const put = (s, at) => s.replace(/[a-z]+/gi, (w) => (w.length > 1 && /^(?:sqrt|sin|cos|tan|ln|log|arcsin|arccos|arctan|pi)$/.test(w) ? w : [...w].map((c) => (at[c] !== undefined ? `(${at[c]})` : c)).join('')));
  const value = (s, at) => { const a = decimal(put(s, at).replace(/log₂/g, 'log2').replace(/arc/g, 'a'), { force: true }); assert(a, `${s}: ${put(s, at)}`); return Number(a.copy); };
  for (const [f, l] of [['t=2pi sqrt(l/g)', 'lg'], ['a=p e^(rt)', 'prt'], ['d=vt+1/2 a t^2', 'vat'], ['v=pi r^2 h', 'rh'], ['v=4/3 pi r^3', 'r'], ['f=9/5 c+32', 'c'], ['a=(b+c)/2*h', 'bch'], ['1/f=1/u+1/v', 'uf'], ['y=ln(3x+b)', 'xb'], ['n=a*2^(t/h)', 'ath'], ['w=f d cos(a)', 'fd'], ['m=k*sqrt(x)+b', 'kb'], ['c=2a/(b sin(d))', 'ab'], ['f=g m n/r^2', 'mr'], ['a x^2+b x=c', 'xab']]) for (const want of l) for (let i = 0; i < 6; i++) {
    const [left, right] = f.split('='), a = exact(`solve ${f} for ${want}`);
    assert(a, `${f} for ${want}: nothing`);
    const at = {}; for (const c of new Set((left + right).replace(/sqrt|pi|cos|sin|ln/g, '').replace(/[^a-z]/g, '').split(''))) if (!(c === 'e' && f.includes('e^'))) at[c] = Math.round(100 * (1 + rnd() * 2)) / 100;
    if (/^d=/.test(f)) at.d = 9;   // (far enough to get there)
    const own = a.text.replace(new RegExp(`^${want} = `), ''), x = value(own.replace(/^±/, '').replace('±', '+'), at);
    const sides = [left, right].map((s) => value(s, Object.assign({}, at, { [want]: x.toFixed(9) })));
    assert(near(...sides, 1e-6), `${f} for ${want}: ${a.text}, with ${JSON.stringify(at)}: ${sides}`);
  }
});
check('roots, bars, powers, logarithms, fractions and angles at random: what a fine search finds, and nothing that doesn’t fit', () => {
  const sg = (n) => (n < 0 ? '-' : '+') + Math.abs(n), lin = () => { const a = nz(-4, 4), b = int(-6, 6); return [`(${a}x${sg(b)})`, (x) => a * x + b]; }, quad = () => { const a = nz(-2, 2), b = int(-4, 4), c = int(-6, 6); return [`(${a}x^2${sg(b)}x${sg(c)})`, (x) => a * x * x + b * x + c]; };
  const kinds = [
    () => { const [u, f] = rnd() < 0.7 ? lin() : quad(), [v, g] = lin(); return [`sqrt${u}=${v}`, (x) => Math.sqrt(f(x)) - g(x)]; },
    () => { const [u, f] = rnd() < 0.6 ? lin() : quad(), [v, g] = lin(); return [`|${u}|=${v}`, (x) => Math.abs(f(x)) - g(x)]; },
    () => { const [u, f] = lin(), [v, g] = lin(), k = int(1, 12); return [`|${u}|+|${v}|=${k}`, (x) => Math.abs(f(x)) + Math.abs(g(x)) - k]; },
    () => { const [u, f] = lin(), k = int(1, 5), m = int(1, 5); return [`||${u}|-${k}|=${m}`, (x) => Math.abs(Math.abs(f(x)) - k) - m]; },
    () => { const b = [2, 3, 5, 10][int(0, 3)], [u, f] = lin(), k = [1, 2, 8, 27, 0.5, 100][int(0, 5)]; return [`${b}^${u}=${k}`, (x) => b ** f(x) - k]; },
    () => { const b = int(2, 5), p = int(-5, 5), q = int(-6, 6); return [`${b}^(2x)${sg(p)}*${b}^x${sg(q)}=0`, (x) => b ** (2 * x) + p * b ** x + q]; },
    () => { const [u, f] = rnd() < 0.5 ? lin() : quad(), k = int(-2, 3); return [`ln${u}=${k}`, (x) => Math.log(f(x)) - k]; },
    () => { const [u, f] = lin(), [v, g] = lin(), [w, h] = lin(), k = nz(-3, 3); return [`${u}/${v}${sg(k)}/${w}=1`, (x) => f(x) / g(x) + k / h(x) - 1]; },
    () => { const n = int(0, 2), F = [Math.sin, Math.cos, Math.tan][n], a = int(1, 3), b = int(-2, 2), k = [0, 1, -1, 0.5, 0.3, 2][int(0, 5)]; return [`${['sin', 'cos', 'tan'][n]}(${a}x${sg(b)})=${k}, -4<x<5`, (x) => F(a * x + b) - k, -4, 5]; },
  ];
  for (let i = 0; i < 540; i++) {
    const [q, f, lo = -30, hi = 30] = kinds[i % kinds.length](), a = decimal(q), found = [];
    for (let k = 0, x0 = lo, y0 = NaN; k <= 20000; k++) { const x = lo + ((hi - lo) * (k + 0.37)) / 20001, y = f(x); if (y0 * y < 0) { let l = x0, h = x; for (let m = 0; m < 60; m++) { const c = (l + h) / 2; if (f(c) * y0 <= 0) h = c; else l = c; } if (Math.abs(f(l)) < 1e-5) found.push(l); } x0 = x; y0 = y; }
    assert(a, `${q}: nothing said`);
    if (/True for every/.test(a.text) || /[≤≥]/.test(a.text)) { const m = /^(?:(\S+) ≤ )?x(?: ([≤≥]) (\S+))?$/.exec(a.text), n = (s) => Number(s.replace('−', '-')); if (m) { const x = m[1] ? (n(m[1]) + n(m[3])) / 2 : n(m[3]) + (m[2] === '≤' ? -1 : 1); assert(Math.abs(f(x)) < 1e-6, `${q}: ${a.text}, and not at ${x}`); } continue; }
    const said = /^No /.test(a.text) || /No real/.test(a.note) ? [] : a.text.replace(/−/g, '-').split(/,\s+| or /).map((s) => Number(s.replace(/^x\s*[=≈]\s*/, '')));
    for (const x of said) assert(!Number.isNaN(x) && (Number.isNaN(f(x)) || Math.abs(f(x)) < Math.max(1e-3, 5 * (Math.abs(f(x + 1e-4) - f(x - 1e-4)) || 0))), `${q}: ${a.text}, and at ${x} it’s off by ${f(x)}`);
    for (const x of found) assert(said.some((y) => near(x, y, 2e-4)), `${q}: ${a.text}, and not ${x}`);
  }
});
check('systems at random fit; inequalities at random are true where they say and nowhere else', () => {
  for (let i = 0; i < 300; i++) {
    const [a, b, c, d] = [nz(-6, 6), nz(-6, 6), nz(-6, 6), nz(-6, 6)], x = int(-9, 9), y = int(-9, 9);
    if (a * d === b * c) continue;
    const t = (p, r) => `${p}x${r < 0 ? '-' : '+'}${Math.abs(r)}y=${p * x + r * y}`, s = exact(`${t(a, b)}, ${t(c, d)}`);
    assert(s && s.text === `x = ${x}, y = ${y}`.replace(/-/g, '−'), `${t(a, b)}, ${t(c, d)}: ${s && s.text}, not ${x}, ${y}`);
  }
  for (let i = 0; i < 400; i++) {
    const c = [int(-9, 9), int(-9, 9), int(-4, 4), rnd() < 0.4 ? int(-2, 2) : 0], op = ['<', '>', '<=', '>='][int(0, 3)], under = rnd() < 0.3 ? int(-5, 5) : null;
    if (!c[1] && !c[2] && !c[3]) continue;
    const q = `${under === null ? '' : '('}${writing(c).slice(0, -2)}${under === null ? '' : `)/(x${under < 0 ? '-' : '+'}${Math.abs(under)})`}${op}0`, a = decimal(q);
    assert(a, q + ': nothing');
    const says = (x) => a.text === 'No solution' ? false : /every/.test(a.text) ? true : a.text.split(/ or | and /).some((p) => { const m = /^(?:(\S+) ([<≤]) )?x(?: ([<≤>≥=≠]) (\S+))?$/.exec(p), n = (s) => Number(s.replace('−', '-')); if (!m) throw new Error(p); if (m[3] === '≠') return x !== n(m[4]); if (m[3] === '=') return x === n(m[4]); return (!m[1] || (m[2] === '<' ? n(m[1]) < x : n(m[1]) <= x)) && (!m[4] || (m[3] === '<' ? x < n(m[4]) : m[3] === '≤' ? x <= n(m[4]) : m[3] === '>' ? x > n(m[4]) : x >= n(m[4]))); });
    for (let k = -120; k <= 120; k++) { const x = k / 8 + 0.0173, v = poly(c, x) / (under === null ? 1 : x + under), is = op[0] === '<' ? v < 0 : v > 0; if (Math.abs(v) < 1e-3) continue; assert(says(x) === is, `${q}: ${a.text}, at ${x} it’s ${v}`); }
  }
});
check('every example in Settings → Launcher → Calculator has an answer, in both forms', () => {
  const src = fs.readFileSync(new URL('../../src/pages/settings/settings.js', import.meta.url), 'utf8'), l = [.../function calculatorExamples\(\) \{[\s\S]*?\];/.exec(src)[0].matchAll(/\[('[^\]]*)\]/g)].flatMap((m) => [...m[1].matchAll(/'([^']*)'/g)].slice(1).map((x) => x[1]));
  const bad = l.filter((q) => !exact(q) || !decimal(q));
  assert(l.length > 25 && !bad.length, l.length + ' of them; none for: ' + bad.join(' | '));
});
check('a function without a number in it is one too, and says it exactly as well', () => {
  for (const s of ['y=sin(x)', 'y=|x|', 'y=sqrt(x)', 'y=e^x', 'y=ln(x)', 'y = tan x', 'y=-x', 'y=x', 'f(x)=cos(x)']) { const a = decimal(s); assert(a && a.draw, s); }
  assert(decimal('y=sin(x)').more.some((m) => m.label === 'Exactly' && m.text === 'x = πn'), JSON.stringify(decimal('y=sin(x)').more));
  for (const s of ['x=y', 'y=mx', 'y=sin', 'y=why']) assert(!decimal(s), s);
});
check('a system with one answer says it’s the only one', () => {
  const one = decimal('y = 2x^2 + 5x - 3, 4x - 4 = -12'), two = decimal('y = 2x^2 + 5x - 3, 4x - y = -12'), lines = decimal('x+y=10, x-y=2');
  assert(one.text === 'x = −2, y = −5' && /the only place where they meet/.test(one.note), JSON.stringify([one.text, one.note]));
  assert(two.text === '(x, y) = (−3, 0) or (2.5, 22)' && /2 places where they meet/.test(two.note), two.text);
  assert(!/only place/.test(lines.note), 'two lines');
});
check('searches with a letter or a sign in them stay searches', () => {
  const l = 'e=mc^2|y=mx+b|a^2+b^2=c^2|pv=nrt|f=ma|a=b|x=1|n=5|p=0.05|k=8.99*10^9|c++ vs c#|c == null|a != b|x=y|i<3u|<3|html <a href="x">|if (a > b) return|for (i=0;i<n;i++)|2x4|2x4 lumber|4x4 trucks|1080x1920|3x3 rubiks cube|x-1|x-ray|x^2|factor x|factor 5 leiden|solve|solve for x|expand|simplify fractions|roots|zeros and ones|x (twitter)|f(x)|g=9.8|h2o = water|a>b|x>5|k-pop (2026)|d=rt|2+2=5|1=1|what is x|x = ?|n!=n*(n-1)!|sin city|tan lines|sin(x)|log in|a and b|p<0.05|f-150 vs ram 1500|ps5 (used)|model y (2026)|z=1.96|e^x|a^b|xyz|c#|a/b|x+y|https://a.com/?x=1&y=2|x=1&y=2|key=value|x**2|let x = 5|int x = 5;|x === y|(a)|f(5)|sqrt(|x^2=|=|y=x^|o(n^2)|O(n log n)|6\'2"|x=5, y=6|abc=123|9/11|24/7'.split('|');
  const bad = l.map((q) => [q, decimal(q)]).filter(([, a]) => a).map(([q, a]) => `${q} → ${a.text}`);
  assert(!bad.length, bad.join(', '));
});
check('anything typed is refused or answered in a moment, and never fails', () => {
  const said = console.error, errors = []; console.error = (...a) => errors.push(a.map(String).join(' '));
  try {
    const bits = ['x', 'y', '^2', '^3', '+', '-', '*', '/', '=', '(', ')', '2', '3', '10', 'sqrt(', 'sin(', 'ln(', '|', '<', '>', ',', 'pi', 'e', '.5', '^x', ' and ', 'log', '!', '%', '^-1', '°', '1.07', '2.3456789', 'y=', 'solve ', ' for ', 'n', '^4', 'abs(', '99999'];
    let slow = [0, ''];
    const time = (q) => { const t = performance.now(); C.answer(q, { exact: true }); C.answer(q); const ms = performance.now() - t; if (ms > slow[0]) slow = [ms, q]; };
    for (let i = 0; i < 6000; i++) time(Array.from({ length: int(2, 14) }, () => bits[int(0, bits.length - 1)]).join(''));
    for (const q of ['1.07^2.3456789', '1.07^x=2.3456789', 'x^2.3456789=1.07', 'sin(10^300 x)=0, 0<x<1', 'x^16+x+1=0', '(x+1)^16=2', '(x+y)^12=1', '((((x+1)^4+1)^4+1)^4)=5', 'x^99999=2', '9^9^9^9=x+1', 'x*2^(9^9)=1', '99999999999999999999x^2+123456789123456789x=1', '1/(1/(1/(1/(x+1)+1)+1)+1)=x', 'sin(x)+cos(3x)+sin(7x)=0', 'expand (x+y)^12', 'x'.repeat(190) + '=1', '(x+1)'.repeat(36) + '=0', 'factor 99999999999999999999999', 'factor 9999999967*3', 'sqrt(99999999999999999999)', '170!/169!', '(1+sqrt(2)+sqrt(3)+sqrt(5)+sqrt(7)+sqrt(11))^-1', '(2^4000)^40']) time(q);
    assert(!errors.length, errors.slice(0, 3).join('\n'));
    assert(slow[0] < 400, `${Math.round(slow[0])} ms for ${slow[1]}`);
    const t0 = performance.now();
    for (let i = 0; i < 300; i++) for (const q of ['weather tomorrow', 'how to tie a tie', 'youtube (2026)', `x^2-${i}x+6=0`]) C.answer(q);
    assert(performance.now() - t0 < 900, `slow: ${performance.now() - t0} ms`);
  } finally { console.error = said; }
});

console.log(`\nsolve: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
