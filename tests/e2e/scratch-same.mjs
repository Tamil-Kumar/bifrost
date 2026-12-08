// Scratch (not for main): real websites, what Bifrost's dark mode and Catppuccin for every site change of a page
// other than its colors. Each page is looked at with web styles off, then (the same page, the switches turned)
// in Catppuccin for every site and in dark mode: every element's borders (widths, styles), outline, underline,
// background's place, size and repeat, whether it has a picture, its display, visibility, opacity and size, and
// its ::before's and ::after's. Anything that isn't as it was is an artifact of Bifrost's: SAME lines in the log.
import { launch, sleep } from './lib.mjs';

const G = 'https://docs.google.com/document/d/14YBYKgk-uSfjfwpKFlp_omgUq5hwMVazy_M965s_1KA/edit';
const S = 'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit';
const ALL = [
  ['docs', G], ['sheets', S], ['youtube', 'https://www.youtube.com/'], ['github', 'https://github.com/electron/electron'],
  ['github-issues', 'https://github.com/electron/electron/issues'], ['wikipedia', 'https://en.wikipedia.org/wiki/Rainbow'],
  ['amazon', 'https://www.amazon.com/'], ['reddit', 'https://www.reddit.com/r/unixporn/'], ['stackoverflow', 'https://stackoverflow.com/questions/11227809/why-is-processing-a-sorted-array-faster-than-processing-an-unsorted-array'],
  ['bbc', 'https://www.bbc.com/news'], ['mdn', 'https://developer.mozilla.org/en-US/docs/Web/CSS/color'], ['hn', 'https://news.ycombinator.com/'],
  ['microsoft', 'https://www.microsoft.com/en-us/'], ['apple', 'https://www.apple.com/'], ['cnn', 'https://www.cnn.com/'], ['espn', 'https://www.espn.com/'],
  ['w3schools', 'https://www.w3schools.com/css/css_colors.asp'], ['python-docs', 'https://docs.python.org/3/library/os.html'], ['npm', 'https://www.npmjs.com/package/react'],
  ['purdue', 'https://www.purdue.edu/'], ['notion', 'https://www.notion.com/'], ['duckduckgo', 'https://duckduckgo.com/?q=catppuccin'], ['bing', 'https://www.bing.com/search?q=catppuccin'],
  ['google', 'https://www.google.com/'], ['translate', 'https://translate.google.com/'], ['maps', 'https://www.google.com/maps'], ['drive', 'https://drive.google.com/'],
  ['twitch', 'https://www.twitch.tv/'], ['spotify', 'https://open.spotify.com/'], ['discord', 'https://discord.com/'], ['khan', 'https://www.khanacademy.org/'],
  ['weather', 'https://weather.com/'], ['imdb', 'https://www.imdb.com/'], ['ebay', 'https://www.ebay.com/'], ['linkedin', 'https://www.linkedin.com/'],
  ['instagram', 'https://www.instagram.com/'], ['netflix', 'https://www.netflix.com/'], ['chatgpt', 'https://chatgpt.com/'], ['medium', 'https://medium.com/'],
  ['accounts', 'https://accounts.google.com/'], ['gmail', 'https://mail.google.com/'],
];
const [si, sn] = (process.env.SHARD || '0/1').split('/').map(Number);
const SITES = process.env.URLS ? process.env.URLS.split(';').map((x) => x.split('|')) : (process.env.ONLY_SITES ? ALL.filter(([n]) => process.env.ONLY_SITES.split(',').includes(n)) : ALL).filter((_, i) => i % sn === si);
const ARGS = process.env.PERF_ARGS ? process.env.PERF_ARGS.split(';;') : [];
const VARIANT = process.env.VARIANT || 'here';
const log = (...a) => console.log('SAME', VARIANT, ...a);
const t = await launch({ profile: 'same' + si, args: ARGS, env: process.env.URLS ? { HTTP_PROXY: '', http_proxy: '', HTTPS_PROXY: '', https_proxy: '', NO_PROXY: '*', no_proxy: '*' } : {}, settings: { onboarding: { done: true }, appearance: { theme: 'mocha' } } });
const set = (p, v) => t.main((_, [p, v]) => global.__bifrost.settings.set(p, v), [p, v]);

// Every element (and its ::before and ::after), what isn't its colors, by where it is in the page (its path).
const LOOK = `(() => {
  const P = ['borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderTopStyle', 'borderRightStyle', 'borderBottomStyle', 'borderLeftStyle',
    'outlineStyle', 'outlineWidth', 'textDecorationLine', 'backgroundPosition', 'backgroundSize', 'backgroundRepeat', 'display', 'visibility', 'opacity', 'boxShadow'];
  const out = {};
  const pathOf = (e) => { let p = ''; for (let x = e, k = 0; x && x.nodeType === 1 && k < 12; x = x.parentElement || (x.parentNode && x.parentNode.host) || null, k++) { const par = x.parentElement; const i = par ? [...par.children].indexOf(x) : 0; p = x.localName + (x.id ? '#' + x.id : '') + ':' + i + '>' + p; } return p; };
  const sig = (s, el) => P.map((k) => k === 'boxShadow' ? (s[k] === 'none' ? 'none' : 'shadow') : s[k]).join('|') + '|' + (s.backgroundImage === 'none' ? 'noimg' : 'img') + '|' + (el ? Math.round(el.getBoundingClientRect().width) + 'x' + Math.round(el.getBoundingClientRect().height) : '');
  const all = [];
  const walk = (root) => { for (const e of root.querySelectorAll('*')) { all.push(e); if (e.shadowRoot) walk(e.shadowRoot); } };
  walk(document);
  let n = 0;
  for (const e of all) {
    if (n++ > 6000) break;
    const k = pathOf(e);
    out[k] = sig(getComputedStyle(e), e);
    for (const ps of ['::before', '::after']) { const s = getComputedStyle(e, ps); if (s.content && s.content !== 'none' && s.content !== 'normal') out[k + ps] = sig(s, null) + '|' + s.content.slice(0, 40); }
  }
  return JSON.stringify(out);
})()`;
const look = (id) => t.main(async ({ webContents }, [id, js]) => { try { return JSON.parse(await webContents.fromId(id).executeJavaScript(js)); } catch (e) { return { ERR: e.message }; } }, [id, LOOK]);
const P = ['border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width', 'border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style',
  'outline-style', 'outline-width', 'text-decoration-line', 'background-position', 'background-size', 'background-repeat', 'display', 'visibility', 'opacity', 'box-shadow', 'background-image', 'size', 'content'];
function diff(a, b) {
  const out = [];
  let common = 0;
  for (const k of Object.keys(a)) {
    if (!(k in b)) continue;
    common++;
    if (a[k] === b[k]) continue;
    const x = a[k].split('|'), y = b[k].split('|');
    const what = [];
    for (let i = 0; i < Math.max(x.length, y.length); i++) if (x[i] !== y[i]) what.push(P[i] + ': ' + x[i] + ' -> ' + y[i]);
    out.push([k.slice(-140), what.join('; ')]);
  }
  return { common, out };
}

try {
  await sleep(3000);
  for (const [name, url] of SITES) {
    try {
      await set('webStyles.dark', false);
      await set('webStyles.recolor', false);
      await sleep(400);
      await t.main((_, url) => global.__bifrost.registry.list().find((c) => !c.isPrivate).send('open-url', { url }), url);
      let id = 0;
      for (let k = 0; k < 300 && !id; k++) {
        id = await t.main(({ webContents }, host) => { const w = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && !w.isDestroyed() && w.getURL().includes(host)); return w ? w.id : 0; }, new URL(url).hostname.replace(/^www\./, ''));
        if (!id) await sleep(100);
      }
      if (!id) { log(name, 'FAILED no page'); continue; }
      await sleep(process.env.URLS ? 2500 : 9000);
      const a1 = await look(id);
      await sleep(1500);
      const a2 = await look(id);
      // (what changes by itself, a carousel, a clock: not counted)
      const moving = new Set(diff(a1, a2).out.map(([k]) => k));
      if (name === 'docs' || name === 'sheets') log(name, 'OFF-BG', JSON.stringify(await t.main(async ({ webContents }, id) => webContents.fromId(id).executeJavaScript(`[...document.querySelectorAll('#docs-titlebar-share-client-button, #docs-titlebar-share-client-button *')].map((e) => [e.id || e.className.slice(0, 60), getComputedStyle(e).backgroundImage.slice(0, 400), getComputedStyle(e).backgroundColor, e.getAttribute('style')])`), id)));
      const results = [];
      for (const [mode, dark, recolor] of [['every', true, true], ['dark', true, false]]) {
        await set('webStyles.dark', dark);
        await set('webStyles.recolor', recolor);
        await sleep(5000);
        const b = await look(id);
        if (mode === 'every') {
          // (what the rules say, for what lost its picture or had its border change)
          const keys = diff(a2, b).out.filter(([, w]) => /background-image: img -> noimg|border-top-width/.test(w)).map(([k]) => k).slice(0, 3);
          if (keys.length) log(name, mode, 'RULES', JSON.stringify(await t.main(async ({ webContents }, [id, keys]) => webContents.fromId(id).executeJavaScript(`(() => {
            const out = [];
            const all = []; const walk = (root) => { for (const e of root.querySelectorAll('*')) { all.push(e); if (e.shadowRoot) walk(e.shadowRoot); } }; walk(document);
            const pathOf = (e) => { let p = ''; for (let x = e, k = 0; x && x.nodeType === 1 && k < 12; x = x.parentElement || (x.parentNode && x.parentNode.host) || null, k++) { const par = x.parentElement; const i = par ? [...par.children].indexOf(x) : 0; p = x.localName + (x.id ? '#' + x.id : '') + ':' + i + '>' + p; } return p; };
            for (const want of ${JSON.stringify(keys)}) {
              const el = all.find((e) => pathOf(e).endsWith(want.replace(/::(before|after)$/, '')));
              if (!el) { out.push([want, 'gone']); continue; }
              const rules = [];
              const visit = (list, who) => { for (const r of list) { if (r.cssRules && !r.selectorText) { try { visit(r.cssRules, who); } catch {} continue; } try { if (r.selectorText && el.matches(r.selectorText) && /background|border/.test(r.style.cssText)) rules.push(who + ' ' + r.selectorText.slice(0, 120) + ' { ' + r.style.cssText.replace(/--[\\w-]+:[^;]*;/g, '').slice(0, 500) + ' }'); } catch {} } };
              for (const sh of document.styleSheets) { try { visit(sh.cssRules, 'PAGE'); } catch {} }
              for (const sh of document.adoptedStyleSheets) { try { visit(sh.cssRules, 'OURS'); } catch {} }
              const cs = getComputedStyle(el);
              out.push([want.slice(-60), el.getAttribute('class'), cs.backgroundImage.slice(0, 300), cs.borderTopWidth, el.getAttribute('style'), rules]);
            }
            return out;
          })()`), [id, keys])).slice(0, 30000));
        }
        const d = diff(a2, b);
        const real = d.out.filter(([k]) => !moving.has(k));
        results.push([mode, real]);
        log(name, mode, 'elements', d.common, 'changed', real.length, 'moving', moving.size);
        const byWhat = new Map();
        for (const [k, w] of real) { for (const part of w.split('; ')) { const p = part.split(':')[0]; if (!byWhat.has(p)) byWhat.set(p, []); byWhat.get(p).push(k + ' ' + part); } }
        for (const [p, list] of byWhat) log(name, mode, 'PROP', p, list.length, JSON.stringify(list.slice(0, 6)));
        await set('webStyles.dark', false);
        await set('webStyles.recolor', false);
        await sleep(2500);
      }
      // (and as it is with both off again: what's changed then too is the page's own doing)
      await sleep(2500);
      const c = await look(id);
      const own = new Set(diff(a2, c).out.map(([k]) => k));
      for (const [mode, real] of results) log(name, mode, 'BIFROST', real.filter(([k]) => !own.has(k)).length, JSON.stringify(real.filter(([k]) => !own.has(k)).slice(0, 8)));
      await t.main(({ webContents }, id) => { const w = webContents.fromId(id); if (w) w.close(); }, id);
      await sleep(500);
    } catch (e) { log(name, 'FAILED', (e.stack || e.message).slice(0, 300)); }
  }
} finally {
  await t.close().catch(() => {});
}
