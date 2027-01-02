// Bifrost in the debugger: an extension's popup, and Esc in it
import { startSite, sleep, xinput, ELECTRON, APP, OUT, PROFILES, ROOT, freePort } from './lib.mjs';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const say = (...a) => console.log('[lldb]', ...a), OY = 31;
const ext = PROFILES + '/popup-ext'; fs.rmSync(ext, { recursive: true, force: true }); fs.mkdirSync(ext, { recursive: true });
fs.writeFileSync(ext + '/manifest.json', JSON.stringify({ manifest_version: 3, name: 'Small popup', version: '1.0', action: { default_popup: 'p.html', default_title: 'Small popup' } }));
fs.writeFileSync(ext + '/p.html', '<!doctype html><body style="width:220px;height:120px;font:14px sans-serif"><p>A popup</p><input id=i>');
const site = await startSite(); const x = xinput();
const dir = PROFILES + '/lldb'; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(dir + '/settings.json', JSON.stringify({ onboarding: { done: true } }));
const port = await freePort(), log = fs.openSync(`${OUT}/lldb.log`, 'w');
const p = spawn('lldb', ['--batch', '-o', 'process handle SIGPIPE -n false -p true -s false', '-o', 'process launch', '-k', 'thread backtrace -c 80', '-k', 'register read', '-k', 'quit', '--', ELECTRON, `--inspect=127.0.0.1:${port}`, APP, '--profile=' + dir, '--use-mock-keychain'], { env: { ...process.env, BIFROST_TEST: '1' }, stdio: ['ignore', log, log] });
let gone = false; p.on('exit', () => { gone = true; });
let ws; for (let i = 0; i < 500 && !ws; i++) { await sleep(300); try { ws = (await (await fetch(`http://127.0.0.1:${port}/json`)).json())[0].webSocketDebuggerUrl; } catch { /* soon */ } }
say('inspector', ws);
const s = new WebSocket(ws); await new Promise((r) => { s.onopen = r; });
let id = 0; const wait = new Map(); s.onmessage = (m) => { const d = JSON.parse(m.data); if (wait.has(d.id)) { wait.get(d.id)(d.result); wait.delete(d.id); } };
const ev = async (expression) => { const r = await Promise.race([new Promise((res) => { wait.set(++id, res); s.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: `(async () => { const { webContents, BrowserWindow, app, session } = global.__require('electron'); ${expression} })()`, awaitPromise: true, returnByValue: true } })); }), sleep(20000).then(() => null)]); return !r ? 'no answer' : r.exceptionDetails ? 'ERR ' + (r.exceptionDetails.exception || {}).description : r.result.value; };
for (let i = 0; i < 200; i++) { if (await ev('return !!(global.__bifrost && global.__bifrost.registry && global.__bifrost.registry.list().length && global.__bifrost.registry.list()[0].uiReady)') === true) break; await sleep(500); }
await ev(`const w = BrowserWindow.getAllWindows()[0]; w.setContentBounds({ x: 0, y: ${OY}, width: 1280, height: 800 }); app.focus({ steal: true }); w.focus();`); await sleep(6000);
say('extension', await ev(`const e = await session.fromPartition('persist:main').extensions.loadExtension('${ext}'); return e.id`)); await sleep(4000);
say('popup', await ev(`const e = session.fromPartition('persist:main').extensions.getAllExtensions().find((q) => q.name === 'Small popup'); const { PopupHost } = global.__require('./extensions/popup-host'); const w = BrowserWindow.getAllWindows()[0]; const h = new PopupHost({ parent: w, session: session.fromPartition('persist:main'), extensionId: e.id }); h.bounds = { x: 700, y: 120, width: 260, height: 180 }; await h.webContents.loadURL('chrome-extension://' + e.id + '/p.html'); h.show(); global.__h = h; return h.webContents.getURL()`)); await sleep(3000);
spawnSync('screencapture', ['-x', `${OUT}/lldb-popup.png`]);
await x.key('Escape'); await sleep(6000); say('after Esc', gone ? 'GONE' : '', await ev('return global.__h.isDestroyed()'));
await sleep(8000); say('lldb ended', gone); spawnSync('screencapture', ['-x', `${OUT}/lldb-after.png`]);
if (!gone) { spawnSync('/bin/sh', ['-c', `sample $(pgrep -f "^${ELECTRON} .*lldb" | head -1) 1 -file ${OUT}/sample-lldb.txt`]); p.kill(); spawnSync('pkill', ['-9', '-f', 'Electron.app']); }
console.log(fs.readFileSync(`${OUT}/lldb.log`, 'utf8').split('\n').filter((l) => !/MaxListeners|SharedImage/.test(l)).slice(-170).join('\n').slice(-16000));
x.close(); site.stop(); process.exit(0);
