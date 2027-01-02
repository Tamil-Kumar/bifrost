// names for the addresses in a crash or a hang: castlabs' debug symbols
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
const sh = (c, t = 600000) => { const r = spawnSync('/bin/bash', ['-c', c], { encoding: 'utf8', timeout: t, maxBuffer: 1 << 28 }); return (r.stdout + r.stderr).trim(); };
const say = (...a) => console.log('[sym]', ...a);
const OUT = process.env.OUT, V = JSON.parse(fs.readFileSync('../../package.json', 'utf8')).engines.electron;
const list = JSON.parse(sh(`curl -sSfL -H "Accept: application/vnd.github+json" "https://api.github.com/repos/castlabs/electron-releases/releases/tags/v${V.replace('+', '%2B')}"`));
say(list.assets.map((a) => `${a.name} ${Math.round(a.size / 1e6)}`).filter((n) => /darwin|sym/i.test(n)).join('\n      '));
const want = list.assets.find((a) => /darwin-arm64.*dsym(?!.*snapshot)/i.test(a.name)) || list.assets.find((a) => /darwin-arm64.*symbols/i.test(a.name));
say('want', want && want.name, sh('df -h / | tail -1'));
if (want) { say(sh(`mkdir -p /tmp/dsym && cd /tmp/dsym && curl -sSfL -o s.zip "${want.browser_download_url}" && ls -la s.zip && (unzip -q -o s.zip || tar xf s.zip) && rm s.zip; find /tmp/dsym -maxdepth 2 | head -20; du -sh /tmp/dsym`)); }
const dwarf = sh('find /tmp/dsym -path "*DWARF*" -name "Electron Framework" | head -1'); say('dwarf', dwarf);
const names = (base, addrs) => { const r = []; for (let i = 0; i < addrs.length; i += 400) r.push(...sh(`atos -arch arm64 -o "${dwarf}" -l ${base} ${addrs.slice(i, i + 400).join(' ')}`).split('\n')); return r; };
// the hang
say(sh('node scratch-rawfull.mjs 2>&1 | tail -6'));
const f = `${OUT}/sample-Escagain.txt`;
if (fs.existsSync(f) && dwarf) {
  const s = fs.readFileSync(f, 'utf8'); const base = (/^\s+(0x[0-9a-f]+) -\s+0x[0-9a-f]+ .*Electron Framework.framework/m.exec(s) || [])[1]; say('base', base);
  const L = s.slice(s.indexOf('Call graph')).split('\n'); const main = []; for (const l of L.slice(1)) { if (/^\s+\d+ Thread_/.test(l) && main.length) break; main.push(l); }
  const rows = main.map((l) => /^([\s+!:|]*)(\d+) (.*?)\s+\(in ([^)]*)\).*?\[(0x[0-9a-f]+)/.exec(l)).filter((m) => m && Number(m[2]) >= 20);
  const el = rows.filter((m) => m[4] === 'Electron Framework'); const n = names(base, el.map((m) => m[5])); el.forEach((m, i) => { m.name = n[i]; });
  for (const m of rows) say(String(m[1].length / 2 | 0).padStart(3), m[2].padStart(4), (m.name || m[3]).slice(0, 230));
}
// the crash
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
for (let k = 0; k < 2; k++) {
  fs.writeFileSync(`${OUT}/lldb-walk.log`, '');
  say(sh('ELECTRON=/tmp/el/lldb2.sh node extensions.mjs 2>&1 | grep "✓\\|✗\\|passed$" | cut -c1-120', 900000));
  const w = fs.readFileSync(`${OUT}/lldb-walk.log`, 'utf8'); const base = (/BASE (0x[0-9a-f]+)/.exec(w) || [])[1], at = [...w.matchAll(/WALK (0x[0-9a-f]+)/g)].map((m) => m[1]);
  say('crash', base, at.length); if (base && dwarf) names(base, at).forEach((q, i) => say('  #' + i, q.slice(0, 260)));
}
process.exit(0);
