// A video's data asked for without ads (src/main/youtube-ask.js, by the rules in src/shared/youtube-rules.json): which of YouTube's
// requests are changed and how, what the page gets back, and what happens when YouTube refuses to answer that way, answers with ads all the
// same, or sends nothing of the video after it.
import { createRequire } from 'node:module';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { Asking, read, fields, bytes } = require(ROOT + '/src/main/youtube-ask.js');
const { compile } = require(ROOT + '/src/main/youtube-edit.js');
const RULES = require(ROOT + '/src/shared/youtube-rules.json');
const ask = compile(RULES).ask;

let pass = 0, fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else fail++;
  console.log(`  ${ok ? '✓' : '✗'} ${name}` + (ok ? '' : `\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`));
}

// A request as YouTube's page makes it (what a click sends: compressed, the video's part next to the rest of the page's).
const context = { client: { clientName: 'WEB', clientVersion: '2.20261226', hl: 'en' }, user: {} };
const one = (videoId, more = {}, play = {}) => Object.assign({ videoId, params: 'ygUQYmxlbmRlciB0dXRvcmlhbA%3D%3D', playbackContext: { contentPlaybackContext: Object.assign({ currentUrl: '/watch?v=' + videoId, lactMilliseconds: '120' }, play), devicePlaybackCapabilities: {} }, racyCheckOk: false }, more);
const gz = (o) => zlib.gzipSync(Buffer.from(JSON.stringify(o)));
const player = (videoId, more, play) => gz(Object.assign({ context }, one(videoId, more, play)));
const watch = (videoId, more, play) => gz({ context, playerRequest: one(videoId, more, play), watchNextRequest: { videoId, params: 'ygUQ' } });
const open = (b) => JSON.parse((b[0] === 0x1f ? zlib.gunzipSync(b) : b).toString());
const paramsOf = (b) => { const o = open(b); return (o.playerRequest || o).params; };
const hex = (params) => Buffer.from(decodeURIComponent(params), 'base64').toString('hex');
const SEARCH = hex('ygUQYmxlbmRlciB0dXRvcmlhbA%3D%3D'), FIRST = ask.params[0].toString('hex'), SECOND = ask.params[1].toString('hex');

// YouTube: answers by what's in the params. ads: it has some for this viewer; refuses / ignores: the ways it does that to.
function youtube({ ads = true, refuses = [], ignores = [], unplayable = [] } = {}) {
  const Y = { asked: [], refuses: new Set(refuses), ignores: new Set(ignores) };
  Y.answer = (b) => {
    const o = open(b), r = o.playerRequest || o, h = r.params ? hex(r.params) : '';
    const way = h.endsWith(FIRST) ? 'first' : h.endsWith(SECOND) ? 'second' : 'plain';
    Y.asked.push(way);
    const a = { playabilityStatus: { status: 'OK' }, videoDetails: { videoId: r.videoId, title: 'A "playerAds" talk: \\"adSlots\\":[{' }, streamingData: {}, playerConfig: { audioConfig: { loudnessDb: 1 } } };
    if (unplayable.includes(r.videoId) || Y.refuses.has(way)) return { code: 200, text: JSON.stringify(wrap({ playabilityStatus: { status: 'UNPLAYABLE', reason: 'This content isn’t available' } }, o)) };
    if (way === 'first') a.playerConfig.audioConfig.muteOnStart = true;
    if (ads && (way === 'plain' || Y.ignores.has(way))) Object.assign(a, { adPlacements: [{ adPlacementRenderer: {} }], adSlots: [{ adSlotRenderer: {} }] });
    return { code: 200, text: JSON.stringify(wrap(a, o)) };
  };
  const wrap = (a, o) => (o.playerRequest ? [{ playerResponse: a }, { watchNextResponse: { adSlots: [{ not: 'the video’s' }] } }] : a);
  return Y;
}
// A page asking for a video: what it gets, after however many times it takes.
let n = 0;
function get(A, Y, body, page = '/watch') {
  const id = 'r' + (++n);
  for (let i = 0; i < 12; i++) {
    const sent = A.out(id, body, page) || body;
    const { code, text } = Y.answer(sent);
    const r = A.back(id, code, text);
    if (!r) return { left: true, text };
    if (!r.again) { const j = JSON.parse(r.text), a = Array.isArray(j) ? j[0].playerResponse : j; return { status: a.playabilityStatus.status, ads: !!a.adSlots, muted: !!(a.playerConfig && a.playerConfig.audioConfig.muteOnStart), text: r.text }; }
  }
  return { status: 'never' };
}
const short = ({ status, ads, muted }) => [status, ads ? 'ads' : 'no ads', muted ? 'silent' : 'with sound'].join(', ');
const asking = (seen = true) => { const A = new Asking(); A.use(ask); A.seen = seen; return A; };

// ------------------------------------------------------------------------------------------- a request, changed
check('params as bytes: their fields; not a message, cut short: none', [[...fields(bytes('ygUQYmxlbmRlciB0dXRvcmlhbA%3D%3D'))], [...fields(bytes('YAHIAQE%3D'))], [...fields(Buffer.alloc(0))], fields(Buffer.from('ffff', 'hex')), fields(Buffer.from('ca0510aa', 'hex'))], [[89], [12, 25], [], null, null]);
{
  const A = asking(), was = watch('a1');
  const sent = A.out('x', was, '/results'), o = open(sent), w = open(was);
  check('a click’s request asks for no ads: a few bytes after its own params, compressed as it was', [hex(o.playerRequest.params), /^[\w-]+$/.test(o.playerRequest.params), sent[0] === 0x1f], [SEARCH + FIRST, true, true]);
  delete o.playerRequest.params; delete w.playerRequest.params;
  check('…and everything else in it is as the page made it', o, w);
  const p = A.out('y', Buffer.from(JSON.stringify({ context, videoId: 'b', playbackContext: { contentPlaybackContext: {} } })), '/watch');
  check('a video asked for by itself, not compressed, with no params of its own: the same', [p[0] === 0x7b, hex(open(p).params)], [true, FIRST]);
}
{
  const A = asking();
  const left = (b, page) => A.out('l' + (++n), b, page) === null;
  check('left as they are: Shorts (by the address it’s for, or the page that’s open), a preview (its own params say it plays by itself)', [
    left(player('s', {}, { currentUrl: '/shorts/s' })), left(player('s', {}, { currentUrl: 'https://www.youtube.com/shorts/s' })), left(player('s', {}, { currentUrl: undefined }), '/shorts/s'),
    left(player('p', { params: 'YAHIAQE%3D' })), left(player('p', { params: 'eAFgAQ' }))], [true, true, true, true, true]);
  check('…another of YouTube’s apps, a request that isn’t for playing, no video, not JSON, nothing', [
    left(gz(Object.assign({ context: { client: { clientName: 'WEB_REMIX' } } }, one('m')))), left(gz(Object.assign({ context }, one('m'), { playbackContext: undefined }))),
    left(gz(Object.assign({ context }, one('m'), { videoId: undefined }))), left(Buffer.from('hello')), left(Buffer.alloc(0)), left(null)], [true, true, true, true, true, true]);
  check('…params that can’t be read', [left(player('p', { params: 'a b c' })), left(player('p', { params: '%E0%A4%A' })), left(player('p', { params: 5 }))], [true, true, true]);
  check('(and one like them that can be is changed)', left(player('p')), false);
}

// ------------------------------------------------------------------------------------------- what the page gets
{
  const A = asking(false), Y = youtube({ ads: false });
  const got = ['a', 'b', 'c'].map((v) => short(get(A, Y, watch(v))));
  check('someone YouTube shows no ads (Premium): nothing is ever changed', [got, Y.asked], [['OK, no ads, with sound', 'OK, no ads, with sound', 'OK, no ads, with sound'], ['plain', 'plain', 'plain']]);
}
{
  const A = asking(false), Y = youtube();
  check('the first video YouTube has ads for: asked for again without, and the page only hears of that', [short(get(A, Y, watch('a'))), Y.asked], ['OK, no ads, with sound', ['plain', 'first']]);
  Y.asked.length = 0;
  check('…and from then on without from the start, with the sound as you have it', [short(get(A, Y, watch('b'))), short(get(A, Y, player('c'))), Y.asked], ['OK, no ads, with sound', 'OK, no ads, with sound', ['first', 'first']]);
  // (asked this way, YouTube's answer leaves out that the video may go on in its small player)
  const small = (v) => { const j = JSON.parse(get(A, Y, v).text), p = (Array.isArray(j) ? j[0].playerResponse : j).playabilityStatus; return [p.status, p.miniplayer && p.miniplayer.miniplayerRenderer.playbackMode]; };
  check('…and the small player allowed, as it is for a video asked for plainly', [small(watch('s1')), small(player('s2'))], [['OK', 'PLAYBACK_MODE_ALLOW'], ['OK', 'PLAYBACK_MODE_ALLOW']]);
  {
    const B = asking(), said = '{"playabilityStatus" : {"status":"OK","x":{"}":1},"miniplayer":{"miniplayerRenderer":{"playbackMode":"PLAYBACK_MODE_NONE"}}},"b":1}';
    B.out('m1', player('s3'), '/');
    check('…what YouTube says of it itself stays', B.back('m1', 200, said).text, said);
  }
  {
    // Where the player tells YouTube what you watched: that you opened it, not that it played by itself.
    const B = asking(), at = (x) => ({ playbackTracking: { videostatsPlaybackUrl: { baseUrl: 'https://s.youtube.com/api/stats/playback?' + x }, atrUrl: { baseUrl: 'https://s.youtube.com/api/stats/atr?el=profilepageX' } }, videoDetails: { videoId: 's4', shortDescription: 'see /x?el=profilepage&autoplay=1&mos=1' } });
    const said = (x, how) => { const id = 't' + (++n); B.out(id, player('s4'), '/'); return JSON.parse(B.back(id, 200, how(JSON.stringify(Object.assign({ playabilityStatus: { status: 'OK' } }, at(x))))).text); };
    const plain = 'cl=1&docid=s4&el=detailpage&feature=search&ns=yt', ways = ['cl=1&docid=s4&el=profilepage&autoplay=1&feature=search&mos=1&ns=yt', 'autoplay=1&mos=1&cl=1&docid=s4&el=profilepage&feature=search&ns=yt', 'cl=1&docid=s4&el=profilepage&feature=search&ns=yt&autoplay=1&mos=1', 'cl=1&docid=s4&el=profilepage&feature=search&ns=yt&mos=1'];
    const urls = ways.flatMap((x) => [(t) => t, (t) => t.replaceAll('&', '\\u0026')].map((how) => said(x, how).playbackTracking.videostatsPlaybackUrl.baseUrl));
    check('…and told to YouTube as a video you opened, not one that played by itself (your history)', [...new Set(urls)], ['https://s.youtube.com/api/stats/playback?' + plain]);
    const o = said('a=1&autoplay=10&mos=12&el=detailpage', (t) => t);
    check('…nothing else in it', [o.playbackTracking.videostatsPlaybackUrl.baseUrl.split('?')[1], o.playbackTracking.atrUrl.baseUrl.split('?')[1], o.videoDetails.shortDescription], ['a=1&autoplay=10&mos=12&el=detailpage', 'el=profilepageX', 'see /x?el=profilepage&autoplay=1&mos=1']);
  }
  check('…the rest of the answer as YouTube sent it', JSON.parse(get(A, Y, watch('d')).text)[1], { watchNextResponse: { adSlots: [{ not: 'the video’s' }] } });
}
{
  const A = asking(), Y = youtube({ refuses: ['first'] });
  check('YouTube refuses that way: asked as the page does, then the next way; the page never hears “can’t be played”', [short(get(A, Y, watch('a'))), Y.asked], ['OK, no ads, with sound', ['first', 'plain', 'second']]);
  Y.asked.length = 0;
  check('…again for the next video, and after two the way isn’t used any more', [short(get(A, Y, watch('b'))), short(get(A, Y, watch('c'))), Y.asked, A.at], ['OK, no ads, with sound', 'OK, no ads, with sound', ['first', 'plain', 'second', 'second'], 1]);
}
{
  const A = asking(), Y = youtube({ unplayable: ['gone', 'gone2', 'gone3'] });
  const got = ['gone', 'gone2', 'gone3'].map((v) => get(A, Y, watch(v)).status);
  check('a video that can’t be played says so, and that’s not held against the way it was asked for', [got, Y.asked, A.at, A.fails], [['UNPLAYABLE', 'UNPLAYABLE', 'UNPLAYABLE'], ['first', 'plain', 'first', 'plain', 'first', 'plain'], 0, 0]);
  Y.asked.length = 0;
  check('…asked for once more, just as the page does from the start', [get(A, Y, watch('gone')).status, Y.asked[0]], ['UNPLAYABLE', 'second']);
}
{
  const A = asking(), Y = youtube({ ignores: ['first'] });
  check('YouTube answers with ads all the same: the next way, and after two videos that one from the start', [short(get(A, Y, watch('a'))), short(get(A, Y, watch('b'))), short(get(A, Y, watch('c'))), Y.asked, A.at], ['OK, no ads, with sound', 'OK, no ads, with sound', 'OK, no ads, with sound', ['first', 'second', 'first', 'second', 'second'], 1]);
}
{
  const A = asking(), Y = youtube({ ignores: ['first', 'second'] });
  const got = ['a', 'b', 'c', 'd', 'e', 'f'].map((v) => short(get(A, Y, watch(v))));
  check('no way left: YouTube’s own answer, ads and all (they’re taken out after this), with the sound as you have it, and one question for each video again', [[...new Set(got)], Y.asked.slice(-2), A.way('x')], [['OK, ads, with sound'], ['plain', 'plain'], -1]);
  check('…held back for those ads, a video isn’t loaded again (that would only start the wait over)', ['a', 'c', 'f'].map((v) => A.stuck(v)), [false, false, false]);
}
{
  const A = asking(), Y = youtube({ refuses: ['first', 'second'] });
  const got = ['a', 'b', 'c', 'd', 'e'].map((v) => short(get(A, Y, watch(v))));
  check('…the same when it refuses them all', [[...new Set(got)], Y.asked.slice(-1), A.way('x')], [['OK, ads, with sound'], ['plain'], -1]);
}
{
  const A = asking(), Y = youtube({ refuses: ['first'] });
  get(A, Y, watch('a'));
  Y.refuses.clear();
  get(A, Y, watch('b')); get(A, Y, watch('c'));
  Y.refuses.add('first');
  get(A, Y, watch('d'));
  check('one failure here and there (working in between) doesn’t end a way', [A.at, A.fails], [0, 1]);
}
{
  // YouTube's servers in trouble with it: an error rather than an answer.
  const A = asking(); const id = 'e1', body = watch('a');
  A.out(id, body, '/');
  const r = A.back(id, 400, '');
  const then = A.out(id, body, '/');
  check('an error for an answer: asked as the page does', [r, then === body, A.back(id, 200, JSON.stringify({ playabilityStatus: { status: 'OK' } })).again || false], [{ again: true }, true, false]);
}

// ------------------------------------------------------------------------------------------- pages that come with ads, videos that don't come
{
  const A = asking(false), Y = youtube();
  check('a page opened by itself had ads in it: there’s a way to ask again, and the next request takes it', [A.hadAds('a'), short(get(A, Y, player('a'))), Y.asked], [true, 'OK, no ads, with sound', ['first']]);
  check('…not with no way left', (() => { A.at = 2; return A.hadAds('b'); })(), false);
}
{
  // YouTube doesn't say again what it said in the page (it wants this one to sign in first, say).
  const A = asking(false), Y = youtube({ unplayable: ['a', 'b', 'c'] }), own = JSON.stringify({ playabilityStatus: { status: 'OK' }, videoDetails: { videoId: 'a' }, no_ads: [1] });
  check('asked again and refused, however it’s asked: the player gets what the page had', [A.hadAds('a', own), get(A, Y, player('a')).text === own, Y.asked], [true, true, ['first', 'plain']]);
  check('…once; and videos opened by their address aren’t asked for again here after that', [get(A, Y, player('a')).status, A.hadAds('b', own)], ['UNPLAYABLE', false]);
  const B = asking(false);
  B.hadAds('x', own);
  check('…not for another video, one clicked in the page, or one that’s answered', [get(B, Y, player('b')).status, get(B, Y, watch('b')).status, (B.hadAds('c', own), get(B, Y, watch('c')).status), (B.hadAds('d', own), get(B, Y, player('d')).text === own), B.page], ['UNPLAYABLE', 'UNPLAYABLE', 'UNPLAYABLE', false, null]);
}
{
  const A = asking(), Y = youtube();
  get(A, Y, watch('a')); get(A, Y, watch('b')); Y.asked.length = 0;
  check('a video that never comes, asked for our way: asked for another way, then as the page does, then left', [A.stuck('a'), short(get(A, Y, player('a'))), A.stuck('a'), short(get(A, Y, player('a'))), A.stuck('a'), Y.asked], [true, 'OK, no ads, with sound', true, 'OK, ads, with sound', false, ['first', 'second', 'plain'].slice(1)]);
  check('…two such videos, and the way isn’t used any more', [A.at, A.stuck('b'), A.at], [0, true, 1]);
  check('one that was asked for as the page does, or isn’t known: nothing to try', [(() => { const B = asking(false); get(B, youtube({ ads: false }), watch('z')); return B.stuck('z'); })(), A.stuck('nope')], [false, false]);
}
{
  const A = asking(), Y = youtube({ refuses: ['first', 'second'] });
  for (const v of ['a', 'b', 'c', 'd']) get(A, Y, watch(v));
  A.use(compile(JSON.parse(JSON.stringify(RULES))).ask);
  check('newer rules: every way is tried again', [A.at, A.way('a')], [0, 0]);
  A.use(null);
  check('without any: nothing’s changed', [A.out('q1', watch('a'), '/'), A.way('a'), A.hadAds('a'), A.back('q1', 200, '{}')], [null, -1, false, null]);
}
{
  const A = asking(), Y = youtube();
  for (let i = 0; i < 500; i++) { A.out('never' + i, watch('v' + i), '/'); get(A, Y, watch('w' + i)); A.stuck('w' + i); A.at = 0; }
  check('what it remembers stays small', [A.jobs.size <= 80, A.came.size <= 80, A.failed.size <= 80], [true, true, true]);
}

// ------------------------------------------------------------------------------------------- the rules
{
  const taken = (change) => { const r = JSON.parse(JSON.stringify(RULES)); change(r); try { const c = compile(r); return c.ask ? 'taken' : 'taken, without'; } catch { return 'refused'; } };
  check('rules without a way to ask, or a switch, are fine', [taken((r) => { delete r.ask; }), taken((r) => { delete r.page.switches; })], ['taken, without', 'taken']);
  check('…and refused with one that isn’t right', [
    taken((r) => { r.ask = 'x'; }), taken((r) => { r.ask.params = []; }), taken((r) => { r.ask.params = ['not base64!']; }), taken((r) => { r.ask.params = ['/////w']; }), taken((r) => { r.ask.path = '('; }),
    taken((r) => { r.ask.requests = ['https://example.com/*']; }), taken((r) => { r.ask.leave = ['12']; }), taken((r) => { r.ask.ads = ['a"b']; }),
    taken((r) => { r.page.switches = { 'a":true,"b': true }; }), taken((r) => { r.page.switches = { a: 'false' }; }), taken((r) => { r.page.switches = [1]; })], new Array(11).fill('refused'));
}

console.log(`\nyoutube-ask: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
