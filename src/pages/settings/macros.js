// Bifrost — Settings: macros (one key, or a word in the launcher, for several things one after another; ui/js/macros.js runs
// them). Each is a row that opens to its name, its key and its steps, which can be moved, taken out and added.
import { h, icon, get, set, toast, command, wb, confirmDialog } from '/_/common/page.js';
import { animate } from '/_/common/util.js';

const D = window.WBDefaults;
const KINDS = {
  space: ['Go to a space', 'layers', () => ({ do: 'space', name: '' })],
  open: ['Open pages', 'globe', () => ({ do: 'open', urls: [] })],
  split: ['Put them side by side', 'split', () => ({ do: 'split', count: 2 })],
  group: ['Put them in a group', 'folder', () => ({ do: 'group', name: '' })],
  command: ['Do something', 'bolt', () => ({ do: 'command', id: 'toggleSidebar' })],
};
const copy = (x) => JSON.parse(JSON.stringify(x));
// (what you've just changed counts before it's saved: leaving a field by pressing a button changes both, one right after the other)
let unsaved = null;
// (one that came in from a file may not have all its parts)
const all = () => (unsaved || get('macros') || []).filter((m) => m && m.id).map((m) => (m.name && Array.isArray(m.steps) ? m : Object.assign({}, m, { name: m.name || 'Untitled', steps: Array.isArray(m.steps) ? m.steps : [] })));
function keepAll(list) {
  unsaved = list;
  return set('macros', list).catch((e) => toast({ text: e.message, iconName: 'warn' })).finally(() => setTimeout(() => { if (unsaved === list) unsaved = null; }, 600));   // (the page hears of its own change a moment later)
}

function says(m) {
  const out = [];
  for (const s of m.steps || []) {
    if (s.do === 'space' && s.name) out.push(`goes to ${s.name}`);
    else if (s.do === 'open' && (s.urls || []).length) out.push(s.urls.length === 1 ? 'opens a page' : `opens ${s.urls.length} pages`);
    else if (s.do === 'split') out.push(`puts ${s.count || 2} side by side`);
    else if (s.do === 'group') out.push(s.name ? `groups them as ${s.name}` : 'groups them');
    else if (s.do === 'command') { const c = D.COMMANDS.find((x) => x.id === s.id); if (c) out.push(c.title.toLowerCase()); }
  }
  const t = out.join(', ');
  return t ? t[0].toUpperCase() + t.slice(1) : 'No steps yet';
}

export function macrosEditor() {
  const box = h('div.mc');
  let open = null, recording = null, spaces = [];
  const change = (id, fn) => { const list = copy(all()), m = list.find((x) => x.id === id); if (!m) return Promise.resolve(); fn(m); return keepAll(list); };
  wb.invoke('macros:spaces').then((l) => { spaces = Array.isArray(l) ? l : []; }).catch(() => {});

  // ---- the key
  function record(m, btn) {
    if (recording) recording();
    btn.classList.add('recording');
    btn.textContent = 'Press keys…';
    wb.send('kbd:capture', true);
    const stop = () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('blur', stop); wb.send('kbd:capture', false); recording = null; draw(); };
    const onKey = (e) => {
      e.preventDefault(); e.stopPropagation();
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
      if (e.key === 'Escape') { stop(); return; }
      const c = D.eventToChord(e);
      if (!c.code) return;
      if (!c.ctrl && !c.alt && !c.meta && !/^F\d+$/.test(c.code)) { toast({ text: D.isMac() ? 'Use ⌘, ⌃ or ⌥ (with ⇧ if you like), or a function key' : 'Use Ctrl or Alt (with Shift if you like), or a function key', iconName: 'keyboard', timeout: 2400 }); return; }
      const acc = [c.ctrl && 'Ctrl', c.alt && 'Alt', c.shift && 'Shift', c.meta && 'Meta', c.code.replace(/^Key/, '').replace(/^Digit/, '')].filter(Boolean).join('+');
      const label = D.chordToString(c), map = D.shortcutMap({ keyboard: get('keyboard'), macros: get('macros') });
      const other = Object.keys(map).find((id) => id !== 'macro:' + m.id && (map[id] || []).some((a) => { const p = D.parseAccelerator(a); return p && D.chordToString(p) === label; }));
      if (other) { const cmd = D.COMMANDS.find((x) => x.id === other), mc = all().find((x) => 'macro:' + x.id === other); toast({ text: `${label} is taken: “${cmd ? cmd.title : mc ? mc.name : other}”`, iconName: 'warn', timeout: 4000 }); return; }
      window.removeEventListener('keydown', onKey, true);
      change(m.id, (x) => { x.keys = [acc]; }).then(stop);
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('blur', stop);
    recording = stop;
  }

  // ---- one step
  function stepEl(m, s, i) {
    const [label, ic] = KINDS[s.do] || ['', 'info'];
    const edit = (fn) => change(m.id, (x) => fn(x.steps[i]));
    const last = m.steps.length - 1;
    let body = null;
    if (s.do === 'space') {
      const list = h('datalist', { id: `mc-spaces-${m.id}-${i}` }, spaces.map((n) => h('option', { value: n })));
      const f = h('input.field', { type: 'text', value: s.name || '', placeholder: 'The space’s name', 'aria-label': 'Space', list: list.id });
      f.addEventListener('change', () => edit((x) => { x.name = f.value.trim(); }));
      body = [f, list];
    } else if (s.do === 'open') {
      const f = h('textarea.field.mc-urls', { rows: Math.max(2, Math.min(8, (s.urls || []).length + 1)), spellcheck: 'false', placeholder: 'tabroom.com\nclaude.ai', 'aria-label': 'Pages, one on each line' });
      f.value = (s.urls || []).join('\n');
      f.addEventListener('input', () => { f.rows = Math.max(2, Math.min(8, f.value.split('\n').length + 1)); });
      f.addEventListener('change', () => edit((x) => { x.urls = f.value.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 40); }));
      body = [f];
    } else if (s.do === 'split') {
      const f = h('select.field', { 'aria-label': 'How many side by side' }, [2, 3, 4].map((n) => h('option', { value: n }, `The last ${n}`)));
      f.value = String(s.count || 2);
      f.addEventListener('change', () => edit((x) => { x.count = Number(f.value); }));
      body = [f];
    } else if (s.do === 'group') {
      const f = h('input.field', { type: 'text', value: s.name || '', placeholder: 'The group’s name', 'aria-label': 'Group' });
      f.addEventListener('change', () => edit((x) => { x.name = f.value.trim(); }));
      body = [f];
    } else if (s.do === 'command') {
      const cats = new Map();
      for (const c of D.COMMANDS) { if (!cats.has(c.category)) cats.set(c.category, []); cats.get(c.category).push(c); }
      const f = h('select.field.mc-cmd', { 'aria-label': 'What to do' }, [...cats].map(([cat, list]) => h('optgroup', { label: cat }, list.map((c) => h('option', { value: c.id }, c.title)))));
      f.value = s.id;
      f.addEventListener('change', () => edit((x) => { if (f.value) x.id = f.value; }));
      body = [f];
    }
    const move = (d) => change(m.id, (x) => { const [a] = x.steps.splice(i, 1); x.steps.splice(i + d, 0, a); }).then(draw);
    return h('li.mc-step', null, h('span.mc-ico', null, icon(ic)), h('span.mc-what', null, label), h('div.mc-body', null, body),
      h('div.mc-ctl', null,
        h('button.icon-btn', { type: 'button', title: 'Earlier', 'aria-label': `${label}: earlier`, disabled: i === 0, onclick: () => move(-1) }, icon('chevronUp')),
        h('button.icon-btn', { type: 'button', title: 'Later', 'aria-label': `${label}: later`, disabled: i === last, onclick: () => move(1) }, icon('chevronDown')),
        h('button.icon-btn', { type: 'button', title: 'Take it out', 'aria-label': `Take out: ${label}`, onclick: () => change(m.id, (x) => { x.steps.splice(i, 1); }).then(draw) }, icon('close'))));
  }

  // ---- one macro
  function macroEl(m) {
    const on = open === m.id;
    const key = (m.keys || [])[0], parsed = key && D.parseAccelerator(key);
    const chip = parsed ? h('span.kb-chip', null, D.chordToString(parsed), on ? h('button', { type: 'button', title: 'Remove', onclick: () => change(m.id, (x) => { x.keys = []; }).then(draw) }, icon('close')) : null) : null;
    const head = h('div.mc-head', null,
      h('button.mc-open', { type: 'button', 'aria-expanded': String(on), onclick: () => { open = on ? null : m.id; draw(); } }, h('span.mc-ico', null, icon('macro')), h('span.mc-name', null, h('b', null, m.name), h('small', null, says(m)))),
      on ? null : chip,
      h('button.btn.small', { type: 'button', title: 'Run it now', onclick: () => command('macro:' + m.id) }, icon('play'), 'Run'));
    if (!on) return h('div.mc-item', { dataset: { id: m.id } }, head);
    const name = h('input.field', { type: 'text', value: m.name || '', placeholder: 'A name to type in the launcher', 'aria-label': 'Name' });
    name.addEventListener('change', () => { const v = name.value.trim(); if (v) change(m.id, (x) => { x.name = v; }).then(draw); else name.value = m.name; });
    const rec = h('button.kb-add', { type: 'button' }, parsed ? 'Change' : '+ Add a key');
    rec.addEventListener('click', () => record(m, rec));
    const add = h('div.mc-add', null, Object.entries(KINDS).map(([k, [label, ic, make]]) => h('button.btn.small', { type: 'button', onclick: () => change(m.id, (x) => { x.steps.push(make()); }).then(() => { draw(); const f = box.querySelector(`[data-id="${m.id}"] .mc-step:last-child :is(.field)`); if (f) f.focus(); }) }, icon(ic), label)));
    return h('div.mc-item.open', { dataset: { id: m.id } }, head, h('div.mc-edit', null,
      h('div.mc-line', null, h('label', null, 'Name'), name),
      h('div.mc-line', null, h('label', null, 'Key'), h('div.kb-keys', null, chip, rec)),
      m.steps.length ? h('ol.mc-steps', null, m.steps.map((s, i) => stepEl(m, s, i))) : h('p.muted.small', null, 'Add what it does, in order. “Them” is the pages it has opened.'),
      add,
      h('div.mc-foot', null, h('button.btn.small.danger-text', { type: 'button', onclick: async () => { if ((m.steps || []).length && !await confirmDialog(`Delete the macro “${m.name}”?`, { ok: 'Delete' })) return; keepAll(copy(all()).filter((x) => x.id !== m.id)).then(() => { open = null; draw(); }); } }, icon('trash'), 'Delete'))));
  }

  function draw() {
    const list = all();
    const make = async () => {
      const id = Math.random().toString(36).slice(2, 10);
      let name = 'New macro', n = 2;
      while (list.some((m) => m.name === name)) name = `New macro ${n++}`;
      await keepAll(copy(all()).concat({ id, name, keys: [], steps: [] }));
      open = id; draw();
      const f = box.querySelector(`[data-id="${id}"] .mc-line .field`);
      if (f) { f.focus(); f.select(); }
    };
    box.replaceChildren(
      list.length ? h('div.mc-list', null, list.map(macroEl)) : h('p.muted.mc-none', null, 'None yet. The quickest way to one: open the pages you want, side by side if you like, and press “From what’s open”.'),
      h('div.btn-row', null,
        h('button.btn', { type: 'button', onclick: async () => { await command('macroFromSpace'); } }, icon('layers'), 'From what’s open'),
        h('button.btn', { type: 'button', onclick: make }, icon('plus'), 'New macro')));
  }
  draw();
  let had = JSON.stringify(all().map((m) => m.id));
  return { el: box, update: () => {
    if (recording || box.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
    const now = JSON.stringify(all().map((m) => m.id));
    draw();
    if (now !== had) { had = now; const el = box.querySelector('.mc-item:last-child'); if (el) animate(el, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 180 }, 'internalPages'); }
  } };
}
