// in and out of a page's full screen again and again; a crash is read from Crashpad's dump, by name
import { launch, startSite, sleep, xinput } from './lib.mjs';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
const sh = (c, t = 900000) => { const r = spawnSync('/bin/bash', ['-c', c], { encoding: 'utf8', timeout: t, maxBuffer: 1 << 28 }); return (r.stdout + r.stderr).trim(); };
const say = (...a) => console.log('[loop]', ...a), OUT = process.env.OUT;
fs.writeFileSync('/tmp/walk.py', `import lldb
def __lldb_init_module(d, _):
    t = d.GetSelectedTarget(); p = t.GetProcess(); e = lldb.SBError()
    for th in p:
        if th.GetStopReason() in (lldb.eStopReasonException, lldb.eStopReasonSignal): break
    else: th = p.GetThreadAtIndex(0)
    f = th.GetFrameAtIndex(0); r = lambda n: f.FindRegister(n).GetValueAsUnsigned()
    print('THREAD', th.GetName(), th.GetStopDescription(300)); print('WALK', hex(r('pc'))); print('WALK', hex(r('lr') & 0x7fffffffff)); fp = r('fp')
    for _ in range(90):
        a = p.ReadPointerFromMemory(fp + 8, e) & 0x7fffffffff; n = p.ReadPointerFromMemory(fp, e)
        if e.Fail() or not n or n <= fp: break
        print('WALK', hex(a)); fp = n
    for m in t.module_iter():
        b = m.GetObjectFileHeaderAddress().GetLoadAddress(t); s = m.FindSection('__TEXT')
        print('MODULE', hex(b), m.file.fullpath)
`);
const V = JSON.parse(fs.readFileSync('../../package.json', 'utf8')).engines.electron.replace('+', '%2B');
let dwarf = '';
const symbols = () => { if (!dwarf) { sh(`mkdir -p /tmp/dsym && cd /tmp/dsym && curl -sSfL -o s.tar.xz "https://github.com/castlabs/electron-releases/releases/download/v${V}/electron-v${V}-darwin-arm64-dsym.tar.xz" && tar xf s.tar.xz && rm s.tar.xz`); dwarf = sh('find /tmp/dsym -path "*DWARF*" -name "Electron Framework" | head -1'); } return dwarf; };
function read(dir) {
  const d = sh(`find "${dir}" -name "*.dmp"`).split('\n').filter(Boolean); say('dumps', d.length, d.join(' '));
  for (const f of d.slice(0, 3)) {
    const w = sh(`lldb --batch -c "${f}" /tmp/el/Electron.app/Contents/MacOS/Electron -o "command script import /tmp/walk.py" -o "thread backtrace" 2>&1`); fs.writeFileSync(`${OUT}/dump-${Date.now()}.txt`, w); fs.copyFileSync(f, `${OUT}/${f.split('/').pop()}`);
    const base = (/MODULE (0x[0-9a-f]+) .*Electron Framework$/m.exec(w) || [])[1], at = [...w.matchAll(/WALK (0x[0-9a-f]+)/g)].map((m) => m[1]); say((/THREAD .*/.exec(w) || ['?'])[0], base, at.length);
    if (base && at.length) sh(`atos -arch arm64 -o "${symbols()}" -l ${base} ${at.join(' ')}`).split('\n').forEach((q, i) => say('  #' + i, q.slice(0, 250)));
  }
}
const site = await startSite(undefined, { routes: { '/full.html': (q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<!doctype html><title>Full</title><body style="margin:0;background:#264"><video id=v src="/media/clip.webm" muted loop width=320></video><p>words'); } } });
const x = xinput();
const list = (process.env.ONLY || 'leave esc reload leave').split(' '), FRESH = list[0] === 'fresh' ? Number(list[1]) : 0;
for (const how of FRESH ? Array.from({ length: FRESH }, () => list.slice(2)).flat() : list) {
  const t = await launch({ profile: 'fsloop', args: [site.url + '/a.html'] }).catch((e) => { say('launch', String(e.message).split('\n')[0]); return null; }); if (!t) continue; let code = null; t.app.process().on('exit', (c, s) => { code = [c, s]; });
  const dir = await t.main(({ app, crashReporter }) => { crashReporter.start({ uploadToServer: false, compress: false }); return app.getPath('crashDumps'); }); await sleep(1200);
  await t.main((_, url) => global.__bifrost.registry.lastFocused().send('open-url', { url, background: false }), site.url + '/full.html?tab'); await sleep(2500);
  let n = 0;
  try {
    for (; n < (FRESH ? 1 : 12) && !code; n++) {
      await Promise.race([t.guest('/full.html?tab', 'v.play().then(() => v.requestFullscreen()).then(() => 1)'), sleep(4000)]); await sleep(FRESH ? 3000 : [2500, 1500, 1000, 700, 300][n % 5]);
      if (how === 'leave') await Promise.race([t.guest('/full.html?tab', 'document.exitFullscreen().then(() => 1, () => 0)'), sleep(4000)]);
      else if (how === 'esc') await x.key('Escape');
      else if (how === 'itself') await t.main(({ webContents }) => { const g = webContents.getAllWebContents().find((w) => w.getURL().includes('?tab')); g.executeJavaScript('setTimeout(() => close(), 30), 1', true).catch(() => {}); setTimeout(() => { if (!g.isDestroyed()) g.close(); }, 200); });
      else if (how === 'close') await t.ui(() => import('./js/tabs.js').then((T) => { T.closeTab(window.__wbTest.state.tabs.find((q) => q.url.includes('?tab'))); }));
      else await t.ui(() => window.__wbTest.command('reload'));
      await sleep([2500, 1500, 1200][n % 3]);
      const st = await Promise.race([t.main(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.isFullScreen())), sleep(5000).then(() => 'HUNG')]); if (st === 'HUNG') { say(how, n, 'HUNG'); break; }
      if (st[0]) say(how, n, 'still in full screen');
    }
  } catch (e) { say(how, n, 'ERROR', String(e.message).split('\n')[0]); }
  await sleep(FRESH ? 1500 : 2500); say(how, 'after', n, code ? 'GONE ' + JSON.stringify(code) : 'there'); if (code || !FRESH) read(dir);
  if (!code) await t.close().catch(() => {}); await sleep(1000);
}
x.close(); site.stop(); process.exit(0);
