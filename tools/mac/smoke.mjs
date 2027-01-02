// Installs a Mac build of Bifrost from its .dmg as you would (into the Applications folder) and checks that it's whole, that
// its window opens, and that a link and a file from another app open in it. For the release workflow's Macs:
//   node tools/mac/smoke.mjs <Bifrost-<v>-mac-<arch>.dmg> [--shot=<picture>]
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const dmg = path.resolve(process.argv[2]), shot = (process.argv.find((a) => a.startsWith('--shot=')) || '').slice(7);
const APP = '/Applications/Bifrost.app';
const say = (ok, m) => console.log(`[mac-check] ${ok ? '✓' : '✗'} ${path.basename(dmg)}: ${m}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, s) => { for (const end = Date.now() + s * 1000; Date.now() < end; await sleep(300)) { const v = fn(); if (v) return v; } return null; };
const fail = (m) => { say(false, m); process.exit(1); };

const at = fs.mkdtempSync(path.join(os.tmpdir(), 'bifrost-dmg-'));
execFileSync('hdiutil', ['attach', '-nobrowse', '-readonly', '-mountpoint', at, dmg], { stdio: 'ignore' });
if (fs.readlinkSync(path.join(at, 'Applications')) !== '/Applications') fail('no way to the Applications folder in it');
fs.rmSync(APP, { recursive: true, force: true });
execFileSync('ditto', [path.join(at, 'Bifrost.app'), APP]);
spawnSync('hdiutil', ['detach', at, '-force'], { stdio: 'ignore' });
const sign = spawnSync('codesign', ['--verify', '--deep', '--strict', APP], { encoding: 'utf8' });
if (sign.status) fail('its signature: ' + sign.stderr.trim());
const build = JSON.parse(fs.readFileSync(path.join(APP, 'Contents', 'Resources', 'build.json'), 'utf8'));
const kinds = execFileSync('lipo', ['-archs', path.join(APP, 'Contents', 'MacOS', 'Bifrost')], { encoding: 'utf8' }).trim();
if (build.arch !== process.arch || kinds !== (process.arch === 'x64' ? 'x86_64' : 'arm64')) fail(`it's for ${build.arch} (${kinds}), and this Mac is ${process.arch}`);
say(true, `Bifrost ${build.version} for ${build.arch}, whole${build.signed ? ', signed for Widevine' : ''}`);

// Its windows, as the system lists them.
const LIST = `ObjC.import('CoreGraphics'); JSON.stringify(ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo($.kCGWindowListOptionOnScreenOnly, 0))).filter((w) => w.kCGWindowOwnerName === 'Bifrost' && w.kCGWindowLayer === 0).map((w) => [w.kCGWindowBounds.Width, w.kCGWindowBounds.Height]))`;
const windows = () => { const r = spawnSync('osascript', ['-l', 'JavaScript', '-e', LIST], { encoding: 'utf8', timeout: 20000 }); try { return JSON.parse(r.stdout).filter(([w, h]) => w > 500 && h > 350); } catch { return []; } };
const asked = [];
const web = http.createServer((q, r) => { asked.push(q.url); r.setHeader('content-type', 'text/html'); r.end('<!doctype html><title>A link</title><h1>A link from another app</h1>'); });
await new Promise((r) => web.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${web.address().port}`;

const began = Date.now();
execFileSync('open', ['-a', APP, url + '/first']);
const size = await until(() => windows()[0], 60);
if (!size) fail('no window');
say(true, `its window opened in ${((Date.now() - began) / 1000).toFixed(1)} s (${size.join('×')})`);
if (!(await until(() => asked.includes('/first'), 40))) fail('the link it was started with didn’t open');
execFileSync('open', ['-a', APP, url + '/second']);
if (!(await until(() => asked.includes('/second'), 20))) fail('a link didn’t open while it was running');
const file = path.join(os.tmpdir(), 'a file for Bifrost.html');
fs.writeFileSync(file, `<!doctype html><title>A file</title><img src="${url}/from-the-file">`);
execFileSync('open', ['-a', APP, file]);
if (!(await until(() => asked.includes('/from-the-file'), 20))) fail('a file didn’t open');
say(true, 'links and a file from other apps open in it, started by one and while it runs');
if (shot) { await sleep(1500); spawnSync('screencapture', ['-x', path.resolve(shot)]); }
// (Quit, as from its menu: an app that hangs on the way out is ended)
spawnSync('osascript', ['-e', 'tell application "Bifrost" to quit'], { timeout: 15000 });
const gone = await until(() => spawnSync('pgrep', ['-f', APP + '/Contents/MacOS/Bifrost']).status !== 0, 15);
if (!gone) { say(false, 'it didn’t quit when asked'); spawnSync('pkill', ['-9', '-f', APP]); process.exit(1); }
say(true, 'quit when asked');
process.exit(0);
