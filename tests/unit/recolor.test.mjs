// Catppuccin for every site (src/preload/recolor.js, its color work): colors read the ways CSS writes them;
// what each becomes in Catppuccin's palette by what it colors (a background, text, a line, a shadow), how light
// and how colorful it is; text kept readable; CSS values rewritten (gradients, shadows, variables pointed at their
// twins, variables holding a color's numbers as Bootstrap, shadcn and Tailwind write them, url()s made whole).
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const R = require(ROOT + '/src/preload/recolor.js');
const C = require(ROOT + '/src/shared/catppuccin.js');
const T = require(ROOT + '/src/shared/themes.js');

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else fail++;
  console.log(`  ${ok ? '✓' : '✗'} ${name}` + (ok ? '' : `\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`));
}
const hexOf = (c) => R.format([c[0], c[1], c[2], 1]);
const contrast = (a, b) => T.contrast(a, b);

// ---- reading colors
check('hex, 3 to 8 digits', ['#fff', '#ffff', '#0969da', '#0969da80'].map((x) => R.parse(x).map((v) => Math.round(v * 100) / 100)), [[255, 255, 255, 1], [255, 255, 255, 1], [9, 105, 218, 1], [9, 105, 218, 0.5]]);
check('rgb(), old and new ways, percentages, alpha', ['rgb(9, 105, 218)', 'rgba(9,105,218,.5)', 'rgb(9 105 218 / 50%)', 'rgb(100% 0% 0%)'].map((x) => R.parse(x)), [[9, 105, 218, 1], [9, 105, 218, 0.5], [9, 105, 218, 0.5], [255, 0, 0, 1]]);
check('hsl() and hwb()', ['hsl(120 50% 50%)', 'hsla(0, 100%, 50%, .25)', 'hsl(0.5turn 100% 50%)', 'hwb(0 0% 0%)'].map((x) => R.parse(x)), [[64, 191, 64, 1], [255, 0, 0, 0.25], [0, 255, 255, 1], [255, 0, 0, 1]]);
// (oklch(0.7 0.1 250) as themes.js's own OKLCH works it out; lab() and lch() are CIE's D50, as CSS has them)
check('oklch() and oklab() (Tailwind 4 writes its colors so), lab(), lch(), color()', ['oklch(0.7 0.1 250)', 'oklch(62.8% 0.2577 29.23)', 'oklab(1 0 0)', 'lab(54.29 80.8 69.89)', 'lch(54.29 106.84 40.85)', 'color(srgb 1 0 0)', 'color(display-p3 1 0 0)'].map((x) => hexOf(R.parse(x))),
  [T.fromOklch(0.7, 0.1, 250 * Math.PI / 180), '#ff0000', '#ffffff', '#ff0000', '#ff0000', '#ff0000', '#ff0000']);
check('names, the system’s colors (as a light page has them), and what isn’t a color', ['white', 'RebeccaPurple', 'Canvas', 'CanvasText', 'transparent', 'currentcolor', 'var(--x)', 'rgb(var(--x))', 'nonsense'].map((x) => (R.parse(x) ? hexOf(R.parse(x)) : null)),
  ['#ffffff', '#663399', '#ffffff', '#000000', null, null, null, null, null]);

// ---- the palettes
check('Catppuccin’s four flavors, 26 colors each', C.FLAVORS.map((f) => Object.keys(C.PALETTES[f]).length), [26, 26, 26, 26]);
check('…as Catppuccin has them', [C.PALETTES.mocha.base, C.PALETTES.mocha.text, C.PALETTES.latte.base, C.PALETTES.macchiato.blue, C.PALETTES.frappe.crust], ['#1e1e2e', '#cdd6f4', '#eff1f5', '#8aadf4', '#232634']);
check('a build in full: its flavor’s, the theme’s colors over them', [C.fullPalette({ flavor: 'mocha', palette: null }).mauve, C.fullPalette({ flavor: 'mocha', palette: { mauve: '#ff0000' } }).mauve, C.fullPalette({ flavor: 'latte', palette: null }).base], ['#cba6f7', '#ff0000', '#eff1f5']);

const mocha = R.prepare(C.PALETTES.mocha);
const latte = R.prepare(C.PALETTES.latte);
const m = (P, c, role) => hexOf(R.mapColor(P, R.parse(c), role));
const name = (P, hex) => { const e = Object.entries(P.palette).find(([, v]) => v === hex); return e ? e[0] : hex; };

// ---- Mocha: a light page turns dark, in Catppuccin's colors
check('white background -> base, black text -> text, black background -> crust, white text -> text',
  [name(mocha, m(mocha, '#ffffff', 'b')), name(mocha, m(mocha, '#000000', 't')), name(mocha, m(mocha, '#000000', 'b')), name(mocha, m(mocha, '#ffffff', 't'))], ['base', 'text', 'crust', 'text']);
const L = (hex) => T.toOklch(hex).L;
const grays = ['#ffffff', '#f6f8fa', '#eeeeee', '#dddddd', '#cccccc', '#aaaaaa'].map((c) => L(m(mocha, c, 'b')));
check('a light page’s grays: lighter ones nearer base, in order (its cards and sections still apart)', grays.every((x, i) => i === 0 || x > grays[i - 1]), true);
check('…a light page’s dark sidebar darker than base (as it was darker than the page), black darkest', [L(m(mocha, '#343131', 'b')) < L(C.PALETTES.mocha.base), L(m(mocha, '#000000', 'b')) < L(m(mocha, '#343131', 'b'))], [true, true]);
check('text grays: black and near-black text, base’s text; grays dimmer, and readable (3:1 or more)', (() => {
  const out = ['#000000', '#24292f', '#57606a', '#777777', '#999999', '#bbbbbb'].map((c) => m(mocha, c, 't'));
  return [name(mocha, out[0]), name(mocha, out[1]), out.every((c) => contrast(c, C.PALETTES.mocha.base) >= 3), L(out[2]) > L(out[4])];
})(), ['text', 'text', true, true]);
check('a color that’s a color goes to Catppuccin’s of its hue (links blue, errors red, success green…)',
  ['#0969da', '#0645ad', '#cf222e', '#ff0000', '#2da44e', '#ff6600', '#9a6700', '#6f42c1', '#e85aad', '#17a2b8', '#5865f2', '#20c997'].map((c) => name(mocha, m(mocha, c, 't'))),
  ['blue', 'blue', 'red', 'red', 'green', 'peach', 'yellow', 'mauve', 'pink', 'sky', 'lavender', 'teal']);
check('…gray-blue text isn’t a color (it stays a gray)', [m(mocha, '#57606a', 't'), m(mocha, '#24292f', 't')].every((c) => !['blue', 'sapphire', 'lavender'].includes(name(mocha, c))), true);
check('a strong background (a button’s): its hue, deep, with base’s text 4.5:1 on it', (() => {
  const out = ['#0969da', '#2da44e', '#cf222e', '#1f883d', '#6f42c1', '#ffc107'].map((c) => m(mocha, c, 'b'));
  return out.map((c) => contrast(c, C.PALETTES.mocha.text) >= 4.5);
})(), [true, true, true, true, true, true]);
check('…its hue kept (a blue button blue, a green one green)', [T.toOklch(m(mocha, '#0969da', 'b')), T.toOklch(m(mocha, '#2da44e', 'b'))].map((c) => Math.round(((c.h * 180 / Math.PI) + 360) % 360 / 30)), [9, 5]);
check('a pale one (an alert’s): a wash of its color, near base', (() => {
  const c = m(mocha, '#ddf4ff', 'b');
  return [L(c) - L(C.PALETTES.mocha.base) < 0.1, T.toOklch(c).C > 0.02, contrast(c, C.PALETTES.mocha.text) >= 7];
})(), [true, true, true]);
check('a see-through shade (a hover’s 5% black, a 10% white): text’s color at that, so it still shows',
  [R.format(R.mapColor(mocha, R.parse('rgba(0,0,0,.05)'), 'b')), R.format(R.mapColor(mocha, R.parse('rgba(255,255,255,.1)'), 'b')), R.format(R.mapColor(mocha, R.parse('rgba(0,0,0,.12)'), 'd'))],
  ['rgba(205, 214, 244, 0.05)', 'rgba(205, 214, 244, 0.1)', 'rgba(205, 214, 244, 0.12)']);
check('…a dark veil over a picture stays dark; a frosted white header, base', [R.format(R.mapColor(mocha, R.parse('rgba(0,0,0,.5)'), 'b')), R.format(R.mapColor(mocha, R.parse('rgba(255,255,255,.85)'), 'b'))], ['rgba(17, 17, 27, 0.5)', 'rgba(30, 30, 46, 0.85)']);
check('lines: a white one base (it was white on white), a light gray one shows (a surface)', [name(mocha, m(mocha, '#ffffff', 'd')), contrast(m(mocha, '#d0d7de', 'd'), C.PALETTES.mocha.base) > 1.2], ['base', true]);
check('shadows stay dark (crust), twice as dark on a dark palette (a menu with only a shadow around it was lost on base); a colored glow its color; on Latte as they were', [R.format(R.mapColor(mocha, R.parse('rgba(0,0,0,.15)'), 's')), R.format(R.mapColor(mocha, R.parse('rgba(9,105,218,.3)'), 's')), R.format(R.mapColor(mocha, R.parse('rgba(0,0,0,.7)'), 's')), R.format(R.mapColor(R.prepare(C.PALETTES.latte), R.parse('rgba(0,0,0,.15)'), 's'))], ['rgba(17, 17, 27, 0.3)', 'rgba(137, 180, 250, 0.3)', '#11111b', 'rgba(76, 79, 105, 0.15)']);

// ---- Latte: a light page stays light, in Latte's colors
check('Latte: white -> base, black text -> text, a dark sidebar light (but not base)', [name(latte, m(latte, '#ffffff', 'b')), name(latte, m(latte, '#000000', 't')), m(latte, '#343131', 'b') !== C.PALETTES.latte.base && L(m(latte, '#343131', 'b')) > 0.8], ['base', 'text', true]);
check('…its colored text darkened where Latte’s own is too pale to read (4.5:1 on base)', ['#ff6600', '#ffc107', '#2da44e', '#0969da', '#17a2b8'].map((c) => contrast(m(latte, c, 't'), C.PALETTES.latte.base) >= 4.5), [true, true, true, true, true]);
check('…backgrounds keep its text readable on them (3.5:1)', ['#0969da', '#000000', '#555555', '#cf222e'].map((c) => contrast(m(latte, c, 'b'), C.PALETTES.latte.text) >= 3.5), [true, true, true, true]);
{
  // (what a see-through color looks like on base)
  const onBase = (P, flavor, css) => { const o = R.mapColor(P, R.parse(css), 't'); const b = R.parse(C.PALETTES[flavor].base); return hexOf([0, 1, 2].map((i) => Math.round(o[i] * o[3] + b[i] * (1 - o[3])))); };
  const was = (a) => contrast(hexOf([0, 1, 2].map(() => Math.round(255 * (1 - a)))), '#ffffff');
  check('see-through gray text (Material’s rgba(0,0,0,.87), .54 and .38): its text, secondary and faint ones as readable on base as they were on white (or more), in that order, still see-through; a colored one and a light one keep their alpha',
    [
      ...['latte', 'mocha'].map((f) => { const P = f === 'latte' ? latte : mocha; const r = [0.87, 0.54, 0.38].map((a) => contrast(onBase(P, f, `rgba(0,0,0,${a})`), C.PALETTES[f].base)); return r.every((x, i) => x >= Math.min(was([0.87, 0.54, 0.38][i]), 7) - 0.15 && (i === 0 || x < r[i - 1])); }),
      R.mapColor(latte, R.parse('rgba(0,0,0,.54)'), 't')[3] < 1,
      R.mapColor(mocha, R.parse('rgba(25,118,210,.8)'), 't')[3], R.mapColor(mocha, R.parse('rgba(255,255,255,.7)'), 't')[3],
    ], [true, true, true, 0.8, 0.7]);
}

// ---- Bifrost's themes (with "Match websites to your theme"): their colors, the same way
for (const key of ['frost', 'nord', 'dracula', 'oled', 'frostlight']) {
  if (!T.THEMES[key]) continue;
  const t = T.resolve({ theme: key }, {});
  const pal = C.fullPalette(C.themeBuild(t));
  const P = R.prepare(pal);
  check(`${key}: white -> its base, black text -> its text, a link readable`, [m(P, '#ffffff', 'b'), m(P, '#000000', 't'), contrast(m(P, '#0969da', 't'), pal.base) >= 4.5], [pal.base, pal.text, true]);
}

// ---- CSS values
const rw = (v, role, o = {}) => { const uses = []; const out = R.rewrite(mocha, v, role, { base: 'https://site.test/css/main.css', uses, ...o }); return [out, uses]; };
check('a gradient’s colors, its url() made whole (Bifrost’s stylesheet isn’t where the page’s is)', rw('url("img/a.png"), linear-gradient(rgb(255, 255, 255), rgb(238, 238, 238))', 'b')[0], 'url("https://site.test/css/img/a.png"), linear-gradient(#1e1e2e, #28293a)');
check('…a picture’s data: URL and a string left alone', rw('url("data:image/png;base64,iVBORw0KGgo=") , "#fff"', 'b')[0], 'url("data:image/png;base64,iVBORw0KGgo=") , "#fff"');
check('…an SVG drawn into the stylesheet (Bootstrap’s select arrow): its stroke an icon’s, light now; written plainly or in base64',
  [rw("url(\"data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3e%3cpath fill='none' stroke='%23343a40' d='m2 5 6 6 6-6'/%3e%3c/svg%3e\")", 'b')[0],
    rw('url(data:image/svg+xml;base64,' + Buffer.from('<svg><path fill="#000" style="stroke:red"/></svg>').toString('base64') + ')', 'b')[0]],
  ["url(\"data:image/svg+xml,%3csvg color=%22%23cdd6f4%22 fill=%22%23cdd6f4%22 xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3e%3cpath fill='none' stroke='%23cdd6f4' d='m2 5 6 6 6-6'/%3e%3c/svg%3e\")",
    'url("data:image/svg+xml,%3csvg color=%22%23cdd6f4%22 fill=%22%23cdd6f4%22%3e%3cpath fill=%22%23cdd6f4%22 style=%22stroke:%23f38ba8%22/%3e%3c/svg%3e")']);
// Pictures that are icons, as Google draws them: in text's colors on a dark page; logos kept.
check('an SVG icon that draws in the default black (or currentColor, black in a picture): in text\'s color',
  R.svgText(mocha, '<svg viewBox="0 0 24 24"><path d="M0 0h24v24z"/><path stroke="currentColor"/></svg>'), '<svg color="#cdd6f4" fill="#cdd6f4" viewBox="0 0 24 24"><path d="M0 0h24v24z"/><path stroke="currentColor"/></svg>');
check('…a logo (three colors or more, Google\'s four) kept as it is, in the stylesheet too; a two-colored mark turned',
  [R.svgText(mocha, '<svg><path fill="#4285F4"/><path fill="#EA4335"/><path fill="#FBBC05"/><path fill="#34A853"/></svg>'),
    rw("url(\"data:image/svg+xml,%3csvg%3e%3cpath fill='%234285F4'/%3e%3cpath fill='%23EA4335'/%3e%3cpath fill='%23FBBC05'/%3e%3c/svg%3e\")", 'b')[0].includes('4285F4'),
    R.isArt([[30, 142, 62, 1], [251, 188, 5, 1]])], [null, true, false]);
check('a picture from elsewhere that\'s an icon: the one in text\'s colors once there is one (o.icon: a url(), or a big one\'s variable), else its address made whole',
  [rw('url(img/menu.png) no-repeat', 'b', { icon: (u) => (u === 'https://site.test/css/img/menu.png' ? 'url("data:image/png;base64,AAAA")' : null) })[0], rw('#fff url(img/sheet.svg) no-repeat 0 -24px', 'b', { icon: () => 'var(--bifrost-icon-1)' })[0], rw('url(img/menu.png)', 'b', { icon: () => null })[0]],
  ['url("data:image/png;base64,AAAA") no-repeat', '#1e1e2e var(--bifrost-icon-1) no-repeat 0 -24px', 'url("https://site.test/css/img/menu.png")']);
check('an icon drawn as a mask over its background-color (Google\'s): the rule says so, for that color to be text\'s',
  [R.declarations('-webkit-mask: url(i.svg) center / 20px no-repeat; background-color: #444746', false), R.declarations('-webkit-mask-image: linear-gradient(#000, transparent); background: #fff', false).some((d) => d[0] === '-bifrost-masked')],
  [[['background-color', '#444746', false], ['-bifrost-masked', '', false]], false]);
// (a picture, as Chromium keeps one: BGRA, alpha premultiplied)
const picture = (w, h, fn) => { const px = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b, a] = fn(x, y); const o = (y * w + x) * 4; px[o] = b * a / 255; px[o + 1] = g * a / 255; px[o + 2] = r * a / 255; px[o + 3] = a; } return px; };
const glyph = () => picture(24, 24, (x, y) => (y > 5 && y < 9 || y > 11 && y < 14 ? [68, 71, 70, 255] : [0, 0, 0, 0]));
const at = (px, w, x, y) => { const o = (y * w + x) * 4; return [px[o + 2], px[o + 1], px[o], px[o + 3]]; };
const g1 = glyph();
check('a black icon on nothing, on a dark page: drawn in text\'s colors, its edges as see-through as they were',
  [R.recolorIcon(mocha, g1, 24, 24), at(g1, 24, 3, 7).slice(3)[0], R.ratio(R.lum(at(g1, 24, 3, 7)), R.lum([30, 30, 46])) >= 4.5, at(g1, 24, 3, 2)[3]], [true, 255, true, 0]);
check('…left as it is on a light page (it shows), and anything that isn\'t one: a logo in colors, a photo, a picture with a white background',
  [R.recolorIcon(latte, glyph(), 24, 24),
    R.recolorIcon(mocha, picture(30, 10, (x) => (x < 10 ? [66, 133, 244, 255] : x < 20 ? [234, 67, 53, 255] : [0, 0, 0, 0])), 30, 10),
    R.recolorIcon(mocha, picture(20, 20, (x, y) => [x * 12, y * 12, 200, 255]), 20, 20),
    R.recolorIcon(mocha, picture(20, 20, (x, y) => (y === 9 ? [0, 0, 0, 255] : [255, 255, 255, 255])), 20, 20)], [false, false, false, false]);
// A sheet of icons (a sprite), as Google's for Docs' and Sheets' toolbars: glyphs in one dark gray (and kin), one
// in black without saying, a white one, a few icons in colors. Three colors and more make it art, and it was kept
// whole: its glyphs dark gray on Mocha's base.
const SHEET = '<svg xmlns="http://www.w3.org/2000/svg" width="10000" height="338" viewBox="0 0 10000 338"><path fill="#444746" d="M0 0h20v20H0z"/><path fill="#444746" d="M24 0h20v20H24z"/><path fill="#444746" d="M48 0h20v20H48z"/><path fill="#fff" d="M72 0h20v20H72z"/><g><path fill="#4285F4"/><path fill="#EA4335"/><path fill="#FBBC04"/><path fill="#34A853"/></g><path fill="#1f1f1f"/><path style="fill:#5f6368"/><path d="M96 0h20v20H96z"/></svg>';
const T444 = R.format(R.mapColor(mocha, R.parse('#444746'), 't'));
{
  const out = R.svgText(mocha, SHEET);
  check('a sheet of icons (Google’s): its dark grays in text’s colors (and what it draws in black without saying), its colors and its white kept',
    [out.split(`fill="${T444}"`).length - 1, out.includes('fill="#4285F4"') && out.includes('fill="#34A853"'), out.includes('fill="#fff"'), out.includes('fill="#cdd6f4"/>'), out.includes('style="fill:' + R.format(R.mapColor(mocha, R.parse('#5f6368'), 't')) + '"'), out.startsWith('<svg color="#cdd6f4" fill="#cdd6f4" ')],
    [3, true, true, true, true, true]);
  check('…readable on Mocha’s base; on Latte (it shows as it is) kept whole',
    [R.ratio(R.lum(R.parse(T444)), R.lum([30, 30, 46])) >= 7, R.svgText(latte, SHEET)], [true, null]);
  check('…not a sheet: a picture that’s mostly white and light grays (a promo’s, a document’s), a logo in colors',
    [R.svgText(mocha, '<svg width="256" height="128"><rect fill="#fff"/><rect fill="#fff"/><rect fill="#f0f4f9"/><rect fill="#e3e3e3"/><path fill="#444746"/><path fill="#4285F4"/><path fill="#EA4335"/><path fill="#FBBC04"/></svg>'),
      R.glyphSheet(['#4285F4', '#EA4335', '#FBBC04', '#34A853'].map(R.parse)), R.glyphSheet(['#444746', '#444746', '#4285F4', '#EA4335', '#FBBC04'].map(R.parse))], [null, false, false]);
  // In Chromium's dark mode (which leaves an SVG it draws a part of as it is): the sheet's dark grays light, their
  // lightness turned around (black to Chromium's text, #e3e3e3), the rest kept; only a picture of many.
  const dark = R.svgSheetDark(SHEET);
  check('for Chromium’s dark mode, a sheet’s dark grays light (#444746 to #c5c5c5, black to #e3e3e3), its colors and white kept',
    [dark.split('fill="#c5c5c5"').length - 1, dark.includes('fill="#dadada"'), dark.includes('fill="#4285F4"') && dark.includes('fill="#fff"'), dark.startsWith('<svg color="#e3e3e3" fill="#e3e3e3" ')], [3, true, true, true]);
  check('…a sheet by its size too (24x168, by its viewBox); not one icon, nor a strip with no gray (a spinner’s frames)',
    [R.svgSheetDark('<svg viewBox="0 0 24 168"><path fill="#444746"/></svg>'), R.svgSheetDark('<svg width="24" height="24"><path fill="#444746"/></svg>'), R.svgSheetDark('<svg width="7776" height="24"><path fill="#4285f4"/><path fill="#db4437"/></svg>')],
    ['<svg color="#e3e3e3" fill="#e3e3e3" viewBox="0 0 24 168"><path fill="#c5c5c5"/></svg>', null, null]);
  // …and a logo as an SVG picture bigger than an icon (Google Workspace's: Google's colors, its words in gray),
  // which Chromium's dark mode leaves as it is on the page it darkens: its words light, its colors kept.
  const logo = R.svgSheetDark('<svg xmlns="http://www.w3.org/2000/svg" width="150" height="24" viewBox="0 0 150 24"><rect width="12" height="24" fill="#4285f4"/><rect x="14" width="12" height="24" fill="#ea4335"/><rect x="60" y="4" width="90" height="16" fill="#5f6368"/></svg>');
  // …and one whose words say no color (black), its gold and gray by classes in a <style> (Purdue's logo): its words
  // light, the classes as they were; one in colors only, nothing.
  const pu = R.svgSheetDark('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 248 45"><defs><style>.g{fill:#9d9795;}.o{fill:#cfb991;}</style></defs><path d="M96 3h10v20H96z"/><path class="o" d="M0 0h40v45H0z"/><path class="g" d="M96 30h100v10H96z"/></svg>');
  check('…a logo whose words say no color (black), its others by classes: its words light, the classes kept; one in colors only left',
    [!!pu && R.lum(R.parse(/<svg[^>]*\sfill="(#[0-9a-f]+)"/i.exec(pu)[1])) > 0.6, !!pu && pu.includes('.o{fill:#cfb991;}') && pu.includes('.g{fill:#9d9795;}'), R.svgSheetDark('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 248 45"><path fill="#cfb991" d="M0 0h40v45H0z"/></svg>')], [true, true, null]);
  check('…a logo bigger than an icon: its gray words light (4.5:1 and more on Chromium’s dark page), Google’s colors kept',
    [/fill="#5f6368"/i.test(logo), R.ratio(R.lum(R.parse(/<rect x="60"[^>]*fill="(#[0-9a-f]+)"/i.exec(logo)[1])), R.lum([18, 18, 18])) >= 4.5, logo.includes('fill="#4285f4"') && logo.includes('fill="#ea4335"')], [false, true, true]);
}
{
  // A sheet of icons in PNG (Docs' comment icons): gray glyphs in one cell, Google's four in another
  const sheet = () => picture(48, 24, (x, y) => (x < 24 ? (y > 4 && y < 19 && x > 4 && x < 19 ? [68, 71, 70, 255] : [0, 0, 0, 0]) : y > 7 && y < 16 ? (x < 30 ? [66, 133, 244, 255] : x < 36 ? [234, 67, 53, 255] : x < 42 ? [251, 188, 5, 255] : [52, 168, 83, 255]) : [0, 0, 0, 0]));
  const s = sheet();
  check('a sheet of icons in PNG, gray glyphs and some in colors: its grays in text’s colors, its colors kept; on Latte left',
    [R.recolorIcon(mocha, s, 48, 24), R.ratio(R.lum(at(s, 48, 10, 10)), R.lum([30, 30, 46])) >= 4.5, at(s, 48, 33, 10), R.recolorIcon(latte, sheet(), 48, 24)], [true, true, [234, 67, 53, 255], false]);
  // Gmail's input tools': a gray keyboard (keys apart: patches of their own) among icons mostly in colors, a photo
  const keys = (x, y) => (x >= 4 && x < 28 && y >= 6 && y < 22 && !(y >= 9 && y < 19 && x >= 7 && x < 25 && (x - 7) % 4 === 3) && !(y >= 12 && y < 14) && !(y >= 16 && y < 17) ? [68, 71, 70, 255] : null);
  const mixed = () => picture(160, 64, (x, y) => keys(x, y) || (x >= 36 && x < 60 && y >= 4 && y < 28 ? [66, 133, 244, 255] : x >= 64 && x < 88 && y >= 4 && y < 28 ? [(x * 9) % 256, 200, 80, 255] : x >= 96 && y < 64 ? [(x * 7 + y * 3) % 256, (x * 3 + y * 11) % 256, (x + y * 5) % 256, 255] : [0, 0, 0, 0]));
  const mx = mixed();
  check('…one mostly in colors (Gmail’s input tools’): each icon alone — its gray keyboard (keys apart) in text’s colors, the colored ones and a photo kept; on Latte left',
    [R.recolorIcon(mocha, mx, 160, 64), R.ratio(R.lum(at(mx, 160, 5, 7)), R.lum([30, 30, 46])) >= 4.5, at(mx, 160, 40, 10), at(mx, 160, 70, 10), at(mx, 160, 120, 30), R.recolorIcon(latte, mixed(), 160, 64)],
    [true, true, [66, 133, 244, 255], [(70 * 9) % 256, 200, 80, 255], [(120 * 7 + 30 * 3) % 256, (120 * 3 + 30 * 11) % 256, (120 + 30 * 5) % 256, 255], false]);
  // Gmail's input tools' as it is: black glyphs, white ones, and light keys (opaque, bigger than an icon) in a row
  const ita = () => picture(200, 40, (x, y) => (x < 20 && y > 8 && y < 20 ? [20, 20, 20, 255] : x >= 30 && x < 50 && y > 8 && y < 20 ? [255, 255, 255, 255] : x >= 60 && y < 40 ? [236, 236, 236, 255] : [0, 0, 0, 0]));
  const it = ita();
  check('…one all in grays, lighter on the whole (Gmail’s input tools’: black glyphs beside white ones and light keys): its black glyphs in text’s colors, the white ones and the keys kept',
    [R.recolorIcon(mocha, it, 200, 40), R.ratio(R.lum(at(it, 200, 5, 12)), R.lum([30, 30, 46])) >= 4.5, at(it, 200, 40, 12), at(it, 200, 100, 20)], [true, true, [255, 255, 255, 255], [236, 236, 236, 255]]);
  // (and a sheet of photos in grays, opaque: no icon in it)
  check('…a photo in grays, opaque, among see-through space: kept', R.recolorIcon(mocha, picture(200, 100, (x, y) => (x < 90 ? [(x + y) % 50 + 10, (x + y) % 50 + 10, (x + y) % 50 + 10, 255] : [0, 0, 0, 0])), 200, 100), false);
}
// A picture of words that isn't an SVG (a lockup: Google's mark in its colors, its name in Google's gray, on
// nothing), for Chromium's dark mode: its gray made light, its blue kept; not a photo (opaque), nor a picture with
// no dark gray in it.
{
  const lockup = () => picture(120, 20, (x, y) => (x < 18 && y > 2 && y < 18 ? [66, 133, 244, 255] : x > 24 && x % 6 < 3 && y > 4 && y < 16 ? [95, 99, 104, 255] : [0, 0, 0, 0]));
  const l = lockup();
  check('rasterDark: a lockup’s gray name light, its mark’s blue kept, its see-through as it was',
    [R.rasterDark(l, 120, 20), at(l, 120, 30, 10)[0] > 150, at(l, 120, 5, 10), at(l, 120, 22, 10)[3]], [true, true, [66, 133, 244, 255], 0]);
  check('…not a photo, nor one all in colors; recolorIcon leaves an opaque picture at once',
    [R.rasterDark(picture(60, 40, (x, y) => [120 + x, 80 + y, 200 - x, 255]), 60, 40), R.rasterDark(picture(60, 20, (x) => (x < 30 ? [66, 133, 244, 255] : [0, 0, 0, 0])), 60, 20),
      R.recolorIcon(mocha, picture(60, 40, (x, y) => [x, x, x, 255]), 60, 40)], [false, false, false]);
}
// A text caret the page draws: its border or background is text's (a class that is, or ends in, cursor or caret).
check('a caret by its class (Docs’, CodeMirror’s, Ace’s, Monaco’s), not a utility (cursor-pointer, caret-blue-500)',
  ['kix-cursor-caret', 'CodeMirror-cursor', 'cm-dropCursor', 'ace_cursor', 'cursor', 'cursor-pointer', 'caret-blue-500', 'kix-cursor-name', 'recursor'].map(R.caretClass),
  [true, true, true, true, true, false, false, false, false]);
check('…a rule for one by its selector: the element it styles, not one it’s in (.kix-cursor .kix-cursor-name), nor :not(.cm-cursor)',
  ['.kix-cursor-caret', '.CodeMirror-focused .CodeMirror-cursor', '.cm-editor .cm-cursor, .cm-editor .cm-dropCursor', '.kix-cursor .kix-cursor-name', '.btn.cursor-pointer', 'div:not(.cm-cursor)', '.monaco-editor .cursors-layer .cursor', '.x > .ace_cursor::after'].map(R.caretSel),
  [true, true, true, false, false, false, true, true]);
// The filter for a page drawn on a canvas: white to base, black to text, a blue a lighter blue.
const matrix = decodeURIComponent(R.inkFilter([30, 30, 46], [205, 214, 244])).match(/values="([^"]+)"/)[1].split(' ').map(Number);
const apply = (c) => [0, 1, 2].map((i) => Math.round(255 * Math.max(0, Math.min(1, matrix[i * 5] * c[0] / 255 + matrix[i * 5 + 1] * c[1] / 255 + matrix[i * 5 + 2] * c[2] / 255 + matrix[i * 5 + 4]))));
check('a canvas page\'s colors turned around: white to base, black to text, a link\'s blue still blue and readable on base',
  [apply([255, 255, 255]), apply([0, 0, 0]), (() => { const b = apply([17, 85, 204]); return b[2] > b[0] && R.ratio(R.lum(b), R.lum([30, 30, 46])) >= 4.5; })()], [[30, 30, 46], [205, 214, 244], true]);
check('a gradient on letters (background-clip: text) kept with the rule’s colors, so its background can be text’s', R.declarations('background: linear-gradient(90deg, #ff0080, #7928ca); -webkit-background-clip: text; padding: 0', false).map((d) => d[0]), ['background-color', 'background-image', '-webkit-background-clip']);
// (Bifrost's copy of a rule comes after the page's: a whole shorthand in it would set a border's width and style
// again over the page's later rules that take them away — Gmail's toolbar buttons got borders so)
check('shorthands as their color longhands alone, as Chromium writes them back (a border with no color: currentcolor; a background: its color and pictures, not where they go)', [
  'border: 1px solid; border-radius: 2px; color: rgb(68, 68, 68)',
  'background: url("x.png") 0px 0px / 10px 10px no-repeat red',
  'background: url("a.png") no-repeat, linear-gradient(red, blue) rgb(1, 2, 3)',
  'outline: rgb(68, 68, 68) solid 2px; text-decoration: underline',
  'border-top: 2px dashed rgba(0, 0, 0, 0.2) !important; border-block: 1px solid green; -webkit-text-stroke: 1px red',
  'background: none; border: inherit; column-rule: 1px solid blue; text-emphasis: filled red',
  'outline: -webkit-focus-ring-color auto 1px; border-color: red blue',
].map((s) => R.declarations(s, false)), [
  [['border-color', 'currentcolor', false], ['color', 'rgb(68, 68, 68)', false]],
  [['background-color', 'red', false], ['background-image', 'url("x.png")', false]],
  [['background-color', 'rgb(1, 2, 3)', false], ['background-image', 'url("a.png"), linear-gradient(red, blue)', false]],
  [['outline-color', 'rgb(68, 68, 68)', false], ['text-decoration-color', 'currentcolor', false]],
  [['border-top-color', 'rgba(0, 0, 0, 0.2)', true], ['border-block-color', 'green', false], ['-webkit-text-stroke-color', 'red', false]],
  [['background-color', 'transparent', false], ['background-image', 'none', false], ['border-color', 'inherit', false], ['column-rule-color', 'blue', false], ['text-emphasis-color', 'red', false]],
  [['outline-color', '-webkit-focus-ring-color', false], ['border-color', 'red blue', false]],
]);
check('…one with a variable in it: the shorthand’s value, for the color in it (rgb(var(--x)) is a color as it is)', [
  'border: 1px solid var(--c)', 'border: 1px solid rgb(var(--x))', 'background: var(--bg)', 'background: var(--bg) url("i.png") no-repeat', 'background: rgb(255, 255, 255) var(--img)',
].map((s) => R.declarations(s, false)), [
  [['border-color', '1px solid var(--c)', false, 'p']],
  [['border-color', 'rgb(var(--x))', false]],
  [['background-color', 'var(--bg)', false, 'q'], ['background-image', 'var(--bg)', false, 'i']],
  [['background-color', 'var(--bg) url("i.png") no-repeat', false, 'q'], ['background-image', 'var(--bg) url("i.png") no-repeat', false, 'i']],
  [['background-color', 'rgb(255, 255, 255)', false], ['background-image', 'rgb(255, 255, 255) var(--img)', false, 'i']],
]);
{
  const used = [];
  const got = [
    R.cached(mocha, 'p', '1px solid var(--c)', 'd', { uses: used }),
    R.cached(mocha, 'p', 'var(--w) solid var(--c, #ffffff)', 'd', { uses: used }),
    R.cached(mocha, 'p', '1px solid', 'd', {}),
    R.cached(mocha, 'q', 'var(--bg)', 'b', { uses: used }),
    R.cached(mocha, 'i', 'var(--bg) url(i.png) no-repeat', 'b', { base: 'https://site.test/css/' }),
    R.cached(mocha, 'i', 'var(--bg)', 'b', {}),
  ];
  check('…the color in it: its variables’ color parts (twins, the first that has one), else the last one as it is', [got, used], [[
    'var(--bfdp-c, var(--c))', 'var(--bfdp-w, var(--bfdp-c, #1e1e2e))', 'currentcolor', 'var(--bfbp-bg, var(--bg))', 'url("https://site.test/css/i.png")', 'var(--bfbi-bg, var(--bg))',
  ], [['--c', 'dp'], ['--c', 'dp'], ['--w', 'dp'], ['--bg', 'bp']]]);
}
check('…a background’s last layer, a variable (its color, as Google’s buttons have it under their state layer): its pictures none where Bifrost knows it not (a color there took every layer’s picture away)',
  R.cached(mocha, 'i', 'linear-gradient(#ffffff, #ffffff), var(--container)', 'b', {}), 'linear-gradient(#1e1e2e, #1e1e2e), var(--bfbi-container, none)');
check('…a variable’s color part (its twin): the color in its value, a variable’s part, or nothing (initial: the next one’s is used)', [
  R.twinValue(mocha, '1px solid #ffffff', 'dp'), R.twinValue(mocha, '1px', 'dp'), R.twinValue(mocha, 'var(--x)', 'dp'), R.twinValue(mocha, 'inherit', 'dp'),
  R.twinValue(mocha, '#ffffff', 'bp'), R.twinValue(mocha, '#ffffff', 'bi'), R.twinValue(mocha, 'linear-gradient(#fff, #000)', 'bi'), R.twinValue(mocha, 'url(x.png) no-repeat', 'bp'),
], [R.cached(mocha, 'v', '#ffffff', 'd'), 'initial', 'var(--bfdp-x)', 'inherit', '#1e1e2e', 'none', 'linear-gradient(#1e1e2e, #11111b)', 'initial']);
check('…and as CSSOM writes it, inside the background shorthand ("… text"), not a "text" in a function or a string', [
  'background: linear-gradient(90deg, rgb(255, 0, 128), rgb(121, 40, 202)) text; color: transparent',
  'background: linear-gradient(red, blue) padding-box text, rgb(0, 0, 0)',
  'background: url("text.png") no-repeat',
  'background: var(--text) center / cover',
  'background: rgb(1, 2, 3)',
].map((s) => R.declarations(s, false).some((d) => R.CLIP.has(d[0]))), [true, true, false, false, false]);
check('shadows, each of a list', rw('rgba(0, 0, 0, 0.1) 0px 1px 2px, rgb(221, 221, 221) 0px -1px 0px inset', 's')[0], 'rgba(17, 17, 27, 0.2) 0px 1px 2px, #353649 0px -1px 0px inset');
check('a variable: its twin for what it colors, else itself', rw('var(--bg) url(x.png)', 'b'), ['var(--bfb-bg, var(--bg)) url("https://site.test/css/x.png")', [['--bg', 'b']]]);
check('…with a fallback (turned too), inside another', rw('var(--a, var(--b, #000))', 't'), ['var(--bft-a, var(--a, var(--bft-b, var(--b, #cdd6f4))))', [['--a', 't'], ['--b', 't']]]);
check('…in a border shorthand', rw('1px solid var(--line)', 'd'), ['1px solid var(--bfd-line, var(--line))', [['--line', 'd']]]);
check('Bootstrap’s rgba(var(--rgb), var(--opacity)): the numbers’ twin', rw('rgba(var(--bs-body-bg-rgb), var(--bs-bg-opacity))', 'b'), ['rgba(var(--bfbr-bs-body-bg-rgb, var(--bs-body-bg-rgb)), var(--bs-bg-opacity))', [['--bs-body-bg-rgb', 'br']]]);
check('Google’s rgba(var(--rgb,31,31,31),.38) (Sheets’ grayed menu items): the numbers’ twin, the fallback’s numbers turned (split at each comma, it pointed at a twin never set: dark gray on Mocha)', rw('rgba(var(--gm3-sys-color-on-surface-rgb,31,31,31),.38)', 't'), ['rgba(var(--bftr-gm3-sys-color-on-surface-rgb, var(--gm3-sys-color-on-surface-rgb,205, 214, 244)), .38)', [['--gm3-sys-color-on-surface-rgb', 'tr']]]);
check('…and a fallback with spaces, before a slash', rw('rgb(var(--x, 255 255 255) / .5)', 'b'), ['rgb(var(--bfbr-x, var(--x,30 30 46)) / .5)', [['--x', 'br']]]);
check('shadcn’s hsl(var(--x)) and hsl(var(--x) / .9)', [rw('hsl(var(--background))', 'b'), rw('hsl(var(--primary) / 0.9)', 't')], [['hsl(var(--bfbh-background, var(--background)))', [['--background', 'bh']]], ['hsl(var(--bfth-primary, var(--primary)) / 0.9)', [['--primary', 'th']]]]);
check('Tailwind 3’s rgb(255 255 255 / var(--tw-bg-opacity)): the numbers turned, the opacity kept', rw('rgb(255 255 255 / var(--tw-bg-opacity))', 'b')[0], 'rgb(30 30 46 / var(--tw-bg-opacity))');
check('color-mix() and light-dark()', [rw('color-mix(in srgb, var(--x) 50%, white)', 'b')[0], rw('light-dark(rgb(0, 0, 0), rgb(255, 255, 255))', 't')[0]], ['color-mix(in srgb, var(--bfb-x, var(--x)) 50%, #1e1e2e)', 'light-dark(#cdd6f4, #cdd6f4)']);
check('words that aren’t colors, and the page’s own keywords, left alone', ['1px solid currentcolor', 'transparent', 'none', 'inherit', 'url(#grad)'].map((v) => rw(v, 'd')[0]), ['1px solid currentcolor', 'transparent', 'none', 'inherit', 'url(#grad)']);
check('twins of numbers: rgb, hsl as shadcn writes them; another variable', [R.twinValue(mocha, '255, 255, 255', 'br'), R.twinValue(mocha, '255 255 255', 'br'), R.twinValue(mocha, '0 0% 100%', 'bh'), R.twinValue(mocha, 'var(--other)', 'bh')],
  ['30, 30, 46', '30 30 46', '240 21.053% 14.902%', 'var(--bfbh-other, var(--other))']);
check('…and the numbers twins give back (rgb, hsl, oklch, oklab, hwb), read as those colors again, are base', [['rgb', '255, 255, 255', 'br'], ['hsl', '0 0% 100%', 'bh'], ['oklch', '1 0 0', 'bo'], ['oklab', '100% 0 0', 'bk'], ['hwb', '0 100% 0%', 'bw']].map(([f, v, code]) => hexOf(R.parse(f + '(' + R.twinValue(mocha, v, code) + ')'))), ['#1e1e2e', '#1e1e2e', '#1e1e2e', '#1e1e2e', '#1e1e2e']);
check('a twin of a whole value (a shadow)', R.twinValue(mocha, '0 1px 2px rgba(0,0,0,.1)', 's'), '0 1px 2px rgba(17, 17, 27, 0.2)');
const uses = [];
const a = R.cached(mocha, 'v', 'var(--q) linear-gradient(#fff, #000)', 'b', { uses });
const uses2 = [];
const b = R.cached(mocha, 'v', 'var(--q) linear-gradient(#fff, #000)', 'b', { uses: uses2 });
check('remembered: the same value turns out the same, the variables it uses told again', [a === b, uses, uses2], [true, [['--q', 'b']], [['--q', 'b']]]);
{
  // (what one page of a site worked out, for the site's next: the same answers, and none of them worked out again)
  const one = R.prepare(C.PALETTES.mocha), two = R.prepare(C.PALETTES.mocha), base = 'https://site.test/css/';
  const ask = (P) => { const used = []; const out = [['v', '#ffffff', 'b'], ['v', 'var(--q, #fff)', 'b'], ['v', 'var(--q, #fff)', 't'], ['t', '1px solid #ddd', 'dp'], ['v', 'var(--a) url("i.png")', 'b'], ['v', 'constructor', 't']].map(([k, v, c]) => R.cached(P, k, v, c, { uses: used, base })); return [out, used]; };
  const first = ask(one);
  R.learn(two, JSON.parse(JSON.stringify(R.lessons(one))));
  const took = [two.known, two.fresh];
  const next = ask(two);
  check('…and on the site’s next page, all but those with a picture’s address in them (the page’s own)', [JSON.stringify(next) === JSON.stringify(first), took, two.fresh], [true, [5, 0], 1]);
}
check('a value’s pictures, whole addresses; not an SVG written into it, nor a gradient', [R.urlsIn('url("a.png") no-repeat, linear-gradient(red, blue), url(\'../b (1).png\'), url(c.svg#x)', 'https://site.test/css/x.css'), R.urlsIn('url("data:image/svg+xml,%3Csvg/%3E")', 'https://site.test/')],
  [['https://site.test/css/a.png', 'https://site.test/b%20(1).png', 'https://site.test/css/c.svg#x'], []]);
check('scrollbar-color: the thumb a line, the track a background', R.scrollbar(mocha, '#cccccc #ffffff', {}), '#3a3b4e #1e1e2e');

// ---- a color shorthand the browser can't write back (a variable in it, a part of it said after it)
check('lost: longhands written with nothing in them (Wikipedia’s fade), not a rule that has its colors',
  [R.lost('content: ""; display: block; background-image: ; background-position-x: ; background-color: ; background-repeat: no-repeat;'), R.lost('border-top-color: ; border-top-width: 0px;'), R.lost('color: red; background-color: blue;'), R.lost('background-repeat: no-repeat;')],
  [true, true, false, false]);
check('rawLost: a shorthand with a variable and a part of it after it, in the stylesheet’s own text',
  ['content:"";background:linear-gradient(rgba(255,255,255,0),var(--background-color-base,#fff));background-repeat:no-repeat', 'border:1px solid var(--l);border-top:0', 'border-color: var(--a); border-top-color: red', '/* a */background: var(--x) /* b */; background-size: cover',
    'background:var(--x)', 'color:var(--z)', 'background:var(--x);color:red', 'background-size:cover;background:var(--x)', 'border-color: var(--a); border-top-width: 2px'].map((b) => R.rawLost(b)),
  [true, true, true, true, false, false, false, false, false]);
check('rawBlocks: a stylesheet’s rules with a variable in them, inside @media too; not comments, a brace in a quote, a rule with rules in it, an @import',
  R.rawBlocks('@charset "utf-8";@import url(x.css);/* .c { color: var(--c) } */.a{color:red}@media (min-width:1px){.w:after{content:"}";background:var(--b);background-repeat:no-repeat}}.q[title="{"]{color:var(--z)}.n{&:hover{color:var(--y)}}'),
  [['.w:after', 'content:"}";background:var(--b);background-repeat:no-repeat'], ['.q[title="{"]', 'color:var(--z)']]);

// ---- a picture that's a preview of a document (40x40, as makeInk and the main process look at them)
{
  const pic = (fn, bgra = false) => { const d = new Uint8ClampedArray(1600 * 4); for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) { const [r, g, b, a = 255] = fn(x, y); const i = (y * 40 + x) * 4; d[i] = bgra ? b : r; d[i + 1] = g; d[i + 2] = bgra ? r : b; d[i + 3] = a; } return d; };
  // a page: white, lines of gray text
  const page = (x, y) => (y > 4 && y % 3 === 0 && x > 4 && x < 34 ? [150, 150, 150] : [255, 255, 255]);
  // Classroom's attachment: a page with a table, its header strong blue, its cells pale blue
  const table = (x, y) => (y < 9 ? [255, 255, 255] : x < 3 || x > 36 ? [255, 255, 255] : y < 15 ? [130, 158, 229] : y % 6 === 0 ? [80, 80, 80] : [201, 218, 248]);
  // a photo: colors everywhere; a product on white: a red shoe filling most of it
  const photo = (x, y) => [(x * 37 + y * 11) % 256, (x * 13 + y * 29) % 256, (x * 7 + y * 41) % 256];
  const shoe = (x, y) => ((x - 20) ** 2 / 360 + (y - 20) ** 2 / 200 < 1 ? [200 + (x % 5) * 8, 30 + y, 40] : [255, 255, 255]);
  const slide = (x, y) => (y > 15 && y < 20 && x > 8 && x < 30 ? [240, 240, 240] : [32, 33, 36]);
  const icon = (x, y) => (Math.abs(x - 20) < 8 && Math.abs(y - 20) < 8 ? [68, 71, 70, 255] : [0, 0, 0, 0]);
  check('paper: a page of text, Classroom’s table (strong blue header, pale cells), read as BGRA too',
    [R.paperOf(pic(page), 200, 260), R.paperOf(pic(table), 158, 105), R.paperOf(pic(table, true), 158, 105, true)], [true, true, true]);
  check('…not: a photo, a red shoe on white, a dark slide, an icon on nothing, a banner (4:1)',
    [R.paperOf(pic(photo), 200, 200), R.paperOf(pic(shoe), 200, 200), R.paperOf(pic(slide), 267, 167), R.paperOf(pic(icon), 100, 100), R.paperOf(pic(page), 800, 200)], [false, false, false, false, false]);
}

console.log(`\nrecolor: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
