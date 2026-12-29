// The graph under an equation's answer (shared/plot.js): what's drawn, measured against the equation it's of.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../../src/shared/calc.js'), P = require('../../src/shared/plot.js');

let pass = 0, fail = 0;
function check(name, fn) { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + (e.message || e)); } }
const assert = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
const W = 620, H = 196;
let slow = [0, ''];
const draw = (q, exact = true) => { const a = C.answer(q, { exact }); if (!a || !a.draw) return null; const t = performance.now(), g = P.plot(a.draw, a.at, { w: W, h: H, exact }); const ms = performance.now() - t; if (ms > slow[0]) slow = [ms, q]; if (g) g.a = a; return g; };
const X = (g, x) => g.from[0] + (x / W) * (g.to[0] - g.from[0]), Y = (g, y) => g.from[1] + ((H - y) / H) * (g.to[1] - g.from[1]);
const points = (c) => (c.d.match(/[ML]-?[\d.]+ -?[\d.]+/g) || []).map((p) => p.slice(1).split(' ').map(Number)).filter(([x, y]) => x >= 0 && x <= W && y >= 0 && y <= H);
let seed = 3;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), nz = (a, b) => { for (;;) { const n = int(a, b); if (n) return n; } }, sg = (n, s = '') => (n ? (n < 0 ? '-' : '+') + Math.abs(n) + s : '');
// How far (in the picture) a drawn point is from where F is nothing.
const off = (g, F, [px, py]) => { const x = X(g, px), y = Y(g, py), dx = (g.to[0] - g.from[0]) / W, dy = (g.to[1] - g.from[1]) / H, f = F(x, y), a = (F(x + dx, y) - F(x - dx, y)) / 2, b = (F(x, y + dy) - F(x, y - dy)) / 2; return Math.abs(f) / (Math.hypot(a, b) || 1); };
// The names on its points are in the picture and off each other, and every number in it is one.
const tidy = (g, q) => {
  const all = g.marks.filter((m) => m.tx !== undefined).map((m) => { const w = m.text.length * 6.3, x = m.side === 'start' ? m.tx : m.side === 'end' ? m.tx - w : m.tx - w / 2; return [x, m.ty - 11, x + w, m.ty + 3, m.text]; });
  for (const b of all) assert(b[0] >= -1 && b[2] <= W + 1 && b[1] >= -1 && b[3] <= H + 1, `${q}: ${b[4]} is outside`);
  all.forEach((a, i) => all.slice(i + 1).forEach((b) => assert(!(a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]), `${q}: ${a[4]} over ${b[4]}`)));
  assert(!/NaN|Infinity|undefined/.test(JSON.stringify([g.curves.map((c) => c.d), g.lines, g.gx, g.gy, g.marks, g.bands, g.axes])), q + ': not a number');
};
const marked = (g) => g.marks.map((m) => m.text).filter(Boolean);

check('what there’s a graph of, and what there isn’t', () => {
  for (const q of ['x^2-5x+6=0', 'x^2=2x+1', 'sin(x)=1/2', 'x^2-4>0', '|x-3|+|x+2|=7', '2^x=10', 'y=2x+3', 'x^2+y^2=25', 'x^2/9-y^2/16=1', 'y=x^3-4x', 'y=(x+1)/(x^2-4)', 'x+y=10, x-y=2', 'y=x^2, y=x+2', 'x^2-9', 'factor x^2-5x+6', 'y=sqrt(x+4)', 'x=y^2', 'a^2+b^2=25, a=b+1']) assert(draw(q), q + ': none');
  for (const q of ['2x+3=11', '2+2', '5 km to mi', 'factor 360', 'solve v=d/t for t', '1<2x+3<=7', 'x+y+z=6, x-y=1, z=2x', 'expand (x+y)^2', 'x=x+1']) assert(!draw(q), q + ': there is one');
});
check('polynomials at random: the curve is where they are, and every crossing, turn and solution in the picture is marked', () => {
  for (let i = 0; i < 250; i++) {
    const c = [int(-9, 9), int(-9, 9), int(-4, 4), int(-2, 2)]; if (!c[2] && !c[3]) c[2] = 1;
    const p = [sg(c[3], 'x^3'), sg(c[2], 'x^2'), sg(c[1], 'x'), sg(c[0])].join('').replace(/^\+/, ''), f = (x) => ((c[3] * x + c[2]) * x + c[1]) * x + c[0], q = (i % 2 ? 'y=' : '') + p + (i % 2 ? '' : '=0'), g = draw(q);
    if (!g) { assert(!c[1] && !c[0], q + ': none'); continue; }
    const pts = points(g.curves[0]);
    assert(pts.length > 40, `${q}: only ${pts.length} points of it`);
    for (const pt of pts) assert(off(g, (x, y) => y - f(x), pt) < 0.8, `${q}: ${pt} is ${off(g, (x, y) => y - f(x), pt)} away`);
    tidy(g, q);
    const zeros = (g.a.at && g.a.at.sols ? g.a.at.sols.map((s) => s.re.v) : []).filter((x) => x > g.from[0] && x < g.to[0]);
    if (!(i % 2)) { assert(zeros.length === g.a.at.sols.length, `${q}: ${zeros.length} of its solutions are in the picture`); for (const z of zeros) assert(g.marks.some((m) => Math.abs(X(g, m.x) - z) < 0.02 * (g.to[0] - g.from[0])), `${q}: ${z} isn’t marked`); }
  }
});
check('conics at random, turned ones too: every point drawn is on them, their vertices as well, and a circle is round', () => {
  let n = 0;
  for (let i = 0; i < 250; i++) {
    const [A, B, D, E, F] = [int(-4, 4), rnd() < 0.5 ? 0 : int(-4, 4), int(-6, 6), int(-6, 6), int(-20, 20)], c = int(-4, 4), q = [sg(A, 'x^2'), sg(B, 'xy'), sg(c, 'y^2'), sg(D, 'x'), sg(E, 'y'), sg(F)].join('').replace(/^\+/, '') + '=0', f = (x, y) => A * x * x + B * x * y + c * y * y + D * x + E * y + F;
    if (!/x/.test(q) || !/y/.test(q) || (!A && !B && !c)) continue;
    const g = draw(q);
    if (!g) { assert(!C.answer(q) || /No real|Only the point|^[yx] = /.test(C.answer(q).text), `${q}: none, of ${C.answer(q) && C.answer(q).text}`); continue; }
    n++; tidy(g, q);
    assert(Math.abs((g.to[0] - g.from[0]) / W - (g.to[1] - g.from[1]) / H) < 1e-9 || /^y=/.test(q) || !g.curves[0].trace === false, q + ': not one scale');
    for (const pt of points(g.curves[0])) assert(off(g, f, pt) < 1, `${q}: ${pt} is ${off(g, f, pt)} away`);
    for (const m of g.marks.filter((m) => m.kind === 'vertex')) assert(off(g, f, [m.x, m.y]) < 1, `${q}: vertex ${m.text}`);
  }
  assert(n > 150, n + ' of them');
});
check('systems at random: where the curves meet is marked, on both', () => {
  for (let i = 0; i < 120; i++) {
    const r = int(4, 30), a = nz(-3, 3), b = int(-4, 4), q = `x^2+y^2=${r}, y=${a}x${sg(b)}`, an = C.answer(q);
    if (!an || /No real/.test(an.text)) continue;
    const g = draw(q); tidy(g, q); const m = g.marks.filter((k) => k.kind === 'cross');
    assert(m.length === an.at.points.length, `${q}: ${m.length} marked of ${an.at.points.length}`);
    for (const k of m) assert(off(g, (x, y) => x * x + y * y - r, [k.x, k.y]) < 1 && off(g, (x, y) => a * x + b - y, [k.x, k.y]) < 1, `${q}: ${k.text}`);
  }
});
check('poles aren’t joined across, a root starts where it does, holes are open, and angles count in π', () => {
  const g = draw('y=1/(x-1)'), h = draw('y=(x+1)/(x^2-4)'), s = draw('y=sqrt(x+4)'), o = draw('y=(2x^2-3x+1)/(x^2-1)'), w = draw('sin(x)=1/2');
  assert(h.lines.length === 2 && h.curves[0].d.split('M').length === 4, 'the three parts of it: ' + (h.curves[0].d.split('M').length - 1));
  assert(g, 'a hyperbola'); assert(Math.abs(X(s, points(s.curves[0])[0][0]) + 4) < 0.02, 'from −4: ' + X(s, points(s.curves[0])[0][0]));
  assert(o.marks.some((m) => m.kind === 'open' && m.text === '(1, 0.5)') && !marked(o).includes('(1, 0)') && o.lines.length === 1, marked(o).join());
  assert(marked(w).includes('π/6') && marked(w).includes('5π/6') && w.gx.some((t) => t.label && /π/.test(t.label.text)), marked(w).join());
  const i = draw('x^2-4>0'); assert(i.bands.length === 2 && i.bands[0][0] === 0 && i.bands[1][1] === W && i.marks.every((m) => m.kind === 'open'), JSON.stringify(i.bands));
  assert(marked(draw('x^2=2')).join() === '−√2,√2' && marked(draw('x^2=2', false)).join() === '−1.414,1.414', marked(draw('x^2=2')).join());
});
check('names on the points stay in the picture and off each other; anything typed is drawn in a moment, or not at all', () => {
  const said = console.error, errors = []; console.error = (...a) => errors.push(a.map(String).join(' '));
  try {
    const bits = ['x', 'y', '^2', '^3', '+', '-', '*', '/', '=', '(', ')', '2', '3', '10', 'sqrt(', 'sin(', 'ln(', '|', '<', '>', ', ', 'pi', '.5', '^x', 'tan(', '1.07', 'y=', '99999', 'x^2'];
    let n = 0;
    for (let i = 0; i < 9000; i++) {
      const q = Array.from({ length: int(3, 13) }, () => bits[int(0, bits.length - 1)]).join(''), g = draw(q);
      if (!g) continue;
      n++;
      tidy(g, q);
    }
    assert(n > 12 && !errors.length, `${n} drawn; ${errors.slice(0, 2).join('\n')}`);
    assert(slow[0] < 250, `${Math.round(slow[0])} ms for ${slow[1]}`);
  } finally { console.error = said; }
});

check('one that hardly changes near 0 is shown as far out as it does', () => {
  for (const q of ['y=1000(1.05)^x', 'y=x^2+1000']) { const g = draw(q), t = g.curves[0].trace.filter((y) => y !== null); assert(Math.max(...t) > 1.5 * Math.min(...t), `${q}: ${Math.min(...t)} to ${Math.max(...t)}`); }
  assert(draw('y=x^2').to[0] < 5, 'any other as before');
});

check('never so close, or so far, that there’s nothing to see: each axis’s numbers differ, what’s found is in it, and so is each curve', () => {
  const line = () => `y=${nz(-6, 6)}x${sg(int(-9, 9))}`, up = () => [`x=${int(-9, 9)}`, `${nz(2, 5)}x${sg(int(-9, 9))}=${int(-15, 15)}`][int(0, 1)], par = () => `y=${nz(-3, 3)}x^2${sg(int(-6, 6), 'x')}${sg(int(-9, 9))}`, cub = () => `y=x^3${sg(int(-4, 4), 'x')}${sg(int(-5, 5))}`;
  const circle = () => `(x${sg(int(-5, 5))})^2+(y${sg(int(-5, 5))})^2=${int(1, 40)}`, side = () => `x=${nz(-2, 2)}y^2${sg(int(-4, 4))}`, hyp = () => `x^2/${int(1, 9)}-y^2/${int(1, 9)}=1`, kinds = [line, up, par, cub, circle, side, hyp, () => `xy=${nz(-9, 9)}`];
  const asked = ['y = 2x^2 + 5x - 3, 4x - 4 = -12', 'y=x^2, x=3', 'y=2x+1, x=4', 'y=x^3, x=2', 'y=x^2, x=1000', 'y=x^2+100, x-2=0', 'x=y^3, y=2', 'y=1/x, x=4', 'y=2^x, x=5', 'y=|x|, x=-3'];
  let n = 0;
  for (let i = 0; i < 700; i++) {
    const q = asked[i] || (() => { const a = kinds[int(0, 7)], b = kinds[int(0, 7)]; return `${a()}, ${b()}`; })(), g = draw(q);
    if (!g) { assert(i >= asked.length || /x=y\^3|2\^x|\|x\|/.test(q), q + ': no graph'); continue; }
    n++;
    for (const [t, axis] of [[g.gx, 'x'], [g.gy, 'y']]) { const l = t.map((k) => k.label && k.label.text).filter(Boolean); assert(new Set(l).size === l.length, `${q}: ${axis} says ${l.join(' ')}`); assert(t.length >= 2, `${q}: ${axis} has ${t.length} lines`); }
    assert(g.to[0] - g.from[0] >= 1, `${q}: x from ${g.from[0]} to ${g.to[0]}`);
    const at = (g.a.at && g.a.at.points) || [], got = g.marks.filter((m) => m.kind === 'cross').length;
    assert(got === Math.min(at.length, 60), `${q}: ${got} of ${at.length} points in it`);
    g.curves.forEach((c, k) => assert(points(c).length > 1, `${q}: curve ${k + 1} isn’t in it`));
  }
  assert(n > 500, n + ' drawn');
});

console.log(`\nplot: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
