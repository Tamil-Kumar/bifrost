/* Bifrost — the graph under an equation's answer in the launcher: what's been solved (solve.js: its curves, and the points it
   found on them), as lines ready to be drawn in a picture w by h. Where to look is chosen so that what matters is in it: where
   curves cross, turn and have their centers. Everything's worked out here; the launcher only draws (ui/js/graph.js). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./calc'), require('./solve').inside, require('./exact'));
  else root.WBPlot = factory(root.WBCalc, root.WBSolve.inside, root.WBExact);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, S, X) {
  'use strict';

  const TAU = 2 * Math.PI, WAVES = new Set(['sin', 'cos', 'tan', 'sec', 'csc', 'cot']);
  const ok = Number.isFinite, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r1 = (v) => Math.round(v * 10) / 10;
  const hasVar = (n) => C.some(n, (m) => m.k === 'var');
  const bare = (n) => { while (n.k === 'paren') n = n.a; return n; };
  const same = (a, b) => JSON.stringify(a, (k, v) => (typeof v === 'bigint' ? String(v) : v)) === JSON.stringify(b, (k, v) => (typeof v === 'bigint' ? String(v) : v));

  // A number on the graph: "−2.236", or as it is ("√5") when that's asked for and short.
  function say(v, x, exact) {
    if (Math.abs(v) < 1e-9) v = 0;
    if (exact && x) { const s = X.text(x); if (s.length <= 7) return s; }
    return C.minus(C.numText(v, 4, false));
  }

  // Ax² + Bxy + Cy² + Dx + Ey + F = 0, turned to its own axes: { kind, center, vertices, foci, lines (what it comes near to), reach: how far
  // out to look }.
  function conic(A, B, Cc, D, E, F) {
    const t = 0.5 * Math.atan2(B, A - Cc), c = Math.cos(t), s = Math.sin(t), at = (u, v) => [u * c - v * s, u * s + v * c];
    const a = A * c * c + B * c * s + Cc * s * s, b = A * s * s - B * c * s + Cc * c * c, d = D * c + E * s, e = -D * s + E * c, tiny = 1e-9 * (Math.abs(A) + Math.abs(B) + Math.abs(Cc));
    if (Math.abs(a) < tiny || Math.abs(b) < tiny) {
      const up = Math.abs(b) < tiny, [q, l, o] = up ? [a, d, e] : [b, e, d], put = (u, v) => (up ? at(u, v) : at(v, u));
      const u = -l / (2 * q);
      if (Math.abs(o) < tiny) return { kind: 'lines' };
      const v = -(F - (l * l) / (4 * q)) / o, p = -o / (4 * q);
      return { kind: 'parabola', vertices: [put(u, v)], foci: [put(u, v + p)], size: Math.abs(p), ends: [put(u - 4 * Math.abs(p), v + 4 * p), put(u + 4 * Math.abs(p), v + 4 * p)] };
    }
    const u = -d / (2 * a), v = -e / (2 * b), K = a * u * u + b * v * v - F, ru = K / a, rv = K / b, center = at(u, v), scale = Math.abs(a * u * u) + Math.abs(b * v * v) + Math.abs(F) || 1;
    if (Math.abs(K) < 1e-9 * scale) return { kind: a * b > 0 ? 'point' : 'lines', center };
    if (ru < 0 && rv < 0) return { kind: 'none' };
    if (ru > 0 && rv > 0) {
      const wide = ru >= rv, R = Math.sqrt(Math.max(ru, rv)), f = Math.sqrt(Math.abs(ru - rv)), on = (k) => (wide ? at(u + k, v) : at(u, v + k));
      const x = Math.sqrt(ru * c * c + rv * s * s), y = Math.sqrt(ru * s * s + rv * c * c);
      return { kind: f < 1e-9 * R ? 'circle' : 'ellipse', center, vertices: f < 1e-9 * R ? [] : [on(-R), on(R)], foci: f < 1e-9 * R ? [] : [on(-f), on(f)], box: [center[0] - x, center[1] - y, center[0] + x, center[1] + y] };
    }
    const across = ru > 0, R = Math.sqrt(across ? ru : rv), f = Math.sqrt(Math.abs(ru) + Math.abs(rv)), on = (k) => (across ? at(u + k, v) : at(u, v + k)), m = Math.sqrt(Math.abs(a / b));
    return { kind: 'hyperbola', center, vertices: [on(-R), on(R)], foci: [on(-f), on(f)], size: Math.max(R * 2.1, f * 1.45), lines: [m, -m].map((k) => { const p = at(u + 1, v + k), dx = p[0] - center[0], dy = p[1] - center[1]; return { at: center, dx, dy }; }) };
  }

  // What's to be drawn of an equation's side, or of an equation in x and y: { f } (its height for each x) or { F } (nothing on it).
  function curveOf(q, [x, y]) {
    const alone = (n) => { n = bare(n); return n.k === 'var' && n.name === y; }, free = (n) => !C.some(n, (m) => m.k === 'var' && m.name === y);
    const f = alone(q.l) && free(q.r) ? q.r : alone(q.r) && free(q.l) ? q.l : null;
    if (f) return { f: (v) => S.valueAt(f, x, v), tree: f };
    let p = null;
    try { p = S.fractionOf(S.difference(q), [x, y]); } catch { p = null; }
    const flat = p && [...p.n].map(([k, c]) => [...k.split(',').map(Number), X.num(c)]);
    if (!flat || flat.length > 60) { const d = S.difference(q), A = (u, v) => Object.assign({}, C.DECIMALS, { variable: (n) => (n === x ? u : v), pow: S.realPow }); return { F: (u, v) => { try { return C.run(d, A(u, v)); } catch { return NaN; } } }; }
    const deg = Math.max(...flat.map(([i, j]) => i + j)), of = (i, j) => (flat.find((t) => t[0] === i && t[1] === j) || [0, 0, 0])[2];
    // (a line: its height at each x, unless it's straight up)
    if (deg === 1 && of(0, 1)) { const m = -of(1, 0) / of(0, 1), k = -of(0, 0) / of(0, 1); return { f: (v) => m * v + k, line: true }; }
    const F = (u, v) => { let t = 0; for (const [i, j, c] of flat) t += c * u ** i * v ** j; return t; };
    return { F, conic: deg === 2 ? conic(of(2, 0), of(1, 1), of(0, 2), of(1, 0), of(0, 1), of(0, 0)) : null, line: deg === 1, up: deg === 1 ? -of(0, 0) / of(1, 0) : null };
  }

  // What's in the picture: { curves, marks: [{ x, y, kind, text }], lines, bands, names, view } → where to look, and then lines.
  function gather(draw, at, exact) {
    const { list = [], vars, name, expr } = draw, marks = [], curves = [], bands = [], lines = [];
    const put = (x, y, kind, text = '') => { if (ok(x) && ok(y) && marks.length < 60) { const had = marks.find((m) => Math.abs(m.x - x) < 1e-7 * (1 + Math.abs(x)) && Math.abs(m.y - y) < 1e-7 * (1 + Math.abs(y))); if (!had) marks.push({ x, y, kind, text }); else if (!had.text) had.text = text; } };
    const pair = (a, b) => `(${say(a.v, a.x, exact)}, ${say(b.v, b.x, exact)})`, n = (v) => ({ v, x: null });
    if (vars && vars.length === 2) {
      for (const q of list) curves.push(curveOf(q, vars));
      for (const p of (at && at.points) || []) put(p[0].v, p[1].v, 'cross', pair(p[0], p[1]));
      const one = list.length === 1;
      for (const c of curves) {
        if (c.conic) {
          const k = c.conic;
          if (k.center && k.kind !== 'lines') put(k.center[0], k.center[1], 'center', one ? pair(n(k.center[0]), n(k.center[1])) : '');
          if (one) { for (const v of k.vertices || []) put(v[0], v[1], 'vertex', pair(n(v[0]), n(v[1]))); for (const v of k.foci || []) put(v[0], v[1], 'focus'); }
          for (const l of k.lines || []) if (one) lines.push(l);
        } else if (one && c.f) special(c, vars[0], put, pair, lines);
      }
      // (with a line straight up: the others where they turn too, for their shape)
      const seen = curves.some((c) => c.line && c.F) ? curves.filter((c) => c.tree).flatMap((c) => turns(c, vars[0]).at.map((t) => [t.re.v, t.y])) : [];
      return { curves, marks, lines, bands, names: vars, seen, single: one };
    }
    const f = (tree) => ({ f: (v) => S.valueAt(tree, name, v), tree });
    if (expr) { const c = f(expr); curves.push(c); special(c, name, put, pair, lines); return { curves, marks, lines, bands, names: [name, 'y'], single: true }; }
    // Both sides, each once; nothing (= 0) is the axis itself, and "0 < x < 2π" is where to look.
    const about = [], simple = (q) => [q.l, q.r].some((s) => bare(s).k === 'var') && [q.l, q.r].some((s) => !hasVar(s));
    const eq = list.some((q) => q.op === '=');
    for (const q of list) {
      if (simple(q) && (eq || list.some((o) => !simple(o)))) { about.push(S.valueAt([q.l, q.r].find((s) => !hasVar(s)), name, 0)); continue; }
      for (const s of [q.l, q.r]) if (!curves.some((c) => same(c.tree, s))) curves.push(f(s));
    }
    const real = curves.filter((c) => hasVar(c.tree));
    const shown = curves.filter((c) => hasVar(c.tree) || Math.abs(c.f(0)) > 1e-12 || !real.length), first = shown[0];
    for (const s of (at && at.sols) || []) if (!s.im) { if (!s.per) put(s.re.v, first.f(s.re.v), 'cross', say(s.re.v, s.re.x, exact)); }
    // (where its sides turn is worth seeing too, but isn't what was asked: no point there)
    const seen = shown.flatMap((c) => turns(c, name).at.map((t) => [t.re.v, t.y]));
    const wave = ((at && at.sols) || []).filter((s) => s.per);
    for (const p of (at && at.parts) || []) { for (const e of [p.a, p.b]) if (e) put(e.re.v, first.f(e.re.v), (e === p.a ? p.ina : p.inb) ? 'cross' : 'open', say(e.re.v, e.re.x, exact)); bands.push([p.a ? p.a.re.v : -Infinity, p.b ? p.b.re.v : Infinity]); }
    return { curves: shown, marks, lines, bands, names: [name, 'y'], about: about.filter(ok), wave, seen, single: false };
  }

  const roots = (p) => { try { const got = S.solveRow(p); return got && !got.every ? got.sols.filter((s) => !s.im) : []; } catch { return []; } };
  // Where f goes from up to down or back, when it's one polynomial over another: f′ = (n′d − nd′)/d², and where that's nothing.
  function turns(c, x) {
    let rat = null;
    const out = [];
    try { rat = S.fractionOf(c.tree, [x]); } catch { return { rat, at: out }; }
    const n = S.row(rat.n), d = S.row(rat.d), dd = (p) => p.slice(1).map((a, i) => X.scale(a, X.rat(i + 1)));
    const mul = (p, q) => { const o = Array(Math.max(0, p.length + q.length - 1)).fill(X.ZERO); p.forEach((a, i) => q.forEach((b, j) => { o[i + j] = X.add(o[i + j], X.mul(a, b)); })); return o; };
    try {
      const l = mul(dd(n), d), r = mul(n, dd(d)), k = Array.from({ length: Math.max(l.length, r.length) }, (_, i) => X.sub(l[i] || X.ZERO, r[i] || X.ZERO));
      for (const s of roots(k).slice(0, 8)) { const h = 1e-4 * (1 + Math.abs(s.re.v)), y = c.f(s.re.v); if (ok(y) && (c.f(s.re.v - h) - y) * (c.f(s.re.v + h) - y) > 0) out.push({ re: s.re, y }); }
    } catch { /* too much for whole numbers */ }
    return { rat, at: out };
  }

  // Where y = f(x) crosses the axes and turns; what it comes near to, straight up.
  function special(c, x, put, pair, lines) {
    const v = (a) => a.re, zero = { v: 0, x: X.ZERO };
    let z = null, rat = null;
    try { z = S.zerosOf(c.tree, x); } catch { z = null; }
    for (const s of (z || []).slice(0, 12)) if (Math.abs(c.f(s.re.v + 1e-7 * (1 + Math.abs(s.re.v)))) < 1e-2) put(s.re.v, 0, 'zero', pair(v(s), zero));
    const y0 = c.f(0), turn = turns(c, x);
    rat = turn.rat;
    for (const { re, y } of turn.at) put(re.v, y, 'turn', pair(re, { v: y, x: null }));
    if (rat) {
      const n = S.row(rat.n), d = S.row(rat.d), at = (p, t) => p.reduceRight((s, a) => s * t + X.num(a), 0);
      if (d.length > 1) for (const s of roots(d).slice(0, 6)) { const e = 1e-6 * (1 + Math.abs(s.re.v)); if (Math.abs(at(n, s.re.v)) > 1e-9 || Math.abs(c.f(s.re.v + e)) > 1e4) lines.push({ at: [s.re.v, 0], dx: 0, dy: 1, pole: true }); else { const y = c.f(s.re.v + e); put(s.re.v, y, 'open', pair(s.re, { v: Number(y.toPrecision(5)), x: null })); } }
    }
    if (ok(y0)) put(0, y0, 'zero', pair(zero, { v: y0, x: null }));
  }

  // Where to look: [x from, x to, y from, y to].
  function look(g, w, h) {
    const { curves, marks } = g, high = curves.filter((c) => c.f), ups = curves.filter((c) => c.F && c.line).map((c) => c.up);
    // (a line straight up isn't a shape of its own: it's seen across the others as they're seen without it)
    const round = !high.length || curves.some((c) => c.F && !c.line);
    const also = (g.seen || []).slice(0, 8), xs = marks.map((m) => m.x).concat(also.map((p) => p[0])), ys = marks.map((m) => m.y).concat(also.map((p) => p[1]));
    if (round) {
      // (one scale both ways: a circle is round)
      const crossing = marks.filter((m) => m.kind === 'cross');
      let box = crossing.length ? [Math.min(...crossing.map((m) => m.x)), Math.min(...crossing.map((m) => m.y)), Math.max(...crossing.map((m) => m.x)), Math.max(...crossing.map((m) => m.y))] : null;
      const add = (b) => { box = box ? [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])] : b.slice(); };
      for (const c of curves) {
        const k = c.conic;
        if (!k) continue;
        if (k.box) add(k.box);
        else if (k.kind === 'hyperbola') add([k.center[0] - k.size, k.center[1] - k.size, k.center[0] + k.size, k.center[1] + k.size]);
        else if (k.kind === 'parabola') for (const p of [k.vertices[0], ...k.foci, ...k.ends]) add([p[0], p[1], p[0], p[1]]);
        else if (k.center) add([k.center[0] - 4, k.center[1] - 4, k.center[0] + 4, k.center[1] + 4]);
      }
      if (!box) box = [-6, -6, 6, 6];
      // (curves that never meet are both in it: each one's nearest to the rest)
      if (!crossing.length) {
        const mx = (box[0] + box[2]) / 2, my = (box[1] + box[3]) / 2, r = Math.max(box[2] - box[0], box[3] - box[1], 1) * 4;
        for (const x of ups) add([x, my, x, my]);
        for (const c of high) { let near = null; for (let i = 0; i <= 400; i++) { const x = mx - r + (r * i) / 200, y = c.f(x), d = Math.hypot(x - mx, y - my); if (ok(y) && (!near || d < near[2])) near = [x, y, d]; } if (near) add([near[0], near[1], near[0], near[1]]); }
      }
      // (one point says nothing of how far to look)
      if (box[2] - box[0] + box[3] - box[1] < 1e-9) { const far = Math.max(4, 0.6 * Math.max((Math.abs(box[0]) * h) / w, Math.abs(box[1]))); add([box[0] - far, box[1] - far, box[0] + far, box[1] + far]); }
      const cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2, half = Math.max((box[3] - box[1]) / 2, ((box[2] - box[0]) / 2) * (h / w), 1e-6) * 1.22 || 1;
      return [cx - (half * w) / h, cx + (half * w) / h, cy - half, cy + half];
    }
    const poles = g.lines.filter((l) => l.pole).map((l) => l.at[0]), key = xs.concat(poles, ups), about = g.about || [];
    const waves = curves.some((c) => c.tree && C.some(c.tree, (n) => n.k === 'fn' && WAVES.has(n.name)));
    let x0, x1;
    if (about.length > 1) { x0 = Math.min(...about); x1 = Math.max(...about); const p = (x1 - x0) * 0.06; x0 -= p; x1 += p; }
    else if (waves && (g.wave || []).length) { const l = Math.max(...g.wave.map((s) => s.per.v)), far = clamp(l * 1.6, 0.5, 100); x0 = -far; x1 = far; }
    else if (waves && !key.some((x) => Math.abs(x) > TAU)) { x0 = -TAU * 1.05; x1 = TAU * 1.05; }
    else {
      const l = key.concat(about); x0 = l.length ? Math.min(...l) : -5; x1 = l.length ? Math.max(...l) : 5;
      const span = x1 - x0, wide = Math.max(span, 0.35 * Math.max(Math.abs(x0), Math.abs(x1)), span && !ups.length ? 0 : 2), more = wide * (!span ? 1.6 : ups.length ? 0.9 : 0.45);
      x0 -= more; x1 += more;
      // (the y axis, when it's near)
      const room = (x1 - x0) * 1.1;
      if (x0 > 0 && x0 < room) x0 = -(x1 - x0) * 0.12; else if (x1 < 0 && -x1 < room) x1 = (x1 - x0) * 0.12;
    }
    // (y = 1000(1.05)^x, y = x² + 1000: as far out as it takes to see it change)
    const flat = () => { const l = Array.from({ length: 41 }, (_, i) => high[0].f(x0 + ((x1 - x0) * i) / 40)).filter(ok), lo = Math.min(...l), hi = Math.max(...l); return l.length > 20 && hi > lo && hi - lo < 0.3 * Math.max(Math.abs(lo), Math.abs(hi)); };
    if (!about.length && !waves && key.every((x) => x === 0)) for (let k = 0; k < 4 && flat(); k++) { x0 *= 4; x1 *= 4; }
    const all = [];
    for (const c of high) for (let i = 0; i <= 160; i++) { const y = c.f(x0 + ((x1 - x0) * i) / 160); if (ok(y)) all.push(y); }
    all.sort((a, b) => a - b);
    const q = (t) => (all.length ? all[Math.round((all.length - 1) * t)] : 0), base = ys.filter(ok).concat(0);
    let y0 = Math.min(...base), y1 = Math.max(...base);
    // (what's found above and below the axis is most of it; what's only on one side goes on from there)
    const s = y1 - y0 > (q(0.98) - q(0.02)) * 1e-3 ? y1 - y0 : 0, most = poles.length ? 0.13 : s ? 0.02 : 0.08, reach = poles.length || !s ? Infinity : y0 < 0 && y1 > 0 ? s * 0.6 : s * 1.8;
    y0 = Math.min(y0, Math.max(q(most), y0 - reach)); y1 = Math.max(y1, Math.min(q(1 - most), y1 + reach));
    if (!(y1 - y0 > 1e-9)) { y0 -= 1; y1 += 1; }
    const p = (y1 - y0) * 0.14;
    return [x0, x1, y0 - p, y1 + p];
  }

  // The lines themselves, in the picture: each { d: an SVG path, trace: its heights along the way (null where there's none) }.
  function follow(c, [x0, x1, y0, y1], w, h) {
    const px = (x) => ((x - x0) / (x1 - x0)) * w, py = (y) => h - ((y - y0) / (y1 - y0)) * h, tall = y1 - y0;
    if (c.f) {
      const N = Math.round(w), ys = Array.from({ length: N + 1 }, (_, i) => c.f(x0 + ((x1 - x0) * i) / N));
      let d = '', pen = false;
      const go = (x, y) => { d += `${pen ? 'L' : 'M'}${r1(px(x))} ${r1(clamp(py(y), -3 * h, 4 * h))}`; pen = true; };
      for (let i = 0; i <= N; i++) {
        const x = x0 + ((x1 - x0) * i) / N, y = ys[i], b = ys[i - 1], bx = x - (x1 - x0) / N;
        if (!ok(y) || !ok(b)) {
          // (to the very edge of where there's any of it: √x from 0)
          if (i && ok(y) !== ok(b)) { let l = ok(y) ? x : bx, n = ok(y) ? bx : x; for (let k = 0; k < 40; k++) { const m = (l + n) / 2; if (ok(c.f(m))) l = m; else n = m; } const e = c.f(l); if (ok(y)) { pen = false; go(l, e); } else if (pen) go(l, e); }
          if (ok(y)) go(x, y); else pen = false;
          continue;
        }
        // (across a pole there's no line from one end of the world to the other)
        if ((y - b) * 1 !== 0 && Math.abs(y - b) > tall * 0.8 && (y - (y0 + y1) / 2) * (b - (y0 + y1) / 2) < 0) { const m = c.f((x + bx) / 2); if (!ok(m) || Math.abs(m) > 1.5 * Math.max(Math.abs(y), Math.abs(b)) || !((m - b) * (y - m) >= 0)) pen = false; }
        go(x, y);
      }
      return { d, trace: ys.map((y) => (ok(y) ? Number(y.toPrecision(6)) : null)) };
    }
    // Where F is nothing: from square to square of a net over the picture.
    const nx = Math.round(w / 4), ny = Math.round(h / 4), X0 = (i) => x0 + ((x1 - x0) * i) / nx, Y0 = (j) => y0 + (tall * j) / ny, V = [];
    for (let j = 0; j <= ny; j++) { const r = new Float64Array(nx + 1); for (let i = 0; i <= nx; i++) r[i] = c.F(X0(i) + 1e-9, Y0(j) + 1e-9); V.push(r); }
    const next = new Map(), add = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) { const k = p.join(); if (!next.has(k)) next.set(k, []); next.get(k).push(q); } };
    const cut = (xa, ya, va, xb, yb, vb) => {
      let l = [xa, ya], n = [xb, yb], fl = va;
      for (let k = 0; k < 12; k++) { const m = [(l[0] + n[0]) / 2, (l[1] + n[1]) / 2], f = c.F(m[0], m[1]); if (fl * f <= 0) n = m; else { l = m; fl = f; } }
      void vb;
      return [r1(px((l[0] + n[0]) / 2)), r1(py((l[1] + n[1]) / 2))];
    };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = V[j][i], b = V[j][i + 1], cc = V[j + 1][i + 1], e = V[j + 1][i];
      if (![a, b, cc, e].every(ok)) continue;
      const p = [];
      if (a * b < 0) p.push(cut(X0(i), Y0(j), a, X0(i + 1), Y0(j), b));
      if (b * cc < 0) p.push(cut(X0(i + 1), Y0(j), b, X0(i + 1), Y0(j + 1), cc));
      if (e * cc < 0) p.push(cut(X0(i), Y0(j + 1), e, X0(i + 1), Y0(j + 1), cc));
      if (a * e < 0) p.push(cut(X0(i), Y0(j), a, X0(i), Y0(j + 1), e));
      if (p.length === 2) add(p[0], p[1]); else if (p.length === 4) { const m = c.F((X0(i) + X0(i + 1)) / 2, (Y0(j) + Y0(j + 1)) / 2); if (m * a > 0) { add(p[0], p[1]); add(p[2], p[3]); } else { add(p[0], p[3]); add(p[1], p[2]); } }
    }
    // (one after another, from an end if it has one)
    let d = '';
    const take = (k) => { const l = next.get(k); if (!l || !l.length) return null; const q = l.pop(), back = next.get(q.join()), i = back.findIndex((p) => p.join() === k); if (i >= 0) back.splice(i, 1); return q; };
    for (const ends of [true, false]) for (const k of next.keys()) {
      if (ends && next.get(k).length !== 1) continue;
      let at = k, q = take(at);
      if (!q) continue;
      d += 'M' + k.replace(',', ' ');
      while (q) { d += `L${q[0]} ${q[1]}`; at = q.join(); q = take(at); }
    }
    return { d };
  }

  // Round numbers along an axis, so far apart at least; for angles, parts of π.
  function ticks(a, b, size, least, turns) {
    const raw = ((b - a) * least) / size;
    if (turns) {
      const step = [1 / 12, 1 / 6, 1 / 4, 1 / 2, 1, 2, 4, 8].map((k) => k * Math.PI).find((k) => k >= raw);
      if (step) return Array.from({ length: Math.floor(b / step) - Math.ceil(a / step) + 1 }, (_, i) => Math.ceil(a / step) + i).map((k) => { const x = X.scale(X.PI, X.rat(BigInt(Math.round((k * step * 12) / Math.PI)), 12n)); return { v: k * step, text: k ? X.text(x) : '0' }; });
    }
    const p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map((k) => k * p).find((k) => k >= raw * 0.999);
    const out = [];
    for (let k = Math.ceil(a / step - 1e-9); k <= b / step + 1e-9 && out.length < 60; k++) out.push({ v: k * step, text: C.minus(C.numText(k * step, 6, false)) });
    return out;
  }

  // → { w, h, curves: [{ d, trace }], lines, grid, axes, marks: [{ x, y, kind, text, tx, ty, side }], bands, from, to, names } in the picture's own places.
  function plot(draw, at, { w = 600, h = 190, exact = false } = {}) {
    w = clamp(Math.round(w), 160, 1600); h = clamp(Math.round(h), 100, 900);
    const g = gather(draw, at, exact);
    if (!g.curves.length || g.curves.length > 6) return null;
    const view = look(g, w, h), [x0, x1, y0, y1] = view;
    if (!view.every(ok) || !(x1 > x0) || !(y1 > y0)) return null;
    const px = (x) => ((x - x0) / (x1 - x0)) * w, py = (y) => h - ((y - y0) / (y1 - y0)) * h, inside = (x, y, m = 0) => x >= -m && x <= w + m && y >= -m && y <= h + m;
    const turns = g.curves.some((c) => c.tree && C.some(c.tree, (n) => n.k === 'fn' && WAVES.has(n.name)));
    // Solutions that go on for ever: each one that's in the picture.
    for (const s of g.wave || []) for (let k = Math.ceil((x0 - s.re.v) / s.per.v); k <= (x1 - s.re.v) / s.per.v && g.marks.length < 40; k++) {
      const x = s.re.x && s.per.x ? X.add(s.re.x, X.scale(s.per.x, X.rat(BigInt(k)))) : null, v = s.re.v + k * s.per.v;
      g.marks.push({ x: v, y: g.curves[0].f(v), kind: 'cross', text: say(v, x, exact) });
    }
    const curves = g.curves.map((c) => follow(c, view, w, h));
    if (curves.every((c) => !c.d)) return null;
    const ax = clamp(py(0), 0, h), ay = clamp(px(0), 0, w);
    const lines = g.lines.map((l) => {
      const p = [px(l.at[0]), py(l.at[1])], dx = (l.dx * w) / (x1 - x0), dy = (-l.dy * h) / (y1 - y0), k = (w + h) * 2 / (Math.hypot(dx, dy) || 1);
      return [p[0] - dx * k, p[1] - dy * k, p[0] + dx * k, p[1] + dy * k].map(r1);
    });
    // Each point says where it is, where there's room for it.
    const taken = [], fits = (b) => b[0] >= 2 && b[2] <= w - 2 && b[1] >= 1 && b[3] <= h - 1 && !taken.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
    const marks = g.marks.map((m) => Object.assign({}, m, { x: r1(px(m.x)), y: r1(py(m.y)) })).filter((m) => ok(m.x) && ok(m.y) && inside(m.x, m.y, 1));
    for (const m of marks) taken.push([m.x - 4, m.y - 4, m.x + 4, m.y + 4]);
    taken.push([ay + 5, 0, ay + 17, 15], [w - 16, ax - 17, w - 3, ax - 2]);   // (the axes' names: graph.js)
    // (out of the way of the curves, if it can be)
    const along = curves.map((c) => (c.d.match(/[ML]-?[\d.]+ -?[\d.]+/g) || []).map((p) => p.slice(1).split(' ').map(Number))).flat(), over = (b) => { let n = 0; for (const [x, y] of along) if (x > b[0] && x < b[2] && y > b[1] && y < b[3]) n++; return n; };
    const order = { cross: 0, open: 0, vertex: 1, turn: 1, center: 2, zero: 3, focus: 4 };
    for (const m of [...marks].sort((a, b) => order[a.kind] - order[b.kind])) {
      if (!m.text) continue;
      const tw = m.text.length * 6.3 + 4, th = 14;
      let best = null;
      for (const [sx, sy] of [[1, -1], [-1, -1], [1, 1], [-1, 1], [0, -1], [0, 1]]) {
        const x = sx ? m.x + sx * 7 - (sx < 0 ? tw : 0) : m.x - tw / 2, y = m.y + (sy < 0 ? -th - 5 : 6), b = [x, y, x + tw, y + th];
        if (!fits(b)) continue;
        const n = over(b);
        if (best && best.n <= n) continue;
        best = { n, b, tx: r1(sx > 0 ? x : sx < 0 ? x + tw : m.x), ty: r1(y + 11), side: sx > 0 ? 'start' : sx < 0 ? 'end' : 'middle' };
        if (!n) break;
      }
      if (best) { taken.push(best.b); Object.assign(m, { tx: best.tx, ty: best.ty, side: best.side }); }
    }
    const free = (x, y, tw) => !taken.some((o) => x - tw / 2 < o[2] && x + tw / 2 > o[0] && y - 11 < o[3] && y + 3 > o[1]);
    const label = (t, x, y, side) => ({ text: t, x: r1(x), y: r1(y), side });
    const gx = ticks(x0, x1, w, 62, turns).map((t) => { const x = px(t.v), y = ax + 14 > h - 3 ? ax - 5 : ax + 14, tw = t.text.length * 6.2; return { at: r1(x), label: t.v !== 0 && x > tw / 2 + 2 && x < w - tw / 2 - 12 && free(x, y, tw) ? label(t.text, x, y, 'middle') : null }; });
    const gy = ticks(y0, y1, h, 34, false).map((t) => { const y = py(t.v), left = ay > 40, x = left ? ay - 5 : ay + 5, tw = t.text.length * 6.2; return { at: r1(y), label: Math.abs(t.v) > 1e-12 && y > 12 && y < h - 6 && free(left ? x - tw / 2 : x + tw / 2, y + 4, tw) ? label(t.text, x, y + 4, left ? 'end' : 'start') : null }; });
    const bands = g.bands.map(([a, b]) => [r1(clamp(px(Math.max(a, x0)), 0, w)), r1(clamp(px(Math.min(b, x1)), 0, w))]).filter(([a, b]) => b >= a);
    return { w, h, curves, lines, gx, gy, axes: [r1(ax), r1(ay)], shows: [y0 <= 0 && y1 >= 0, x0 <= 0 && x1 >= 0], marks, bands, from: [x0, y0], to: [x1, y1], names: g.names };
  }

  return { plot, conic };
});
