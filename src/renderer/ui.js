import { Spring, onFrame, wake, still } from './spring.js';
import * as isle from './island.js';
import { sendCard, printCard, attachCards } from './cards.js';
import { brainCard, onReady } from './brain.js';
import { PANES, ruler, press, calNews, onTap, follow, attach, leave, onLeave, setTimers, posNow, ago } from './panes.js';
import * as home1 from './home.js';
import { mailPane, forget as forgetMail } from './mail.js';
const api = window.mote, $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const svg = (s) => { const t = document.createElement('template'); t.innerHTML = s; return t.content.firstChild; };   // icons come from our own bundled set
const X = svg('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>'), CHECK = svg('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>'), BACK = svg('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>');
const panel = $('panel'), inner = $('inner'), q = $('q'), viewBox = $('view'), held = $('held');
$('back').append(BACK);

let W = 380, home = 'top', tab = 'home', glance = false, linked = false, holding = false, down = false, downAt = 0, dragAt = 0, later = [];
/** Runs something that redraws, but never while a button is held down: the thing being pressed would be gone before it was let go, and the press would be lost. */
const whenUp = (f) => { if (down) later.push(f); else f(); };
/** A game or a film fills the screen. Nothing opens by itself then. */
const quietNow = () => isle.live.cover === 2;
/** On a Mac people use full-screen for every app, not only for games. Nothing comes up by itself there, but whoever goes to the top gets Mote. */
const shut = () => quietNow() && !isle.live.mac;   // over an app from the list it only waits above the edge: going up there still brings it down
/** One screen melts into the next: the old one is gone at once, the new one comes into focus. */
const SOFT = { opacity: 0, filter: 'blur(8px)', transform: 'scale(.984)' };
// The click itself comes a moment after the button is let go, and on a busy computer that can take a while. What waited only runs once the click has been, or clearly will not come.
let goT; const freed = () => { clearTimeout(goT); if (!down) return; down = false; const l = later; later = []; for (const f of l) f(); }, letGo = (e) => { if (!down) return; clearTimeout(goT); goT = setTimeout(freed, e?.type === 'pointerup' ? 160 : 0); };
addEventListener('click', () => { if (down) { clearTimeout(goT); goT = setTimeout(freed); } }, true);
/** The same, for something that was already on its way when the button went down. */
const handsOff = () => (down ? new Promise((r) => later.push(r)) : null);
addEventListener('pointermove', (e) => { if (down && !e.buttons) letGo(); else if (down) downAt = Date.now(); if (feeding && !own && !e.buttons && Date.now() - dragAt > 400) { holding = false; feed(false); } }, true);   // let go somewhere we could not see
addEventListener('pointerdown', () => { clearTimeout(goT); down = true; downAt = Date.now(); }, true); for (const e of ['pointerup', 'pointercancel', 'blur', 'dragend']) addEventListener(e, letGo, true);
// Sometimes Windows gives this window the release of the button but never the press, while it is open without being the active window. Then nothing could be clicked at all.
// So a release without its press counts as the whole click. Not when the button was already down as the pointer came in: that press belonged to something else.
{ let had = false, inside = false, foreign = false; const o = { capture: true };
  addEventListener('pointerdown', (e) => { if (e.isTrusted) had = true; }, o); addEventListener('pointercancel', () => { had = false; }, o); addEventListener('dragend', () => { had = false; }, o);
  addEventListener('pointermove', (e) => { if (!inside && !had && e.buttons) foreign = true; if (!e.buttons) { foreign = false; had = false; } inside = true; }, o); document.documentElement.addEventListener('pointerleave', () => { inside = false; });
  addEventListener('pointerup', (e) => {
    if (!e.isTrusted) return; const lost = !had && !foreign && e.button === 0 && !isle.live.mac; had = foreign = false; if (!lost) return;
    const t = document.elementFromPoint(e.clientX, e.clientY); if (!t) return; const at = { bubbles: true, cancelable: true, composed: true, view: window, clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY, button: 0 }; console.info('a press was lost, and made good');
    t.dispatchEvent(new PointerEvent('pointerdown', { ...at, buttons: 1, pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: true })); let real = false; const saw = (c) => { if (c.isTrusted) real = true; }; addEventListener('click', saw, o);
    setTimeout(() => { removeEventListener('click', saw, o); if (real || !t.isConnected) return; t.closest('input,textarea,[contenteditable]')?.focus({ preventScroll: true }); t.dispatchEvent(new MouseEvent('click', { ...at, detail: 1 })); });
  }, o); }
const top_ = () => home === 'top';
let H = 800, open = false, feeding = false, recording = false, timers = [];
let prefs = {}, input = {}, items = [], near = {}, drill = null, job = null, screenState = 'list', rows = [], index = 0, seq = 0, lastBusy = null;
const sp = (x, speed, bounce = 0, eps = 0.05) => new Spring(x, { speed, bounce, eps });
const selY = sp(0, 0.26), barX = sp(0, 0.6, 0, 0.001); let tall = 120, bar = null, sel = null, list = null;

// ---------- Where things sit ----------
let lastHits = '';
const tellHits = (out) => { const k = out.map((o) => [o.x, o.y, o.w, o.h].map((v) => Math.round(v / 3)).join()).join('|'); if (k !== lastHits) { lastHits = k; api.send('hits', out); } };
function moveMarks() { if (sel) sel.style.transform = `translateY(${selY.x.toFixed(2)}px)`; if (bar) bar.style.transform = `scaleX(${Math.max(0, barX.x)})`; }
let lastSmall = ''; const tellSmall = () => { const m = isle.now(), b = isle.live.glass && ['compact', 'lip'].includes(m) ? isle.spot() : null, k = b ? [b.x, b.y, b.w, b.h].map(Math.round).join() : ''; if (k !== lastSmall) { lastSmall = k; api.send('small', b && m === 'compact' ? b : null); } };
/** Practising: nothing of it is seen, and every click goes to what is underneath. */
let faint = false, practising = false; const hush = (v) => { if (v === faint) return; faint = v; api.send('faint', v); lastHits = ''; wake(); };
function layout() { isle.draw(); tellSmall(); moveMarks(); tellHits(faint ? [] : isle.now() !== 'tucked' ? [isle.box(), isle.bubble(), isle.dock()].filter(Boolean) : gripped() ? [{ x: isle.TOP_W / 2 - 250, y: 0, w: 500, h: 8 }] : []); }
/** A window that was pulled up to the top of the screen, but not maximised, has its resize handle exactly where people reach for Mote. There, the middle of that strip belongs to Mote, or they would grab the window instead. */
function gripped() { return top_() && isle.live.cover === 1 && !!isle.live.grip && !isle.live.held; }
addEventListener('pointerdown', (e) => { if (!open && !feeding && !e.button && isle.now() === 'tucked' && gripped()) show(); });
onFrame(layout);
new ResizeObserver(() => { const h = Math.min(H - (isle.air() ? 76 : 24), inner.offsetHeight); if (h !== tall) { tall = h; isle.setTall(h); wake(); } }).observe(inner, { box: 'border-box' });   // with its edges: room above the content counts too

const words = (title, text) => { const w = el('div', 'what'), b = el('b', '', title); b.dir = 'auto'; w.append(b); if (text) { const t = el('span', '', text); t.dir = 'auto'; w.append(t); } return w; };
const sym = (n) => isle.notice(n);
/** A short message grows out of the island, wherever it lives, then tucks itself away. */
function tell(text, ms = 3200, icon) { if (open) hide(); isle.peek([sym(icon ?? 'check'), words(text)], { ms: Math.min(ms, 6000), width: Math.min(500, Math.max(180, 96 + text.length * 7.2)), height: 60, urgent: true, click: () => show(false) }); }

// ---------- Opening and closing ----------
let closedAt = 0;
const TABS = [['home', 'Home', 'house'], ['ask', 'Ask', 'sparkles'], ['playing', 'Now Playing', 'play'], ['today', 'Today', 'calendar'], ['shelf', 'Shelf', 'tray'], ['send', 'Send', 'send'], ['clips', 'Copied', 'clipboard'], ['undo', 'Undo', 'undo'], ['claude', 'Claude', 'bot']];
/** Floating, only the four things used most have a place of their own. The fifth is the way to everything else, and shows which of those is open. */
const OWN = ['home', 'playing', 'ask', 'shelf'], REST = { more: ['More', 'grid'], today: ['Today', 'calendar'], send: ['Send', 'send'], clips: ['Copied', 'clipboard'], undo: ['Undo', 'undo'], claude: ['Claude', 'bot'], settings: ['Settings', 'settings'], note: ['Note', 'note'], mirror: ['Mirror', 'mirror'], mail: ['Email', 'envelope'] }, NAME = { playing: 'Music' };
/** How wide each screen wants to be. */
const WIDE = { home: 736, ask: 600, shelf: 600, more: 472, today: 640, send: 664, clips: 660, undo: 580, claude: 680, settings: 640, note: 540, mirror: 460, mail: 730 };
function widen() { const v = !isle.air() ? (isle.live.notch.h ? isle.NOTCH_W : top_() ? isle.OPEN_W : isle.SIDE_OPEN) : tab === 'playing' ? ($('pane').querySelector('.lyr') ? 720 : 470) : tab === 'ask' && has() ? 700 : WIDE[tab] ?? 640; if (v !== W) { W = v; document.documentElement.style.setProperty('--w', `${v}px`); } isle.setWide(v); }
/** The tabs live in the island itself, or under it when it floats. */
function seat() { const fly = isle.air(), to = fly ? $('dock') : inner.querySelector('header'); if ($('tabs').parentNode !== to) { to.prepend($('tabs')); delete $('tabs').dataset.has; } document.body.classList.toggle('air', fly); widen(); drawTabs(); }
new ResizeObserver(() => isle.dockSize($('dock').offsetWidth)).observe($('dock')); new MutationObserver(() => { if (tab === 'playing') widen(); }).observe($('pane'), { childList: true, subtree: true });
let kept1 = 0; const shelved = () => api.call('shelf').then((l) => { kept1 = l?.length ?? 0; const b = $('tabs').querySelector('[data-tab=shelf]'); if (b) b.dataset.n = kept1 || ''; }).catch(() => {});
function drawDock() {
  const n = $('tabs'), rest = OWN.includes(tab) ? 'more' : tab, want = `dock:${rest}`; if (n.dataset.has !== want) { const mk = (id, name, ic) => { const b = el('button', 'tab'); b.role = 'tab'; b.dataset.tab = id; b.dataset.tip = name; b.setAttribute('aria-label', name); b.append(isle.svg(ic), el('span', '', name)); b.onclick = () => { pin(); go2(id === tab && !OWN.includes(id) && id !== 'more' ? 'more' : id); }; return b; }; const last = mk(rest, ...(REST[rest] ?? REST.more)); if (n.children.length === 5 && n.dataset.has?.startsWith('dock')) n.lastChild.replaceWith(last); else { n.replaceChildren(...OWN.map((id) => { const t = TABS.find((x) => x[0] === id); return mk(id, NAME[id] ?? t[1], t[2]); }), last); n.children[3].dataset.n = kept1 || ''; } n.dataset.has = want; }
  for (const b of n.children) { const on = b.dataset.tab === tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; }
}
function drawTabs() {
  if (isle.air()) return drawDock();
  const n = $('tabs'), want = TABS.filter(([id]) => id !== 'claude' || linked).map((t) => t[0]).join(); if (n.dataset.has !== want) { n.dataset.has = want; n.replaceChildren(...TABS.filter(([id]) => want.split(',').includes(id)).map(([id, name, ic]) => { const b = el('button', 'tab'); b.role = 'tab'; b.dataset.tab = id; b.dataset.tip = name; b.setAttribute('aria-label', name); b.append(isle.svg(ic), el('span', '', name)); b.onclick = () => go2(id); return b; })); }
  for (const b of n.children) { const on = b.dataset.tab === tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; } $('gear').classList.toggle('lit', tab === 'settings'); $('note').classList.toggle('lit', tab === 'note');
}
const showField = () => { $('field').hidden = !usesList() || (tab === 'ask' && ['busy', 'done'].includes(screenState)); };
const usesList = () => tab === 'ask' || tab === 'clips';
/** Work in progress, a result or a conversation in Ask is kept while another tab is looked at, or while Mote is closed. */
let kept = null; const keeps = () => ['busy', 'done', 'chat'].includes(screenState);
/** Switches tab. */
function go2(id, arg) {
  if (tab === 'ask') kept = keeps() ? viewBox.firstElementChild : null;
  const from = TABS.findIndex((t) => t[0] === tab), to = TABS.findIndex((t) => t[0] === id), dir = id === tab ? 0 : Math.sign(to - from) || 1; if (tab !== id) { leave(); if (usesList() || id === 'clips') { q.value = ''; } }
  if (id !== 'ask') drill = null; tab = id; if (typing()) takeKeys(); inner.dataset.tab = id; drawTabs(); widen(); mood(); const a = id === 'ask'; showField(); held.hidden = !a || !has(); $('under').hidden = id !== 'clips'; viewBox.hidden = !usesList(); $('pane').hidden = usesList() || id === 'home'; $('home').hidden = id !== 'home'; paintHome(); hint(); if (id === 'home') { home1.fresh(); if (dir) anim($('home'), SOFT, 300); isle.beat(); } else if (usesList()) { if (id === 'ask' && keeps() && kept) { if (viewBox.firstElementChild !== kept) viewBox.replaceChildren(kept); if (dir) anim(kept, SOFT, 300); } else { list = null; go(dir); } if (!glance) q.focus({ preventScroll: true }); } else pane(arg, dir);
}
let paneSeq = 0;
const mine = { more: (p) => morePane(p), claude: (p) => claudePane(p), send: (p) => sendPane(p), mirror: (p) => home1.mirror(p, onLeave), mail: async (p) => { const off = await mailPane(p, { input, items, ui: { pin, run: (id, inp, opt) => quiet(id, inp, opt, () => {}), tab: (t, a) => go2(t, a), clear: () => { input = {}; items = []; hold(); go2('mail'); }, pick: async () => { const f = await api.call('pick'); if (f) { const was = tab; await give({ files: f }, { eat: false }); tab = was; go2('mail'); } }, failed: (t) => tell(`${t} Your words are kept in Email.`, 6000, 'x'), sent: (t, flew, gone) => { if (flew) isle.glow('#30d158'); if (gone && open) return; if (!gone) { reset(false); hide(); } tell(t, 3600, flew ? 'check' : 'envelope'); } } }); onLeave(off); } };
/** Everything that has no place of its own under the island. */
function morePane(p) {
  const g = el('div', 'apps all'), go = (id) => () => { pin(); go2(id); }, L = [['calendar', 'Today', go('today')], ['clipboard', 'Copied', go('clips')], ['send', 'Send', go('send')], ['undo', 'Undo', go('undo')], ['alarm', 'Timer', () => setTimer()], ['mirror', 'Mirror', go('mirror')], ['note', 'Note', go('note')], ['envelope', 'Email', go('mail')], ...(linked ? [['bot', 'Claude', go('claude')]] : [['crop', 'Screen', () => tool({ id: 'snip', title: 'Use part of the screen' })]]), ['settings', 'Settings', go('settings')]];
  for (const [ic, name, f] of L) { const b = el('button', 'app'), i = el('i'); b.dataset.go = name.toLowerCase(); i.append(isle.svg(ic)); b.append(i, el('span', '', name)); b.onclick = f; g.append(b); }
  const f = el('div', 'all-f'), w = $('when').cloneNode(true), b = $('bat').cloneNode(true); w.removeAttribute('id'); b.removeAttribute('id'); w.className = 'af-w'; b.classList.add('af-b'); f.append(w, b); const n = notHere(); if (n) f.append(n); p.append(g, f);
}
/** One press, and Mote stays away from the app that is in front. It says so first, and can be taken back before it goes. */
let goneT; function notHere() {
  const a = isle.live.front; if (!a) return null; const b = el('button', 'af-n'), away = () => (prefs.away ?? []).includes(a), name = a.length > 24 ? `${a.slice(0, 23)}…` : a, draw = (t) => { b.textContent = t; }; draw(away() ? `Show in ${name} again` : `Don’t show in ${name}`); b.title = 'All of them are in Settings, under Never over these apps';
  b.onclick = async () => { pin(); clearTimeout(goneT); const add = !away(), l = prefs.away ?? []; b.disabled = true; const s = await api.call('set', { k: 'away', v: add ? [...l, a] : l.filter((x) => x !== a) }); prefs = s; wear(s); b.disabled = false; b.classList.toggle('done', add); if (!add) return draw(`Shown in ${name}`); draw(`Hidden in ${name}. Undo`); goneT = setTimeout(() => { if (open && tab === 'more') hide(); }, 3500); }; return b;
}
// The other mouse button on the small island goes straight to that page.
panel.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!open && ['compact', 'lip', 'step'].includes(isle.now())) show(true, { on: 'more' }); });
const setTimer = () => { pin(); go2('ask'); choose({ id: 'timer', tool: true, title: 'Set a timer', ask: 'How long, like 10 min tea' }); };
async function sendPane(p) { if (has() && input.files) return p.append(await sendCard(input, items)); p.append(await sendCard(null)); }
async function pane(arg, dir = 0) {
  const my = ++paneSeq, t = tab, draft = el('div'), real = $('pane'); const make = mine[t] ?? PANES[t]; if (!make) return; leave();
  // What belongs to another tab goes at once. If this one needs a moment, the space stays calm and empty, never filled with the wrong thing.
  if (real.dataset.of !== t) { const h = Math.max(96, Math.min(240, real.offsetHeight || 0)); real.dataset.of = t; const w = el('div', 'soon'); w.style.height = `${h}px`; real.replaceChildren(w); }
  try { await make(draft, arg); } catch (e) { console.info('tab', t, e?.message); if (my === paneSeq && tab === t) { const b = el('div', 'blank'); b.append(el('b', '', 'This did not load'), btn('Try again', () => pane(arg))); draft.replaceChildren(b); } } await handsOff(); if (my !== paneSeq || tab !== t) return;   // another tab was chosen meanwhile
  const at = real.dataset.of === t ? real.querySelector('.sets')?.scrollTop : 0; real.dataset.of = t; real.replaceChildren(...draft.childNodes); const sets = real.querySelector('.sets');
  if (sets) { if (at && !arg) sets.scrollTop = at; if (arg === 'pair') sets.scrollTop = 1e4; if (['calendar', 'city', 'mail'].includes(arg)) { const l = sets.querySelector({ city: '.line.city', mail: '.mailset', calendar: '.calset' }[arg]); l?.scrollIntoView({ block: 'center' }); l?.focus(); l?.select?.(); } }
  if (t === 'note' && !glance) real.querySelector('textarea')?.focus(); if (dir) anim(real.firstElementChild, SOFT, 300); isle.beat();
}
const redraw = () => whenUp(() => { if (open && !usesList() && tab !== 'home' && tab !== 'mirror' && tab !== 'mail') pane(); });
$('gear').onclick = () => go2(tab === 'settings' ? 'home' : 'settings'); $('note').onclick = () => go2(tab === 'note' ? 'home' : 'note');
/** What to show first: whatever matters right now. */
const best = () => (asks.length || (['claude', 'limit'].includes(isle.acts()[0]?.id) && /claude/i.test(isle.live.front)) ? 'claude' : job || recording || (['busy', 'done', 'chat'].includes(screenState) && Date.now() - closedAt < 90000) || has() ? 'ask' : 'home');
function show(fresh = true, { on, focus = true, keys = false } = {}) {
  if (!practising && faint) { used = true; $('pane').replaceChildren(); unfake?.(); open = false; hush(false); }   // somebody really wants it: the practice ends here
  if (open) { if (on) go2(on); if (focus) pin(); return; } isle.live.aside = false; clearTimeout(asideT); asideT = null; if (isle.live.mac && !isle.live.song) api.call('song-now').then((r) => { const was = isle.live.refused; isle.live.refused = r?.refused ?? null; if (was !== isle.live.refused && tab === 'playing') redraw(); }); open = true; been = false; clearTimeout(leaveT); leaveT = null; if (!used) $('pane').replaceChildren(); if (!practising) { used = true; unfake?.(); } glance = !focus; if (!practising) hush(false); near = {};
  const keep = job || (['busy', 'done', 'chat'].includes(screenState) && Date.now() - closedAt < 90000);
  inner.inert = false; api.send('raise'); if (!keep && fresh) reset(false); isle.go('open');
  const next = on ?? best(); if (tab === 'ask') kept = keeps() ? viewBox.firstElementChild : null; tab = ''; go2(keep && !on ? 'ask' : next); if (keep && !on) $('view').hidden = false; if (focus) opened(keys); battery(); wall(); shelved();
}
/** A click means it should stay until the person clicks away. */
function pin() { if (!open || !glance) return; glance = false; opened(false); }
/** On a Mac a click takes the keyboard away from nobody. Mote only has it while there is something to type into, or when it was opened with the keys. */
const typed = 'textarea,[contenteditable],input:not([type=checkbox],[type=radio],[type=range],[type=button],[type=file],[type=color])', typing = () => usesList() || tab === 'note', takeKeys = () => { if (isle.live.mac && open && !glance) api.send('keys'); };
function opened(keys) { api.send('open', isle.live.mac && !keys ? 'quiet' : true); if (usesList()) q.focus({ preventScroll: true }); if (typing()) takeKeys(); }
addEventListener('pointerdown', (e) => { if (e.target.closest?.(typed)) { pin(); takeKeys(); } }, true); addEventListener('focusin', (e) => { if (e.target.matches?.(typed)) takeKeys(); });
panel.addEventListener('pointerdown', (e) => { if (isle.now() === 'peek') return; if (!open) { if (['compact', 'lip', 'step'].includes(isle.now()) && !e.target.closest('#step .round')) grab(e); return; } pin(); }, true);
/** A little after it closed, the pictures and pages it no longer shows are let go. */
let tidyT;
function hide() {
  if (!open) return; open = false; setTimeout(() => { if (!open) isle.catchUp(); }, 900); clearTimeout(tidyT); tidyT = setTimeout(() => { if (!open) api.tidy(); }, 20000); home1.rest(); const was = glance; glance = false; closedAt = Date.now(); leave(); inner.inert = true; isle.go('compact'); isle.rest(); if (!was) api.send('open', false); q.blur(); isle.refresh();
}
const battery = () => navigator.getBattery?.().then((b) => { const n = Math.round(b.level * 100), e = $('bat'); e.hidden = b.level === 1 && b.dischargingTime === Infinity && b.charging; e.className = b.charging ? 'full' : n <= 20 ? 'low' : ''; e.replaceChildren(document.createTextNode(`${n}%`), isle.svg(b.charging ? 'battery-charging' : n <= 20 ? 'battery-low' : 'battery')); }).catch(() => {});
function reset(draw = true) { input = {}; items = []; drill = null; q.value = ''; screenState = 'list'; hold(); if (draw) { if (tab !== 'ask') go2('ask'); else go(); } }

// ---------- What Mote is holding ----------
const has = () => !!(input.files?.length || input.text || input.url);
function thumbs(list) { const p = el('div', 'pics'); for (const i of list.slice(0, 3)) if (i.thumb) { const im = el('img', i.photo ? 'photo' : ''); im.src = i.thumb; im.alt = ''; p.append(im); } return p; }
function hold() {
  held.replaceChildren(); held.hidden = !has() || tab !== 'ask'; inner.classList.toggle('withheld', has());
  if (has()) {
    if (items.length) held.append(thumbs(items));
    const w = el('div', 'what'), n = items.length;
    w.append(el('b', '', n ? input.label ?? (n > 1 ? `${n} files` : items[0].name) : input.url ? input.url.replace(/^https?:\/\/(www\.)?/, '') : input.text.trim().slice(0, 140).replace(/\s+/g, ' ')));   // only what fits: a whole page on one line is slow to draw
   
    w.append(el('span', '', n ? (n > 1 ? items.slice(0, 3).map((i) => i.name).join(', ') : items[0].size) : input.url ? 'Web page' : ((n) => `${n} word${n === 1 ? '' : 's'}`)(input.text.trim().split(/\s+/).length))); w.firstChild.dir = 'auto';
    const x = el('button', 'drop'); x.setAttribute('aria-label', 'Let go of this'); x.append(X.cloneNode(true)); x.onclick = () => { if (job) stopNow?.(); reset(); q.focus(); }; held.append(w, x);
  }
  hint();
}
const hint = () => { if (tab === 'clips') { q.placeholder = 'Search what you copied'; $('back').hidden = true; return; } q.placeholder = screenState === 'chat' ? 'Ask anything else' : drill ? drill.ask ?? 'Choose one' : has() ? 'What should I do with it?' : 'Ask or type anything'; $('back').hidden = !drill && screenState === 'list'; };
async function give(next, { eat = true } = {}) {
  if (next.files) { items = await api.call('describe', next.files); if (!items.length) return tell('That could not be picked up.'); next.files = items.map((i) => i.path); } else items = [];
  input = next; drill = null; q.value = ''; screenState = 'list'; if (eat) if (!open) show(false, { on: 'ask' }); else { pin(); if (tab !== 'ask') go2('ask'); } hold(); await go(); q.focus();
}

// ---------- Views ----------
const anim = (e, from, ms = 340) => { if (!still.matches) e.animate([from, { opacity: 1, transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.22,1,.36,1)' }); };
function swap(node, dir = 0) { showField(); viewBox.replaceChildren(node); bar = null; if (dir) anim(node, SOFT); hint(); }

async function go(dir = 0) {
  if (drill?.card) drill = null;
  if (tab === 'clips') return clipList(dir);
  if (['busy', 'done', 'chat'].includes(screenState) && job) return; if (screenState === 'chat' && chat?.box.isConnected && !dir) return;
  const my = ++seq; screenState = 'list'; let r;
  if (drill) { const t = q.value.trim().toLowerCase(); r = { rows: (drill.options ?? []).map((o, i) => ({ id: `o${i}`, title: o, pick: i })).filter((o) => !t || o.title.toLowerCase().includes(t)) }; if (drill.ask && t) r.rows.unshift({ id: 'typed', title: q.value.trim(), typed: true, hint: 'Use this' }); }
  else r = await api.call('suggest', { input, q: q.value });
  await handsOff();
  if (my !== seq || screenState !== 'list') return;
  const box = el('div'), old = new Map([...viewBox.querySelectorAll('.row')].map((e) => [e.dataset.id, e.getBoundingClientRect().top]));
  rows = r.rows ?? [];
  if (r.instant) { const a = el('div', 'answer'), d = el('div'); d.append(el('b', '', r.instant.answer), el('span', '', r.instant.detail)); if (r.instant.color) { const s = el('div', 'swatch'); s.style.background = r.instant.color; a.append(s); } a.append(d, btn('Copy', () => copied(r.instant.copy), true)); box.append(a); }
  if (r.tools) {
    rows = nearRows(); if (rows.length) box.append(el('p', 'near', near.app ? `Open in ${near.app}` : 'In front of you'), makeList());
    const g = el('div', 'apps'); for (const t of r.tools.filter((t) => !['clip', 'note'].includes(t.id))) { const b = el('button', `app${t.on ? ' on' : ''}`), i = el('i'); b.dataset.k = t.id; i.append(svg(t.icon)); b.append(i, el('span', '', t.id === 'record' && t.on ? 'Stop' : t.short)); b.title = t.title; b.onclick = () => choose(t); g.append(b); } box.prepend(g);
  } else if (rows.length) box.append(makeList());
  else if (drill?.ask) { if (drill.id === 'timer') box.append(ruler((m) => { const a = drill; drill = null; tool({ ...a, opt: `${m} min` }); })); box.append(el('p', 'hint', drill.id === 'timer' ? 'Slide it, or type something like “10 min tea”.' : 'Type it above, then press Enter.')); } else if (!drill && !r.instant) box.append(el('p', 'hint', 'Nothing fits this yet.'));
  swap(box, dir); if (list) { index = 0; if (r.instant) { index = -1; sel.style.opacity = 0; } else aim(0, true); }
  if (!dir && old.size && !still.matches) for (const e of box.querySelectorAll('.row')) { const was = old.get(e.dataset.id), now = e.getBoundingClientRect().top; if (was == null) anim(e, { opacity: 0, transform: 'translateY(6px)' }, 200); else if (Math.abs(was - now) > 1) anim(e, { opacity: 1, transform: `translateY(${was - now}px)` }); }
}
/** Home. Typing there goes straight to Ask, so nobody has to find the box first. */
function paintHome() { if (tab === 'home') home1.draw($('home'), { song: isle.live.song, soon, timers, events: ahead }, { lit: () => { if (tab === 'home') mood(); }, go: (t, a) => { pin(); go2(t, a); }, timer: setTimer }); else home1.rest(); if (!open) home1.rest(); isle.beat(); }
/** The date and time, beside the battery. */
let wallT; function wall() { clearTimeout(wallT); if (!open) return; const d = new Date(), w = $('when'); w.replaceChildren(document.createTextNode(d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '')), el('b', '', d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))); wallT = setTimeout(wall, 60050 - (Date.now() % 60000)); }
const CLIP = { link: 'link', text: 'type', picture: 'image', files: 'file' };
async function clipList(dir = 0) {
  const my = ++seq, l = await api.call('clip-list', q.value); if (my !== seq || tab !== 'clips') return; const box = el('div'), s = await api.call('settings'); await handsOff(); if (my !== seq || tab !== 'clips') return;
  rows = l.map((c) => ({ id: c.id, clip: c, title: c.kind === 'files' ? c.name : c.kind === 'picture' ? `Picture, ${c.size}` : c.text, hint: c.gone ? 'Moved or deleted' : ago(c.at), gone: c.gone, icon: null, kind: c.kind, thumb: c.thumb, pin: c.pin }));
  if (rows.length) box.append(makeList());
  else { const b = el('div', 'blank'); b.append(el('b', '', !s.clips ? 'Not remembering copies' : q.value ? 'No match' : 'Nothing copied yet'), document.createTextNode(!s.clips ? 'You can turn this on in Settings.' : q.value ? 'Try fewer letters.' : 'Copy something and it waits for you here for a day.')); box.append(b); list = null; }
  swap(box, dir); if (list) { index = 0; aim(0, true); }
}
function nearRows() {
  const o = [], base = (p) => p.split(/[\\/]/).pop();
  if (near.selection) o.push({ id: 'n-sel', ic: 'text-select', title: `“${near.selection.trim().replace(/\s+/g, ' ').slice(0, 80)}”`, hint: 'Selected', near: { text: near.selection, fromSelection: true } });
  if (near.files?.length) o.push({ id: 'n-file', ic: 'file', title: near.files.length > 1 ? `${near.files.length} selected files` : base(near.files[0]), hint: 'Use', near: { files: near.files } });
  if (near.url) o.push({ id: 'n-url', ic: 'globe', title: near.url.replace(/^https?:\/\/(www\.)?/, ''), hint: 'This page', near: { url: near.url } });
  return o;
}
const clipBtn = (n, label, f, lit) => { const b = el('span', `round${lit ? ' lit' : ''}`); b.role = 'button'; b.title = label; b.setAttribute('aria-label', label); b.append(isle.svg(n)); b.onclick = (e) => { e.stopPropagation(); f(); }; return b; };
function makeList() {
  list = el('div', 'list'); list.role = 'listbox'; sel = el('div', 'sel'); list.append(sel);
  rows.forEach((r, i) => { const b = el('button', 'row'); b.role = 'option'; b.id = `r${i}`; b.tabIndex = -1; b.dataset.id = r.id; if (r.icon || r.ic) b.append(isle.disc(r.icon ?? r.ic)); if (r.clip) { if (r.thumb) { const im = el('img', 'th'); im.src = r.thumb; im.alt = ''; b.append(im); } else if (r.kind === 'colour') { const d = el('span', 'dab'); d.style.cssText = `background:${r.title};flex:none`; b.append(d); } else b.append(isle.tile(CLIP[r.kind])); } const t = el('span', '', r.title); t.dir = 'auto'; b.append(t); if (r.hint || r.on) b.append(el('small', '', r.hint)); if (r.clip) { b.append(clipBtn('wand-sparkles', 'Do something with it', async () => give(await api.call('clip-use', r.id))), clipBtn('pin', r.pin ? 'Unpin' : 'Keep it', async () => { await api.call('clip-pin', r.id); clipList(); }, r.pin), clipBtn('x', 'Forget it', async () => { await api.call('clip-forget', r.id); clipList(); })); } b.onpointermove = () => { if (index !== i) aim(i); }; b.onclick = () => choose(r); list.append(b); });
  const l = list, fade = () => l.classList.toggle('more', l.scrollTop + l.clientHeight < l.scrollHeight - 4); l.onscroll = fade; requestAnimationFrame(fade);
  return list;
}
function aim(i, jump) {
  if (!rows.length || !list) return; index = (i + rows.length) % rows.length; const e = list.querySelector(`#r${index}`); if (!e) return;
  list.querySelector('.row.on')?.classList.remove('on'); e.classList.add('on'); if (sel.style.opacity === '0') { sel.style.opacity = 1; jump = true; } q.setAttribute('aria-activedescendant', e.id); if (!jump) e.scrollIntoView({ block: 'nearest' });
  jump ? selY.set(e.offsetTop) : selY.go(e.offsetTop);
}

// ---------- Doing ----------
async function choose(r, key) {
  if (!r) return; pin();
  if (r.clip) { if (r.gone) return tell('That file was moved or deleted.', 2600); if (key) { hide(); if (!(await api.call('clip-paste', r.id))) tell('Copied. Paste it where you need it.'); } else { await api.call('clip-copy', r.id); hide(); tell('Copied', 1500); } return; }
  if (r.near) return give({ ...r.near });
  if (drill) { const a = drill, opt = r.typed ? r.title : r.pick; if (a.tool) { drill = null; return tool({ ...a, opt }); } return start(a, opt); }
  if (r.need) { const f = await api.call('pick'); if (!f) return; await give({ files: f }); const s = await api.call('suggest', { input, q: '' }), a = s.rows.find((x) => x.id === r.id); return a ? choose(a) : tell('That does not work with this kind of file.'); }
  if (r.card) return card(r.id);
  if ((r.options || r.ask) && r.opt == null) { drill = r; q.value = ''; q.focus(); if (r.ai) api.call('warm', (input.text ?? '').length + 900 + (input.files ? 6000 : 0)); return go(1); }
  return r.tool ? tool(r) : start(r, r.free ? r.typed ?? r.title : undefined);
}
/** Send and Print show a card of their own instead of a list. */
async function card(id) { if (id === 'send' || id === 'mail') { drill = null; return go2(id); } const my = ++seq; drill = { id, title: id, card: true }; const c = await (id === 'send' ? sendCard : printCard)(input); if (my !== seq && !drill?.card) return; list = null; rows = []; swap(c, 1); $('field').hidden = true; $('back').hidden = false; }
const hooks = new Map();
async function quiet(id, inp, opt, onP) { const my = (job = Date.now() + Math.random()); hooks.set(my, onP); isle.live.job = { p: 0.05 }; try { return await api.call('run', { job: my, id, input: inp, opt }); } finally { hooks.delete(my); if (job === my) { job = null; isle.live.job = null; isle.refresh(); } } }
async function tool(r) {
  if (r.id === 'mail') { drill = null; return go2('mail'); }
  if (['snip', 'colour'].includes(r.id)) { if (open) hide(); }
  const x = await api.call('tool', { id: r.id, opt: r.opt }); deliver(x, r.title);
}
function deliver(x, title) {
  if (!x || x.nothing) return; if (x.close) return hide(); if (x.input) return give(x.input);
  if (x.brief) { hide(); reset(); return tell(x.note); }
  if (!open) show(false, { on: 'ask' }); else if (tab !== 'ask') go2('ask'); finish(x, title);
}
const btn = (t, f, main) => { const b = el('button', `btn${main ? ' main' : ''}`, t); b.onclick = f; return b; };
const copied = (t) => { api.send('copy', t); hide(); tell('Copied.', 1600); };

/** What is shown while something runs. Stop stays in one place at the top, whatever is written below it, and it answers the moment it is touched. */
let stopNow = null;
function working(title, note, stop) { stopNow = stop; const { b, i, nt } = working0(title, note, stop); list = null; swap(b, 1); bar = i; barX.set(0); barX.go(0.06); return { b, nt }; }
function working0(title, note, stop = () => {}) {
  const b = el('div', 'busy'), top = el('div', 'top'), w = el('div', 'txt'), nt = el('small', '', note), track = el('div', 'bar'), i = el('i'), x = btn('Stop', () => {}); let done = false; const end = (e) => { if (e.button || done) return; done = true; x.disabled = true; stop(); };
  x.classList.add('halt'); x.prepend(isle.svg('stop')); x.onpointerdown = end; x.onclick = end; nt.setAttribute('role', 'status'); track.append(i); w.append(el('p', '', title), nt); top.append(w, x); b.append(top, track); return { b, i, nt };
}
let chat = null;   // the conversation that is going on: what was said, and where it is shown
const BRAIN = { pc: 'This computer', claude: 'Claude', chatgpt: 'ChatGPT' }; let brains = [];
api.call('brains').then((l) => { brains = l ?? []; }).catch(() => {});
/** Asks, and shows the answer as it is written. The box stays, so the next question is just typed. */
async function talk(text) {
  text = text.trim(); if (!text || job) return; q.value = ''; clearTimeout(typeT); seq++; drill = null; list = null; rows = []; const first = !chat || screenState !== 'chat' || !chat.box.isConnected;
  if (first) { const box = el('div', 'chat'), foot = el('div', 'c-f'), who = el('button', 'btn soft from'), fresh = btn('New chat', () => { chat = null; screenState = 'list'; q.value = ''; go(-1); q.focus(); }, false); fresh.classList.add('soft'); chat = { past: chat?.past ?? [], box, log: el('div', 'c-l'), who }; for (const m of chat.past) bubble(m.role, m.content); chat.log.onscroll = () => chat?.log.classList.toggle('over', chat.log.scrollTop > 4); const name = () => who.replaceChildren(document.createTextNode(BRAIN[prefs.brain] ?? BRAIN.pc), ...(brains.length ? [isle.svg('chevron-down')] : [])); name(); who.dataset.tip = brains.length ? 'Who answers' : 'Private, nothing leaves it'; who.onclick = async () => { const l = ['pc', ...brains]; prefs = { ...prefs, brain: l[(l.indexOf(prefs.brain) + 1) % l.length] }; name(); await api.call('set', { k: 'brain', v: prefs.brain }); }; foot.append(who, el('span', 'grow'), fresh); box.append(chat.log, foot); }
  screenState = 'chat'; if (first) { showField(); viewBox.replaceChildren(chat.box); anim(chat.box, { opacity: 0, transform: 'translateY(6px)' }, 260); } hint(); bubble('user', text); const t = bubble('assistant', ''), my = (job = Date.now() + Math.random()), C = chat; think(t); isle.live.job = { p: 0.05 };
  const L = lastBusy = { my, nt: el('small'), b: C.box, t, sc: C.log, want: '', chat: true }; stopNow = () => { if (job !== my) return; api.send('stop', my); end(L.want ? {} : { stopped: true }); }; field('stop'); q.focus();
  const end = (r) => { if (job !== my) return; job = null; isle.live.job = null; isle.refresh(); field(''); if (r.setup === 'ai') { lastBusy = null; chat = C.past.length ? C : null; return needAi(() => talk(text)); } speakUp(t); if (r.error || r.stopped) { t.classList.add('off'); L.want = ''; lastBusy = null; t.textContent = r.error ?? 'Stopped.'; C.log.scrollTop = 1e6; return; } if (r.text) L.want = r.text; if (!L.on) { L.on = true; flow(L); } L.done = true; C.past.push({ role: 'user', content: text }, { role: 'assistant', content: L.want }); C.past = C.past.slice(-20); const cp = clipBtn('copy', 'Copy', () => { api.send('copy', L.want); cp.replaceChildren(isle.svg('check')); setTimeout(() => cp.replaceChildren(isle.svg('copy')), 1200); }); t.parentNode.append(cp); if (!open) tell('Your answer is here', 5000, 'sparkles'); };
  end(await api.call('run', { job: my, id: 'answer', input: {}, opt: { q: text, past: C.past, who: brains.includes(prefs.brain) ? prefs.brain : 'pc' } }));
}
/** Thinking: three dots that rise one after another, the way a friend types. If it takes long because the helper was asleep, it says so. */
function think(t) { const d = el('span', 'dots'); d.setAttribute('aria-label', 'Thinking'); d.append(el('i'), el('i'), el('i')); const s = el('small', '', ''); t.classList.add('wait'); t.append(d, s); t.t = setTimeout(() => { if (t.classList.contains('wait')) { s.textContent = 'Waking up'; anim(s, { opacity: 0, transform: 'translateX(-4px)' }, 300); } }, 2200); chat.log.scrollTop = 1e6; }
/** The dots leave and the words take their place in the same bubble, without a jump. */
function speakUp(t) { if (!t.classList.contains('wait')) return; clearTimeout(t.t); t.classList.remove('wait'); t.querySelector('.dots')?.remove(); t.querySelector('small')?.remove(); if (!still.matches) t.animate([{ transform: 'scale(.97)', opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' }); }
function bubble(role, text) { const r = el('div', `say ${role === 'user' ? 'me' : 'it'}`), b = el('p'); b.dir = 'auto'; b.append(document.createTextNode(text)); r.append(b); chat.log.append(r); chat.log.scrollTop = 1e6; if (text || role === 'assistant') if (!still.matches && open) b.animate([{ transform: 'translateY(8px) scale(.94)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: 'cubic-bezier(.22,1.2,.36,1)' }); return b; }
/** While it is answering, the box shows a Stop. */
function field(mode) { let s = $('field').querySelector('.halt'); if (mode === 'stop') { if (!s) { s = btn('', () => {}); s.classList.add('halt', 'small'); s.append(isle.svg('stop'), document.createTextNode('Stop')); s.onpointerdown = (e) => { if (!e.button) { e.preventDefault(); stopNow?.(); } }; s.onclick = () => stopNow?.(); $('field').append(s); } } else s?.remove(); }
async function start(a, opt) {
  if (a.id === 'answer') return talk(opt); if (/^ask-/.test(a.id) && !has() && brains.includes(a.id.slice(4))) { prefs = { ...prefs, brain: a.id.slice(4) }; api.call('set', { k: 'brain', v: prefs.brain }); return talk(opt); }
  const my = (job = Date.now() + Math.random()), title = a.free ? 'On it' : a.title; seq++; drill = null; screenState = 'busy'; q.value = '';
  const { b, nt } = working(title, a.ai || a.free ? 'Reading it, on this computer' : '', () => { if (job !== my) return; api.send('stop', my); job = null; isle.live.job = null; isle.refresh(); screenState = 'list'; go(-1); }); lastBusy = { my, nt, b }; isle.live.job = { p: 0.05 };
  const r = await api.call('run', { job: my, id: a.id, input, opt }); if (job !== my) return; job = null; isle.live.job = null; isle.refresh();
  if (r.stopped) { screenState = 'list'; if (!open) tell('Stopped', 1600, 'x'); return go(-1); }
  if (r.setup === 'ai') return needAi(() => start(a, opt));
  if (r.setup === 'pair') { screenState = 'list'; if (!open) show(false); return go2('settings', 'pair'); }
  if (r.choose) { drill = r.choose; return go(1); }
  if (r.card) { screenState = 'list'; return card(r.card); }
  barX.go(1); if (!open && !r.brief) { tell(r.error ? 'That did not work. Click to see why.' : `${title}: done`, 6000, r.error ? 'x' : 'check'); }
  if (r.speak) return speak(r.speak);
  if (r.brief) { hide(); reset(); return tell(r.note); }
  finish(r, title);
}
/** The AI is not here yet. One press fetches it, and then what was asked goes on by itself. */
async function needAi(again) { const i = await api.call('brain'); list = null; rows = []; seq++; screenState = 'done'; if (!open) tell('This needs the AI. Click to get it.', 6000, 'sparkles'); if (tab !== 'ask') go2('ask'); swap(brainCard(i, again), 1); }
onReady((c) => { const same = c && (c.isConnected || kept === c); if (same && !job) { if (tab !== 'ask') { kept = null; if (open) go2('ask'); } screenState = 'list'; c.again(); } else if (!open) tell('The AI is ready. Ask away.', 5000, 'sparkles'); });
/** Reads aloud, and can be stopped at any time. Mote may be closed meanwhile: opening it again shows Stop. */
function speak(t) {
  const my = (job = Date.now() + Math.random()), end = () => { if (job !== my) return; job = null; isle.live.job = null; isle.refresh(); screenState = 'list'; go(-1); }; screenState = 'busy'; isle.live.job = { p: 0.02 }; working('Reading aloud', 'You can close Mote and keep listening', () => { speechSynthesis.cancel(); end(); }); lastBusy = null; speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(t), ar = /[\u0600-\u06FF]/.test(t); const v = speechSynthesis.getVoices().find((x) => x.lang.startsWith(ar ? 'ar' : 'en')); if (v) u.voice = v; u.onend = u.onerror = end; u.onboundary = (e) => { if (job !== my) return; const p = e.charIndex / t.length; barX.go(p); isle.live.job.p = p; isle.tick(); }; isle.refresh(); speechSynthesis.speak(u);
}

function finish(r, title) {
  const flowed = !!lastBusy?.t?.isConnected; lastBusy = null;
  if (tab !== 'ask') go2('ask'); screenState = 'done'; seq++; list = null; rows = [];
  const b = el('div', r.error ? 'bad' : ''), h = el('div', 'head'), acts = el('div', 'acts'); h.setAttribute('role', 'status');
  h.append((r.error ? X : CHECK).cloneNode(true), el('span', '', r.error ? 'Could not do that' : r.color ? 'Picked and copied' : r.text && !r.items ? r.did ?? title ?? 'Done' : 'Done')); b.append(h);
  if (r.error) { b.append(el('div', 'text', r.error)); acts.append(btn('Try something else', () => go(-1), true)); }
  if (r.color) { const a = el('div', 'answer'), s = el('div', 'swatch'), d = el('div'); s.style.background = r.color; d.append(el('b', '', r.color)); a.append(s, d); b.append(a); }
  if (r.items) {
    for (const f of r.items) { const c = el('button', 'file'), w = el('div', 'what'); w.append(el('b', '', f.name), el('span', '', f.was ? `${f.size}, was ${f.was}` : f.size)); c.append(thumbs([f]), w); c.draggable = true; c.title = 'Click to open, or drag it anywhere'; c.onclick = () => api.send('open-file', f.path); c.ondragstart = (e) => { e.preventDefault(); dragOut([f.path]); }; b.append(c); }
    if (r.count > r.items.length) b.append(el('p', 'hint', `And ${r.count - r.items.length} more in the same folder.`));
    acts.append(btn('Show in folder', () => { api.send('reveal', r.items[0].path); hide(); }, true), btn('Copy', async () => { hide(); if (await api.call('copy-files', r.files)) { tell(r.files.length > 1 ? 'Files copied. Paste them anywhere.' : 'Copied. Paste it anywhere.', 2200); } else tell('That could not be copied.'); }), btn('Keep going', () => give({ files: r.files })));
    if (r.undo) acts.append(btn('Undo', async () => { await api.call('undo'); reset(); hide(); tell('Put back the way it was.'); }));
    acts.append(btn('Keep on shelf', async () => { await api.call('shelf-add', r.files); hide(); tell('On your shelf', 1600, 'inbox'); }));
  }
  if (r.qr) { h.remove(); b.className = 'qrs'; const c = el('div', 'qr'); c.append(svg(r.qr)); b.append(c); if (r.link) b.append(el('p', 'addr', r.link)); acts.append(btn('Copy the link', () => { api.send('copy', r.link); }), btn('Done', () => { api.call('stop-sharing'); reset(); }, true)); }
  if (r.text) { const t = el('div', 'text', r.text); t.dir = 'auto'; t.tabIndex = 0; b.append(t); if (r.canPaste) acts.append(btn('Put it back', async () => { hide(); if (!(await api.call('paste-back', r.text))) tell('Copied. Paste it where you need it.'); }, true)); acts.append(btn('Copy', () => copied(r.text), !r.canPaste)); if (!r.secret) acts.append(btn('Keep going', () => give({ text: r.text }))); }
  if (r.note && !r.error) b.append(el('p', 'hint', r.note));
  if (!acts.children.length) acts.append(btn('Do something else', () => reset(), true)); b.append(acts); swap(b, flowed ? 0 : 1);
}

// ---------- Typing and keys ----------
let typeT, woke = 0; q.oninput = () => { if (tab === 'ask' && !has() && q.value && (prefs.brain ?? 'pc') === 'pc' && /\S\s+\S/.test(q.value) && Date.now() - woke > 24e4) { woke = Date.now(); api.call('warm', 0); } if (screenState === 'chat') return; clearTimeout(typeT); typeT = setTimeout(() => go(), drill ? 0 : 35); };
function back() { if (tab === 'mail') return go2(has() ? 'ask' : 'home'); if (tab === 'mirror' || tab === 'settings' || tab === 'note') return go2('home'); if (tab !== 'ask') return tab === 'clips' && q.value ? (q.value = '', go()) : hide(); if (screenState === 'chat') { if (job) { stopNow?.(); return; } if (q.value) { q.value = ''; return; } screenState = 'list'; return go(-1); } if (job) return hide(); if (drill || screenState !== 'list') { drill = null; q.value = ''; return go(-1); } if (q.value) { q.value = ''; return go(); } if (has()) return reset(); hide(); }
$('back').onclick = () => { back(); q.focus(); };
addEventListener('keydown', async (e) => {
  if (!open) return;
  if (e.key === 'Escape') { e.preventDefault(); back(); }
  else if (tab === 'home' && !e.isComposing && ((e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v'))) { glance = false; go2('ask'); }
  else if (e.key === 'Tab' && e.ctrlKey) { e.preventDefault(); const l = [...$('tabs').children].map((b) => b.dataset.tab), i = l.indexOf(tab); go2(l[(i + (e.shiftKey ? l.length - 1 : 1)) % l.length]); }
  else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && document.activeElement?.classList.contains('tab')) { const b = [...$('tabs').children], i = b.indexOf(document.activeElement), n = b[(i + (e.key === 'ArrowRight' ? 1 : b.length - 1)) % b.length]; go2(n.dataset.tab); n.focus(); }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (list) { e.preventDefault(); aim(index + (e.key === 'ArrowDown' ? 1 : -1)); } }
  else if (e.key === 'Enter' && document.activeElement === q) { e.preventDefault(); clearTimeout(typeT); if (tab === 'ask' && screenState === 'chat') return talk(q.value); if (screenState !== 'list') return; await go(); const c = viewBox.querySelector('.answer .btn'); c && index < 0 ? c.click() : rows.length && (q.value || drill || has() || near) ? choose(rows[index], true) : 0; }
  else if (e.key === 'Backspace' && document.activeElement === q && !q.value && (drill || has())) { e.preventDefault(); back(); }
});
addEventListener('paste', (e) => { if (e.target !== q || tab !== 'ask') return; const f = [...e.clipboardData.files], t = e.clipboardData.getData('text'); if (f.length || t.includes('\n') || t.length > 140 || /^https?:\/\/\S+$/.test(t.trim())) { e.preventDefault(); tool({ id: 'clip', title: 'Copied' }); } });

// ---------- Feeding ----------
let feedT, staleT, zone = null, own = false;
const zones = [...$('zones').children], ZN = ['use', 'send', 'keep'];
const aimZone = (x, y) => { const b = isle.box(); zone = x == null ? null : ZN[Math.max(0, Math.min(2, Math.floor((top_() ? (x - b.x) / b.w : (y - b.y) / b.h) * 3)))]; zones.forEach((z) => z.classList.toggle('over', z.dataset.z === zone)); };
const feed = (on) => {
  clearTimeout(feedT); if (on) { dragAt = Date.now(); clearTimeout(staleT); staleT = setTimeout(() => { holding = false; feed(false); }, 20000); } else clearTimeout(staleT);   // nobody holds a file still for that long, so its end was missed
  if (on === feeding) return; feeding = on; if (!on) aimZone(null);
  if (open) return; if (on) { api.send('raise'); isle.go('zones'); } else { isle.go('compact'); isle.rest(); }
};
addEventListener('dragenter', (e) => { e.preventDefault(); if (!own) feed(true); });
addEventListener('dragover', (e) => { e.preventDefault(); if (own) return; e.dataTransfer.dropEffect = 'copy'; feed(true); if (!open) aimZone(e.clientX, e.clientY); clearTimeout(feedT); feedT = setTimeout(() => feed(holding), 300); });
// 1: something is being carried up the screen, so show where to bring it. 2: it is close, so open the three places to drop it. 0: let go.
let calling = false;
api.on('dragging', (on) => { on = +on; holding = on === 2; if (own || !top_() || (on && quietNow() && !isle.live.mac)) return; if (on === 2) { if (calling) { calling = false; isle.endPeek(); } feed(true); } else if (on === 1) { if (!open && !feeding && !job) { calling = true; isle.peek([sym('inbox'), words('Drop it up here')], { ms: 20000, width: 214, height: 52, urgent: true }); } } else { if (calling) { calling = false; isle.endPeek(); isle.refresh(); } feedT = setTimeout(() => feed(false), 250); } });
addEventListener('drop', async (e) => {
  e.preventDefault(); const z = open && tab === 'shelf' ? 'keep' : zone, d = e.dataTransfer, files = [...d.files].map((f) => api.pathOf(f)).filter(Boolean), url = d.getData('text/uri-list').split('\n').find((l) => /^https?:/.test(l))?.trim(), text = d.getData('text/plain').trim(); holding = false; clearTimeout(feedT); feeding = false; aimZone(null); const calm = () => { if (!open) { isle.go('compact'); isle.rest(); } };
  if (z === 'keep' && files.length) { const l = await api.call('shelf-add', files); if (open) return redraw(); isle.go('compact'); const n = l.find((x) => x.path === files[0]); return isle.peek([...(n?.thumb ? [Object.assign(el('img', 'pic'), { src: n.thumb, alt: '' })] : [sym('inbox')]), words(files.length > 1 ? `${files.length} files on your shelf` : `${n?.name ?? 'File'} is on your shelf`, 'Open the island to pick it up')], { ms: 2600, urgent: true, click: () => show(true, { on: 'shelf' }) }); }
  if (job) { calm(); if (open && lastBusy) lastBusy.nt.textContent = 'Still on this one. Drop that again in a moment.'; else tell('Still working on the last one', 3000, 'timer'); return; }
  if (files.length) { await give({ files }); if (z === 'send') card('send'); } else if (url) give({ url }); else if (text) give(/^https?:\/\/\S+$/.test(text) ? { url: text } : { text }); else calm();
});
async function dragOut(files) { own = true; try { await api.call('drag', files); } finally { setTimeout(() => { own = false; }, 400); } }

// ---------- Holding the island ----------
/** Press to open. On the side, hold and move it to put it somewhere else along the edge, or on the other side. */
function grab(e) {
  if (e.button) return; const from = { x: e.screenX, y: e.screenY, f: isle.live.y }; let moved = false; panel.setPointerCapture(e.pointerId);
  const move = (m) => { if (top_()) return; if (!moved && Math.hypot(m.screenX - from.x, m.screenY - from.y) < 7) return; moved = true; clearTimeout(dwellT); spent = true; isle.live.y = Math.min(1, Math.max(0, from.f + (m.screenY - from.y) / H)); isle.go('compact'); };
  const up = async () => { panel.removeEventListener('pointermove', move); panel.removeEventListener('pointerup', up); panel.removeEventListener('pointercancel', up); if (moved) { await api.call('move-end', isle.live.y); isle.refresh(); } else if (recording) tool({ id: 'record' }); else show(); };
  panel.addEventListener('pointermove', move); panel.addEventListener('pointerup', up); panel.addEventListener('pointercancel', up);
}

// ---------- News from the app ----------
let lastPlace = '', used = false;
let live = false;   // nothing is drawn before the icons and settings have arrived
const place = (p) => {
  const same = JSON.stringify([p.home, p.side, p.height, p.bar, p.screen, prefs.look]); if (same === lastPlace && (p.home === 'top' || p.y === isle.live.y)) return; lastPlace = same;   // games and the taskbar announce screen changes that change nothing here
  if (open) hide(); home = p.home; H = p.height; const L = isle.live; L.at = home === 'top' ? 'top' : p.side; L.H = H; if (p.y != null) L.y = p.y; L.bar = p.bar ?? 0; if (p.screen) L.screen = p.screen; L.size = prefs.size ?? 'fit'; isle.refit(); W = 0; document.body.className = `${top_() ? 'top' : `side ${p.side}`}${prefs.look === 'glass' ? ' glass' : ''}`; lastHits = ''; seat();
  isle.jump(); isle.go('compact'); isle.rest(); drawTabs(); isle.refresh();
};
api.on('place', (p) => { if (live) place(p); });
// Resting the pointer at the very top opens the island. Passing by, or clicking a tab there, does not.
let dwellT, dwellAt = null, dwellOn = false, spent = false, leaveT, stepT = null, unstepT = null;
/** The first step, before anything opens: the song and a pause button. Pressing it does not open the rest. */
function stepIn() {
  const s = isle.live.song; if (!s) return; const a = el('div', 'st-a'), b = el('div', 'st-b'), t = el('b', 'cut', s.title), y = el('span', 'cut', s.artist || s.app || ''), w = isle.wave(5), p = el('button', 'round'); w.style.setProperty('--tint', s.tint); t.dir = y.dir = 'auto'; p.setAttribute('aria-label', s.playing ? 'Pause' : 'Play'); p.append(isle.svg(s.playing ? 'pause' : 'play')); p.onclick = (e) => { e.stopPropagation(); clearTimeout(dwellT); dwellAt = null; press('toggle'); };
  a.append(isle.cover(s) ? Object.assign(el('img'), { src: isle.cover(s), alt: '' }) : isle.svg('music'), w); b.append(t, y, p); isle.step(a, b);
}
function steps(p, over, mode) {
  const on = over && ['compact', 'step'].includes(mode) && !shut() && !isle.live.held; isle.swell(on && mode === 'compact');
  if (on && mode === 'compact' && prefs.hover !== false && isle.acts()[0]?.id === 'song') stepT ??= setTimeout(() => { stepT = null; if (!open && !feeding && isle.now() === 'compact') stepIn(); }, 130); else if (!on) { clearTimeout(stepT); stepT = null; }
  if (mode === 'step') { if (over) { clearTimeout(unstepT); unstepT = null; } else unstepT ??= setTimeout(() => { unstepT = null; if (isle.now() === 'step') isle.rest(); }, 260); }
}
/** Somebody is in the middle of something: typing, reading a result, choosing. Then it waits, also when the pointer is elsewhere. */
let been = false, keyAt = 0; addEventListener('keydown', () => { keyAt = Date.now(); }, true);
const occupied = () => (down && Date.now() - downAt < 1500) || Date.now() - keyAt < 4000 || (q.value.trim() && usesList()) || !!drill || (tab === 'ask' && ['busy', 'done', 'chat'].includes(screenState)) || tab === 'mirror' || tab === 'mail' || (['settings', 'note'].includes(tab) && Date.now() - keyAt < 15000) || !!document.activeElement?.closest?.('#pane input, #pane textarea');
const inside = (p, m = 0) => [isle.box(), isle.dock()].some((b) => b && p.x > b.x - m && p.x < b.x + b.w + m && p.y > b.y - m && p.y < b.y + b.h + m);
const mid = () => { const b = isle.box(); return b.y + b.h / 2; }, edge = (p) => (top_() ? p.y <= (gripped() ? 8 : 1) && Math.abs(p.x - isle.TOP_W / 2) < (isle.live.mac ? Math.max(95, isle.live.notch.w / 2 + 10) : 250) : (isle.live.at === 'right' ? p.x >= isle.SIDE_W - 2 : p.x <= 1) && Math.abs(p.y - mid()) < 60);
/** The menu bar of a Mac belongs to its menus. When the pointer goes there, beside the island, the island steps aside until it leaves again. */
let asideT = null; function stepAside(p) {
  const go = isle.live.mac && top_() && !open && !feeding && isle.now() !== 'peek' && p.y >= 0 && p.y < (isle.live.bar || 24) && !(isle.now() !== 'tucked' && inside(p, 4)); if (go === !!isle.live.aside) { clearTimeout(asideT); asideT = null; return; }
  if (!asideT) asideT = setTimeout(() => { asideT = null; isle.live.aside = go; if (!open) isle.refresh(); }, go ? 130 : 350);
}
function hover(p) {
  stepAside(p);
  const mode = isle.now(), over = mode !== 'tucked' && inside(p), at = edge(p); isle.setOver(over);
  if (!open && (top_() ? p.y < 300 && Math.abs(p.x - isle.TOP_W / 2) < 520 : Math.abs(p.y - mid()) < 220)) isle.expect();
  if (!top_()) { const n = (isle.live.at === 'right' ? isle.SIDE_W - p.x : p.x) < 110 && Math.abs(p.y - mid()) < 130; if (n !== isle.live.near) { isle.live.near = n; if (!open) isle.refresh(); } }
  if (open) {
    clearTimeout(dwellT); if (inside(p, 18)) { been = true; clearTimeout(leaveT); leaveT = null; return; } if (feeding || own || leaveT || (!glance && (!been || prefs.leave === false))) return;
    const go = () => { leaveT = null; if (!open || feeding || own) return; if (glance ? job : occupied()) { if (!glance) leaveT = setTimeout(go, 900); return; } hide(); }; leaveT = setTimeout(go, glance ? 340 : 1100); return;
  }
  if (isle.air()) steps(p, over, mode); if (over && document.elementFromPoint(p.x, p.y)?.closest?.('#step .round')) { clearTimeout(dwellT); dwellAt = null; return; }
  const can = prefs.hover !== false && !shut() && !isle.live.held && !feeding && (over ? mode !== 'peek' : at); if (!over && !at) spent = false;
  if (!can || spent) { clearTimeout(dwellT); dwellAt = null; return; }
  // No hand is ever quite still, so small movements along the edge still count as resting.
  // On the small island itself any movement counts as staying.
  if (dwellAt && ((over && dwellOn) || Math.hypot(p.x - dwellAt.x, p.y - dwellAt.y) < (at ? 40 : 7))) return; dwellAt = p; dwellOn = over; clearTimeout(dwellT); dwellT = setTimeout(() => { dwellAt = null; if (!open && !feeding && !spent && !shut() && !isle.live.held) show(true, { focus: false }); }, !top_() ? 320 : isle.air() && over ? (isle.acts()[0]?.id === 'song' ? 750 : 420) : isle.live.mac ? (at ? 380 : 240) : isle.live.cover || isle.unwanted() ? (isle.live.grip ? 110 : 300) : 170);
}
api.on('press', () => { if (!open && isle.live.cover && !gripped()) { spent = true; clearTimeout(dwellT); dwellAt = null; } });
api.on('pointer', hover);
api.on('context', (c) => whenUp(() => { near = c; if (open && tab === 'ask' && screenState === 'list' && !has() && !q.value && !drill) go(); }));
api.on('blur', () => { if (own || (feeding && Date.now() - dragAt < 1500)) return; if (feeding) { holding = false; feed(false); } hide(); });
api.on('toggle', (on) => { const t = typeof on === 'string' ? on : null; open && !glance && (!t || t === tab) ? hide() : show(true, { on: t ?? best(), keys: true }); if (open && isle.live.mac) api.send('keys'); });
api.on('deliver', (r) => deliver(r));
api.on('progress', (m) => { const f = hooks.get(m.job); if (f) { if (m.p != null) { f(m.p); if (isle.live.job) { isle.live.job.p = m.p; isle.tick(); } } return; } if (lastBusy?.my !== m.job) return; if (m.p != null) { barX.go(Math.max(barX.to, m.p)); if (isle.live.job) { isle.live.job.p = m.p; isle.tick(); } } if (m.note) lastBusy.nt.textContent = m.note; });
api.on('partial', (m) => { if (lastBusy?.my !== m.job) return; lastBusy.want = m.text; if (lastBusy.chat) { speakUp(lastBusy.t); if (!lastBusy.on) { lastBusy.on = true; flow(lastBusy); } return; } if (!lastBusy.t) { const t = lastBusy.t = page(input.text?.length); lastBusy.b.querySelector('.bar').replaceWith(t); lastBusy.nt.textContent = 'Writing'; flow(lastBusy); } });
/** The page that is being written. It gets its full height at once, so the island grows a single time and not with every line. */
function page(n = 400) { const t = el('div', 'text'); t.dir = 'auto'; t.style.height = `${23 + 19.5 * Math.min(7, Math.max(2, Math.ceil(n / 88) + 1))}px`; t.append(''); return t; }
/** Words arrive in bursts. They are let out evenly, a little every frame, and the page glides along instead of jumping a line. */
function flow(L) {
  let n = 0, was = ''; const t = L.t, sc = L.sc ?? t, node = t.firstChild, step = () => {
    if ((lastBusy !== L && !L.done) || !t.isConnected) return; if (!L.want.startsWith(was)) n = 0; const left = L.want.length - n;
    if (left > 0) { n += still.matches ? left : Math.max(1, Math.ceil(left * 0.09)); if (/[\uD800-\uDBFF]/.test(L.want[n - 1])) n++; was = L.want.slice(0, n); node.data = was; }
    const end = sc.scrollHeight - sc.clientHeight, d = end - sc.scrollTop; if (d > 0.5) sc.scrollTop = still.matches ? end : sc.scrollTop + Math.max(1, d * 0.14); if (L.done && n >= L.want.length && d <= 0.5) return; requestAnimationFrame(step);
  }; step();
}
api.on('recording', (on) => { recording = on; isle.live.recording = on ? Date.now() : null; isle.refresh(); clock(); });
let tick; const clock = () => { clearInterval(tick); const run = () => { const t = timers.filter((x) => x.end > Date.now()).sort((a, b) => a.end - b.end)[0], had = isle.live.timer?.id; isle.live.timer = t ?? null; if (had !== t?.id) isle.refresh(); isle.tick(); if (!t && !recording) clearInterval(tick); }; run(); if (timers.length || recording) tick = setInterval(run, 500); };
api.on('timers', (t) => { timers = t; setTimers(t); clock(); if (tab === 'today') redraw(); if (open && tab === 'home') paintHome(); });
api.on('timer-done', (t) => { isle.glow('#8fbfff'); if (open) hide(); isle.peek([sym('timer'), words(t.label || 'Time is up', t.label ? 'Time is up' : 'Your timer has finished')], { ms: 12000, urgent: true, ring: true, click: () => isle.endPeek() }); });

const pic = (src) => Object.assign(el('img', 'pic'), { src, alt: '' });
// What was pressed a moment ago counts until the computer has said so too. If it never does, the button goes back to the truth.
let truth = null, guess = 0, guessT;
onTap((what) => {
  const s = isle.live.song; if (what === 'toggle' && s) { guess = Date.now(); clearTimeout(guessT); song({ ...s, pos: posNow(s), at: Date.now(), playing: !s.playing, fresh: false }); guessT = setTimeout(() => { if (guess && truth) { guess = 0; song({ ...truth, fresh: false }); } }, 2600); }
  api.call('media', { do: what }).then((ok) => { if (ok === false && guess && truth) { guess = 0; clearTimeout(guessT); song({ ...truth, fresh: false }); } });
});
api.on('media', (s) => { const mineS = isle.live.song; truth = s; if (guess) { if (s && mineS && s.song === mineS.song && s.playing !== mineS.playing && Date.now() - guess < 1400) return; guess = 0; clearTimeout(guessT); } song(s); });
let quietT, toldOf = {}; function tellSong(ms) {
  const n = isle.live.song; if (!n?.playing || open) return; toldOf = { song: n.song, art: !!n.art, at: toldOf.song === n.song && isle.songUp() ? toldOf.at : Date.now() }; const w = isle.wave(5); w.style.setProperty('--tint', n.tint); isle.peek([isle.cover(n) ? pic(isle.cover(n)) : sym('music'), words(n.title, n.artist || n.app), w], { ms, mood: 'song', click: () => show(true, { on: 'playing' }) });
}
function song(s) {
  queueMicrotask(() => { mood(); verseRun(); });
  const was = isle.live.song; isle.live.song = s; panel.style.setProperty('--tint', s?.tint ?? '#e8e8ed'); shine(s); for (const u of [s?.art]) if (u && u !== ready.at(-1)) { const im = new Image(); im.src = u; im.decode().catch(() => {}); ready.push(im); if (ready.length > 2) ready.shift(); } isle.refresh(); if (open && tab === 'playing' && (!s || !was || s.song !== was.song || s.playing !== was.playing || s.art !== was.art || Math.abs(posNow(s) - posNow(was)) > 3)) { if (!s || !follow(s)) redraw(); }
  // While its message is up it follows at once: the next song, its cover, or a pause. Between two songs there is often a blink of silence, which is no pause.
  clearTimeout(quietT); if (!s?.playing) quietT = setTimeout(() => { if (!isle.live.song?.playing) isle.songOver(); }, 500);
  else if (isle.songUp()) { if (s.song !== toldOf.song || (s.art && !toldOf.art)) tellSong(s.song === toldOf.song ? Math.max(700, 2400 - (Date.now() - toldOf.at)) : 2400); clearTimeout(songT); }
  else if (s.fresh && !open) { clearTimeout(songT); songT = setTimeout(() => tellSong(2400), 900); }
  if (open && tab === 'home') paintHome(); if (isle.now() === 'step' && s) stepIn();
} const shine = (s) => { const [a, b] = s?.glow ?? ['#0000', '#0000'], st = document.documentElement.style; st.setProperty('--c1', a); st.setProperty('--c2', b); };
// A whisper of grain, so dark colours fade smoothly instead of in visible steps on laptop screens.
{ const c = document.createElement('canvas'), n = 96; c.width = c.height = n; const x = c.getContext('2d'), d = x.createImageData(n, n); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 5; } x.putImageData(d, 0, 0); document.documentElement.style.setProperty('--grain', `url(${c.toDataURL()})`); }
const ready = [];   // pictures decoded before they are needed, so opening never waits for them
let songT, soon = null;
let catchT; api.on('cover', (c) => { const was = isle.live.cover; if (c === was) return; isle.live.cover = c; clearTimeout(catchT); if (c === 2) { clearTimeout(dwellT); dwellAt = null; if (open && glance) hide(); else if (!open) { isle.endPeek(); if (feeding) feed(false); } } isle.refresh(); if (was === 2) catchT = setTimeout(() => { if (open || quietNow()) return; if (asks.length) show(true, { on: 'claude', focus: false }); else isle.catchUp(); }, 1500); });
api.on('dots', (d) => isle.dots(d)); api.on('grip', (g) => { isle.live.grip = g.grip; isle.live.held = g.held; if (g.held) clearTimeout(dwellT); lastHits = ''; wake(); });
const whole = (h) => Math.round(h * devicePixelRatio) / devicePixelRatio;   // whole dots of the screen, exactly as high as the bar
api.on('room', (r) => { const h = whole(r); if (isle.live.room === h) return; if (open) hide(); isle.live.room = h; seat(); isle.jump(); isle.resettle(); isle.refresh(); });
api.on('notch', (n) => { const was = isle.air(); isle.live.notch = n; isle.refit(); if (live && was !== isle.air()) { seat(); isle.jump(); } isle.refresh(); });
api.on('alert', (a) => { isle.peek([a.icon ? pic(a.icon) : sym('bell'), words(a.title, a.text || a.app), ...(a.eta ? [el('span', 'eta', a.eta)] : [])], { ms: 5200, width: 400, keep: true }); });
api.on('soon', (e) => { soon = e; if (open) return redraw(); const b = e.join ? [btn('Join', (x) => { x.stopPropagation(); api.call('join', e.join); isle.endPeek(); })] : []; b[0]?.classList.add('go'); isle.peek([sym('calendar'), words(e.title, `In ${e.mins} min`), ...b], { ms: 9000, width: 400, click: () => show(true, { on: 'today' }) }); });
let ahead = []; api.on('day', (l) => { ahead = l; soon = l.find((e) => !e.allDay) ?? null; if (open && tab === 'home') paintHome(); });
api.on('got', async (g) => { if (open) return redraw(); const [n] = await api.call('describe', g.files.slice(0, 1)); isle.glow('#fff'); isle.peek([n?.thumb ? pic(n.thumb) : sym('inbox'), words(g.files.length > 1 ? `${g.files.length} files arrived` : n?.name ?? 'A file arrived', `From ${g.from}, on your shelf`)], { ms: 6000, urgent: true, click: () => show(true, { on: 'shelf' }) }); });
api.on('sent', (n) => { if (!open) tell(`${n} sent`, 3000); }); api.on('trouble', (t) => tell(t, 6000, 'x')); api.on('said', (r) => tell(r.error ?? r.note, 3000, r.error ? 'x' : 'undo-2'));
api.on('shelf', () => { shelved(); if (tab === 'shelf') redraw(); if (open && tab === 'home') home1.fresh(); }); api.on('undo', () => { if (tab === 'undo') redraw(); }); api.on('clips', () => { if (open && tab === 'clips' && !q.value) clipList(); });
function wear(s) { isle.live.away = s.away ?? []; isle.live.stay = s.stay; if (isle.live.size !== s.size) { isle.live.size = s.size; isle.refit(); if (isle.isSmall()) isle.refresh(); } const g = s.look === 'glass'; if (g !== isle.live.glass) { isle.live.glass = g; if (g && open) isle.go('open'); else if (!g) isle.noGlass(); wake(); } document.body.classList.toggle('glass', g); if (!s.verse || !s.lyrics) isle.sing(null); }
// The line being sung, for the small island.
let verse = { song: null, lines: null }, verseT; const verseTick = async () => {
  const s = isle.live.song, want = prefs.verse && prefs.lyrics && s?.playing && top_(); if (!want) { if (isle.live.verse != null) { isle.sing(null); isle.refresh(); } return; }
  if (verse.song !== s.song) { verse = { song: s.song, lines: null }; const r = await api.call('lyrics'); if (verse.song === s.song) verse.lines = r.lines ?? null; } if (!verse.lines) { if (isle.live.verse != null) isle.sing(null); return; } const t = posNow(s) + 0.2, l = verse.lines.findLast((x) => x.t <= t); if (l && t - l.t > 12 && !l.text) return isle.sing(''); isle.sing(l?.text ?? '');
}; const verseRun = () => { clearInterval(verseT); verseTick(); if (prefs.verse && isle.live.song?.playing) verseT = setInterval(verseTick, 200); };
api.on('settings', async () => { const s = prefs = await api.call('settings'); wear(s); verseRun(); isle.refresh(); if (linked !== s.claude) { linked = s.claude; drawTabs(); } if (tab === 'settings') redraw(); if (open && tab === 'home') home1.fresh(); });
api.on('calendar', (r) => { if (r.ok && !open) { isle.peek([sym('calendar'), words(`${r.name} is linked`, r.next ? `Next: ${r.next}` : 'Nothing in the next two days')], { ms: 6000, width: 400, urgent: true, click: () => show(true, { on: 'today' }) }); } calNews(r); if (tab === 'settings') redraw(); });
api.on('update', () => { if (tab === 'settings') redraw(); });
api.on('power', async (on) => { if (!prefs.lights || isle.live.cover === 2) return; const b = await navigator.getBattery?.().catch(() => null); if (on) isle.glow('#30d158'); if (!open) { const n = b ? Math.round(b.level * 100) : null, r = el('span', `pw${on ? ' on' : n <= 20 ? ' low' : ''}`, n == null ? '' : `${n}%`), g = el('i'), f = el('u'); f.style.width = `${n ?? 60}%`; g.append(f); r.append(g); isle.peek([el('b', 'pw-t', on ? 'Charging' : 'On battery'), r], { ms: 2300, width: 262, height: 42, mood: 'slim' }); } });

/** A battery in a few dots: how full, and green or red where that says something. */
const cell = (n, on) => { const r = el('span', `pw${on ? ' on' : n <= 20 ? ' low' : ''}`, `${n}%`), g = el('i'), f = el('u'); f.style.width = `${n}%`; g.append(f); r.append(g); return r; };
// A low battery is said twice: at 20 and at 10. Over a game it waits until the game is over.
let lowAt = 100; const low = (b) => { if (b.charging) { lowAt = 100; return; } const n = Math.round(b.level * 100), at = n <= 10 ? 10 : n <= 20 ? 20 : 100; if (at >= lowAt) return; lowAt = at; if (open || prefs.acts === false) return; isle.peek([el('b', 'pw-t', 'Battery low'), cell(n)], { ms: 6000, width: 262, height: 42, mood: 'slim', urgent: true }); };
const watchBattery = async (b) => { b ??= await navigator.getBattery?.().catch(() => null); if (!b) return; if (!b.charging && b.level <= 0.2) lowAt = b.level <= 0.1 ? 10 : 20; for (const e of ['levelchange', 'chargingchange']) b.addEventListener(e, () => low(b)); }; watchBattery();
api.on('ears', (d) => { if (open) return; isle.peek([sym(d.speaker ? 'speaker' : 'headphones'), words(d.name, 'Connected'), ...(d.level == null ? [] : [cell(d.level, d.level > 20)])], { ms: 3600, width: 340 }); });
const giga = (n) => (n >= 1e12 ? `${(n / 1e12).toFixed(1)} TB` : n >= 1e9 ? `${Math.round(n / 1e9)} GB` : `${Math.max(0, Math.round(n / 1e6))} MB`);
api.on('drive', (d) => { if (open) return; const go = () => { api.send('open-file', d.path); isle.endPeek(); }; isle.peek([sym('drive'), words(d.name, d.size ? `${giga(d.free)} free of ${giga(d.size)}` : 'Plugged in'), btn('Open', (x) => { x.stopPropagation(); go(); })], { ms: 6000, width: 380, click: go }); });

// ---------- What is going on ----------
let going = []; const EV = 15 * 6e4, nearEvent = () => { const now = Date.now(), e = prefs.acts === false ? null : ahead.find((x) => !x.allDay && x.start - now < EV && x.start > now - 6e4); return e ? [{ id: 'event', app: '', start: e.start }] : []; };
const gather = () => { const n = [...nearEvent(), ...going], k = JSON.stringify(n); if (k === JSON.stringify(isle.live.acts)) return; isle.live.acts = n; isle.refresh(); };
api.on('acts', (l) => { going = l; gather(); if (open && tab === 'claude') redraw(); }); api.on('front', (a) => { if (a === isle.live.front) return; isle.live.front = a; isle.refresh(); setTimeout(() => { if (!open && !quietNow()) isle.catchUp(); }, 700); }); setInterval(gather, 20000);
api.on('loaded', async (d) => { if (open) return; const [f] = await api.call('describe', [d.file]).catch(() => []) ?? [], tick = CHECK.cloneNode(true); tick.classList.add('tick'); if (open) return; isle.peek([f?.thumb ? pic(f.thumb) : sym('file-down'), words(d.name, f?.size ? `${f.size} in Downloads` : 'Downloaded'), tick], { ms: 2800, width: 380, click: () => { api.send('reveal', d.file); isle.endPeek(); } }); });
api.on('claude-back', () => { if (open) return; isle.glow('#30d158'); isle.peek([sym('bot'), words('Claude is ready again', 'Your limit has started over')], { ms: 8000, width: 400, click: () => isle.endPeek() }); });
const GO = { rec: 'ask', job: 'ask', timer: 'today', event: 'today', song: 'playing', claude: 'claude', limit: 'claude' }; $('bub').onclick = (e) => { e.stopPropagation(); show(true, { on: GO[e.currentTarget.dataset.id] ?? 'home' }); };
// ---------- Claude Code ----------
let asks = [], runs = [];
const reply = (id, yes) => { api.call('claude-answer', { id, yes }); isle.endPeek(); };
function askCard(a) { const c = el('div', 'card askc amber'), h = el('div', 'who'), w = el('div', 'cmd', a.what), b = el('div', 'acts'); h.append(el('i', 'dot'), el('b', '', a.name), el('span', '', `needs permission, ${a.tool}`)); w.tabIndex = 0; b.append(btn('Deny', () => reply(a.id, false)), btn('Allow', () => reply(a.id, true), true), btn('Decide in Claude', () => reply(a.id, null))); c.append(h, w, b); return c; }
async function claudePane(p) {
  const l = runs = await api.call('claude-list'), g = el('div'); for (const s of l) { if (s.state === 'asking') g.append(askCard(s)); else { const r = el('div', `card runc${s.state === 'done' ? ' green' : ''}`), h = el('div', 'who'), t = el('p', '', s.state === 'done' ? s.last || 'Finished' : s.step); t.dir = 'auto'; h.append(el('i', `dot${s.state === 'done' ? '' : ' live'}`), el('b', 'cut', s.name), el('small', '', s.state === 'done' ? `Finished ${ago(s.at)}` : 'Working')); r.append(h, t); g.append(r); } }
  const lim = going.find((a) => a.id === 'limit'); if (lim) { const r = el('div', 'card runc'), h = el('div', 'who'), t = new Date(lim.until); h.append(el('i', 'dot'), el('b', 'cut', 'Limit reached'), el('small', '', `Back at ${t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}${t.toDateString() === new Date().toDateString() ? '' : `, ${t.toLocaleDateString([], { weekday: 'long' })}`}`)); r.append(h, el('p', '', 'Mote tells you when Claude is ready again.')); g.prepend(r); }
  if (!l.length && !lim) { const b = el('div', 'blank'); b.append(el('b', '', 'Claude Code is quiet'), document.createTextNode('Start something in Claude Code and its progress shows up here.')); g.append(b); } g.className = 'runs'; p.replaceChildren(g);
}
const mood = () => { const st = asks.length ? 'ask' : tab === 'playing' && isle.live.song ? 'song' : ''; document.body.dataset.mood = st; light(st); };
// A soft light at the foot of the island. It is strong only behind a song, where it comes from the cover. Elsewhere it is barely there, and lists and settings stay plain.
const LIGHT = { today: ['oklch(.55 .15 255)', 'oklch(.5 .15 290)', 0.34], send: ['oklch(.58 .12 215)', 'oklch(.52 .15 265)', 0.34], mail: ['oklch(.55 .15 255)', 'oklch(.55 .12 215)', 0.28], ask: ['oklch(.52 .16 285)', 'oklch(.56 .14 245)', 0.3], shelf: ['oklch(.55 .1 235)', 'oklch(.5 .13 285)', 0.26] }, SKY = { clear: ['oklch(.66 .13 35)', 'oklch(.55 .14 255)'], night: ['oklch(.45 .15 285)', 'oklch(.42 .12 255)'], rain: ['oklch(.52 .12 245)', 'oklch(.48 .1 220)'], storm: ['oklch(.46 .15 295)', 'oklch(.45 .1 250)'], cloud: ['oklch(.55 .07 250)', 'oklch(.52 .08 270)'] }; let lit = '';
function light(st, now = false) {
  const s = isle.live.song, k = home1.weather(), sky = SKY[!k ? 'cloud' : !k.day && ['clear', 'partly'].includes(k.kind) ? 'night' : ['clear', 'partly'].includes(k.kind) ? 'clear' : k.kind === 'storm' ? 'storm' : k.kind === 'rain' ? 'rain' : 'cloud'], l = st === 'song' ? ['var(--c1)', 'var(--c2)', 0.9] : tab === 'home' ? [s?.glow?.[0] ?? sky[0], sky[1], s?.glow ? 0.42 : 0.34] : LIGHT[tab] ?? null, key = JSON.stringify(l), w = $('wash'); if (key === lit) return; const first = !lit || lit === 'null'; lit = key; clearTimeout(w.t);
  const on = () => { w.style.setProperty('--w1', l[0]); w.style.setProperty('--w2', l[1]); w.style.setProperty('--wo', l[2]); }; if (!l) return w.style.setProperty('--wo', 0); if (first || !open || now) return on(); w.style.setProperty('--wo', 0); w.t = setTimeout(on, 200);
}
api.on('claude', ({ list: l, event: e }) => {
  runs = l; asks = l.filter((s) => s.state === 'asking'); mood(); if (open && tab === 'claude') redraw(); if (!e) return;
  if (e.kind === 'ask') { isle.glow('#ff9f0a'); if (open) { if (tab !== 'claude' && !job && !q.value) go2('claude'); } else if (!quietNow()) { isle.endPeek(); show(true, { on: 'claude', focus: false }); } }
  if (e.kind === 'settled' && !asks.length && open && glance && tab === 'claude') setTimeout(() => { if (glance && !asks.length) hide(); }, 700);
  if (e.kind === 'done') { if (!open) { isle.glow('#30d158'); isle.peek([sym('check'), words(`${e.name} is finished`, e.text)], { ms: 6000, width: 430, click: () => show(true, { on: 'claude' }) }); } }
});

const greet = async (n = 0) => { try { return await api.call('hello'); } catch (e) { if (n > 40) throw e; await new Promise((r) => setTimeout(r, 150)); return greet(n + 1); } };   // never left half drawn because the app was a moment slower
const hi = await greet(); isle.useIcons(hi.icons); isle.useBehind(() => api.call('behind')); isle.useRefused(() => { if (isle.live.mac) api.send('no-picture'); }); prefs = hi.settings; linked = !!prefs.claude; isle.live.mac = hi.mac; isle.live.cover = hi.cover; isle.live.grip = hi.grip; isle.live.held = !!hi.held; isle.live.room = whole(hi.room ?? 0); isle.live.front = hi.front ?? ''; timers = hi.timers; setTimers(timers);
$('gear').replaceChildren(isle.svg('settings')); { const m = isle.svg('search'); m.classList?.add('mag'); $('back').after(m); } $('note').replaceChildren(isle.svg('note')); delete $('tabs').dataset.has; live = true; for (const [i, n, t, u] of [[0, 'wand-sparkles', 'Change', 'Convert, edit, print'], [1, 'send', 'Send', 'To any device'], [2, 'inbox', 'Shelf', 'Keep it handy']]) zones[i].append(isle.svg(n), el('b', '', t), el('small', '', u));
attach({ redraw, hide, give, tell: (t, ic) => tell(t, 2600, ic), tab: (t, a) => { pin(); go2(t, a); }, dragOut, pin, focused: () => open && !glance });
attachCards({ stop: () => { if (job) api.send('stop', job); }, thumb: () => $('pane').querySelector('.pics img') ?? held.querySelector('.pics img'), run: quiet, finish: (r) => { drill = null; r.stopped ? go(-1) : finish(r, 'Send'); }, start, hide, tab: (t, a) => { pin(); go2(t, a); }, sent: () => { isle.glow('#30d158'); setTimeout(() => { if (tab === 'send') { hide(); reset(); } }, 1500); }, clear: () => { reset(false); go2('send'); }, pick: async () => { const f = await api.call('pick'); if (f) { await give({ files: f }); go2('send'); } } });
isle.listenMode((m) => { if (m === 'open' || m === 'zones') isle.setOver(true); });
place({ home: hi.home, side: hi.side, y: hi.y, height: innerHeight, bar: hi.bar, screen: hi.screen }); wear(prefs); verseRun(); if (hi.song) { isle.live.song = hi.song; shine(hi.song); } go2('home'); reset(false); home1.fresh(); clock(); isle.refresh();
window.ui = { watchBattery, show, hide, give, go, go2, feed, choose, q, isle, aimZone, pin, hover, state: () => ({ open, glance, tab, screenState, rows, input, mode: isle.now(), asks }) };
/** Every kind of thing Mote can show is drawn once, too faint to see. The graphics chip has to get ready for each the first time, and that used to be a small hitch at the worst moment, like pressing Translate. */
let unfake = null;   // puts the real song back at once, if Mote is opened in the middle of this
async function rehearse() {
  const two = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 20)))), p = $('pane'), show1 = async (...k) => { if (used) return; const d = el('div'); d.append(...k); p.replaceChildren(d); anim(d, { opacity: 0, transform: 'translateX(18px)' }, 130); await two(); await two(); };
  const a = working0('Translate', 'Writing'), t = page(400); a.i.style.transform = 'scaleX(.4)'; let g0 = 0; const grow = () => { if (g0++ < 14 && !used) { a.i.style.transform = `scaleX(${g0 / 20})`; requestAnimationFrame(grow); } }; grow(); t.textContent = 'Words, كلمات'; await show1(a.b); await show1(working0('Translate', '').b, t); const f = el('button', 'file'), w = el('div', 'what'), h = el('div', 'head'), ac = el('div', 'acts'), fd = $('field').cloneNode(true); w.append(el('b', '', 'File.pdf'), el('span', '', '2 MB')); f.append(w); h.append(CHECK.cloneNode(true), el('span', '', 'Done')); ac.append(btn('Show', () => {}, true), btn('Copy', () => {})); fd.hidden = false; fd.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id')); fd.id = ''; await show1(h, f, ac); const l1 = el('div', 'list more'), s1 = el('div', 'sel'), hd = el('div', 'what'); l1.append(s1); for (const [x, k] of [['English', 'sparkles'], ['Arabic', 'text-select'], ['French', 'file']]) { const b = el('button', `row${k === 'file' ? ' on' : ''}`); b.append(isle.disc(k), isle.tile('link'), el('span', '', x), el('small', '', 'Use')); l1.append(b); } hd.append(el('b', '', 'Some words'), el('span', '', '2 words')); await show1(hd, fd, l1); const r = await api.call('suggest', { input: {}, q: '' }), g = el('div', 'apps'); for (const x of (r?.tools ?? []).slice(0, 6)) { const b = el('button', 'app'), i = el('i'); b.dataset.k = x.id; i.append(svg(x.icon)); b.append(i, el('span', '', x.short)); g.append(b); } await show1(g, btn('Stop', () => {}));
  // The same with a song on: its picture, its glow and the coloured light behind it are the heaviest things here.
  const pic1 = document.createElement('canvas'), x1 = pic1.getContext('2d'); pic1.width = pic1.height = 240; for (const [i, c] of ['#2a4a7a', '#ff7a8c', '#ffb199'].entries()) { x1.fillStyle = c; x1.fillRect(0, i * 80, 240, 80); }
  const fake = { song: '-', title: 'A song', artist: 'Somebody', app: '', playing: true, pos: 40, dur: 200, at: Date.now(), next: true, prev: true, seek: true, tint: 'rgb(255,122,140)', glow: ['oklch(.62 .21 14)', 'oklch(.5 .2 300)'], art: pic1.toDataURL() };
  if (!used) { const H = $('home'); p.replaceChildren(); H.hidden = false; for (const [a, b] of Object.values(SKY)) { if (used) break; const w = $('wash'); w.style.setProperty('--w1', a); w.style.setProperty('--w2', b); w.style.setProperty('--wo', 0.4); await two(); } lit = ''; $('wash').style.setProperty('--w1', fake.glow[0]); home1.draw(H, { song: fake, soon: { id: '-', title: 'A meeting', start: Date.now() + 6e5, end: Date.now() + 9e5 }, timers: [] }, {}); await two(); if (!used) home1.draw(H, { song: fake, soon: null, timers: [{ id: 0, end: Date.now() + 6e5, total: 9e5, label: 'Tea' }] }, {}); anim(H, { opacity: 0, transform: 'translateX(14px)' }, 130); await two(); await two(); if (used) paintHome(); else { H.hidden = true; home1.draw(H, { song: isle.live.song, soon, timers }, {}); home1.rest(); } }
  if (!used) { const was = isle.live.song; unfake = () => { unfake = null; if (isle.live.song === fake) isle.live.song = was; shine(isle.live.song); mood(); }; isle.live.song = fake; shine(fake); document.body.dataset.mood = 'song'; light('song', true); const d = el('div'); await PANES.playing(d); if (!used) { await show1(...d.childNodes); await two(); await two(); } if (!used) leave(); unfake?.(); }
  if (!used && isle.air()) { const m = el('div'); morePane(m); await show1(...m.childNodes); if (!used) await show1(ruler(() => {})); }
  for (const n of ['settings', 'shelf', 'today']) { if (used) return; const d = el('div'); await PANES[n](d); await show1(...d.childNodes); }
}
// Play the opening twice, too faint to see, so the graphics chip is ready and the first real opening is as smooth as the rest.
hush(true); const WARM = `1 ${navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0]} ${devicePixelRatio} ${isle.live.glass}`, warm = localStorage.getItem('warm') === WARM, t00 = performance.now();
/** Every strength of blur is a small program of its own for the graphics chip, made when it is first needed. They are all made here, on everything that is ever blurred. */
async function soften() {
  const L = [inner, $('compact'), $('step'), $('peek'), $('zones'), $('dock')], had = L.map((e) => e.style.cssText), next = () => new Promise((r) => requestAnimationFrame(r)); $('step').replaceChildren(el('div', 'st-a', 'A')); if (!$('peek').firstChild) $('peek').append(el('b', '', 'A'));
  for (const back of [1]) for (let b = 8.2; b > 0 && !used; b -= 0.55) { for (const e of L) { e.style.transition = 'none'; e.style.filter = `blur(${b.toFixed(2)}px)`; e.style.transform = `scale(${(1 - b / 200).toFixed(3)})`; if (e.id !== 'dock') e.style.opacity = String(back); } await next(); }
  L.forEach((e, i) => { if (e.id === 'dock') { e.style.filter = e.style.transition = ''; } else e.style.cssText = had[i]; }); $('step').replaceChildren(); if (!used && isle.now() !== 'peek') $('peek').replaceChildren(); isle.setTall(tall);
}
for (const t of ['home', 'playing', 'today']) { if (used || open || feeding || isle.now() === 'peek') break; $('peek').classList.toggle('on', t === 'home'); if (t !== 'home') { tab = t; $('pane').hidden = false; viewBox.hidden = $('home').hidden = true; await pane(); if (used) break; } isle.go('open'); if (t === 'home' && !still.matches && !warm) { await new Promise((r) => setTimeout(r, 260)); await soften(); } if (t === 'today') await rehearse(); await new Promise((r) => setTimeout(r, 330)); if (used || open || isle.now() === 'peek') break; $('peek').classList.remove('on'); isle.go('compact'); isle.rest(); await new Promise((r) => setTimeout(r, 200)); }
/** Then once through everything a person does first, with a pretend song: a message, the small first step, opening, the tabs, closing. */
async function practise() {
  const z = (ms) => new Promise((r) => setTimeout(r, ms)), as = (f) => { practising = true; try { f(); } finally { practising = false; } }, go = async (f, ms) => { if (used || feeding) return; as(f); await z(ms); }; if (used || open || !isle.air() || still.matches) return;
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 200; for (const [i, k] of ['#2a4a7a', '#ff7a8c', '#ffb199'].entries()) { x.fillStyle = k; x.fillRect(0, i * 67, 200, 67); } const was = isle.live.song, fake = { song: '-', title: 'A song', artist: 'Somebody', app: '', playing: true, pos: 40, dur: 200, at: Date.now(), next: true, prev: true, seek: true, tint: 'rgb(255,122,140)', glow: ['oklch(.62 .21 14)', 'oklch(.5 .2 300)'], art: c.toDataURL() }, back = () => { unfake = null; if (isle.live.song === fake) { isle.live.song = was; shine(was); } }; unfake = back; isle.live.song = fake; shine(fake); isle.refresh();
  {
    await go(() => isle.peek([pic(fake.art), words('A song', 'Somebody'), isle.wave(5)], { ms: 9e5, mood: 'song', urgent: true }), 260); await go(() => isle.endPeek(), 230); await go(() => { isle.swell(true); }, 60); await go(stepIn, 260); await go(() => isle.rest(), 220);
    await go(() => show(true, { on: 'home', focus: false }), 330); for (const t of ['playing', 'more', 'settings', 'home']) await go(() => go2(t), 210); await go(hide, 330);
  }
  if (!used) { back(); closedAt = 0; as(() => { reset(false); }); $('pane').replaceChildren(); isle.refresh(); }
}
// What was made is kept on the disk, so all this is only needed once for each version of the drawing and of the browser inside.
if (!warm) { await practise(); if (!used) localStorage.setItem('warm', WARM); }
if (isle.live.glass) isle.expect();   // one first look at the screen, so even the very first opening is glass
if (!open && tab !== 'home') go2('home');
hush(false); document.body.dataset.ready = 1; console.info(`ready to be used after ${Math.round(performance.now())} ms, practised ${Math.round(performance.now() - t00)} ms`);
if (hi.fresh) setTimeout(() => { if (!open) tell(`Mote is now ${hi.fresh}`, 4000, 'sparkles'); }, 1200);
if (!hi.met) setTimeout(() => { if (!open) tell(top_() ? 'I live up here. Rest your pointer on this edge.' : 'I live on this edge. Rest your pointer here.', 7000, 'sparkles'); }, 900);

// ---------- Little names ----------
// The computer's own yellow or grey labels do not belong here. A name appears in the island's own style, after a moment, and never over what you are about to press.
{ const tip = el('div', 'tip'); tip.setAttribute('aria-hidden', 'true'); $('panel').append(tip); let t = 0, on = null; const off = () => { clearTimeout(t); on = null; tip.classList.remove('on'); };
  addEventListener('pointerover', (e) => { const x = e.target.closest?.('[data-tip],[title]'); if (x === on) return; off(); if (!x) return; if (x.title) { x.dataset.tip = x.title; x.removeAttribute('title'); } if (x.getAttribute('aria-selected') === 'true' || !x.dataset.tip || x.textContent.trim() === x.dataset.tip) return; on = x; t = setTimeout(() => { if (!on?.isConnected || !open) return; tip.textContent = on.dataset.tip.split('\n')[0]; const out = !!on.closest('#dock'), host = out ? document.body : $('panel'); if (tip.parentNode !== host) host.append(tip); tip.classList.toggle('out', out); const b = on.getBoundingClientRect(), p = host.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, below = b.bottom - p.top + 6 + h < p.height - 6; tip.style.transform = `translate(${Math.round(Math.max(8, Math.min(p.width - w - 8, b.left - p.left + b.width / 2 - w / 2)))}px,${Math.round(below ? b.bottom - p.top + 6 : b.top - p.top - h - 6)}px)`; tip.classList.add('on'); }, 520); });
  addEventListener('pointerdown', off, true); addEventListener('pointerleave', off); document.documentElement.addEventListener('pointerleave', off); isle.listenMode((m) => { if (m === 'open' || m === 'zones') isle.setOver(true); else off(); }); }
