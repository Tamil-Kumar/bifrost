// Watching real pages (scratch): whether each can be read out of sight as it is in a tab, and whether looks at it that find
// nothing new say so. W lines in the log.
import path from 'node:path';
const LIB = process.env.LIB || './lib.mjs';
const { launch, sleep } = await import(LIB);
const ROUNDS = Number(process.env.ROUNDS || 5), GAP = Number(process.env.GAP || 45) * 1000, ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const SITES = JSON.parse(process.env.SITES || 'null') || [
  ['tabroom', 'https://www.tabroom.com/index/index.mhtml', ['table tbody tr:first-child']],
  ['tabroom-tourn', '@tabroom a[href*="tourn_id"]', []],
  ['tabroom-postings', 'https://www.tabroom.com/index/tourn/postings/index.mhtml?tourn_id=43015', []],
  ['hackernews', 'https://news.ycombinator.com/', ['.athing .titleline']],
  ['bbc', 'https://www.bbc.com/news', []],
  ['wikipedia', 'https://en.wikipedia.org/wiki/Purdue_University', ['.infobox tr:nth-child(12)']],
  ['purdue-news', 'https://www.purdue.edu/newsroom/', []],
  ['purdue-cs', 'https://www.cs.purdue.edu/', []],
  ['purdue-catalog', 'https://catalog.purdue.edu/index.php', []],
  ['microcenter', 'https://www.microcenter.com/category/4294966937/graphics-cards', []],
  ['bhphoto', 'https://www.bhphotovideo.com/c/search?q=rtx%205070', []],
  ['nvidia', 'https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/', []],
  ['verge', 'https://www.theverge.com/', []],
  ['espn-standings', 'https://www.espn.com/nfl/standings', ['tbody tr:nth-child(2) .hide-mobile a']],
  ['imdb', 'https://www.imdb.com/chart/top/', []],
  ['google-news', 'https://news.google.com/home?hl=en-US&gl=US&ceid=US:en', []],
  ['github-commits', 'https://github.com/nodejs/node/commits/main/', []],
  ['lobsters', 'https://lobste.rs/', []],
  ['ticketmaster', 'https://www.ticketmaster.com/discover/concerts', []],
  ['gamestop', 'https://www.gamestop.com/consoles-hardware/nintendo-switch-2', []],
  ['wikipedia-main', 'https://en.wikipedia.org/wiki/Main_Page', []],
  ['github-releases', 'https://github.com/electron/electron/releases', ['h2.sr-only + div a.Link--primary', 'section h2']],
  ['github-repo', 'https://github.com/Tamil-Kumar/bifrost', []],
  ['steam', 'https://store.steampowered.com/app/413150/Stardew_Valley/', ['.game_purchase_price', '.discount_final_price']],
  ['amazon', 'https://www.amazon.com/dp/B09XS7JWHH', ['#corePriceDisplay_desktop_feature_div .a-price', '#availability', '.a-price']],
  ['bestbuy', 'https://www.bestbuy.com/site/searchpage.jsp?st=headphones', []],
  ['newegg', 'https://www.newegg.com/p/N82E16820147860', ['.price-current']],
  ['ebay', 'https://www.ebay.com/sch/i.html?_nkw=thinkpad+x1', ['.s-item__price', '.s-card__price']],
  ['target', 'https://www.target.com/s?searchTerm=lego', []],
  ['walmart', 'https://www.walmart.com/search?q=lego', []],
  ['purdue', 'https://www.purdue.edu/', []],
  ['purdue-courses', 'https://selfservice.mypurdue.purdue.edu/prod/bwckschd.p_disp_dyn_sched', []],
  ['google-doc', 'https://docs.google.com/document/d/195j9eDD3ccgjQRttHhJPymLJUCOUjs-jmwTrekvdjFE/edit', []],
  ['google-sheet', 'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0', []],
  ['google-slides', 'https://docs.google.com/presentation/d/1EAYk18WDjIG-zp_0vLm3CsfQh_i8eXc67Jo2O9C6Vuc/edit', []],
  ['weather', 'https://forecast.weather.gov/MapClick.php?lat=40.4259&lon=-86.9081', ['#current_conditions-summary .myforecast-current-lrg']],
  ['espn', 'https://www.espn.com/nba/scoreboard', []],
  ['yahoo-finance', 'https://finance.yahoo.com/quote/AAPL/', ['[data-testid="qsp-price"]']],
  ['youtube-channel', 'https://www.youtube.com/@Computerphile/videos', ['ytd-rich-item-renderer #video-title', 'ytd-rich-item-renderer']],
  ['reddit', 'https://www.reddit.com/r/Purdue/', []],
  ['old-reddit', 'https://old.reddit.com/r/Purdue/', []],
  ['apple', 'https://www.apple.com/shop/buy-mac/macbook-air', []],
  ['npm', 'https://www.npmjs.com/package/electron', []],
  ['mdn', 'https://developer.mozilla.org/en-US/docs/Web/API/Window', []],
  ['nasa', 'https://www.nasa.gov/', []],
  ['nytimes', 'https://www.nytimes.com/', []],
  ['craigslist', 'https://chicago.craigslist.org/search/sya?query=thinkpad', []],
  ['pcpartpicker', 'https://pcpartpicker.com/product/9nm323/amd-ryzen-5-3600-36-thz-6-core-processor-100-100000031box', []],
  ['schoology', 'https://app.schoology.com/login', []],
  ['timeanddate', 'https://www.timeanddate.com/worldclock/usa/lafayette-in', ['#ct']],
].filter(([n]) => !ONLY.length || ONLY.includes(n));
const out = (...a) => console.log('W', ...a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))));
const t = await launch({ profile: 'wreal', width: 1400, height: 950, env: { BIFROST_WATCH_PACE: '0.15' } });
await sleep(4000);
await t.main(() => { const w = global.__require('./watch').watcher(); w.init(); global.W = w; global.told = []; w.on('told', (z) => global.told.push([z.id, z.body])); global.__bifrost.settings.set('watching.sound', false); });
const started = Date.now(), list = [], urls = {};
for (const [name, at, parts] of SITES) {
  let url = at;
  const from = /^@(\S+) (.*)$/.exec(at);
  try {
    if (from) { url = await t.guest(urls[from[1]].replace(/^https?:\/\//, '').slice(0, 30), `[...document.querySelectorAll(${JSON.stringify(from[2])})].map((a) => a.href)[0] || ''`).catch(() => ''); if (!url) { out(name, 'no link'); continue; } }
    urls[name] = url;
    const n = await t.main((_, url) => { global.__bifrost.registry.lastFocused().send('open-url', { url }); return 0; }, url);
    const host = new URL(url).hostname;
    const r = await t.main(async ({ webContents }, [host, url]) => {
      const nap = (ms) => new Promise((r) => setTimeout(r, ms));
      let f = null, guest = null;
      for (let i = 0; i < 100 && !guest; i++) { await nap(200); f = global.__bifrost.registry.allTabs().filter((x) => x.tab.active !== false && x.tab.wcId != null && String(x.tab.url).includes(host)).pop(); guest = f && webContents.fromId(f.tab.wcId); }
      if (!guest) return { fail: 'no tab' };
      for (let i = 0; i < 60 && guest.isLoading(); i++) await nap(300);
      await nap(3500);
      global.tabNow = { f, guest };
      const W = global.W, took = await W.call(guest, f.ctl, { do: 'page' });
      if (!took) return { fail: 'not read' };
      const tr = W.trials.get(took.id), t0 = Date.now(), first = await tr.first, page = tr.page, got = first.got && first.got.page;
      const has = got ? new Set(got.lines) : null;
      return { id: took.id, title: guest.getTitle().slice(0, 60), url: guest.getURL().slice(0, 120), ms: Date.now() - t0, ok: first.ok, why: first.why || '', lines: page.lines.length, seen: got ? got.lines.length : 0, miss: got ? page.lines.filter((l) => !has.has(l)).slice(0, 8).join(' | ').slice(0, 260) : '', more: got ? got.lines.filter((l) => !page.lines.includes(l)).slice(0, 5).join(' | ').slice(0, 160) : '', both: got ? Math.round(page.lines.filter((l) => has.has(l)).length / Math.max(1, page.lines.length) * 100) : 0, say: (got || page).lines.slice(0, 3).join(' | ').slice(0, 140) };
    }, [host, url]);
    out(name, r);
    if (r.fail) continue;
    const add = async (label, id) => { const g = await t.main(async (_, id) => { const g = await global.W.add(id, { every: 1440 }); return g.ok ? g.watch.id : JSON.stringify(g.why); }, id); if (typeof g === 'number') list.push({ name: name + label, id: g, looks: 0, told: [], states: [] }); else out(name + label, 'not added', g); };
    if (name === 'amazon') out('amazon price', await t.main(async () => global.tabNow.guest.executeJavaScript(`(() => { const e = document.querySelector('#corePriceDisplay_desktop_feature_div .a-price') || document.querySelector('.a-price'); return e && [e.outerHTML.slice(0, 700), [...e.querySelectorAll('*')].map((x) => [x.className, getComputedStyle(x).display, getComputedStyle(x).position, JSON.stringify(x.getBoundingClientRect().toJSON()).slice(0, 90)].join(' '))]; })()`)));
    if (r.ok) await add('', r.id);
    for (const sel of parts) {
      const p = await t.main(async (_, sel) => {
        const nap = (ms) => new Promise((r) => setTimeout(r, ms)), { f, guest } = global.tabNow, W = global.W;
        const at = await guest.executeJavaScript(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.getClientRects().length && /\\S/.test(x.innerText || '')); if (!e) return null; e.scrollIntoView({ block: 'center', behavior: 'instant' }); return new Promise((r) => setTimeout(() => { const w = document.createTreeWalker(e, 4); let n, b = null; while (!b && (n = w.nextNode())) { if (!/\\S/.test(n.nodeValue)) continue; const g = document.createRange(); g.selectNodeContents(n); const q = g.getBoundingClientRect(); if (q.width > 4 && q.height > 6 && getComputedStyle(n.parentElement).visibility === 'visible') { const at = document.elementFromPoint(q.x + Math.min(q.width / 2, 40), q.y + q.height / 2); if (at && e.contains(at)) b = q; } } b = b || e.getBoundingClientRect(); r([(b.x + Math.min(b.width / 2, 40)) / innerWidth, (b.y + b.height / 2) / innerHeight]); }, 500)); })()`);
        if (!at) return { none: true };
        await W.call(guest, f.ctl, { do: 'aim', a: at[0], b: at[1] });
        const took = await W.call(guest, f.ctl, { do: 'take' });
        if (!took || !took.id) return { none: true, took };
        const first = await W.trials.get(took.id).first;
        return { id: took.id, text: took.text.slice(0, 120), number: took.number && took.number.s, waiting: took.waiting, ok: first.ok, why: first.why || '', differs: first.text || '' };
      }, sel);
      out(name, sel, p);
      if (p.ok) await add(' ' + sel, p.id);
    }
  } catch (e) { out(name, 'FAILED', e.message.split('\n')[0]); }
  if (Date.now() - started > 25 * 60e3) { out('enough sites for the time there is'); break; }
}
// (the looks they get of themselves right after they're added)
for (let i = 0; i < 150 && await t.main(() => [...global.W.all.values()].some((w) => w.settling)); i++) await sleep(1000);
for (let k = 0; k < ROUNDS; k++) {
  const began = Date.now();
  for (const w of list) {
    const r = await t.main(async (_, id) => { const n = global.told.length, t0 = Date.now(), r = await global.W.now(id); return r && { state: r.state, changed: r.changed, ms: Date.now() - t0, told: global.told.slice(n).filter((x) => x[0] === id).map((x) => x[1]) }; }, w.id).catch((e) => ({ state: 'FAILED ' + e.message.split('\n')[0], told: [] }));
    if (!r) continue;
    w.looks++; if (r.changed) w.told.push(...r.told); w.states.push(r.state + ' ' + Math.round(r.ms / 100) / 10 + 's');
    if (r.changed || r.state !== 'ok') out(`round ${k + 1}`, w.name, r.state, r.told.map((s) => s.slice(0, 260)));
    if (Date.now() - started > 50 * 60e3) break;
  }
  if (Date.now() - started > 50 * 60e3) break;
  await sleep(Math.max(0, GAP - (Date.now() - began)));
}
const quiet = await t.main(() => Object.fromEntries([...global.W.all.values()].map((w) => [w.id, { places: Object.keys((w.noise || {}).places || {}).length, shapes: Object.keys((w.noise || {}).shapes || {}).length, spots: Object.keys((w.noise || {}).spots || {}).length }])));
for (const w of list) out('SUM', w.name, `${w.told.length}/${w.looks} told`, w.states.join(', '), quiet[w.id] || '');
out('left over', await t.main(({ webContents }) => webContents.getAllWebContents().filter((x) => x.__bifrostOut).length));
const errs = t.logs.filter((l) => /\[watch\]|TypeError|ReferenceError/.test(l)).slice(0, 20);
if (errs.length) out('LOGS', errs.join('\n').slice(0, 3000));
await t.close();
process.exit(0);
