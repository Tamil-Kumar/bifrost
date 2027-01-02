// a page in full screen that goes: does Bifrost stay?
import { launch, startSite, sleep } from './lib.mjs';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
const page = (q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<!doctype html><title>Full</title><body style="margin:0;background:#264"><video id=v src="/media/clip.webm" muted loop width=320></video><p>words</p><a href="/full.html?peek" id=l>link</a>'); };
const site = await startSite(undefined, { routes: { '/full.html': page } });
const only = (process.env.CASES || '').split(',').filter(Boolean);
const CASES = process.env.SHORT ? { 'leave 1': ['leave', 3000], 'leave 2': ['leave', 2000], 'leave 3': ['leave', 1200], 'leave 4': ['leave', 3000], 'itself': ['itself', 1100], 'reload': ['reload', 2500], 'leave 5': ['leave', 2500], 'close': ['close', 300], 'leave 6': ['leave', 3000] } : { 'close 100': ['close', 100], 'close 900': ['close', 900], 'close 3000': ['close', 3000], 'itself 700': ['itself', 700], 'itself 3000': ['itself', 3000], 'leave 3000': ['leave', 3000], 'reload 3000': ['reload', 3000], 'window 3000': ['window', 3000], 'crash 3000': ['crash', 3000], 'switch 3000': ['switch', 3000], 'native 3000': ['native', 3000] };
for (const [name, [how, ms]] of Object.entries(CASES)) {
  if (only.length && !only.includes(how)) continue;
  const t = await launch({ profile: 'fsclose', args: [site.url + '/a.html'] }); await sleep(1500);
  let code = null; t.app.process().on('exit', (c, s) => { code = [c, s]; });
  const say = (...a) => console.log('[fs]', name.padEnd(13), ...a);
  try {
    await t.main((_, url) => global.__bifrost.registry.lastFocused().send('open-url', { url, background: false }), site.url + '/full.html?tab');
    for (let i = 0; i < 40; i++) { await sleep(150); if (await t.guest('/full.html?tab', 'document.readyState === "complete"').catch(() => false)) break; }
    await sleep(600);
    if (how === 'native') await t.main(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setFullScreen(true));
    else await t.guest('/full.html?tab', 'v.play().then(() => v.requestFullscreen()).then(() => 1)');
    await sleep(ms);
    say('full screen', JSON.stringify(await t.main(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => [w.isFullScreen(), w.getBounds()]))), await t.ui(() => document.documentElement.className.slice(0, 120)));
    if (how === 'close' || how === 'native') await t.ui(() => import('./js/tabs.js').then((T) => { T.closeTab(window.__wbTest.state.tabs.find((q) => q.url.includes('?tab'))); }));
    if (how === 'itself') await t.main(({ webContents }) => { const g = webContents.getAllWebContents().find((w) => w.getURL().includes('?tab')); g.executeJavaScript('setTimeout(() => close(), 30), 1', true).catch(() => {}); setTimeout(() => { if (!g.isDestroyed()) g.close(); }, 200); });
    if (how === 'leave') await t.guest('/full.html?tab', 'document.exitFullscreen().then(() => 1)');
    if (how === 'reload') await t.ui(() => window.__wbTest.command('reload'));
    if (how === 'window') await t.ui(() => window.__wbTest.command('closeWindow'));
    if (how === 'crash') await t.main(({ webContents }) => { webContents.getAllWebContents().find((w) => w.getURL().includes('?tab')).forcefullyCrashRenderer(); });
    if (how === 'switch') await t.ui(() => import('./js/tabs.js').then((T) => { T.selectTab(window.__wbTest.state.tabs.find((q) => q.url.includes('a.html'))); }));
    for (const w of [500, 2000, 2500]) { await sleep(w); if (code) break; say('  after', w, JSON.stringify(await t.main(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => [w.isFullScreen(), w.isVisible(), w.getBounds()])))); }
  } catch (e) { say('ERROR', String(e.message).split('\n')[0]); }
  say(code ? 'GONE ' + JSON.stringify(code) : 'there', t.logs.filter((l) => !/MaxListeners|SharedImage|Debugger|DevTools|inspector|trace-warnings|drm\]/.test(l)).slice(-6).join(' | ').slice(0, 900));
  if (!code) await t.close().catch(() => {}); await sleep(1000);
}
await sleep(6000);
if (process.platform === 'darwin') { const d = process.env.HOME + '/Library/Logs/DiagnosticReports'; for (const f of fs.existsSync(d) ? fs.readdirSync(d) : []) { console.log('[fs] report', f); fs.cpSync(d + '/' + f, process.env.OUT + '/' + f, { recursive: true }); } }
site.stop(); process.exit(0);
