// the packaged app, as it's installed
import { launch, startSite, sleep, xinput, OUT } from './lib.mjs';
import { spawnSync, execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const say = (...a) => console.log('[pack]', ...a);
const sc = (n) => { spawnSync('screencapture', ['-x', `${OUT}/${n}.png`]); };
const sh = (c) => { const r = spawnSync('/bin/sh', ['-c', c], { encoding: 'utf8' }); return (r.stdout + r.stderr).trim(); };
const part = async (name, fn) => { if (process.env.PARTS && !process.env.PARTS.split(',').includes(name)) return; try { await fn(); } catch (e) { say('FAILED', name, String(e && e.stack || e).slice(0, 700)); } };
const APPDIR = '/Applications/Bifrost.app';
const x = xinput();
const site = await startSite(undefined, { routes: { '/file.txt': (q, r) => { r.setHeader('content-disposition', 'attachment; filename="from the web.txt"'); r.end('hello'); } } });
const tabs = (t) => t.main(() => global.__bifrost.registry.list().map((c) => c.tabs.map((a) => a.url)));
await part('app', async () => {
  const t = await launch({ profile: 'pack', width: 1100, height: 700, settings: { onboarding: { done: true } } });
  say('app', JSON.stringify(await t.main(({ app }) => ({ path: app.getAppPath(), v: app.getVersion(), inApps: app.isInApplicationsFolder(), packaged: app.isPackaged, name: app.getName() }))));
  await sleep(2500); sc('p1-app');
  // links and files from other apps
  say('open link', sh(`open -a ${APPDIR} '${site.url}/index.html'`)); await sleep(2500);
  fs.writeFileSync('/tmp/a file.html', '<title>A file</title><h1>A file</h1>'); say('open file', sh(`open -a ${APPDIR} '/tmp/a file.html'`)); await sleep(2500);
  say('tabs', JSON.stringify(await tabs(t))); sc('p2-opened');
  // a download: marked as from the web?
  await t.ui((u) => { const S = window.__wbTest.state; S.tabs[0].wv.executeJavaScript(`location.href = ${JSON.stringify(u)}`, true); }, site.url + '/file.txt'); await sleep(2500);
  say('download', JSON.stringify(await t.main(() => global.__bifrost.downloads.list().slice(0, 1))), sh(`xattr -l "$HOME/Downloads/"*from*web*`));
  // the system's questions
  say('media', JSON.stringify(await t.main(({ systemPreferences: s }) => ['camera', 'microphone', 'screen'].map((k) => s.getMediaAccessStatus(k)))));
  t.main(({ systemPreferences: s }) => { s.askForMediaAccess('microphone').then((v) => { global.__mic = v; }); }); await sleep(3000); sc('p3-mic'); say('mic', await t.main(() => String(global.__mic)));
  await t.main(({ Notification }) => { global.__n = []; const n = new Notification({ title: 'Bifrost test', body: 'a notification' }); for (const k of ['show', 'failed', 'click', 'close']) n.on(k, (e, m) => global.__n.push([k, String(m || '')])); n.show(); global.__keep = n; }); await sleep(900); sc('p4-notification'); await sleep(1500); sc('p4-notification-b'); await sleep(1500); say('notification', JSON.stringify(await t.main(() => global.__n)));
  say('default before', await t.main(({ app }) => app.isDefaultProtocolClient('http') + ' ' + app.isDefaultProtocolClient('https')));
  t.main(() => { global.__require('./default-browser').makeDefault().then((r) => { global.__def = r; }); }); await sleep(3000); sc('p5-default'); say('default', JSON.stringify(await t.main(({ app }) => [global.__def, app.isDefaultProtocolClient('http')])));
  say('log', t.logs.filter((l) => !/DevTools listening|Debugger|SharedImage/.test(l)).slice(-25).join('\n'));
  await t.close();
});
// updates: its own files, then a whole new app
await part('updates', async () => {
  const require = createRequire(import.meta.url);
  const A = require(path.resolve('..', '..', 'tools', 'assemble.cjs'));
  const R = path.join(APPDIR, 'Contents', 'Resources'), pkg = JSON.parse(fs.readFileSync(path.join(R, 'app', 'package.json'), 'utf8'));
  const own = '/tmp/up/own', rel = '/tmp/up/rel', files = path.join(os.homedir(), 'Library', 'Application Support', 'Bifrost', 'App');
  fs.mkdirSync(own, { recursive: true }); fs.mkdirSync(rel, { recursive: true });
  sh(`ditto '${R}/app' ${own}`); fs.writeFileSync(path.join(own, 'package.json'), JSON.stringify({ ...pkg, version: '9.0.1' }));
  const zip = path.join(rel, 'own.zip'), fd = fs.openSync(zip, 'w'); A.writeZip(fd, own); fs.closeSync(fd);
  sh(`ditto ${APPDIR} /tmp/up/whole/Bifrost.app`);
  fs.writeFileSync('/tmp/up/whole/Bifrost.app/Contents/Resources/app/package.json', JSON.stringify({ ...pkg, version: '9.0.2' }));
  fs.writeFileSync('/tmp/up/whole/Bifrost.app/Contents/Resources/build.json', JSON.stringify({ version: '9.0.2', runtime: pkg.engines.electron, arch: process.arch, signed: false }));
  say('resign', sh('codesign --force --sign - /tmp/up/whole/Bifrost.app')); sh(`ditto -c -k --keepParent /tmp/up/whole/Bifrost.app ${rel}/whole.zip`);
  const d = (f) => ({ file: f, size: fs.statSync(path.join(rel, f)).size, sha256: crypto.createHash('sha256').update(fs.readFileSync(path.join(rel, f))).digest('hex'), url: '' });
  let feed = null;
  const web = await startSite(rel, { routes: { '/latest.json': (q, r) => r.end(JSON.stringify(feed)) } });
  const asset = (f) => ({ ...d(f), url: web.url + '/' + f });
  const env = { BIFROST_UPDATE_LAYOUT: 'mac', BIFROST_UPDATE_BUILD: APPDIR, BIFROST_UPDATE_FILES: files, BIFROST_UPDATE_FEED: web.url + '/latest.json', BIFROST_UPDATE_FIRST_MS: '900000' };
  feed = { version: '9.0.1', runtime: pkg.engines.electron, macApp: asset('own.zip'), ['mac-' + process.arch]: { zip: asset('whole.zip') } };
  let t = await launch({ profile: 'up', env, settings: { onboarding: { done: true } } });
  const info = (q) => q.main(({ app }) => ({ u: (({ state, kind, latest, error, mode }) => ({ state, kind, latest, error, mode }))(global.__bifrost.updater.info()), v: app.getVersion(), at: app.getAppPath(), pad: global.__touchpadState() }));
  say('1', JSON.stringify(await info(t)));
  await t.main(() => global.__bifrost.updater.check({ download: true })); say('2', JSON.stringify(await info(t)), fs.readdirSync(files).join()); await t.close();
  t = await launch({ profile: 'up', fresh: false, env, settings: { onboarding: { done: true } } }); await sleep(1500);
  say('3 (its own files)', JSON.stringify(await info(t)), 'signature', sh(`codesign --verify --strict ${APPDIR}; echo $?`)); sc('p6-updated');
  // relaunch, as Restart to update does
  const before = sh('pgrep -f "Bifrost.app/Contents/MacOS/Bifrost" | tr "\\n" " "'); t.main(({ app }) => { app.relaunch(); app.quit(); }).catch(() => {}); await sleep(7000);
  say('relaunched', before, '->', sh('pgrep -f "Bifrost.app/Contents/MacOS/Bifrost" | tr "\\n" " "')); sh('pkill -f "Bifrost.app/Contents/MacOS/Bifrost"'); await sleep(2000);
  feed = { version: '9.0.2', runtime: '99.0.0+wvcus', macApp: asset('own.zip'), ['mac-' + process.arch]: { zip: asset('whole.zip') } };
  t = await launch({ profile: 'up', fresh: false, env, settings: { onboarding: { done: true } } });
  await t.main(() => { global.__bifrost.updater.on('helper', (h) => { global.__h = h; }); return global.__bifrost.updater.check({ download: true }); }); say('4 (whole)', JSON.stringify(await info(t)));
  const h = await t.main(() => { global.__bifrost.updater.restart(); return global.__h; }); say('script', h.args[1]); await t.close(); await sleep(1500);
  const r = spawnSync('/bin/sh', h.args, { encoding: 'utf8' }); say('ran', r.status, r.stdout, r.stderr); await sleep(6000);
  say('now', sh('pgrep -fl "Bifrost.app/Contents/MacOS/Bifrost"'), fs.readFileSync(path.join(R, 'build.json'), 'utf8').trim(), sh('ls -d /Applications/Bifrost*; spctl -a -vv /Applications/Bifrost.app')); sc('p7-swapped');
  sh('pkill -f "Bifrost.app/Contents/MacOS/Bifrost"'); await sleep(1500);
  t = await launch({ profile: 'up', fresh: false, env, settings: { onboarding: { done: true } } }); await sleep(1500);
  say('5', JSON.stringify(await info(t)), fs.existsSync(files) ? fs.readdirSync(files).join() : 'none'); await t.close(); web.stop();
});
// started again by itself: is it in front?
await part('again', async () => {
  const front = () => sh(`osascript -l JavaScript -e 'ObjC.import("AppKit"); $.NSWorkspace.sharedWorkspace.frontmostApplication.localizedName.js'`).trim();
  const pids = () => sh('pgrep -f "Bifrost.app/Contents/MacOS/Bifrost" | tr "\\n" " "').trim();
  for (const how of ['relaunch', 'open', 'relaunch', 'open']) {
    sh('open -a TextEdit'); await sleep(2500);
    const t = await launch({ profile: 'again', width: 1000, height: 640, settings: { onboarding: { done: true } } }); await sleep(2500);
    say(how, 'started by a program:', front(), pids());
    if (how === 'relaunch') t.main(({ app }) => { app.relaunch(); app.quit(); }).catch(() => {});
    else t.main(({ app }) => { const cp = process.getBuiltinModule('node:child_process'); cp.spawn('/bin/sh', ['-c', `while kill -0 ${process.pid} 2>/dev/null; do sleep 0.2; done; exec /usr/bin/open /Applications/Bifrost.app`], { detached: true, stdio: 'ignore' }).unref(); app.quit(); }).catch(() => {});
    for (let i = 0; i < 8; i++) { await sleep(1000); if (i % 2) say('  ', i + 1, 's', front(), pids()); }
    sc('again-' + how); sh('pkill -f "Bifrost.app/Contents/MacOS/Bifrost"; pkill TextEdit'); await sleep(2000);
  }
});
// what comes of a notification
await part('notify', async () => {
  sh(`osascript -e 'display notification "from the system" with title "A test"'`); await sleep(1200); sc('n0-osascript');
  const t = await launch({ profile: 'notify', width: 900, height: 600, env: { ELECTRON_DEBUG_NOTIFICATIONS: '1' }, settings: { onboarding: { done: true } } });
  await t.main(({ Notification }) => { global.__n = []; const n = new Notification({ title: 'Bifrost test', body: 'a notification' }); for (const k of ['show', 'failed', 'click', 'close']) n.on(k, (e, m) => global.__n.push([k, String(m || '')])); n.show(); global.__keep = n; });
  for (const i of [1, 2, 3]) { await sleep(1000); sc('n' + i); }
  say('kept by the system', JSON.stringify(await t.main(async ({ Notification }) => (Notification.getHistory ? (await Notification.getHistory()).map((n) => n.title) : 'no way to ask')))); say('notification', JSON.stringify(await t.main(() => global.__n)), t.logs.filter((l) => /otification/.test(l)).slice(-12).join('\n')); await t.close();
});
// opened from somewhere else: it offers to move to Applications
await part('move', async () => {
  sh('ditto /Applications/Bifrost.app /tmp/keep/Bifrost.app; mkdir -p /tmp/vol && rm -rf /tmp/vol/*; ditto /Applications/Bifrost.app /tmp/vol/Bifrost.app; hdiutil create -quiet -ov -srcfolder /tmp/vol -volname Bifrost -format UDZO /tmp/t.dmg; rm -rf /tmp/vol');
  for (const from of ['/tmp/elsewhere', '/Volumes/Bifrost', process.env.HOME + '/Downloads']) {
    if (from.startsWith('/Volumes')) say(sh('hdiutil attach -quiet /tmp/t.dmg; ls /Volumes/Bifrost')); else sh(`mkdir -p ${from}; ditto /tmp/keep/Bifrost.app ${from}/Bifrost.app`);
    sh('rm -rf /Applications/Bifrost.app; rm -rf "$HOME/Library/Application Support/Bifrost"');
    sh(`open ${from}/Bifrost.app`); await sleep(from.startsWith('/Volumes') ? 20000 : 8000); sc('m1-asked'); say('asked', sh('pgrep -fl "MacOS/Bifrost$" ; ls -d /Applications/Bifrost.app'));
    await x.cmd('move', 960, 423); await sleep(100); await x.cmd('down', 1); await sleep(40); await x.cmd('up', 1);
    for (let i = 0; i < 30; i++) { await sleep(500); const q = sh('pgrep -fl "MacOS/Bifrost$"; ls -d /Applications/Bifrost.app ' + from + '/Bifrost.app 2>/dev/null').replace(/\s+/g, ' '); if (i % 4 === 0 || /\d+ \/Applications/.test(q)) say('  ', i * 500 + 500, 'ms', q); if (/\d+ \/Applications/.test(q)) break; }
    await sleep(3000); sc('m2-moved');
    say('now', sh('pgrep -fl "MacOS/Bifrost$"; pgrep -fl "kill -0"; xattr /Applications/Bifrost.app; ls -d /Volumes/* ' + from + '/Bifrost.app; ls ~/.Trash'));
    const old = sh(`pgrep -f "${from}.*MacOS/Bifrost$"`).trim().split('\n')[0]; if (old) say(sh(`sample ${old} 1 2>/dev/null | sed -n '/Call graph/,/Total number/p' | grep -v "node::inspector\|_v8_internal" | cut -c1-220 | tail -n +30 | head -60`));
    sh('pkill -9 -f "kill -0"; pkill -9 -f "Bifrost.app/Contents/"'); await sleep(2500); fs.copyFileSync(`${OUT}/m1-asked.png`, `${OUT}/m1-${from.replace(/\W+/g, '-')}.png`); fs.copyFileSync(`${OUT}/m2-moved.png`, `${OUT}/m2-${from.replace(/\W+/g, '-')}.png`);
  }
});
x.close(); site.stop(); process.exit(0);
