// Everything the island shows that comes from the computer: music, copies, the day, the shelf, undo, alerts and sending.
import { app, clipboard, dialog, nativeImage, powerMonitor, safeStorage, shell, systemPreferences } from 'electron';
import * as acts from './acts.js'; import * as music from './music.js';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { isMac, isWin, homeDir, Friendly, run } from './util.js';
import * as host from './host.js'; import * as clips from './clips.js'; import * as day from './day.js'; import * as share from './share.js'; import * as lyrics from './lyrics.js'; import * as agents from './agents.js'; import * as sky from './sky.js'; import * as once from './once.js'; import { coverOf, faceOf, faceOfApp, faceOfMic } from './faces.js'; import crypto from 'node:crypto';
import { startWatch, stopWatch, setAlerts } from './watch.js'; import { watchMoves, moves, moveBack, stopMoves } from './moves.js';
let say, prefs, savePrefs, describe, busy = () => {}, onBar = () => {}, front = '', song = null, closed = [], cover = 0, grip = false, held = false, quietUntil = 0, dayT, told = new Set(), muted = false, access = null;
export const DEFAULTS = { acts: true, downloads: false, home: 'top', hover: true, clips: true, alerts: 'off', alertApps: [], alertSeen: [], calendars: [], ownCalendar: false, shelf: [], hideShare: false, receive: false, code: null, lights: true, claude: false, claudeKey: null, stay: isMac ? 'always' : 'auto', look: 'black', lyrics: true, verse: false, weather: true, city: null, leave: true, room: false, size: 'fit', brain: 'pc', mails: [], away: [], once: true, hushed: {} };
export const picture = { no: false };   // the Mac says Mote may see the screen, and still hands over nothing
export const state = () => ({ song, cover, grip, held, front, closed: closed.length });

/** One lively colour from a cover, bright enough to read on black. */
export function tint(im) {
  const b = im.resize({ width: 12, height: 12 }).toBitmap(), hues = Array.from({ length: 12 }, () => [0, 0, 0, 0]);
  for (let i = 0; i < b.length; i += 4) { const [B, G, R] = [b[i] / 255, b[i + 1] / 255, b[i + 2] / 255], mx = Math.max(R, G, B), d = mx - Math.min(R, G, B); if (d < 0.12 || mx < 0.2) continue; const h = (mx === R ? ((G - B) / d + 6) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4) / 6, w = d * mx, x = hues[Math.floor(h * 12) % 12]; x[0] += w; x[1] += R * w; x[2] += G * w; x[3] += B * w; }
  const top = hues.sort((a, c) => c[0] - a[0])[0]; if (top[0] < 0.6) return '#e8e8ed'; let [r, g, bl] = [1, 2, 3].map((i) => top[i] / top[0]); const mx = Math.max(r, g, bl), mn = Math.min(r, g, bl), s = 0.62 / Math.max(0.62, (mx - mn) / mx); [r, g, bl] = [r, g, bl].map((v) => (1 - ((mx - v) / mx) * s) * 0.96); const y = 0.2126 * r + 0.7152 * g + 0.0722 * bl, up = y < 0.42 ? (0.42 - y) / (1 - y) : 0; return `rgb(${[r, g, bl].map((v) => Math.round((v + (1 - v) * up) * 255))})`;
}
/** The cover's two strongest colours, as light. Dark orange on black turns brown, so warm colours lean to red as they fade, and every colour keeps its strength. */
export function glow(im) {
  const b = im.resize({ width: 24, height: 24 }).toBitmap(), bins = new Map(); for (let i = 0; i < b.length; i += 4) {
    const [R, G, B] = [b[i + 2], b[i + 1], b[i]].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }), l = Math.cbrt(0.4122 * R + 0.5363 * G + 0.0815 * B), m = Math.cbrt(0.2119 * R + 0.6807 * G + 0.1074 * B), s = Math.cbrt(0.0883 * R + 0.2817 * G + 0.63 * B), A = 1.978 * l - 2.4286 * m + 0.4506 * s, C = 0.0259 * l + 0.7828 * m - 0.8087 * s, c = Math.hypot(A, C); if (c < 0.035) continue; const h = (Math.atan2(C, A) * 180 / Math.PI + 360) % 360, k = Math.floor(h / 30), x = bins.get(k) ?? { w: 0, a: 0, b: 0 }; x.w += c; x.a += A; x.b += C; bins.set(k, x);
  }
  const top = [...bins.values()].sort((x, y) => y.w - x.w).map((x) => ({ w: x.w, h: (Math.atan2(x.b, x.a) * 180 / Math.PI + 360) % 360 })), all = top.reduce((a, x) => a + x.w, 0); if (all < 2) return ['oklch(.5 .012 260)', 'oklch(.42 .012 260)'];
  const far = (x, y) => Math.min(Math.abs(x - y), 360 - Math.abs(x - y)), one = top[0].h, two = top.find((x) => far(x.h, one) > 45 && x.w > all * 0.08)?.h ?? (one + 320) % 360, warm = (h) => (h > 35 && h < 112 ? 30 - (h - 35) * 0.08 : h); return [`oklch(.6 .19 ${warm(one).toFixed(0)})`, `oklch(.54 .17 ${warm(two).toFixed(0)})`];
}
const NICE = [[/spotify/i, 'Spotify'], [/chrome/i, 'Chrome'], [/msedge|edge/i, 'Edge'], [/firefox|308046B0AF4A39CB/i, 'Firefox'], [/opera/i, 'Opera'], [/brave/i, 'Brave'], [/ZuneMusic|ZuneVideo/i, 'Media Player'], [/vlc/i, 'VLC'], [/apple.*music/i, 'Apple Music'], [/foobar/i, 'foobar2000'], [/tidal/i, 'TIDAL'], [/deezer/i, 'Deezer'], [/whatsapp/i, 'WhatsApp'], [/telegram/i, 'Telegram']];
const niceApp = (a) => NICE.find(([r]) => r.test(a))?.[1] ?? (isMac ? a : '');

function dress(s, bytes) { try { const im = nativeImage.createFromBuffer(bytes), z = im.getSize(); if (!im.isEmpty()) { const k = Math.min(z.width, z.height), sq = im.crop({ x: Math.round((z.width - k) / 2), y: Math.round((z.height - k) / 2), width: k, height: k }); s.art = sq.resize({ width: Math.min(k, 240), quality: 'best' }).toDataURL(); s.tint = tint(sq); s.glow = glow(sq); } } catch (e) { console.error('cover', e.message); } }
/** The cover of a Spotify song, from Spotify's own public page for it. Only used when the computer does not hand the cover over. */
const sleeves = new Map(); async function sleeve(track) {
  if (!/^spotify:track:[A-Za-z0-9]{22}$/.test(track)) return null; if (sleeves.has(track)) return sleeves.get(track); if (sleeves.size > 20) sleeves.delete(sleeves.keys().next().value);
  try { const o = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(track)}`, { signal: AbortSignal.timeout(9000) }).then((r) => (r.ok ? r.json() : null)), u = new URL(o?.thumbnail_url ?? 'x:'); if (u.protocol !== 'https:' || !/(^|\.)(scdn\.co|spotifycdn\.com)$/.test(u.hostname)) return null; const b = Buffer.from(await fetch(u, { signal: AbortSignal.timeout(9000) }).then((r) => r.arrayBuffer())); sleeves.set(track, b); return b; } catch (e) { console.error('sleeve', e.message); return null; }
}
/** A song without a picture. Its number is tried at once, the public list a little later, and both again if the net or the other side was busy. */
async function bare(id, i) {
  const on = () => song?.song === id && !song.art; if (!on()) return; const b = (song.track && (await sleeve(song.track))) || (i && on() ? await coverOf(song) : null); if (!on()) return; if (b) { dress(song, b); if (song.art) return say('media', song); }
  clearTimeout(bareT); if (i < 3) bareT = setTimeout(bare, [1800, 3500, 7000][i], id, i + 1);
}
let askedAt = 0, bareT, onTap = () => {};
/** On a Mac, everyday apps fill the screen too. With Always, Mote stays there, except over a game, or over the app whose film or music is playing. A page in a browser is no film, even while a video plays on it. A short pause does not bring it back at once. */
let full = 0, fullBy = '', fullGame = false, fullPage = false, from = '', stoppedAt = 0, coverT; const plain = (a) => String(a ?? '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), sameApp = (a, b) => { a = plain(a); b = plain(b); return !!a && !!b && (a.startsWith(b) || b.startsWith(a)); };
function seeCover() {
  clearTimeout(coverT); const left = song && !song.playing ? 30000 - (Date.now() - stoppedAt) : 0, watching = !!song && !fullPage && sameApp(from, fullBy) && (song.playing || left > 0), v = full === 2 && prefs.stay === 'always' && !fullGame && !watching ? 0 : full;
  if (full === 2 && watching && !song.playing) coverT = setTimeout(seeCover, left + 50); if (v === cover) return; cover = v; if (cover === 2) busy(); onBar(); say('cover', cover);
}
function heard(m) {
  switch (m.t) {
    case 'media': {
      if (!m.on) { song = null; say('media', null); if (isMac) seeCover(); return; } if (song?.playing && !m.playing) stoppedAt = Date.now(); from = m.app; if (isMac) queueMicrotask(seeCover);
      const same = song && song.song === m.song, s = { ...m, app: niceApp(m.app), art: same ? song.art : null, glow: same ? song.glow : null, tint: same ? song.tint : '#e8e8ed', fresh: !same };
      if (m.art) dress(s, Buffer.from(m.art, 'base64')); else if (same && !s.track) { s.track = song.track; }
      if (same && song.dur > s.dur && song.dur - s.dur <= 13) s.dur = song.dur;   // with crossfade on, the Mac takes the seconds of the fade off, and Spotify itself does not. The whole song counts, so the end does not jump
      if (!same) clearTimeout(bareT); if (!s.art && (!same || (m.track && !song.track))) { clearTimeout(bareT); bareT = setTimeout(bare, 0, m.song, 0); }
      delete s.t; const id = m.app; s.icon = same ? song.icon : null; song = s; say('media', s); song.fresh = false; if (!s.icon) host.appIcon(id).then((i) => { if (i && song === s) { s.icon = i; say('media', s); } }); return;
    }
    case 'clip': if (waiting && !m.secret) seek(); if (!prefs.clips) return; if (m.secret) return; clips.take(describe).then((c) => c && say('clips')).catch((e) => console.error('clips', e.message)); return;
    case 'closed': { if (/(electron|mote|setup|install|unins|update)[^\\/]*$/i.test(m.exe)) return; closed = [{ ...m, at: Date.now() }, ...closed.filter((c) => c.exe !== m.exe)].slice(0, 8); return say('undo'); }
    case 'cover': if (isMac) { full = m.level; fullBy = m.by ?? ''; fullGame = !!m.game; fullPage = !!m.page; return seeCover(); } cover = m.level; grip = !!m.grip; held = !!m.held; say('grip', { grip, held }); if (cover === 2) busy(); onBar(); return say('cover', m.level);
    case 'front': front = m.app ?? ''; say('front', front); return onBar();
    case 'mic': return acts.heardMic(m, faceOfMic);
    case 'cam': return acts.heardCam(m, faceOfMic);
    case 'ears': return void earsIn(m).catch((e) => console.error('headphones', e.message));
    case 'drive': return void driveIn(m).catch((e) => console.info('drive', e.message.slice(0, 80)));
    case 'drag': return say('dragging', m.on);
    case 'press': return say('press');
    case 'tap': return onTap(m);
    case 'notch': // Without a notch, whatever is always in the middle of the menu bar lies on top of somebody's menus. So there it shows only while something is going on, unless it is chosen again.
      if (isMac && !m.h && !prefs.noNotch) { prefs.noNotch = true; if (prefs.stay === 'always') { prefs.stay = 'auto'; say('settings'); } savePrefs(); } return say('notch', { w: m.w, h: m.h });
    case 'alerts': access = m.access; muted = !!m.muted; return say('settings');
    case 'alert': return void alertIn(m).catch((e) => console.error('alert', e.message));
  }
}
/** Headphones that connect, with their battery if they tell it within a few seconds. Headphones often come and go twice while they connect, so the same ones are named once in two minutes. */
const heardEars = new Map(); async function earsIn(m) {
  if (prefs.acts === false || cover === 2) return; const slow = (p, ms) => Promise.race([p.catch(() => null), new Promise((r) => setTimeout(r, ms, null))]);
  if (isMac) { await new Promise((r) => setTimeout(r, 1200)); m = await slow(host.heads(), 8000); } if (!m?.name) return; const now = Date.now(); if (now - (heardEars.get(m.name) ?? -9e9) < 12e4) return; heardEars.set(m.name, now);
  const level = isMac ? m.level : (await slow(host.batteries(), 5000))?.find((b) => plain(b.name) === plain(m.name))?.level ?? null; say('ears', { name: String(m.name).slice(0, 80), speaker: !!m.speaker, level });
}
async function driveIn(m) { if (prefs.acts === false) return; const d = isMac ? await host.driveAt(m.path) : m; if (d) say('drive', { path: d.path, name: String(d.name || 'USB drive').slice(0, 80), free: d.free, size: d.size }); }
/** Looking into Downloads is asked for by the Mac itself, once. So Mote only looks after somebody turned it on. */
async function downloads(on) { const d = app.getPath('downloads'); if (!on) { acts.watchDir(null); return true; } try { await fs.promises.readdir(d); acts.watchDir(d); return true; } catch (e) { console.info('downloads', e.code); return false; } }
const isPhone = (a) => /YourPhone|PhoneExperienceHost|Phone ?Link/i.test(`${a.aumid} ${a.app}`);
async function alertIn(a) {
  if (/mote/i.test(a.app)) return; if (!prefs.alertSeen.includes(a.app)) { prefs.alertSeen = [...prefs.alertSeen, a.app].slice(-30); savePrefs(); }
  const want = prefs.alerts === 'all' || (prefs.alerts === 'phone' && isPhone(a)) || (prefs.alerts === 'apps' && prefs.alertApps.includes(a.app)); if (!want || prefs.hideShare && Date.now() < quietUntil) return;
  const [title, ...rest] = a.text.map((t) => String(t).trim()).filter(Boolean), text = rest.join('  ').slice(0, 300), eta = /(\d{1,3})\s*(?:min(?:ute)?s?\b|دقائق|دقيقة)/i.exec(`${title} ${text}`);
  const icon = await faceOf(a, [prefs.region, prefs.city?.country, app.getLocaleCountryCode()], 1500, once.hush);
  say('alert', { app: a.app, icon, title: (title ?? a.app).slice(0, 120), text, eta: eta ? `${eta[1]} min` : null });
}

const region = () => { try { return isWin ? app.getLocaleCountryCode() || null : null; } catch { return null; } };

// ---------- The day ----------
const links = () => prefs.calendars.map((c) => { try { return c.lock ? safeStorage.decryptString(Buffer.from(c.lock, 'base64')) : c.link; } catch { return null; } }).filter(Boolean);
const lock = (l) => { try { return !isMac && safeStorage.isEncryptionAvailable() ? { lock: safeStorage.encryptString(l).toString('base64') } : { link: l }; } catch { return { link: l }; } };   // a calendar link is a secret, so it is not kept as plain text
export async function today(force) { const has = links().length > 0 || prefs.ownCalendar, d = has ? await day.upcoming({ links: links(), own: prefs.ownCalendar, force }) : { list: [], errors: 0 }; return { has, errors: d.errors, events: d.list.slice(0, 12) }; }
async function dayTick() { try { const { events } = await today(); for (const e of events) { const m = (e.start - Date.now()) / 6e4; for (const at of [10, 1]) { const k = `${e.id}|${at}`; if (!e.allDay && m > at - 1.2 && m <= at && !told.has(k)) { told.add(k); say('soon', { ...e, mins: Math.max(1, Math.round(m)) }); } } } say('day', events); } catch (e) { console.error('day', e.message); } }

// Linking a calendar: its own page opens, the person presses Copy there, and Mote notices by itself. Nothing has to be pasted, and no password is ever asked for.
const CAL = { google: ['Google Calendar', 'https://calendar.google.com/calendar/u/0/r/settings'], outlook: ['Outlook', 'https://outlook.live.com/calendar/0/options/calendar/SharedCalendars'], apple: ['iCloud', 'https://www.icloud.com/calendar/'] }; let waiting = null;
async function seek() { const w = waiting; if (!w || Date.now() > w.until) { waiting = null; return; } const l = day.calLink(await clipboard.readText()); if (!l || w.busy === l) return; w.busy = l; const r = await addCal(l, CAL[w.who]?.[0]); w.busy = null; if (r.ok) waiting = null; say('calendar', r); }
async function addCal(link, name) {
  try { await day.check(link); } catch (e) { return { error: e instanceof Friendly ? e.message : 'That calendar could not be read. Check your internet, then copy the link again.' }; }
  const file = !/^https:/.test(link), n = name ?? (file ? path.basename(link).replace(/\.ics$/i, '') : new URL(link).hostname.replace(/^(www|calendar|outlook)\./, '')), same = links(); if (!same.includes(link)) prefs.calendars = [...prefs.calendars, { name: n, ...lock(link) }]; savePrefs(); day.forgetDay(); const d = await today(true); dayTick(); say('settings'); return { ok: true, name: n, count: d.events.length, next: d.events[0]?.title ?? null };
}

// ---------- Undo ----------
const ago = () => Date.now() - 864e5;
async function undoList() { const bin = await host.binned(8).catch((e) => { console.error('bin', e.message); return []; }); return { apps: await Promise.all(closed.map(async ({ exe, id, name, title, at }) => ({ exe, name, title, at, icon: await Promise.race([faceOfApp({ id, exe }), new Promise((r) => setTimeout(r, 500, null))]) }))), files: bin.filter((b) => !b.at || b.at > ago()), moves: moves() }; }
export async function undoLatest() { const l = await undoList(), c = [...l.apps.map((x) => ({ k: 'app', id: x.exe, at: x.at, n: x.name })), ...l.files.map((x) => ({ k: 'file', id: x.id, at: x.at ?? 0, n: x.name })), ...l.moves.map((x) => ({ k: 'move', id: x.id, at: x.at, n: x.name }))].sort((a, b) => b.at - a.at)[0]; return c ? undo(c) : { note: 'Nothing to bring back.' }; }
async function undo({ k, id }) {
  if (k === 'app') { const c = closed.find((x) => x.exe === id); if (!c) return { note: 'That is already open.' }; if (!fs.existsSync(c.exe)) return { error: 'That app is not on this computer any more.' }; closed = closed.filter((x) => x !== c); host.reopen(c); return { ok: true, note: `${c.name} is back.` }; }
  const said = { EXISTS: 'Something with the same name is already there, so nothing was moved.', GONE: 'That file is no longer there.' };
  if (k === 'move') { const r = moveBack(id); return said[r] ? { error: said[r] } : { ok: true, note: `${path.basename(r)} is back.` }; }
  try { const p = await host.unbin(id); return { ok: true, note: `${p ? path.basename(p) : id} is back.`, path: p }; } catch (e) { return { error: said[Object.keys(said).find((x) => e.message.includes(x))] ?? 'That could not be put back.' }; }
}

// ---------- Sending between computers ----------
async function listen() { share.stopReceive(); if (!prefs.receive || !share.goodCode(prefs.code ?? '')) return; const dir = path.join(app.getPath('downloads'), 'Mote'); fs.mkdirSync(dir, { recursive: true }); await share.receive({ code: prefs.code, dir, onFiles: ({ from, files }) => { keep(files); say('got', { from, files }); } }).catch((e) => { console.error('receive', e.message); say('trouble', e.code === 'EADDRINUSE' ? 'Another copy of Mote is already receiving files.' : 'Mote could not get ready to receive files.'); }); }
export async function send(c) { if (c.files.some((f) => fs.statSync(f).isDirectory())) throw new Friendly('Pack the folder into a zip first, then send that.'); if (!share.goodCode(prefs.code ?? '')) return { setup: 'pair' }; c.progress(0.02, 'Looking for your other computer'); const peer = await share.findPeer({ code: prefs.code, wait: 4000 }); if (!peer) throw new Friendly('Your other computer did not answer. Open Mote there, turn on “Receive files” with the same code, and use the same Wi-Fi.'); c.progress(0.05, `Sending to ${peer.name}`); await share.toComputer({ code: prefs.code, peer, files: c.files, signal: c.signal, progress: c.progress }); return { brief: true, note: `Sent to ${peer.name}.` }; }
export async function toPhone(files) { if (files.some((f) => fs.statSync(f).isDirectory())) throw new Friendly('Pack the folder into a zip first, then send that.'); const r = await share.toPhone({ files, onSent: (n) => say('sent', n) }); return { qr: r.qr, link: r.url, note: 'Scan this, or open the link in any browser on the same Wi-Fi: phone, tablet, Mac or PC. It stops working after 10 minutes.' }; }
export async function fromPhone() { const dir = path.join(app.getPath('downloads'), 'Mote'); fs.mkdirSync(dir, { recursive: true }); const r = await share.toPhone({ inbox: dir, onGot: (f) => { keep([f]); say('got', { from: 'your phone', files: [f] }); } }); return { qr: r.qr, link: r.url, note: 'Point your phone’s camera at this, then choose what to send. It has to be on the same Wi-Fi.' }; }

// ---------- Shelf ----------
export function keep(files) { prefs.shelf = [...new Set([...files, ...prefs.shelf])].slice(0, 40); savePrefs(); say('shelf'); }
async function shelf() { prefs.shelf = prefs.shelf.filter((f) => fs.existsSync(f)); return (await Promise.all(prefs.shelf.map(describe))).filter(Boolean); }

const flag = (k) => (v) => { prefs[k] = !!v; };
const SET = { once: flag('once'), downloads: flag('downloads'), away: (v) => { if (Array.isArray(v)) prefs.away = [...new Set(v.map((x) => String(x).slice(0, 80)).filter(Boolean))].slice(0, 40); }, hover: flag('hover'), clips: flag('clips'), hideShare: flag('hideShare'), lights: flag('lights'), claude: flag('claude'), lyrics: flag('lyrics'), weather: flag('weather'), leave: flag('leave'), acts: (v) => { flag('acts')(v); acts.settingsChanged(); }, size: (v) => { if (['slim', 'fit', 'big'].includes(v)) prefs.size = v; }, room: flag('room'), brain: (v) => { if (['pc', 'claude', 'chatgpt'].includes(v)) prefs.brain = v; }, degrees: (v) => { if (['c', 'f'].includes(v)) { prefs.degrees = v; sky.forget(); } }, verse: flag('verse'), stay: (v) => { if (['always', 'auto'].includes(v)) prefs.stay = v; }, look: (v) => { if (['black', 'glass'].includes(v)) prefs.look = v; }, receive: flag('receive'), ownCalendar: flag('ownCalendar'), home: (v) => { if (['top', 'side'].includes(v)) prefs.home = v; }, alerts: (v) => { if (['off', 'phone', 'apps', 'all'].includes(v)) prefs.alerts = v; }, alertApps: (v) => { if (Array.isArray(v)) prefs.alertApps = v.map(String).slice(0, 30); }, code: (v) => { if (share.goodCode(v)) prefs.code = v; } };
export function settings() { const { once: on1, away, acts: ac, hover, clips: c, alerts, alertApps, alertSeen, ownCalendar, hideShare, receive, code, lights, home, claude, stay, look, lyrics: ly, verse, weather, city, leave, room, brain, size } = prefs; return { downloads: !!prefs.downloads, once: on1 !== false, away: Array.isArray(away) ? away : [], acts: ac, size, leave, room, brain, weather, city: city?.name ?? null, degrees: sky.unit(prefs), claude, stay, look, lyrics: ly, verse, home, hover, clips: c, alerts, alertApps, alertSeen, ownCalendar, hideShare, receive, code, lights, calendars: prefs.calendars.map((x) => x.name), muted: isWin && muted, access, mac: isMac, screenOk: !isMac || systemPreferences.getMediaAccessStatus('screen') === 'granted', screenNo: picture.no }; }
const noteFile = () => path.join(app.getPath('userData'), 'scratch.txt');
/** The music app on this computer, for when nothing is playing. */
const PLAYERS = [/^spotify$/i, /^apple music$/i, /^music$/i, /^youtube music$/i, /^(tidal|deezer|anghami|amazon music|itunes)$/i], player = async () => { const l = await host.installedApps().catch(() => []); for (const r of PLAYERS) { const a = l.find((x) => r.test(x.name)); if (a) return a; } return null; };
/** What the interface may ask for. Everything not named here is refused. */
export const calls = {
  media: ({ do: what, to }) => (['toggle', 'next', 'prev', 'seek'].includes(what) ? process.env.MOTE_CALM ? true : host.media(what, to, song?.via).then(() => true, (e) => { console.error('media', e.message); return false; }) : false),
  volume: ({ to } = {}) => host.volume(to == null ? null : Math.max(0, Math.min(1, +to || 0))).catch(() => null),
  'song-now': async () => { if (!isMac || song || Date.now() - askedAt < 8000) return null; askedAt = Date.now(); const r = await host.playerSays(); if (r?.title && !song) heard({ t: 'media', on: true, song: [r.app, r.title, r.artist, r.album].join('|'), ...r, at: Date.now(), next: true, prev: true, seek: r.dur > 0 }); return r?.refused ? { refused: r.refused } : null; },
  lyrics: () => (prefs.lyrics && song ? lyrics.find(song) : { off: true }),
  outputs: () => host.outputs().catch(() => []), 'use-output': (id) => host.useOutput(String(id)).then(() => true, () => false),
  today: () => today().catch(() => ({ has: true, errors: 1, events: [] })), batteries: () => host.batteries().catch((e) => { console.error('batteries', e.message); return []; }),
  'cal-open': (who) => { if (!CAL[who]) return false; waiting = { who, until: Date.now() + 6e5 }; shell.openExternal(CAL[who][1]); return true; }, 'cal-stop': () => { waiting = null; return true; },
  'cal-file': async () => { const r = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'Calendar', extensions: ['ics'] }] }); return r.canceled ? null : addCal(r.filePaths[0]); },
  'add-calendar': async (l) => { const link = day.linkOf(l); if (!link) return { error: 'Paste a link that starts with https:// or webcal://' }; try { await day.check(link); } catch (e) { return { error: e instanceof Friendly ? e.message : 'That calendar could not be read. Check the link and your internet.' }; } prefs.calendars = [...prefs.calendars, { name: new URL(link).hostname.replace(/^(www|calendar|outlook)\./, ''), ...lock(link) }]; savePrefs(); day.forgetDay(); dayTick(); return { ok: true }; },
  'drop-calendar': (i) => { prefs.calendars = prefs.calendars.filter((_, n) => n !== i); savePrefs(); day.forgetDay(); dayTick(); return true; },
  weather: () => sky.sky({ __proto__: null, ...prefs, region: region() }, (c) => { if (c) prefs.city = c; savePrefs(); }), cities: (n) => sky.cities(n).catch(() => null),
  'use-city': (c) => { if (!c || !Number.isFinite(+c.lat) || !Number.isFinite(+c.lon)) return false; prefs.city = { name: String(c.name).slice(0, 60), lat: +c.lat, lon: +c.lon, country: String(c.country ?? '').slice(0, 2) }; prefs.weather = true; savePrefs(); sky.forget(); say('settings'); return true; },
  'find-me': async () => { if (!isWin) return { error: 'Type your city instead.' }; try { const r = JSON.parse(await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(import.meta.dirname, 'host', 'where.ps1')])); if (r.no) return { error: 'Windows is not sharing your location. Turn it on under Privacy, Location, or type your city.' }; prefs.city = { name: 'My location', lat: r.lat, lon: r.lon, country: /^[A-Z]{2}$/.test(r.country) ? r.country : '' }; savePrefs(); sky.forget(); say('settings'); return { ok: true }; } catch { return { error: 'Your place could not be found. Type your city instead.' }; } }, 'set-city': async (n) => { try { const c = await sky.findCity(n); if (!c) return { error: 'No city by that name. Check the spelling.' }; prefs.city = c; prefs.weather = true; savePrefs(); sky.forget(); say('settings'); return { ok: true, name: c.name }; } catch { return { error: 'That needs the internet for a moment. Try again.' }; } },
  'fav-now': () => music.now(), 'fav-lists': () => music.lists(), 'fav-choose': (f) => music.choose(f), 'fav-play': () => music.play().catch((e) => { console.error('music', e.message); return { error: e instanceof Friendly ? e.message : 'That did not work. Open your music app and try once more.' }; }),
  player: async () => { const a = await player(); return a && { name: a.name, icon: await host.appIcon(a.id) }; }, 'open-player': async () => { const a = await player(); if (a) host.openApp(a.id); return !!a; },
  join: (u) => { const j = day.joinOf(String(u)); if (j) shell.openExternal(j); return !!j; },
  shelf, 'shelf-add': (f) => { keep(f.map(String).filter((x) => fs.existsSync(x))); return shelf(); }, 'shelf-drop': (f) => { prefs.shelf = f ? prefs.shelf.filter((x) => x !== f) : []; savePrefs(); return shelf(); },
  'clip-list': (q) => clips.find(String(q ?? '')), 'clip-pin': (id) => { clips.pin(id); return clips.find(); }, 'clip-forget': (id) => { clips.forget(id); return clips.find(); },
  'clip-copy': (id) => clips.putBack(id), 'clip-use': (id) => { const c = clips.get(id); return c ? (c.files ? { files: c.files.filter((f) => fs.existsSync(f)) } : c.pic ? { files: [c.pic], label: 'Copied picture' } : c.kind === 'link' ? { url: c.text.trim() } : { text: c.text }) : null; },
  'undo-list': async () => { if (isMac) watchMoves(places()); return undoList(); }, 'undo-do': undo,
  settings, set: async ({ k, v }) => { const before = prefs.alerts; if (!Object.hasOwn(SET, k)) return settings(); if (k === 'downloads') { if (!isMac) return settings(); if (!(await downloads(!!v))) return { ...settings(), error: 'Your Mac did not allow it. Turn on Mote in System Settings, Privacy & Security, Files & Folders.' }; } SET[k](v); if (k === 'stay' && isMac) seeCover(); if (k === 'once' || k === 'alerts') once.changed().catch(() => {}); if (k === 'receive' && v && !share.goodCode(prefs.code ?? '')) prefs.code = share.newCode(); savePrefs(); if (k === 'alerts' && (before === 'off') !== (prefs.alerts === 'off')) { access = null; setAlerts(prefs.alerts === 'off' ? 'off' : 'on'); } if (k === 'receive' || k === 'code') await listen(); if (k === 'ownCalendar') { day.forgetDay(); dayTick(); } if (k === 'clips' && !v) clips.forget(); if (k === 'claude') { try { if (v) { prefs.claudeKey ??= crypto.randomBytes(18).toString('base64url'); if (!(await agents.serve(prefs.claudeKey, (m) => say('claude', m)))) throw new Friendly('Another copy of Mote is already connected.'); agents.link(prefs.claudeKey); } else { agents.stop(); agents.unlink(); } } catch (e) { prefs.claude = !v; if (v) agents.stop(); say('settings'); savePrefs(); return { ...settings(), error: e instanceof Friendly ? e.message : 'Claude Code could not be connected.' }; } savePrefs(); } say('settings'); return settings(); },
  'claude-list': () => agents.list(), 'claude-answer': ({ id, yes }) => agents.answer(String(id), yes === true ? true : yes === false ? false : null),
  'new-code': async () => { prefs.code = share.newCode(); savePrefs(); await listen(); return settings(); },
  'alert-settings': () => { shell.openExternal('ms-settings:notifications'); return true; },
  scratch: (t) => { if (typeof t === 'string') { fs.writeFileSync(noteFile(), t.slice(0, 200000)); return true; } try { return fs.readFileSync(noteFile(), 'utf8'); } catch { return ''; } },
  'send-info': () => ({ mac: isMac, paired: share.goodCode(prefs.code ?? '') }), peer: () => (share.goodCode(prefs.code ?? '') ? share.findPeer({ code: prefs.code, wait: 5000 }) : null),
  'stop-sharing': () => { share.stopPhone(); return true; },
};
const places = () => ['desktop', 'downloads', 'documents'].map((p) => app.getPath(p));
export function begin(o) {
  if (o.tap) onTap = o.tap;
  ({ say, prefs, savePrefs, describe } = o); music.begin({ prefs, save: savePrefs, song: () => song, open: async () => { const l = await host.installedApps().catch(() => []), a = l.find((x) => /^spotify$/i.test(x.name)); if (!a) return false; host.openApp(a.id); return true; } }); busy = o.busy ?? busy; onBar = o.bar ?? onBar; if (o.quiet) return; if (prefs.clips) clips.load();
  once.begin({ prefs, save: savePrefs }); once.start().catch(() => {}); startWatch(heard, prefs.alerts === 'off' ? 'off' : 'on'); if (isWin) watchMoves(places()); listen(); if (prefs.claude && prefs.claudeKey) agents.serve(prefs.claudeKey, (m) => { say('claude', m); acts.push(); });
  acts.begin({ tell: (l) => say('acts', l), on: () => prefs.acts !== false, claude: () => (prefs.claude ? agents.list() : []), limit: () => (prefs.claude ? agents.limit() : null), done: (d) => say('loaded', d), back: () => say('claude-back'), dir: isWin ? app.getPath('downloads') : null, folders: isMac });
  if (isMac && prefs.downloads) downloads(true);
  powerMonitor.on('on-ac', () => say('power', true)); powerMonitor.on('on-battery', () => say('power', false));
  host.minding(); setInterval(() => music.heard(song), 5000).unref?.(); dayTick(); dayT = setInterval(dayTick, 30000); powerMonitor.on('resume', () => { day.forgetDay(); dayTick(); });
}
export const testHeard = heard;
/** While Mote is hidden by hand, Windows shows its messages itself again. */
export const unseen = (v) => (v ? once.stop() : once.start()).catch(() => {});
export function end() { once.stop(true); agents.stop(); clearInterval(dayT); stopWatch(); stopMoves(); share.stopPhone(); share.stopReceive(); clips.save(true); }
