// the downloads box as it opens: where it is, and what its close button and its button do
import { launch, startSite, sleep, xinput } from './lib.mjs';
const say = (...a) => console.log('[dlbox]', ...a);
const site = await startSite(undefined, { routes: { '/file.zip': (q, r) => { r.writeHead(200, { 'content-type': 'application/zip', 'content-disposition': 'attachment; filename="file.zip"', 'content-length': '40000' }); r.write(Buffer.alloc(20000)); setTimeout(() => r.end(Buffer.alloc(20000)), 300); } } });
const t = await launch({ profile: 'dlbox', args: [site.url + '/b.html'], settings: { onboarding: { done: true } } });
const x = xinput();
await sleep(1500);
await t.main(() => { const s = global.__bifrost.settings; s.set('downloads.askWhereToSave', false); s.set('downloads.showOnStart', true); s.set('downloads.showOnStartFor', 61); });
await t.main(() => { const { shell } = process.getBuiltinModule('module').createRequire('/')('electron'); global.__opened = []; shell.openPath = async (p) => { global.__opened.push(p); return ''; }; }).catch((e) => say('openPath', e.message));
const box = () => t.ui(() => { const p = document.querySelector('.dl-popover'); if (!p) return null; const r = p.getBoundingClientRect(), c = p.querySelector('.dl-close').getBoundingClientRect(); return [r.x, r.y, r.width, r.height, c.x + c.width / 2, c.y + c.height / 2].map((v) => Math.round(v)); });
const track = (ms) => t.ui(async (ms) => { const out = [], end = performance.now() + ms; let last = ''; const t0 = performance.now(); while (performance.now() < end) { const p = document.querySelector('.dl-popover'); let v = 'none'; if (p) { const r = p.getBoundingClientRect(), c = p.querySelector('.dl-close').getBoundingClientRect(); v = [r.x, r.y, r.width, r.height, c.x + c.width / 2, c.y + c.height / 2].map((q) => Math.round(q)).join(); } if (v !== last) out.push(Math.round(performance.now() - t0) + 'ms ' + v); last = v; await new Promise((r) => requestAnimationFrame(r)); } return out; }, ms);
for (let i = 0; i < 3; i++) {
  await x.move(30, 700);
  const tr = track(3000); await sleep(100);
  await t.guest('/b.html', `(() => { const a = document.createElement('a'); a.href = '/file.zip?${i}'; a.download = ''; document.body.append(a); a.click(); a.remove(); return 1; })()`);
  say('opened by itself', JSON.stringify(await tr));
  const b = await box();
  const tr2 = track(2000); await x.click(b[4], b[5]); say('its ×', JSON.stringify(await tr2), 'opened', JSON.stringify(await t.main(() => global.__opened)));
  const btn = await t.ui(() => { const el = [...document.querySelectorAll('[data-tb="downloads"]')].find((e) => e.offsetParent); const r = el.getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; });
  const tr3 = track(2500); await x.click(...btn); say('its button', JSON.stringify(await tr3));
  const c = await box(); if (c) { await x.click(c[4], c[5]); await sleep(800); say('its × again', JSON.stringify(await box())); }
}
x.close(); await t.close(); site.stop(); process.exit(0);
