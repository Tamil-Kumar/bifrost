// How websites look (src/main/web-styles.js, src/main/web-theme.js, the tab preload's styles), against local
// stand-in sites (pointed at a local server with --host-resolver-rules):
//  · dark mode for every website, turned on in Settings: open tabs darkened at once, a site with a dark theme
//    of its own using it, the color read off the screen;
//  · per site: Alt+Shift+A on the site you're on (its subdomains too), the info popover's switch, Settings'
//    list; Alt+Shift+D for every site; brightness, contrast and sepia over it, on the top page only;
//  · your styles: installed from a link in Settings (variables filled in), there from the page's first paint,
//    only on its site, through a Content-Security-Policy that forbids styles; off and on, edited (a variable),
//    deleted, all at once in open tabs; listed in the site info popover with a switch;
//  · a Stylus backup brought in (the CSS Stylus built, LESS ones too); a .user.css link opened in a tab
//    offering to install it;
//  · a file made for importing into Stylus (Catppuccin's import.json): its LESS styles built here, Catppuccin's
//    library from Bifrost's copy when it can't be downloaded, the CSS a style @imports put in it, Settings
//    saying how far along it is and which couldn't be built; a LESS style's options changed, and it's rebuilt;
//  · your theme on websites, turned on in Settings: Catppuccin's styles built in Bifrost's theme (Frost: its
//    colors and filters; Catppuccin Macchiato: that flavor), at once in open tabs; kept for the next start
//    (styles-themed.json: nothing built again); off, their own options again;
//  · Catppuccin for every site (src/preload/recolor.js), turned on in Settings: a light page that none of your
//    styles is for in Catppuccin's colors, at once and from its first paint (its backgrounds, text, links, lines;
//    its variables, as Bootstrap, shadcn and Tailwind write them; style="", bgcolor, SVG fill; another site's
//    stylesheet; styles its scripts add; a web component's shadow root; a frame, and one it writes itself, as a
//    rich text editor does), each color what Bifrost's color
//    work makes it (tested on its own: tests/unit/recolor.test.mjs); your style for the site over it; a page a
//    style of yours is for left to that style; off for a site in its info popover; in your theme's colors while
//    websites match it (Frost, Latte), Latte for websites told they're light; off, the site's own colors again.
import http from 'node:http';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { launch, reporter, assert, sleep, xinput } from './lib.mjs';

const R = reporter('webstyles');
const HOSTS = ['light.test', 'sub.light.test', 'owndark.test', 'halfdark.test', 'styled.test', 'other.test', 'csp.test', 'ctp.test', 'stylus2.test', 'paint.test', 'cdn.test', 'gsite.test', 'gstatic.test', 'gframe.test', 'classroom.google.test', 'plain.test', 'slow.test', 'big.test', 'saysdark.test', 'go.test', 'onlylight.test', 'ownart.test', 'ytlike.test', 'ogs.google.test', 'rows.test', 'sheet.google.test', 'ctp2.test', 'halfgrad.test', 'sorry.test', 'tiles.test', 'docs.google.test', 'picker.test', 'zones.test'];
const CORE = createRequire(import.meta.url)('../../src/preload/recolor.js');
const CAT = createRequire(import.meta.url)('../../src/shared/catppuccin.js');
const THEMES = createRequire(import.meta.url)('../../src/shared/themes.js');
// A light page as sites write them now (for Catppuccin for every site): variables, Bootstrap's numbers in one,
// shadcn's, Tailwind's, style="", bgcolor, an SVG's fill, another site's stylesheet (through a redirect), a rule its
// script adds, a web component, a frame, and a frame it writes itself; letters with a gradient on them, and a
// select whose arrow is an SVG written into the stylesheet (as Bootstrap's is). Its first script writes down its background before anything of its own was drawn.
const PAINT = `<!doctype html><html><head><meta charset=utf-8><title>Paint</title>
<script>window.__first = getComputedStyle(document.documentElement).backgroundColor;</script>
<link rel=stylesheet href="http://cdn.test/r.css">
<style>
:root { --canvas: #ffffff; --fg: #1f2328; --accent: #0969da; --border: #d1d9e0; --bs-body-bg-rgb: 255, 255, 255; --background: 0 0% 100%; }
body { margin: 0; font: 16px/1.5 sans-serif; background: var(--canvas); color: var(--fg); }
header { background: #f6f8fa; border-bottom: 1px solid var(--border); padding: 12px 20px; }
a { color: var(--accent); }
.err { color: #d1242f; }
.btn { background: #1f883d; color: #fff; border: 0; padding: 6px 14px; }
.alert { background: #ddf4ff; color: #0550ae; padding: 10px; }
.bs { background: rgba(var(--bs-body-bg-rgb), 1); border: 1px solid #dee2e6; }
.shad { background: hsl(var(--background)); }
.tw { --tw-bg-opacity: 1; background-color: rgb(243 244 246 / var(--tw-bg-opacity)); }
.gt { background: linear-gradient(90deg, #ff0080, #7928ca); -webkit-background-clip: text; background-clip: text; color: transparent; }
.form-select { appearance: none; background: #fff url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3e%3cpath fill='none' stroke='%23343a40' stroke-width='2' d='m2 5 6 6 6-6'/%3e%3c/svg%3e") no-repeat right 8px center / 16px 12px; border: 1px solid #dee2e6; padding: 4px 32px 4px 8px; }
</style></head><body>
<header id=hd>Header</header>
<main style="padding:20px">
<p id=tx>Text <a id=ln href="#">a link</a> <span class=err id=er>error</span></p>
<button class=btn id=bt>Button</button>
<div class=alert id=al>Alert</div>
<div class=bs id=bs>Bootstrap</div><div class=shad id=sh>shadcn</div><div class=tw id=tw>Tailwind</div>
<h2 class=gt id=gt>Gradient letters</h2>
<select id=se class=form-select><option>A select, its arrow drawn in SVG</option></select>
<div class=xo id=xo>Another site's stylesheet</div>
<div id=in style="background:#ffeeee;color:#990000">style=""</div>
<table><tr><td bgcolor="#ff6600" id=td>bgcolor</td></tr></table>
<svg width=20 height=20><path id=sv fill="#000" d="M0 0h20v20H0z"/></svg>
<div id=js>CSS-in-JS</div>
<x-card id=wc></x-card>
<iframe id=fr src="http://paint.test/frame" style="width:300px;height:60px"></iframe>
<iframe id=ed style="width:300px;height:60px"></iframe>
</main>
<script>
const ed = document.getElementById('ed').contentDocument;
ed.open(); ed.write('<!doctype html><style>body{background:#ffffff;color:#000000}</style><body contenteditable>A rich text editor</body>'); ed.close();
const st = document.createElement('style'); document.head.append(st);
st.sheet.insertRule('#js { background: #fdecea; color: #611a15; }');
customElements.define('x-card', class extends HTMLElement { constructor() { super(); this.attachShadow({ mode: 'open' }).innerHTML = '<style>p { background: #e7f5ff; color: #1864ab; margin: 0 }</style><p>In a shadow root</p>'; } });
</script></body></html>`;
// A Catppuccin style as Catppuccin writes them (its library @imported from userstyles.catppuccin.com, which these
// tests send nowhere: Bifrost's copy has to do), with CSS of another site's @imported too.
const CTP = `/* ==UserStyle==
@name ctp.test Catppuccin
@namespace bifrost.test/catppuccin
@version 2026.11.01
@preprocessor less
@var select darkFlavor "Dark Flavor" ["latte:Latte", "frappe:Frappé", "macchiato:Macchiato", "mocha:Mocha*"]
@var select accentColor "Accent" ["rosewater:Rosewater", "mauve:Mauve*", "red:Red"]
==/UserStyle== */
@import "https://userstyles.catppuccin.com/lib/lib.less";
@-moz-document domain("ctp.test") {
  @import url("http://ctp.test/extra.css");
  :root { #catppuccin(@darkFlavor); }
  #catppuccin(@flavor) {
    #lib.palette();
    --ctp-accent: @accent;
    body { background: @base !important; }
    a { color: fade(@accent, 80%); }
  }
}`;
// One of Catppuccin's styles as they write them now: a light flavor and a dark one, as the page is told.
const CTP2 = `/* ==UserStyle==
@name ctp2 Catppuccin
@namespace bifrost.test/ctp2
@version 2026.11.01
@preprocessor less
@var select lightFlavor "Light Flavor" ["latte:Latte*", "frappe:Frappé", "macchiato:Macchiato", "mocha:Mocha"]
@var select darkFlavor "Dark Flavor" ["latte:Latte", "frappe:Frappé", "macchiato:Macchiato", "mocha:Mocha*"]
@var select accentColor "Accent" ["mauve:Mauve*", "red:Red"]
==/UserStyle== */
@import "https://userstyles.catppuccin.com/lib/lib.less";
@-moz-document domain("ctp2.test") {
  @media (prefers-color-scheme: light) { :root { #catppuccin(@lightFlavor); } }
  @media (prefers-color-scheme: dark) { :root { #catppuccin(@darkFlavor); } }
  #catppuccin(@flavor) {
    #lib.palette();
    body { background: @base !important; color: @text !important; }
  }
}`;
// Says it has a dark theme and is white, as Classroom: it moves between its own addresses as it loads (as
// Classroom does), and has a picture in its white drawn in light grays (an SVG, as Classroom's).
const SAYSDARK = `<!doctype html><html><head><meta charset=utf-8><title>Says dark</title><meta name="color-scheme" content="light dark">
<script>window.__token = Math.random(); let i = 0; const tm = setInterval(() => { history.replaceState(null, '', '/u/0/h?step=' + (++i)); if (i >= 12) clearInterval(tm); }, 150);</script>
<style>html,body{margin:0;height:100%} body{background:#f8fafd;color:#1f1f1f;font:18px sans-serif} .card{background:#fff;margin:24px;height:640px}</style></head>
<body><div class=card><p>Says it has a dark theme</p></div></body></html>`;
// Says it has a dark theme, whose dark theme doesn't reach its panel's light gradient: its dark theme's light text
// on that.
const HALFGRAD = `<!doctype html><html><head><meta charset=utf-8><title>Half a dark theme, a gradient</title><meta name="color-scheme" content="light dark">
<style>html,body{margin:0;height:100%} body{background:#fff;color:#202124;font:18px sans-serif} @media (prefers-color-scheme: dark){body{background:#1f1f1f;color:#e8eaed}} .panel{background:linear-gradient(#ffffff,#f1f3f4);height:100%;padding:20px;box-sizing:border-box}</style></head>
<body><div class=panel><p>Its dark theme’s light text, on a light gradient</p></div></body></html>`;
// Has a dark theme of its own, and a white panel in it with a picture drawn in light grays (an SVG).
const OWNART = `<!doctype html><html><head><meta charset=utf-8><title>Own dark, white panel</title><meta name="color-scheme" content="dark">
<style>html,body{margin:0;height:100%} body{background:#202030;color:#eee;font:18px sans-serif} .panel{background:#fff;margin:24px;padding:20px;width:400px}</style></head>
<body><div class=panel><svg id=art width="240" height="140"><rect width="240" height="140" fill="#f1f3f4"/><circle cx="120" cy="70" r="50" fill="#e8eaed"/></svg></div><div style="height:600px"></div></body></html>`;
// As YouTube is now: its colors in variables of new names, which a Catppuccin style written for the old ones
// doesn't set (YTLIKE_CTP below).
const YTLIKE = `<!doctype html><html><head><meta charset=utf-8><title>YouTube-like</title>
<style>:root{--new-base:#0f0f0f;--new-raised:#272727;--new-text:#f1f1f1} html{background:var(--new-base)} html,body{margin:0;height:100%} body{color:var(--new-text);font:18px sans-serif} .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;padding:16px} .card{background:var(--new-raised);height:180px}</style></head>
<body><div class=grid>${'<div class=card></div>'.repeat(12)}</div></body></html>`;
const YTLIKE_CTP = `/* ==UserStyle==
@name ytlike.test Catppuccin
@namespace bifrost.test/ytlike
@version 2026.11.01
@preprocessor less
@var select lightFlavor "Light Flavor" ["latte:Latte*", "frappe:Frappé", "macchiato:Macchiato", "mocha:Mocha"]
@var select darkFlavor "Dark Flavor" ["latte:Latte", "frappe:Frappé", "macchiato:Macchiato", "mocha:Mocha*"]
@var select accentColor "Accent" ["mauve:Mauve*", "red:Red"]
==/UserStyle== */
@import "https://userstyles.catppuccin.com/lib/lib.less";
@-moz-document domain("ytlike.test") {
  :root { #catppuccin(@darkFlavor); }
  #catppuccin(@flavor) {
    #lib.palette();
    --old-base: @base;
    --old-text: @text;
  }
}`;
// A page that changes as you use it (as openCaselist's rows open): rows put in with white letters over a picture
// and an icon drawn in SVG, which Catppuccin for every site reads the page's own colors for (with its stylesheets
// out of the way for a moment); and a new canvas for each sheet you switch to, drawn the frame after (as Sheets'
// grid), which records whether it was turned by the next frame.
const ROWS = `<!doctype html><html><head><meta charset=utf-8><title>Rows that open</title>
<style>body{margin:0;background:#ffffff;color:#222222;font:16px sans-serif} .row{padding:12px;border-bottom:1px solid #dddddd} .pic{width:400px;height:100px;background:url(/banner.png) center/cover;position:relative} .pic b{position:absolute;left:12px;bottom:8px;color:#ffffff} .row svg{width:24px;height:24px} canvas{display:block;width:600px;height:300px}</style></head>
<body><div id=rows><div class=row>Round 1</div></div><div id=sheet></div>
<p id=copyme style="color:#222222">fw --- ethics of care <a href="#cite" style="color:#1a0dab">Wellspring 24</a> <span style="background:#fff3cd">mammoths</span></p>
<script>
window.addRow = (i) => { const d = document.createElement('div'); d.className = 'row'; d.innerHTML = '<div class=pic><b id=pt' + i + '>Round ' + i + '</b></div><svg viewBox="0 0 24 24"><path d="M4 4h16v16H4z" fill="#5f6368"/></svg> notes ' + i; document.getElementById('rows').appendChild(d); };
window.newSheet = () => new Promise((done) => {
  const host = document.getElementById('sheet'); host.textContent = '';
  const cv = document.createElement('canvas'); cv.width = 600; cv.height = 300; host.appendChild(cv);
  requestAnimationFrame(() => {
    const g = cv.getContext('2d', { alpha: false });
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 600, 300); g.fillStyle = '#f4cccc'; g.fillRect(200, 0, 150, 300);
    g.strokeStyle = '#e2e2e2'; for (let y = 0; y < 300; y += 21) { g.beginPath(); g.moveTo(0, y); g.lineTo(600, y); g.stroke(); }
    requestAnimationFrame(() => done(cv.hasAttribute('data-bifrost-ink')));
  });
});
</script></body></html>`;
// A sheet's cells drawn on a canvas as Sheets draws them: text in a light lavender on white and in Catppuccin's
// text color on a pale pink fill (as text pasted from a page in Catppuccin's colors), black on white, white on a
// dark blue fill. Big bold letters, to read their pixels.
const SHEETTEXT = `<!doctype html><html><head><meta charset=utf-8><title>A sheet's cells</title><style>body{margin:0;background:#ffffff} canvas{display:block}</style></head>
<body><canvas id=cv width=640 height=400 style="width:640px;height:400px"></canvas>
<script>
const g = document.getElementById('cv').getContext('2d');
window.draw = () => {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 640, 400);
  g.fillStyle = '#f4cccc'; g.fillRect(320, 0, 320, 120);
  g.fillStyle = '#1c4587'; g.fillRect(320, 140, 320, 80);
  g.font = 'bold 44px sans-serif'; g.textBaseline = 'middle';
  g.fillStyle = '#b4befe'; g.fillText('MMMMM', 20, 60);
  g.fillStyle = '#cdd6f4'; g.fillText('MMMMM', 340, 60);
  g.fillStyle = '#000000'; g.fillText('MMMMM', 20, 180);
  g.fillStyle = '#ffffff'; g.fillText('MMMMM', 340, 180);
  return true;
};
draw();
</script></body></html>`;
// Google's account menu, as it is now: a frame from another of Google's sites in every Google page, shown when you
// open it (it has no size until then), a card in light colors. Catppuccin's Google style is for its site, written for
// the menu Google had before (OGS_CTP: a class the menu doesn't have now).
const OGS_MENU = `<!doctype html><html><head><meta charset=utf-8><title>Account menu</title>
<style>html,body{margin:0;background:transparent;color:#1f1f1f;font:16px sans-serif} .card{background:#f0f4f9;border-radius:28px;margin:8px;padding:16px;height:510px} .row{background:#ffffff;border-radius:4px;margin:4px 0;padding:12px;height:52px}</style></head>
<body><div class=card>${'<div class=row>Tamil Kumar</div>'.repeat(6)}</div></body></html>`;
const OGS_PAGE = `<!doctype html><html><head><meta charset=utf-8><title>With the account menu</title>
<style>body{margin:0;background:#ffffff;color:#1f1f1f;font:16px sans-serif} #menu{display:none;position:absolute;right:16px;top:64px;width:420px;height:560px;border:0}</style></head>
<body><p>A page of one of Google's sites</p><iframe id=menu src="http://ogs.google.test/widget/account"></iframe>
<script>setTimeout(() => { document.getElementById('menu').style.display = 'block'; }, 400);</script></body></html>`;
const OGS_CTP = `/* ==UserStyle==
@name ogs.google.test Catppuccin
@namespace bifrost.test/ogs
@version 2026.08.16
@preprocessor less
@var select lightFlavor "Light Flavor" ["latte:Latte*", "frappe:Frappé", "macchiato:Macchiato", "mocha:Mocha"]
@var select darkFlavor "Dark Flavor" ["latte:Latte", "frappe:Frappé", "macchiato:Macchiato", "mocha:Mocha*"]
@var select accentColor "Accent" ["mauve:Mauve*", "red:Red"]
==/UserStyle== */
@import "https://userstyles.catppuccin.com/lib/std/v1.less";
@-moz-document regexp("^https?://(ogs\\\\.)?google\\\\.test.*") {
  body { #catppuccin(@darkFlavor); }
  #catppuccin(@flavor) {
    #lib.palette();
    .nz9sqb { background: @base !important; color: @text !important; }
  }
}`;
// A style of a few lines for many sites (as Catppuccin's for the Shinigami Eyes extension, which names nearly
// every big site): not one that makes a page its own.
// A spreadsheet's grid drawn on a canvas that's there from the start, a while after the page loads (as Sheets
// draws its grid once the spreadsheet is in): whether it's turned around by the second frame after it's drawn.
const LATEGRID = `<!doctype html><html><head><meta charset=utf-8><title>A grid drawn late</title><style>html,body{margin:0;background:#fff} canvas{display:block}</style></head>
<body><canvas id=cv width=800 height=500 style="width:800px;height:500px"></canvas><script>
const s = document.getElementById('cv').getContext('2d', { alpha: false });
window.__turned = undefined;
window.drawGrid = () => {
  window.__turned = undefined;
  window.__drawnIn = document.readyState;
  s.fillStyle = '#ffffff'; s.fillRect(0, 0, 800, 500);
  s.fillStyle = '#000000'; s.font = '15px sans-serif';
  for (let r = 0; r < 20; r++) s.fillText('Row ' + r + ' of the sheet', 10, 20 + r * 22);
  requestAnimationFrame(() => requestAnimationFrame(() => { window.__turned = document.getElementById('cv').getAttribute('data-bifrost-ink'); }));
};
setTimeout(drawGrid, 1200);
</script></body></html>`;
// …and drawn while the page is still coming in (a script that takes a while holds DOMContentLoaded back), as Sheets
// draws its grid long before its page is all in.
const LATEGRID_EARLY = LATEGRID.replace('setTimeout(drawGrid, 1200);', 'setTimeout(drawGrid, 400);').replace('</body>', '<script src="/slow.js"></script></body>');
// As Apple's home page: tiles whose photo is an <img> laid under the text (not the text's background), the photo
// light; a headline, a line and an outlined link over it, a filled button, and a tile of plain text beside it. And
// as Wikipedia's articles: a paragraph beside a photo floated to its right (its box goes on under the photo).
const TILES = `<!doctype html><html><head><meta charset=utf-8><title>Tiles</title><style>
html,body{margin:0;background:#fff;color:#1d1d1f;font:17px sans-serif}
.tile{position:relative;width:900px;height:460px;margin:0 auto 12px;background:#f5f5f7;overflow:hidden}
.media{position:absolute;inset:0} .media img{width:100%;height:100%;object-fit:cover;display:block}
.copy{position:relative;text-align:center;padding-top:36px}
h2{font-size:48px;margin:0;color:#1d1d1f} .sub{margin:6px 0 16px;color:#1d1d1f}
.out{color:#0066cc;border:1px solid #0066cc;border-radius:20px;padding:6px 14px;text-decoration:none}
.fill{background:#0071e3;color:#fff;border-radius:20px;padding:7px 15px;text-decoration:none;margin-right:10px}
.plain{width:900px;margin:0 auto;background:#f5f5f7;padding:20px;box-sizing:border-box}
</style></head><body>
<section class=tile><div class=media><picture><img src="/hero.png" alt=""></picture></div>
<div class=copy><h2 id=th>iPhone</h2><p class=sub id=ts>Meet the most powerful lineup ever.</p><a class=fill id=tf href="#">Learn more</a><a class=out id=to href="#">Shop iPhone</a></div></section>
<div class=plain><p id=tp>Plain text on the page's own gray, beside the tiles.</p></div>
<div class=article style="width:600px;margin:12px auto;background:#fff"><figure style="float:right;margin:0 0 8px 12px"><img src="/hero.png" style="width:360px;height:200px;display:block" alt=""></figure><p id=wp>A <b id=wb>rainbow</b> is an optical phenomenon caused by refraction, internal reflection and dispersion of light in water droplets, resulting in a continuous spectrum of light appearing in the sky.</p></div>
</body></html>`;
// Text Chromium's dark mode turns light where what's behind it stays light or bright: as Hacker News' orange bar
// (a table cell's bgcolor, black links), Purdue's gold buttons (square corners: Chromium keeps the text dark only
// in a rounded box), Amazon's yellow (205 bright by Chromium's count, which it leaves), Apple's tiles (a light photo
// laid under the headline, a link laid over all of the tile, its words for screen readers only, the headline's
// words pointer-events: none, so the link gets the clicks), Microsoft's
// welcome (dark text on a light background picture); and what Chromium turns well itself: black on a strong blue,
// text on the page's white, and a switch's word over the photo on its own white (in a web component, as
// Microsoft's "Business": kept dark, it was dark on the switch Chromium darkened). (/keep-only: the same, saying
// it's only light.)
const KEEP = `<!doctype html><html><head><meta charset=utf-8><title>Keep</title><style>
html,body{margin:0;background:#fff;color:#1d1d1f;font:17px sans-serif}
.bar{width:900px;border-spacing:0;margin:0 auto} .bar td{padding:6px} .bar a{color:#000;text-decoration:none}
.gold{display:inline-block;background:#cfb991;color:#000;padding:10px 22px;margin:12px;font-weight:bold;text-decoration:none}
.blue{display:inline-block;background:#1a73e8;color:#000;padding:10px 22px;margin:12px;text-decoration:none}
.tile{position:relative;width:900px;height:300px;margin:0 auto 12px;overflow:hidden}
.tile img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover}
.tile .copy{position:relative;text-align:center;padding-top:30px;pointer-events:none} .tile h2{font-size:44px;margin:0;color:#1d1d1f}
.cover{position:absolute;left:0;top:0;right:0;bottom:0;z-index:2}
.vh{position:absolute;clip:rect(1px,1px,1px,1px);width:1px;height:1px;overflow:hidden}
.bgpic{width:900px;height:160px;margin:0 auto;background:url(/hero.png) center/cover;padding:24px;box-sizing:border-box}
.bgpic h3{margin:0;font-size:30px;color:#222}
.amz{display:inline-block;background:#ffd814;color:#111;padding:10px 22px;margin:12px;text-decoration:none}
x-pill{color:#2a446f;font-size:18px}
.bubble{width:320px;margin:12px auto;padding:10px;border:3px solid transparent;border-radius:14px;background:linear-gradient(#fff,#fff) padding-box,conic-gradient(#fc413d,#00af57,#3186ff,#ffbe00,#fc413d) border-box;color:#202124}
</style><script>customElements.define('x-pill', class extends HTMLElement { constructor() { super(); this.attachShadow({ mode: 'open' }).innerHTML = '<style>.pill{display:inline-block;margin-top:12px;background:#fff;border-radius:16px;padding:6px 14px}</style><div class=pill><slot></slot></div>'; } });</script></head><body>
<table class=bar><tr><td bgcolor="#ff6600"><b><a id=kn href="#">Hacker News</a></b> <a href="#">new</a> | <a href="#">past</a></td></tr></table>
<a class=gold id=kg href="#">Apply Now</a><a class=blue id=kb href="#">On blue</a><a class=amz id=ky href="#">Sign in</a>
<section class=tile><img src="/hero.png" alt=""><div class=copy><h2 id=kt>iPhone</h2><x-pill id=kx>Business</x-pill></div><a class=cover href="#"><span class=vh>Learn more about iPhone</span></a></section>
<div class=bgpic><h3 id=kp>Hi there, welcome</h3></div>
<p id=kw style="width:900px;margin:12px auto">Plain text on the page's white.</p>
<div class=bubble><span id=kc>Hi there, what brings you here today?</span></div>
</body></html>`;
// Logos bigger than an icon (Chromium's dark mode leaves their colors as they are): Stack Overflow's (an SVG, its
// words in currentColor, near black, an orange mark), Google Workspace's (an SVG picture, Google's colors and gray
// words), Purdue's (an SVG picture, its words in no color of their own, black; its gold and gray by classes), BBC's (white blocks and a white menu icon on a bar that's dark by a gradient laid under them, a white
// menu icon on one dark by its ::before, white blocks on one dark of its own, a white menu icon on a white button,
// as BBC's page has it for a dark theme); a black icon (Chromium turns that itself), a badge (white letters on a
// black shape: they show) and Notion's logo (a black N on a white tile, an icon's size, the tile fill="#fff" and the
// N and the tile's edge in currentColor, as Notion's is: Chromium turns both white).
const LOGOS = `<!doctype html><html><head><meta charset=utf-8><title>Logos</title><style>
html,body{margin:0;background:#fff;color:#232629;font:16px sans-serif}
header{display:flex;align-items:center;gap:24px;height:64px;padding:0 20px;border-bottom:1px solid #ddd}
.so{color:#0c0d0e}
.nlogo{fill:currentColor;color:rgba(0,0,0,.95)}
.npm path{stroke:#f7f7f7}
.bar{position:relative;height:60px;margin:10px 20px;padding:10px 20px;box-sizing:border-box}
.bar .back{position:absolute;left:0;top:0;right:0;bottom:0;background:linear-gradient(#111,#111)}
.bar svg{position:relative}
.solid{background:#000;height:60px;margin:10px 20px;padding:10px 20px;box-sizing:border-box}
.pbar{position:relative;height:60px;margin:10px 20px;padding:10px 20px;box-sizing:border-box}
.pbar::before{content:'';position:absolute;left:0;top:0;right:0;bottom:0;background:#111}
.pbar svg{position:relative}
</style></head><body>
<header>
<svg id=lso class=so width=175 height=22 viewBox="0 0 175 22"><rect width=22 height=22 fill="#f48024"/><path fill="currentColor" d="M30 2h140v18H30z"/></svg>
<img id=lws src="/wslogo.svg" width=150 height=24 alt=""> <img id=lpu src="/pulogo.svg" width=124 height=22 alt="">
<svg id=lic width=24 height=24 viewBox="0 0 24 24"><path d="M3 5h18v14H3z" fill="#000"/></svg>
<svg id=lbadge width=120 height=30 viewBox="0 0 120 30"><rect width=120 height=30 rx=4 fill="#000"/><text x=60 y=21 font-size=16 text-anchor=middle fill="#fff" font-family=sans-serif>BADGE</text></svg>
<svg id=lnotion class=nlogo width=32 height=33 viewBox="0 0 32 33" fill="none"><rect x=1.5 y=1.5 width=29 height=30 rx=6 fill="#fff"/><path fill-rule=evenodd d="M0 6a6 6 0 0 1 6-6h20a6 6 0 0 1 6 6v21a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6zm3 0v21a3 3 0 0 0 3 3h20a3 3 0 0 0 3-3V6a3 3 0 0 0-3-3H6a3 3 0 0 0-3 3zM9 8h4l6 10V8h4v16h-4l-6-10v10H9z"/></svg>
<svg id=lkhan width=150 height=28 viewBox="0 0 150 28"><path d="M14 0l12 7v14l-12 7-12-7V7z" fill="#000"/><path d="M11 8h6v12h-6z" fill="#fff"/><path d="M34 6h4v16h-4zM42 6h4v16h-4zM50 6h96v16H50z" fill="#21242c"/></svg>
<button id=lbtn style="background:#fff;border:0;padding:4px"><svg id=lbmenu width=40 height=30 viewBox="0 0 40 30"><path d="M4 4h32v4H4zm0 9h32v4H4zm0 9h32v4H4z" fill="#fff"/></svg></button>
</header>
<div style="padding:10px 20px;display:flex;gap:24px;align-items:center"><img id=llock src="/lockup.png" width=180 height=30 alt=""><picture style="display:flex"><source srcset="/lockup.gif" type="image/gif"><img id=llockg src="/lockup.gif" width=180 height=30 alt=""></picture><svg id=lnpm class=npm width=70 height=22 viewBox="0 0 780 250"><path fill="#231F20" d="M240,250h100v-50h100V0H240V250z M340,50h50v100h-50V50z M480,0v200h100V50h50v150h50V50h50v150h50V0H480z M0,200h100V50h50v150h50V0H0V200z"/></svg></div>
<div class=bar><div class=back></div><svg id=lmenu width=40 height=30 viewBox="0 0 40 30"><path d="M4 4h32v4H4zm0 9h32v4H4zm0 9h32v4H4z" fill="#fff"/></svg> <svg id=lbbc width=140 height=40 viewBox="0 0 140 40"><rect width=40 height=40 fill="#fff"/><rect x=50 width=40 height=40 fill="#fff"/><rect x=100 width=40 height=40 fill="#fff"/></svg></div>
<div class=pbar><svg id=lpmenu width=40 height=30 viewBox="0 0 40 30"><path d="M4 4h32v4H4zm0 9h32v4H4zm0 9h32v4H4z" fill="#fff"/></svg></div>
<div class=solid><svg id=lsolid width=140 height=40 viewBox="0 0 140 40"><rect width=40 height=40 fill="#fff"/><rect x=50 width=40 height=40 fill="#fff"/><rect x=100 width=40 height=40 fill="#fff"/></svg></div>
</body></html>`;
// (Purdue's: its words say no color, black; its gold and gray by classes in a <style>)
const PULOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 248 45"><defs><style>.g{fill:#9d9795;}.o{fill:#cfb991;}</style></defs><path class="o" d="M0 0h40v45H0z"/><path d="M60 2h188v24H60z"/><path class="g" d="M60 32h188v10H60z"/></svg>';
const WSLOGO = '<svg xmlns="http://www.w3.org/2000/svg" width="150" height="24" viewBox="0 0 150 24"><rect width="12" height="24" fill="#4285f4"/><rect x="14" width="12" height="24" fill="#ea4335"/><rect x="28" width="12" height="24" fill="#fbbc04"/><rect x="42" width="12" height="24" fill="#34a853"/><rect x="60" y="4" width="90" height="16" fill="#5f6368"/></svg>';
// As Docs' "Open a file" picker: a frame of the page's own site with an address of its own, put in a dialog after
// the page has loaded and reached into (its window) before it's loaded. Chromium then gives the page it loads the
// frame's first window, about:blank's, and runs none of Bifrost's script in it.
const PICKER = `<!doctype html><html><head><meta charset=utf-8><style>
:root{--surface:#e9eef6;--on-surface:#1f1f1f;--outline:#747775;--primary:#0b57d0}
html,body{margin:0;height:100%}
body{background:var(--surface);color:var(--on-surface);font:16px sans-serif}
.title{font-size:28px;padding:20px 40px} .tabs{display:flex;gap:30px;padding:0 40px;border-bottom:1px solid #c4c7c5}
.on{color:var(--primary);border-bottom:3px solid var(--primary)}
.drop{margin:20px;height:200px;border:2px dashed var(--outline);border-radius:16px;display:grid;place-items:center}
</style></head><body><div class=title>Open a file</div><div class=tabs><span>Recent</span><span>My Drive</span><span class=on>Upload</span></div><div class=drop>Drag a file here</div></body></html>`;
const PICKER_DOC = `<!doctype html><html><head><meta charset=utf-8><title>Doc</title><style>
body{margin:0;background:#f9fbfd;color:#1f1f1f;font:15px sans-serif}
.page{background:#fff;margin:20px 60px;height:500px;padding:30px}
.scrim{position:fixed;left:0;top:0;right:0;bottom:0;background:rgba(0,0,0,.4)}
.dialog{position:fixed;left:80px;top:60px;width:700px;height:420px;border-radius:28px;overflow:hidden;background:#fff}
.dialog iframe{border:0;width:100%;height:100%}
</style></head><body><div class=page>Some text in the document</div>
<script>setTimeout(() => { const s = document.createElement('div'); s.className = 'scrim'; document.body.appendChild(s); const d = document.createElement('div'); d.className = 'dialog'; const f = document.createElement('iframe'); f.src = '/picker?protocol=gadgets'; f.id = 'pk'; d.appendChild(f); document.body.appendChild(d); try { f.contentWindow.name = 'pk'; void f.contentDocument.body; } catch (e) {} }, 600);</script>
</body></html>`;
// Colors a page registers (@property) and uses as they start: their initial-value, never set.
const PROP = `<!doctype html><html><head><meta charset=utf-8><title>Registered</title><style>
@property --card { syntax: '<color>'; inherits: true; initial-value: #f1f3f4; }
@property --ink { syntax: '<color>'; inherits: true; initial-value: #202124; }
body{margin:0;background:#fff;color:#202124;font:16px sans-serif}
#prop{background:var(--card);color:var(--ink);width:400px;height:120px;margin:20px;padding:10px}
</style></head><body><div id=prop>Registered colors</div></body></html>`;
// Rules a later rule of the same weight partly undoes (a border's width or style, a sprite's offset, an outline's
// or underline's line), some with variables in them, one in style="": Bifrost's copy of the earlier shorthand,
// after the page's stylesheets, set them back (Gmail's toolbar buttons got borders in the text's color).
const CASC = `<!doctype html><html><head><meta charset=utf-8><title>Cascade</title><style>
:root{--line:#dadce0;--bw:1px;--bc:#d0d7de;--spr:url(http://gstatic.test/icon.png);--card:#ffffff}
body{margin:20px;background:#fff;color:#202124;font:16px sans-serif}
.btn{border:1px solid;border-radius:2px;color:#444;padding:6px;display:inline-block;margin:6px}
.btn{border-width:0}
.btn2{border:2px solid #dadce0;display:inline-block;padding:6px;margin:6px}
.btn2{border-style:none}
.ic{width:20px;height:20px;display:inline-block;background:url(http://gstatic.test/icon.png) no-repeat;margin:6px}
.ic{background-position:-20px 0}
.ol{outline:2px solid #444;display:inline-block;padding:6px;margin:6px}
.ol{outline-style:none}
.ul{text-decoration:underline solid #444;display:inline-block;margin:6px}
.ul{text-decoration-line:none}
.btn3{border:1px solid var(--line);display:inline-block;padding:6px;margin:6px}
.btn3{border-width:0}
.btn4{border:1px solid #dadce0;display:inline-block;padding:6px;margin:6px}
.off{border:none}
.btn5{border:var(--bw) solid var(--bc);display:inline-block;padding:6px;margin:6px}
.inv{border:0}
.btn6{border:1px solid var(--bc);display:inline-block;padding:6px;margin:6px}
.ic2{width:20px;height:20px;display:inline-block;background:var(--spr) no-repeat;margin:6px}
.ic2{background-position:-20px 0}
.card{background:var(--card);padding:6px;margin:6px;display:inline-block}
.fade:after{content:'';display:block;height:16px;background:linear-gradient(rgba(255,255,255,0),var(--card,#fff));background-repeat:no-repeat}
.bx{background:var(--card);background-size:100% 100%;padding:6px;margin:6px;display:inline-block}
</style><link rel=stylesheet href="/casc.css"></head><body>
<div class=btn id=b1>One</div><div class=btn2 id=b2>Two</div><span class=ic id=i1></span><div class=ol id=o1>Outlined</div><div class=ul id=u1>Underlined</div>
<div class=btn3 id=b3>Three</div><div class="btn4 off" id=b4>Four</div><div class="btn5 inv" id=b5>Five</div><div class=btn6 id=b6>Six</div>
<span class=ic2 id=i2></span><div class=card id=c1>Card</div>
<div id=n1 style="border:1px solid var(--bc);display:inline-block;padding:6px">Inline</div>
<div class=fade id=f1>Fade</div><div class=bx id=x1>Box</div><div class=bx2 id=x2>Box from a file</div>
</body></html>`;
// As Google's "unusual traffic" page: its text in the page's own black, and a Catppuccin style for the site that
// sets its background and not its text (SORRY_CTP).
const SORRY = `<!doctype html><html><head><meta charset=utf-8><title>Unusual traffic</title><style>body{background:#fff;color:#222;font:16px sans-serif;margin:24px} a{color:#1a0dab}</style></head>
<body><h3 id=h>About this page</h3><p id=p>Our systems have detected unusual traffic from your computer network.</p><p>This page checks to see if it's really you sending the requests, and not a robot.</p><p><a href="#">Why did this happen?</a></p>
<p>IP address: 192.0.2.1</p><p>Time: 2026-12-05T19:00:07Z</p><p>URL: http://sorry.test/search?q=catppuccin</p></body></html>`;
const SORRY_CTP = `/* ==UserStyle==
@name sorry.test Catppuccin
@namespace bifrost.test/sorry
@version 2026.11.01
@preprocessor less
@var select lightFlavor "Light Flavor" ["latte:Latte*", "frappe:Frappé", "macchiato:Macchiato", "mocha:Mocha"]
@var select darkFlavor "Dark Flavor" ["latte:Latte", "frappe:Frappé", "macchiato:Macchiato", "mocha:Mocha*"]
@var select accentColor "Accent" ["mauve:Mauve*", "red:Red"]
==/UserStyle== */
@import "https://userstyles.catppuccin.com/lib/lib.less";
@-moz-document domain("sorry.test") {
  @media (prefers-color-scheme: light) { :root { #catppuccin(@lightFlavor); } }
  @media (prefers-color-scheme: dark) { :root { #catppuccin(@darkFlavor); } }
  #catppuccin(@flavor) {
    #lib.palette();
    body { background: @base !important; }
  }
}`;
const BROAD = `/* ==UserStyle==
@name Broad test
@namespace bifrost.test/broad
@version 1.0.0
==/UserStyle== */
@-moz-document domain("a1.test"), domain("a2.test"), domain("a3.test"), domain("a4.test"), domain("a5.test"), domain("a6.test"), domain("a7.test"), domain("paint.test") { .shinigami-label { color: red } }`;
// A page that writes down, from a script at the top of its head, what its root looked like before anything
// of its own was drawn (a style there from the first paint already shows in it).
const page = (title, extra = '', body = '') => `<!doctype html><html><head><meta charset=utf-8><title>${title}</title>
<script>window.__first = getComputedStyle(document.documentElement).getPropertyValue('--styled').trim() + '|' + getComputedStyle(document.documentElement).backgroundColor;</script>
${extra}<style>html,body{margin:0;height:100%} body{background:#ffffff;color:#000000;font:18px sans-serif}</style></head>
<body><p style="padding:20px">${title}</p>${body}</body></html>`;
const STYLE = (color) => `/* ==UserStyle==
@name Styled test
@namespace bifrost.test
@version 1.0.${color === '#3355ff' ? '0' : '1'}
@description For the tests
@var color bg "Background" ${color}
==/UserStyle== */
@-moz-document domain("styled.test"), domain("csp.test") {
  :root { --styled: yes; background: var(--bg) !important; }
  body { background: var(--bg) !important; }
}`;
// A LESS style with an option (for Stylus 2's backup, which saves such a style without the CSS it built).
const STYLUS2 = `/* ==UserStyle==
@name Stylus 2 test
@namespace bifrost.test/stylus2
@version 1.0.0
@preprocessor less
@var select tone "Tone" ["dark:Dark*", "light:Light"]
==/UserStyle== */
@-moz-document domain("stylus2.test") {
  body when (@tone = dark) { background: #101820 !important; }
  body when (@tone = light) { background: #f0f4f8 !important; }
}`;
// A page built the way Google builds theirs (for dark mode and Catppuccin for every site): icons as black glyphs
// in pictures from another site (a sprite as a background, <img>s: a PNG, an SVG), icons drawn as masks over
// their background-color (in the same rule, and in another), a logo (a colored PNG, an inline SVG in Google's
// four colors), a photo, a file icon in one color with white on it, a banner with white letters over a picture,
// a page drawn on a canvas (white paper, as Docs did, and black ink on nothing, as it does), a frame from
// another site, and white letters on a strong blue.
// (pictures: PNGs made here, RGBA)
function png(w, h, fn) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set(fn(x, y), y * (w * 4 + 1) + 1 + x * 4);
  const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, 'ascii'); data.copy(b, 8); b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
// A GIF (as a picture the main process can't read stands for one: WebP, as Google's image server gives Drive's
// lockup): up to 127 colors and see-through, each pixel a code of its own (LZW kept from growing).
function gif(w, h, fn) {
  const colors = [[0, 0, 0]], index = new Map(), px = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, g, b, a] = fn(x, y);
    if (a < 128) { px.push(0); continue; }
    const k = (r << 16) | (g << 8) | b;
    if (!index.has(k)) { index.set(k, colors.length); colors.push([r, g, b]); }
    px.push(index.get(k));
  }
  const table = Buffer.alloc(128 * 3);
  colors.slice(0, 128).forEach((c, i) => table.set(c, i * 3));
  const codes = [];
  for (let i = 0; i < px.length; i++) { if (i % 120 === 0) codes.push(128); codes.push(px[i]); }
  codes.push(129);
  const bytes = [];
  let acc = 0, bits = 0;
  for (const c of codes) { acc |= c << bits; bits += 8; while (bits >= 8) { bytes.push(acc & 255); acc >>>= 8; bits -= 8; } }
  if (bits) bytes.push(acc & 255);
  const blocks = [];
  for (let i = 0; i < bytes.length; i += 255) { const part = bytes.slice(i, i + 255); blocks.push(part.length, ...part); }
  const head = Buffer.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, w & 255, w >> 8, h & 255, h >> 8, 0xf6, 0, 0]);
  const gce = Buffer.from([0x21, 0xf9, 4, 1, 0, 0, 0, 0]);
  const desc = Buffer.from([0x2c, 0, 0, 0, 0, w & 255, w >> 8, h & 255, h >> 8, 0]);
  return Buffer.concat([head, table, gce, desc, Buffer.from([7, ...blocks, 0, 0x3b])]);
}
const PICS = {
  '/icon.png': png(24, 24, (x, y) => ((y > 5 && y < 9) || (y > 11 && y < 14) || (y > 16 && y < 19) ? [0, 0, 0, 255] : [0, 0, 0, 0])),
  '/logo.png': png(60, 20, (x) => (x < 15 ? [66, 133, 244, 255] : x < 30 ? [234, 67, 53, 255] : x < 45 ? [251, 188, 5, 255] : [52, 168, 83, 255]).map((v, i) => (i === 3 && x % 15 > 11 ? 0 : v))),
  '/photo.png': png(60, 40, (x, y) => [120 + x * 2, 80 + y * 3, 200 - x, 255]),
  '/banner.png': png(400, 100, (x, y) => [25 + (x % 40), 90 + (y % 30), 200, 255]),
  // a preview of a document, as Drive makes them: a white page, gray lines of text, a table (its header strong
  // blue, its cells pale blue); and a photo the same size
  '/doc.png': png(316, 210, (x, y) => (x < 16 || x > 300 ? [255, 255, 255, 255] : y < 60 ? (y > 20 && y % 8 < 2 && x < 250 ? [120, 120, 120, 255] : [255, 255, 255, 255]) : y < 80 ? [130, 158, 229, 255] : y % 24 < 2 ? [90, 90, 90, 255] : y % 24 > 9 && y % 24 < 12 && x % 100 < 60 ? [60, 60, 60, 255] : [201, 218, 248, 255])),
  // a light product photo, as Apple's: a pale gray all over, a darker shape in the middle
  '/hero.png': png(300, 160, (x, y) => (Math.hypot(x - 150, y - 110) < 30 ? [120, 30, 50, 255] : [245, 245, 247, 255])),
  '/photo2.png': png(316, 210, (x, y) => [(x * 3 + y) % 200 + 40, (y * 2 + 60) % 220, (x + y * 3) % 180 + 50, 255]),
  // a lockup, as Google's for its products: its mark in blue, its name beside it in Google's gray, on nothing
  '/lockup.png': png(720, 120, (x, y) => (x < 100 && y > 10 && y < 110 ? [66, 133, 244, 255] : x > 140 && x % 30 < 18 && y > 30 && y < 90 ? [95, 99, 104, 255] : [0, 0, 0, 0])),
  // …and the same in a picture only the page can read (a GIF standing for WebP)
  '/lockup.gif': gif(720, 120, (x, y) => (x < 100 && y > 10 && y < 110 ? [66, 133, 244, 255] : x > 140 && x % 30 < 18 && y > 30 && y < 90 ? [95, 99, 104, 255] : [0, 0, 0, 0])),
  // a product's photo, as Amazon's: white all over, a black device in the middle
  '/product.png': png(160, 160, (x, y) => (Math.abs(x - 80) < 30 && Math.abs(y - 80) < 50 ? [17, 17, 17, 255] : [255, 255, 255, 255])),
};
// Classroom's page: a rounded corner drawn by an SVG in the page's own white over the card's corner (Chromium's
// dark mode leaves an SVG's colors), previews of the assignment's documents (pictures from another site, one from
// this site, one as a background), a photo, a gray icon and a white one on a blue button drawn as inline SVGs,
// and an icon drawn as a mask in a toolbar shown a moment after the page (as Docs' is).
const CROOM = `<!doctype html><html><head><meta charset=utf-8><title>Classroom-like</title><style>
body { margin: 0; background: #f8fafd; color: #1f1f1f; font: 14px sans-serif; }
.nav { position: fixed; left: 0; top: 0; bottom: 0; width: 80px; background: #f8fafd; }
.main { margin-left: 80px; padding-top: 40px; position: relative; }
.corner { position: absolute; left: 0; top: 40px; width: 48px; height: 48px; }
.card { background: #ffffff; min-height: 640px; padding: 24px 24px 24px 56px; }
h1 { margin: 0 0 12px; font-size: 26px; font-weight: 400; }
.att { display: flex; gap: 16px; margin: 12px 0; }
.att img, .att .thumb { width: 121px; height: 82px; display: block; object-fit: cover; }
.att .card2 { border: 1px solid #c4c7c5; border-radius: 12px; overflow: hidden; height: 80px; }
.thumb { background: url(http://gstatic.test/doc.png) center / cover; }
.ico { width: 24px; height: 24px; display: block; }
.btn { background: #1a73e8; border-radius: 4px; padding: 6px; display: inline-block; }
.tb { margin-top: 12px; }
.ti { width: 20px; height: 20px; -webkit-mask: url(http://gstatic.test/icon.svg) center / 20px no-repeat; background-color: #444746; display: inline-block; }
</style></head><body><div class=nav></div><div class=main>
<svg class=corner id=corner viewBox="0 0 48 48"><path d="M0 0H48A48 48 0 0 0 0 48Z" fill="#f8fafd"/></svg>
<div class=card>
<h1>11/13: 3.7 Reading Focus &amp; Quiz</h1>
<div class=att><div class=card2><img id=docx src="http://gstatic.test/doc.png"></div><img id=docs src="/doc.png"><div class=thumb id=thumb></div><img id=photo2 src="http://gstatic.test/photo2.png"></div>
<svg class=ico id=sv viewBox="0 0 24 24"><path d="M3 5h18v3H3zm0 6h18v3H3z" fill="#444746"/></svg>
<span class=btn id=btn><svg class=ico id=check viewBox="0 0 24 24"><path d="M9 16l-4-4 1.4-1.4L9 13.2l8.6-8.6L19 6z" fill="#ffffff"/></svg></span>
<div class=tb id=later style="display:none"><div class=ti id=ti>&nbsp;</div></div>
</div></div>
<script>setTimeout(() => { document.getElementById('later').style.display = 'block'; }, 2500);</script>
</body></html>`;
const ICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M3 5h18v3H3zm0 6h18v3H3zm0 6h18v3H3z"/></svg>';
const GSITE = `<!doctype html><html><head><meta charset=utf-8><title>Google-like</title><style>
body { margin: 0; background: #f8fafd; color: #1f1f1f; font: 14px sans-serif; }
.ic { width: 24px; height: 24px; background: url(http://gstatic.test/icon.png) no-repeat; display: inline-block; }
.mi { width: 24px; height: 24px; -webkit-mask: url(http://gstatic.test/icon.svg) center / 24px no-repeat; background-color: #444746; display: inline-block; }
.m2 { width: 24px; height: 24px; -webkit-mask: url(http://gstatic.test/icon.svg) center / 24px no-repeat; display: inline-block; }
#mask2 { background-color: #444746; }
.banner { width: 400px; height: 100px; background: url(/banner.png) center / cover; position: relative; }
.banner h1 { position: absolute; left: 16px; bottom: 8px; margin: 0; color: #fff; font-size: 26px; }
.chip { background: #1a73e8; color: #fff; padding: 4px 10px; }
canvas, iframe { display: block; margin: 8px 0; }
/* SpeechDrop's file cards: a page icon in the header's corner, the file's name over the header in black */
.fh { width: 220px; height: 149px; background: #fff url(http://gstatic.test/icon.svg) no-repeat right bottom; background-size: 100px 95px; }
.fh > h3 { margin: 0; color: black; }
/* a picture its own size, all of the element */
.b2 { width: 400px; height: 100px; background: url(/banner.png) no-repeat; }
.b2 h2 { margin: 0; color: #fff; }
</style></head><body>
<div style="padding:8px"><span class=ic id=sprite></span> <img id=pic src="http://gstatic.test/icon.png" width=24 height=24> <img id=svgimg src="http://gstatic.test/icon.svg" width=24 height=24>
<img id=logo src="http://gstatic.test/logo.png" width=60 height=20> <img id=photo src="http://gstatic.test/photo.png" width=60 height=40> <img id=lockup src="http://gstatic.test/lockup.png" width=240 height=40> <img id=lockgif src="http://gstatic.test/lockup.gif" width=240 height=40>
<span class=mi id=mask></span> <span class=m2 id=mask2></span> <span class=mi id=mask3>&nbsp;</span>
<svg id=glogo width=60 height=20 viewBox="0 0 60 20"><rect width=15 height=20 fill="#4285F4"/><rect x=15 width=15 height=20 fill="#EA4335"/><rect x=30 width=15 height=20 fill="#FBBC05"/><rect x=45 width=15 height=20 fill="#34A853"/></svg>
<svg id=duo width=20 height=20 viewBox="0 0 20 20"><rect width=20 height=20 rx=2 fill="#4285f4"/><rect id=duoline x=4 y=8 width=12 height=3 fill="#fff"/></svg>
<span class=chip id=chip>Joined</span></div>
<div style="display:flex;flex-wrap:wrap;gap:0 12px;align-items:flex-start;max-width:1000px">
<div class=banner id=banner><h1 id=bt>CS 37300 Data Mining</h1></div>
<div class=b2 id=b2><h2 id=b2t>Unit 3: Stoichiometry</h2></div>
<canvas id=paper width=400 height=160></canvas>
<canvas id=ink width=400 height=160></canvas>
<canvas id=sheet width=400 height=160></canvas>
<div class=fh id=fh><h3 id=fht>Aff 1AC - Round 3.docx</h3></div>
<iframe id=xf src="http://gframe.test/" style="width:300px;height:80px;border:0"></iframe>
</div>
<script>
for (const [id, white] of [['paper', true], ['ink', false]]) {
  const c = document.getElementById(id).getContext('2d');
  if (white) { c.fillStyle = '#ffffff'; c.fillRect(0, 0, 400, 160); }
  c.fillStyle = '#000000'; c.font = 'bold 22px sans-serif';
  for (let i = 0; i < 5; i++) c.fillText('Lab report: titration, page ' + (i + 1), 10, 28 + i * 28);
}
// (as Sheets draws its grid: a canvas with no see-through, black where it isn't drawn yet, drawn a piece at a time;
// a column filled light red, the header of the column you're in blue)
const s = document.getElementById('sheet').getContext('2d', { alpha: false });
setTimeout(() => { s.fillStyle = '#ffffff'; s.fillRect(0, 0, 200, 160); }, 300);
setTimeout(() => {
  s.fillStyle = '#ffffff'; s.fillRect(0, 0, 400, 160);
  s.fillStyle = '#d3e3fd'; s.fillRect(100, 0, 100, 20);
  s.fillStyle = '#f4cccc'; s.fillRect(300, 20, 100, 140);
  s.strokeStyle = '#e1e1e1';
  for (let x = 0; x < 400; x += 100) { s.beginPath(); s.moveTo(x + 0.5, 0); s.lineTo(x + 0.5, 160); s.stroke(); }
  for (let y = 20; y < 160; y += 20) { s.beginPath(); s.moveTo(0, y + 0.5); s.lineTo(400, y + 0.5); s.stroke(); }
  s.fillStyle = '#000000'; s.font = 'bold 15px sans-serif';
  [['Name', 'Lab 1', 'Lab 2', 'Late?'], ['Ana', '92', '88', 'no'], ['Ben', '75', '81', 'yes'], ['Chloe', '98', '95', 'no']].forEach((row, r) => row.forEach((v, i) => s.fillText(v, i * 100 + 6, 36 + r * 20)));
}, 1800);
</script></body></html>`;
// Google Docs' toolbar and caret: icons from a sheet of icons in SVG as Google's is (glyphs in its dark gray
// #444746, one in black without saying, one white, a few in colors: a product's icon, Google's four), drawn as a
// background by the element and by its ::before, and as Docs draws its own: the element is the picture (content:
// url()), as big as the sheet, in a box an icon's size; and what a ::before draws so; from a sheet in PNG (gray
// glyphs, one in colors);
// Docs' caret, a border whose color is in style="" (black; a collaborator's blue).
const G = '#444746';
const glyphAt = (y, d, fill = ` fill="${G}"`) => `<svg y="${y}" width="24" height="24" viewBox="0 0 24 24"><path${fill} d="${d}"/></svg>`;
const SHEET_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="240" viewBox="0 0 24 240">' +
  glyphAt(192, 'M5 5h14v14H5z') + glyphAt(216, 'M12 3l9 18H3z') +
  glyphAt(0, 'M6 4h7a4 4 0 0 1 0 8H6zm0 8h8a4 4 0 0 1 0 8H6z') +
  glyphAt(24, 'M10 4h8v3h-3l-3 10h3v3H7v-3h3l3-10h-3z') +
  glyphAt(48, 'M6 3h3v8a3 3 0 0 0 6 0V3h3v8a6 6 0 0 1-12 0zM5 19h14v2H5z') +
  `<svg y="72" width="24" height="24" viewBox="0 0 24 24"><path fill="#00832d" d="M4 6h8v6H4z"/><path fill="#0066da" d="M4 12h8v6H4z"/><path fill="#e94235" d="M12 6h4v6h-4z"/><path fill="#2684fc" d="M12 12h4v6h-4z"/><path fill="#ffba00" d="M16 9l4-3v12l-4-3z"/></svg>` +
  glyphAt(96, 'M7 11h10v2H7z', ' fill="#fff"') +
  glyphAt(120, 'M3 5h18v2H3zm0 6h18v2H3zm0 6h12v2H3z') +
  glyphAt(144, 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm0 3v5l4 2-1 1.5-5-2.5V7z') +
  glyphAt(168, 'M4 4h16v16H4z', '') + '</svg>';
PICS['/sheet.png'] = png(24, 96, (x, y) => {
  const cell = Math.floor(y / 24), yy = y % 24;
  if (cell < 3) return yy > 5 && yy < 19 && x > 5 && x < 19 && (x + yy + cell) % 5 < 3 ? [0x44, 0x47, 0x46, 255] : [0, 0, 0, 0];
  if (yy < 4 || yy > 19 || x < 3 || x > 20) return [0, 0, 0, 0];
  return x < 7 ? [66, 133, 244, 255] : x < 11 ? [234, 67, 53, 255] : x < 15 ? [251, 188, 5, 255] : [52, 168, 83, 255];
});
const DOCSLIKE = `<!doctype html><html><head><meta charset=utf-8><title>Docs-like</title><style>
body { margin: 0; background: #f9fbfd; color: #1f1f1f; font: 14px sans-serif; }
.bar { background: #edf2fa; height: 40px; display: flex; align-items: center; gap: 10px; padding: 0 12px; margin: 8px; border-radius: 20px; }
.i { width: 24px; height: 24px; display: inline-block; background: url(http://gstatic.test/sheet.svg) no-repeat; }
.ib::before { content: ''; display: block; width: 24px; height: 24px; background: url(http://gstatic.test/sheet.svg) no-repeat 0 -144px; }
.docs-icon { display: inline-block; width: 24px; height: 24px; overflow: hidden; position: relative; }
.docs-icon-img { position: absolute; left: 0; top: -120px; content: url(http://gstatic.test/sheet.svg); }
.cb { position: absolute; left: 0; top: -48px; }
.cb::before { content: url(http://gstatic.test/sheet.svg); display: block; }
.p { width: 24px; height: 24px; display: inline-block; background: url(http://gstatic.test/sheet.png) no-repeat; }
#bold { background-position: 0 0; } #italic { background-position: 0 -24px; } #under { background-position: 0 -48px; } #meet { background-position: 0 -72px; } #list { background-position: 0 -120px; } #plain { background-position: 0 -168px; }
#p1 { background-position: 0 0; } #p2 { background-position: 0 -24px; } #p4 { background-position: 0 -72px; }
.page { background: #fff; margin: 16px 40px; height: 160px; position: relative; padding: 40px; font: 15px Arial; }
.kix-cursor { position: absolute; z-index: 27; }
.kix-cursor-caret { position: absolute; width: 0px; border-left: 2px solid; }
</style></head><body>
<div class=bar><span class=i id=bold></span><span class=i id=italic></span><span class=i id=under></span><span class=i id=list></span><span class=ib id=hist></span><span class=docs-icon id=print><span class=docs-icon-img id=printimg></span></span><span class=docs-icon id=find><span class=cb id=findimg></span></span><span class=i id=plain></span><span class=i id=meet></span><span class=p id=p1></span><span class=p id=p2></span><span class=p id=p4></span><span id=font>Arial</span></div>
<div class=page>Some text in the document
<div class=kix-cursor style="left: 60px; top: 70px"><div class=kix-cursor-caret id=caret style="border-color: rgb(0, 0, 0); height: 24px;"></div></div>
<div class=kix-cursor style="left: 120px; top: 70px"><div class=kix-cursor-caret id=caret2 style="border-color: rgb(74, 134, 232); height: 24px;"></div></div>
</div></body></html>`;
// A news page whose sections say they're only light (as CNN's do: color-scheme: light only), in a page that says
// nothing (normal): a card in a light gray, and a list in dark text on the page's white, with no background of
// its own. /whole: one that says it's only light all of it, with a part saying plain light.
const ZONES = `<!doctype html><html><head><meta charset=utf-8><title>Zones</title><style>
body{margin:0;background:#fff;color:#0c0c0c;font:18px sans-serif} .zone{color-scheme:light only;display:flex;gap:24px;padding:24px}
.card{background:#f8f8f8;width:300px;height:160px;padding:12px;box-sizing:border-box} .list{width:400px;padding:12px;color:#0c0c0c}
.part{color-scheme:light;background:#ffffff;width:300px;height:160px}
</style></head><body><header style="padding:12px 24px;font-weight:600">News</header>
<section class=zone id=zone><div class=card id=card>Catch up on today</div><div class=list id=list>DEVELOPING<br><span id=story style="font-size:40px">Opera house</span></div></section>
<section id=whole><div class=part id=part></div></section></body></html>`;
// Products' photos multiplied with their tiles' light gray, as Amazon's are (mix-blend-mode: multiply: their white
// taken out), one over a photo (the page's art, as it is), one on a tile in Amazon's yellow (which Chromium leaves).
const BLEND = `<!doctype html><html><head><meta charset=utf-8><title>Blend</title><style>
body{margin:0;background:#fff;color:#0f1111;font:16px sans-serif} .row{display:flex;gap:20px;padding:20px}
.tile{background:#f7f7f7;width:200px;height:200px;display:flex;align-items:center;justify-content:center}
.tile img{width:160px;height:160px;mix-blend-mode:multiply} .yellow{background:#ffd814}
.art{background:url(/photo2.png) center/cover}
</style></head><body><div class=row><div class=tile><img id=p1 src="/product.png" alt=""></div>
<div class="tile art"><img id=p2 src="/product.png" alt=""></div><div class="tile yellow"><img id=p3 src="/product.png" alt=""></div></div></body></html>`;
// A site with big stylesheets (400 rules and more): one the browser keeps (it may), one it's sent anew each time,
// with one of its colors changed each time (the same size).
let midN = 0;
const BIGRULES = Array.from({ length: 420 }, (_, i) => `.c${i} { color: #${(0x203040 + i * 97).toString(16).slice(-6)}; background: #${(0xf0f4f8 - i * 13).toString(16).slice(-6)}; margin: ${i % 7}px; }`).join('\n');
let liveN = 0;
const server = http.createServer((req, res) => {
  const host = String(req.headers.host || '').replace(/:\d+$/, '');
  const send = (type, body, headers = {}) => { res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store', ...headers }); res.end(body); };
  if (req.url.startsWith('/blue.user.css')) return send('text/css', STYLE('#3355ff'));
  if (req.url.startsWith('/green.user.css')) return send('text/css', STYLE('#22aa44').replace('@name Styled test', '@name Green test').replace('@namespace bifrost.test', '@namespace bifrost.green'));
  if (host === 'owndark.test') return send('text/html', page('Own dark theme', '<meta name="color-scheme" content="light dark"><style>@media (prefers-color-scheme: dark){body{background:#202030 !important;color:#eeeeee !important}}</style>'));
  // Says it has a dark theme, and has only part of one (as Google Classroom: its bar dark, its page white).
  if (host === 'halfdark.test') return send('text/html', page('Half a dark theme', '<meta name="color-scheme" content="light dark"><style>header{height:64px;background:light-dark(#ffffff,#1f1f1f);color:light-dark(#202124,#e8eaed)}</style>', '<header>Bar</header>'));
  if (host === 'csp.test') return send('text/html', page('Strict CSP'), { 'content-security-policy': "style-src 'none'; script-src 'unsafe-inline'" });
  if (host === 'saysdark.test') return send('text/html', SAYSDARK);
  if (host === 'go.test' && req.url.startsWith('/r?')) { res.writeHead(302, { location: new URL(req.url, 'http://go.test').searchParams.get('to') }); return res.end(); }
  if (host === 'onlylight.test') return send('text/html', page('Only light', '<meta name="color-scheme" content="only light">'));
  if (host === 'ownart.test') return send('text/html', OWNART);
  if (host === 'halfgrad.test') return send('text/html', HALFGRAD);
  if (host === 'sorry.test') return send('text/html', SORRY);
  if (host === 'tiles.test' && req.url.startsWith('/wslogo.svg')) return send('image/svg+xml', WSLOGO);
  if (host === 'tiles.test' && req.url.startsWith('/pulogo.svg')) return send('image/svg+xml', PULOGO);
  if (host === 'tiles.test' && req.url.startsWith('/logos')) return send('text/html', LOGOS);
  if (host === 'tiles.test' && req.url.startsWith('/blend')) return send('text/html', BLEND);
  if (host === 'tiles.test' && !PICS[req.url.split('?')[0]]) return send('text/html', req.url.startsWith('/keep-only') ? KEEP.replace('<meta charset=utf-8>', '<meta charset=utf-8><meta name="color-scheme" content="only light">') : req.url.startsWith('/keep') ? KEEP : TILES);
  if (host === 'picker.test' && req.url.startsWith('/casc.css')) return send('text/css', '.bx2{background:var(--card);background-size:100% 100%;padding:6px;margin:6px;display:inline-block}');
  if (host === 'picker.test') return send('text/html', req.url.startsWith('/picker') ? PICKER : req.url.startsWith('/prop') ? PROP : req.url.startsWith('/casc') ? CASC : PICKER_DOC);
  if (host === 'ytlike.test') return send('text/html', YTLIKE);
  if (host === 'zones.test') return send('text/html', req.url.startsWith('/whole') ? ZONES.replace('<meta charset=utf-8>', '<meta charset=utf-8><meta name="color-scheme" content="only light">') : ZONES);
  if (req.url.startsWith('/frames-styled')) return send('text/html', page('With a styled frame', '', '<iframe id=f src="http://styled.test/?framed=1" style="width:300px;height:150px;border:0"></iframe>'));
  if (req.url.startsWith('/framed')) return send('text/html', page('With a frame', '', '<iframe id=f src="http://other.test/" style="width:300px;height:150px;border:0"></iframe>'));
  if (req.url.startsWith('/with-own-frame')) return send('text/html', page('A page with a frame from a site with a dark theme of its own', '', '<iframe id=f src="http://owndark.test/" style="width:520px;height:220px;border:0"></iframe>'));
  if (host === 'ctp.test' && req.url.startsWith('/extra.css')) return send('text/css', 'p { color: rgb(1, 2, 3) !important; }');
  if (host === 'cdn.test' && req.url.startsWith('/r.css')) { res.writeHead(302, { location: '/x.css' }); res.end(); return; }
  if (host === 'cdn.test' && req.url.startsWith('/x.css')) return send('text/css', '.xo { background: #fff3cd; color: #664d03; }');
  if (host === 'paint.test' && req.url.startsWith('/frame')) return send('text/html', '<!doctype html><style>body{background:#fff;color:#333}</style><body>frame</body>');
  if (host === 'paint.test') return send('text/html', PAINT);
  // (as Google's gstatic does: a mask's picture is read with CORS)
  if (host === 'gstatic.test' && req.url.startsWith('/icon.svg')) return send('image/svg+xml', ICON_SVG, { 'access-control-allow-origin': '*' });
  if (host === 'gstatic.test' && req.url.startsWith('/sheet.svg')) return send('image/svg+xml', SHEET_SVG, { 'access-control-allow-origin': '*' });
  if (host === 'docs.google.test') return send('text/html', DOCSLIKE);
  if (PICS[req.url.split('?')[0]]) return send('image/png', PICS[req.url.split('?')[0]], { 'access-control-allow-origin': '*' });
  if (host === 'rows.test') return send('text/html', ROWS);
  if (host === 'sheet.google.test' && req.url.startsWith('/late-early')) return send('text/html', LATEGRID_EARLY);
  if (host === 'sheet.google.test' && req.url.startsWith('/slow.js')) { setTimeout(() => send('text/javascript', 'window.__slow = true;'), 2500); return; }
  if (host === 'sheet.google.test' && req.url.startsWith('/late')) return send('text/html', LATEGRID);
  if (host === 'sheet.google.test') return send('text/html', SHEETTEXT);
  if (host === 'ctp2.test') return send('text/html', page('A page one of Catppuccin’s styles is for', ''));
  if (host === 'gsite.test') return send('text/html', GSITE);
  if (host === 'classroom.google.test' && req.url.startsWith('/acct')) return send('text/html', OGS_PAGE);
  if (host === 'ogs.google.test') return send('text/html', OGS_MENU);
  if (host === 'classroom.google.test') return send('text/html', CROOM);
  if (host === 'plain.test') return send('text/html', '<!doctype html><title>Plain</title><h1 id=h style="font-size:56px;margin:20px">A plain page</h1><p style="font-size:28px;margin:20px">No styles of its own at all.</p>');
  if (host === 'slow.test') { setTimeout(() => send('text/html', '<!doctype html><title>Slow</title><p>At last.</p>'), 3000); return; }
  if (host === 'big.test' && req.url.startsWith('/big.css')) return send('text/css', BIGRULES + '\n.target { background-color: #fff3cd; color: #664d03; }', { 'cache-control': 'max-age=600' });
  if (host === 'big.test' && req.url.startsWith('/live.css')) return send('text/css', BIGRULES + `\n.live { color: ${liveN++ % 2 ? '#00aa00' : '#aa0000'}; }`);
  // (one its page puts in late, past the 250 files a page's timing keeps, as YouTube's home page its player's; and one that's sent
  // anew each time, one rule in the middle of it changed, as many bytes as before)
  if (host === 'big.test' && req.url.startsWith('/late.css')) return send('text/css', BIGRULES + '\n.late { background: linear-gradient(#ffffff, var(--none, #ffffff)); background-repeat: no-repeat; color: #0000aa; }', { 'cache-control': 'max-age=600' });
  if (host === 'big.test' && req.url.startsWith('/mid.css')) return send('text/css', BIGRULES.replace('.c100 {', `.c100 { outline-color: ${midN++ % 2 ? '#00aa00' : '#aa0000'};`), { 'cache-control': 'no-store' });
  if (host === 'other.test' && req.url === '/private-big') return send('text/html', '<!doctype html><title>Private</title><style>' + BIGRULES + '</style><body style="background:#fff">Private</body>');
  if (host === 'big.test' && req.url.startsWith('/dot.svg')) return send('image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>', { 'cache-control': 'max-age=600' });
  if (host === 'big.test' && req.url.startsWith('/late')) return send('text/html', '<!doctype html><title>Late</title><link rel=stylesheet href="/big.css"><body style="background:#fff;color:#222"><p class=target id=t>Target</p><p class=late id=l>Late</p><p class=c100 id=m>Middle</p><script>(async () => { for (let i = 0; i < 260; i += 20) await Promise.all(Array.from({ length: 20 }, (_, k) => new Promise((r) => { const im = new Image(); im.onload = im.onerror = r; im.src = "/dot.svg?" + (i + k); }))); for (const f of ["late", "mid"]) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "/" + f + ".css"; document.head.append(l); } })();</scr' + 'ipt></body>');
  if (host === 'big.test') return send('text/html', '<!doctype html><title>Big</title><link rel=stylesheet href="/big.css"><link rel=stylesheet href="/live.css"><body style="background:#fff;color:#222"><p class=target id=t>Target</p><p class=live id=l>Live</p></body>');
  if (host === 'gframe.test') return send('text/html', '<!doctype html><style>body{margin:0;background:#ffffff;color:#1f1f1f;font:14px sans-serif}</style><body><p style="padding:8px">student@purdue.edu</p></body>');
  send('text/html', page(host));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const OPTS = {
  profile: 'webstyles',
  args: [`--host-resolver-rules=${HOSTS.map((h) => `MAP ${h} 127.0.0.1:${port}`).join(',')},MAP userstyles.catppuccin.com 127.0.0.1:1`],
  env: { HTTP_PROXY: '', http_proxy: '', HTTPS_PROXY: '', https_proxy: '', NO_PROXY: '*', no_proxy: '*' },
  settings: { onboarding: { done: true } },
};
let t = await launch(OPTS);
const x = xinput();
const until = async (fn, ms, label) => {
  const end = Date.now() + 3 * ms;
  let last;
  while (Date.now() < end) { try { last = await fn(); if (last) return last; } catch (e) { last = e.message; } await sleep(120); }
  throw new Error('timed out waiting for ' + label + (last !== undefined ? ' (last: ' + JSON.stringify(last).slice(0, 300) + ')' : ''));
};
const set = (p, v) => t.main((_, [p, v]) => global.__bifrost.settings.set(p, v), [p, v]);
const get = (p) => t.main((_, p) => global.__bifrost.settings.get(p), p);
const ctl = () => 'global.__bifrost.registry.list().find((c) => !c.isPrivate)';
let n = 0;
// Opens url in a new tab in front; its webContents id once loaded.
const open = async (url) => {
  const k = ++n;
  const full = url + (url.includes('?') ? '&' : '?') + 'n=' + k;
  await t.main((_, url) => global.__bifrost.registry.list().find((c) => !c.isPrivate).send('open-url', { url }), full);
  return until(() => t.main(({ webContents }, full) => { const w = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && w.getURL() === full); return w && !w.isLoading() ? w.id : null; }, full), 10000, 'the page ' + full);
};
const inTab = (id, js) => t.main(({ webContents }, [id, js]) => webContents.fromId(id).executeJavaScript(js, true), [id, js]);
// The color on screen in the middle of a tab's page (BGRA from the capture).
const pixel = (id) => t.main(async ({ webContents }, id) => {
  const w = webContents.fromId(id);
  const img = await w.capturePage({ x: 200, y: 200, width: 1, height: 1 });
  const b = img.toBitmap();
  return [b[2], b[1], b[0]];
}, id);
// The window's own pixels (what you see: the page and what's behind it) in the middle of the page shown, and the
// lightest in a strip across its top part.
const onScreen = () => t.main(async ({ BrowserWindow }) => {
  const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().startsWith('bifrost://ui'));
  const r = await w.webContents.executeJavaScript("(() => { const v = [...document.querySelectorAll('#views webview')].find((e) => e.getBoundingClientRect().width > 50 && getComputedStyle(e).visibility !== 'hidden'); const b = v.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()");
  const img = await w.webContents.capturePage({ x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.w), height: Math.round(r.h) });
  const s = img.getSize(), b = img.toBitmap(), at = (x, y) => { const i = (y * s.width + x) * 4; return [b[i + 2], b[i + 1], b[i]]; };
  let top = 0;
  for (let y = 10; y < Math.min(s.height, 160); y += 2) for (let x = 10; x < Math.min(s.width, 700); x += 2) top = Math.max(top, at(x, y)[1]);
  return { mid: at(Math.round(s.width * 0.6), Math.round(s.height * 0.7)), top };
});
const dark = (c) => c[0] < 60 && c[1] < 60 && c[2] < 70;
const white = (c) => c[0] > 240 && c[1] > 240 && c[2] > 240;
const front = (id) => t.main((_, id) => global.__bifrost.registry.list().find((c) => !c.isPrivate).send('focus-wc', id), id);
const settingsPage = (js) => t.guest('bifrost://settings', js);
// A dialog that's open (not one on its way out).
const OPEN = '.dialog-layer:not(.closing)';
const toSettings = async () => {
  await t.main(({ webContents }) => {
    const wc = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && w.getURL().startsWith('bifrost://settings'));
    global.__bifrost.registry.list().find((c) => !c.isPrivate).send('focus-wc', wc.id);
  });
  await sleep(400);
};
const keys = async (...names) => { for (const k of names.slice(0, -1)) await x.keyDown(k); await x.key(names[names.length - 1]); for (const k of names.slice(0, -1).reverse()) await x.keyUp(k); };
// Clicks a guest page's element for real: the pointer to where it is on screen.
const clickIn = async (id, sel) => {
  const p = await until(() => inTab(id, `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = e.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; })()`), 5000, sel);
  const v = await t.ui(() => { const w = [...document.querySelectorAll('#views webview')].find((e) => e.getBoundingClientRect().width > 50 && getComputedStyle(e).visibility !== 'hidden'); const r = w.getBoundingClientRect(); return { x: r.x, y: r.y }; });
  await x.click(v.x + p.x, v.y + p.y);
};

try {
  let light, own, settingsId;
  await R.step('dark mode for every website, turned on in Settings: open tabs darkened at once, a site with its own dark theme uses it', async () => {
    light = await open('http://light.test/');
    own = await open('http://owndark.test/');
    await front(light);
    await sleep(400);
    assert(white(await pixel(light)), 'before: ' + (await pixel(light)));
    await t.main((_, url) => global.__bifrost.registry.list().find((c) => !c.isPrivate).send('open-url', { url }), 'bifrost://settings/#web-dark');
    settingsId = await until(() => t.main(({ webContents }) => { const w = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && w.getURL().startsWith('bifrost://settings')); return w && !w.isLoading() ? w.id : null; }), 8000, 'Settings');
    await until(() => settingsPage("!!document.querySelector('[data-path=\"webStyles.dark\"] input')"), 8000, 'the switch');
    await sleep(600);
    await clickIn(settingsId, '[data-path="webStyles.dark"] .switch');
    await until(async () => (await get('webStyles.dark')) === true, 3000, 'dark mode on');
    await front(light);
    const c = await until(async () => { const c = await pixel(light); return dark(c) ? c : null; }, 5000, 'the light page darkened');
    await front(own);
    const o = await until(async () => { const c = await pixel(own); return c[0] === 0x20 && c[1] === 0x20 && c[2] === 0x30 ? c : null; }, 5000, 'its own dark theme');
    assert(dark(c) && o, JSON.stringify({ c, o }));
    await t.shot('webstyles-dark');
  });

  await R.step('what’s behind a page: a page with no background of its own is dark in dark mode with light letters (it was the window’s white behind light letters); a new tab is dark while its page loads, in dark mode and in Catppuccin’s colors (it flashed white)', async () => {
    const was = { dark: await get('webStyles.dark'), recolor: await get('webStyles.recolor'), sites: await get('webStyles.darkSites') };
    await set('webStyles.darkSites', {});
    await set('webStyles.recolor', false);
    await set('webStyles.dark', true);
    const p = await open('http://plain.test/');
    await front(p);
    await sleep(600);
    const s = await onScreen();
    assert(dark(s.mid) && s.top > 180, 'a plain page in dark mode: ' + JSON.stringify(s));
    // A new tab whose page takes 3 s: what shows meanwhile.
    for (const mode of ['dark', 'catppuccin']) {
      if (mode === 'catppuccin') { await set('webStyles.recolor', true); await sleep(400); }
      await t.main((_, url) => global.__bifrost.registry.list().find((c) => !c.isPrivate).send('open-url', { url }), 'http://slow.test/?' + mode);
      await sleep(1200);
      const m = await onScreen();
      const want = mode === 'dark' ? [18, 18, 18] : [0x1e, 0x1e, 0x2e];
      assert(m.mid.every((v, i) => Math.abs(v - want[i]) <= 2), mode + ': while the page loads: ' + JSON.stringify(m.mid));
      await sleep(2500);
    }
    await set('webStyles.dark', was.dark);
    await set('webStyles.recolor', was.recolor);
    await set('webStyles.darkSites', was.sites);
    await t.main(({ webContents }) => { for (const w of webContents.getAllWebContents()) if (w.getType() === 'webview' && /plain\.test|slow\.test/.test(w.getURL())) w.close(); });
    await sleep(400);
  });

  await R.step('a website in the side panel is dark too: in dark mode (with light letters) and in Catppuccin’s colors, and back to how it’s drawn when both are off', async () => {
    const was = { dark: await get('webStyles.dark'), recolor: await get('webStyles.recolor'), sites: await get('webStyles.darkSites') };
    await set('webStyles.darkSites', {});
    await set('webStyles.recolor', false);
    await set('webStyles.dark', true);
    const panelWc = () => t.main(({ webContents }) => { const w = webContents.getAllWebContents().find((w) => !w.isDestroyed() && w.__wbPanel && /plain\.test/.test(w.getURL())); return w ? w.id : null; });
    // What the panel's page looks like: its middle and its letters, from the window.
    const panelLook = () => t.main(async ({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed() && w.isVisible());
      const r = await win.webContents.executeJavaScript(`(() => { const e = [...document.querySelectorAll('.panel-webview')].find((v) => getComputedStyle(v).visibility !== 'hidden'); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), bg: e.style.getPropertyValue('--backdrop') }; })()`);
      if (!r || r.w < 50) return r;
      const img = await win.webContents.capturePage({ x: r.x, y: r.y, width: r.w, height: r.h });
      const s = img.getSize(); const buf = img.toBitmap(); const k = s.width / r.w;
      const at = (x, y) => { const i = (Math.round(y * k) * s.width + Math.round(x * k)) * 4; return [buf[i + 2], buf[i + 1], buf[i]]; };
      let top = 0; for (let y = 6; y < 40; y++) for (let x = 6; x < Math.min(r.w - 6, 260); x++) { const p = at(x, y); top = Math.max(top, Math.min(...p)); }
      return { ...r, mid: at(r.w / 2, r.h - 30), top };
    });
    try {
      await t.ui(async (u) => { const st = await import('./js/state.js'); st.emit('panel-add-web', { url: u, title: 'Plain' }); }, 'http://plain.test/?panel');
      await until(panelWc, 8000, 'the side panel’s website');
      // (what Bifrost decided for it, when it isn't)
      const why = () => t.main(({ webContents }) => { const w = webContents.getAllWebContents().find((w) => !w.isDestroyed() && w.__wbPanel && /plain\.test/.test(w.getURL())); if (!w) return 'no panel'; const wt = global.__require('./web-theme'); return JSON.stringify({ url: w.getURL(), loading: w.isLoading(), told: wt.darkModeOn(w), want: wt.perTab(w.getURL(), w), dbg: w.debugger.isAttached(), type: w.getType() }); });
      const d = await until(async () => { const l = await panelLook(); return l && dark(l.mid) && l.top > 180 ? l : null; }, 6000, 'dark in the side panel').catch(async (e) => { throw new Error(e.message + ' ' + JSON.stringify(await panelLook()) + ' ' + (await why())); });
      assert(d.bg === '#121212', 'its backdrop: ' + d.bg);
      await set('webStyles.recolor', true);
      await until(async () => { const l = await panelLook(); return l && l.bg === '#1e1e2e' && l.mid.every((v, i) => Math.abs(v - [0x1e, 0x1e, 0x2e][i]) <= 3) && l.top > 150 ? l : null; }, 6000, 'Catppuccin in the side panel, its letters light').catch(async (e) => { throw new Error(e.message + ' ' + JSON.stringify(await panelLook())); });
      await set('webStyles.recolor', false);
      await set('webStyles.dark', false);
      await until(async () => { const l = await panelLook(); return l && !l.bg && white(l.mid) ? l : null; }, 6000, 'as drawn in the side panel').catch(async (e) => { throw new Error(e.message + ' ' + JSON.stringify(await panelLook())); });
    } finally {
      await set('panels.web', ((await get('panels.web')) || []).filter((w) => !/plain\.test/.test(w.url)));
      await sleep(500);
      await set('webStyles.dark', was.dark);
      await set('webStyles.recolor', was.recolor);
      await set('webStyles.darkSites', was.sites);
      await sleep(400);
    }
  });

  await R.step('per site: Alt+Shift+A for the site you’re on (and its subdomains), the info popover’s switch, Settings’ list; Alt+Shift+D for every site', async () => {
    await front(light);
    await sleep(300);
    await clickIn(light, 'p');
    await keys('Alt_L', 'Shift_L', 'a');
    await until(async () => JSON.stringify(await get('webStyles.darkSites')) === '{"light.test":false}', 3000, 'light.test off');
    await until(async () => white(await pixel(light)), 5000, 'light.test as drawn');
    const sub = await open('http://sub.light.test/');
    assert(white(await pixel(sub)), 'its subdomain: ' + (await pixel(sub)));
    const other = await open('http://other.test/');
    assert(dark(await pixel(other)), 'another site: ' + (await pixel(other)));
    // The info popover's switch, on light.test.
    await front(light);
    await sleep(300);
    await t.ui(() => document.getElementById('site-btn').click());
    const row = await until(() => t.ui(() => { const r = document.querySelector('.si-pop [data-row=dark]'); return r ? r.textContent : null; }), 3000, 'the dark mode row');
    assert(/Dark mode/.test(row) && /As the site draws it/.test(row), 'the row: ' + row);
    await t.ui(() => document.querySelector('.si-pop [data-row=dark] input').click());
    await until(async () => JSON.stringify(await get('webStyles.darkSites')) === '{}', 3000, 'its own setting gone (the same as every site’s)');
    await until(async () => dark(await pixel(light)), 5000, 'light.test dark again');
    await t.ui(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    // Settings' list.
    await set('webStyles.darkSites', { 'light.test': false, 'example.org': true });
    await toSettings();
    const listed = await until(() => settingsPage("(() => { const r = [...document.querySelectorAll('.dark-sites .erow[data-site]')]; return r.length === 2 ? r.map((e) => e.dataset.site + '=' + e.querySelector('select').value) : null; })()"), 3000, 'the list');
    assert(JSON.stringify(listed) === '["example.org=on","light.test=off"]', 'listed: ' + JSON.stringify(listed));
    await set('webStyles.darkSites', {});
    // Alt+Shift+D: every site.
    await front(other);
    await sleep(300);
    await clickIn(other, 'p');
    await keys('Alt_L', 'Shift_L', 'd');
    await until(async () => (await get('webStyles.dark')) === false, 3000, 'dark mode off everywhere');
    await until(async () => white(await pixel(other)), 5000, 'other.test as drawn');
    await keys('Alt_L', 'Shift_L', 'd');
    await until(async () => (await get('webStyles.dark')) === true, 3000, 'and on again');
  });

  await R.step('a site whose own dark theme is partly white (as Google Classroom’s): Bifrost darkens it itself, from the start next time; listed in Settings, forgotten there; one whose dark theme doesn’t reach a light gradient (its light text on it) darkened too; a site you choose Bifrost’s dark mode for', async () => {
    const half = await open('http://halfdark.test/');
    await front(half);
    // (its bar is dark, its page white: until it's looked at)
    const c = await until(async () => { const c = await pixel(half); return dark(c) ? c : null; }, 9000, 'its page darkened');
    const bar = await t.main(async ({ webContents }, id) => { const b = (await webContents.fromId(id).capturePage({ x: 400, y: 30, width: 1, height: 1 })).toBitmap(); return [b[2], b[1], b[0]]; }, half);
    assert(dark(bar), 'its bar: ' + bar);
    const dir = await t.main(() => global.__bifrost.profile.dir);
    const fs = await import('node:fs');
    await until(() => { try { return /halfdark\.test/.test(fs.readFileSync(dir + '/web-dark-learned.json', 'utf8')); } catch { return false; } }, 3000, 'remembered');
    // Next time: dark from the start.
    const again = await open('http://halfdark.test/again');
    assert(dark(await pixel(again)), 'opened again: ' + (await pixel(again)));
    // Listed in Settings; forgotten there: looked at again (and darkened again).
    await toSettings();
    await settingsPage("document.getElementById('web-dark').scrollIntoView({ block: 'start', behavior: 'instant' })");
    const listed = await until(() => settingsPage("(() => { const l = [...document.querySelectorAll('.dark-learned [data-learned]')].map((e) => e.dataset.learned); return l.length ? l : null; })()"), 3000, 'listed');
    assert(JSON.stringify(listed) === '["halfdark.test"]', 'listed: ' + JSON.stringify(listed));
    await t.shot('webstyles-dark-learned');
    await settingsPage("document.querySelector('.dark-learned [data-learned=\"halfdark.test\"] button').click()");
    await until(() => settingsPage("!document.querySelector('.dark-learned')"), 3000, 'forgotten');
    await until(() => settingsPage("!!document.querySelector('.dark-learned [data-learned]')"), 12000, 'looked at again, and listed again');
    // (a tab is captured only while it's drawn: in front)
    await front(half);
    await sleep(300);
    assert(dark(await pixel(half)), 'darkened again: ' + (await pixel(half)));
    // A light gradient its dark theme doesn't reach (it was taken for what's under it: the dark theme's dark).
    const grad = await open('http://halfgrad.test/');
    await front(grad);
    await until(async () => { const c = await pixel(grad); return dark(c) ? c : null; }, 9000, 'the light gradient darkened').catch(async (e) => { throw new Error(e.message + ' ' + (await pixel(grad))); });
    await t.main(({ webContents }, id) => webContents.fromId(id).close(), grad);
    // Your choice for a site: Bifrost's dark mode, though it has a dark theme of its own.
    await front(own);
    await sleep(300);
    const before = await pixel(own);
    assert(before[0] === 0x20 && before[1] === 0x20 && before[2] === 0x30, 'its own dark theme: ' + before);
    await set('webStyles.darkSites', { 'owndark.test': 'bifrost' });
    const after = await until(async () => { const c = await pixel(own); return dark(c) && !(c[0] === 0x20 && c[1] === 0x20 && c[2] === 0x30) ? c : null; }, 5000, 'darkened by Bifrost');
    await toSettings();
    const choice = await until(() => settingsPage("(() => { const r = document.querySelector('.dark-sites .erow[data-site=\"owndark.test\"] select'); return r ? r.value : null; })()"), 3000, 'its choice');
    assert(choice === 'bifrost', 'in Settings: ' + choice);
    await set('webStyles.darkSites', {});
    await front(own);
    await sleep(300);
    await until(async () => { const c = await pixel(own); return c[0] === 0x20 && c[1] === 0x20 && c[2] === 0x30; }, 5000, 'its own again');
    assert(dark(c) && dark(after), JSON.stringify({ c, after }));
  });

  await R.step('brightness, contrast and sepia over dark mode, on the top page only', async () => {
    const framed = await open('http://light.test/framed');
    await set('webStyles.brightness', 80);
    await set('webStyles.sepia', 20);
    const top = await until(async () => { const f = await inTab(framed, 'getComputedStyle(document.documentElement).filter'); return f !== 'none' ? f : null; }, 3000, 'the filter');
    assert(top === 'brightness(0.8) sepia(0.2)', 'top page: ' + top);
    const inFrame = await t.main(({ webContents }, id) => { const w = webContents.fromId(id); const f = w.mainFrame.frames[0]; return f.executeJavaScript('getComputedStyle(document.documentElement).filter'); }, framed);
    assert(inFrame === 'none', 'in its frame: ' + inFrame);
    await set('webStyles.brightness', 100);
    await set('webStyles.sepia', 0);
    await until(async () => (await inTab(framed, 'getComputedStyle(document.documentElement).filter')) === 'none', 3000, 'the filter gone');
    await set('webStyles.dark', false);
  });

  // Where things are on a tab's page, and what's on screen there.
  const centerOf = (id, sel) => inTab(id, `(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; })()`);
  const pixelAt = (id, x, y) => t.main(async ({ webContents }, [id, x, y]) => { const img = await webContents.fromId(id).capturePage({ x, y, width: 1, height: 1 }); const b = img.toBitmap(); return [b[2], b[1], b[0]]; }, [id, x, y]);
  // (the lightest green in a strip of the page: letters drawn light somewhere in it)
  const lightest = (id, x, y, w, h) => t.main(async ({ webContents }, [id, x, y, w, h]) => { const b = (await webContents.fromId(id).capturePage({ x, y, width: w, height: h })).toBitmap(); let max = 0; for (let i = 1; i < b.length; i += 4) max = Math.max(max, b[i]); return max; }, [id, x, y, w, h]);
  const lightness = (c) => CORE.toLab(c[0], c[1], c[2])[0];
  const inkMarks = (id) => inTab(id, "Object.fromEntries([...document.querySelectorAll('[data-bifrost-ink]')].map((e) => [e.id, e.getAttribute('data-bifrost-ink')]))");

  await R.step('dark mode on a page built as Google builds theirs: a frame from another site darkened too (Google’s account card stayed white), a page drawn on a canvas turned around (white paper; black ink on nothing, as Docs draws), icons drawn as masks over a dark color shown; all as it was with dark mode off', async () => {
    await set('webStyles.dark', true);
    const g = await open('http://gsite.test/');
    await front(g);
    await until(async () => { const [x, y] = await centerOf(g, '#xf'); return lightness(await pixelAt(g, x, y)) < 0.3; }, 8000, 'the frame from another site dark');
    const m = await until(async () => { const k = await inkMarks(g); return k.paper === 'paper' && k.ink === 'ink' && k.sheet === 'paper' && k.mask === 'mask' && k.mask2 === 'mask' && k.mask3 === 'mask' ? k : null; }, 8000, 'the canvases and the masks marked').catch(async (e) => { throw new Error(e.message + ' ' + JSON.stringify(await inkMarks(g))); });
    assert(!m.photo && !m.sprite, 'nothing else marked: ' + JSON.stringify(m));
    for (const id of ['#paper', '#ink']) {
      const [x, y] = await centerOf(g, id);
      assert(lightness(await pixelAt(g, x + 190, y + 70)) < 0.3, id + ': its paper dark');
      assert(await lightest(g, x - 190, y - 70, 300, 26) > 180, id + ': its letters light');
    }
    {
      const [x, y] = await centerOf(g, '#sheet');
      assert(lightness(await pixelAt(g, x - 50, y + 50)) < 0.3, 'the spreadsheet’s white cells dark');
      assert(await lightest(g, x - 200, y - 60, 300, 20) > 180, 'the spreadsheet’s letters light');
    }
    await sleep(300);
    await t.shot('webstyles-dark-google');
    for (const id of ['#mask', '#mask3']) {
      const [mx, my] = await centerOf(g, id);
      assert(await lightest(g, mx - 12, my - 12, 24, 24) > 150, id + ': the mask icon light');
    }
    await set('webStyles.dark', false);
    await until(async () => Object.keys(await inkMarks(g)).length === 0, 5000, 'the marks gone');
    const [x, y] = await centerOf(g, '#xf');
    await until(async () => lightness(await pixelAt(g, x, y)) > 0.9, 5000, 'the frame its own white again');
    await t.main(({ webContents }, id) => webContents.fromId(id).close(), g);
  });

  let styled, csp;
  await R.step('your styles: installed from a link in Settings, there from the first paint, only on its sites, through a CSP that forbids styles, in a frame inside another site’s page', async () => {
    await toSettings();
    await settingsPage("document.getElementById('user-styles').scrollIntoView({ block: 'start', behavior: 'instant' })");
    await settingsPage("document.querySelector('[data-act=install-link]').click()");
    await until(() => settingsPage("!!document.querySelector('.dialog input')"), 3000, 'the link box');
    await settingsPage(`(() => { const i = document.querySelector('.dialog input'); i.value = 'http://styled.test/blue.user.css'; i.dispatchEvent(new Event('input')); [...document.querySelectorAll('.dialog .btn')].find((b) => b.textContent.trim() === 'Next').click(); })()`);
    const q = await until(() => settingsPage("(() => { const d = document.querySelector('.dialog'); return d && /Install Styled test/.test(d.textContent) ? d.textContent : null; })()"), 5000, 'the question');
    assert(/Install Styled test 1\.0\.0\?/.test(q) && /For styled\.test, csp\.test\./.test(q), 'it asks: ' + q);
    await settingsPage("[...document.querySelectorAll('.dialog .btn')].find((b) => b.textContent.trim() === 'Install').click()");
    const listed = await until(() => settingsPage("(() => { const r = document.querySelector('.ustyle'); return r ? r.textContent : null; })()"), 5000, 'the style listed');
    assert(/Styled test 1\.0\.0/.test(listed) && /styled\.test, csp\.test/.test(listed), 'listed: ' + listed);
    styled = await open('http://styled.test/');
    const first = await inTab(styled, 'window.__first');
    assert(first === 'yes|rgb(51, 85, 255)', 'at its first script: ' + first);
    await front(styled);
    await sleep(300);
    const c = await pixel(styled);
    assert(c[0] === 0x33 && c[1] === 0x55 && c[2] === 0xff, 'on screen: ' + c);
    const other = await open('http://other.test/');
    assert((await inTab(other, 'window.__first')) === '|rgba(0, 0, 0, 0)', 'another site: ' + (await inTab(other, 'window.__first')));
    csp = await open('http://csp.test/');
    assert((await inTab(csp, 'getComputedStyle(document.body).backgroundColor')) === 'rgb(51, 85, 255)', 'through the CSP: ' + (await inTab(csp, 'getComputedStyle(document.body).backgroundColor')));
    // In a frame inside another site's page too (a frame doesn't hold its page up for it: it's there a moment
    // after); and the page itself asked the main process once for all it starts with, its frame not at all.
    const asked = await t.main(() => global.__tabStarts || 0);
    const holder = await open('http://other.test/frames-styled');
    const inFrame = () => t.main(({ webContents }, id) => { const f = webContents.fromId(id).mainFrame.frames[0]; return f ? f.executeJavaScript('getComputedStyle(document.body).backgroundColor') : null; }, holder);
    await until(async () => (await inFrame()) === 'rgb(51, 85, 255)', 4000, 'the style in a frame');
    assert((await inTab(holder, 'getComputedStyle(document.body).backgroundColor')) === 'rgb(255, 255, 255)', 'the page around the frame was styled too');
    const now = await t.main(() => global.__tabStarts || 0);
    assert(now - asked === 1, 'the page asked ' + (now - asked) + ' times as it started');
  });

  await R.step('…off and on, edited (its variable), listed in the site info popover with a switch, deleted: all at once in open tabs', async () => {
    const bg = () => inTab(styled, 'getComputedStyle(document.body).backgroundColor');
    await toSettings();
    await settingsPage("document.querySelector('.ustyle .switch input').click()");
    await until(async () => (await bg()) === 'rgb(255, 255, 255)', 3000, 'off');
    await settingsPage("document.querySelector('.ustyle .switch input').click()");
    await until(async () => (await bg()) === 'rgb(51, 85, 255)', 3000, 'on');
    // The editor: its variable.
    await settingsPage("document.querySelector('.ustyle [data-act=edit]').click()");
    await until(() => settingsPage(`!!document.querySelector('${OPEN} .style-var[data-var=bg] input')`), 3000, 'the editor');
    await settingsPage(`(() => { const i = document.querySelector('${OPEN} .style-var[data-var=bg] input'); i.value = '#aa2266'; i.dispatchEvent(new Event('change')); document.querySelector('${OPEN} [data-act=save-style]').click(); })()`);
    await until(async () => (await bg()) === 'rgb(170, 34, 102)', 3000, 'the new color');
    await until(() => settingsPage(`!document.querySelector('${OPEN}')`), 3000, 'the editor closed');
    // A broken edit says why and keeps the editor open.
    await settingsPage("document.querySelector('.ustyle [data-act=edit]').click()");
    await until(() => settingsPage(`!!document.querySelector('${OPEN} .style-code')`), 3000, 'the editor again');
    await settingsPage(`(() => { const t = document.querySelector('${OPEN} .style-code'); t.value = 'body { color: red }'; document.querySelector('${OPEN} [data-act=save-style]').click(); })()`);
    const err = await until(() => settingsPage(`(() => { const e = document.querySelector('${OPEN} .style-error'); return e && !e.hidden ? e.textContent : null; })()`), 3000, 'the error');
    assert(/no ==UserStyle== header/.test(err), 'error: ' + err);
    await settingsPage(`[...document.querySelectorAll('${OPEN} .style-editor .btn')].find((b) => b.textContent.trim() === 'Cancel').click()`);
    await until(() => settingsPage(`!document.querySelector('${OPEN}')`), 3000, 'the editor closed');
    // The site info popover.
    await front(styled);
    await sleep(300);
    await t.ui(() => document.getElementById('site-btn').click());
    const row = await until(() => t.ui(() => { const r = document.querySelector('.si-pop [data-style]'); return r ? r.textContent : null; }), 3000, 'the style in the popover');
    assert(/Styled test/.test(row), 'popover: ' + row);
    await t.ui(() => document.querySelector('.si-pop [data-style] input').click());
    await until(async () => (await bg()) === 'rgb(255, 255, 255)', 3000, 'off from the popover');
    await t.ui(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    // Deleted.
    await toSettings();
    await settingsPage("document.querySelector('.ustyle [data-act=delete]').click()");
    await until(() => settingsPage("!!document.querySelector('.dialog')"), 3000, 'the question');
    await settingsPage("[...document.querySelectorAll('.dialog .btn')].find((b) => b.textContent.trim() === 'Delete').click()");
    await until(() => settingsPage("!document.querySelector('.ustyle')"), 3000, 'gone from the list');
    assert((await t.main(() => global.__bifrost.webStyles.styles.length)) === 0, 'still kept');
  });

  await R.step('a Stylus backup brought in (the CSS Stylus built, a LESS one too, on or off); a .user.css link opened in a tab offers to install it', async () => {
    const backup = JSON.stringify([
      { settings: { updateInterval: 24 } },
      { enabled: true, name: 'Catppuccin for styled.test', sourceCode: '/* ==UserStyle==\n@name Catppuccin for styled.test\n@preprocessor less\n==/UserStyle== */', usercssData: { name: 'Catppuccin for styled.test', namespace: 'ctp', version: '2026.1.1', preprocessor: 'less', vars: {} },
        sections: [{ code: 'body { background: #1e1e2e !important; }', domains: ['styled.test'], urls: [], urlPrefixes: [], regexps: [] }] },
      { enabled: false, name: 'Off one', sections: [{ code: 'body { background: red !important; }', urlPrefixes: ['http://other.test/'] }] },
    ]);
    await toSettings();
    const r = await settingsPage(`wb.invoke('styles:import-stylus', ${JSON.stringify(backup)})`);
    assert(r.added === 2, 'imported: ' + JSON.stringify(r));
    await until(async () => (await inTab(styled, 'getComputedStyle(document.body).backgroundColor')) === 'rgb(30, 30, 46)', 3000, 'the Stylus-built CSS applied');
    const list = await until(() => settingsPage("(() => { const r = [...document.querySelectorAll('.ustyle')]; return r.length === 2 ? r.map((e) => e.textContent) : null; })()"), 3000, 'listed');
    assert(/Edit/.test(list[0]) && !/built by Stylus/.test(list[0]), 'a LESS one can be edited (and rebuilt) here: ' + list[0]);
    // A .user.css link.
    const tab = await open('http://styled.test/green.user.css');
    const toast = await until(() => t.ui(() => { const e = [...document.querySelectorAll('.toast')].find((x) => /Green test/.test(x.textContent)); return e ? e.textContent : null; }), 6000, 'the offer');
    assert(/Green test 1\.0\.1 is a userstyle for styled\.test, csp\.test/.test(toast) && /Install/.test(toast), 'offer: ' + toast);
    await t.ui(() => [...document.querySelectorAll('.toast button')].find((b) => b.textContent.trim() === 'Install').click());
    await until(() => t.main(() => global.__bifrost.webStyles.styles.some((s) => s.name === 'Green test')), 5000, 'installed');
    assert(tab, 'tab');
    await t.shot('webstyles-styles');
  });

  await R.step('a file for importing into Stylus (Catppuccin’s): its LESS styles built here (Catppuccin’s library from Bifrost’s copy), the CSS they import put in, how far along and what failed said; a LESS style’s options changed, rebuilt', async () => {
    const entry = (code, extra = {}) => ({ enabled: true, name: /@name (.*)/.exec(code)[1], updateUrl: '', sourceCode: code, originalDigest: 'x', ...extra });
    const broken = CTP.replace('@name ctp.test Catppuccin', '@name Broken Catppuccin').replace('@namespace bifrost.test/catppuccin', '@namespace bifrost.test/broken').replace('background: @base', 'background: @nope');
    const file = JSON.stringify([{ settings: { updateInterval: 24 } }, entry(CTP), entry(broken)]);
    await toSettings();
    await settingsPage("document.getElementById('user-styles').scrollIntoView({ block: 'start', behavior: 'instant' })");
    // Picked in Settings' file box, as you would.
    await settingsPage(`(() => {
      window.__progress = [];
      wb.on('styles-progress', (p) => window.__progress.push(p.done + '/' + p.total));
      const input = document.querySelector('.ustyles input[type=file]');
      const dt = new DataTransfer();
      dt.items.add(new File([${JSON.stringify(file)}], 'import.json', { type: 'application/json' }));
      input.files = dt.files;
      input.dispatchEvent(new Event('change'));
    })()`);
    const failedDialog = `[...document.querySelectorAll('${OPEN} .dialog')].find((d) => /couldn’t be built/.test(d.textContent))`;
    const failed = await until(() => settingsPage(`(() => { const d = ${failedDialog}; return d ? d.textContent : null; })()`), 20000, 'the styles that couldn’t be built');
    assert(/1 of the styles couldn’t be built/.test(failed) && /Broken Catppuccin/.test(failed) && /variable @nope is undefined \(line 16\)/.test(failed), 'said: ' + failed);
    await settingsPage(`[...${failedDialog}.querySelectorAll('.btn')].find((b) => b.textContent.trim() === 'OK').click()`);
    const progress = await settingsPage('window.__progress');
    assert(JSON.stringify(progress) === '["0/2","1/2","2/2"]', 'how far along: ' + JSON.stringify(progress));
    const s = await t.main(() => { const s = global.__bifrost.webStyles.styles.find((x) => x.name === 'ctp.test Catppuccin'); return s && { sections: s.sections.length, code: s.sections[0].code, domains: s.sections[0].domains }; });
    assert(s && s.sections === 1 && JSON.stringify(s.domains) === '["ctp.test"]' && /p \{ color: rgb\(1, 2, 3\) !important; \}/.test(s.code) && !/@import/.test(s.code), 'built: ' + JSON.stringify(s).slice(0, 400));
    const ctp = await open('http://ctp.test/');
    const looks = () => inTab(ctp, "[getComputedStyle(document.body).backgroundColor, getComputedStyle(document.querySelector('p')).color, getComputedStyle(document.documentElement).getPropertyValue('--ctp-accent').trim()].join(' | ')");
    assert((await looks()) === 'rgb(30, 30, 46) | rgb(1, 2, 3) | #cba6f7', 'on the page (Mocha, mauve; the imported CSS): ' + (await looks()));
    // Its options, changed in the editor: built again.
    await toSettings();
    const row = await until(() => settingsPage("(() => { const r = [...document.querySelectorAll('.ustyle')].find((e) => /ctp\\.test Catppuccin/.test(e.textContent)); if (!r) return null; r.querySelector('[data-act=edit]').click(); return r.textContent; })()"), 3000, 'its row');
    assert(/ctp\.test Catppuccin/.test(row), 'row: ' + row);
    await until(() => settingsPage(`!!document.querySelector('${OPEN} .style-var[data-var=darkFlavor] select')`), 3000, 'its options');
    await settingsPage(`(() => { const f = document.querySelector('${OPEN} .style-var[data-var=darkFlavor] select'); f.value = 'latte'; f.dispatchEvent(new Event('change')); const a = document.querySelector('${OPEN} .style-var[data-var=accentColor] select'); a.value = 'red'; a.dispatchEvent(new Event('change')); document.querySelector('${OPEN} [data-act=save-style]').click(); })()`);
    await until(async () => (await looks()) === 'rgb(239, 241, 245) | rgb(1, 2, 3) | #d20f39', 8000, 'Latte with red');
    await until(() => settingsPage(`!document.querySelector('${OPEN}')`), 3000, 'the editor closed');
    await t.shot('webstyles-catppuccin');
  });

  await R.step('Stylus 2’s backup (its Export): a usercss style it saved without the CSS it built is built here, with the options you chose in Stylus; a style of the old kind with its CSS; one in Stylus’s own language said plainly', async () => {
    const less = STYLUS2;
    const styl = less.replace('@name Stylus 2 test', '@name Stylus language test').replace('@namespace bifrost.test/stylus2', '@namespace bifrost.test/styl').replace('@preprocessor less', '@preprocessor stylus');
    // As Stylus 2 saves them: its settings first; a usercss style's CSS left out (sections: [{ code: '' }]).
    const file = JSON.stringify([
      { settings: { updateInterval: 24 }, order: { main: ['a1', 'a2', 'a3'] } },
      { _id: 'a1', _rev: 1731500000000, id: 1, enabled: true, name: 'Stylus 2 test', sourceCode: less, originalDigest: 'x',
        usercssData: { name: 'Stylus 2 test', namespace: 'bifrost.test/stylus2', version: '1.0.0', preprocessor: 'less', vars: { tone: { type: 'select', name: 'tone', label: 'Tone', default: 'dark', value: 'light', options: [{ name: 'dark', label: 'Dark', value: 'dark' }, { name: 'light', label: 'Light', value: 'light' }] } } },
        sections: [{ code: '' }] },
      { _id: 'a2', _rev: 1731500000000, id: 2, enabled: true, name: 'Old kind', sections: [{ code: 'p { color: rgb(9, 8, 7) !important; }', domains: ['stylus2.test'] }] },
      { _id: 'a3', _rev: 1731500000000, id: 3, enabled: true, name: 'Stylus language test', sourceCode: styl, usercssData: { name: 'Stylus language test', namespace: 'bifrost.test/styl', preprocessor: 'stylus', vars: {} }, sections: [{ code: '' }] },
    ]);
    await toSettings();
    await settingsPage("document.getElementById('user-styles').scrollIntoView({ block: 'start', behavior: 'instant' })");
    await settingsPage(`(() => {
      const input = document.querySelector('.ustyles input[type=file]');
      const dt = new DataTransfer();
      dt.items.add(new File([${JSON.stringify(file)}], 'stylus-2026-11-14-10-00.json', { type: 'application/json' }));
      input.files = dt.files;
      input.dispatchEvent(new Event('change'));
    })()`);
    const failedDialog = `[...document.querySelectorAll('${OPEN} .dialog')].find((d) => /couldn’t be built/.test(d.textContent))`;
    const failed = await until(() => settingsPage(`(() => { const d = ${failedDialog}; return d ? d.textContent : null; })()`), 20000, 'the style that couldn’t be built');
    assert(/1 of the styles couldn’t be built/.test(failed) && /Stylus language test/.test(failed) && /Shift\+click Export/.test(failed), 'said: ' + failed);
    await settingsPage(`[...${failedDialog}.querySelectorAll('.btn')].find((b) => b.textContent.trim() === 'OK').click()`);
    const st = await t.main(() => global.__bifrost.webStyles.styles.filter((x) => /Stylus 2 test|Old kind/.test(x.name)).map((x) => x.name + ':' + x.sections.length + ':' + JSON.stringify(x.values || {})));
    assert(JSON.stringify(st.sort()) === JSON.stringify(['Old kind:1:{}', 'Stylus 2 test:1:{"tone":"light"}']), 'brought in: ' + JSON.stringify(st));
    const page2 = await open('http://stylus2.test/');
    const looks = await inTab(page2, "[getComputedStyle(document.body).backgroundColor, getComputedStyle(document.querySelector('p')).color].join(' | ')");
    assert(looks === 'rgb(240, 244, 248) | rgb(9, 8, 7)', 'on the page (Light, as chosen in Stylus; the old kind’s CSS): ' + looks);
  });

  await R.step('your theme on websites: Catppuccin’s styles in Bifrost’s theme (Frost: its colors; Macchiato: that flavor), at once in open tabs, the style’s own accent kept', async () => {
    const ctp = await until(() => t.main(({ webContents }) => { const w = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && /^http:\/\/ctp\.test\//.test(w.getURL())); return w ? w.id : null; }), 3000, 'the ctp.test tab');
    const looks = () => inTab(ctp, "[getComputedStyle(document.body).backgroundColor, getComputedStyle(document.documentElement).getPropertyValue('--ctp-accent').trim()].join(' | ')");
    assert((await looks()) === 'rgb(239, 241, 245) | #d20f39', 'before (its own options, Latte and red): ' + (await looks()));
    await set('appearance.theme', 'frost');
    await toSettings();
    await settingsPage("document.getElementById('web-theme').scrollIntoView({ block: 'start', behavior: 'instant' })");
    await sleep(300);
    await clickIn(settingsId, '[data-path="webStyles.matchTheme"] .switch');
    await until(async () => (await get('webStyles.matchTheme')) === true, 3000, 'on');
    // Frost's base, and its red for the red accent the style was given.
    await until(async () => (await looks()) === 'rgb(14, 28, 51) | #ff7a93', 10000, 'Frost on ctp.test');
    const status = await until(() => settingsPage("(() => { const e = document.querySelector('.theme-match'); return e && /1 of Catppuccin’s 1 style in your theme/.test(e.textContent) ? e.textContent : null; })()"), 5000, 'Settings saying so');
    assert(/Catppuccin’s styles/.test(status), 'status: ' + status);
    await t.shot('webstyles-theme-settings');
    // Catppuccin's own flavor for a Catppuccin theme.
    await set('appearance.theme', 'macchiato');
    await until(async () => (await looks()) === 'rgb(36, 39, 58) | #ed8796', 10000, 'Macchiato on ctp.test');
    const kept = await t.main(() => { const s = global.__bifrost.webStyles.styles.find((x) => x.name === 'ctp.test Catppuccin'); return JSON.stringify([s.values, !!s.themed]); });
    assert(kept === '[{"darkFlavor":"latte","accentColor":"red"},true]', 'its own options kept: ' + kept);
    await front(ctp);
    await sleep(300);
    await t.shot('webstyles-theme');
  });

  await R.step('…kept for the next start: pages in your theme from the start, nothing built again; off, the style’s own options again (and a style an older Bifrost brought in empty from Stylus 2’s backup, built at the start)', async () => {
    // (as Bifrost 0.30.0 and before brought one in: its code and options, no CSS)
    const empty = STYLUS2.replace('@name Stylus 2 test', '@name Came empty').replace('@namespace bifrost.test/stylus2', '@namespace bifrost.test/empty').replace(/#f0f4f8/g, '#e1e2e3');
    await t.main((_, code) => { const ws = global.__bifrost.webStyles; ws.styles.push({ id: 'st-cameempty', name: 'Came empty', enabled: true, code, meta: { name: 'Came empty', namespace: 'bifrost.test/empty', preprocessor: 'less' }, vars: [], values: { tone: 'light' }, sections: [], exclusions: [], origin: 'stylus', installedFrom: '', installedAt: Date.now(), updatedAt: Date.now(), error: '' }); ws.save(); }, empty);
    await until(() => t.main(() => { const ws = global.__bifrost.webStyles; return !ws.theming && !ws.dirty && !ws.themedDirty && !ws.writing; }), 5000, 'saved');
    const dir = await t.main(() => global.__bifrost.profile.dir);
    await t.close();
    t = await launch({ ...OPTS, fresh: false });
    const st = await t.main(() => { const ws = global.__bifrost.webStyles; ws.__built = 0; const b = ws.buildThemed.bind(ws); ws.buildThemed = (...a) => { ws.__built++; return b(...a); }; return JSON.stringify([ws.themeStatus().ready, ws.cssFor('http://ctp.test/').includes('#24273a')]); });
    assert(st === '[1,true]', 'at the start (in your theme, Macchiato): ' + st);
    const came = await until(() => t.main(() => { const s = global.__bifrost.webStyles.styles.find((x) => x.id === 'st-cameempty'); return s && s.sections.length ? s.sections[0].code.replace(/\s+/g, ' ') : null; }), 8000, 'the empty one built');
    assert(/background: #e1e2e3 !important/.test(came) && !/#101820/.test(came), 'built with its options: ' + came);
    const ctp = await open('http://ctp.test/');
    const looks = () => inTab(ctp, "[getComputedStyle(document.body).backgroundColor, getComputedStyle(document.documentElement).getPropertyValue('--ctp-accent').trim()].join(' | ')");
    assert((await looks()) === 'rgb(36, 39, 58) | #ed8796', 'on the page: ' + (await looks()));
    await sleep(3500);
    const built = await t.main(() => global.__bifrost.webStyles.__built);
    assert(built === 0, 'built again: ' + built);
    // (your styles' file as it was: their builds in your theme are kept on their own)
    const fs = await import('node:fs');
    const kept = JSON.parse(fs.readFileSync(dir + '/styles.json', 'utf8')).styles;
    const themed = JSON.parse(fs.readFileSync(dir + '/styles-themed.json', 'utf8')).styles;
    assert(kept.length && !kept.some((s) => s.themed) && Object.keys(themed).length === 1, 'styles.json and styles-themed.json: ' + JSON.stringify([kept.length, kept.some((s) => s.themed), Object.keys(themed).length]));
    // Off: its own options again.
    await set('webStyles.matchTheme', false);
    await until(async () => (await looks()) === 'rgb(239, 241, 245) | #d20f39', 8000, 'its own colors again');
    await set('appearance.theme', 'mocha');
  });

  // ---- Catppuccin for every site
  // What a color becomes (Bifrost's own color work, the same as the page's), as getComputedStyle writes it.
  const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`; };
  const turned = (P, c, role) => rgb(CORE.format(CORE.mapColor(P, CORE.parse(c), role)));
  const LOOK = `(() => {
    const g = (sel, p, root = document) => { const e = root.querySelector(sel); return e ? getComputedStyle(e)[p] : 'none'; };
    const sh = document.querySelector('x-card').shadowRoot;
    return {
      first: window.__first, body: g('body', 'backgroundColor'), text: g('#tx', 'color'), link: g('#ln', 'color'), error: g('#er', 'color'),
      header: g('#hd', 'backgroundColor'), headerLine: g('#hd', 'borderBottomColor'), button: g('#bt', 'backgroundColor') + ' / ' + g('#bt', 'color'),
      alert: g('#al', 'backgroundColor') + ' / ' + g('#al', 'color'), bootstrap: g('#bs', 'backgroundColor') + ' / ' + g('#bs', 'borderTopColor'),
      shadcn: g('#sh', 'backgroundColor'), tailwind: g('#tw', 'backgroundColor'), otherSite: g('#xo', 'backgroundColor') + ' / ' + g('#xo', 'color'),
      styleAttr: g('#in', 'backgroundColor') + ' / ' + g('#in', 'color'), bgcolor: g('#td', 'backgroundColor'), svg: g('#sv', 'fill'),
      script: g('#js', 'backgroundColor') + ' / ' + g('#js', 'color'), component: g('p', 'backgroundColor', sh) + ' / ' + g('p', 'color', sh),
      editor: (() => { const d = document.getElementById('ed').contentDocument; return getComputedStyle(d.body).backgroundColor + ' / ' + getComputedStyle(d.body).color; })(),
      letters: g('#gt', 'backgroundImage'), arrow: (g('#se', 'backgroundImage').match(/stroke='%23([0-9a-f]{6})'/) || [])[1],
    };
  })()`;
  const want = (P) => ({
    first: turned(P, '#ffffff', 'b'), body: turned(P, '#ffffff', 'b'), text: turned(P, '#1f2328', 't'), link: turned(P, '#0969da', 't'), error: turned(P, '#d1242f', 't'),
    header: turned(P, '#f6f8fa', 'b'), headerLine: turned(P, '#d1d9e0', 'd'), button: turned(P, '#1f883d', 'b') + ' / ' + turned(P, '#ffffff', 't'),
    alert: turned(P, '#ddf4ff', 'b') + ' / ' + turned(P, '#0550ae', 't'), bootstrap: turned(P, '#ffffff', 'b') + ' / ' + turned(P, '#dee2e6', 'd'),
    shadcn: turned(P, '#ffffff', 'b'), tailwind: turned(P, '#f3f4f6', 'b'), otherSite: turned(P, '#fff3cd', 'b') + ' / ' + turned(P, '#664d03', 't'),
    styleAttr: turned(P, '#ffeeee', 'b') + ' / ' + turned(P, '#990000', 't'), bgcolor: turned(P, '#ff6600', 'b'), svg: turned(P, '#000000', 't'),
    script: turned(P, '#fdecea', 'b') + ' / ' + turned(P, '#611a15', 't'), component: turned(P, '#e7f5ff', 'b') + ' / ' + turned(P, '#1864ab', 't'),
    editor: turned(P, '#ffffff', 'b') + ' / ' + turned(P, '#000000', 't'),
    letters: 'linear-gradient(90deg, ' + turned(P, '#ff0080', 't') + ', ' + turned(P, '#7928ca', 't') + ')', arrow: CORE.format(CORE.mapColor(P, CORE.parse('#343a40'), 't')).slice(1),
  });
  const MOCHA = CORE.prepare(CAT.PALETTES.mocha);
  const differ = (got, exp) => Object.keys(exp).filter((k) => got[k] !== exp[k]).map((k) => `${k}: ${got[k]} (want ${exp[k]})`);
  let paint;

  await R.step('Catppuccin for every site, turned on in Settings: a light page in Catppuccin’s colors at once, and from its first paint: backgrounds, text, links, lines, variables (Bootstrap’s, shadcn’s, Tailwind’s), style="", bgcolor, an SVG’s fill, another site’s stylesheet, a rule its script adds, a web component, a frame, a frame the page writes itself (a rich text editor), a gradient on letters, an SVG arrow written into the stylesheet', async () => {
    await set('webStyles.dark', false);
    await set('webStyles.darkSites', {});
    // (websites told dark, dark mode off: Mocha, without Chromium's dark mode; till the end of the step after next)
    await set('appearance.webTheme', 'dark');
    paint = await open('http://paint.test/');
    assert((await inTab(paint, 'getComputedStyle(document.body).backgroundColor')) === 'rgb(255, 255, 255)', 'before: its own white');
    // (Settings: not open since Bifrost started again, or when this step runs on its own)
    const hasSettings = await t.main(({ webContents }) => webContents.getAllWebContents().some((w) => w.getType() === 'webview' && w.getURL().startsWith('bifrost://settings')));
    // (and its tab's id now: Bifrost may have brought Settings back as it started again, in a tab of its own)
    if (hasSettings) settingsId = await t.main(({ webContents }) => webContents.getAllWebContents().find((w) => w.getType() === 'webview' && w.getURL().startsWith('bifrost://settings')).id);
    if (!hasSettings) {
      await t.main((_, url) => global.__bifrost.registry.list().find((c) => !c.isPrivate).send('open-url', { url }), 'bifrost://settings/#web-theme');
      settingsId = await until(() => t.main(({ webContents }) => { const w = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && w.getURL().startsWith('bifrost://settings')); return w && !w.isLoading() ? w.id : null; }), 8000, 'Settings');
      await until(() => settingsPage("!!document.querySelector('[data-path=\"webStyles.recolor\"] input')"), 8000, 'the switch');
    }
    await toSettings();
    await settingsPage("document.getElementById('web-theme').scrollIntoView({ block: 'start', behavior: 'instant' })");
    await sleep(300);
    await clickIn(settingsId, '[data-path="webStyles.recolor"] .switch');
    await until(async () => (await get('webStyles.recolor')) === true, 3000, 'on');
    // The open page, at once (its first paint was before: that one's its own white).
    const exp = want(MOCHA);
    await until(async () => { const got = await inTab(paint, LOOK); return differ(got, { ...exp, first: got.first }).length === 0; }, 8000, 'the open page in Mocha');
    // A page opened now: from its first paint.
    const again = await open('http://paint.test/?again');
    const got = await until(async () => { const g = await inTab(again, LOOK); return differ(g, exp).length ? null : g; }, 8000, 'a new page in Mocha').catch(async (e) => { throw new Error(e.message + '\n' + differ(await inTab(again, LOOK), exp).join('\n')); });
    assert(got.first === rgb(CAT.PALETTES.mocha.base), 'its first paint: ' + got.first);
    const frame = await t.main(({ webContents }, id) => webContents.fromId(id).mainFrame.frames[0].executeJavaScript('getComputedStyle(document.body).backgroundColor + " / " + getComputedStyle(document.body).color'), again);
    assert(frame === turned(MOCHA, '#ffffff', 'b') + ' / ' + turned(MOCHA, '#333333', 't'), 'the frame: ' + frame);
    // (the page's own colors aren't changed: Bifrost's stylesheets go after them; style="" keeps its own too)
    const own = await inTab(again, "(() => { const s = document.getElementById('in').style; return [getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim(), s.backgroundColor, s.color]; })()");
    assert(JSON.stringify(own) === '["#ffffff","rgb(255, 238, 238)","rgb(153, 0, 0)"]', 'its own: ' + JSON.stringify(own));
    await front(again);
    await sleep(300);
    await t.shot('webstyles-recolor');
    await t.main(({ webContents }, id) => webContents.fromId(id).close(), again);
  });

  await R.step('Catppuccin for every site: a big stylesheet the site’s next page has from the browser’s cache isn’t read again (what was read of it is kept, for that site), and the page is the same; one sent anew is read again (its changed color shows); one that comes when the page’s timing says nothing of it isn’t read again either, unless it was sent anew', async () => {
    const was = { dark: await get('webStyles.dark'), recolor: await get('webStyles.recolor') };
    await set('webStyles.dark', false);
    await set('webStyles.recolor', true);
    const stats = (id) => t.main(async ({ webContents }, id) => JSON.parse(await webContents.fromId(id).executeJavaScriptInIsolatedWorld(999, [{ code: 'JSON.stringify(globalThis.__bifrostRecolor)' }])), id);
    const look = (id) => inTab(id, "[getComputedStyle(document.getElementById('t')).color, getComputedStyle(document.getElementById('t')).backgroundColor, getComputedStyle(document.getElementById('l')).color]");
    const a = await open('http://big.test/');
    const want = await until(async () => { const l = await look(a); return l[0] === turned(MOCHA, '#664d03', 't') && l[2] === turned(MOCHA, '#aa0000', 't') ? l : null; }, 8000, 'the first page turned');
    const s1 = await stats(a);
    assert(!s1.cached, 'the first page read nothing kept: ' + JSON.stringify(s1));
    await sleep(800);
    const b = await open('http://big.test/');
    const got = await until(async () => { const l = await look(b); return l[2] === turned(MOCHA, '#00aa00', 't') ? l : null; }, 8000, 'the next page, its new color turned');
    const s2 = await stats(b);
    assert(s2.cached >= 1, 'the next page read the kept stylesheet again: ' + JSON.stringify(s2));
    assert(got[0] === want[0] && got[1] === want[1], 'the kept one’s colors differ: ' + JSON.stringify({ want, got }));
    const closeAll = () => t.main(({ webContents }) => { for (const w of webContents.getAllWebContents()) if (w.getType() === 'webview' && /big\.test/.test(w.getURL())) w.close(); });
    await closeAll();
    // One put in late, when the page's timing says nothing of it any more; and one sent anew with the same size, and the same
    // rules where it's told apart: what's kept is used, and put right a moment later.
    const lateLook = (id) => inTab(id, "[getComputedStyle(document.getElementById('l')).color, getComputedStyle(document.getElementById('l')).backgroundImage, getComputedStyle(document.getElementById('m')).outlineColor]");
    const lateWant = (mid) => [turned(MOCHA, '#0000aa', 't'), `linear-gradient(${turned(MOCHA, '#ffffff', 'b')}, ${turned(MOCHA, '#ffffff', 'b')})`, turned(MOCHA, mid, 'd')];
    const c = await open('http://big.test/late');
    await until(async () => JSON.stringify(await lateLook(c)) === JSON.stringify(lateWant('#aa0000')) || null, 8000, 'the first page with late ones turned').catch(async (e) => { throw new Error(e.message + ' ' + JSON.stringify([await lateLook(c), lateWant('#aa0000')])); });
    const s3 = await stats(c);
    await sleep(3200);
    const d = await open('http://big.test/late');
    await until(async () => JSON.stringify(await lateLook(d)) === JSON.stringify(lateWant('#00aa00')) || null, 8000, 'the next page, its changed color turned').catch(async (e) => { throw new Error(e.message + ' ' + JSON.stringify([await lateLook(d), lateWant('#00aa00')])); });
    const s4 = await stats(d);
    assert(s4.cached >= 2 && s4.rules < s3.rules - 400, 'the late one, read again: ' + JSON.stringify([s3, s4]));
    await closeAll();
    await set('webStyles.dark', was.dark);
    await set('webStyles.recolor', was.recolor);
    await sleep(400);
  });

  await R.step('Catppuccin for every site on a page built as Google builds theirs: icons drawn as pictures from another site (a sprite, an <img>, an SVG) in text’s colors, and a product’s name in Google’s gray in a picture wider than an icon’s (Drive’s “Google Drive”: dim on the dark base), one the main process can’t read read by the page (a GIF standing for Google’s WebP); a logo and a photo kept; icons drawn as masks in text’s color; Google’s four colors in an SVG kept; white on a one-color icon base; the banner’s white letters kept; pages drawn on a canvas turned around; white on a strong blue still reads; in Latte, a black icon left as it is', async () => {
    const was = { webTheme: await get('appearance.webTheme'), match: await get('webStyles.matchTheme'), recolor: await get('webStyles.recolor') };
    await set('webStyles.matchTheme', false);
    await set('webStyles.recolor', true);
    const g = await open('http://gsite.test/');
    await front(g);
    const look = () => inTab(g, `(() => { const cs = (s) => getComputedStyle(document.querySelector(s)); return {
      sprite: cs('#sprite').backgroundImage.slice(0, 27), pic: cs('#pic').content.slice(0, 27), svg: cs('#svgimg').content.slice(0, 29), logo: cs('#logo').content, photo: cs('#photo').content, lockup: cs('#lockup').content.slice(0, 27), lockgif: cs('#lockgif').content.slice(0, 27),
      mask: cs('#mask').backgroundColor, mask2: cs('#mask2').backgroundColor, mask3: cs('#mask3').backgroundColor, glogo: cs('#glogo rect').fill, duo: cs('#duoline').fill, banner: cs('#bt').color, b2: cs('#b2t').color,
      card: cs('#fht').color, cardPic: document.getElementById('fht').getAttribute('data-bifrost-pic'),
      paper: document.getElementById('paper').getAttribute('data-bifrost-ink'), ink: document.getElementById('ink').getAttribute('data-bifrost-ink'), sheet: document.getElementById('sheet').getAttribute('data-bifrost-ink'), chip: [cs('#chip').color, cs('#chip').backgroundColor] }; })()`);
    const M = CAT.PALETTES.mocha;
    const exp = { sprite: 'url("data:image/png;base64,', pic: 'url("data:image/png;base64,', svg: 'url("data:image/svg+xml;base6', logo: 'normal', photo: 'normal', lockup: 'url("data:image/png;base64,', lockgif: 'url("data:image/png;base64,',
      mask: turned(MOCHA, '#444746', 't'), mask2: rgb(M.subtext1), mask3: turned(MOCHA, '#444746', 't'), glogo: 'rgb(66, 133, 244)', duo: rgb(M.base), banner: 'rgb(255, 255, 255)', b2: 'rgb(255, 255, 255)',
      card: turned(MOCHA, '#000000', 't'), cardPic: null, paper: 'paper', ink: 'ink', sheet: 'paper' };
    const diff = (got, want) => Object.keys(want).filter((k) => got[k] !== want[k]).map((k) => `${k}: ${got[k]} (want ${want[k]})`);
    const got = await until(async () => { const x = await look(); return diff(x, exp).length ? null : x; }, 12000, 'the page in Mocha').catch(async (e) => { throw new Error(e.message + '\n' + diff(await look(), exp).join('\n')); });
    const [fg, bg] = got.chip.map((c) => CORE.parse(c));
    assert(CORE.ratio(CORE.lum(fg), CORE.lum(bg)) >= 2.4, 'white on the strong blue: ' + got.chip);
    // (on screen: the sprite's glyph light, a canvas page dark with light letters)
    const [sx, sy] = await centerOf(g, '#sprite');
    assert(await lightest(g, sx - 12, sy - 12, 24, 24) > 180, 'the sprite’s glyph light');
    const [px, py] = await centerOf(g, '#paper');
    assert(lightness(await pixelAt(g, px + 190, py + 70)) < 0.3 && await lightest(g, px - 190, py - 70, 300, 26) > 180, 'the canvas page');
    await sleep(300);
    await t.shot('webstyles-recolor-google');
    // Latte (websites light, with dark mode off): a black icon shows on it as it is; the banner's letters still white.
    await set('appearance.webTheme', 'browser');
    await until(async () => { const x = await look(); return x.pic === 'normal' && /^url\("http/.test(x.sprite) && x.banner === 'rgb(255, 255, 255)' && x.b2 === 'rgb(255, 255, 255)' && x.card === turned(CORE.prepare(CAT.PALETTES.latte), '#000000', 't') && !x.cardPic && !x.paper ? x : null; }, 10000, 'Latte').catch(async (e) => { throw new Error(e.message + ' ' + JSON.stringify(await look())); });
    await set('appearance.webTheme', was.webTheme);
    await set('webStyles.matchTheme', was.match);
    await set('webStyles.recolor', was.recolor);
    await t.main(({ webContents }, id) => webContents.fromId(id).close(), g);
  });

  await R.step('a page built as Classroom builds theirs, in dark mode and in Catppuccin for every site: previews of documents, Classroom’s size (pictures from another site, looked at on the screen, one cut by a rounded card; one from the page’s site; one as a background) turned as paper is, a photo left; the rounded corner Classroom draws in an SVG in its page’s white dark (in Catppuccin’s colors, what’s behind it: it blended in), a gray SVG icon light (Chromium’s own doing in dark mode), white on a blue button left; an icon drawn as a mask in a toolbar shown later light; none of it in Latte', async () => {
    const marks = async (g) => ({ ...(await inkMarks(g)) });
    const want = { docx: 'paper', docs: 'paper', thumb: 'paper', corner: 'svg', ti: 'mask' };
    const diff = (got, w) => Object.keys(w).filter((k) => got[k] !== w[k]).map((k) => `${k}: ${got[k]} (want ${w[k]})`);
    const was = { webTheme: await get('appearance.webTheme'), match: await get('webStyles.matchTheme'), recolor: await get('webStyles.recolor') };
    // (dark mode alone: Catppuccin for every site, on from the steps before, would be over it)
    await set('webStyles.recolor', false);
    await set('webStyles.dark', true);
    let g = await open('http://classroom.google.test/');
    await front(g);
    const m = await until(async () => { const k = await marks(g); return diff(k, want).length ? null : k; }, 10000, 'dark mode: the previews, the SVGs, the late icon marked').catch(async (e) => { throw new Error(e.message + '\n' + diff(await marks(g), want).join('\n')); });
    assert(!m.photo2 && !m.check && !m.sv, 'the photo, the white icon on blue and the gray icon (Chromium turns that) left: ' + JSON.stringify(m));
    for (const id of ['#docx', '#thumb']) {
      const [x, y] = await centerOf(g, id);
      assert(lightness(await pixelAt(g, x - 52, y - 34)) < 0.3, id + ': the preview’s paper dark on screen');
    }
    const [cx, cy] = await centerOf(g, '#corner');
    // (dark, and drawn: the card under it is darker still)
    const corner = await pixelAt(g, cx - 20, cy - 20), card = await pixelAt(g, cx + 30, cy + 30);
    assert(lightness(corner) < 0.3 && corner[1] > card[1] + 4, 'the corner dark on screen, over the card: ' + corner + ' / ' + card);
    const [ix, iy] = await centerOf(g, '#sv');
    assert(await lightest(g, ix - 12, iy - 12, 24, 24) > 150, 'the gray SVG icon light');
    const [tx, ty] = await centerOf(g, '#ti');
    assert(await lightest(g, tx - 10, ty - 10, 20, 20) > 150, 'the late mask icon light');
    await sleep(300);
    await t.shot('webstyles-dark-classroom');
    await set('webStyles.dark', false);
    await until(async () => Object.keys(await marks(g)).length === 0, 5000, 'the marks gone');
    await t.main(({ webContents }, id) => webContents.fromId(id).close(), g);
    // Catppuccin for every site (Mocha): the previews turned; SVG fills: the page's white a background's, a gray an icon's
    await set('webStyles.matchTheme', false);
    await set('appearance.webTheme', 'dark');
    await set('webStyles.recolor', true);
    g = await open('http://classroom.google.test/?mocha');
    await front(g);
    const fills = () => inTab(g, "(() => { const f = (s) => getComputedStyle(document.querySelector(s)).fill; return { corner: f('#corner path'), sv: f('#sv path'), check: f('#check path') }; })()");
    const wantFills = { corner: turned(MOCHA, '#f8fafd', 'b'), sv: turned(MOCHA, '#444746', 't'), check: turned(MOCHA, '#ffffff', 't') };
    await until(async () => { const k = await marks(g); return k.docx === 'paper' && k.docs === 'paper' && k.thumb === 'paper' && !k.photo2 ? k : null; }, 10000, 'Mocha: the previews').catch(async (e) => { throw new Error(e.message + ' ' + JSON.stringify(await marks(g))); });
    await until(async () => { const f = await fills(); return diff(f, wantFills).length ? null : f; }, 6000, 'Mocha: the SVGs’ fills').catch(async (e) => { throw new Error(e.message + '\n' + diff(await fills(), wantFills).join('\n')); });
    const [dx, dy] = await centerOf(g, '#docx');
    assert(lightness(await pixelAt(g, dx - 52, dy - 34)) < 0.3, 'Mocha: the preview’s paper dark on screen');
    await sleep(300);
    await t.shot('webstyles-recolor-classroom');
    await set('appearance.webTheme', 'browser');
    await until(async () => { const k = await marks(g); return !k.docx && !k.docs && !k.thumb ? true : null; }, 6000, 'Latte: the previews as they are').catch(async (e) => { throw new Error(e.message + ' ' + JSON.stringify(await marks(g))); });
    await set('appearance.webTheme', was.webTheme);
    await set('webStyles.matchTheme', was.match);
    await set('webStyles.recolor', was.recolor);
    await t.main(({ webContents }, id) => webContents.fromId(id).close(), g);
  });

  await R.step('…Catppuccin for every site and your style for the site: yours over it; a page one of your styles is for left to that style; off for a site in its info popover (and by the launcher’s command), and on again; in your theme’s colors while websites match it, where it’s as dark or light as they are (Frost for dark ones, Latte for light; Mocha for dark ones in a light theme, Latte for light ones in a dark theme); Latte for websites told they’re light; no other site’s stylesheet read from your own network; off in Settings: the site’s own colors', async () => {
    const look = () => inTab(paint, LOOK);
    // Your style for the site (its info popover's): after Bifrost's, so it wins.
    await t.main((_, css) => { global.__bifrost.db.setSiteSetting('paint.test', 'css', css); global.__bifrost.webStyles.pushAll(); }, 'header { background: rgb(1, 2, 3) }');
    await until(async () => (await look()).header === 'rgb(1, 2, 3)', 3000, 'your style over it');
    await t.main(() => { global.__bifrost.db.setSiteSetting('paint.test', 'css', ''); global.__bifrost.webStyles.pushAll(); });
    await until(async () => (await look()).header === turned(MOCHA, '#f6f8fa', 'b'), 3000, 'without it');
    // ctp.test has a style of yours (Catppuccin's, from the steps before; and one more here): Bifrost leaves it to that.
    const ownId = await t.main(async (_, code) => (await global.__bifrost.webStyles.put(code)).id, '/* ==UserStyle==\n@name Recolor test\n@namespace bifrost.test/recolor\n@version 1.0.0\n==/UserStyle== */\n@-moz-document domain("ctp.test") { html { outline: 0 } }');
    const ctp = await open('http://ctp.test/?recolor');
    const sheets = await inTab(ctp, 'document.adoptedStyleSheets.length');
    assert(sheets === 1, 'ctp.test: only its style (' + sheets + ' stylesheets)');
    await front(ctp);
    await sleep(300);
    await t.ui(() => document.getElementById('site-btn').click());
    const said = await until(() => t.ui(() => { const r = document.querySelector('.si-pop [data-row=recolor]'); return r ? r.textContent : null; }), 3000, 'the row on ctp.test');
    assert(/One of your styles is for this page/.test(said), 'ctp.test’s row: ' + said);
    await t.ui(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    await t.main((_, id) => global.__bifrost.webStyles.remove(id), ownId);
    // Off for paint.test in its info popover: its own colors at once; on again.
    await front(paint);
    await sleep(300);
    await t.ui(() => document.getElementById('site-btn').click());
    const row = await until(() => t.ui(() => { const r = document.querySelector('.si-pop [data-row=recolor]'); return r ? r.textContent : null; }), 3000, 'the row');
    assert(/Catppuccin colors/.test(row) && /In Catppuccin’s colors/.test(row), 'the row: ' + row);
    await t.ui(() => document.querySelector('.si-pop [data-row=recolor] input').click());
    await until(async () => JSON.stringify(await get('webStyles.recolorSites')) === '{"paint.test":false}', 3000, 'off for paint.test');
    await until(async () => { const l = await look(); return l.body === 'rgb(255, 255, 255)' && l.link === 'rgb(9, 105, 218)' && l.styleAttr === 'rgb(255, 238, 238) / rgb(153, 0, 0)'; }, 5000, 'its own colors');
    // (all of it gone a moment after the colors are: style="" given back as the page wrote it)
    const leftNow = () => inTab(paint, "[document.querySelectorAll('[data-bifrost-c]').length, document.adoptedStyleSheets.length, document.getElementById('in').style.cssText]");
    await until(async () => JSON.stringify(await leftNow()) === '[0,0,"background: rgb(255, 238, 238); color: rgb(153, 0, 0);"]', 3000, 'nothing of Bifrost’s left').catch(async (e) => { throw new Error(e.message + ': ' + JSON.stringify(await leftNow())); });
    await t.ui(() => document.querySelector('.si-pop [data-row=recolor] input').click());
    await until(async () => JSON.stringify(await get('webStyles.recolorSites')) === '{}', 3000, 'on again (as every site)');
    await until(async () => differ(await look(), { ...want(MOCHA), first: (await look()).first }).length === 0, 5000, 'Mocha again').catch(async (e) => { throw new Error(e.message + '\n' + differ(await look(), want(MOCHA)).join('\n')); });
    await t.ui(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    // The same from the launcher's command, "Catppuccin colors on this site".
    await t.ui(() => window.__wbTest.command('toggleRecolorSite'));
    await until(async () => JSON.stringify(await get('webStyles.recolorSites')) === '{"paint.test":false}' && (await look()).body === 'rgb(255, 255, 255)', 5000, 'off by the command');
    await t.ui(() => window.__wbTest.command('toggleRecolorSite'));
    await until(async () => JSON.stringify(await get('webStyles.recolorSites')) === '{}' && (await look()).body === rgb(CAT.PALETTES.mocha.base), 5000, 'on by the command');
    // Your theme's colors, while websites match it, where it's as dark or light as they are (websites told dark).
    await set('appearance.theme', 'frost');
    await set('webStyles.matchTheme', true);
    const frost = CAT.fullPalette(CAT.themeBuild(THEMES.resolve({ theme: 'frost' }, {})));
    await until(async () => (await look()).body === rgb(frost.base) && (await look()).link === turned(CORE.prepare(frost), '#0969da', 't'), 8000, 'Frost');
    // A light theme, websites told dark: Mocha (it was the theme's Latte, whatever they were told).
    await set('appearance.theme', 'latte');
    await until(async () => (await look()).body === rgb(CAT.PALETTES.mocha.base), 8000, 'Mocha for dark websites in a light theme');
    // …told light (dark mode off, Appearance's default): the theme's.
    await set('appearance.webTheme', 'browser');
    const LATTE = CORE.prepare(CAT.PALETTES.latte);
    await until(async () => differ(await look(), { ...want(LATTE), first: (await look()).first }).length === 0, 8000, 'Latte').catch(async (e) => { throw new Error(e.message + '\n' + differ(await look(), want(LATTE)).join('\n')); });
    await t.shot('webstyles-recolor-latte');
    // A dark theme, websites told light: Latte (Frost only where they're dark).
    await set('appearance.theme', 'frost');
    await until(async () => (await look()).body === rgb(CAT.PALETTES.latte.base), 8000, 'Latte for light websites in a dark theme');
    // Not matching it: Latte for websites told they're light, Mocha for dark.
    await set('webStyles.matchTheme', false);
    await set('appearance.theme', 'mocha');
    await until(async () => (await look()).body === rgb(CAT.PALETTES.latte.base), 8000, 'Latte for light websites');
    await set('appearance.webTheme', 'dark');
    await until(async () => (await look()).body === rgb(CAT.PALETTES.mocha.base), 8000, 'Mocha again');
    // Other sites' stylesheets Bifrost reads for a page: none from your own network for a page from the web
    // (a router's, a printer's), though a page on your own network may have them.
    const reach = await t.main(async ({ session }) => {
      const ws = global.__bifrost.webStyles, ses = session.defaultSession;
      return [await ws.cssReachable(ses, 'http://192.168.1.10/a.css', 'https://site.invalid/'), await ws.cssReachable(ses, 'http://[::1]/a.css', 'https://site.invalid/'),
        await ws.cssReachable(ses, 'http://printer/a.css', 'https://site.invalid/'), await ws.cssReachable(ses, 'http://10.0.0.5/a.css', 'http://intranet.corp/'),
        await ws.cssReachable(ses, 'https://cdn.invalid/a.css', 'https://site.invalid/')];
    });
    assert(JSON.stringify(reach) === '[false,false,false,true,true]', 'what’s read: ' + JSON.stringify(reach));
    // Off in Settings.
    await toSettings();
    await settingsPage("document.getElementById('web-theme').scrollIntoView({ block: 'start', behavior: 'instant' })");
    await sleep(300);
    await clickIn(settingsId, '[data-path="webStyles.recolor"] .switch');
    await until(async () => (await get('webStyles.recolor')) === false, 3000, 'off');
    await until(async () => { const l = await look(); return l.body === 'rgb(255, 255, 255)' && l.component === 'rgb(231, 245, 255) / rgb(24, 100, 171)' && l.editor === 'rgb(255, 255, 255) / rgb(0, 0, 0)' && l.arrow === '343a40'; }, 5000, 'its own colors again');
    await set('appearance.webTheme', 'browser');
  });

  // A tab that lands on prefix (through redirects, a page that changes its own address): its id once loaded, and
  // when (ms from asking).
  const openTo = async (url, prefix) => {
    const t0 = Date.now();
    await t.main((_, url) => global.__bifrost.registry.list().find((c) => !c.isPrivate).send('open-url', { url }), url);
    const id = await until(() => t.main(({ webContents }, prefix) => { const w = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && w.getURL().startsWith(prefix) && !w.isLoading()); return w ? w.id : null; }, prefix), 10000, 'the page ' + prefix);
    return { id, at: Date.now() - t0, t0 };
  };
  const learnedNow = async () => { const dir = await t.main(() => global.__bifrost.profile.dir); const fs = await import('node:fs'); try { return fs.readFileSync(dir + '/web-dark-learned.json', 'utf8'); } catch { return ''; } };

  await R.step('dark mode on a page that says it has a dark theme and is white (as Classroom’s): dark within a moment of being drawn, without a reload, reached through a redirect from another site and changing its own address as it loads (it stayed white until it was reloaded); a picture drawn in light grays on a white part of a page Chromium leaves alone kept as it is (Classroom’s turned black); a page that says it’s “only light” (as Apple’s) left as it asks, as in Chrome, and darkened where you choose Bifrost’s dark mode for its site (as it was again when that’s off)', async () => {
    await set('webStyles.dark', true);
    const a = await openTo('http://go.test/r?to=' + encodeURIComponent('http://saysdark.test/'), 'http://saysdark.test/');
    await front(a.id);
    const token = await inTab(a.id, 'window.__token');
    const darkAt = await until(async () => (dark(await pixel(a.id)) ? Date.now() - a.t0 : null), 6000, 'the page darkened');
    assert(darkAt - a.at < 1500, `dark ${darkAt - a.at} ms after it loaded`);
    assert((await inTab(a.id, 'window.__token')) === token, 'reloaded');
    await until(async () => /saysdark\.test/.test(await learnedNow()), 3000, 'remembered').catch(async (e) => { throw new Error(e.message + ': ' + (await learnedNow())); });
    console.log(`      (loaded at ${a.at} ms, dark at ${darkAt} ms)`);
    // Its own dark theme with a white panel, which Chromium leaves alone: the panel's light picture as it is.
    const o = await openTo('http://ownart.test/', 'http://ownart.test/');
    await front(o.id);
    await sleep(1500);
    const marks = await inkMarks(o.id);
    const [ax, ay] = await centerOf(o.id, '#art');
    const art = await pixelAt(o.id, ax - 100, ay - 50);
    assert(!marks.art && lightness(art) > 0.9, 'the picture: ' + JSON.stringify({ marks, art }));
    // "Only light": as it asks, unless you choose Bifrost's dark mode for its site.
    const l = await openTo('http://onlylight.test/', 'http://onlylight.test/');
    await front(l.id);
    const meta = () => inTab(l.id, "[...document.querySelectorAll('meta[name=color-scheme]')].map((m) => m.content + '|' + (m.getAttribute('data-bifrost-cs') || '')).join(',')");
    await sleep(1500);
    const asked = { px: await pixel(l.id), meta: await meta() };
    assert(white(asked.px) && asked.meta === 'only light|', 'the “only light” page as it asks: ' + JSON.stringify(asked));
    await set('webStyles.darkSites', { 'onlylight.test': 'bifrost' });
    await until(async () => dark(await pixel(l.id)), 6000, 'the “only light” page darkened, Bifrost’s dark mode chosen for it');
    assert((await meta()) === 'light|only light', 'its meta: ' + (await meta()));
    await t.shot('webstyles-dark-says-dark');
    await set('webStyles.darkSites', { 'onlylight.test': false });
    await until(async () => (await meta()) === 'only light|' && white(await pixel(l.id)), 5000, 'as it was with dark mode off');
    await set('webStyles.darkSites', { 'onlylight.test': 'bifrost' });
    await until(async () => dark(await pixel(l.id)), 5000, 'dark again');
    await set('webStyles.darkSites', {});
    await until(async () => (await meta()) === 'only light|' && white(await pixel(l.id)), 5000, 'as it asks again, the choice taken back');
    for (const id of [a.id, o.id, l.id]) await t.main(({ webContents }, id) => webContents.fromId(id).close(), id);
  });

  await R.step('dark mode and Catppuccin for every site: a product’s photo multiplied with its tile’s light gray (as Amazon’s: mix-blend-mode: multiply, its white taken out) drawn as it is, its white with it — it went all dark on the tile darkened, its black product lost in it; one over a photo left as the page has it, and in dark mode one on a color Chromium leaves (Amazon’s yellow)', async () => {
    await set('webStyles.dark', true);
    await set('webStyles.darkSites', {});
    for (const recolor of [false, true]) {
      await set('webStyles.recolor', recolor);
      await sleep(300);
      const b = await openTo('http://tiles.test/blend?' + recolor, 'http://tiles.test/blend');
      await front(b.id);
      const marks = () => inTab(b.id, "['p1', 'p2', 'p3'].map((id) => document.getElementById(id).hasAttribute('data-bifrost-blend'))");
      await until(async () => (await marks())[0], 6000, 'the photo on the light gray tile drawn as it is').catch(async (e) => { throw new Error(e.message + ' ' + JSON.stringify(await marks())); });
      const m = await marks();
      assert(!m[1] && m[2] === recolor, (recolor ? 'Catppuccin' : 'dark mode') + ': over a photo as it is, on yellow ' + (recolor ? 'drawn as it is' : 'as it is') + ': ' + JSON.stringify(m));
      // (the photo's corner, white, and its middle, the black device, both there to see)
      const [cx, cy] = await centerOf(b.id, '#p1');
      const corner = await pixelAt(b.id, cx - 70, cy - 70), middle = await pixelAt(b.id, cx, cy);
      assert(lightness(corner) > 0.9 && lightness(middle) < 0.2, 'the photo: ' + JSON.stringify({ corner, middle }));
      if (!recolor) await t.shot('webstyles-dark-blend');
      await t.main(({ webContents }, id) => webContents.fromId(id).close(), b.id);
    }
    await set('webStyles.recolor', false);
  });

  await R.step('dark mode: a part of a page that says it’s only light, in a page that says nothing (as CNN’s sections: color-scheme: light only), darkened with the rest of it — its light gray card dark, its dark text on the page’s white light (the card stayed light, the text dark on the page darkened around it); a page that says it’s only light all of it left light all of it, a part of it that says plain light too (Chromium darkened that part alone)', async () => {
    await set('webStyles.dark', true);
    await set('webStyles.recolor', false);
    await set('webStyles.darkSites', {});
    // (the darkest and the lightest pixel in an element)
    const span = async (id, sel) => {
      const r = await inTab(id, `(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; })()`);
      return t.main(async ({ webContents }, [id, r]) => {
        const b = (await webContents.fromId(id).capturePage({ x: r[0], y: r[1], width: r[2], height: r[3] })).toBitmap();
        let lo = null, hi = null, l = 766, h = -1;
        for (let i = 0; i < b.length; i += 4) { const v = b[i] + b[i + 1] + b[i + 2]; if (v < l) { l = v; lo = [b[i + 2], b[i + 1], b[i]]; } if (v > h) { h = v; hi = [b[i + 2], b[i + 1], b[i]]; } }
        return { lo, hi };
      }, [id, r]);
    };
    const z = await openTo('http://zones.test/', 'http://zones.test/');
    await front(z.id);
    await sleep(1500);
    const card = await span(z.id, '#card');
    const story = await span(z.id, '#story');
    const scheme = await inTab(z.id, "getComputedStyle(document.getElementById('zone')).colorScheme");
    assert(dark(card.lo) && lightness(card.hi) > 0.6, 'the card, its words: ' + JSON.stringify(card));
    assert(dark(story.lo) && lightness(story.hi) > 0.7, 'the story on the page’s white: ' + JSON.stringify(story));
    assert(scheme === 'normal', 'the section’s color-scheme: ' + scheme);
    await t.shot('webstyles-dark-zones');
    const w = await openTo('http://zones.test/whole', 'http://zones.test/whole');
    await front(w.id);
    await sleep(1500);
    const part = await span(w.id, '#part');
    const top = await span(w.id, 'header');
    assert(white(part.lo) && white(part.hi), 'the part that says plain light: ' + JSON.stringify(part));
    assert(white(top.hi) && lightness(top.lo) < 0.3, 'the page, its words: ' + JSON.stringify(top));
    for (const id of [z.id, w.id]) await t.main(({ webContents }, id) => webContents.fromId(id).close(), id);
  });

  await R.step('Catppuccin’s styles: a page one of them is for is told dark in dark mode, for the style’s dark flavor, even on a site told light for Chromium’s dark mode (the style was Latte there); one that doesn’t take on its page (as YouTube’s, written for the variables YouTube had before) gets Catppuccin for every site too, at once and from then on, and one that gives a page Catppuccin’s background and leaves its text black; a style of a few lines for many sites (as Catppuccin’s for Shinigami Eyes) leaves Catppuccin for every site on there', async () => {
    await set('webStyles.dark', true);
    await set('webStyles.recolor', false);
    const told = (id) => t.main(({ webContents }, id) => { const w = webContents.fromId(id); const wt = global.__require('./web-theme'); return JSON.stringify({ ...wt.perTab(w.getURL(), w), on: wt.darkModeOn(w) }); }, id);
    // ctp.test's Catppuccin style (from the steps before): told dark, for its dark flavor, even with Chromium's dark
    // mode chosen for the site (as for a site whose own dark theme isn't one: told light, the style was Latte).
    await set('webStyles.darkSites', { 'ctp.test': 'bifrost' });
    const c = await openTo('http://ctp.test/?again', 'http://ctp.test/');
    assert((await told(c.id)) === '{"scheme":"dark","dark":true,"on":true}', 'ctp.test: ' + (await told(c.id)));
    assert((await inTab(c.id, "matchMedia('(prefers-color-scheme: dark)').matches")) === true, 'ctp.test told dark');
    await set('webStyles.darkSites', {});
    // A style that doesn't take, with Catppuccin for every site on.
    await set('webStyles.recolor', true);
    const ytId = await t.main(async (_, code) => (await global.__bifrost.webStyles.put(code)).id, YTLIKE_CTP);
    const y = await openTo('http://ytlike.test/', 'http://ytlike.test/');
    await front(y.id);
    const P = CAT.PALETTES.mocha;
    const ctpBg = (c) => ['base', 'mantle', 'crust', 'surface0', 'surface1', 'surface2'].some((k) => { const n = parseInt(P[k].slice(1), 16); return Math.abs(c[0] - ((n >> 16) & 255)) <= 6 && Math.abs(c[1] - ((n >> 8) & 255)) <= 6 && Math.abs(c[2] - (n & 255)) <= 6; });
    const first = await pixel(y.id);
    assert(first[0] === 15 && first[1] === 15 && first[2] === 15, 'its own black first: ' + first);
    await until(async () => ctpBg(await pixel(y.id)), 9000, 'Catppuccin for every site there').catch(async (e) => { throw new Error(e.message + ' ' + (await pixel(y.id))); });
    const dir = await t.main(() => global.__bifrost.profile.dir);
    const fs = await import('node:fs');
    await until(() => { try { return /ytlike\.test/.test(fs.readFileSync(dir + '/styles-missed.json', 'utf8')); } catch { return false; } }, 3000, 'remembered');
    const y2 = await openTo('http://ytlike.test/again', 'http://ytlike.test/again');
    await front(y2.id);
    assert(ctpBg(await pixel(y2.id)), 'its next page from the start: ' + (await pixel(y2.id)));
    await t.main((_, id) => global.__bifrost.webStyles.remove(id), ytId);
    // One that gives the page Catppuccin's background and leaves its text in the page's own black (Catppuccin's
    // Google style on Google's "unusual traffic" page: black on Mocha's base): Catppuccin for every site too.
    const sorryId = await t.main(async (_, code) => (await global.__bifrost.webStyles.put(code)).id, SORRY_CTP);
    const so = await openTo('http://sorry.test/', 'http://sorry.test/');
    const text = () => inTab(so.id, "[getComputedStyle(document.body).backgroundColor, getComputedStyle(document.getElementById('p')).color]");
    const atFirst = await text();
    assert(atFirst[0] === rgb(P.base) && atFirst[1] === 'rgb(34, 34, 34)', 'the style’s background, the page’s black at first: ' + JSON.stringify(atFirst));
    await until(async () => { const [bg, fg] = await text(); return bg === rgb(P.base) && lightness(fg.match(/\d+/g).slice(0, 3).map(Number)) > 0.6; }, 9000, 'its text light, the style’s background kept').catch(async (e) => { throw new Error(e.message + ' ' + JSON.stringify(await text()) + ' ' + (await t.main(async ({ webContents }, id) => { try { return await webContents.fromId(id).executeJavaScriptInIsolatedWorld(999, [{ code: 'JSON.stringify(globalThis.__bifrostStyleCheck || null)' }]); } catch (x) { return 'ERR ' + x.message; } }, so.id)) + ' ' + (await t.main((_, u) => JSON.stringify({ check: global.__bifrost.webStyles.styleCheckFor(u), styled: global.__bifrost.webStyles.ctpStyledFor(u), missed: global.__bifrost.webStyles.missedFor(u) }), 'http://sorry.test/'))); });
    await t.main((_, id) => global.__bifrost.webStyles.remove(id), sorryId);
    // A few lines for many sites: paint.test still in Catppuccin's colors.
    const broadId = await t.main(async (_, code) => (await global.__bifrost.webStyles.put(code)).id, BROAD);
    const p = await openTo('http://paint.test/?broad', 'http://paint.test/');
    await until(async () => (await inTab(p.id, 'getComputedStyle(document.body).backgroundColor')) === rgb(CAT.PALETTES.mocha.base), 5000, 'paint.test in Catppuccin’s colors').catch(async (e) => { throw new Error(e.message + ' ' + (await inTab(p.id, 'getComputedStyle(document.body).backgroundColor'))); });
    await t.main((_, id) => global.__bifrost.webStyles.remove(id), broadId);
    await set('webStyles.recolor', false);
    await set('webStyles.dark', false);
    for (const id of [c.id, y.id, y2.id, p.id]) await t.main(({ webContents }, id) => webContents.fromId(id).close(), id);
  });

  await R.step('Catppuccin for every site stays on while a page changes: rows opened with white letters over a picture and an icon in SVG, not one frame in the page’s own colors (Bifrost’s stylesheets were taken out to read the page’s colors and not put back, for up to ten seconds); a new canvas drawn a frame later (Sheets’ grid for another sheet) turned in the frame it’s drawn in (it was white a quarter of a second)', async () => {
    await set('webStyles.dark', true);
    await set('webStyles.recolor', true);
    const P = CAT.PALETTES.mocha;
    const base = `rgb(${parseInt(P.base.slice(1, 3), 16)}, ${parseInt(P.base.slice(3, 5), 16)}, ${parseInt(P.base.slice(5, 7), 16)})`;
    const r = await openTo('http://rows.test/', 'http://rows.test/');
    await front(r.id);
    await until(async () => (await inTab(r.id, 'getComputedStyle(document.body).backgroundColor')) === base, 6000, 'the page in Catppuccin’s colors');
    // Every frame for three seconds while rows open (one now, one every half second): the page's background.
    const seen = await inTab(r.id, `new Promise((done) => {
      const out = new Map(); const t0 = performance.now(); let i = 1;
      const tick = () => {
        const c = getComputedStyle(document.body).backgroundColor; out.set(c, (out.get(c) || 0) + 1);
        if (performance.now() - t0 < 3000) requestAnimationFrame(tick); else done(JSON.stringify([...out]));
      };
      requestAnimationFrame(tick);
      const add = () => { addRow(++i); if (i < 6) setTimeout(add, 500); };
      add();
    })`);
    const frames = JSON.parse(seen);
    assert(frames.length === 1 && frames[0][0] === base, 'the page’s background, frame by frame: ' + seen);
    // (the letters over the picture were read as the page has them: still white)
    await until(async () => (await inTab(r.id, "getComputedStyle(document.getElementById('pt6')).color")) === 'rgb(255, 255, 255)', 4000, 'the letters over the picture white');
    const sheets = await t.main(async ({ webContents }, id) => webContents.fromId(id).executeJavaScriptInIsolatedWorld(999, [{ code: 'document.adoptedStyleSheets.length' }]), r.id);
    assert(sheets >= 1, 'Bifrost’s stylesheets in the page: ' + sheets);
    // A new canvas for each sheet you switch to: turned by the frame after it's drawn, each time.
    const turned = [];
    for (let k = 0; k < 4; k++) turned.push(await inTab(r.id, 'newSheet()'));
    assert(turned.every(Boolean), 'each new grid turned the frame it was drawn in: ' + JSON.stringify(turned));
    await set('webStyles.recolor', false);
    await set('webStyles.dark', false);
    await t.main(({ webContents }, id) => webContents.fromId(id).close(), r.id);
  });

  await R.step('what’s copied from a page in Catppuccin’s colors is in the page’s own colors (pasted into Google Sheets, Catppuccin’s light text was kept as the cells’ own color: white on Sheets’ white, and dark on dark in dark mode), and the page stays in Catppuccin’s colors as it’s copied', async () => {
    await set('webStyles.dark', true);
    await set('webStyles.recolor', true);
    const P = CAT.PALETTES.mocha;
    const hex = (h) => `rgb(${parseInt(h.slice(1, 3), 16)}, ${parseInt(h.slice(3, 5), 16)}, ${parseInt(h.slice(5, 7), 16)})`;
    const r = await openTo('http://rows.test/?copy', 'http://rows.test/?copy');
    await front(r.id);
    await until(async () => (await inTab(r.id, "getComputedStyle(document.getElementById('copyme')).color")) !== 'rgb(34, 34, 34)', 6000, 'the paragraph in Catppuccin’s colors');
    const shown = await inTab(r.id, "JSON.stringify([getComputedStyle(document.getElementById('copyme')).color, getComputedStyle(document.querySelector('#copyme a')).color])");
    // Copied (as Ctrl+C does), every frame from then on watched (just before it's drawn: a frame callback asked
    // for as it's copied runs after Bifrost's, which puts its stylesheets back).
    await inTab(r.id, "getSelection().selectAllChildren(document.getElementById('copyme')); window.__frames = []; addEventListener('copy', () => { const t0 = performance.now(); const tick = () => { window.__frames.push(getComputedStyle(document.body).backgroundColor); if (performance.now() - t0 < 600) requestAnimationFrame(tick); }; requestAnimationFrame(tick); }, { once: true }); true");
    await t.main(async ({ webContents, clipboard }, id) => { await clipboard.writeText('nothing yet'); webContents.fromId(id).copy(); }, r.id);
    await sleep(800);
    // (this Electron's clipboard: items, as the web's)
    const html = await t.main(async ({ clipboard }) => { for (const it of await clipboard.read()) if (it.types.includes('text/html')) return (await it.getType('text/html')).text(); return ''; });
    const text = await t.main(({ clipboard }) => clipboard.readText());
    assert(/fw --- ethics of care/.test(text), 'copied: ' + text);
    for (const c of [P.text, P.lavender, P.blue, P.base, P.surface0]) assert(!html.includes(hex(c)), 'Catppuccin’s ' + hex(c) + ' in what was copied: ' + html.slice(0, 600) + ' (shown ' + shown + ')');
    assert(html.includes('rgb(34, 34, 34)') && html.includes('rgb(26, 13, 171)'), 'the page’s own colors in what was copied: ' + html.slice(0, 600));
    const frames = JSON.parse(await inTab(r.id, 'JSON.stringify(window.__frames)'));
    assert(frames.length > 3 && frames.every((c) => c === hex(P.base)), 'the page as it was copied, frame by frame: ' + JSON.stringify(frames));
    await set('webStyles.recolor', false);
    await set('webStyles.dark', false);
    await t.main(({ webContents }, id) => webContents.fromId(id).close(), r.id);
  });

  await R.step('text drawn on a sheet’s canvas in a light color over a light cell (Sheets’ cells in a light lavender: dark on dark once the sheet was turned around) comes out light, in Catppuccin’s colors and in dark mode; black on white comes out light and white on a dark fill dark, as before; and with both off, all is drawn as the page says', async () => {
    await set('webStyles.dark', true);
    await set('webStyles.recolor', true);
    const s = await openTo('http://sheet.google.test/', 'http://sheet.google.test/');
    await front(s.id);
    await until(async () => (await inTab(s.id, "document.getElementById('cv').getAttribute('data-bifrost-ink')")) === 'paper', 6000, 'the canvas turned around');
    // What the page drew in each cell (its own pixels): the letters' color, the farthest from the cell's.
    const drawn = () => inTab(s.id, `JSON.stringify([[20, 20], [340, 20], [20, 140], [340, 140]].map(([x, y]) => {
      const d = document.getElementById('cv').getContext('2d').getImageData(x, y, 280, 80).data;
      const bg = [d[0], d[1], d[2]]; let best = bg, far = -1;
      for (let i = 0; i < d.length; i += 4) { const f = Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]); if (f > far) { far = f; best = [d[i], d[i + 1], d[i + 2]]; } }
      return best;
    }))`);
    // What shows: each cell's lightest and darkest, and its middle.
    const shows = (wid) => t.main(async ({ webContents }, id) => {
      const out = [];
      for (const [x, y] of [[20, 20], [340, 20], [20, 140], [340, 140]]) {
        const img = await webContents.fromId(id).capturePage({ x, y, width: 280, height: 80 });
        const sz = img.getSize(); const b = img.toBitmap(); const L = [];
        for (let i = 0; i < sz.width * sz.height * 4; i += 4) L.push((0.2126 * b[i + 2] + 0.7152 * b[i + 1] + 0.0722 * b[i]) / 255);
        L.sort((a, c) => a - c);
        out.push({ min: +L[0].toFixed(2), mid: +L[L.length >> 1].toFixed(2), max: +L[L.length - 1].toFixed(2) });
      }
      return out;
    }, wid);
    const lum = (c) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
    const check = async (what) => {
      await inTab(s.id, 'draw()');
      await sleep(400);
      const d = JSON.parse(await drawn()), v = await shows(s.id);
      const info = what + ': drawn ' + JSON.stringify(d) + ' shown ' + JSON.stringify(v);
      assert(lum(d[0]) < 0.3 && lum(d[1]) < 0.3, 'light letters on light cells drawn dark, ' + info);
      assert(lum(d[2]) < 0.05 && lum(d[3]) > 0.95, 'black and white letters as the page says, ' + info);
      assert(v[0].mid < 0.3 && v[0].max > 0.6 && v[1].mid < 0.45 && v[1].max > 0.6, 'light letters showing light on dark cells, ' + info);
      assert(v[2].mid < 0.3 && v[2].max > 0.6, 'black letters showing light, ' + info);
      assert(v[3].mid > 0.5 && v[3].min < 0.35, 'white letters on the dark fill showing dark on light, ' + info);
    };
    await check('Catppuccin’s colors');
    await t.shot('webstyles-sheet-text');
    await set('webStyles.recolor', false);
    await until(async () => (await inTab(s.id, "document.getElementById('cv').getAttribute('data-bifrost-ink')")) === 'paper', 6000, 'the canvas turned around in dark mode');
    await check('dark mode');
    await set('webStyles.dark', false);
    await until(async () => !(await inTab(s.id, "document.getElementById('cv').hasAttribute('data-bifrost-ink')")), 6000, 'the canvas as drawn');
    await inTab(s.id, 'draw()');
    await sleep(300);
    const plain = JSON.parse(await drawn());
    assert(JSON.stringify(plain[0]) === '[180,190,254]' && JSON.stringify(plain[1]) === '[205,214,244]', 'with both off, as the page says: ' + JSON.stringify(plain));
    await t.main(({ webContents }, id) => webContents.fromId(id).close(), s.id);
  });

  await R.step('Catppuccin for every site, text over a photo that’s an <img> laid under it (as Apple’s tiles): the page’s own colors, readable on the photo (they were turned light, on Apple’s light photos); a filled button, text on the page’s own background and a paragraph beside a photo floated in it (as Wikipedia’s) turned as before', async () => {
    await set('webStyles.dark', true);
    await set('webStyles.recolor', true);
    await sleep(300);
    const g = await openTo('http://tiles.test/', 'http://tiles.test/');
    await front(g.id);
    const look = () => inTab(g.id, "JSON.stringify(['th', 'ts', 'to', 'tf', 'tp', 'wp', 'wb'].map((id) => getComputedStyle(document.getElementById(id)).color))");
    const P = CAT.PALETTES.mocha;
    const light = (c) => lightness(c.match(/\d+/g).slice(0, 3).map(Number)) > 0.6;
    const want = (got) => got[0] === 'rgb(29, 29, 31)' && got[1] === 'rgb(29, 29, 31)' && got[2] === 'rgb(0, 102, 204)' && got[3] !== 'rgb(255, 255, 255)' && light(got[4]) && light(got[5]) && light(got[6]);
    const got = await until(async () => { const v = JSON.parse(await look()); return want(v) ? v : null; }, 8000, 'the headline, its line and the outlined link in the page’s own colors').catch(async (e) => { throw new Error(e.message + ' ' + (await look())); });
    // (on the screen: the headline dark on the light photo)
    const [hx, hy] = await centerOf(g.id, '#th');
    const darkest = await t.main(async ({ webContents }, [id, x, y]) => { const img = await webContents.fromId(id).capturePage({ x: x - 60, y: y - 20, width: 120, height: 40 }); const b = img.toBitmap(); let lo = 255; for (let i = 0; i < b.length; i += 4) lo = Math.min(lo, 0.2126 * b[i + 2] + 0.7152 * b[i + 1] + 0.0722 * b[i]); return lo; }, [g.id, hx, hy]);
    assert(darkest < 80, 'the headline dark on the screen: ' + darkest + ' ' + JSON.stringify(got));
    assert(rgb(P.base) !== got[4], 'the plain text turned: ' + got[4]);
    await t.main(({ webContents }, id) => webContents.fromId(id).close(), g.id);
    await set('webStyles.recolor', false);
    await set('webStyles.dark', false);
  });

  // Text's contrast on the screen: its first line's box, what's commonest in it (what's behind it) against what's
  // farthest from that (its letters). (A capture can fail as the window draws: tried again.)
  const contrastOf = (id, sel) => until(() => contrastNow(id, sel), 4000, 'a capture of ' + sel);
  const contrastNow = async (id, sel) => {
    const box = await inTab(id, `(() => { const e = document.querySelector(${JSON.stringify(sel)}); const g = document.createRange(); g.selectNodeContents(e); const b = g.getClientRects()[0]; return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; })()`);
    return t.main(async ({ webContents }, [id, [x, y, w, h]]) => {
      const b = (await webContents.fromId(id).capturePage({ x: Math.max(0, x - 3), y: Math.max(0, y - 2), width: w + 6, height: h + 4 })).toBitmap();
      const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const lum = (c) => 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
      const counts = new Map();
      for (let i = 0; i < b.length; i += 4) { const k = b[i + 2] + ',' + b[i + 1] + ',' + b[i]; counts.set(k, (counts.get(k) || 0) + 1); }
      const back = [...counts].sort((p, q) => q[1] - p[1])[0][0].split(',').map(Number);
      let text = back, ratio = 1;
      for (const k of counts.keys()) { const c = k.split(',').map(Number); const r = (Math.max(lum(c), lum(back)) + 0.05) / (Math.min(lum(c), lum(back)) + 0.05); if (r > ratio) { ratio = r; text = c; } }
      return { ratio: Math.round(ratio * 100) / 100, back, text, light: lum(text) > lum(back) };
    }, [id, box]);
  };

  await R.step('dark mode: text Chromium would turn light on what it leaves light or bright keeps the page’s own colors and reads — on a bar in a middle color (Hacker News’ orange, its links black: white on it, 2.9:1), a button in one with square corners (Purdue’s gold: 1.9:1), Amazon’s yellow (205 bright, which Chromium leaves), a light photo laid under a headline under a link laid over all of its tile (Apple’s), a light background picture (Microsoft’s welcome); left to Chromium, which turns them well: black on a strong blue, text on the page’s white, a switch’s word on its own white over the photo, in a web component (Microsoft’s “Business”), a chat bubble’s on its white laid over the colors its border is drawn with (Drive’s: kept dark on the white Chromium darkened); nothing kept with dark mode off, nor on a page that says it’s only light', async () => {
    await set('webStyles.recolor', false);
    await set('webStyles.dark', true);
    await sleep(300);
    const g = await openTo('http://tiles.test/keep', 'http://tiles.test/keep');
    await front(g.id);
    const kept = ['kn', 'kg', 'ky', 'kt', 'kp'];
    const m = await until(async () => { const k = await inkMarks(g.id); return kept.every((id) => k[id] === 'keep') ? k : null; }, 8000, 'the text kept').catch(async (e) => { throw new Error(e.message + ' ' + JSON.stringify(await inkMarks(g.id))); });
    assert(!m.kb && !m.kw && !m.kc, 'black on blue, the plain text and the bubble’s left to Chromium: ' + JSON.stringify(m));
    const slotKept = await inTab(g.id, "document.getElementById('kx').shadowRoot.querySelectorAll('[data-bifrost-ink]').length");
    assert(!slotKept, 'the switch’s word left to Chromium: ' + slotKept);
    for (const id of [...kept, 'kb', 'kw', 'kx', 'kc']) {
      const c = await contrastOf(g.id, '#' + id);
      assert(c.ratio >= (id === 'kb' ? 4 : 4.5), id + ' reads on the screen: ' + JSON.stringify(c));
      if (id === 'kw' || id === 'kb' || id === 'kx' || id === 'kc') assert(c.light, id + ' light, as Chromium turns it: ' + JSON.stringify(c));
      else assert(!c.light, id + ' dark, in the page’s own color: ' + JSON.stringify(c));
    }
    await set('webStyles.dark', false);
    await until(async () => !Object.keys(await inkMarks(g.id)).length, 4000, 'nothing kept with dark mode off');
    // (the page drawn again without Chromium's dark mode: a moment after the marks go)
    await until(async () => { const off = await contrastOf(g.id, '#kn'); return !off.light && off.ratio > 6 ? off : null; }, 5000, 'the bar as it is');
    await t.main(({ webContents }, id) => webContents.fromId(id).close(), g.id);
    await set('webStyles.dark', true);
    const o = await openTo('http://tiles.test/keep-only', 'http://tiles.test/keep-only');
    await sleep(2500);
    const om = await inkMarks(o.id);
    assert(!Object.keys(om).length, 'nothing marked on a page that says it’s only light: ' + JSON.stringify(om));
    await t.main(({ webContents }, id) => webContents.fromId(id).close(), o.id);
    await set('webStyles.dark', false);
  });

  await R.step('dark mode: logos bigger than an icon show on the dark page — Stack Overflow’s SVG, near black (it stayed black on black), turned around, its orange still orange, Khan Academy’s, a white leaf on a black hexagon and its name in black beside it (the name and the hexagon were lost), and npm’s, its near black with a light stroke a fraction of a pixel wide (taken for a light part, it was left dark); Google Workspace’s SVG picture with its gray words light, its colors kept, and a lockup that isn’t an SVG (Drive’s “Google Drive” in Google’s gray, dim) the same, read by the page where the main process can’t (WebP), in a <picture> (taken for a logo over a photo, it was left dim), and Purdue’s, its words in no color of their own (black) light, its gold kept; left as they are: white blocks and a white menu icon on a bar dark by a gradient laid under them or by its ::before (taken for white on white, they were turned dark: BBC’s logo was lost), white blocks on a bar dark of its own, a white menu icon in a button, a black icon (Chromium turns it), a badge; Notion’s logo, an icon’s size, in its own colors (Chromium turned its black N white on its white tile)', async () => {
    await set('webStyles.recolor', false);
    await set('webStyles.dark', true);
    await sleep(300);
    const g = await openTo('http://tiles.test/logos', 'http://tiles.test/logos');
    await front(g.id);
    const m = await until(async () => { const k = await inkMarks(g.id); return k.lso === 'svgturn' && k.lkhan === 'svgturn' && k.lnpm === 'svgturn' && /^sprite-\d+-c$/.test(k.lws || '') && /^sprite-\d+-c$/.test(k.lpu || '') && /^sprite-\d+-c$/.test(k.llock || '') && /^sprite-\d+-c$/.test(k.llockg || '') ? k : null; }, 8000, 'the logos marked').catch(async (e) => { throw new Error(e.message + ' ' + JSON.stringify(await inkMarks(g.id))); });
    await sleep(1500);
    const m2 = await inkMarks(g.id);
    assert(!m2.lic && !m2.lbadge && !m2.lsolid && !m2.lbbc && !m2.lmenu && !m2.lpmenu && !m2.lbmenu, 'the rest left as they are: ' + JSON.stringify(m2));
    assert(m2.lnotion === 'keep', 'Notion’s logo in its own colors: ' + JSON.stringify(m2));
    await sleep(500);
    const box = (sel) => inTab(g.id, `(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; })()`);
    const at = async (sel, fx, fy) => { const [x, y, w, h] = await box(sel); return pixelAt(g.id, Math.round(x + w * fx), Math.round(y + h * fy)); };
    const seen = {
      soWords: await at('#lso', 0.57, 0.5), soMark: await at('#lso', 0.06, 0.5),
      wsWords: await at('#lws', 0.7, 0.5), wsBlue: await at('#lws', 0.04, 0.5),
      icon: await at('#lic', 0.5, 0.5), bbc: await at('#lbbc', 0.14, 0.5), solid: await at('#lsolid', 0.14, 0.5), menu: await at('#lmenu', 0.5, 0.2), pmenu: await at('#lpmenu', 0.5, 0.2),
      bmenu: await at('#lbmenu', 0.5, 0.2), notionN: await at('#lnotion', 0.35, 0.5), notionTile: await at('#lnotion', 0.5, 0.15),
      puWords: await at('#lpu', 0.6, 0.3), puGold: await at('#lpu', 0.08, 0.5),
      badge: await at('#lbadge', 0.06, 0.5),
      khanName: await at('#lkhan', 0.66, 0.5), khanMark: await at('#lkhan', 0.09, 0.15),
      lockName: await at('#llock', 0.217, 0.5), lockMark: await at('#llock', 0.07, 0.5),
      gifName: await at('#llockg', 0.217, 0.5),
      npm: await at('#lnpm', 0.07, 0.5),
    };
    const L = (c) => lightness(c);
    assert(L(seen.soWords) > 0.7, 'Stack Overflow’s words light: ' + JSON.stringify(seen));
    assert(seen.soMark[0] > seen.soMark[2] + 60, 'its mark orange: ' + JSON.stringify(seen));
    assert(L(seen.wsWords) > 0.7, 'Workspace’s gray words light: ' + JSON.stringify(seen));
    assert(seen.wsBlue[2] > seen.wsBlue[0] + 60, 'Google’s blue kept: ' + JSON.stringify(seen));
    assert(L(seen.icon) > 0.7 && L(seen.bbc) > 0.7 && L(seen.solid) > 0.7 && L(seen.menu) > 0.7 && L(seen.pmenu) > 0.7 && L(seen.bmenu) > 0.7, 'the icon, the white menu icons and both white logos light: ' + JSON.stringify(seen));
    assert(L(seen.notionN) < 0.4 && L(seen.notionTile) > 0.8, 'Notion’s N dark on its white tile: ' + JSON.stringify(seen));
    assert(L(seen.puWords) > 0.7 && seen.puGold[0] > seen.puGold[2] + 40, 'Purdue’s words light, its gold kept: ' + JSON.stringify(seen));
    assert(L(seen.khanName) > 0.7 && L(seen.khanMark) > 0.7, 'Khan Academy’s name and its hexagon light: ' + JSON.stringify(seen));
    assert(L(seen.lockName) > 0.6 && seen.lockMark[2] > seen.lockMark[0] + 60, 'a lockup’s name in Google’s gray light, its blue kept: ' + JSON.stringify(seen));
    assert(L(seen.npm) > 0.7, 'npm’s logo light, its hairline stroke no light part of it: ' + JSON.stringify(seen));
    assert(L(seen.gifName) > 0.6, 'the same in a picture only the page can read (a GIF for WebP): ' + JSON.stringify(seen));
    await set('webStyles.dark', false);
    await until(async () => !Object.keys(await inkMarks(g.id)).length, 4000, 'nothing marked with dark mode off');
    await t.main(({ webContents }, id) => webContents.fromId(id).close(), g.id);
  });

  await R.step('Catppuccin for every site, text over a light photo under a link laid over all of its tile (as Apple’s tiles are: it was turned light on the photo, the link on top) and on a light background picture: the page’s own colors, readable; a switch’s word on its own background over the photo, in a web component (Microsoft’s “Business”), turned as text on that (in its own dark blue, it was dark on the dark switch); Notion’s logo, a black N drawn on a white tile, not blended into the page (taken for an SVG in the page’s white, it went all base)', async () => {
    await set('webStyles.dark', true);
    await set('webStyles.recolor', true);
    await sleep(300);
    const g = await openTo('http://tiles.test/keep?ctp', 'http://tiles.test/keep?ctp');
    await front(g.id);
    const look = () => inTab(g.id, "JSON.stringify(['kt', 'kp'].map((id) => getComputedStyle(document.getElementById(id)).color))");
    await until(async () => { const v = JSON.parse(await look()); return v[0] === 'rgb(29, 29, 31)' && v[1] === 'rgb(34, 34, 34)' ? v : null; }, 8000, 'the page’s own colors').catch(async (e) => { throw new Error(e.message + ' ' + (await look())); });
    for (const id of ['kt', 'kp']) {
      const c = await contrastOf(g.id, '#' + id);
      assert(c.ratio >= 4.5 && !c.light, id + ' dark on the light picture: ' + JSON.stringify(c));
    }
    // (Notion's logo, a black N on a white tile: not blended into the page, as one drawn in the page's white is)
    const lg = await openTo('http://tiles.test/logos?ctp', 'http://tiles.test/logos?ctp');
    await front(lg.id);
    await sleep(2500);
    const nb = await inTab(lg.id, "document.getElementById('lnotion').getAttribute('data-bifrost-blend')");
    const nbox = await inTab(lg.id, "(() => { const r = document.getElementById('lnotion').getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; })()");
    const nN = await pixelAt(lg.id, Math.round(nbox[0] + nbox[2] * 0.35), Math.round(nbox[1] + nbox[3] * 0.5)), nT = await pixelAt(lg.id, Math.round(nbox[0] + nbox[2] * 0.5), Math.round(nbox[1] + nbox[3] * 0.15));
    assert(!nb && Math.abs(lightness(nN) - lightness(nT)) > 0.3, 'Notion’s N shows on its tile: ' + JSON.stringify({ nb, nN, nT }));
    await t.main(({ webContents }, id) => webContents.fromId(id).close(), lg.id);
    await front(g.id);
    // (the switch's word over the photo is on its own background: turned as text on that, not given its own color)
    const kx = await inTab(g.id, "document.getElementById('kx').getAttribute('data-bifrost-pic')");
    const cx = await contrastOf(g.id, '#kx');
    assert(!kx && cx.ratio >= 4.5, 'the switch’s word turned, readable on its switch: ' + JSON.stringify({ kx, cx }));
    await t.main(({ webContents }, id) => webContents.fromId(id).close(), g.id);
    await set('webStyles.recolor', false);
    await set('webStyles.dark', false);
  });

  await R.step('a frame of the page’s own site that the page reaches into before it has loaded (as Docs’ “Open a file” picker: Chromium runs no script of Bifrost’s in it then) is in Catppuccin’s colors (it stayed white) and dark in dark mode', async () => {
    const inside = (id) => t.main(async ({ webContents }, id) => { const w = webContents.fromId(id); const f = w.mainFrame.framesInSubtree.find((x) => x !== w.mainFrame && /^\/picker/.test(new URL(x.url).pathname)); return f ? f.executeJavaScript('getComputedStyle(document.body).backgroundColor') : null; }, id);
    for (const recolor of [true, false]) {
      await set('webStyles.dark', true);
      await set('webStyles.recolor', recolor);
      await sleep(300);
      const g = await openTo('http://picker.test/?' + recolor, 'http://picker.test/?' + recolor);
      await front(g.id);
      await until(() => inside(g.id), 6000, 'the picker’s frame');
      if (recolor) {
        const bg = await until(async () => { const c = await inside(g.id); return c && lightness(c.match(/\d+/g).slice(0, 3).map(Number)) < 0.4 ? c : null; }, 8000, 'the picker’s page in Catppuccin’s colors').catch(async (e) => { throw new Error(e.message + ' ' + (await inside(g.id).catch((x) => 'ERR ' + x.message))); });
        assert(bg !== 'rgb(233, 238, 246)', 'not its own: ' + bg);
      }
      const [x, y] = await centerOf(g.id, '#pk');
      await until(async () => { const p = await pixelAt(g.id, x - 250, y + 150); return lightness(p) < 0.4 ? p : null; }, 6000, 'the picker dark on the screen').catch(async (e) => { throw new Error(e.message + ' ' + JSON.stringify(await pixelAt(g.id, x - 250, y + 150))); });
      await t.main(({ webContents }, id) => webContents.fromId(id).close(), g.id);
    }
    await set('webStyles.recolor', false);
    await set('webStyles.dark', false);
  });

  await R.step('Catppuccin for every site: colors a page registers (@property) and uses as they start, never set (their initial-value), turned (a card in them stayed light)', async () => {
    await set('webStyles.dark', true);
    await set('webStyles.recolor', true);
    await sleep(300);
    const g = await openTo('http://picker.test/prop', 'http://picker.test/prop');
    const look = () => inTab(g.id, "JSON.stringify([getComputedStyle(document.getElementById('prop')).backgroundColor, getComputedStyle(document.getElementById('prop')).color])");
    const v = await until(async () => { const [bg, fg] = JSON.parse(await look()); return lightness(bg.match(/\d+/g).slice(0, 3).map(Number)) < 0.4 && lightness(fg.match(/\d+/g).slice(0, 3).map(Number)) > 0.6 ? [bg, fg] : null; }, 8000, 'the card dark, its text light').catch(async (e) => { throw new Error(e.message + ' ' + (await look())); });
    assert(v[0] !== 'rgb(241, 243, 244)', 'not its own: ' + v[0]);
    await t.main(({ webContents }, id) => webContents.fromId(id).close(), g.id);
    await set('webStyles.recolor', false);
    await set('webStyles.dark', false);
  });

  await R.step('Catppuccin for every site: what a later rule of the page changes of a shorthand stays changed — a border’s width or style taken away, a sprite’s offset, an outline’s or underline’s line, with variables in them and in style="" too (Bifrost’s copy of the shorthand set them all again: Gmail’s toolbar buttons got borders in the text’s color) — and their colors are turned, a shorthand with a variable in it and a part of it after it too, which the browser can’t write back (Wikipedia’s fade under its menus stayed white), in the page and in a file of its own', async () => {
    const LOOK = `(() => { const g = (id) => getComputedStyle(document.getElementById(id)); const b = (id) => [g(id).borderTopWidth, g(id).borderTopStyle];
      return JSON.stringify({ b1: b('b1'), b2: b('b2'), b3: b('b3'), b4: b('b4'), b5: b('b5'), b6: b('b6'), n1: b('n1'),
        i1: [g('i1').backgroundPosition, g('i1').backgroundRepeat, g('i1').backgroundImage !== 'none'], i2: [g('i2').backgroundPosition, g('i2').backgroundRepeat, g('i2').backgroundImage !== 'none'],
        o1: g('o1').outlineStyle, u1: g('u1').textDecorationLine, colors: [g('b6').borderTopColor, g('n1').borderTopColor, g('c1').backgroundColor], ours: document.adoptedStyleSheets.length,
        lost: [getComputedStyle(document.getElementById('f1'), '::after').backgroundImage, g('x1').backgroundColor, g('x2').backgroundColor] }); })()`;
    await set('webStyles.recolor', false);
    await set('webStyles.dark', false);
    await sleep(300);
    const a = await openTo('http://picker.test/casc?plain', 'http://picker.test/casc?plain');
    const own = JSON.parse(await inTab(a.id, LOOK));
    await t.main(({ webContents }, id) => webContents.fromId(id).close(), a.id);
    assert(own.b1[0] === '0px' && own.b4[1] === 'none' && own.i1[0] === '-20px 0px' && own.o1 === 'none' && own.u1 === 'none' && own.b6[0] === '1px', 'the page as it is: ' + JSON.stringify(own));
    await set('webStyles.dark', true);
    await set('webStyles.recolor', true);
    await sleep(300);
    const g = await openTo('http://picker.test/casc?every', 'http://picker.test/casc?every');
    const v = await until(async () => { const x = JSON.parse(await inTab(g.id, LOOK)); return x.ours && x.colors[2] !== own.colors[2] ? x : null; }, 8000, 'Catppuccin’s colors').catch(async (e) => { throw new Error(e.message + ' ' + (await inTab(g.id, LOOK))); });
    for (const k of ['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'n1', 'i1', 'i2', 'o1', 'u1']) assert(JSON.stringify(v[k]) === JSON.stringify(own[k]), k + ' as the page has it: ' + JSON.stringify(v[k]) + ' (the page: ' + JSON.stringify(own[k]) + ')');
    // (the colors in them, variables' too, turned: a border's light gray dark, the card's white base)
    const L = (c) => lightness(c.match(/\d+/g).slice(0, 3).map(Number));
    assert(L(v.colors[0]) < 0.4 && L(v.colors[1]) < 0.4 && L(v.colors[2]) < 0.3, 'their colors turned: ' + JSON.stringify(v.colors));
    // (a shorthand with a variable in it and a part of it after it, which the browser can't write back — in the
    // page's <style> and in a file of its own: turned too; Wikipedia's fade stayed white)
    const last = (bi) => L((bi.match(/rgba?\([^)]*\)/g) || ['rgb(255,255,255)']).pop());
    assert(last(own.lost[0]) > 0.95 && L(own.lost[1]) > 0.95 && L(own.lost[2]) > 0.95, 'the page’s own: ' + JSON.stringify(own.lost));
    const w = await until(async () => { const x = JSON.parse(await inTab(g.id, LOOK)); return last(x.lost[0]) < 0.3 && L(x.lost[1]) < 0.3 && L(x.lost[2]) < 0.3 ? x : null; }, 6000, 'the fade and the boxes turned').catch(async (e) => { throw new Error(e.message + ' ' + (await inTab(g.id, LOOK))); });
    assert(w.lost, 'turned');
    await t.main(({ webContents }, id) => webContents.fromId(id).close(), g.id);
    await set('webStyles.recolor', false);
    await set('webStyles.dark', false);
  });

  await R.step('a spreadsheet’s grid drawn on a canvas that was there blank from the start (as Sheets draws its grid once the spreadsheet is in), and one drawn while the page is still coming in (as Sheets’ is, long before DOMContentLoaded), is turned around in the frame it’s drawn in, in dark mode and in Catppuccin’s colors (it was white for half a second and more, till a look a second and a half later, or till DOMContentLoaded)', async () => {
    for (const [dark, recolor] of [[true, false], [true, true]]) for (const path of ['/late', '/late-early']) {
      await set('webStyles.dark', dark);
      await set('webStyles.recolor', recolor);
      await sleep(300);
      // (the page is still loading when it's drawn, for /late-early: open, not waited for)
      const url = 'http://sheet.google.test' + path + '?' + (recolor ? 'ctp' : 'dark');
      await t.main((_, url) => global.__bifrost.registry.list().find((c) => !c.isPrivate).send('open-url', { url }), url);
      const id = await until(() => t.main(({ webContents }, url) => { const w = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && w.getURL() === url); return w ? w.id : null; }, url), 10000, 'the tab ' + path);
      await front(id);
      const turned = await until(async () => { const v = await inTab(id, 'window.__turned').catch(() => undefined); return v === undefined ? null : String(v); }, 8000, 'the grid drawn, ' + path);
      const drawnIn = await inTab(id, 'window.__drawnIn');
      assert(turned === 'paper', (recolor ? 'Catppuccin’s colors' : 'dark mode') + ', ' + path + ': turned by the second frame after it was drawn: ' + turned + ' (drawn while the page was ' + drawnIn + ')');
      if (path === '/late-early') assert(drawnIn === 'loading', 'drawn while the page was still coming in: ' + drawnIn);
      await t.main(({ webContents }, id) => webContents.fromId(id).close(), id);
    }
    await set('webStyles.recolor', false);
    await set('webStyles.dark', false);
  });

  await R.step('Google’s account menu (a frame from another of Google’s sites, shown when it’s opened) that Catppuccin’s Google style is for and doesn’t take on (written for the menu Google had before: it stayed white): in Catppuccin’s colors a moment after it’s shown, from the start after that; that site’s own pages left to the style', async () => {
    await set('webStyles.dark', true);
    await set('webStyles.recolor', true);
    const id = await t.main(async (_, code) => (await global.__bifrost.webStyles.put(code)).id, OGS_CTP);
    const P = CAT.PALETTES.mocha;
    // (Catppuccin's: its backgrounds go from crust to surface2, in Mocha a dark blue-gray; a card in shades between)
    const ctp = (css) => { const m = String(css).match(/\d+/g); if (!m) return false; const c = m.map(Number); const lo = parseInt(P.crust.slice(1), 16), hi = parseInt(P.surface2.slice(1), 16); return c[0] >= ((lo >> 16) & 255) - 4 && c[2] <= (hi & 255) + 4 && c[2] - c[0] >= 8; };
    const card = (id) => t.main(({ webContents }, id) => { const f = webContents.fromId(id).mainFrame.frames[0]; return f ? f.executeJavaScript("getComputedStyle(document.querySelector('.card')).backgroundColor") : null; }, id);
    const shown = (id) => inTab(id, "getComputedStyle(document.getElementById('menu')).display === 'block'");
    const g = await openTo('http://classroom.google.test/acct', 'http://classroom.google.test/acct');
    await front(g.id);
    await until(() => shown(g.id), 4000, 'the menu shown');
    const shownAt = Date.now();
    const was = await card(g.id);
    assert(was === 'rgb(240, 244, 249)', 'the menu as the style leaves it, at first: ' + was);
    await until(async () => ctp(await card(g.id)), 8000, 'the menu in Catppuccin’s colors').catch(async (e) => { throw new Error(e.message + ' ' + (await card(g.id))); });
    console.log(`      (in Catppuccin’s colors ${Date.now() - shownAt} ms after it was shown: ${await card(g.id)})`);
    const dir = await t.main(() => global.__bifrost.profile.dir);
    const fs = await import('node:fs');
    await until(() => { try { return /"frame:ogs\.google\.test"/.test(fs.readFileSync(dir + '/styles-missed.json', 'utf8')); } catch { return false; } }, 3000, 'remembered for its frames');
    // Its site's own pages: the style's, as they were.
    const own = await t.main(() => JSON.stringify({ recolor: !!global.__bifrost.webStyles.recolorFor('http://ogs.google.test/widget/account'), missed: global.__bifrost.webStyles.missedFor('http://ogs.google.test/widget/account') }));
    assert(own === '{"recolor":false,"missed":false}', 'ogs.google.test’s own pages: ' + own);
    // The next page: the menu in Catppuccin's colors as soon as it's shown.
    await t.main(({ webContents }, id) => webContents.fromId(id).close(), g.id);
    const g2 = await openTo('http://classroom.google.test/acct?again', 'http://classroom.google.test/acct?again');
    await front(g2.id);
    await until(() => shown(g2.id), 4000, 'the menu shown again');
    const now = await card(g2.id);
    assert(ctp(now), 'the menu from the start: ' + now);
    await t.main((_, id) => global.__bifrost.webStyles.remove(id), id);
    await set('webStyles.recolor', false);
    await set('webStyles.dark', false);
    await t.main(({ webContents }, id) => webContents.fromId(id).close(), g2.id);
  });

  await R.step('the switches show on every kind of site, both ways: dark mode (Settings’ switch, Alt+Shift+D, Alt+Shift+A, the info popover) makes a plain page, one with a dark theme of its own (and a frame of it in another site’s page) and one that one of Catppuccin’s styles is for dark, and light again; Catppuccin for every site (Settings’ switch, the command palette) Mocha with dark mode on and Latte with it off, for a site too, and your theme’s colors where websites match it (in a dark theme, the last three stayed dark whatever dark mode said, and Catppuccin for every site stayed Mocha)', async () => {
    const was = { theme: await get('appearance.theme'), webTheme: await get('appearance.webTheme'), ws: await get('webStyles') };
    for (const [p, v] of [['webStyles.recolor', false], ['webStyles.matchTheme', false], ['webStyles.dark', false], ['webStyles.darkSites', {}], ['webStyles.recolorSites', {}], ['appearance.theme', 'mocha'], ['appearance.webTheme', 'browser']]) await set(p, v);
    const styleId = await t.main(async (_, code) => (await global.__bifrost.webStyles.put(code)).id, CTP2);
    const pages = { light: await open('http://light.test/'), own: await open('http://owndark.test/'), ctp: await open('http://ctp2.test/'), framed: await open('http://light.test/with-own-frame') };
    const bg = (id) => inTab(id, 'getComputedStyle(document.body).backgroundColor');
    const frameBg = () => t.main(({ webContents }, id) => { const f = webContents.fromId(id).mainFrame.frames[0]; return f ? f.executeJavaScript('getComputedStyle(document.body).backgroundColor') : null; }, pages.framed);
    // What shows: the plain page on screen (Chromium's dark mode doesn't change what the page's styles say), and
    // what each page's styles make its background.
    const now = async () => { await front(pages.light); await sleep(200); return { px: await pixel(pages.light), light: await bg(pages.light), own: await bg(pages.own), ctp: await bg(pages.ctp), frame: await frameBg() }; };
    const nums = (c) => (Array.isArray(c) ? c : String(c).match(/\d+/g) || []).slice(0, 3).map(Number);
    const isDark = (c) => { const n = nums(c); return n.length === 3 && n[0] < 60 && n[1] < 60 && n[2] < 70; };
    const isLight = (c) => { const n = nums(c); return n.length === 3 && n.every((v) => v > 200); };
    const M = rgb(CAT.PALETTES.mocha.base), L = rgb(CAT.PALETTES.latte.base), WHITE = 'rgb(255, 255, 255)', OWN = 'rgb(32, 32, 48)';
    const FROST = rgb(CAT.fullPalette(CAT.themeBuild(THEMES.resolve({ theme: 'frost' }, {}))).base);
    const STATES = {
      off: { px: isLight, light: WHITE, own: WHITE, ctp: L, frame: WHITE },
      dark: { px: isDark, light: WHITE, own: OWN, ctp: M, frame: OWN },
      ownOff: { px: isDark, light: WHITE, own: WHITE, ctp: M, frame: OWN },
      mocha: { px: isDark, light: M, own: isDark, ctp: M, frame: isDark },
      latte: { px: isLight, light: L, own: isLight, ctp: L, frame: isLight },
      lightOnly: { px: isDark, light: M, own: isLight, ctp: L, frame: isDark },
      frost: { px: isDark, light: FROST, ctp: FROST },
      frostOff: { px: isLight, light: L, own: isLight, ctp: L },
      frostDark: { px: isDark, light: WHITE, own: OWN, ctp: FROST },
    };
    const bad = (got, want) => Object.entries(want).filter(([k, w]) => (typeof w === 'function' ? !w(got[k]) : got[k] !== w)).map(([k]) => k + ': ' + JSON.stringify(got[k]));
    const settingsNow = async () => JSON.stringify({ dark: await get('webStyles.dark'), recolor: await get('webStyles.recolor'), darkSites: await get('webStyles.darkSites'), matchTheme: await get('webStyles.matchTheme') });
    const expect = (state, label) => until(async () => { const g = await now(); return bad(g, STATES[state]).length ? null : g; }, 10000, label + ' (' + state + ')')
      .catch(async (e) => { throw new Error(e.message + '\n  ' + bad(await now(), STATES[state]).join('\n  ') + '\n  ' + (await settingsNow())); });
    const flips = async (path, to, label) => until(async () => (await get(path)) === to, 3000, label);
    // A control in Bifrost's window, clicked with the pointer.
    const clickUi = async (sel) => {
      const r = await until(() => t.ui((sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return b.width ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null; }, sel), 4000, sel);
      await x.click(r.x, r.y);
    };
    const onPage = async (id, ...k) => { await front(id); await sleep(250); await clickIn(id, 'p'); await keys(...k); };
    try {
      await expect('off', 'dark mode off, in a dark theme: light');
      await t.shot('webstyles-switches-off');
      // Settings' switch.
      const open1 = await t.main(({ webContents }) => { const w = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && w.getURL().startsWith('bifrost://settings')); return w ? w.id : null; });
      if (open1) settingsId = open1;
      else {
        await t.main((_, url) => global.__bifrost.registry.list().find((c) => !c.isPrivate).send('open-url', { url }), 'bifrost://settings/#web-dark');
        settingsId = await until(() => t.main(({ webContents }) => { const w = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && w.getURL().startsWith('bifrost://settings')); return w && !w.isLoading() ? w.id : null; }), 8000, 'Settings');
      }
      await toSettings();
      await until(() => settingsPage("!!document.querySelector('[data-path=\"webStyles.dark\"] input')"), 8000, 'the switch');
      await settingsPage("document.getElementById('web-dark').scrollIntoView({ block: 'start', behavior: 'instant' })");
      await sleep(300);
      await clickIn(settingsId, '[data-path="webStyles.dark"] .switch');
      await flips('webStyles.dark', true, 'dark mode on from Settings');
      await expect('dark', 'Settings’ switch');
      await front(pages.framed);
      await sleep(400);
      await t.shot('webstyles-switches-dark');
      // Alt+Shift+D, off and on.
      await onPage(pages.light, 'Alt_L', 'Shift_L', 'd');
      await flips('webStyles.dark', false, 'off by Alt+Shift+D');
      await expect('off', 'Alt+Shift+D off');
      await onPage(pages.light, 'Alt_L', 'Shift_L', 'd');
      await flips('webStyles.dark', true, 'on by Alt+Shift+D');
      await expect('dark', 'Alt+Shift+D on');
      // Alt+Shift+A on the site with a dark theme of its own: off there; its info popover's switch: on again.
      await onPage(pages.own, 'Alt_L', 'Shift_L', 'a');
      await until(async () => JSON.stringify(await get('webStyles.darkSites')) === '{"owndark.test":false}', 3000, 'off for owndark.test');
      await expect('ownOff', 'Alt+Shift+A');
      await front(pages.own);
      await sleep(300);
      await clickUi('#site-btn');
      await clickUi('.si-pop [data-row=dark] .switch');
      await until(async () => JSON.stringify(await get('webStyles.darkSites')) === '{}', 3000, 'on again from the info popover');
      await t.ui(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
      await expect('dark', 'the info popover’s switch');
      // Catppuccin for every site, Settings' switch: Mocha in dark mode.
      await toSettings();
      await settingsPage("document.getElementById('web-theme').scrollIntoView({ block: 'start', behavior: 'instant' })");
      await sleep(300);
      await clickIn(settingsId, '[data-path="webStyles.recolor"] .switch');
      await flips('webStyles.recolor', true, 'Catppuccin for every site on from Settings');
      await expect('mocha', 'Catppuccin for every site, dark mode on');
      await front(pages.framed);
      await sleep(400);
      await t.shot('webstyles-switches-mocha');
      // Dark mode off: Latte (it stayed Mocha in a dark theme).
      await onPage(pages.light, 'Alt_L', 'Shift_L', 'd');
      await flips('webStyles.dark', false, 'off by Alt+Shift+D');
      await expect('latte', 'Catppuccin for every site, dark mode off');
      await front(pages.framed);
      await sleep(400);
      await t.shot('webstyles-switches-latte');
      // Dark mode for one site, Alt+Shift+A: that site Mocha, the rest Latte; and back.
      await onPage(pages.light, 'Alt_L', 'Shift_L', 'a');
      await until(async () => JSON.stringify(await get('webStyles.darkSites')) === '{"light.test":true}', 3000, 'on for light.test');
      await expect('lightOnly', 'dark mode for light.test alone');
      await onPage(pages.light, 'Alt_L', 'Shift_L', 'a');
      await until(async () => JSON.stringify(await get('webStyles.darkSites')) === '{}', 3000, 'as every site again');
      await expect('latte', 'Alt+Shift+A again');
      // Your theme on websites, a dark one (Frost): Latte with dark mode off, Frost with it on.
      await set('appearance.theme', 'frost');
      await set('webStyles.matchTheme', true);
      await until(() => t.main(() => { const ws = global.__bifrost.webStyles; const s = ws.styles.find((x) => x.name === 'ctp2 Catppuccin'); return !!(s && ws.themedNow(s) && s.themed.sections); }), 15000, 'the style built in Frost');
      await expect('frostOff', 'Frost, dark mode off');
      await onPage(pages.light, 'Alt_L', 'Shift_L', 'd');
      await flips('webStyles.dark', true, 'on by Alt+Shift+D');
      await expect('frost', 'Frost, dark mode on');
      // The command palette: Catppuccin for every site off (Catppuccin's style still in Frost).
      await front(pages.light);
      await sleep(300);
      await keys('Control_L', 'Shift_L', 'p');
      await sleep(700);
      for (const ch of 'catppuccin for every') await x.key(ch === ' ' ? 'space' : ch);
      await sleep(500);
      await keys('Return');
      await flips('webStyles.recolor', false, 'Catppuccin for every site off from the command palette');
      await expect('frostDark', 'Catppuccin for every site off, dark mode on');
      await onPage(pages.light, 'Alt_L', 'Shift_L', 'd');
      await flips('webStyles.dark', false, 'off by Alt+Shift+D');
      await expect('off', 'all off, in Frost');
    } finally {
      await t.main((_, id) => global.__bifrost.webStyles.remove(id), styleId).catch(() => {});
      await set('appearance.theme', was.theme);
      await set('appearance.webTheme', was.webTheme);
      await set('webStyles', was.ws);
      await t.main(({ webContents }, ids) => { for (const id of ids) { const w = webContents.fromId(id); if (w && !w.isDestroyed()) w.close(); } }, Object.values(pages)).catch(() => {});
      await sleep(400);
    }
  });

  await R.step('Google Docs’ toolbar and caret, in Catppuccin for every site and in dark mode: icons from a sheet of icons in SVG as Google’s (gray glyphs, a few in colors; a background, an element’s or its ::before’s, and the picture an element is, as Docs’ own, or a ::before draws) and in PNG light, the colored ones as they were; Docs’ caret (a border, its color in style="", black or a collaborator’s blue) light (all were dim on the dark toolbar and page: Google’s sheet was kept whole as a logo is, Chromium’s dark mode leaves an SVG it draws a part of, and a caret was a line’s color)', async () => {
    const was = { dark: await get('webStyles.dark'), recolor: await get('webStyles.recolor'), match: await get('webStyles.matchTheme') };
    // On the screen: each pixel in an element's box, and the color just left of it (the toolbar's, the page's).
    const seen = async (id, sel) => {
      const [x, y, w, h] = await inTab(id, `(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.max(2, Math.round(r.width)), Math.round(r.height)]; })()`);
      return t.main(async ({ webContents }, [id, x, y, w, h]) => {
        const wc = webContents.fromId(id);
        const b = (await wc.capturePage({ x, y, width: w, height: h })).toBitmap();
        const s = (await wc.capturePage({ x: x - 5, y: y + Math.floor(h / 2), width: 1, height: 1 })).toBitmap();
        const px = [];
        for (let i = 0; i < b.length; i += 4) px.push([b[i + 2], b[i + 1], b[i]]);
        return { px, beside: [s[2], s[1], s[0]] };
      }, [id, x, y, w, h]);
    };
    const most = ({ px, beside }) => Math.max(...px.map((c) => CORE.ratio(CORE.lum(c), CORE.lum(beside))));
    const has = ({ px }, rgb) => px.some((c) => Math.abs(c[0] - rgb[0]) < 14 && Math.abs(c[1] - rgb[1]) < 14 && Math.abs(c[2] - rgb[2]) < 14);
    const GLYPHS = ['#bold', '#italic', '#under', '#list', '#hist', '#print', '#find', '#plain', '#p1', '#p2'];
    const look = async (id) => {
      const out = {};
      for (const s of [...GLYPHS, '#caret', '#caret2']) out[s] = Math.round(most(await seen(id, s)) * 100) / 100;
      out.meet = has(await seen(id, '#meet'), [255, 186, 0]);
      out.p4 = has(await seen(id, '#p4'), [251, 188, 5]);
      return out;
    };
    const good = (x) => GLYPHS.every((s) => x[s] >= 4.5) && x['#caret'] >= 3 && x['#caret2'] >= 3 && x.meet && x.p4;
    try {
      await set('webStyles.matchTheme', false);
      for (const [mode, recolor] of [['Catppuccin for every site (Mocha)', true], ['dark mode', false]]) {
        await set('webStyles.dark', true);
        await set('webStyles.recolor', recolor);
        await sleep(300);
        const g = await open('http://docs.google.test/');
        await front(g);
        const x = await until(async () => { const x = await look(g); return good(x) ? x : null; }, 12000, mode + ': the icons and the carets light, the colored ones kept').catch(async (e) => { throw new Error(e.message + ' ' + JSON.stringify(await look(g)) + ' marks ' + await inTab(g, "JSON.stringify([...document.querySelectorAll('[data-bifrost-ink]')].map((e) => e.id + ':' + e.getAttribute('data-bifrost-ink')))")); });
        if (process.env.VERBOSE) console.log(`      ${mode}: ${JSON.stringify(x)}`);
        if (!recolor) {
          const marks = await inTab(g, "JSON.stringify(Object.fromEntries([...document.querySelectorAll('[data-bifrost-ink]')].map((e) => [e.id, e.getAttribute('data-bifrost-ink')])))");
          const m = JSON.parse(marks);
          assert(/^sprite-\d+$/.test(m.bold) && /^sprite-\d+-before$/.test(m.hist) && /^sprite-\d+-c$/.test(m.printimg) && /^sprite-\d+-c-before$/.test(m.findimg) && m.caret === 'caret' && m.caret2 === 'caret' && !m.p1, 'dark mode: the SVG sheet’s icons given the light one, the carets turned around, the PNG left to Chromium: ' + marks);
        }
        await sleep(300);
        await t.shot('webstyles-docs-toolbar-' + (recolor ? 'mocha' : 'dark'));
        await t.main(({ webContents }, id) => webContents.fromId(id).close(), g);
      }
      // With both off, as the page draws it.
      await set('webStyles.dark', false);
      await set('webStyles.recolor', false);
      await sleep(300);
      const g = await open('http://docs.google.test/');
      await front(g);
      await sleep(1500);
      const marks = await inTab(g, "document.querySelectorAll('[data-bifrost-ink],[data-bifrost-c]').length");
      const bold = await seen(g, '#bold');
      assert(marks === 0 && has(bold, [68, 71, 70]) && lightness(bold.beside) > 0.9, 'both off: as the page has it (' + marks + ' marks, beside ' + bold.beside + ')');
      await t.main(({ webContents }, id) => webContents.fromId(id).close(), g);
    } finally {
      await set('webStyles.dark', was.dark);
      await set('webStyles.recolor', was.recolor);
      await set('webStyles.matchTheme', was.match);
    }
  });

  await R.step('nothing on the pages broke', async () => {
    const errs = (await t.pageLogs()).filter((l) => /pageerror/.test(l));
    assert(!errs.length, errs.join('\n'));
  });

  await R.step('Catppuccin for every site: what was read of a big stylesheet is kept over a new start, not a private window’s, till cached files are cleared', async () => {
    await set('webStyles.recolor', true);
    await sleep(500);
    await t.close();
    t = await launch({ ...OPTS, fresh: false });
    await sleep(1000);
    const id = await open('http://big.test/');
    const color = () => inTab(id, "getComputedStyle(document.getElementById('t')).color");
    const s = await until(async () => { const c = await color(); return c !== 'rgb(102, 77, 3)' && c !== 'rgb(34, 34, 34)' ? t.main(async ({ webContents }, id) => JSON.parse(await webContents.fromId(id).executeJavaScriptInIsolatedWorld(999, [{ code: 'JSON.stringify(globalThis.__bifrostRecolor)' }])), id) : null; }, 8000, 'the first page after a start turned');
    assert(s.cached >= 1, 'read again after a new start: ' + JSON.stringify(s));
    const files = () => t.main(() => { const fs = global.__require('node:fs'), path = global.__require('node:path'), dir = path.join(global.__bifrost.profile.dir, 'Readings'); const all = []; try { for (const v of fs.readdirSync(dir)) for (const f of fs.readdirSync(path.join(dir, v))) all.push(fs.readFileSync(path.join(dir, v, f), 'utf8').slice(0, 200).split('\n')[0]); } catch { /* none */ } return all; });
    const had = await files();
    assert(had.some((f) => /big\.test/.test(f)), 'no file of it: ' + JSON.stringify(had.slice(0, 5)));
    // (a private window's page: in its colors, and in no file)
    await t.main(() => { global.__priv = global.__bifrost.windows.create({ isPrivate: true, urls: ['http://other.test/private-big'] }); });
    await until(() => t.main(({ webContents }) => webContents.getAllWebContents().some((w) => w.getURL().endsWith('/private-big') && !w.isLoading())), 10000, 'the private window’s page');
    await sleep(4000);
    const now = await files();
    assert(!now.some((f) => /other\.test/.test(f)), 'a private window’s page is in a file: ' + JSON.stringify(now.filter((f) => /other/.test(f))));
    await t.main(() => global.__require('./clear-data').clear({ cache: true }));
    assert((await files()).length === 0, 'still there with cached files cleared');
  });
} finally {
  const errs = t.logs.filter((l) => /Uncaught|TypeError|\[styles\]/.test(l)).slice(0, 8);
  if (errs.length) console.log('main log:\n  ' + errs.join('\n  '));
  x.close();
  await t.close();
  server.close();
}
process.exit(R.summary() ? 1 : 0);
