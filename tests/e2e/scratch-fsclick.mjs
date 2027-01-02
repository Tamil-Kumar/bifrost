// after a page's full screen: where clicks go, with nothing attached to the pages
import { startSite, sleep, xinput, ELECTRON, APP, OUT, PROFILES, freePort } from './lib.mjs';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
const say = (...a) => console.log('[fsclick]', ...a), MACOS = process.platform === 'darwin';
const site = await startSite(undefined, { routes: { '/full': (q, r) => { r.setHeader('content-type', 'text/html'); r.end('<title>Full</title><body style="margin:0;background:#264;color:#fff;font:16px sans-serif"><div id=p style="width:700px;height:400px;background:#000"><video id=v src="/media/clip.webm" muted loop width=320></video><p>press for full screen</div><p>words<script>window.d=[];window.log=[];for(const k of ["mousedown","click"])addEventListener(k,e=>d.push(k+" "+e.clientX+","+e.clientY),true);document.addEventListener("fullscreenchange",()=>log.push(Math.round(performance.now())+" "+!!document.fullscreenElement));p.onclick=()=>{if(document.fullscreenElement){log.push("asked");document.exitFullscreen().then(()=>log.push("done"),e=>log.push("no "+e))}else p.requestFullscreen()}</script>'); } } });
const x = xinput();
async function start(name) {
  const dir = PROFILES + '/' + name; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(dir + '/settings.json', JSON.stringify({ onboarding: { done: true } }));
  const port = await freePort(); let gone = null;
  const log = fs.openSync(`${OUT}/fsclick-${name}.log`, 'w');
  const p = spawn(ELECTRON, [`--inspect=127.0.0.1:${port}`, APP, '--profile=' + dir, '--use-mock-keychain'], { env: { ...process.env, BIFROST_TEST: '1' }, stdio: ['ignore', log, log] });
  p.on('exit', (c, s) => { gone = [c, s]; });
  let ws; for (let i = 0; i < 60 && !ws; i++) { await sleep(300); try { ws = (await (await fetch(`http://127.0.0.1:${port}/json`)).json())[0].webSocketDebuggerUrl; } catch { /* soon */ } }
  const s = new WebSocket(ws); await new Promise((r) => { s.onopen = r; });
  let id = 0; const wait = new Map(); s.onmessage = (m) => { const d = JSON.parse(m.data); if (wait.has(d.id)) { wait.get(d.id)(d.result); wait.delete(d.id); } };
  const ev = async (expression) => { if (gone) return 'GONE ' + gone; const r = await Promise.race([new Promise((res) => { wait.set(++id, res); s.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: `(async () => { const { webContents, BrowserWindow, app } = global.__require('electron'); ${expression} })()`, awaitPromise: true, returnByValue: true } })); }), sleep(6000).then(() => null)]); return !r ? (gone ? 'GONE ' + gone : 'no answer') : r.exceptionDetails ? 'ERR ' + (r.exceptionDetails.exception || {}).description : r.result.value; };
  for (let i = 0; i < 60; i++) { if (await ev('return !!(global.__bifrost && global.__bifrost.registry && global.__bifrost.registry.list().length && global.__bifrost.registry.list()[0].uiReady)') === true) break; await sleep(300); }
  await ev('app.focus({ steal: true }); BrowserWindow.getAllWindows()[0].focus();'); await sleep(1800);
  return { ev, close: async () => { if (!gone) { ev('app.exit(0)'); await sleep(1500); p.kill('SIGKILL'); } await sleep(500); } };
}
const tap = async (px, py) => { await x.cmd('move', Math.round(px), Math.round(py)); await sleep(80); await x.cmd('down', 1); await sleep(40); await x.cmd('up', 1); };
const FIX = { none: '', resize: 'const w = BrowserWindow.getAllWindows()[0], b = w.getBounds(); w.setBounds({ ...b, height: b.height - 1 }); await new Promise((r) => setTimeout(r, 300)); w.setBounds(b);', invalidate: 'for (const w of webContents.getAllWebContents()) w.invalidate();' };
for (const [how, moved, fix] of [['esc', false, 'none'], ['page', false, 'none'], ['tab', false, 'none'], ['green', false, 'none'], ['esc', true, 'none'], ['again', false, 'none']]) {
  const b = await start('fsclick'), tag = how + (moved ? ', moved before' : '') + (fix === 'none' ? '' : ', then ' + fix);
  if (moved) { await b.ev('BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 31, width: 1440, height: 900 })'); await sleep(600); }
  await b.ev(`global.__bifrost.registry.lastFocused().send('open-url', { url: '${site.url}/full', background: false })`); await sleep(3000);
  const UI = (code) => b.ev(`return await BrowserWindow.getAllWindows()[0].webContents.executeJavaScript(${JSON.stringify(code)})`), PAGE = (code) => b.ev(`const g = webContents.getAllWebContents().find((q) => q.getType() === 'webview' && q.getURL().includes('/full')); return g ? await g.executeJavaScript(${JSON.stringify(code)}) : 'no page'`);
  await UI('window.__d = []; for (const k of ["mousedown", "click"]) addEventListener(k, (e) => window.__d.push(k + " " + e.clientX + "," + e.clientY + " " + e.target.tagName + "." + String(e.target.className).slice(0, 20)), true); 1');
  const at = async () => { const w = JSON.parse(await b.ev('return JSON.stringify(BrowserWindow.getAllWindows()[0].getBounds())')); const v = JSON.parse(await UI('(() => { const w = [...document.querySelectorAll("#views webview")].find((e) => e.getBoundingClientRect().width > 50 && getComputedStyle(e).visibility !== "hidden"); const r = w.getBoundingClientRect(); return JSON.stringify([r.x, r.y, r.width, r.height]); })()')); return { w, v }; };
  const check = async (what) => {
    const { w, v } = await at(); await PAGE('d.length = 0; 1'); await UI('window.__d.length = 0; 1');
    await tap(w.x + v[0] + 800, w.y + v[1] + 500); await sleep(600); const inPage = await PAGE('d.join(" | ")'), inPageUi = await UI('window.__d.splice(0).join(" | ")');
    await tap(w.x + 760, w.y + 22); await sleep(600); const inWin = await UI('window.__d.splice(0).join(" | ")'); await x.key('Escape'); await sleep(400);
    say(tag.padEnd(28), what, 'window', JSON.stringify(w), 'view', JSON.stringify(v), '\n      a click at 800,500 of the page:', inPage || 'nothing', '/', inPageUi || '-', '; on the toolbar:', inWin || 'nothing', '\n      page', await PAGE('JSON.stringify([!!document.fullscreenElement, innerWidth, innerHeight, log.join(" ")])'), 'ui', await UI('JSON.stringify([!!document.fullscreenElement, document.documentElement.className.match(/html-fs|fullscreen/g), innerWidth, innerHeight])'));
  };
  await check('before');
  { const { w, v } = await at(); await tap(w.x + v[0] + 300, w.y + v[1] + 300); } await sleep(3000); say(tag, 'in full screen', await PAGE('JSON.stringify([!!document.fullscreenElement, innerWidth, innerHeight])'));
  const M = { c: 'Control_L', m: 'Mac_Control' }, press = async (mods, k) => { for (const q of mods) { await x.cmd('keydown', M[q]); await sleep(15); } await x.cmd('key', k); for (const q of [...mods].reverse()) await x.cmd('keyup', M[q]); };
  if (how === 'esc') await x.key('Escape'); else if (how === 'page') await tap(500, 500); else if (how === 'tab') { await press(['c'], '1'); await sleep(3500); await press(['c'], '2'); } else if (how === 'green') await press(['m', 'c'], 'f');
  else { await x.key('Escape'); await sleep(1500); const { w, v } = await at(); await tap(w.x + v[0] + 300, w.y + v[1] + 300); await sleep(3000); say(tag, 'in again', await PAGE('JSON.stringify([!!document.fullscreenElement, innerWidth, innerHeight])')); await x.key('Escape'); }
  await sleep(3000); if (fix !== 'none') { await b.ev(FIX[fix]); await sleep(1200); }
  await check('after'); await sleep(1500); await check('later'); spawnSync('screencapture', ['-x', `${OUT}/fsclick-${how}-${moved}.png`]);
  await b.close();
}
x.close(); site.stop(); process.exit(0);
