'use strict';
// "Cite page" (right-click): reads what the page says of itself, and the author's own page on the same site when this one doesn't
// say what they are (shared/cite.js makes the citation), and copies it, with the site's name in italics where that can be pasted.
const { clipboard, ClipboardItem } = require('electron');
const { gather, cite } = require('../shared/cite');

const WORLD = 1013;
const within = (p, ms) => Promise.race([p.catch(() => null), new Promise((r) => setTimeout(() => r(null), ms))]);

// YouTube keeps to one page from video to video: which it is now, its player knows.
const VIDEO = `(() => { try { const r = document.querySelector('#movie_player').getPlayerResponse(), d = r.videoDetails, m = (r.microformat || {}).playerMicroformatRenderer || {}; return d.videoId === new URL(location.href).searchParams.get('v') ? { title: String(d.title), author: String(d.author || m.ownerChannelName || ''), date: String(m.publishDate || m.uploadDate || '') } : null; } catch (e) { return null; } })()`;
const PDF = `(() => { try { const v = document.querySelector('pdf-viewer'), m = v.documentMetadata_ || v.documentMetadata || {}; return { title: String(m.title || ''), author: String(m.author || ''), date: String(m.creationDate || '') }; } catch (e) { return null; } })()`;

const words = (s) => (s && typeof s.title === 'string' ? { title: s.title.slice(0, 500), author: s.author.slice(0, 300), date: s.date.slice(0, 60) } : null);

// The author's page, read there: { …gather() }, or null.
async function about(guest, run, url, name) {
  const read = (src) => `(async () => { const r = ${src}; if (!r) return null; return (${gather})(new DOMParser().parseFromString(r.slice(0, 3000000), 'text/html'), ${JSON.stringify(name)}); })()`;
  const own = await within(run(guest, WORLD, read(`await fetch(${JSON.stringify(url)}, { credentials: 'same-origin', signal: AbortSignal.timeout(2800) }).then((r) => (r.ok && /html/.test(r.headers.get('content-type') || '') ? r.text() : ''), () => '')`)), 3200);
  if (own || new URL(url).origin === new URL(guest.getURL()).origin) return own;
  // (on another of the site's hosts: a page can't read that itself)
  const text = await within(guest.session.fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(2500) }).then((r) => (r.ok && /html/.test(r.headers.get('content-type') || '') ? r.text() : '')), 2800);
  return text ? within(run(guest, WORLD, read(JSON.stringify(text.slice(0, 1500000)))), 1500) : null;
}

// The article Reader view shows: what its page said as it was opened, or what it says now (guests.js readerData).
async function inReader(guest, run) {
  const q = new URL(guest.getURL()).searchParams, d = await require('./guests').readerData(q.get('t') || '', q.get('url') || '');
  if (d.says && d.says.url) return Object.assign({}, d.says);
  const raw = d.html ? await within(run(guest, WORLD, `(${gather})(new DOMParser().parseFromString(${JSON.stringify(d.html)}, 'text/html'))`), 4000) : null;
  return raw && Object.assign(raw, { url: d.url });
}

// as: the address to cite it at, when the page is at another (translated).
async function read(guest, run, paper, as) {
  const url = guest.getURL(), reading = url.startsWith('bifrost://reader/');
  if (!reading && !/^https?:/i.test(url)) return null;
  if (paper) {
    const m = words(await within(paper.executeJavaScript(PDF, true), 1500)) || { title: '', author: '', date: '' };
    // (what a PDF calls itself is often the file it was made from)
    const junk = !m.title || /^(?:microsoft word|untitled|document\d*|print|layout \d|slide 1|powerpoint presentation)|\.(?:docx?|pdf|indd|tex|qxd|pptx?)$/i.test(m.title);
    let file = new URL(url).pathname.split('/').pop() || '';
    try { file = decodeURIComponent(file); } catch { /* as it is */ }
    file = file.replace(/\.pdf$/i, '').replace(/[_+-]+/g, ' ').trim();
    return cite({ url, canonical: '', title: '', lang: 'en', metas: {}, ld: [], h1s: [], bylines: [], times: [], bios: [] }, { pdf: { title: junk ? file || 'Untitled' : m.title, author: /^(?:user|admin|owner|author|administrator|microsoft office user)$/i.test(m.author) ? '' : m.author, date: m.date } });
  }
  const raw = reading ? await inReader(guest, run) : await within(Promise.resolve(run(guest, WORLD, `(${gather})()`)), 4000);
  if (!raw || !raw.url) return null;
  if (as) raw.url = as;
  const video = /(?:^|\.)youtube\.com$/.test(new URL(url).hostname) && /[?&]v=/.test(url) ? words(await within(guest.executeJavaScript(VIDEO, true), 1500)) : null;
  const c = cite(raw, { video });
  if (!c.look) return c;
  const bio = await about(guest, run, c.look, c.who);
  return bio ? cite(raw, { video, bio }) : c;
}

const copy = (text, html) => clipboard.write([new ClipboardItem({ 'text/plain': text, 'text/html': html })]);

async function page(guest, run, paper, as) {
  const c = await read(guest, run, paper, as);
  if (!c) return null;
  await copy(c.text, c.html);
  return { text: c.text, html: c.html, missing: c.missing, quals: c.quals, place: c.place };
}

module.exports = { page, read, copy };
