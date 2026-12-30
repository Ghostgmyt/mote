// Mote's own AI. A small free engine (llama.cpp) and one language model, fetched once when somebody first wants them. It is only in memory while it is used: a few minutes after the last word, and at once when a game starts, it is gone completely.
import { app } from 'electron';
import { spawn } from 'node:child_process'; import { Worker } from 'node:worker_threads'; import { randomBytes } from 'node:crypto'; import net from 'node:net'; import os from 'node:os'; import fs from 'node:fs'; import path from 'node:path';
import { Friendly, isWin, isMac, run } from './util.js';

const HUB = 'https://huggingface.co/unsloth', INTEL = isMac && process.arch === 'x64', REV = INTEL ? 'b13171' : 'b13758', GH = `https://github.com/ggml-org/llama.cpp/releases/download/${REV}`;   // b13171 is the last engine that was made for Macs with an Intel chip
// Each is one exact version, and only used if it is byte for byte the one that was tested.
export const FILES = {
  engine: INTEL ? { url: `${GH}/llama-${REV}-bin-macos-x64.tar.gz`, size: 12864698, sum: 'bae9cd399cb4d676a85c736edbc7c0ef4e186a5be615efd0b8d17bdaaff04b86' } : isWin ? { url: `${GH}/llama-b13758-bin-win-vulkan-x64.zip`, size: 31212932, sum: 'f868abcb3ec32af029ce12c76dda66067c9ee930f191ea5f33f76c8866365f27' } : { url: `${GH}/llama-b13758-bin-macos-arm64.tar.gz`, size: 17934585, sum: '9ed8f1516bb0840bdac44c638529d03fd37d09ed69e07a658e098b7bf9a9c7e3' },
  good: { url: `${HUB}/Qwen3-4B-Instruct-2507-GGUF/resolve/a06e946bb6b655725eafa393f4a9745d460374c9/Qwen3-4B-Instruct-2507-Q4_K_M.gguf`, size: 2497281120, sum: '3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597' },
  light: { url: `${HUB}/Qwen3.5-2B-GGUF/resolve/f6d5376be1edb4d416d56da11e5397a961aca8ae/Qwen3.5-2B-Q4_K_M.gguf`, size: 1280835840, sum: 'aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223' },
};
/** The same good model, when the Ollama app already fetched it. It is shared, not copied: it takes no extra room, and stays if Ollama is removed. */
const TWIN = { name: 'sha256-85e4a5b7b8ef0e48af0e8658f5aaab9c2324c76c1641493f4d1e25fce54b18b9', size: 2497280480 };
const EXE = isWin ? 'llama-server.exe' : 'llama-server', KEEP = /^(llama-server(\.exe|-impl\.dll)?|ggml(-base|-vulkan|-cpu-\w+)?\.dll|llama(-common)?\.dll|mtmd\.dll|libomp\.dll|lib(ggml|llama|mtmd)[\w.-]*\.dylib|LICENSE[\w-]*)$/;
const dir = () => path.join(app.getPath('userData'), 'ai'), engine = () => path.join(dir(), `engine-${REV}`), file = (k) => path.join(dir(), `${k}.gguf`), sizeOf = (f) => fs.statSync(f, { throwIfNoEntry: false })?.size;
const note = () => { try { return JSON.parse(fs.readFileSync(path.join(dir(), 'brain.json'), 'utf8')); } catch { return {}; } }, keep = (o) => { try { fs.mkdirSync(dir(), { recursive: true }); fs.writeFileSync(path.join(dir(), 'brain.json'), JSON.stringify({ ...note(), ...o })); } catch (e) { console.error('brain', e.message); } };
const twin = () => { const f = path.join(process.env.OLLAMA_MODELS || path.join(os.homedir(), '.ollama/models'), 'blobs', TWIN.name); return sizeOf(f) === TWIN.size ? f : null; };
const whole = (k) => { const n = sizeOf(file(k)); return !!n && (n === FILES[k].size || (k === 'good' && n === TWIN.size)); }, kind = () => ['good', 'light'].find(whole) ?? null, ready = () => !!sizeOf(path.join(engine(), EXE));
/** Everything it needs is here. */
export const here = () => ready() && !!kind();

let tell = () => {}, busy = () => false, getting = null, trouble = '';
/** This computer is better off with the small one: little memory, or no graphics chip that can help. */
let weak = null; async function isWeak() { if (weak == null) { const few = os.totalmem() < 9e9; if (isMac || few) weak = few || INTEL; else try { const g = await app.getGPUInfo('basic'); weak = !g.gpuDevice.some((d) => d.vendorId === 0x10de || d.vendorId === 0x1002); } catch { weak = true; } } return weak; }
export async function info() { return { here: here(), kind: kind(), share: !here() && !!twin(), weak: await isWeak(), slow: INTEL, good: FILES.good.size, light: FILES.light.size, engine: ready() ? 0 : FILES.engine.size, getting: getting && { kind: getting.kind, got: getting.got, all: getting.all, held: getting.held }, trouble }; }
const say = () => info().then((i) => tell(i)).catch(() => {});

function fetchOne(job, key, to, before) {
  return new Promise((ok, no) => {
    const f = FILES[key], w = job.w = new Worker(new URL('./fetch.js', import.meta.url), { workerData: { ...f, to } }); let end = false;
    w.on('message', (m) => { if (m.got != null) { job.got = before + m.got; say(); } if (m.done) { end = true; ok(); } if (m.error) { end = true; no(Object.assign(new Error(m.error), { code: m.code })); } });
    w.on('error', no); w.on('exit', () => { job.w = null; if (!end) no(new Error('stopped')); });
  });
}
async function unpack(zip) {
  const to = engine(), tmp = `${to}.new`; fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  // Only plain names are given to it: a user name in another alphabet in the path would confuse it.
  fs.renameSync(zip, path.join(tmp, 'pack')); await run(isWin ? path.join(process.env.SystemRoot ?? 'C:/Windows', 'System32/tar.exe') : '/usr/bin/tar', ['-xf', 'pack', ...(isWin ? [] : ['--strip-components', '1'])], { cwd: tmp });
  for (const f of fs.readdirSync(tmp)) if (!KEEP.test(f)) fs.rmSync(path.join(tmp, f), { recursive: true, force: true });
  if (!sizeOf(path.join(tmp, EXE))) throw new Error('the engine is not in the pack');
  // A new Windows can lack three small files from Microsoft. The installer brings them along.
  if (isWin) for (const d of ['msvcp140.dll', 'vcruntime140.dll', 'vcruntime140_1.dll']) { const mine = path.join(path.dirname(process.execPath), d); if (!fs.existsSync(path.join(process.env.SystemRoot ?? 'C:/Windows', 'System32', d)) && fs.existsSync(mine)) fs.copyFileSync(mine, path.join(tmp, d)); }
  for (const d of fs.readdirSync(dir())) if (/^engine-/.test(d) && d !== path.basename(tmp)) fs.rmSync(path.join(dir(), d), { recursive: true, force: true });
  fs.renameSync(tmp, to);
}
/** Fetches what is missing. Asked twice, it goes on with the first. */
export async function get(k = 'good') {
  if (getting) return getting.all1; k = k === 'light' ? 'light' : 'good'; trouble = ''; const job = getting = { kind: k, got: 0, all: 0, held: false };
  const beat = setInterval(() => { const h = busy(); if (h !== job.held) { job.held = h; say(); } job.w?.postMessage(h ? 'hold' : 'go'); }, 1500);
  job.all1 = (async () => {
    try {
      fs.mkdirSync(dir(), { recursive: true }); const share = k === 'good' && !whole(k) && twin(); if (share) try { fs.linkSync(share, file(k)); } catch (e) { console.error('sharing the model', e.message); }
      const need1 = ready() ? 0 : FILES.engine.size, need2 = whole(k) ? 0 : FILES[k].size, part = sizeOf(`${file(k)}.part`) ?? 0; job.all = need1 + need2; job.got = Math.min(part, need2); keep({ want: k }); say();
      const s = await fs.promises.statfs(dir()).catch(() => null); if (s && s.bavail * s.bsize < job.all - job.got + 4e8) throw Object.assign(new Error('full'), { code: 'ENOSPC' });
      if (need1) { const z = path.join(dir(), 'engine.pack'); await fetchOne(job, 'engine', z, 0); if (job.off) throw new Error('stopped'); await unpack(z); }
      if (need2) await fetchOne(job, k, file(k), need1); if (job.off) throw new Error('stopped');
      sleep(); for (const o of ['good', 'light']) if (o !== k) for (const e of ['', '.part']) fs.rmSync(file(o) + e, { force: true }); keep({ want: null, cpu: false }); return true;
    } catch (e) {
      if (job.off) return false; console.error('fetching the AI', e.message);
      trouble = e.code === 'ENOSPC' ? `This needs ${gb(job.all - job.got + 4e8)} of free space. Make some room, then try again.` : 'The download did not finish. Check your internet and try again. It continues where it stopped.'; return false;
    } finally { clearInterval(beat); getting = null; say(); }
  })(); return job.all1;
}
export const gb = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1e6))} MB`);
/** Stops fetching. What is already here waits for next time. */
export async function stop() { const j = getting; if (!j) return; j.off = true; keep({ want: null }); await j.w?.terminate(); await j.all1; }
/** Takes it off this computer again. */
export async function remove() { await stop(); sleep(); for (let i = 0; i < 20; i++) try { fs.rmSync(dir(), { recursive: true, force: true }); break; } catch { await new Promise((r) => setTimeout(r, 150)); } trouble = ''; say(); return !fs.existsSync(dir()); }
/** Listens for a game, and goes on with a download that was cut off when Mote closed. */
export function begin(o) { ({ tell = tell, busy = busy } = o); const w = note().want; if (w && !here() && !o.quiet) setTimeout(() => get(w), 15000).unref?.(); }

// ---------- Awake and asleep ----------
let live = null, rising = null, idleT, using = 0; const STAY = 5 * 60000;
export const awake = () => live && { pid: live.p.pid, room: live.room, cpu: live.cpu };
/** It answered nothing: forget it, so the next question starts a new one. */
export function lost(l) { if (live === l) live = null; l.p.kill(); }
export function sleep() { clearTimeout(idleT); const l = live; live = null; l?.p.kill(); }
/** A game started: gone at once, also when it was only just waking up. */
export const rest = () => { if (using) return; if (rising) rising.then(() => setTimeout(() => { if (!using) sleep(); }, 50), () => {}); else sleep(); };
/** While something is being written it stays. Afterwards the clock runs. */
export function hold() { using++; clearTimeout(idleT); let off = false; return () => { if (off) return; off = true; using--; rest1(); }; }
const rest1 = () => { clearTimeout(idleT); if (!using) { idleT = setTimeout(sleep, STAY); idleT.unref?.(); } };
const port1 = () => new Promise((ok, no) => { const s = net.createServer(); s.on('error', no); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
async function launch(room, cpu) {
  const k = kind(), port = await port1(), key = randomBytes(18).toString('hex'), env = { ...process.env, LLAMA_API_KEY: key }; for (const k of Object.keys(env)) if (/^(LLAMA_ARG_|HF_)/.test(k)) delete env[k];
  if (isMac) await run('/usr/bin/pkill', ['-f', path.join(dir(), 'engine-')]).catch(() => {});   // one left over from a crash. On Windows it ends together with Mote by itself
  const p = spawn(path.join(engine(), EXE), ['-m', file(k), '--host', '127.0.0.1', '--port', String(port), '-c', String(room), '-np', '1', '--no-ui', '--offline', '--no-slots', '--cache-ram', '0', '--load-mode', 'none', '-ctk', 'q8_0', '-ctv', 'q8_0', '-fa', 'on', '-ub', '256', '--reasoning', 'off', '--sleep-idle-seconds', '420', ...(cpu ? ['--device', 'none'] : [])], { cwd: engine(), windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'], env });
  let err = '', code = null; p.stderr.setEncoding('utf8').on('data', (d) => { err = (err + d).slice(-3000); }); p.on('error', (e) => { err += e.message; code ??= -1; }); p.on('exit', (c) => { code ??= c ?? -1; if (live?.p === p) live = null; });
  try { os.setPriority(p.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {}   // it never pushes in front of what the person is doing
  const url = `http://127.0.0.1:${port}`; for (let i = 0; i < 1500 && code == null; i++) { try { if ((await fetch(`${url}/health`, { signal: AbortSignal.timeout(2000) })).ok) return { p, url, key, room, cpu, kind: k }; } catch {} await new Promise((r) => setTimeout(r, 80)); }
  p.kill(); throw Object.assign(new Error(`the engine ended (${code}) ${err.slice(-600)}`), { exit: code });
}
/** Wakes it, with room for this much text. Resolves to where it answers. */
export async function wake(room, signal) {
  for (;;) {
    if (rising) { await rising.catch(() => {}); signal?.throwIfAborted(); }
    if (live && live.room >= room) { rest1(); return live; } if (rising) continue;
    if (live && using > 1) return live;   // somebody else is being answered: never cut that off
    sleep(); rising = (async () => { const cpu = !!note().cpu; try { return await launch(room, cpu); } catch (e) { console.error('brain', e.message); if (isWin && e.exit === 0xC0000135) throw new Friendly('This Windows is missing a small part from Microsoft. Download Mote once more from its page and install it over this one: that brings it along.'); if (cpu) throw e; const l = await launch(room, true); keep({ cpu: true }); return l; } })();   // a graphics driver that cannot do it is not asked again
    try { live = await rising; } catch (e) { throw e instanceof Friendly ? e : new Friendly('The AI on this computer could not start. Close a few apps, then try again.'); } finally { rising = null; }
    signal?.throwIfAborted(); rest1(); return live;
  }
}
