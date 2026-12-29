// Live activities: things that are going on by themselves, for the small island. Everything here is read on this computer and nothing is ever sent anywhere.
import fs from 'node:fs'; import path from 'node:path';
/** Apps that only hold the microphone while somebody is talking to somebody. Meetings in a browser are calls too. For the others it just says the microphone is on. On a Mac the app itself says whether it is a call, so there the name does not count. */
const CALLS = /discord|zoom|teams|whatsapp|skype|slack|telegram|webex|signal|viber|messenger|phone link|facetime|google meet|line\b|edge|chrome|firefox|safari|opera|brave|vivaldi|^arc$/i, PART = /\.(crdownload|part|partial|opdownload|download)$/i;
let word = '', wordAt = 0, was = null, tell = () => {}, on = () => true, claude = () => [], limit = () => null, done = () => {}, back = () => {}, mic = null, cam = null, dir = null, load = null, folders = false, eye = null, last = '', timer = null, poll = null, before = null;
export function list() {
  if (!on()) return []; const o = [], now = Date.now(), c = claude().filter((s) => s.state === 'working' && now - s.at < 12 * 6e4).sort((a, b) => b.at - a.at)[0], l = limit(); if (was && was.until <= now) { was = null; back(); } if (l) was = l;
  if (mic) o.push({ id: 'call', app: mic.app, call: talking(), since: mic.since, ...(mic.icon ? { icon: mic.icon } : {}) });
  if (cam && !(mic && talking() && (cam.bare || cam.app === mic.app))) o.push({ id: 'camera', app: cam.bare ? '' : cam.app, ...(cam.icon ? { icon: cam.icon } : {}) });   // in a video call, the call says it all
  if (l && l.until > now) o.push({ id: 'limit', app: 'Claude', from: l.from, until: l.until }); else if (c) { if (!word || now - wordAt > 2500) { const d = c.doing ?? 'Working'; if (d !== word) { word = d; wordAt = now; } } o.push({ id: 'claude', app: 'Claude', doing: word }); } else word = '';   // the word stays a moment, so it can be read
  if (load) o.push({ id: 'download', app: '', size: load.size }); return o;
}
/** Tells the island, but only when something is different. */
export function push() { const l = list(), k = JSON.stringify(l); if (k !== last) { last = k; tell(l); } }
/** The name is there at once. The app's own icon, and the name people know it by, follow a moment later. */
const use = (m) => (m.app ? { app: String(m.app).slice(0, 60), since: m.since > 0 && m.since <= Date.now() + 5000 ? m.since : Date.now(), ...(m.bare ? { bare: true } : {}), ...(typeof m.call === 'boolean' ? { call: m.call } : {}), from: m.exe || m.fam || '' } : null), talking = () => mic.call ?? CALLS.test(mic.app);
const dress = (me, m, face, still) => { push();
  if (me && face && !m.bare) face(m).then((f) => { if (!still() || !f) return; if (f.name) me.app = String(f.name).slice(0, 60); me.icon = f.icon; push(); }).catch((e) => console.info('no icon for a call:', String(e.message).slice(0, 80)));
};
export function heardMic(m, face) { const was = mic, me = mic = use(m); if (me?.from && was?.from === me.from) { me.app = was.app; me.icon = was.icon; } dress(me, m, face, () => mic === me); }
export function heardCam(m, face) { const me = cam = use(m); dress(me, m, face, () => cam === me); }

const weigh = (f) => { const s = fs.statSync(f); if (!s.isDirectory()) return s; let size = 0, mtimeMs = s.mtimeMs; for (const n of fs.readdirSync(f)) try { const x = fs.statSync(path.join(f, n)); size += x.size; mtimeMs = Math.max(mtimeMs, x.mtimeMs); } catch {} return { size, mtimeMs }; };
/** A download in a browser is a file that grows under a temporary name, and then gets its real one. */
export function scan() {
  // Safari keeps an unfinished download in a folder of its own, and unpacks a finished one into a folder.
  let all; try { all = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile() || (folders && e.isDirectory() && e.name[0] !== '.')).map((e) => e.name); } catch { return; }
  const now = Date.now(), parts = []; for (const n of all) if (PART.test(n)) try { const s = weigh(path.join(dir, n)); if (now - s.mtimeMs < 45000) parts.push({ n, size: s.size }); } catch {}   // an old one was given up long ago
  if (parts.length) { before ??= new Set(all.filter((n) => !PART.test(n))); load = { size: parts.reduce((a, p) => a + p.size, 0) }; clearTimeout(poll); poll = setTimeout(scan, 1500); }
  else if (load) { const big = load.size, fresh = all.filter((n) => !PART.test(n) && !before.has(n)).map((n) => { try { const f = path.join(dir, n), s = fs.statSync(f); return { file: f, name: n, size: s.size, at: Math.max(s.mtimeMs, s.ctimeMs) }; } catch { return null; } }).filter((x) => x && now - x.at < 60000).sort((a, b) => b.at - a.at)[0]; load = null; before = null; if (fresh && on() && big > 0) done(fresh); }
  push();
}
export function begin(o) {
  ({ tell = tell, on = on, claude = claude, limit = limit, done = done, back = back } = o); clearInterval(timer); timer = setInterval(push, 5000);
  folders = !!o.folders; watchDir(o.dir);
}
/** Which folder downloads arrive in, or none. */
export function watchDir(d) {
  eye?.close(); eye = null; clearTimeout(poll); dir = d ?? null; load = null; before = null; if (!dir) return push(); let t; try { eye = fs.watch(dir, () => { clearTimeout(t); t = setTimeout(scan, 400); }).on('error', () => {}); } catch {}
}
export const settingsChanged = () => { last = ''; push(); };
