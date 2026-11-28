// What the VPN's popover (src/ui/js/vpn.js) and its Settings section share: countries' names and flags, where
// sites see you (the helper's "seen": Cloudflare's country, GeoJS's and ipinfo's places), a location's name, its
// handshake time's rating, and the details copied for a report.
import { flag } from './flags.js';

let regions = null;
export function countryName(code) {
  if (!code) return '';
  try { regions = regions || new Intl.DisplayNames([navigator.language, 'en'], { type: 'region' }); return regions.of(code) || code; } catch { return code; }
}

// Where sites see you: the country most of them say (a tie: Cloudflare's), its city if one says, and the ones that
// put the address somewhere else (a site that uses that database will too).
export function whereSeen(seen) {
  if (!seen || !(seen.loc || (seen.places && seen.places.length))) return null;
  const votes = [];
  if (seen.loc) votes.push({ by: 'Cloudflare', country: seen.loc });
  for (const p of seen.places || []) if (p.country) votes.push(p);
  const count = {};
  for (const v of votes) count[v.country] = (count[v.country] || 0) + 1;
  let main = votes[0].country;
  for (const v of votes) if (count[v.country] > count[main]) main = v.country;
  const at = (seen.places || []).find((p) => p.country === main && p.city);
  const others = [];
  for (const v of votes) {
    if (v.country === main) continue;
    const label = v.city ? `${v.city}, ${countryName(v.country)}` : countryName(v.country);
    if (!others.some((o) => o.label === label)) others.push({ by: v.by, country: v.country, label });
  }
  return { country: main, city: (at && at.city) || '', label: at ? `${at.city}, ${countryName(main)}` : countryName(main), others };
}

// A location's name: where it puts you (seen, or guessed from its server's name), or its file's name.
export function placeOf(f) {
  if (!f) return '';
  const w = whereSeen(f.seen);
  return (w && countryName(w.country)) || countryName(f.country) || f.name;
}
// A location's country code (seen, or guessed).
export function codeOf(f) {
  const w = f && whereSeen(f.seen);
  return (w && w.country) || (f && f.country) || '';
}

// A country's flag (a tile with its code if it hasn't one here); WARP's: a pin, "near you".
export function flagTile(code, size = 'md', opts = {}) {
  const el = document.createElement('span');
  el.className = `vf vf-${size}` + (opts.guess ? ' guess' : '') + (opts.cls ? ' ' + opts.cls : '');
  el.setAttribute('aria-hidden', 'true');
  const f = code && flag(code);
  if (f) el.appendChild(f);
  else if (code) { el.classList.add('code'); el.textContent = code; }
  else { el.classList.add('near'); if (opts.icon) el.appendChild(opts.icon); }
  return el;
}

// A handshake's time, rated: good, ok, slow.
export const speed = (ms) => (!ms ? '' : ms < 120 ? 'good' : ms < 260 ? 'ok' : 'slow');

export const mb = (n) => (n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e8 ? 0 : 1) + ' MB' : Math.max(0, Math.round(n / 1e3)) + ' KB');
export function since(ms) {
  const m = Math.floor((Date.now() - ms) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

// What's wrong, in a sentence and a next step (the helper's trouble kinds; a probe's "answer": no handshake). f:
// the location (Proton VPN's: its free plan's one connection said, when it's probably that).
export const PROTON_ONE = 'Proton VPN’s free plan carries one device at a time: if Proton VPN is on somewhere else (its app, your phone, Bifrost on your other computer), turn it off there, and this one gets through within a few minutes.';
export function troubleText(kind, f) {
  const proton = !!(f && f.proton);
  switch (kind) {
    case 'dns': return 'Its DNS server doesn’t answer, so no site’s address can be looked up.';
    case 'mtu': return 'Connections open, but big packets don’t come back through it.';
    case 'http': return 'Connections open, but sites don’t answer on them.';
    case 'silent': return proton ? 'Proton’s server takes the connection but sends nothing back. ' + PROTON_ONE : 'The server takes the connection but sends nothing back through it.';
    case 'answer': return proton ? 'Proton’s server doesn’t answer. ' + PROTON_ONE : 'The server doesn’t answer.';
    default: return 'Nothing gets through it: connections to sites time out.' + (proton ? ' ' + PROTON_ONE : '');
  }
}

// What's copied for a report: how it is, without keys (status has none).
export function details(s, extra = '') {
  const loc = s.location === 'warp' ? 'Cloudflare WARP' : s.file ? `${s.file.name} (${s.file.server || '?'}, ${s.file.endpoint})` : '?';
  const lines = [
    `Bifrost VPN · ${new Date().toISOString()}`,
    `on: ${s.on} · state: ${s.state} · location: ${loc}`,
    `endpoint: ${s.endpoint || '-'} · MTU ${s.mtu || '-'}${s.smaller ? ' (made smaller)' : ''} · in ${mb(s.rx)} · out ${mb(s.tx)}${s.file && s.file.proton ? ' · Proton' + (s.file.free ? ' free' : '') + (s.keyFrom ? ', key of ' + s.keyFrom : ', its own key') : ''}`,
    s.error ? `error: ${s.error}` : '',
    s.note ? `note: ${s.note}` : '',
    s.trouble ? `trouble: ${s.trouble.kind}: ${s.trouble.detail}` : '',
    s.dnsNote ? `dns: ${s.dnsNote}` : '',
    s.seen ? `seen: ${s.seen.ip || '?'} · Cloudflare ${s.seen.loc || '-'} (${s.seen.colo || '-'}) · ${(s.seen.places || []).map((p) => `${p.by} ${[p.city, p.region, p.country].filter(Boolean).join(', ')}`).join(' · ')} · ${s.seen.org || ''}` : '',
    ...s.files.map((f) => `file ${f.name}: ${f.server || '?'} ${f.endpoint} · ${f.ms ? f.ms + ' ms' : '-'}${f.problem ? ' · problem: ' + f.problem : ''}${f.seen ? ' · seen ' + f.seen.loc : ''}`),
    extra,
  ];
  return lines.filter(Boolean).join('\n');
}
