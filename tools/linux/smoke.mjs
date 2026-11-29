// Starts a Linux build of Bifrost under the X server in DISPLAY (xvfb-run) and checks that its window opens,
// that it put itself in the app menu (pointing at itself) and, with --shot, keeps a picture of the screen.
// For the release workflow's linux job:
//   xvfb-run -a -s '-screen 0 1440x900x24' node tools/linux/smoke.mjs --label="the .tar.gz" --home=<dir> --expect-exec=<path> -- <program> [args]
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const at = process.argv.indexOf('--');
const opts = Object.fromEntries(process.argv.slice(2, at < 0 ? undefined : at).map((a) => { const m = /^--([^=]+)=(.*)$/.exec(a); return m ? [m[1], m[2]] : [a.replace(/^--/, ''), true]; }));
const cmd = at < 0 ? [] : process.argv.slice(at + 1);
const label = opts.label || cmd[0];
const say = (ok, m) => console.log(`[linux-check] ${ok ? '✓' : '✗'} ${label}: ${m}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const home = path.resolve(opts.home || fs.mkdtempSync('/tmp/bifrost-home-'));
fs.mkdirSync(home, { recursive: true });

const env = { ...process.env, HOME: home, XDG_CONFIG_HOME: path.join(home, '.config'), XDG_DATA_HOME: path.join(home, '.local', 'share') };
const out = fs.openSync(path.join(home, 'bifrost.log'), 'w');
const child = spawn(cmd[0], cmd.slice(1), { env, stdio: ['ignore', out, out], detached: true });
let exited = null;
child.on('exit', (code, sig) => { exited = { code, sig }; });

const windows = () => { try { return execFileSync('python3', [path.join(HERE, 'windows.py')], { encoding: 'utf8', timeout: 10000 }); } catch { return ''; } };
const started = Date.now();
let found = false;
while (Date.now() - started < Number(opts.timeout || 60) * 1000 && !exited) {
  if (/^\S+ Bifrost$/m.test(windows())) { found = true; break; }
  await sleep(500);
}
let ok = true;
if (found) say(true, `its window opened in ${((Date.now() - started) / 1000).toFixed(1)} s`);
else { ok = false; say(false, exited ? `it quit (${JSON.stringify(exited)}) without a window` : 'no window'); }
if (found) {
  await sleep(5000);
  const entry = path.join(home, '.local', 'share', 'applications', 'bifrost.desktop');
  const icon = path.join(home, '.local', 'share', 'icons', 'hicolor', '256x256', 'apps', 'bifrost.png');
  const text = fs.existsSync(entry) ? fs.readFileSync(entry, 'utf8') : '';
  const exec = (/^Exec="([^"]+)"/m.exec(text) || [])[1] || '';
  if (text && fs.existsSync(icon) && (!opts['expect-exec'] || exec === path.resolve(opts['expect-exec']))) say(true, `in the app menu: Exec=${exec}, its icon in hicolor`);
  else { ok = false; say(false, `app menu entry: ${text ? 'Exec=' + exec : 'none'}${fs.existsSync(icon) ? '' : ', no icon'}`); }
  if (opts.shot) { try { execFileSync('import', ['-window', 'root', path.resolve(opts.shot)]); } catch { /* no ImageMagick */ } }
  // (Widevine, which castlabs' Electron downloads as it starts: what it said, for the log)
  const until = Date.now() + 40000;
  let drm = [];
  while (Date.now() < until && !drm.length && !exited) { drm = fs.readFileSync(path.join(home, 'bifrost.log'), 'utf8').split('\n').filter((l) => /\[drm\]/.test(l)); if (!drm.length) await sleep(1000); }
  console.log(`[linux-check]   ${label}: ${drm.length ? drm.join(' | ') : 'Widevine: nothing said yet'}`);
}
try { process.kill(-child.pid, 'SIGTERM'); } catch { /* gone */ }
await sleep(1500);
try { process.kill(-child.pid, 'SIGKILL'); } catch { /* gone */ }
if (!ok) console.log(fs.readFileSync(path.join(home, 'bifrost.log'), 'utf8').split('\n').filter((l) => !/dbus|Failed to connect to the bus|NameHasOwner/.test(l)).slice(-30).join('\n'));
process.exit(ok ? 0 : 1);
