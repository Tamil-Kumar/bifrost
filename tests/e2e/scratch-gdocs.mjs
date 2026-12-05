// Scratch (not for main): Google Docs' and Sheets' toolbars in Bifrost, in Catppuccin for every site and in dark
// mode: each toolbar icon (how it's drawn: a sprite, a mask, an <svg>; its colors as the page has them now), the
// pictures Bifrost was asked to give back in text's colors and what it made of them (and why not: the picture's
// colors), Docs' caret as Docs' stylesheets and Bifrost's make it, and a picture of the toolbar (SHOT lines).
import { launch, sleep } from './lib.mjs';

const URLS = (process.env.GDOCS || [
  'https://docs.google.com/document/d/14YBYKgk-uSfjfwpKFlp_omgUq5hwMVazy_M965s_1KA/edit',
  'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit',
].join(' ')).split(' ');
const RUNS = (process.env.RUNS || 'every,dark').split(',');
const MODE = { every: { dark: true, recolor: true }, dark: { dark: true, recolor: false }, latte: { dark: false, recolor: true } };
const log = (...a) => console.log('[gdocs]', ...a);
const t = await launch({ profile: 'gdocs', settings: { onboarding: { done: true }, appearance: { theme: 'mocha' } } });
const set = (p, v) => t.main((_, [p, v]) => global.__bifrost.settings.set(p, v), [p, v]);
const webviews = () => t.main(({ webContents }) => webContents.getAllWebContents().filter((w) => w.getType() === 'webview' && !w.isDestroyed()).map((w) => [w.id, w.getURL()]));
const js = (id, code) => t.main(async ({ webContents }, [id, code]) => { try { return await webContents.fromId(id).executeJavaScript(code); } catch (e) { return 'ERR ' + e.message; } }, [id, code]);
await t.main(({ BrowserWindow }) => {
  global.__bfWin = async (crop) => {
    const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().startsWith('bifrost://ui'));
    const r = await w.webContents.executeJavaScript("(() => { const v = [...document.querySelectorAll('#views webview')].find((e) => e.getBoundingClientRect().width > 50 && getComputedStyle(e).visibility !== 'hidden'); if (!v) return null; const b = v.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) }; })()");
    if (!r) return null;
    if (crop) { r.height = Math.min(r.height, crop); }
    return w.webContents.capturePage(r);
  };
});
const shot = async (name, crop) => {
  const b64 = await t.main(async (_, crop) => { const img = await global.__bfWin(crop); return img ? img.toJPEG(80).toString('base64') : ''; }, crop);
  if (!b64) { log('no picture', name); return; }
  console.log('SHOTSTART ' + name);
  for (let i = 0; i < b64.length; i += 4000) console.log('SHOT ' + b64.slice(i, i + 4000));
  console.log('SHOTEND');
};
// Each toolbar icon: the button's id or label, what draws it, its colors now.
const ICONS = `JSON.stringify((() => {
  const out = [];
  const seen = new Set();
  const els = [...document.querySelectorAll('.docs-icon-img, .docs-icon-img-container, [class*=docs-icon-], .goog-toolbar-button svg, .goog-toolbar-menu-button svg, [role=button] svg, button svg, .docs-material svg, [class*=appbar] svg, [id*=revisions] *, [id*=docos] *, [id*=meet] *')]
    .filter((e) => { const r = e.getBoundingClientRect(); return r.width >= 10 && r.width <= 40 && r.height >= 10 && r.height <= 40 && r.top < 200 && r.top >= 0; });
  for (const e of els) {
    const r = e.getBoundingClientRect();
    const k = Math.round(r.left) + ',' + Math.round(r.top);
    if (seen.has(k)) continue;
    seen.add(k);
    const cs = getComputedStyle(e);
    const btn = e.closest('[id], [aria-label], [data-tooltip]');
    out.push({
      at: k + ' ' + Math.round(r.width) + 'x' + Math.round(r.height),
      btn: btn ? (btn.id || '') + ' ' + (btn.getAttribute('aria-label') || btn.getAttribute('data-tooltip') || '').slice(0, 30) : '',
      el: e.localName + '.' + String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className).trim().split(/\\s+/).slice(0, 4).join('.'),
      bg: cs.backgroundImage === 'none' ? '' : cs.backgroundImage.slice(0, 160) + ' @' + cs.backgroundPosition,
      mask: (cs.webkitMaskImage || cs.maskImage || 'none') === 'none' ? '' : (cs.webkitMaskImage || cs.maskImage).slice(0, 140),
      color: cs.color, fill: cs.fill, bgc: cs.backgroundColor, filter: cs.filter === 'none' ? '' : cs.filter.slice(0, 80), op: cs.opacity,
      marks: [...e.attributes].filter((a) => /bifrost/.test(a.name)).map((a) => a.name + '=' + a.value.slice(0, 40)).join(' '),
      svg: e.localName === 'svg' ? (e.innerHTML.match(/fill="[^"]*"|stroke="[^"]*"|style="[^"]*"/g) || []).slice(0, 4).join(' ') : '',
    });
    if (out.length >= 45) break;
  }
  return out;
})())`;
// Docs' caret, as its stylesheets and Bifrost's make it: one put in where Docs keeps it, if it has none.
const CARET = `JSON.stringify((() => {
  let c = document.querySelector('.kix-cursor-caret');
  let made = false;
  if (!c) {
    const host = document.querySelector('.kix-cursor') || document.querySelector('.kix-appview-editor') || document.body;
    const cur = document.createElement('div'); cur.className = 'kix-cursor docs-ui-unprintable';
    c = document.createElement('div'); c.className = 'kix-cursor-caret';
    cur.appendChild(c); host.appendChild(cur); made = true;
  }
  const cs = getComputedStyle(c);
  const out = { made, style: c.getAttribute('style'), border: cs.borderLeftColor + ' ' + cs.borderLeftWidth + ' ' + cs.borderLeftStyle, top: cs.borderTopColor, bg: cs.backgroundColor, color: cs.color, w: cs.width, marks: [...c.attributes].filter((a) => /bifrost/.test(a.name)).map((a) => a.name).join(' ') };
  const cur = [...document.adoptedStyleSheets];
  try { document.adoptedStyleSheets = []; const s2 = getComputedStyle(c); out.own = s2.borderLeftColor + ' ' + s2.borderLeftWidth; } finally { document.adoptedStyleSheets = cur; }
  const rules = [];
  const walk = (list, src) => { for (const r of list) { if (r.cssRules && !r.selectorText) { walk(r.cssRules, src); continue; } if (r.selectorText && /kix-cursor/.test(r.selectorText)) rules.push(src + ' :: ' + r.cssText.slice(0, 200)); } };
  for (const sh of document.styleSheets) { try { walk(sh.cssRules, (sh.href || 'inline').slice(-30)); } catch { rules.push('(unreadable) ' + (sh.href || '').slice(-60)); } }
  cur.forEach((sh, i) => { try { walk(sh.cssRules, 'adopted' + i); } catch {} });
  out.rules = rules.slice(0, 14);
  return out;
})())`;
const visit = async (url, run) => {
  const host = /spreadsheets/.test(url) ? 'sheets' : 'docs';
  const before = new Set((await webviews()).map(([id]) => id));
  const t0 = Date.now();
  await t.main((_, url) => global.__bifrost.registry.list().find((c) => !c.isPrivate).send('open-url', { url }), url);
  let id = null;
  while (!id && Date.now() - t0 < 10000) { id = ((await webviews()).find(([i]) => !before.has(i)) || [])[0]; if (!id) await sleep(30); }
  if (!id) { log(run, host, 'no tab'); return; }
  while (Date.now() - t0 < 30000 && (await t.main(({ webContents }, id) => webContents.fromId(id).isLoading(), id))) await sleep(250);
  await sleep(6000);
  log(run, host, 'title', await js(id, 'document.title'), 'url', await t.main(({ webContents }, id) => webContents.fromId(id).getURL(), id));
  await shot(`${run} ${host} toolbar`, 230);
  const icons = await js(id, ICONS);
  try { for (const x of JSON.parse(icons)) log(run, host, 'icon', JSON.stringify(x).slice(0, 700)); } catch { log(run, host, 'icons', String(icons).slice(0, 1500)); }
  // What Bifrost was asked to give back in text's colors, and made of it.
  const asked = await t.main(async () => {
    const ws = global.__bifrost.webStyles;
    const out = [];
    for (const [k, v] of ws.icons || []) out.push((k.split('\u0001')[1] || k).slice(0, 160) + ' => ' + (v.wait ? 'waiting' : v.data ? 'turned (' + v.data.length + ')' : 'NOT turned'));
    return out.slice(-40);
  });
  for (const a of asked) log(run, host, 'picture', a);
  // Each picture not turned: why (an SVG's hues, a picture's gray share).
  if (run === 'every') {
    const why = await t.main(async ({ webContents, nativeImage }, id) => {
      const ws = global.__bifrost.webStyles;
      const w = webContents.fromId(id);
      const out = [];
      for (const [k, v] of ws.icons || []) {
        if (v.wait || v.data) continue;
        const url = k.split('\u0001')[1];
        if (!url || url.startsWith('data:')) continue;
        try {
          const r = await ws.picDownload(w.session, url, w.getURL());
          const text = r.body.slice(0, 400).toString('utf8');
          if (/svg/i.test(r.type) || /<svg\b/i.test(text)) {
            const s = r.body.toString('utf8');
            const colors = (s.match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi) || []);
            const uniq = [...new Set(colors.map((c) => c.toLowerCase()))];
            out.push(url.slice(-90) + ' SVG ' + r.body.length + 'B, colors ' + uniq.length + ': ' + uniq.slice(0, 24).join(' '));
          } else {
            const img = nativeImage.createFromBuffer(r.body);
            const { width, height } = img.getSize();
            const px = img.toBitmap();
            let clear = 0, seen = 0, neutral = 0;
            for (let i = 0; i < width * height; i += Math.max(1, Math.ceil(width * height / 200000))) { const a = px[i * 4 + 3]; if (a < 26) { clear++; continue; } if (a < 128) continue; seen++; const r0 = px[i * 4 + 2], g0 = px[i * 4 + 1], b0 = px[i * 4]; if (Math.max(r0, g0, b0) - Math.min(r0, g0, b0) < 14) neutral++; }
            out.push(url.slice(-90) + ' ' + r.type + ' ' + width + 'x' + height + ' clear ' + clear + ' seen ' + seen + ' neutral ' + neutral);
          }
        } catch (e) { out.push(url.slice(-90) + ' ERR ' + e.message); }
      }
      return out;
    }, id).catch((e) => ['ERR ' + e.message]);
    for (const x of why) log(run, host, 'why', x.slice(0, 900));
  }
  if (host === 'docs') log(run, host, 'caret', String(await js(id, CARET)).slice(0, 3000));
  await t.main(({ webContents }, id) => { const w = webContents.fromId(id); if (w && !w.isDestroyed()) w.close(); }, id).catch(() => {});
  await sleep(600);
};
try {
  await sleep(3000);
  for (const run of RUNS) {
    await set('webStyles.dark', MODE[run].dark);
    await set('webStyles.recolor', MODE[run].recolor);
    await sleep(600);
    for (const u of URLS) { try { await visit(u, run); } catch (e) { log(run, 'FAILED', e.message.split('\n')[0]); } }
  }
} catch (e) {
  log('FAILED', e.stack || e.message);
} finally {
  log('main log:', t.logs.filter((l) => /\[styles\]|\[web-theme\]|icon|Uncaught|TypeError/i.test(l) && !/dbus|NameHasOwner/.test(l)).slice(-25).join('\n'));
  await t.close().catch(() => {});
}
