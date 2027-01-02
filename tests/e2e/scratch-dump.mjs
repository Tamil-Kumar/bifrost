// the crashes Crashpad kept while the suites ran, by name
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
const sh = (c, t = 900000) => { const r = spawnSync('/bin/bash', ['-c', c], { encoding: 'utf8', timeout: t, maxBuffer: 1 << 28 }); return (r.stdout + r.stderr).trim(); };
const say = (...a) => console.log('[dump]', ...a);
fs.writeFileSync('/tmp/walk.py', `import lldb
def __lldb_init_module(d, _):
    t = d.GetSelectedTarget(); p = t.GetProcess(); e = lldb.SBError()
    names = [x.GetName() for x in p]
    for th in p:
        if th.GetStopReason() in (lldb.eStopReasonException, lldb.eStopReasonSignal): break
    else: th = p.GetThreadAtIndex(0)
    f = th.GetFrameAtIndex(0); r = lambda n: f.FindRegister(n).GetValueAsUnsigned()
    print('THREAD', th.GetName(), th.GetStopDescription(300), 'of', names[:3]); print('WALK', hex(r('pc'))); print('WALK', hex(r('lr') & 0x7fffffffff)); fp = r('fp')
    for _ in range(90):
        a = p.ReadPointerFromMemory(fp + 8, e) & 0x7fffffffff; n = p.ReadPointerFromMemory(fp, e)
        if e.Fail() or not n or n <= fp: break
        print('WALK', hex(a)); fp = n
    for m in t.module_iter(): print('MODULE', hex(m.GetObjectFileHeaderAddress().GetLoadAddress(t)), m.file.fullpath)
`);
const V = JSON.parse(fs.readFileSync('../../package.json', 'utf8')).engines.electron.replace('+', '%2B');
const d = sh('find /tmp/out/dumps -name "*.dmp" 2>/dev/null').split('\n').filter(Boolean); say('dumps', d.length);
let dwarf = '';
for (const f of d.slice(0, 6)) {
  say(f, sh(`strings -n 4 "${f}" | grep -o "ptype\\|--type=[a-z-]*" | sort | uniq -c | head -3 | tr '\\n' ' '`));
  const w = sh(`lldb --batch -c "${f}" /tmp/el/Electron.app/Contents/MacOS/Electron -o "command script import /tmp/walk.py" -o "thread backtrace" 2>&1`); fs.writeFileSync(f + '.txt', w);
  const base = (/MODULE (0x[0-9a-f]+) .*Electron Framework$/m.exec(w) || [])[1], at = [...w.matchAll(/WALK (0x[0-9a-f]+)/g)].map((m) => m[1]); say((/THREAD .*/.exec(w) || ['?'])[0], base, at.length);
  if (!base || !at.length) { say(w.slice(-1500)); continue; }
  if (!dwarf) { sh(`mkdir -p /tmp/dsym && cd /tmp/dsym && curl -sSfL -o s.tar.xz "https://github.com/castlabs/electron-releases/releases/download/v${V}/electron-v${V}-darwin-arm64-dsym.tar.xz" && tar xf s.tar.xz && rm s.tar.xz`); dwarf = sh('find /tmp/dsym -path "*DWARF*" -name "Electron Framework" | head -1'); }
  sh(`atos -arch arm64 -o "${dwarf}" -l ${base} ${at.join(' ')}`).split('\n').forEach((q, i) => say('  #' + i, q.slice(0, 250)));
}
