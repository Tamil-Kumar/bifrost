// A stand-in for the VPN helper (tools/vpn) in the e2e tests: the same commands and lines, a real SOCKS5
// proxy, but no tunnel: what it's asked to connect to it connects to straight (names in FAKE_VPN_MAP,
// "host=ip:port,..." , where they point), and writes down (FAKE_VPN_LOG, one JSON object a line).
//   FAKE_VPN_CTRL  a JSON file read as it starts: { silentPorts: endpoint ports it gives no handshake for (WARP's
//                  next port, tried), failRegister: the sign-up fails, seen: { "ip:port": { loc, ip } } where
//                  each endpoint puts you (WARP: US), dead: endpoints a probe gets no answer from, trouble:
//                  { "ip:port": dns | connect | mtu } endpoints pages don't get through (its connections are held;
//                  mtu: until it's run with MTU 1280), disagree: { "ip:port": { country, city } } where ipinfo puts
//                  it instead, dnsNote: endpoints whose own DNS "doesn't answer", keys: { "ip:port": key } endpoints
//                  that only answer that key (no handshake for another), silentKeys: { "ip:port": key } endpoints
//                  that send nothing back on that key (trouble silent), noPlace: endpoints no site says where of }
// The key each was run or probed with is written down too (test keys).
import net from 'node:net';
import fs from 'node:fs';
import readline from 'node:readline';

const say = (o) => process.stdout.write(JSON.stringify(o) + '\n');
const note = (o) => { if (process.env.FAKE_VPN_LOG) fs.appendFileSync(process.env.FAKE_VPN_LOG, JSON.stringify({ t: Date.now(), pid: process.pid, ...o }) + '\n'); };
const MAP = Object.fromEntries(String(process.env.FAKE_VPN_MAP || '').split(',').filter(Boolean).map((p) => p.split('=')));
const KEY = 'yAnz5TF+lXXJte14tji3zlMNq+hd2rYUIgJBgB3fBmk=';
const cmd = process.argv[2];
let ctrl = {};
try { ctrl = JSON.parse(fs.readFileSync(process.env.FAKE_VPN_CTRL, 'utf8')); } catch { /* none */ }

if (cmd === 'register') {
  note({ register: true });
  if (ctrl.failRegister) { say({ error: 'Cloudflare turned the sign-up away (429 Too Many Requests): try again later' }); process.exit(1); }
  say({ conf: `[Interface]\nPrivateKey = ${KEY}\nAddress = 172.16.0.2/32\nDNS = 1.1.1.1\nMTU = 1280\n\n[Peer]\nPublicKey = bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=\nAllowedIPs = 0.0.0.0/0, ::/0\nEndpoint = engage.cloudflareclient.com:2408\n`, id: 'fake-device', token: 'fake-token' });
  process.exit(0);
}
// Where an endpoint puts you (the helper's "seen": Cloudflare's trace page and two location services through it).
const CITY = { US: 'Ashburn', NL: 'Amsterdam', JP: 'Tokyo', CA: 'Montreal', PL: 'Warsaw' };
const seenAt = (ep) => {
  const s = (ctrl.seen && ctrl.seen[ep]) || (/cloudflareclient|^162\.159\./.test(ep) ? { ip: '104.28.0.7', loc: 'US', colo: 'IAD', warp: 'on' } : { ip: '203.0.113.9', loc: 'NL', colo: 'AMS', warp: 'off' });
  const other = ctrl.disagree && ctrl.disagree[ep];
  return { warp: 'off', ...s, org: 'Example Hosting', places: [{ by: 'GeoJS', country: s.loc, city: CITY[s.loc] || '' }, other ? { by: 'ipinfo', ...other } : { by: 'ipinfo', country: s.loc, city: CITY[s.loc] || '' }] };
};
const TROUBLE = { dns: 'names can’t be looked up through it', connect: 'nothing gets through it: connections to sites time out', mtu: 'connections open, but big packets don’t come back through it', silent: 'the server takes the connection but sends nothing back through it' };
const keyOf = (conf) => (/^\s*PrivateKey\s*=\s*(\S+)/mi.exec(conf) || [])[1] || '';
// (a key an endpoint doesn't answer: ctrl.keys)
const refused = (ep, key) => !!(ctrl.keys && ctrl.keys[ep] && ctrl.keys[ep] !== key);
const placeless = (ep) => ({ ip: '', loc: '', colo: '', warp: '', places: [] });
let broken = false; // (pages don't get through: connections held)
if (cmd === 'probe') {
  const rl = readline.createInterface({ input: process.stdin });
  rl.once('line', (l) => {
    const conf = JSON.parse(l).conf;
    const ep = (/^\s*Endpoint\s*=\s*(\S+)/mi.exec(conf) || [])[1] || '';
    note({ probe: ep, key: keyOf(conf) });
    if ((ctrl.dead || []).includes(ep) || refused(ep, keyOf(conf))) { say({ error: `no answer from ${ep}` }); process.exit(1); }
    const kind = ctrl.trouble && ctrl.trouble[ep];
    setTimeout(() => { say(kind ? { trouble: { kind, detail: TROUBLE[kind] }, ms: 41, endpoint: ep } : { seen: seenAt(ep), ms: 41, endpoint: ep }); process.exit(0); }, 150);
  });
} else if (cmd === 'unregister') {
  const rl = readline.createInterface({ input: process.stdin });
  rl.once('line', (l) => { note({ unregister: JSON.parse(l).id }); say({ ok: true }); process.exit(0); });
} else if (cmd === 'run') {
  const at = process.argv[3] === '--listen' ? process.argv[4] : '127.0.0.1:0';
  const [host, port] = at.split(':');
  const server = net.createServer((c) => socks(c));
  server.listen(Number(port), host, () => {
    say({ listening: `${host}:${server.address().port}` });
    const rl = readline.createInterface({ input: process.stdin });
    let got = false;
    rl.on('line', (l) => {
      if (got) return;
      got = true;
      const input = JSON.parse(l);
      const conf = input.conf;
      const ep = (/^\s*Endpoint\s*=\s*(\S+)/mi.exec(conf) || [])[1] || '';
      const mtu = Number(input.mtu) || Number((/^\s*MTU\s*=\s*(\d+)/mi.exec(conf) || [])[1]) || 1280;
      note({ run: ep, listen: `${host}:${server.address().port}`, mtu, key: keyOf(conf) });
      say({ socks: `${host}:${server.address().port}`, endpoint: ep.replace(/^engage\.cloudflareclient\.com/, '162.159.192.1'), mtu });
      const quiet = (ctrl.silentPorts || []).map(String).includes(ep.split(':').pop()) || refused(ep, keyOf(conf));
      const kind = (ctrl.trouble && ctrl.trouble[ep]) || (ctrl.silentKeys && ctrl.silentKeys[ep] === keyOf(conf) ? 'silent' : '');
      broken = !!kind && !(kind === 'mtu' && mtu <= 1280);
      let rx = 0, tx = 0, told = false;
      setInterval(() => {
        say({ handshake: quiet ? 0 : Math.floor(Date.now() / 1000), rx: (rx += 1200), tx: (tx += 400) });
        if (!quiet && !told) {
          told = true;
          if (broken) { say({ trouble: { kind, detail: TROUBLE[kind] } }); return; }
          if ((ctrl.dnsNote || []).includes(ep)) say({ dns: '1.1.1.1, 9.9.9.9', detail: 'its own DNS server (10.2.0.1) doesn’t answer' });
          say({ seen: (ctrl.noPlace || []).includes(ep) ? placeless(ep) : seenAt(ep) });
        }
      }, 700);
    });
    rl.on('close', () => process.exit(0));
  });
  server.on('error', (e) => { say({ error: 'the proxy: ' + e.message }); process.exit(1); });
}

function socks(c) {
  let buf = Buffer.alloc(0);
  let stage = 0;
  c.on('error', () => {});
  c.on('data', function onData(d) {
    buf = Buffer.concat([buf, d]);
    if (stage === 0) {
      if (buf.length < 2 || buf.length < 2 + buf[1]) return;
      buf = buf.subarray(2 + buf[1]);
      c.write(Buffer.from([5, 0]));
      stage = 1;
    }
    if (stage === 1) {
      if (buf.length < 5) return;
      let host, off;
      if (buf[3] === 1) { if (buf.length < 10) return; host = [...buf.subarray(4, 8)].join('.'); off = 8; }
      else if (buf[3] === 3) { const n = buf[4]; if (buf.length < 5 + n + 2) return; host = buf.subarray(5, 5 + n).toString(); off = 5 + n; }
      else { c.end(Buffer.from([5, 8, 0, 1, 0, 0, 0, 0, 0, 0])); return; }
      const port = buf.readUInt16BE(off);
      const rest = buf.subarray(off + 2);
      stage = 2;
      c.removeListener('data', onData);
      note({ connect: `${host}:${port}`, held: broken || undefined });
      if (broken) return; // (pages don't get through: held, never answered)
      const to = MAP[host] || `${host}:${port}`;
      const [th, tp] = to.split(':');
      const r = net.connect(Number(tp), th, () => {
        c.write(Buffer.from([5, 0, 0, 1, 0, 0, 0, 0, 0, 0]));
        if (rest.length) r.write(rest);
        c.pipe(r); r.pipe(c);
      });
      r.on('error', () => { try { c.end(Buffer.from([5, 5, 0, 1, 0, 0, 0, 0, 0, 0])); } catch { /* gone */ } });
    }
  });
}
