// What each tab shows.
import { svg, disc, notice, tile, wave, ring, setRing, clock, live, beat } from './island.js';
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
export const posNow = (s = live.song) => (s ? Math.min(s.dur || 1e9, s.pos + (s.playing ? (Date.now() - s.at) / 1000 : 0)) : 0);
const range = (label, p, onMove, onEnd) => { const i = el('input'); i.type = 'range'; i.min = 0; i.max = 1000; i.value = p * 1000; i.setAttribute('aria-label', label); const paint = () => i.style.setProperty('--p', i.value / 10); paint(); i.oninput = () => { i.held = true; paint(); onMove?.(i.value / 1000); }; i.onchange = () => { i.held = false; onEnd?.(i.value / 1000); }; i.put = (v) => { if (!i.held) { i.value = v * 1000; paint(); } }; return i; };
async function playing(pane) {
  const s = live.song; if (!s) return pane.replaceChildren(blank('music', 'Nothing playing', 'Play something in Spotify, your browser or any music app.'));
  const g = el('div', 'play'), top = el('div', 'song'), art = el('div', 'art'), cover = s.art ? el('img') : el('div', 'none'); if (s.art) { cover.src = s.art; cover.alt = ''; art.style.setProperty('--art', `url(${s.art})`); } else cover.append(svg('music')); art.append(cover);
  const t = el('div', 'txt'), h = el('h2', 'cut', s.title), by = el('p', 'cut'); h.dir = by.dir = 'auto'; by.append(el('span', '', s.artist || s.app)); if (s.album && s.album !== s.title) by.append(el('i', '', ' · '), el('span', 'dimmer', s.album)); t.append(h, by); const wv = wave(4); wv.style.setProperty('--tint', s.tint); top.append(art, t, wv);
  const c = el('div', 'ctl'), mid = el('div', 'mid'), pp = round(s.playing ? 'pause' : 'play', s.playing ? 'Pause' : 'Play', () => api.call('media', { do: 'toggle' }), 'big'), prev = round('skip-back', 'Previous', () => api.call('media', { do: 'prev' })), next = round('skip-forward', 'Next', () => api.call('media', { do: 'next' })); prev.disabled = s.prev === false; next.disabled = s.next === false; mid.append(prev, pp, next);
  const vol = el('div', 'vol'), vr = range('Volume', 0.5, (v) => { clearTimeout(vol.t); vol.t = setTimeout(() => api.call('volume', { to: v }), 40); }), end = el('div', 'end'); vol.append(svg('volume-2'), vr); end.append(round('chat', words ? 'Hide lyrics' : 'Show lyrics', () => { words = !words; ui.redraw(); }, words ? 'lit' : '')); c.append(vol, mid, end);
  const outs = await api.call('outputs'), v = await api.call('volume'); if (v) vr.put(v.level); if (outs.length > 1) end.append(round('speaker', 'Choose where sound plays', () => pickOut(pane, outs)));
  const line = el('div', 'time'), a = el('span'), z = el('span'), bar = range('Position', 0, (p) => { a.textContent = clock(p * s.dur * 1000 - 500); }, (p) => { s.pos = p * s.dur; s.at = Date.now(); api.call('media', { do: 'seek', to: p * s.dur }); }); bar.disabled = !s.seek; line.append(a, bar, z);
  const run = () => { if (!s.dur || bar.held) return; const p = posNow(s); a.textContent = clock(p * 1000 - 500); z.textContent = `-${clock((s.dur - p) * 1000)}`; bar.put(p / s.dur); }; run(); const j = setInterval(run, 500);
  g.append(top); if (s.dur > 0) g.append(line); g.append(c); let k; clear = () => { clearInterval(j); clearInterval(k); }; const duo = el('div', 'duo'); duo.append(g); pane.replaceChildren(duo); if (words) k = await lyr(duo, s);
}
/** The words, following the music. Click a line to go there. */
async function lyr(pane, s) {
  const r = await api.call('lyrics'); if (!r.lines) { if (r.plain) { const b = el('div', 'lyr plain'), p = el('p', '', r.plain); p.dir = 'auto'; b.append(p); pane.append(b); } else if (r.instrumental || r.offline) pane.append(el('p', 'lyr-none', r.offline ? 'Lyrics could not be loaded. Check your internet.' : 'This one has no words.')); return 0; }
  const b = el('div', 'lyr'), ps = r.lines.map((l) => { const p = el('p', '', l.text || '♪'); p.dir = 'auto'; p.onclick = () => { if (s.seek) { s.pos = l.t; s.at = Date.now(); api.call('media', { do: 'seek', to: l.t }); step(); } }; return p; }); b.append(...ps); pane.append(b); let at = -2, busy = 0; b.onwheel = () => { busy = Date.now(); };
  const step = () => { const t = posNow(live.song) + 0.18; let i = r.lines.findLastIndex((l) => l.t <= t); if (i === at) return; ps[at]?.classList.remove('on'); ps[i]?.classList.add('on'); const first = at === -2; at = i; const now = ps[Math.max(0, i)]; if (Date.now() - busy > 3000) b.scrollTo({ top: Math.max(0, (now?.offsetTop ?? 0) - Math.min(52, Math.max(0, (b.clientHeight - (now?.offsetHeight ?? 0)) / 2))), behavior: first ? 'instant' : 'smooth' }); }; setTimeout(step); return setInterval(step, 100);
}
function pickOut(pane, outs) { const l = el('div', 'list'); l.style.marginTop = 0; for (const o of outs) { const b = el('button', 'row'); b.append(svg(o.on ? 'check' : 'speaker'), el('span', '', o.name)); b.onclick = async () => { await api.call('use-output', o.id); ui.redraw(); }; l.append(b); } leave(); pane.replaceChildren(l); }

// ---------- Today ----------
let devices = { at: 0, list: [] };
async function today(pane) {
  const d = await api.call('today'), n = new Date(), kids = [], more = [], tick = [];
  for (const e of d.events.filter((e) => !e.allDay || new Date(e.start).toDateString() === n.toDateString()).slice(0, 3)) {
    const m = Math.ceil((e.start - n) / 6e4), left = Math.ceil((e.end - n) / 6e4), other = new Date(e.start).toDateString() !== n.toDateString(), long = (x) => (x >= 60 ? `${Math.floor(x / 60)}h ${x % 60}m` : `${x}m`), t = el('div', 'txt'), b = el('b', 'cut', e.title); b.dir = 'auto';
    t.append(el('small', '', e.allDay ? 'All day' : m > 0 ? `${kids.length ? '' : 'Up next · '}in ${long(m)}` : `Now · ${long(left)} left`), b); if (!e.allDay) t.append(el('span', '', `${other ? 'Tomorrow, ' : ''}${hm(e.start)} – ${hm(e.end)}`)); const w = well(el('i', 'strip'), t); w.classList.add('meet');
    if (e.join) { const j = btn('', () => { api.call('join', e.join); ui.hide(); }, m < 15 ? 'go' : ''); j.append(svg('video'), document.createTextNode('Join')); w.append(j); } kids.push(w);
  }
  if (!kids.length) { const t = el('div', 'txt'); t.append(el('b', '', d.has ? (d.errors ? 'Your calendar did not answer' : 'No more meetings coming up') : 'See your next meeting here')); const w = well(svg('calendar'), t); if (!d.has) w.append(btn('Connect', () => ui.tab('settings', 'calendar'))); kids.push(w); }
  for (const t of timers) { const x = el('div', 'txt row2'), s = el('b', '', ''), rg = ring(1, '#ff9f0a'); x.append(s, el('span', '', t.label || 'Timer')); tick.push(() => { s.textContent = clock(t.end - Date.now()); setRing(rg, (t.end - Date.now()) / t.total); }); more.push(well(rg, x, btn('Stop', () => api.call('timer-stop', t.id).then(ui.redraw)))); }
  const ic = svg('alarm'); ic.style.color = '#ff9f0a'; const f = el('div', 'txt'); f.append(el('b', '', 'Focus')); const q = well(ic, f); q.classList.add('focus'); for (const m of [5, 15, 25, 50]) q.append(btn(`${m} min`, async () => { await api.call('tool', { id: 'timer', opt: `${m} min` }); ui.redraw(); })); more.push(q);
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
  if (s.home === 'top') g.append(line('Look', s.look === 'glass' ? (s.mac ? 'Needs Screen Recording permission. It does not appear in screenshots or recordings.' : 'Bends what is behind it. It does not appear in screenshots or recordings.') : '', seg(s, 'look', [['black', 'Black'], ['glass', 'Liquid glass']])));
  g.append(line('Lyrics', 'Found on LRCLIB, a free library. Only the song name, artist and length are sent.', onoff(s, 'lyrics', 'Lyrics')));
  if (s.lyrics && s.home === 'top') g.append(line('Sing along in the small island', 'Shows each line as it is sung.', onoff(s, 'verse', 'Sing along in the small island')));
  g.append(line('Weather', s.weather ? 'From Open-Meteo, a free service. Only the city is sent, never where you really are.' : '', onoff(s, 'weather', 'Weather')));
  if (s.weather) { const c = el('input', 'line city'), r = el('div', 'set'), ok = async () => { if (!c.value.trim() || c.value.trim() === s.city) return; b.disabled = true; const x = await api.call('set-city', c.value); msg = x.error ?? `Showing the weather in ${x.name}.`; ui.redraw(); }, b = btn('Use this city', ok); c.value = s.city ?? ''; c.placeholder = 'Your city'; c.setAttribute('aria-label', 'City for the weather'); c.onfocus = () => ui.pin(); c.onkeydown = (e) => { if (e.key === 'Enter') ok(); }; r.append(c, b, seg(s, 'degrees', [['c', '°C'], ['f', '°F']])); g.append(r); if (msg && /city|Showing|internet/.test(msg)) { g.append(el('p', 'hint', msg)); msg = ''; } }
  if (s.home === 'top') g.append(line('Open when I rest the pointer at the top', '', onoff(s, 'hover', 'Open when I rest the pointer at the top')));
  if (!s.mac) {
    g.append(line('Alerts in the island', { off: 'Notifications are not read.', phone: 'Only what Phone Link passes on from your phone.', apps: 'Only the apps you choose.', all: 'Every app.' }[s.alerts], seg(s, 'alerts', [['off', 'Off'], ['phone', 'Phone'], ['apps', 'Choose'], ['all', 'All']])));
    if (s.alerts !== 'off' && s.muted) g.append(line('Notifications are off in Windows', 'Nothing can arrive until you turn them on there.', btn('Open Windows settings', () => { api.call('alert-settings'); ui.hide(); })));
    else if (s.alerts !== 'off' && s.access && s.access !== 'Allowed') g.append(line('Windows is not letting Mote see alerts', 'Turn on notification access under Privacy & security, Notifications.'));
    if (s.alerts === 'apps') { if (!s.alertSeen.length) g.append(line('No apps yet', 'Each app appears here after its first alert.')); for (const a of s.alertSeen) { const on = s.alertApps.includes(a), b = el('button', 'switch'); b.role = 'switch'; b.setAttribute('aria-checked', on); b.setAttribute('aria-label', a); b.onclick = () => set('alertApps', on ? s.alertApps.filter((x) => x !== a) : [...s.alertApps, a]); g.append(line(a, '', b)); } }
  }
  g.append(line('Show what Claude Code is doing', s.claude ? 'Its progress and its questions show up here.' : 'Adds a link to Claude Code’s settings, and removes it when you turn this off. A copy of the old settings is kept.', onoff(s, 'claude', 'Show what Claude Code is doing')));
  g.append(line('Remember what I copy', s.mac ? 'Kept for a day, only while Mote is open. Passwords from password managers are skipped.' : 'Kept on this PC for a day, locked with your sign-in. Passwords from password managers are skipped.', onoff(s, 'clips', 'Remember what I copy')));
  const cal = line('Calendar', s.calendars.length ? '' : 'Paste the private link from Google, Outlook or iCloud.'); g.append(cal); s.calendars.forEach((c, i) => g.append(line(c, '', btn('Remove', () => api.call('drop-calendar', i).then(ui.redraw)))));
  const add = el('div', 'set'), inp = el('input', 'line'); inp.placeholder = 'https://calendar.google.com/…/basic.ics'; inp.setAttribute('aria-label', 'Calendar link'); inp.type = 'text'; inp.onfocus = () => ui.pin(); const save = async () => { if (!inp.value.trim()) return; go.disabled = true; go.textContent = 'Checking'; const r = await api.call('add-calendar', inp.value); msg = r.error ?? 'Calendar added.'; ui.redraw(); }, go = btn('Add', save); inp.onkeydown = (e) => { if (e.key === 'Enter') save(); }; add.append(inp, go); g.append(add); if (msg) { g.append(el('p', 'hint', msg)); msg = ''; }
  g.append(line(s.mac ? 'Use the Calendar app' : 'Use Outlook on this PC', s.mac ? 'Your Mac asks you to allow this once.' : 'Works while the Outlook app is open.', onoff(s, 'ownCalendar', 'Use my own calendar app')));
  g.append(line('Receive files from my other computer', s.receive ? 'Type this same code on the other one. Windows may ask to allow Mote on your network.' : 'Send files between your Mac and PC over your own Wi-Fi, encrypted.', onoff(s, 'receive', 'Receive files')));
  if (s.receive || s.code) { const c = el('input', 'line code'); c.value = s.code ?? ''; c.setAttribute('aria-label', 'Pairing code'); c.onfocus = () => ui.pin(); c.onchange = () => set('code', c.value); const r = el('div', 'set'); r.append(c, btn('New code', () => api.call('new-code').then(ui.redraw))); g.append(r); }
  g.append(line('Hide Mote when I share my screen', 'People watching will not see it.', onoff(s, 'hideShare', 'Hide Mote when I share my screen')), line('Light when I plug in', '', onoff(s, 'lights', 'Light when I plug in')));
  const u = await api.call('update'); if (u?.version) g.append(line(`Mote ${u.version}`, u.ready ? `Version ${u.ready} is here. It starts by itself when you are away, or now.` : u.big ? `Version ${u.big} has new parts inside, so it has to be downloaded again. Your things stay.` : !u.on ? 'Updates begin once Mote is online.' : u.trouble ? 'Could not look for a new version. Mote tries again later.' : 'Up to date. New versions arrive by themselves.', ...(u.ready ? [btn('Restart now', () => api.call('update', 'restart'), 'main')] : u.big ? [btn('Download', () => api.call('update', 'page'), 'main')] : u.on ? [btn('Check now', async (e) => { e.target.disabled = true; e.target.textContent = 'Checking'; await api.call('update', 'check'); ui.redraw(); })] : [])));
  pane.replaceChildren(g);
}
export const PANES = { playing, today, shelf, undo, note, settings };
