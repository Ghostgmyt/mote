// Getting Mote's own AI: the card in Ask, and the line in Settings. Both show the same download, wherever it was started.
import { svg } from './island.js';
import { el, btn } from './panes.js';
const api = window.mote, gb = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1e6))} MB`);
let card = null, row = null, done = () => {}; export const onReady = (f) => { done = f; };
let was = null; api.on('brain', (i) => { row?.draw(i); card?.draw(i); if (i.here && was && !i.getting) { was = null; const c = card; card = null; done(c); } else was = i.getting; });
export const dropCard = () => { card = null; };
const cost = (i, k) => gb((k === 'good' && i.share ? 0 : i[k]) + i.engine), far = (g) => (g.held ? 'Waiting until your game is over' : !g.all ? 'Starting' : `${gb(g.got)} of ${gb(g.all)}`), start = (kind) => api.call('brain', { do: 'get', kind });
function bar() { const b = el('div', 'bar'), i = el('i'); b.append(i); b.to = (g) => { i.style.transform = `scaleX(${g.all ? Math.max(0.01, g.got / g.all) : 0.01})`; }; return b; }
/** Shown when something needs the AI and it is not here yet. What was asked goes on by itself afterwards. */
export function brainCard(i, again) {
  const c = el('div', 'brainc'), ic = el('div', 'sq'), t = el('div', 'txt'), h = el('b'), p = el('span'), a = el('div', 'acts'), b = bar(); ic.append(svg('sparkles')); h.setAttribute('role', 'status'); t.append(h, p, b, a); c.append(ic, t); c.again = again; let mode = '';
  c.draw = (i) => {
    const g = i.getting, now = g ? 'get' : i.trouble ? 'bad' : 'ask'; b.hidden = !g; if (g) { b.to(g); p.textContent = `${far(g)}. You can close Mote and carry on, your answer follows by itself.`; } if (now === mode) return; mode = now; if (i.here) return;
    h.textContent = g ? 'Getting the AI' : i.trouble ? 'Not quite there' : 'Get the AI once, then just ask'; if (!g) p.textContent = i.trouble || 'It is free and needs no account. It runs on this computer, so what you type stays here, and it works without internet.' + (i.slow ? ' On this Mac an answer can take half a minute.' : '');
    const [one, two] = i.weak ? ['light', 'good'] : ['good', 'light']; a.replaceChildren(...(g ? [btn('Stop', () => api.call('brain', { do: 'stop' }))] : [btn(`${i.trouble ? 'Try again' : 'Get it'}, ${cost(i, one)}`, () => start(one), 'main'), btn(`${two === 'light' ? 'Smaller and quicker' : 'Bigger and smarter'}, ${cost(i, two)}`, () => start(two), 'soft')]));
  }; c.draw(i); return card = c;
}
/** The line in Settings. */
export async function brainLine() {
  const i = await api.call('brain'), r = el('div', 'set'), w = el('div', 'what'), h = el('b', '', 'AI on this computer'), p = el('span'), a = el('div', 'r'); w.append(h, p); r.append(w, a); let mode = '';
  r.draw = (i) => {
    const g = i.getting, now = `${!!g}${i.here}${i.kind}${i.trouble}${i.ollama}`; if (g) p.textContent = `${far(g)}. It goes on while Mote is closed.`; if (now === mode) return; mode = now; const one = i.weak ? 'light' : 'good', two = i.weak ? 'good' : 'light';
    if (!g) p.textContent = i.trouble || (i.here ? `The ${i.kind === 'good' ? 'smart' : 'small'} one. It is only in memory while you use it.` : i.ollama ? 'Uses the Ollama app now. Mote’s own takes less memory, and Ollama is no longer needed.' : `For chatting, writing and translating. Free, and what you type stays here.${i.slow ? ' On this Mac an answer can take half a minute.' : ''}`);
    a.replaceChildren(...(g ? [btn('Stop', () => api.call('brain', { do: 'stop' }))] : i.here ? [btn('Remove', async (e) => { const b = e.target; if (b.dataset.sure) { b.disabled = true; await api.call('brain', { do: 'remove' }); return; } b.dataset.sure = 1; b.textContent = 'Really remove?'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Remove'; }, 4000); }, 'soft')] : [btn(`Get it, ${cost(i, one)}`, () => start(one), 'main'), ...(i.share ? [] : [btn(`${two === 'light' ? 'Smaller' : 'Smarter'}, ${cost(i, two)}`, () => start(two), 'soft')])]));
  }; r.draw(i); return row = r;
}
