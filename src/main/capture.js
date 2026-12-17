'use strict';
// A picture of a tab (webContents.capturePage), asked for again once when Chromium's compositor drops the request.
// With nothing moving in the window it now and then answers "UnknownVizError" (the part of the page it was to copy
// replaced before it was drawn: the page resized by a pixel as its frame changed, say), where the same request a
// moment later works. "Match the page", dark mode's looks at pictures and tab previews all ask for pictures.
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function capture(wc, rect) {
  for (let tries = 0; ; tries++) {
    try { return await (rect ? wc.capturePage(rect) : wc.capturePage()); } catch (e) {
      if (tries >= 2 || !wc || wc.isDestroyed()) throw e;
      await sleep(120 * (tries + 1));
    }
  }
}

module.exports = { capture };
