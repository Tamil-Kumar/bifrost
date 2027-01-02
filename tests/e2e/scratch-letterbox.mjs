// a page's full screen with pictures taken meanwhile: is the window's page its whole size afterwards?
import { launch, startSite, sleep, xinput } from './lib.mjs';
const say = (...a) => console.log('[letterbox]', ...a);
const site = await startSite(undefined, { routes: { '/full': (q, r) => { r.setHeader('content-type', 'text/html'); r.end('<title>Full</title><body style="margin:0;background:#264;color:#fff;font:16px sans-serif"><div id=p style="width:700px;height:400px;background:#a42">player</div>'); } } });
const x = xinput();
for (const how of ['nothing', 'page whole', 'page part', 'page while leaving', 'window 1x1', 'window whole', 'tab preview']) {
  const t = await launch({ profile: 'letterbox', args: [site.url + '/full'], settings: { onboarding: { done: true } } }); await sleep(2500);
  const guest = (code) => t.guest('/full', code);
  const state = () => t.main(async ({ BrowserWindow, webContents }) => { const w = BrowserWindow.getAllWindows()[0], g = webContents.getAllWebContents().find((q) => q.getType() === 'webview'); return { window: w.getContentSize(), ui: await w.webContents.executeJavaScript('[innerWidth, innerHeight, !!document.fullscreenElement]'), page: await g.executeJavaScript('[innerWidth, innerHeight, !!document.fullscreenElement]'), captured: [w.webContents.isBeingCaptured(), g.isBeingCaptured()] }; });
  await guest('document.getElementById("p").requestFullscreen().then(() => 1)'); await sleep(3500);
  const shot = (who, rect) => t.main(async ({ BrowserWindow, webContents }, [who, rect]) => { const c = who === 'window' ? BrowserWindow.getAllWindows()[0].webContents : webContents.getAllWebContents().find((q) => q.getType() === 'webview'); const i = await Promise.race([rect ? c.capturePage(rect) : c.capturePage(), new Promise((r) => setTimeout(() => r(null), 3000))]); return i ? i.getSize() : 'no answer'; }, [who, rect]);
  let got = '';
  if (how === 'page whole') got = await shot('page'); else if (how === 'page part') got = await shot('page', { x: 10, y: 10, width: 50, height: 50 }); else if (how === 'window 1x1') got = await shot('window', { x: 10, y: 10, width: 1, height: 1 }); else if (how === 'window whole') got = await shot('window');
  const inFs = await state(); await sleep(500);
  await x.key('Escape');
  if (how === 'page while leaving') { for (let i = 0; i < 12; i++) { shot('page', { x: 10, y: 10, width: 50, height: 50 }).catch(() => {}); await sleep(90); } }
  await sleep(3000); const after = await state();
  say(how.padEnd(20), JSON.stringify(got), '\n   in full screen', JSON.stringify(inFs), '\n   after         ', JSON.stringify(after), Math.abs(after.window[0] - after.ui[0]) > 2 ? '<<<<<< not its whole size' : '', after.ui[2] || after.page[2] ? '<<<<<< still thinks it’s in full screen' : '');
  await t.close();
}
x.close(); site.stop(); process.exit(0);
