// Starts the small watcher for this system and passes on what it notices. If it stops, it is started again, more slowly each time.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { isWin, isMac, LIGHT } from './util.js';
const dir = path.join(import.meta.dirname, 'host').replace('app.asar', 'app.asar.unpacked');
let child, tell = () => {}, tries = 0, wanted = false, alerts = 'off', timer;
function begin() {
  if (!wanted || (!isWin && !isMac)) return;
  const me = child = isWin ? spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(dir, 'watch.ps1'), '-OwnPid', String(process.pid), '-Alerts', alerts], { windowsHide: true, env: LIGHT, stdio: ['ignore', 'pipe', 'pipe'] })
    : spawn('osascript', ['-l', 'JavaScript', path.join(dir, 'watch-mac.js')], { stdio: ['ignore', 'pipe', 'pipe'] });
  let buf = '', err = '', t0 = Date.now();
  me.stdout.setEncoding('utf8').on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (l.startsWith('{')) try { const m = JSON.parse(l); if (me === child) tell(m); } catch (e) { console.error('watcher line', e.message); } } });
  me.stderr.on('data', (d) => { err = (err + d).slice(-800); });
  let over = false; const gone = () => { if (over) return; over = true; if (me !== child) return; child = null; if (err) console.error('watcher', err); if (!wanted) return; tries = Date.now() - t0 > 60000 ? 0 : tries + 1; if (tries < 6) timer = setTimeout(begin, 1000 * 2 ** tries); };
  me.on('error', gone); me.on('exit', gone);
}
export function startWatch(fn, mode = 'off') { tell = fn; alerts = mode; wanted = true; begin(); }
export function setAlerts(mode) { if (mode === alerts) return; alerts = mode; const old = child; child = null; old?.kill(); clearTimeout(timer); tries = 0; begin(); }
export function stopWatch() { wanted = false; clearTimeout(timer); child?.kill(); child = null; }
export const watcherPid = () => child?.pid;
