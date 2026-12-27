// Sends files over the home network, with nothing going through the internet.
// Phones: a one-time web address shown as a code to scan. Computers: another Mote that was paired once, encrypted end to end.
import http from 'node:http'; import net from 'node:net'; import dgram from 'node:dgram'; import os from 'node:os'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import QRCode from 'qrcode';
import { Friendly, niceSize } from './util.js';
const PORT = 47811, MAGIC = 'mote1', CHUNK = 1 << 18;
export function address() {
  const bad = /vethernet|virtual|vmware|vbox|docker|wsl|hyper-v|loopback|tailscale|zerotier|vpn|tun|tap|utun|bridge|awdl|llw/i, all = Object.entries(os.networkInterfaces()).flatMap(([n, l]) => l.filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).map((a) => ({ n, a: a.address, s: (bad.test(n) ? -10 : 0) + (/^192\.168\./.test(a.address) ? 3 : /^10\./.test(a.address) ? 2 : 1) + (/wi-?fi|wlan|en0/i.test(n) ? 1 : 0) }))).sort((x, y) => y.s - x.s);
  return all[0]?.s > -5 ? all[0].a : null;
}
const clean = (n) => (path.basename(String(n).replace(/\\/g, '/')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '').replace(/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i, '_$1$2').slice(-180) || 'file');
export function freeName(dir, n) { n = clean(n); const e = path.extname(n), b = n.slice(0, n.length - e.length); let p = path.join(dir, n); for (let i = 2; fs.existsSync(p) || fs.existsSync(`${p}.part`); i++) p = path.join(dir, `${b} ${i}${e}`); return p; }
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ---------- Phones ----------
let phone = null;
export const stopPhone = () => { const p = phone; phone = null; if (p) { clearTimeout(p.t); p.s.close(); p.s.closeAllConnections?.(); p.end?.(); } };
const page = (body) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mote</title><style>:root{color-scheme:light dark}body{font:17px/1.4 -apple-system,system-ui,sans-serif;max-width:480px;margin:0 auto;padding:32px 20px}h1{font-size:26px;letter-spacing:-.02em;margin:0 0 20px}a.f,label{display:flex;justify-content:space-between;gap:16px;padding:16px;border-radius:14px;background:#8881;color:inherit;text-decoration:none;margin:0 0 10px;overflow-wrap:anywhere}a.f span,p{color:#888;flex:none}label{justify-content:center;background:#0a7aff;color:#fff;font-weight:600}input{display:none}</style>${body}`;
export async function toPhone({ files = [], inbox = null, host, onGot = () => {}, onSent = () => {} }) {
  stopPhone(); const ip = host ?? address(); if (!ip) throw new Friendly('Connect this computer to Wi-Fi first. The phone has to be on the same one.');
  const key = crypto.randomBytes(12).toString('base64url'), list = files.map((f, i) => ({ i, f, n: path.basename(f), z: fs.statSync(f).size }));
  const s = http.createServer(async (q, r) => {
    const u = new URL(q.url, 'http://x').pathname.split('/').filter(Boolean); r.setHeader('X-Content-Type-Options', 'nosniff'); r.setHeader('Referrer-Policy', 'no-referrer'); r.setHeader('Cache-Control', 'no-store');
    if (u[0] !== key) { r.writeHead(404); return r.end(); } touch();
    try {
      if (q.method === 'GET' && u.length === 1) { r.setHeader('Content-Type', 'text/html; charset=utf-8'); return r.end(page(inbox ? `<h1>Send to your computer</h1><label>Choose files<input type="file" multiple></label><div id="l"></div><script>const l=document.getElementById('l');document.querySelector('input').onchange=async e=>{for(const f of e.target.files){const p=document.createElement('p');p.textContent=f.name+': sending';l.append(p);try{const r=await fetch(location.pathname.replace(/\\/$/,'')+'/up/'+encodeURIComponent(f.name),{method:'POST',body:f});p.textContent=f.name+(r.ok?': sent':': did not arrive')}catch{p.textContent=f.name+': did not arrive'}}}</script>` : `<h1>From your computer</h1>${list.map((x) => `<a class="f" href="/${key}/get/${x.i}/${encodeURIComponent(x.n)}" download>${esc(x.n)}<span>${niceSize(x.z)}</span></a>`).join('')}`)); }
      if (q.method === 'GET' && u[1] === 'get' && list[u[2]]) {
        const x = list[u[2]], m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range ?? ''), a = m ? +m[1] : 0, b = m && m[2] ? Math.min(+m[2], x.z - 1) : x.z - 1; if (m && a >= x.z) { r.writeHead(416); return r.end(); }
        r.writeHead(m ? 206 : 200, { 'Content-Type': 'application/octet-stream', 'Content-Length': Math.max(0, b - a + 1), 'Accept-Ranges': 'bytes', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(x.n)}`, ...(m ? { 'Content-Range': `bytes ${a}-${b}/${x.z}` } : {}) });
        if (x.z) await pipeline(fs.createReadStream(x.f, { start: a, end: b }), r); else r.end(); if (b === x.z - 1) onSent(x.n); return;
      }
      if (q.method === 'POST' && u[1] === 'up' && inbox) { const p = freeName(inbox, decodeURIComponent(u[2] ?? 'file')); try { await pipeline(q, fs.createWriteStream(`${p}.part`)); fs.renameSync(`${p}.part`, p); } catch (e) { fs.rmSync(`${p}.part`, { force: true }); throw e; } r.end('ok'); return onGot(p); }
      r.writeHead(404); r.end();
    } catch (e) { if (!r.headersSent) r.writeHead(500); r.end(); }
  });
  s.requestTimeout = 0; await new Promise((ok, no) => { s.once('error', no); s.listen(0, host ?? '0.0.0.0', ok); });
  const url = `http://${ip}:${s.address().port}/${key}`, me = phone = { s, t: null }; const touch = () => { clearTimeout(me.t); me.t = setTimeout(() => { if (phone === me) stopPhone(); }, 600e3); }; touch();
  return { url, qr: await QRCode.toString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' }) };
}

// ---------- Another computer with Mote ----------
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from({ length: 12 }, () => ABC[crypto.randomInt(ABC.length)]).join('').replace(/(.{4})(?=.)/g, '$1-');
const tidy = (c) => String(c).toUpperCase().replace(/[^A-Z0-9]/g, '');
export const goodCode = (c) => tidy(c).length === 12;
const secrets = new Map(); const secret = (c) => { c = tidy(c); if (!secrets.has(c)) secrets.set(c, crypto.scryptSync(c, 'mote-pair-v1', 32, { N: 1 << 15, maxmem: 1 << 26 })); return secrets.get(c); };
const keyFor = (code, salt, dir) => Buffer.from(crypto.hkdfSync('sha256', secret(code), salt, `mote ${dir}`, 32));
const tag = (code, nonce) => crypto.createHmac('sha256', secret(code)).update(`find ${nonce}`).digest('hex').slice(0, 24);
const iv = (n) => { const b = Buffer.alloc(12); b.writeUInt32BE(n, 8); return b; };
// Frames: [4 bytes length][encrypted data][16 bytes check]. Numbered, so nothing can be dropped, repeated or swapped unnoticed.
function sealer(key) { let n = 0; return (d) => { const c = crypto.createCipheriv('aes-256-gcm', key, iv(n++)), e = Buffer.concat([c.update(d), c.final(), c.getAuthTag()]), h = Buffer.alloc(4); h.writeUInt32BE(e.length); return Buffer.concat([h, e]); }; }
async function* frames(sock, key) {
  let b = Buffer.alloc(0), n = 0; for await (const d of sock) { b = b.length ? Buffer.concat([b, d]) : d; while (b.length >= 4) { const l = b.readUInt32BE(0); if (l > CHUNK + 1024 || l < 16) throw new Error('Bad data'); if (b.length < 4 + l) break; const e = b.subarray(4, 4 + l), c = crypto.createDecipheriv('aes-256-gcm', key, iv(n++)); c.setAuthTag(e.subarray(l - 16)); yield Buffer.concat([c.update(e.subarray(0, l - 16)), c.final()]); b = b.subarray(4 + l); } }
}
let listening = null;
export async function receive({ code, name = os.hostname(), dir, onFiles = () => {}, port = PORT, host = '0.0.0.0' }) {
  stopReceive(); const used = new Set();
  const s = net.createServer((sock) => {
    sock.setTimeout(30000, () => sock.destroy()); sock.on('error', () => {}); const made = []; let part = null, done = false, w = null;
    (async () => {
      const nonce = crypto.randomBytes(16); sock.write(nonce);   // fresh each time, so an old recording cannot be played back
      const salt = await new Promise((ok, no) => { sock.once('readable', function f() { const x = sock.read(16); if (x) ok(x); else sock.once('readable', f); }); sock.once('close', () => no(new Error('closed'))); });
      const all = Buffer.concat([nonce, salt]), seal = sealer(keyFor(code, all, 'back')); let head = null, i = -1, left = 0;
      const nextFile = async () => { while (true) { if (w) { await new Promise((ok, no) => w.end((e) => (e ? no(e) : ok()))); fs.renameSync(`${part}.part`, part); made.push(part); part = null; w = null; } if (++i >= head.files.length) return; part = freeName(dir, head.files[i].name); left = head.files[i].size; w = fs.createWriteStream(`${part}.part`); w.on('error', () => sock.destroy()); if (left) return; } };
      for await (const f of frames(sock, keyFor(code, all, 'to'))) {
        if (!head) { head = JSON.parse(f); if (!Array.isArray(head.files) || head.files.length > 5000 || head.files.some((x) => !(x.size >= 0))) throw new Error('Bad list'); const st = fs.statfsSync(dir); if (head.files.reduce((a, x) => a + x.size, 0) > st.bavail * st.bsize) { sock.end(seal(Buffer.from('full'))); return; } sock.write(seal(Buffer.from('ok'))); await nextFile(); }
        else { if (!w || f.length > left) throw new Error('Bad size'); left -= f.length; if (!w.write(f)) await new Promise((r) => w.once('drain', r)); if (!left) await nextFile(); }
        if (i >= head.files.length) { done = true; sock.end(seal(Buffer.from('done'))); onFiles({ from: String(head.from).slice(0, 60), files: made }); return; }
      }
    })().catch(() => sock.destroy()).finally(async () => { if (w) await new Promise((r) => { w.once('close', r); w.destroy(); setTimeout(r, 2000); });   // Windows cannot delete a file that is still open
      if (part) fs.rmSync(`${part}.part`, { force: true, maxRetries: 5, retryDelay: 100 }); if (!done) for (const m of made) fs.rmSync(m, { force: true }); });
  });
  await new Promise((ok, no) => { s.once('error', no); s.listen(port, host, ok); }); s.on('error', () => {});
  // Answers "is anyone there" only when the question proves it knows the code.
  const u = dgram.createSocket({ type: 'udp4', reuseAddr: true }); u.on('error', (e) => console.error('find', e.message));
  u.on('message', (m, r) => { try { const q = JSON.parse(m); if (q.m === MAGIC && q.ask && !used.has(q.ask) && q.tag === tag(code, q.ask)) { used.add(q.ask); if (used.size > 2000) used.clear(); u.send(JSON.stringify({ m: MAGIC, re: q.ask, name, port: s.address().port, tag: tag(code, `${q.ask} back`) }), r.port, r.address); } } catch {} });
  await new Promise((ok) => { u.bind(port ? PORT : s.address().port, host, ok); u.once('error', ok); });
  listening = { s, u, port: s.address().port }; return listening.port;
}
export function stopReceive() { if (!listening) return; listening.s.close(); try { listening.u.close(); } catch {} listening = null; }
export function findPeer({ code, port = PORT, to = null, wait = 1800 }) {
  return new Promise((ok) => {
    const u = dgram.createSocket('udp4'), ask = crypto.randomBytes(12).toString('hex'), msg = JSON.stringify({ m: MAGIC, ask, tag: tag(code, ask) }); let over = false; const end = (v) => { if (over) return; over = true; clearInterval(t); clearTimeout(e); u.close(); ok(v); };
    u.on('error', () => end(null)); u.on('message', (m, r) => { try { const a = JSON.parse(m); if (a.m === MAGIC && a.re === ask && a.tag === tag(code, `${ask} back`)) end({ name: String(a.name).slice(0, 60), host: r.address, port: a.port }); } catch {} });
    const outTo = to ? [to] : ['255.255.255.255', ...Object.values(os.networkInterfaces()).flat().filter((a) => a.family === 'IPv4' && !a.internal).map((a) => a.address.split('.').map((x, i) => (+x | (~+a.netmask.split('.')[i] & 255))).join('.'))], go = () => { for (const h of outTo) u.send(msg, port, h, () => {}); };
    let t, e; u.bind(0, () => { try { u.setBroadcast(true); } catch {} go(); }); t = setInterval(go, 500); e = setTimeout(() => end(null), wait);
  });
}
export async function toComputer({ code, peer, files, name = os.hostname(), signal, progress = () => {} }) {
  const list = files.map((f) => ({ f, name: path.basename(f), size: fs.statSync(f).size })), total = list.reduce((a, x) => a + x.size, 0) || 1; let sent = 0;
  const sock = net.connect(peer.port, peer.host); sock.setTimeout(30000, () => sock.destroy(new Error('timeout'))); const stop = () => sock.destroy(Object.assign(new Error('stopped'), { name: 'AbortError' })); signal?.addEventListener('abort', stop); let broke = null; sock.on('error', (e) => { broke = e; });
  try {
    const nonce = await new Promise((ok, no) => { sock.once('close', () => no(broke ?? new Error('closed'))); sock.once('readable', function f() { const x = sock.read(16); if (x) ok(x); else sock.once('readable', f); }); });
    const salt = crypto.randomBytes(16), all = Buffer.concat([nonce, salt]), seal = sealer(keyFor(code, all, 'to')), back = frames(sock, keyFor(code, all, 'back')); sock.write(salt);
    const put = async (d) => { if (broke) throw broke; if (sock.destroyed) throw new Error('closed'); if (!sock.write(seal(d))) await new Promise((ok, no) => { const a = () => { sock.off('close', b); ok(); }, b = () => { sock.off('drain', a); no(broke ?? new Error('closed')); }; sock.once('drain', a); sock.once('close', b); }); };
    await put(Buffer.from(JSON.stringify({ from: name, files: list.map(({ name: n, size }) => ({ name: n, size })) }))); const a = await back.next(); if (`${a.value}` === 'full') throw new Friendly('The other computer does not have enough space.'); if (`${a.value}` !== 'ok') throw new Error('refused');
    for (const x of list) { let n = 0; if (x.size) for await (const d of fs.createReadStream(x.f, { highWaterMark: CHUNK, end: x.size - 1 })) { await put(d); n += d.length; sent += d.length; progress(sent / total, `${niceSize(sent)} of ${niceSize(total)}`); } if (n !== x.size) throw new Friendly('That file changed while it was being sent. Try again.'); }
    const z = await back.next(); if (`${z.value}` !== 'done') throw new Error('unfinished'); return true;
  } catch (e) { const err = broke ?? e; if (signal?.aborted) throw Object.assign(new Error('stopped'), { name: 'AbortError' }); if (e instanceof Friendly) throw e; console.error('send', err.message); throw new Friendly('The other computer did not take the files. Check that Mote is open there and that both use the same code.'); }
  finally { signal?.removeEventListener('abort', stop); sock.destroy(); }
}
