// Finds the words of the song that is playing, with their timing. From LRCLIB, a free open library. Only the song's name, artist and length are sent.
const had = new Map(), API = 'https://lrclib.net/api';
export function parse(lrc) { const out = []; for (const l of String(lrc).split('\n')) { const text = l.replace(/\[[^\]]*\]/g, '').replace(/<\d+:\d+[.:]\d+>/g, '').trim(); for (const m of l.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)) out.push({ t: +m[1] * 60 + parseFloat(m[2].replace(':', '.')), text }); } return out.sort((a, b) => a.t - b.t); }
/** Video titles carry extra words that no lyrics library knows. */
export function tidy(title, artist) {
  title = String(title ?? ''); artist = String(artist ?? '');
  let t = title.replace(/\s*[([{][^)\]}]*(official|video|audio|lyrics?|visuali[sz]er|remaster(ed)?|live|hd|4k|mv|feat\.?|ft\.?|prod\.?|with)[^)\]}]*[)\]}]/gi, '').replace(/\s+(feat\.?|ft\.?)\s.*$/i, '').replace(/\s*[-|]\s*(official|remaster(ed)?|\d{4} remaster|lyrics?|topic).*$/i, '').trim(), a = artist.replace(/\s*-\s*Topic$|VEVO$/i, '').split(/,|;| & | x /)[0].trim();
  const m = /^(.{2,60}?)\s+[-–—]\s+(.{2,})$/.exec(t); if (m && (!a || !t.toLowerCase().startsWith(a.toLowerCase() + ' -') ? /youtube|vevo|records|music|channel/i.test(artist) || !a || m[1].toLowerCase().includes(a.toLowerCase()) : true)) { a = m[1]; t = m[2]; } return { title: t.replace(/^["“]|["”]$/g, '') || title, artist: a };
}
const get = async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(9000), headers: { 'User-Agent': 'desktop-island/1.0' } }); return r.ok ? r.json() : null; };
export async function find({ title, artist, dur }) {
  const c = tidy(title, artist), key = `${c.title}|${c.artist}|${Math.round(dur / 5)}`.toLowerCase(); if (had.has(key)) return had.get(key); if (had.size > 60) had.delete(had.keys().next().value);
  const p = (async () => {
    let hit = null; if (c.artist && dur) hit = await get(`${API}/get?${new URLSearchParams({ track_name: c.title, artist_name: c.artist, duration: Math.round(dur) })}`);
    if (!hit?.syncedLyrics) { const l = await get(`${API}/search?${new URLSearchParams({ track_name: c.title, ...(c.artist ? { artist_name: c.artist } : {}) })}`); const same = (Array.isArray(l) ? l : []).filter((x) => !dur || Math.abs(x.duration - dur) < 8).sort((a, b) => !!b.syncedLyrics - !!a.syncedLyrics || Math.abs(a.duration - dur) - Math.abs(b.duration - dur)); hit = same.find((x) => x.syncedLyrics) ?? hit ?? same[0] ?? null; }
    if (!hit) return { none: true }; if (hit.instrumental) return { instrumental: true }; const lines = hit.syncedLyrics ? parse(hit.syncedLyrics) : []; return lines.length > 2 ? { lines } : hit.plainLyrics ? { plain: String(hit.plainLyrics).slice(0, 12000) } : { none: true };
  })().catch((e) => { console.error('lyrics', e.message); had.delete(key); return { offline: true }; }); had.set(key, p); return p;
}

/** A name reduced to its consonants, so the same song is known in Arabic and in any Latin spelling of it: تملي معاك, Tamally Maak and Tamly Maak are all tmlmk. */
const AR = { ب: 'b', پ: 'b', ت: 't', ث: 't', ج: 'g', چ: 's', ح: '', خ: 'k', د: 'd', ذ: 'z', ر: 'r', ز: 'z', س: 's', ش: 's', ص: 's', ض: 'd', ط: 't', ظ: 'z', غ: 'g', ف: 'f', ڤ: 'f', ق: 'k', ك: 'k', ک: 'k', گ: 'g', ل: 'l', م: 'm', ن: 'n' };
export const bones = (x) => [...String(x ?? '').normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '').replace(/[\d٠-٩]+/g, '')].map((c) => (/\p{Script=Arabic}/u.test(c) ? AR[c] ?? '' : c)).join('').replace(/[^\p{L}]/gu, '').replace(/sh|ch/g, 's').replace(/kh/g, 'k').replace(/gh|dj/g, 'g').replace(/th/g, 't').replace(/ph/g, 'f').replace(/c(?=[eiy])/g, 's').replace(/[cq]/g, 'k').replace(/[aeiouwyh]/g, '').replace(/j/g, 'g').replace(/p/g, 'b').replace(/v/g, 'f').replace(/(.)\1+/gu, '$1');
const near = (a, b) => { if (a === b) return true; if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false; let i = 0; while (a[i] === b[i]) i++; return a.slice(i + (a.length >= b.length)) === b.slice(i + (b.length >= a.length)); };   // one letter more, less or different
/** Two spellings of one song? Only with the same artist, and nearly the same length. The shorter the name, the closer the length has to be. */
export const twins = (a, b) => { const t = bones(a.title), u = bones(b.title), p = bones(a.artist), q = bones(b.artist); return t.length > 1 && p.length > 1 && (p === q || (p.length > 4 && near(p, q))) && near(t, u) && a.dur > 0 && Math.abs(a.dur - b.dur) <= (t.length < 4 ? 2 : t === u && p === q ? 13 : 4); };   // thirteen: a player may leave out its crossfade
