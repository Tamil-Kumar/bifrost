import { launch, startSite, sleep, xinput, OUT } from './lib.mjs';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
const say = (...a) => console.log('[spike]', ...a);
const sc = (n) => { const r = spawnSync('screencapture', ['-x', `${OUT}/${n}.png`]); say('screencapture', n, r.status, fs.existsSync(`${OUT}/${n}.png`) ? fs.statSync(`${OUT}/${n}.png`).size : 'none'); };
const site = await startSite();
const t = await launch({ profile: 'spike', width: 1280, height: 800, settings: { onboarding: { done: true } } });
say('bounds', JSON.stringify(await t.bounds()), JSON.stringify(await t.main(({ screen, app }) => ({ d: screen.getPrimaryDisplay().workArea, s: screen.getPrimaryDisplay().scaleFactor, active: app.isActive && app.isActive(), name: app.getName(), ud: app.getPath('userData'), appData: app.getPath('appData') }))));
await sleep(3000); sc('1-first');
const x = xinput();
const st = () => t.ui(() => { const S = window.__wbTest.state; return { tabs: S.tabs.length, launcher: !!document.querySelector('.launcher-layer'), active: document.activeElement && (document.activeElement.id || document.activeElement.tagName), focused: S.focused }; });
say('state', JSON.stringify(await st()));
const go = (u) => t.ui((u) => { const S = window.__wbTest.state, w = S.workspaces.find((q) => q.id === S.activeWorkspaceId), tb = S.tabs.find((q) => q.id === w.activeTabId); tb.wv.loadURL(u).catch(() => {}); }, u);
await go(site.url + '/index.html'); await sleep(2500); sc('2-page');
await t.main(() => { const { webContents } = process.getBuiltinModule('module').createRequire(process.cwd() + '/')('electron'); }).catch(() => {});
// keys: Command-T, Command-L, typing
await x.click(700, 400); await sleep(500);
for (const combo of [['Control_L', 't'], ['Control_L', 'l']]) { await x.keyDown(combo[0]); await sleep(30); await x.key(combo[1]); await sleep(30); await x.keyUp(combo[0]); await sleep(1200); say(combo.join('+'), JSON.stringify(await st())); sc('3-' + combo[1]); await x.key('Escape'); await sleep(400); }
// what input-event says of two fingers on a touchpad, and of the coasting after
await go(site.url + '/index.html'); await sleep(1500);
await t.main(({ webContents }) => { globalThis.__ev = []; for (const w of webContents.getAllWebContents()) if (w.getType() === 'webview') w.on('input-event', (e, i) => globalThis.__ev.push([Date.now() % 100000, i.type, Object.keys(i).join()])); });
await x.move(700, 400); await sleep(300);
const pad = async (p, m, dx, dy) => x.cmd('pad', p, m, dx, dy);
await pad('began', 'none', 0, 0); for (let i = 0; i < 12; i++) { await pad('changed', 'none', 14, 0); await sleep(10); }
const t0 = Date.now() % 100000; await pad('ended', 'none', 0, 0); await sleep(10);
await pad('none', 'began', 12, 0); for (let i = 0; i < 30; i++) { await pad('none', 'changed', Math.round(12 * Math.pow(0.9, i)), 0); await sleep(14); } await pad('none', 'ended', 0, 0); const t1 = Date.now() % 100000;
await sleep(1500);
say('lifted at', t0, 'coasting over at', t1); say(JSON.stringify(await t.main(() => globalThis.__ev)));
say('swipe', JSON.stringify(await t.ui(() => window.__wbTest.swipeLast())));
say('log', t.logs.slice(-40).join('\n'));
sc('4-end');
x.close(); await t.close(); site.stop();
process.exit(0);
