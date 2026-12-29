// Talks to the operating system: what is in front, text in pictures, pasting back, installed apps.
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { app } from 'electron';
import { isWin, isMac, run, LIGHT } from './util.js';

const dir = path.join(import.meta.dirname, 'host').replace('app.asar', 'app.asar.unpacked');
let child, seq = 0, buf = '', born = 0, up = 0;   // when it was started, and when it first answered
const waiting = new Map();

/** Unused for ten minutes, or a game started: it goes, and its memory with it. The next question brings it back. */
let tiredT; const tired = () => { clearTimeout(tiredT); if (!waiting.size) { tiredT = setTimeout(nap, 600000); tiredT.unref?.(); } };
export function nap() { if (waiting.size || !child) return; clearTimeout(tiredT); const c = child; child = null; buf = ''; c.stdin.end(); }
function start() {
  born = Date.now(); up = 0;
  child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(dir, 'host.ps1'), '-OwnPid', String(process.pid)], { windowsHide: true, env: LIGHT });
  child.stdout.setEncoding('utf8').on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith('{')) continue; up ||= Date.now();
      let m; try { m = JSON.parse(line); } catch (e) { console.error('helper line', e.message); continue; } const w = waiting.get(m.id);
      if (!w) continue;
      waiting.delete(m.id); clearTimeout(w.t);
      m.ok ? w.res(m.value) : w.rej(new Error(m.error)); tired();
    }
  });
  const me = child, gone = () => { if (child && child !== me) return; child = null; buf = ''; for (const w of waiting.values()) { clearTimeout(w.t); w.rej(new Error('The system helper stopped')); } waiting.clear(); };
  child.on('error', gone); child.on('exit', gone); child.stdin.on('error', () => {}); child.stderr.on('data', () => {});   // it may go away at any moment, and a full pipe would stop it
}

export function ask(cmd, args = {}, timeout = 15000) {
  if (!child) start();
  return new Promise((res, rej) => {
    const id = ++seq;
    // On a slow computer the helper needs a while for its very first answer. It is only ended for being stuck, never for still getting up, or it would never get up at all.
    // And it does one thing at a time: whoever only waits in line gives up alone, and does not end the long job in front.
    const t = setTimeout(() => { const next = waiting.keys().next().value === id; waiting.delete(id); rej(new Error('That took too long')); if (next && (up ? Date.now() - up > timeout : Date.now() - born > 90000)) child?.kill(); }, up ? timeout : timeout + 30000);
    waiting.set(id, { res, rej, t });
    child.stdin.write(`${JSON.stringify({ id, cmd, ...args })}\n`);
  });
}
export const warmUp = () => { if (isWin) ask('ping').catch(() => {}); };
export const stop = () => { child?.stdin.end(); child = null; };

export const osa = (script, lang = 'AppleScript') => run('osascript', ['-l', lang, '-e', script]).then((s) => s.trim());

export async function context() {
  if (isWin) return ask('ctx', {}, 6000).catch(() => ({}));
  if (!isMac) return {};
  // Mac asks the person for permission the first time each app is read.
  const r = { app: null, files: [], url: null, selection: null };
  try {
    const front = await osa('tell application "System Events" to get name of first process whose frontmost is true');
    r.app = front;
    if (front === 'Finder') r.files = (await osa('tell application "Finder"\nset o to ""\nrepeat with f in (get selection)\nset o to o & POSIX path of (f as alias) & linefeed\nend repeat\no\nend tell')).split('\n').filter(Boolean);
    else if (front === 'Safari') r.url = await osa('tell application "Safari" to get URL of front document');
    else if (/^(Google Chrome|Microsoft Edge|Brave Browser|Arc|Vivaldi)$/.test(front)) r.url = await osa(`tell application "${front}" to get URL of active tab of front window`);
    else if (/^(Preview|Pages|Numbers|Keynote|TextEdit)$/.test(front)) r.files = [await osa(`tell application "${front}" to get POSIX path of (file of front document as alias)`)].filter((f) => fs.existsSync(f));
  } catch {}
  return r;
}

export async function ocr(file) {
  if (isWin) return (await ask('ocr', { path: file }, 40000)).text;
  if (isMac) {
    return osa(`ObjC.import('Vision'); ObjC.import('AppKit');
      const u=$.NSURL.fileURLWithPath(${JSON.stringify(file)});
      const h=$.VNImageRequestHandler.alloc.initWithURLOptions(u,$.NSDictionary.dictionary);
      const r=$.VNRecognizeTextRequest.alloc.init; r.recognitionLevel=0; r.automaticallyDetectsLanguage=true;
      h.performRequestsError($.NSArray.arrayWithObject(r),null);
      const o=[]; for(let i=0;i<r.results.count;i++) o.push(ObjC.unwrap(r.results.objectAtIndex(i).topCandidates(1).objectAtIndex(0).string)); o.join('\\n')`, 'JavaScript');
  }
  const { createWorker } = await import('tesseract.js');
  const w = await createWorker('eng');
  try { return (await w.recognize(file)).data.text; } finally { await w.terminate(); }
}

export async function pasteBack(hwnd) {
  if (calm) return;
  if (isWin) return ask('paste', { hwnd });
  app.hide?.();
  return osa('delay 0.15\ntell application "System Events" to keystroke "v" using command down');
}

export async function clipFiles() {
  if (isWin) return (await ask('clipfiles')).list;
  if (isMac) return osa(`ObjC.import('AppKit'); const l = $.NSPasteboard.generalPasteboard.pasteboardItems, o = []; for (let i = 0; i < l.count; i++) { const s = l.objectAtIndex(i).stringForType('public.file-url'); if (s && !s.isNil()) o.push(ObjC.unwrap($.NSURL.URLWithString(s).path)); } o.join('\\n')`, 'JavaScript').then((t) => t.split('\n').filter(Boolean), () => []);
  return [];
}
export async function copyFiles(files) {
  if (isWin) await ask('copyfiles', { files });
  else for (const stay of [0.15, 0.6, 1.5]) {   // the clipboard takes the files one by one, and loses what it has not taken when this small program ends. So it stays a moment, and Mote looks whether all of them arrived
    await osa(`ObjC.import('AppKit'); const p = $.NSPasteboard.generalPasteboard, l = ${JSON.stringify(files)}.map((f) => { const i = $.NSPasteboardItem.alloc.init; i.setStringForType($.NSURL.fileURLWithPath(f).absoluteString, 'public.file-url'); return i; }); p.clearContents; if (!p.writeObjects($(l))) throw new Error('not copied'); $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(${stay})); 'ok'`, 'JavaScript');
    if ((await clipFiles()).length === files.length) return true;
  }
  return isWin;
}

let apps;
const appsFile = () => path.join(app.getPath('userData'), 'apps.json'); let reading = null;
/** Every app on this computer. The list from last time is used at once, and a new one is read beside it. */
export async function installedApps() {
  if (apps) return apps; reading ??= readApps().then((l) => { apps = l; try { fs.writeFileSync(appsFile(), JSON.stringify(l)); } catch {} return l; }).catch((e) => { reading = null; throw e; });
  try { const l = JSON.parse(fs.readFileSync(appsFile(), 'utf8')); if (l.length) { reading.catch(() => {}); return l; } } catch {} return reading;
}
async function readApps() {
  let apps;
  if (isWin) apps = (await ask('apps', {}, 20000)).list.filter((a) => !/uninstall|readme|license|help$/i.test(a.name));
  else if (isMac) apps = ['/Applications', '/System/Applications', '/System/Applications/Utilities', path.join(app.getPath('home'), 'Applications')]
    .flatMap((d) => { try { return fs.readdirSync(d).filter((f) => f.endsWith('.app')).map((f) => ({ name: f.slice(0, -4), id: path.join(d, f) })); } catch { return []; } });
  else apps = [];
  return apps;
}
const calm = !!process.env.MOTE_CALM;   // see main.js: a calm test opens nothing
/** The app's own icon, as a picture for the page. Asked for once per app. */
/** Newer Macs no longer start a closed app because somebody asks it something. So it is started first, in the background, and asked again if it was not quite ready. Says whether it had to be started. */
export async function awake(name, script, { hidden = true, quit = false } = {}) {
  const on = async () => (await osa(`application "${name}" is running`)) === 'true'; let woke = false;
  if (!(await on())) { woke = true; await run('open', [hidden ? '-gj' : '-g', '-a', name]); for (let i = 0; i < 40 && !(await on()); i++) await new Promise((r) => setTimeout(r, 250)); }
  try { for (let i = 0; ; i++) try { return await osa(script); } catch (e) { if (i >= 5 || !/-600\b|-609\b/.test(e.message)) throw e; await new Promise((r) => setTimeout(r, 700)); } }
  finally { if (woke && quit) await osa(`tell application "${name}" to if not frontmost then quit`).catch(() => {}); }
}
export const isUp = async (name) => (await osa(`application "${name}" is running`).catch(() => 'true')) === 'true';
/** Electron only hands out a Mac icon of 32 points, which is a blur on a sharp screen. The Mac itself draws it at any size. */
const macIcon = async (p) => { try { const s = (await run('osascript', ['-l', 'JavaScript', '-e', `ObjC.import('AppKit'); function run(a) { const n = 192, r = $.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(null, n, n, 8, 4, true, false, $.NSDeviceRGBColorSpace, 0, 0), i = $.NSWorkspace.sharedWorkspace.iconForFile(a[0]); $.NSGraphicsContext.saveGraphicsState; $.NSGraphicsContext.setCurrentContext($.NSGraphicsContext.graphicsContextWithBitmapImageRep(r)); i.drawInRectFromRectOperationFraction($.NSMakeRect(0, 0, n, n), $.NSZeroRect, 2, 1); $.NSGraphicsContext.restoreGraphicsState; return ObjC.unwrap(r.representationUsingTypeProperties(4, $()).base64EncodedStringWithOptions(0)); }`, p])).trim(); if (/^iVBOR/.test(s)) return `data:image/png;base64,${s}`; console.info('no sharp icon', s.slice(0, 80)); } catch (e) { console.info('no sharp icon', String(e.message).slice(0, 120)); } return null; };
const faces = new Map(); export function appIcon(id) { if (!id) return Promise.resolve(null); if (!faces.has(id)) faces.set(id, (async () => { try { if (isWin) { const { png } = await ask('appicon', { key: id }, 8000); return png ? `data:image/png;base64,${png}` : null; } if (isMac) { let p = [id, `/Applications/${id}.app`, `/System/Applications/${id}.app`].find((x) => x.startsWith('/') && fs.existsSync(x)); if (p) try { p = fs.realpathSync(p); } catch {}   // Safari is only a link there, and the Mac draws a little arrow on the icon of a link
      return p ? (await macIcon(p)) ?? (await app.getFileIcon(p, { size: 'normal' })).toDataURL() : null; } } catch (e) { console.info('no icon for', id, e.message.slice(0, 80)); } return null; })()); return faces.get(id); }
export function openApp(id) {
  if (calm) return;
  if (isWin) spawn('explorer.exe', [`shell:AppsFolder\\${id}`], { detached: true, stdio: 'ignore' }).unref();
  else spawn('open', [id], { detached: true, stdio: 'ignore' }).unref();
}

export const officeScript = path.join(dir, 'office.ps1');

// ---------- Sound, music, bin, batteries ----------
const jxa = (body) => osa(`ObjC.import('Foundation'); $.NSBundle.bundleWithPath('/System/Library/PrivateFrameworks/MediaRemote.framework/').load; ${body} $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(0.5));`, 'JavaScript');   // it has to stay a moment: gone too soon, the player never hears of it
/** Asked once, when somebody opens Mote while Spotify or Music is open and nothing was heard yet. The Mac then asks the person whether Mote may. */
let refused = null; export async function playerSays() {
  if (!isMac || calm) return null; const up = await run('/bin/ps', ['-axo', 'comm=']).catch(() => ''), l = ['Spotify', 'Music'].filter((a) => new RegExp(`/${a}\\.app/Contents/MacOS/${a}$`, 'm').test(up)); if (!l.length) return null; if (refused && l.includes(refused)) return { refused };
  for (const a of l) try {
    const r = JSON.parse(await osa(`const a = Application('${a}'), t = a.currentTrack, g = (f) => { try { return f(); } catch (e) { if (e.errorNumber === -1743) throw e; return null; } }, s = String(a.playerState()); JSON.stringify(s === 'stopped' ? {} : { title: g(() => t.name()), artist: g(() => t.artist()), album: g(() => t.album()), dur: g(() => t.duration()), pos: g(() => a.playerPosition()), track: ${a === 'Spotify' ? 'g(() => t.id())' : "''"}, playing: s === 'playing' })`, 'JavaScript'));
    if (r.title) return { ...r, dur: (a === 'Spotify' ? r.dur / 1000 : r.dur) || 0, pos: r.pos || 0, artist: r.artist ?? '', album: r.album ?? '', app: a, via: a };
  } catch (e) { if (/-1743|not authori[sz]ed/i.test(e.message)) { refused = a; return { refused }; } console.error('player', e.message.slice(0, 160)); }
  return null;
}
const ORDER = { toggle: 'playpause', next: 'next track', prev: 'previous track' };
export async function media(what, to, via) {
  // The app that announced the song is told directly. If the Mac does not let Mote do that, the general way is tried.
  if (isMac && (via === 'Spotify' || via === 'Music')) try { return await osa(`tell application "${via}" to ${what === 'seek' ? `set player position to ${+to || 0}` : ORDER[what]}`); } catch (e) { console.error('player', e.message.slice(0, 160)); }
  if (isWin) return ask('media', { do: what, to }, 5000);
  if (what === 'seek') return jxa(`ObjC.bindFunction('MRMediaRemoteSetElapsedTime', ['void', ['double']]); $.MRMediaRemoteSetElapsedTime(${+to || 0});`);
  return jxa(`ObjC.bindFunction('MRMediaRemoteSendCommand', ['bool', ['int', 'id']]); $.MRMediaRemoteSendCommand(${{ toggle: 2, next: 4, prev: 5 }[what]}, $());`);
}
export async function volume(to) {
  if (isWin) return ask('vol', to == null ? {} : { to }, 5000);
  if (to != null) await osa(`set volume output volume ${Math.round(to * 100)}`);
  const v = await osa('set v to (get volume settings)\n(output volume of v as text) & "," & (output muted of v as text)'), [l, m] = v.split(','); return { level: (+l || 0) / 100, mute: m === 'true' };
}
export const outputs = async () => (isWin ? (await ask('outs', {}, 5000)).list : []);
export const useOutput = (key) => ask('useout', { key }, 5000);
export async function binned(max = 12) {
  if (isWin) return (await ask('binned', { max }, 10000)).list;
  if (!isMac) return [];
  // All at once: asked one by one, newer Macs refuse. Names come by the alphabet, and nobody says when something was deleted. So Mote remembers what it has seen: whatever is new since then comes first, the rest by when it was last changed.
  const t = await osa('set o to {}\ntell application "Finder"\nset n to name of every item of trash\nset d to {}\ntry\nset d to modification date of every item of trash\nend try\nend tell\nif class of n is not list then set n to {n}\nif class of d is not list then set d to {d}\nset z to current date\nrepeat with i from 1 to count of n\nset x to ""\ntry\nset x to (z - (item i of d)) as text\nend try\nset end of o to x & character id 31 & (item i of n)\nend repeat\nset AppleScript\'s text item delimiters to character id 30\no as text');
  const l = t.split('\x1e').filter((x) => x.includes('\x1f')).map((x) => { const [ago, name] = x.split('\x1f'); return { name, ago: parseFloat(ago.replace(',', '.')) || 9e9 }; }), f = path.join(app.getPath('userData'), 'bin-seen.json'); let had = null; try { had = JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
  const now = Date.now(), seen = Object.fromEntries(l.map((x) => [x.name, Object.hasOwn(had ?? {}, x.name) ? had[x.name] : had ? now : 0])); try { fs.writeFileSync(f, JSON.stringify(seen)); } catch {}
  return l.sort((p, q) => seen[q.name] - seen[p.name] || p.ago - q.ago).slice(0, max).map(({ name }) => ({ id: name, name, from: '', at: null }));
}
/** Looks now and then, so that what is deleted later is known to be new. Only for somebody who has used it, or the Mac would ask about Finder out of nowhere. */
export function minding() { if (!isMac) return; const look = () => { if (fs.existsSync(path.join(app.getPath('userData'), 'bin-seen.json'))) binned(1).catch(() => {}); }; setTimeout(look, 30000).unref?.(); setInterval(look, 18e5).unref?.(); }
export async function unbin(id) {
  if (isWin) return (await ask('unbin', { key: id }, 20000)).path;
  // Finder has a Put Back command but no way to call it by name, so press its own shortcut on the chosen item.
  await osa(`tell application "Finder"\nactivate\nreveal item ${JSON.stringify(id)} of trash\nselect item ${JSON.stringify(id)} of trash\nend tell\ndelay 0.3\ntell application "System Events" to key code 51 using command down`); return null;
}
/** Headphones, mice and keyboards that report a battery. */
export async function batteries() {
  if (isMac) {
    const j = JSON.parse(await run('system_profiler', ['SPBluetoothDataType', '-json'])), o = [];
    for (const c of j.SPBluetoothDataType ?? []) for (const d of c.device_connected ?? []) for (const [name, v] of Object.entries(d)) { const l = ['device_batteryLevelMain', 'device_batteryLevelLeft', 'device_batteryLevelRight'].map((k) => parseInt(v[k])).filter((n) => n >= 0); if (l.length) o.push({ name, level: Math.min(...l) }); } return o;
  }
  if (!isWin) return [];
  const t = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `[Console]::OutputEncoding=New-Object Text.UTF8Encoding $false; $i=@(Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.InstanceId -match '^BTH(ENUM|LE)' } | ForEach-Object { $_.InstanceId }); if($i.Count){ $n=@{}; Get-PnpDevice -InstanceId $i | ForEach-Object { $n[$_.InstanceId]=$_.FriendlyName }; $off=@{}; Get-PnpDeviceProperty -InstanceId $i -KeyName '{83DA6326-97A6-4088-9453-A1923F573B29} 15' -ErrorAction SilentlyContinue | ForEach-Object { if($_.Data -eq $false){ $off[$_.InstanceId]=1 } }; Get-PnpDeviceProperty -InstanceId $i -KeyName '{104EA319-6EE2-4701-BD47-8DDBF425BBE5} 2' -ErrorAction SilentlyContinue | Where-Object { $_.Type -ne 'Empty' -and $null -ne $_.Data -and -not $off[$_.InstanceId] } | ForEach-Object { "$($_.Data)|$($n[$_.InstanceId])" } }`]);
  const o = new Map(); for (const l of t.split('\n')) { const m = /^(\d+)\|(.+)$/.exec(l.trim()); if (m) o.set(m[2].replace(/ (Hands-Free|Stereo|Avrcp).*$/i, ''), +m[1]); } return [...o].map(([name, level]) => ({ name, level }));
}
/** The Bluetooth headphones or speaker that just connected, on a Mac: name, battery, and whether it is a speaker. */
export async function heads() {
  const j = JSON.parse(await run('system_profiler', ['SPAudioDataType', 'SPBluetoothDataType', '-json'])), out = (j.SPAudioDataType ?? []).flatMap((x) => x._items ?? []).filter((x) => /bluetooth/.test(x.coreaudio_device_transport ?? '') && +x.coreaudio_device_output > 0), all = (j.SPBluetoothDataType ?? []).flatMap((c) => c.device_connected ?? []).flatMap((d) => Object.entries(d));
  const me = out.find((x) => x.coreaudio_default_audio_output_device === 'spaudio_yes') ?? out[0]; if (!me) return null; const v = all.find(([n]) => n === me._name)?.[1] ?? {}, l = ['device_batteryLevelMain', 'device_batteryLevelLeft', 'device_batteryLevelRight'].map((k) => parseInt(v[k])).filter((n) => n >= 0); return { name: me._name, level: l.length ? Math.min(...l) : null, speaker: /speaker/i.test(v.device_minorType ?? '') };
}
/** A drive that was plugged in, on a Mac. An opened disk image and a folder from the net also appear like one, and say nothing. Nothing on the drive is read. */
export async function driveAt(p) {
  const x = await run('diskutil', ['info', '-plist', p]), g = (k) => new RegExp(`<key>${k}</key>\\s*<(?:string|integer)>([^<]*)<`).exec(x)?.[1], yes = (k) => new RegExp(`<key>${k}</key>\\s*<true\\s*/>`).test(x); if (/disk image/i.test(g('BusProtocol') ?? '') || !(yes('RemovableMediaOrExternalDevice') || yes('RemovableMedia') || yes('Ejectable')) || yes('Internal') && !yes('RemovableMedia')) return null;
  const name = (g('VolumeName') || path.basename(p)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'); return { path: p, name, free: +(g('APFSContainerFree') || g('FreeSpace')) || 0, size: +(g('TotalSize') || g('Size')) || 0 };
}
/** Opens the Windows share panel. True once it is on the screen. */
export const sharePanel = (list) => new Promise((ok) => { if (calm) return ok(true); const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-File', path.join(dir, 'share.ps1'), '-List', list], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }); let b = ''; const t = setTimeout(() => ok(false), 15000), end = (v) => { clearTimeout(t); ok(v); }; p.stdout.on('data', (d) => { b += d; if (/SHOWN/.test(b)) end(true); else if (/ERR/.test(b)) { console.error('share', b.trim()); end(false); } }); p.on('error', () => end(false)); p.on('exit', () => end(false)); });
/** Opens an app again after it was closed. */
export function reopen({ exe, id }) { if (calm) return; if (isWin && id && /WindowsApps/i.test(exe)) return openApp(id); if (isWin) spawn(exe, [], { detached: true, stdio: 'ignore', cwd: path.dirname(exe) }).on('error', (e) => console.error('reopen', e.message)).unref(); else spawn('open', [exe], { detached: true, stdio: 'ignore' }).unref(); }
