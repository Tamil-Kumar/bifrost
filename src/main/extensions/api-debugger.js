'use strict';
// chrome.debugger: the DevTools protocol on a tab, for extensions that drive pages (Claude's clicks, types
// and reads pages through it). A tab's webContents.debugger, shared with Bifrost's own uses of it
// (tab-debugger.js). As in Chrome: only tabs whose page the extension may reach (its host permissions, or the
// tab it was invoked on), not Bifrost's own pages nor another extension's; and the window says which extension
// is debugging its tab, with a way to stop it (Chrome's "started debugging this browser" bar).
const { webContents: WC } = require('electron');
const ctx = require('../context');
const patterns = require('./patterns');
const TD = require('../tab-debugger');

// Commands an extension doesn't get (they reach past the tab: the browser itself, its other targets).
const BLOCKED = /^(Browser\.(?!getVersion$)|Target\.(attachToBrowserTarget|exposeDevToolsProtocol|createBrowserContext|disposeBrowserContext|setRemoteLocations)$|SystemInfo\.|Tethering\.|Storage\.(clearDataForOrigin|clearDataForStorageKey|clearCookies)$|Network\.clearBrowser(Cache|Cookies)$)/;
const NOTICE_MS = 10 * 60 * 1000; // the window's notice again after this long without one

function install({ handle, router, extensions }) {
  const sessions = new Map(); // `${extId}:${wcId}` -> { extId, wc, tabId, off() }
  const key = (extId, wcId) => extId + ':' + wcId;
  const noticed = new Map();  // `${extId}:${windowId}` -> when the window last said so
  const targetId = (wcId) => 'tab-' + wcId;

  // The tab a target means ({ tabId } or { targetId } from getTargets), and that the extension may debug it.
  function tabFor(ev, target) {
    if (!target || (target.tabId == null && !target.targetId)) throw new Error(target && target.extensionId ? 'Only tabs can be debugged in Bifrost.' : 'Either tab id or extension id must be specified.');
    const tabId = target.tabId != null ? Number(target.tabId) : Number(String(target.targetId).replace(/^tab-/, ''));
    const wc = extensions.tabWebContents(tabId);
    if (!wc) throw new Error(target.tabId != null ? `No tab with given id ${tabId}.` : `No target with given id ${target.targetId}.`);
    return { wc, tabId };
  }
  function mayDebug(ev, wc) {
    const url = wc.getURL() || '';
    const own = url.startsWith(`chrome-extension://${ev.extension.id}/`);
    if (own) return;
    if (/^(bifrost|chrome|devtools|crx|view-source):/i.test(url)) throw new Error(`Cannot access a ${url.split(':')[0]}:// URL`);
    if (/^chrome-extension:/i.test(url)) throw new Error('Cannot access a chrome-extension:// URL of different extension');
    const m = ev.extension.manifest || {};
    const hosts = patterns.hostPatterns(m);
    if (/^(about:blank|data:)/i.test(url) || url === '') return;
    if (!patterns.matchesAny(hosts, url)) throw new Error('Cannot access contents of url "' + url + '". Extension manifest must request permission to access this host.');
  }

  function end(k, reason) {
    const s = sessions.get(k);
    if (!s) return;
    sessions.delete(k);
    s.off();
    try { TD.release(s.wc, 'ext:' + s.extId); } catch { /* gone */ }
    if (reason) router.sendEvent(s.extId, 'debugger.onDetach', { tabId: s.tabId }, reason);
  }
  extensions.debuggerSessions = () => [...sessions.values()].map((s) => ({ extId: s.extId, tabId: s.tabId }));

  // The window says who's debugging its tab (once in a while), with a button that stops every session of that
  // extension in that window.
  function notice(extId, wc) {
    const found = ctx.registry.find(wc.id);
    if (!found || found.ctl.isPrivate) return;
    const k = extId + ':' + found.ctl.id;
    if (Date.now() - (noticed.get(k) || 0) < NOTICE_MS) return;
    noticed.set(k, Date.now());
    const e = extensions.ses.extensions.getExtension(extId);
    const name = (e && e.name) || 'An extension';
    found.ctl.send('toast', { text: `“${name}” is controlling this tab`, iconName: 'puzzle', timeout: 8000, actions: [{ label: 'Stop it', invoke: ['extensions:debugger-stop', extId, found.ctl.id] }] });
  }
  extensions.stopDebugging = (extId, windowId) => {
    for (const [k, s] of [...sessions]) {
      if (s.extId !== extId) continue;
      const found = ctx.registry.find(s.wc.id);
      if (windowId != null && (!found || found.ctl.id !== windowId)) continue;
      end(k, 'canceled_by_user');
    }
  };

  handle('debugger.attach', (ev, target, version) => {
    const { wc, tabId } = tabFor(ev, target);
    mayDebug(ev, wc);
    if (version && !/^1\.[0-3]$/.test(String(version))) throw new Error(`Requested protocol version is not supported: ${version}.`);
    const extId = ev.extension.id;
    const k = key(extId, wc.id);
    if (sessions.has(k)) throw new Error(`Another debugger is already attached to the tab with id: ${tabId}.`);
    try { TD.use(wc, 'ext:' + extId); } catch (e) { throw new Error(`Cannot attach to the tab with id: ${tabId} (${e.message}).`); }
    const onMessage = (_e, method, params, sessionId) => {
      router.sendEvent(extId, 'debugger.onEvent', sessionId ? { tabId, sessionId } : { tabId }, method, params);
    };
    const onDetach = (_e, reason) => end(k, /target closed/i.test(String(reason)) ? 'target_closed' : 'canceled_by_user');
    const onGone = () => end(k, 'target_closed');
    wc.debugger.on('message', onMessage);
    wc.debugger.on('detach', onDetach);
    wc.once('destroyed', onGone);
    sessions.set(k, {
      extId, wc, tabId,
      off() { try { wc.debugger.removeListener('message', onMessage); wc.debugger.removeListener('detach', onDetach); wc.removeListener('destroyed', onGone); } catch { /* gone */ } },
    });
    notice(extId, wc);
  }, { permission: 'debugger' });

  handle('debugger.detach', (ev, target) => {
    const { wc, tabId } = tabFor(ev, target);
    const k = key(ev.extension.id, wc.id);
    if (!sessions.has(k)) throw new Error(`Debugger is not attached to the tab with id: ${tabId}.`);
    end(k, null);
  }, { permission: 'debugger' });

  handle('debugger.sendCommand', async (ev, target, method, params) => {
    const { wc, tabId } = tabFor(ev, target);
    const s = sessions.get(key(ev.extension.id, wc.id));
    if (!s) throw new Error(`Debugger is not attached to the tab with id: ${tabId}.`);
    const m = String(method || '');
    if (BLOCKED.test(m)) throw new Error(`{"code":-32000,"message":"Not allowed"}`);
    // (a page it's not allowed on since it attached: a navigation away, say)
    if (!/^Page\.navigate$/.test(m)) mayDebug(ev, wc);
    if (m === 'Page.navigate' && params && params.url && !/^(https?|data|about):/i.test(String(params.url))) throw new Error(`{"code":-32000,"message":"Not allowed"}`);
    try {
      return await wc.debugger.sendCommand(m, params || {}, target.sessionId || undefined);
    } catch (e) {
      const msg = String((e && e.message) || e);
      throw new Error(/^\{/.test(msg) ? msg : JSON.stringify({ code: -32000, message: msg }));
    }
  }, { permission: 'debugger' });

  handle('debugger.getTargets', (ev) => {
    const out = [];
    for (const ctl of ctx.registry.list()) {
      if (ctl.isPrivate || ctl.win.isDestroyed()) continue;
      for (const t of ctl.tabs) {
        if (t.wcId == null) continue;
        const wc = WC.fromId(t.wcId);
        if (!wc || wc.isDestroyed()) continue;
        out.push({ type: 'page', id: targetId(wc.id), tabId: wc.id, attached: wc.debugger.isAttached(), title: wc.getTitle() || t.title || '', url: wc.getURL() || t.url || '', faviconUrl: t.favicon || undefined });
      }
    }
    return out;
  }, { permission: 'debugger' });

  // An extension that goes (removed, turned off, reloaded): its sessions end.
  extensions.ses.extensions.on('extension-unloaded', (_e, ext) => { for (const [k, s] of [...sessions]) if (s.extId === ext.id) end(k, null); });
}

module.exports = { install, BLOCKED };
