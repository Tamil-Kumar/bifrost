'use strict';
// Performance profiles on the main side: switches that need a restart, background throttling for tabs,
// and the memory readout in Settings. (The UI handles tab sleeping, animations and visual effects.)
const { app, webContents } = require('electron');
const { perf } = require('../shared/defaults');
const ctx = require('./context');

function current() { return perf({ performance: ctx.settings.get('performance') }); }

// Before app 'ready': Chromium switches that only apply at startup.
function applyStartupSwitches(settings) {
  const p = perf({ performance: settings.get('performance') });
  if (p.rendererLimit > 0) app.commandLine.appendSwitch('renderer-process-limit', String(Math.max(2, Math.min(64, p.rendererLimit))));
  if (!p.backgroundThrottling) {
    // Full speed for background tabs: timers and rendering aren't slowed down.
    app.commandLine.appendSwitch('disable-background-timer-throttling');
    app.commandLine.appendSwitch('disable-renderer-backgrounding');
    app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
  }
  return p;
}

// Applies background throttling to every open tab (new tabs get it from their web preferences).
function applyToTabs() {
  const p = current();
  for (const wc of webContents.getAllWebContents()) {
    if (wc.isDestroyed() || wc.getType() !== 'webview') continue;
    try { wc.setBackgroundThrottling(!!p.backgroundThrottling); } catch { /* gone */ }
  }
}

// What Bifrost is using right now, by kind of process (working set, in MB).
function usage() {
  const kinds = { browser: 0, tabs: 0, gpu: 0, other: 0 };
  let total = 0, procs = 0;
  for (const m of app.getAppMetrics()) {
    const mb = ((m.memory && m.memory.workingSetSize) || 0) / 1024;
    total += mb;
    procs++;
    if (m.type === 'Browser') kinds.browser += mb;
    else if (m.type === 'Tab') kinds.tabs += mb;
    else if (m.type === 'GPU') kinds.gpu += mb;
    else kinds.other += mb;
  }
  const round = (x) => Math.round(x);
  return { total: round(total), processes: procs, browser: round(kinds.browser), tabs: round(kinds.tabs), gpu: round(kinds.gpu), other: round(kinds.other), profile: ctx.settings.get('performance.profile') };
}

// Whether a graphics card draws Bifrost's windows. In a virtual machine without one, with a driver Chromium won't use
// or with "Use hardware acceleration" off, the processor draws them, and lights that keep moving would take it from
// the pages: they hold still there (ui/js/theme.js applyGlow). Chromium has looked a moment after Bifrost starts; till
// then there's one. (Automated tests run without one, as if there were: unless they ask, BIFROST_NO_CARD=1.)
let looked = false;
function cardDraws() {
  if (process.env.BIFROST_TEST === '1') return process.env.BIFROST_NO_CARD !== '1';
  if (!looked) return true;
  try { return /^enabled/.test(String(app.getGPUFeatureStatus().gpu_compositing || 'enabled')); } catch { return true; }
}
// (tell(on): it has looked, or it's changed: a driver that crashed too often, say)
function watchCard(tell) {
  let said = true;
  app.on('gpu-info-update', () => { looked = true; const now = cardDraws(); if (now !== said) { said = now; tell(now); } });
}

module.exports = { cardDraws, watchCard, current, applyStartupSwitches, applyToTabs, usage };
