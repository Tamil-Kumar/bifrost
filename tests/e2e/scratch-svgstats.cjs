// Scratch (not for main): each SVG's colors as Bifrost's core sees them — how often a dark gray, a light gray or
// white, a color, something between is used (each fill="", stroke="", stop-color…), the most used one, and
// whether core.isArt calls it art. node scratch-svgstats.cjs <files...>
const fs = require('node:fs');
const path = require('node:path');
const core = require('../../src/preload/recolor.js');
const SVG_ATTR = /\b(fill|stroke|stop-color|flood-color|color)(\s*=\s*)(['"])([^'"]*)\3/gi;
const SVG_PROP = /\b(fill|stroke|stop-color|flood-color)(\s*:\s*)([^;'"}<>]+)/gi;
for (const f of process.argv.slice(2)) {
  const body = fs.readFileSync(f, 'utf8');
  if (!/<svg\b/i.test(body.slice(0, 2000))) continue;
  const uses = [];
  body.replace(SVG_ATTR, (all, a, eq, q, v) => { uses.push(v.trim()); return all; });
  body.replace(SVG_PROP, (all, a, c, v) => { uses.push(v.trim()); return all; });
  const counts = new Map();
  const k = { dark: 0, light: 0, color: 0, muted: 0, other: 0 };
  const colors = [];
  for (const u of uses) {
    const c = core.parse(u);
    if (!c || c[3] === 0) { k.other++; continue; }
    colors.push(c);
    const key = core.format(c);
    counts.set(key, (counts.get(key) || 0) + 1);
    const h = core.hueOf(c);
    if (h.colorful > 0.5) k.color++;
    else if (h.C < 0.04 && h.L < 0.6) k.dark++;
    else if (h.C < 0.04) k.light++;
    else k.muted++;
  }
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([c, n]) => c + ':' + n).join(' ');
  const root = (/<svg\b[^>]*>/i.exec(body) || [''])[0].match(/\b(width|height|viewBox)="[^"]*"/g) || [];
  console.log(`[svg] ${path.basename(f)} ${body.length}B ${root.join(' ')} art=${core.isArt(colors)} uses=${colors.length} dark=${k.dark} light=${k.light} color=${k.color} muted=${k.muted} none/url=${k.other} top: ${top}`);
}
