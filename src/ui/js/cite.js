// Bifrost browser UI — "Cite page" (the page's right-click menu, a command): copies the page's MLA 9 citation (main/cite.js makes it),
// shows what was copied, and says so when the page doesn't tell who wrote it or when.
import { h, copyText } from './util.js';
import { originalUrl } from '/_/common/translate.js';
import { dialog, toast } from './prompts.js';
import * as V from './views.js';

const wb = window.wb;
let last = null;   // (the toast there is: a page cited again takes its place)
const say = (o) => { if (last) last.dismiss(); last = toast(o); return last; };

// The words as they'll be pasted, to put right by hand: the site's name goes back in italics if it's still there.
async function edit(r) {
  const box = h('textarea.field', { rows: 7, spellcheck: 'false', autofocus: true });
  box.value = r.text;
  setTimeout(() => { try { box.focus(); box.setSelectionRange(0, 0); box.scrollTop = 0; } catch { /* gone */ } }, 40);   // (the dialog selects it all: one key would clear it)
  const v = await dialog({ title: 'Edit citation', iconName: 'quote', width: 580, body: h('div.cite-edit', null, box), buttons: [{ label: 'Cancel', value: null }, { label: 'Copy', primary: true, value: () => box.value.trim() }] });
  if (!v) return;
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), i = r.place ? v.indexOf(r.place, v.indexOf('”') + 1) : -1;
  const html = i < 0 ? esc(v) : `${esc(v.slice(0, i))}<i>${esc(r.place)}</i>${esc(v.slice(i + r.place.length))}`;
  await wb.invoke('clipboard:write-rich', { text: v, html }).catch(() => copyText(v));
  say({ text: 'Citation copied', iconName: 'check', timeout: 1800 });
}

export async function citePage(tab) {
  if (!tab || !/^(?:https?:|bifrost:\/\/reader\/)/i.test(tab.url)) { say({ text: 'There’s nothing to cite here: this isn’t a website', iconName: 'info', timeout: 2600 }); return; }
  // (it may read the author's own page as well: said when that takes a moment)
  const slow = setTimeout(() => say({ text: 'Looking up the author…', iconName: 'quote', timeout: 6000 }), 450);
  const r = await V.guest(tab, 'cite', { as: originalUrl(tab.url) }).catch(() => null);
  clearTimeout(slow);
  if (!r) { say({ text: 'This page couldn’t be read. Try again when it has loaded.', iconName: 'warn', timeout: 3600 }); return; }
  const none = r.missing.length === 2 ? 'who wrote this or when' : r.missing[0] === 'author' ? 'who wrote this' : r.missing[0] === 'date' ? 'when this was published' : '';
  say({
    text: h('span.cite-said', null, h('b', null, none ? 'Citation copied, but check it' : 'Citation copied'), none ? h('span', null, `The page doesn’t say ${none}.`) : null, h('small', null, r.text)),
    iconName: none ? 'warn' : 'quote', timeout: none ? 9000 : 6000, actions: [{ label: 'Edit', action: () => edit(r) }],
  });
}
