// Scratch (not for main): a few real pages with Bifrost's styles off, in dark mode and in Catppuccin for every site,
// and what's around some text and pictures on them: each one's chain of elements up, with its colors, background,
// color-scheme, filter and Bifrost's marks; where the page says its own color-scheme (where it differs from its
// parent's), the page's console's complaints, and a picture of the page, at its top and further down.
// PROBE lines and SHOTSTART/SHOT/SHOTEND in the log.
import { launch, sleep } from './lib.mjs';

const PAGES = JSON.parse(process.env.PROBES || '[]');   // [[name, url, [texts…], [picture selectors…], scrollY?]]
const RUNS = (process.env.RUNS || 'off,dark,every').split(',');
const log = (...a) => console.log('PROBE', ...a);
const t = await launch({ profile: 'probe', args: (process.env.ARGS || '').split(' ').filter(Boolean), settings: { onboarding: { done: true }, appearance: { theme: 'mocha' } } });
const set = (p, v) => t.main((_, [p, v]) => global.__bifrost.settings.set(p, v), [p, v]);
const LOOK = (texts, pics, extra) => `(() => {
  const X = ${JSON.stringify(extra || {})};
  const name = (x) => x.localName + (x.id ? '#' + x.id : '') + (x.className && typeof x.className === 'string' ? '.' + x.className.trim().split(/\\s+/).slice(0, 2).join('.') : '');
  const up = (x) => x.parentElement || (x.parentNode && x.parentNode.host) || null;
  const chain = (e) => { const out = []; for (let x = e, k = 0; x && x.nodeType === 1 && k < 9; x = up(x), k++) {
    const s = getComputedStyle(x); const a = [...x.attributes].filter((y) => y.name.startsWith('data-bifrost')).map((y) => y.name.slice(13) + '=' + y.value).join(',');
    out.push(name(x) + ' c:' + s.color + ' bg:' + s.backgroundColor + (s.backgroundImage !== 'none' ? ' bgi:' + s.backgroundImage.slice(0, 80) : '') + ' cs:' + s.colorScheme + (s.filter !== 'none' ? ' f:' + s.filter : '') + (s.opacity !== '1' ? ' o:' + s.opacity : '') + (a ? ' [' + a + ']' : ''));
  }
    return out; };
  const out = {};
  const all = []; const walk = (root) => { for (const e of root.querySelectorAll('*')) { all.push(e); if (e.shadowRoot) walk(e.shadowRoot); } }; walk(document);
  for (const want of ${JSON.stringify(texts)}) {
    const el = all.find((e) => e.localName !== 'script' && e.localName !== 'style' && [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.includes(want)));
    out[want] = el ? [el.getBoundingClientRect().top | 0, chain(el)] : 'none';
  }
  for (const sel of ${JSON.stringify(pics)}) {
    out[sel] = [...document.querySelectorAll(sel)].slice(0, 5).map((e) => {
      const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
      const img = e.localName === 'img' ? ' src:' + (e.currentSrc || e.src || '').slice(0, 110) + ' ok:' + (e.complete && e.naturalWidth > 0) + ' nat:' + e.naturalWidth + 'x' + e.naturalHeight : '';
      const svg = e.localName === 'svg' ? ' fills:' + [...e.querySelectorAll('path,text,rect,circle,use')].slice(0, 6).map((p) => getComputedStyle(p).fill).join('|') : '';
      return [Math.round(r.left) + ',' + Math.round(r.top) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + img + svg + (s.content !== 'normal' ? ' content:' + s.content.slice(0, 90) : ''), chain(e)];
    });
  }
  // (where the page says a color-scheme of its own: an element's differs from its parent's)
  const said = []; let n = 0;
  for (const e of all) { const p = up(e); if (!p) continue; const a = getComputedStyle(e).colorScheme, b = getComputedStyle(p).colorScheme; if (a !== b) { n++; if (said.length < 14) said.push(name(e) + ' ' + b + ' -> ' + a); } }
  out.schemes = [n, said];
  // (what's under some points, top first)
  for (const [fx, fy] of X.points || []) out['at ' + fx + ',' + fy] = document.elementsFromPoint(fx <= 1 ? fx * innerWidth : fx, fy <= 1 ? fy * innerHeight : fy).slice(0, 8).map((e) => { const s = getComputedStyle(e); return name(e) + ' bg:' + s.backgroundColor + (s.backgroundImage !== 'none' ? ' bgi:' + s.backgroundImage.slice(0, 120) : '') + ' c:' + s.color + (e.localName === 'img' ? ' src:' + (e.currentSrc || '').slice(0, 100) : '') + (s.mixBlendMode !== 'normal' ? ' blend:' + s.mixBlendMode : '') + (s.filter !== 'none' ? ' f:' + s.filter : '') + ' ' + [...e.attributes].filter((y) => y.name.startsWith('data-bifrost')).map((y) => y.name.slice(13) + '=' + y.value).join(','); });
  // (blend modes other than normal)
  if (X.blend) { const b = all.filter((e) => getComputedStyle(e).mixBlendMode !== 'normal'); out.blend = [b.length, b.slice(0, 10).map((e) => { const r = e.getBoundingClientRect(); const p = up(e); return name(e) + ' ' + getComputedStyle(e).mixBlendMode + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' parent bg:' + (p ? getComputedStyle(p).backgroundColor : '') + (e.localName === 'img' ? ' src:' + (e.currentSrc || '').slice(0, 80) : ''); })]; }
  // (::before and ::after with a gradient, in what X.pseudo picks, and the rules that give them theirs)
  if (X.pseudo) {
    const found = [];
    for (const e of document.querySelectorAll(X.pseudo)) for (const ps of ['::before', '::after']) { const s = getComputedStyle(e, ps); if (/gradient/.test(s.backgroundImage) && s.content !== 'none') found.push([e, ps, s]); }
    out.pseudo = found.slice(0, 4).map(([e, ps, s]) => {
      const rules = [];
      const visit = (list, who) => { for (const r of list) { if (r.cssRules && !r.selectorText) { try { visit(r.cssRules, who); } catch {} continue; } if (!r.selectorText || !/:after|:before/.test(r.selectorText) || !/background/.test(r.cssText)) continue; try { if (e.matches(r.selectorText.replace(/::?(after|before)/g, ''))) rules.push(who + ' ' + r.cssText.slice(0, 400)); } catch {} } };
      for (const sh of document.styleSheets) { try { visit(sh.cssRules, 'PAGE'); } catch { rules.push('PAGE (unreadable) ' + (sh.href || '').slice(0, 80)); } }
      for (const sh of document.adoptedStyleSheets) { try { visit(sh.cssRules, 'OURS'); } catch {} }
      const r = e.getBoundingClientRect();
      return [name(e) + ps + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' bgi:' + s.backgroundImage.slice(0, 200) + ' bg:' + s.backgroundColor, rules.slice(0, 8)];
    });
  }
  // (every SVG: where, its mark, its paints, how it starts)
  if (X.svgs) out.svgs = [...document.querySelectorAll('svg')].filter((v) => !v.ownerSVGElement).slice(0, 30).map((v) => { const r = v.getBoundingClientRect(); return Math.round(r.left) + ',' + Math.round(r.top) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' ink=' + v.getAttribute('data-bifrost-ink') + ' cs=' + getComputedStyle(v).colorScheme + ' paints=' + [...v.querySelectorAll('path,rect,circle,polygon,text,use,g')].slice(0, 5).map((p) => { const s = getComputedStyle(p); return p.localName + ':' + s.fill + '/' + s.stroke; }).join('|') + ' html=' + v.outerHTML.slice(0, 160); });
  if (X.html) out.html = [...document.querySelectorAll(X.html)].slice(0, 3).map((e) => { const r = e.getBoundingClientRect(); return Math.round(r.width) + 'x' + Math.round(r.height) + ' ' + e.outerHTML.slice(0, 700) + (e.localName === 'img' ? ' complete=' + e.complete + ' nat=' + e.naturalWidth + 'x' + e.naturalHeight + ' cur=' + (e.currentSrc || '').slice(0, 200) : ''); });
  out.webgl = (() => { try { return !!document.createElement('canvas').getContext('webgl'); } catch { return false; } })();
  out.marks = [...document.querySelectorAll('[data-bifrost-ink]')].reduce((m, e) => { const v = e.getAttribute('data-bifrost-ink'); m[v] = (m[v] || 0) + 1; return m; }, {});
  out.scheme = getComputedStyle(document.documentElement).colorScheme + ' / meta ' + ((document.querySelector('meta[name=color-scheme]') || {}).content || '') + ' / dark? ' + matchMedia('(prefers-color-scheme: dark)').matches;
  return JSON.stringify(out);
})()`;
const shot = async (id, label) => {
  const jpg = await t.main(async ({ webContents }, id) => { const w = webContents.fromId(id); const img = await w.capturePage(); return img.resize({ width: 900 }).toJPEG(60).toString('base64'); }, id);
  console.log('SHOTSTART ' + label);
  for (let i = 0; i < jpg.length; i += 4000) console.log('SHOT ' + jpg.slice(i, i + 4000));
  console.log('SHOTEND');
};
try {
  await sleep(3000);
  for (const run of RUNS) {
    await set('webStyles.dark', run !== 'off');
    await set('webStyles.recolor', run === 'every');
    await sleep(500);
    for (const [name, url, texts, pics, scrollY, extra] of PAGES) {
      try {
        await t.main((_, url) => global.__bifrost.registry.list().find((c) => !c.isPrivate).send('open-url', { url }), url);
        let id = 0;
        const host = new URL(url).hostname;
        for (let k = 0; k < 300 && !id; k++) {
          id = await t.main(({ webContents }, host) => { const w = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && !w.isDestroyed() && w.getURL().includes(host)); return w ? w.id : 0; }, host);
          if (!id) await sleep(100);
        }
        if (!id) { log(run, name, 'no page'); continue; }
        await t.main(({ webContents }, id) => {
          const w = webContents.fromId(id);
          global.__probeSaid = [];
          w.on('console-message', (e, level, message) => { const m = typeof e === 'object' && e.message ? e.message : message; if (/Content.Security|Refused|violat/i.test(String(m))) global.__probeSaid.push(String(m).slice(0, 300)); });
        }, id);
        await sleep(11000);
        // (how busy the page stays once it's loaded: Chromium's own counts over six quiet seconds)
        if (extra && extra.busy) {
          const m = await t.main(async ({ webContents }, id) => {
            const w = webContents.fromId(id);
            const d = w.debugger;
            let mine = false;
            try { if (!d.isAttached()) { d.attach('1.3'); mine = true; } } catch { return 'no debugger'; }
            const get = async () => { const r = await d.sendCommand('Performance.getMetrics'); return Object.fromEntries(r.metrics.map((x) => [x.name, x.value])); };
            try {
              await d.sendCommand('Performance.enable');
              const a = await get();
              await new Promise((r) => setTimeout(r, 6000));
              const b = await get();
              const k = ['TaskDuration', 'ScriptDuration', 'RecalcStyleDuration', 'LayoutDuration', 'RecalcStyleCount', 'LayoutCount', 'Nodes'];
              return k.map((x) => x + '=' + (x === 'Nodes' ? b[x] : (x.endsWith('Duration') ? Math.round((b[x] - a[x]) * 1000) + 'ms' : b[x] - a[x]))).join(' ');
            } catch (e) { return 'error ' + e.message; } finally { if (mine) { try { d.detach(); } catch {} } }
          }, id);
          log(run, name, 'busy', JSON.stringify(m));
        }
        const r = await t.main(async ({ webContents }, [id, js]) => webContents.fromId(id).executeJavaScript(js), [id, LOOK(texts, pics, extra)]);
        for (const [k, v] of Object.entries(JSON.parse(r))) log(run, name, JSON.stringify(k), JSON.stringify(v).slice(0, 3000));
        // (pictures X.fetch picks: as the main process reads them for Bifrost — their type, size, whether they decode)
        if (extra && extra.fetch) {
          const urls = await t.main(async ({ webContents }, [id, sel]) => webContents.fromId(id).executeJavaScript(`[...document.querySelectorAll(${JSON.stringify(sel)})].map((e) => e.currentSrc || e.src).filter(Boolean).slice(0, 4)`), [id, extra.fetch]);
          for (const u of urls) {
            const r = await t.main(async ({ net, nativeImage, webContents }, [id, u]) => {
              const w = webContents.fromId(id);
              return new Promise((resolve) => {
                const req = net.request({ url: u, session: w.session, redirect: 'manual', useSessionCookies: false, credentials: 'omit' });
                req.on('redirect', (st, m, to) => { req.abort(); resolve('redirect ' + to); });
                req.on('response', (res) => { const chunks = []; res.on('data', (c) => chunks.push(c)); res.on('end', () => { const b = Buffer.concat(chunks); const img = nativeImage.createFromBuffer(b); let dark = null; try { const core = global.__require ? global.__require('../preload/recolor.js') : null; if (core && !img.isEmpty()) { const { width, height } = img.getSize(); dark = core.rasterDark(img.toBitmap(), width, height); } } catch (e) { dark = 'ERR ' + e.message; } resolve(res.statusCode + ' ' + String(res.headers['content-type']) + ' ' + b.length + ' bytes, decoded ' + !img.isEmpty() + (img.isEmpty() ? '' : ' ' + JSON.stringify(img.getSize())) + ' rasterDark ' + dark + ' head ' + b.slice(0, 12).toString('hex')); }); });
                req.on('error', (e) => resolve('error ' + e.message));
                req.end();
              });
            }, [id, u]);
            log(run, name, 'fetch', JSON.stringify(u.slice(0, 160)), JSON.stringify(r));
          }
        }
        const said = await t.main(() => global.__probeSaid.slice(0, 8));
        if (said.length) log(run, name, 'console', JSON.stringify(said));
        await shot(id, run + '_' + name);
        if (scrollY) {
          await t.main(async ({ webContents }, [id, y]) => webContents.fromId(id).executeJavaScript(`scrollTo(0, ${y})`), [id, scrollY]);
          await sleep(3500);
          await shot(id, run + '_' + name + '_down');
        }
        await t.main(({ webContents }, id) => { const w = webContents.fromId(id); if (w) w.close(); }, id);
        await sleep(500);
      } catch (e) { log(run, name, 'FAILED', (e.stack || e.message).slice(0, 300)); }
    }
  }
} finally {
  await t.close().catch(() => {});
}
