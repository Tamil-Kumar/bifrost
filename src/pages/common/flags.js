// Country flags, drawn simply (Windows has no flag emoji): for the VPN's locations. flag('JP') is an <svg> (3:2),
// or null for a country not here (a tile with its code is shown instead). Flags are public domain; these are
// simplified to read at 16-40 px: stripes, crosses and the main emblem's shape, no fine detail.
const NS = 'http://www.w3.org/2000/svg';

const R = (x, y, width, height, fill) => ['rect', { x, y, width, height, fill }];
const C = (cx, cy, r, fill, extra = {}) => ['circle', { cx, cy, r, fill, ...extra }];
const P = (d, fill, extra = {}) => ['path', { d, fill, ...extra }];
const G = (transform, children) => ['g', { transform }, children];
// Equal stripes across, or down.
const H = (...c) => c.map((f, i) => R(0, (20 / c.length) * i, 30, 20 / c.length + 0.05, f));
const V = (...c) => c.map((f, i) => R((30 / c.length) * i, 0, 30 / c.length + 0.05, 20, f));
// A Nordic cross (inner: a second, narrower one inside it).
const NORDIC = (bg, cross, inner) => [R(0, 0, 30, 20, bg), R(8.5, 0, 5, 20, cross), R(0, 7.5, 30, 5, cross),
  ...(inner ? [R(9.75, 0, 2.5, 20, inner), R(0, 8.75, 30, 2.5, inner)] : [])];
// A five-pointed star's path.
function star(cx, cy, r) {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.4 : r;
    d += (i ? 'L' : 'M') + (cx + rr * Math.cos(a)).toFixed(2) + ' ' + (cy + rr * Math.sin(a)).toFixed(2);
  }
  return d + 'Z';
}
const S = (cx, cy, r, fill) => P(star(cx, cy, r), fill);

const UNION = [R(0, 0, 30, 20, '#012169'), P('M0 0L30 20M30 0L0 20', 'none', { stroke: '#FFF', 'stroke-width': 4 }),
  P('M0 0L30 20M30 0L0 20', 'none', { stroke: '#C8102E', 'stroke-width': 1.4 }),
  R(12.5, 0, 5, 20, '#FFF'), R(0, 7.5, 30, 5, '#FFF'), R(13.5, 0, 3, 20, '#C8102E'), R(0, 8.5, 30, 3, '#C8102E')];

// (Canada's maple leaf, simplified: its centre at 15,10)
const MAPLE = (() => {
  const half = [[0, -4.8], [0.9, -3], [2, -3.5], [1.6, -0.9], [3.3, -2.6], [3.9, -1.6], [4.9, -1.8], [4.3, 0.2], [4.8, 0.6], [2.2, 2.6], [2.5, 3.4], [0.25, 3], [0.25, 4.9]];
  const pts = [...half, ...half.slice(1).reverse().map(([x, y]) => [-x, y])];
  return 'M' + pts.map(([x, y]) => `${(15 + x).toFixed(2)} ${(10 + y).toFixed(2)}`).join('L') + 'Z';
})();

const US = [R(0, 0, 30, 20, '#FFF'), ...Array.from({ length: 7 }, (_, i) => R(0, (20 / 13) * 2 * i, 30, 20 / 13, '#B22234')), R(0, 0, 12, (20 / 13) * 7, '#3C3B6E'),
  ...[[2, 2], [5, 2], [8, 2], [3.5, 4.4], [6.5, 4.4], [2, 6.8], [5, 6.8], [8, 6.8]].map(([x, y]) => C(x + 0.5, y, 0.55, '#FFF'))];

const FLAGS = {
  NL: H('#AE1C28', '#FFF', '#21468B'), DE: H('#000', '#DD0000', '#FFCE00'), AT: H('#C8102E', '#FFF', '#C8102E'),
  HU: H('#CE2939', '#FFF', '#477050'), BG: H('#FFF', '#00966E', '#D62612'), LU: H('#EF3340', '#FFF', '#00A3E0'),
  EE: H('#0072CE', '#000', '#FFF'), LT: H('#FDB913', '#006A44', '#C1272D'), UA: H('#0057B7', '#FFD700'), PL: H('#FFF', '#DC143C'),
  ID: H('#CE1126', '#FFF'), MC: H('#CE1126', '#FFF'), RU: H('#FFF', '#0039A6', '#D52B1E'),
  FR: V('#0055A4', '#FFF', '#EF4135'), IT: V('#009246', '#FFF', '#CE2B37'), IE: V('#169B62', '#FFF', '#FF883E'),
  BE: V('#000', '#FDDA24', '#EF3340'), RO: V('#002B7F', '#FCD116', '#CE1126'), PE: V('#D91023', '#FFF', '#D91023'),
  NG: V('#008751', '#FFF', '#008751'),
  MX: [...V('#006847', '#FFF', '#CE1126'), C(15, 10, 2.6, '#8C5A2B'), C(15, 10, 1.3, '#5E8B3A')],
  SE: [R(0, 0, 30, 20, '#006AA7'), R(9.5, 0, 4, 20, '#FECC02'), R(0, 8, 30, 4, '#FECC02')],
  FI: [R(0, 0, 30, 20, '#FFF'), R(8.5, 0, 5, 20, '#002F6C'), R(0, 7.5, 30, 5, '#002F6C')],
  DK: [R(0, 0, 30, 20, '#C8102E'), R(9.5, 0, 3.5, 20, '#FFF'), R(0, 8.25, 30, 3.5, '#FFF')],
  NO: NORDIC('#BA0C2F', '#FFF', '#00205B'), IS: NORDIC('#02529C', '#FFF', '#DC1E35'),
  CH: [R(0, 0, 30, 20, '#DA291C'), R(13.4, 4.5, 3.2, 11, '#FFF'), R(9.5, 8.4, 11, 3.2, '#FFF')],
  JP: [R(0, 0, 30, 20, '#FFF'), C(15, 10, 6, '#BC002D')],
  KR: [R(0, 0, 30, 20, '#FFF'), P('M10 10a5 5 0 0 1 10 0Z', '#CD2E3A'), P('M10 10a5 5 0 0 0 10 0Z', '#0047A0'), C(12.5, 10, 2.5, '#CD2E3A'), C(17.5, 10, 2.5, '#0047A0')],
  SG: [R(0, 0, 30, 10, '#EF3340'), R(0, 10, 30, 10, '#FFF'), C(7.4, 5, 3.3, '#FFF'), C(8.7, 5, 3.3, '#EF3340'),
    ...[[11, 2.9], [13, 4.4], [12.3, 6.8], [9.7, 6.8], [9.1, 4.4]].map(([x, y]) => C(x + 0.6, y, 0.55, '#FFF'))],
  HK: [R(0, 0, 30, 20, '#DE2910'), ...[0, 1, 2, 3, 4].map((i) => C(15 + 3.2 * Math.cos(-Math.PI / 2 + (i * 2 * Math.PI) / 5), 10 + 3.2 * Math.sin(-Math.PI / 2 + (i * 2 * Math.PI) / 5), 2, '#FFF'))],
  CN: [R(0, 0, 30, 20, '#DE2910'), S(5, 5, 3, '#FFDE00'), S(10, 2, 1, '#FFDE00'), S(12, 4, 1, '#FFDE00'), S(12, 7, 1, '#FFDE00'), S(10, 9, 1, '#FFDE00')],
  VN: [R(0, 0, 30, 20, '#DA251D'), S(15, 10.4, 5, '#FFFF00')],
  TH: [R(0, 0, 30, 20, '#A51931'), R(0, 3.33, 30, 13.34, '#F4F5F8'), R(0, 6.67, 30, 6.67, '#2D2A4A')],
  IN: [...H('#FF9933', '#FFF', '#138808'), C(15, 10, 2.4, 'none', { stroke: '#000080', 'stroke-width': 0.6 }), C(15, 10, 0.6, '#000080')],
  ES: [R(0, 0, 30, 20, '#AA151B'), R(0, 5, 30, 10, '#F1BF00')],
  PT: [R(0, 0, 12, 20, '#006600'), R(12, 0, 18, 20, '#FF0000'), C(12, 10, 3.4, '#FFCC00'), C(12, 10, 2.2, '#FF0000'), C(12, 10, 1.3, '#FFF')],
  GB: UNION, UK: UNION,
  US,
  CA: [R(0, 0, 30, 20, '#FFF'), R(0, 0, 7.5, 20, '#D52B1E'), R(22.5, 0, 7.5, 20, '#D52B1E'), P(MAPLE, '#D52B1E')],
  AU: [R(0, 0, 30, 20, '#012169'), G('scale(.5)', UNION), S(7.5, 15.2, 2.2, '#FFF'), S(22.5, 4.2, 1.1, '#FFF'), S(26, 8.8, 1.1, '#FFF'), S(22.5, 16.2, 1.2, '#FFF'), S(19.2, 9.5, 1.1, '#FFF')],
  NZ: [R(0, 0, 30, 20, '#012169'), G('scale(.5)', UNION), ...[[22.5, 4.5], [26, 9], [22.5, 16], [19.2, 9.5]].map(([x, y]) => P(star(x, y, 1.3), '#C8102E', { stroke: '#FFF', 'stroke-width': 0.4 }))],
  BR: [R(0, 0, 30, 20, '#009C3B'), P('M15 2.5L27.5 10L15 17.5L2.5 10Z', '#FFDF00'), C(15, 10, 4.2, '#002776')],
  AR: [...H('#74ACDF', '#FFF', '#74ACDF'), C(15, 10, 1.8, '#F6B40E')],
  CL: [R(0, 0, 30, 10, '#FFF'), R(0, 10, 30, 10, '#D52B1E'), R(0, 0, 10, 10, '#0039A6'), S(5, 5.2, 2, '#FFF')],
  CO: [R(0, 0, 30, 10, '#FCD116'), R(0, 10, 30, 5, '#003893'), R(0, 15, 30, 5, '#CE1126')],
  CZ: [R(0, 0, 30, 10, '#FFF'), R(0, 10, 30, 10, '#D7141A'), P('M0 0L15 10L0 20Z', '#11457E')],
  LV: [R(0, 0, 30, 20, '#9E3039'), R(0, 8, 30, 4, '#FFF')],
  GR: [...Array.from({ length: 9 }, (_, i) => R(0, (20 / 9) * i, 30, 20 / 9 + 0.05, i % 2 ? '#FFF' : '#0D5EAF')), R(0, 0, 11.1, 11.1, '#0D5EAF'), R(4.45, 0, 2.2, 11.1, '#FFF'), R(0, 4.45, 11.1, 2.2, '#FFF')],
  TR: [R(0, 0, 30, 20, '#E30A17'), C(11, 10, 5, '#FFF'), C(12.3, 10, 4, '#E30A17'), S(17.4, 10, 2.3, '#FFF')],
  IL: [R(0, 0, 30, 20, '#FFF'), R(0, 2.5, 30, 2.5, '#0038B8'), R(0, 15, 30, 2.5, '#0038B8'),
    P('M15 6.4L18.1 11.8H11.9ZM15 13.6L11.9 8.2H18.1Z', 'none', { stroke: '#0038B8', 'stroke-width': 0.8 })],
  AE: [R(0, 0, 7.5, 20, '#FF0000'), R(7.5, 0, 22.5, 6.7, '#00732F'), R(7.5, 6.7, 22.5, 6.7, '#FFF'), R(7.5, 13.4, 22.5, 6.6, '#000')],
  ZA: [R(0, 0, 30, 10, '#E03C31'), R(0, 10, 30, 10, '#001489'), P('M0 0L13 10L0 20Z', '#FFB81C'), P('M-2 -1.5L14 10L-2 21.5', 'none', { stroke: '#FFF', 'stroke-width': 6 }),
    P('M-2 -1.5L14 10L-2 21.5M14 10H30', 'none', { stroke: '#007749', 'stroke-width': 3.6 }), P('M0 2.5L10 10L0 17.5Z', '#000')],
};

function build(spec, parent) {
  for (const [tag, attrs, children] of spec) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    if (children) build(children, el);
    parent.appendChild(el);
  }
}

export function hasFlag(code) { return !!FLAGS[String(code || '').toUpperCase()]; }

export function flag(code, cls = '') {
  const spec = FLAGS[String(code || '').toUpperCase()];
  if (!spec) return null;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 30 20');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'flag-svg' + (cls ? ' ' + cls : ''));
  build(spec, svg);
  return svg;
}
