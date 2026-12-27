'use strict';
// Skipping sponsors in YouTube's videos (Settings → Tabs → Sound and video): where they are is what SponsorBlock's
// community has marked (https://sponsor.ajay.app, data CC BY-NC-SA 4.0). Its server is asked about a video without being
// told which: it gets the first four characters of a hash of the video's id, which thousands of videos share, answers for
// all of those, and the one you're watching is picked out here. The page does the skipping: preload/tab.js setupSponsors.
const crypto = require('node:crypto');
const { net } = require('electron');
const ctx = require('./context');

const SERVER = process.env.BIFROST_TEST === '1' && process.env.BIFROST_SPONSORS ? process.env.BIFROST_SPONSORS : 'https://sponsor.ajay.app';
const CATEGORIES = ['sponsor', 'selfpromo', 'interaction', 'intro', 'outro', 'preview', 'music_offtopic'];
const KEEP = 30 * 60000;
const answers = new Map();   // hash prefix -> { at, p: Promise<{ videoID -> segments }> }

function ask(prefix) {
  const had = answers.get(prefix);
  if (had && Date.now() - had.at < KEEP) return had.p;
  const url = `${SERVER}/api/skipSegments/${prefix}?categories=${encodeURIComponent(JSON.stringify(CATEGORIES))}&actionTypes=${encodeURIComponent('["skip"]')}`;
  const p = (async () => {
    const r = await net.fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(8000) });
    if (r.status === 404) return new Map();   // (nothing marked in any of them)
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const list = await r.json();
    return new Map((Array.isArray(list) ? list : []).filter((v) => v && typeof v.videoID === 'string' && Array.isArray(v.segments)).map((v) => [v.videoID, v.segments]));
  })();
  const e = { at: Date.now(), p };
  answers.set(prefix, e);
  // (it didn't answer: the next video asks again)
  p.catch((err) => { console.warn('[sponsors]', err.message); if (answers.get(prefix) === e) answers.delete(prefix); });
  while (answers.size > 200) answers.delete(answers.keys().next().value);
  return p;
}

// What to skip in a video: [{ id, from, to, kind, length (the video's, as it was marked) }], in order, none over another.
async function segmentsFor(id) {
  const s = ctx.settings.get('media.sponsors') || {};
  if (!s.enabled || !/^[\w-]{11}$/.test(String(id || ''))) return [];
  const want = new Set((s.categories || []).filter((c) => CATEGORIES.includes(c)));
  if (!want.size) return [];
  let all;
  try { all = await ask(crypto.createHash('sha256').update(id).digest('hex').slice(0, 4)); } catch { return []; }
  const list = (all.get(id) || []).filter((x) => x && want.has(x.category) && Array.isArray(x.segment) && x.segment.every(Number.isFinite) && x.segment[1] - x.segment[0] >= 1)
    .map((x) => ({ id: String(x.UUID || ''), from: Math.max(0, x.segment[0]), to: x.segment[1], kind: x.category, length: Number(x.videoDuration) || 0 }))
    .sort((a, b) => a.from - b.from);
  // (marked twice, or one inside another: one skip)
  const out = [];
  for (const x of list) { const last = out[out.length - 1]; if (last && x.from <= last.to + 0.5) last.to = Math.max(last.to, x.to); else out.push(x); }
  return out;
}

module.exports = { segmentsFor, CATEGORIES };
