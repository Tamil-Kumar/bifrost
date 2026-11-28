'use strict';
// chrome.tabGroups, and chrome.tabs.group / ungroup: Bifrost's own tab groups (the tab strip's), which
// extensions know by number (a tab's groupId; each window's UI numbers its groups apart from the others').
// Chrome's nine group colors map onto Bifrost's nine. Groups exist while they have tabs, as in Chrome; the
// window's UI makes the changes (main.js: extension-group-op) and its tab snapshots say what they are, from
// which onCreated, onUpdated and onRemoved are worked out.
const ctx = require('../context');
const patterns = require('./patterns');

const WINDOW_ID_CURRENT = -2;
const TO_BIFROST = { grey: 'accent', blue: 'blue', red: 'red', yellow: 'yellow', green: 'green', pink: 'pink', purple: 'lavender', cyan: 'teal', orange: 'peach' };
const TO_CHROME = Object.fromEntries(Object.entries(TO_BIFROST).map(([k, v]) => [v, k]));

// A window's groups from its tab snapshot: Map(number -> chrome.tabGroups.TabGroup).
function groupsOf(ctl) {
  const out = new Map();
  for (const t of ctl.tabs.slice().sort((a, b) => a.index - b.index)) {
    if (t.groupNumeric == null || out.has(t.groupNumeric)) continue;
    const g = t.group || {};
    out.set(t.groupNumeric, { id: t.groupNumeric, collapsed: !!g.collapsed, color: TO_CHROME[g.color] || 'grey', title: String(g.title || ''), windowId: ctl.id });
  }
  return out;
}

function install({ handle, router, extensions }) {
  const windows = () => ctx.registry.list().filter((c) => !c.isPrivate && !c.win.isDestroyed());
  function find(id) {
    for (const ctl of windows()) { const g = groupsOf(ctl).get(Number(id)); if (g) return { ctl, g }; }
    throw new Error(`No group with id: ${id}.`);
  }
  // A window's tabs by id (all in one window: Bifrost doesn't move tabs between windows to group them).
  function tabsOf(ids) {
    const list = [].concat(ids == null ? [] : ids).map(Number);
    if (!list.length) throw new Error('No tabs given.');
    let ctl = null;
    for (const id of list) {
      const found = ctx.registry.find(id);
      if (!found || found.ctl.isPrivate) throw new Error(`No tab with id: ${id}.`);
      if (ctl && found.ctl !== ctl) throw new Error('Tabs in different windows can’t be grouped together in Bifrost.');
      ctl = found.ctl;
    }
    return { ctl, list };
  }

  handle('tabGroups.get', (ev, id) => find(id).g, { permission: 'tabGroups' });
  handle('tabGroups.query', (ev, info = {}) => {
    const set = (k) => info[k] !== undefined && info[k] !== null;
    const cur = extensions.currentWindowId(ev);
    const out = [];
    for (const ctl of windows()) {
      for (const g of groupsOf(ctl).values()) {
        if (set('collapsed') && g.collapsed !== !!info.collapsed) continue;
        if (set('color') && g.color !== info.color) continue;
        if (set('title') && !patterns.globMatches(info.title, g.title)) continue;
        if (set('windowId') && g.windowId !== (info.windowId === WINDOW_ID_CURRENT ? cur : info.windowId)) continue;
        out.push(g);
      }
    }
    return out;
  }, { permission: 'tabGroups' });
  handle('tabGroups.update', async (ev, id, props = {}) => {
    const { ctl } = find(id);
    const p = {};
    if (typeof props.title === 'string') p.title = props.title.slice(0, 200);
    if (props.color !== undefined) { if (!TO_BIFROST[props.color]) throw new Error(`Invalid color: ${props.color}.`); p.color = TO_BIFROST[props.color]; }
    if (typeof props.collapsed === 'boolean') p.collapsed = props.collapsed;
    await ctl.request('extension-group-op', { op: 'update', numeric: Number(id), ...p });
    return find(id).g;
  }, { permission: 'tabGroups' });
  handle('tabGroups.move', async (ev, id, props = {}) => {
    const { ctl } = find(id);
    if (props.windowId != null && props.windowId !== WINDOW_ID_CURRENT && props.windowId !== ctl.id) throw new Error('Moving a group to another window isn’t supported in Bifrost.');
    await ctl.request('extension-group-op', { op: 'move', numeric: Number(id), index: Number.isInteger(props.index) ? props.index : -1 });
    return find(id).g;
  }, { permission: 'tabGroups' });

  // (chrome.tabs's: no permission needed, as in Chrome)
  handle('tabs.group', async (ev, options = {}) => {
    const { ctl, list } = tabsOf(options.tabIds);
    if (options.groupId != null) {
      const at = find(options.groupId);
      if (at.ctl !== ctl) throw new Error('Tabs in different windows can’t be grouped together in Bifrost.');
    }
    const r = await ctl.request('extension-group-op', { op: 'group', wcIds: list, numeric: options.groupId != null ? Number(options.groupId) : null });
    return r.numeric;
  });
  handle('tabs.ungroup', async (ev, ids) => {
    const { ctl, list } = tabsOf(ids);
    await ctl.request('extension-group-op', { op: 'ungroup', wcIds: list });
  });

  // ---------------------------------------------------- events from snapshots
  const prev = new Map(); // window id -> Map(number -> group)
  const same = (a, b) => a.title === b.title && a.color === b.color && a.collapsed === b.collapsed;
  ctx.registry.on('tabs-changed', (ctl) => {
    if (ctl.isPrivate) return;
    const before = prev.get(ctl.id) || new Map();
    const now = groupsOf(ctl);
    prev.set(ctl.id, now);
    for (const [id, g] of now) {
      const was = before.get(id);
      if (!was) router.broadcastEvent('tabGroups.onCreated', g);
      else if (!same(was, g)) router.broadcastEvent('tabGroups.onUpdated', g);
    }
    for (const [id, g] of before) if (!now.has(id)) router.broadcastEvent('tabGroups.onRemoved', g);
  });
  ctx.registry.on('window-removed', (ctl) => {
    for (const g of (prev.get(ctl.id) || new Map()).values()) router.broadcastEvent('tabGroups.onRemoved', g);
    prev.delete(ctl.id);
  });
}

module.exports = { install, groupsOf, TO_BIFROST, TO_CHROME };
