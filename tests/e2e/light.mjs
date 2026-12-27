// The light (Look & feel → Glow) and what moves with it: the tab in front, pages side by side, fading while you
// type, what you point at, menus and dialogs, tabs that open and play, going to another space, a page that's in, Settings'
// navigation, cards and changed settings, the start page. That it goes where you go, that nothing runs once it's there, and
// that it's all gone with Glow, or animations, off.
import { launch, startSite, reporter, assert, sleep, xinput } from './lib.mjs';

const R = reporter('light');
const html = (body) => (req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end('<!doctype html>' + body); };
const site = await startSite(undefined, { routes: {
  '/write.html': html('<title>Essay draft</title><body style="margin:40px;font:17px sans-serif;background:#fff"><h1>Essay draft</h1><textarea style="width:90%;height:320px;font:inherit"></textarea><p><input type="checkbox" id="box"> <input id="line" placeholder="Search"></p></body>'),
  '/slow.html': (req, res) => site.slow(req, res),
  // (as Google Docs does it: what you see is one thing, and your keys go to a blank frame off its edge)
  '/doc.html': html(`<title>Document</title><body style="margin:0;background:#fff;font:17px sans-serif"><div id="page" style="height:100vh;padding:40px;box-sizing:border-box">A document</div>
    <iframe id="keys" style="position:absolute;left:20px;top:-60px;width:90px;height:20px"></iframe>
    <script>const f = document.getElementById('keys'); f.contentDocument.body.contentEditable = 'true';
    document.getElementById('page').addEventListener('mousedown', (e) => { e.preventDefault(); f.contentWindow.focus(); f.contentDocument.body.focus(); });</script></body>`),
  '/framed.html': html('<title>Framed</title><body style="margin:0;background:#fff;font:17px sans-serif"><h1 style="margin:20px">With a frame</h1><iframe src="/a.html" style="width:94%;height:70vh;margin:0 3%"></iframe></body>'),
} });
site.slow = (req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.write('<!doctype html><title>Slow page</title><p>Coming</p>'); setTimeout(() => res.end('<p>Here</p>'), 1400); };
const t = await launch({ profile: 'light', args: [site.url + '/a.html'] });
const x = xinput();
const set = (p, v) => t.main((_, [p, v]) => global.__bifrost.settings.set(p, v), [p, v]);
const get = (p) => t.main((_, p) => global.__bifrost.settings.get(p), p);
const cmd = (id, args) => t.ui(([id, args]) => window.__wbTest.command(id, args), [id, args]);
const open = async (url) => { await t.main((_, url) => global.__bifrost.registry.lastFocused().send('open-url', { url, background: false }), url); await sleep(900); };
const active = () => t.ui(() => { const S = window.__wbTest.state; const tb = S.tabs.find((x) => x.id === S.workspaces.find((w) => w.id === S.activeWorkspaceId).activeTabId); return { title: tb.title, url: tb.url }; });
const clickTab = async (part) => { const p = await t.ui((part) => { const S = window.__wbTest.state; const tb = S.tabs.find((x) => x.url.includes(part)); const r = document.querySelector(`.tab[data-id="${tb.id}"]`).getBoundingClientRect(); return { x: r.x + 60, y: r.y + r.height / 2 }; }, part); await x.click(p.x, p.y); await sleep(600); };
const box = (sel) => t.ui((sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; }, sel);
// (what runs in the window, by name or by what it's on)
const running = () => t.ui(() => document.getAnimations().filter((a) => a.playState === 'running').map((a) => (a.animationName || a.transitionProperty || a.constructor.name) + ' on ' + ((a.effect && a.effect.target && (a.effect.target.className || a.effect.target.id)) || '?') + ((a.effect && a.effect.pseudoElement) || '')));
const type = async (s) => { for (const k of s) await x.key(k === ' ' ? 'space' : k); };
const away = () => x.move(1300, 1000);

try {
  await R.step('the tab in front has the light, and it goes along to the next one; nothing runs after', async () => {
    await open(site.url + '/b.html'); await open(site.url + '/colors.html'); await away(); await sleep(500);
    const look = () => t.ui(() => [...document.querySelectorAll('#tablist .tab')].map((el) => ({ on: el.classList.contains('active'), lit: getComputedStyle(el).boxShadow !== 'none' })));
    let s = await look();
    assert(s.filter((x) => x.lit).length === 1 && s.find((x) => x.lit).on, 'lit: ' + JSON.stringify(s));
    const went = await t.ui(() => {
      const S = window.__wbTest.state, first = S.tabs.find((x) => /\/a\.html/.test(x.url));
      const el = document.querySelector(`.tab[data-id="${first.id}"]`);
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 1 }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, pointerId: 1 }));
      return document.getAnimations().filter((a) => a.effect.pseudoElement === '::before' && a.effect.target === el).map((a) => a.effect.getKeyframes()[0].transform);
    });
    assert(went.length === 1 && /translate\(0(\.0)?px, [1-9][0-9.]*px\)/.test(went[0]), 'its bar didn’t come from the tab below: ' + JSON.stringify(went));
    await sleep(900);
    s = await look();
    assert(s.filter((x) => x.lit).length === 1 && s.find((x) => x.lit).on, 'lit, after: ' + JSON.stringify(s));
    assert(!(await running()).length, 'still running: ' + (await running()).join(', '));
  });

  await R.step('split view: a click in the page beside it (in a frame in it, too) makes that the one you work in: its tab, its address, and the light at its edge', async () => {
    await open(site.url + '/framed.html'); await open(site.url + '/article.html');
    await cmd('splitWithNext'); await sleep(900);
    const panes = () => t.ui(() => [...document.querySelectorAll('.pane.in-split:not([hidden])')].map((el) => { const r = el.getBoundingClientRect(); return { on: el.classList.contains('focused'), edge: getComputedStyle(el, '::after').content !== 'none' && getComputedStyle(el, '::after').opacity !== '0', x: r.x + r.width / 2, y: r.y + r.height / 2 }; }));
    try {
      let p = await panes();
      assert(p.length === 2 && p.filter((q) => q.on).length === 1, 'two pages side by side: ' + JSON.stringify(p));
      const first = (await active()).title, other = p.find((q) => !q.on), mine = p.find((q) => q.on);
      await x.click(other.x, other.y); await sleep(450);
      const second = await active();
      assert(second.title !== first, 'a click in the other page left “' + first + '” the one in front');
      p = await panes();
      assert(p.find((q) => Math.abs(q.x - other.x) < 2).on, 'the lit one: ' + JSON.stringify(p));
      assert((await t.ui(() => document.querySelector('.addr-display').textContent)).includes(new URL(second.url).pathname), 'the address bar has the other page’s address');
      await x.click(mine.x, mine.y); await sleep(450);
      assert((await active()).title === first, 'a click back: ' + (await active()).title);
      assert(!(await running()).length, 'still running: ' + (await running()).join(', '));
      await t.shot('light-split');
    } finally { await cmd('unsplit'); await sleep(500); }
  });

  await R.step('fade while you type: the bars fade back from the third letter and are back when the mouse moves, when you stop, and when you go elsewhere; in a page that takes its keys in a blank frame (Google Docs) too; not in a search box, nor turned off', async () => {
    const faded = () => t.ui(() => ({ on: document.documentElement.classList.contains('typing'), side: Number(getComputedStyle(document.getElementById('sidebar')).opacity), bar: Number(getComputedStyle(document.getElementById('toolbar')).opacity) }));
    const stage = await box('#stage');
    await open(site.url + '/write.html');
    await x.click(stage.cx, stage.y + 260); await sleep(300);
    await type('ab'); await sleep(250);
    assert(!(await faded()).on, 'two letters already fade them');
    await type('c'); await sleep(900);
    let f = await faded();
    assert(f.on && f.side < 0.4 && f.bar < 0.4, 'typing: ' + JSON.stringify(f));
    await t.shot('light-typing');
    await x.move(stage.cx + 40, stage.y + 300); await sleep(60); await x.move(stage.cx + 90, stage.y + 320); await sleep(400);
    f = await faded();
    assert(!f.on && f.side > 0.95 && f.bar > 0.95, 'the mouse moved: ' + JSON.stringify(f));
    await type('defg'); await sleep(300);
    assert((await faded()).on, 'typing again');
    await sleep(4600);
    assert(!(await faded()).on, 'still faded, seconds after the last letter');
    await type('hijk'); await sleep(300);
    assert((await faded()).on, 'typing a third time');
    await cmd('launcher'); await sleep(300);
    assert(!(await faded()).on, 'still faded behind the launcher');
    await x.key('Escape'); await sleep(500);
    // (a line you fill in isn't writing, nor are letters on a checkbox)
    for (const id of ['line', 'box']) {
      await t.guest('/write.html', `document.getElementById("${id}").focus()`); await type('abcdef'); await sleep(300);
      assert(!(await faded()).on, 'letters in the ' + id + ' fade them');
    }
    assert(await t.guest('/write.html', 'document.getElementById("line").value') === 'abcdef', 'the letters went somewhere else');
    // Google Docs' way of taking keys
    await open(site.url + '/doc.html');
    await x.click(stage.cx, stage.y + 200); await sleep(300);
    await type('hello'); await sleep(900);
    f = await faded();
    assert(f.on && f.side < 0.4, 'typing in a document: ' + JSON.stringify({ f, got: await t.guest('/doc.html', 'document.getElementById("keys").contentDocument.body.textContent') }));
    await x.move(stage.cx + 60, stage.y + 240); await sleep(60); await x.move(stage.cx + 120, stage.y + 260); await sleep(400);
    assert(!(await faded()).on, 'the mouse moved over the document, and they’re still faded');
    await type('again'); await sleep(200);
    assert((await faded()).on, 'typing in it again');
    await clickTab('/a.html');
    assert(!(await faded()).on, 'still faded in another tab');
    // Look & feel → Fade while you type, off; and with animations off
    for (const p of ['appearance.typingFade', 'animations.enabled']) {
      await set(p, false); await sleep(200);
      await clickTab('/write.html'); await x.click(stage.cx, stage.y + 260); await sleep(200); await type('hello'); await sleep(400);
      f = await faded();
      await set(p, true);
      assert(!f.on && f.side > 0.95, p + ' off: ' + JSON.stringify(f));
    }
    await away(); await sleep(400);
  });

  await R.step('what opens is there for a click from its first frame, while it still unrolls (a menu’s last item, a dialog’s buttons, a popover’s); nothing of that is left over, closed halfway or not', async () => {
    // (what's under the middle of each button or item, as soon as there's been a frame)
    const hits = (open, sel) => t.ui(async ([open, sel]) => {
      const M = await import('/_/common/menus.js'), D = await import('/_/common/dialogs.js'), { h } = await import('/_/common/util.js');
      let p = null;
      if (open === 'menu') document.querySelector('[data-tb="menu"]').click();
      if (open === 'dialog') p = D.dialog({ title: 'A question', body: 'With an answer.', buttons: [{ label: 'No', value: false }, { label: 'Yes', value: true, primary: true }] });
      if (open === 'popover') p = M.popover(h('div', null, h('p', { style: { height: '300px' } }, 'Something to read'), h('button.btn', { type: 'button' }, 'Done')), { anchor: document.querySelector('[data-tb="menu"]'), side: 'bottom', align: 'end' }, { focus: false });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const opening = document.querySelectorAll('.unroll-panel').length, els = [...document.querySelectorAll(sel)].filter((e) => { const r = e.getBoundingClientRect(); return r.height > 4 && r.bottom < innerHeight - 10; });
      const missed = els.filter((e) => { const r = e.getBoundingClientRect(), at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !(at && (e === at || e.contains(at))); }).map((e) => e.textContent);
      if (p) p.close();
      return { opening, n: els.length, missed };
    }, [open, sel]);
    for (const [open, sel, least] of [['menu', '.menu .menu-item', 10], ['dialog', '.dialog .btn', 2], ['popover', '.popover .btn', 1]]) {
      const got = await hits(open, sel);
      assert(got.opening === 1 && got.n >= least && !got.missed.length, open + ': ' + JSON.stringify(got));
      await x.key('Escape'); await sleep(350);
      const left = await t.ui(() => document.querySelectorAll('.unroll-panel, .unrolling, .menu, .popover, .dialog').length);
      assert(!left, open + ', left over: ' + left);
    }
    // (left to open: its own panel again)
    await t.ui(() => document.querySelector('[data-tb="menu"]').click()); await sleep(450);
    const own = await t.ui(() => ({ copies: document.querySelectorAll('.unroll-panel, .unrolling').length, bg: getComputedStyle(document.querySelector('.menu')).backgroundImage + getComputedStyle(document.querySelector('.menu')).backgroundColor, shadow: getComputedStyle(document.querySelector('.menu')).boxShadow }));
    assert(!own.copies && own.shadow !== 'none' && !/^nonergba\(0, 0, 0, 0\)$/.test(own.bg), 'the menu, open: ' + JSON.stringify(own));
    await x.key('Escape'); await sleep(300);
  });

  await R.step('menus: a flyout opens beside its menu with a gap between their edges, usable at once; the highlight follows the keys and the pointer; nothing’s left running', async () => {
    await t.ui(() => document.querySelector('[data-tb="menu"]').click()); await sleep(500);
    const find = () => t.ui(() => { const el = [...document.querySelectorAll('.menu .menu-item.has-sub')].find((e) => /^Bookmarks/.test(e.textContent)); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    const p = await find();
    await x.move(p.x, p.y); await sleep(600);
    const m = await t.ui(() => [...document.querySelectorAll('.menu')].map((el) => { const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, lit: getComputedStyle(el).borderTopColor, hot: (el.querySelector('.menu-item.hot') || {}).textContent || '' }; }));
    assert(m.length === 2, 'the flyout didn’t open: ' + JSON.stringify(m));
    const gap = m[1].l >= m[0].r ? m[1].l - m[0].r : m[0].l - m[1].r;
    assert(gap >= 3 && gap <= 8, 'the gap between the menu and the flyout: ' + gap + ' ' + JSON.stringify(m));
    assert(/^Bookmarks/.test(m[0].hot), 'the highlight: ' + m[0].hot);
    await t.shot('light-menu');
    // (into the flyout and along it, by the keys)
    await x.key('Right'); await sleep(80); await x.key('Down'); await sleep(200);
    const hot = await t.ui(() => [...document.querySelectorAll('.menu')].map((el) => (el.querySelector('.menu-item.hot') || {}).textContent || ''));
    assert(hot[1] && hot[1] !== hot[0], 'the keys in the flyout: ' + JSON.stringify(hot));
    await x.key('Escape'); await sleep(200); await x.key('Escape'); await sleep(500);
    assert(!(await t.ui(() => document.querySelectorAll('.menu-layer .menu, .menu').length)), 'a menu’s still open');
    assert(!(await running()).length, 'still running: ' + (await running()).join(', '));
  });

  await R.step('dialogs have the lights round them while they’re open; a notification’s line runs out with its time, and waits while you point at it', async () => {
    await t.ui(async () => { const m = await import('/_/common/dialogs.js'); m.dialog({ title: 'A question', body: 'With an answer.', buttons: [{ label: 'Cancel', value: false }, { label: 'Yes', value: true, primary: true }] }).then((v) => { window.__answer = String(v); }); });
    await sleep(700);
    const look = await t.ui(() => { const d = document.querySelector('.dialog').getBoundingClientRect(), r = document.querySelector('.dialog-ring').getBoundingClientRect(); return { off: Math.max(Math.abs(d.x - r.x), Math.abs(d.y - r.y), Math.abs(d.width - r.width), Math.abs(d.height - r.height)), focus: document.activeElement.textContent }; });
    assert(look.off <= 2 && look.focus === 'Yes', 'the ring round the dialog, and where the keyboard is: ' + JSON.stringify(look));
    assert((await running()).filter((a) => /^orbit/.test(a)).length === 2, 'its lights: ' + (await running()).join(', '));
    await t.shot('light-dialog');
    await x.key('Escape'); await sleep(500);
    assert(await t.ui(() => window.__answer !== undefined && !document.querySelector('.dialog-ring')), 'the dialog didn’t close');
    assert(!(await running()).length, 'still running: ' + (await running()).join(', '));
    // Notifications
    await t.ui(async () => { const m = await import('/_/common/dialogs.js'); m.toast({ text: 'Closed “Colors”', timeout: 1500 }); });
    await sleep(500);
    const b = await box('.toast'), line = () => t.ui(() => { const el = document.querySelector('.toast-time'); if (!el) return null; const a = el.getAnimations()[0]; return { left: new DOMMatrix(getComputedStyle(el).transform).a, state: a && a.playState }; });
    const l1 = await line();
    assert(l1 && l1.state === 'running' && l1.left > 0.3 && l1.left < 0.95, 'its time: ' + JSON.stringify(l1));
    await x.move(b.cx - 20, b.cy); await sleep(60); await x.move(b.cx, b.cy); await sleep(1800);
    const l2 = await line();
    assert(l2 && l2.state === 'paused', 'pointed at, past its time: ' + JSON.stringify(l2));
    await away(); await sleep(2600);
    assert(!(await box('.toast')), 'it’s still there');
    assert(!(await running()).length, 'still running: ' + (await running()).join(', '));
  });

  await R.step('what you point at lights up, its name and its icon, and goes out again: tabs, buttons, a menu’s rows, Settings’ navigation and rows, history; names cut off keep their dots and have room for their light; stronger or softer as you set it', async () => {
    const LIT = `(sel, i = 0) => { const e = [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length)[i]; if (!e) return null; const c = getComputedStyle(e); return { text: c.textShadow !== 'none', icon: c.filter !== 'none', shadow: c.textShadow, clip: c.overflowX + ' ' + c.overflowClipMargin + ' ' + c.textOverflow }; }`;
    const win = async (sel, i = 0) => { const l = await t.ui(({ LIT, sel, i }) => (0, eval)(LIT)(sel, i), { LIT, sel, i }); assert(l, 'there’s no ' + sel); return l; };
    const over = async (sel, i = 0) => { const r = await t.ui(([sel, i]) => { const e = [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length)[i]; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, [sel, i]); await x.move(r.x - 6, r.y); await sleep(30); await x.move(r.x, r.y); await sleep(330); };
    await open(site.url + '/b.html?pointed'); await open(site.url + '/colors.html?front'); await away(); await sleep(300);
    for (const [name, at, text, icon] of [['a tab', '#tablist .tab:not(.active)', '#tablist .tab:not(.active) .tab-title', '#tablist .tab:not(.active) .tab-fav'], ['New tab', '.newtab-row', '.newtab-row .tab-title', '.newtab-row svg.i'], ['the menu button', '[data-tb="menu"]', null, '[data-tb="menu"] > svg.i'], ['the star', '.addr-btn.star', null, '.addr-btn.star > svg.i'], ['the space', '.wsb', '.wsb-name > span', '.wsb .ws-ico svg.i']]) {
      assert(!(text && (await win(text)).text) && !(icon && (await win(icon)).icon), name + ' is lit with the pointer elsewhere');
      await over(at);
      const on = [text ? (await win(text)).text : true, icon ? (await win(icon)).icon : true];
      assert(on.every(Boolean), name + ', pointed at (its name, its icon): ' + on.join(', '));
      await away(); await sleep(260);
      assert(!(text && (await win(text)).text) && !(icon && (await win(icon)).icon), name + ' stays lit');
    }
    await t.ui(() => document.querySelector('[data-tb="menu"]').click()); await sleep(700);
    await over('.menu .menu-item', 2);
    const row = { name: await win('.menu .menu-item.hot > .mi-label'), icon: await win('.menu .menu-item.hot > .mi-icon > svg.i'), other: await win('.menu .menu-item:not(.hot) > .mi-label') };
    assert(row.name.text && row.icon.icon && !row.other.text, 'a menu’s row: ' + JSON.stringify(row));
    assert(/^clip (1[0-9]|2[0-9])px ellipsis$/.test(row.name.clip), 'a long name, and the room round it: ' + row.name.clip);
    await t.shot('light-hover-menu');
    // (its strength: how much of the color there is in the glow; a color written without a share is all of it)
    const alpha = (sh) => Math.max(...[...sh.matchAll(/[a-z]+\(([^()]*)\)/g)].map((m) => { const a = /\/ ([0-9.]+)$/.exec(m[1]); return a ? Number(a[1]) : 1; }));
    const strong = {};
    for (const k of ['soft', 'bright', 'neon']) { await set('appearance.glowStrength', k); await sleep(250); strong[k] = alpha((await win('.menu .menu-item.hot > .mi-label')).shadow); }
    await set('appearance.glowStrength', 'bright');
    assert(strong.soft > 0.2 && strong.soft < strong.bright && strong.bright < strong.neon, 'soft, bright, neon: ' + JSON.stringify(strong));
    await x.key('Escape'); await sleep(400);
    // Bifrost's pages
    const page = async (url, list) => {
      const g = (code) => t.guest(url, code);
      for (const [name, at, what] of list) {
        const r = await g(`(() => { const e = document.querySelector(${JSON.stringify(at)}); e.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = e.getBoundingClientRect(); return { x: r.x + Math.min(60, r.width / 2), y: r.y + r.height / 2 }; })()`), s = await box('#stage');
        await away(); await sleep(300);
        assert(!(await g(`(${LIT})(${JSON.stringify(what)})`)).text, name + ' is lit with the pointer elsewhere');
        await x.move(s.x + r.x - 5, s.y + r.y); await sleep(30); await x.move(s.x + r.x, s.y + r.y); await sleep(380);
        assert((await g(`(${LIT})(${JSON.stringify(what)})`)).text, name + ' isn’t lit');
      }
    };
    await cmd('openSettings', { section: 'look' }); await sleep(2000);
    await page('bifrost://settings', [['a group in Settings’ navigation', '.nav-group:nth-of-type(3)', '.nav-group:nth-of-type(3) > span'], ['a section there', '.nav-item[data-sec="tabs"]', '.nav-item[data-sec="tabs"] > span'], ['a setting', '.srow[data-path="appearance.shadows"] > .srow-label', '.srow[data-path="appearance.shadows"] > .srow-label > b']]);
    // The light on a card's edge goes along with the pointer; there's one, and it goes when you leave.
    const g = (code) => t.guest('bifrost://settings', code), edge = () => g(`({ n: document.querySelectorAll('.edge-light:not(.out)').length, at: (document.querySelector('.edge-light:not(.out) > i') || { style: {} }).style.transform || '' })`);
    const c = await g(`(() => { const e = document.querySelector('.srow[data-path="appearance.shadows"]').closest('.card'), r = e.getBoundingClientRect(); return { x: r.x, y: Math.max(r.y, 160), w: r.width }; })()`), st = await box('#stage');
    await x.move(st.x + c.x + 40, st.y + c.y + 60); await sleep(250); const one = await edge();
    await x.move(st.x + c.x + c.w - 60, st.y + c.y + 90); await sleep(250); const two = await edge();
    assert(one.n === 1 && two.n === 1 && one.at && two.at && one.at !== two.at, 'the light on the card’s edge: ' + JSON.stringify([one, two]));
    await t.shot('light-edge');
    await away(); await x.move(5, 500); await sleep(500);
    assert((await edge()).n === 0 && !(await g(`document.querySelectorAll('.edge-light').length`)), 'it’s still there, with the pointer gone');
    await cmd('closeTab'); await sleep(400);
    await open('bifrost://history/'); await sleep(500);
    await page('bifrost://history', [['a visit', '.li a.li-main', '.li .li-title']]);
    await cmd('closeTab'); await sleep(400); await away();
  });

  await R.step('lights that move, each once, and gone after: round a menu as it opens, across a tab that opens in the background, through the sidebar on the way to another space, round the address bar when a page that took a while is in, out of the launcher’s mark with a key; bars on a tab that plays, the speaker back when you point at it', async () => {
    // (what there is of it at each frame for a while: how many at most, and how many at the end)
    const seen = (sel, ms) => t.ui(([sel, ms]) => new Promise((done) => { let most = 0; const t0 = performance.now(); const look = () => { const n = document.querySelectorAll(sel).length; most = Math.max(most, n); if (performance.now() - t0 < ms) requestAnimationFrame(look); else done([most, n]); }; look(); }), [sel, ms]);
    let w = seen('.lap', 1500);
    await t.ui(() => document.querySelector('[data-tb="menu"]').click());
    let n = await w; assert(n[0] === 1 && n[1] === 0, 'round a menu: ' + n);
    await x.key('Escape'); await sleep(300);
    // (closed before it's on its way, or halfway: none left)
    for (const ms of [10, 200]) { await t.ui(() => document.querySelector('[data-tb="menu"]').click()); await sleep(ms); await x.key('Escape'); await sleep(350); assert(!(await t.ui(() => document.querySelectorAll('.lap').length)), 'the menu’s lights outlive it'); }
    w = seen('.tab-sweep', 1800);
    await t.main((_, url) => global.__bifrost.registry.lastFocused().send('open-url', { url, background: true }), site.url + '/b.html?swept');
    n = await w; assert(n[0] === 1 && n[1] === 0, 'across a tab: ' + n);
    w = seen('.load-there', 4200);
    await t.main((_, url) => global.__bifrost.registry.lastFocused().send('open-url', { url, background: false }), site.url + '/slow.html');
    n = await w; assert(n[0] === 1 && n[1] === 0, 'round the address bar, once the page is in: ' + n);
    w = seen('.load-there', 1500);
    await open(site.url + '/a.html?quick'); n = await w; assert(n[0] === 0, 'for a page that was there at once: ' + n);
    // Another space and back
    await t.ui(async () => { const W = await import('/js/state.js'); W.createWorkspace({ name: 'School', color: '#94e2d5', icon: 'book' }); }); await sleep(500);
    w = seen('.ws-wave', 1700); await cmd('nextWorkspace'); n = await w; assert(n[0] === 1 && n[1] === 0, 'to another space: ' + n);
    await cmd('prevWorkspace'); await sleep(1200);
    // A key in the launcher
    await cmd('launcher'); await sleep(700); await x.key('b'); await sleep(40);
    const beat = await t.ui(() => { const e = document.querySelector('.l-wave'); return e ? e.getAnimations().length : -1; });
    assert(beat >= 1, 'the launcher’s mark, with a key: ' + beat);
    await x.key('Escape'); await sleep(150); await x.key('Escape'); await sleep(500);
    // Sound
    const plays = (on) => t.ui((on) => { const S = window.__wbTest.state; const tb = S.tabs.find((y) => y.url.includes('swept')); tb.audible = on; window.__wbTest.render(); return tb.id; }, on);
    const id = await plays(true); await sleep(300);
    const bars = () => t.ui((id) => { const b = document.querySelector(`.tab[data-id="${id}"] .tab-audio`), s = (sel) => { const e = b.querySelector(sel); return e ? getComputedStyle(e).display : 'none'; }; return { bars: s('.tab-bars'), speaker: s('svg.i'), moving: b.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length, title: b.title }; }, id);
    let b = await bars();
    assert(b.bars === 'flex' && b.speaker === 'none' && b.moving >= 3 && b.title === 'Mute tab', 'a tab that plays: ' + JSON.stringify(b));
    const at = await box(`.tab[data-id="${id}"] .tab-audio`); await x.move(at.cx - 3, at.cy); await sleep(30); await x.move(at.cx, at.cy); await sleep(250);
    b = await bars(); assert(b.bars === 'none' && b.speaker !== 'none', '…pointed at: ' + JSON.stringify(b));
    await away(); await plays(false); await sleep(400);
    assert(!(await running()).length, 'still running: ' + (await running()).join(', '));
  });

  await R.step('Settings: the section you’re in unfolds to its groups, the one you’re looking at lit; a changed setting has a bar and the way back; a search lights what it found', async () => {
    const g = (code) => t.guest('bifrost://settings', code);
    const at = async (sel, i = 0) => { const r = await g(`(() => { const e = document.querySelectorAll(${JSON.stringify(sel)})[${i}]; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`); const s = await box('#stage'); return r && { x: r.x + s.x, y: r.y + s.y }; };
    const nav = () => g(`({ on: (document.querySelector('.nav-item.on') || {}).textContent, groups: [...document.querySelectorAll('.nav-groups:not(.folding) .nav-group')].map((e) => e.textContent), lit: (document.querySelector('.nav-group.on') || {}).textContent || '' })`);
    await cmd('openSettings', { section: 'look' }); await sleep(2000);
    try {
      let n = await nav();
      const own = await g(`[...document.querySelectorAll('#look > .group > .card-title')].map((e) => e.textContent)`);
      assert(n.on === 'Look & feel' && n.groups.length > 2 && JSON.stringify(n.groups) === JSON.stringify(own) && n.lit === own[0], 'opened at a section: ' + JSON.stringify(n));
      // To a group, by its dot
      let p = await at('.nav-group', 3); await x.click(p.x, p.y); await sleep(1100);
      n = await nav();
      const top = await g(`document.querySelectorAll('#look > .group')[3].getBoundingClientRect().top`);
      assert(n.lit === own[3] && top > 0 && top < 200, 'gone to “' + own[3] + '”: ' + JSON.stringify({ n, top }));
      // To another section: that one unfolds, and this one folds away
      p = await at('.nav-item[data-sec="tabs"]'); await x.click(p.x, p.y); await sleep(1600);
      n = await nav();
      const tabsOwn = await g(`[...document.querySelectorAll('#tabs > .group > .card-title')].map((e) => e.textContent)`);
      assert(n.on === 'Tabs' && JSON.stringify(n.groups) === JSON.stringify(tabsOwn), 'another section: ' + JSON.stringify(n));
      assert(!(await g(`document.querySelectorAll('.nav-groups').length`)) || await g(`document.querySelectorAll('.nav-groups').length`) === 1, 'the last one’s still there');
      assert(await g(`document.getAnimations().filter((a) => a.playState === 'running').length`) === 0, 'still running: ' + await g(`document.getAnimations().filter((a) => a.playState === 'running').map((a) => (a.animationName || a.constructor.name) + ' ' + a.effect.target.className).join(', ')`));
      // A changed setting, and back
      const row = '.srow[data-path="appearance.shadows"]';
      p = await at('.nav-item[data-sec="look"]'); await x.click(p.x, p.y); await sleep(1500);
      const state = () => g(`(() => { const r = document.querySelector('${row}'), b = r.querySelector('.srow-back'); return { changed: r.classList.contains('changed'), bar: getComputedStyle(r, '::before').content !== 'none', back: !!b && !b.hidden, on: r.querySelector('.seg-btn.on').textContent }; })()`);
      let s = await state();
      assert(!s.changed && !s.bar && !s.back && s.on === 'Normal', 'at its default: ' + JSON.stringify(s));
      p = await at(row + ' .seg-btn', 3); await x.click(p.x, p.y); await sleep(500);
      s = await state();
      assert(s.changed && s.bar && s.back && await get('appearance.shadows') === 'strong', 'changed: ' + JSON.stringify(s));
      await t.shot('light-settings');
      p = await at(row + ' .srow-back'); await x.click(p.x, p.y); await sleep(500);
      s = await state();
      assert(!s.changed && !s.bar && !s.back && s.on === 'Normal' && await get('appearance.shadows') === 'normal', 'back to the default: ' + JSON.stringify(s));
      p = await at('.toast .toast-btn'); await x.click(p.x, p.y); await sleep(500);
      s = await state();
      assert(s.changed && s.on === 'Strong', 'undone: ' + JSON.stringify(s));
      await set('appearance.shadows', 'normal'); await sleep(300);
      // Searching
      const was = await g('scrollY');
      p = await at('#settings-q'); await x.click(p.x, p.y); await type('glow'); await sleep(700);
      const f = await g(`({ found: CSS.highlights.get('found').size, y: scrollY, none: document.querySelectorAll('.nav-item.none').length, shown: document.querySelectorAll('.section:not([hidden])').length, nulls: /null|undefined/.test(document.getElementById('sections').innerText) })`);
      assert(f.found >= 2 && f.y === 0 && f.none > 5 && f.shown >= 2 && !f.nulls, 'searching “glow”: ' + JSON.stringify(f));
      await x.key('Escape'); await sleep(500);
      const after = await g(`({ found: CSS.highlights.get('found').size, y: scrollY, none: document.querySelectorAll('.nav-item.none').length })`);
      assert(after.found === 0 && Math.abs(after.y - was) < 40 && after.none === 0, 'cleared: ' + JSON.stringify({ after, was }));
    } finally { await set('appearance.shadows', 'normal'); await cmd('closeTab'); await sleep(500); }
  });

  await R.step('the start page: its clock on a dial, a tick a second; a tip always says something', async () => {
    const g = (code) => t.guest('bifrost://newtab', code);
    await set('appearance.newTab.modules', [{ id: 'tips', place: 'below' }]);
    await open('bifrost://newtab/'); await sleep(500);
    try {
      const said = await g(`(async () => { const out = []; for (let i = 0; i < 40; i++) { const e = document.querySelector('.tip-text'); out.push([e.textContent, e.parentElement.textContent]); e.parentElement.click(); await new Promise((r) => setTimeout(r, 5)); } return out; })()`);
      assert(said.length === 40 && said.every(([a, b]) => a.length > 3 && !/null|undefined/.test(b)), 'tips: ' + JSON.stringify(said.filter(([a, b]) => a.length <= 3 || /null|undefined/.test(b)).slice(0, 4)));
      const look = () => g(`({ dial: !!document.querySelector('#clock.dial #face'), time: document.getElementById('time').textContent, sec: new Date().getSeconds(), on: document.querySelectorAll('.tick.on').length, now: [...document.querySelectorAll('.tick')].findIndex((e) => e.classList.contains('now')) })`);
      assert(!(await look()).dial, 'a dial by default');
      await set('appearance.newTab.clock.seconds', true); await set('appearance.newTab.clock.face', 'dial'); await sleep(700);
      const a = await look();
      assert(a.dial && a.on === a.now + 1 && Math.abs(a.now - a.sec) <= 1 && !/:\d\d:\d\d/.test(a.time) && /\d:\d\d/.test(a.time), 'on a dial: ' + JSON.stringify(a));
      await sleep(2100);
      const b = await look();
      assert(((b.now - a.now + 60) % 60) >= 2 && ((b.now - a.now + 60) % 60) <= 3, 'two seconds on: ' + JSON.stringify([a, b]));
      await away(); await t.shot('light-dial');
      await set('appearance.newTab.clock.face', 'digits'); await sleep(400);
      const c = await look();
      assert(!c.dial && /:\d\d:\d\d/.test(c.time), 'back to digits: ' + JSON.stringify(c));
    } finally {
      await set('appearance.newTab.clock.face', 'digits'); await set('appearance.newTab.clock.seconds', false); await set('appearance.newTab.modules', []);
      await cmd('closeTab'); await sleep(400);
    }
  });

  await R.step('nothing’s cut off or left over at the edges: the space’s glow has room, its name is never a sliver of a letter, a hidden sidebar has no shadow on the page', async () => {
    try {
      // (the glow reaches 8px out of the button; what holds it scrolls, and so cuts off what's outside it)
      const glow = await t.ui(() => { const on = document.querySelector('.ws-strip .ws-dot.on').getBoundingClientRect(), b = document.querySelector('.ws-strip').getBoundingClientRect(); return [on.left - b.left, on.top - b.top, b.bottom - on.bottom].map(Math.round); });
      assert(glow.every((n) => n >= 8), 'room round the space’s button (left, top, bottom): ' + glow.join(', '));
      // (its room is over the row above it: the buttons there still get their clicks, down to their last pixel)
      const above = await t.ui(() => { const btn = [...document.querySelectorAll('#sidebar-panels button')][0]; if (!btn) return 'none'; const r = btn.getBoundingClientRect(); const at = document.elementFromPoint(r.left + r.width / 2, r.bottom - 1.5); return !!(at && btn.contains(at)); });
      assert(above === true || above === 'none', 'the button above it is covered');
      const name = () => t.ui(() => { const n = document.querySelector('.wsb-name'), s = n.firstElementChild, a = n.getBoundingClientRect(), b = s.getBoundingClientRect(); return { shown: b.top < a.bottom - 2, width: b.width, full: s.scrollWidth }; });
      for (const side of ['left', 'right']) {
        await set('appearance.sidebarSide', side);
        for (const w of [200, 264, 285, 340]) {
          await set('appearance.sidebarWidth', w); await sleep(250);
          const n = await name();
          assert(!n.shown || n.width >= Math.min(n.full - 1.5, 30), `${side}, ${w} wide: ${JSON.stringify(n)}`);
          if (side === 'left' && w >= 264) assert(n.shown && n.width >= n.full - 1, 'the name isn’t there: ' + JSON.stringify(n));
        }
      }
      await set('appearance.sidebarSide', 'left'); await set('appearance.sidebarWidth', 264);
      await set('appearance.sidebarAutoHide', true); await away(); await sleep(900);
      const shade = await t.ui(() => ({ peek: document.documentElement.classList.contains('sidebar-peek'), shadow: getComputedStyle(document.getElementById('sidebar')).boxShadow }));
      assert(!shade.peek && shade.shadow === 'none', 'the hidden sidebar: ' + JSON.stringify(shade));
    } finally { for (const [k, v] of [['sidebarAutoHide', false], ['sidebarSide', 'left'], ['sidebarWidth', 264]]) await set('appearance.' + k, v); await sleep(400); }
  });

  await R.step('Glow off: no lit edges, no rings, no lines, nothing lit where you point; animations off: menus and dialogs are just there', async () => {
    await set('appearance.glow', 'off'); await sleep(300);
    try {
      const dialogOpen = () => t.ui(async () => { const m = await import('/_/common/dialogs.js'); m.dialog({ title: 'A question', body: 'With an answer.', buttons: [{ label: 'Yes', value: true, primary: true }] }); m.toast({ text: 'Said', timeout: 1200 }); return { anims: document.getAnimations().map((a) => a.animationName || a.constructor.name), glow: document.documentElement.classList.contains('glow') }; });
      await dialogOpen(); await sleep(400);
      const off = await t.ui(() => ({ glow: document.documentElement.className, ring: getComputedStyle(document.querySelector('.dialog-ring')).display, line: getComputedStyle(document.querySelector('.toast-time')).display, tab: getComputedStyle(document.querySelector('#tablist .tab.active')).borderTopColor }));
      assert(!/\bglow\b/.test(off.glow) && off.ring === 'none' && off.line === 'none', 'off: ' + JSON.stringify(off));
      await x.key('Escape'); await sleep(1600);
      // (nor does anything light up where you point, or go across it)
      await t.ui(() => document.querySelector('[data-tb="menu"]').click()); await sleep(500);
      const r = await t.ui(() => { const r = document.querySelectorAll('.menu .menu-item')[2].getBoundingClientRect(); return { x: r.x + 60, y: r.y + r.height / 2 }; });
      await x.move(r.x, r.y); await sleep(300);
      const row = await t.ui(() => { const e = document.querySelector('.menu .menu-item.hot'); return { hot: !!e, text: getComputedStyle(e.querySelector('.mi-label')).textShadow, icon: getComputedStyle(e.querySelector('svg.i')).filter, laps: document.querySelectorAll('.lap').length }; });
      assert(row.hot && row.text === 'none' && row.icon === 'none' && !row.laps, 'Glow off, pointed at: ' + JSON.stringify(row));
      await x.key('Escape'); await away(); await sleep(400);
      await set('appearance.glow', 'moving'); await set('animations.enabled', false); await sleep(300);
      const s = await dialogOpen();
      assert(s.glow && !s.anims.length, 'animations off, yet: ' + s.anims.join(', '));
      await sleep(200);
      assert(!(await running()).length, 'animations off, running: ' + (await running()).join(', '));
      await x.key('Escape'); await sleep(1500);
    } finally { await set('appearance.glow', 'moving'); await set('animations.enabled', true); }
  });

  const errors = (await t.pageLogs()).filter((l) => /pageerror|error:/i.test(l) && !/ERR_|Failed to load resource|net::|favicon/i.test(l));
  await R.step('no errors in the window or its pages', async () => { assert(!errors.length, errors.slice(0, 5).join('\n')); });
} finally {
  await t.close();
}

// With no graphics card to draw the window (a virtual machine, a driver Chromium won't use), the processor does, and
// lights that kept moving would take it from the pages.
{
  const t2 = await launch({ profile: 'light-nocard', args: [site.url + '/a.html'], env: { BIFROST_NO_CARD: '1' } });
  try {
    await R.step('without a graphics card the lights are there, and hold still', async () => {
      await t2.ui(() => window.__wbTest.command('launcher')); await sleep(1500);
      const s = await t2.ui(() => ({ root: document.documentElement.className, ring: getComputedStyle(document.querySelector('.l-ring')).display, moving: document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName || a.constructor.name) }));
      assert(/\bglow\b/.test(s.root) && !/glow-moves/.test(s.root) && s.ring === 'block' && !s.moving.length, JSON.stringify(s));
      // (Bifrost's pages too, once they've asked; and no lights run round a menu)
      await t2.ui(() => { document.querySelector('.launcher .l-q').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })); }); await sleep(300);
      await t2.ui(() => window.__wbTest.command('openSettings', {})); await sleep(3000);
      const page = await t2.guest('bifrost://settings', 'document.documentElement.className');
      assert(/\bglow\b/.test(page) && !/glow-moves/.test(page), 'a page of Bifrost’s: ' + page);
      const laps = await t2.ui(() => new Promise((done) => { document.querySelector('[data-tb="menu"]').click(); let n = 0; const t0 = performance.now(); const look = () => { n = Math.max(n, document.querySelectorAll('.lap').length); if (performance.now() - t0 < 700) requestAnimationFrame(look); else done(n); }; look(); }));
      assert(laps === 0, 'lights round a menu: ' + laps);
    });
  } finally {
    x.close();
    await t2.close();
    site.stop();
  }
}
process.exit(R.summary() ? 1 : 0);
