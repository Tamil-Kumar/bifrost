// a video in full screen that hides the pointer: does it, on the screen?
import { launch, startSite, sleep, xinput, OUT } from './lib.mjs';
import { execFileSync } from 'node:child_process';
const say = (...a) => console.log('[cursor]', ...a);
const site = await startSite(undefined, { routes: { '/player': (q, r) => { r.setHeader('content-type', 'text/html'); r.end('<title>Player</title><body style="margin:0;background:#264"><div id=p style="width:900px;height:500px;background:#a42"><button id=b style="font-size:30px;margin:60px;padding:30px" onclick="p.requestFullscreen()">Watch</button></div><script>const p=document.getElementById("p");let t=0;const hide=()=>{p.style.cursor="none";b.style.cursor="none"};p.onmousemove=()=>{p.style.cursor="";b.style.cursor="";clearTimeout(t);t=setTimeout(hide,1500)};p.onfullscreenchange=()=>{if(document.fullscreenElement)hide();else{clearTimeout(t);p.style.cursor="";b.style.cursor=""}}</script>'); } } });
const x = xinput();
const t = await launch({ profile: 'cursor', args: [site.url + '/player'], settings: { onboarding: { done: true } } }); await sleep(2500);
// what's different round the pointer with it drawn
const seen = async (n) => {
  const [px, py] = await x.pos(), a = `${OUT}/cur-${n}-with.png`, b = `${OUT}/cur-${n}-without.png`, r = `${Math.max(0, Math.round(px - 20))},${Math.max(0, Math.round(py - 20))},50,50`;
  execFileSync('screencapture', ['-x', '-C', '-R', r, a]); execFileSync('screencapture', ['-x', '-R', r, b]);
  return t.main(({ nativeImage }, [a, b]) => { const p = nativeImage.createFromPath(a).toBitmap(), q = nativeImage.createFromPath(b).toBitmap(); let n = 0; for (let i = 0; i < Math.min(p.length, q.length); i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 40) n++; return n; }, [a, b]);
};
// (a fresh Intel Mac of GitHub's takes minutes over its first full screen, whatever the program)
await t.main(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; global.__in = 0; w.once('enter-full-screen', () => { global.__in = 1; }); w.setFullScreen(true); });
{ const t0 = Date.now(); while (Date.now() - t0 < 600000 && !(await t.main(() => global.__in))) await sleep(1000); say('first full screen after', Math.round((Date.now() - t0) / 1000), 's'); await sleep(1500); await t.main(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setFullScreen(false)); await sleep(4000); }
const at = await t.ui(() => { const w = [...document.querySelectorAll('#views webview')].find((e) => e.getBoundingClientRect().width > 50); const r = w.getBoundingClientRect(); return [r.x, r.y]; });
await x.move(at[0] + 130, at[1] + 120); await sleep(300); say('over the button:', await seen('a'), 'pixels of it');
for (const how of ['a click', 'the page itself']) {
  if (how === 'a click') await x.click(at[0] + 130, at[1] + 120); else { await x.move(at[0] + 500, at[1] + 400); await sleep(400); await t.guest('/player', 'document.getElementById("p").requestFullscreen().then(() => 1)'); }
  await sleep(5000); say(how + ': in full screen, still:', await seen('c'), await t.main(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen()));
  const [mx, my] = await x.pos(); await x.cmd('move', Math.round(mx + 40), Math.round(my + 40)); await sleep(300); say('   moved:', await seen('d')); await sleep(2600); say('   still again:', await seen('e'));
  await x.key('Escape'); await sleep(2500); say('   out:', await seen('f'), await t.guest('/player', '!!document.fullscreenElement'));
}
x.close(); await t.close(); site.stop(); process.exit(0);
