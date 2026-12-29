// Bifrost browser UI — the graph under an equation's answer in the launcher (results.js): main works out its lines (shared/plot.js),
// this draws them, and says what the curve's at where you point.
import { animate } from './util.js';

const wb = window.wb, NS = 'http://www.w3.org/2000/svg';
const s = (tag, at, ...kids) => { const e = document.createElementNS(NS, tag); for (const k in at) if (at[k] !== null && at[k] !== undefined) e.setAttribute(k, at[k]); e.append(...kids.filter((k) => k !== null && k !== undefined)); return e; };
const HEIGHT = 196;

let seq = 0;
// el: where it goes; raw: what was typed; still: whether that's still what's there.
export async function draw(el, raw, still) {
  const w = Math.max(200, Math.round(el.clientWidth || 640));
  if (el.dataset.of === `${raw}|${w}`) return;
  const my = ++seq, g = await wb.invoke('search:graph', { raw, w, h: HEIGHT }).catch(() => null);
  if (my !== seq || !still()) return;
  const first = !el.firstChild;
  el.dataset.of = `${raw}|${w}`;
  el.hidden = !g;
  if (!g) { el.replaceChildren(); return; }
  el.replaceChildren(picture(g));
  // (it's drawn once, as it comes; while you go on typing it only changes)
  if (first) for (const p of el.querySelectorAll('.g-curve')) { const n = p.getTotalLength(); if (n > 0 && n < 20000) animate(p, [{ strokeDasharray: `${n}`, strokeDashoffset: n }, { strokeDasharray: `${n}`, strokeDashoffset: 0 }], { duration: 420, easing: 'cubic-bezier(.3,0,.2,1)' }, 'launcher'); }
}

const places = (span) => Math.max(0, Math.min(6, 2 - Math.floor(Math.log10(span || 1))));
const num = (v, digits) => String(Number(v.toFixed(digits))).replace('-', '−');

function picture(g) {
  const { w, h, from, to } = g, text = (l, cls) => s('text', { class: cls, x: l.x, y: l.y, 'text-anchor': l.side }, l.text);
  const grid = s('g', { class: 'g-grid' }, ...g.gx.map((t) => s('line', { x1: t.at, x2: t.at, y1: 0, y2: h })), ...g.gy.map((t) => s('line', { y1: t.at, y2: t.at, x1: 0, x2: w })));
  const axes = s('g', { class: 'g-axes' }, g.shows[0] ? s('line', { x1: 0, x2: w, y1: g.axes[0], y2: g.axes[0] }) : null, g.shows[1] ? s('line', { x1: g.axes[1], x2: g.axes[1], y1: 0, y2: h }) : null);
  const bands = g.bands.map(([a, b]) => s('g', { class: 'g-band' }, s('rect', { x: a, y: 0, width: Math.max(1, b - a), height: h }), s('line', { x1: a, x2: b, y1: g.axes[0], y2: g.axes[0] })));
  const curves = g.curves.map((c, i) => s('path', { class: 'g-curve', 'data-n': i % 4, d: c.d }));
  const marks = g.marks.map((m) => s('g', { class: 'g-mark', 'data-kind': m.kind }, s('circle', { cx: m.x, cy: m.y, r: m.kind === 'focus' || m.kind === 'center' ? 2.6 : 3.8 }), m.tx === undefined ? null : s('text', { x: m.tx, y: m.ty, 'text-anchor': m.side }, m.text)));
  // (each by its axis, where that's in the picture)
  const names = [!g.shows[0] ? null : s('text', { class: 'g-name', x: w - 6, y: Math.max(12, Math.min(h - 6, g.axes[0] - 6)), 'text-anchor': 'end' }, g.names[0]), !g.shows[1] ? null : s('text', { class: 'g-name', x: Math.max(6, Math.min(w - 14, g.axes[1] + 7)), y: 12 }, g.names[1])];
  const at = s('g', { class: 'g-at' }, s('line', { y1: 0, y2: h }), ...g.curves.map((c, i) => s('circle', { r: 4, 'data-n': i % 4 })), s('text', { y: 13 }));
  at.style.display = 'none';
  const said = `Graph: ${g.marks.map((m) => m.text).filter(Boolean).join(', ') || g.names.join(' and ')}`;
  const svg = s('svg', { viewBox: `0 0 ${w} ${h}`, height: h, role: 'img', 'aria-label': said }, grid, ...bands, axes,
    s('g', { class: 'g-near' }, ...g.lines.map(([x1, y1, x2, y2]) => s('line', { x1, y1, x2, y2 }))), ...curves,
    s('g', { class: 'g-ticks' }, ...g.gx.concat(g.gy).filter((t) => t.label).map((t) => text(t.label))), ...marks, ...names, at);
  // Pointing at it: how high each curve is there.
  if (g.curves.some((c) => c.trace)) {
    const line = at.firstChild, dots = [...at.querySelectorAll('circle')], label = at.lastChild;
    svg.addEventListener('pointermove', (e) => {
      // (at the round number that's said, not next to it)
      const r = svg.getBoundingClientRect(), wide = to[0] - from[0], v = Math.max(from[0], Math.min(to[0], Number((from[0] + ((e.clientX - r.left) / r.width) * wide).toFixed(places(wide))))), x = ((v - from[0]) / wide) * w, said = [];
      at.style.display = '';
      line.setAttribute('x1', x); line.setAttribute('x2', x);
      g.curves.forEach((c, i) => {
        const k = c.trace ? (x / w) * (c.trace.length - 1) : 0, i0 = Math.floor(k), a = c.trace ? c.trace[i0] : null, b = c.trace ? c.trace[Math.min(i0 + 1, c.trace.length - 1)] : null;
        const y = a === null || b === null ? (k - i0 < 0.5 ? a : b) : a + (b - a) * (k - i0), on = y !== null && y >= from[1] && y <= to[1];
        dots[i].style.display = on ? '' : 'none';
        if (on) { dots[i].setAttribute('cx', x); dots[i].setAttribute('cy', h - ((y - from[1]) / (to[1] - from[1])) * h); }
        if (y !== null) said.push(num(y, places(to[1] - from[1]) + 1));
      });
      label.textContent = `${g.names[0]} = ${num(v, places(wide))}` + (said.length ? `,  ${g.names[1]} = ${said.join(' and ')}` : '');
      const right = x > w - 180;
      label.setAttribute('x', right ? x - 7 : x + 7); label.setAttribute('text-anchor', right ? 'end' : 'start');
    });
    svg.addEventListener('pointerleave', () => { at.style.display = 'none'; });
  }
  return svg;
}
