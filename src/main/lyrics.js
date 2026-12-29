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
