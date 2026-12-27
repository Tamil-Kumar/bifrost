// YouTube's answers without their ads (src/main/youtube-edit.js, by the rules in src/shared/youtube-rules.json):
// the player's data, a watch page's own, Shorts' reels, the player's script; what each answer is; what's left
// alone; and what rules are taken (newer ones come from the repository: only ones that pass these checks).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const E = require(ROOT + '/src/main/youtube-edit.js');
const RULES = require(ROOT + '/src/shared/youtube-rules.json');
// The built-in rules, as Bifrost uses them.
const R = E.compile(RULES);
const Y = {
  playerData: (t) => R.edit('player', t), watchPage: (t) => R.edit('page', t), reels: (t) => R.edit('reels', t), playerScript: (t) => R.edit('script', t),
  kindOf: R.kindOf,
};

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else fail++;
  console.log(`  ${ok ? '✓' : '✗'} ${name}` + (ok ? '' : `\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`));
}

const response = { responseContext: {}, playabilityStatus: { status: 'OK' }, streamingData: { formats: [] },
  adPlacements: [{ adPlacementRenderer: { config: { kind: 'AD_PLACEMENT_KIND_START' } } }],
  playerAds: [{ playerLegacyDesktopWatchAdsRenderer: {} }],
  adSlots: [{ adSlotRenderer: {} }],
  videoDetails: { videoId: 'abc', title: 'A "playerAds" talk', shortDescription: 'adSlots: none\nadPlacements' } };
const text = JSON.stringify(response);
const out = JSON.parse(Y.playerData(text));
check('the player’s data: its ads renamed no_ads (none left to play), the rest as it was',
  [out.adPlacements, out.playerAds, out.adSlots, !!out.no_ads, out.streamingData, out.playabilityStatus.status], [undefined, undefined, undefined, true, { formats: [] }, 'OK']);
check('…keys only: the same words in a title or a description stay', [out.videoDetails.title, out.videoDetails.shortDescription], ['A "playerAds" talk', 'adSlots: none\nadPlacements']);
check('…with )]}\' before it, and nested (a watch page asked for by the page: [{ playerResponse }])',
  [JSON.parse(Y.playerData(")]}'\n" + text).slice(5)).adSlots, JSON.parse(Y.playerData(JSON.stringify([{ playerResponse: response }])))[0].playerResponse.adPlacements], [undefined, undefined]);
check('…nothing to change: the same text', Y.playerData('{"a":1}') === '{"a":1}', true);

const page = `<html><script>var ytInitialData = {"contents":{"adSlots":[1]}};</script><script nonce="x">var ytInitialPlayerResponse = ${text};var meta = document.createElement('meta');</script><p>"adPlacements": text</p></html>`;
const edited = Y.watchPage(page);
const inline = JSON.parse(/ytInitialPlayerResponse = (\{.*\});var meta/.exec(edited)[1]);
check('a watch page: its player data without ads', [inline.adPlacements, inline.playerAds, inline.adSlots, inline.videoDetails.videoId], [undefined, undefined, undefined, 'abc']);
check('…and nothing else in it changed', [edited.includes('var ytInitialData = {"contents":{"adSlots":[1]}};'), edited.includes('<p>"adPlacements": text</p>'), edited.length - page.length], [true, true, ('"no_ads"'.length * 3) - ('"adPlacements"'.length + '"playerAds"'.length + '"adSlots"'.length)]);
check('…braces in its strings don’t end it early', JSON.parse(/= (\{.*\});/.exec(Y.watchPage('<script>var ytInitialPlayerResponse = {"t":"} {\\"","adSlots":[2]};</script>'))[1]), { t: '} {"', no_ads: [2] });
check('…a page without one: the same', Y.watchPage('<html>nothing</html>'), '<html>nothing</html>');

const reel = (id, ad) => ({ command: { reelWatchEndpoint: Object.assign({ videoId: id }, ad ? { adClientParams: { isAd: true } } : {}) } });
const seq = { entries: [reel('r1'), reel('r-ad', true), reel('r2')], continuationEndpoint: { token: 'next' } };
const ids = (j) => j.entries.map((e) => e.command.reelWatchEndpoint.videoId);
check('Shorts: the ad reels taken out', ids(JSON.parse(Y.reels(JSON.stringify(seq)))), ['r1', 'r2']);
check('…inside another answer, and after )]}\'', [ids(JSON.parse(Y.reels(JSON.stringify({ reelWatchSequenceResponse: seq }))).reelWatchSequenceResponse), Y.reels(")]}'\n" + JSON.stringify(seq)).startsWith(")]}'\n")], [['r1', 'r2'], true]);
check('…none there, or not JSON: the same', [Y.reels(JSON.stringify({ entries: [reel('a')] })) === JSON.stringify({ entries: [reel('a')] }), Y.reels('adClientParams {') === 'adClientParams {'], [true, true]);

const script = 'var a=function(U){if(!U||!U.adPlacements&&!U.adSlots)return Wx(U);go()};b=function(k$){if(!k$||!k$.adPlacements&&!k$.adSlots){f()}}';
check('the player’s script: its check for a video without ads passes (whatever its variable)', Y.playerScript(script), 'var a=function(U){if(!U||0)return Wx(U);go()};b=function(k$){if(!k$||0){f()}}');
check('…not there: the same', Y.playerScript('if(!U||!U.ads)x()'), 'if(!U||!U.ads)x()');

check('which answer is which', [
  Y.kindOf('https://www.youtube.com/youtubei/v1/player?key=1&prettyPrint=false', 'Fetch'),
  Y.kindOf('https://m.youtube.com/youtubei/v1/get_watch?prettyPrint=false', 'XHR'),
  Y.kindOf('https://www.youtube.com/youtubei/v1/reel/reel_watch_sequence?prettyPrint=false', 'Fetch'),
  Y.kindOf('https://www.youtube.com/watch?v=abc', 'Document'),
  Y.kindOf('https://www.youtube.com/watch?v=abc&pbj=1', 'XHR'),
  Y.kindOf('https://www.youtube.com/playlist?list=PL1', 'Document'),
  Y.kindOf('https://www.youtube.com/s/player/a1b2c3d4/player_ias.vflset/en_US/base.js', 'Script'),
  Y.kindOf('https://www.youtube-nocookie.com/youtubei/v1/player', 'Fetch'),
], ['player', 'player', 'reels', 'page', 'player', 'page', 'script', 'player']);
check('…and what’s left alone: YouTube’s other answers, and other sites', [
  Y.kindOf('https://www.youtube.com/youtubei/v1/next', 'Fetch'), Y.kindOf('https://www.youtube.com/youtubei/v1/browse', 'Fetch'),
  Y.kindOf('https://www.youtube.com/s/player/a1/www-player.css', 'Stylesheet'), Y.kindOf('https://www.youtube.com/', 'Document'),
  Y.kindOf('https://notyoutube.com/youtubei/v1/player', 'Fetch'), Y.kindOf('https://youtube.com.example/watch?v=1', 'Document'), Y.kindOf('nonsense', 'Fetch'),
], ['', '', '', '', '', '', '']);

// ------------------------------------------------------------------------------------------------ the rules
const copy = () => JSON.parse(JSON.stringify(RULES));
const taken = (change) => { const r = copy(); change(r); try { E.compile(r); return true; } catch { return false; } };
check('the built-in rules: a version that says when they’re from, and everything YouTube’s pages need', [
  /^20\d{8}$/.test(String(RULES.version)), RULES.format === E.FORMAT, R.hold.length >= 6, R.page.skip.length > 3, R.page.hide.length > 10,
  R.page.skip.includes('.ytp-skip-ad-button'), R.page.hide.includes('ytd-ad-slot-renderer'),
], [true, true, true, true, true, true, true]);
check('an answer of a kind the rules don’t have: as it was', R.edit('nothing', '{"adSlots":[1]}'), '{"adSlots":[1]}');

// A page isn't held: its own tab changes the player's data in it as it comes (preload/adblock.js pageData), as this would have.
check('what’s done to a page can be done by its own tab, and which patterns are for pages', [
  R.inPage, R.hold.filter((h) => h.page).map((h) => h.pattern), R.hold.filter((h) => !h.page).length,
], [[{ after: 'ytInitialPlayerResponse', rename: [{ keys: ['adPlacements', 'adSlots', 'playerAds'], to: 'no_ads' }] }], ['/watch?*', '/playlist?*'], 4]);
check('…unless the rules ask for more than that: then it’s held', [
  ((r) => { r.edits.page.push({ do: 'rename', keys: ['x'], to: 'y' }); return E.compile(r).inPage; })(copy()),
  ((r) => { r.edits.page[0].edits.push({ do: 'replace', has: 'a', find: 'a', with: 'b' }); return E.compile(r).inPage; })(copy()),
  ((r) => { r.edits.page[0].after = 'yt.data'; return E.compile(r).inPage; })(copy()),
], [null, null, null]);
{
  const preload = fs.readFileSync(new URL('../../src/preload/adblock.js', import.meta.url), 'utf8');
  const src = preload.slice(preload.indexOf('function pageData('), preload.indexOf('// In the page\'s own world, where the player\'s methods are'));
  // A page: this first, then its scripts, one after another; then the page is all there.
  const page = (what, scripts) => {
    const w = vm.createContext({});
    vm.runInContext('globalThis.window = globalThis; const later = []; globalThis.addEventListener = (n, f) => { if (n === "DOMContentLoaded") later.push(f); };', w);
    const told = [];
    w.what = Object.assign({ parts: null, switches: null, ads: null }, what, { told: (id, data) => told.push([id, data]) });
    vm.runInContext(src + '; pageData(what.parts, what.switches, what.ads, what.told); delete globalThis.what;', w);
    const during = scripts.map((x) => { vm.runInContext(x, w); return vm.runInContext('Object.getOwnPropertyNames(globalThis).filter((k) => { const d = Object.getOwnPropertyDescriptor(globalThis, k); return !!d.get; }).join()', w); });
    vm.runInContext('for (const f of later) f();', w);
    return { get: (code) => JSON.parse(vm.runInContext('JSON.stringify(' + code + ')', w) || 'null'), told, during };
  };
  const both = (x) => { const as = page({ parts: R.inPage }, [x]).get('[globalThis.ytInitialPlayerResponse, globalThis.ytInitialData]'); const held = vm.createContext({}); vm.runInContext('globalThis.window = globalThis;', held); vm.runInContext(R.edit('page', x), held); return JSON.stringify(as) === vm.runInContext('JSON.stringify([globalThis.ytInitialPlayerResponse, globalThis.ytInitialData])', held); };
  const data = 'var a = 1; var ytInitialPlayerResponse = {"v":{"adSlots":[1]},"title":"\\"adSlots\\":","adPlacements":[{"t":"}{\\"adSlots\\": x"}]};var ytInitialData = {"adSlots":["kept"]};';
  check('in the page, as it would be here: strings, deeper ones, and nothing outside', [data, 'var ytInitialData = {"adSlots":1};', 'window.ytInitialPlayerResponse={"x":1}', 'var ytInitialPlayerResponse = {"list":[{"playerAds":{}},[{"adSlots":2}]]};'].map(both), [true, true, true, true]);
  const empty = page({ parts: R.inPage }, ['var ytInitialPlayerResponse = null;', 'var ytInitialPlayerResponse = {"adSlots":[1],"a":2};var ytInitialData = {};', 'ytInitialPlayerResponse = {"adSlots":[3]}']);
  check('…declared empty first, then given; what the page does with it after is its own', [empty.get('ytInitialPlayerResponse'), empty.during], [{ adSlots: [3] }, ['ytInitialPlayerResponse', '', '']]);
  check('…and it’s the same kind of property as the page’s own would have been', [page({ parts: R.inPage }, [data]), page({ parts: R.inPage }, ['var ytInitialPlayerResponse = null;'])].map((p) => p.get('[Object.getOwnPropertyDescriptor(globalThis, "ytInitialPlayerResponse")].map((d) => [!!d.get, d.writable, d.enumerable, d.configurable])[0]')), [[false, true, true, false], [false, true, true, false]]);
  check('…one that never comes leaves nothing behind', page({ parts: R.inPage }, ['var other = 1;']).get('"ytInitialPlayerResponse" in globalThis'), false);
  // Its settings, in any of its pages: some of its switches another way.
  const CFG = 'var ytcfg={d:function(){return ytcfg.data_||(ytcfg.data_={})},get:function(k){return ytcfg.d()[k]},set:function(){var a=arguments;if(a.length>1)ytcfg.d()[a[0]]=a[1];else{var k;for(k in a[0])ytcfg.d()[k]=a[0][k]}}};window.ytcfg.set("EMERGENCY_BASE_URL","/x");window.__set=ytcfg.set;';
  const settings = (on) => `ytcfg.set({"CLIENT_NAME":"WEB","EXPERIMENT_FLAGS":{"a_flag":true,"web_streaming_watch":${on},"web_streaming_watch_other":true},"n":1});`;
  const flags = 'ytcfg.get("EXPERIMENT_FLAGS")', OFF = { a_flag: true, web_streaming_watch: false, web_streaming_watch_other: true };
  const one = page({ switches: R.page.switches }, [CFG, settings(true), 'window.__after = ytcfg.set !== window.__set;']);
  check('a page’s switches: the one the rules say, before anything has read it, and no other; its settings’ own function is back after', [one.get(flags), one.get('[ytcfg.get("EMERGENCY_BASE_URL"), ytcfg.get("CLIENT_NAME"), ytcfg.get("n"), window.__after]'), one.during], [OFF, ['/x', 'WEB', 1, true], ['', '', '']]);
  check('…off already, set by itself, or not there: as they are', [
    page({ switches: R.page.switches }, [CFG, settings(false)]).get(flags), page({ switches: R.page.switches }, [CFG, 'ytcfg.set("EXPERIMENT_FLAGS",{"web_streaming_watch":true})']).get(flags),
    page({ switches: R.page.switches }, [CFG, 'ytcfg.set({"EXPERIMENT_FLAGS":{"b":true}})']).get(flags), page({ switches: R.page.switches }, ['var ytcfg = 5;']).get('ytcfg'), page({ switches: R.page.switches }, ['var x = 1;']).get('"ytcfg" in globalThis')],
  [OFF, { web_streaming_watch: false }, { b: true }, 5, false]);
  const video = (id, ads, status = 'OK') => `var ytInitialPlayerResponse = {"playabilityStatus":{"status":"${status}"},${ads}"videoDetails":{"videoId":"${id}","title":"x"}};`;
  const watch = (...x) => page({ switches: R.page.switches, parts: R.inPage, ads: R.ask.adKeys }, [CFG, settings(true), ...x]);
  const w = watch(video('v-1_a', '"adSlots":[{"a":1}],'));
  check('a watch page: both, and it’s told which video had ads, with its data as the page has it', [w.get(flags).web_streaming_watch, w.get('Object.keys(ytInitialPlayerResponse).sort()'), w.told], [false, ['no_ads', 'playabilityStatus', 'videoDetails'], [['v-1_a', '{"playabilityStatus":{"status":"OK"},"videoDetails":{"videoId":"v-1_a","title":"x"},"no_ads":[{"a":1}]}']]]);
  check('…not one that had none, or that can’t be played', [watch(video('none', '')).told, watch(video('empty', '"adPlacements":[],"adSlots":[ ],')).told, watch(video('cannot', '"adSlots":[{"a":1}],', 'UNPLAYABLE')).told], [[], [], []]);
}

// What YouTube changes, followed by newer rules alone: a key's new name, a new address, another wording of the
// player's check, another mark on an ad reel.
const newer = copy();
newer.version = RULES.version + 1;
newer.hold.push('/youtubei/v2/player*');
newer.answers.unshift({ kind: 'player', path: '^/youtubei/v2/player(/|$)' });
newer.edits.player[0].keys.push('adBreaks');
newer.edits.script.push({ do: 'replace', has: '.adBreaks&&', find: 'if\\(!([\\w$]+)\\.adBreaks&&([\\w$]+)\\)', with: 'if(0&&$2)' });
newer.edits.reels.push({ do: 'prune', list: 'entries', where: ['command', 'reelWatchEndpoint', 'sponsored'] });
newer.page.skip.push('.ytp-new-skip');
const N = E.compile(newer);
check('newer rules: a new key, a new address, another check in the player and another mark on an ad reel are followed', [
  JSON.parse(N.edit('player', '{"adBreaks":[1],"adSlots":[2],"x":1}')),
  N.kindOf('https://www.youtube.com/youtubei/v2/player?x=1', 'Fetch'), R.kindOf('https://www.youtube.com/youtubei/v2/player?x=1', 'Fetch'),
  N.edit('script', 'if(!a.adBreaks&&b){x()}'),
  JSON.parse(N.edit('reels', JSON.stringify({ entries: [{ command: { reelWatchEndpoint: { videoId: 'a' } } }, { command: { reelWatchEndpoint: { videoId: 'b', sponsored: true } } }] }))).entries.length,
  N.hold.some((h) => h.pattern === '/youtubei/v2/player*' && !h.page), N.page.skip.includes('.ytp-new-skip'), N.version > R.version,
], [{ no_ads: [2], x: 1 }, 'player', '', 'if(0&&b){x()}', 1, true, true, true]);
check('…a replacement’s $ signs mean what they do in one; a renamed key’s don’t', [
  E.compile(Object.assign(copy(), { edits: { player: [{ do: 'rename', keys: ['a'], to: '$b' }] }, answers: [{ kind: 'player', path: '^/x$' }] })).edit('player', '{"a":1}'),
], ['{"$b":1}']);

check('rules that aren’t taken: for another version of Bifrost, without a version, or not rules at all', [
  taken((r) => { r.format = 2; }), taken((r) => { delete r.version; }), taken((r) => { r.version = '2026111601'; }), taken((r) => { r.version = -1; }),
  (() => { try { E.compile(null); return true; } catch { return false; } })(), (() => { try { E.compile([]); return true; } catch { return false; } })(), (() => { try { E.compile('x'); return true; } catch { return false; } })(),
], [false, false, false, false, false, false, false]);
check('…with something to do that this version doesn’t know, or done wrongly', [
  taken((r) => { r.edits.player.push({ do: 'run', code: 'alert(1)' }); }),
  taken((r) => { r.edits.player.push({ do: 'constructor' }); }),
  taken((r) => { r.edits.player[0].keys = ['a"b']; }),
  taken((r) => { r.edits.player[0].to = 'x y'; }),
  taken((r) => { r.edits.script[0].find = '('; }),
  taken((r) => { r.edits.script[0].find = 'a'.repeat(401); }),
  taken((r) => { delete r.edits.script[0].has; }),
  taken((r) => { r.edits.page[0].edits.push({ do: 'inside', after: 'x', edits: [{ do: 'rename', keys: ['a'], to: 'b' }] }); }),
  taken((r) => { r.edits.page[0].after = 'a(b'; }),
  taken((r) => { r.edits.reels[0].where = []; }),
  taken((r) => { r.edits.player = []; }),
  taken((r) => { r.edits.player = new Array(13).fill({ do: 'rename', keys: ['a'], to: 'b' }); }),
], new Array(12).fill(false));
check('…with answers of a kind they have no edits for, a broken address, or answers to hold from somewhere else', [
  taken((r) => { r.answers.push({ kind: 'other', path: '^/x$' }); }),
  taken((r) => { r.answers[0].path = '['; }),
  taken((r) => { r.answers[0].from = 'anyone'; }),
  taken((r) => { r.hold.push('https://example.com/*'); }),
  taken((r) => { r.hold.push('*'); }),
  taken((r) => { r.hold = []; }),
], new Array(6).fill(false));
check('…with something to hide or press that’s more than a selector', [
  taken((r) => { r.page.hide.push('a { } body { display: none'); }),
  taken((r) => { r.page.hide.push('a, b; color: red'); }),
  taken((r) => { r.page.skip.push('x /* y'); }),
  taken((r) => { r.page.skip.push('@import "x"'); }),
  taken((r) => { r.page.hide.push('a\nb'); }),
  taken((r) => { r.page.hide = 'ytd-ad-slot-renderer'; }),
  taken((r) => { r.page.skip.push(''); }),
], new Array(7).fill(false));
check('…and they can’t reach past YouTube, whatever they say', [
  N.kindOf('https://example.com/youtubei/v2/player', 'Fetch'),
  E.compile(Object.assign(copy(), { answers: [{ kind: 'player', path: '.*' }] })).kindOf('https://accounts.google.com/signin', 'Document'),
  E.compile(Object.assign(copy(), { answers: [{ kind: 'player', path: '.*' }] })).kindOf('https://www.youtube.com/anything', 'Fetch'),
], ['', '', 'player']);
check('edits are done one after another, and one that finds nothing changes nothing', (() => {
  const r = copy();
  r.edits.reels = [{ do: 'prune', list: 'entries', where: ['x'] }, { do: 'prune', has: 'adClientParams', list: 'entries', where: ['command', 'reelWatchEndpoint', 'adClientParams', 'isAd'] }];
  return ids(JSON.parse(E.compile(r).edit('reels', JSON.stringify(seq))));
})(), ['r1', 'r2']);

console.log(`\nyoutube-edit: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
