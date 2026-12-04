// Read as the worker starts, as Claude's does (Bifrost without chrome.tabGroups: this threw, and nothing ran).
const COLOR = chrome.tabGroups.Color.ORANGE;
const say = (k, o) => console.log(k + ' ' + JSON.stringify(o));
const err = (e) => String((e && e.message) || e);

chrome.debugger.onDetach.addListener((source, reason) => say('AGENT-DETACH', { tabId: source.tabId, reason }));
chrome.tabGroups.onCreated.addListener((g) => say('AGENT-GROUP-CREATED', g));
chrome.tabGroups.onUpdated.addListener((g) => say('AGENT-GROUP-UPDATED', g));
chrome.tabGroups.onRemoved.addListener((g) => say('AGENT-GROUP-REMOVED', g));

chrome.action.onClicked.addListener(async (tab) => {
  const out = { tabId: tab.id };
  try {
    out.contexts = (await chrome.runtime.getContexts({ contextTypes: [chrome.runtime.ContextType.SIDE_PANEL] })).length;
    await chrome.sidePanel.setOptions({ tabId: tab.id, path: `panel.html?tabId=${tab.id}`, enabled: true });
    await chrome.sidePanel.open({ tabId: tab.id });
    out.groupId = await chrome.tabs.group({ tabIds: [tab.id] });
    out.group = await chrome.tabGroups.update(out.groupId, { title: 'Agent', color: COLOR });
    out.tabGroupId = (await chrome.tabs.get(tab.id)).groupId;
    out.query = (await chrome.tabGroups.query({ title: 'Agent' })).map((g) => g.id);
    await chrome.debugger.attach({ tabId: tab.id }, '1.3');
    out.targets = (await chrome.debugger.getTargets()).filter((t) => t.tabId === tab.id).map((t) => ({ attached: t.attached, type: t.type }));
    const r = await chrome.debugger.sendCommand({ tabId: tab.id }, 'Runtime.evaluate', { expression: 'document.title', returnByValue: true });
    out.title = r && r.result && r.result.value;
    try { await chrome.debugger.sendCommand({ tabId: tab.id }, 'Browser.close', {}); out.browserClose = 'allowed'; } catch (e) { out.browserClose = err(e); }
    try { await chrome.debugger.attach({ tabId: tab.id }, '1.3'); out.twice = 'allowed'; } catch (e) { out.twice = err(e); }
  } catch (e) { out.error = err(e); }
  say('AGENT', out);
});

// Its site's messages (externally_connectable), as claude.ai sends Claude's its sign-in: answered at once, or later.
// (and who sent it, as Chrome says: claude.ai in Claude's side panel is in no tab; Claude's worker tells it its
// account only then)
chrome.runtime.onMessageExternal.addListener((m, sender, reply) => {
  const out = { pong: m, origin: sender.origin, url: sender.url, tab: sender.tab && sender.tab.id, win: sender.tab && sender.tab.windowId, inTab: 'tab' in sender && sender.tab !== undefined };
  if (m && m.later) { setTimeout(() => reply({ ...out, later: true }), 300); return true; }
  if (m && m.silent) return undefined;
  reply(out);
  return undefined;
});

chrome.runtime.onConnectExternal.addListener((port) => {
  port.postMessage({ origin: port.sender.origin, tab: port.sender.tab && port.sender.tab.id, inTab: port.sender.tab !== undefined });
});

// (asked by the test: attach to a tab of Bifrost's own, and ungroup; and who's asking)
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (m && m.who) { reply({ tab: sender.tab && sender.tab.id, win: sender.tab && sender.tab.windowId, inTab: sender.tab !== undefined, url: sender.url }); return undefined; }
  (async () => {
    if (m && m.attach != null) { try { await chrome.debugger.attach({ tabId: m.attach }, '1.3'); reply({ ok: true }); } catch (e) { reply({ error: err(e) }); } }
    // (every tab in that group: tabs opened from one of its tabs join it)
    if (m && m.ungroup != null) { const ids = (await chrome.tabs.query({ groupId: m.ungroup })).map((t) => t.id); await chrome.tabs.ungroup(ids); reply({ ok: true, ids }); }
  })();
  return true;
});
