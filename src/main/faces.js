// The icon of the app a message is from. Phone Link shows every message of a phone under its own name, but notes with each one which app on the phone it came from.
// That app's icon is asked for once at Apple's public App Store list, by the app's id alone, and kept on this computer from then on.
import fs from 'node:fs'; import path from 'node:path'; import { app, nativeImage } from 'electron'; import { isMac, isWin } from './util.js'; import * as host from './host.js'; import { tidy, twins } from './lyrics.js';
const ID = /^[A-Za-z0-9][\w-]*(\.[\w-]+){1,8}$/, had = new Map(), dir = () => path.join(app.getPath('userData'), 'faces');
/** The same apps have other ids on an Android phone, and none at all on the web. */
const SAME = { 'com.whatsapp': 'net.whatsapp.WhatsApp', 'com.instagram.android': 'com.burbn.instagram', 'org.telegram.messenger': 'ph.telegra.Telegraph', 'com.facebook.orca': 'com.facebook.Messenger', 'com.facebook.katana': 'com.facebook.Facebook', 'com.snapchat.android': 'com.toyopagroup.picaboo', 'com.ss.android.ugc.trill': 'com.zhiliaoapp.musically', 'com.twitter.android': 'com.atebits.Tweetie2', 'com.discord': 'com.hammerandchisel.discord', 'com.google.android.gm': 'com.google.Gmail', 'com.google.android.youtube': 'com.google.ios.youtube', 'com.spotify.music': 'com.spotify.client' };
const SITES = { 'web.whatsapp.com': 'net.whatsapp.WhatsApp', 'www.instagram.com': 'com.burbn.instagram', 'web.telegram.org': 'ph.telegra.Telegraph', 'www.messenger.com': 'com.facebook.Messenger', 'www.facebook.com': 'com.facebook.Facebook', 'discord.com': 'com.hammerandchisel.discord', 'mail.google.com': 'com.google.Gmail', 'x.com': 'com.atebits.Tweetie2', 'www.youtube.com': 'com.google.ios.youtube' };
/** Which app, from what Windows keeps of a message. Only the sender's id is looked at, never the words. */
export function whose(xml) {
  const plain = (s) => { s = s.replaceAll('&amp;', '&'); try { return decodeURIComponent(s); } catch { return s; } }, l = plain(/\blaunch="([^"]*)"/.exec(xml)?.[1] ?? ''), p = /[?&;]?packagename=([^&;"\s]+)/i.exec(l)?.[1]; if (p && ID.test(p)) return SAME[p] ?? p;
  const site = /placement="attribution"[^>]*>\s*(?:https?:\/\/)?([\w.-]+)\s*</i.exec(xml)?.[1]?.toLowerCase(); return SITES[site] ?? null;
}
/** The message as Windows keeps it: which app it is from, and under which name Windows lists that sender. */
let Db; async function note(id) {
  if (!isWin || !Number.isInteger(id)) return null; let d; try { Db ??= (await import('node:sqlite')).DatabaseSync; d = new Db(path.join(process.env.LOCALAPPDATA, 'Microsoft/Windows/Notifications/wpndatabase.db'), { readOnly: true, timeout: 200 }); const r = d.prepare("select n.Payload, h.PrimaryId from Notification n join NotificationHandler h on h.RecordId = n.HandlerId where n.Id = ? and n.Type = 'toast'").get(id); return r ? { app: whose(Buffer.from(r.Payload).toString('utf8')), sender: r.PrimaryId } : null; } catch (e) { console.info('no source for a message:', e.message.slice(0, 80)); return null; } finally { try { d?.close(); } catch {} }
}
async function store(id, places) {
  const f = path.join(dir(), `${id}.png`); try { return `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`; } catch {}
  for (const c of [...new Set([...places, 'US'].filter((x) => /^[A-Za-z]{2}$/.test(x ?? '')).map((x) => x.toLowerCase()))]) {
    const r = await fetch(`https://itunes.apple.com/lookup?bundleId=${encodeURIComponent(id)}&country=${c}&entity=software`, { signal: AbortSignal.timeout(6000) }); if (!r.ok) continue; const u = (await r.json()).results?.[0]?.artworkUrl100; if (!u || !/^https:\/\/[\w.-]+\.mzstatic\.com\//.test(u)) continue;
    const i = await fetch(u, { signal: AbortSignal.timeout(6000) }), b = Buffer.from(await i.arrayBuffer()); if (!i.ok || b.length > 4e5) continue; const n = nativeImage.createFromBuffer(b); if (n.isEmpty()) continue; const png = n.resize({ width: 96, height: 96, quality: 'best' }).toPNG(); fs.mkdirSync(dir(), { recursive: true }); fs.writeFileSync(f, png); return `data:image/png;base64,${png.toString('base64')}`;
  } return null;
}
const phone = (id, places) => { if (!had.has(id)) { const p = store(id, places).catch((e) => { console.info('no icon for', id, e.message.slice(0, 80)); return null; }); had.set(id, p); p.then((v) => { if (!v) setTimeout(() => had.delete(id), 36e5).unref?.(); }); } return had.get(id); };
/** The cover of a song whose player hands none over, from Apple's public list. Only the very same song by the same artist counts, so a wrong picture never shows. */
const sleeves = new Map(); export async function coverOf({ title, artist, dur }) {
  const flat = (x) => String(x ?? '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), c = tidy(title ?? '', artist ?? ''), key = `${flat(c.title)}|${flat(c.artist)}|${Math.round((dur || 0) / 4)}`; if (!flat(c.title) || !flat(c.artist) || dur > 1200) return null; if (sleeves.has(key)) return sleeves.get(key); if (sleeves.size > 30) sleeves.delete(sleeves.keys().next().value);
  const p = (async () => { const r = await fetch(`https://itunes.apple.com/search?${new URLSearchParams({ term: `${c.title} ${c.artist}`, entity: 'song', limit: '12' })}`, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(`answer ${r.status}`); const all = (await r.json()).results ?? [], h = all.find((x) => flat(tidy(x.trackName ?? '', '').title) === flat(c.title) && (flat(x.artistName).includes(flat(c.artist)) || flat(c.artist).includes(flat(x.artistName)))) ?? all.filter((x) => twins({ ...c, dur }, { title: tidy(x.trackName, '').title, artist: x.artistName, dur: x.trackTimeMillis / 1000 })).sort((x, y) => Math.abs(x.trackTimeMillis / 1000 - dur) - Math.abs(y.trackTimeMillis / 1000 - dur))[0];
    const u = h?.artworkUrl100?.replace('100x100', '400x400'); if (!u || !/^https:\/\/[\w.-]+\.mzstatic\.com\//.test(u)) return null; const i = await fetch(u, { signal: AbortSignal.timeout(8000) }), b = Buffer.from(await i.arrayBuffer()); if (!i.ok) throw new Error(`answer ${i.status}`); return b.length < 2e6 ? b : null; })().catch((e) => { console.info('no cover:', e.message.slice(0, 80)); sleeves.delete(key); return null; }); sleeves.set(key, p); return p;
}
/** Never keeps a message waiting: what is not here in time is here for the next one. */
export async function faceOf(a, places = [], ms = 1500, onSender = () => {}) {
  const find = async () => { const n = await note(a.id), id = n?.app; if (n?.sender) onSender(n.sender); return (id && (await phone(id, places))) || (await host.appIcon(a.aumid)); }; return Promise.race([find().catch(() => null), new Promise((r) => setTimeout(r, ms, null))]);
}
/** The app that holds the microphone: its icon, small, and its real name. Apps from the Microsoft Store are only known by their family there. */
export async function faceOfMic({ exe, fam }) {
  const a = fam ? (await host.installedApps().catch(() => [])).find((x) => x.id.startsWith(`${fam}!`)) : null, i = await faceOfApp({ id: a?.id ?? (fam ? `${fam}!App` : null), exe }); if (!i) return a ? { name: a.name } : null;
  const n = nativeImage.createFromDataURL(i); return { name: a?.name, icon: n.isEmpty() ? null : n.resize({ width: 64, height: 64, quality: 'best' }).toDataURL() };
}
/** The icon of an app that was closed. */
export async function faceOfApp({ id, exe }) { try { const i = (await host.appIcon(id)) ?? (isMac && exe ? await host.appIcon(exe) : null); if (i) return i; if (exe && fs.existsSync(exe)) { const n = await app.getFileIcon(exe, { size: 'normal' }); return n.isEmpty() ? null : n.toDataURL(); } } catch {} return null; }
