// the first full screen soon after a start, on a slow Mac: whose trouble is it?  ONLY=bare|early|late|dock
import { launch, startSite, sleep, xinput, ELECTRON, OUT } from './lib.mjs';
import { spawn, spawnSync, execSync } from 'node:child_process';
import fs from 'node:fs';
const how = process.env.ONLY || 'early', say = (...a) => console.log('[stuck]', how, ...a);
const sh = (c) => { try { return execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); } catch (e) { return String(e.stdout || e.message).trim(); } };
const busy = () => sh('ps -Ao pcpu,comm | sort -rn | head -5 | sed "s#/.*/##" | tr "\\n" ";"');
say('load', sh('uptime'), busy());
if (how === 'bare') {
  const dir = '/tmp/bare'; fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(dir + '/package.json', JSON.stringify({ name: 'bare', version: '1.0.0', main: 'main.js' }));
  fs.writeFileSync(dir + '/main.js', `const { app, BrowserWindow } = require('electron'); const t0 = Date.now(), log = (...a) => console.log('[stuck] bare', Date.now() - t0, ...a);
app.whenReady().then(() => { const w = new BrowserWindow({ x: 0, y: 31, width: 1440, height: 900, titleBarStyle: 'hidden' }); w.loadURL('data:text/html,<body style="background:#246">bare'); w.show(); app.focus({ steal: true });
for (const k of ['enter-full-screen', 'leave-full-screen']) w.on(k, () => log(k)); const wait = Number(process.env.WAIT || 4000);
setTimeout(() => { log('in'); w.setFullScreen(true); }, wait); setTimeout(() => { log('out', w.isFullScreen()); w.setFullScreen(false); }, wait + 12000); setTimeout(() => { log('end', w.isFullScreen()); app.exit(0); }, wait + 24000); });`);
  const r = spawnSync(ELECTRON, [dir], { encoding: 'utf8', timeout: 60000 }); console.log((r.stdout + r.stderr).split('\n').filter((l) => /stuck/.test(l)).join('\n'));
  spawnSync('screencapture', ['-x', `${OUT}/stuck-bare.png`]);
} else {
  const site = await startSite(undefined, { routes: { '/p': (q, r) => { r.setHeader('content-type', 'text/html'); r.end('<title>P</title><body style="background:#264"><h1>page'); } } });
  const t0 = Date.now(), t = await launch({ profile: 'stuck', args: [site.url + '/p'], settings: { onboarding: { done: true } } });
  say('up', Date.now() - t0, 'ms', busy());
  await t.main(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; global.__ev = []; for (const k of ['enter-full-screen', 'leave-full-screen', 'enter-html-full-screen', 'leave-html-full-screen']) w.on(k, () => global.__ev.push([k, Date.now()])); });
  if (how === 'late') await sleep(20000); if (how === 'dock') { say(sh('killall Dock; sleep 4; echo restarted')); }
  for (let i = 0; i < 3; i++) {
    const a = Date.now(); say('in', i, busy());
    await t.guest('/p', 'document.documentElement.requestFullscreen().then(() => 1)').catch((e) => say(e.message)); await sleep(6000); spawnSync('screencapture', ['-x', `${OUT}/stuck-${how}-${i}-in.png`]);
    await t.guest('/p', 'document.exitFullscreen().then(() => 1, () => 0)'); await sleep(6000); spawnSync('screencapture', ['-x', `${OUT}/stuck-${how}-${i}-out.png`]);
    say(i, JSON.stringify((await t.main(() => global.__ev.splice(0))).map(([k, at]) => [k, at - a])), busy());
  }
  await t.close(); site.stop();
}
process.exit(0);
