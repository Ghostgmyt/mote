// Keeps Mote up to date by itself. New versions come from Mote's page on GitHub as one small file with only Mote's own code in it.
// Every version is signed. The key that signs is not in this project, so nobody else can send anything: not GitHub, not somebody on the same Wi-Fi.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import zlib from 'node:zlib';
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), KEY = path.resolve(import.meta.dirname, '../../assets/update-key.pem');
export const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
/** The outside parts a version was made for. If those change, the small file is not enough and Mote has to be downloaded again. */
export const parts = (pkg) => crypto.createHash('sha256').update(JSON.stringify([pkg.dependencies, pkg.devDependencies?.electron])).digest('hex').slice(0, 16);
export const signed = (m) => Buffer.from(['mote-update-1', m.version, m.parts, m.size, m.sha256].join('\n'));
const good = (m, key) => /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(m?.version ?? '') && /^[0-9a-f]{64}$/.test(m.sha256 ?? '') && Number.isInteger(m.size) && m.size > 0 && m.size < 4e7 && crypto.verify(null, signed(m), key, Buffer.from(String(m.sig ?? ''), 'base64'));
const state = (home) => { try { return read(path.join(home, 'state.json')); } catch { return {}; } }, keep = (home, s) => { const f = path.join(home, 'state.json'); fs.writeFileSync(`${f}.new`, JSON.stringify(s)); fs.renameSync(`${f}.new`, f); };

/** Which copy to start: the one that was installed, or a newer one that has been fetched. */
export function choose(base, home) {
  const s = state(home), own = read(path.join(base, 'package.json')), dir = s.version && path.join(home, s.version); if (!dir) return base;
  if (!newer(s.version, own.version) || s.parts !== parts(own) || !fs.existsSync(path.join(dir, 'src/main/main.js'))) return base;   // Mote itself was downloaded again since, and is newer
  if (s.trying >= 2) { keep(home, { bad: [...(s.bad ?? []), s.version].slice(-5), ...(s.before ? { version: s.before, parts: s.parts } : {}) }); return choose(base, home); }   // it never came up twice in a row, so it is not used again
  if (!s.works) keep(home, { ...s, trying: (s.trying ?? 0) + 1 }); link(base, home); link(base, dir); return dir;
}
/** The fetched copy uses the outside parts of the installed one, through a link beside it, and one inside it for pages that ask for a part by its place. */
function link(base, home) { const at = path.join(home, 'node_modules'), to = path.join(base, 'node_modules'); try { if (fs.realpathSync(at) === fs.realpathSync(to)) return; } catch {} try { fs.unlinkSync(at); } catch {} fs.symlinkSync(to, at, 'junction'); }

/** Looks after updates while Mote is running. */
export function updater({ base, here, home, from, say = () => {}, key = fs.readFileSync(KEY) }) {
  const now = read(path.join(here, 'package.json')).version, own = parts(read(path.join(base, 'package.json'))); let ready = null, big = null, busy = null, at = 0, trouble = null; key = crypto.createPublicKey(key);
  const get = async (f, max) => { const r = await fetch(new URL(f, from), { signal: AbortSignal.timeout(60000), cache: 'no-store' }); if (!r.ok) throw new Error(`answer ${r.status}`); if (+(r.headers.get('content-length') ?? 0) > max) throw new Error('too big'); const b = Buffer.from(await r.arrayBuffer()); if (b.length > max) throw new Error('too big'); return b; };
  const info = () => ({ version: now, ready, big, at, trouble, on: !!from });
  const look = async () => {
    const m = JSON.parse((await get('latest.json', 2e5)).toString('utf8')); if (!good(m, key)) throw new Error('the signature is wrong'); at = Date.now(); trouble = null; const s = state(home);
    if (!newer(m.version, now) || s.bad?.includes(m.version)) return; if (m.parts !== own) { big = m.version; return say(info()); } if (s.version === m.version && fs.existsSync(path.join(home, m.version, 'package.json'))) { ready = m.version; return say(info()); }
    const pack = await get(`mote-${m.version}.pack`, 4e7); if (pack.length !== m.size || crypto.createHash('sha256').update(pack).digest('hex') !== m.sha256) throw new Error('the file did not arrive whole');
    const files = JSON.parse(zlib.gunzipSync(pack, { maxOutputLength: 2e8 }).toString('utf8')).files, tmp = path.join(home, `${m.version}.new`), dir = path.join(home, m.version); for (const d of [tmp, dir]) fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
    for (const [n, b] of Object.entries(files)) { const f = path.resolve(tmp, n); if (!f.startsWith(tmp + path.sep) || !/^(src|assets)\/|^package\.json$/.test(n)) throw new Error('a file wanted to go somewhere else'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(b, 'base64')); }
    if (read(path.join(tmp, 'package.json')).version !== m.version || parts(read(path.join(tmp, 'package.json'))) !== own) throw new Error('the version inside is another one'); fs.renameSync(tmp, dir);
    keep(home, { version: m.version, parts: own, before: here === base ? null : now, bad: s.bad ?? [], told: false }); for (const d of fs.readdirSync(home)) if (/^\d+\.\d+\.\d+(\.new)?$/.test(d) && d !== m.version && d !== now) fs.rmSync(path.join(home, d), { recursive: true, force: true }); ready = m.version; say(info());
  };
  return {
    info, check: () => { if (!from) return Promise.resolve(info()); fs.mkdirSync(home, { recursive: true }); busy ??= look().catch((e) => { trouble = e.message; console.error('update', e.message); }).finally(() => { busy = null; }); return busy.then(info); },
    /** Called once the new version is up and drawn. Says the version if this is its first time. */
    works: () => { const s = state(home); if (s.version !== now || here === base) return null; const first = !s.told; keep(home, { ...s, works: true, trying: 0, told: true }); return first ? now : null; },
  };
}
