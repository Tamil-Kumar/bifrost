// Every name Bifrost's files use is one they declare or import, or one a browser or Node has: one that isn't stops its page
// where it's used, and only there (the Downloads page, once there was a finished download in it, say).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const SELF = fileURLToPath(import.meta.url), ROOT = path.resolve(path.dirname(SELF), '..', '..');
// (Node's own parser)
if (!process.execArgv.includes('--expose-internals')) process.exit(spawnSync(process.execPath, ['--expose-internals', SELF], { stdio: 'inherit' }).status ?? 1);
const require = createRequire(import.meta.url);
const acorn = require('internal/deps/acorn/acorn/dist/acorn'), walk = require('internal/deps/acorn/acorn-walk/dist/walk');

// What a page, a worker, a preload or a file of Node's has that isn't there for every one.
const WEB = new Set(`require module exports __dirname __filename window document location history screen parent top self frames opener chrome customElements registration clients
  innerWidth innerHeight scrollX scrollY devicePixelRatio visualViewport getComputedStyle getSelection matchMedia alert confirm open close focus scrollTo scrollBy
  addEventListener removeEventListener dispatchEvent requestAnimationFrame cancelAnimationFrame requestIdleCallback cancelIdleCallback createImageBitmap
  Node NodeFilter Element HTMLElement SVGElement Document DocumentFragment ShadowRoot Text Range StaticRange Highlight DOMParser DOMRect DOMMatrix DOMMatrixReadOnly XMLSerializer
  HTMLInputElement HTMLMediaElement HTMLVideoElement HTMLIFrameElement HTMLCanvasElement CSS CSSStyleSheet CSSGroupingRule
  MutationObserver ResizeObserver IntersectionObserver KeyboardEvent MouseEvent PointerEvent WheelEvent InputEvent FocusEvent ExtendableEvent DataTransfer Clipboard
  Image ImageData OffscreenCanvas Path2D VideoFrame MediaStream MediaSession FileReader Notification Worker localStorage sessionStorage`.split(/\s+/));
const files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'vendor' ? [] : files(path.join(d, e.name))) : /\.[cm]?js$/.test(e.name) ? [path.join(d, e.name)] : []));
const bound = (p) => (!p ? [] : p.type === 'Identifier' ? [p.name] : p.type === 'ObjectPattern' ? p.properties.flatMap((q) => bound(q.value || q.argument)) : p.type === 'ArrayPattern' ? p.elements.flatMap(bound) : bound(p.left || p.argument));

function unknown(src) {
  let ast;
  try { ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module', locations: true }); } catch { ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script', locations: true, allowReturnOutsideFunction: true }); }
  const scopes = new Map(), found = [];
  const add = (node, names) => { if (!scopes.has(node)) scopes.set(node, new Set()); for (const n of names) scopes.get(node).add(n); };
  const around = (over, what) => over.slice(0, -1).reverse().find((a) => what.test(a.type)) || ast;
  const BLOCK = /^(Program|BlockStatement|StaticBlock|SwitchStatement|For\w*Statement)$|Function/, WHOLE = /^(Program|StaticBlock)$|Function/;
  walk.fullAncestor(ast, (n, _, over) => {
    if (n.type === 'VariableDeclaration') add(around(over, n.kind === 'var' ? WHOLE : BLOCK), n.declarations.flatMap((d) => bound(d.id)));
    else if (/Function/.test(n.type)) { add(n, [...n.params.flatMap(bound), 'arguments', ...bound(n.id)]); if (n.type === 'FunctionDeclaration') add(around(over, BLOCK), bound(n.id)); }
    else if (/^Class(Dec|Exp)/.test(n.type)) { add(n, bound(n.id)); add(around(over, BLOCK), bound(n.id)); }
    else if (n.type === 'CatchClause') add(n, bound(n.param));
    else if (/^Import\w*Specifier$/.test(n.type)) add(ast, [n.local.name]);
  });
  walk.fullAncestor(ast, (n, _, over) => {
    if (n.type !== 'Identifier' || n.name in globalThis || WEB.has(n.name) || over.some((a) => scopes.has(a) && scopes.get(a).has(n.name))) return;
    const up = over[over.length - 2];
    if (!(up && up.type === 'UnaryExpression' && up.operator === 'typeof')) found.push(`${n.name} (line ${n.loc.start.line})`);
  });
  return found;
}

let pass = 0, fail = 0;
function check(name, fn) { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + e.message); } }
check('the check finds one that isn’t there, and only that', () => {
  const got = unknown('import { a } from "x"; const { b, c: [d = 1, ...e] } = a; for (const i of e) { let j = i; b(j, d); } function f(g, { h }) { return arguments.length + g + h + k; } try { f(); } catch (l) { f(l); } class M { n() { return M; } } typeof o; export { f, M };');
  if (got.join() !== 'k (line 1)') throw new Error(got.join());
});
const all = files(path.join(ROOT, 'src'));
check(`no such name in any of Bifrost’s ${all.length} files`, () => {
  const bad = all.flatMap((f) => unknown(fs.readFileSync(f, 'utf8')).map((n) => `${path.relative(ROOT, f)}: ${n}`));
  if (bad.length) throw new Error(bad.join('\n      '));
});
console.log(`\nnames: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
