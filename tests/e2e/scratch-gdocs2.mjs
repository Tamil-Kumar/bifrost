// Scratch (not for main): Google Docs' and Sheets' toolbars in Bifrost (Catppuccin for every site, and dark mode):
// every small thing drawn as a picture, a mask or an <svg> near the top (what draws it, its colors now), the rules
// in Google's stylesheets that give the editor's toolbar buttons their icons (which sprite, where in it), and a
// picture of the toolbar (SHOT lines).
import { launch, sleep } from './lib.mjs';

const URLS = (process.env.GDOCS || [
  'https://docs.google.com/document/d/14YBYKgk-uSfjfwpKFlp_omgUq5hwMVazy_M965s_1KA/edit',
  'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit',
].join(' ')).split(' ');
const RUNS = (process.env.RUNS || 'every,dark').split(',');
const MODE = { every: { dark: true, recolor: true }, dark: { dark: true, recolor: false }, off: { dark: false, recolor: false } };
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
  const b64 = await t.main(async (_, crop) => { const img = await global.__bfWin(crop); return img ? img.toPNG().toString('base64') : ''; }, crop);
  if (!b64) { log('no picture', name); return; }
  console.log('SHOTSTART ' + name + '.png');
  for (let i = 0; i < b64.length; i += 4000) console.log('SHOT ' + b64.slice(i, i + 4000));
  console.log('SHOTEND');
};
// Every small thing near the top drawn as a picture, a mask or an <svg>.
const SMALL = `JSON.stringify((() => {
  const out = [];
  for (const e of document.querySelectorAll('body *')) {
    const r = e.getBoundingClientRect();
    if (!r.width || r.width > 48 || r.height > 48 || r.top > 230 || r.bottom < 0) continue;
    const cs = getComputedStyle(e);
    const bg = /url\\(/.test(cs.backgroundImage) ? cs.backgroundImage : '';
    const mask = /url\\(/.test(cs.webkitMaskImage || '') ? cs.webkitMaskImage : '';
    if (!bg && !mask && e.localName !== 'svg' && e.localName !== 'img') continue;
    const btn = e.closest('[id], [aria-label], [data-tooltip]');
    out.push({
      at: Math.round(r.left) + ',' + Math.round(r.top) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height),
      btn: btn ? (btn.id || '') + ' | ' + (btn.getAttribute('aria-label') || btn.getAttribute('data-tooltip') || '').slice(0, 30) : '',
      el: e.localName + '.' + String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className).trim().split(/\\s+/).slice(0, 5).join('.'),
      bg: bg ? bg.replace(/^.*\\//, '').slice(0, 90) + ' @' + cs.backgroundPosition + ' /' + cs.backgroundSize : '',
      mask: mask ? mask.slice(0, 90) + ' bgc ' + cs.backgroundColor : '',
      src: e.localName === 'img' ? (e.currentSrc || e.src).slice(-90) + ' content ' + cs.content.slice(0, 40) : '',
      color: cs.color, fill: e.localName === 'svg' ? cs.fill + ' ' + (e.innerHTML.match(/fill="[^"]*"/g) || []).slice(0, 3).join(' ') : '', filter: cs.filter === 'none' ? '' : cs.filter.slice(0, 60), op: cs.opacity,
      marks: [...e.attributes].filter((a) => /bifrost/.test(a.name)).map((a) => a.name + '=' + a.value.slice(0, 30)).join(' '),
    });
    if (out.length >= 60) break;
  }
  return out;
})())`;
const AT = (pts) => `JSON.stringify(${JSON.stringify(pts)}.map(([x, y]) => [x + ',' + y, document.elementsFromPoint(x, y).slice(0, 6).map((e) => {
  const cs = getComputedStyle(e), b = getComputedStyle(e, '::before'), r = e.getBoundingClientRect();
  const u = (v) => (/url\\(/.test(v) ? v.replace(/^.*\\//, '').slice(0, 60) : v === 'none' ? '' : v.slice(0, 40));
  return e.localName + (e.id ? '#' + e.id : '') + '.' + String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className).trim().split(/\\s+/).slice(0, 5).join('.') + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' bg[' + u(cs.backgroundImage) + ' @' + cs.backgroundPosition + '] before[' + u(b.backgroundImage) + ' ' + b.content.slice(0, 12) + ' ' + b.width + '] mask[' + u(cs.webkitMaskImage) + '] op ' + cs.opacity + ' filter ' + cs.filter.slice(0, 30) + ' color ' + cs.color + (e.getAttribute('aria-disabled') ? ' aria-disabled=' + e.getAttribute('aria-disabled') : '') + (e.getAttribute('data-bifrost-ink') ? ' ink=' + e.getAttribute('data-bifrost-ink') : '');
})]))`;
const HREFS = `JSON.stringify([...new Set([...document.styleSheets].map((s) => s.href).concat([...document.querySelectorAll('link[rel~=stylesheet]')].map((l) => l.href)).filter(Boolean))])`;
const WANT = /bold|italic|underline|text-?color|highlight|insert-?link|link|comment|image|align|spacing|checklist|bullet|number|history|revision|meet|video|undo|redo|print|search|paint|format|zoom|offline|cloud|outline|back/i;
const visit = async (url, run, rules) => {
  const host = /spreadsheets/.test(url) ? 'sheets' : 'docs';
  const before = new Set((await webviews()).map(([id]) => id));
  const t0 = Date.now();
  await t.main((_, url) => global.__bifrost.registry.list().find((c) => !c.isPrivate).send('open-url', { url }), url);
  let id = null;
  while (!id && Date.now() - t0 < 10000) { id = ((await webviews()).find(([i]) => !before.has(i)) || [])[0]; if (!id) await sleep(30); }
  if (!id) { log(run, host, 'no tab'); return; }
  while (Date.now() - t0 < 30000 && (await t.main(({ webContents }, id) => webContents.fromId(id).isLoading(), id))) await sleep(250);
  await sleep(7000);
  log(run, host, 'title', await js(id, 'document.title'));
  await shot(`${run} ${host} toolbar`, 240);
  const pts = host === 'sheets' ? [[42, 85], [76, 85], [107, 85], [129, 85], [395, 85]] : [[337, 22], [33, 87], [990, 30]];
  try { for (const [p, list] of JSON.parse(await js(id, AT(pts)))) { log(run, host, 'at', p); for (const x of list) log(run, host, '   ', x.slice(0, 700)); } } catch (e) { log(run, host, 'at?', e.message); }
  const small = await js(id, SMALL);
  try { for (const x of JSON.parse(small)) log(run, host, 'small', JSON.stringify(x).slice(0, 600)); } catch { log(run, host, 'small?', String(small).slice(0, 1500)); }
  // What Bifrost was asked to give back in text's colors and made of it (Catppuccin), and the ink's counts (dark mode).
  const asked = await t.main(async () => {
    const ws = global.__bifrost.webStyles;
    const out = [];
    for (const [k, v] of ws.icons || []) out.push((k.split('\u0001')[0].slice(0, 8)) + ' ' + (k.split('\u0001')[1] || k).slice(-90) + ' => ' + (v.wait ? 'waiting' : v.data ? 'made (' + v.data.length + ')' : 'NOT'));
    return out.slice(-30);
  });
  for (const a of asked) log(run, host, 'picture', a);
  log(run, host, 'ink', await js(id, 'JSON.stringify(globalThis.__bifrostInk || null)'));
  log(run, host, 'marks', await js(id, "JSON.stringify([...document.querySelectorAll('[data-bifrost-ink]')].map((e) => e.getAttribute('data-bifrost-ink')).reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {}))"));
  log(run, host, 'vars', await js(id, "JSON.stringify([...document.adoptedStyleSheets].flatMap((s) => [...s.cssRules]).filter((r) => /--bifrost-icon-/.test(r.cssText.slice(0, 40))).map((r) => r.cssText.slice(0, 60) + '… ' + r.cssText.length))"));
  if (rules) {
    // Google's stylesheets (fetched again here: some can't be read by the page): rules with a picture, by sprite,
    // and the ones for the toolbar's buttons.
    let hrefs = [];
    try { hrefs = JSON.parse(await js(id, HREFS)); } catch { /* none */ }
    log(run, host, 'stylesheets', hrefs.length, hrefs.map((h) => h.slice(-70)).join(' '));
    const res = await t.main(async ({ net }, [hrefs, want]) => {
      const re = new RegExp(want, 'i');
      const bySprite = new Map();
      const hits = [];
      for (const h of hrefs) {
        let text = '';
        try { const r = await net.fetch(h); text = await r.text(); } catch (e) { hits.push('ERR ' + h.slice(-60) + ' ' + e.message); continue; }
        for (const block of text.split('}')) {
          const i = block.indexOf('{');
          if (i < 0) continue;
          const sel = block.slice(0, i).trim(), body = block.slice(i + 1);
          const m = /url\(\s*["']?([^"')]+)/i.exec(body);
          const pos = /background-position\s*:\s*([^;]+)/i.exec(body);
          if (m) {
            const u = m[1].replace(/^.*\//, '');
            bySprite.set(u, (bySprite.get(u) || 0) + 1);
            if (re.test(sel) && hits.length < 90) hits.push(sel.slice(-110) + ' => ' + u.slice(0, 70) + (pos ? ' @' + pos[1] : ''));
          } else if (pos && re.test(sel) && hits.length < 90 && /docs-icon|toolbar|appbar/i.test(sel)) hits.push(sel.slice(-110) + ' => (pos only) @' + pos[1]);
        }
      }
      return { sprites: [...bySprite].sort((a, b) => b[1] - a[1]).slice(0, 30), hits };
    }, [hrefs, WANT.source]).catch((e) => ({ sprites: [], hits: ['ERR ' + e.message] }));
    log(run, host, 'sprites', JSON.stringify(res.sprites));
    for (const h of res.hits) log(run, host, 'rule', h);
  }
  await t.main(({ webContents }, id) => { const w = webContents.fromId(id); if (w && !w.isDestroyed()) w.close(); }, id).catch(() => {});
  await sleep(600);
};
try {
  await sleep(3000);
  let first = false;
  for (const run of RUNS) {
    await set('webStyles.dark', MODE[run].dark);
    await set('webStyles.recolor', MODE[run].recolor);
    await sleep(600);
    for (const u of URLS) { try { await visit(u, run, first); } catch (e) { log(run, 'FAILED', e.message.split('\n')[0]); } }
    first = false;
  }
} catch (e) {
  log('FAILED', e.stack || e.message);
} finally {
  await t.close().catch(() => {});
}
