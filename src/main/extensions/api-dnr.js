'use strict';
// chrome.declarativeNetRequest's session and dynamic rules, applied by Bifrost. Chromium takes them in Electron
// but never applies them (requests go through Electron's own webRequest, which Bifrost's ad blocker and
// privacy headers use: webrequest.js), so an extension that sets a header on its requests this way (Claude's
// sets its sign-in on its requests to Anthropic's API) got nothing. Here: block, allow, allowAllRequests,
// upgradeScheme, redirect (url, extensionPath, regexSubstitution) and modifyHeaders (request and response
// headers: set, append, remove), matched by urlFilter or regexFilter, resource types, request methods,
// initiator and request domains, and tab ids, in priority order. Static rulesets from manifests are left to
// Chromium. Session rules last until Bifrost quits; dynamic rules are kept.
const ctx = require('../context');
const patterns = require('./patterns');

const MAX_SESSION = 5000, MAX_DYNAMIC = 30000, MAX_REGEX = 1000;
const TYPES = { mainFrame: 'main_frame', subFrame: 'sub_frame', stylesheet: 'stylesheet', script: 'script', image: 'image', font: 'font', object: 'object', xhr: 'xmlhttprequest', ping: 'ping', cspReport: 'csp_report', media: 'media', webSocket: 'websocket', webTransport: 'webtransport', webbundle: 'webbundle', other: 'other' };
const ACTION_ORDER = { allow: 0, allowAllRequests: 0, block: 1, upgradeScheme: 2, redirect: 3 };

// A urlFilter as a RegExp: "||" the start of a domain, "|" the start or end, "^" a separator, "*" anything.
function filterRegExp(filter, caseSensitive) {
  let f = String(filter);
  let head = '', tail = '';
  if (f.startsWith('||')) { head = '^[a-z][a-z0-9+.-]*:\\/\\/([^/?#]*\\.)?'; f = f.slice(2); }
  else if (f.startsWith('|')) { head = '^'; f = f.slice(1); }
  if (f.endsWith('|')) { tail = '$'; f = f.slice(0, -1); }
  const body = f.split('').map((c) => (c === '*' ? '.*' : c === '^' ? '(?:[^a-zA-Z0-9_\\-.%]|$)' : c.replace(/[.+?${}()|[\]\\/]/g, '\\$&'))).join('');
  return new RegExp(head + body + tail, caseSensitive ? '' : 'i');
}

const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch { return ''; } };
const inDomains = (host, list) => (list || []).some((d) => { d = String(d).toLowerCase(); return host === d || host.endsWith('.' + d); });

// Checks a rule as an extension gives it (Chrome's errors where it matters to the extension).
function checkRule(r) {
  if (!r || !Number.isInteger(r.id) || r.id < 1) throw new Error('Rule with id ' + (r && r.id) + ': the id must be a positive integer.');
  const a = r.action || {};
  if (!['block', 'redirect', 'allow', 'upgradeScheme', 'modifyHeaders', 'allowAllRequests'].includes(a.type)) throw new Error(`Rule with id ${r.id} specifies an invalid action type.`);
  if (a.type === 'modifyHeaders' && !((a.requestHeaders && a.requestHeaders.length) || (a.responseHeaders && a.responseHeaders.length))) throw new Error(`Rule with id ${r.id} does not specify the request or response headers to be modified.`);
  if (a.type === 'redirect' && !a.redirect) throw new Error(`Rule with id ${r.id} does not specify the redirect target.`);
  const c = r.condition || {};
  if (c.urlFilter != null && c.regexFilter != null) throw new Error(`Rule with id ${r.id} specifies both "urlFilter" and "regexFilter" keys.`);
  if (c.regexFilter != null) { try { new RegExp(c.regexFilter); } catch { throw new Error(`Rule with id ${r.id} specified a non-ascii or invalid regexFilter.`); } }
  return { ...r, priority: Number.isInteger(r.priority) && r.priority > 0 ? r.priority : 1 };
}

function compileRule(extId, r) {
  const c = r.condition || {};
  return {
    extId, rule: r,
    re: c.regexFilter != null ? new RegExp(c.regexFilter, c.isUrlFilterCaseSensitive ? '' : 'i') : c.urlFilter != null ? filterRegExp(c.urlFilter, !!c.isUrlFilterCaseSensitive) : null,
  };
}

// Whether a compiled rule matches a request: { url, method, type (DNR's), initiator, tabId }.
function matches(cr, q) {
  const c = cr.rule.condition || {};
  if (cr.re && !cr.re.test(q.url)) return false;
  // (no resourceTypes: every type but those excluded, or but main_frame if none is)
  if (c.resourceTypes) { if (!c.resourceTypes.includes(q.type)) return false; }
  else if (c.excludedResourceTypes) { if (c.excludedResourceTypes.includes(q.type)) return false; }
  else if (q.type === 'main_frame') return false;
  const m = String(q.method || 'get').toLowerCase();
  if (c.requestMethods && !c.requestMethods.includes(m)) return false;
  if (c.excludedRequestMethods && c.excludedRequestMethods.includes(m)) return false;
  const host = hostOf(q.url);
  const reqDomains = c.requestDomains || c.domains;
  if (reqDomains && !inDomains(host, reqDomains)) return false;
  if ((c.excludedRequestDomains || c.excludedDomains) && inDomains(host, c.excludedRequestDomains || c.excludedDomains)) return false;
  const ini = hostOf(q.initiator || '');
  if (c.initiatorDomains && !inDomains(ini, c.initiatorDomains)) return false;
  if (c.excludedInitiatorDomains && ini && inDomains(ini, c.excludedInitiatorDomains)) return false;
  if (c.tabIds && !c.tabIds.includes(q.tabId)) return false;
  if (c.excludedTabIds && c.excludedTabIds.includes(q.tabId)) return false;
  if (c.domainType) {
    const third = !!ini && ini !== host && !host.endsWith('.' + ini) && !ini.endsWith('.' + host);
    if ((c.domainType === 'thirdParty') !== third) return false;
  }
  return true;
}

// A header change, as Chrome does it: set replaces, append adds to (", "), remove takes away. A header a higher
// priority rule already set or removed isn't changed again.
function applyHeaders(headers, ops, done) {
  const find = (name) => Object.keys(headers).find((k) => k.toLowerCase() === name);
  for (const op of ops || []) {
    const name = String(op.header || '').toLowerCase();
    if (!name || done.has(name)) continue;
    const k = find(name);
    if (op.operation === 'remove') { if (k) delete headers[k]; done.add(name); }
    else if (op.operation === 'set') { if (k) delete headers[k]; headers[op.header] = String(op.value == null ? '' : op.value); done.add(name); }
    else if (op.operation === 'append') { if (k) headers[k] = headers[k] + ', ' + String(op.value || ''); else headers[op.header] = String(op.value || ''); }
  }
}

function install({ handle, extensions }) {
  const session = new Map(); // extId -> [rule]
  const dynKey = (id) => 'extensions.dnr.dynamic.' + id;
  const dynamic = (id) => { const v = ctx.db.kvGet(dynKey(id), null); return Array.isArray(v) ? v : []; };
  let compiled = null; // [{ extId, rule, re }] by priority, highest first

  const allowed = (e) => {
    const p = ((e && e.manifest && e.manifest.permissions) || []);
    return p.includes('declarativeNetRequest') || p.includes('declarativeNetRequestWithHostAccess');
  };
  function rebuild() {
    const out = [];
    const ids = new Set([...session.keys()]);
    for (const e of extensions.ses.extensions.getAllExtensions()) if (allowed(e) && dynamic(e.id).length) ids.add(e.id);
    for (const id of ids) {
      const e = extensions.ses.extensions.getExtension(id);
      if (!e || !allowed(e)) continue;
      for (const r of [...(session.get(id) || []), ...dynamic(id)]) { try { out.push(compileRule(id, r)); } catch { /* a rule that won't compile: skipped */ } }
    }
    out.sort((a, b) => b.rule.priority - a.rule.priority || (ACTION_ORDER[a.rule.action.type] ?? 9) - (ACTION_ORDER[b.rule.action.type] ?? 9));
    compiled = out;
    hub.syncHeaders();
    // (answers' headers: every answer's, not only pages', once a rule changes them)
    if (out.some((cr) => cr.rule.action.responseHeaders) && !hub.receivedAll) { hub.receivedAll = true; hub.attachReceived(); }
  }

  // ------------------------------------------------------------ the API
  function update(list, opts, max) {
    const remove = new Set((opts.removeRuleIds || []).map(Number));
    const kept = list.filter((r) => !remove.has(r.id));
    const add = (opts.addRules || []).map(checkRule);
    for (const r of add) if (kept.some((k) => k.id === r.id) || add.filter((x) => x.id === r.id).length > 1) throw new Error(`Rule with id ${r.id} does not have a unique ID.`);
    const next = kept.concat(add);
    if (next.length > max) throw new Error('Rule count exceeds the rule count limit.');
    if (next.filter((r) => r.condition && r.condition.regexFilter != null).length > MAX_REGEX) throw new Error('Regular expression rule count exceeds the limit.');
    return next;
  }
  const pick = (list, f = {}) => (Array.isArray(f.ruleIds) ? list.filter((r) => f.ruleIds.includes(r.id)) : list);
  handle('declarativeNetRequest.updateSessionRules', (ev, opts = {}) => { session.set(ev.extension.id, update(session.get(ev.extension.id) || [], opts, MAX_SESSION)); rebuild(); });
  handle('declarativeNetRequest.getSessionRules', (ev, f) => pick(session.get(ev.extension.id) || [], f || {}));
  handle('declarativeNetRequest.updateDynamicRules', (ev, opts = {}) => { ctx.db.kvSet(dynKey(ev.extension.id), update(dynamic(ev.extension.id), opts, MAX_DYNAMIC)); rebuild(); });
  handle('declarativeNetRequest.getDynamicRules', (ev, f) => pick(dynamic(ev.extension.id), f || {}));
  handle('declarativeNetRequest.isRegexSupported', (ev, o = {}) => { try { new RegExp(String(o.regex || '')); return { isSupported: true }; } catch { return { isSupported: false, reason: 'syntaxError' }; } });

  // An extension that goes: its session rules go; its dynamic rules stay unless it's removed.
  extensions.ses.extensions.on('extension-unloaded', (_e, ext) => { if (session.delete(ext.id)) rebuild(); else if (dynamic(ext.id).length) rebuild(); });
  extensions.ses.extensions.on('extension-loaded', (_e, ext) => { if (dynamic(ext.id).length) rebuild(); });
  extensions.dnrForget = (id) => { session.delete(id); ctx.db.kvSet(dynKey(id), null); rebuild(); };

  // ------------------------------------------------------- applying them
  const hub = require('../webrequest').hubFor(extensions.ses);
  const query = (d) => {
    const wc = d.webContentsId != null ? require('electron').webContents.fromId(d.webContentsId) : null;
    const tabId = wc && ctx.registry.find(wc.id) ? wc.id : -1;
    return { url: d.url, method: d.method, type: TYPES[d.resourceType] || 'other', initiator: d.initiator || d.referrer || '', tabId };
  };
  // (host access: what the request goes to, for extensions that have it only "with host access")
  const mayTouch = (extId, url) => {
    const e = extensions.ses.extensions.getExtension(extId);
    const p = (e && e.manifest && e.manifest.permissions) || [];
    if (p.includes('declarativeNetRequest')) return true;
    return patterns.matchesAny(patterns.hostPatterns(e && e.manifest), url);
  };
  // The rules that decide a request: the highest priority's block / allow / redirect / upgrade (one per
  // extension; an allow from one doesn't stop another's block), and every header change.
  function decide(d) {
    if (!compiled || !compiled.length) return null;
    const q = query(d);
    let verdict = null;
    const heads = [];
    const settled = new Set();
    for (const cr of compiled) {
      if (!matches(cr, q)) continue;
      const a = cr.rule.action;
      if (a.type === 'modifyHeaders') { if (!settled.has(cr.extId) && mayTouch(cr.extId, q.url)) heads.push(cr); continue; }
      if (settled.has(cr.extId)) continue;
      settled.add(cr.extId);
      if (a.type === 'allow' || a.type === 'allowAllRequests') continue;
      if (!verdict && (a.type === 'block' || mayTouch(cr.extId, q.url))) verdict = cr;
    }
    return { verdict, heads, q };
  }

  hub.before.push((d) => {
    const r = decide(d);
    if (!r || !r.verdict) return undefined;
    const a = r.verdict.rule.action;
    if (a.type === 'block') return { cancel: true };
    if (a.type === 'upgradeScheme') { if (/^http:/i.test(d.url)) return { redirectURL: 'https:' + d.url.slice(5) }; if (/^ws:/i.test(d.url)) return { redirectURL: 'wss:' + d.url.slice(3) }; return undefined; }
    if (a.type === 'redirect') {
      const rd = a.redirect || {};
      let to = null;
      if (rd.url) to = rd.url;
      else if (rd.extensionPath) to = `chrome-extension://${r.verdict.extId}/${String(rd.extensionPath).replace(/^\//, '')}`;
      else if (rd.regexSubstitution && r.verdict.re) { const m = r.verdict.re.exec(d.url); if (m) to = rd.regexSubstitution.replace(/\\(\d)/g, (_x, n) => m[Number(n)] || ''); }
      else if (rd.transform) {
        try {
          const u = new URL(d.url); const t = rd.transform;
          if (t.scheme) u.protocol = t.scheme + ':'; if (t.host) u.hostname = t.host; if (t.port != null) u.port = t.port; if (t.path != null) u.pathname = t.path;
          if (t.query != null) u.search = t.query; if (t.fragment != null) u.hash = t.fragment;
          to = u.toString();
        } catch { to = null; }
      }
      if (to && to !== d.url) return { redirectURL: to };
    }
    return undefined;
  });
  hub.sendHeaders.push((d, headers) => {
    const r = decide(d);
    if (!r || !r.heads.length) return;
    const done = new Set();
    for (const cr of r.heads) applyHeaders(headers, cr.rule.action.requestHeaders, done);
  });
  hub.headersReceived.push((d, headers) => {
    const r = decide(d);
    if (!r || !r.heads.some((cr) => cr.rule.action.responseHeaders)) return false;
    const done = new Set();
    for (const cr of r.heads) applyHeaders(headers, cr.rule.action.responseHeaders, done);
    return true;
  });
  // (request headers are only looked at while a rule changes them: webrequest.js)
  hub.headerWants.push(() => !!compiled && compiled.some((cr) => cr.rule.action.type === 'modifyHeaders' && cr.rule.action.requestHeaders));
  rebuild();
}

module.exports = { install, filterRegExp, checkRule, compileRule, matches, applyHeaders };
