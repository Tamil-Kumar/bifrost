// Bifrost browser UI — screenshots: a still of the page is put over it, you drag over the part you want, and mark it up
// before it's copied and saved: arrows, boxes, a pen, words, and blurring what isn't for others. The visible part in one
// key, or the whole page, however long.
import { S, on, visibleTabs, peekTab } from './state.js';
import { h } from './util.js';
import { icon } from './icons.js';
import { toast } from './prompts.js';
import { lap } from '/_/common/light.js';
import * as V from './views.js';

const wb = window.wb;
const NS = 'http://www.w3.org/2000/svg';
const COLORS = [['Red', '#ff3b4e'], ['Yellow', '#ffc21a'], ['Green', '#22c55e'], ['Blue', '#2f8cff'], ['White', '#ffffff']];
const TOOLS = [['arrow', 'Arrow', 'arrowDiag'], ['box', 'Box', 'square'], ['pen', 'Pen', 'edit'], ['text', 'Words', 'type'], ['blur', 'Blur', 'blur']];
let cur = null;      // while there's one on
let color = COLORS[0][1];

// ---------------------------------------------------------------- taking it
export async function start(tab, how = 'pick') {
  if (cur) { const again = cur.tab === tab && how === cur.how; end(); if (again) return; }
  if (!tab || !tab.wv) return;
  const c = cur = { tab, how, pane: null, marks: [], undone: [], sel: null, tool: '', k: 1 };
  try {
    // (a whole page takes a moment, and moves about while it's taken: the page as it was is shown meanwhile)
    if (how === 'whole') {
      const now = await V.guest(tab, 'shotTake', { bg: behind(tab) });
      if (cur !== c) return;
      c.pane = h('div.zap.shot.taking', { tabIndex: -1 }, h('div.shot-view', null, h('div.shot-sheet', null, now.png ? await fromPng(now.png) : fromBitmap(now))), h('div.zap-tip', { role: 'status' }, h('b', null, 'Taking the whole page…')));
      c.pane.querySelector('.shot-sheet').firstChild.classList.add('shot-pic');
      c.pane.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); } });
      document.getElementById('stage').append(c.pane);
      place(c);
      c.pane.focus({ preventScroll: true });
    }
    const got = await V.guest(tab, 'shotTake', { full: how === 'whole', bg: behind(tab) });
    if (cur !== c) return;
    c.short = !!got.short; c.part = !!got.part;
    c.pic = got.png ? await fromPng(got.png) : fromBitmap(got);
    c.W = c.pic.width || c.pic.naturalWidth; c.H = c.pic.height || c.pic.naturalHeight;
  } catch (e) {
    if (cur === c) end();
    toast({ text: 'Couldn’t take a screenshot: ' + String((e && e.message) || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), iconName: 'warn' });
    return;
  }
  if (cur !== c) return;
  if (c.pane) c.pane.remove();
  build(c);
}
// The color its window shows behind a page (where that's see-through, the theme's).
export function behind(tab) {
  const read = (el) => { const m = /rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)(?:[,/ ]+([\d.]+))?/.exec(getComputedStyle(el).backgroundColor); return m && !(Number(m[4]) < 1) ? [+m[1], +m[2], +m[3]] : null; };
  const own = read(tab.wv);
  if (own) return own;
  const el = h('i', { style: { background: 'var(--base)' } });
  document.body.append(el);
  const c = read(el);
  el.remove();
  return c;
}
// (the page as it is on the screen, straight from the compositor: no picture file in between)
function fromBitmap({ data, width, height }) {
  const cv = h('canvas', { width, height }), ctx = cv.getContext('2d', { alpha: false });
  const f = new VideoFrame(data, { format: 'BGRX', codedWidth: width, codedHeight: height, timestamp: 0 });
  ctx.drawImage(f, 0, 0);
  f.close();
  return cv;
}
async function fromPng(bytes) {
  const img = new Image();
  img.src = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
  try { await img.decode(); } finally { setTimeout(() => URL.revokeObjectURL(img.src), 60e3); }
  return img;
}

// ---------------------------------------------------------------- over the page
function build(c) {
  c.whole = c.how === 'whole';
  c.sheet = h('div.shot-sheet', null, c.pic, c.layer = h('div.shot-marks'), c.frame = h('div.shot-sel', { hidden: true }, ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((d) => h('i.' + d, { dataset: { d } })), c.size = h('span.shot-size')));
  c.pic.classList.add('shot-pic');
  c.view = h('div.shot-view', null, c.sheet);
  const key = (k) => h('kbd', null, k);
  c.tip = h('div.zap-tip.shot-tip', { role: 'status' }, h('b', null, 'Drag over what you want'),
    h('button.btn.small', { type: 'button', onclick: () => all(c) }, 'Visible area', key('Enter')),
    h('button.btn.small', { type: 'button', onclick: () => start(c.tab, 'whole') }, 'Whole page'),
    h('button.icon-btn', { type: 'button', title: 'Close (Esc)', 'aria-label': 'Close', onclick: end }, icon('close')));
  const tools = TOOLS.map(([k, label, ic], i) => h('button.shot-tool', { type: 'button', title: `${label} (${i + 1})`, 'aria-label': label, 'aria-pressed': 'false', dataset: { k }, onclick: () => pickTool(c, c.tool === k ? '' : k) }, icon(ic)));
  const colors = COLORS.map(([name, v]) => h('button.shot-color' + (v === color ? '.on' : ''), { type: 'button', title: name, 'aria-label': name, style: { '--c': v }, onclick: () => { color = v; for (const b of colors) b.classList.toggle('on', b.style.getPropertyValue('--c') === v); if (c.word) c.word.el.style.color = v; else if (!c.tool || c.tool === 'blur') pickTool(c, 'arrow'); } }));
  c.undo = h('button.shot-tool', { type: 'button', title: window.WBDefaults.keyText('Undo (Ctrl+Z)'), 'aria-label': 'Undo', disabled: true, onclick: () => undo(c) }, icon('undo'));
  c.done = h('button.btn.small.primary', { type: 'button', title: 'Copy it, and keep it in Pictures (Enter)', onclick: () => finish(c, { copy: true, save: true }) }, 'Copy and save');
  c.bar = h('div.shot-bar', { role: 'toolbar', 'aria-label': 'Mark it up', hidden: true }, h('div.shot-tools', null, tools), h('i.shot-sep'), h('div.shot-colors', null, colors), h('i.shot-sep'), c.undo,
    h('button.btn.small', { type: 'button', title: window.WBDefaults.keyText('Only copy it (Ctrl+C)'), onclick: () => finish(c, { copy: true }) }, 'Copy'), c.done,
    h('button.shot-tool', { type: 'button', title: 'Close (Esc)', 'aria-label': 'Close', onclick: end }, icon('close')));
  c.tools = tools;
  c.pane = h('div.zap.shot' + (c.whole ? '.whole' : ''), { tabIndex: -1, role: 'application', 'aria-label': 'Screenshot' }, c.view, c.tip, c.bar);
  document.getElementById('stage').append(c.pane);
  c.tip.hidden = c.whole;
  place(c);
  c.sheet.addEventListener('pointerdown', (e) => down(c, e));
  c.pane.addEventListener('contextmenu', (e) => { e.preventDefault(); if (c.word) return; if (c.tool) pickTool(c, ''); else end(); });
  c.pane.addEventListener('keydown', (e) => keys(c, e));
  // (a click beside the words being typed ends them, and does nothing else)
  c.pane.addEventListener('pointerdown', (e) => { if (c.word && !c.word.el.contains(e.target) && !e.target.closest('.shot-colors')) { const had = c.word.el.value.trim(); endWord(c); if (had && c.sheet.contains(e.target)) { e.preventDefault(); e.stopPropagation(); } } }, true);
  c.pane.focus({ preventScroll: true });
  const r = c.pane.getBoundingClientRect();
  if (c.whole) { choose(c, { x: 0, y: 0, w: c.W, h: c.H }); if (c.part) toast({ text: 'Only the visible part of this page could be taken', iconName: 'info', timeout: 5000 }); if (c.short) toast({ text: 'The page is longer than a picture can be: this is the first part of it', iconName: 'info', timeout: 5000 }); } else lap(c.tip, { x: r.left + r.width / 2, y: r.top }, { area: 'menus', duration: 700, inside: true });
}

// The still lies exactly over the page it's of; a whole page is as wide as fits, and scrolls. (k: a pixel of it, on the screen.)
function place(c = cur) {
  if (!c || !c.pane) return;
  const s = document.getElementById('stage').getBoundingClientRect(), r = c.tab.wv.getBoundingClientRect();
  Object.assign(c.pane.style, { left: r.left - s.left + 'px', top: r.top - s.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  if (!c.sheet) return;
  c.k = c.whole ? Math.min(1 / (window.devicePixelRatio || 1), (r.width - 72) / c.W) : Math.min(r.width / c.W, r.height / c.H + 0.01);
  Object.assign(c.sheet.style, { width: c.W * c.k + 'px', height: c.H * c.k + 'px' });
  c.sheet.style.setProperty('--k', c.k);
  for (const m of c.marks) drawMark(c, m);
  showSel(c);
}

// ---------------------------------------------------------------- the part of it
const clampTo = (v, a, b) => Math.max(a, Math.min(b, v));
function at(c, e) { const r = c.sheet.getBoundingClientRect(); return { x: clampTo((e.clientX - r.left) / c.k, 0, c.W), y: clampTo((e.clientY - r.top) / c.k, 0, c.H) }; }
const rect = (a, b) => { const x = Math.round(Math.min(a.x, b.x)), y = Math.round(Math.min(a.y, b.y)); return { x, y, w: Math.round(Math.max(a.x, b.x)) - x, h: Math.round(Math.max(a.y, b.y)) - y }; };
const all = (c) => choose(c, { x: 0, y: 0, w: c.W, h: c.H });

function showSel(c, going) {
  const s = c.sel;
  c.frame.hidden = !s;
  c.pane.classList.toggle('chosen', !!s);
  if (!s) return;
  Object.assign(c.frame.style, { left: s.x * c.k + 'px', top: s.y * c.k + 'px', width: s.w * c.k + 'px', height: s.h * c.k + 'px' });
  c.size.textContent = `${s.w} × ${s.h}`;
  c.size.classList.toggle('in', s.y * c.k < 26 && !c.whole);
  c.bar.hidden = !!going;
  if (going) return;
  // Under it, or over it, where there's room; or at the top of the window.
  const W = c.pane.clientWidth, H = c.pane.clientHeight, bw = c.bar.offsetWidth, bh = c.bar.offsetHeight;
  const x = clampTo((s.x + s.w) * c.k - bw, 8, Math.max(8, W - bw - 8)), under = (s.y + s.h) * c.k + 10, over = s.y * c.k - bh - 10;
  const top = c.whole ? -1 : under + bh <= H - 6 ? under : over >= 6 ? over : -1;
  Object.assign(c.bar.style, top < 0 ? { left: Math.max(8, (W - bw) / 2) + 'px', top: '16px' } : { left: x + 'px', top: top + 'px' });
}
function choose(c, s) {
  c.sel = s;
  c.tip.hidden = true;
  showSel(c);
  c.pane.focus({ preventScroll: true });
}

function drag(c, e, move, up) {
  const el = c.sheet;
  try { el.setPointerCapture(e.pointerId); } catch { /* a key's */ }
  const mv = (ev) => { if (cur === c) move(at(c, ev), ev); };
  const done = (ev) => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', done); el.removeEventListener('pointercancel', done); if (cur === c && up) up(at(c, ev), ev); };
  el.addEventListener('pointermove', mv); el.addEventListener('pointerup', done); el.addEventListener('pointercancel', done);
}
function down(c, e) {
  if (e.button !== 0 || (c.word && c.word.el.contains(e.target))) return;
  e.preventDefault();
  const p = at(c, e), d = e.target.dataset && e.target.dataset.d;
  if (d) return resize(c, e, d);
  if (c.tool && c.sel) return mark(c, e, p);
  const on = e.target.closest && e.target.closest('[data-mark]');
  if (on) return moveMark(c, e, p, c.marks.find((m) => m.el === on));
  pickMark(c, null);
  const s = c.sel;
  if (s && p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h && (s.w < c.W || s.h < c.H)) {
    const from = Object.assign({}, s);
    drag(c, e, (q) => { c.sel = Object.assign({}, from, { x: Math.round(clampTo(from.x + q.x - p.x, 0, c.W - from.w)), y: Math.round(clampTo(from.y + q.y - p.y, 0, c.H - from.h)) }); showSel(c); });
    return;
  }
  if (c.whole) return;
  // A new one. (What's marked stays where it is on the page.)
  const was = s;
  let made = false;
  drag(c, e, (q) => { const n = rect(p, q); if (!made && n.w * c.k < 5 && n.h * c.k < 5) return; made = true; c.sel = n; c.tip.hidden = true; showSel(c, true); },
    () => { if (made && c.sel.w * c.k >= 6 && c.sel.h * c.k >= 6) choose(c, c.sel); else { c.sel = was; c.tip.hidden = !!was; showSel(c); } });
}
function resize(c, e, d) {
  const s = Object.assign({}, c.sel), a = { x: s.x, y: s.y }, b = { x: s.x + s.w, y: s.y + s.h };
  drag(c, e, (q) => {
    const A = Object.assign({}, a), B = Object.assign({}, b);
    if (d.includes('w')) A.x = q.x; if (d.includes('e')) B.x = q.x; if (d.includes('n')) A.y = q.y; if (d.includes('s')) B.y = q.y;
    const n = rect(A, B);
    if (n.w * c.k >= 6 && n.h * c.k >= 6) { c.sel = n; showSel(c); }
  });
}

// ---------------------------------------------------------------- what's put on it
// A mark is kept in the picture's own pixels: { kind, color, w (its line), a, b | pts | text, size }. It's drawn twice, from the
// same shape: on the screen, and into the picture as it's made.
const line = (c) => Math.max(2, 4 / c.k);
function shape(m) {
  if (m.kind === 'box') { const r = rect(m.a, m.b), q = Math.min(m.w * 1.2, r.w / 2, r.h / 2); return `M${r.x + q} ${r.y}h${r.w - 2 * q}q${q} 0 ${q} ${q}v${r.h - 2 * q}q0 ${q} ${-q} ${q}h${2 * q - r.w}q${-q} 0 ${-q} ${-q}v${2 * q - r.h}q0 ${-q} ${q} ${-q}z`; }
  if (m.kind === 'pen') {
    const p = m.pts;
    if (p.length < 3) return `M${p[0].x} ${p[0].y}L${p[p.length - 1].x + 0.01} ${p[p.length - 1].y}`;
    let d = `M${p[0].x.toFixed(1)} ${p[0].y.toFixed(1)}`;
    for (let i = 1; i < p.length - 1; i++) d += `Q${p[i].x.toFixed(1)} ${p[i].y.toFixed(1)} ${((p[i].x + p[i + 1].x) / 2).toFixed(1)} ${((p[i].y + p[i + 1].y) / 2).toFixed(1)}`;
    return d + `L${p[p.length - 1].x.toFixed(1)} ${p[p.length - 1].y.toFixed(1)}`;
  }
  // An arrow: thin where it starts, its head at what it's about.
  const dx = m.b.x - m.a.x, dy = m.b.y - m.a.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
  const head = Math.min(m.w * 5.2, len * 0.6), half = head * 0.54, tail = m.w * 0.34, neck = Math.min(m.w * 0.92, half * 0.6), n = len - head * 0.86;
  const pt = (along, side) => `${(m.a.x + ux * along - uy * side).toFixed(1)} ${(m.a.y + uy * along + ux * side).toFixed(1)}`;
  return `M${pt(0, tail)}L${pt(n, neck)}L${pt(len - head, half)}L${pt(len, 0)}L${pt(len - head, -half)}L${pt(n, -neck)}L${pt(0, -tail)}z`;
}
const filled = (m) => m.kind === 'arrow';
const HALO = 'rgba(0, 0, 0, .34)';
const FONT = '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif';

// What's under a blurred part: a few big blots, made of its averages alone. (Not a filter over it: nothing of what was there
// could be worked out from the picture again.)
function blots(c, r) {
  const cell = Math.max(14 / c.k, Math.min(r.w, r.h) / 9), w = Math.max(1, Math.round(r.w / cell)), hgt = Math.max(1, Math.round(r.h / cell));
  let from = c.pic, sx = r.x, sy = r.y, sw = r.w, sh = r.h;
  // (halved again and again, so every pixel counts)
  while (sw > w * 2 || sh > hgt * 2) {
    const nw = Math.max(w, Math.ceil(sw / 2)), nh = Math.max(hgt, Math.ceil(sh / 2)), cv = new OffscreenCanvas(nw, nh), x = cv.getContext('2d', { alpha: false });
    x.imageSmoothingQuality = 'medium';
    x.drawImage(from, sx, sy, sw, sh, 0, 0, nw, nh);
    from = cv; sx = sy = 0; sw = nw; sh = nh;
  }
  const out = new OffscreenCanvas(w, hgt);
  out.getContext('2d', { alpha: false }).drawImage(from, sx, sy, sw, sh, 0, 0, w, hgt);
  return out;
}

function drawMark(c, m) {
  if (m.kind === 'blur') {
    const r = rect(m.a, m.b);
    if (!m.el) { m.el = h('canvas.shot-blur', { dataset: { mark: '' } }); c.layer.append(m.el); }
    Object.assign(m.el.style, { left: r.x * c.k + 'px', top: r.y * c.k + 'px', width: r.w * c.k + 'px', height: r.h * c.k + 'px' });
    if (r.w > 0 && r.h > 0) { m.blots = blots(c, r); const w = m.el.width = Math.max(1, Math.round(r.w * c.k)), hgt = m.el.height = Math.max(1, Math.round(r.h * c.k)), x = m.el.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(m.blots, 0, 0, w, hgt); }
    return;
  }
  if (!m.el) {
    m.el = document.createElementNS(NS, 'svg');
    m.el.dataset.mark = '';
    m.el.classList.add('shot-mark', m.kind);
    if (m.kind === 'text') m.parts = [document.createElementNS(NS, 'text')];
    else m.parts = [document.createElementNS(NS, 'path'), document.createElementNS(NS, 'path')];
    m.el.append(...m.parts);
    c.layer.append(m.el);
  }
  m.el.setAttribute('viewBox', `0 0 ${c.W} ${c.H}`);
  if (m.kind === 'text') {
    const [t] = m.parts;
    t.textContent = m.text;
    for (const [k, v] of Object.entries({ x: m.a.x, y: m.a.y, fill: m.color, stroke: HALO, 'stroke-width': m.size * 0.14, 'paint-order': 'stroke', 'stroke-linejoin': 'round', 'font-family': FONT, 'font-weight': 700, 'font-size': m.size, 'dominant-baseline': 'alphabetic' })) t.setAttribute(k, v);
    return;
  }
  const d = shape(m), [under, over] = m.parts, f = filled(m);
  for (const [p, stroke, w, fill] of [[under, HALO, f ? m.w * 0.5 : m.w * 1.5, 'none'], [over, f ? 'none' : m.color, m.w, f ? m.color : 'none']]) {
    p.setAttribute('d', d); p.setAttribute('fill', fill); p.setAttribute('stroke', stroke); p.setAttribute('stroke-width', w); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
  }
}
function paint(x, c, m) {
  if (m.kind === 'blur') { const r = rect(m.a, m.b); if (r.w > 0 && r.h > 0) { x.imageSmoothingQuality = 'high'; x.drawImage(blots(c, r), r.x, r.y, r.w, r.h); } return; }
  x.lineCap = x.lineJoin = 'round';
  if (m.kind === 'text') { x.font = `700 ${m.size}px ${FONT}`; x.textBaseline = 'alphabetic'; x.lineWidth = m.size * 0.14; x.strokeStyle = HALO; x.strokeText(m.text, m.a.x, m.a.y); x.fillStyle = m.color; x.fillText(m.text, m.a.x, m.a.y); return; }
  const p = new Path2D(shape(m)), f = filled(m);
  x.strokeStyle = HALO; x.lineWidth = f ? m.w * 0.5 : m.w * 1.5; x.stroke(p);
  if (f) { x.fillStyle = m.color; x.fill(p); } else { x.strokeStyle = m.color; x.lineWidth = m.w; x.stroke(p); }
}

function pickTool(c, k) {
  if (c.word) endWord(c);
  c.tool = k;
  for (const b of c.tools) { const is = b.dataset.k === k; b.classList.toggle('on', is); b.setAttribute('aria-pressed', String(is)); }
  c.pane.dataset.tool = k;
  if (k) pickMark(c, null);
  c.pane.focus({ preventScroll: true });
}
function add(c, m) { c.marks.push(m); c.undone = []; c.undo.disabled = false; }
function mark(c, e, p) {
  if (c.tool === 'text') { e.preventDefault(); return word(c, p); }
  const m = { kind: c.tool, color, w: line(c), a: p, b: p };
  if (m.kind === 'pen') m.pts = [p];
  let made = false;
  drag(c, e, (q, ev) => {
    if (!made && Math.hypot(q.x - p.x, q.y - p.y) * c.k < 4) return;
    if (!made) { made = true; add(c, m); }
    // (Shift: straight, or square)
    if (ev.shiftKey && m.kind === 'arrow') { const t = Math.round(Math.atan2(q.y - p.y, q.x - p.x) / (Math.PI / 4)) * (Math.PI / 4), l = Math.hypot(q.x - p.x, q.y - p.y); q = { x: p.x + Math.cos(t) * l, y: p.y + Math.sin(t) * l }; }
    else if (ev.shiftKey && (m.kind === 'box' || m.kind === 'blur')) { const l = Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)); q = { x: p.x + Math.sign(q.x - p.x || 1) * l, y: p.y + Math.sign(q.y - p.y || 1) * l }; }
    if (m.kind === 'pen') { const last = m.pts[m.pts.length - 1]; if (Math.hypot(q.x - last.x, q.y - last.y) * c.k < 2) return; m.pts.push(q); }
    m.b = q;
    drawMark(c, m);
  });
}
// Words: typed right where they go.
function word(c, p) {
  const size = Math.max(12, Math.round(21 / c.k));
  const el = h('input.shot-word', { type: 'text', spellcheck: 'false', 'aria-label': 'Words', style: { left: p.x * c.k + 'px', top: p.y * c.k + 'px', color, fontSize: size * c.k + 'px', fontFamily: FONT } });
  const fit = () => { el.style.width = '0'; el.style.width = Math.max(size * c.k * 2, el.scrollWidth + 6) + 'px'; };
  el.addEventListener('input', fit);
  c.layer.append(el);
  c.word = { el, p, size };
  fit();
  setTimeout(() => el.focus({ preventScroll: true }), 0);
}
function endWord(c, keep = true) {
  const w = c.word;
  if (!w) return;
  c.word = null;
  const text = w.el.value.trim(), col = w.el.style.color;
  // (its line, where the letters stood in the box)
  const box = w.el.getBoundingClientRect(), sheet = c.sheet.getBoundingClientRect();
  w.el.remove();
  if (keep && text) { const m = { kind: 'text', text, color: col, size: w.size, a: { x: (box.left - sheet.left) / c.k + 2 / c.k, y: (box.top - sheet.top + box.height / 2) / c.k + w.size * 0.36 } }; add(c, m); drawMark(c, m); }
  c.pane.focus({ preventScroll: true });
}
function pickMark(c, m) { if (c.picked && c.picked.el) c.picked.el.classList.remove('picked'); c.picked = m; if (m) m.el.classList.add('picked'); }
function moveMark(c, e, p, m) {
  if (!m) return;
  pickMark(c, m);
  const from = JSON.parse(JSON.stringify({ a: m.a, b: m.b, pts: m.pts }));
  const by = (q, d) => (q ? { x: q.x + d.x, y: q.y + d.y } : q);
  drag(c, e, (q) => { const d = { x: q.x - p.x, y: q.y - p.y }; m.a = by(from.a, d); m.b = by(from.b, d); if (from.pts) m.pts = from.pts.map((t) => by(t, d)); drawMark(c, m); });
}
function undo(c) { const m = c.marks.pop(); if (!m) return; if (c.picked === m) c.picked = null; m.el.remove(); m.el = null; c.undone.push(m); c.undo.disabled = !c.marks.length; }
function redo(c) { const m = c.undone.pop(); if (!m) return; c.marks.push(m); drawMark(c, m); c.undo.disabled = false; }

function keys(c, e) {
  if (c.word && e.target === c.word.el) {
    e.stopPropagation();
    if (e.isComposing) return;
    if (e.key === 'Enter') { e.preventDefault(); endWord(c); } else if (e.key === 'Escape') { e.preventDefault(); endWord(c, false); }
    return;
  }
  const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  const button = e.target.closest && e.target.closest('button');
  const did = () => { e.preventDefault(); e.stopPropagation(); };
  if (e.altKey) return;
  if (ctrl && k === 'z') { did(); if (e.shiftKey) redo(c); else undo(c); return; }
  if (ctrl && k === 'y') { did(); redo(c); return; }
  if (ctrl && k === 'c' && c.sel) { did(); finish(c, { copy: true }); return; }
  if (ctrl && k === 's' && c.sel && !e.shiftKey) { did(); finish(c, { save: true }); return; }
  if (ctrl && k === 'a') { did(); all(c); return; }
  if (ctrl) return;
  if (k === 'escape') { did(); if (c.tool) pickTool(c, ''); else end(); return; }
  if (k === 'enter' && !button) { did(); if (!c.sel) all(c); else finish(c, { copy: true, save: true }); return; }
  if (/^[1-5]$/.test(k) && c.sel) { did(); const t = TOOLS[Number(k) - 1][0]; pickTool(c, c.tool === t ? '' : t); return; }
  if ((k === 'delete' || k === 'backspace') && c.picked) { did(); const m = c.picked; pickMark(c, null); c.marks = c.marks.filter((x) => x !== m); m.el.remove(); m.el = null; c.undone = [m]; c.undo.disabled = !c.marks.length; return; }
  const arrow = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
  if (arrow && c.sel && !c.whole && !button) {
    // (a pixel at a time; with Shift, its far corner)
    did();
    const s = c.sel, [x, y] = arrow;
    c.sel = e.shiftKey ? { x: s.x, y: s.y, w: clampTo(s.w + x, 8, c.W - s.x), h: clampTo(s.h + y, 8, c.H - s.y) } : Object.assign({}, s, { x: clampTo(s.x + x, 0, c.W - s.w), y: clampTo(s.y + y, 0, c.H - s.h) });
    showSel(c);
  }
}

// ---------------------------------------------------------------- done
async function finish(c, { copy = false, save = false }) {
  if (c.word) endWord(c);
  const s = c.sel;
  if (!s || c.busy) return;
  c.busy = true;
  try {
    const cv = new OffscreenCanvas(s.w, s.h), x = cv.getContext('2d', { alpha: false });
    x.translate(-s.x, -s.y);
    x.drawImage(c.pic, 0, 0);
    for (const m of c.marks) paint(x, c, m);
    const png = await (await cv.convertToBlob({ type: 'image/png' })).arrayBuffer();
    const tab = c.tab;
    end();
    const r = await V.guest(tab, 'shotKeep', { png, copy, save });
    kept(r, copy);
  } catch (e) { c.busy = false; toast({ text: 'Couldn’t make the picture: ' + String((e && e.message) || e), iconName: 'warn' }); }
}
// Says what became of it, with the way to its file.
export function kept(r, copy = true) {
  const text = r.failed ? 'Screenshot copied, but it couldn’t be saved in Pictures' : !copy ? 'Screenshot saved' : r.copied ? (r.file ? 'Screenshot copied and saved' : 'Screenshot copied') : r.file ? 'Screenshot saved (it couldn’t be copied)' : 'The screenshot couldn’t be copied';
  toast({ text, iconName: 'camera', timeout: 6000, actions: r.file ? [{ label: 'Open', action: () => wb.invoke('screenshot:open', r.file, false) }, { label: 'Show', action: () => wb.invoke('screenshot:open', r.file, true) }] : [] });
}

function end() {
  const c = cur;
  if (!c) return;
  cur = null;
  if (c.pane) c.pane.remove();
  if (c.tab.wv && c.tab.wcId != null) V.focusView(c.tab);
}

{
  // (it's of the page it was started on, as it was then: it stays while that page goes on, and goes with its tab)
  on('layout', () => { if (!cur) return; if (!cur.tab.wv || !(visibleTabs().includes(cur.tab) || cur.tab === peekTab()) || S.htmlFullscreenTab) end(); else place(); });
  window.addEventListener('resize', () => place());
}
