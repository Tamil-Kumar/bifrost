// Settings saved by older versions (src/main/settings.js, migrate): what changes when 0.22 first reads them,
// and what doesn't.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { Settings } = require(ROOT + '/src/main/settings.js');
const { DEFAULTS, clone } = require(ROOT + '/src/shared/defaults.js');

let pass = 0, fail = 0;
function check(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + (e && e.message || e)); }
}
function assert(c, m) { if (!c) throw new Error(m || 'assertion failed'); }

// A profile whose settings.json is `saved`; returns the settings as 0.22 sees them.
function load(saved) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-settings-'));
  if (saved) fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify(saved));
  const s = new Settings(dir);
  return s.get();
}
// Settings as 0.21 saved them: the whole object, with 0.21's defaults.
function old021(patch = {}) {
  const o = clone(DEFAULTS);
  delete o.settingsVersion;
  o.appearance.webTheme = 'system';
  o.keyboard.vim.enabled = true;
  o.keyboard.vim.excludedSites = ['mail.google.com', 'docs.google.com', 'www.figma.com'];
  for (const [k, v] of Object.entries(patch)) {
    const parts = k.split('.'); let cur = o;
    while (parts.length > 1) cur = cur[parts.shift()];
    cur[parts[0]] = v;
  }
  return o;
}

console.log('settings migrations');
check('a new profile gets the defaults (websites light where dark mode is off, Vim keys off)', () => {
  const s = load(null);
  assert(s.appearance.webTheme === 'browser', s.appearance.webTheme);
  assert(s.keyboard.vim.enabled === false);
});
check('0.21’s untouched “websites like the computer” becomes “like Bifrost’s theme”', () => {
  assert(load(old021()).appearance.webTheme === 'browser');
});
check('a dark choice for websites is kept; “Light” is the default now (websites light where dark mode is off)', () => {
  assert(load(old021({ 'appearance.webTheme': 'dark' })).appearance.webTheme === 'dark');
  assert(load(old021({ 'appearance.webTheme': 'light' })).appearance.webTheme === 'browser');
  const o = clone(DEFAULTS);
  o.settingsVersion = 6;
  o.appearance.webTheme = 'light';
  assert(load(o).appearance.webTheme === 'browser', '0.46’s Light');
  o.appearance.webTheme = 'system';
  assert(load(o).appearance.webTheme === 'system', '0.46’s Like your computer');
});
check('untouched Vim keys go off, and YouTube and other sites with their own keys are excluded', () => {
  const s = load(old021());
  assert(s.keyboard.vim.enabled === false);
  assert(s.keyboard.vim.excludedSites.includes('youtube.com'));
  assert(s.keyboard.vim.excludedSites.includes('mail.google.com'));
});
check('Vim keys set up by hand stay on', () => {
  const s = load(old021({ 'keyboard.vim.scrollStep': 120 }));
  assert(s.keyboard.vim.enabled === true);
});
check('it runs once: choosing “like the computer” again after 0.22 sticks', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-settings-'));
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify(old021()));
  const a = new Settings(dir);
  a.set('appearance.webTheme', 'system');
  a.saveNow();
  const b = new Settings(dir);
  assert(b.get('appearance.webTheme') === 'system', b.get('appearance.webTheme'));
});
check('0.24.4’s Enter and Shift+Enter settings carry over to the launcher’s Enter table', () => {
  const o = clone(DEFAULTS);
  o.settingsVersion = 3;
  delete o.launcher.open;
  Object.assign(o.launcher, { enterAction: 'newtab', shiftEnterAction: 'current' });
  const s = load(o);
  assert(s.launcher.open.enter === 'newtab' && s.launcher.open.shift === 'current', JSON.stringify(s.launcher.open));
  assert(s.launcher.open.ctrl === DEFAULTS.launcher.open.ctrl, 'the other keys keep their defaults: ' + JSON.stringify(s.launcher.open));
  assert(!('enterAction' in s.launcher) && !('shiftEnterAction' in s.launcher), 'the old settings are still there');
  // untouched ones change nothing
  const o2 = clone(DEFAULTS);
  o2.settingsVersion = 3;
  delete o2.launcher.open;
  Object.assign(o2.launcher, { enterAction: 'current', shiftEnterAction: 'split' });
  const s2 = load(o2);
  assert(JSON.stringify(s2.launcher.open) === JSON.stringify(DEFAULTS.launcher.open), JSON.stringify(s2.launcher.open));
  // one changed: both carry over (Enter stays in this tab)
  const o3 = clone(DEFAULTS);
  o3.settingsVersion = 3;
  delete o3.launcher.open;
  Object.assign(o3.launcher, { enterAction: 'current', shiftEnterAction: 'newtab' });
  const s3 = load(o3);
  assert(s3.launcher.open.enter === 'current' && s3.launcher.open.shift === 'newtab', JSON.stringify(s3.launcher.open));
});
check('0.33.0’s “Tint my theme” becomes “Stay dark”; the other choices for bright pages stay', () => {
  const was = (tone) => { const o = clone(DEFAULTS); o.settingsVersion = 4; o.appearance.blend = 'page'; o.appearance.blendTone = tone; return load(o).appearance.blendTone; };
  assert(was('theme') === 'soft', 'theme → ' + was('theme'));
  assert(was('soft') === 'soft' && was('exact') === 'exact', 'soft → ' + was('soft') + ', exact → ' + was('exact'));
  assert(DEFAULTS.appearance.blendTone === 'soft', 'the default: ' + DEFAULTS.appearance.blendTone);
});
check('Bifrost had a VPN up to 0.49: its button comes off your toolbar and sidebar; its settings and shortcut go', () => {
  for (const v of [5, 7]) {
    const o = clone(DEFAULTS); o.settingsVersion = v;
    o.appearance.toolbar = ['back', 'address', 'vpn', 'adblock', 'menu'];
    o.appearance.sidebarBottom = ['vpn', 'settings'];
    o.vpn = { on: true, source: 'warp', file: '', warpTerms: true, bypass: ['bank.example'], scope: 'all' };
    o.keyboard.shortcuts = { toggleVpn: ['Ctrl+Alt+V'], reload: ['F5'] };
    const s = load(o);
    assert(s.appearance.toolbar.join(',') === 'back,address,adblock,menu', v + ': ' + s.appearance.toolbar.join(','));
    assert(s.appearance.sidebarBottom.join(',') === 'settings', v + ': ' + s.appearance.sidebarBottom.join(','));
    assert(!('vpn' in s), v + ': its settings');
    assert(!('toggleVpn' in s.keyboard.shortcuts) && s.keyboard.shortcuts.reload[0] === 'F5', v + ': ' + JSON.stringify(s.keyboard.shortcuts));
  }
  assert(!DEFAULTS.appearance.toolbar.includes('vpn') && !('vpn' in DEFAULTS), 'the defaults');
});
check('0.53’s default way of showing that a page loads (the spinner and a bar) becomes the lights; any other choice stays', () => {
  const was = (style) => { const o = clone(DEFAULTS); o.settingsVersion = 8; o.appearance.loadingStyle = style; return load(o).appearance.loadingStyle; };
  assert(DEFAULTS.appearance.loadingStyle === 'light', 'the default: ' + DEFAULTS.appearance.loadingStyle);
  assert(was('both') === 'light', 'both → ' + was('both'));
  for (const own of ['spinner', 'bar', 'none']) assert(was(own) === own, own + ' → ' + was(own));
  // chosen again in 0.54, the bar stays
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-settings-'));
  const now = new Settings(dir);
  now.set('appearance.loadingStyle', 'both');
  now.saveNow();
  const next = new Settings(dir).get('appearance.loadingStyle');
  assert(next === 'both', 'chosen in 0.54 → ' + next);
});
check('settings saved before 0.54 get its new ones, at their defaults', () => {
  const o = clone(DEFAULTS); o.settingsVersion = 8;
  delete o.appearance.typingFade; delete o.launcher.fillSearches; delete o.appearance.newTab.clock.face;
  const s = load(o);
  assert(s.appearance.typingFade === true, 'fade while you type: ' + s.appearance.typingFade);
  assert(s.launcher.fillSearches === true, 'searches in the box: ' + s.launcher.fillSearches);
  assert(s.appearance.newTab.clock.face === 'digits', 'the clock: ' + s.appearance.newTab.clock.face);
});
console.log(`\nsettings: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
