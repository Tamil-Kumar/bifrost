// the source of what hangs: Chromium's and Electron's, at the versions this Electron has
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
const sh = (c) => { const r = spawnSync('/bin/bash', ['-c', c], { encoding: 'utf8', maxBuffer: 1 << 28 }); return (r.stdout + r.stderr).trim(); };
const E = JSON.parse(fs.readFileSync('../../package.json', 'utf8')).engines.electron.split('+')[0];
const C = sh(`ELECTRON_RUN_AS_NODE=1 ${process.env.ELECTRON} -p process.versions.chrome`).split('\n').pop(); console.log('[src]', E, C);
const get = (u, f) => { sh(`curl -sSfL -o /tmp/out/${f} "${u}"`); return fs.existsSync(`/tmp/out/${f}`) ? fs.statSync(`/tmp/out/${f}`).size : 'none'; };
const ch = (p) => console.log('[src]', p, get(`https://raw.githubusercontent.com/chromium/chromium/${C}/${p}`, p.split('/').pop()));
const el = (p) => console.log('[src]', p, get(`https://raw.githubusercontent.com/electron/electron/v${E}/${p}`, 'e-' + p.split('/').pop()));
for (const p of ['content/browser/web_contents/web_contents_impl.cc', 'content/browser/renderer_host/render_widget_host_impl.cc', 'content/app_shim_remote_cocoa/render_widget_host_view_cocoa.mm', 'ui/views/cocoa/native_widget_mac_ns_window_host.mm', 'components/remote_cocoa/app_shim/native_widget_ns_window_fullscreen_controller.mm', 'content/browser/renderer_host/render_widget_host_view_mac.mm', 'chrome/browser/ui/exclusive_access/fullscreen_controller.cc', 'chrome/browser/ui/exclusive_access/exclusive_access_manager.cc']) ch(p);
for (const p of ['shell/browser/api/electron_api_web_contents.cc', 'shell/browser/electron_api_web_contents_mac.mm', 'shell/browser/api/electron_api_web_contents_mac.mm', 'shell/browser/native_window_mac.mm', 'shell/browser/ui/cocoa/electron_ns_window.mm', 'shell/browser/ui/cocoa/electron_ns_window_delegate.mm', 'shell/browser/mac/electron_application.mm', 'shell/browser/ui/cocoa/electron_bundle_mover.mm', 'patches/chromium/.patches']) el(p);
console.log(sh(`cd /tmp && curl -sSfL -o e.tgz https://codeload.github.com/electron/electron/tar.gz/refs/tags/v${E} && tar xzf e.tgz && mkdir -p /tmp/out/patches && cp electron-*/patches/chromium/*.patch /tmp/out/patches/ && grep -ln "PreHandleKeyboardEvent\\|VKEY_ESCAPE\\|keyUp" /tmp/out/patches/*`));
process.exit(0);
