// Scratch (not for main): what Catppuccin for every site reads and writes on YouTube's pages, stylesheet by stylesheet.
import { launch, sleep } from './lib.mjs';
const PAGES = { home: 'https://www.youtube.com/', watch: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', search: 'https://www.youtube.com/results?search_query=blender' };
const log = (...a) => console.log('YT', ...a);
const t = await launch({ profile: 'ytl', width: 1440, height: 900, args: ['about:blank'], settings: { onboarding: { done: true }, appearance: { theme: 'mocha' }, webStyles: { dark: true, recolor: true, matchTheme: true } } });
await sleep(4000);
async function one(page) {
  return t.main(async ({ app, BrowserWindow }, url) => {
    const B = global.__bifrost, wait = (ms) => new Promise((q) => setTimeout(q, ms));
    let wc = null; const got = new Promise((r) => { const f = (_e, c) => { if (c.getType() === 'webview') { app.off('web-contents-created', f); wc = c; r(); } }; app.on('web-contents-created', f); });
    B.registry.lastFocused().send('open-url', { url, background: false }); await got; await wait(5500);
    const js = `(() => { const n = performance.getEntriesByType('navigation')[0] || {}, f = performance.getEntriesByName('first-contentful-paint')[0]; return { ttfb: Math.round(n.responseStart), docEnd: Math.round(n.responseEnd), dcl: Math.round(n.domContentLoadedEventStart), load: Math.round(n.loadEventStart), fcp: f ? Math.round(f.startTime) : 0 }; })()`;
    const nav = await wc.executeJavaScript(js).catch((e) => ({ err: e.message }));
    let stats = null; try { stats = JSON.parse(await wc.executeJavaScriptInIsolatedWorld(999, [{ code: 'JSON.stringify(globalThis.__bifrostRecolor || null)' }])); } catch { /* none */ }
    const B2 = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().startsWith('bifrost://ui')); await B2.webContents.executeJavaScript(`window.__wbTest.command('closeTab')`).catch(() => {}); await wait(900);
    return { nav, stats };
  }, PAGES[page]);
}
try {
  for (const page of ['home', 'watch', 'search', 'home', 'watch', 'search', 'home', 'watch']) {
    const r = await one(page); const { log: l, ...rest } = r.stats || {};
    log(page, 'NAV', JSON.stringify(r.nav), JSON.stringify(rest));
    for (const e of l || []) log('  ' + page, JSON.stringify(e));
  }
} catch (e) { log('FAILED', (e.stack || e.message).slice(0, 600)); }
await t.close().catch(() => {}); process.exit(0);
