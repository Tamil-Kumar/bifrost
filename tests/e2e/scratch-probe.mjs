// Scratch (not for main): a few real pages in dark mode and in Catppuccin for every site, and what's around some
// text and pictures on them: each one's chain of elements up, with its colors, background, color-scheme, filter
// and Bifrost's marks; and a picture of the page. PROBE and SHOT lines in the log.
import fs from 'node:fs';
import { launch, sleep } from './lib.mjs';

const PAGES = JSON.parse(process.env.PROBES || '[]');   // [[name, url, [texts…], [picture selectors…]]]
const RUNS = (process.env.RUNS || 'dark,every').split(',');
const log = (...a) => console.log('PROBE', ...a);
const t = await launch({ profile: 'probe', settings: { onboarding: { done: true }, appearance: { theme: 'mocha' } } });
const set = (p, v) => t.main((_, [p, v]) => global.__bifrost.settings.set(p, v), [p, v]);
const LOOK = (texts, pics) => `(() => {
  const chain = (e) => { const out = []; for (let x = e, k = 0; x && x.nodeType === 1 && k < 9; x = x.parentElement || (x.parentNode && x.parentNode.host) || null, k++) {
    const s = getComputedStyle(x); const a = [...x.attributes].filter((y) => y.name.startsWith('data-bifrost')).map((y) => y.name.slice(13) + '=' + y.value).join(',');
    out.push(x.localName + (x.id ? '#' + x.id : '') + (x.className && typeof x.className === 'string' ? '.' + x.className.trim().split(/\\s+/).slice(0, 2).join('.') : '') + ' c:' + s.color + ' bg:' + s.backgroundColor + (s.backgroundImage !== 'none' ? ' bi:' + s.backgroundImage.slice(0, 60) : '') + ' cs:' + s.colorScheme + (s.filter !== 'none' ? ' f:' + s.filter.slice(0, 40) : '') + (s.opacity !== '1' ? ' op:' + s.opacity : '') + (s.mixBlendMode !== 'normal' ? ' mb:' + s.mixBlendMode : '') + (a ? ' [' + a + ']' : '')); }
    return out; };
  const out = {};
  const all = []; const walk = (root) => { for (const e of root.querySelectorAll('*')) { all.push(e); if (e.shadowRoot) walk(e.shadowRoot); } }; walk(document);
  for (const want of ${JSON.stringify(texts)}) {
    const el = all.find((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.includes(want)));
    out[want] = el ? chain(el) : 'none';
  }
  for (const sel of ${JSON.stringify(pics)}) {
    out[sel] = [...document.querySelectorAll(sel)].slice(0, 4).map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left) + ',' + Math.round(r.top) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height), (e.currentSrc || e.src || e.getAttribute('href') || '').slice(0, 120), chain(e).slice(0, 4)]; });
  }
  out.marks = [...document.querySelectorAll('[data-bifrost-ink]')].reduce((m, e) => { const v = e.getAttribute('data-bifrost-ink'); m[v] = (m[v] || 0) + 1; return m; }, {});
  out.scheme = getComputedStyle(document.documentElement).colorScheme + ' / meta ' + ((document.querySelector('meta[name=color-scheme]') || {}).content || '');
  return JSON.stringify(out);
})()`;
try {
  await sleep(3000);
  for (const run of RUNS) {
    await set('webStyles.dark', run !== 'off');
    await set('webStyles.recolor', run === 'every');
    await sleep(500);
    for (const [name, url, texts, pics] of PAGES) {
      try {
        await t.main((_, url) => global.__bifrost.registry.list().find((c) => !c.isPrivate).send('open-url', { url }), url);
        let id = 0;
        for (let k = 0; k < 300 && !id; k++) {
          id = await t.main(({ webContents }, host) => { const w = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && !w.isDestroyed() && w.getURL().includes(host)); return w ? w.id : 0; }, new URL(url).hostname.replace(/^www\./, ''));
          if (!id) await sleep(100);
        }
        if (!id) { log(run, name, 'no page'); continue; }
        await sleep(10000);
        const r = await t.main(async ({ webContents }, [id, js]) => { const w = webContents.fromId(id); const out = await w.executeJavaScript(js); const img = await w.capturePage(); return [out, img.resize({ width: 1000 }).toJPEG(70).toString('base64')]; }, [id, LOOK(texts, pics)]);
        for (const [k, v] of Object.entries(JSON.parse(r[0]))) log(run, name, JSON.stringify(k), JSON.stringify(v).slice(0, 2500));
        console.log('SHOT ' + run + '_' + name + ' ' + r[1]);
        await t.main(({ webContents }, id) => { const w = webContents.fromId(id); if (w) w.close(); }, id);
        await sleep(500);
      } catch (e) { log(run, name, 'FAILED', (e.stack || e.message).slice(0, 300)); }
    }
  }
} finally {
  await t.close().catch(() => {});
}
void fs;
