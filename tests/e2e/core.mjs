// Everyday basics, with the real pointer and keyboard: tab close buttons in every layout and mode, Glass
// menus that really are see-through, the command palette and launcher, error pages that help, downloads
// from links, and the task manager.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { launch, startSite, reporter, assert, sleep, xinput, freePort, PROFILES, MAC } from './lib.mjs';

const R = reporter('core');
const site = await startSite(undefined, { routes: {
  '/dl/report.pdf': (req, res) => { res.writeHead(200, { 'content-type': 'application/pdf', 'content-disposition': 'attachment; filename="report.pdf"' }); res.end('%PDF-1.4\n% test\n'); },
  '/links.html': (req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><title>Links</title><body style="font:16px sans-serif;padding:40px"><a id="dl" href="/dl/report.pdf" target="_blank">Download the report</a></body>'); },
  // (a page that takes four seconds to finish: its last part comes late)
  '/slow.html': (req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.write('<!doctype html><title>Slow</title><body style="font:16px sans-serif;padding:40px">Coming…'); setTimeout(() => res.end('<p>Done.</p></body>'), 4000); },
} });
const t = await launch({ profile: 'core', args: [site.url + '/colors.html'] });
const x = xinput();
const set = (p, v) => t.main((_, [p, v]) => global.__bifrost.settings.set(p, v), [p, v]);
const open = (url, background = true) => t.main((_, [url, background]) => global.__bifrost.registry.lastFocused().send('open-url', { url, background }), [url, background]);
const esc = async () => { await x.key('Escape'); await sleep(250); };
const tabCount = () => t.ui(() => window.__wbTest.state.tabs.length);

// Every tab's close button, after pointing at the tab: what shows, and whether it's really on top.
async function probeTabs(sel) {
  // (An auto-hiding sidebar comes out when the pointer reaches the window's edge.)
  if (await t.ui(() => document.documentElement.classList.contains('sidebar-autohide') || document.documentElement.dataset.sidebarAutohide === 'true')) {
    await x.move(700, 400); await sleep(200); await x.move(2, 400); await sleep(700);
  }
  const tabs = await t.ui((sel) => [...document.querySelectorAll(sel)].map((el) => { const r = el.getBoundingClientRect(); return { id: el.dataset.id, x: r.x + Math.min(r.width * 0.4, 60), y: r.y + r.height / 2, w: r.width }; }), sel);
  const out = [];
  for (const tb of tabs) {
    await x.move(tb.x, tb.y);
    await sleep(320);
    out.push(await t.ui((id) => {
      const el = document.querySelector(`.tab[data-id="${id}"]`);
      const c = el && el.querySelector('.tab-close');
      if (!c) return { id, none: true };
      const cs = getComputedStyle(c), r = c.getBoundingClientRect();
      const at = r.width ? document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) : null;
      const shown = cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.9 && r.width >= 12 && cs.pointerEvents !== 'none';
      return { id, active: el.classList.contains('active'), hover: el.matches(':hover'), shown, onTop: !!at && c.contains(at), w: Math.round(r.width), inside: r.right <= el.getBoundingClientRect().right + 1 && r.left >= el.getBoundingClientRect().left - 1 };
    }, tb.id));
  }
  // (Pointing at the page, not at a tab: an auto-hidden sidebar stays out while the pointer is over it.)
  const sideOpen = await t.ui(() => { const s = document.getElementById('sidebar').getBoundingClientRect(); return s.width > 100 ? { x: s.x + s.width / 2, y: s.bottom - 60 } : null; });
  if (sideOpen) await x.move(sideOpen.x, sideOpen.y); else await x.move(900, 600);
  await sleep(250);
  const idle = await t.ui((sel) => [...document.querySelectorAll(sel)].map((el) => { const c = el.querySelector('.tab-close'); const cs = c ? getComputedStyle(c) : null; return { active: el.classList.contains('active'), shown: !!cs && cs.display !== 'none' && Number(cs.opacity) > 0.9 }; }), sel);
  return { hovered: out, idle };
}

try {
  for (const p of ['a.html', 'b.html', 'article.html', 'wide.html']) { await open(site.url + '/' + p); await sleep(150); }
  await sleep(1200);

  const layouts = [
    ['vertical tabs', { 'appearance.tabLayout': 'vertical' }, '#tablist .tab[data-id]'],
    ['vertical tabs on the right', { 'appearance.sidebarSide': 'right' }, '#tablist .tab[data-id]'],
    ['compact density', { 'appearance.sidebarSide': 'left', 'appearance.density': 'compact' }, '#tablist .tab[data-id]'],
    ['auto-hiding top bar', { 'appearance.density': 'comfortable', 'appearance.topbarAutoHide': true }, '#tablist .tab[data-id]'],
    ['auto-hiding sidebar', { 'appearance.topbarAutoHide': false, 'appearance.sidebarAutoHide': true }, '#tablist .tab[data-id]'],
    ['icons-only sidebar', { 'appearance.sidebarAutoHide': false, 'appearance.sidebarCollapsed': true }, '#tablist .tab[data-id]'],
    ['horizontal tabs', { 'appearance.sidebarCollapsed': false, 'appearance.tabLayout': 'horizontal' }, '#htabs .tab[data-id]:not(.pinned)'],
  ];
  for (const [label, cfg, sel] of layouts) {
    await R.step(`close buttons on tabs — ${label}: On hover, Always and Never`, async () => {
      for (const [k, v] of Object.entries(cfg)) await set(k, v);
      for (const mode of ['hover', 'always', 'never']) {
        await set('appearance.showTabCloseButtons', mode);
        await sleep(450);
        const { hovered, idle } = await probeTabs(sel);
        assert(hovered.length >= 4, `${mode}: only ${hovered.length} tabs found`);
        for (const r of hovered) {
          if (mode === 'never') { assert(!r.shown, `${mode}: a close button shows on tab ${r.id}`); continue; }
          assert(r.hover, `${mode}: pointing at tab ${r.id} doesn't hover it ${JSON.stringify(r)}`);
          assert(r.shown && r.onTop && r.inside, `${mode}: no usable close button on hovered tab ${r.id}: ${JSON.stringify(r)}`);
        }
        if (mode === 'hover' && !label.startsWith('icons-only')) {
          assert(idle.filter((r) => !r.active).every((r) => !r.shown), `hover: close buttons show on tabs nobody points at ${JSON.stringify(idle)}`);
          assert(idle.filter((r) => r.active).every((r) => r.shown), 'hover: the current tab has no close button');
        }
        if (mode === 'always' && !label.startsWith('icons-only')) assert(idle.every((r) => r.shown), `always: some tabs have none ${JSON.stringify(idle)}`);
      }
      await set('appearance.showTabCloseButtons', 'hover');
    });
  }
  await set('appearance.tabLayout', 'vertical');
  await sleep(500);

  await R.step('clicking a tab’s close button closes that tab (and only that one)', async () => {
    const before = await tabCount();
    const target = await t.ui(() => { const el = [...document.querySelectorAll('#tablist .tab[data-id]')].find((e) => !e.classList.contains('active')); const r = el.getBoundingClientRect(); return { id: el.dataset.id, x: r.x + 40, y: r.y + r.height / 2 }; });
    await x.move(target.x, target.y); await sleep(300);
    const c = await t.ui((id) => { const r = document.querySelector(`.tab[data-id="${id}"] .tab-close`).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, target.id);
    await x.click(c.x, c.y);
    await t.until((n) => window.__wbTest.state.tabs.length === n - 1, before, 3000, 'the tab to close');
    assert(!(await t.ui((id) => !!window.__wbTest.state.tabs.find((tb) => tb.id === id), target.id)), 'the wrong tab closed');
    await x.move(900, 600);
  });

  // ------------------------------------------------------------------ menus
  const firstTab = async () => { const c = await t.ui(() => { const e = document.querySelector('#tablist .tab[data-id]'); const r = e.getBoundingClientRect(); return { x: r.x + 60, y: r.y + r.height / 2 }; }); await x.click(c.x, c.y); await x.move(900, 600); await sleep(500); };
  const menuLook = async () => {
    const m = await t.ui(() => { const el = document.querySelector('.menu'); if (!el) return null; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { x: r.x, y: r.y, w: r.width, h: r.height, blur: cs.backdropFilter, bg: cs.backgroundImage + ' ' + cs.backgroundColor }; });
    return m;
  };
  await R.step('Glass menus really are see-through and blurred; Solid ones aren’t', async () => {
    await firstTab();
    const looks = {};
    for (const style of ['solid', 'glass']) {
      await set('appearance.menuStyle', style);
      await sleep(300);
      const c = await t.ui(() => { const e = document.querySelector('#toolbar [data-tb="menu"]'); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      await x.click(c.x, c.y); await sleep(500);
      looks[style] = await menuLook();
      // The menu's own pixels: Glass shows the colorful page through it (the colors vary), Solid doesn't.
      looks[style].spread = await t.main(async ({ BrowserWindow }, m) => {
        const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().startsWith('bifrost://ui'));
        const img = await w.webContents.capturePage({ x: Math.round(m.x + 8), y: Math.round(m.y + m.h * 0.35), width: 6, height: Math.round(m.h * 0.5) });
        const bmp = img.toBitmap(); const { width, height } = img.getSize();
        const hues = [];
        for (let yy = 0; yy < height; yy += 4) { const i = (yy * width + 2) * 4; hues.push([bmp[i + 2], bmp[i + 1], bmp[i]]); }
        const avg = (k) => hues.reduce((s, p) => s + p[k], 0) / hues.length;
        const sd = (k) => Math.sqrt(hues.reduce((s, p) => s + (p[k] - avg(k)) ** 2, 0) / hues.length);
        return Math.round(sd(0) + sd(1) + sd(2));
      }, looks[style]);
      await t.shot('core-menu-' + style);
      await esc();
    }
    assert(/blur/.test(looks.glass.blur), 'Glass has no blur: ' + looks.glass.blur);
    assert(!/blur/.test(looks.solid.blur || ''), 'Solid is blurred: ' + looks.solid.blur);
    assert(looks.glass.spread > looks.solid.spread + 12, `the page doesn't show through Glass (color spread ${looks.glass.spread} vs Solid ${looks.solid.spread})`);
    await set('appearance.menuStyle', 'solid');
  });

  await R.step('the command palette lists commands as soon as it opens (and finds them by typing)', async () => {
    await t.ui(() => window.__wbTest.command('commandPalette'));
    const n = await t.until(() => document.querySelectorAll('.launcher .rrow').length || 0, null, 3000, 'commands');
    assert(n >= 8, 'only ' + n + ' rows');
    for (const k of ['s', 'e', 't', 't']) await x.key(k);
    await sleep(500);
    const first = await t.ui(() => { const r = document.querySelector('.launcher .rrow'); return r ? r.textContent : ''; });
    assert(/setting/i.test(first), 'typing “sett” doesn’t find Settings: ' + first);
    await esc();
  });

  await R.step('the launcher opens with something useful (open tabs, history) even with no bookmarks', async () => {
    await t.ui(() => window.__wbTest.command('launcher'));
    const n = await t.until(() => document.querySelectorAll('.launcher .rrow').length || 0, null, 3000, 'rows');
    assert(n >= 3, 'only ' + n + ' rows');
    await esc();
  });

  // ------------------------------------------------------------- errors
  const port = await freePort();
  await R.step('a site that refuses to connect: says so, with a working Try again', async () => {
    await open(`http://127.0.0.1:${port}/hello`, false);
    await t.until(() => !!document.querySelector('.err-card'), null, 8000, 'the error page');
    const card = await t.ui(() => { const c = document.querySelector('.err-card'); return { title: c.querySelector('h2').textContent, buttons: [...c.querySelectorAll('.err-actions button')].map((b) => b.textContent.trim()) }; });
    assert(/refused/i.test(card.title), 'title: ' + card.title);
    assert(card.buttons.includes('Try again'), 'buttons: ' + card.buttons.join(', '));
    await t.shot('core-error-refused');
    // The site comes up; Try again loads it.
    const srv = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><title>Back up</title><h1>Hello</h1>'); });
    await new Promise((r) => srv.listen(port, '127.0.0.1', r));
    const b = await t.ui(() => { const btn = [...document.querySelectorAll('.err-actions button')].find((e) => /Try again/.test(e.textContent)); const r = btn.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await x.click(b.x, b.y);
    await t.until(() => !document.querySelector('.err-card') && window.__wbTest.state.tabs.some((tb) => tb.title === 'Back up'), null, 8000, 'the page after Try again');
    srv.close();
  });

  await R.step('a link that downloads in a new tab leaves no empty tab behind', async () => {
    await open(site.url + '/links.html', false);
    await sleep(900);
    const before = await tabCount();
    const link = await t.guest('/links.html', `(() => { const r = document.getElementById('dl').getBoundingClientRect(); return { x: r.x + 10, y: r.y + r.height / 2 }; })()`);
    const view = await t.ui(() => { const v = document.querySelector('webview.active, #views webview:not([hidden])'); const r = (v || document.getElementById('stage')).getBoundingClientRect(); return { x: r.x, y: r.y }; });
    await x.click(view.x + link.x, view.y + link.y);
    await sleep(2500);
    const after = await tabCount();
    assert(after === before, `tabs: ${before} before, ${after} after`);
    const dl = await t.main(() => global.__bifrost.downloads.list().map((d) => d.filename));
    assert(dl.some((f) => /report/.test(f)), 'the download isn’t listed: ' + dl.join(', '));
  });

  // The loading bar under the toolbar was animated all the time, hidden: the window drew every frame, using the
  // processor and the graphics card the whole time Bifrost was open, doing nothing.
  await R.step('the window draws nothing while it waits; the lights round the address bar (or the bar over the page) move only while a page loads', async () => {
    const running = () => t.ui(() => document.getAnimations().filter((a) => a.playState === 'running').map((a) => (a.animationName || a.constructor.name) + ' on ' + ((a.effect && a.effect.target && a.effect.target.className) || '?') + ((a.effect && a.effect.pseudoElement) || '')));
    await sleep(800);
    const idle = await running();
    assert(!idle.length, 'running while idle: ' + idle.join(', '));
    await t.ui((u) => { const S = window.__wbTest.state; const ws = S.workspaces.find((w) => w.id === S.activeWorkspaceId); S.tabs.find((y) => y.id === ws.activeTabId).wv.loadURL(u); }, site.url + '/slow.html');
    await sleep(1200);
    const loading = await running();
    assert(loading.filter((a) => /on run\b/.test(a)).length === 8 && !loading.some((a) => /progress/.test(a)), 'no lights round the address bar while the page loads: ' + loading.join(', '));
    // (Look & feel → While a page loads, changed meanwhile: the bar, then the light again)
    await set('appearance.loadingStyle', 'both');
    await sleep(700);
    const bar = await running();
    assert(bar.some((a) => /progress/.test(a)) && !bar.some((a) => /on run\b/.test(a)), 'the bar: ' + bar.join(', '));
    await set('appearance.loadingStyle', 'light');
    await sleep(500);
    assert((await running()).some((a) => /on run\b/.test(a)), 'the light didn’t come back');
    await t.until(() => { const S = window.__wbTest.state; const ws = S.workspaces.find((w) => w.id === S.activeWorkspaceId); const tb = S.tabs.find((y) => y.id === ws.activeTabId); return tb && !tb.loading; }, null, 9000, 'the slow page to finish');
    // (its edge lights up once as the page is in, and goes out: 620 ms, more on a slow machine)
    let after = [];
    for (let i = 0; i < 12; i++) { await sleep(250); after = await running(); if (!after.length) break; }
    assert(!after.length, 'still running after the page loaded: ' + after.join(', '));
    await t.ui(() => window.__wbTest.command('back'));
    await sleep(600);
  });

  // Look & feel → Glow. Moving: lights circle the launcher's edge, but only while it's open, and they rest when
  // it's left alone and while the window is in the background; Still holds them in place, as animations being
  // off does; Off takes the launcher's ring and the address bar's glow away and gives the magnifier back.
  await R.step('glow: the launcher’s lights move only while it’s open and in use; Still and animations off hold them; Off takes the glow away', async () => {
    const running = () => t.ui(() => document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName || a.constructor.name));
    const look = () => t.ui(() => {
      const layer = document.querySelector('.launcher-layer:not(.closing)');
      const shown = (el) => !!el && getComputedStyle(el).display !== 'none';
      const ring = layer && layer.querySelector('.l-ring');
      const addr = document.querySelector('#toolbar .address');
      return {
        ring: shown(ring), mask: ring ? getComputedStyle(ring.querySelector(':scope > .ring-band')).maskImage : '',
        mark: shown(layer && layer.querySelector('.l-orbit')), lens: shown(layer && layer.querySelector('.l-lens > svg.i:not(.l-orbit)')),
        border: layer ? getComputedStyle(layer.querySelector('.launcher')).borderTopWidth : '',
        addr: addr ? getComputedStyle(addr, '::after').content : '',
      };
    });
    const openL = async () => {
      await t.main(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().startsWith('bifrost://ui')).focus());
      await t.ui(() => window.__wbTest.command('launcher'));
      await t.until(() => { const q = document.querySelector('.launcher-layer:not(.closing) .l-q'); return !!q && q === document.activeElement; }, null, 4000, 'the launcher');
      await sleep(600);
    };
    const closeL = async () => { await esc(); await sleep(700); };
    try {
      await openL();
      let s = await look(), a = await running();
      assert(s.ring && s.mark && !s.lens && /gradient/.test(s.mask) && s.border === '0px' && s.addr === '""', 'moving: ' + JSON.stringify(s));
      assert(a.filter((n) => n === 'orbit').length === 2 && a.includes('spin'), 'moving, what runs: ' + a.join(', '));
      // (left alone it rests, and a key sets it going; in a window in the background it rests too)
      await t.ui(() => document.querySelector('.launcher-layer:not(.closing)').classList.add('resting'));
      await sleep(150);
      a = await running();
      assert(!a.includes('orbit') && !a.includes('spin'), 'resting, what runs: ' + a.join(', '));
      await x.key('a');
      await sleep(200);
      assert((await running()).includes('orbit'), 'a key didn’t set it going again');
      await t.ui(() => document.documentElement.classList.add('blurred'));
      await sleep(150);
      a = await running();
      await t.ui(() => document.documentElement.classList.remove('blurred'));
      assert(!a.includes('orbit'), 'in the background, what runs: ' + a.join(', '));
      await closeL();
      a = await running();
      assert(!a.length, 'closed, still running: ' + a.join(', '));
      // Still, and Moving with animations off
      await set('appearance.glow', 'still');
      await sleep(300);
      await openL();
      s = await look(); a = await running();
      assert(s.ring && s.mark && !a.includes('orbit') && !a.includes('spin'), 'still: ' + JSON.stringify(s) + ' ' + a.join(', '));
      await closeL();
      await set('appearance.glow', 'moving');
      await set('animations.enabled', false);
      await sleep(300);
      await openL();
      s = await look(); a = await running();
      assert(s.ring && !a.includes('orbit'), 'animations off: ' + JSON.stringify(s) + ' ' + a.join(', '));
      await closeL();
      await set('animations.enabled', true);
      // Off
      await set('appearance.glow', 'off');
      await sleep(300);
      await openL();
      s = await look();
      assert(!s.ring && !s.mark && s.lens && s.border === '1px' && s.addr !== '""', 'off: ' + JSON.stringify(s));
      await closeL();
      // "Turn glow on or off": off, then back to how it was (Still here)
      await set('appearance.glow', 'still');
      await sleep(300);
      await t.ui(() => window.__wbTest.command('toggleGlow'));
      await sleep(400);
      const g1 = await t.main(() => global.__bifrost.settings.get('appearance.glow'));
      await t.ui(() => window.__wbTest.command('toggleGlow'));
      await sleep(400);
      const g2 = await t.main(() => global.__bifrost.settings.get('appearance.glow'));
      assert(g1 === 'off' && g2 === 'still', 'Turn glow on or off: ' + g1 + ', then ' + g2);
    } finally {
      await set('animations.enabled', true);
      await set('appearance.glow', 'moving');
      await sleep(300);
    }
  });

  await R.step('the task manager names every process and shows tab icons', async () => {
    await t.ui(() => window.__wbTest.command('taskManager'));
    await sleep(2500);
    const rows = await t.guest('bifrost://tasks', `[...document.querySelectorAll('tbody tr')].map((tr) => ({ name: tr.querySelector('.t-name').textContent.trim(), favs: tr.querySelectorAll('img.t-fav').length }))`);
    assert(rows.length >= 4, 'only ' + rows.length + ' rows');
    const unnamed = rows.filter((r) => !r.name);
    assert(!unnamed.length, unnamed.length + ' rows without a name');
    assert(rows.some((r) => r.favs > 0), 'no tab icons');
    await t.shot('core-tasks');
  });

  // (The tab in front, and what the toolbar says about it.)
  const front = () => t.ui(() => {
    const S = window.__wbTest.state; const ws = S.workspaces.find((w) => w.id === S.activeWorkspaceId); const tb = S.tabs.find((y) => y.id === ws.activeTabId);
    const pill = document.querySelector('.title-pill'); const back = document.querySelector('[data-tb="back"]'); const disp = document.querySelector('.addr-display');
    return { url: tb && tb.url, pill: pill ? pill.textContent : null, back: back ? back.disabled : null, display: disp ? disp.textContent : null };
  });
  const loadHere = (url) => t.ui((u) => { const S = window.__wbTest.state; const ws = S.workspaces.find((w) => w.id === S.activeWorkspaceId); S.tabs.find((y) => y.id === ws.activeTabId).wv.loadURL(u); }, url);

  await R.step('closing the tab in front: the title pill (“New tab”), the address and Back follow the tab that takes its place', async () => {
    await set('appearance.compactToolbar', true);
    await t.ui(() => window.__wbTest.command('newTabPage'));
    await sleep(500);
    await open(site.url + '/a.html', false);
    await sleep(1000);
    await loadHere(site.url + '/b.html');
    await sleep(1000);
    let f = await front();
    assert(/127\.0\.0\.1/.test(f.pill) && f.back === false, 'on the site: ' + JSON.stringify(f));
    await t.ui(() => window.__wbTest.command('closeTab'));
    await sleep(600);
    f = await front();
    assert(/newtab/.test(f.url), 'the new tab page should be in front: ' + f.url);
    assert(f.pill === 'New tab', 'the pill says “' + f.pill + '”');
    assert(f.back === true, 'Back is still enabled');
    // …and back on a site after closing the new tab page in front of it.
    await open(site.url + '/b.html', false);
    await sleep(900);
    await t.ui(() => window.__wbTest.command('newTabPage'));
    await sleep(500);
    await t.ui(() => window.__wbTest.command('closeTab'));
    await sleep(600);
    f = await front();
    assert(/b\.html/.test(f.url) && /127\.0\.0\.1/.test(f.pill), 'after closing the new tab page: ' + JSON.stringify(f));
    await set('appearance.compactToolbar', false);
    await sleep(300);
    f = await front();
    assert(f.display && /127\.0\.0\.1/.test(f.display), 'the address bar shows ' + f.display);
  });

  await R.step('horizontal tabs shrink to fit the window, and scroll only once they’re as narrow as they get, with the one in front in view', async () => {
    await set('appearance.tabLayout', 'horizontal');
    await sleep(600);
    const strip = () => t.ui(() => {
      const sc = document.getElementById('htabs-scroll'); const r = sc.getBoundingClientRect();
      const els = [...document.querySelectorAll('#htabs .tab[data-id]:not(.pinned):not(.leaving):not(.entering)')];
      const act = document.querySelector('#htabs .tab.active'); const a = act && act.getBoundingClientRect();
      const css = getComputedStyle(document.documentElement);
      return { n: els.length, ws: els.map((e) => Math.round(e.getBoundingClientRect().width)), scrolls: sc.scrollWidth > sc.clientWidth + 1, inView: !!a && a.left >= r.left - 1 && a.right <= r.right + 1, entering: !!document.querySelector('#htabs .tab.entering'), onScreen: r.left >= -1 && r.right <= window.innerWidth + 1, min: parseFloat(css.getPropertyValue('--tab-min')), max: parseFloat(css.getPropertyValue('--tab-max')) };
    });
    const seen = [];
    for (let i = 0; i < 16; i++) {
      await open(site.url + '/a.html?h' + i, false);
      // (once it has grown into place, and the strip has scrolled to it)
      let s;
      for (let k = 0; k < 15; k++) { await sleep(150); s = await strip(); if (s.inView && !s.entering) break; }
      seen.push(s.n + ':' + Math.min(...s.ws) + (s.scrolls ? 's' : ''));
      assert(s.onScreen, 'the strip runs off the window: ' + JSON.stringify(s));
      assert(s.ws.every((v) => v >= s.min - 1 && v <= s.max + 1), 'tab widths ' + s.ws.join(','));
      assert(!s.scrolls || Math.min(...s.ws) <= s.min + 1, 'it scrolls while tabs are still ' + Math.min(...s.ws) + ' px wide');
      assert(s.inView, 'the tab in front is out of view (' + s.n + ' tabs)');
    }
    assert(seen.some((v) => !v.endsWith('s') && Number(v.split(':')[1]) < 200), 'they never shrank: ' + seen.join(' '));
    assert(seen[seen.length - 1].endsWith('s'), 'with this many tabs the strip should scroll: ' + seen.join(' '));
    await t.shot('core-htabs');
    for (let i = 0; i < 20 && /\?h\d+$/.test((await front()).url || ''); i++) { await t.ui(() => window.__wbTest.command('closeTab')); await sleep(120); }
    await set('appearance.tabLayout', 'vertical');
    await sleep(500);
  });

  await R.step('a small window with its sidebar open: the window’s buttons, the menu and the address bar stay in the window; the other toolbar buttons step aside, and are back when there’s room', async () => {
    const until = async (fn, ms, label) => { const end = Date.now() + 3 * ms; let v; while (Date.now() < end) { v = await fn(); if (v) return v; await sleep(120); } throw new Error('timed out waiting for ' + label); };
    const size = (width, height) => t.main(({ BrowserWindow }, [width, height]) => { const w = BrowserWindow.getAllWindows()[0]; if (w.isMaximized()) w.unmaximize(); w.setContentBounds({ x: 0, y: 0, width, height }); }, [width, height]);
    const bar = () => t.ui(() => {
      const tb = document.getElementById('toolbar'); const W = window.innerWidth;
      const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return r.width ? { l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width) } : null; };
      const shown = [...tb.querySelectorAll('.tb-group [data-tb]')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.dataset.tb);
      const right = tb.getBoundingClientRect().right;
      const parts = { caption: box(document.getElementById('caption')), menu: box(tb.querySelector('[data-tb="menu"]')), address: box(tb.querySelector('.tb-address')), star: box(tb.querySelector('.addr-btn.star')) };
      return { W, right: Math.round(right), over: tb.scrollWidth - tb.clientWidth, shown, aside: tb.querySelectorAll('.tb-fit').length, ...parts };
    });
    const wide = await bar();
    assert(wide.aside === 0 && wide.shown.includes('back') && wide.shown.includes('reload') && wide.shown.includes('menu'), 'at full size: ' + JSON.stringify(wide));
    for (const [w, h] of [[760, 560], [620, 480], [540, 400]]) {
      await size(w, h);
      let b;
      // (fitted a frame after the window's new size is known)
      try { b = await until(async () => { const x = await bar(); return x.W === w && x.over <= 1 && (x.aside > 0 || (MAC && w > 700)) ? x : null; }, 5000, 'the toolbar to fit'); } catch { throw new Error('the toolbar doesn’t fit a window ' + w + ' wide: ' + JSON.stringify(await bar())); }
      await sleep(250);
      b = await bar();
      // (the window's own buttons: drawn here on Linux; on Windows their place, which the system draws them over)
      if (!MAC) assert(b.caption && b.caption.r <= w + 1 && b.caption.l >= b.menu.r - 1, w + ' wide: the window’s buttons ' + JSON.stringify(b));
      assert(b.menu && b.menu.r <= (MAC ? w : b.caption.l) + 1 && b.shown.includes('menu'), w + ' wide: the menu ' + JSON.stringify(b));
      assert(b.address && b.address.w >= (w >= 620 ? 110 : 64) && b.address.r <= b.menu.l + 1, w + ' wide: the address bar ' + JSON.stringify(b));
      assert((b.aside > 0 && b.shown.length < wide.shown.length) || (MAC && w > 700), w + ' wide: nothing stepped aside ' + JSON.stringify(b));
      // (and a button at the address bar's end isn't drawn over the ones after it)
      assert(!b.star || b.star.r <= b.address.r + 1, w + ' wide: the star runs out of the address bar ' + JSON.stringify(b));
      if (w === 620) await t.shot('core-toolbar-narrow');
    }
    await size(1440, 900);
    const back = await until(async () => { const x = await bar(); return x.W === 1440 && x.aside === 0 ? x : null; }, 5000, 'the buttons back');
    assert(back.shown.join() === wide.shown.join(), 'back at full size: ' + back.shown.join() + ' (were ' + wide.shown.join() + ')');
  });
} finally {
  x.close();
  const errs = (await t.pageLogs()).filter((l) => /pageerror|Uncaught/i.test(l));
  if (errs.length) console.log('page errors:\n  ' + errs.slice(0, 10).join('\n  '));
  await t.close();
}

// The auto-hiding top bar and sidebar in a window that isn't at the screen's edges, as on a tiling desktop (a
// gap and a panel past its edges, where the pointer goes on past them): reaching a bar's edge brings it out, going
// on out of the window by that edge keeps it out, and back over the page it goes, slowly or with a quick flick.
// Followed by polling the pointer (X11, as here) and by the window's own events with what the page says (Wayland,
// where nothing says where the pointer is outside the window: BIFROST_EDGES=events has this display do it so).
if (MAC) {
  const ta = await launch({ profile: 'core-edges', args: [site.url + '/colors.html'], settings: { settingsVersion: 7, onboarding: { done: true }, appearance: { topbarAutoHide: true, tabLayout: 'vertical' } } });
  const xa = xinput();
  await R.step('auto-hiding top bar under a Mac’s menu bar: thrown past it, the pointer brings it out; back over the page it goes', async () => {
    await sleep(1500);
    const top = () => ta.ui(() => window.__wbTest.flyouts().top);
    await xa.move(800, 500); await sleep(900);
    assert(!(await top()), 'out at the start');
    for (const y of [380, 240, 100, -20]) { await xa.move(800, y); await sleep(8); }
    await sleep(900);
    assert(await top(), 'not out, with the pointer in the menu bar');
    await xa.move(800, 300); await xa.move(800, 500); await sleep(1200);
    assert(!(await top()), 'still out over the page');
  });
  xa.close();
  await ta.close();
}
for (const mode of MAC ? [] : ['poll', 'events']) {
  const ta = await launch({ profile: 'core-edges-' + mode, args: [site.url + '/colors.html'], env: mode === 'events' ? { BIFROST_EDGES: 'events' } : {}, settings: { settingsVersion: 7, onboarding: { done: true }, appearance: { topbarAutoHide: true, sidebarAutoHide: true, tabLayout: 'vertical' } } });
  const xa = xinput();
  const W = { x: 160, y: 140, w: 1100, h: 680 };
  try {
    await R.step(`auto-hiding bars (${mode}): out at their edge, kept out past it, gone back over the page`, async () => {
      await ta.main(({ BrowserWindow }, W) => { const w = BrowserWindow.getAllWindows().find((b) => b.webContents.getURL().startsWith('bifrost://ui')); w.setContentBounds({ x: W.x, y: W.y, width: W.w, height: W.h }); w.focus(); }, W);
      await ta.until(() => window.__wbTest.state.tabs.some((b) => /colors/.test(b.url) && !b.loading), null, 15000, 'the page');
      await sleep(800);
      const st = () => ta.ui(() => window.__wbTest.flyouts());
      const glide = async (x0, y0, x1, y1, steps, ms) => { for (let i = 1; i <= steps; i++) { await xa.move(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps); await sleep(ms); } };
      const expect = async (what, want, msg) => { const s = await st(); assert(!!s[what] === want, msg + ': ' + JSON.stringify(s)); };
      const cx = W.x + W.w / 2, cy = W.y + W.h / 2;
      await xa.move(cx, cy); await sleep(600);
      await expect('top', false, 'the top bar at the start');
      await expect('side', false, 'the sidebar at the start');
      await expect('events', mode === 'events', 'following its own events');
      // The top bar: up to the window's top edge slowly, on past it, back over the page.
      await glide(cx, cy, cx, W.y + 2, 24, 15); await sleep(450);
      await expect('top', true, 'at the top edge');
      await glide(cx, W.y + 2, cx, W.y - 50, 4, 15); await sleep(900);
      await expect('top', true, 'gone on past the top edge');
      await glide(cx, W.y - 50, cx, cy, 10, 15); await sleep(900);
      await expect('top', false, 'back over the page');
      // …and with a quick flick out past the top, and back.
      await glide(cx, cy, cx, W.y - 60, 4, 8); await sleep(900);
      await expect('top', true, 'flicked out past the top');
      await glide(cx, W.y - 60, cx, cy, 6, 15); await sleep(900);
      await expect('top', false, 'back after the flick');
      // The sidebar, the same at the window's left edge.
      await glide(cx, cy, W.x + 2, cy, 24, 15); await sleep(450);
      await expect('side', true, 'at the left edge');
      await glide(W.x + 2, cy, W.x - 60, cy, 4, 15); await sleep(900);
      await expect('side', true, 'gone on past the left edge');
      await glide(W.x - 60, cy, cx, cy, 10, 15); await sleep(900);
      await expect('side', false, 'back over the page');
      await glide(cx, cy, W.x - 60, cy, 4, 8); await sleep(900);
      await expect('side', true, 'flicked out past the left');
      await glide(W.x - 60, cy, cx, cy, 6, 15); await sleep(900);
      await expect('side', false, 'back after the flick');
      // (the window's own strips are there to see the pointer arrive only when it follows its own events)
      const hot = await ta.ui(() => getComputedStyle(document.getElementById('top-hot')).display);
      assert((hot !== 'none') === (mode === 'events'), 'the top strip shows: ' + hot);
      if (mode === 'events') {
        // What a page says on Wayland, where the pointer's last place before it left is all there is (here X11
        // says where it went): left near the top going up fast, the top bar; far from any edge, slowly (into
        // something the page holds), nothing; near the left going left, the sidebar; back on the page, they go.
        const say = (info) => ta.ui((info) => { const S = window.__wbTest.state; const ws = S.workspaces.find((w) => w.id === S.activeWorkspaceId); const wv = S.tabs.find((b) => b.id === ws.activeTabId).wv; const e = new Event('ipc-message'); e.channel = 'wb-pointer-edge'; e.args = [info]; wv.dispatchEvent(e); }, info);
        await say({ left: true, fx: 0.5, fy: 0.12, dx: 0, dy: -60 }); await sleep(700);
        await expect('top', true, 'left near the top, going up');
        await say({ left: false }); await sleep(800);
        await expect('top', false, 'back on the page');
        await say({ left: true, fx: 0.5, fy: 0.5, dx: 0, dy: -5 }); await sleep(700);
        await expect('top', false, 'left in the middle');
        await expect('side', false, 'left in the middle (the sidebar)');
        await say({ left: false }); await sleep(300);
        await say({ left: true, fx: 0.03, fy: 0.5, dx: -40, dy: 0 }); await sleep(700);
        await expect('side', true, 'left near the left, going left');
        await say({ left: false }); await sleep(800);
        await expect('side', false, 'back on the page (the sidebar)');
      }
    });
  } finally {
    xa.close();
    await ta.close();
  }
}

// Bifrost had a VPN up to 0.49: started on a profile it was on in, what it kept is deleted (its WARP sign-up,
// your WireGuard files), and its button, settings and shortcut are gone; pages go straight.
{
  const dir = path.join(PROFILES, 'core-vpn');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'vpn.json'), JSON.stringify({ v: 1, enc: false, data: { warp: { id: 'x', token: 'y' }, files: [{ id: 'f1', name: 'JP-FREE#3', conf: '[Interface]' }] } }));
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({
    settingsVersion: 7, onboarding: { done: true },
    appearance: { toolbar: ['back', 'forward', 'reload', 'address', 'vpn', 'adblock', 'extensions', 'downloads', 'menu'] },
    vpn: { on: true, source: 'warp', file: '', warpTerms: true, bypass: [], scope: 'all' },
    keyboard: { shortcuts: { toggleVpn: ['Ctrl+Alt+V'] } },
  }));
  const t2 = await launch({ profile: dir, fresh: false, args: [site.url + '/colors.html'] });
  try {
    await R.step('a profile 0.49’s VPN was on in: what it kept deleted, its button, settings and shortcut gone, pages straight', async () => {
      assert(!fs.existsSync(path.join(dir, 'vpn.json')), 'vpn.json is still there');
      const tb = await t2.until(() => { const b = [...document.querySelectorAll('#toolbar [data-tb], .toolbar [data-tb]')].map((e) => e.dataset.tb); return b.length ? b : null; }, null, 15000, 'the toolbar');
      assert(!tb.includes('vpn') && tb.includes('adblock') && tb.includes('menu'), 'the toolbar: ' + tb.join());
      const s = await t2.main(() => { const s = global.__bifrost.settings.get(); return { vpn: 'vpn' in s, tb: s.appearance.toolbar, sc: s.keyboard.shortcuts }; });
      assert(!s.vpn && !s.tb.includes('vpn') && !('toggleVpn' in s.sc), JSON.stringify(s));
      const cmds = await t2.ui(() => window.WBDefaults.COMMANDS.map((c) => c.id));
      assert(cmds.includes('toggleVim') && !cmds.some((c) => /vpn/i.test(c)), 'commands: ' + cmds.filter((c) => /vpn/i.test(c)).join());
      // (the page came, and not through a proxy of the VPN's)
      await t2.until(() => window.__wbTest.state.tabs.some((x) => /colors\.html/.test(x.url) && !x.loading), null, 15000, 'the page');
      const proxy = await t2.main(() => global.__bifrost.mainSession.resolveProxy('http://example.test/'));
      assert(!/SOCKS/i.test(proxy), 'the proxy: ' + proxy);
    });
  } finally {
    await t2.close();
    site.stop();
  }
}
process.exit(R.summary() ? 1 : 0);
