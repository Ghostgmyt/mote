// Two cards for a file being held: send it to a device, or print it.
import { svg, tile, ring, setRing } from './island.js';
import { el, btn, round } from './panes.js';
import { still } from './spring.js';
const api = window.mote; let ui; export const attachCards = (u) => { ui = u; };
const ease = 'cubic-bezier(.22,1,.36,1)';

/** The file leaves its place, sails over in an arc and lands in the device. */
function fly(from, to) {
  if (still.matches || !from) return Promise.resolve(); const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), g = from.cloneNode(true); g.className = `${from.className} flying`; Object.assign(g.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` }); document.body.append(g);
  const dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top - a.height / 2, lift = Math.min(70, 30 + Math.abs(dx) * 0.16), frames = Array.from({ length: 25 }, (_, i) => { const t = i / 24, e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; return { transform: `translate(${dx * e}px,${dy * e - Math.sin(Math.PI * e) * lift}px) rotate(${Math.sin(Math.PI * e) * (dx < 0 ? -10 : 10)}deg) scale(${1 - 0.62 * e ** 1.6})`, opacity: t > 0.9 ? (1 - t) * 10 : 1 }; });
  return g.animate(frames, { duration: 760, easing: 'linear' }).finished.then(() => g.remove(), () => g.remove());
}
const land = (n) => { if (!still.matches) n.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 460, easing: ease }); };

export async function sendCard(input, items = []) {
  const s = await api.call('send-info'), c = el('div', `sendc${input ? '' : ' idle'}`), head = el('div', 'staged'); if (input) { const p = el('div', 'pics'), t = el('div', 'txt'), n = el('b', 'cut', items.length > 1 ? `${items.length} items` : items[0]?.name ?? ''); n.dir = 'auto'; for (const i of items.slice(0, 3)) if (i.thumb) p.append(Object.assign(el('img', i.photo ? 'photo' : ''), { src: i.thumb, alt: '' })); t.append(n, el('span', '', items.length > 1 ? items.map((i) => i.name).slice(0, 3).join(', ') : items[0]?.size ?? '')); head.append(p, t, round('x', 'Clear', ui.clear, 'solid')); }
  const lead = el('p', 'lead', input ? 'Send to' : 'Drop files here to send them to any device'), row = el('div', 'devs'), note = el('p', 'hint', ''); let busy = false;
  const dev = (icon, name, sub, go) => { const b = el('button', 'dev'), i = el('span', 'disc'), rg = ring(0, '#fff'), t = el('b', '', name), k = el('small', '', sub); i.append(svg(icon), rg); b.append(i, t, k); b.sub = (x) => { k.textContent = x; }; b.p = (p) => { rg.classList.add('on'); setRing(rg, p); }; b.disc = i; b.onclick = () => { if (busy) { if (busy === b) ui.stop(); return; } if (!input && b !== other0() && !b.free) return ui.pick(); go(b); }; row.append(b); return b; };
  const other0 = () => (s.paired ? null : row.firstChild), other = dev(s.mac ? 'monitor' : 'laptop', s.paired ? 'My other computer' : 'Link a computer', s.paired ? 'Looking' : 'Mac or PC', async (b) => {
    if (!s.paired) return ui.tab('settings', 'pair'); busy = b; row.classList.add('going'); b.classList.add('pick'); b.sub('Press to stop'); const flight = fly(ui.thumb(), b.disc).then(() => land(b.disc)), r = await ui.run('send-computer', input, null, (p) => b.p(p)); await flight; busy = false; row.classList.remove('going');
    if (r.error || r.stopped) { b.classList.remove('pick'); b.sub(r.stopped ? 'Stopped' : 'Did not arrive'); note.textContent = r.error ?? ''; note.classList.add('bad'); return; } b.p(1); b.classList.add('sent'); b.disc.firstChild.replaceWith(svg('check')); land(b.disc); b.sub('Sent'); ui.sent();
  });
  if (s.paired) api.call('peer').then((p) => { if (busy) return; if (p) { other.children[1].textContent = p.name; other.sub('Ready'); other.classList.add('ready'); } else other.sub('Not found yet'); });
  dev('envelope', 'Email', 'To anyone', async () => ui.tab('mail')).free = true;
  dev('qr-code', 'Any device', 'QR code or link', async (b) => { busy = true; b.classList.add('pick'); fly(ui.thumb(), b.disc); const r = await ui.run('send-phone', input); busy = false; ui.finish(r); });
  dev(s.mac ? 'send' : 'app-window', s.mac ? 'AirDrop' : 'Nearby sharing', s.mac ? 'And more' : 'And other apps', async () => { const ok = await api.call('share-system', input.files); if (ok) ui.hide(); else { note.textContent = 'The share panel did not open.'; note.classList.add('bad'); } });
  const from = el('div', 'from'); if (input) from.append(head); from.append(lead); c.append(from, row, note); return c;
}

export async function printCard(input) {
  const l = await api.call('printers'), c = el('div', 'printc'); if (!l.length) { const b = el('div', 'blank'); b.append(el('b', '', 'No printer yet'), document.createTextNode('Add one in your system settings and it shows up here.')); c.append(b); return c; }
  let who = l[0], n = 1, colour = true; const pick = el('button', 'line pickp'), name = el('span', 'cut'), list = el('div', 'list'), body = el('div', 'set'), num = el('b', 'num', '1'), step = el('div', 'step'); list.hidden = true;
  const show = () => { name.textContent = who.title; num.textContent = n; go.textContent = n > 1 ? `Print ${n} copies` : 'Print'; }; pick.append(svg('printer'), name, svg('chevron-down')); pick.setAttribute('aria-label', 'Printer'); pick.onclick = () => { list.hidden = !list.hidden; pick.classList.toggle('open', !list.hidden); };
  for (const p of l) { const b = el('button', 'row'); b.append(tile('printer'), el('span', '', p.title), el('small', '', p.main ? 'Usual printer' : p.file ? 'Saves a file' : '')); b.onclick = () => { who = p; pick.onclick(); show(); }; list.append(b); }
  const mk = (ic, t, d) => round(ic, t, () => { n = Math.max(1, Math.min(99, n + d)); show(); }); step.append(mk('minus', 'Fewer', -1), num, mk('plus', 'More', 1));
  const seg = el('div', 'seg'); for (const [v, t] of [[true, 'Colour'], [false, 'Black & white']]) { const b = el('button', '', t); b.setAttribute('aria-pressed', v === colour); b.onclick = () => { colour = v; [...seg.children].forEach((x, i) => x.setAttribute('aria-pressed', (i === 0) === v)); }; seg.append(b); }
  const go = btn('Print', () => ui.start({ id: 'print', title: 'Print' }, { printer: who.name, copies: n, colour }), 'main'); body.append(step, seg, el('span', 'grow'), go); c.append(pick, list, body); show(); return c;
}
