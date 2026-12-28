// Real pages that change by themselves, watched every minute with the real waits: each time Bifrost says something, what the
// site itself says (its API, asked apart from Bifrost) is written beside it. C lines in the log.
const LIB = process.env.LIB || './lib.mjs';
const { launch, sleep } = await import(LIB);
const MINUTES = Number(process.env.MINUTES || 22);
const get = async (url) => { try { const r = await fetch(url, { headers: { 'user-agent': 'bifrost-watch-check' }, signal: AbortSignal.timeout(15000) }); return await r.json(); } catch (e) { return null; } };
const HN = 'https://hacker-news.firebaseio.com/v0/';
const hn = async () => { const ids = (await get(HN + 'newstories.json') || []).slice(0, 4), l = await Promise.all(ids.map((i) => get(HN + 'item/' + i + '.json'))); return l.filter(Boolean).map((s) => ({ t: s.title, at: s.time * 1000 })); };
const prs = async () => (await get('https://api.github.com/repos/NixOS/nixpkgs/pulls?per_page=4&sort=created&direction=desc') || []).map((p) => ({ t: p.title, at: Date.parse(p.created_at) }));
const wiki = async () => (((await get('https://en.wikipedia.org/w/api.php?action=query&list=recentchanges&rctype=new&rcnamespace=0&rcshow=!redirect&rclimit=4&rcprop=title|timestamp&format=json')) || {}).query || { recentchanges: [] }).recentchanges.map((p) => ({ t: p.title, at: Date.parse(p.timestamp) }));
const SITES = [
  ['hn-newest', 'https://news.ycombinator.com/newest', '.athing .titleline > a', hn],
  ['nixpkgs-prs', 'https://github.com/NixOS/nixpkgs/pulls', `js:[...document.querySelectorAll('a[href*="/pull/"]')].filter((a) => /\\/pull\\/\\d+$/.test(a.getAttribute('href')))`, prs],
  ['wiki-new', 'https://en.wikipedia.org/wiki/Special:NewPages', '#mw-content-text li a.mw-newpages-pagename', wiki],
  ['bitcoin', 'https://coinmarketcap.com/currencies/bitcoin/', `js:[...document.querySelectorAll('span,div')].filter((e) => /^\\$?\\d{2,3},\\d{3}(\\.\\d+)?$/.test((e.innerText || '').trim()) && e.getClientRects().length).sort((a, b) => parseFloat(getComputedStyle(b).fontSize) - parseFloat(getComputedStyle(a).fontSize))`, null],
  ['clock', 'https://www.timeanddate.com/worldclock/usa/lafayette-in', '#ct', null],
  ['hn-page', 'https://news.ycombinator.com/newest', null, null],
  ['hn-front', 'https://news.ycombinator.com/', null, null],
  ['lobsters', 'https://lobste.rs/', null, null],
  ['steam', 'https://store.steampowered.com/app/413150/Stardew_Valley/', null, null],
];
const out = (...a) => console.log('C', new Date().toISOString().slice(11, 19), ...a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))));
const t = await launch({ profile: 'wchange', width: 1400, height: 950 });
await sleep(4000);
await t.main(() => { const w = global.__require('./watch').watcher(); w.init(); global.W = w; global.told = []; w.on('told', (z) => global.told.push({ id: z.id, body: z.body, at: Date.now() })); });
const list = [];
for (const [name, url, sel, truth] of SITES) {
  try {
    await t.main((_, url) => { global.__bifrost.registry.lastFocused().send('open-url', { url }); }, url);
    const r = await t.main(async ({ webContents }, [host, sel]) => {
      const nap = (ms) => new Promise((r) => setTimeout(r, ms)); let f = null, guest = null;
      for (let i = 0; i < 100 && !guest; i++) { await nap(200); f = global.__bifrost.registry.allTabs().filter((x) => x.tab.wcId != null && String(x.tab.url).includes(host)).pop(); guest = f && webContents.fromId(f.tab.wcId); }
      if (!guest) return { fail: 'no tab' };
      for (let i = 0; i < 60 && guest.isLoading(); i++) await nap(300);
      await nap(3000);
      const W = global.W; let took;
      if (sel) {
        const at = await guest.executeJavaScript(`(() => { const e = ${sel.startsWith('js:') ? sel.slice(3) : `[...document.querySelectorAll(${JSON.stringify(sel)})]`}.find((x) => x.getClientRects().length && /\\S/.test(x.innerText || '')); if (!e) return null; e.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = e.getClientRects()[0]; return [(r.x + Math.min(20, r.width / 2)) / innerWidth, (r.y + r.height / 2) / innerHeight]; })()`);
        if (!at) return { fail: 'nothing there: ' + guest.getTitle() };
        await W.call(guest, f.ctl, { do: 'aim', a: at[0], b: at[1] });
        took = await W.call(guest, f.ctl, { do: 'take' });
      } else took = await W.call(guest, f.ctl, { do: 'page' });
      if (!took || !took.id) return { fail: 'not taken' };
      const first = await W.trials.get(took.id).first, got = await W.add(took.id, { every: 1 });
      return { title: guest.getTitle().slice(0, 50), text: String(took.text).slice(0, 100), ok: first.ok, why: first.why || '', id: got.watch && got.watch.id, added: got.ok };
    }, [new URL(url).hostname + (name === 'hn-page' ? '' : ''), sel]);
    out(name, r); if (r.id) list.push({ name, id: r.id, truth, told: 0, right: 0, delays: [] });
  } catch (e) { out(name, 'FAILED', e.message.split('\n')[0]); }
}
// (the tabs aren't needed: it's Bifrost that looks)
await t.ui(() => { const s = window.__wbTest.state; for (const tb of [...s.tabs]) if (/^http/.test(tb.url)) window.__wbTest.command('closeTab', { id: tb.id }); }).catch(() => {});
const end = Date.now() + MINUTES * 60e3; let n = 0;
while (Date.now() < end) {
  await sleep(1500);
  const more = await t.main((_, n) => global.told.slice(n), n); n += more.length;
  for (const m of more) {
    const w = list.find((x) => x.id === m.id); if (!w) continue; w.told++;
    const said = m.body.split('\n')[0].replace(/^New at the top: /, '');
    if (!w.truth) { out('TOLD', w.name, m.body.replace(/\n/g, ' // ').slice(0, 420)); continue; }
    const real = await w.truth(), i = real.findIndex((x) => x.t.replace(/\s+/g, ' ').trim().startsWith(said.replace(/…$/, '').trim().slice(0, 60)));
    if (i >= 0) { w.right++; w.delays.push(Math.round((m.at - real[i].at) / 1000)); }
    out('TOLD', w.name, m.body.replace(/\n/g, ' // ').slice(0, 200), i >= 0 ? `| the site's own: number ${i + 1}, ${w.delays[w.delays.length - 1]} s old` : `| the site's own list has: ${real.map((x) => x.t.slice(0, 50)).join(' ; ')}`);
  }
}
for (const w of list) { const v = await t.main((_, id) => { const x = global.W.view(global.W.get(id)); return { state: x.state, now: x.now.slice(0, 80), often: x.often, quiet: x.quiet, looked: Math.round((Date.now() - x.looked) / 1000) }; }, w.id); out('SUM', w.name, `${w.told} told, ${w.right} of them the site's newest itself`, w.delays.length ? `seconds after it was posted: ${w.delays.join(', ')}` : '', v); }
out('left over', await t.main(({ webContents }) => webContents.getAllWebContents().filter((x) => x.__bifrostOut).length));
const errs = t.logs.filter((l) => /\[watch\]|TypeError|ReferenceError/.test(l)).slice(0, 20); if (errs.length) out('LOGS', errs.join('\n').slice(0, 3000));
await t.close(); process.exit(0);
