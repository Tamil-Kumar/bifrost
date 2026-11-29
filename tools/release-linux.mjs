// Builds Bifrost for Linux (x64 and ARM64), ready to publish with the Windows builds (the release workflow's
// linux job runs it; tools/release.mjs --linux=<out> puts its files in the release and its part in
// latest.json).
//
//   node tools/release-linux.mjs [--out=dist/linux] [--cache=<folder for downloads>] [--arch=x64,arm64]
//                                [--appimage-runtime=<folder with runtime-x86_64, runtime-aarch64>] [--no-appimage]
//
// 1. the Electron runtime (castlabs' Electron with Widevine, package.json's engines.electron) for Linux,
//    checked against the release's SHASUMS256.txt
// 2. Bifrost put together on it (tools/assemble.cjs, layout 'linux'), with its own VPN helper
//    (assets/bin/bifrost-vpn-linux-<arch>, built by the workflow) and Electron's fuses set as in the portable
//    builds (Linux builds aren't signed for Widevine: no signature to keep)
// 3. into <out>: Bifrost-<v>-linux-<arch>.tar.gz (a Bifrost folder), Bifrost-<v>-<x86_64|aarch64>.AppImage
//    (needs mksquashfs, and AppImage's type2 runtime: --appimage-runtime, or downloaded at the version below
//    and checked), Bifrost-<v>-linux-app.zip (Bifrost's own files, both helpers: the update when only
//    those change) and linux.json (their part of latest.json)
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
const OUT = path.resolve(ROOT, args.out || 'dist/linux');
const CACHE = path.resolve(args.cache || path.join(os.homedir(), 'cache'));
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'bifrost-linux-'));
const ARCHES = String(args.arch || 'x64,arm64').split(',').filter((a) => a === 'x64' || a === 'arm64');
const MACHINE = { x64: 'x86_64', arm64: 'aarch64' };
const log = (m) => console.log('[release-linux] ' + m);

// AppImage's runtime (the ELF that mounts the AppImage's squashfs and runs AppRun), a dated release of
// github.com/AppImage/type2-runtime: static, so it needs no libfuse2 (only fusermount, from fuse3).
const APPIMAGE_RUNTIME = {
  tag: '20251108',
  sha256: {
    x86_64: '2fca8b443c92510f1483a883f60061ad09b46b978b2631c807cd873a47ec260d',
    aarch64: '00cbdfcf917cc6c0ff6d3347d59e0ca1f7f45a6df1a428a0d6d8a78664d87444',
  },
};

const castlabs = /\+wvcus$/.test(RUNTIME);
const base = castlabs
  ? `https://github.com/castlabs/electron-releases/releases/download/v${encodeURIComponent(RUNTIME)}/`
  : `https://github.com/electron/electron/releases/download/v${RUNTIME}/`;
const zipName = (arch) => `electron-v${RUNTIME}-linux-${arch}.zip`;
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const describe = (file) => ({ file: path.basename(file), size: fs.statSync(file).size, sha256: sha256(file) });

function fetchTo(url, file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  execFileSync('curl', ['-sSfL', '--retry', '3', '-o', file + '.part', url], { stdio: 'inherit' });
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
  // (unzip keeps the programs' execute permission)
  execFileSync('unzip', ['-q', '-o', zip, '-d', dir]);
  return dir;
}

// ------------------------------------------------------------------ 2. assemble
function assemble(arch, rt) {
  const out = path.join(WORK, 'build-' + arch, 'Bifrost');
  A.assemble({ runtime: rt, app: ROOT, out, layout: 'linux', log: () => {} });
  const bin = path.join(out, 'resources', 'app', 'assets', 'bin');
  // Linux builds have their own VPN helper only (not Windows' .exe, nor the other architecture's), nor the
  // touchpad watcher (Windows').
  for (const f of fs.existsSync(bin) ? fs.readdirSync(bin) : []) {
    if (f === `bifrost-vpn-linux-${arch}`) { fs.chmodSync(path.join(bin, f), 0o755); continue; }
    if (/^bifrost-vpn|^touchpad|\.exe$/i.test(f)) fs.rmSync(path.join(bin, f), { force: true });
  }
  if (!fs.existsSync(path.join(bin, `bifrost-vpn-linux-${arch}`))) log(`(no VPN helper for linux-${arch} in assets/bin: this build has no VPN)`);
  for (const f of ['bifrost', 'chrome-sandbox', 'chrome_crashpad_handler']) if (fs.existsSync(path.join(out, f))) fs.chmodSync(path.join(out, f), 0o755);
  log(`linux-${arch}: assembled`);
  return out;
}

// ------------------------------------------------------------------ 3. package
const tarGz = (folder, file) => {
  fs.rmSync(file, { force: true });
  execFileSync('tar', ['--owner=0', '--group=0', '--numeric-owner', '--sort=name', '-I', 'gzip -9', '-cf', file, '-C', path.dirname(folder), path.basename(folder)]);
  return file;
};

function desktopFile() {
  return `[Desktop Entry]
Version=1.0
Type=Application
Name=Bifrost
GenericName=Web Browser
Comment=A fast, keyboard-first browser
Exec=bifrost %U
Icon=bifrost
Terminal=false
Categories=Network;WebBrowser;
MimeType=text/html;text/xml;application/xhtml+xml;x-scheme-handler/http;x-scheme-handler/https;application/pdf;
StartupWMClass=Bifrost
X-AppImage-Version=${VERSION}
`;
}

function appImageRuntime(machine) {
  if (args['appimage-runtime']) return path.join(path.resolve(args['appimage-runtime']), 'runtime-' + machine);
  const file = path.join(CACHE, `appimage-runtime-${APPIMAGE_RUNTIME.tag}-${machine}`);
  if (!fs.existsSync(file)) fetchTo(`https://github.com/AppImage/type2-runtime/releases/download/${APPIMAGE_RUNTIME.tag}/runtime-${machine}`, file);
  const got = sha256(file);
  const want = APPIMAGE_RUNTIME.sha256[machine];
  if (got !== want) { fs.rmSync(file, { force: true }); throw new Error(`AppImage runtime-${machine} doesn't match its checksum (${got})`); }
  log(`AppImage runtime-${machine} ${APPIMAGE_RUNTIME.tag}: ${got}`);
  return file;
}

function appImage(arch, folder) {
  const machine = MACHINE[arch];
  const dir = path.join(WORK, 'appdir-' + arch);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.cpSync(folder, dir, { recursive: true, preserveTimestamps: true });
  fs.copyFileSync(path.join(ROOT, 'tools', 'linux', 'AppRun'), path.join(dir, 'AppRun'));
  fs.chmodSync(path.join(dir, 'AppRun'), 0o755);
  fs.writeFileSync(path.join(dir, 'bifrost.desktop'), desktopFile());
  fs.copyFileSync(path.join(ROOT, 'assets', 'icons', 'icon-256.png'), path.join(dir, 'bifrost.png'));
  fs.symlinkSync('bifrost.png', path.join(dir, '.DirIcon'));
  for (const s of [16, 24, 32, 48, 64, 128, 256, 512]) {
    const to = path.join(dir, 'usr', 'share', 'icons', 'hicolor', `${s}x${s}`, 'apps');
    fs.mkdirSync(to, { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'assets', 'icons', `icon-${s}.png`), path.join(to, 'bifrost.png'));
  }
  const fsImage = path.join(WORK, `appimage-${arch}.squashfs`);
  execFileSync('mksquashfs', [dir, fsImage, '-root-owned', '-noappend', '-comp', 'zstd', '-Xcompression-level', '19', '-quiet'], { stdio: 'inherit' });
  const file = path.join(OUT, `Bifrost-${VERSION}-${machine}.AppImage`);
  fs.writeFileSync(file, Buffer.concat([fs.readFileSync(appImageRuntime(machine)), fs.readFileSync(fsImage)]));
  fs.chmodSync(file, 0o755);
  return file;
}

function appZip(folders) {
  // (both helpers: one update for both builds, each uses its own)
  const app = path.join(WORK, 'app');
  fs.cpSync(path.join(folders[ARCHES[0]], 'resources', 'app'), app, { recursive: true });
  for (const arch of ARCHES) {
    const h = path.join(folders[arch], 'resources', 'app', 'assets', 'bin', `bifrost-vpn-linux-${arch}`);
    if (fs.existsSync(h)) fs.copyFileSync(h, path.join(app, 'assets', 'bin', `bifrost-vpn-linux-${arch}`));
  }
  const file = path.join(OUT, `Bifrost-${VERSION}-linux-app.zip`);
  fs.rmSync(file, { force: true });
  const fd = fs.openSync(file, 'w');
  try { A.writeZip(fd, app, { level: 9 }); } finally { fs.closeSync(fd); }
  return file;
}

try {
  log(`Bifrost ${VERSION} for Linux (${ARCHES.join(', ')}) on Electron ${RUNTIME}`);
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const part = { runtime: RUNTIME };
  const folders = {};
  for (const arch of ARCHES) {
    folders[arch] = assemble(arch, runtime(arch));
    const entry = { tar: describe(tarGz(folders[arch], path.join(OUT, `Bifrost-${VERSION}-linux-${arch}.tar.gz`))) };
    if (!args['no-appimage']) entry.appimage = describe(appImage(arch, folders[arch]));
    part['linux-' + arch] = entry;
    log(`linux-${arch}: packaged`);
  }
  part.linuxApp = describe(appZip(folders));
  fs.writeFileSync(path.join(OUT, 'linux.json'), JSON.stringify(part, null, 2) + '\n');
  for (const f of fs.readdirSync(OUT)) log(`${f}  ${(fs.statSync(path.join(OUT, f)).size / 1048576).toFixed(1)} MB`);
} catch (e) {
  console.error('[release-linux] failed: ' + (e && e.stack || e));
  process.exitCode = 1;
} finally {
  if (!args.keep) fs.rmSync(WORK, { recursive: true, force: true });
  else log('work folder kept: ' + WORK);
}
