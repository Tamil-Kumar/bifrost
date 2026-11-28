// Extensions' network rules (src/main/extensions/api-dnr.js): urlFilter's syntax, which requests a rule's
// condition takes in, header changes in priority order, and the rules an extension gives checked.
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);
const D = require(path.join(ROOT, 'src', 'main', 'extensions', 'api-dnr.js'));

let pass = 0, fail = 0;
function check(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + e.message); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const rule = (condition, action = { type: 'block' }, priority = 1) => D.compileRule('x', D.checkRule({ id: 1, priority, action, condition }));
const req = (url, type = 'xmlhttprequest', extra = {}) => ({ url, method: 'get', type, initiator: '', tabId: -1, ...extra });

check('urlFilter: "||" a domain and its subdomains, "|" the start or end, "^" a separator, "*" anything, plain text anywhere', () => {
  const t = (f, url) => D.filterRegExp(f, false).test(url);
  assert(t('||api.anthropic.com/', 'https://api.anthropic.com/v1/messages') && t('||anthropic.com^', 'https://api.anthropic.com/x') && !t('||anthropic.com^', 'https://notanthropic.com/x'), '||');
  assert(t('|https://claude.ai', 'https://claude.ai/new') && !t('|https://claude.ai', 'http://x/?https://claude.ai'), '| start');
  assert(t('.js|', 'https://a.com/x.js') && !t('.js|', 'https://a.com/x.js?v=1'), '| end');
  assert(t('a.com^', 'https://a.com/') && t('a.com^', 'https://a.com') && !t('a.com^', 'https://a.comb/'), '^');
  assert(t('/ads/*.gif', 'https://x.com/ads/1/b.gif') && t('echo-headers', 'http://127.0.0.1:5/echo-headers?x') && t('ECHO', 'http://h/echo'), '* and plain, case-insensitive');
  assert(!D.filterRegExp('ECHO', true).test('http://h/echo'), 'case-sensitive when asked');
});

check('a condition: resource types (none given: all but pages), methods, request and initiator domains, tab ids', () => {
  assert(D.matches(rule({ urlFilter: 'x' }), req('https://a.com/x', 'script')) && !D.matches(rule({ urlFilter: 'x' }), req('https://a.com/x', 'main_frame')), 'default types');
  assert(D.matches(rule({ urlFilter: 'x', resourceTypes: ['main_frame'] }), req('https://a.com/x', 'main_frame')), 'main_frame when named');
  assert(!D.matches(rule({ excludedResourceTypes: ['image'] }), req('https://a.com/x', 'image')) && D.matches(rule({ excludedResourceTypes: ['image'] }), req('https://a.com/x', 'main_frame')), 'excluded types');
  assert(D.matches(rule({ requestMethods: ['post'] }), req('https://a.com/', 'xmlhttprequest', { method: 'POST' })) && !D.matches(rule({ requestMethods: ['post'] }), req('https://a.com/')), 'methods');
  assert(D.matches(rule({ requestDomains: ['anthropic.com'] }), req('https://api.anthropic.com/v1')) && !D.matches(rule({ excludedRequestDomains: ['api.anthropic.com'] }), req('https://api.anthropic.com/v1')), 'request domains');
  assert(D.matches(rule({ initiatorDomains: ['claude.ai'] }), req('https://a.com/', 'script', { initiator: 'https://claude.ai' })) && !D.matches(rule({ initiatorDomains: ['claude.ai'] }), req('https://a.com/')), 'initiators');
  assert(D.matches(rule({ tabIds: [-1] }), req('https://a.com/')) && !D.matches(rule({ tabIds: [5] }), req('https://a.com/')), 'tab ids');
  assert(D.matches(rule({ regexFilter: '^https://[a-z]+\\.anthropic\\.com/' }), req('https://api.anthropic.com/v1')), 'regexFilter');
});

check('header changes: set replaces (any case), append adds, remove takes away; a higher priority rule’s set or remove isn’t undone', () => {
  const h = { 'User-Agent': 'x', Accept: 'a' };
  const done = new Set();
  D.applyHeaders(h, [{ header: 'authorization', operation: 'set', value: 'Bearer 1' }, { header: 'user-agent', operation: 'remove' }, { header: 'accept', operation: 'append', value: 'b' }], done);
  D.applyHeaders(h, [{ header: 'Authorization', operation: 'set', value: 'Bearer 2' }, { header: 'User-Agent', operation: 'set', value: 'y' }], done);
  assert(h.authorization === 'Bearer 1' && !('User-Agent' in h) && !('User-Agent' in h) && h.Accept === 'a, b' && Object.keys(h).length === 2, JSON.stringify(h));
});

check('rules checked as Chrome does: ids, action types, headers to change, one filter', () => {
  const bad = (r) => { try { D.checkRule(r); return false; } catch { return true; } };
  assert(bad({ id: 0, action: { type: 'block' }, condition: {} }) && bad({ id: 1, action: { type: 'nope' }, condition: {} }), 'id, type');
  assert(bad({ id: 1, action: { type: 'modifyHeaders' }, condition: {} }) && bad({ id: 1, action: { type: 'block' }, condition: { urlFilter: 'a', regexFilter: 'b' } }), 'headers, filters');
  assert(D.checkRule({ id: 3, action: { type: 'block' }, condition: {} }).priority === 1, 'default priority');
});

console.log(`\ndnr: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
