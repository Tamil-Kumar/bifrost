// plain Electron: where a window is after full screen, when something moved it before
const { app, BrowserWindow } = require('electron');
const { execFileSync } = require('node:child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
app.whenReady().then(async () => {
  for (const how of ['setBounds', 'the system (accessibility), as window managers do']) {
    const w = new BrowserWindow({ x: 240, y: 90, width: 1200, height: 800, title: 'fs' }); await w.loadURL('data:text/html,<title>fs</title>hi'); await sleep(800);
    if (how === 'setBounds') w.setBounds({ x: 60, y: 80, width: 900, height: 600 });
    else { try { execFileSync('osascript', ['-e', `tell application "System Events" to tell (first process whose unix id is ${process.pid}) to tell window 1\nset position to {60, 80}\nset size to {900, 600}\nend tell`], { timeout: 15000 }); } catch (e) { console.log('[keys] osascript', String(e.stderr || e.message).slice(0, 200)); } }
    await sleep(600); const a = w.getBounds(); w.setFullScreen(true); await sleep(2500); const n = w.getNormalBounds(); w.setFullScreen(false); await sleep(2500);
    console.log('[keys]', how, JSON.stringify(a), 'normal', JSON.stringify(n), 'after', JSON.stringify(w.getBounds())); w.destroy(); await sleep(500);
  }
  app.exit(0);
});
