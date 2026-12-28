// Fetches one big file, away from the interface. It continues where it stopped, waits while a game is on, and only keeps a file that is byte for byte the right one.
import { parentPort, workerData } from 'node:worker_threads';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
const { url, to, size, sum, patience = 1000 } = workerData, part = `${to}.part`, wait = (ms) => new Promise((r) => setTimeout(r, ms));
let held = false, said = 0; parentPort.on('message', (m) => { held = m === 'hold'; });
const tell = (got, now) => { if (now || Date.now() - said > 250) { said = Date.now(); parentPort.postMessage({ got }); } };
const have = () => fs.statSync(part, { throwIfNoEntry: false })?.size ?? 0;
async function sumUp(h, n) { let at = 0; if (n) for await (const c of fs.createReadStream(part, { end: n - 1, highWaterMark: 1 << 20 })) { h.update(c); at += c.length; } return at; }
async function go() {
  let fails = 0;
  for (;;) {
    let got = have(); if (got > size) { fs.rmSync(part); got = 0; }
    let hash = createHash('sha256'); await sumUp(hash, got); tell(got, true); const from = got;
    if (got < size) {
      const ac = new AbortController(); let t; const alive = () => { clearTimeout(t); t = setTimeout(() => ac.abort(), 30000); }; let fd;
      try {
        alive(); const r = await fetch(url, { signal: ac.signal, headers: got ? { range: `bytes=${got}-` } : {} });
        if (!r.ok) throw Object.assign(new Error(`answer ${r.status}`), { gone: [401, 403, 404, 410].includes(r.status) });
        if (got && r.status !== 206) { got = 0; hash = createHash('sha256'); }   // this server cannot continue, so from the start
        fd = fs.openSync(part, got ? 'a' : 'w');
        for await (const c of r.body) { fs.writeSync(fd, c); hash.update(c); got += c.length; if (got > size) throw new Error('too long'); alive(); tell(got); while (held) { clearTimeout(t); await wait(400); } }
      } catch (e) {
        if (e.code === 'ENOSPC') throw e;
        if (got > from) fails = 0; if (e.gone || ++fails > 8) throw e; await wait(Math.min(20000, patience * 2 ** (fails - 1))); continue;
      } finally { clearTimeout(t); if (fd != null) fs.closeSync(fd); }
      if (got < size) { if (got > from) fails = 0; if (++fails > 8) throw new Error('ended early'); await wait(patience); continue; }
    }
    if (hash.digest('hex') !== sum) { fs.rmSync(part, { force: true }); throw new Error('not the right file'); }
    fs.renameSync(part, to); tell(size, true); return;
  }
}
go().then(() => parentPort.postMessage({ done: true }), (e) => parentPort.postMessage({ error: e.message, code: e.code })).then(() => parentPort.close());
