import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { AsyncLocalStorage } from 'node:async_hooks';
import { app } from 'electron';

export const isWin = process.platform === 'win32';
export const isMac = process.platform === 'darwin';
export const root = path.resolve(import.meta.dirname, '../..');
/** Where Mote was installed. The big parts (FFmpeg, the offline tools) stay there, also when a newer version of the code runs from the updates folder. */
export const base = process.env.MOTE_BASE || root;

/** The job that is running right now, whoever asks: its stop signal, and every new file it has named. One place, so no tool can forget about Stop. */
export const task = new AsyncLocalStorage();
/** Called between steps. Ends the job if the person pressed Stop. */
export const goOn = () => task.getStore()?.signal.throwIfAborted();

const KINDS = {
  image: 'png jpg jpeg webp avif heic heif gif bmp tif tiff svg ico',
  pdf: 'pdf',
  doc: 'docx doc docm rtf odt',
  sheet: 'xlsx xls xlsm ods',
  slides: 'pptx ppt pptm odp',
  video: 'mp4 mov mkv avi webm m4v wmv flv mpg mpeg ts 3gp',
  audio: 'mp3 wav m4a aac flac ogg opus wma aiff',
  data: 'csv tsv json',
  text: 'txt md markdown html htm log xml yaml yml js mjs cjs jsx tsx css py java c cpp h cs go rs rb php sh ps1 sql ini toml srt vtt',
  zip: 'zip',
};
const byExt = Object.fromEntries(Object.entries(KINDS).flatMap(([k, v]) => v.split(' ').map((e) => [e, k])));

export function kindOf(file) {
  try { if (fs.statSync(file).isDirectory()) return 'folder'; } catch { return 'missing'; }
  return byExt[path.extname(file).slice(1).toLowerCase()] ?? 'file';
}

export function niceSize(n) {
  if (n < 1000) return `${n} bytes`;
  const u = ['KB', 'MB', 'GB', 'TB'];
  let i = -1;
  do { n /= 1000; i++; } while (n >= 1000 && i < 3);
  return `${n < 10 ? n.toFixed(1) : Math.round(n)} ${u[i]}`;
}

/** Folder for results that have no original to sit beside. */
export function homeDir() {
  const d = process.env.MOTE_OUT || path.join(app.getPath('downloads'), 'Mote');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

export function tmpFile(ext) {
  const d = path.join(os.tmpdir(), 'mote');
  fs.mkdirSync(d, { recursive: true });
  return path.join(d, `${Date.now()}-${Math.random().toString(36).slice(2, 7)}${ext}`);
}

/** Really tries, because Windows reports protected folders as writable. */
const writable = new Map();
function canWrite(dir) {
  const had = writable.get(dir); if (had && Date.now() - had.at < 60000) return had.ok;
  let ok = false; const p = path.join(dir, `.mote-${process.pid}-${Date.now()}.tmp`);
  try { fs.closeSync(fs.openSync(p, 'wx')); fs.unlinkSync(p); ok = true; } catch {}
  writable.set(dir, { ok, at: Date.now() }); return ok;
}
/** Clears our own temporary pictures (screen captures, copied images) from earlier sessions. */
export function sweep(all) {
  const d = path.join(os.tmpdir(), 'mote'); let list = []; try { list = fs.readdirSync(d); } catch { return; }
  for (const f of list) { const p = path.join(d, f); try { if (all || Date.now() - fs.statSync(p).mtimeMs > 864e5) fs.rmSync(p, { recursive: true, force: true }); } catch {} }
}

const reserved = new Set();
/** A path beside `src` that does not exist yet. Never returns an existing file. */
export function outPath(src, ext, tag = '') {
  goOn();
  let dir = src ? path.dirname(src) : homeDir();
  const inTmp = src && path.resolve(src).startsWith(path.resolve(os.tmpdir(), 'mote') + path.sep);
  if (inTmp) dir = homeDir();
  else if (!canWrite(dir)) dir = homeDir();
  const base = src && !inTmp ? (kindOf(src) === 'folder' ? path.basename(src) : path.basename(src, path.extname(src))) : `Mote ${stamp()}`;
  const suffix = ext ?? path.extname(src);
  for (let i = 1; ; i++) {
    const p = path.join(dir, `${base}${tag ? ` ${tag}` : ''}${i > 1 ? ` (${i})` : ''}${suffix}`);
    if (!fs.existsSync(p) && !reserved.has(p)) { reserved.add(p); task.getStore()?.made.add(p); setTimeout(() => reserved.delete(p), 60000).unref(); return p; }
  }
}

export function stamp(d = new Date()) {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}.${z(d.getMinutes())}.${z(d.getSeconds())}`;
}

/** An error whose message is written for the person using the app. */
export class Friendly extends Error {}
/** Something has to be fetched or set up first. The page shows how, instead of an error. */
export class Needs extends Friendly { constructor(setup, text) { super(text); this.setup = setup; } }

export function run(cmd, args, { signal = task.getStore()?.signal, onOut, input, cwd, env } = {}) {
  return new Promise((res, rej) => {
    const p = spawn(cmd, args, { windowsHide: true, cwd, ...(env ? { env } : {}), ...(signal ? { signal } : {}) });   // null: this one must not be stopped from here
    let out = '', err = '';
    p.stdout.setEncoding('utf8').on('data', (d) => { out += d; onOut?.(d); });
    p.stderr.setEncoding('utf8').on('data', (d) => { err = (err + d).slice(-8000); onOut?.(d); });
    // When stopped, wait until the program has really gone, so its half-written file can be removed.
    let why; p.on('error', (e) => { why = e; if (p.pid == null) rej(e); });
    p.on('close', (code) => (why ? rej(why) : code === 0 ? res(out) : rej(Object.assign(new Error(err.trim().split('\n').slice(-3).join(' ') || `${cmd} stopped with code ${code}`), { full: err }))));
    if (input) p.stdin.end(input); else p.stdin.end();
  });
}

/** The small Windows helpers tidy up after themselves more often, which saves a third of their memory and costs no measurable work. */
export const LIGHT = { ...process.env, COMPlus_gcConcurrent: '0', COMPlus_GCgen0size: '0x300000', COMPlus_GCgen0MaxBudget: '0x300000' };

let found;
/** Finds FFmpeg: bundled copy first, then PATH, then the usual Mac places. */
export function ffmpegPath() {
  if (found) return found;
  const exe = isWin ? 'ffmpeg.exe' : 'ffmpeg';
  const dirs = [path.join(process.resourcesPath ?? '', 'bin'), path.join(base, 'bin'), ...(process.env.PATH ?? '').split(path.delimiter), '/opt/homebrew/bin', '/usr/local/bin'];
  found = dirs.map((d) => path.join(d, exe)).find((p) => fs.existsSync(p));
  if (!found) throw new Friendly('Video and audio need FFmpeg, which is free. Install it, then try again.');
  return found;
}

export async function probe(file) {
  const exe = path.join(path.dirname(ffmpegPath()), isWin ? 'ffprobe.exe' : 'ffprobe');
  const j = JSON.parse(await run(exe, ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', file]));
  const v = j.streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  return { duration: Number(j.format.duration) || 0, width: v?.width, height: v?.height, hasVideo: !!v, hasAudio: j.streams.some((s) => s.codec_type === 'audio') };
}

/** Runs FFmpeg to a new file. Removes the partial file if it fails or is cancelled. */
export async function ff(args, out, { signal, progress, duration } = {}) {
  try {
    await run(ffmpegPath(), ['-hide_banner', '-nostdin', '-n', ...args, out], {
      signal,
      onOut: (d) => {
        const m = /time=(\d+):(\d+):(\d+\.?\d*)/.exec(d);
        if (m && duration) progress?.(Math.min(0.99, (+m[1] * 3600 + +m[2] * 60 + +m[3]) / duration));
      },
    });
    return out;
  } catch (e) {
    await fsp.rm(out, { force: true });
    throw e;
  }
}

export async function readText(file, max = 400000) {
  goOn();
  const h = await fsp.open(file);
  try {
    const b = Buffer.alloc(max);
    const { bytesRead } = await h.read(b, 0, max, 0);
    return b.subarray(0, bytesRead).toString('utf8').replace(/^\uFEFF/, '');
  } finally { await h.close(); }
}
