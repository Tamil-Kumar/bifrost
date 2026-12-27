'use strict';
// What Catppuccin for every site reads of a site's big stylesheets (preload/recolor.js irCached), and what the site's
// colors become (recall there), kept for the site's next pages: YouTube's 22,000 rules take a page a quarter of a second to
// read. The caller's key starts with the asking page's site, which the page can't choose, so a page only finds what its own
// site's pages kept. In memory, and as files in the profile's Readings for the first page after Bifrost starts: 400 at most
// and 40 MB in either, the ones not used for longest going first. The files are under this Bifrost's version (another one may
// read a stylesheet differently), a private window's pages are never in them, and they go when cached files are cleared
// (clear-data.js).
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const COUNT = 400, BYTES = 40e6, ONE = 8e6;

class Readings {
  constructor(dir, version) {
    this.root = dir;
    this.dir = path.join(dir, String(version || '0'));
    this.list = new Map();   // key -> { text, size: its stylesheet's file's }, the one used last at the end
    this.bytes = 0;
    this.work = Promise.resolve();   // (files are written, and cleared, one after another)
  }

  file(key) { return path.join(this.dir, crypto.createHash('sha1').update(key).digest('hex').slice(0, 24)); }

  // [the size of the file it was read from, what was read], or null. files: false for a private window's page.
  get(key, files = true) {
    let e = this.list.get(key);
    if (!e && files) {
      e = this.fromFile(key);
      if (e) this.bytes += e.text.length;
    }
    if (!e) return null;
    this.list.delete(key);
    this.list.set(key, e);
    this.trim();
    return [e.size, e.text];
  }

  // (the page waits for it: a file that isn't there is found out about in some hundredths of a millisecond)
  fromFile(key) {
    const file = this.file(key);
    let all = '';
    try { all = fs.readFileSync(file, 'utf8'); } catch { return null; }
    const at = all.indexOf('\n');
    try {
      const [k, size] = JSON.parse(all.slice(0, at));
      if (k !== key) return null;
      const now = new Date();
      fs.utimes(file, now, now, () => {});
      return { text: all.slice(at + 1), size: Number(size) || 0 };
    } catch { return null; }
  }

  put(key, text, size, files = true) {
    if (text.length > ONE) return;
    const was = this.list.get(key);
    if (was) { this.list.delete(key); this.bytes -= was.text.length; }
    this.list.set(key, { text, size });
    this.bytes += text.length;
    this.trim();
    if (files) this.queue(async () => {
      const file = this.file(key), tmp = file + '.tmp';
      await fs.promises.mkdir(this.dir, { recursive: true });
      await fs.promises.writeFile(tmp, JSON.stringify([key, size]) + '\n' + text);
      await fs.promises.rename(tmp, file);
    });
  }

  trim() {
    for (const [k, e] of this.list) {
      if (this.list.size <= COUNT && this.bytes <= BYTES) break;
      this.list.delete(k);
      this.bytes -= e.text.length;
    }
  }

  queue(job) { return (this.work = this.work.then(job).catch(() => { /* a full disk, a locked file: read again next time */ })); }

  // Once a start: another version's files, and what's over the limits, go.
  tidy() {
    return this.queue(async () => {
      for (const d of await fs.promises.readdir(this.root)) if (d !== path.basename(this.dir)) await fs.promises.rm(path.join(this.root, d), { recursive: true, force: true });
      const all = [];
      for (const f of await fs.promises.readdir(this.dir)) {
        const file = path.join(this.dir, f), st = await fs.promises.stat(file);
        if (f.endsWith('.tmp')) await fs.promises.rm(file, { force: true });   // (one that was being written as Bifrost went)
        else all.push({ file, at: st.mtimeMs, size: st.size });
      }
      all.sort((a, b) => b.at - a.at);
      let bytes = 0;
      for (const [i, e] of all.entries()) { bytes += e.size; if (i >= COUNT || bytes > BYTES) await fs.promises.rm(e.file, { force: true }); }
    });
  }

  clear() {
    this.list.clear();
    this.bytes = 0;
    return this.queue(() => fs.promises.rm(this.root, { recursive: true, force: true }));
  }
}

module.exports = { Readings };
