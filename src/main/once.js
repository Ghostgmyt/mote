// Windows: a message that Mote shows does not pop up a second time from Windows. For each sender there is a switch, the same one as in Settings, Notifications, "Show notification banners".
// The message itself still waits in the list of Windows. What was there before is noted and put back when this is turned off, when Mote is hidden, and when it is closed.
import { spawnSync } from 'node:child_process'; import { isWin, run } from './util.js';
const ROOT = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings', off = () => !isWin || !!process.env.MOTE_TEST || !!process.env.MOTE_CALM;
/** Calls need the buttons in their own pop-up, and what Windows itself says is not Mote's to hide. */
export const mayHush = (id) => typeof id === 'string' && id.length < 300 && !/["\r\n]/.test(id) && !/Calling|DeviceStatus|^Windows\.|^windows\.immersive|SecurityHealth|Defender/i.test(id);
const set = (id, v) => (v == null ? ['delete', `${ROOT}\\${id}`, '/v', 'ShowBanner', '/f'] : ['add', `${ROOT}\\${id}`, '/v', 'ShowBanner', '/t', 'REG_DWORD', '/d', String(v), '/f']);
let prefs = {}, save = () => {}, awake = false, line = Promise.resolve();
const on = () => awake && prefs.once !== false && prefs.alerts !== 'off';
/** From now on Mote alone shows what this sender says. */
export function hush(id) {
  if (off() || !on() || !mayHush(id) || Object.hasOwn(prefs.hushed ?? {}, id)) return line;
  return line = line.then(async () => { if (!on() || Object.hasOwn(prefs.hushed ?? {}, id)) return; const t = await run('reg', ['query', `${ROOT}\\${id}`, '/v', 'ShowBanner']).catch(() => ''), was = /ShowBanner\s+REG_DWORD\s+0x([0-9a-f]+)/i.exec(t); prefs.hushed = { ...prefs.hushed, [id]: was ? parseInt(was[1], 16) : null }; save(); await run('reg', set(id, 0)); }).catch((e) => console.error('once', e.message.slice(0, 120)));
}
/** Every app on the phone that has sent something before, so not even the first message comes twice. */
export async function start() { awake = true; if (off() || !on()) return; const t = await run('reg', ['query', ROOT, '/k', '/f', 'Microsoft.YourPhone']).catch(() => ''); for (const id of Object.keys(prefs.hushed ?? {})) run('reg', set(id, 0)).catch(() => {}); for (const m of t.matchAll(/\\Settings\\(Microsoft\.YourPhone[^\r\n\\]*!YourPhone(?:Notifications_|Messages)[^\r\n\\]*)/g)) hush(m[1].trim()); }
/** Puts everything back as it was. At the end of the program there is no time to wait, so then it is done on the spot. */
export function stop(now = false) {
  awake = false; const l = Object.entries(prefs.hushed ?? {}); if (off() || !l.length) return Promise.resolve(); if (now) { for (const [id, v] of l) spawnSync('reg', set(id, v), { windowsHide: true, stdio: 'ignore', timeout: 2000 }); prefs.hushed = {}; return save(); }
  return line = line.then(async () => { for (const [id, v] of l) await run('reg', set(id, v)).catch(() => {}); prefs.hushed = {}; save(); });
}
export function begin(o) { prefs = o.prefs; save = o.save; }
export const changed = () => (prefs.once !== false && prefs.alerts !== 'off' ? start() : stop().then(() => { awake = true; }));
