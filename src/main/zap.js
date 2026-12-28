'use strict';
// Zap (ui: "Zap something on this page"): what you point at in a page is taken out of it for good, as a line in "My filters"
// (Settings → Privacy & security): example.com##.thing. Such lines, a site and a plain selector, are Bifrost's own business,
// not the ad blocker's engine (which would be built again, seconds of work, for each): they're part of what a page is styled
// with from the start (web-styles.js cssFor), with the ad blocker on, off or allowed on the site, and change as you do.
// The picking is the window's (ui/js/zap.js), with a little help in the page (preload/zap.js).
const fs = require('node:fs');
const path = require('node:path');
const ctx = require('./context');

const WORLD = 1014;
const KEY = 'privacy.adblock.customFilters';
const HOSTS = /^[a-z0-9][a-z0-9.-]*(,[a-z0-9][a-z0-9.-]*)*$/i;
// (uBlock's own operators, which CSS doesn't have: the engine's)
const PROCEDURAL = /:(has-text|matches-|upward|xpath|remove|min-text-length|watch-attr|nth-ancestor|others|if|if-not|contains|-abp-|shadow|not-has)\b|^[\^+]|:-abp-/;
const STYLE = /^(.*):style\(([^{}]*)\)$/s;

// One line of My filters that's a site and a plain selector: { hosts, sel, style }, or null.
function own(line) {
  const at = line.indexOf('##');
  if (at < 1 || !HOSTS.test(line.slice(0, at))) return null;
  let sel = line.slice(at + 2).trim(), style = '';
  if (!sel || PROCEDURAL.test(sel) || /[{}]/.test(sel)) return null;
  const m = STYLE.exec(sel);
  if (m) { sel = m[1].trim(); style = m[2].trim(); if (!sel || !style) return null; }
  return { hosts: line.slice(0, at).toLowerCase().split(','), sel, style };
}

let read = { text: null, rules: [], rest: '' };
function rules() {
  const text = String(ctx.settings.get(KEY) || '');
  if (read.text === text) return read;
  const mine = [], rest = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim(), r = line && own(line);
    if (r) mine.push(Object.assign(r, { line })); else rest.push(raw);
  }
  // (nothing left but empty lines is nothing: the engine isn't built again over them)
  read = { text, rules: mine, rest: rest.some((l) => l.trim()) ? (mine.length ? rest.join('\n') : text) : '' };
  return read;
}
// The sites whose own changed since the last time this was asked.
let before = null;
function changedHosts() {
  const was = before, now = new Map(rules().rules.map((r) => [r.line, r.hosts]));
  before = now;
  const out = new Set();
  for (const [a, b] of [[was || new Map(), now], [now, was || new Map()]]) for (const [line, hosts] of a) if (!b.has(line)) for (const h of hosts) out.add(h);
  return [...out];
}
const on = (r, host) => r.hosts.some((h) => host === h || host.endsWith('.' + h));

// What's left of My filters for the ad blocker's engine.
const rest = () => rules().rest;

function cssFor(host) {
  const list = rules().rules;
  if (!list.length || !host) return '';
  const out = [];
  // (stronger than the page's own rules, and a selector that isn't one takes only its own line with it)
  for (const r of list) if (on(r, host)) out.push(/^(html|:root)\b/.test(r.sel) ? `${r.sel} { ${r.style || 'display: none !important'} }` : `:root:root :is(${r.sel}) { ${r.style || 'display: none !important'} }`);
  return out.length ? '/* zapped */\n' + out.join('\n') : '';
}

const countFor = (host) => rules().rules.filter((r) => on(r, host) && !r.style).length;

function add(host, sels) {
  const text = String(ctx.settings.get(KEY) || ''), have = new Set(text.split(/\r?\n/).map((l) => l.trim()));
  const lines = sels.map((s) => `${host}##${s}`).filter((l) => own(l) && !have.has(l));
  if (lines.length) ctx.settings.set(KEY, (text && !text.endsWith('\n') ? text + '\n' : text) + lines.join('\n') + '\n');
  return lines;
}
function remove(lines) {
  const gone = new Set((Array.isArray(lines) ? lines : []).map(String));
  const text = String(ctx.settings.get(KEY) || '');
  const kept = text.split(/\r?\n/).filter((l) => !gone.has(l.trim())).join('\n');
  if (kept !== text) ctx.settings.set(KEY, kept);
  return true;
}
// Everything on a site is back.
function clear(host) { return remove(rules().rules.filter((r) => on(r, host)).map((r) => r.line)); }

let script = null;
const WHAT = new Set(['aim', 'again', 'wider', 'every', 'scroll']);
// What the window asks of the page while you're picking (ui/js/zap.js).
async function call(guest, ctl, { do: what, a = 0, b = 0, moves = true } = {}) {
  let host = '';
  try { const u = new URL(guest.getURL()); if (/^https?:$/.test(u.protocol)) host = u.hostname; } catch { host = ''; }
  if (!host) return null;
  const run = (code) => guest.executeJavaScriptInIsolatedWorld(WORLD, [{ code }]);
  const ask = (...args) => run(`globalThis.__bifrostZap ? globalThis.__bifrostZap(${args.map((v) => JSON.stringify(v)).join(', ')}) : null`);
  if (what === 'start') {
    if (!script) script = fs.readFileSync(path.join(__dirname, '..', 'preload', 'zap.js'), 'utf8').replace(/^\/\/.*\n/gm, '').trim();
    return run(`(${script})(${moves ? 'true' : 'false'})`);
  }
  if (what === 'end') return ask('end');
  if (WHAT.has(what)) return ask(what, Number(a) || 0, Number(b) || 0);
  if (what !== 'take') return null;
  const got = await ask('take');
  if (!got || !Array.isArray(got.lines)) return null;
  const out = { host, count: Number(got.count) || 1, label: String(got.label || '').slice(0, 40), lines: [] };
  // (a private window keeps nothing: it's gone till the page is loaded again)
  if (ctl.isPrivate) {
    const css = got.lines.map((l) => own(`${host}##${l}`)).filter(Boolean).map((r) => `:is(${r.sel}) { ${r.style || 'display: none !important'} }`).join('\n');
    if (css) await guest.insertCSS(css, { cssOrigin: 'user' });
    return Object.assign(out, { once: true });
  }
  out.lines = add(host, got.lines.map(String));
  return out;
}

module.exports = { KEY, changedHosts, own, rest, cssFor, countFor, add, remove, clear, call };
