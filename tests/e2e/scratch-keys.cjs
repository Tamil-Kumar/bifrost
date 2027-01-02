// plain Electron: what ⌘ with the arrows does in a page with somewhere to go back to, and whether a menu gets it
const { app, BrowserWindow, Menu } = require('electron');
const { spawn } = require('node:child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
app.whenReady().then(async () => {
  const log = [], p = spawn(process.env.MACINPUT, [], { stdio: ['pipe', 'ignore', 'inherit'] });
  const press = async (mods, k) => { for (const m of mods) p.stdin.write(`keydown ${m}\n`); p.stdin.write(`key ${k}\n`); for (const m of [...mods].reverse()) p.stdin.write(`keyup ${m}\n`); await sleep(500); };
  const w = new BrowserWindow({ width: 800, height: 600, x: 100, y: 100 });
  const it = (label, accelerator, visible = true) => ({ label, accelerator, visible, click: () => log.push('menu ' + label) });
  const withMenu = [{ label: 'E', submenu: [{ role: 'quit' }] }, { label: 'A', submenu: [it('c+left', 'Command+Left'), it('c+up hidden', 'Command+Up', false), it('ca+right', 'Command+Alt+Right'), it('cm+right', 'Command+Control+Right'), it('c+down', 'Command+Down'), it('a+f5', 'Alt+F5', false)] }];
  for (const [name, tpl] of [['no such items', withMenu.slice(0, 1)], ['with them', withMenu]]) {
    Menu.setApplicationMenu(Menu.buildFromTemplate(tpl));
    await w.loadURL('data:text/html,<title>one</title>one'); await w.loadURL('data:text/html,<title>two</title><body style="height:3000px">two');
    w.webContents.removeAllListeners('did-start-navigation'); w.webContents.on('did-start-navigation', (e) => log.push('nav ' + e.url.slice(15, 35)));
    app.focus({ steal: true }); w.focus(); await sleep(600);
    for (const [m, k] of [[['Control_L'], 'Up'], [['Control_L'], 'Down'], [['Control_L', 'Alt_L'], 'Right'], [['Control_L', 'Mac_Control'], 'Right'], [['Alt_L'], 'F5'], [['Control_L'], 'Left'], [['Control_L'], 'Right']]) {
      log.length = 0; await press(m, k); console.log('[keys]', name + ':', m.join('+') + '+' + k, JSON.stringify(log), await w.webContents.executeJavaScript('document.title + " " + scrollY'));
    }
  }
  app.exit(0);
});
