// The picture behind the installer's window (tools/mac/dmg.py): tools/mac/dmg.png and dmg@2x.png, 660×440 points.
//
//     node tools/mac/make-picture.mjs
//
// A bifrost, the bridge of light, from Bifrost's icon over to your Applications folder. Finder draws the two icons and their
// names itself, the names in black or white as your Mac is light or dark: they're on plates of a shade either can be read
// on. Needs sharp, and the Inter font for the words.
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let sharp;
try { sharp = require('sharp'); } catch { sharp = require('/opt/npm-tools/node_modules/sharp'); }
const HERE = path.dirname(fileURLToPath(import.meta.url));

const W = 660, H = 440, A = { x: 160, y: 196 }, B = { x: 500, y: 196 };   // (where dmg.py puts the icons)
const LIGHT = ['#f38ba8', '#fab387', '#f9e2af', '#a6e3a1', '#89dceb', '#89b4fa', '#cba6f7'];
const plate = ({ x, y }) => `<rect x="${x - 82}" y="${y - 76}" width="164" height="172" rx="26" fill="url(#plate)"/><rect x="${x - 81.5}" y="${y - 75.5}" width="163" height="171" rx="25.5" fill="none" stroke="#fff" stroke-opacity=".16"/>`;
// (one arch for each color, side by side, from behind one plate to behind the other)
const arch = (i) => { const d = (i - 3) * 5.4; return `M ${A.x + 34 + d} 150 C ${A.x + 34 + d} ${26 + d}, ${B.x - 34 - d} ${26 + d}, ${B.x - 34 - d} 150`; };
const words = (y, size, weight, fill, text) => `<text x="${W / 2}" y="${y}" text-anchor="middle" font-family="Inter" font-size="${size}" font-weight="${weight}" fill="${fill}">${text}</text>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#11111b"/><stop offset=".62" stop-color="#1e1e2e"/><stop offset="1" stop-color="#2b2942"/></linearGradient>
    <radialGradient id="glow" cx=".5" cy=".12" r=".55"><stop offset="0" stop-color="#cba6f7" stop-opacity=".20"/><stop offset="1" stop-color="#cba6f7" stop-opacity="0"/></radialGradient>
    <linearGradient id="plate" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7d7bab"/><stop offset=".72" stop-color="#6f6d9b"/><stop offset="1" stop-color="#69678f"/></linearGradient>
    <filter id="soft" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="9"/></filter>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#sky)"/>
  <rect width="${W}" height="${H}" fill="url(#glow)"/>
  <g fill="none" stroke-width="5.6">
    <g filter="url(#soft)" opacity=".5">${LIGHT.map((c, i) => `<path d="${arch(i)}" stroke="${c}"/>`).join('')}</g>
    ${LIGHT.map((c, i) => `<path d="${arch(i)}" stroke="${c}"/>`).join('')}
  </g>
  ${plate(A)}${plate(B)}
  <path d="M ${W / 2 - 9} ${A.y - 20} l 18 20 l -18 20" fill="none" stroke="#cdd6f4" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
  ${words(336, 17, 600, '#cdd6f4', 'Drag Bifrost over to Applications')}
  ${words(364, 12.5, 400, '#bac2de', 'The first time, macOS says it can’t verify Bifrost. Press Done, not Move to Trash,')}
  ${words(384, 12.5, 400, '#bac2de', 'then go to System Settings → Privacy &amp; Security and press Open Anyway.')}
</svg>`;
for (const [name, k] of [['dmg.png', 1], ['dmg@2x.png', 2]]) await sharp(Buffer.from(svg), { density: 72 * k }).resize(W * k, H * k).png({ compressionLevel: 9, palette: false }).withMetadata({ density: 72 * k }).toFile(path.join(HERE, name));
