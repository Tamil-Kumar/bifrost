// Pages you watch: what counts as a change, and how it's told (src/shared/watch-text.js). What never should be told (another
// age, another count, another order, a clock) is tested as much as what should.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const W = require('../../src/shared/watch-text.js');

const HOUR = 36e5, NOW = new Date(2026, 11, 28, 15, 4, 5).getTime();
// lines: 'text' or ['text', 'place']
const snap = (lines, time = NOW) => {
  const places = [], at = lines.map((l) => { const p = Array.isArray(l) ? l[1] : 'main>p'; let i = places.indexOf(p); if (i < 0) i = places.push(p) - 1; return i; });
  return { lines: lines.map((l) => (Array.isArray(l) ? l[0] : l)), at, places, time };
};
const see = (a, b, { page = false, want = { type: 'any' }, noise = null, later = HOUR } = {}) => {
  const base = { snap: snap(a) }, now = snap(b, NOW + later), v = W.valueOf(base.snap);
  base.v = v ? v.v : null; base.s = v ? v.s : ''; base.had = !!want.text && W.says(base.snap, want.text);
  return W.see(want, base, now, { page, noise });
};
const told = (a, b, o) => { const r = see(a, b, o); return r.hit ? W.tell(r.hit).join(' / ') : ''; };
const page = { page: true };

test('what isn’t news on a whole page: ages, counts, order, clocks', () => {
  for (const [a, b] of [
    [['Alpha', '3 minutes ago'], ['Alpha', '1 hour ago']],
    [['Alpha post · 3h'], ['Alpha post · 4h']],
    [['Posted just now'], ['Posted 58 minutes ago']],
    [['Updated yesterday at 4:10 PM'], ['Updated Dec 27, 4:10 PM']],
    [['1,204 views'], ['1,310 views']],
    [['Reviews (124)'], ['Reviews (131)']],
    [['12 people are viewing this'], ['9 people are viewing this']],
    [['1.2K'], ['1.3K']],
    [['One', 'Two', 'Three'], ['Three', 'One', 'Two']],
    [['It is 3:04 PM'], ['It is 4:04 PM']],
    [['Monday, December 28, 2026 3:04:05 PM'], ['Monday, December 28, 2026 4:04:05 PM']],
    [['Ends in 2 hours 10 minutes'], ['Ends in 1 hour 10 minutes']],
    [['Sale ends 01:59:12'], ['Sale ends 00:59:12']],
    [['“Quoted” text'], ['"Quoted"  text']],
  ]) assert.equal(told(a, b, page), '', `${a.join(' | ')} → ${b.join(' | ')}`);
});

test('what real pages do (Hacker News, Wikipedia, Walmart, Target, the weather)', () => {
  const at = new Date(2026, 11, 28, 10, 53).getTime(), later = at + 30 * 60e3, same = (a, b) => W.same(a, b, { page: true, ta: at, tb: later });
  for (const [a, b] of [
    ['206 points by hellcow 2 hours ago | hide | 32 comments', '212 points by hellcow 2 hours ago | hide | 34 comments'], ['7,282,043 articles in English', '7,282,093 articles in English'], ['237,373 active editors', '237,401 active editors'],
    ['In 1K+ people’s carts', 'In 2K+ people’s carts'], ['495 results for “lego”', '496 results for “lego”'], ['Free pickup as soon as 1pm', 'Free pickup as soon as 3pm'],
    ['Last update: 10:15 am', 'Last update: 10:45 am'], ['Updated Dec 28, 2026 at 10:15 AM', 'Updated Dec 28, 2026 at 10:45 AM'], ['Dec 28, 2026 10:15 AM', 'Dec 28, 2026 11:20 AM'], ['Dec 27, 2026 11:00 PM', 'Dec 28, 2026 10:45 AM'],
    ['Tomorrow at 5:00 PM', 'Tomorrow at 5:00 PM'], ['Today at 9:10 AM', 'Today at 10:40 AM'],
    ['Allison Johnson52', 'Allison Johnson57'], ['Dec 28, 1:00 PM UTC64', 'Dec 28, 1:00 PM UTC65'], ['3 points by iamjfu 19 minutes ago | discuss', '6 points by iamjfu 23 minutes ago | 1 comment'], ['Get it as soon as Thursday, Jan 7', 'Get it as soon as Tuesday, Jan 12'], ['Shipping arrives Sat, Jan 2', 'Shipping arrives Tue, Jan 5'],
  ]) assert.ok(same(a, b), `${a} → ${b} is news`);
  for (const [a, b] of [
    ['0 results', '1 results'], ['12 results', '13 results'], ['Only 11 left in stock', 'Only 12 left in stock'], ['$1,299.00', '$1,309.00'], ['Score: 1,450', 'Score: 1,460'], ['Room 10214', 'Room 10215'],
    ['Due Dec 28, 2026', 'Due Dec 30, 2026'], ['December 28, 2026', 'January 4, 2027'], ['Dec 28, 2026 2:00 PM', 'Dec 28, 2026 3:00 PM'], ['Start: 2:00 PM', 'Start: 3:00 PM'], ['2:00 PM', '3:00 PM'], ['Today, 2:00 PM', 'Today, 3:00 PM'], ['Tomorrow at 5 pm', 'Tomorrow at 6 pm'],
    ['Gate B12', 'Gate B14'], ['Exam: Jan 12', 'Exam: Jan 14'], ['Out for delivery', 'Delivered Jan 2'], ['95', '97'],
  ]) assert.ok(!same(a, b), `${a} → ${b} isn’t news`);
  assert.ok(W.same('Practice: tomorrow at 5:00 PM', 'Practice: today at 5:00 PM', { page: true, ta: at, tb: at + 24 * HOUR }), 'the same practice, a day later');
});

test('numbers in a list say nothing by themselves (votes, a shop’s other prices); one that stands alone does', () => {
  const votes = (...n) => n.flatMap((v, i) => [[String(v), 'li>div.votes'], [`Story ${'abcdef'[i]} about something`, 'li>a']]);
  assert.equal(told(votes(12, 37, 26, 5), votes(13, 38, 27, 5), page), '');
  assert.equal(told([...votes(12, 37, 26), ['Notes', 'main>p']], [...votes(12, 37, 26), ['Notes, updated', 'main>p']], page), 'Notes → Notes, updated');
  // (Steam's other games: a picture and a price each. With a name to it, a price in a list is told)
  const shelf = (...p) => p.map((v) => [v, 'div.more>span.price']), named = (...p) => p.flatMap(([n, v]) => [[n, 'li>b'], [v, 'li>span.price']]);
  assert.equal(told(shelf('$9.99', '$24.99', '$4.99'), shelf('$9.99', '$39.99', '$4.99', '-33%'), page), '');
  assert.equal(told(shelf('$9.99', 'Free To Play', '$4.99'), shelf('$9.99', '$39.99', '$4.99', '-33%'), page), '');
  assert.equal(told(named(['Hardcover', '$20.00'], ['Paperback', '$12.00'], ['Audio', '$15.00']), named(['Hardcover', '$20.00'], ['Paperback', '$9.00'], ['Audio', '$15.00']), page), 'Paperback: $12.00 → $9.00 (down 25%)');
  const above = (...p) => p.flatMap(([n, v]) => [[v, 'li>span.price'], [n, 'li>b']]);
  assert.equal(told(above(['Blue shirt', '$20.00'], ['Red shirt', '$12.00'], ['Green hat', '$15.00']), above(['Blue shirt', '$20.00'], ['Red shirt', '$9.00'], ['Green hat', '$15.00']), page), 'Red shirt: $12.00 → $9.00 (down 25%)', 'the name’s under it');
  assert.equal(told(['Current grade', '88', 'Out of 100'], ['Current grade', '92', 'Out of 100'], page), 'Current grade: 88 → 92');
  const grades = (...g) => g.flatMap((v, i) => [[`Homework ${i + 1}`, 'li>a'], [v, 'li>b.score']]);
  assert.equal(told(grades('88', '91', '79'), grades('88', '95', '79'), page), '91 → 95', 'one of them graded again');
  assert.equal(told(grades('88', '91', '79'), grades('88', '92', '79'), page), '91 → 92', 'by a point');
});

test('what’s said about a story in a list goes with it (whose, how old, how many)', () => {
  // (Hacker News, Lobsters: a row for its name, one for who and when)
  const hn = (...l) => l.flatMap(([title, who, points, ago, n]) => [[title, 'tr.athing>td.title'], [`${points} points by ${who} ${ago} ago | ${n} comments`, 'tr>td.subtext']]);
  const one = ['Pong in 240 bytes', 'zed', 120, '3 hours', 40], two = ['I Give Up on Games', 'fraterkes', 406, '7 hours', 385], three = ['A map of the seas', 'mira', 88, '2 hours', 12];
  assert.equal(told(hn(one, two, three), hn(one, ['Law and the sea', 'geox', 20, '40 minutes', 2], three), page), 'New: Law and the sea / Gone: I Give Up on Games');
  assert.equal(told(hn(one, two), hn(['Law and the sea', 'geox', 20, '40 minutes', 2], one, two), page), 'New: Law and the sea');
  const lob = (...l) => l.flatMap(([title, who, votes, ago, n]) => [[String(votes), 'li.story>div.voters>a.upvoter'], [title, 'div.details>h2.link>a.u-url'], [`via ${who} ${ago} ago | ${n} comments`, 'div.details>div.byline']]);
  assert.equal(told(lob(one, two, three), lob(one, ['I Give Up on Games', 'fraterkes', 405, '7 hours', 385], three), page), '', 'a vote more or less');
  assert.equal(told(lob(one, two, three), lob(['Law and the sea', 'geox', 1, '4 minutes', 0], ['Pong in 240 bytes', 'zed', 121, '3 hours', 41], two, three), page), 'New: Law and the sea');
  assert.equal(told([['Notes on keyboards', 'li>a'], ['| 1 comment', 'li>small']], [['Notes on keyboards', 'li>a'], ['| 2 comments', 'li>small']], page), '', 'one comment, then two');
  assert.equal(told([['Notes on keyboards', 'li>a'], ['| no comments', 'li>small']], [['Notes on keyboards', 'li>a'], ['| 2 comments', 'li>small']], page), '', 'none, then two');
  assert.equal(told(['12 points by zed 3 hours ago | past | discuss'], ['13 points by zed 4 hours ago | past | 1 comment'], page), '');
  // (a short word in a list is a state of something; a long line, a thing)
  const orders = (...s) => s.flatMap((v, i) => [[`Order ${i + 1}`, 'li>a'], [v, 'li>span.state']]);
  assert.equal(told(orders('Pending', 'Shipped', 'Pending'), orders('Delivered', 'Shipped', 'Pending'), page), 'Pending → Delivered');
  assert.equal(told(orders('Closed', 'Closed', 'Closed', 'Closed'), orders('Closed', 'Closed', 'Open', 'Closed'), page), 'Closed → Open');
  // (who wrote last in a thread that was there before: that's the news of it)
  const forum = (who, ago) => [['Rides to Millard', 'li>a'], [`Last post by ${who} ${ago} ago`, 'li>small'], ['Room 101', 'li>a'], ['Last post by Priya 3 days ago', 'li>small']];
  assert.equal(told(forum('Anna', '2 hours'), forum('Mike', '5 minutes'), page), 'Last post by Anna 2 hours ago → Last post by Mike 5 minutes ago');
  assert.ok(W.same('Posted 3 hr. ago', 'Posted 5 hr. ago') && W.same('12 min. ago', '3 hr. ago'), 'Reddit’s way of saying it');
  // (two of them at once, on a line each, are both told)
  assert.equal(told(['News', 'Alpha post 3 hours ago'], ['News', 'Snow day tomorrow 14 minutes ago', 'Game canceled 10 minutes ago', 'Alpha post 3 hours ago'], page), 'New: Snow day tomorrow 14 minutes ago / Game canceled 10 minutes ago');
});

test('a clock is a clock wherever it’s for; a time that’s set is not', () => {
  // (NOW is 3:04:05 PM here; Lafayette’s an hour on, Kathmandu’s at a quarter to)
  const at = (h, m, s, later = 0) => { const t = h * 3600 + m * 60 + s + later, H = Math.floor(t / 3600) % 24, M = Math.floor(t / 60) % 60, S = t % 60, two = (n) => String(n).padStart(2, '0'); return [`${H % 12 || 12}:${two(M)}:${two(S)} ${H < 12 ? 'am' : 'pm'}`, `${two(H)}:${two(M)}`]; };
  for (const later of [61e3, 15 * 6e4 + 7e3, HOUR + 9e3, 24 * HOUR]) for (const [h, m, s] of [[16, 4, 5], [16, 4, 12], [2, 49, 5], [15, 4, 5]]) for (const k of [0, 1]) {
    const was = at(h, m, s)[k], is = at(h, m, s, Math.round(later / 1000))[k];
    assert.equal(told([was], [is], { later }), '', `${was}, then ${is} after ${later / 6e4} min`);
    assert.equal(told([`Local time ${was}`], [`Local time ${is}`], { later, page: true }), '', `Local time ${was}, then ${is}`);
  }
  // (an event moved, a bus that's later, a clock that's stopped and been set)
  assert.equal(told(['Practice is at 5:00 PM'], ['Practice is at 5:15 PM'], { later: 15 * 6e4 }), 'Practice is at 5:00 PM → Practice is at 5:15 PM');
  assert.equal(told(['Next bus 3:12 PM'], ['Next bus 3:27 PM'], { later: 15 * 6e4 }), 'Next bus 3:12 PM → Next bus 3:27 PM');
  assert.notEqual(told(['4:04 pm'], ['7:30 pm'], { later: 15 * 6e4 }), '');
});

test('what is', () => {
  for (const [a, b, says] of [
    [['$129.99'], ['$99.99'], '$129.99 → $99.99 (down 23%)'],
    [['Price $129.99'], ['Price $99.99'], 'Price $129.99 → $99.99 (down 23%)'],
    [['Price', '$129.99'], ['Price', '$99.99'], 'Price: $129.99 → $99.99 (down 23%)'],
    [['Sold out'], ['Add to cart'], 'Sold out → Add to cart'],
    [['Register' + W.OFF], ['Register'], '“Register” can be pressed now'],
    [['Round 1', 'Round 2'], ['Round 1', 'Round 2', 'Round 3'], 'New: Round 3'],
    [['Homework 5\t—\t100'], ['Homework 5\t95\t100'], 'Homework 5 · — → 95'],
    [['Ships in 3 days'], ['Ships in 5 days'], 'Ships in 3 days → Ships in 5 days'],
    [['Status: Pending'], ['Status: Shipped'], 'Status: Pending → Shipped'],
    [['3 seats left'], ['2 seats left'], '3 seats left → 2 seats left'],
    [['Practice is at 5:00 PM'], ['Practice is at 6:30 PM'], 'Practice is at 5:00 PM → Practice is at 6:30 PM'],
    [['Closed for the holidays', 'Hours'], ['Hours'], 'Gone: Closed for the holidays'],
    [['A map of the seven seas and their winds (maps.example)'], ['[flagged] A map of the seven seas and their winds (maps.example)'], '[flagged] A map of the seven seas and their winds (maps.example)'],
    [['[draft] The seven seas, their winds and the ships on them'], ['The seven seas, their winds and the ships on them'], '“[draft]” is gone from “The seven seas, their winds and the ships on them”'],
  ]) assert.equal(told(a, b, page), says);
});

test('new lines one after another are one thing, and what people wait for comes first', () => {
  assert.equal(told(['Postings', 'Round 3'], ['Postings', 'Round 3', 'Round 4', 'Start: 2:00 PM', 'Room 214'], page), 'New: Round 4 / Start: 2:00 PM / Room 214');
  assert.equal(told(['Hello there', 'Sold out', 'Bye'], ['Good morning', 'Add to cart', 'Bye'], page), 'Sold out → Add to cart / Hello there → Good morning');
  const many = told(['Start'], ['Start', ...Array.from({ length: 9 }, (_, i) => `Line number ${'abcdefghi'[i]}`)], page);
  assert.match(many, /^New: Line number a \/ Line number b \/ Line number c \/ and 6 more$/);
});

test('a part you picked: a count matters when it’s all there is to it, not next to something else', () => {
  assert.equal(told(['1,204 views'], ['1,310 views']), '1,204 views → 1,310 views');
  assert.equal(told(['Blue headphones', '$129.99', '1,204 reviews'], ['Blue headphones', '$129.99', '1,310 reviews']), '');
  assert.equal(told(['Blue headphones', '$129.99', '1,204 reviews'], ['Blue headphones', '$99.99', '1,310 reviews']), 'Blue headphones: $129.99 → $99.99 (down 23%)');
  assert.equal(told(['Updated 3 days ago'], ['Updated 2 minutes ago']), 'Updated 3 days ago → Updated 2 minutes ago', 'it’s been updated since');
  assert.equal(told(['Updated 3 days ago'], ['Updated 4 days ago'], { later: 24 * HOUR }), '');
});

test('below, above, says, stops saying', () => {
  const below = { type: 'below', n: 100 }, above = { type: 'above', n: 90 };
  assert.equal(told(['$129.99'], ['$119.99'], { want: below }), '');
  assert.equal(told(['$129.99'], ['$99.50'], { want: below }), '$129.99 → $99.50 (down 23%)');
  assert.equal(told(['$99.50'], ['$99.50'], { want: below }), '', 'told once');
  assert.equal(told(['$99.50'], ['$89.00'], { want: below }), '$99.50 → $89.00 (down 11%)', 'lower still');
  assert.equal(told(['$99.50'], ['Currently unavailable'], { want: below }), '', 'no price is not a low price');
  assert.equal(told(['88%'], ['93%'], { want: above }), '88% → 93% (up 6%)');
  assert.equal(told(['CS 37300: 0 seats'], ['CS 37300: 2 seats'], { want: { type: 'above', n: 0 } }), '0 → 2');
  assert.equal(told(['Sold out'], ['In stock'], { want: { type: 'says', text: 'in stock' } }), 'It says “in stock” now');
  assert.equal(told(['Tickets: sold out'], ['Tickets: $20'], { want: { type: 'unsays', text: 'Sold Out' } }), '“Sold Out” is gone. Now: Tickets: $20');
  assert.equal(told(['Sold out'], ['Sold out', 'New footer'], { want: { type: 'unsays', text: 'sold out' }, page: true }), '');
});

test('the number a text is about', () => {
  const n = (t) => { const r = W.number(t); return r && r.v; };
  for (const [t, v] of [['Was $129.99 Now $99.99', 99.99], ['$99.99 was $129.99', 99.99], ['List Price: $49.00 Price: $39.99', 39.99], ['Save $20 $79.99', 79.99], ['Up to $40 off $199', 199],
    ['€ 1.299,00', 1299], ['1 299,50 kr', 1299.5], ['Rs. 450', 450], ['₹1,29,999', 129999], ['$3.499', 3.499], ['CS 37300: 0 seats', 0], ['Homework 5\t95\t100', 95], ['95\n100', 95], ['3/40 seats taken', 3],
    ['Open 8:00 AM – 5:00 PM, 14 spots left', 14], ['-4 °C', -4], ['$\n129.99', 129.99], ['nothing here', null]]) assert.equal(n(t), v, t);
});

test('what two looks both saw is the news; what came and went is learned', () => {
  const a = ['Head', ['Ad: Buy shoes', 'div.ad>p'], 'Body one'], x = ['Head', ['Ad: Fly away', 'div.ad>p'], 'Body two'], y = ['Head', ['Ad: Eat well', 'div.ad>p'], 'Body two'];
  const one = see(a, x, page).hit, two = see(a, y, page).hit, { real, loose } = W.agree(one, two);
  assert.deepEqual(real.pairs.map((p) => p.to), ['Body two']);
  const noise = W.learn(null, loose, snap(y));
  assert.equal(told(y, ['Head', ['Ad: Sleep better', 'div.ad>p'], 'Body two'], { page: true, noise }), '');
  assert.equal(told(y, ['Head', ['Ad: Sleep better', 'div.ad>p'], 'Body three'], { page: true, noise }), 'Body two → Body three');
});

test('a place without a name of its own isn’t silenced whole: only that spot in it', () => {
  const noise = W.learn(null, [{ text: 'Word of the day: apple', place: 'main>p', after: 'head' }], snap(['Head', 'Word of the day: apple', 'News']));
  assert.equal(told(['Head', 'Word of the day: apple', 'News'], ['Head', 'Word of the day: pear', 'News'], { page: true, noise }), '');
  assert.equal(told(['Head', 'Word of the day: apple', 'News'], ['Head', 'Word of the day: apple', 'News', 'School is closed'], { page: true, noise }), 'New: School is closed');
});

test('an auction’s price, moving between the looks, is still told in a part', () => {
  const one = see(['Current bid', '$40.00'], ['Current bid', '$45.00']).hit, two = see(['Current bid', '$40.00'], ['Current bid', '$46.00']).hit;
  assert.equal(W.tell(W.agree(one, two, { part: true }).real)[0], 'Current bid: $40.00 → $46.00 (up 15%)');
});

test('pages that aren’t the page', () => {
  const was = { snap: snap(['Grades', 'Homework 1\t95', 'Homework 2\t88', 'Sign out']), url: 'https://school.edu/grades' };
  const got = (lines, o = {}) => Object.assign({ status: 200, url: was.url, title: '', snap: snap(lines) }, o);
  assert.equal(W.trouble(got(['Grades', 'Homework 1\t95', 'Homework 2\t90', 'Sign out']), was), '');
  assert.equal(W.trouble(got(['Sign in', 'Username', 'Password'], { url: 'https://login.school.edu/cas/login?service=x', password: true }), was), 'signin');
  assert.equal(W.trouble(got(['Your session has expired. Please log in.']), was), 'signin');
  assert.equal(W.trouble(got(['Checking your browser', 'Verify you are human'], { status: 403, title: 'Just a moment...' }), was), 'human');
  assert.equal(W.trouble(got(['MENU', 'This question is for testing whether you are a human visitor and to prevent automated spam submission.', 'What code is in the image?', 'submit']), was), 'human', 'purdue.edu’s');
  assert.equal(W.trouble(got(['Sorry, you have been blocked', 'Why have I been blocked?']), was), 'refused');
  assert.equal(W.trouble(got(['503 Service Unavailable'], { status: 503 }), was), 'down');
  assert.equal(W.trouble(got(['Something went wrong', 'Try again later']), was), 'down');
  assert.equal(W.trouble(got(['Not found'], { status: 404 }), was), 'missing');
  assert.equal(W.trouble(got(['Slow down'], { status: 429 }), was), 'busy');
  assert.equal(W.trouble(got([]), was), 'empty');
  assert.equal(W.trouble({ error: -106 }), 'offline');
  assert.equal(W.trouble({ error: -118 }), 'down');
  assert.equal(W.trouble(got(['Grades', 'Homework 1\t95', 'Homework 2\t88', 'Sign out', 'Try again later: the quiz'])), '', 'the words alone don’t make it one');
});

test('Google’s documents are read on their plain pages', () => {
  assert.equal(W.readable('https://docs.google.com/document/d/abc_123-x/edit?tab=t.0#heading=h.1'), 'https://docs.google.com/document/d/abc_123-x/mobilebasic');
  assert.equal(W.readable('https://docs.google.com/document/u/1/d/abc/edit'), 'https://docs.google.com/document/u/1/d/abc/mobilebasic');
  assert.match(W.readable('https://docs.google.com/spreadsheets/d/abc/edit#gid=42'), /\/d\/abc\/.*gid=42/);
  assert.equal(W.readable('https://docs.google.com/document/d/e/2PACX-1/pub'), 'https://docs.google.com/document/d/e/2PACX-1/pub', 'one that’s published is a plain page already');
  assert.equal(W.readable('https://example.com/a'), 'https://example.com/a');
});

test('the same sum here and in the page', () => {
  // (preload/watch.js works it out for itself: it’s how a look knows at once that nothing has changed)
  assert.equal(W.hashOf({ lines: ['a', 'b'] }, true), W.hashOf({ lines: ['a', 'b'] }, true));
  assert.notEqual(W.hashOf({ lines: ['a', 'b'] }, true), W.hashOf({ lines: ['a', 'c'] }, true));
  assert.notEqual(W.hashOf({ lines: [], pic: ['x.png'] }), W.hashOf({ lines: [], pic: ['y.png'] }));
});

test('one address, one page', () => {
  const { pageOf } = require('../../src/shared/defaults.js');
  for (const [a, b] of [['https://a.com/x#reviews', 'https://a.com/x'], ['https://a.com/x#:~:text=hi', 'https://a.com/x'], ['https://a.com/#/orders/5', 'https://a.com/#/orders/5'], ['https://a.com/s#gid=2', 'https://a.com/s#gid=2'], ['https://a.com/s#!news', 'https://a.com/s#!news'], ['', '']]) assert.equal(pageOf(a), b);
});
