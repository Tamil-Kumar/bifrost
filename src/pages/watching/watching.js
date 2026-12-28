// Bifrost — the pages you watch (main/watch.js): what each says now, what's changed on it and when, and looking now, pausing,
// changing or stopping it. What's changed since you last saw it comes first.
import { boot, wb, h, icon, get, set, faviconEl, showMenu, promptDialog, toast, copyLink, openUrl, command, timeAgo } from '/_/common/page.js';
import { W, change, needs, pickable, wants } from '/_/common/watch-box.js';

let list = [], box, all, off;
const opened = new Set();       // the ones whose earlier changes are shown
const past = new Map();         // id -> its changes
const fresh = new Map();        // id -> since when what's changed was new to you: it stays marked while you read

const day = (ts) => { const a = new Date(ts), b = new Date(), d = Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()) - new Date(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5); return d === 0 ? 'Today' : d === 1 ? 'Yesterday' : a.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: a.getFullYear() === b.getFullYear() ? undefined : 'numeric' }); };
const when = (ts) => `${day(ts)}, ${new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
const call = (what, ...a) => wb.invoke('watch:' + what, ...a).catch((e) => { toast({ text: e.message, iconName: 'warn' }); return null; });
const low = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const wrong = (w) => (!w.paused && w.state !== 'ok' && W.WHY[w.state]) || null;

async function lookNow(w) {
  const r = await call('now', w.id);
  if (!r || r.changed) return;
  const bad = r.state !== 'ok' && W.WHY[r.state];
  toast({ text: bad ? bad.filter(Boolean).join('. ') : 'Nothing’s changed', iconName: bad ? 'warn' : 'check', timeout: 3500 });
}
async function lookAll() {
  all.disabled = true;
  let n = 0;
  for (const w of list.filter((x) => !x.paused && x.every !== 0)) { const r = await wb.invoke('watch:now', w.id).catch(() => null); if (r && r.changed) n++; }
  all.disabled = false;
  toast({ text: n ? `${n === 1 ? 'One has' : `${n} have`} changed` : 'Nothing’s changed', iconName: n ? 'bell' : 'check', timeout: 3000 });
}
async function stop(w) {
  if (!await call('remove', w.id)) return;
  toast({ text: `Stopped watching ${W.clip(w.title, 50)}`, iconName: 'bell', timeout: 8000, actions: [{ label: 'Undo', action: () => call('undo', w.id) }] });
}
async function rename(w) {
  const name = await promptDialog({ title: 'What to call it', value: w.title, ok: 'Save' });
  if (name) call('set', w.id, { title: name });
}
async function ignore(w, c) {
  if (!await call('ignore', w.id, c.id)) return;
  toast({ text: 'You won’t be told about that part of the page again', iconName: 'bellOff', timeout: 4000 });
  load(w);
}

// How it's doing, and when it was last looked at.
function doing(w) {
  if (w.paused) return 'Paused.';
  if (w.busy) return 'Looking…';
  const bad = wrong(w);
  if (bad) return bad.filter(Boolean).join('. ').replace(/([^.])$/, '$1.');
  if (w.every === 0) return 'Watched in its tab, as it happens.';
  return `Looks ${low(W.everyText(w.every))}, last ${timeAgo(w.looked)}.${w.often ? ' Something on it is different every time: a part of it may be enough to watch.' : ''}`;
}

function changeRow(w, c) {
  const isNew = fresh.has(w.id) && c.time >= fresh.get(w.id);
  const go = () => call('open', w.id, c.id);
  return h('div.wa-change' + (isNew ? '.new' : ''), { role: 'button', tabIndex: 0, title: 'Show it on the page', dataset: { id: c.id }, onclick: go, onkeydown: (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); go(); } } },
    h('div.wl-news' + (isNew ? '.new' : ''), null, c.text.map((t) => h('div', null, t))),
    h('time', { dateTime: new Date(c.time).toISOString() }, when(c.time)),
    w.kind === 'page' && c.type === 'any' ? h('button.icon-btn', { type: 'button', title: 'Don’t tell me about this again', 'aria-label': 'Don’t tell me about this again', onclick: (e) => { e.stopPropagation(); ignore(w, c); } }, icon('bellOff')) : null);
}

function card(w) {
  const bad = needs(w), known = past.get(w.id) || (w.last ? [w.last] : []), more = opened.has(w.id);
  // (all that's new to you; else the last one, till you ask for the rest)
  const shown = more ? known : known.filter((c, i) => i === 0 || (i < 5 && fresh.has(w.id) && c.time >= fresh.get(w.id))), rest = Math.max(w.many, known.length) - shown.length;
  const nums = more && w.kind === 'part' ? known.filter((c) => c.v != null) : [];
  const least = nums.length > 2 ? nums.reduce((a, b) => (b.v < a.v ? b : a)) : null;
  const whole = w.kind !== 'part';
  return h('article.wa' + (bad ? '.bad' : '') + (w.paused ? '.paused' : '') + (whole ? '.whole' : ''), { dataset: { id: w.id }, 'aria-label': w.title },
    h('div.wa-top', null, faviconEl(w.url, '', icon, 'fav', { hi: true }),
      h('div.wa-main', null,
        h('a.wa-title', { href: w.url, title: w.url, onclick: (e) => { e.preventDefault(); call('open', w.id, 0); } }, w.title),
        whole ? null : h('div.wa-now' + (w.now ? '' : '.none'), null, w.now || (w.picture ? 'A picture on it' : 'It isn’t on the page now')),
        h('div.wa-sub', { title: w.next > Date.now() && !w.paused ? `Next look: ${when(w.next)}` : null }, `${wants(w)}${w.kind === 'page' && (!w.want || w.want.type === 'any') ? ' on it' : ''}. `, h('span.wa-doing', null, doing(w)))),
      h('div.wa-do', null,
        pickable(w) ? h('button.btn.small', { type: 'button', onclick: () => command('watchPage', { again: w.id }) }, pickable(w)) : bad ? h('button.btn.small', { type: 'button', onclick: () => call('open', w.id, 0) }, 'Open it') : null,
        h('button.btn.small', { type: 'button', disabled: w.busy, onclick: () => lookNow(w) }, 'Look now'),
        h('button.btn.small', { type: 'button', onclick: (e) => change(w, e.currentTarget) }, 'Change…'),
        h('button.icon-btn', { type: 'button', title: 'More', 'aria-label': 'More', onclick: (e) => showMenu([
          { label: w.paused ? 'Go on watching' : 'Pause', icon: w.paused ? 'play' : 'pause', action: () => call('set', w.id, { paused: !w.paused }) },
          { label: 'Rename…', icon: 'edit', action: () => rename(w) },
          { label: 'Copy page address', icon: 'link', action: () => copyLink(w.url) },
          w.quiet ? { label: `Count what’s been left out again (${w.quiet})`, icon: 'eye', action: () => call('set', w.id, { noise: null }) } : null,
          '-',
          { label: 'Stop watching', icon: 'trash', action: () => stop(w) },
        ].filter(Boolean), { anchor: e.currentTarget, side: 'bottom', align: 'end' }) }, icon('dotsH')))),
    known.length ? h('div.wa-past', null,
      least ? h('p.wa-low', null, `Lowest: ${least.text[0].split('→').pop().replace(/\s*\(.*$/, '').trim()}, ${low(day(least.time))}`) : null,
      shown.map((c) => changeRow(w, c)),
      rest > 0 || more ? h('button.link-btn.wa-more', { type: 'button', 'aria-expanded': String(more), onclick: () => { if (more) { opened.delete(w.id); fresh.delete(w.id); draw(); } else { opened.add(w.id); load(w); } } }, icon(more ? 'chevronUp' : 'chevronDown'), more ? 'Only the last one' : `${rest} earlier`) : null) : null);
}

async function load(w) { const got = await call('changes', w.id); if (got) past.set(w.id, got); draw(); }

const empty = () => h('div.empty-state', null, icon('bell'), h('div', null, 'Nothing’s being watched yet'),
  h('p.wa-how', null, 'Right-click what you’re waiting for on a page (a price, a grade, “Sold out”, the next round) and choose ', h('b', null, 'Tell me when this changes'), '. Bifrost looks at the page every so often while it’s open, and notifies you.'));

function draw() {
  const news = (w) => fresh.has(w.id) || w.unseen > 0;
  const order = list.slice().sort((a, b) => news(b) - news(a) || needs(b) - needs(a) || ((b.last && b.last.time) || b.created) - ((a.last && a.last.time) || a.created));
  const looks = get('watching.enabled') !== false;
  all.hidden = !looks || !list.some((w) => !w.paused && w.every !== 0);
  off.hidden = looks || !list.length;
  // (what you're in the middle of stays: a button of a card with the keyboard on it)
  const at = document.activeElement && document.activeElement.closest('.wa'), id = at && at.dataset.id, n = at ? [...at.querySelectorAll('button, a, [tabindex]')].indexOf(document.activeElement) : -1;
  box.replaceChildren(...(list.length ? order.map(card) : [empty()]));
  if (id) { const back = box.querySelector(`.wa[data-id="${id}"]`), to = back && back.querySelectorAll('button, a, [tabindex]')[n]; if (to) to.focus({ preventScroll: true }); }
}
function take(next) {
  const was = new Map(list.map((w) => [w.id, w]));
  list = Array.isArray(next) ? next : [];
  for (const w of list) {
    const old = was.get(w.id), other = (old && old.last ? old.last.id : 0) !== (w.last ? w.last.id : 0);
    if (w.unseen) fresh.set(w.id, Math.min(fresh.get(w.id) || Infinity, w.unseenFrom || (w.last ? w.last.time : Infinity)));
    else if (document.hidden) fresh.delete(w.id);   // (seen elsewhere since)
    if (other) past.delete(w.id);
    if ((other || !past.has(w.id)) && w.last && (opened.has(w.id) || w.unseen > 1)) load(w);
  }
  draw();
  seen();
}
// (on screen for a moment: you've seen it)
let soon = 0;
function seen() {
  clearTimeout(soon);
  if (document.hidden || !list.some((w) => w.unseen)) return;
  soon = setTimeout(async () => { if (!document.hidden && !await call('seen', 'all')) soon = setTimeout(seen, 4000); }, 1500);
}

await boot({ title: 'Watching', lit: '.wa', onSettings: (path) => { if (!path || path.startsWith('watching')) draw(); } });
all = h('button.btn', { type: 'button', hidden: true, onclick: lookAll }, icon('reload'), 'Look at all of them');
off = h('div.wa-off', { role: 'status', hidden: true }, icon('bellOff'), h('span', null, 'Bifrost isn’t looking at any of these now.'), h('button.btn.small', { type: 'button', onclick: () => set('watching.enabled', true) }, 'Turn it back on'));
box = h('div.was');
document.body.append(h('div.pg', null, h('header.pg-head', null, h('h1.pg-title', null, h('span.pg-ico', null, icon('bell')), 'Watching'), h('div.pg-spacer'), all,
  h('button.icon-btn', { type: 'button', title: 'Settings for this', 'aria-label': 'Settings for this', onclick: () => openUrl('bifrost://settings/#watching', {}) }, icon('sliders'))), off, box));
take(await wb.invoke('watch:list').catch(() => []));
wb.on('watches', take);
for (const type of ['focus', 'visibilitychange']) window.addEventListener(type, seen);
setInterval(() => { if (!document.hidden && !document.querySelector('.popover')) draw(); }, 30e3);
