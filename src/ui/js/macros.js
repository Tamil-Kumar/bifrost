// Bifrost browser UI — macros (Settings → Macros): one key, or a word in the launcher, does several things one after another.
// A macro is { id, name, keys, steps }; a step is one of
//   { do: 'space', name }      go to that space (made if there's none by that name)
//   { do: 'open', urls }       open these pages there (one that's open already is used)
//   { do: 'split', count }     the last of them side by side
//   { do: 'group', name }      all of them in a group
//   { do: 'command', id }      any of Bifrost's commands
import { S, emit, activeTab, wsTabs, wsById, splitOf, groupTabs, createGroup, addToGroup, setting } from './state.js';
import { isNewTab, isInternal } from './util.js';
import { toast } from './prompts.js';
import * as T from './tabs.js';
import * as V from './views.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const macroById = (id) => (setting('macros') || []).find((m) => m && m.id === id) || null;

const plain = (u) => String(u || '').replace(/^https?:\/\/(www\.)?/i, '').replace(/#.*$/, '').replace(/\/$/, '');
// What's written on a line of a step: an address, or something to search for.
export function toAddress(text) {
  const E = window.WBEngine, t = String(text || '').trim();
  if (!t || /^javascript:/i.test(t)) return '';
  if (/^(https?|file|bifrost):/i.test(t) || E.looksLikeUrl(t)) return E.toUrl(t);
  const list = S.settings.search.engines, eng = list.find((x) => x.id === S.settings.search.defaultEngine) || list[0];
  return E.fillTemplate(eng.url, t);
}

let running = false;
export async function runMacro(id, command) {
  const m = macroById(id);
  if (!m) { toast({ text: 'That macro isn’t there any more', iconName: 'macro', timeout: 2500 }); return; }
  const steps = (m.steps || []).filter((s) => s && s.do);
  if (!steps.length) { toast({ text: `“${m.name}” has no steps yet`, iconName: 'macro', timeout: 4000, actions: [{ label: 'Edit', action: () => emit('command', 'openSettings', { section: 'macros' }) }] }); return; }
  if (running) return;
  running = true;
  const opened = [];
  let blank = null;   // (the empty tab a space that has none starts with)
  try {
    for (const s of steps) {
      if (s.do === 'space') {
        const name = String(s.name || '').trim();
        if (!name) continue;
        const w = S.workspaces.find((x) => x.name.toLowerCase() === name.toLowerCase()) || T.addWorkspace({ name }, { switchTo: false });
        const empty = !wsTabs(w.id).length;
        if (w.id !== S.activeWorkspaceId) T.switchWorkspace(w.id, { focus: false });
        blank = empty ? wsTabs(w.id)[0] || null : null;
        opened.length = 0;
      } else if (s.do === 'open') {
        for (const line of s.urls || []) {
          const url = toAddress(line);
          if (!url) continue;
          const have = wsTabs().find((t) => !opened.includes(t) && (plain(t.url) === plain(url) || (t.askedFor && t.askedFor === url)));
          const t = have || T.openTab({ url, active: false, position: 'end' });
          t.askedFor = url;   // (a site can send it on to another address: it's still this one the next time)
          opened.push(t);
        }
      } else if (s.do === 'split') {
        const tabs = opened.filter((t) => S.tabs.includes(t)).slice(-Math.max(2, Math.min(4, Number(s.count) || 2)));
        if (tabs.length < 2) continue;
        const sp = splitOf(tabs[0]);
        if (!(sp && sp.tabIds.length === tabs.length && tabs.every((t) => t.splitId === sp.id))) T.splitTabs(tabs, { focusTab: tabs[0] });
        else T.selectTab(tabs[0], { focus: false });
      } else if (s.do === 'group') {
        const tabs = opened.filter((t) => S.tabs.includes(t) && !t.pinned), name = String(s.name || '').trim();
        if (!tabs.length) continue;
        const g = S.groups.find((x) => x.workspaceId === S.activeWorkspaceId && (x.title || '') === name && groupTabs(x).length);
        if (g) { for (const t of tabs) if (t.groupId !== g.id) addToGroup(t, g); } else createGroup(tabs, { title: name });
        emit('structure');
      } else if (s.do === 'command' && s.id && !/^macro:/.test(s.id)) {
        command(s.id, { source: 'macro' });
        await wait(60);
      }
    }
    // The first page it opened is the one you're at (or the pages side by side).
    const first = opened.find((t) => S.tabs.includes(t));
    const at = activeTab();
    if (first && !(at && opened.includes(at))) T.selectTab(opened.find((t) => S.tabs.includes(t) && t.splitId) || first);
    else if (at) V.focusView(at);
    if (blank && opened.length && S.tabs.includes(blank) && isNewTab(blank.url) && !blank.canGoBack && !opened.includes(blank)) T.closeTab(blank, { remember: false });
  } finally { running = false; }
}

// A macro for how this space is now: its pages, those side by side last, and the space itself.
export async function macroFromSpace() {
  const w = wsById(S.activeWorkspaceId);
  if (!w) return;
  const tabs = wsTabs().filter((t) => !t.pinned && t.url && !isInternal(t.url) && !isNewTab(t.url) && /^(https?|file):/i.test(t.url)).slice(0, 24);
  if (!tabs.length) { toast({ text: 'There are no pages open in this space to make a macro of', iconName: 'macro', timeout: 3000 }); return; }
  const sp = splitOf(activeTab()) || S.splits.find((x) => x.workspaceId === w.id);
  const beside = sp ? sp.tabIds.map((id) => tabs.find((t) => t.id === id)).filter(Boolean) : [];
  const steps = [];
  if (S.workspaces.length > 1) steps.push({ do: 'space', name: w.name });
  steps.push({ do: 'open', urls: [...tabs.filter((t) => !beside.includes(t)), ...beside].map((t) => t.url) });
  if (beside.length > 1) steps.push({ do: 'split', count: beside.length });
  const list = (setting('macros') || []).slice();
  let name = w.name, n = 2;
  while (list.some((m) => m && String(m.name).toLowerCase() === name.toLowerCase())) name = `${w.name} ${n++}`;
  const m = { id: Math.random().toString(36).slice(2, 10), name, keys: [], steps };
  await window.wb.invoke('settings:set', 'macros', list.concat(m));
  toast({ text: `Saved as the macro “${name}”: type its name in the launcher to run it`, iconName: 'macro', timeout: 7000, actions: [{ label: 'Edit', action: () => emit('command', 'openSettings', { section: 'macros' }) }] });
}
