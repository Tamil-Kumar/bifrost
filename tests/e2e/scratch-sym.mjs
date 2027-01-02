// names for the addresses in a crash or a hang: castlabs' debug symbols
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
const sh = (c, t = 900000) => { const r = spawnSync('/bin/bash', ['-c', c], { encoding: 'utf8', timeout: t, maxBuffer: 1 << 28 }); return (r.stdout + r.stderr).trim(); };
const say = (...a) => console.log('[sym]', ...a);
const OUT = process.env.OUT, V = JSON.parse(fs.readFileSync('../../package.json', 'utf8')).engines.electron.replace('+', '%2B');
say(sh(`mkdir -p /tmp/dsym && cd /tmp/dsym && curl -sSfL -o s.tar.xz "https://github.com/castlabs/electron-releases/releases/download/v${V}/electron-v${V}-darwin-arm64-dsym.tar.xz" && tar xf s.tar.xz && rm s.tar.xz; du -sh /tmp/dsym`));
const dwarf = sh('find /tmp/dsym -path "*DWARF*" -name "Electron Framework" | head -1'); say('dwarf', dwarf);
const names = (base, addrs) => { const r = []; for (let i = 0; i < addrs.length; i += 400) r.push(...sh(`atos -arch arm64 -o "${dwarf}" -l ${base} ${addrs.slice(i, i + 400).join(' ')}`).split('\n')); return r; };
const off = JSON.parse(fs.readFileSync('scratch-offsets.json', 'utf8'));
for (const [k, rows] of Object.entries(off)) {
  const el = rows.filter((m) => m[3]); const n = names('0x200000000', el.map((m) => '0x' + (0x200000000 + m[3]).toString(16))); el.forEach((m, i) => { m[2] = n[i]; });
  say('the hang', k); for (const m of rows) say(String(m[0]).padStart(3), String(m[1]).padStart(4), m[2].slice(0, 250));
}
fs.writeFileSync('/tmp/walk.py', `import lldb
def __lldb_init_module(d, _):
    p = d.GetSelectedTarget().GetProcess()
    f = p.GetSelectedThread().GetFrameAtIndex(0); e = lldb.SBError()
    r = lambda n: f.FindRegister(n).GetValueAsUnsigned()
    print('WALK', hex(r('pc'))); print('WALK', hex(r('lr') & 0x7fffffffff)); fp = r('fp')
    for _ in range(90):
        a = p.ReadPointerFromMemory(fp + 8, e) & 0x7fffffffff; n = p.ReadPointerFromMemory(fp, e)
        if e.Fail() or not n or n <= fp: break
        print('WALK', hex(a)); fp = n
    for m in d.GetSelectedTarget().module_iter():
        if m.file.basename == 'Electron Framework': print('BASE', hex(m.GetObjectFileHeaderAddress().GetLoadAddress(d.GetSelectedTarget())))
`);
fs.writeFileSync('/tmp/el/lldb2.sh', `#!/bin/sh\nlldb --batch -o "process handle SIGPIPE -n false -p true -s false" -o "process launch" -k "command script import /tmp/walk.py" -k quit -- /tmp/el/Electron.app/Contents/MacOS/Electron "$@" 2>&1 | tee -a ${OUT}/lldb-walk.log 1>&2\n`, { mode: 0o755 });
for (const s of (process.env.RUNS || 'extensions extras extras scratch-fsclose').split(' ')) {
  fs.writeFileSync(`${OUT}/lldb-walk.log`, '');
  say(s, sh(`ELECTRON=/tmp/el/lldb2.sh node ${s}.mjs 2>&1 | grep "✓\\|✗\\|passed$\\|^\\[fs\\]" | cut -c1-200`, 1500000));
  const w = fs.readFileSync(`${OUT}/lldb-walk.log`, 'utf8'); const base = (/BASE (0x[0-9a-f]+)/.exec(w) || [])[1], at = [...w.matchAll(/WALK (0x[0-9a-f]+)/g)].map((m) => m[1]);
  say('crash', s, base, at.length); if (base && dwarf) names(base, at.slice(0, 92)).forEach((q, i) => say('  #' + i, q.slice(0, 260)));
}
process.exit(0);
