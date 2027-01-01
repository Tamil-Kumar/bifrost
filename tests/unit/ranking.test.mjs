// The launcher's ranking (shared/engine.js): what you use more comes first. Visits, recency, and what you
// opened from the launcher (picks), most of all for what you'd typed to find it.
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const E = require(path.join(ROOT, 'src', 'shared', 'engine.js'));
const D = require(path.join(ROOT, 'src', 'shared', 'defaults.js'));

let pass = 0, fail = 0;
function check(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + e.message); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const clone = (o) => JSON.parse(JSON.stringify(o));
const DAY = 864e5, now = Date.now();
const ENGINE = { name: 'Google', url: 'https://www.google.com/search?q=%s' };

// Three bookmarks that match "docs" exactly as well, added a year ago.
function world({ visits = {}, picks = null } = {}) {
  const bookmarks = [
    { id: 1, title: 'Docs alpha', url: 'https://alpha.example/', path: ['Bar'], dateAdded: now - 365 * DAY },
    { id: 2, title: 'Docs beta', url: 'https://beta.example/', path: ['Bar'], dateAdded: now - 365 * DAY },
    { id: 3, title: 'Docs gamma', url: 'https://gamma.example/', path: ['Bar'], dateAdded: now - 365 * DAY },
  ].map((b) => E.prep(b));
  const visitIndex = new Map();
  for (const [url, [n, daysAgo]] of Object.entries(visits)) {
    const h = E.prep({ url, title: url, visitCount: n, lastVisitTime: now - daysAgo * DAY });
    visitIndex.set(h.key, h);
  }
  return { bookmarks, visitIndex, redirects: new Map(), picks: picks || { byKey: new Map(), byInput: new Map() }, tabs: [], tabByKey: new Map(), commands: [], activeTab: null, cache: {} };
}
function picks(list) {
  // list: [[typed, url, times, daysAgo]]
  const byKey = new Map(), byInput = new Map();
  for (const [typed, url, n, daysAgo = 0] of list) {
    const p = E.prep({ url });
    const last = now - daysAgo * DAY;
    const e = byKey.get(p.key) || { n: 0, last: 0, pk: p.pk };
    byKey.set(p.key, { n: e.n + n, last: Math.max(e.last, last), pk: p.pk });
    if (typed) {
      const m = byInput.get(typed) || new Map();
      m.set(p.key, { n, last });
      byInput.set(typed, m);
    }
  }
  return { byKey, byInput };
}
const L0 = () => Object.assign(clone(D.DEFAULTS.launcher), { sources: Object.assign(clone(D.DEFAULTS.launcher.sources), { suggestions: { enabled: false, weight: 0.55, max: 5 } }) });
const order = (raw, ctx, L = L0()) => {
  const q = E.parseQuery(raw, L, []);
  return E.rank(q, L, E.searchLocal(q, L, ctx), [], ctx, ENGINE).filter((it) => it.type !== 'search').map((it) => it.title.replace('Docs ', ''));
};

check('with nothing to go on, equal matches tie (in the order they come)', () => {
  const o = order('docs', world());
  assert(o.length === 3, JSON.stringify(o));
});

check('the bookmark you visit more comes first, typing', () => {
  const ctx = world({ visits: { 'https://gamma.example/page': [12, 1], 'https://beta.example/': [3, 1] } });
  const o = order('docs', ctx);
  assert(o.join() === 'gamma,beta,alpha', o.join());
});

check('…and before you type ("Most-used bookmarks")', () => {
  const ctx = world({ visits: { 'https://gamma.example/x': [12, 1], 'https://beta.example/': [3, 1] } });
  const L = Object.assign(L0(), { emptyState: 'bookmarks' });
  const o = E.startState(L, ctx).filter((it) => it.type === 'bookmark').map((it) => it.title.replace('Docs ', ''));
  assert(o.join() === 'gamma,beta,alpha', o.join());
});

check('visits to a page under the bookmark count for it (github.com/me → the repo)', () => {
  const ctx = world({ visits: { 'https://alpha.example/deep/page?x=1': [20, 2] } });
  const o = order('docs', ctx);
  assert(o[0] === 'alpha', o.join());
});

check('a recent visit beats an old one with the same count', () => {
  const ctx = world({ visits: { 'https://beta.example/': [5, 1], 'https://gamma.example/': [5, 90] } });
  const o = order('docs', ctx);
  assert(o.indexOf('beta') < o.indexOf('gamma'), o.join());
});

check('Visit count at 0 and Recency at 0: only the match counts', () => {
  const ctx = world({ visits: { 'https://gamma.example/': [50, 0] } });
  const L = Object.assign(L0(), { wVisits: 0, wRecency: 0 });
  const q = E.parseQuery('docs', L, []);
  const items = E.searchLocal(q, L, ctx);
  const scores = new Set(items.map((it) => it.score.toFixed(6)));
  assert(scores.size === 1, 'scores differ: ' + [...scores].join(', '));
});

check('opening a bookmark from the launcher counts as using it (no visits needed)', () => {
  const ctx = world({ picks: picks([['', 'https://beta.example/', 4]]) });
  const o = order('docs', ctx);
  assert(o[0] === 'beta', o.join());
});

check('what you opened for what you typed comes first for it, over a more visited one', () => {
  const ctx = world({ visits: { 'https://gamma.example/': [30, 0] }, picks: picks([['docs', 'https://alpha.example/', 3]]) });
  const o = order('docs', ctx);
  assert(o[0] === 'alpha', o.join());
});

check('…and for the start of it, and a little more of it', () => {
  const ctx = world({ visits: { 'https://gamma.example/': [30, 0] }, picks: picks([['doc', 'https://alpha.example/', 3]]) });
  assert(order('do', ctx)[0] === 'alpha', 'typing "do": ' + order('do', ctx).join());
  assert(order('docs', ctx)[0] === 'alpha', 'typing "docs": ' + order('docs', ctx).join());
});

check('…but not for something else you type', () => {
  const ctx = world({ visits: { 'https://gamma.example/': [30, 0] }, picks: picks([['alpha', 'https://alpha.example/', 3]]) });
  // (typing "docs": alpha was opened for "alpha", not for this; its picks still count as use, so it's second)
  const o = order('docs', ctx);
  assert(o[0] === 'gamma', o.join());
});

check('Learn from what you open off: picks change nothing', () => {
  const ctx = world({ visits: { 'https://gamma.example/': [30, 0] }, picks: picks([['docs', 'https://alpha.example/', 9]]) });
  const L = Object.assign(L0(), { learnPicks: false });
  assert(order('docs', ctx, L)[0] === 'gamma', order('docs', ctx, L).join());
});

check('a command you run from the launcher comes first for what you typed to find it', () => {
  const ctx = world();
  ctx.commands = D.COMMANDS.filter((c) => /split/i.test(c.title)).map((c) => E.prep({ id: c.id, title: c.title, category: c.category, url: '', keys: c.keys }));
  const L = L0();
  const q = E.parseQuery('split', L, []);
  const first = (c) => E.rank(q, L, E.searchLocal(q, L, c), [], c, ENGINE).filter((it) => it.type === 'command')[0];
  const before = first(ctx);
  const other = ctx.commands.find((c) => c.id !== before.command);
  ctx.picks = { byKey: new Map(), byInput: new Map([['split', new Map([['cmd:' + other.id, { n: 3, last: now }]])]]) };
  ctx.cache = {};
  const after = first(ctx);
  assert(after.command === other.id, `${before.command} stayed first, not ${other.id}`);
});

check('a command only scattered through by what you typed stays out (after ">" it comes up)', () => {
  const ctx = world();
  ctx.commands = D.COMMANDS.map((c) => E.prep({ id: c.id, title: c.title, category: c.category, url: '', keys: c.keys }));
  const L = L0();
  const cmds = (text) => { const q = E.parseQuery(text, L, []); ctx.cache = {}; return E.rank(q, L, E.searchLocal(q, L, ctx), [], ctx, ENGINE).filter((it) => it.type === 'command').map((it) => it.command); };
  // "exa" is in "nEXt tAb" only letter by letter: not what was meant
  assert(!cmds('exa').includes('nextTab'), 'exa brought up: ' + cmds('exa').join());
  // the letters close together still find it: "splt" → Split view
  assert(cmds('splt').some((id) => /split/i.test(id)), 'splt found: ' + cmds('splt').join());
  // a word's start does: "next t"
  assert(cmds('next t').includes('nextTab'), 'next t found: ' + cmds('next t').join());
  assert(cmds('> exa').includes('nextTab'), 'after ">": ' + cmds('> exa').join());
});

check('a sentence finds what has its words, not a long text with their letters somewhere', () => {
  const g = (q) => ['https://www.google.com/search?q=' + encodeURIComponent(q) + '&ei=pLaNxYz9Q4Om&ved=0ahUKEwiMseFq', q + ' - Google Search'];
  const card = 'what is functionally eliminated in this debate card Similarly, invasive species can introduce novel threats to native ecosystems, and because research on inline monitoring is limited, plans fail. Citations omitted. Managers have to do early detection in place before the species spread, and the msef efforts have to be funded.';
  const pages = [g(card), ['https://github.com/a/b', 'a/b: a tool'], ['https://calendar.google.com/calendar/u/0/r', 'Google Calendar'], ['https://docs.google.com/document/d/1xY/edit', 'MSEF research plan - Google Docs'], g('what does nsda stand for'), ['https://ja.wikipedia.org/wiki/x', '東京都の天気予報']];
  const ctx = world(); ctx.bookmarks = [];
  for (const [url, title] of pages) { const h = E.prep({ url, title, visitCount: 9, lastVisitTime: now }); ctx.visitIndex.set(h.key, h); }
  const L = L0(), found = (text) => { const q = E.parseQuery(text, L, []); ctx.cache = {}; return E.searchLocal(q, L, ctx).map((it) => it.title.slice(0, 12)).join('|'); };
  const is = (text, want) => assert(found(text) === want, `${text}: ${found(text)}`);
  is('do i have to have inline citations in the MSEF research plan', '');
  is('msef research plan', 'MSEF researc'); is('is the msef plan in my docs', 'MSEF researc'); is('whats nsda?', 'what does ns');
  is('invasive species', 'what is func'); is('hub', 'a/b: a tool'); is('gthb', 'a/b: a tool'); is('gcal', 'Google Calen'); is('天気', '東京都の天気予報');
});

// ---------------------------------------------------------------- the sources beyond Waypoint's
const C = require(path.join(ROOT, 'src', 'shared', 'calc.js'));
function more({ closed = [], remote = [], downloads = [], spaces = [] } = {}) {
  const w = world();
  w.closed = closed.map((c, i) => E.prep({ url: c.url, title: c.title, closed: now - (c.minsAgo || i) * 60e3, closedId: 100 + i }));
  w.remote = remote.map((r) => E.prep({ url: r.url, title: r.title, device: r.device || 'Laptop', updated: now - 3600e3 }));
  w.downloads = downloads.map((d, i) => E.prepDownload({ id: 7 + i, filename: d.name, url: d.url || 'https://files.example/' + d.name, path: '/home/u/Downloads/' + d.name, state: 'completed', exists: true, total: 1000, started: now - (d.daysAgo || 0) * DAY }));
  w.spaces = spaces.map((n, i) => E.prepSpace({ id: 'w' + i, name: n, icon: 'code', tabCount: 3 }));
  return w;
}
const results = (raw, ctx, L = L0(), answer = null) => {
  const q = E.parseQuery(raw, L, []);
  return E.rank(q, L, E.searchLocal(q, L, ctx), [], Object.assign(ctx, { answer }), ENGINE);
};

check('tabs you closed, other computers’ tabs, downloads and spaces: found by name, each as its own kind', () => {
  const w = more({ closed: [{ url: 'https://recipes.example/pasta', title: 'Pasta recipe' }], remote: [{ url: 'https://recipes.example/curry', title: 'Curry recipe', device: 'PC' }],
    downloads: [{ name: 'recipe-book.pdf' }], spaces: ['Recipes', 'Work'] });
  const r = results('recipe', w);
  const kinds = new Set(r.map((it) => it.type));
  for (const k of ['closed', 'remote', 'download', 'space']) assert(kinds.has(k), 'no ' + k + ': ' + JSON.stringify(r.map((it) => it.type + ':' + it.title)));
  const dl = r.find((it) => it.type === 'download');
  assert(dl.path === '/home/u/Downloads/recipe-book.pdf' && dl.downloadId === 7 && dl.title === 'recipe-book.pdf', JSON.stringify(dl));
  assert(r.find((it) => it.type === 'remote').device === 'PC' && r.find((it) => it.type === 'closed').closedId === 100 && r.find((it) => it.type === 'space').spaceId === 'w0', 'their details');
});
check('each new source has its own prefix, and lists everything after it with nothing typed', () => {
  const w = more({ closed: [{ url: 'https://a.example/', title: 'A', minsAgo: 5 }, { url: 'https://b.example/', title: 'B', minsAgo: 1 }], downloads: [{ name: 'x.zip', daysAgo: 2 }, { name: 'y.zip', daysAgo: 1 }], remote: [{ url: 'https://c.example/', title: 'C' }], spaces: ['Work'] });
  const L = L0();
  const only = (raw) => { const q = E.parseQuery(raw, L, []); return q.only; };
  assert(only('< a') === 'closed' && only('& c') === 'remote' && only('~ x') === 'downloads' && only('= 2+2') === 'answers', [only('< a'), only('& c'), only('~ x'), only('= 2+2')].join());
  assert(JSON.stringify(E.browse('closed', L, w).map((it) => it.title)) === '["B","A"]', 'closed, newest first: ' + JSON.stringify(E.browse('closed', L, w).map((it) => it.title)));
  assert(JSON.stringify(E.browse('downloads', L, w).map((it) => it.title)) === '["y.zip","x.zip"]', 'downloads, newest first');
  assert(E.browse('remote', L, w).length === 1 && E.browse('spaces', L, w).length === 1, 'remote and spaces');
  const r = results('< b', w);
  assert(r.length && r.every((it) => it.type === 'closed' || it.type === 'search'), 'after "<", only closed tabs: ' + JSON.stringify(r.map((it) => it.type)));
});
check('each kind is held to its own max, and turned off it’s gone', () => {
  const w = more({ downloads: [1, 2, 3, 4, 5].map((n) => ({ name: 'report-' + n + '.pdf' })) });
  const L = L0();
  assert(results('report', w, L).filter((it) => it.type === 'download').length === 3, 'not 3');
  L.sources.downloads.max = 1;
  assert(results('report', w, L).filter((it) => it.type === 'download').length === 1, 'not 1');
  L.sources.downloads.enabled = false;
  assert(!results('report', w, L).some((it) => it.type === 'download'), 'still there turned off');
});
check('a tab you closed comes before the same page in history (it comes back with its back and forward)', () => {
  const w = more({ closed: [{ url: 'https://news.example/story', title: 'Big story' }] });
  const h = E.prep({ url: 'https://news.example/story', title: 'Big story', visitCount: 3, lastVisitTime: now - 600e3 });
  w.visitIndex.set(h.key, h);
  const r = results('big story', w);
  assert(r[0].type === 'closed' && !r.some((it) => it.type === 'history'), JSON.stringify(r.map((it) => it.type)));
});
check('a sum’s answer comes first, before the web search row; after "=" it’s all there is', () => {
  const w = more();
  const L = L0();
  const r = results('12*7.5', w, L, C.answer('12*7.5'));
  assert(r[0].type === 'answer' && r[0].title === '90' && r[0].copy === '90' && r[1].type === 'search', JSON.stringify(r.map((it) => it.type + ':' + it.title)));
  const f = results('= 42', w, L, C.answer('42', { force: true }));
  assert(f.length === 1 && f[0].type === 'answer' && f[0].title === '42', JSON.stringify(f));
  assert(!results('docs', world(), L, null).some((it) => it.type === 'answer'), 'an answer for words');
});

check('a page of search results says what it was a search for: Google’s and your own engine’s, and nothing else', () => {
  const G = ENGINE.url, DDG = 'https://duckduckgo.com/?q=%s';
  for (const [url, tpl, want] of [
    ['https://www.google.com/search?q=millard+north+high+school+address&sca_esv=1&source=hp', G, 'millard north high school address'],
    ['https://www.google.com/search?q=millard%20north%202026-2027%20handbook&authuser=0#ip=1', DDG, 'millard north 2026-2027 handbook'],
    ['https://google.co.uk/search?tbm=isch&q=caf%C3%A9%20%26%20bar', G, 'café & bar'],
    ['https://www.google.com/search?q=c%2B%2B', G, 'c++'],
    ['https://duckduckgo.com/?t=h_&q=blue+shoes', DDG, 'blue shoes'], ['https://duckduckgo.com/?q=blue+shoes', G, ''], ['https://duckduckgo.com/', DDG, ''],
    ['https://www.google.com/search?vsrid=abc', G, ''], ['https://www.google.com/', G, ''], ['https://www.google.com/maps/search/pizza', G, ''], ['https://www.google.com/maps?q=pizza', G, ''],
    ['https://google.com.evil.example/search?q=x', G, ''], ['https://notgoogle.com/search?q=x', G, ''], ['https://scholar.google.com/scholar?q=x', G, ''],
    ['https://example.com/search?q=x', '', ''], ['bifrost://settings/?q=x', G, ''], ['', undefined, ''], ['not an address', G, ''],
    ['https://example.com/find/?words=x+y', 'https://www.example.com/find?words=%s&lang=en', 'x y'], ['https://example.com/find/x', 'https://example.com/find/%s', ''],
  ]) assert(E.searchedFor(url, tpl) === want, `${url}: ${JSON.stringify(E.searchedFor(url, tpl))}`);
});

check('a search made several times is one: as used as all of them, at its latest address, with the tab it’s open in', () => {
  const g = (q, extra) => `https://www.google.com/search?q=${q}&${extra}`;
  for (const [a, b, same] of [
    [g('blue+shoes', 'ei=1'), g('Blue%20%20shoes', 'ei=2&sca_esv=3'), true], [g('blue+shoes', 'ei=1'), g('blue+shoes', 'start=10'), true], [g('blue+shoes', 'ei=1'), 'https://google.com/search?q=blue+shoes', true],
    [g('blue+shoes', 'ei=1'), g('blue+shoes', 'udm=2'), false], [g('blue+shoes', 'udm=2'), g('blue+shoes', 'tbm=isch'), true], [g('blue+shoes', ''), g('blue+shoe', ''), false], [g('blue+shoes', ''), 'https://www.bing.com/search?q=blue+shoes', false],
  ]) assert((E.searchKey(a) === E.searchKey(b)) === same && E.searchKey(a), `${a} and ${b}`);
  for (const u of ['https://www.google.com/', 'https://www.google.com/search', 'https://www.google.com/search?q=+', 'https://www.google.com/maps/search/x?q=x', 'https://example.com/search?q=x', 'https://google.com.evil.example/search?q=x', 'not an address', '']) assert(E.searchKey(u) === '', u);
  const visits = { [g('docs', 'ei=1')]: [2, 9], [g('docs', 'ei=2')]: [1, 3], [g('docs', 'ei=2&start=10')]: [1, 1], [g('docs+again', 'ei=5')]: [3, 5], [g('docs', 'udm=2&ei=7')]: [1, 2] };
  const ctx = world({ visits }), L = L0(), q = E.parseQuery('docs', L, []);
  const rows = E.rank(q, L, E.searchLocal(q, L, ctx), [], ctx, ENGINE).filter((it) => it.type === 'history');
  assert(rows.length === 3 && rows.filter((r) => r.url === g('docs', 'ei=2')).length === 1 && !rows.some((r) => /ei=1|start/.test(r.url)), JSON.stringify(rows.map((r) => r.url)));
  assert(rows[0].url === g('docs', 'ei=2'), 'used four times in all, and first: ' + rows[0].url);
  const old = Object.assign(L0(), { emptyState: 'history', maxResults: 10 });
  const start = E.startState(old, ctx).filter((r) => r.type === 'history');
  assert(start.length === 3 && start[0].url.includes('start=10'), 'before anything’s typed: ' + JSON.stringify(start.map((r) => r.url)));
  // what you picked it for counts wherever it was made
  const learned = world({ visits, picks: picks([['do', g('docs', 'ei=1'), 6]]) }), q2 = E.parseQuery('do', L, []);
  assert(E.rank(q2, L, E.searchLocal(q2, L, learned), [], learned, ENGINE).find((it) => it.type === 'history').url === g('docs', 'ei=2'), 'picked before, at another address');
  const tab = E.prep({ url: g('docs', 'ei=99'), title: 'docs - Google Search', lastActive: now, ref: { tabId: 't1', wcId: 5 } });
  const open = Object.assign(world({ visits }), { tabs: [tab], tabByKey: new Map([[tab.key, tab], ['search ' + tab.sk, tab]]) });
  const both = E.rank(q, L, E.searchLocal(q, L, open), [], open, ENGINE).filter((it) => it.sk === tab.sk);
  assert(both.length === 1 && both[0].tab && both[0].tab.tabId === 't1', 'open in a tab: ' + JSON.stringify(both));
});

console.log(`\nranking: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
