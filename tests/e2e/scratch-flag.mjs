// Scratch (not for main): what decides whether YouTube's page asks for a video's data together with the rest of the page (get_watch) or by
// itself (player and next). Reads its public page and scripts; structure only.
import { launch, sleep } from './lib.mjs';
const log = (...a) => console.log('YT', ...a);
const t = await launch({ profile: 'ytg', width: 1440, height: 900, args: ['about:blank'], settings: { onboarding: { done: true }, privacy: { adblock: { enabled: false } }, webStyles: { dark: false, recolor: false, matchTheme: false } } });
await sleep(3000);
const r = await t.main(async ({ BrowserWindow }) => {
  const wait = (ms) => new Promise((q) => setTimeout(q, ms)); const cap = (p, ms, what) => Promise.race([p, wait(ms).then(() => { throw new Error('too long: ' + what); })]);
  const w = new BrowserWindow({ show: false, width: 1400, height: 900, webPreferences: { partition: 'persist:flag', sandbox: true, contextIsolation: false, backgroundThrottling: false } }); const wc = w.webContents; const out = {};
  try {
    await cap(wc.loadURL('https://www.youtube.com/results?search_query=blender+tutorial').catch(() => {}), 40000, 'search'); await wait(3500);
    out.flags = await cap(wc.executeJavaScript(`Object.fromEntries(Object.entries(ytcfg.get('EXPERIMENT_FLAGS')).filter(([k]) => /watch|player_re|combin|stream|prefetch|player_data/i.test(k)))`), 8000, 'flags');
    out.count = await wc.executeJavaScript(`Object.keys(ytcfg.get('EXPERIMENT_FLAGS')).length`);
    out.cfg = await wc.executeJavaScript(`Object.keys(ytcfg.data_ || {}).filter((k) => /watch|player/i.test(k))`);
    out.scripts = await cap(wc.executeJavaScript(`(async () => { const list = [...new Set([...document.scripts].map((s) => s.src).filter((s) => /\\/s\\//.test(s)))]; const out = []; for (const u of list) { const x = await (await fetch(u)).text(); const hits = []; for (const m of x.matchAll(/get_watch/g)) hits.push(x.slice(Math.max(0, m.index - 420), m.index + 420)); out.push({ u: u.replace(/^.*\\/s\\//, ''), size: x.length, hits: hits.slice(0, 14) }); } return out; })()`), 30000, 'scripts');
  } catch (e) { out.err = e.message; }
  w.destroy(); return out;
});
log('flags', r.count, JSON.stringify(r.flags)); log('cfg', JSON.stringify(r.cfg), r.err || '');
for (const s of r.scripts || []) { log('script', s.u, s.size, s.hits.length); for (const h of s.hits) log('   >>', h.replace(/\s+/g, ' ')); }
await t.close().catch(() => {}); process.exit(0);
