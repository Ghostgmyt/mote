// Remembers what was copied: text, pictures and files, for a day. Of a file only its place is kept, never a copy. Anything a password manager marks as private is never read.
import { app, clipboard, nativeImage, safeStorage } from 'electron';
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { isWin, isMac } from './util.js'; import * as host from './host.js';
const KEEP = 24 * 3600e3, MOST = 80, LONG = 200000;
let list = [], loaded = false, saveT;
const file = () => path.join(app.getPath('userData'), 'copied.bin'), pics = () => path.join(app.getPath('userData'), 'copied');
const drop = (c) => { if (c.pic) fs.rm(c.pic, { force: true }, () => {}); };
function trim() { const now = Date.now(), keep = [], out = []; for (const c of list) (c.pin || (now - c.at < KEEP && keep.length < MOST) ? keep : out).push(c); list = keep; out.forEach(drop); }
export function load() {
  if (loaded) return; loaded = true;
  try { if (isWin && safeStorage.isEncryptionAvailable()) list = JSON.parse(safeStorage.decryptString(fs.readFileSync(file()))).filter((c) => !c.pic || fs.existsSync(c.pic)); } catch {}
  trim(); const mine = new Set(list.map((c) => c.pic)); try { for (const f of fs.readdirSync(pics())) if (!mine.has(path.join(pics(), f))) fs.rmSync(path.join(pics(), f), { force: true }); } catch {}
}
// On Windows the list is kept between restarts, locked with the person's own Windows sign-in. On a Mac it lives only while Mote runs.
export function save(now) { clearTimeout(saveT); const go = () => { try { if (isWin && safeStorage.isEncryptionAvailable()) fs.writeFileSync(file(), safeStorage.encryptString(JSON.stringify(list))); } catch (e) { console.error('clips', e.message); } }; if (now) go(); else saveT = setTimeout(go, 1500); }
const kind = (t) => (/^https?:\/\/\S+$/i.test(t) ? 'link' : /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(t) ? 'colour' : 'text');
function put(c) { const same = list.findIndex((x) => x.hash === c.hash); if (same >= 0) { const [old] = list.splice(same, 1); drop(c); c = { ...old, at: c.at }; } list.unshift(c); trim(); save(); return c; }
/** Files that were copied in Explorer or the Finder. */
export async function putFiles(files, describe = async () => null) {
  load(); files = files.filter((f) => typeof f === 'string' && fs.existsSync(f)).slice(0, 500); if (!files.length) return null; const d = await describe(files[0]).catch(() => null), n = files.length;
  return put({ id: crypto.randomUUID(), at: Date.now(), kind: 'files', files, name: n > 1 ? `${path.basename(files[0])} and ${n - 1} more` : path.basename(files[0]), size: n > 1 ? `${n} files` : d?.size, thumb: d?.thumb ?? null, hash: crypto.createHash('sha1').update(`files|${files.join('|')}`).digest('hex') });
}
export async function take(describe) {
  load(); const text = await clipboard.readText().catch(() => '');
  if (isMac && text.trim() && text.length < 256 && !text.includes('\n')) { const l = (await host.clipFiles().catch(() => [])).filter((f) => path.basename(f) === text.trim() && fs.existsSync(f)); if (l.length) return putFiles(l, describe); }   // the Finder also puts the name there as words
  if (text.trim()) { if (text.length > LONG) return null; const t = text.trim(); return put({ id: crypto.randomUUID(), at: Date.now(), kind: kind(t), text, hash: crypto.createHash('sha1').update(text).digest('hex') }); }
  for (const it of await clipboard.read().catch(() => [])) {
    const type = it.types.find((x) => x === 'image/png'); if (!type) continue;
    const b = Buffer.from(await (await it.getType(type)).arrayBuffer()), im = nativeImage.createFromBuffer(b); if (im.isEmpty() || b.length > 40e6) return null;
    fs.mkdirSync(pics(), { recursive: true }); const id = crypto.randomUUID(), p = path.join(pics(), `${id}.png`), s = im.getSize(); fs.writeFileSync(p, b);
    return put({ id, at: Date.now(), kind: 'picture', pic: p, size: `${s.width} × ${s.height}`, thumb: im.resize(s.width > s.height ? { height: 84 } : { width: 84 }).toDataURL(), hash: crypto.createHash('sha1').update(b).digest('hex') });
  }
  if (isWin) return putFiles(await host.clipFiles().catch(() => []), describe); return null;
}
export const get = (id) => list.find((c) => c.id === id);
export function find(q = '') { load(); trim(); q = q.trim().toLowerCase(); const l = q ? list.filter((c) => (c.text ?? (c.files ? c.files.map((f) => path.basename(f)).join(' ') : 'picture')).toLowerCase().includes(q)) : list; return [...l.filter((c) => c.pin), ...l.filter((c) => !c.pin)].slice(0, 60).map((c) => ({ id: c.id, at: c.at, kind: c.kind, name: c.name, gone: !!c.files && !c.files.some((f) => fs.existsSync(f)), pin: !!c.pin, text: c.text?.trim().replace(/\s+/g, ' ').slice(0, 240), size: c.size, thumb: c.thumb })); }
export function pin(id) { const c = get(id); if (c) { c.pin = !c.pin; save(); } }
export function forget(id) { const out = id ? list.filter((c) => c.id === id) : list; list = id ? list.filter((c) => c.id !== id) : []; out.forEach(drop); save(!id); }
export async function putBack(id) { const c = get(id); if (!c) return false; if (c.files) { const l = c.files.filter((f) => fs.existsSync(f)); if (!l.length) return false; await host.copyFiles(l); } else if (c.pic) { const { ClipboardItem } = await import('electron'); await clipboard.write([new ClipboardItem({ 'image/png': new Blob([fs.readFileSync(c.pic)], { type: 'image/png' }) })]); } else await clipboard.writeText(c.text); return true; }
