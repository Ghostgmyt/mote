// Notices when a file on the Desktop, in Downloads or in Documents is renamed or moved, so it can be put back. Knows a file by its own number on the disk, not by its name.
import fs from 'node:fs'; import path from 'node:path';
const watched = new Map(); let past = [], t;
const scan = (dir) => { const m = new Map(); let l = []; try { l = fs.readdirSync(dir); } catch { return null; } if (l.length > 3000) return null; for (const n of l) { if (/^(~\$|\.)|\.(tmp|part|crdownload|partial|download)$|^desktop\.ini$/i.test(n)) continue; try { const s = fs.statSync(path.join(dir, n), { bigint: true }); m.set(`${s.dev}:${s.ino}`, { p: path.join(dir, n), folder: s.isDirectory() }); } catch {} } return m; };
function look() {
  const before = new Map(), after = new Map(); for (const w of watched.values()) for (const [k, v] of w.map) before.set(k, v);
  for (const [dir, w] of watched) { const m = scan(dir); if (m) w.map = m; for (const [k, v] of w.map) after.set(k, v); }
  // A file that left for a folder just inside is still ours to find.
  const lost = [...before].filter(([k]) => !after.has(k)); if (lost.length && lost.length < 40) for (const w of watched.values()) for (const v of w.map.values()) if (v.folder) { const m = scan(v.p); if (m) for (const [k] of lost) if (m.has(k)) after.set(k, m.get(k)); }
  for (const [k, was] of before) { const now = after.get(k); if (now && now.p !== was.p) { const chain = past.find((x) => x.k === k && x.to === was.p); past = past.filter((x) => x !== chain); const from = chain?.from ?? was.p; if (from !== now.p) past.unshift({ k, from, to: now.p, at: Date.now() }); } }
  past = past.slice(0, 20);
}
export function watchMoves(dirs) { for (const d of dirs) { if (watched.has(d)) continue; const map = scan(d); if (!map) continue; try { const w = fs.watch(d, () => { clearTimeout(t); t = setTimeout(look, 500); }); w.on('error', () => { w.close(); watched.delete(d); }); watched.set(d, { map, w }); } catch {} } }
export const moves = () => past.filter((m) => Date.now() - m.at < 864e5 && fs.existsSync(m.to) && !fs.existsSync(m.from)).map((m) => ({ id: m.k, name: path.basename(m.from), now: path.basename(m.to), from: path.dirname(m.from), to: path.dirname(m.to), at: m.at }));
export function moveBack(id) { const m = past.find((x) => x.k === id); if (!m || !fs.existsSync(m.to)) return 'GONE'; if (fs.existsSync(m.from)) return 'EXISTS'; fs.renameSync(m.to, m.from); past = past.filter((x) => x !== m); for (const w of watched.values()) { const n = [...w.map].find(([k]) => k === id); if (n) n[1].p = m.from; } return m.from; }
export const stopMoves = () => { for (const w of watched.values()) w.w.close(); watched.clear(); };
