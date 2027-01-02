'use strict';
// A Mac: an update of Bifrost's own files doesn't go into Bifrost.app. Its signature covers all that's in it, and macOS ties
// what you've let Bifrost use (the camera, say) to that signature. It goes next to your profile instead, a folder for each
// version (~/Library/Application Support/Bifrost/App/<version>), and Bifrost.app starts the newest one made for the Electron
// it has. (For a newer Electron the whole Bifrost.app is replaced: updater.js.)
const fs = require('node:fs');
const path = require('node:path');

const MARK = 'bifrost-update.json';     // written last into a folder: it's all there
const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };
// "1.10.2" > "1.9.9"
function newer(a, b) {
  const pa = String(a).split(/[.+-]/).map((x) => parseInt(x, 10) || 0), pb = String(b).split(/[.+-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
}

const folder = () => path.join(require('electron').app.getPath('appData'), 'Bifrost', 'App');
// What Bifrost.app is, as it was built (null: this Bifrost runs from its source files).
const build = () => readJson(path.join(process.resourcesPath, 'build.json'));

// The versions there: [{ dir, version, runtime (the Electron it's for), whole }], the newest first.
function versions(root) {
  let names = [];
  try { names = fs.readdirSync(root); } catch { /* none yet */ }
  return names.map((n) => path.join(root, n)).map((dir) => {
    const pkg = readJson(path.join(dir, 'package.json')) || {};
    return { dir, version: String(pkg.version || ''), runtime: (pkg.engines && pkg.engines.electron) || '', whole: fs.existsSync(path.join(dir, MARK)) };
  }).sort((a, b) => (newer(a.version, b.version) ? -1 : newer(b.version, a.version) ? 1 : 0));
}
const pick = (root, current, runtime) => versions(root).find((v) => v.whole && v.runtime === runtime && newer(v.version, current)) || null;

// Called first thing by src/main/index.js: starts the newest one there is instead, if it's newer than this. (That one's own
// index.js comes here too, and finds nothing newer.)
function start() {
  const b = build();
  if (!b) return false;
  const { app } = require('electron');
  const v = pick(folder(), app.getVersion(), b.runtime);
  if (!v) return false;
  app.setAppPath(v.dir);
  app.setVersion(v.version);
  try { require(path.join(v.dir, 'src', 'main', 'index.js')); } catch (e) {
    // (something's missing from it: without it from here on)
    console.error(`[updates] Bifrost ${v.version} doesn’t start:`, e);
    fs.rmSync(path.join(v.dir, MARK), { force: true });
    app.relaunch();
    app.exit(1);
  }
  return true;
}

// Once Bifrost is up: the folders it has no more use for (what's running stays, and a newer one waiting for next time).
function tidy(root, running, keep) {
  for (const v of versions(root)) if (v.dir !== keep && !(v.whole && newer(v.version, running))) { try { fs.rmSync(v.dir, { recursive: true, force: true }); } catch { /* next time */ } }
}

module.exports = { MARK, newer, folder, build, versions, pick, start, tidy };
