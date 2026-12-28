// One button that plays what you like most. It works through the music app itself, so it needs no account, no key and no paid plan.
// Windows: Spotify's own window lists your playlists, and Mote presses Play there. Mac: Music and Spotify take orders from other apps.
import fs from 'node:fs'; import path from 'node:path'; import { app, shell } from 'electron'; import { isWin, isMac, run, Friendly } from './util.js'; import * as host from './host.js';
let prefs, save, song = () => null, open = async () => false; export const begin = (o) => { ({ prefs, save, song = song, open = open } = o); };
const PLAYER = /spotify|apple music|itunes|tidal|deezer|anghami|amazon music|^music$/i, KEEP = 60 * 864e5;
let counted = null, since = 0;
/** Counts a song once it has played for half a minute. Only the album, the artist and how often, and only on this computer. */
export function heard(s, now = Date.now()) {
  if (!s?.playing || !s.album || !PLAYER.test(s.app ?? '')) { since = 0; return; } if (counted?.song !== s.song) { counted = { song: s.song, done: false }; since = now; return; } if (!since) since = now; if (counted.done || now - since < 30000) return; counted.done = true;
  const l = (prefs.heard ??= []), k = l.find((x) => x.album === s.album && x.app === s.app); if (k) { k.n++; k.at = now; k.artist = s.artist; } else l.push({ album: s.album, artist: s.artist, app: s.app, n: 1, at: now }); prefs.heard = l.filter((x) => now - x.at < KEEP).sort((a, b) => b.n - a.n).slice(0, 200); save();
}
export const most = () => (prefs.heard ?? []).filter((x) => x.n >= 2 && (!isWin || /spotify/i.test(x.app))).sort((a, b) => b.n - a.n)[0] ?? null;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
/** Asks the helper that is always there, again and again until it finds it or the time is up. */
async function tunes(what, { name = '', loose = false, wait = 0, opening = false } = {}) { let end = 0, miss = 0; for (;;) { const r = await host.ask('tunes', { do: what, name, loose, window: +(process.env.MOTE_PLAYWIN ?? 0) }, 12000).catch(() => ({ ok: false, why: 'loading' })); end ||= Date.now() + wait;   /* counted from the first answer: the helper itself may still be starting */ if (r.ok || Date.now() >= end || (!opening && (r.why === 'closed' || (r.why === 'missing' && ++miss > 2)))) return r; await pause(300); } }   // opening: a page or the app is still on its way, so not finding it yet means nothing
const q = (s) => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
/** A link shared from Spotify, turned into the address its app understands. */
export const uri = (l) => { const m = /(?:open\.spotify\.com\/(?:intl-\w+\/)?|spotify:)(playlist|album|track|artist)[/:]([A-Za-z0-9]{22})\b/.exec(String(l ?? '')); return m ? `spotify:${m[1]}:${m[2]}` : null; };
/** What can be chosen. */
export async function lists() {
  const m = most(), o = { fav: prefs.fav ?? null, most: isWin ? { album: m?.album ?? null, artist: m?.artist ?? null } : null, names: [], app: isWin ? 'Spotify' : 'Music', why: null, link: isMac };
  if (isWin) { const r = await tunes('list', { wait: 5000 }); if (r?.ok) o.names = [r.names].flat().slice(0, 60); else o.why = r?.why ?? 'closed'; }
  else if (isMac) o.names = await host.osa('set text item delimiters to linefeed\ntell application "Music" to return (name of user playlists whose smart is false or smart is true) as text').then((t) => t.split('\n').map((x) => x.trim()).filter((x) => x && !/^(Library|Music)$/.test(x)).slice(0, 60), () => []);
  return o;
}
export function choose(f) { if (f?.kind === 'most') prefs.fav = { kind: 'most' }; else if (f?.kind === 'list' && f.name) prefs.fav = { kind: 'list', name: String(f.name).slice(0, 200) }; else if (f?.kind === 'link') { const u = uri(f.link); if (!u) return { error: 'Copy the link from Spotify: Share, then Copy link.' }; prefs.fav = { kind: 'link', uri: u, name: 'My Spotify playlist' }; } save(); return now(); }
/** What the button says. */
export function now() { const f = prefs.fav; if (!f) return { name: null }; if (f.kind === 'most') { const m = most(); return { name: m?.album ?? 'what I listen to most', sub: m ? 'Your most listened album' : 'Spotify’s On Repeat, until Mote knows your album' }; } return { name: f.name }; }
const MIX = 'On Repeat';
/** The last thing to try, so the button always plays something you like. */
async function liked(before) { const r = await tunes('play', { name: 'Liked Songs', wait: 1500 }); return !r.ok ? { how: 'no liked', error: 'Mote does not know your album yet. Choose a playlist for now.' } : r.already || (await plays(before)) ? { ok: true, how: 'liked', note: 'Playing Liked Songs. Mote is still learning your album.' } : { how: 'pressed, silent', error: 'Spotify is open, but the music did not start. Press Play there.' }; }
/** Says it worked only when the computer reports music. */
async function plays(before) { for (let i = 0; i < 24; i++) { const s = song(); if (s?.playing && (!before || s.song !== before.song || !before.playing)) return true; await pause(300); } return !!song()?.playing && !before?.playing; }
/** Notes how it went, without any names, so a problem can be found later. */
export async function play() { const t = Date.now(), r = await start(); try { fs.writeFileSync(path.join(app.getPath('userData'), 'music-last.txt'), `${new Date().toISOString()} ${prefs.fav?.kind ?? 'none'} ${r.ok ? 'ok' : r.pick ? 'pick' : 'error'} ${r.how ?? ''} ${Date.now() - t} ms\n`); } catch {} return r; }
async function start() {
  const f = prefs.fav; if (!f) return { pick: true }; const before = song() ? { ...song() } : null, m = f.kind === 'most' ? most() : null; const mix = f.kind === 'most' && !m;   // until an album is known, Spotify's own mix of what you play most
  if (isMac) { await host.osa(f.kind === 'link' ? `tell application "Spotify" to play track ${q(f.uri)}` : `tell application "Music" to play playlist ${q(f.name)}`).catch(() => { throw new Friendly(`${f.kind === 'link' ? 'Spotify' : 'Music'} did not answer. Your Mac may ask you to allow Mote once.`); }); return { ok: true, note: `Playing ${f.name}` }; }
  const name = mix ? MIX : m ? m.album : f.name; if (mix && prefs.noMix > Date.now()) return liked(before); let r = await tunes('play', { name, wait: 5000 });
  if (!r.ok && r.why === 'closed') { if (!(await open())) return { error: 'Mote could not find Spotify on this computer.' }; r = await tunes('play', { name, wait: 25000, opening: true }); }
  if (!r.ok && (m || mix)) { await shell.openExternal(`spotify:search:${encodeURIComponent(mix ? MIX : `${m.album} ${m.artist ?? ''}`.trim())}`); r = await tunes('play', { name, loose: !!m, wait: mix ? 5000 : 9000, opening: true }); }
  if (!r.ok && mix) { prefs.noMix = Date.now() + 7 * 864e5; save(); return liked(before); } if (!r.ok) return { how: r.why, error: r.why === 'closed' ? 'Spotify did not open.' : `${name} is not in the list Spotify shows. Scroll to it in Your Library once, or choose another.` };
  return r.already ? { ok: true, note: `${name} is already on` } : (await plays(before)) ? { ok: true, note: `Playing ${name}` } : { how: 'pressed, silent', error: 'Spotify is open, but the music did not start. Press Play there.' };
}
