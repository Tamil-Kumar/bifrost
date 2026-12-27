// Settings' side navigation: its sections, and under the one you're in, its groups, unfolded one after another on a
// line of light with a dot each. The dot of the group you're looking at is lit, and the light runs down the line to it.
// The list goes to its new shape at once and only moves on the screen from the old one (transforms and clips, which
// the compositor does), so unfolding never holds up a scroll.
import { h, icon } from '/_/common/page.js';
import { anim, dur } from '/_/common/util.js';
import { glide } from '/_/common/light.js';

const OPEN_MS = 340;       // a section unfolding
const SETTLE_MS = 140;     // how long you've to be in a section for it to: not each one you scroll past
const EASE = 'cubic-bezier(.16, 1, .3, 1)';
const narrow = window.matchMedia('(max-width: 760px)');   // (the navigation is a few rows of buttons there: page.css)

export function navigation(nav, sections) {
  const items = sections.map((sec) => h('a.nav-item', { href: '#' + sec.id, dataset: { sec: sec.id } }, icon(sec.icon), h('span', null, sec.title)));
  nav.replaceChildren(...items);
  let cur = '';          // the section you're in
  let open = null;       // the one that's unfolded: { sec, el, fill, groups: [{ el, link }] }
  let held = null;       // gone to by its link: that's where you are till you scroll (at the end of the page it may not reach the top)
  let settle = 0, frame = 0;

  const itemOf = (id) => items.find((el) => el.dataset.sec === id);

  // What's folded or unfolded with the item it's under, as it goes from where it was.
  const unroll = (el, way, opening) => {
    const all = 'inset(0 -12px 0 -12px)', none = 'inset(0 -12px 100% -12px)';
    return el.animate([{ transform: `translateY(${way}px)`, clipPath: opening ? none : all }, { transform: 'none', clipPath: opening ? all : none }], { duration: dur(OPEN_MS), easing: EASE });
  };

  function unfold(id, { quiet = false } = {}) {
    const moves = !quiet && anim('internalPages') && !narrow.matches;
    const sec = document.getElementById(id), item = itemOf(id);
    const groups = sec && item && !narrow.matches ? [...sec.querySelectorAll('.group:not([hidden])')] : [];
    const was = open, wasTop = was && moves ? was.el.offsetTop : 0;
    const tops = moves ? items.map((el) => el.offsetTop) : null;
    open = null;
    if (was) was.el.remove();
    if (groups.length > 1) {
      const fill = h('i');
      const links = groups.map((g) => h('a.nav-group', { href: '#' + g.id }, h('span', null, g.querySelector('.card-title').textContent)));
      const el = h('div.nav-groups', null, h('span.nav-line', { 'aria-hidden': 'true' }, fill), links);
      item.after(el);
      open = { sec: id, el, fill, groups: groups.map((g, i) => ({ el: g, link: links[i] })), at: -1 };
    }
    follow();
    inSight();
    if (!moves) return;
    const way = items.map((el, i) => tops[i] - el.offsetTop);
    items.forEach((el, i) => { if (way[i]) el.animate([{ transform: `translateY(${way[i]}px)` }, { transform: 'none' }], { duration: dur(OPEN_MS), easing: EASE }); });
    const wayOf = (id) => way[items.findIndex((el) => el.dataset.sec === id)] || 0;
    if (open) {
      unroll(open.el, wayOf(id), true);
      const links = open.groups.map((g) => g.link), step = Math.min(34, 170 / links.length);
      // (the dots come on where they are, on the line; the names slide out from it)
      links.forEach((el, i) => {
        const when = { duration: dur(170), delay: dur(30 + i * step), easing: EASE, fill: 'backwards' };
        el.animate([{ opacity: 0 }, { opacity: 1 }], when);
        el.firstChild.animate([{ transform: 'translateX(-10px)' }, { transform: 'none' }], when);
      });
    }
    if (was && was.sec !== id) {
      // (what's folding away, under the item it's of: out of the list, and gone when it's folded)
      const wasItem = itemOf(was.sec);
      was.el.classList.add('folding');
      was.el.inert = true;
      was.el.style.top = (wasItem ? wasItem.offsetTop + wasItem.offsetHeight + 2 : wasTop) + 'px';
      nav.append(was.el);
      const a = unroll(was.el, wayOf(was.sec), false);
      a.onfinish = a.oncancel = () => was.el.remove();
    }
  }

  // The section you're in, with its groups, in sight in the navigation: taller than the window, it scrolls by itself.
  function inSight() {
    const item = itemOf(cur);
    if (!item || nav.scrollHeight <= nav.clientHeight + 1) return;
    const room = 10, el = open && open.sec === cur ? open.el : item;
    const top = item.offsetTop - room, end = el.offsetTop + el.offsetHeight + room - nav.clientHeight;
    const to = nav.scrollTop > top ? top : nav.scrollTop < end ? Math.min(top, end) : null;
    if (to !== null) nav.scrollTo({ top: to, behavior: anim('internalPages') ? 'smooth' : 'instant' });
  }

  // The last of `els` that has passed the top of the page; at its very end, the last one on screen (it may be too
  // short to get to the top).
  function lookingAt(els, line, atEnd) {
    let at = els[0];
    for (const el of els) if (el.getBoundingClientRect().top < line) at = el;
    if (atEnd) for (const el of els) if (el.getBoundingClientRect().top < window.innerHeight - 80) at = el;
    return at;
  }

  // The group you're looking at: its dot lit, and the line up to it.
  function follow(atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
    if (!open || open.sec !== cur) return;
    const els = open.groups.map((g) => g.el);
    const at = held && els.includes(held) ? els.indexOf(held) : els.indexOf(lookingAt(els, 200, atEnd));
    if (at === open.at) return;
    open.at = at;
    open.groups.forEach((g, i) => { g.link.classList.toggle('on', i === at); if (i === at) g.link.setAttribute('aria-current', 'true'); else g.link.removeAttribute('aria-current'); });
    const link = open.groups[at].link, line = open.fill.parentElement;
    open.fill.style.transform = `scaleY(${((link.offsetTop + link.offsetHeight / 2 - line.offsetTop) / Math.max(1, line.offsetHeight)).toFixed(4)})`;
  }

  function update({ quiet = false } = {}) {
    frame = 0;
    const shown = [...document.querySelectorAll('.section:not([hidden])')];
    if (!shown.length) return;
    const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    const sec = held ? held.closest('.section') : lookingAt(shown, 140, atEnd);
    if (sec.id !== cur) {
      const from = itemOf(cur), to = itemOf(sec.id);
      const was = from && !quiet ? from.getBoundingClientRect() : null;
      cur = sec.id;
      for (const el of items) { el.classList.toggle('on', el === to); if (el === to) el.setAttribute('aria-current', 'true'); else el.removeAttribute('aria-current'); }
      if (was) glide(to, was, { pseudo: '::before', area: 'internalPages', duration: SETTLE_MS });
      clearTimeout(settle);
      if (quiet) unfold(cur, { quiet }); else { settle = setTimeout(() => unfold(cur), SETTLE_MS); inSight(); }
    }
    follow(atEnd);
  }

  window.addEventListener('scroll', () => { if (!frame) frame = requestAnimationFrame(() => update()); }, { passive: true });
  for (const ev of ['wheel', 'keydown', 'mousedown', 'touchstart']) window.addEventListener(ev, () => { held = null; }, { capture: true, passive: true });
  narrow.addEventListener('change', () => unfold(cur, { quiet: true }));

  return {
    start: () => update({ quiet: true }),
    // Going to a section or a group in one (settings.js goToHash).
    hold(el, { quiet = false } = {}) { held = el; update({ quiet }); },
    // What the page shows has changed: a section further down was built, or a search leaves some out.
    refresh() {
      held = null;
      for (const el of items) { const sec = document.getElementById(el.dataset.sec); el.classList.toggle('none', !!sec && sec.hidden); }
      update();
      clearTimeout(settle);
      unfold(cur, { quiet: true });
    },
  };
}
