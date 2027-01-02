// after a page's full screen: do clicks still get where they're pointed
import { launch, startSite, sleep, xinput } from './lib.mjs';
import { spawnSync } from 'node:child_process';
const page = (q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<!doctype html><title>Full</title><body style="margin:0;background:#264"><button id=b style="width:400px;height:200px;font-size:30px">go</button><p>words<script>window.d=[];for(const k of ["mousedown","mouseup","click","mousemove"])addEventListener(k,e=>{if(k!=="mousemove"||d.length<3)d.push([k,e.clientX,e.clientY])},true);b.onclick=()=>{document.fullscreenElement?0:document.documentElement.requestFullscreen()}</script>'); };
const site = await startSite(undefined, { routes: { '/full.html': page } });
const x = xinput(), say = (...a) => console.log('[after]', ...a);
const look = (t) => t.main(({ BrowserWindow, screen }) => { const w = BrowserWindow.getAllWindows().find((q) => q.webContents.getURL().startsWith('bifrost://ui')); const f = BrowserWindow.getFocusedWindow(); return JSON.stringify([w.getBounds(), w.__put, 'focused ' + (f && f.id), w.isFullScreen(), w.isVisible(), screen.getCursorScreenPoint()]); });
for (const how of ['Escape', 'page', 'none']) {
  const t = await launch({ profile: 'afterfs', args: [site.url + '/a.html'] }); await sleep(2500);
  await t.ui(() => { window.__d = []; for (const k of ['mousedown', 'click']) addEventListener(k, (e) => window.__d.push([k, e.clientX, e.clientY, e.target.tagName + '.' + e.target.className]), true); });
  await t.main((_, url) => global.__bifrost.registry.lastFocused().send('open-url', { url, background: false }), site.url + '/full.html?tab'); await sleep(3500);
  const view = () => t.ui(() => { const w = [...document.querySelectorAll('#views webview')].find((e) => e.getBoundingClientRect().width > 50 && getComputedStyle(e).visibility !== 'hidden'); const r = w.getBoundingClientRect(); return [r.x, r.y]; });
  const tap = async (what) => {
    await t.guest('/full.html?tab', 'd.length = 0; 1'); await t.ui(() => { window.__d.length = 0; });
    const v = await view(); await x.click(v[0] + 300, v[1] + 300); await sleep(500); const inPage = await t.guest('/full.html?tab', 'JSON.stringify(d)');
    await x.click(700, 20); await sleep(500); const inWin = await t.ui(() => JSON.stringify(window.__d)); await x.key('Escape'); await sleep(300);
    say(how, what, 'page', inPage, 'window', inWin, await look(t));
  };
  await tap('before');
  if (how !== 'none') {
    const v = await view(); await x.click(v[0] + 100, v[1] + 100); await sleep(3000); say(how, 'in', await look(t), await t.guest('/full.html?tab', '!!document.fullscreenElement'));
    if (how === 'Escape') await x.key('Escape'); else await t.guest('/full.html?tab', 'document.exitFullscreen().then(() => 1)'); await sleep(3000);
  }
  await tap('after'); await tap('after, again'); spawnSync('screencapture', ['-x', `${process.env.OUT}/after-${how}.png`]);
  await t.close().catch(() => {}); await sleep(800);
}
x.close(); site.stop(); process.exit(0);
