// How much memory Mote takes: just started, open, after every tab, and closed again. MOTE_TEST=ram MOTE_CALM=1 [MOTE_LOOK=glass]
import { execFile } from 'node:child_process'; import path from 'node:path'; import v8 from 'node:v8';
export default async function ({ win, app, prefs }) {
  prefs.leave = false; const wait = (ms) => new Promise((r) => setTimeout(r, ms)), js = (c) => win.webContents.executeJavaScript(c), mb = (n) => Math.round(n / 1048576);
  const ram = (t) => new Promise((ok) => execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.resolve('test/ram.ps1'), '-Id', String(process.pid), '-Say', t], { windowsHide: true }, (e, o) => { console.log('ok  ', o.trim()); ok(); }));
  await wait(9000); await ram('just started'); await js("ui.show(true,{on:'home'});1"); await wait(1500); await ram('open'); for (const t of ['ask', 'playing', 'today', 'shelf', 'clips', 'undo', 'settings', 'send', 'home']) { await js(`ui.go2('${t}');1`); await wait(500); } await ram('after every tab'); await js('ui.hide();1'); await wait(24000); await ram('closed again'); await js("ui.show(true,{on:'home'});1"); await wait(1500); await ram('open once more');
  const h = v8.getHeapStatistics(), m = process.memoryUsage(); console.log(`ok   main: code and things ${mb(h.used_heap_size)} of ${mb(h.total_heap_size)}, outside ${mb(m.external)}`); console.log('DONE'); app.exit(0);
}
