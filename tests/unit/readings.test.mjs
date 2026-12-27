// What Catppuccin for every site keeps of what it read (src/main/readings.js): found again on the site's next page, and
// after Bifrost starts again; not by another version, nor a private window's; what's over the limits, and all of it when
// cached files are cleared, gone.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { Readings } = require(ROOT + '/src/main/readings.js');

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else fail++;
  console.log(`  ${ok ? '✓' : '✗'} ${name}` + (ok ? '' : `\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`));
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bifrost-readings-'));
const files = (d = dir) => { try { return fs.readdirSync(d, { recursive: true }).filter((f) => fs.statSync(path.join(d, f)).isFile()).length; } catch { return 0; } };
const A = 'https://a.test\nh|https://a.test/big.css|3|x', B = 'https://b.test\nh|https://b.test/big.css|3|x';

const r = new Readings(dir, '1.0.0');
check('nothing kept: null', r.get(A), null);
r.put(A, '[{"sel":".é","decls":[]}]', 4096);
check('what’s kept, with the size of the file it was read from', r.get(A), [4096, '[{"sel":".é","decls":[]}]']);
check('another site’s, for the same address: not found', r.get(B), null);
r.put(B, '[1]', 10, false);
check('a private window’s: found while Bifrost runs', r.get(B), [10, '[1]']);
await r.work;
check('…and in no file', files(), 1);

const again = new Readings(dir, '1.0.0');
check('after a new start', again.get(A), [4096, '[{"sel":".é","decls":[]}]']);
check('…a private window’s: gone', again.get(B), null);
check('…a private window’s page isn’t given what’s in files', new Readings(dir, '1.0.0').get(A, false), null);
check('another version reads it itself', new Readings(dir, '1.0.1').get(A), null);
again.put(A, '[2]', 4100);
await again.work;
check('read again: what was kept is replaced, in its file too', [again.get(A), new Readings(dir, '1.0.0').get(A), files()], [[4100, '[2]'], [4100, '[2]'], 1]);

// (a file that’s something else, or cut short)
fs.writeFileSync(again.file(B), 'nonsense');
check('a broken file: read anew', new Readings(dir, '1.0.0').get(B), null);
fs.writeFileSync(again.file(B), JSON.stringify([A, 5]) + '\n[9]');
check('one that isn’t what it’s called: read anew', new Readings(dir, '1.0.0').get(B), null);

// Limits: 400, and 40 MB
const many = new Readings(path.join(dir, 'many'), '1');
for (let i = 0; i < 410; i++) many.put('https://m.test\n' + i, '[' + i + ']', 1, false);
check('400 in memory, the oldest gone first', [many.list.size, many.get('https://m.test\n9', false), many.get('https://m.test\n10', false)], [400, null, [1, '[10]']]);
many.get('https://m.test\n11', false);
many.put('https://m.test\nnew', '[0]', 1, false);
check('…one just used isn’t the next to go', [!!many.get('https://m.test\n11', false), !!many.get('https://m.test\n12', false)], [true, false]);
const big = '[' + '1'.repeat(6e6) + ']';
for (let i = 0; i < 8; i++) many.put('https://big.test\n' + i, big, 1, false);
check('…and 40 MB', [many.bytes <= 40e6, many.get('https://big.test\n7', false) !== null, many.get('https://big.test\n0', false)], [true, true, null]);
many.put('https://big.test\nhuge', '[' + '1'.repeat(9e6) + ']', 1);
check('one over 8 MB: not kept', many.get('https://big.test\nhuge'), null);

// Tidying up: another version’s files, half-written ones, the oldest over the limit
const t1 = new Readings(path.join(dir, 'tidy'), '2');
for (let i = 0; i < 405; i++) t1.put('https://t.test\n' + i, '[' + i + ']', 1);
await t1.work;
const old = new Readings(path.join(dir, 'tidy'), '1');
old.put(A, '[1]', 1);
await old.work;
fs.writeFileSync(t1.file('x') + '.tmp', 'half');
for (let i = 0; i < 405; i++) fs.utimesSync(t1.file('https://t.test\n' + i), new Date(2026, 0, 1, 0, 0, i), new Date(2026, 0, 1, 0, 0, i));
await t1.tidy();
const later = new Readings(path.join(dir, 'tidy'), '2');
check('tidied: 400 files of this version', [files(path.join(dir, 'tidy')), later.get('https://t.test\n4'), later.get('https://t.test\n5')], [400, null, [1, '[5]']]);

await r.clear();
check('cleared: nothing in memory, no files', [r.get(A), files()], [null, 0]);
r.put(A, '[3]', 3);
await r.work;
check('…and kept again after that', new Readings(dir, '1.0.0').get(A), [3, '[3]']);

fs.rmSync(dir, { recursive: true, force: true });
console.log(`\nreadings: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
