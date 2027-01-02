// Builds Bifrost for the Mac (Apple silicon and Intel), ready to publish with the Windows and Linux builds (the
// release workflow's mac job runs it; tools/release.mjs --mac=<out> puts its files in the release and its part in
// latest.json). Needs a Mac: clang, codesign, ditto, hdiutil. (--assemble-only puts the apps together anywhere, unsigned.)
//
//   node tools/release-mac.mjs [--out=dist/mac] [--cache=<folder for downloads>] [--arch=arm64,x64] [--sign]
//                              [--no-dmg] [--assemble-only]
//
// 1. the Electron runtime (castlabs' Electron with Widevine, package.json's engines.electron) for the Mac, checked
//    against the release's SHASUMS256.txt
// 2. Bifrost.app put together on it: its name, its icon (tools/mac/Bifrost.icns), and what its Info.plist tells macOS
//    (a web browser, the files it opens, why it asks for the camera)
// 3. --sign: signed for Widevine (castlabs EVS, as the Windows builds: tools/release.mjs), which has to come before
//    the code signature
// 4. a code signature without an identity ("ad hoc"): Apple's own take a paid developer account. macOS asks before it
//    opens such an app the first time (README); Apple silicon runs nothing without any
// 5. into <out>: Bifrost-<v>-mac-<arch>.dmg (to install), Bifrost-<v>-mac-<arch>.zip (the whole app, for updates),
//    Bifrost-<v>-mac-app.zip (Bifrost's own files: the update when only those change) and mac.json (their part of
//    latest.json)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const A = require(path.join(ROOT, 'tools', 'assemble.cjs'));
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)=(.*)$/.exec(a); return m ? [m[1], m[2]] : [a.replace(/^--/, ''), true]; }));
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const VERSION = pkg.version;
const RUNTIME = pkg.engines.electron;
const OUT = path.resolve(ROOT, args.out || 'dist/mac');
const CACHE = path.resolve(args.cache || path.join(os.homedir(), 'cache'));
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'bifrost-mac-'));
const ARCHES = String(args.arch || 'arm64,x64').split(',').filter((a) => a === 'x64' || a === 'arm64');
const ID = 'io.github.tamil-kumar.bifrost';   // (for good: macOS knows Bifrost, and what you let it do, by it)
const log = (m) => console.log('[release-mac] ' + m);

const castlabs = /\+wvcus$/.test(RUNTIME);
const base = castlabs
  ? `https://github.com/castlabs/electron-releases/releases/download/v${encodeURIComponent(RUNTIME)}/`
  : `https://github.com/electron/electron/releases/download/v${RUNTIME}/`;
const zipName = (arch) => `electron-v${RUNTIME}-darwin-${arch}.zip`;
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const describe = (file) => ({ file: path.basename(file), size: fs.statSync(file).size, sha256: sha256(file) });
const run = (cmd, a, o = {}) => execFileSync(cmd, a, { stdio: 'inherit', ...o });

function fetchTo(url, file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  run('curl', ['-sSfL', '--retry', '3', '-o', file + '.part', url]);
  fs.renameSync(file + '.part', file);
}

// ------------------------------------------------------------------ 1. runtime
function runtime(arch) {
  const sumsFile = path.join(CACHE, `SHASUMS256-${RUNTIME}.txt`);
  if (!fs.existsSync(sumsFile)) fetchTo(base + 'SHASUMS256.txt', sumsFile);
  const m = new RegExp(`^([0-9a-f]{64}) \\*?${escape(zipName(arch))}$`, 'm').exec(fs.readFileSync(sumsFile, 'utf8'));
  if (!m) throw new Error('no checksum for ' + zipName(arch));
  const zip = path.join(CACHE, zipName(arch));
  if (!fs.existsSync(zip) || sha256(zip) !== m[1]) { log('downloading ' + zipName(arch)); fetchTo(base + encodeURIComponent(zipName(arch)), zip); }
  const got = sha256(zip);
  if (got !== m[1]) throw new Error(`${zipName(arch)} doesn't match its checksum (${got})`);
  log(`${zipName(arch)} ✓ ${got.slice(0, 16)}…`);
  const dir = path.join(WORK, 'runtime-' + arch);
  // (unzip keeps the links a framework is made of, and what may run)
  run('unzip', ['-q', '-o', zip, '-d', dir]);
  return dir;
}

// ------------------------------------------------------------------ Info.plist
// Apple's property lists as XML: strings, true and false, lists and dictionaries are all that's in these.
const unxml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function readPlist(file) {
  const tokens = fs.readFileSync(file, 'utf8').replace(/<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>]*>/g, '').match(/<[^>]+>|[^<]+/g).filter((t) => t[0] === '<' || t.trim());
  let i = 0;
  const value = () => {
    const t = tokens[i++];
    if (t === '<true/>') return true;
    if (t === '<false/>') return false;
    if (t === '<array/>') return [];
    if (t === '<dict/>') return {};
    if (t === '<string/>') return '';
    if (t === '<string>') { if (tokens[i] === '</string>') { i++; return ''; } const s = unxml(tokens[i]); i += 2; return s; }
    if (t === '<array>') { const a = []; while (tokens[i] !== '</array>') a.push(value()); i++; return a; }
    if (t === '<dict>') {
      const o = {};
      while (tokens[i] !== '</dict>') { if (tokens[i] !== '<key>') throw new Error('a key expected in ' + file + ', not ' + tokens[i]); const k = unxml(tokens[i + 1]); i += 3; o[k] = value(); }
      i++;
      return o;
    }
    throw new Error('unexpected ' + t + ' in ' + file);
  };
  if (!/^<plist/.test(tokens[i++])) throw new Error(file + ' isn’t an XML property list');
  return value();
}
function writePlist(file, o) {
  const out = (v, pad) => (v === true ? pad + '<true/>' : v === false ? pad + '<false/>'
    : Array.isArray(v) ? `${pad}<array>\n${v.map((x) => out(x, pad + '\t') + '\n').join('')}${pad}</array>`
      : v && typeof v === 'object' ? `${pad}<dict>\n${Object.keys(v).sort().map((k) => `${pad}\t<key>${xml(k)}</key>\n${out(v[k], pad + '\t')}\n`).join('')}${pad}</dict>`
        : `${pad}<string>${xml(v)}</string>`);
  fs.writeFileSync(file, `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n${out(o, '')}\n</plist>\n`);
}

// What macOS is told of Bifrost: a web browser (so it's in the list of them for the default), the files it can open, and
// why it asks for what it asks for (macOS shows these words with its own question, after Bifrost's, which names the site).
const page = (name, types, ext, rank) => ({ CFBundleTypeName: name, CFBundleTypeRole: 'Viewer', LSHandlerRank: rank, LSItemContentTypes: types, CFBundleTypeExtensions: ext });
const INFO = {
  CFBundleDisplayName: 'Bifrost', CFBundleName: 'Bifrost', CFBundleExecutable: 'Bifrost', CFBundleIdentifier: ID, CFBundleIconFile: 'Bifrost.icns',
  CFBundleShortVersionString: VERSION, CFBundleVersion: VERSION,
  LSApplicationCategoryType: 'public.app-category.productivity',
  NSHumanReadableCopyright: `Free software under the GNU GPL, version 3 or later. Built on Electron ${RUNTIME}.`,
  CFBundleURLTypes: [{ CFBundleURLName: 'Web address', CFBundleTypeRole: 'Viewer', LSHandlerRank: 'Default', CFBundleURLSchemes: ['http', 'https'] }],
  CFBundleDocumentTypes: [
    page('Web page', ['public.html'], ['html', 'htm', 'shtml'], 'Default'),
    page('XHTML page', ['public.xhtml'], ['xhtml', 'xht'], 'Default'),
    page('PDF document', ['com.adobe.pdf'], ['pdf'], 'Alternate'),
    page('SVG picture', ['public.svg-image'], ['svg'], 'Alternate'),
    page('WebP picture', ['org.webmproject.webp'], ['webp'], 'Alternate'),
  ],
  NSCameraUsageDescription: 'A website you let use your camera needs it. Bifrost asks you about each site.',
  NSMicrophoneUsageDescription: 'A website you let use your microphone needs it. Bifrost asks you about each site.',
  NSLocationUsageDescription: 'A website you let know your location needs it. Bifrost asks you about each site.',
  NSLocationWhenInUseUsageDescription: 'A website you let know your location needs it. Bifrost asks you about each site.',
  NSAudioCaptureUsageDescription: 'So that the sound goes with a screen or a window you share with a website.',
  NSBluetoothAlwaysUsageDescription: 'A website you let use a Bluetooth device needs it.',
  NSBluetoothPeripheralUsageDescription: 'A website you let use a Bluetooth device needs it.',
  NSLocalNetworkUsageDescription: 'So that you can open what’s on your own network, such as your router’s or a printer’s page.',
  NSDownloadsFolderUsageDescription: 'So that your downloads can be saved there.',
  NSDesktopFolderUsageDescription: 'So that you can open files there, upload them and save to it.',
  NSDocumentsFolderUsageDescription: 'So that you can open files there, upload them and save to it.',
};

// ------------------------------------------------------------------ 2. assemble
function assemble(arch, rt) {
  const app = path.join(WORK, 'build-' + arch, 'Bifrost.app');
  const has = (...p) => path.join(app, 'Contents', ...p);
  fs.mkdirSync(path.dirname(app), { recursive: true });
  fs.renameSync(path.join(rt, 'Electron.app'), app);
  fs.renameSync(has('MacOS', 'Electron'), has('MacOS', 'Bifrost'));
  // (Electron finds its helpers by the app's name: "Bifrost Helper (Renderer).app")
  for (const kind of ['', ' (GPU)', ' (Plugin)', ' (Renderer)']) {
    const was = 'Electron Helper' + kind, now = 'Bifrost Helper' + kind, dir = has('Frameworks', now + '.app');
    fs.renameSync(has('Frameworks', was + '.app'), dir);
    fs.renameSync(path.join(dir, 'Contents', 'MacOS', was), path.join(dir, 'Contents', 'MacOS', now));
    const plist = path.join(dir, 'Contents', 'Info.plist');
    writePlist(plist, Object.assign(readPlist(plist), { CFBundleDisplayName: now, CFBundleName: now, CFBundleExecutable: now, CFBundleIdentifier: ID + '.helper' + kind.replace(/[ ()]/g, '').replace(/^(?=.)/, '.').toLowerCase(), CFBundleShortVersionString: VERSION, CFBundleVersion: VERSION }));
  }
  const info = readPlist(has('Info.plist'));
  delete info.ElectronAsarIntegrity;   // (of Electron's own sample app, which goes)
  writePlist(has('Info.plist'), Object.assign(info, INFO));
  fs.rmSync(has('Resources', 'default_app.asar'));
  fs.rmSync(has('Resources', 'electron.icns'));
  fs.copyFileSync(path.join(ROOT, 'tools', 'mac', 'Bifrost.icns'), has('Resources', 'Bifrost.icns'));
  appFiles(has('Resources', 'app'));
  fs.copyFileSync(path.join(rt, 'LICENSE'), has('Resources', 'LICENSE.electron.txt'));
  fs.copyFileSync(path.join(rt, 'LICENSES.chromium.html'), has('Resources', 'LICENSES.chromium.html'));
  fs.copyFileSync(path.join(ROOT, 'src', 'vendor', 'chrome-extensions', 'LICENSE-GPL-3.0'), has('Resources', 'LICENSE.txt'));
  // (for the updater: an app that isn't signed for Widevine takes one that is, whole)
  fs.writeFileSync(has('Resources', 'build.json'), JSON.stringify({ version: VERSION, runtime: RUNTIME, arch, signed: !!args.sign }) + '\n');
  log(`mac-${arch}: assembled`);
  return app;
}

// Bifrost's own files, the same for both (with the Mac's touchpad watcher instead of Windows').
let touchpad = null;
function buildTouchpad() {
  const file = path.join(WORK, 'touchpad-mac');
  run('clang', ['-O2', '-fobjc-arc', '-arch', 'arm64', '-arch', 'x86_64', '-mmacosx-version-min=13.0', '-framework', 'AppKit', '-o', file, path.join(ROOT, 'tools', 'mac', 'touchpad.m')]);
  run('codesign', ['--force', '--sign', '-', '--timestamp=none', '--identifier', ID + '.touchpad', file], { stdio: ['ignore', 'ignore', 'inherit'] });
  return file;
}
function appFiles(to) {
  for (const f of ['package.json', 'src', 'assets']) A.copyTree(path.join(ROOT, f), path.join(to, f), (x) => /\.map$|(^|[\\/])(\.DS_Store|Thumbs\.db)$|[\\/]bin[\\/]touchpad-[^\\/]*$|[\\/]icon\.ico$|[\\/]icons[\\/]source$|[\\/]icon-1024\.png$/.test(x));
  if (!touchpad) return;
  const at = path.join(to, 'assets', 'bin', 'touchpad-mac');
  fs.mkdirSync(path.dirname(at), { recursive: true });
  fs.copyFileSync(touchpad, at);
  fs.chmodSync(at, 0o755);
}

// ------------------------------------------------------------------ 3. and 4. sign
function evs(...a) { return run(process.env.PYTHON || 'python3', ['-m', ...a], { env: Object.assign({}, process.env, { EVS_NO_ASK: '1' }) }); }
function signWidevine(apps) {
  if (!process.env.EVS_ACCOUNT_NAME || !process.env.EVS_PASSWD) throw new Error('--sign needs EVS_ACCOUNT_NAME and EVS_PASSWD (the castlabs EVS account)');
  evs('castlabs_evs.account', 'refresh', '-A', process.env.EVS_ACCOUNT_NAME, '-P', process.env.EVS_PASSWD);
  for (const app of apps) {
    log('signing for Widevine: ' + app);
    evs('castlabs_evs.vmp', 'sign-pkg', path.dirname(app));
    evs('castlabs_evs.vmp', 'verify-pkg', path.dirname(app));
  }
}

// From the inside out: what's in the frameworks, the frameworks, the helpers, the app.
function codesign(app) {
  const inside = (...p) => path.join(app, 'Contents', 'Frameworks', ...p), fw = inside('Electron Framework.framework', 'Versions', 'A');
  const sign = (p) => run('codesign', ['--force', '--sign', '-', '--timestamp=none', p], { stdio: ['ignore', 'ignore', 'inherit'] });
  const program = (f) => { const b = Buffer.alloc(4), fd = fs.openSync(f, 'r'); try { fs.readSync(fd, b, 0, 4, 0); } finally { fs.closeSync(fd); } return /^(cffaedfe|cafebabe)$/.test(b.toString('hex')); };
  for (const d of ['Libraries', 'Helpers']) for (const f of fs.existsSync(path.join(fw, d)) ? fs.readdirSync(path.join(fw, d)) : []) if (program(path.join(fw, d, f))) sign(path.join(fw, d, f));
  const ship = inside('Squirrel.framework', 'Versions', 'A', 'Resources', 'ShipIt');
  if (fs.existsSync(ship)) sign(ship);
  for (const f of fs.readdirSync(inside())) if (f.endsWith('.framework')) sign(inside(f));
  for (const f of fs.readdirSync(inside())) if (f.endsWith('.app')) sign(inside(f));
  sign(app);
  run('codesign', ['--verify', '--deep', '--strict', '--verbose=1', app]);
}

// ------------------------------------------------------------------ 5. package
// The app in a picture-backed window with your Applications folder beside it, to drag it there (tools/mac/dmg.py).
function dmg(app, arch) {
  const file = path.join(OUT, `Bifrost-${VERSION}-mac-${arch}.dmg`);
  const settings = path.join(ROOT, 'tools', 'mac', 'dmg.py');
  // (hdiutil now and then says "Resource busy" on a busy Mac, and is fine a moment later)
  for (let i = 1; ; i++) {
    fs.rmSync(file, { force: true });
    try { run(process.env.PYTHON || 'python3', ['-m', 'dmgbuild', '-s', settings, '-D', 'app=' + app, '-D', 'pictures=' + path.join(ROOT, 'tools', 'mac'), 'Bifrost', file]); break; } catch (e) {
      if (i >= 4) throw e;
      log(`the .dmg again (${e.message.split('\n')[0]})`);
      run('sleep', [String(5 * i)]);
    }
  }
  return file;
}

try {
  log(`Bifrost ${VERSION} for the Mac (${ARCHES.join(', ')}) on Electron ${RUNTIME}`);
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  if (!args['assemble-only']) touchpad = buildTouchpad();
  const apps = Object.fromEntries(ARCHES.map((arch) => [arch, assemble(arch, runtime(arch))]));
  if (args['assemble-only']) {
    for (const arch of ARCHES) fs.cpSync(apps[arch], path.join(OUT, arch, 'Bifrost.app'), { recursive: true, verbatimSymlinks: true });
    log('assembled, not signed: ' + OUT);
  } else {
    if (args.sign) signWidevine(Object.values(apps));
    else log('not signed for Widevine (no --sign): streaming services that check it (Netflix) won’t play');
    const part = { runtime: RUNTIME, macSigned: !!args.sign };
    for (const arch of ARCHES) {
      codesign(apps[arch]);
      const zip = path.join(OUT, `Bifrost-${VERSION}-mac-${arch}.zip`);
      run('ditto', ['-c', '-k', '--keepParent', '--norsrc', '--noextattr', apps[arch], zip]);
      part['mac-' + arch] = { zip: describe(zip) };
      if (!args['no-dmg']) part['mac-' + arch].dmg = describe(dmg(apps[arch], arch));
      log(`mac-${arch}: packaged`);
    }
    const own = path.join(WORK, 'own', 'app'), file = path.join(OUT, `Bifrost-${VERSION}-mac-app.zip`);
    appFiles(own);
    const fd = fs.openSync(file, 'w');
    try { A.writeZip(fd, own, { level: 9 }); } finally { fs.closeSync(fd); }
    part.macApp = describe(file);
    fs.writeFileSync(path.join(OUT, 'mac.json'), JSON.stringify(part, null, 2) + '\n');
    for (const f of fs.readdirSync(OUT)) log(`${f}  ${(fs.statSync(path.join(OUT, f)).size / 1048576).toFixed(1)} MB`);
  }
} catch (e) {
  console.error('[release-mac] failed: ' + (e && e.stack || e));
  process.exitCode = 1;
} finally {
  if (!args.keep) fs.rmSync(WORK, { recursive: true, force: true });
  else log('work folder kept: ' + WORK);
}
