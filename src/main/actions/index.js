import documents from './documents.js';
import images from './images.js';
import media from './media.js';
import words from './words.js';
import everyday from './everyday.js';
import { kindOf } from '../util.js';

export const all = [...documents, ...images, ...media, ...words, ...everyday];
export const byId = Object.assign(Object.create(null), Object.fromEntries(all.map((a) => [a.id, a])));

/** What the input is made of: file kinds, or "text!" for loose text, or "url". */
export function kindsOf({ files, text, url }) {
  if (files?.length) return [...new Set(files.map(kindOf))];
  return url ? ['url'] : text ? ['text!'] : [];
}
export async function fitting(input) {
  const kinds = kindsOf(input), n = input.files?.length ?? 1, o = [];
  if (!kinds.length) return o;
  for (const a of all) {
    if (!kinds.every((k) => a.kinds.includes(k)) || n < (a.min ?? 1)) continue;
    if (n > 1 && !a.many && !a.ai) continue;
    if (a.when && !(await a.when())) continue;
    o.push(a);
  }
  return o.sort((a, b) => b.rank - a.rank);
}
const norm = (s) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
const STOP = new Set('the a an it this that to into in of my me for and please can you make do i want file image picture photo video document as be is'.split(' '));
/** How well typed words match an action. 0 means not at all. */
/** Is this somebody talking, rather than naming a tool? Greetings, questions and whole sentences belong in the chat. */
export const talking = (q) => { q = q.trim().toLowerCase(); return /\?$|؟$/.test(q) || /^(hi+|hey+|hello+|yo|sup|hiya|howdy|good (morning|evening|afternoon|night)|thanks?|thank you|ok(ay)?|lol|bye|salam|assalam\S*|marhaba|ahlan|bonjour|salut|hola|ciao|hallo|help|مرحبا|السلام|اهلا|أهلا|شكرا|صباح|مساء)(?![\w\u0600-\u06ff])/.test(q) || /^(how|what|whats|what's|why|who|whos|who's|when|where|which|can|could|would|should|is|are|am|do|does|did|will|tell me|give me|help me|explain|i|i'm|im|my|you|كيف|ما|ماذا|لماذا|من|متى|اين|أين|هل)\b/.test(q) && q.split(/\s+/).length > 1 || q.split(/\s+/).length > 6; };
export function score(a, q) {
  const words = norm(q), title = norm(a.title), hay = [...title, ...norm(a.words ?? ''), ...(a.options ?? []).flatMap((o) => norm(o.label))];
  if (a.title.toLowerCase().startsWith(q.toLowerCase().trim())) return 100;
  const key = words.filter((w) => !STOP.has(w)), use = key.length ? key : words;
  let s = 0, hits = 0;
  for (const w of use) { let b = 0; for (const h of hay) { if (h === w) b = Math.max(b, title.includes(h) ? 10 : 8); else if (w.length > 1 && h.startsWith(w)) b = Math.max(b, 6); else if (w.length > 5 && h.length > 4 && w.length - h.length < 4 && w.startsWith(h.slice(0, -1))) b = Math.max(b, 5); } if (b) hits++; s += b; }
  return hits ? (s / use.length) * (hits / use.length) : 0;
}
