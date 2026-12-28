// Bifrost browser UI — an address, copied: without what follows you in it (shared/links.js), unless that's turned off.
import { setting } from './state.js';
import { copyText, linkCleaner } from './util.js';
import { toast } from './prompts.js';

export const cleaning = () => setting('privacy.cleanLinks') !== false;
// One address, or several, a line each. what: says it was copied ('Link copied'); write: how, when it isn't this window's own.
export async function copyLink(text, what = 'Link copied', write = copyText) {
  const from = String(text || ''), L = cleaning() ? await linkCleaner().catch(() => null) : null;
  const to = L ? from.split('\n').map(L.cleanText).join('\n') : from;
  await write(to);
  if (what) toast({ text: to === from ? what : `${what}, without its tracking`, iconName: 'link', timeout: to === from ? 1500 : 2200 });
  return to;
}
// "Copy link address", and as it is, where that's different.
export function linkItems(url, label, copy) {
  const L = window.WBLinks, differs = cleaning() && L && L.clean(url) !== url;
  return [{ label, icon: 'link', action: () => copyLink(url, '', copy) }, differs ? { label: label.replace(/^Copy /, 'Copy whole '), action: () => copy(url) } : null];
}
