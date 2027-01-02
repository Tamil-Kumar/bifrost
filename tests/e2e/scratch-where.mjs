// where clicks go once the window has been in full screen
import { launch, startSite, sleep, xinput } from './lib.mjs';
const site = await startSite();
const t = await launch({ profile: 'where', args: [site.url + '/a.html'] });
const x = xinput(); await sleep(1500);
const look = (what) => t.main(({ BrowserWindow, app, screen }, what) => { const w = BrowserWindow.getAllWindows().find((q) => q.webContents.getURL().startsWith('bifrost://ui')); const f = BrowserWindow.getFocusedWindow(); return [what, 'bounds', JSON.stringify(w.getBounds()), 'content', JSON.stringify(w.getContentBounds()), 'put', JSON.stringify(w.__put), 'focused', f && f.id, 'mine', w.id, 'visible', w.isVisible(), 'full', w.isFullScreen(), 'pointer', JSON.stringify(screen.getCursorScreenPoint())].join(' '); }, what);
await t.ui(() => { window.__d = []; addEventListener('mousedown', (e) => window.__d.push([e.clientX, e.clientY, e.target.tagName + '.' + e.target.className]), true); });
const tap = async (what) => { await x.click(700, 20); await sleep(300); console.log(await look(what), 'click', JSON.stringify(await t.ui(() => window.__d.splice(0)))); };
await tap('start'); await tap('again');
for (const how of ['program', 'menu']) {
  if (how === 'program') await t.main(({ BrowserWindow }) => BrowserWindow.getFocusedWindow().setFullScreen(true)); else await t.ui(() => window.__wbTest.command('fullscreen'));
  for (let i = 0; i < 12; i++) { await sleep(250); if (i % 3 === 0) console.log(i * 250 + 250, await look(how)); }
  await tap('in full screen');
  if (how === 'program') await t.main(({ BrowserWindow }) => BrowserWindow.getFocusedWindow().setFullScreen(false)); else await t.ui(() => window.__wbTest.command('fullscreen'));
  await sleep(3000); await tap('back'); await tap('back, again');
}
await t.close(); site.stop(); process.exit(0);
