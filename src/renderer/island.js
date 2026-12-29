// The black shape at the top of the screen: what it shows when it is small, and how it moves between sizes.
import * as glass from './glass.js';
import { fit } from './fit.js';
import { Spring, onFrame, wake, still } from './spring.js';
const $ = (id) => document.getElementById(id), body = document.body;
export const TOP_W = 880, SIDE_W = 440, OPEN_W = 790, NOTCH_W = 800, ZONES_W = 560, SIDE_OPEN = 384;
const sp = (x, speed, damp = 1, eps = 0.03) => new Spring(x, { speed, bounce: 1 - damp, eps });
const w = sp(170, 0.4), h = sp(0, 0.4), r = sp(10, 0.4), f = sp(0, 0.3), cy = sp(400, 0.42), oy = sp(-50, 0.4), sw = sp(1, 0.24, 0.72, 0.0008), dk = sp(0, 0.4, 0.72, 0.004);
export const live = { song: null, cover: 0, bar: 0, notch: { w: 0, h: 0 }, timer: null, job: null, recording: null, mac: false, glass: false, stay: 'auto', verse: null, at: 'top', y: 0.5, H: 800, near: false, screen: [1536, 864], size: 'fit', room: 0, acts: [], mirrorAt: 0, front: '', wide: OPEN_W, away: [] };
/** It floats: a round pill a little below the edge. Only where nothing is there for it to grow out of. A notch or the long bar keep it attached. */
export const air = () => !side() && !live.notch.h && !live.room;
/** How high the pill is. On a Mac it fits inside the menu bar. */
const pill = () => (live.mac && live.bar ? Math.max(19, Math.round(live.bar) - 4) : Math.round(mine.h * 0.9));
/** Apps the person does not want it over. */
export const unwanted = () => !!live.front && live.away.includes(live.front);
/** With the bar on, everything that opens comes out from under it. This is how far down that is. */
const under = () => (side() || live.notch.h ? 0 : live.room);
/** The small island's own measures on this screen. */
let mine = fit(1536, 864); export const refit = () => { mine = fit(...live.screen, { bar: live.mac ? live.bar : 0, size: live.size }); body.style.setProperty('--ch', `${live.notch.h || mine.h}px`); return mine; };
export const side = () => live.at !== 'top';
let mode = 'tucked', peekW = 372, peekH = 60, tall = 200, peekT, onMode = () => {}, compactW = 200, icons = {};
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
export const svg = (n) => { const t = document.createElement('template'); t.innerHTML = icons[n] ?? n; return t.content.firstChild; };   // icons come from our own bundled set
/** An icon in a soft round, for lists. */
export const disc = (n) => { const i = el('i', 'di'); i.append(svg(n)); return i; };
/** An icon in a round tinted with its own colour, for messages. */
export const notice = (n) => { const i = el('i', 'no'), s = svg(n); i.dataset.hue = s.dataset?.hue ?? 'graphite'; i.append(s); return i; };
/** The same icon on a small coloured tile, for the list of copies. */
export const tile = (n) => { const i = el('i', 'ti'), s = svg(n); i.dataset.hue = s.dataset.hue ?? 'graphite'; i.append(s); return i; };
export const useIcons = (i) => { icons = i; };
export const listenMode = (fn) => { onMode = fn; };
export const wave = (n = 4) => { const e = el('span', 'wave'); for (let i = 0; i < n; i++) e.append(el('i')); return e; };
export const ring = (p, c) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('class', 'ring'); if (c) s.style.setProperty('--c', c); for (let i = 0; i < 2; i++) { const k = document.createElementNS(s.namespaceURI, 'circle'); for (const [a, v] of [['cx', 10], ['cy', 10], ['r', 8], ['pathLength', 100]]) k.setAttribute(a, v); s.append(k); } setRing(s, p); return s; };
export const setRing = (s, p) => { s.lastChild.style.strokeDasharray = `${Math.max(0.01, Math.min(1, p)) * 100} 200`; };
export const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)), hh = Math.floor(s / 3600), z = (n) => String(n).padStart(2, '0'); return hh ? `${hh}:${z(Math.floor((s % 3600) / 60))}:${z(s % 60)}` : `${Math.floor(s / 60)}:${z(s % 60)}`; };

// ---------- What it is ----------
/** Everything going on, the most pressing first. What belongs to the app in front comes before the rest, so opening Claude shows Claude. */
export function acts() {
  const s = live.song, get = (id) => live.acts.filter((a) => a.id === id), o = [...(live.recording ? [{ id: 'rec' }] : []), ...(live.job ? [{ id: 'job' }] : []), ...(live.timer ? [{ id: 'timer' }] : []), ...get('event'), ...(live.recording ? [] : get('call')), ...(Date.now() < live.mirrorAt + 6000 ? [] : get('camera')), ...(s?.playing ? [{ id: 'song', app: s.app }] : []), ...get('limit'), ...get('claude'), ...get('download')];
  const f = live.front.toLowerCase(), i = f ? o.findIndex((a) => a.app && (f.includes(a.app.toLowerCase()) || a.app.toLowerCase().includes(f))) : -1; if (i > 0 && !['rec', 'job'].includes(o[0].id)) o.unshift(...o.splice(i, 1)); return o;
}
const busyNow = () => acts().length > 0, first = () => acts()[0]?.id;
/** Where it rests when nobody is using it. On Windows it stays out of sight whenever a window is using the top of the screen. */
const restMode = () => (unwanted() || (live.aside && !side()) ? 'tucked' : air() ? (live.cover === 2 ? 'tucked' : live.stay === 'always' ? 'compact' : live.mac && live.bar ? (busyNow() ? 'compact' : 'tucked') : live.cover ? 'tucked' : 'compact') : side() ? (live.cover === 2 ? 'tucked' : busyNow() && live.stay === 'always' ? 'compact' : live.near && live.stay === 'always' ? 'compact' : live.near || live.stay === 'always' ? 'lip' : 'tucked') : live.cover === 2 ? 'tucked' : live.stay === 'always' ? 'compact' : live.mac && live.bar ? (busyNow() ? 'compact' : 'tucked') : live.cover ? 'tucked' : busyNow() ? 'compact' : 'lip');
export const isSmall = () => ['tucked', 'lip', 'compact', 'step', 'peek'].includes(mode);
export const now = () => mode;
function size() {
  if (side()) switch (mode) { case 'open': return [SIDE_OPEN, tall, 28, 12]; case 'zones': return [180, 330, 28, 12]; case 'peek': return [Math.min(SIDE_OPEN, peekW), peekH, 24, 10]; case 'compact': return busyNow() ? [42, 84, 15, 9] : [36, 64, 14, 9]; case 'lip': return [5, 76, 4, 0]; default: return [0, 76, 4, 0]; }
  if (air()) { const P = pill(); switch (mode) {
    case 'open': return [live.wide, tall, 42, 0];
    case 'zones': return [ZONES_W, 104, 40, 0];
    case 'peek': return [peekW, peekH, Math.min(32, peekH / 2), 0];
    case 'step': return [Math.max(272, Math.round(mine.w * 1.4)), 62, 29, 0];
    case 'compact': return [live.verse && first() === 'song' ? Math.max(mine.w, verseW) : busyNow() ? compactW : Math.round(mine.w * 0.62), P, P / 2, 0];
    default: return [Math.round(mine.w * 0.62), P, P / 2, 0];
  } }
  const n = live.notch;
  switch (mode) {
    case 'open': return [n.h ? NOTCH_W : OPEN_W, tall, 30, 12];
    case 'zones': return [n.h ? n.w + 430 : ZONES_W, 100 + n.h + under(), 30, 12];
    case 'peek': return [Math.max(peekW, n.w + 60), peekH + n.h + under(), 24, 10];
    case 'compact': { const wide = live.verse && first() === 'song' ? Math.max(mine.w, verseW) : busyNow() ? compactW : mine.w; return [n.w ? n.w + (busyNow() ? (live.verse && first() === 'song' ? 2 * Math.min(210, verseW / 2) : 84) : 0) : wide, n.h || mine.h, n.h ? n.h * 0.36 : mine.r, n.h ? 6 : mine.f]; }
    case 'lip': return [mine.lip, 5, 4, 0];
    default: return [120, 0, 4, 0];
  }
}
/** On the side, the shape grows around the spot the person chose, but never off the screen. */
/** How far below the edge it floats. Put away, it waits just above the screen. */
const below = () => (mode === 'tucked' ? -pill() - 10 : ['open', 'zones'].includes(mode) ? 7 : ['peek', 'step'].includes(mode) ? 5 : live.mac && live.bar ? 2 : 3);
const middle = (H) => { const m = H / 2 + 18; return Math.min(live.H - m, Math.max(m, live.y * live.H)); };
function move(before) {
  const [W, H, R, F] = size(), up = side() ? W < w.to - 1 : H < h.to - 1, bigger = !up && ['open', 'zones'].includes(mode) && mode !== before;
  // Growing has a touch of life in it, settling has none.
  const [sW, sH, d] = bigger ? [0.36, 0.36, 0.8] : up ? [0.3, 0.3, 0.94] : [0.32, 0.32, 0.86];
  // Floating, it lets go like rubber: a little narrower than it needs to be, and back. Measured from the islands people like most.
  const fly = air(), snap = fly && up && ['open', 'zones'].includes(before) && ['compact', 'tucked'].includes(mode); if (snap) { w.tune(0.4, 0.5).go(W); h.tune(0.29, 0.08).go(H); r.tune(0.29).go(R); } else { w.tune(sW, 1 - d).go(W); h.tune(sH, 1 - d).go(H); r.tune(sH).go(R); } f.tune(0.3).go(F); cy.go(middle(H));
  oy.tune(mode === 'tucked' ? 0.34 : 0.38, mode === 'tucked' ? 0 : 0.14).go(fly ? below() : 0); const dock = fly && mode === 'open'; dk.tune(dock ? 0.44 : 0.18, dock ? 0.26 : 0).go(dock ? 1 : 0); if (mode !== 'compact') sw.go(1); body.classList.toggle('air', fly); if (fly) body.style.setProperty('--ch', `${pill()}px`); else body.style.setProperty('--ch', `${live.notch.h || mine.h}px`);
  const n = live.notch.h, rm = under(); for (const id of ['peek', 'zones']) $(id).style.marginTop = n + rm ? `${n + rm}px` : ''; body.classList.toggle('roomy', rm > 0); body.style.setProperty('--rm', `${rm}px`);
  // Beside a notch the buttons sit left and right of it, so no height is wasted above them.
  body.classList.toggle('notched', !!n && !side()); $('inner').style.setProperty('--nh', `${n}px`); $('inner').style.setProperty('--nw', `${live.notch.w}px`);
  wake();
}
let verseW = 200;
export function go(next) {
  if (live.glass) { if (['open', 'zones', 'peek'].includes(next)) glass.start(behind); else glass.pause(); }
  const before = mode; mode = next; if (['open', 'zones'].includes(before) && next !== before) overIt = false;   // forget the pointer, or a later message would wait for it forever
 body.classList.toggle('big', ['open', 'zones', 'peek'].includes(next));
  if (next !== 'compact' || before !== 'compact') body.classList.toggle('closing', ['open', 'zones'].includes(before) && next === 'compact'); $('step').classList.toggle('on', next === 'step'); $('compact').classList.toggle('on', next === 'compact'); $('peek').classList.toggle('on', next === 'peek'); if (next !== 'peek') delete body.dataset.peek; $('zones').classList.toggle('on', next === 'zones'); $('inner').classList.toggle('on', next === 'open'); body.dataset.m = next;
  if (next !== 'peek') clearTimeout(peekT); popped(); move(before); beat(); if (before !== next) onMode(next, before);
}
let behind = () => null; export const useBehind = (f) => { behind = f; }; glass.listen(() => wake()); export const useRefused = (f) => glass.refused(f);
/** The glass look was turned off: stop looking at the screen and take the glass away. */
export const noGlass = () => { glass.stop(true); noFrost(); };
/** At rest it is solid black, like a real notch. It turns to glass within the first bit of growing, and back again in the last bit of shrinking. */
const part = (now, small) => { const k = Math.min(1, Math.max(0, (now - small - 2) / 26)); return k * k * (3 - 2 * k); };
/** The pointer is coming: have the picture ready before it arrives. */
export const expect = () => { if (live.glass && live.cover !== 2 && isSmall()) { glass.start(behind); glass.pause(); } };
export const rest = () => { if (mode !== 'peek') go(restMode()); };
/** Called when the music, a timer or the windows underneath change. */
export function refresh() { drawCompact(); if (['tucked', 'lip', 'compact'].includes(mode) || (mode === 'step' && (first() !== 'song' || restMode() === 'tucked'))) go(restMode()); else beat(); }
/** The pointer is on the pill: it swells a little, before anything opens. */
export const swell = (on) => { const to = on && air() && mode === 'compact' && !still.matches ? 1.09 : 1; if (sw.to !== to) sw.go(to); };
/** The small first step: what is playing, and one button. */
export const step = (...k) => { $('step').replaceChildren(...k); if (mode !== 'step') go('step'); else beat(); };
/** Each screen is as wide as what is on it. */
export const setWide = (v) => { if (live.wide === v) return; live.wide = v; if (mode === 'open') move('open'); };
/** Something around it changed, so it takes its measures again where it stands. */
export const resettle = () => move(mode);
export const setTall = (t) => { tall = t; if (mode === 'open') { move('open'); } };

let faces = '', extra = '', secT = null;
const art = (src) => Object.assign(el('img'), { src, alt: '' }), span = (ms) => { const m = Math.max(1, Math.ceil(ms / 6e4)), h = Math.floor(m / 60), d = Math.floor(h / 24); return d ? `${d}d ${h % 24}h` : h ? `${h}h ${m % 60}m` : `${m}m`; }, weight = (n) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : n < 1e9 ? `${Math.round(n / 1e6)} MB` : `${(n / 1e9).toFixed(1)} GB`);
const when = (t) => { const d = new Date(t); return t - Date.now() > 20 * 36e5 ? d.toLocaleDateString([], { weekday: 'long' }) : d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
/** A video in a browser often comes without a picture. Then the browser's own icon stands for it. */
export const cover = (s) => s.art || (/safari|edge|chrome|firefox|opera|brave|vivaldi|^arc$/i.test(s.app ?? '') && s.icon) || null;
/** What one of them looks like: on the left, on the right, and alone in the little circle. */
const LOOK = {
  rec: () => [el('i', 'rec'), el('span', 'n'), el('i', 'rec')], job: () => [svg('sparkles'), ring(0.05, '#fff'), ring(0.05, '#fff')], timer: () => [ring(1), el('span', 'n'), ring(1)],
  event: () => [svg('calendar'), el('span', 'n'), svg('calendar')], call: (x) => { const c = () => { const i = el('i', 'on-air'); i.append(svg('mic')); return i; }, face = () => (x.icon ? art(x.icon) : c()), v = wave(); v.classList.add('talk'); return x.call ? [face(), el('span', 'n go'), v, face()] : [face(), el('span', 'n', 'Microphone on'), ...(x.icon ? [c()] : []), face()]; },
  camera: (x) => { const c = () => { const i = el('i', 'on-air'); i.append(svg('camera')); return i; }, n = el('span', 'n', 'Camera on'); return x.icon ? [art(x.icon), n, c(), art(x.icon)] : [c(), n, c()]; },
  song: () => { const v = wave(), c = () => (cover(live.song) ? art(cover(live.song)) : svg('music')); v.style.setProperty('--tint', live.song.tint); return [c(), v, c()]; },
  claude: () => [svg('bot'), el('span', 'n soft'), svg('bot')], limit: () => [svg('bot'), el('span', 'n'), ring(1, 'var(--bad)'), ring(1, 'var(--bad)')], download: () => [svg('file-down'), el('span', 'n'), svg('file-down')],
};
const sign = (a) => (a ? [a.id, a.app, a.call, !!a.icon, a.id === 'song' && [live.song.song, !!live.song.art, !!cover(live.song), live.song.tint]].join() : '');
function drawCompact() {
  const all = acts(), [one, two] = all, [a, b] = $('compact').querySelectorAll('.slot'), key = `${sign(one)}|${live.at}`; body.classList.toggle('sung', one?.id === 'song'); $('compact').classList.toggle('mute', one?.id !== 'song'); compactW = one && !['song', 'job'].includes(one.id) ? Math.max(mine.w, Math.round(mine.h * 6.6)) : mine.w;   // it keeps its shape when a song starts, and only words need a little more
  if (key !== faces) { faces = key; a.replaceChildren(); b.replaceChildren(); if (one) { const p = LOOK[one.id](one); a.append(p[0]); b.append(...p.slice(1, -1)); } else if (side()) a.append(svg('sparkles')); }
  if (two && sign(two) !== extra) { extra = sign(two); bub.replaceChildren(LOOK[two.id](two).at(-1)); bub.dataset.id = two.id; if (pop.to) pop.kick(-3); } popped();
  clearInterval(secT); secT = all.slice(0, 2).some((x) => ['call', 'limit', 'event'].includes(x.id)) ? setInterval(tick, 1000) : null; tick();
}
/** The second activity pops out beside the island, the way it does on an iPhone, and slips back behind it when the island opens. */
const bub = $('bub'), pop = sp(0, 0.42, 0.7, 0.004); const popped = () => pop.go(mode === 'compact' && !side() && acts().length > 1 ? 1 : 0);
export const bubble = () => (pop.to && !side() ? { x: TOP_W / 2 + size()[0] / 2 + 2, y: 0, w: mine.h + 6, h: live.notch.h || mine.h } : null);
function drawBubble(x, W) {
  const p = Math.max(0, pop.x); if (p < 0.02 || side()) { if (bub.style.visibility !== 'hidden') bub.style.visibility = 'hidden'; return; }
  const fl1 = air(), D = fl1 ? pill() : (live.notch.h || mine.h) - 6, gap = fl1 ? 7 : under() ? 6 : 4 + f.x; if (bub.style.width !== `${D}px`) bub.style.width = bub.style.height = `${D}px`; bub.style.visibility = 'visible'; bub.style.opacity = Math.min(1, p * 1.6).toFixed(2); bub.style.transform = `translate(${(x + W + gap - (1 - p) * (D + gap)).toFixed(2)}px,${fl1 ? oy.x.toFixed(2) : 3}px) scale(${(0.5 + 0.5 * p).toFixed(3)})`;
}
/** The line being sung, in the small island. Its width follows the words. */
const ruler = document.createElement('canvas').getContext('2d');
export function sing(text) {
  if (side()) text = null; const had = live.verse; live.verse = text; let v = $('compact').querySelector('.verse'); if (!v) { v = el('span', 'verse'); $('compact').children[0].after(v); }
  if (had === text && v.textContent === (text ?? '')) return; if (text != null) { ruler.font = `600 13px ${getComputedStyle(body).fontFamily}`; verseW = Math.min(520, Math.max(172, ruler.measureText(text || '').width + 92)); }
  const n = el('span', 'verse', text ?? ''); n.dir = 'auto'; v.replaceWith(n); if (text && !still.matches) n.animate([{ opacity: 0, transform: 'translateY(7px)' }, { opacity: 1, transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.22,1,.36,1)' }); if (mode === 'compact') move('compact');
}
export function tick() {
  const [one, two] = acts(), now = Date.now(), put = (a, box) => { if (!a) return; const n = box.querySelector('.n'), g = box.querySelector('.ring'), say = (x) => { if (n && n.textContent !== x) n.textContent = x; };
    if (a.id === 'rec') say(clock(now - live.recording)); else if (a.id === 'job') { if (g) setRing(g, live.job.p ?? 0.05); } else if (a.id === 'timer') { const left = live.timer.end - now; say(clock(left)); if (g) setRing(g, left / live.timer.total); }
    else if (a.id === 'call') { if (a.call) say(clock(now - a.since)); } else if (a.id === 'claude') say(`Claude is ${String(a.doing).toLowerCase()}`); else if (a.id === 'limit') { say(`Back ${when(a.until)}`); if (g) setRing(g, (a.until - now) / (a.until - a.from)); } else if (a.id === 'event') say(a.start > now ? span(a.start - now) : 'Now'); else if (a.id === 'download') say(weight(a.size)); };
  put(one, $('compact')); if (two && bub.dataset.id === two.id) put(two, bub);
}
// The little bars. In the small island, which is there all day, they move in plain steps: gliding between them makes the whole window be drawn sixty times a second. Where somebody is looking, they glide.
// In a call the bars only say that it is going on. Nothing listens to it.
let beatT; const waving = () => (still.matches ? [] : [...document.querySelectorAll('.layer.on .wave, #inner.on .wave')].filter((v) => live.song?.playing || v.classList.contains('talk')));
export function beat() {
  clearInterval(beatT); beatT = null; const all = document.querySelectorAll('.wave i'); all.forEach((i) => { i.style.transform = ''; }); if (!waving().length) return;
  const step = () => { const t = performance.now() / 1000; for (const wv of waving()) [...wv.children].forEach((i, k) => { i.style.transform = `scaleY(${(0.26 + 0.68 * Math.abs(Math.sin(t * (2.1 + k * 0.63) + k * 1.7) * Math.cos(t * 1.3 + k))).toFixed(2)})`; }); };
  const easy = mode === 'compact'; body.classList.toggle('easy', easy); step(); beatT = setInterval(step, easy ? 110 : 150);
}

// ---------- A short look at something, then away ----------
const queue = [];
export function peek(node, { ms = 3200, width = 372, height = 60, click, urgent, ring, mood = '', keep = false } = {}) {
  if (keep && !ring && (live.cover === 2 || !isSmall() || unwanted())) { missed.push([node, { ms, width, height, click, mood, keep }]); missed.splice(0, missed.length - 3); return; }   // Windows does not show it, so it waits here
  if (live.cover === 2 && !ring) { if (urgent) { missed.push([node, { ms, width, height, click, mood }]); missed.splice(0, missed.length - 3); } return; }   // over a game nothing shows but a timer that rings
  if (!isSmall() || (unwanted() && !ring)) return; if (mood === 'song') { dropSongs(); if (songUp()) urgent = true; }   // a song never waits in line: the newest one takes the place of the one before
  if (mode === 'peek' && !urgent) { if (queue.length < 4) queue.push([node, { ms, width, height, click, mood }]); return; }
  $('peek').replaceChildren(...node); body.dataset.peek = mood; $('peek').onclick = click ?? null; peekW = width; peekH = height; go('peek'); clearTimeout(peekT); const end = () => { if (overIt) { peekT = setTimeout(end, 700); return; } clearTimeout(peekT); mode = 'compact'; const q = queue.shift(); q ? peek(...q) : go(restMode()); }; peekT = setTimeout(end, ms);
}
const dropSongs = () => { for (let i = queue.length - 1; i >= 0; i--) if (queue[i][1].mood === 'song') queue.splice(i, 1); };
export const songUp = () => mode === 'peek' && body.dataset.peek === 'song';
/** The music stopped, so nothing is said about it any more. Other messages keep their turn. */
export function songOver() { dropSongs(); if (!songUp()) return; clearTimeout(peekT); mode = 'compact'; const q = queue.shift(); q ? peek(...q) : go(restMode()); }
/** What came during a game and still matters, shown once it is over. */
const missed = []; export const catchUp = () => { if (live.cover === 2 || !isSmall() || unwanted()) return; const l = missed.splice(0); if (!l.length) return; queue.push(...l.slice(1)); peek(...l[0]); };
let overIt = false; export const setOver = (v) => { overIt = v; };
export const endPeek = () => { queue.length = 0; if (mode === 'peek') { clearTimeout(peekT); mode = 'compact'; go(restMode()); } };
export function glow(color) { if (still.matches) return; const g = $('light-run'); g.style.setProperty('--glow', color); g.classList.remove('go'); void g.offsetWidth; g.classList.add('go'); }

// ---------- Drawing ----------
const panel = $('panel'), fl = $('fl'), fr = $('fr'), lr = $('light-run'), keyl = $('key'); let keyed = -1;
/** On the black bar a black island can't be seen, so the small one wears a fine line, like the one Apple puts round the iPhone's. It lets go as the island opens. */
function keyLine(H) { const rm = under(), o = !rm ? 0 : Math.round(100 * Math.max(0, Math.min(1, H <= rm ? (H - rm * 0.7) / (rm * 0.25) : 1 - (H - rm) / 12))) / 100; if (o !== keyed) { keyed = o; keyl.style.opacity = o; keyl.style.visibility = o ? 'visible' : 'hidden'; } }
/** The small island as frosted glass: 24 by 4 dots of what is behind it, drawn wide, so they melt into a blur. */
const fro = $('frost'), fx = fro.getContext('2d'), sheet = new ImageData(24, 4); let frosted = false, fo = -1, blendT;
export function dots(b64) {
  const s = atob(b64); if (s.length !== 288) return; const to = new Uint8ClampedArray(384); let y = 0; for (let i = 0; i < 96; i++) { const b = s.charCodeAt(i * 3), g = s.charCodeAt(i * 3 + 1), r = s.charCodeAt(i * 3 + 2); to[i * 4] = r; to[i * 4 + 1] = g; to[i * 4 + 2] = b; to[i * 4 + 3] = 255; y += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; }
  const veil = 0.34 + 0.3 * Math.min(1, y / 96); body.style.setProperty('--veil', veil.toFixed(2));   // the brighter the page behind, the deeper the glass, so white stays readable
  const m = (n) => { let r = 0, g = 0, b = 0; for (let k = 0; k < 4; k++) { const i = (k * 24 + n) * 4; r += to[i]; g += to[i + 1]; b += to[i + 2]; } return [r / 4, g / 4, b / 4]; }, rgb = (c) => `rgb(${c.map(Math.round).join(' ')})`, deep = (c) => rgb(c.map((v, i) => v * (1 - veil) + [9, 9, 13][i] * veil)); body.style.setProperty('--end', rgb(m(23))); body.style.setProperty('--kl', deep(m(0))); body.style.setProperty('--kr', deep(m(23)));
  let n = 0; const from = Uint8ClampedArray.from(sheet.data), first = !frosted; frosted = true; clearInterval(blendT); const step = () => { const k = first || still.matches ? 1 : ++n / 6; for (let i = 0; i < 384; i++) sheet.data[i] = from[i] + (to[i] - from[i]) * k; fx.putImageData(sheet, 0, 0); if (k >= 1) clearInterval(blendT); }; step(); if (!first && !still.matches) blendT = setInterval(step, 40); if (first) wake();
}
export const noFrost = () => { frosted = false; fo = -1; fro.style.visibility = 'hidden'; body.classList.remove('frosty'); };
/** How much of the frost shows: all of it at rest, none once the real glass has taken over. */
function frost(k) { const o = frosted && live.glass && !live.mac ? Math.round((1 - k) * 100) / 100 : 0; if (o !== fo) { fo = o; fro.style.opacity = o; fro.style.visibility = o > 0 ? 'visible' : 'hidden'; body.classList.toggle('frosty', o > 0.5); } return o; }
const GAP = 8, floats = () => live.glass && !live.notch.h;
/** The tabs under it, as they stand now. */
let dockW = 200; export const dockSize = (v) => { dockW = v; wake(); }; const DOCK = 38, dockTop = () => oy.x + Math.max(0, h.x) + 9;
export const dock = () => (air() && mode === 'open' ? { x: TOP_W / 2 - dockW / 2, y: size()[1] + below(), w: dockW, h: DOCK + 12 } : null);
/** Only the pill itself, for whoever looks at what is behind it. */
export const spot = () => { if (!air()) return box(); const [W, H] = size(); return { x: TOP_W / 2 - W / 2, y: below(), w: W, h: H }; };
export const box = () => { if (air()) { const [W, H] = size(); return { x: TOP_W / 2 - W / 2, y: 0, w: W, h: Math.max(0, H + below()) }; } if (side()) { const [W, H, , F] = size(), g = floats() && W > 10 ? GAP : 0, c = middle(H), ww = W && Math.max(W, 12) + g; return { x: live.at === 'right' ? SIDE_W - ww : 0, y: c - H / 2 - F, w: ww, h: H + 2 * F }; } const [W, H, , F] = size(); return { x: TOP_W / 2 - W / 2 - F, y: 0, w: W + 2 * F, h: H }; };
/** The floating one: a round shape on its own, with its tabs underneath. */
const dockEl = $('dock'), shade = $('shade'); let docked = -1, shaded = '', lit = false;
// The soft shadow is painted once, as a picture, and only stretched afterwards. Painting a real one anew in every frame costs more than everything else together.
{ const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 365; c.height = 125; x.shadowColor = '#000'; x.shadowOffsetX = 1000; x.shadowBlur = 17; x.globalAlpha = 0.5; x.beginPath(); x.roundRect(25 - 1000, 24, 315, 77, 24); x.fill(); /* it has to fade out completely inside the picture, or its edge shows on a bright page */ shade.style.backgroundImage = `url(${c.toDataURL()})`; }
function drawAir() {
  const s = sw.x, W = Math.max(0, w.x) * s, H = Math.max(0, h.x) * (1 + (s - 1) * 0.8), y = oy.x, x = TOP_W / 2 - W / 2, R = Math.max(0, Math.min(r.x * (1 + (s - 1) * 0.8), H / 2, W / 2)), seen = H > 0.5 && y + H > 0.5 ? 'visible' : 'hidden';
  panel.style.visibility = seen; fl.style.visibility = fr.style.visibility = 'hidden'; if (keyed > 0) { keyed = 0; keyl.style.opacity = 0; keyl.style.visibility = 'hidden'; }
  const p = dk.x, D = seen === 'hidden' ? 0 : p, dy = dockTop(), at = Math.round(D * 500); if (at !== docked || D > 0.01) { docked = at; dockEl.style.visibility = D > 0.02 ? 'visible' : 'hidden'; if (D > 0.02) { dockEl.style.opacity = Math.min(1, D).toFixed(3); dockEl.style.transform = `translate(-50%,${(dy - (1 - D) * 16).toFixed(2)}px) scale(${(0.82 + 0.18 * D).toFixed(4)})`; dockEl.style.filter = D < 0.97 ? `blur(${((1 - Math.min(1, D)) * 6).toFixed(1)}px)` : ''; } }
  if (seen === 'hidden') { if (glass.visible()) glass.wipe(); if (shaded) { shaded = ''; shade.style.visibility = 'hidden'; } return; }
  panel.style.width = `${W.toFixed(2)}px`; panel.style.height = `${H.toFixed(2)}px`; panel.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)`; panel.style.borderRadius = `${R.toFixed(2)}px`;
  const sh = Math.max(0, Math.min(1, (H - pill() - 6) / 70)); if (sh < 0.02) { if (shaded) { shaded = ''; shade.style.visibility = 'hidden'; } } else { const k = `translate(${(x - 40).toFixed(1)}px,${(y - 29).toFixed(1)}px) scale(${((W + 80) / 730).toFixed(4)},${((H + 80) / 250).toFixed(4)})`; if (k !== shaded) { if (!shaded) shade.style.visibility = 'visible'; shaded = k; shade.style.transform = k; shade.style.opacity = sh.toFixed(2); } }
  if (live.glass) {
    const s0 = pill(), ink = Math.max(0, Math.min(1, (H - 72) / 50)), k = glass.draw(x, y, W, H, R, part(H, s0 * s), 0, 0, ink * ink * (3 - 2 * ink), D > 0.02 ? [TOP_W / 2 - dockW * (0.82 + 0.18 * D) / 2, dy - (1 - D) * 16 + DOCK * 0.09 * (1 - D), dockW * (0.82 + 0.18 * D), DOCK * (0.82 + 0.18 * D), Math.min(1, D)] : null), go1 = Math.max(0, Math.min(1, (H - s0 * s) / 12)), fz = frost(glass.ready() ? k : go1); if ((k > 0.6) !== lit) { lit = !lit; body.classList.toggle('lit', lit); }
    panel.style.background = `rgb(0 0 0/${(fz || (frosted && glass.ready()) ? (glass.ready() ? 0 : go1) : glass.ready() ? 1 - k : 1).toFixed(3)})`;
  } else { if (glass.visible()) glass.wipe(); if (fo > 0) frost(1); panel.style.background = ''; }
  if (lr.classList.contains('go')) { lr.style.width = panel.style.width; lr.style.height = panel.style.height; lr.style.transform = panel.style.transform; lr.style.borderRadius = panel.style.borderRadius; }
}
export function draw() {
  if (air()) { drawBubble(TOP_W / 2 - Math.max(0, w.x) * sw.x / 2, Math.max(0, w.x) * sw.x); return drawAir(); } if (docked !== 0) { docked = 0; dockEl.style.visibility = 'hidden'; } if (shaded) { shaded = ''; shade.style.visibility = 'hidden'; }
  drawBubble(TOP_W / 2 - Math.max(0, w.x) / 2, Math.max(0, w.x)); if (side()) return drawSide();
  if (!floats() && glass.visible()) glass.wipe(); const W = Math.max(0, w.x), H = Math.max(0, h.x), x = TOP_W / 2 - W / 2, R = Math.max(0, Math.min(r.x, H / 2, W / 2)), F = Math.max(0, Math.min(f.x, H / 2)), seen = H > 0.4 ? 'visible' : 'hidden';
  panel.style.visibility = fl.style.visibility = fr.style.visibility = seen; if (seen === 'hidden') return; keyLine(H);
  if (floats()) {
    // It hangs from the top edge like the black one, and grows out of it with the same soft curves. The glass itself is drawn taller, so its upper rim is off the screen and no line shows there. With the bar it begins at the bar's lower edge, in the bar's own shade, so the two are one piece.
    const rm = under(), curve = Math.min(F, Math.max(0, H - rm) / 2), k = !rm || H > rm + 1 ? glass.draw(x, -48, W, H + 48, R, part(H, live.notch.h || mine.h), rm, curve) : (glass.visible() && glass.wipe(), 0); panel.style.width = `${W.toFixed(2)}px`; panel.style.height = `${H.toFixed(2)}px`; panel.style.transform = `translate(${x.toFixed(2)}px,0)`; panel.style.borderRadius = `0 0 ${R.toFixed(2)}px ${R.toFixed(2)}px`; const s0 = live.notch.h || mine.h, go1 = Math.max(0, Math.min(1, (H - s0) / 12)), fz = frost(glass.ready() ? k : go1); panel.style.background = `rgb(0 0 0/${(rm || fz || (frosted && glass.ready()) ? (glass.ready() ? 0 : go1) : glass.ready() ? 1 - k : 1).toFixed(3)})`;
    const see = rm ? (glass.ready() || H <= rm + 3 ? 0 : 1) : glass.ready() ? (frosted && !live.mac ? fz : 1 - k) : 1; curves(x, W, rm ? rm - 0.4 : 0, curve, see); return;   // what the glass does not draw yet
  }
  if (fo > 0) frost(1); panel.style.background = '';
  panel.style.width = `${W.toFixed(2)}px`; panel.style.height = `${H.toFixed(2)}px`; panel.style.transform = `translate(${x.toFixed(2)}px,0)`; panel.style.borderRadius = `0 0 ${R.toFixed(2)}px ${R.toFixed(2)}px`;
  const rm = under(), low = rm && H > rm + 3 ? rm - 0.4 : 0, F2 = low ? Math.min(F, (H - rm) / 2) : F;   // the soft curves sit where it leaves the bar
  curves(x, W, low, F2, 1);
  if (lr.classList.contains('go')) { lr.style.width = panel.style.width; lr.style.height = panel.style.height; lr.style.transform = panel.style.transform; lr.style.borderRadius = panel.style.borderRadius; }
}
/** The two soft curves left and right, where the island grows out of the edge above it. */
function curves(x, W, top, F, see) {
  const v = see > 0.01 && F > 0.2 ? 'visible' : 'hidden', k = (F / 12).toFixed(3); fl.style.visibility = fr.style.visibility = v; if (v === 'hidden') return; fl.style.opacity = fr.style.opacity = see.toFixed(2);
  fl.style.transform = `translate(${(x - 12 + 0.3).toFixed(2)}px,${top}px) scale(${k})`; fr.style.transform = `translate(${(x + W - 0.3).toFixed(2)}px,${top}px) scale(${k})`;
}
function drawSide() {
  const W = Math.max(0, w.x), H = Math.max(0, h.x), right = live.at === 'right', gone = W < 0.4, seen = gone ? 'hidden' : 'visible'; panel.style.visibility = fl.style.visibility = fr.style.visibility = seen; if (gone) return; fl.style.opacity = fr.style.opacity = '';
  const gl = floats(), g = gl ? Math.min(GAP, Math.max(0, W - 8) * 0.4) : 0, x = right ? SIDE_W - W - g : g, y = cy.x - H / 2, R = Math.max(0, Math.min(r.x, H / 2, gl ? W / 2 : W)), F = Math.max(0, Math.min(f.x, W / 2)), q = `${R.toFixed(2)}px`;
  panel.style.width = `${W.toFixed(2)}px`; panel.style.height = `${H.toFixed(2)}px`; panel.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)`; panel.style.borderRadius = gl ? q : right ? `${q} 0 0 ${q}` : `0 ${q} ${q} 0`;
  if (!gl && glass.visible()) glass.wipe(); if (gl) { fl.style.visibility = fr.style.visibility = 'hidden'; const k = glass.draw(x, y, W, H, R, part(W, 42)); if (k && k < 1) wake(); const fz = mode === 'lip' ? frost(1) : frost(glass.ready() ? k : Math.max(0, Math.min(1, (W - 42) / 14))); if (mode !== 'lip') panel.style.background = `rgb(0 0 0/${(fz ? (glass.ready() ? 0 : 1 - fz) : glass.ready() ? 1 - k : 1).toFixed(3)})`; else panel.style.background = ''; }
  else { panel.style.background = ''; const e = right ? SIDE_W - 12 : 0, s = (F / 12).toFixed(3); fl.style.transform = `translate(${e}px,${(y - 12 + 0.3).toFixed(2)}px) scale(${s})`; fr.style.transform = `translate(${e}px,${(y + H - 0.3).toFixed(2)}px) scale(${s})`; }
  if (lr.classList.contains('go')) { lr.style.width = panel.style.width; lr.style.height = panel.style.height; lr.style.transform = panel.style.transform; lr.style.borderRadius = panel.style.borderRadius; }
}
/** Puts the shape straight to its place, with no travel. Used when it changes edge. */
export const jump = () => { const [, H] = size(); cy.set(middle(H)); dk.set(0); sw.set(1); if (side()) { w.set(0); h.set(76); } else if (air()) { oy.set(-pill() - 10); h.set(pill()); r.set(pill() / 2); w.set(120); } else { oy.set(0); h.set(0); w.set(120); } faces = ''; };
export const moving = () => w.moving || h.moving;
