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
const { withText, READ } = require('../../src/main/page-text');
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
zap.clear('www.example.com');
same('all of a site’s back, the rest left', filters, '||ads.example.com^\n! mine\nnews.org##.promo\n');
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
all++; try { new Function('return ' + READ); ok++; console.log('  ✓ the reader is a script that parses'); } catch (e) { console.log('  ✗ the reader is a script that parses: ' + e.message); }

console.log(`\nextras: ${ok}/${all} passed`);
process.exit(ok === all ? 0 : 1);
