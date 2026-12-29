// "Cite page" (shared/cite.js): the citation made of what a page says about itself. What's read out of real pages (gather) is tried
// in tests/e2e/desk.mjs.
import { createRequire } from 'node:module';
const { cite, person, people, date, titled, quoted } = createRequire(import.meta.url)('../../src/shared/cite.js');

let pass = 0, fail = 0;
function check(name, fn) { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + (e.message || e)); } }
const assert = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
const same = (got, want, what = '') => assert(got === want, `${what}\n        got:  ${got}\n        want: ${want}`);
const now = new Date(2026, 11, 28, 12).getTime(), END = ' Accessed 28 Dec. 2026.)';
const page = (o) => Object.assign({ url: 'https://www.example.org/x', canonical: '', title: '', lang: 'en', metas: {}, ld: [], h1s: [], bylines: [], times: [], bios: [] }, o);
const m = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, [].concat(v)]));
const of = (o, extra) => cite(page(o), Object.assign({ now }, extra));
const article = (o) => [{ '@context': 'https://schema.org', '@graph': [Object.assign({ '@type': 'NewsArticle' }, o)] }];

check('an op-ed: the author, the last two digits of its year, the citation, and what the author is', () => {
  const c = of({
    url: 'https://www.theatlantic.com/ideas/archive/2024/03/fed-rates/677000/?utm_source=feed#c', title: 'Why the Fed raised rates again - The Atlantic', metas: m({ 'og:site_name': 'The Atlantic', 'og:title': 'Why the Fed raised rates again' }), h1s: ['Why the Fed raised rates again'],
    ld: article({ headline: 'Why the Fed raised rates again', datePublished: '2024-03-05T09:00:00-05:00', author: { '@type': 'Person', name: 'John Smith' }, publisher: { '@type': 'Organization', name: 'The Atlantic Media Company' } }),
    bios: ['Get the newsletter.', 'About the Author John Smith is a professor of economics at Purdue University. He is the author of Money. Follow him on Twitter.'],
  });
  same(c.text, 'Smith 24 (Smith, John. “Why the Fed Raised Rates Again.” The Atlantic, 5 Mar. 2024, www.theatlantic.com/ideas/archive/2024/03/fed-rates/677000.' + END + ' [Professor of economics at Purdue University. He is the author of Money]');
  assert(c.html.includes('<i>The Atlantic</i>') && !c.missing.length && !c.look, c.html);
});
check('two authors, three and more; an organization; nobody; no date', () => {
  const by = (author, o = {}) => of(Object.assign({ title: 'A Title Here | Example Weekly', h1s: ['A Title Here'], metas: m({ 'og:site_name': 'Example Weekly' }), ld: article({ headline: 'A Title Here', datePublished: '2023-11-02', author }) }, o)).text, P = (name) => ({ '@type': 'Person', name });
  const rest = '“A Title Here.” Example Weekly, 2 Nov. 2023, www.example.org/x.' + END;
  same(by([P('Jane Doe'), P('Martin Luther King, Jr.')]), 'Doe and King 23 (Doe, Jane, and Martin Luther King, Jr. ' + rest);
  same(by([P('Jane Doe'), P('John Roe'), P('Ann Lee')]), 'Doe et al. 23 (Doe, Jane, et al. ' + rest);
  same(by({ '@type': 'Organization', name: 'Associated Press' }), 'Associated Press 23 (Associated Press. ' + rest);
  same(by({ '@type': 'Organization', name: 'Example Weekly' }), 'Example Weekly 23 (' + rest, 'its own site isn’t an author');
  const c = of({ title: 'A Title Here | Example Weekly', h1s: ['A Title Here'], metas: m({ 'og:site_name': 'Example Weekly' }) });
  same(c.text, 'Example Weekly n.d. (“A Title Here.” Example Weekly, www.example.org/x.' + END);
  assert(c.missing.join() === 'author,date', c.missing.join());
});
check('a journal’s article: its volume, pages and DOI, and the authors’ institutions', () => {
  const metas = m({ citation_title: 'Deterrence and its discontents', citation_author: ['Doe, Jane Q.', 'Smith, John'], citation_author_institution: ['Department of Politics, Princeton University', 'Department of Politics, Princeton University'], citation_journal_title: 'International Security', citation_publication_date: '2019/07/01', citation_volume: '44', citation_issue: '1', citation_firstpage: '123', citation_lastpage: '145', citation_doi: '10.1162/isec_a_00351' });
  same(of({ url: 'https://direct.mit.edu/isec/article/44/1/123/12232', title: 'Deterrence and its discontents | International Security | MIT Press', metas }).text,
    'Doe and Smith 19 (Doe, Jane Q., and John Smith. “Deterrence and Its Discontents.” International Security, vol. 44, no. 1, 1 July 2019, pp. 123-45, https://doi.org/10.1162/isec_a_00351.) [Department of Politics, Princeton University]');
  const arxiv = m({ citation_title: 'Attention Is All You Need', citation_author: ['Vaswani, Ashish', 'Shazeer, Noam', 'Parmar, Niki'], citation_date: '2017/06/12', citation_online_date: '2023/08/02', citation_arxiv_id: '1706.03762', citation_pdf_url: 'https://arxiv.org/pdf/1706.03762' });
  same(of({ url: 'https://arxiv.org/abs/1706.03762', title: '[1706.03762] Attention Is All You Need', metas: arxiv }).text, 'Vaswani et al. 17 (Vaswani, Ashish, et al. “Attention Is All You Need.” arXiv, arXiv:1706.03762, 12 June 2017, arxiv.org/abs/1706.03762.' + END);
});
check('Wikipedia, YouTube and a PDF, each their own way', () => {
  same(of({ url: 'https://en.wikipedia.org/wiki/Nuclear_deterrence', title: 'Deterrence theory - Wikipedia', h1s: ['Deterrence theory'], metas: m({ 'og:title': 'Deterrence theory - Wikipedia' }), ld: [{ '@type': 'Article', name: 'Deterrence theory', author: { '@type': 'Organization', name: 'Contributors to Wikimedia projects' }, publisher: { '@type': 'Organization', name: 'Wikimedia Foundation, Inc.' }, datePublished: '2004-02-10T10:00:00Z', dateModified: '2026-11-30T12:00:00Z' }] }).text,
    'Wikipedia 26 (“Deterrence Theory.” Wikipedia, Wikimedia Foundation, 30 Nov. 2026, en.wikipedia.org/wiki/Nuclear_deterrence.' + END);
  // (what the page says of itself is still the video before)
  same(of({ url: 'https://www.youtube.com/watch?v=aircAruvnKk&t=40s&list=PL1', title: 'But what is a neural network? - YouTube', metas: m({ 'og:title': 'Another video' }) }, { video: { title: 'But what is a neural network?', author: '3Blue1Brown', date: '2017-10-05T08:58:07-07:00' } }).text,
    '3Blue1Brown 17 (“But What Is a Neural Network?” YouTube, uploaded by 3Blue1Brown, 5 Oct. 2017, www.youtube.com/watch?v=aircAruvnKk.' + END);
  same(of({ url: 'https://www.rand.org/content/RR2637.pdf' }, { pdf: { title: 'The Growing Danger', author: 'Jane Doe', date: '3/4/19, 2:11:00 PM' } }).text, 'Doe 19 (Doe, Jane. “The Growing Danger.” RAND, 4 Mar. 2019, www.rand.org/content/RR2637.pdf.' + END);
});
check('what an author is: only from what says so, and their own page only on the same site', () => {
  const by = { h1s: ['On Rates'], title: 'On Rates', metas: m({ 'og:site_name': 'Example Weekly' }) }, q = (bios, extra, author = { '@type': 'Person', name: 'Jane Doe' }, o = {}) => of(Object.assign({}, by, { ld: article({ headline: 'On Rates', datePublished: '2024-01-02', author }), bios }, o), extra);
  for (const [bio, want] of [
    ['Jane Doe is a senior fellow at the Brookings Institution.', 'Senior fellow at the Brookings Institution'], ['Doe, a former diplomat, is director of the Asia program at CSIS.', 'Director of the Asia program at CSIS'], ['Dr. Jane Q. Doe, Ph.D. is an assistant professor of law at Yale.', 'Assistant professor of law at Yale'],
    ['Jane Doe covers climate for Example Weekly.', 'Covers climate for Example Weekly'], ['Jane Doe | Staff Writer', 'Staff Writer'], ['Jane Doe, Staff Writer', 'Staff Writer'], ['By Jane Doe Professor of Economics, University of Oxford', 'Professor of Economics, University of Oxford'],
    ['Jane Doe is Distinguished Professor of History at Purdue University.', 'Distinguished Professor of History at Purdue University'], ['Jane Doe is managing director of the Penn Biden Center.', 'Managing director of the Penn Biden Center'], ['Jane Doe has covered the Supreme Court for NPR since 1995.', 'Has covered the Supreme Court for NPR since 1995'], ['Jane Doe | Senior Fellow - Governance Studies', 'Senior Fellow - Governance Studies'],
    ['Jane Doe is a hypocrite, says the senator.', ''], ['Doe is wrong about the president.', ''], ['Jane Doe is right that the secretary failed.', ''], ['The president is a member of the party.', ''], ['John Roe is a professor at Yale.', ''], ['Critics say Doe was late.', ''], ['Doe wrote on March 3 that the director had left.', ''], ['British people are pleading for a new Prime Minister', ''], ['Deal Professor', ''], ['Read more from our reporters', ''],
  ]) same(q([bio]).quals, want, bio);
  same(q([], {}, { '@type': 'Person', name: 'Jane Doe', jobTitle: 'Chief Economist', worksFor: { '@type': 'Organization', name: 'Moody’s Analytics' } }).quals, 'Chief Economist, Moody’s Analytics');
  same(q([], {}, { '@type': 'Person', name: 'Jane Doe', url: '/people/jane' }).look, 'https://www.example.org/people/jane');
  same(q([], {}, { '@type': 'Person', name: 'Jane Doe', url: 'https://twitter.com/jane' }).look, '');
  const own = { metas: m({ 'og:description': 'Jane Doe is a policy analyst at the Example Institute.' }), ld: [], bios: [] };
  same(q([], { bio: own }).quals, 'Policy analyst at the Example Institute');
  same(q([], { bio: { metas: {}, ld: [], bios: ['She is an attorney in Omaha. Follow her.'] } }).quals, 'Attorney in Omaha');
  const two = (...bios) => q(bios, {}, [{ '@type': 'Person', name: 'Jane Doe' }, { '@type': 'Person', name: 'John Roe' }]).quals;
  same(two('Jane Doe is a professor at Purdue.', 'John Roe is an editor at Vox.'), 'Doe: Professor at Purdue; Roe: Editor at Vox');
  same(two('Jane Doe Professor of Economics, University of Oxford', 'John Roe Lecturer in Finance, University of Leeds'), 'Doe: Professor of Economics, University of Oxford; Roe: Lecturer in Finance, University of Leeds');
  same(two('Jane Doe and John Roe are professors of law at Yale.'), 'Professors of law at Yale');
});
check('a page that changed without loading anew isn’t cited as the one before', () => {
  const c = of({ url: 'https://www.example.org/two', canonical: 'https://www.example.org/one', title: 'Second story about rivers', h1s: ['Second story about rivers'], metas: m({ 'og:url': 'https://www.example.org/one', 'og:title': 'First piece on mountains', author: 'Jane Doe', 'article:published_time': '2020-01-01' }), bylines: [{ text: 'By John Roe', by: true, top: 100, names: [] }], times: [{ text: 'May 4, 2025', at: '', article: true, top: 120 }] });
  assert(/^Roe 25 \(Roe, John\. “Second Story about Rivers\.”/.test(c.text) && /org\/two\./.test(c.text), c.text);
});
check('names, as they’re written on pages', () => {
  const p = (s, o) => { const x = person(s, o); return x && (x.org ? 'org ' + x.org : [x.last, x.first, x.suffix].filter(Boolean).join(', ')); };
  for (const [s, want] of [['By JOHN SMITH', 'Smith, John'], ['Dr. Jane Q. Doe, Ph.D.', 'Doe, Jane Q.'], ['Smith, John A.', 'Smith, John A.'], ['Martin Luther King, Jr.', 'King, Martin Luther, Jr.'], ['Robin van der Berg', 'van der Berg, Robin'], ['W. E. B. Du Bois', 'Du Bois, W. E. B.'], ['Ta-Nehisi Coates', 'Coates, Ta-Nehisi'], ['PAUL McCARTNEY', 'McCartney, Paul'], ['莫言', '莫言'],
    ['Associated Press', 'org Associated Press'], ['The Editorial Board', 'org The Editorial Board'], ['admin', null], ['jane@x.com', null], ['https://facebook.com/x', null], ['Follow Author', null], ['Privacy Policy', null], ['', null], ['5 min read', null]]) same(p(s), want, s);
  const g = (s) => people(s).people.map((x) => x.org || x.last).join();
  for (const [s, want] of [['By Jane Doe and John Smith', 'Doe,Smith'], ['Jane Doe, John Smith, and Ann Lee, Staff Writers', 'Doe,Smith,Lee'], ['By Jane Doe March 11, 2015 3:46 PM', 'Doe'], ['By Jane Doe Updated May 3', 'Doe'], ['JANE DOE & JOHN ROE', 'Doe,Roe']]) same(g(s), want, s);
});
check('who it’s by, however it’s put: with what they are, who for or where from after the name; organizations by their whole name', () => {
  const by = (author) => of({ url: 'https://www.example.com/x', title: 'On Rates', h1s: ['On Rates'], metas: m({ 'og:site_name': 'Example Weekly' }), ld: article({ headline: 'On Rates', datePublished: '2024-03-05', author }) }), said = (c) => c.text.slice(0, c.text.indexOf('“')).trim() + (c.quals ? ` [${c.quals}]` : '');
  const doe = 'Doe 24 (Doe, Jane.';
  for (const [s, want] of [['Jane Doe for CNN', doe], ['Jane Doe/Reuters', doe], ['Jane Doe - Fox News', doe], ['JANE DOE Associated Press', doe], ['Jane Doe BBC News, Washington', doe], ['Jane Doe in Washington', doe], ['Jane Doe Special to The Washington Post', doe], ['Jane Doe, Politico', doe], ['Jane Doe, The Hill', doe], ['Jane Doe 5 min read', doe],
    ['By Jane Doe Medically reviewed by John Roe, MD', doe], ['By Jane Doe Senior Reporter', doe + ' [Senior Reporter]'], ['Jane Q. Doe White House Correspondent', 'Doe 24 (Doe, Jane Q. [White House Correspondent]'], ['President Jane Doe', doe], ['U.S. Rep. Jane Doe (D-Ind.)', doe], ['Jane Doe, John Roe and Ann Lee, CNN', 'Doe et al. 24 (Doe, Jane, et al.'],
    ['J.D. Vance', 'Vance 24 (Vance, J.D.'], ['Michael J. Fox', 'Fox 24 (Fox, Michael J.'], ['Major Garrett', 'Garrett 24 (Garrett, Major.'], ['Mary Ann Dean', 'Dean 24 (Dean, Mary Ann.'], ['By Jane Doe and John Dean', 'Doe and Dean 24 (Doe, Jane, and John Dean.'], ['Jane Doe, Associate Dean', doe + ' [Associate Dean]'], ['The Rev. Jane Doe', doe], ['Jane d’Arcy', 'd’Arcy 24 (d’Arcy, Jane.'], ['Staff Writer', 'Example Weekly 24 ('],
    ...['Centers for Disease Control and Prevention', 'Center for Strategic and International Studies', 'National Academies of Sciences, Engineering, and Medicine', 'U.S. Department of Education', 'Human Rights Watch', 'Amnesty International', 'Friends of the Earth', 'Our World in Data', 'Reporters Without Borders', 'Committee to Protect Journalists', 'International Consortium of Investigative Journalists', 'Al Jazeera', 'RAND Corporation', 'White House', 'Supreme Court of the United States', 'U.S. Geological Survey'].map((n) => [n, `${n} 24 (${n}.`]), ['AFP and Reuters', 'AFP and Reuters 24 (AFP and Reuters.'],
  ]) same(said(by(s)), want, s);
  // (said to be a person, as some sites say of themselves)
  for (const [s, want] of [['Center for American Progress', 'Center for American Progress 24 (Center for American Progress.'], ['Pew Research Center', 'Pew Research Center 24 (Pew Research Center.'], ['Eyal Press', 'Press 24 (Press, Eyal.'], ['John Fund', 'Fund 24 (Fund, John.'], ['jsmith', 'Example Weekly 24 ('], ['jane doe', doe]]) same(said(by({ '@type': 'Person', name: s })), want, s);
  const own = (host, site) => of({ url: `https://${host}/x`, title: `On Rates | ${site}`, h1s: ['On Rates'], metas: m({ 'og:site_name': site }), ld: article({ headline: 'On Rates', datePublished: '2024-03-05', author: { '@type': 'Person', name: site } }) });
  same(said(own('www.commondreams.org', 'Common Dreams')), 'Common Dreams 24 ('); same(said(own('janedoe.com', 'Jane Doe')), doe, 'somebody’s own site');
  const cited = (...l) => said(of({ url: 'https://www.example.com/x', title: 'On Rates', metas: m({ citation_title: 'On Rates', citation_journal_title: 'Rates', citation_author: l, citation_publication_date: '2024' }) }));
  same(cited('Smith, J.D.', 'Doe, M.A.'), 'Smith and Doe 24 (Smith, J.D., and M.A. Doe.'); same(cited('Jane Doe, PhD'), doe);
});
check('dates and titles', () => {
  const d = (s) => { const x = date(s, now); return x && [x.y, x.m, x.d].join('-'); };
  for (const [s, want] of [['2024-03-05T23:30:00-05:00', '2024-3-5'], ['2024-03-06T00:00:00Z', '2024-3-6'], ['2024/03/05', '2024-3-5'], ['March 5, 2024', '2024-3-5'], ['Tue, 05 Mar 2024 10:00:00', '2024-3-5'], ['3/09/15 8:00am', '2015-3-9'], ['20240305', '2024-3-5'], ['2024-03', '2024-3-0'], ['1998', '1998-0-0'], ['0001-01-01T00:00:00', null], ['1970-01-01', null], ['2 hours ago', null], ['', null]]) same(d(s), want, s);
  for (const [s, want] of [['Why the Fed raised rates again', 'Why the Fed Raised Rates Again'], ['Why the U.S. Is Falling Behind', 'Why the U.S. Is Falling Behind'], ['iPhone sales fall', 'iPhone Sales Fall'], ['The war on drugs: a history of failure', 'The War on Drugs: A History of Failure'], ['What is it for?', 'What Is It For?']]) same(titled(s, 'en'), want);
  same(titled('Una solución no violenta', 'es-ar'), 'Una solución no violenta');
  same(quoted('What is "free" speech?'), '“What is ‘free’ speech?”'); same(quoted('He said "no"'), '“He said ‘no.’”');
});

console.log(`\ncite: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
