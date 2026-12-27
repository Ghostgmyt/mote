// Home: one calm row of the things people look for most. The song, the day, the weather, a mirror and the shelf.
// It is built once and then only its words and pictures change, so nothing is ever swapped out from under a finger.
import { svg, wave, clock, live } from './island.js';
import { el, round, posNow } from './panes.js';
const api = window.mote;

// ---------- Weather pictures ----------
const G = '<defs><linearGradient id="ws" x1=".2" y1="0" x2=".8" y2="1"><stop stop-color="#ffb8a0"/><stop offset="1" stop-color="#ff6d5e"/></linearGradient><linearGradient id="wm" x1=".2" y1="0" x2=".8" y2="1"><stop stop-color="#f1f0ff"/><stop offset="1" stop-color="#a9a6ea"/></linearGradient><linearGradient id="wc" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#b9c0d0"/></linearGradient><linearGradient id="wd" x2="0" y2="1"><stop stop-color="#c3c9d8"/><stop offset="1" stop-color="#7d8598"/></linearGradient><linearGradient id="wr" x2="0" y2="1"><stop stop-color="#8fd0ff"/><stop offset="1" stop-color="#3d8bff"/></linearGradient><linearGradient id="wb" x2="0" y2="1"><stop stop-color="#e0c8ff"/><stop offset="1" stop-color="#9a6bff"/></linearGradient></defs>';
const CLOUD = (x, y, k, f) => `<path transform="translate(${x} ${y}) scale(${k})" fill="url(#${f})" d="M8.2 22.5a6.9 6.9 0 0 1-.7-13.8A9.6 9.6 0 0 1 25.9 7.6a7.6 7.6 0 0 1 .5 14.9z"/>`, SUN = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#ws)"/>`, RAYS = [...Array(8)].map((_, i) => `<path d="M20 3.4v4" transform="rotate(${i * 45} 20 20)"/>`).join('');
const MOON = (x, y, k) => `<path transform="translate(${x} ${y}) scale(${k})" fill="url(#wm)" d="M22.8 17.3A11 11 0 1 1 11.7 2.5a8.8 8.8 0 0 0 11.1 14.8z"/>`, DROPS = (l, c = 'wr') => `<g stroke="url(#${c})" stroke-width="2.4" stroke-linecap="round">${l.map(([x, y]) => `<path d="M${x} ${y}l-1.601 4.7"/>`).join('')}</g>`;
const ART = {
  clear: (d) => (d ? `${SUN(20, 20, 8.6)}<g stroke="url(#ws)" stroke-width="2.6" stroke-linecap="round">${RAYS.replace(/M20 3\.4v4/g, 'M20 3.4l.01 3.8')}</g>` : MOON(6.5, 6.5, 1.12)),
  partly: (d) => `${d ? SUN(26, 14, 8.5) : MOON(17, 2, .82)}${CLOUD(1, 10, 1.05, 'wc')}`, cloud: () => `${CLOUD(12, 3, .8, 'wd')}${CLOUD(1, 9, 1.08, 'wc')}`,
  fog: () => `${CLOUD(3, 1, 1.02, 'wc')}<g stroke="#aeb6c8" stroke-width="2.4" stroke-linecap="round"><path d="M8 29.5h24.01M12 34.5h16.01"/></g>`,
  rain: () => `${CLOUD(3, 1, 1.02, 'wc')}${DROPS([[13, 28.5], [20.5, 30.5], [28, 28.5]])}`, storm: () => `${CLOUD(3, 1, 1.02, 'wd')}<path d="M21.5 22l-6 9h4.6l-1.8 7 7.2-10h-4.8l2.8-6z" fill="url(#wb)"/>`,
  snow: () => `${CLOUD(3, 1, 1.02, 'wc')}<g fill="#dcebff">${[[12, 30], [20, 34], [28, 30], [20, 28]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.7"/>`).join('')}</g>`,
};
export const picture = (k, day) => svg(`<svg viewBox="0 0 40 40" fill="none" aria-hidden="true">${G}${(ART[k] ?? ART.cloud)(day)}</svg>`);

// ---------- The row ----------
const put = (e, t) => { if (e.textContent !== t) e.textContent = t; }, hm = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
let ui = {}, parts = null, timer = 0, now = { song: null, soon: null, timers: [] };
function build() {
  const p = {}, tap = (cls, label, f) => { const b = el('div', cls); b.role = 'button'; b.tabIndex = 0; b.setAttribute('aria-label', label); b.onclick = f; b.onkeydown = (e) => { if (e.target === b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); f(); } }; return b; };
  // the song
  p.song = tap('h-song', 'Now playing', () => (live.song ? ui.go('playing') : p.player ? api.call('open-player') : 0)); p.cov = el('div', 'h-cov'); p.badge = el('i', 'h-badge'); p.badge.append(wave(3)); p.title = el('b', 'cut'); p.by = el('span', 'cut'); p.title.dir = p.by.dir = 'auto'; p.pro = el('div', 'h-pro'); p.pro.append(el('i'));
  const say = (what) => () => api.call('media', { do: what }), ctl = el('div', 'h-ctl'); p.prev = round('skip-back', 'Previous', say('prev')); p.pp = round('play', 'Play', say('toggle')); p.next = round('skip-forward', 'Next', say('next')); ctl.append(p.prev, p.pp, p.next); p.ctl = ctl;
  const st = el('div', 'txt'); st.append(p.title, p.by, p.pro, ctl); p.song.append(p.cov, st);
  // the day
  p.day = tap('h-day', 'Today', () => ui.go('today')); p.strip = el('div', 'h-strip'); p.ev = el('div', 'h-ev'); p.add = el('button', 'h-link', 'Set a timer'); p.add.prepend(svg('plus')); p.add.onclick = (e) => { e.stopPropagation(); ui.timer(); }; p.day.append(p.strip, p.ev, p.add);
  // the weather
  p.sky = tap('h-sky', 'Weather', () => ui.go('settings', 'city')); p.city = el('small', 'cut'); p.deg = el('div', 'h-deg'); p.pic = el('i'); p.temp = el('b'); p.deg.append(p.pic, p.temp); p.word = el('span', 'cut'); p.range = el('small'); p.sky.append(p.city, p.deg, p.word, p.range);
  // the mirror and the shelf
  p.mirror = el('button', 'h-tile h-round'); p.mirror.append(svg('mirror'), el('span', '', 'Mirror')); p.mirror.onclick = () => ui.go('mirror'); p.shelf = el('button', 'h-tile'); p.box = el('i', 'h-box'); p.box.append(svg('tray')); p.count = el('span', '', 'Shelf'); p.shelf.append(p.box, p.count); p.shelf.onclick = () => ui.go('shelf');
  const row = el('div', 'h-row'), rule = () => el('i', 'h-rule'); row.append(p.song, rule(), p.day, rule(), p.sky, p.mirror, p.shelf); p.row = row; return p;
}
function song() {
  const p = parts, s = now.song, key = JSON.stringify([s?.song, !!s?.art]);
  if (p.key !== key) { p.key = key; p.cov.replaceChildren(s?.art ? Object.assign(el('img'), { src: s.art, alt: '' }) : svg('music'), p.badge); p.cov.classList.toggle('none', !s?.art); }
  p.song.style.setProperty('--tint', s?.tint ?? '#e8e8ed'); p.song.classList.toggle('quiet', !s); p.badge.hidden = !s?.playing; put(p.title, s ? s.title : 'Nothing playing'); put(p.by, s ? s.artist || s.app || '' : p.player ? `Open ${p.player}` : 'Play something, anywhere');
  if (p.playing !== !!s?.playing) { p.playing = !!s?.playing; p.pp.replaceChildren(svg(p.playing ? 'pause' : 'play')); p.pp.title = p.playing ? 'Pause' : 'Play'; p.pp.setAttribute('aria-label', p.pp.title); } p.prev.disabled = s?.prev === false; p.next.disabled = s?.next === false; p.ctl.hidden = !s; p.pro.hidden = !s?.dur;
}
let dayAt = '';
function day() {
  const p = parts, d = new Date(), k = d.toDateString(); if (dayAt !== k || !p.strip.childElementCount) { dayAt = k; const l = [el('b', '', d.toLocaleDateString([], { month: 'short' }))]; for (let i = -2; i <= 2; i++) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i), c = el('span', i ? '' : 'on', String(x.getDate())); if (!i) c.dataset.d = x.toLocaleDateString([], { weekday: 'short' }); l.push(c); } p.strip.replaceChildren(...l); }
  const t = now.timers.filter((x) => x.end > Date.now()).sort((a, b) => a.end - b.end)[0], e = now.soon && now.soon.end > Date.now() ? now.soon : null, m = e ? Math.ceil((e.start - Date.now()) / 6e4) : 0, what = t ? 'timer' : e ? 'event' : 'free'; if (p.what !== what) { p.what = what; p.ev.className = `h-ev ${what}`; p.ev.replaceChildren(el('b', 'cut'), el('span')); p.ev.firstChild.dir = 'auto'; }
  const [a, b] = p.ev.children; put(a, t ? t.label || 'Timer' : e ? e.title : 'Nothing planned'); put(b, t ? clock(t.end - Date.now()) : e ? (m <= 0 ? 'Now' : m < 60 ? `in ${m} min` : hm(e.start)) : '');
}
async function sky() {
  const p = parts, w = await api.call('weather').catch(() => null); if (!w || p !== parts) return; p.sky.hidden = !!w.off; p.sky.previousElementSibling.hidden = !!w.off; p.row.classList.toggle('nosky', !!w.off); if (w.off) return; const ok = w.temp != null, k = `${w.kind}${w.day}`; if (p.look !== k) { p.look = k; p.pic.replaceChildren(picture(w.kind ?? 'cloud', w.day ?? true)); }
  put(p.city, w.city ?? 'Weather'); put(p.temp, ok ? `${w.temp}°` : '–'); put(p.word, ok ? w.word : w.ask ? 'Choose a city' : 'No internet'); put(p.range, ok ? `${w.high}° / ${w.low}°` : ''); p.sky.title = 'Change the city';
}
async function shelf() { const p = parts, l = await api.call('shelf').catch(() => []); if (p !== parts || !l) return; const t = l.find((x) => x.thumb), k = `${l.length}|${t?.path}`; if (p.has === k) return; p.has = k; put(p.count, l.length ? `${l.length} on shelf` : 'Shelf'); p.box.classList.toggle('full', !!t); p.box.replaceChildren(t ? Object.assign(el('img', t.photo ? 'photo' : ''), { src: t.thumb, alt: '' }) : svg('tray')); }
const tick = () => { const s = now.song; if (s?.dur) parts.pro.firstChild.style.transform = `scaleX(${Math.min(1, posNow(s) / s.dur).toFixed(4)})`; day(); };
/** Fills Home, or brings it up to date. */
export function draw(node, news, how) {
  ui = how; now = { ...now, ...news }; const first = !parts; parts ??= build(); if (parts.row.parentNode !== node) node.replaceChildren(parts.row); song(); tick(); clearInterval(timer); timer = setInterval(tick, 1000);
  if (first) api.call('player').then((a) => { if (a) { parts.player = a.name; song(); } }).catch(() => {});
}
/** The slower things, each time Home is opened. */
export const fresh = () => { if (parts) { sky(); shelf(); } };
export const rest = () => clearInterval(timer);

// ---------- The mirror ----------
/** The camera is on only while this is showing. */
export async function mirror(pane, off) {
  const c = el('div', 'mirror'), v = el('video'), t = el('p', '', 'Turning the camera on'); v.muted = true; v.playsInline = true; c.append(v, t); pane.append(c); let s = null, left = false; off(() => { left = true; s?.getTracks().forEach((x) => x.stop()); v.srcObject = null; });
  (async () => { try { if (!(await api.call('camera'))) throw Object.assign(new Error(), { name: 'NotAllowedError' }); s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } }); if (left) return s.getTracks().forEach((x) => x.stop()); v.srcObject = s; await v.play(); c.classList.add('on'); } catch (e) { if (left) return; t.textContent = e.name === 'NotAllowedError' ? 'Mote may not use the camera. Allow it in your privacy settings.' : e.name === 'NotFoundError' ? 'No camera found.' : 'The camera is busy in another app.'; } })();
}
