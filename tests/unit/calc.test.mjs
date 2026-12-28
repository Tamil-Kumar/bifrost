// The launcher's answers (shared/calc.js): sums, percentages, conversions and number bases; and what isn't one.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../../src/shared/calc.js');

let pass = 0, fail = 0;
function check(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + e.message); }
}
function assert(c, m) { if (!c) throw new Error(m || 'assertion failed'); }
const shown = (t, o) => { const a = C.answer(t, o); return a ? a.text : null; };
const copied = (t, o) => { const a = C.answer(t, o); return a ? a.copy : null; };
function table(rows, f = shown) { const bad = rows.filter(([q, want]) => f(q) !== want).map(([q, want]) => `${q} → ${JSON.stringify(f(q))}, not ${JSON.stringify(want)}`); assert(!bad.length, bad.join('\n      ')); }

check('sums: the usual operators, their order, brackets, powers to the right', () => table([
  ['2+2', '4'], ['2 + 2', '4'], ['12*7.5', '90'], ['12 × 7.5', '90'], ['10 / 4', '2.5'], ['100/8', '12.5'], ['10 ÷ 4', '2.5'], ['7 - 10', '−3'], ['7 − 10', '−3'],
  ['(3+4)*2', '14'], ['3+4*2', '11'], ['2^10', '1,024'], ['2**10', '1,024'], ['2^3^2', '512'], ['-2^2', '−4'], ['(-2)^2', '4'],
  ['10 / 3', '3.33333333333'], ['1 / 8', '0.125'], ['100/3', '33.3333333333'], ['0.1+0.2', '0.3'], ['1,234,567 * 2', '2,469,134'], ['2.5e3 + 1', '2,501'],
]));
check('functions, constants, factorials, modulo, written next to each other', () => table([
  ['sqrt(16)', '4'], ['sqrt(2)', '1.41421356237'], ['cbrt(27)', '3'], ['abs(-4.5)', '4.5'], ['round(2.567, 2)', '2.57'], ['floor(2.7)+ceil(2.1)', '5'],
  ['max(3, 9, 4)', '9'], ['min(3,9)', '3'], ['log(1000)', '3'], ['log(8, 2)', '3'], ['ln(e)', '1'], ['log2(1024)', '10'],
  ['2pi', '6.28318530718'], ['2(3+4)', '14'], ['(1+2)(3+4)', '21'], ['5!', '120'], ['10 % 3', '1'], ['10 mod 4', '2'],
  ['sin(30°)', '0.5'], ['cos(0)', '1'], ['pi*2^2', '12.5663706144'],
]));
check('percentages: of, more, less, times', () => table([
  ['15% of 240', '36'], ['100 + 10%', '110'], ['80 - 25%', '60'], ['200 * 15%', '30'], ['50% of 50% of 80', '20'],
]));
check('conversions: length, mass, temperature, volume, area, speed, time, data, angles', () => table([
  ['5 km to mi', '3.10686 mi'], ['5km in miles', '3.10686 mi'], ['10 in in cm', '25.4 cm'], ['6 ft to m', '1.8288 m'], ['1 mile to feet', '5,280 ft'],
  ['72 f in c', '22.2222 °C'], ['100 c to f', '212 °F'], ['-40 °c to °f', '−40 °F'], ['0 k to celsius', '−273.15 °C'], ['30 degrees celsius in fahrenheit', '86 °F'],
  ['3 cups in ml', '709.765 mL'], ['2 fl oz to ml', '59.1471 mL'], ['1 gallon to liters', '3.78541 L'],
  ['1 acre to sq ft', '43,560 ft²'], ['2 square meters to sq ft', '21.5278 ft²'], ['1 ha in acres', '2.47105 acre'],
  ['100 km/h to mph', '62.1371 mph'], ['10 m/s to km/h', '36 km/h'], ['90 min to h', '1.5 h'], ['1 week in hours', '168 h'],
  ['1.5 gb in mb', '1,500 MB'], ['1 gib to mb', '1,073.74 MB'], ['100 mbit to mb', '12.5 MB'], ['180 deg to rad', '3.14159 rad'],
  ['(2+3) kg -> lb', '11.0231 lb'], ['5 lb to kg', '2.26796 kg'],
]));
check('number bases', () => {
  table([['255 to hex', '0xFF'], ['255 in binary', '0b11111111'], ['8 to octal', '0o10'], ['0xff', '255'], ['0xff to dec', '255'], ['0b1010 + 1', '11'], ['0o17 in hex', '0xF']]);
  assert(copied('255 to hex') === 'FF' && copied('0xff') === '255', 'copied: ' + copied('255 to hex') + ' ' + copied('0xff'));
});
check('copied without thousands separators; very large and very small numbers', () => {
  assert(copied('1234*1000') === '1234000' && shown('1234*1000') === '1,234,000', copied('1234*1000') + ' ' + shown('1234*1000'));
  assert(copied('5 km to mi') === '3.10686', copied('5 km to mi'));
  assert(shown('10^30') === '1 × 10³⁰' && shown('1/10^12') === '1 × 10⁻¹²' && copied('1/10^12') === '1e-12' && copied('10^30') === '1e+30', shown('10^30') + ' ' + shown('1/10^12') + ' ' + copied('1/10^12'));
});
check('asked as a question, or with "=" at the end', () => table([['what is 2+2', '4'], ["what's 6*7?", '42'], ['2+2=', '4'], ['convert 5 km to mi', '3.10686 mi']]));
check('not answers: plain numbers and words, dates, phone numbers, versions, times, nonsense', () => {
  const rows = ['42', '2024', '-5', '50%', 'pi', 'hello', 'how to in python', '5 to 10', 'covid-19', 'iphone 15 pro', 'win 10 to 11', '2pac',
    '2024-01-01', '1/2/2025', '555-1234', '9/11', '24/7', '50/50', '10-4', '+1-555-123-4567', '1.2.3', '192.168.1.1', '10:30', '1/0', '0/0', 'sqrt(-1)', '5 km', '3 cups', 'a/b testing', '5 apples to oranges', '1 kg to m'];
  const bad = rows.filter((q) => C.answer(q) !== null).map((q) => `${q} → ${shown(q)}`);
  assert(!bad.length, bad.join(', '));
});
check('with "=" before it (force): plain numbers and constants are answered too', () => {
  assert(shown('42', { force: true }) === '42' && shown('pi', { force: true }) === '3.14159265359' && shown('1e3', { force: true }) === '1,000', [shown('42', { force: true }), shown('pi', { force: true }), shown('1e3', { force: true })].join(' '));
  assert(shown('9/11', { force: true }) === '0.818181818182' && shown('9 / 11') === '0.818181818182', 'a fraction asked for: ' + shown('9/11', { force: true }));
});
check('nothing typed runs as code; long or deep input is refused quickly', () => {
  for (const q of ['constructor', 'process.exit(1)', 'this', '__proto__', 'alert(1)', '1+1;process', 'x=1']) assert(C.answer(q) === null, q);
  assert(C.answer('('.repeat(60) + '1' + ')'.repeat(60)) === null, 'deep');
  assert(C.answer('1+'.repeat(150) + '1') === null, 'long');
  const t0 = Date.now();
  for (let i = 0; i < 2000; i++) C.answer('(12.5*3 + sqrt(16)) / 2 + 15% of 240');
  assert(Date.now() - t0 < 500, 'slow: ' + (Date.now() - t0) + ' ms for 2000');
});

console.log(`\ncalc: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
