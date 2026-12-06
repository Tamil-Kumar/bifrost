// Scratch (not for main): Google Docs' caret in Bifrost, in Catppuccin for every site and in dark mode: a click in
// the document's text puts it there, and a picture of it and the text around it (SHOT lines), with its colors.
import { launch, sleep } from './lib.mjs';

const URL_ = 'https://docs.google.com/document/d/14YBYKgk-uSfjfwpKFlp_omgUq5hwMVazy_M965s_1KA/edit';
const LABEL = process.env.LABEL || 'new';
const MODE = { every: { dark: true, recolor: true }, dark: { dark: true, recolor: false } };
const log = (...a) => console.log('[caret]', LABEL, ...a);
const t = await launch({ profile: 'caret', settings: { onboarding: { done: true }, appearance: { theme: 'mocha' } } });
const set = (p, v) => t.main((_, [p, v]) => global.__bifrost.settings.set(p, v), [p, v]);
const webviews = () => t.main(({ webContents }) => webContents.getAllWebContents().filter((w) => w.getType() === 'webview' && !w.isDestroyed()).map((w) => [w.id, w.getURL()]));
const js = (id, code) => t.main(async ({ webContents }, [id, code]) => { try { return await webContents.fromId(id).executeJavaScript(code); } catch (e) { return 'ERR ' + e.message; } }, [id, code]);
// The window's own pixels over a part of the page (x, y in the page).
const shot = async (name, r) => {
  const b64 = await t.main(async ({ BrowserWindow }, r) => {
    const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().startsWith('bifrost://ui'));
    const v = await w.webContents.executeJavaScript("(() => { const v = [...document.querySelectorAll('#views webview')].find((e) => e.getBoundingClientRect().width > 50 && getComputedStyle(e).visibility !== 'hidden'); const b = v.getBoundingClientRect(); return { x: b.x, y: b.y }; })()");
    const img = await w.webContents.capturePage({ x: Math.round(v.x + r.x), y: Math.round(v.y + r.y), width: r.w, height: r.h });
    return img.toPNG().toString('base64');
  }, r);
  console.log('SHOTSTART ' + LABEL + ' ' + name + '.png');
  for (let i = 0; i < b64.length; i += 4000) console.log('SHOT ' + b64.slice(i, i + 4000));
  console.log('SHOTEND');
};
const CARET = `JSON.stringify([...document.querySelectorAll('.kix-cursor-caret')].map((c) => { const r = c.getBoundingClientRect(); const cs = getComputedStyle(c); const p = getComputedStyle(c.parentElement); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), border: cs.borderLeftColor, style: (c.getAttribute('style') || '').slice(0, 120), ink: c.getAttribute('data-bifrost-ink'), c: c.getAttribute('data-bifrost-c'), shown: p.display + '/' + p.visibility + '/' + p.opacity + '/' + cs.visibility }; }))`;
try {
  await sleep(3000);
  for (const run of ['every', 'dark']) {
    await set('webStyles.dark', MODE[run].dark);
    await set('webStyles.recolor', MODE[run].recolor);
    await sleep(600);
    const before = new Set((await webviews()).map(([id]) => id));
    const t0 = Date.now();
    await t.main((_, url) => global.__bifrost.registry.list().find((c) => !c.isPrivate).send('open-url', { url }), URL_);
    let id = null;
    while (!id && Date.now() - t0 < 10000) { id = ((await webviews()).find(([i]) => !before.has(i)) || [])[0]; if (!id) await sleep(30); }
    while (Date.now() - t0 < 30000 && (await t.main(({ webContents }, id) => webContents.fromId(id).isLoading(), id))) await sleep(250);
    await sleep(6000);
    // a click in the document's text: the caret there
    const at = await js(id, "JSON.stringify((() => { const p = document.querySelector('.kix-page-paginated, .kix-page, .kix-canvas-tile-content, .kix-appview-editor'); const r = p ? p.getBoundingClientRect() : { x: 300, y: 200, width: 600 }; return { x: Math.round(r.x + Math.min(r.width, 700) * 0.35), y: Math.round(Math.max(r.y, 120) + 210) }; })())");
    let pt = { x: 450, y: 330 };
    try { pt = JSON.parse(at); } catch { /* the middle */ }
    log(run, 'click at', JSON.stringify(pt));
    await t.main(async ({ webContents }, [id, pt]) => {
      const w = webContents.fromId(id);
      w.focus();
      w.sendInputEvent({ type: 'mouseDown', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
      await new Promise((r) => setTimeout(r, 60));
      w.sendInputEvent({ type: 'mouseUp', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
    }, [id, pt]);
    await sleep(1200);
    const carets = await js(id, CARET);
    log(run, 'carets', String(carets).slice(0, 1500));
    let list = [];
    try { list = JSON.parse(carets); } catch { /* none */ }
    const c = list.find((x) => x.h > 5 && x.x > 0 && x.y > 0) || null;
    const r = c ? { x: Math.max(0, c.x - 110), y: Math.max(0, c.y - 30), w: 240, h: Math.round(c.h) + 60 } : { x: pt.x - 110, y: pt.y - 40, w: 240, h: 90 };
    // (it blinks: three pictures, a quarter of a second apart)
    for (let k = 0; k < 3; k++) { await shot(`${run} caret ${k}`, r); await sleep(260); }
    await t.main(({ webContents }, id) => { const w = webContents.fromId(id); if (w && !w.isDestroyed()) w.close(); }, id).catch(() => {});
    await sleep(600);
  }
} catch (e) {
  log('FAILED', e.stack || e.message);
} finally {
  await t.close().catch(() => {});
}
