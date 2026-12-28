// Bifrost browser UI — Zap: point at something in a page, click, and it's gone from the site for good (main/zap.js keeps it,
// as a line in My filters). Pointing at it is point.js's; what's under the pointer the page says (preload/zap.js).
import { h, anim, dur } from './util.js';
import { toast } from './prompts.js';
import * as V from './views.js';
import { point, say, flash, kbd, pointing } from './point.js';

const wb = window.wb;

export async function startZap(tab, { fx, fy } = {}) {
  if (!tab || !tab.wv || !/^https?:/i.test(tab.url)) { toast({ text: 'Zap works on web pages', iconName: 'bolt', timeout: 2000 }); return; }
  const all = h('span.zap-keys', { hidden: true });
  let like = 0;
  const got = await point(tab, {
    fx, fy, name: 'zap', says: 'Click what you want gone', label: 'Zap: click what you want gone from this site', extra: [all],
    ask: (what, a, b) => V.guest(tab, 'zap', { do: what, a, b, moves: anim('buttons') }),
    keys: (e) => { if (e.key.toLowerCase() !== 'a' || like < 2) return false; say({ do: 'every' }); return true; },
    drawn: (st) => {
      like = st.like || 0;
      all.hidden = !(st.box && like > 1);
      if (!all.hidden) all.replaceChildren(kbd('A'), st.every ? 'Only this one' : `All ${like} like it`);
    },
    take: (r, c) => gone(c, r, all),
  });
  if (got === false) toast({ text: 'Nothing can be zapped on this page', iconName: 'bolt', timeout: 2500 });
}

function gone(c, got, all) {
  if (!got) { c.says.textContent = c.main.classList.contains('off') ? 'Click what you want gone' : 'That can’t be taken out on its own'; return; }
  c.says.textContent = 'Gone. Click anything else';
  const f = flash(c);
  if (f) f.animate([{ opacity: 1, filter: 'brightness(1.6)' }, { opacity: 0, filter: 'brightness(1)' }], { duration: dur(300), easing: 'ease-out' }).finished.catch(() => {}).then(() => f.remove());
  all.hidden = true;
  const name = got.label ? `: “${got.label}”` : got.count > 1 ? `: ${got.count} things` : '';
  toast(got.once ? { text: `Gone till you load the page again${got.isPrivate ? ': a private window keeps nothing' : ''}`, iconName: 'bolt', timeout: 3500 }
    : { text: `Gone from ${got.host.replace(/^www\./, '')}${name}`, iconName: 'bolt', timeout: 7000, actions: got.lines.length ? [{ label: 'Undo', action: () => wb.invoke('zap:undo', got.lines).catch(() => {}) }] : [] });
  setTimeout(() => { if (pointing() === c && c.at) say({ do: 'again' }); }, 300);
}
