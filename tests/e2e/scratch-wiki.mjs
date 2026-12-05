// Scratch (not for main): Wikipedia as it loads in dark mode, and with Catppuccin's styles (their import.json) and
// dark mode: what the window shows each 30-odd ms, and the page's classes, color-scheme, background and what it's
// told, at the same moments. node scratch-wiki.mjs <Catppuccin's import.json>
import fs from 'node:fs';
import { launch, sleep } from './lib.mjs';

const IMPORT = process.argv[2];
const URL_ = process.env.WIKI || 'https://en.wikipedia.org/wiki/Rainbow';
const log = (...a) => console.log('[wiki]', ...a);
const t = await launch({ profile: 'wiki', settings: { onboarding: { done: true }, appearance: { theme: 'mocha' } } });
const set = (p, v) => t.main((_, [p, v]) => global.__bifrost.settings.set(p, v), [p, v]);
const webviews = () => t.main(({ webContents }) => webContents.getAllWebContents().filter((w) => w.getType() === 'webview' && !w.isDestroyed()).map((w) => [w.id, w.getURL()]));
await t.main(({ BrowserWindow }) => {
  global.__bfWin = async () => {
    const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().startsWith('bifrost://ui'));
    const r = await w.webContents.executeJavaScript("(() => { const v = [...document.querySelectorAll('#views webview')].find((e) => e.getBoundingClientRect().width > 50 && getComputedStyle(e).visibility !== 'hidden'); if (!v) return null; const b = v.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) }; })()");
    return r ? w.webContents.capturePage(r) : null;
  };
});
const PROBE = `JSON.stringify([document.readyState, (document.documentElement.className.match(/skin-theme-clientpref-\\w+|client-(no)?js|vector-feature-night-mode-\\w+/g) || []).join(' '), getComputedStyle(document.documentElement).colorScheme, [...document.querySelectorAll('meta[name=color-scheme i]')].map((m) => m.content).join('|'), document.body ? getComputedStyle(document.body).backgroundColor : '-', getComputedStyle(document.documentElement).backgroundColor, matchMedia('(prefers-color-scheme: dark)').matches, document.adoptedStyleSheets.length, document.querySelectorAll('style').length])`;
// (each frame of the page, from the first, written down by a page script of its own)
await t.main(({ session }, file) => { const main = global.__require('./context').mainSession; for (const ses of [main, session.defaultSession].filter(Boolean)) { try { ses.registerPreloadScript({ type: 'frame', id: 'bf-diag', filePath: file }); } catch (e) { console.log('preload', e.message); } } }, new URL('./scratch-wiki-preload.js', import.meta.url).pathname);
const visit = async (run, n) => {
  const before = new Set((await webviews()).map(([id]) => id));
  const t0 = Date.now();
  await t.main((_, url) => global.__bifrost.registry.list().find((c) => !c.isPrivate).send('open-url', { url }), URL_ + '?n=' + n);
  let id = null;
  while (!id && Date.now() - t0 < 10000) { id = ((await webviews()).find(([i]) => !before.has(i)) || [])[0]; if (!id) await sleep(10); }
  const rows = [];
  let last = '';
  while (Date.now() - t0 < 4000) {
    const r = await t.main(async ({ webContents }, [id, code]) => {
      const w = webContents.fromId(id);
      if (!w || w.isDestroyed()) return null;
      let L = null;
      try { const img = await global.__bfWin(); if (img) { const s = img.resize({ width: 24, height: 14, quality: 'good' }).toBitmap(); let sum = 0; for (let i = 0; i < s.length; i += 4) sum += (0.2126 * s[i + 2] + 0.7152 * s[i + 1] + 0.0722 * s[i]) / 255; L = Math.round((sum / (s.length / 4)) * 100); } } catch { /* not yet */ }
      let p = null;
      if ((global.__bfN = (global.__bfN || 0) + 1) % 5 === 0) { try { p = await w.executeJavaScript(code); } catch { p = null; } }
      const wt = global.__require('./web-theme');
      const want = wt.perTab(w.getURL(), w);
      return { L, p, told: want.scheme + '/' + want.dark + (want.chosen ? '/chosen' : ''), on: String(wt.darkModeOn(w)) };
    }, [id, PROBE]);
    if (!r) break;
    const key = JSON.stringify([r.p, r.told, r.on]);
    rows.push(`${Date.now() - t0}ms L=${r.L}` + (key !== last ? ` ${r.p} told=${r.told} on=${r.on}` : ''));
    last = key;
  }
  log(run, n, '\n  ' + rows.filter((r) => /told=|L=([3-9]\d|1\d\d)/.test(r)).join('\n  '));
  await sleep(300);
  const frames = await t.main(({ webContents }, id) => webContents.fromId(id).executeJavaScript("document.documentElement.getAttribute('data-bf-frames')").catch((e) => 'ERR ' + e.message), id);
  log(run, n, 'frames:', String(frames).slice(0, 3800));
  const learned = await t.main(() => global.__require('./web-theme').learnedList().join(' '));
  log(run, n, 'learned:', learned);
  await t.main(({ webContents }, id) => { const w = webContents.fromId(id); if (w && !w.isDestroyed()) w.close(); }, id).catch(() => {});
  await sleep(600);
};
try {
  await sleep(3000);
  await set('webStyles.dark', true);
  await set('webStyles.recolor', false);
  await sleep(500);
  await visit('dark', 1);
  await visit('dark', 2);
  const r = await t.main(async (_, text) => global.__bifrost.webStyles.importStylus(text), fs.readFileSync(IMPORT, 'utf8'));
  log('Catppuccin’s styles:', r.added);
  await set('webStyles.recolor', true);
  await sleep(800);
  await visit('ctp', 3);
  await visit('ctp', 4);
} catch (e) {
  log('FAILED', e.stack || e.message);
} finally {
  await t.close().catch(() => {});
}
