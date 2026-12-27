// Bifrost browser UI — fade while you type (Look & feel → Fade while you type). While you write in a page (a document,
// an email, a chat) the sidebar and the toolbar fade back, and the light goes to the page's edge; they're back the
// moment the mouse moves, you stop for a few seconds, or you go anywhere else (another tab, the launcher, another
// window). The page says when you're writing in it (preload/tab.js 'wb-typing'); the class "typing" on the window's
// root is what browser.css goes by.
import { S, on, activeTab, setting } from './state.js';
import { anim } from './util.js';
import { call } from './views.js';

const root = document.documentElement;
const QUIET_MS = 8000;   // (a page repeats itself every few seconds while you type: silent this long, it's gone)
let tab = null, timer = 0;

function stop() {
  if (!tab) return;
  const t = tab;
  tab = null;
  clearTimeout(timer);
  root.classList.remove('typing');
  call(t, 'send', 'tab-typing', false);
}

function start(t) {
  clearTimeout(timer);
  timer = setTimeout(stop, QUIET_MS);
  if (tab === t) return;
  stop();
  tab = t;
  root.classList.add('typing');
  call(t, 'send', 'tab-typing', true);
}

const allowed = (t) => t === activeTab() && setting('appearance.typingFade') !== false && anim() && !S.htmlFullscreenTab
  && !document.querySelector('.launcher-layer, .menu-layer, .dialog-layer');

export function init() {
  on('guest-message', (t, channel, args) => { if (channel === 'wb-typing') { if (args && args[0] && allowed(t)) start(t); else if (t === tab) stop(); } });
  for (const ev of ['active', 'workspace', 'ran', 'settings']) on(ev, stop);
  on('tab', (t, patch) => { if (t === tab && ('url' in patch || 'crashed' in patch || patch.loading)) stop(); });
  // (the mouse really moving: Chromium also says so when what's under it changes)
  document.addEventListener('pointermove', (e) => { if (e.movementX || e.movementY) stop(); }, { capture: true, passive: true });
  for (const ev of ['pointerdown', 'keydown']) document.addEventListener(ev, stop, { capture: true, passive: true });
  window.wb.on('window-focus', (f) => { if (!f) stop(); });
}
