// Bifrost browser UI — the VPN: its toolbar button (how it is, at a glance) and its popover. At the top, where you
// are now: the location's flag, where sites see you (city and country, as IP-location databases have it, and
// the address), the switch; then whether pages get through (if they don't, what's wrong and what to do); your
// locations (Cloudflare WARP, near you, and WireGuard files, Proton VPN's free servers in ten countries among
// them) with their handshake times; this site's switch. The VPN itself is main/vpn.js; how it is comes as
// 'vpn-state'. On and off, which location, Cloudflare's terms, sites that skip it: settings (vpn.*). A WireGuard
// file downloaded in Bifrost is offered as a location ('vpn-offer').
import { on, emit, activeTab, S } from './state.js';
import { h, hostOf, copyText } from './util.js';
import { icon } from './icons.js';
import { popover } from './menus.js';
import { toast } from './prompts.js';
import * as T from './tabs.js';
import * as V from './views.js';
import { countryName, whereSeen, placeOf, codeOf, flagTile, speed, mb, since, troubleText, details } from '/_/common/vpn-view.js';

export { countryName };

const wb = window.wb;
const TERMS = 'https://www.cloudflare.com/application/terms/';
const PROTON = 'https://account.protonvpn.com/downloads#wireguard-configuration';
let st = null;
let pop = null;
let guide = false; // (the popover's Proton VPN steps, open)
let found = [];     // WireGuard files in Downloads not yet locations (looked for as the popover opens)

const plain = (e) => String((e && e.message) || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
const set = (path, value) => wb.invoke('settings:set', path, value).catch((e) => toast({ text: plain(e), iconName: 'warn' }));

// Whether this window goes through it (a VPN for private windows only: not this one, if it's not private).
const forHere = (s) => s.scope !== 'private' || S.isPrivate;
const chosen = (s) => (s.location === 'warp' ? null : s.file);
const nameOf = (s) => (s.location === 'warp' ? 'Cloudflare WARP' : s.file ? placeOf(s.file) : 'your WireGuard file');

// off | on (pages get through) | connecting (starting, signing up, checking) | error (not connected, or stalled)
function kind(s) {
  if (!s || !s.on || !s.available || !forHere(s)) return 'off';
  if (s.state === 'connected') return 'on';
  if (s.state === 'error' || s.state === 'stalled') return 'error';
  return 'connecting';
}

function line(s) {
  if (!s.available) return 'Not in this build of Bifrost';
  if (!s.on) return 'Off';
  if (!forHere(s)) return 'On in private windows only';
  switch (s.state) {
    case 'connected': { const w = whereSeen(s.seen); return w ? `Sites see you in ${w.label}` : `On · ${nameOf(s)}`; }
    case 'signing-up': return 'Signing up with Cloudflare…';
    case 'checking': return 'Checking that pages get through…';
    case 'stalled': return 'Connected, but pages aren’t getting through';
    case 'error': return 'Not connected';
    default: return s.note || `Connecting to ${nameOf(s)}…`;
  }
}

function toggle(checked, onChange, label) {
  const input = h('input', { type: 'checkbox', checked, role: 'switch', 'aria-label': label });
  input.addEventListener('change', () => onChange(input.checked));
  return h('label.switch', null, input, h('span.switch-track', null, h('span.switch-thumb')));
}

// Files added: said, with what didn't go (and why); one added can be gone to straight away.
export function reportAdded(r, { offerUse = true } = {}) {
  if (!r) return;
  const names = r.added.map(placeOf);
  if (r.added.length) {
    const text = r.added.length === 1 ? `${names[0]} is one of your VPN’s locations` : `${r.added.length} locations added: ${names.join(', ')}`;
    const f = r.added[0];
    toast({ text, iconName: 'vpn', timeout: 5000, actions: offerUse && r.added.length === 1 && r.status.location !== f.id ? [{ label: 'Go there', action: () => go(f.id) }] : [] });
  }
  for (const e of r.errors.slice(0, 3)) toast({ text: `${e.name} isn’t a WireGuard file you can use: ${e.error}`, iconName: 'warn', timeout: 7000 });
}

export async function addFiles(opts) {
  try { reportAdded(await wb.invoke('vpn:import', opts)); } catch (e) { toast({ text: plain(e), iconName: 'warn', timeout: 6000 }); }
}

// WireGuard files in Downloads (Bifrost's folder, and the system's: another browser's): looked for again.
async function lookInDownloads() {
  found = await wb.invoke('vpn:find-downloads').catch(() => []);
  render();
}

// The ones found, imported; then their originals can go to the Recycle Bin (they hold keys; Bifrost keeps a copy).
export async function importFound(list = found) {
  let r;
  try { r = await wb.invoke('vpn:import-downloads', list.map((f) => f.path), !st.files.length && st.source === 'file'); } catch (e) { toast({ text: plain(e), iconName: 'warn', timeout: 6000 }); return; }
  const names = r.added.map(placeOf);
  const actions = [];
  if (r.added.length === 1 && r.status.location !== r.added[0].id) actions.push({ label: 'Go there', action: () => go(r.added[0].id) });
  if (r.files) {
    actions.push({ label: r.files === 1 ? 'Move the file to the Recycle Bin' : 'Move the files to the Recycle Bin', action: async () => {
      const t = await wb.invoke('vpn:trash-imported').catch(() => null);
      if (t) toast({ text: t.moved === t.of ? (t.moved === 1 ? 'The file’s in the Recycle Bin' : `The ${t.moved} files are in the Recycle Bin`) : `${t.moved} of ${t.of} files moved to the Recycle Bin`, iconName: 'trash', timeout: 3000 });
    } });
  }
  if (r.added.length) toast({ text: r.added.length === 1 ? `${names[0]} is one of your VPN’s locations` : `${r.added.length} locations added: ${names.join(', ')}`, iconName: 'vpn', timeout: 12000, actions });
  for (const e of r.errors.slice(0, 3)) toast({ text: `${e.name} isn’t a WireGuard file you can use: ${e.error}`, iconName: 'warn', timeout: 7000 });
  await lookInDownloads();
}

// The card that offers them: how many, where they put you, Import.
function foundCard() {
  if (!found.length) return null;
  const places = [...new Set(found.map((f) => countryName(f.country) || f.server || f.name))];
  return h('div.vpn-found', null,
    h('span.vpn-found-ico', null, icon('download')),
    h('div', null,
      h('b', null, found.length === 1 ? 'A WireGuard file in Downloads' : `${found.length} WireGuard files in Downloads`),
      h('small', null, places.slice(0, 5).join(', ') + (places.length > 5 ? ` and ${places.length - 5} more` : ''))),
    h('button.btn.small.primary', { type: 'button', title: found.map((f) => f.name + '.conf').join('\n'), onclick: () => importFound() }, 'Import'));
}

// To a location ('warp' or one of your files' id), turning it on if it's off (picking one is asking for it).
async function go(id) {
  const s = st || (await wb.invoke('vpn:status').catch(() => null));
  if (!s) return;
  if (id === 'warp') {
    // (WARP: Cloudflare's terms are right there in the popover: going there is agreeing to them)
    if (!s.warpTerms) await set('vpn.warpTerms', true);
    if (s.source !== 'warp') await set('vpn.source', 'warp');
  } else {
    if (s.location !== id) await set('vpn.file', id);
    if (s.source !== 'file') await set('vpn.source', 'file');
  }
  if (!s.on) await set('vpn.on', true);
}

function turn(on) {
  const s = st;
  if (on && s.source === 'file' && !s.files.length) { addFiles({ use: true }); render(); return; }
  // (WARP: turning it on, with Cloudflare's terms shown right there, is agreeing to them)
  if (on && s.source === 'warp' && !s.warpTerms) set('vpn.warpTerms', true);
  set('vpn.on', on);
}

function copyDetails(s) {
  copyText(details(s));
  toast({ text: 'The VPN’s details are copied: no keys in them', iconName: 'check', timeout: 2500 });
}

// The top: where you are (or would be), and the switch.
function hero(s) {
  const k = kind(s);
  const f = chosen(s);
  const w = k === 'on' ? whereSeen(s.seen) : null;
  const code = w ? w.country : f ? codeOf(f) : '';
  const warp = s.location === 'warp';
  let eyebrow, title, sub;
  if (!s.on || !forHere(s)) {
    eyebrow = !s.on ? 'VPN is off' : 'On in private windows only';
    title = warp ? 'Near you' : f ? placeOf(f) : 'No location yet';
    sub = warp ? 'Cloudflare WARP: hides your browsing from this network' : f ? `Turn it on to browse through ${placeOf(f)}` : 'Add a location below';
  } else if (k === 'on') {
    // (no site said where: what it's connected to)
    eyebrow = w ? 'Sites see you in' : 'Connected to';
    title = w ? w.label : nameOf(s);
    sub = [w && s.seen && s.seen.ip, warp ? 'Cloudflare WARP' : f && (f.server || f.name), w ? '' : 'sites didn’t say where'].filter(Boolean).join(' · ');
  } else {
    eyebrow = line(s);
    title = warp ? 'Cloudflare WARP' : f ? placeOf(f) : 'Your WireGuard file';
    sub = s.state === 'stalled' ? 'Connected to its server' : (s.note && s.note !== eyebrow ? s.note : warp ? 'Near you' : f ? f.server || f.name : '');
  }
  return h('div.vpn-hero.' + k, null,
    flagTile(warp && k !== 'on' ? '' : code, 'lg', { icon: icon('location') }),
    h('div.vpn-hero-text', null, h('small.vpn-eyebrow', null, eyebrow), h('b.vpn-title', null, title), sub ? h('small.vpn-sub', null, sub) : null),
    s.available ? toggle(s.on, turn, 'VPN') : null);
}

// Under it: how it's going (connected for, in and out), what's wrong, or that a database disagrees.
function status(s) {
  const k = kind(s);
  if (!s.on || !forHere(s)) return null;
  if (k === 'on') {
    const w = whereSeen(s.seen);
    return h('div.vpn-status', null,
      h('div.vpn-meter', null, h('span.vpn-dot.on'), `Connected ${since(s.since)}`, h('span.vpn-sep'), `${mb(s.rx)} in`, h('span.vpn-sep'), `${mb(s.tx)} out`),
      w && w.others.length
        ? h('p.vpn-note', null, icon('info'), `Not every site agrees: ${w.others.map((o) => `${o.by} puts this address in ${o.label}`).join('; ')}. A site that uses that database will too; another server of this country may not.`)
        : null,
      s.dnsNote ? h('p.vpn-note', null, icon('info'), 'Its own DNS server didn’t answer, so names are looked up with Cloudflare’s and Quad9’s, still through the VPN.') : null);
  }
  if (s.state === 'stalled' || s.state === 'error') {
    const stalled = s.state === 'stalled';
    return h('div.vpn-alert', null,
      h('div.vpn-alert-head', null, h('b', null, stalled ? 'Pages aren’t getting through' : 'Not connected'),
        h('button.link-btn', { type: 'button', title: 'Copy what’s wrong, to report it (no keys in it)', onclick: () => copyDetails(s) }, icon('copy'), 'Copy details')),
      h('p', null, stalled ? troubleText(s.trouble && s.trouble.kind, chosen(s)) + ' Pages wait instead of going around the VPN.' : s.error),
      s.note ? h('small', null, s.note) : null,
      h('div.vpn-alert-btns', null,
        stalled && s.files.length + 1 > 1 ? h('button.btn.small', { type: 'button', onclick: () => { const el = pop && pop.el.querySelector('.vpn-loc:not(.sel)'); if (el) el.focus(); } }, 'Try another location') : null,
        h('button.btn.small', { type: 'button', onclick: () => { set('vpn.on', false).then(() => set('vpn.on', true)); } }, icon('reload'), 'Reconnect')));
  }
  return h('div.vpn-status', null, h('div.vpn-meter', null, h('span.vpn-dot.wait'), line(s)));
}

// One place you can appear: WARP (near you) or one of your files.
function locRow(s, id) {
  const f = id === 'warp' ? null : s.files.find((x) => x.id === id);
  const sel = s.location === id;
  const live = sel && s.on && s.state === 'connected';
  let title, sub, chip = null, tile;
  if (!f) {
    const near = s.warpSeen && whereSeen(s.warpSeen);
    tile = flagTile('', 'sm', { icon: icon('location') });
    title = 'Near you';
    sub = (near ? near.label + ' · ' : '') + 'Cloudflare WARP';
    chip = h('span.vpn-chip.fast', null, 'Fastest');
  } else {
    const w = whereSeen(f.seen);
    tile = flagTile(codeOf(f), 'sm', { guess: f.guessed });
    title = placeOf(f);
    sub = [f.server && f.server !== title ? f.server : f.name, w && w.city].filter(Boolean).join(' · ');
    if (f.probing) chip = h('span.vpn-chip.wait', null, 'Checking…');
    else if (f.problem) chip = h('span.vpn-chip.bad', { title: f.problem }, f.problemKind === 'answer' ? 'No answer' : 'No pages');
    else if (f.ms) chip = h('span.vpn-chip.' + speed(f.ms), { title: 'How long its handshake took when it was tried' }, `${f.ms} ms`);
  }
  const b = h('button.vpn-loc' + (sel ? '.sel' : '') + (live ? '.live' : ''), { type: 'button', role: 'radio', 'aria-checked': String(sel), dataset: { loc: id } },
    tile, h('span.vpn-loc-text', null, h('b', null, title), h('small', null, sub)), chip,
    h('span.vpn-loc-check', { 'aria-hidden': 'true' }, sel ? icon('check') : null));
  b.addEventListener('click', () => { if (!sel || !s.on) go(id); });
  return b;
}

function protonGuide() {
  return h('div.vpn-guide', null,
    h('div.vpn-guide-head', null, h('span.vpn-guide-ico', null, icon('globe')), h('div', null,
      h('b', null, 'Appear in another country, free'),
      h('small', null, 'Proton VPN’s free plan has servers in 10 countries. Bifrost keeps each as a location.'))),
    h('ol', null,
      h('li', null, 'Make a free Proton VPN account and sign in.'),
      h('li', null, 'Go to Downloads → WireGuard configuration.'),
      h('li', null, 'For each country you want, pick the free server with the lowest load, then Create and Download.'),
      h('li', null, 'Bifrost offers to add each file as it downloads. Downloaded them in another browser? Import .conf files, or they show up here from your Downloads folder.')),
    h('button.btn.small.primary', { type: 'button', onclick: () => { pop && pop.close(); T.openUrl(PROTON, { where: 'newtab' }); } }, icon('external'), 'Open Proton VPN’s downloads'));
}

function body() {
  const s = st;
  const t = activeTab();
  const url = t ? t.url : '';
  const host = /^https?:/i.test(url) ? hostOf(url).replace(/^www\./, '') : '';
  const skipped = host && s.bypass.some((b) => host === b || host.endsWith('.' + b));
  return h('div.vpn', null,
    hero(s),
    status(s),
    foundCard(),
    h('div.vpn-sec', null, h('span', null, 'Locations'),
      h('button.link-btn.vpn-import', { type: 'button', title: 'Choose WireGuard (.conf) files, several at once, from Proton VPN or another VPN', onclick: () => addFiles({ use: !s.files.length && s.source === 'file' }) }, icon('import'), 'Import .conf files…')),
    h('div.vpn-locs', { role: 'radiogroup', 'aria-label': 'Locations' },
      locRow(s, 'warp'),
      ...s.files.map((f) => locRow(s, f.id))),
    s.files.length && !guide
      ? h('button.link-btn.vpn-more', { type: 'button', onclick: () => { guide = true; render(); } }, icon('globe'), 'More free countries from Proton VPN')
      : protonGuide(),
    !s.warpTerms
      ? h('p.vpn-terms', null, 'Going to WARP signs this computer up with Cloudflare (no account) and means you agree to ',
        h('a', { href: TERMS, onclick: (e) => { e.preventDefault(); pop && pop.close(); T.openUrl(TERMS, { where: 'newtab' }); } }, 'its terms'), '.')
      : null,
    // This site: through the VPN, or straight (a bank or a school's site that turns VPNs away).
    s.on && host && forHere(s)
      ? h('div.vpn-site', null,
        h('span.vpn-site-ico', null, icon(skipped ? 'globe' : 'vpn')),
        h('div', null, h('b', null, host), h('small', null, skipped ? 'Skips the VPN: goes straight to the site' : 'Goes through the VPN')),
        toggle(!skipped, async (v) => {
          try { st = await wb.invoke('vpn:skip-site', host, !v); render(); if (t) V.reload(t); } catch (e) { toast({ text: plain(e), iconName: 'warn' }); }
        }, `Use the VPN on ${host}`))
      : null,
    h('div.vpn-foot', null,
      h('small', null, s.scope === 'private' ? 'Only private windows go through it.' : 'Only Bifrost goes through it, not your other apps.'),
      h('button.link-btn', { type: 'button', onclick: () => { pop && pop.close(); emit('command', 'openSettings', { section: 'privacy', anchor: 'vpn' }); } }, icon('sliders'), 'Settings')));
}

function render() {
  if (pop && st) pop.el.replaceChildren(body());
}

async function open(anchor) {
  st = await wb.invoke('vpn:status').catch(() => st);
  if (!st) return;
  guide = false;
  found = await wb.invoke('vpn:find-downloads').catch(() => []);
  pop = popover(body(), { anchor, side: 'bottom', align: 'end' }, { className: 'vpn-pop', onClose: () => { pop = null; } });
}

// The toolbar's (and the sidebar's) VPN buttons.
function paint() {
  const k = kind(st);
  for (const b of document.querySelectorAll('[data-tb="vpn"]')) {
    if (b.dataset.vpn !== k) {
      b.dataset.vpn = k;
      b.firstChild.replaceWith(icon(k === 'off' ? 'vpnOff' : 'vpn'));
    }
    b.title = st ? 'VPN: ' + line(st) : 'VPN';
    b.setAttribute('aria-label', b.title);
  }
}

export function state() { return st; }

export function init() {
  wb.on('vpn-state', (s) => {
    const was = kind(st);
    st = s;
    paint();
    render();
    // (it dropped, or stopped carrying pages, while you weren't looking at it)
    const now = kind(st);
    if (was === 'on' && now === 'error') toast({ text: st.state === 'stalled' ? 'Pages aren’t getting through the VPN. They wait: nothing goes around it.' : 'The VPN isn’t connected. Pages wait for it: nothing goes around it.', iconName: 'warn', timeout: 5000 });
  });
  // A WireGuard file just downloaded (from Proton VPN's downloads page, say): one of your locations?
  wb.on('vpn-offer', (o) => {
    const name = countryName(o.country) || o.server || o.name;
    const add = (use) => wb.invoke('vpn:add-downloaded', o.path, use).then((r) => reportAdded(r, { offerUse: false })).catch((e) => toast({ text: plain(e), iconName: 'warn' }));
    toast({ text: `${o.name}.conf is a WireGuard file${o.server ? ' for ' + o.server : ''}. Add ${name} to the VPN’s locations?`, iconName: 'vpn', timeout: 20000,
      actions: [{ label: 'Add', action: () => add(false) }, { label: 'Add and go there', action: () => add(true) }] });
  });
  on('vpn-popover', (anchor) => open(anchor));
  // (buttons made later: a toolbar laid out again)
  on('toolbar-built', paint);
  // (the active tab changed: its site's row)
  on('active', () => render());
  wb.invoke('vpn:status').then((s) => { st = s; paint(); }).catch(() => {});
  // (how long it's been connected, while the popover's open)
  setInterval(() => { if (pop && st && st.state === 'connected') render(); }, 30000);
}
