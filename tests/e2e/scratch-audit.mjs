// Scratch (not for main): real websites and what they open (menus, dialogs, search suggestions, side panels, their
// frames), in dark mode and in Catppuccin for every site (Mocha), as the window shows them: regions that are light
// and flat on the dark page (a box left as it was) and what's there, text whose contrast is low, the frames in the
// page and what their pages are drawn in; a small picture of each (SHOT lines). SHARD=i/n picks a share of the sites.
import fs from 'node:fs';
import { launch, sleep } from './lib.mjs';

const G = 'https://docs.google.com/document/d/14YBYKgk-uSfjfwpKFlp_omgUq5hwMVazy_M965s_1KA/edit';
const S = 'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit';
// [name, url, acts]: an act is ['type', selector, text] | ['click', selector] | ['hover', selector] | ['menus'] (the first
// two buttons near the top that open something) | ['key', key]
const ALL = [
  ['google', 'https://www.google.com/', [['type', 'textarea[name=q], input[name=q]', 'weather'], ['click', 'a[aria-label="Google apps"], a[href*="about/products"]'], ['menus']]],
  ['google-search', 'https://www.google.com/search?q=catppuccin+palette', [['menus'], ['click', '[aria-label="Search by voice"]']]],
  ['google-images', 'https://www.google.com/search?q=lighthouse&udm=2', [['menus']]],
  ['youtube', 'https://www.youtube.com/', [['type', 'input[name=search_query]', 'lofi'], ['click', 'ytd-topbar-menu-button-renderer button, button[aria-label="Settings"]']]],
  ['youtube-watch', 'https://www.youtube.com/watch?v=jfKfPfyJRdk', [['click', '.ytp-settings-button'], ['menus']]],
  ['wikipedia', 'https://en.wikipedia.org/wiki/Rainbow', [['type', 'input[name=search]', 'rain'], ['click', '#vector-appearance-dropdown-checkbox, #vector-appearance-dropdown-label'], ['click', '#p-lang-btn-checkbox, #p-lang-btn-label']]],
  ['github', 'https://github.com/catppuccin/catppuccin', [['menus'], ['click', 'button[data-variant="primary"], get-repo summary, [data-testid="code-button"]']]],
  ['github-issues', 'https://github.com/electron/electron/issues', [['menus']]],
  ['reddit', 'https://www.reddit.com/r/unixporn/', [['menus']]],
  ['stackoverflow', 'https://stackoverflow.com/questions/11227809/why-is-processing-a-sorted-array-faster-than-processing-an-unsorted-array', [['menus']]],
  ['amazon', 'https://www.amazon.com/', [['type', '#twotabsearchtextbox', 'headphones'], ['click', '#nav-hamburger-menu'], ['hover', '#nav-link-accountList']]],
  ['bbc', 'https://www.bbc.com/news', [['menus']]],
  ['mdn', 'https://developer.mozilla.org/en-US/docs/Web/CSS/color', [['menus'], ['click', 'button.search-button, .top-navigation-main button[aria-label*="earch"]']]],
  ['hn', 'https://news.ycombinator.com/', []],
  ['duckduckgo', 'https://duckduckgo.com/?q=catppuccin', [['menus']]],
  ['bing', 'https://www.bing.com/search?q=catppuccin', [['menus']]],
  ['microsoft', 'https://www.microsoft.com/en-us/', [['menus']]],
  ['apple', 'https://www.apple.com/', [['hover', 'a.globalnav-link-store, .globalnav-item-store a']]],
  ['cnn', 'https://www.cnn.com/', [['menus']]],
  ['espn', 'https://www.espn.com/', [['menus']]],
  ['imdb', 'https://www.imdb.com/', [['click', '#imdbHeader-navDrawerOpen, label[for="imdbHeader-navDrawer"]'], ['type', 'input[name=q]', 'dune']]],
  ['ebay', 'https://www.ebay.com/', [['type', 'input[type=text][name=_nkw]', 'camera'], ['menus']]],
  ['twitch', 'https://www.twitch.tv/', [['menus']]],
  ['x', 'https://x.com/', []],
  ['linkedin', 'https://www.linkedin.com/', [['menus']]],
  ['facebook', 'https://www.facebook.com/', []],
  ['instagram', 'https://www.instagram.com/', []],
  ['netflix', 'https://www.netflix.com/', [['menus']]],
  ['spotify', 'https://open.spotify.com/', [['menus']]],
  ['discord', 'https://discord.com/', [['menus']]],
  ['chatgpt', 'https://chatgpt.com/', [['menus']]],
  ['notion', 'https://www.notion.com/', [['menus']]],
  ['w3schools', 'https://www.w3schools.com/css/css_colors.asp', [['menus']]],
  ['python-docs', 'https://docs.python.org/3/library/os.html', [['menus']]],
  ['npm', 'https://www.npmjs.com/package/react', [['type', 'input[type=search], input[name=q]', 'vite']]],
  ['medium', 'https://medium.com/', [['menus']]],
  ['purdue', 'https://www.purdue.edu/', [['menus']]],
  ['khan', 'https://www.khanacademy.org/', [['menus']]],
  ['weather', 'https://weather.com/', [['menus']]],
  ['maps', 'https://www.google.com/maps', [['type', 'input[name=q], #searchboxinput', 'coffee'], ['menus']]],
  ['translate', 'https://translate.google.com/', [['menus']]],
  ['docs', G, [['click', '#docs-file-menu'], ['key', 'Escape'], ['click', '#docs-help-menu']]],
  ['sheets', S, [['click', '#docs-file-menu'], ['key', 'Escape'], ['click', '#docs-view-menu']]],
  ['accounts', 'https://accounts.google.com/', []],
  ['gmail', 'https://mail.google.com/', [['menus']]],
  ['drive', 'https://drive.google.com/', [['menus']]],
];
const [si, sn] = (process.env.SHARD || '0/1').split('/').map(Number);
const SITES = (process.env.ONLY_SITES ? ALL.filter(([n]) => process.env.ONLY_SITES.split(',').includes(n)) : ALL).filter((_, i) => i % sn === si);
const RUNS = (process.env.RUNS || 'dark,every').split(',');
const MODE = { dark: { dark: true, recolor: false }, every: { dark: true, recolor: true }, ctp: { dark: true, recolor: true } };
const log = (...a) => console.log('[audit]', ...a);
const t = await launch({ profile: 'audit' + si, settings: { onboarding: { done: true }, appearance: { theme: 'mocha' } } });
const set = (p, v) => t.main((_, [p, v]) => global.__bifrost.settings.set(p, v), [p, v]);
const webviews = () => t.main(({ webContents }) => webContents.getAllWebContents().filter((w) => w.getType() === 'webview' && !w.isDestroyed()).map((w) => [w.id, w.getURL()]));
const js = (id, code) => t.main(async ({ webContents }, [id, code]) => { try { return await webContents.fromId(id).executeJavaScript(code); } catch (e) { return 'ERR ' + e.message; } }, [id, code]);

await t.main(({ BrowserWindow }) => {
  global.__bfWin = async () => {
    const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().startsWith('bifrost://ui'));
    const r = await w.webContents.executeJavaScript("(() => { const v = [...document.querySelectorAll('#views webview')].find((e) => e.getBoundingClientRect().width > 50 && getComputedStyle(e).visibility !== 'hidden'); if (!v) return null; const b = v.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) }; })()");
    return r ? w.webContents.capturePage(r) : null;
  };
  // Regions of the window's picture that are light and flat (10 px blocks: mean lightness over 0.7, little spread),
  // big enough to be a box (40 blocks and more): their boxes, in the page's pixels.
  global.__bfLight = async () => {
    const img = await global.__bfWin();
    if (!img) return null;
    const { width: W, height: H } = img.getSize();
    const b = img.toBitmap();
    const B = 10, gw = Math.floor(W / B), gh = Math.floor(H / B);
    const light = new Uint8Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
      let s = 0, s2 = 0;
      for (let y = gy * B; y < gy * B + B; y += 2) for (let x = gx * B; x < gx * B + B; x += 2) { const i = (y * W + x) * 4; const L = (0.2126 * b[i + 2] + 0.7152 * b[i + 1] + 0.0722 * b[i]) / 255; s += L; s2 += L * L; }
      const n = (B / 2) * (B / 2), m = s / n, sd = Math.sqrt(Math.max(0, s2 / n - m * m));
      if (m > 0.7 && sd < 0.06) light[gy * gw + gx] = 1;
    }
    const seen = new Uint8Array(gw * gh), out = [];
    let all = 0;
    for (let k = 0; k < gw * gh; k++) {
      if (!light[k] || seen[k]) continue;
      const q = [k]; seen[k] = 1;
      let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0, n = 0, sx = 0, sy = 0;
      while (q.length) {
        const c = q.pop(), cx = c % gw, cy = (c - cx) / gw;
        n++; sx += cx; sy += cy; x0 = Math.min(x0, cx); y0 = Math.min(y0, cy); x1 = Math.max(x1, cx); y1 = Math.max(y1, cy);
        for (const d of [c - 1, c + 1, c - gw, c + gw]) if (d >= 0 && d < gw * gh && light[d] && !seen[d] && Math.abs((d % gw) - cx) <= 1) { seen[d] = 1; q.push(d); }
      }
      all += n;
      if (n >= 40) {
        // (a block of it nearest its middle: where to ask the page what's there)
        let px = Math.round(sx / n), py = Math.round(sy / n);
        if (!light[py * gw + px]) { let best = 1e9; for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) if (light[yy * gw + xx]) { const d = (xx - px) ** 2 + (yy - py) ** 2; if (d < best) { best = d; px = xx; py = yy; } } }
        out.push({ box: [x0 * B, y0 * B, (x1 - x0 + 1) * B, (y1 - y0 + 1) * B], share: Math.round((n / (gw * gh)) * 1000) / 10, at: [px * B + B / 2, py * B + B / 2] });
      }
    }
    out.sort((a, c) => c.share - a.share);
    return { W, H, all: Math.round((all / (gw * gh)) * 1000) / 10, regions: out.slice(0, 6) };
  };
});
// What's at a point of the page: the elements there, top first (in a frame: inside it too).
const AT = (x, y) => `JSON.stringify((() => {
  const name = (e) => e.localName + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\\s+/).slice(0, 3).join('.') : '');
  const els = document.elementsFromPoint(${x}, ${y}).slice(0, 5);
  return els.map((e) => { const cs = getComputedStyle(e); return name(e) + ' bg:' + cs.backgroundColor + (/url\\(/.test(cs.backgroundImage) ? ' img' : '') + ' fg:' + cs.color + (e.shadowRoot ? ' [shadow]' : '') + (e.localName === 'iframe' ? ' src=' + (e.src || '').slice(0, 70) : ''); });
})())`;
const lightRegions = async (id) => {
  const r = await t.main(async () => global.__bfLight().catch(() => null));
  if (!r) return null;
  const page = await js(id, 'JSON.stringify([innerWidth, innerHeight])');
  let k = 1;
  try { const [w] = JSON.parse(page); k = w / r.W; } catch { /* 1 */ }
  for (const g of r.regions) {
    const [x, y] = [Math.round(g.at[0] * k), Math.round(g.at[1] * k)];
    try { g.what = JSON.parse(await js(id, AT(x, y))); } catch { g.what = null; }
    // (a frame: what's at that point inside it)
    if (g.what && /^iframe/.test(g.what[0] || '')) {
      g.inFrame = await t.main(async ({ webContents }, [id, x, y]) => {
        const w = webContents.fromId(id);
        const rects = JSON.parse(await w.executeJavaScript("JSON.stringify([...document.querySelectorAll('iframe')].map((f) => { const b = f.getBoundingClientRect(); return [b.x, b.y, b.width, b.height, f.src]; }))"));
        const i = rects.findIndex(([fx, fy, fw, fh]) => x >= fx && x < fx + fw && y >= fy && y < fy + fh);
        if (i < 0) return null;
        const kids = w.mainFrame.frames;
        const [fx, fy, , , src] = rects[i];
        const f = kids.find((c) => src && c.url && c.url.split('#')[0] === src.split('#')[0]) || kids[i];
        if (!f) return null;
        const code = `JSON.stringify({ url: location.href.slice(0, 80), html: getComputedStyle(document.documentElement).backgroundColor, body: document.body ? getComputedStyle(document.body).backgroundColor : '-', adopted: document.adoptedStyleSheets.length, at: document.elementsFromPoint(${Math.round(x - fx)}, ${Math.round(y - fy)}).slice(0, 4).map((e) => e.localName + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\\s+/).slice(0, 2).join('.') : '') + ' bg:' + getComputedStyle(e).backgroundColor) })`;
        try { return JSON.parse(await f.executeJavaScript(code)); } catch (e) { return { url: f.url.slice(0, 80), err: e.message.slice(0, 80) }; }
      }, [id, x, y]).catch(() => null);
    }
  }
  return r;
};
// Text in view whose letters are close to what's behind them on the screen (as scratch-sites.mjs).
const TEXTS = `JSON.stringify((() => {
  const out = []; const W = innerWidth, H = innerHeight;
  if (!document.body) return { W, H, rects: out };
  const nm = (e) => e.localName + (e.id ? '#' + e.id.slice(0, 20) : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\\s+/).slice(0, 2).join('.') : '');
  const SOLID = /^(img|video|canvas|svg|iframe|embed|object|input|textarea|select|button|picture)$/;
  const see = (e, el) => { if (e === el || e.contains(el) || el.contains(e) || SOLID.test(e.localName)) return false; const st = getComputedStyle(e); return /rgba\\(0, 0, 0, 0\\)|transparent/.test(st.backgroundColor) && st.backgroundImage === 'none'; };
  const desc = (e) => { const st = getComputedStyle(e); return nm(e) + ' bg:' + st.backgroundColor + (st.backgroundImage !== 'none' ? ' bi:' + st.backgroundImage.slice(0, 50) : '') + (e.getAttribute('data-bifrost-ink') ? ' ink=' + e.getAttribute('data-bifrost-ink') : '') + (e.getAttribute('data-bifrost-pic') ? ' pic' : '') + (st.colorScheme !== 'normal' ? ' cs=' + st.colorScheme : '') + (e.shadowRoot ? ' [shadow]' : ''); };
  const roots = [document.body];
  while (roots.length && out.length < 400) {
    const tw = document.createTreeWalker(roots.pop(), 5);
    let n;
    while ((n = tw.nextNode()) && out.length < 400) {
      if (n.nodeType === 1) { if (n.shadowRoot) roots.push(n.shadowRoot); continue; }
      if (n.nodeValue.trim().length <= 2) continue;
      const el = n.parentElement; if (!el) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility !== 'visible' || +cs.opacity < 0.3 || parseFloat(cs.fontSize) < 9) continue;
      const eb = el.getBoundingClientRect(); if (eb.width < 4 || eb.height < 4) continue;
      const r = document.createRange(); r.selectNodeContents(n);
      const b = r.getClientRects()[0];
      if (!b || b.width < 10 || b.height < 8 || b.top < 0 || b.bottom > H || b.left < 0 || b.right > W) continue;
      const root = el.getRootNode();
      const stack = (root.elementsFromPoint ? root : document).elementsFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      let i = 0; while (i < stack.length && i < 8 && see(stack[i], el)) i++;
      const at = stack[i];
      const ghost = cs.pointerEvents === 'none' && !stack.includes(el);
      if (!ghost && (!at || !(at === el || el.contains(at) || (!i && at.contains(el))))) continue;
      out.push([Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height), n.nodeValue.trim().slice(0, 30), cs.color, nm(el), stack.slice(0, 6).map(desc).join(' | ')]);
    }
  }
  return { W, H, rects: out };
})())`;
// Logos and icons near the top (pictures and SVGs) that hardly show against what's around them.
const MARKS = `JSON.stringify((() => {
  const out = []; const W = innerWidth;
  const nm = (e) => e.localName + (e.id ? '#' + e.id.slice(0, 20) : '') + (e.getAttribute('class') ? '.' + String(e.getAttribute('class')).trim().split(/\\s+/).slice(0, 2).join('.') : '');
  const roots = [document];
  while (roots.length && out.length < 120) {
    const root = roots.pop();
    for (const e of root.querySelectorAll('*')) {
      if (e.shadowRoot) roots.push(e.shadowRoot);
      if (e.ownerSVGElement) continue;
      const pic = /^(img|svg)$/.test(e.localName);
      // (an icon drawn as a background picture or a mask, a sprite's: Gmail's input tools keyboard)
      let bgIcon = false;
      if (!pic) {
        if (e.childElementCount || e.textContent.trim()) continue;
        const q = getComputedStyle(e);
        if (!/url\\(/.test(q.backgroundImage) && !/url\\(/.test(q.webkitMaskImage || '')) continue;
        bgIcon = true;
      }
      const b = e.getBoundingClientRect();
      if (b.top < 0 || b.top > 900 || b.width < 12 || b.height < 12 || b.left < 0 || b.right > W) continue;
      if (bgIcon ? b.width > 64 || b.height > 64 : b.width > 400 || b.height > 200) continue;
      const st = getComputedStyle(e);
      if (st.visibility !== 'visible' || +st.opacity < 0.3) continue;
      let what = bgIcon ? 'bg=' + st.backgroundImage.slice(0, 90) + ' at ' + st.backgroundPosition + (st.webkitMaskImage && st.webkitMaskImage !== 'none' ? ' mask=' + st.webkitMaskImage.slice(0, 60) + ' bgc=' + st.backgroundColor : '') : e.localName === 'img' ? 'src=' + (e.currentSrc || e.src || '').slice(0, 90) : e.outerHTML.replace(/\\s+/g, ' ').slice(0, 260);
      const fills = e.localName === 'svg' ? [...new Set([...e.querySelectorAll('path,rect,circle,polygon,text,use,g')].slice(0, 30).map((s) => getComputedStyle(s).fill + '/' + getComputedStyle(s).stroke))].slice(0, 6).join(' ') : '';
      const up = (n) => n.assignedSlot || n.parentElement || (n.parentNode && n.parentNode.host) || null;
      const pz = (x) => { const o = []; for (const w of ['::before', '::after']) { const q = getComputedStyle(x, w); if (q.content !== 'none' && q.content !== 'normal') o.push(w + '[' + q.position + ' ' + q.width + 'x' + q.height + ' bg:' + q.backgroundColor + (q.backgroundImage !== 'none' ? ' bi:' + q.backgroundImage.slice(0, 40) : '') + ']'); } return o.join(''); };
      const one = (x) => { const q = getComputedStyle(x); return nm(x) + ' bg:' + q.backgroundColor + (q.backgroundImage !== 'none' ? ' bi:' + q.backgroundImage.slice(0, 40) : '') + pz(x); };
      const chain = []; for (let x = up(e), k = 0; x && k < 10; x = up(x), k++) chain.push(one(x));
      const r0 = e.getRootNode(); const under = (r0.elementsFromPoint ? r0 : document).elementsFromPoint(b.left + b.width / 2, b.top + b.height / 2).filter((x) => x !== e && !e.contains(x)).slice(0, 6).map(one);
      out.push([Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height), nm(e), what, 'color:' + st.color + ' filter:' + st.filter + ' fills:' + fills + (e.closest('[data-bifrost-ink]') ? ' ink=' + e.closest('[data-bifrost-ink]').getAttribute('data-bifrost-ink') : '') + ' || UP ' + chain.join(' < ') + ' || UNDER ' + under.join(' | ')]);
      if (out.length >= 120) break;
    }
  }
  return { W, rects: out };
})())`;
const marks = (id) => t.main(async ({ webContents }, [id, MARKS]) => {
  const w = webContents.fromId(id);
  let page;
  try { page = JSON.parse(await w.executeJavaScript(MARKS)); } catch (e) { return { error: e.message }; }
  const img = await global.__bfWin();
  const sz = img.getSize(), b = img.toBitmap(), k = sz.width / page.W;
  const lum = (i) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(b[i + 2]) + 0.7152 * f(b[i + 1]) + 0.0722 * f(b[i]); };
  const dim = [];
  for (const [x, y, wd, ht, el, what, more] of page.rects) {
    const x0 = Math.round(x * k), y0 = Math.round(y * k), x1 = Math.min(sz.width - 1, Math.round((x + wd) * k)), y1 = Math.min(sz.height - 1, Math.round((y + ht) * k));
    const ring = [];
    for (let xx = x0 - 3; xx <= x1 + 3; xx++) for (const yy of [y0 - 3, y1 + 3]) if (xx >= 0 && yy >= 0 && xx < sz.width && yy < sz.height) ring.push(lum((yy * sz.width + xx) * 4));
    for (let yy = y0 - 3; yy <= y1 + 3; yy++) for (const xx of [x0 - 3, x1 + 3]) if (xx >= 0 && yy >= 0 && xx < sz.width && yy < sz.height) ring.push(lum((yy * sz.width + xx) * 4));
    if (ring.length < 10) continue;
    ring.sort((a, c) => a - c);
    const around = ring[Math.floor(ring.length / 2)];
    let best = 1;
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) { const L = lum((yy * sz.width + xx) * 4); const r = (Math.max(L, around) + 0.05) / (Math.min(L, around) + 0.05); if (r > best) best = r; }
    if (best < 1.6) dim.push([+best.toFixed(2), el, x + ',' + y + ' ' + wd + 'x' + ht, what, more]);
  }
  return { n: page.rects.length, dim };
}, [id, MARKS]);
const contrast = (id) => t.main(async ({ webContents }, [id, TEXTS]) => {
  const w = webContents.fromId(id);
  let page;
  try { page = JSON.parse(await w.executeJavaScript(TEXTS)); } catch (e) { return { error: e.message }; }
  const img = await global.__bfWin();
  const sz = img.getSize(), b = img.toBitmap(), k = sz.width / page.W;
  const lum = (r, g, bl) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl); };
  const low = []; let n = 0;
  for (const [x, y, wd, ht, text, color, el, stack] of page.rects) {
    const px = [];
    for (let yy = Math.round(y * k); yy < Math.min(sz.height, Math.round((y + ht) * k)); yy++) for (let xx = Math.round(x * k); xx < Math.min(sz.width, Math.round((x + wd) * k)); xx++) { const i = (yy * sz.width + xx) * 4; px.push([lum(b[i + 2], b[i + 1], b[i]), b[i + 2], b[i + 1], b[i]]); }
    if (px.length < 40) continue;
    px.sort((a, c) => a[0] - c[0]);
    const lo = px[Math.floor(px.length * 0.03)], hi = px[Math.floor(px.length * 0.97)];
    const ratio = (hi[0] + 0.05) / (lo[0] + 0.05);
    n++;
    if (ratio < 3) low.push([+ratio.toFixed(2), text, 'rgb(' + lo.slice(1).join(',') + ')', 'rgb(' + hi.slice(1).join(',') + ')', color, el, x + ',' + y, stack]);
  }
  low.sort((a, c) => a[0] - c[0]);
  return { n, low };
}, [id, TEXTS]);
// The page's frames, and what their pages are drawn in (and whether Bifrost's stylesheets are in them).
const frames = (id) => t.main(async ({ webContents }, id) => {
  const w = webContents.fromId(id);
  const out = [];
  for (const f of w.mainFrame.framesInSubtree) {
    if (f === w.mainFrame || !f.url || /^about:blank$/.test(f.url)) continue;
    let d = null;
    try { d = JSON.parse(await f.executeJavaScript("JSON.stringify([getComputedStyle(document.documentElement).backgroundColor, document.body ? getComputedStyle(document.body).backgroundColor : '-', document.adoptedStyleSheets.length, innerWidth + 'x' + innerHeight])")); } catch { d = null; }
    out.push([f.url.slice(0, 70), d]);
    if (out.length >= 10) break;
  }
  return out;
}, id);
const shot = async (name) => {
  const jpg = await t.main(async () => { try { const img = await global.__bfWin(); return img && img.getSize().width ? img.resize({ width: 760 }).toJPEG(55).toString('base64') : ''; } catch { return ''; } });
  if (!jpg) return;
  console.log('SHOTSTART ' + name);
  for (let i = 0; i < jpg.length; i += 4000) console.log('SHOT ' + jpg.slice(i, i + 4000));
  console.log('SHOTEND');
};
const center = (id, sel) => js(id, `(() => { const els = [...document.querySelectorAll(${JSON.stringify(sel)})].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(e).visibility !== 'hidden'; }); const e = els[0]; if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; })()`);
const mouse = (id, type, x, y) => t.main(({ webContents }, [id, type, x, y]) => webContents.fromId(id).sendInputEvent({ type, x, y, button: 'left', clickCount: 1 }), [id, type, x, y]);
const key = (id, k) => t.main(async ({ webContents }, [id, k]) => { const w = webContents.fromId(id); w.sendInputEvent({ type: 'keyDown', keyCode: k }); w.sendInputEvent({ type: 'keyUp', keyCode: k }); }, [id, k]);
const act = async (id, a) => {
  const [kind, sel, text] = a;
  if (kind === 'key') { await key(id, sel); return 'key ' + sel; }
  if (kind === 'menus') {
    const pts = await js(id, `JSON.stringify([...document.querySelectorAll('button[aria-haspopup]:not([aria-haspopup=false]), [role=button][aria-haspopup]:not([aria-haspopup=false]), button[aria-expanded=false]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 8 && r.height > 8 && r.top >= 0 && r.top < 260 && getComputedStyle(e).visibility === 'visible' && !e.closest('a[href]'); }).slice(0, 2).map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2), (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 24)]; }))`);
    let list = [];
    try { list = JSON.parse(pts); } catch { /* none */ }
    return list;
  }
  const at = await center(id, sel);
  if (!at || typeof at === 'string') return null;
  const [x, y] = at;
  if (kind === 'hover') { await mouse(id, 'mouseMove', x, y); return 'hover'; }
  await mouse(id, 'mouseDown', x, y); await sleep(40); await mouse(id, 'mouseUp', x, y);
  if (kind === 'type') {
    await sleep(300);
    for (const ch of text) { await t.main(({ webContents }, [id, ch]) => { const w = webContents.fromId(id); w.sendInputEvent({ type: 'keyDown', keyCode: ch }); w.sendInputEvent({ type: 'char', keyCode: ch }); w.sendInputEvent({ type: 'keyUp', keyCode: ch }); }, [id, ch]); await sleep(60); }
  }
  return kind;
};
const report = async (id, run, name, state) => {
  const L = await lightRegions(id).catch((e) => ({ error: e.message }));
  const c = await contrast(id).catch((e) => ({ error: e.message }));
  const f = await frames(id).catch(() => []);
  const m = await marks(id).catch((e) => ({ error: e.message }));
  const regions = L && L.regions ? L.regions.map((g) => ({ share: g.share, box: g.box, what: g.what && g.what.slice(0, 3), inFrame: g.inFrame })) : L;
  log(run, name, state, 'light', L && L.all != null ? L.all + '%' : '?', JSON.stringify(regions));
  if (c && !c.error) log(run, name, state, `contrast ${c.n} texts, ${c.low.length} under 3:1`, c.low.length ? JSON.stringify(c.low.slice(0, 6)) : '');
  if (f.length) log(run, name, state, 'frames', JSON.stringify(f));
  if (m && m.dim && m.dim.length) log(run, name, state, `marks ${m.n}, ${m.dim.length} dim`, JSON.stringify(m.dim.slice(0, 6)));
  if (process.env.PROBE_LOGO && state === 'load' && name === 'purdue') {
    const got = await t.main(async ({ webContents }, id) => {
      const w = webContents.fromId(id);
      const info = await w.executeJavaScript("JSON.stringify([...document.querySelectorAll('img')].filter((e) => /\\.svg/.test(e.currentSrc || e.src)).slice(0, 4).map((e) => [e.currentSrc || e.src, e.getAttribute('data-bifrost-ink'), e.complete, Math.round(e.getBoundingClientRect().width), Math.round(e.getBoundingClientRect().height)]))");
      const list = JSON.parse(info);
      const out = [];
      for (const [src] of list.slice(0, 1)) {
        try { const r = await w.session.fetch(src); const b = await r.text(); out.push([r.status, r.headers.get('content-type'), b.length, Buffer.from(b.slice(0, 30000)).toString('base64')]); } catch (e) { out.push(['ERR', e.message]); }
      }
      return JSON.stringify({ list, out });
    }, id).catch((e) => 'ERR ' + e.message);
    log(run, name, state, 'logo', got);
  }
  if (process.env.PROBE_SVG && state === 'load') {
    const svgs = await js(id, `JSON.stringify([...document.querySelectorAll('svg')].filter((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.top < 90 && r.width >= 16 && r.width <= 80 && r.height >= 12 && r.height <= 80; }).slice(0, 6).map((e) => { const all = [e, ...e.querySelectorAll('*')].slice(0, 20).map((x) => x.localName + ' fill=' + getComputedStyle(x).fill + ' stroke=' + getComputedStyle(x).stroke + ' color=' + getComputedStyle(x).color + (x.getAttribute('class') ? ' class=' + x.getAttribute('class') : '') + (x.getAttribute('data-bifrost-duo') !== null ? ' DUO' : '') + (x.getAttribute('data-bifrost-art') !== null ? ' ART' : '') + (x.getAttribute('data-bifrost-blend') ? ' BLEND' : '')); return e.outerHTML.replace(/\\s+/g, ' ').slice(0, 2500) + ' ||| ' + all.join(' ; '); }))`).catch((e) => 'ERR ' + e.message);
    log(run, name, state, 'svgs', svgs);
  }
  else if (m && m.error) log(run, name, state, 'marks error', m.error.slice(0, 100));
  await shot(`${run} ${name} ${state}`);
};
const visit = async (run, [name, url, acts]) => {
  const before = new Set((await webviews()).map(([id]) => id));
  const t0 = Date.now();
  await t.main((_, url) => global.__bifrost.registry.list().find((c) => !c.isPrivate).send('open-url', { url }), url);
  let id = null;
  while (!id && Date.now() - t0 < 10000) { id = ((await webviews()).find(([i]) => !before.has(i)) || [])[0]; if (!id) await sleep(30); }
  if (!id) { log(run, name, 'no tab'); return; }
  while (Date.now() - t0 < 20000 && (await t.main(({ webContents }, id) => webContents.fromId(id).isLoading(), id))) await sleep(250);
  await sleep(3500);
  log(run, name, 'at', (await t.main(({ webContents }, id) => webContents.fromId(id).getURL(), id)).slice(0, 100), 'title', String(await js(id, 'document.title')).slice(0, 60));
  await report(id, run, name, 'load');
  let k = 0;
  for (const a of acts) {
    try {
      if (a[0] === 'menus') {
        const list = await act(id, a);
        if (!Array.isArray(list) || !list.length) { log(run, name, 'menus: none'); continue; }
        for (const [x, y, label] of list) {
          await mouse(id, 'mouseDown', x, y); await sleep(40); await mouse(id, 'mouseUp', x, y);
          await sleep(1400);
          await report(id, run, name, 'menu ' + ++k + ' ' + JSON.stringify(label));
          await key(id, 'Escape'); await sleep(300);
        }
        continue;
      }
      const done = await act(id, a);
      if (!done) { log(run, name, 'act missed', JSON.stringify(a)); continue; }
      if (a[0] === 'key') { await sleep(300); continue; }
      await sleep(1500);
      await report(id, run, name, a[0] + ' ' + ++k + ' ' + JSON.stringify(a[1]).slice(0, 40));
      if (a[0] !== 'type') { await key(id, 'Escape'); await sleep(300); }
    } catch (e) { log(run, name, 'act failed', JSON.stringify(a), e.message.split('\n')[0]); }
  }
  await t.main(({ webContents }, id) => { const w = webContents.fromId(id); if (w && !w.isDestroyed()) w.close(); }, id).catch(() => {});
  await sleep(400);
};
try {
  await sleep(3000);
  for (const run of RUNS) {
    if (run === 'ctp' && process.env.IMPORT) {
      const r = await t.main(async (_, text) => global.__bifrost.webStyles.importStylus(text), fs.readFileSync(process.env.IMPORT, 'utf8'));
      log('Catppuccin’s styles:', r.added);
    }
    await set('webStyles.dark', MODE[run].dark);
    await set('webStyles.recolor', MODE[run].recolor);
    await sleep(800);
    for (const s of SITES) { try { await visit(run, s); } catch (e) { log(run, s[0], 'FAILED', e.message.split('\n')[0]); } }
  }
} catch (e) {
  log('FAILED', e.stack || e.message);
} finally {
  await t.close().catch(() => {});
}
