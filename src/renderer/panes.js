// What each tab shows.
import { svg, disc, notice, tile, wave, ring, setRing, clock, live, beat } from './island.js';
import { brainLine } from './brain.js';
const api = window.mote;
export const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
export const btn = (t, f, look = '') => { const b = el('button', `btn ${look}`, t); b.onclick = f; return b; };
export const round = (n, label, f, cls = '') => { const b = el('button', `round ${cls}`); b.append(svg(n)); b.setAttribute('aria-label', label); b.title = label; b.onclick = (e) => { e.stopPropagation(); f(b); }; return b; };
/** Empty: a picture in a soft square, what is missing, and what to do about it. */
const blank = (icon, head, text, ...b) => { const d = el('div', 'blank'), q = el('i', 'sq'), w = el('div', 'txt'); q.append(svg(icon)); w.append(el('b', '', head), el('span', '', text)); d.append(q, w, ...b); return d; };
const well = (...k) => { const w = el('div', 'well'); w.append(...k); return w; };
export const ago = (t) => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : 'yesterday'; };
const hm = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
let ui, timers = []; export const attach = (u) => { ui = u; }; export const setTimers = (t) => { timers = t; };
let clear = () => {}, words = true; export const leave = () => { clear(); clear = () => {}; }, onLeave = (f) => { clear = f; };

// ---------- Playing ----------
/** Pause and play change on the screen the moment they are pressed. The computer confirms it a little later. */
let tap = (what) => api.call('media', { do: what }); export const onTap = (f) => { tap = f; }; export const press = (what) => tap(what);
let same = null;
/** Something about the song changed, but it is still the song on the screen: only the button and the time follow, nothing is rebuilt. */
export const follow = (n) => !!same?.(n);
export const posNow = (s = live.song) => (s ? Math.min(s.dur || 1e9, s.pos + (s.playing ? (Date.now() - s.at) / 1000 : 0)) : 0);
const range = (label, p, onMove, onEnd) => { const i = el('input'); i.type = 'range'; i.min = 0; i.max = 1000; i.value = p * 1000; i.setAttribute('aria-label', label); const paint = () => i.style.setProperty('--p', i.value / 10); paint(); i.oninput = () => { i.held = true; paint(); onMove?.(i.value / 1000); }; i.onchange = () => { i.held = false; onEnd?.(i.value / 1000); }; i.put = (v) => { if (!i.held) { i.value = v * 1000; paint(); } }; return i; };
async function playing(pane) {
  const s = live.song && { ...live.song }; if (!s) { const no = live.mac && live.refused; pane.replaceChildren(no ? blank('music', `Mote may not see ${no} yet`, `Open System Settings, Privacy & Security, Automation, and turn on ${no} under Mote. Then open Mote again.`, favRow(pane)) : blank('music', 'Nothing playing', 'Play something in any music app, or start your favourite.', favRow(pane))); return; }
  const g = el('div', 'play'), top = el('div', 'song'), art = el('div', 'art'), cover = s.art ? el('img') : el('div', 'none'); if (s.art) { cover.src = s.art; cover.alt = ''; art.style.setProperty('--art', `url(${s.art})`); } else cover.append(svg('music')); art.append(cover);
  const t = el('div', 'txt'), h = el('h2', 'cut', s.title), by = el('p', 'cut'); h.dir = by.dir = 'auto'; by.append(el('span', '', s.artist || s.app)); if (s.album && s.album !== s.title) by.append(el('i', '', ' · '), el('span', 'dimmer', s.album)); t.append(h, by); const wv = wave(4); wv.style.setProperty('--tint', s.tint); top.append(art, t, wv);
  const c = el('div', 'ctl'), mid = el('div', 'mid'), pp = round(s.playing ? 'pause' : 'play', s.playing ? 'Pause' : 'Play', () => press('toggle'), 'big'), prev = round('skip-back', 'Previous', () => press('prev')), next = round('skip-forward', 'Next', () => press('next')); prev.disabled = s.prev === false; next.disabled = s.next === false; mid.append(prev, pp, next);
  const vol = el('div', 'vol'), vr = range('Volume', 0.5, (v) => { clearTimeout(vol.t); vol.t = setTimeout(() => api.call('volume', { to: v }), 40); }), end = el('div', 'end'); vol.append(svg('volume-2'), vr); end.append(round('chat', words ? 'Hide lyrics' : 'Show lyrics', () => { words = !words; ui.redraw(); }, words ? 'lit' : '')); c.append(vol, mid, end);
  // The song and its words are shown at once. The volume and the speakers are asked for beside it, because Windows can take its time.
  api.call('volume').then((v) => { if (v) vr.put(v.level); }).catch(() => {}); api.call('outputs').then((outs) => { if (outs?.length > 1) end.append(round('speaker', 'Choose where sound plays', () => pickOut(g.closest('#pane') ?? pane, outs))); }).catch(() => {});
  const line = el('div', 'time'), a = el('span'), z = el('span'), bar = range('Position', 0, (p) => { a.textContent = clock(p * s.dur * 1000 - 500); }, (p) => { s.pos = p * s.dur; s.at = Date.now(); api.call('media', { do: 'seek', to: p * s.dur }); }); bar.disabled = !s.seek; line.append(a, bar, z);
  const run = () => { if (!s.dur || bar.held) return; const p = posNow(s); a.textContent = clock(p * 1000 - 500); z.textContent = `-${clock((s.dur - p) * 1000)}`; bar.put(p / s.dur); }; run(); const j = setInterval(run, 500);
  g.append(top); if (s.dur > 0) g.append(line); g.append(c, favRow(pane)); let k; same = (n) => { if (gone || n.song !== s.song || !!n.art !== !!s.art) return false; Object.assign(s, n); pp.replaceChildren(svg(s.playing ? 'pause' : 'play')); pp.dataset.tip = s.playing ? 'Pause' : 'Play'; pp.setAttribute('aria-label', pp.dataset.tip); run(); beat(); return true; }; let gone = false; clear = () => { gone = true; same = null; clearInterval(j); clearInterval(k); }; const duo = el('div', 'duo'); duo.append(g); pane.replaceChildren(duo); if (words) lyr(duo, s).then((x) => { if (gone) clearInterval(x); else k = x; }).catch(() => {});
}
/** The words, following the music. Click a line to go there. */
async function lyr(pane, s) {
  const r = await api.call('lyrics'); if (!r.lines) { if (r.plain) { const b = el('div', 'lyr plain'), p = el('p', '', r.plain); p.dir = 'auto'; b.append(p); pane.append(b); } else if (r.instrumental || r.offline) pane.append(el('p', 'lyr-none', r.offline ? 'Lyrics could not be loaded. Check your internet.' : 'This one has no words.')); return 0; }
  const b = el('div', 'lyr'), ps = r.lines.map((l) => { const p = el('p', '', l.text || '♪'); p.dir = 'auto'; p.onclick = () => { if (s.seek) { s.pos = l.t; s.at = Date.now(); api.call('media', { do: 'seek', to: l.t }); step(); } }; return p; }); b.append(...ps); pane.append(b); let at = -2, busy = 0; b.onwheel = () => { busy = Date.now(); };
  const step = () => { const t = posNow(live.song) + 0.18; let i = r.lines.findLastIndex((l) => l.t <= t); if (i === at) return; ps[at]?.classList.remove('on'); ps[i]?.classList.add('on'); const first = at === -2; at = i; const now = ps[Math.max(0, i)]; if (Date.now() - busy > 3000) b.scrollTo({ top: Math.max(0, (now?.offsetTop ?? 0) - Math.min(52, Math.max(0, (b.clientHeight - (now?.offsetHeight ?? 0)) / 2))), behavior: first ? 'instant' : 'smooth' }); }; setTimeout(step); return setInterval(step, 100);
}
function pickOut(pane, outs) { const l = el('div', 'list'); l.style.marginTop = 0; for (const o of outs) { const b = el('button', 'row'); b.append(svg(o.on ? 'check' : 'speaker'), el('span', '', o.name)); b.onclick = async () => { await api.call('use-output', o.id); ui.redraw(); }; l.append(b); } leave(); pane.replaceChildren(l); }

let startNow = false;   // choosing something also plays it
/** One button for the music you like most, and a small one to change what it plays. */
function favRow(pane) {
  const w = el('div', 'fav'), b = el('button', 'btn soft'), t = el('span', 'cut'), c = round('chevron-down', 'Choose what this plays', () => pickFav(w.closest('#pane') ?? pane)); t.dir = 'auto'; b.append(svg('play'), t); w.append(b, c); t.textContent = 'Play my music'; let busy = false; const wrong = (m) => { let e = w.querySelector('.hint'); if (!e) w.append(e = el('p', 'hint')); e.textContent = m; };
  api.call('fav-now').then((f) => { t.textContent = f?.name ? `Play ${f.name}` : 'Choose music to play'; c.hidden = !f?.name; if (f?.sub) b.dataset.tip = f.sub; }).catch(() => {});
  b.onclick = async () => { if (busy) return; if (c.hidden) return pickFav(w.closest('#pane') ?? pane); busy = true; ui.pin(); w.querySelector('.hint')?.remove(); const was = t.textContent; t.textContent = 'Starting in your music app'; b.classList.add('wait'); const r = await api.call('fav-play').catch(() => null); busy = false; b.classList.remove('wait'); t.textContent = was; if (r?.pick) return pickFav(w.closest('#pane') ?? pane); if (!r?.ok && w.isConnected) wrong(r?.error ?? 'That did not work. Try again.'); else ui.tell(r?.error ?? r?.note ?? "", r?.ok ? 'music' : 'x'); }; if (startNow) { startNow = false; api.call('fav-now').then(() => setTimeout(() => { c.hidden = false; b.click(); }, 60)); } return w;
}
async function pickFav(pane) {
  leave(); same = null; let off = false; clear = () => { off = true; }; ui.pin?.(); const l = el('div', 'list favs'), head = el('div', 'favhead'), say = el('p', 'hint', 'Looking at your playlists'); head.append(round('chevron-left', 'Back', () => ui.redraw()), el('b', '', 'What should the button play?')); l.style.marginTop = 0; pane.replaceChildren(head, l, say); const d = await api.call('fav-lists').catch(() => null); if (off || !d) { if (!off) say.textContent = 'That did not work. Try again.'; return; }
  const pick = async (f) => { const r = await api.call('fav-choose', f); if (r?.error) { say.textContent = r.error; return; } startNow = true; ui.redraw(); }, row = (ic, title, sub, on, f) => { const b = el('button', 'row'), t = el('span', 'cut', title); t.dir = 'auto'; b.append(svg(on ? 'check' : ic), t); if (sub) b.append(el('small', '', sub)); b.onclick = () => pick(f); l.append(b); };
  if (d.most) row('sparkles', 'My most listened album', d.most.album ?? 'Liked Songs, until Mote knows it', d.fav?.kind === 'most', { kind: 'most' }); for (const n of d.names) row('music', n, '', d.fav?.kind === 'list' && d.fav.name === n, { kind: 'list', name: n });
  say.textContent = d.names.length ? '' : d.app === 'Spotify' ? 'Open Spotify, then come back here to see your playlists.' : 'No playlists in Music yet.'; if (d.link) { const r = el('div', 'r'), i = el('input', 'line'); i.placeholder = 'Or paste a Spotify playlist link'; i.setAttribute('aria-label', 'Spotify playlist link'); i.onfocus = () => ui.pin(); i.onkeydown = (e) => { if (e.key === 'Enter') pick({ kind: 'link', link: i.value }); }; r.append(i, btn('Use it', () => pick({ kind: 'link', link: i.value }), 'soft')); pane.append(r); }
}

// ---------- Today ----------
let devices = { at: 0, list: [] }; const dayName = (t, n) => (new Date(t).toDateString() === new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1).toDateString() ? 'Tomorrow' : new Date(t).toLocaleDateString([], { weekday: 'long' }));
async function today(pane) {
  const d = await api.call('today'), n = new Date(), kids = [], more = [], tick = [];
  for (const e of d.events.filter((e) => !e.allDay || new Date(e.start).toDateString() === n.toDateString()).slice(0, 3)) {
    const m = Math.ceil((e.start - n) / 6e4), left = Math.ceil((e.end - n) / 6e4), other = new Date(e.start).toDateString() !== n.toDateString(), long = (x) => (x >= 60 ? `${Math.floor(x / 60)}h ${x % 60}m` : `${x}m`), t = el('div', 'txt'), b = el('b', 'cut', e.title); b.dir = 'auto';
    t.append(el('small', '', e.allDay ? 'All day' : m > 0 ? `${kids.length ? '' : 'Up next · '}in ${long(m)}` : `Now · ${long(left)} left`), b); if (!e.allDay) t.append(el('span', '', `${other ? `${dayName(e.start, n)}, ` : ''}${hm(e.start)} – ${hm(e.end)}`)); const w = well(el('i', 'strip'), t); w.classList.add('meet');
    if (e.join) { const j = btn('', () => { api.call('join', e.join); ui.hide(); }, m < 15 ? 'go' : ''); j.append(svg('video'), document.createTextNode('Join')); w.append(j); } kids.push(w);
  }
  if (!kids.length) { const t = el('div', 'txt'); t.append(el('b', '', d.has ? (d.errors ? 'Your calendar did not answer' : 'No more meetings coming up') : 'See your next meeting here')); const w = well(svg('calendar'), t); if (!d.has) w.append(btn('Connect', () => ui.tab('settings', 'calendar'))); kids.push(w); }
  for (const t of timers) { const x = el('div', 'txt row2'), s = el('b', '', ''), rg = ring(1, '#ff9f0a'); x.append(s, el('span', '', t.label || 'Timer')); tick.push(() => { s.textContent = clock(t.end - Date.now()); setRing(rg, (t.end - Date.now()) / t.total); }); more.push(well(rg, x, btn('Stop', () => api.call('timer-stop', t.id).then(ui.redraw)))); }
  const ic = svg('alarm'); const f = el('div', 'txt'); f.append(el('b', '', 'Focus')); const q = well(ic, f); q.classList.add('focus'); for (const m of [5, 15, 25, 50]) q.append(btn(`${m} min`, async () => { await api.call('tool', { id: 'timer', opt: `${m} min` }); ui.redraw(); })); more.push(q);
  const bat = () => { if (!devices.list.length) return null; const w = well(svg('headphones')); w.classList.add('bats'); for (const x of devices.list.slice(0, 3)) { const t = el('div', 'txt row2'); t.append(el('b', 'cut', x.name), el('span', x.level <= 20 ? 'low' : '', `${x.level}%`)); w.append(t); } return w; }, bw = bat(); if (bw) more.push(bw);
  // What is coming up on the left, what you can start on the right.
  const box = el('div', 'cols'), left = el('div', 'stack'), right = el('div', 'stack'); left.append(...kids); right.append(...more); box.append(left, right);
  if (Date.now() - devices.at > 3e5) { devices.at = Date.now(); api.call('batteries').then((l) => { devices.list = l; if (box.isConnected && l.length) { box.querySelector('.bats')?.remove(); right.append(bat()); } }); }
  const run = () => tick.forEach((f) => f()); run(); const j = tick.length ? setInterval(run, 500) : 0; clear = () => clearInterval(j); pane.replaceChildren(box);
}

// ---------- Shelf ----------
async function shelf(pane) {
  const items = await api.call('shelf'); if (!items.length) { const d = el('button', 'dash'); d.append(svg('tray'), el('b', '', 'Drop files on the island'), el('span', '', 'Keep them close while you work. The originals stay put.')); d.onclick = async () => { const f = await api.call('pick'); if (f) { await api.call('shelf-add', f); ui.redraw(); } }; return pane.replaceChildren(d); }
  const row = el('div', 'tiles'), all = items.map((i) => i.path);
  for (const i of items) { const t = el('div', 'tile'), im = el('img', i.photo ? 'photo' : ''), n = el('b', '', i.name); if (i.thumb) im.src = i.thumb; im.alt = ''; n.dir = 'auto'; t.tabIndex = 0; t.role = 'button'; t.title = `${i.name}\nClick to use it, or drag it out`; t.draggable = true; t.append(im, n, round('x', `Take ${i.name} off the shelf`, async () => { await api.call('shelf-drop', i.path); ui.redraw(); })); t.onclick = () => ui.give({ files: [i.path] }); t.onkeydown = (e) => { if (e.target === t && e.key === 'Enter') t.click(); }; t.ondragstart = (e) => { e.preventDefault(); ui.dragOut([i.path]); }; row.append(t); }
  row.onwheel = (e) => { if (!e.deltaX) row.scrollLeft += e.deltaY; };
  const a = el('div', 'foot'); a.append(el('span', 'cut', `${items.length} item${items.length > 1 ? 's' : ''} · drag one out to use it`), btn('Send', () => ui.give({ files: all }).then(() => ui.tab('send'))), btn('Edit', () => ui.give({ files: all })), btn('Clear', async () => { await api.call('shelf-drop'); ui.redraw(); })); const box = el('div', 'shelfc'); box.append(row, a); pane.replaceChildren(box);
}

// ---------- Undo ----------
async function undo(pane) {
  const u = await api.call('undo-list'), rows = [...u.apps.map((a) => ({ k: 'app', id: a.exe, i: 'app-window', t: a.name, s: `Closed ${ago(a.at)}`, at: a.at })), ...u.files.map((f) => ({ k: 'file', id: f.id, i: f.folder ? 'folder' : 'file', t: f.name, s: f.at ? `Deleted ${ago(f.at)}` : 'In the bin', at: f.at ?? 0 })), ...u.moves.map((m) => ({ k: 'move', id: m.id, i: 'move', t: m.name, s: `${m.from === m.to ? `Now “${m.now}”` : 'Moved'} ${ago(m.at)}`, at: m.at }))].sort((a, b) => b.at - a.at);
  if (!rows.length) return pane.replaceChildren(blank('undo', 'Nothing to undo', 'Apps you close and files you delete, move or rename wait here for a day.'));
  const l = el('div', 'list'); l.style.marginTop = 0; for (const r of rows) { const b = el('button', 'row'), t = el('span', '', r.t); t.dir = 'auto'; b.append(disc(r.i), t, el('small', '', r.s)); b.title = 'Click to bring it back'; b.onclick = async () => { b.disabled = true; const x = await api.call('undo-do', { k: r.k, id: r.id }); ui.tell(x.error ?? x.note, x.error ? 'x' : 'check'); }; b.onpointerenter = () => { for (const o of l.children) o.style.background = ''; b.style.background = 'var(--sel)'; }; b.onpointerleave = () => { b.style.background = ''; }; l.append(b); } pane.replaceChildren(l);
}

// ---------- Note ----------
async function note(pane) { const t = el('textarea'); t.placeholder = 'Write anything. It stays here.'; t.dir = 'auto'; t.setAttribute('aria-label', 'Note'); t.value = await api.call('scratch'); let j; const keep = () => { clearTimeout(j); api.call('scratch', t.value); }; t.oninput = () => { clearTimeout(j); j = setTimeout(keep, 400); }; clear = keep; pane.replaceChildren(t); t.onfocus = () => ui.pin(); if (ui.focused()) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }

// ---------- Settings ----------
const set = async (k, v) => { const r = await api.call(k === 'hideShare' ? 'share-hidden' : 'set', k === 'hideShare' ? v : { k, v }); if (r?.error) msg = r.error; ui.redraw(); };
const line = (title, sub, ...c) => { const r = el('div', 'set'), w = el('div', 'what'); w.append(el('b', '', title)); if (sub) w.append(el('span', '', sub)); r.append(w, ...c); return r; };
const onoff = (s, k, label) => { const b = el('button', 'switch'); b.role = 'switch'; b.setAttribute('aria-checked', !!s[k]); b.setAttribute('aria-label', label); b.onclick = () => { b.setAttribute('aria-checked', !s[k]); setTimeout(() => set(k, !s[k]), 260); }; return b; };
const seg = (s, k, o) => { const d = el('div', 'seg'); for (const [v, t] of o) { const b = el('button', '', t); b.setAttribute('aria-pressed', s[k] === v); b.onclick = () => (k === 'home' ? api.call('home', v) : k === 'look' ? api.call('look', v) : set(k, v)); d.append(b); } return d; };
let msg = '';
async function settings(pane) {
  const s = await api.call('settings'), g = el('div', 'sets');
  g.append(line('Where Mote lives', '', seg(s, 'home', [['top', 'Top'], ['side', 'Side']])));
  g.append(line('Show it', s.stay === 'always' ? 'Stays in place, except over full-screen apps.' : 'Slides away until you need it.', seg(s, 'stay', [['always', 'Always'], ['auto', 'Auto-hide']])));
  if (s.home === 'top' && s.stay === 'always') g.append(line('Size', 'Fits itself to your screen, with the proportions of a MacBook’s.', seg(s, 'size', [['slim', 'Slim'], ['fit', 'Fit'], ['big', 'Big']])));
  if (s.home === 'top') g.append(line('Look', s.look === 'glass' ? (s.mac && !s.screenOk ? 'Turn on Mote in the list that opened, then quit Mote and open it again.' : 'Bends what is behind it. It does not appear in screenshots or recordings.') : '', seg(s, 'look', [['black', 'Black'], ['glass', 'Liquid glass']])));
  g.append(line('Lyrics', 'Found on LRCLIB, a free library. Only the song name, artist and length are sent.', onoff(s, 'lyrics', 'Lyrics')));
  if (s.lyrics && s.home === 'top') g.append(line('Sing along in the small island', 'Shows each line as it is sung.', onoff(s, 'verse', 'Sing along in the small island')));
  g.append(line('Live activities', s.mac ? 'Claude, timers, your next event and music stay in the small island while they last.' : 'Calls, downloads, Claude, timers, your next event and music stay in the small island while they last. Mote only sees which app uses the microphone, never the sound.', onoff(s, 'acts', 'Live activities')));
  g.append(line('Go away by itself', 'Leaves a moment after your pointer does. It waits while you type or read an answer.', onoff(s, 'leave', 'Go away by itself')));
  g.append(line('Weather', s.weather ? 'From Open-Meteo, a free service. Only the city is sent, never where you really are.' : '', onoff(s, 'weather', 'Weather')));
  if (s.weather) g.append(cityLine(s));
  if (s.home === 'top') g.append(line('Open when I rest the pointer at the top', '', onoff(s, 'hover', 'Open when I rest the pointer at the top')));
  if (!s.mac && s.home === 'top' && s.stay === 'always') g.append(line('Make room for it, like a Mac', 'A slim bar beside the island, with your app, the battery and the time. Your windows start below it, so their tabs are never covered.', onoff(s, 'room', 'Make room for it, like a Mac')));
  if (!s.mac) {
    g.append(line('Alerts in the island', { off: 'Notifications are not read.', phone: 'Only what Phone Link passes on from your phone.', apps: 'Only the apps you choose.', all: 'Every app.' }[s.alerts], seg(s, 'alerts', [['off', 'Off'], ['phone', 'Phone'], ['apps', 'Choose'], ['all', 'All']])));
    if (s.alerts !== 'off' && s.muted) g.append(line('Notifications are off in Windows', 'Nothing can arrive until you turn them on there.', btn('Open Windows settings', () => { api.call('alert-settings'); ui.hide(); })));
    else if (s.alerts !== 'off' && s.access && s.access !== 'Allowed') g.append(line('Windows is not letting Mote see alerts', 'Turn on notification access under Privacy & security, Notifications.'));
    if (s.alerts === 'apps') { if (!s.alertSeen.length) g.append(line('No apps yet', 'Each app appears here after its first alert.')); for (const a of s.alertSeen) { const on = s.alertApps.includes(a), b = el('button', 'switch'); b.role = 'switch'; b.setAttribute('aria-checked', on); b.setAttribute('aria-label', a); b.onclick = () => set('alertApps', on ? s.alertApps.filter((x) => x !== a) : [...s.alertApps, a]); g.append(line(a, '', b)); } }
  }
  g.append(line('Show what Claude Code is doing', s.claude ? 'Its progress and its questions show up here.' : 'Adds a link to Claude Code’s settings, and removes it when you turn this off. A copy of the old settings is kept.', onoff(s, 'claude', 'Show what Claude Code is doing')));
  g.append(line('Remember what I copy', s.mac ? 'Kept for a day, only while Mote is open. Passwords from password managers are skipped.' : 'Kept on this PC for a day, locked with your sign-in. Passwords from password managers are skipped.', onoff(s, 'clips', 'Remember what I copy')));
  g.append(calLine(s)); g.append(await mailLine());
  g.append(line(s.mac ? 'Use the Calendar app' : 'Use Outlook on this PC', s.mac ? 'Your Mac asks you to allow this once.' : 'Works while the Outlook app is open.', onoff(s, 'ownCalendar', 'Use my own calendar app')));
  g.append(line('Receive files from my other computer', s.receive ? 'Type this same code on the other one. Windows may ask to allow Mote on your network.' : 'Send files between your Mac and PC over your own Wi-Fi, encrypted.', onoff(s, 'receive', 'Receive files')));
  if (s.receive || s.code) { const c = el('input', 'line code'); c.value = s.code ?? ''; c.setAttribute('aria-label', 'Pairing code'); c.onfocus = () => ui.pin(); c.onchange = () => set('code', c.value); const r = el('div', 'set'); r.append(c, btn('New code', () => api.call('new-code').then(ui.redraw))); g.append(r); }
  g.append(await brainLine()); g.append(line('Hide Mote when I share my screen', 'People watching will not see it.', onoff(s, 'hideShare', 'Hide Mote when I share my screen')), line('Light when I plug in', '', onoff(s, 'lights', 'Light when I plug in')));
  const u = await api.call('update'); if (u?.version) g.append(line(`Mote ${u.version}`, u.ready ? `Version ${u.ready} is here. It starts by itself when you are away, or now.` : u.big ? `Version ${u.big} has new parts inside, so it has to be downloaded again. Your things stay.` : !u.on ? 'Updates begin once Mote is online.' : u.trouble ? 'Could not look for a new version. Mote tries again later.' : 'Up to date. New versions arrive by themselves.', ...(u.ready ? [btn('Restart now', () => api.call('update', 'restart'), 'main')] : u.big ? [btn('Download', () => api.call('update', 'page'), 'main')] : u.on ? [btn('Check now', async (e) => { e.target.disabled = true; e.target.textContent = 'Checking'; await api.call('update', 'check'); ui.redraw(); })] : [])));
  pane.replaceChildren(g);
}
/** The city: type a few letters and point at the right one, or let Windows say where you are. */
function cityLine(s) {
  const w = el('div', 'set wide'), r = el('div', 'r'), c = el('input', 'line city'), l = el('div', 'hits'), me = btn('Find me', async () => { me.disabled = true; me.lastChild.textContent = 'Looking'; const x = await api.call('find-me'); msg = x?.error ?? ''; ui.redraw(); }); me.replaceChildren(svg('locate'), document.createTextNode('Find me')); c.placeholder = s.city ? `${s.city}. Type another city` : 'Type your city'; c.setAttribute('aria-label', 'City for the weather'); c.onfocus = () => ui.pin(); let t = 0, n = 0;
  c.oninput = () => { clearTimeout(t); const my = ++n; if (c.value.trim().length < 2) { l.replaceChildren(); return; } t = setTimeout(async () => { const x = await api.call('cities', c.value); if (my !== n) return; l.replaceChildren(...(x?.length ? x.map((k) => { const b = el('button', 'row'); b.append(el('b', '', k.name), el('span', '', k.where)); b.onclick = async () => { await api.call('use-city', k); ui.redraw(); }; return b; }) : [el('p', 'hint', x ? 'No place by that name.' : 'That needs the internet for a moment.')])); }, 260); };
  c.onkeydown = (e) => { if (e.key === 'Enter') l.querySelector('.row')?.click(); }; r.append(c, ...(s.mac ? [] : [me]), seg(s, 'degrees', [['c', '°C'], ['f', '°F']])); w.append(r, l); if (msg) { w.append(el('p', 'hint', msg)); msg = ''; } return w;
}
// Linking a calendar. Its page opens, one button is pressed there, and Mote notices.
const CALS = { google: ['Google', ['Click your calendar’s name on the left', 'Scroll down to “Secret address in iCal format”', 'Press its copy button']], outlook: ['Outlook', ['Under “Publish a calendar”, choose yours', 'Choose “Can view all details” and press Publish', 'Click the ICS link and copy it']], apple: ['iCloud', ['Click the share icon beside your calendar', 'Turn on “Public Calendar”', 'Press Copy Link']] };
let linking = null, news = null; export const calNews = (r) => { news = { ...r, at: Date.now() }; if (r.ok) linking = null; };
function calLine(s) {
  const w = el('div', 'set wide calset'), h = el('div', 'r'), t = el('div', 'what'); t.append(el('b', '', 'Calendar'), el('span', '', s.calendars.length ? 'Your next meetings show up on Home and in Today.' : 'See your next meeting here. No password needed, and it can only be read.')); h.append(t);
  if (linking) { const [name, steps] = CALS[linking], o = el('ol', 'steps'); steps.forEach((x, i) => { const k = el('li'); k.append(el('i', '', String(i + 1)), el('span', '', x)); o.append(k); }); h.append(btn('Cancel', async () => { linking = null; news = null; await api.call('cal-stop'); ui.redraw(); })); w.append(h, el('p', 'lead', `${name} is open in your browser. There:`), o); const wait = el('p', `waiting${news?.error ? ' bad' : ''}`); wait.append(el('i', 'dot live'), document.createTextNode(news?.error ?? 'That is all. Mote links it the moment you copy.')); w.append(wait); return w; }
  if (news?.ok && Date.now() - news.at < 15000) { w.append(h, el('p', 'waiting ok', `${news.name} is linked. ${news.count ? `${news.count} coming up.` : 'Nothing in the next two days.'}`)); } else w.append(h);
  const b = el('div', 'r pick'); for (const [k, [name]] of Object.entries(CALS)) b.append(btn(name, async () => { linking = k; news = null; await api.call('cal-open', k); ui.redraw(); })); b.append(btn('A calendar file', async () => { const r = await api.call('cal-file'); if (r) { news = r.error ? null : { ...r, at: Date.now() }; msg = r.error ?? ''; ui.redraw(); } }, 'soft')); w.append(b); if (msg) { w.append(el('p', 'hint', msg)); msg = ''; }
  s.calendars.forEach((c, i) => { const r = el('div', 'r got'); r.append(svg('calendar'), el('span', 'cut', c), btn('Remove', () => api.call('drop-calendar', i).then(ui.redraw), 'soft')); w.append(r); }); return w;
}
/** Sending from the person's own address needs an app password: one made for Mote alone, which can be taken back at any time. */
let mailTry = '';
/** Three small steps, in plain words. Nothing here is needed to write emails, only to send them without the mail page opening. */
async function mailLine() {
  const ways = await api.call('mail-ways'), m = ways?.linked, w = el('div', 'set wide mailset'), h = el('div', 'r'), t = el('div', 'what'); t.append(el('b', '', 'Send email without opening your mail'), el('span', '', m ? `Sends from ${m.address}` : 'Optional, and only once. Without it, your mail opens with everything filled in and you press Send there.')); h.append(t); w.append(h); if (m) { h.append(btn('Unlink', () => api.call('mail-unlink').then(ui.redraw))); return w; }
  const a = el('input', 'line'), k = el('input', 'line'), say = el('p', 'hint', 'The code is made only for Mote. It is not your normal password, and you can delete it on the same page whenever you want.'), steps = el('ol', 'msteps'), who = () => (/@(gmail|googlemail)\./i.test(a.value) || !a.value.includes('@') ? 'Google' : /@(icloud|me|mac)\./i.test(a.value) ? 'Apple' : /@(yahoo|ymail|rocketmail)\./i.test(a.value) ? 'Yahoo' : 'your mail service');
  const row = (title, sub, ...c) => { const li = el('li'), x = el('div', 'what'), s = el('span', '', sub); x.append(el('b', '', title), s); li.append(x, ...c); steps.append(li); return s; };
  const get = btn('Open the page', async () => { say.classList.remove('bad'); if (!(await api.call('mail-link', { help: true, address: a.value }))) { say.textContent = /@(outlook|hotmail|live|msn)\./i.test(a.value) ? 'Microsoft does not allow this any more. Your emails still open in Outlook, filled in and ready.' : 'Type your Gmail, Yahoo, iCloud, Zoho or Fastmail address first.'; say.classList.add('bad'); } }, 'soft'), go = btn('Link', async () => { go.disabled = true; go.textContent = 'Checking'; const x = await api.call('mail-link', { address: a.value, pass: k.value }); k.value = ''; if (x?.ok) return ui.redraw(); go.disabled = false; go.textContent = 'Link'; say.textContent = x?.error ?? 'That did not work.'; say.classList.add('bad'); });
  a.type = 'email'; a.placeholder = 'you@gmail.com'; a.value = mailTry || ways?.from || ''; a.setAttribute('aria-label', 'Your email address'); k.type = 'password'; k.placeholder = 'Paste it here'; k.setAttribute('aria-label', 'The code'); k.autocomplete = 'off';
  row('Your email', 'The address you send from.', a); const how = row('Get a code', '', get); row('Paste the code', 'Then press Link.', k, go); const tell = () => { const g = who(); how.textContent = g === 'Google' ? 'Sign in, type Mote as the name and press Create. Google shows 16 letters. If the page says it is not available, turn on 2-Step Verification first.' : `Sign in at ${g} and make an app password. That is what they call the code.`; }; tell();
  a.oninput = () => { mailTry = a.value; tell(); }; for (const i of [a, k]) { i.onfocus = () => ui.pin(); i.onkeydown = (e) => { if (e.key === 'Enter') go.click(); }; } w.append(steps, say); return w;
}
export const PANES = { playing, today, shelf, undo, note, settings };
