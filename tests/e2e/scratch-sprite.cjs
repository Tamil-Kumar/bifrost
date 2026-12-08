// Scratch (not for main), run as Electron's main script: pictures of icons a site draws from another site (a
// sprite: Gmail's input tools'), read and given to recolorIcon as the main process does (web-styles.js iconMake):
// whether they're turned, and the pictures before and after as PNG (SPRITE lines: base64).
const { app, net, nativeImage } = require('electron');
const path = require('node:path');
const core = require(path.join(__dirname, '..', '..', 'src', 'preload', 'recolor.js'));
const C = require(path.join(__dirname, '..', '..', 'src', 'shared', 'catppuccin.js'));
const URLS = (process.env.SPRITES || '').split(/\s+/).filter(Boolean);
app.whenReady().then(async () => {
  const P = core.prepare(C.PALETTES.mocha);
  for (const url of URLS) {
    try {
      const r = await net.fetch(url);
      const buf = Buffer.from(await r.arrayBuffer());
      console.log('SPRITE', url, 'status', r.status, 'type', r.headers.get('content-type'), 'bytes', buf.length);
      if (!r.ok) continue;
      if (/svg/.test(r.headers.get('content-type') || '')) { console.log('SPRITE', url, 'svg', buf.toString('utf8').slice(0, 3000)); continue; }
      const img = nativeImage.createFromBuffer(buf);
      const { width, height } = img.getSize();
      const px = img.toBitmap();
      console.log('SPRITE', url, 'size', width, height);
      console.log('SPRITE', url, 'before', img.toPNG().toString('base64'));
      const t0 = Date.now();
      const ok = core.recolorIcon(P, px, width, height);
      console.log('SPRITE', url, 'turned', ok, 'ms', Date.now() - t0);
      if (ok) console.log('SPRITE', url, 'after', nativeImage.createFromBitmap(px, { width, height }).toPNG().toString('base64'));
    } catch (e) { console.log('SPRITE', url, 'FAILED', e.message); }
  }
  app.quit();
});
