// a page's own full screen, with nothing attached to the pages: real clicks and keys; does Esc leave it, does Bifrost stay
import { startSite, sleep, xinput, ELECTRON, APP, OUT, PROFILES, freePort } from './lib.mjs';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
const say = (...a) => console.log('[full]', ...a);
const sc = (n) => { spawnSync('screencapture', ['-x', `${OUT}/${n}.png`]); };
const MACOS = process.platform === 'darwin', OY = MACOS ? 31 : 0;
const site = await startSite(undefined, { routes: { '/full': (q, r) => { r.setHeader('content-type', 'text/html'); r.end('<title>Full</title><body style="margin:0;background:#264;color:#fff;font:16px sans-serif"><div id=p style="width:700px;height:400px;background:#000"><video id=v src="/media/clip.webm" muted loop width=320></video><p>press for full screen</div><p>words<script>window.k=[];addEventListener("keydown",e=>k.push(e.key));p.onclick=()=>{document.fullscreenElement?0:p.requestFullscreen()}</script>'); } } });
const x = xinput();
async function start(name) {
  const dir = PROFILES + '/' + name; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(dir + '/settings.json', JSON.stringify({ onboarding: { done: true } }));
  const port = await freePort(); let gone = null;
  // (under the debugger on a Mac: where it is when it crashes or hangs)
  const args = [`--inspect=127.0.0.1:${port}`, APP, '--profile=' + dir, '--use-mock-keychain'], env = { ...process.env, BIFROST_TEST: '1' };
  const log = fs.openSync(`${OUT}/lldb-${name}.log`, 'w');
  const p = process.env.LLDB ? spawn('lldb', ['--batch', '-o', 'process handle SIGPIPE -n false -p true -s false', '-o', 'process launch', '-k', 'thread backtrace -c 60', '-k', 'register read', '-k', 'quit', '--', ELECTRON, ...args], { env, stdio: ['ignore', log, log] }) : spawn(ELECTRON, args, { env, stdio: ['ignore', log, log] });
  p.on('exit', (c, s) => { gone = [c, s]; });
  let ws; for (let i = 0; i < (process.env.LLDB ? 400 : 60) && !ws; i++) { await sleep(300); try { ws = (await (await fetch(`http://127.0.0.1:${port}/json`)).json())[0].webSocketDebuggerUrl; } catch { /* soon */ } }
  const s = new WebSocket(ws); await new Promise((r) => { s.onopen = r; });
  let id = 0; const wait = new Map(); s.onmessage = (m) => { const d = JSON.parse(m.data); if (wait.has(d.id)) { wait.get(d.id)(d.result); wait.delete(d.id); } };
  const ev = async (expression) => { if (gone) return 'GONE'; const r = await Promise.race([new Promise((res) => { wait.set(++id, res); s.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: `(async () => { const { webContents, BrowserWindow, app } = global.__require('electron'); ${expression} })()`, awaitPromise: true, returnByValue: true } })); }), sleep(8000).then(() => null)]); return !r ? (gone ? 'GONE ' + gone : 'no answer') : r.exceptionDetails ? 'ERR ' + (r.exceptionDetails.exception || {}).description : r.result.value; };
  for (let i = 0; i < 60; i++) { if (await ev('return !!(global.__bifrost && global.__bifrost.registry && global.__bifrost.registry.list().length && global.__bifrost.registry.list()[0].uiReady)') === true) break; await sleep(300); }
  await ev(`const w = BrowserWindow.getAllWindows()[0]; w.setContentBounds({ x: 0, y: ${OY}, width: 1280, height: 800 }); app.focus({ steal: true }); w.focus();`); await sleep(2000);
  return { ev, gone: () => gone, close: async () => { if (!gone) { ev('app.exit(0)'); await sleep(1500); p.kill('SIGKILL'); } await sleep(500); } };
}
const press = async (mods, k) => { const M = { c: 'Control_L', s: 'Shift_L', a: 'Alt_L', m: 'Mac_Control' }; for (const q of mods) { await x.keyDown(M[q]); await sleep(15); } await x.key(k); await sleep(20); for (const q of [...mods].reverse()) await x.keyUp(M[q]); };
const state = (b) => b.ev(`const w = BrowserWindow.getAllWindows()[0]; const g = webContents.getAllWebContents().find((q) => q.getType() === 'webview' && q.getURL().includes('/full')); return JSON.stringify({ window: w && w.isFullScreen(), page: g ? await g.executeJavaScript('[!!document.fullscreenElement, k.join(" "), document.hasFocus()]') : 'no page', tabs: w ? await w.webContents.executeJavaScript("import('bifrost://ui/js/state.js').then((st) => st.S.tabs.length)") : 0 })`);
for (const [name, wait, mods, key] of (process.env.LLDB ? [['Esc', 3500, [], 'Escape']] : [['Esc', 2500, [], 'Escape'], ['Esc again', 2500, [], 'Escape']]) || [['Esc soon', 500, [], 'Escape'], ['Esc', 2500, [], 'Escape'], ['⌘W soon', 500, ['c'], 'w'], ['⌘W', 2500, ['c'], 'w'], ['⌃⌘F', 2500, ['m', 'c'], 'f'], ['⌘R', 2500, ['c'], 'r']]) {
  const b = await start('rawfull-' + name.replace(/\W+/g, ''));
  await b.ev(`global.__bifrost.registry.lastFocused().send('open-url', { url: '${site.url}/full', background: false })`); await sleep(2500);
  await b.ev(`const fs = global.__require('node:fs'); let n = 0; const t0 = Date.now(); for (const w of webContents.getAllWebContents()) { const who = w.id + ' ' + w.getURL().slice(0, 30); for (const k of ['before-input-event', 'enter-html-full-screen', 'leave-html-full-screen']) w.prependListener(k, (e, i) => { if (n++ < 400) fs.appendFileSync('${OUT}/keys.log', (Date.now() - t0) + ' ' + who + ' ' + k + ' ' + (i ? i.type + ' ' + i.key + ' ' + i.code + (i.isAutoRepeat ? ' repeat' : '') : '') + '\\n'); }); } for (const k of ['enter-full-screen', 'leave-full-screen', 'focus', 'blur', 'resize']) BrowserWindow.getAllWindows()[0].on(k, () => { if (n++ < 400) fs.appendFileSync('${OUT}/keys.log', (Date.now() - t0) + ' window ' + k + '\\n'); });`);
  await x.cmd('move', 700, 400 + OY); await sleep(60); await x.cmd('down', 1); await sleep(30); await x.cmd('up', 1); await sleep(wait);
  const before = await state(b); if (name === 'Esc') sc('full-in'); await press(mods, key); await sleep(400); const soon = await state(b); await sleep(2500); say(name.padEnd(9), 'in', before, 'then', soon, 'later', await state(b), b.gone() ? 'GONE ' + b.gone() : '');
  if (name === 'Esc') sc('full-out');
  if (MACOS && String(await state(b)).startsWith('no')) { const pid = spawnSync('/bin/sh', ['-c', `pgrep -f "^${ELECTRON} .*rawfull" | head -1`], { encoding: 'utf8' }).stdout.trim(); say('hung, pid', pid); spawnSync('/bin/sh', ['-c', `sample ${pid} 1 -file ${OUT}/sample-${name.replace(/\W+/g, '')}.txt`]); }
  await b.close();
}
x.close(); site.stop(); process.exit(0);
