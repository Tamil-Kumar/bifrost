// Where sites see you, as the VPN's popover and Settings say it (src/pages/common/vpn-view.js): the country most
// databases agree on, its city, and the ones that put the address elsewhere; what's wrong, in words; the details
// copied for a report (no keys).
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const V = await import(pathToFileURL(path.join(ROOT, 'src', 'pages', 'common', 'vpn-view.js')).href);
const F = await import(pathToFileURL(path.join(ROOT, 'src', 'pages', 'common', 'flags.js')).href);

let pass = 0, fail = 0;
function check(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + e.message); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

check('all agree: the country, with GeoJS’s city', () => {
  const w = V.whereSeen({ ip: '138.199.21.70', loc: 'JP', places: [{ by: 'GeoJS', country: 'JP', city: 'Tokyo' }, { by: 'ipinfo', country: 'JP', city: 'Tokyo' }] });
  assert(w.country === 'JP' && w.city === 'Tokyo' && w.label === 'Tokyo, Japan' && !w.others.length, JSON.stringify(w));
});
check('one disagrees (ipinfo: Manchester for a Canadian server of M247’s): Canada, and ipinfo’s said', () => {
  const w = V.whereSeen({ loc: 'CA', places: [{ by: 'GeoJS', country: 'CA', city: 'Montreal' }, { by: 'ipinfo', country: 'GB', city: 'Manchester' }] });
  assert(w.label === 'Montreal, Canada' && w.others.length === 1 && w.others[0].by === 'ipinfo' && w.others[0].label === 'Manchester, United Kingdom', JSON.stringify(w));
});
check('two against Cloudflare: theirs wins, Cloudflare’s said', () => {
  const w = V.whereSeen({ loc: 'GB', places: [{ by: 'GeoJS', country: 'CA', city: 'Toronto' }, { by: 'ipinfo', country: 'CA', city: 'Toronto' }] });
  assert(w.country === 'CA' && w.label === 'Toronto, Canada' && w.others[0].by === 'Cloudflare' && w.others[0].label === 'United Kingdom', JSON.stringify(w));
});
check('only Cloudflare (the services didn’t answer): its country, no city', () => {
  const w = V.whereSeen({ loc: 'NL', places: [] });
  assert(w.label === 'Netherlands' && !w.city && !w.others.length, JSON.stringify(w));
  assert(V.whereSeen(null) === null && V.whereSeen({}) === null, 'nothing seen');
});
check('a location’s name and country: seen over guessed, its file’s name when neither', () => {
  assert(V.placeOf({ country: 'JP', guessed: true, name: 'wg-JP-FREE-3' }) === 'Japan', 'guessed');
  assert(V.placeOf({ country: 'JP', seen: { loc: 'NL', places: [] }, name: 'x' }) === 'Netherlands' && V.codeOf({ country: 'JP', seen: { loc: 'NL', places: [] } }) === 'NL', 'seen');
  assert(V.placeOf({ country: '', name: 'home' }) === 'home', 'neither');
});
check('handshake times rated; what’s wrong said for each kind', () => {
  assert(V.speed(41) === 'good' && V.speed(180) === 'ok' && V.speed(400) === 'slow' && V.speed(0) === '', 'speed');
  for (const k of ['dns', 'connect', 'mtu', 'http', 'silent', 'answer', undefined]) assert(V.troubleText(k).length > 20, String(k));
  assert(/DNS/.test(V.troubleText('dns')) && /big packets/.test(V.troubleText('mtu')) && /sends nothing back/.test(V.troubleText('silent')), 'kinds');
  // (Proton's: its free plan's one connection, where that's probably it)
  const p = { proton: true };
  assert(!/one device/.test(V.troubleText('silent')) && /one device at a time/.test(V.troubleText('silent', p)) && /one device/.test(V.troubleText('answer', p)) && /one device/.test(V.troubleText('connect', p)), 'Proton');
  assert(!/one device/.test(V.troubleText('dns', p)) && !/one device/.test(V.troubleText('mtu', p)), 'not for its DNS or big packets');
});
check('the details for a report: how it is and each location, no keys', () => {
  const s = { on: true, state: 'stalled', location: 'a', file: { name: 'US-FREE-12', server: 'US-FREE#12', endpoint: '149.88.20.1:51820' }, endpoint: '149.88.20.1:51820', mtu: 1280, rx: 1200, tx: 400,
    error: 'nothing gets through it', trouble: { kind: 'connect', detail: 'nothing gets through it' }, files: [{ name: 'US-FREE-12', server: 'US-FREE#12', endpoint: '149.88.20.1:51820', ms: 41, problem: '' }] };
  const d = V.details(s);
  assert(/state: stalled/.test(d) && /trouble: connect/.test(d) && /US-FREE#12/.test(d) && /MTU 1280/.test(d) && !/PrivateKey/.test(d), d);
});
check('flags for Proton VPN’s free countries and others; none for a code it hasn’t', () => {
  for (const c of ['NL', 'JP', 'US', 'CA', 'MX', 'NO', 'PL', 'RO', 'CH', 'SG', 'GB', 'DE', 'FR', 'SE', 'AU']) assert(F.hasFlag(c), c);
  assert(!F.hasFlag('ZZ') && !F.hasFlag(''), 'ZZ');
});

console.log(`\nvpn-view: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
