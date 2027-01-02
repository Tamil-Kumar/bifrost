// What's a Mac's own in Bifrost: its shortcuts and their names (shared/defaults.js), the menu bar (main/menubar.js), and where
// its updates are and which one starts (main/newer.js).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Module, { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const D = require(path.join(ROOT, 'src', 'shared', 'defaults.js'));
const LS = require(path.join(ROOT, 'src', 'shared', 'launcher-settings.js'));
const load = Module._load;
Module._load = (id, ...a) => (id === 'electron' ? { app: {}, Menu: {}, BrowserWindow: { getFocusedWindow: () => null } } : load(id, ...a));
const ctx = require(path.join(ROOT, 'src', 'main', 'context.js'));
const B = require(path.join(ROOT, 'src', 'main', 'menubar.js'));
const N = require(path.join(ROOT, 'src', 'main', 'newer.js'));

let pass = 0, fail = 0;
function check(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + e.message); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const key = (code, mods = '') => ({ code, metaKey: mods.includes('c'), ctrlKey: mods.includes('m'), altKey: mods.includes('a'), shiftKey: mods.includes('s') });   // c: Command, m: Control
const ran = (e, settings = {}) => D.findCommand(D.compileShortcuts(settings), e);

D.asMac(false);
check('elsewhere nothing of it applies', () => {
  assert(ran({ code: 'KeyT', ctrlKey: true }) === 'newTab' && ran({ code: 'KeyT', metaKey: true }) === null, 'Ctrl+T');
  assert(D.keyText('Ctrl+T opens the launcher') === 'Ctrl+T opens the launcher' && D.accText('Ctrl+Shift+T') === 'Ctrl+Shift+T', 'names');
  assert(LS.keysFor(D.DEFAULTS.launcher, 'next') === D.DEFAULTS.launcher.keys.next, 'the launcher’s keys');
});

D.asMac(true);
check('Command does what Ctrl does elsewhere; the Mac’s own shortcuts where it has its own', () => {
  const want = { newTab: key('KeyT', 'c'), closeTab: key('KeyW', 'c'), reopenTab: key('KeyT', 'cs'), nextTab: key('Tab', 'm'), prevTab: key('Tab', 'ms'), launcher: key('KeyK', 'c'), back: key('BracketLeft', 'c'),
    forward: key('ArrowRight', 'c'), reload: key('KeyR', 'c'), readerMode: key('KeyR', 'ca'), fullscreen: key('KeyF', 'cm'), toggleSidebar: key('KeyS', 'cm'), openSettings: key('Comma', 'c'), zoomIn: key('Equal', 'c'), devtools: key('KeyI', 'ca'),
    workspace2: key('Digit2', 'm'), tab2: key('Digit2', 'c'), savePage: key('KeyS', 'c'), screenshot: key('KeyS', 'cs'), newPrivateWindow: key('KeyN', 'cs') };
  for (const [id, e] of Object.entries(want)) assert(ran(e) === id, `${id}: ${ran(e)}`);
  for (const e of [key('KeyT', 'm'), key('KeyQ', 'c'), key('KeyH', 'c'), key('KeyM', 'c'), key('Tab', 'c')]) assert(ran(e) === null, 'takes ' + JSON.stringify(e));
});
check('no shortcut does two things', () => {
  const seen = new Map();
  for (const [id, l] of Object.entries(D.shortcutMap({}))) for (const a of l) { const k = D.accText(a); assert(!seen.has(k), `${k}: ${seen.get(k)} and ${id}`); seen.set(k, id); }
});
check('a shortcut of yours set on another computer is the same one here, with Command for Ctrl', () => {
  const s = { keyboard: { shortcuts: { readerMode: ['Ctrl+Alt+J'], zap: ['Alt+Z'] } } };
  assert(ran(key('KeyJ', 'ca'), s) === 'readerMode' && ran(key('KeyZ', 'a'), s) === 'zap' && ran(key('KeyR', 'ca'), s) === null, 'not the same');
  const e = D.chordToEvent(D.parseAccelerator('Ctrl+Meta+F'));
  assert(e.ctrl && e.meta && !e.alt && D.chordToEvent(D.parseAccelerator('Ctrl+T')).meta, JSON.stringify(e));
});
check('their names, alone and in sentences', () => {
  for (const [a, b] of [['Ctrl+Shift+T', '⇧⌘T'], ['Ctrl+Meta+F', '⌃⌘F'], ['Meta+Shift+Tab', '⌃⇧⇥'], ['Ctrl+Shift+Equal', '⌘+'], ['Ctrl+Alt+Right', '⌥⌘→'], ['F5', 'F5']]) assert(D.accText(a) === b, `${a}: ${D.accText(a)}`);
  for (const [a, b] of [['Ctrl+T opens the launcher', '⌘T opens the launcher'], ['Hold Ctrl and press Tab; a quick Ctrl+Tab still just switches', 'Hold Control and press Tab; a quick ⌃⇥ still just switches'], ['Ctrl+click or middle-click a link', '⌘-click or middle-click a link'],
    ['Shift+Enter', '⇧↩'], ['Alt+1–9', '⌥1–9'], ['Close the launcher', 'Close the launcher']]) assert(D.keyText(a) === b, `${a}: ${D.keyText(a)}`);
});
check('the launcher: down and up with the Control key, unless you’ve set your own', () => {
  const m = LS.keyMatcher(D.DEFAULTS.launcher), at = (e) => (m(e) || {}).act;
  assert(LS.keysFor(D.DEFAULTS.launcher, 'next').includes('Meta+N') && !LS.keysFor(D.DEFAULTS.launcher, 'next').includes('Ctrl+N'), JSON.stringify(LS.keysFor(D.DEFAULTS.launcher, 'next')));
  assert(at(key('KeyN', 'm')) === 'next' && at(key('KeyP', 'm')) === 'prev' && at(key('ArrowDown')) === 'next' && !at(key('KeyN', 'c')), 'the matcher');
  const own = { ...D.DEFAULTS.launcher, keys: { ...D.DEFAULTS.launcher.keys, next: ['Ctrl+D'] } };
  assert(LS.keysFor(own, 'next').join() === 'Ctrl+D', 'not yours');
});

// The menu bar: every command with a shortcut is in it, each shortcut once.
const menus = (settings) => { ctx.settings = { get: () => settings }; const all = []; const walk = (l, at) => { for (const i of l) { if (i.submenu) walk(i.submenu, at + i.label + ' › '); else all.push({ ...i, at: at + (i.label || i.role || '') }); } }; walk(B.template(), ''); return all; };
check('the menu bar has every shortcut, once', () => {
  const s = JSON.parse(JSON.stringify(D.DEFAULTS)), all = menus(s), seen = new Map();
  for (const i of all) if (i.accelerator && !(i.visible === false && i.acceleratorWorksWhenHidden === false)) { assert(!seen.has(i.accelerator), `${i.accelerator}: ${seen.get(i.accelerator)} and ${i.at}`); seen.set(i.accelerator, i.at); }
  for (const [id, l] of Object.entries(D.shortcutMap(s))) for (const a of l) if (!/^Browser/.test(a)) assert(seen.has(B.menuKey(a)), `${id} (${a}, ${B.menuKey(a)}) isn’t in it`);
  const shown = (label) => all.find((i) => i.label === label);
  assert(shown('New Tab').accelerator === 'Command+T' && shown('Zoom In').accelerator === 'Command+Plus' && shown('Back').accelerator === 'Command+[' && shown('Bookmarks Bar').checked === !!s.appearance.showBookmarksBar, 'what’s shown');
  assert(all.filter((i) => i.visible === false).length > 30 && all.every((i) => i.visible !== false || i.accelerator), 'the ones that don’t show');
});
check('and your own, a macro’s too', () => {
  const s = JSON.parse(JSON.stringify(D.DEFAULTS));
  s.keyboard.shortcuts = { newTab: ['Ctrl+Alt+T', 'F7'], cycleTheme: ['Meta+Alt+Slash'], print: [] };
  s.macros = [{ id: 'm1', name: 'Debate', keys: ['Ctrl+Alt+D'], steps: [] }];
  const all = menus(s), by = (a) => all.filter((i) => i.accelerator === a);
  assert(by('Command+Alt+T')[0].label === 'New Tab' && by('F7').length === 1 && !by('Command+T').length && by('Control+Alt+/').length === 1 && by('Command+Alt+D').length === 1 && !by('Command+P').length, 'not yours');
  assert(!B.has('Ctrl+MediaPlayPause') && !B.has('BrowserBack') && B.has('Ctrl+Left'), 'what a menu can’t take');
});

// The versions beside the profile.
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'bifrost-newer-'));
const put = (v, { runtime = '44.0.0+wvcus', whole = true } = {}) => { const d = path.join(T, v); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'package.json'), JSON.stringify({ version: v, engines: { electron: runtime } })); if (whole) fs.writeFileSync(path.join(d, N.MARK), '{}'); return d; };
check('an update’s files: the newest whole one for this Electron starts, if it’s newer', () => {
  assert(N.pick(path.join(T, 'none'), '0.61.0', '44.0.0+wvcus') === null, 'from nothing');
  put('0.61.1'); put('0.61.10'); put('0.62.0', { whole: false }); put('0.70.0', { runtime: '45.0.0+wvcus' });
  const v = N.pick(T, '0.61.0', '44.0.0+wvcus');
  assert(v && v.version === '0.61.10' && v.dir === path.join(T, '0.61.10'), JSON.stringify(v));
  assert(N.pick(T, '0.61.10', '44.0.0+wvcus') === null && N.pick(T, '0.61.0', '45.0.0+wvcus').version === '0.70.0', 'the wrong one');
});
check('and the ones it has no more use for go', () => {
  N.tidy(T, '0.61.10', path.join(T, '0.61.10'));
  assert(fs.readdirSync(T).sort().join() === '0.61.10,0.70.0', fs.readdirSync(T).join());
});
fs.rmSync(T, { recursive: true, force: true });

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
