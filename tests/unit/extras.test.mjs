// Zap's lines in "My filters", a macro among the launcher's results, and where a page is opened at the words it said.
//   node tests/unit/extras.test.mjs
import { createRequire } from 'node:module';
import Module from 'node:module';
const require = createRequire(import.meta.url);

// (what these take from Electron isn't used here)
const load = Module._load;
Module._load = function (id, ...rest) { return id === 'electron' ? { app: { getPath: () => '/nowhere', on() {} }, net: {} } : load.call(this, id, ...rest); };
const ctx = require('../../src/main/context');
let filters = '';
ctx.settings = { get: (p) => (p === 'privacy.adblock.customFilters' ? filters : null), set: (_p, v) => { filters = v; } };
const zap = require('../../src/main/zap');
const { withText, READ, PageText } = require('../../src/main/page-text');
const E = require('../../src/shared/engine');
const D = require('../../src/shared/defaults');

let ok = 0, all = 0;
const same = (name, got, want) => { all++; const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) { ok++; console.log('  ✓ ' + name); } else console.log(`  ✗ ${name}\n      got  ${a}\n      want ${b}`); };

// ---- zap
same('a site and a plain selector is Bifrost’s own', zap.own('example.com##.banner > div:nth-of-type(2)'), { hosts: ['example.com'], sel: '.banner > div:nth-of-type(2)', style: '' });
same('an id after the two marks', zap.own('a.example.com,b.org###wall').sel, '#wall');
same('…with a style', zap.own('example.com##body:style(overflow: auto !important)'), { hosts: ['example.com'], sel: 'body', style: 'overflow: auto !important' });
same('the rest is the ad blocker’s', ['##.ad', '||ads.example.com^', 'example.com#@#.x', 'example.com##+js(nowebrtc)', 'example.com##^script', 'example.com##div:has-text(Ad)', 'example.com##.x:upward(2)', 'example.*##.x', '~a.com,b.com##.x', 'example.com##.x { color: red }', '! a note', ''].map(zap.own), Array(12).fill(null));
filters = '||ads.example.com^\nexample.com##.promo\n! mine\nnews.org##.promo';
same('the engine gets the rest, in order', zap.rest(), '||ads.example.com^\n! mine');
same('a site’s style: its own, on its subdomains too', zap.cssFor('www.example.com'), '/* zapped */\n:root:root :is(.promo) { display: none !important }');
same('nothing for another site, or one that only ends like it', [zap.cssFor('example.org'), zap.cssFor('myexample.com')], ['', '']);
same('added once', [zap.add('www.example.com', ['.a', 'html:style(overflow: auto !important)']), zap.add('www.example.com', ['.a'])], [['www.example.com##.a', 'www.example.com##html:style(overflow: auto !important)'], []]);
same('counted without what only lets the page scroll', zap.countFor('www.example.com'), 2);
same('all of a site’s back, and what takes it out again', zap.clear('www.example.com'), ['example.com##.promo', 'www.example.com##.a', 'www.example.com##html:style(overflow: auto !important)']);
same('…the rest left', filters, '||ads.example.com^\n! mine\nnews.org##.promo\n');
filters = '! mine\nexample.com,news.org##.shared\nexample.com##.x::before\n';
same('a line that’s for others too stays for those, and one that isn’t Bifrost’s own as it is', [zap.clear('example.com'), filters], [['example.com##.shared'], '! mine\nnews.org##.shared\nexample.com##.x::before\n']);
zap.addLines(['example.com##.shared', 'not a line', 'example.com##.x:has-text(no)']);
same('taken out again; nothing else gets in that way', filters, '! mine\nnews.org##.shared\nexample.com##.x::before\nexample.com##.shared\n');
same('what’s drawn before or after something is the ad blocker’s', ['a.com##.x::before', 'a.com##.x:after', 'a.com##.x:watch-attrs(class)'].map(zap.own), [null, null, null]);
same('a name that only has such words in it is a name', [zap.own('a.com##.md\\:before\\:flex').sel, zap.own('a.com##[title="Note:if {any}"]').sel], ['.md\\:before\\:flex', '[title="Note:if {any}"]']);
same('a site with a _ in its name', zap.own('my_site.example.com##.x').hosts, ['my_site.example.com']);
filters = 'example.com##.promo\n';
same('only zaps: the engine’s text is as empty as with none', zap.rest(), '');
same('nothing that isn’t a selector gets in', zap.add('example.com', ['.x } body { display: none']), []);

// ---- a macro in the launcher
const L = structuredClone(D.DEFAULTS.launcher);
const cmds = [E.prep({ id: 'openSettings', title: 'Settings', category: 'Pages', url: '', keys: [] }), Object.assign(E.prep({ id: 'macro:1', title: 'Debate', category: 'Macro', url: '', keys: [] }), { macro: true })];
for (const c of cmds) c.tl = c.title.toLowerCase();
const bm = [E.prep({ url: 'https://debate.example.com/', title: 'Debate rounds', visitCount: 500, lastVisitTime: Date.now() })];
const rank = (raw) => { const q = E.parseQuery(raw, L, []); const c = { bookmarks: bm, visitIndex: new Map(), tabs: [], tabByKey: new Map(), commands: cmds, cache: {}, redirects: new Map(), picks: { byKey: new Map(), byInput: new Map() } }; return E.rank(q, L, E.searchLocal(q, L, c), [], c, { name: 'Google', url: 'https://g/?q=%s' }).map((it) => it.type); };
same('its whole name: nothing comes before it', rank('debate')[0], 'command');
same('part of it: it’s there, among the rest', rank('deb').includes('command'), true);
same('its key is a shortcut like any other', D.compileShortcuts({ keyboard: { shortcuts: {} }, macros: [{ id: '1', keys: ['Ctrl+Alt+D'] }] }).filter((c) => c.id === 'macro:1').length, 1);

// ---- the words a page is opened at
same('the words that were found, as they are', withText('https://a.com/x', '…slept \u0001less\u0002 \u0001than\u0002 a \u0001bird\u0002, and'), 'https://a.com/x#:~:text=less%20than%20a%20bird');
same('only those next to each other', withText('https://a.com/x', '\u0001keeper\u0002 slept for a long while \u0001grass\u0002'), 'https://a.com/x#:~:text=keeper');
same('an address with a place of its own keeps it', withText('https://a.com/x#top', '\u0001keeper\u0002'), 'https://a.com/x#top');
same('a dash is written out (it means something there)', withText('https://a.com/', '\u0001well-known\u0002'), 'https://a.com/#:~:text=well%2Dknown');
same('…which isn’t part of where the page is', ['https://a.com/x#:~:text=keeper', 'https://a.com/x#top:~:text=keeper', 'https://a.com/x#top', 'https://a.com/?q=:~:x', ''].map(E.bareUrl), ['https://a.com/x', 'https://a.com/x#top', 'https://a.com/x#top', 'https://a.com/?q=:~:x', '']);
all++; try { new Function('return ' + READ); ok++; console.log('  ✓ the reader is a script that parses'); } catch (e) { console.log('  ✗ the reader is a script that parses: ' + e.message); }

// ---- which sites' words aren't kept
let excluded = ['https://www.News.org/today', '*.chat.example', 'mail.example.com'];
const engines = D.DEFAULTS.search.engines;
ctx.settings = { get: (p) => (p === 'privacy.pageText.excluded' ? excluded : p === 'search.engines' ? engines : null) };
const words = new PageText();
same('sites left out, as you’d type them; banks always', ['https://news.org/', 'https://m.news.org/x', 'https://chat.example/', 'https://mail.example.com/', 'https://www.chase.com/', 'https://online.mybank.com/', 'https://accounts.google.com/', 'file:///x'].map((u) => words.allowed(u)), Array(8).fill(false));
same('…and not one that only ends like them', ['https://purchase.com/', 'https://mynews.org/', 'https://example.com/'].map((u) => words.allowed(u)), [true, true, true]);

same('a search engine’s results aren’t, its other pages are', ['https://www.google.com/search?q=owls&hl=en', 'https://duckduckgo.com/?q=owls', 'https://www.google.com/search?tbm=x', 'https://www.google.com/about', 'https://duckduckgo.com/'].map((u) => words.allowed(u)), [false, false, true, true, true]);

// ---- the words on disk: gone when they're forgotten
const { Worker } = await import('node:worker_threads');
const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bifrost-words-')), file = path.join(dir, 'pages.db');
const thread = () => {
  const w = new Worker(new URL('../../src/main/page-text-worker.js', import.meta.url), { workerData: { file }, stderr: true }), wait = new Map();
  let n = 0;
  w.on('message', ({ id, r, error }) => { wait.get(id)(error ? 'ERR ' + error : r); wait.delete(id); });
  return { stop: () => w.terminate(), ask: (m) => new Promise((done) => { wait.set(++n, done); w.postMessage(Object.assign({ id: n }, m)); }) };
};
const left = (word) => ['', '-wal'].some((x) => { try { return fs.readFileSync(file + x).includes(word); } catch { return false; } });
const said = (i, word) => ({ do: 'put', url: `https://s${i % 3}.example/${i}`, title: 'T', text: `${word} words of page ${i} `.repeat(30), sum: 's' + i, at: 1000 + i });
let th = thread();
for (let i = 0; i < 70; i++) await th.ask(said(i, i === 5 ? 'marmalade' : i < 60 ? 'pangolin' : 'quokka'));
same('found, and what isn’t a word finds nothing', [(await th.ask({ do: 'find', text: 'marmal', limit: 5 })).length, await th.ask({ do: 'find', text: '"..."', exact: true, limit: 5 }), await th.ask({ do: 'find', text: '—', limit: 5 })], [1, [], []]);
await th.ask({ do: 'forget', urls: ['https://s2.example/5', 'https://nowhere.example/'] }); await new Promise((r) => setTimeout(r, 600));
same('a page forgotten: nothing of it is left in the file', [left('marmalade'), left('pangolin'), (await th.ask({ do: 'stats' })).pages], [false, true, 69]);
await th.ask({ do: 'forget-range', start: 0, end: 1060 }); await new Promise((r) => setTimeout(r, 600));
same('many at once', [left('pangolin'), left('quokka'), (await th.ask({ do: 'stats' })).pages, (await th.ask({ do: 'find', text: 'quokka', limit: 20 })).length], [false, true, 10, 10]);
await th.ask({ do: 'forget-sites', hosts: ['s1.example'] });
same('a site', (await th.ask({ do: 'find', text: 'quokka', limit: 20 })).some((r) => /s1\.example/.test(r.url)), false);
await th.ask({ do: 'clear' });
same('all of it', [left('quokka'), (await th.ask({ do: 'stats' })).pages], [false, 0]);
await th.ask(said(1, 'again'));
same('kept again after that', (await th.ask({ do: 'find', text: 'again', limit: 5 })).length, 1);
await th.stop();
fs.writeFileSync(file, 'not a database '.repeat(500)); fs.rmSync(file + '-wal', { force: true }); fs.rmSync(file + '-shm', { force: true });
th = thread();
await th.ask(said(2, 'lentils'));
same('a file that’s broken starts again', (await th.ask({ do: 'find', text: 'lentils', limit: 5 })).length, 1);
await th.stop();
fs.rmSync(dir, { recursive: true, force: true });

// Whose icon a page's is: one for a site, and Google's own for each of what's under google.com.
const { siteKey } = require('../../src/main/icons');
same('a site’s icon', ['https://www.google.com/search?q=x', 'https://www.google.com/', 'https://google.com/maps/place/Omaha', 'https://www.google.com/maps', 'https://www.google.co.uk/travel/flights', 'https://maps.google.com/maps?q=x', 'https://www.example.com/maps', 'https://docs.google.com/spreadsheets/d/1/edit', 'https://docs.google.com/document/d/1/edit', 'https://docs.google.com/', 'file:///x'].map(siteKey),
  ['google.com', 'google.com', 'google.com/maps', 'google.com/maps', 'google.co.uk/travel', 'maps.google.com', 'example.com', 'docs.google.com/spreadsheets', 'docs.google.com/document', 'docs.google.com', '']);

console.log(`\nextras: ${ok}/${all} passed`);
process.exit(ok === all ? 0 : 1);
