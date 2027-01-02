// what becomes of the everyday suite's clicks
import { launch, startSite, sleep, xinput } from './lib.mjs';
const html = (body, title) => (req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(`<!doctype html><meta charset="utf-8"><title>${title}</title><body style="font:16px sans-serif;margin:30px">${body}<script>window.__d=[];for(const k of ['mousedown','mouseup','click'])addEventListener(k,e=>window.__d.push([k,e.clientX,e.clientY,e.target.id,e.isTrusted]),true)</script>`); };
const site = await startSite(undefined, { routes: {
  '/fs.html': html('<button id=b style="font-size:30px;padding:30px" onclick="document.documentElement.requestFullscreen()">Full screen</button>', 'Fullscreen'),
  '/popup.html': html('<button id=b style="font-size:30px;padding:30px" onclick="window.open(\'/b.html?clicked\')">Open</button>', 'Popups'),
  '/unload.html': html('<input id=i value="unsaved"><script>window.onbeforeunload = (e) => { e.preventDefault(); e.returnValue = ""; };</script>', 'Unsaved'),
} });
const t = await launch({ profile: 'every', args: [site.url + '/a.html'] });
const x = xinput(); await sleep(1500);
const open = async (url) => { await t.main((_, url) => global.__bifrost.registry.lastFocused().send('open-url', { url, background: false }), url); for (let i = 0; i < 40; i++) { await sleep(150); if (await t.guest(url.replace(/^.*?:\d+/, ''), 'document.readyState === "complete"').catch(() => false)) break; } await sleep(500); };
const view = () => t.ui(() => { const w = [...document.querySelectorAll('#views webview')].find((e) => e.getBoundingClientRect().width > 50 && getComputedStyle(e).visibility !== 'hidden'); const r = w.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
const look = (what) => t.main(({ BrowserWindow, screen }, what) => { const all = BrowserWindow.getAllWindows(); const w = all.find((q) => q.webContents.getURL().startsWith('bifrost://ui')); const f = BrowserWindow.getFocusedWindow(); return [what, JSON.stringify(w.getBounds()), 'focused', f && f.id, 'of', all.map((q) => q.id + ' ' + q.webContents.getURL().slice(0, 40) + (q.isVisible() ? '' : ' hidden')).join(', '), 'full', w.isFullScreen(), 'pointer', JSON.stringify(screen.getCursorScreenPoint())].join(' '); }, what);
await t.ui(() => { window.__d = []; for (const k of ['mousedown', 'mouseup', 'click']) addEventListener(k, (e) => window.__d.push([k, e.clientX, e.clientY, e.target.tagName + '.' + e.target.className]), true); });
const clickIn = async (match, sel) => { const r = await t.guest(match, `(() => { const r = document.querySelector('${sel}').getBoundingClientRect(); return { x: r.x + Math.min(r.width / 2, 40), y: r.y + r.height / 2 }; })()`); const v = await view(); console.log('   click at', Math.round(v.x + r.x), Math.round(v.y + r.y)); await x.click(v.x + r.x, v.y + r.y); };
const heard = async (m) => console.log('   page heard', JSON.stringify(await t.guest(m, 'window.__d.splice(0)').catch((e) => e.message.slice(0, 80))), 'window heard', JSON.stringify(await t.ui(() => window.__d.splice(0))), await look(''));
await open(site.url + '/fs.html'); await sleep(900); await clickIn('/fs.html', '#b');
for (let i = 0; i < 12; i++) { await sleep(300); const f = await t.main(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.isFullScreen())); if (f[0]) { console.log('full screen after', i * 300 + 300); break; } }
await sleep(1500); await heard('/fs.html'); await x.key('Escape'); await sleep(3000); console.log(await look('after Esc'));
for (let k = 0; k < 3; k++) { await open(site.url + '/popup.html?' + k); await sleep(1200); await clickIn('/popup.html?' + k, '#b'); await sleep(1200); await heard('/popup.html?' + k); console.log('   tabs', await t.ui(() => window.__wbTest.state.tabs.map((q) => q.url.slice(-18)).join(' '))); }
await open(site.url + '/unload.html'); await sleep(1200); await clickIn('/unload.html', '#i'); await x.key('a'); await sleep(300); await heard('/unload.html');
await t.ui(() => window.__wbTest.command('closeTab')); await sleep(1200);
const b = await t.ui(() => { const b = [...document.querySelectorAll('.dialog button')].find((e) => /leave/i.test(e.textContent)); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }); console.log('leave', JSON.stringify(b));
if (b) { await x.click(b.x, b.y); await sleep(1500); await heard('/unload.html'); console.log('   dialog', await t.ui(() => !!document.querySelector('.dialog'))); }
await t.close(); site.stop(); process.exit(0);
