// Web addresses without what follows you in them (src/shared/links.js).   node tests/unit/links.test.mjs
import { createRequire } from 'node:module';
const { clean, cleanText, own } = createRequire(import.meta.url)('../../src/shared/links.js');
let ok = 0, all = 0;
const is = (from, to = from) => { all++; const got = clean(from); if (got === to) ok++; else console.log(`  ✗ ${from}\n      got  ${got}\n      want ${to}`); };

// On any site, and what's left is as it was, to the letter.
is('https://example.com/a?utm_source=x&utm_medium=email&id=7', 'https://example.com/a?id=7');
is('https://example.com/a?id=7&fbclid=IwAR0abc_DEF-1', 'https://example.com/a?id=7');
is('https://example.com/a?fbclid=IwAR0abc', 'https://example.com/a');
is('https://example.com/a?gclid=1&q=caf%C3%A9+au%20lait&b=%7Ex&empty=&flag&gad_source=1#part-2', 'https://example.com/a?q=caf%C3%A9+au%20lait&b=%7Ex&empty=&flag#part-2');
is('https://example.com/?UTM_Source=News&p=1', 'https://example.com/?p=1');
is('https://example.com/a#utm_source=feed&utm_medium=rss', 'https://example.com/a');
is('https://news.example/x?mc_cid=1&mc_eid=2&_hsenc=p2&_hsmi=3&mkt_tok=4&igshid=5&srsltid=6', 'https://news.example/x');
// Nothing to take out: the same address, whatever's odd about it.
for (const u of ['https://example.com', 'https://EXAMPLE.com/A?b=C#d', 'https://example.com/a?', 'https://example.com/a?q=utm_source', 'https://example.com/utm_source=1/x', 'https://example.com/#/route?utm=1', 'https://example.com/a?a=1&&b=2',
  'https://example.com/search?ref=main&source=web&s=20&t=5&si=1&feature=x', 'https://example.com/a?redirect=https%3A%2F%2Fb.com%2F%3Futm_source%3D1', 'bifrost://settings/#privacy', 'mailto:a@b.c?subject=utm_source', 'about:blank', 'not a link', '', 'https://user:pw@example.com/x?y=1'])
  is(u);
// Signed as a whole: one parameter less and it wouldn't open.
is('https://b.s3.amazonaws.com/f.zip?utm_source=x&X-Amz-Algorithm=AWS4&X-Amz-Signature=abc');
is('https://cdn.example/v.mp4?Expires=1&Signature=ab&Key-Pair-Id=K&utm_source=x');
// Sites with names of their own for it.
is('https://youtu.be/dQw4w9WgXcQ?si=AbCdEf&t=42', 'https://youtu.be/dQw4w9WgXcQ?t=42');
is('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1&index=3&pp=ygU&feature=shared&t=10s', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1&index=3&t=10s');
is('https://open.spotify.com/track/1?si=abc&utm_source=copy-link', 'https://open.spotify.com/track/1');
is('https://open.spotify.com/playlist/1?si=abc&pt=invite', 'https://open.spotify.com/playlist/1?pt=invite');
is('https://x.com/a/status/1?s=46&t=AbC', 'https://x.com/a/status/1');
is('https://www.instagram.com/reel/abc/?igsh=MzRl', 'https://www.instagram.com/reel/abc/');
is('https://www.reddit.com/r/a/comments/1/b/?share_id=x&utm_name=ios&context=3', 'https://www.reddit.com/r/a/comments/1/b/?context=3');
is('https://www.amazon.com/Some-Thing/dp/B01/ref=sr_1_3?crid=1&dib=x&keywords=mouse&qid=17&sr=8-3&th=1&psc=1', 'https://www.amazon.com/Some-Thing/dp/B01?keywords=mouse&th=1&psc=1');
is('https://www.amazon.com/s?k=mouse&s=price-asc-rank&crid=1&ref=nb_sb_noss', 'https://www.amazon.com/s?k=mouse&s=price-asc-rank');
is('https://www.amazon.com/dp/B01?tag=creator-20&pd_rd_w=a', 'https://www.amazon.com/dp/B01?tag=creator-20');
is('https://www.google.com/search?q=a+b&sca_esv=1&sxsrf=2&ei=3&ved=4&udm=2&oq=a&sclient=gws', 'https://www.google.com/search?q=a+b&udm=2');
is('https://docs.google.com/forms/d/e/1/viewform?usp=pp_url&entry.1=Yes');
is('https://www.nytimes.com/2026/a.html?unlocked_article_code=1.x&smid=url-share', 'https://www.nytimes.com/2026/a.html?unlocked_article_code=1.x');
is('https://www.ebay.com/itm/1?hash=item1&var=5&_trksid=p1&campid=533', 'https://www.ebay.com/itm/1?var=5&campid=533');
is('https://someone.substack.com/p/a?r=1x&utm_campaign=post&showWelcomeOnShare=true', 'https://someone.substack.com/p/a');
// The hop through a counter is left out, and what it goes to is cleaned too.
is('https://www.google.com/url?sa=t&url=https%3A%2F%2Fexample.com%2Fa%3Futm_source%3Dg%26id%3D1&usg=x', 'https://example.com/a?id=1');
is('https://l.facebook.com/l.php?u=https%3A%2F%2Fexample.com%2F%3Ffbclid%3Dabc&h=AT0', 'https://example.com/');
is('https://www.youtube.com/redirect?event=video_description&q=https%3A%2F%2Fexample.com%2F', 'https://example.com/');
is('https://duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fx&rut=1', 'https://example.com/x');
is('https://www.bing.com/ck/a?!&&p=1&u=a1' + Buffer.from('https://example.com/b?utm_source=bing').toString('base64url') + '&ntb=1', 'https://example.com/b');
is('https://www.google.com/url?q=javascript:alert(1)');
is('https://l.facebook.com/l.php?u=' + encodeURIComponent('https://l.facebook.com/l.php?u=' + encodeURIComponent('https://example.com/')), 'https://example.com/');
// Text: one address and nothing else.
const text = (a, b) => { all++; const got = cleanText(a); if (got === b) ok++; else console.log(`  ✗ text ${JSON.stringify(a)} → ${JSON.stringify(got)}`); };
text(' https://a.com/?utm_source=1\n', ' https://a.com/\n');
text('See https://a.com/?utm_source=1', 'See https://a.com/?utm_source=1');
text('https://a.com/?utm_source=1 https://b.com/?utm_source=1', 'https://a.com/?utm_source=1 https://b.com/?utm_source=1');

// A site's own links, and somebody else's.
for (const [p, l, want] of [['https://www.youtube.com/watch?v=1', 'https://youtu.be/1?si=2', true], ['https://m.youtube.com/', 'https://www.youtube.com/watch?v=1', true], ['https://www.bbc.co.uk/news', 'https://bbc.co.uk/x?at_medium=1', true], ['https://www.bbc.co.uk/news', 'https://www.other.co.uk/', false],
  ['https://ga-dev-tools.google/campaign-url-builder/', 'https://shop.example/?utm_source=mail', false], ['https://www.amazon.de/dp/1', 'https://www.amazon.com/dp/1', true], ['http://127.0.0.1:80/a', 'http://127.0.0.1:81/b', true], ['http://127.0.0.1/a', 'http://10.0.0.1/b', false], ['about:blank', 'https://a.com', false]]) { all++; if (own(p, l) === want) ok++; else console.log(`  ✗ own(${p}, ${l}) isn't ${want}`); }

console.log(`links: ${ok}/${all} passed`);
process.exit(ok === all ? 0 : 1);
