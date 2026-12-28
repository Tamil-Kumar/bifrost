// Bifrost browser UI — how fast videos and sounds play. A button in the address bar on pages with one (it says the speed when
// it isn't the usual), and the speed box it opens: speeds to pick, small steps, and what the speed is kept for: this site, this
// tab, or every site (main/speed.js keeps the first and the last, the tab itself the other). The keys are the page's part
// (preload/tab.js setupSpeed), which tells what was changed with them.
import { S, on, emit, activeTab, setting, syncNow, saveSoon, peekTab } from './state.js';
import { h, hostOf } from './util.js';
import { icon } from './icons.js';
import { popover } from './menus.js';
import { toast } from './prompts.js';
import { glide } from '/_/common/light.js';
import * as V from './views.js';

const wb = window.wb;
const { speedOf, speedText } = window.WBDefaults;
const SCOPES = [['site', 'This site'], ['tab', 'This tab'], ['all', 'Every site']];
let box = null;   // { tab, pop, draw } while it's open

// Of a page's frames, the one with the video you're watching, or the sound you hear.
export function of(t) {
  let best = null;
  for (const o of (t && t.speeds && t.speeds.values()) || []) if (!best || o.keys - best.keys > 0 || (o.keys === best.keys && o.video - best.video > 0) || (o.keys === best.keys && o.video === best.video && best.sub && !o.sub)) best = o;
  return best;
}
const web = (t) => /^https?:/i.test(t.url);

// rate: the new speed; scope: what it's for ('auto': whatever it's from now); from: the frame whose keys it was.
export async function set(t, rate, scope = 'auto', from) {
  rate = speedOf(rate);
  if (!t || rate == null) return null;
  if (scope === 'auto' && (t.speed || !web(t))) scope = 'tab';
  if (scope !== 'auto') {
    if ((scope === 'tab' ? rate : null) !== (t.speed || null)) { t.speed = scope === 'tab' ? rate : null; syncNow(); saveSoon(); }
  }
  return V.guest(t, 'speedSet', { rate, scope, from }).catch(() => null);
}
// A step faster or slower (or back to normal), from the launcher, a menu, a shortcut of yours.
export async function step(t, by) {
  const o = of(t);
  if (!o) { toast({ text: 'Nothing on this page has a speed', iconName: 'gauge', timeout: 1800 }); return; }
  const i = await V.guest(t, 'speedInfo').catch(() => null);
  if (!i) return;
  if (i.by || !i.enabled) { open(t); return; }
  const to = speedOf(by ? Math.max(0.07, (i.rate || o.rate || 1) + by * setting('media.speed.step')) : 1);
  await set(t, to);
  toast({ text: `Speed: ${speedText(to)}`, iconName: 'gauge', timeout: 1200 });
}

// The speeds as a menu (a right-click on a video).
export async function menu(t) {
  const i = await V.guest(t, 'speedInfo').catch(() => null);
  const more = { label: 'More…', icon: 'sliders', action: () => open(t) };
  if (!i || i.by || !i.enabled) return [more];
  const now = i.rate || (of(t) || {}).rate || 1;
  return [...(setting('media.speed.presets') || []).map(speedOf).filter(Boolean).map((v) => ({ label: speedText(v), checked: v === now, action: () => set(t, v) })), '-', more];
}

// ---------------------------------------------------------------- the box
export async function open(t = peekTab() || activeTab(), anchor = null) {
  if (box) { const same = box.tab === t; box.pop.close(); if (same) return; }
  if (!t || t.wcId == null) return;
  let i = await V.guest(t, 'speedInfo').catch(() => null);
  if (!i) return;
  // (from a shortcut or the launcher: under its button in the address bar, or where that would be)
  const shown = (el) => el && el.isConnected && el.getClientRects().length;
  if (!shown(anchor)) anchor = [document.querySelector('.addr-btn.speedb'), document.querySelector('.title-pill')].find(shown) || null;
  const now = () => (i.enabled && !i.by && i.rate) || (of(t) || {}).rate || 1;

  const main = h('div.sp');
  const input = h('input.field.sp-num', { type: 'text', inputMode: 'decimal', spellcheck: 'false', 'aria-label': 'Speed', title: 'Type a speed' });
  const change = async (rate, scope) => { const got = await set(t, rate, scope); if (got) { i = got; draw(); } };
  const by = (n, name, label) => h('button.btn.sp-step', { type: 'button', title: label, 'aria-label': label, onclick: () => change(now() + n) }, icon(name));
  const presets = h('div.sp-grid', { role: 'group', 'aria-label': 'Speeds' });
  const steps = h('div.sp-steps', null, by(-0.1, 'chevronsLeft', '0.1 slower'), by(-0.01, 'chevronLeft', '0.01 slower'), input, by(0.01, 'chevronRight', '0.01 faster'), by(0.1, 'chevronsRight', '0.1 faster'));
  steps.addEventListener('wheel', (e) => { e.preventDefault(); if (e.deltaY) change(now() - Math.sign(e.deltaY) * 0.05); }, { passive: false });
  const typed = () => { const v = speedOf(String(input.value).replace(',', '.').replace(/[×x\s]/gi, '')); if (v != null && v !== now()) change(v); else draw(); };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); typed(); input.select(); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); change(now() + (e.key === 'ArrowUp' ? 0.01 : -0.01)); }
  });
  input.addEventListener('blur', typed);
  const scopes = h('div.seg.sp-for', { role: 'group', 'aria-label': 'Keep this speed for' }, SCOPES.map(([k, label]) => h('button.seg-btn', { type: 'button', dataset: { k }, onclick: async () => {
    if (k === i.scope) return;
    if (k !== 'tab') await wb.invoke('settings:set', 'media.speed.scope', k).catch(() => {});
    change(now(), k);
  } }, label)));
  const sw = h('input', { type: 'checkbox', role: 'switch', 'aria-label': 'Set the speed of videos and sounds' });
  sw.addEventListener('change', async () => { await wb.invoke('settings:set', 'media.speed.enabled', sw.checked).catch(() => {}); i = await V.guest(t, 'speedInfo').catch(() => i); draw(); });
  const where = h('small');
  const head = h('div.sp-head', null, h('div', null, h('b', null, 'Speed'), where), h('label.switch', null, sw, h('span.switch-track', null, h('span.switch-thumb'))));
  const keys = h('div.sp-keys');
  const more = h('button.link-btn', { type: 'button', onclick: () => { pop.close(); emit('command', 'openSettings', { section: 'speed' }); } }, icon('sliders'), 'Keys and settings');

  let lit = null;
  function draw() {
    const r = now(), on = i.enabled && !i.by;
    where.textContent = hostOf(t.url).replace(/^www\./, '') || t.title || '';
    sw.checked = i.enabled;
    sw.closest('.switch').hidden = !!i.by;
    if (i.by) {
      main.replaceChildren(head, h('p.sp-by', null, `${i.by.name} is on, and it sets every video’s speed itself, so Bifrost leaves it to that.`),
        h('div.sp-foot', null, h('button.btn.small.primary', { type: 'button', onclick: () => { pop.close(); instead(t, i.by); } }, 'Use Bifrost’s instead')));
      return;
    }
    const list = (setting('media.speed.presets') || []).map(speedOf).filter(Boolean).slice(0, 24);
    const sig = list.join();
    if (presets.dataset.sig !== sig) {
      presets.dataset.sig = sig;
      presets.replaceChildren(...list.map((v) => h('button.sp-pick', { type: 'button', dataset: { v }, onclick: () => change(v) }, String(v))));
      lit = null;
    }
    const at = [...presets.children].find((b) => Number(b.dataset.v) === r) || null;
    for (const b of presets.children) { const is = on && b === at; b.classList.toggle('on', is); b.setAttribute('aria-pressed', String(is)); }
    if (on && at && lit && lit !== at) glide(at, lit, { pseudo: '::before', area: 'menus', duration: 170 });
    lit = on ? at : null;
    if (document.activeElement !== input || !main.contains(input)) input.value = String(r); else if (speedOf(input.value) !== r) { input.value = String(r); input.select(); }
    for (const b of scopes.children) { const is = b.dataset.k === i.scope; b.classList.toggle('on', is); b.setAttribute('aria-pressed', String(is)); b.disabled = !i.host && b.dataset.k === 'site'; }
    const k = i.keyNames;
    keys.replaceChildren(...(k ? [['slower', 'slower'], ['faster', 'faster'], ['normal', 'normal'], ['hold', `hold for ${speedText(setting('media.speed.hold'))}`]].filter(([a]) => k[a]).map(([a, label]) => h('span', null, h('kbd', null, k[a]), label)) : []));
    keys.hidden = !k;
    main.classList.toggle('off', !on);
    for (const el of [presets, steps, scopes]) el.inert = !on;
    if (!main.contains(presets)) main.replaceChildren(head, presets, steps, h('div.sp-scope', null, h('span', null, 'Keep it for'), scopes), keys, h('div.sp-foot', null, more));
  }
  draw();
  const pos = anchor ? { anchor, side: anchor.closest('.media-card') ? 'top' : 'bottom', align: 'end' } : { x: window.innerWidth / 2 - 140, y: 80 };
  const pop = popover(main, pos, { className: 'sp-pop', exclusive: !(anchor && anchor.closest('.media-pop')), onClose: () => { if (box && box.pop === pop) box = null; } });
  // Left and right, up and down, through the speeds.
  main.addEventListener('keydown', (e) => {
    const b = e.target.closest && e.target.closest('.sp-pick');
    const go = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[e.key];
    if (!b || !go || e.ctrlKey || e.altKey || e.metaKey) return;
    const all = [...presets.children], to = all[all.indexOf(b) + go];
    if (to) { e.preventDefault(); to.focus(); }
  });
  box = { tab: t, pop, refresh: async () => { const got = await V.guest(t, 'speedInfo').catch(() => null); if (got && box && box.pop === pop) { i = got; draw(); } } };
  const first = main.querySelector('.sp-pick.on') || main.querySelector('.sp-pick');
  if (first && !i.by) requestAnimationFrame(() => first.focus({ preventScroll: true, focusVisible: false }));
}

// The extension that sets speeds itself, off, and Bifrost's in its place (it's there in Extensions to turn on again).
async function instead(t, by) {
  try { await wb.invoke('extensions:set-enabled', by.id, false); } catch (e) { toast({ text: `${by.name} couldn’t be turned off: ${e.message}`, iconName: 'warn' }); return; }
  // (what it has running in open pages stays in them till they're loaded again)
  toast({ text: `${by.name} is off. Pages that were open take Bifrost’s speeds once they’re reloaded.`, iconName: 'gauge', timeout: 9000, actions: [
    { label: 'Reload this one', action: () => V.reload(t) },
    { label: 'Undo', action: () => wb.invoke('extensions:set-enabled', by.id, true).catch(() => {}) }] });
}

export function init() {
  on('guest-message', (t, channel, args, frame) => {
    if (channel === 'wb-speed-set') { if (Array.isArray(frame)) set(t, args[0], 'auto', { pid: frame[0], rid: frame[1], n: args[1] }).then(() => { if (box && box.tab === t) box.refresh(); }); return; }
    // (keys pressed in the page, for the video in one of its frames)
    if (channel === 'wb-speed-key') { const o = of(t); if (o && o.sub) { try { t.wv.sendToFrame(o.frame, 'tab-speed-do', String(args[0]), String(args[1] || '')); } catch { /* gone */ } } return; }
    if (channel !== 'wb-speed' || !Array.isArray(frame)) return;
    if (!t.speeds) t.speeds = new Map();
    const key = frame.join(':'), o = args[0];
    if (o) t.speeds.set(key, { rate: Number(o.rate) || 1, video: !!o.video, keys: !!o.keys, sub: !!o.sub, frame }); else t.speeds.delete(key);
    const best = of(t), sub = !!(best && best.sub && best.keys);
    if (sub !== !!t.speedSub) { t.speedSub = sub; V.call(t, 'send', 'tab-speed-frames', sub); }
    if (t === activeTab()) emit('speed');
    emit('speed-of', t);
    if (box && box.tab === t) box.refresh();
  });
  const clear = (t) => { if (t.speeds && t.speeds.size) { t.speeds.clear(); if (t === activeTab()) emit('speed'); } t.speedSub = false; };
  on('navigated', clear);
  on('tab', (t, p) => { if ('wcId' in p && p.wcId == null) { clear(t); if (box && box.tab === t) box.pop.close(); } });
  on('settings', (path) => { if (path && !path.startsWith('media')) return; emit('speed'); if (box) box.refresh(); });
  on('active', () => { if (box && box.tab !== activeTab() && box.tab !== peekTab()) box.pop.close(); });
}
