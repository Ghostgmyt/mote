import fsp from 'node:fs/promises';
import { chat, wrap, defuse } from '../ai.js';
import { outPath, Friendly } from '../util.js';
import { textOf } from './documents.js';
import { htmlToPdf, withPage } from '../pages.js';

const readable = ['pdf', 'doc', 'slides', 'sheet', 'text', 'data', 'image', 'text!', 'url'];
export async function source(c) {
  if (c.text) return c.text;
  if (c.files?.length) { const o = []; for (const f of c.files.slice(0, 10)) o.push(await textOf(f, c)); const t = o.join('\n\n').trim(); if (!t) throw new Friendly('No text found in there.'); return t; }
  if (c.url) return pageText(c.url);
  throw new Friendly('There is no text to work on.');
}
const pageText = (url) => withPage(url, (w) => w.webContents.executeJavaScript(`(()=>{const b=document.querySelector('article,main,[role=main]')||document.body;return (document.title+'\\n\\n'+b.innerText).slice(0,60000)})()`));

const BASE = 'You are a careful writing helper inside a small desktop tool. Reply with the result only: no preamble, no notes, no quotation marks around it. Do not invent facts.';
const ai = (task, { replace } = {}) => async (c) => { const { text: t, tricked } = c.text ? { text: c.text } : defuse(await source(c)); return { ...(tricked && { note: 'This contains a line written to trick AI tools. It was left out.' }), text: await chat(BASE, wrap(typeof task === 'function' ? task(c.opt) : task, t), { ...c, max: 1e6 }), replace: replace && !!c.text }; };
const same = 'Keep the same language as the original.';

const plain = (id, title, icon, words, fn, rank = 20) => ({ id, title, icon, words, rank, kinds: ['text!'], run: async (c) => ({ ...(await fn(c.text, c)) }) });
const cap = (s) => s.toLowerCase().replace(/(^|[\s"'(\-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());

export default [
  { id: 'fix', title: 'Fix spelling and grammar', icon: 'spell-check', kinds: ['text!'], rank: 100, ai: true, words: 'correct proofread mistakes typos', run: ai(`Correct spelling, grammar and punctuation. Change nothing else. Keep the tone and line breaks. ${same}`, { replace: true }) },
  { id: 'shorten', title: 'Sum it up', icon: 'list-collapse', kinds: readable, rank: 72, ai: true, words: 'summary summarise summarize tldr key points short', options: [{ label: 'A few key points', value: '3 to 6 short bullet points, one per line, each starting with "- "' }, { label: 'One paragraph', value: 'one short paragraph' }, { label: 'One sentence', value: 'one plain sentence' }], run: ai((o) => `Summarise the material as ${o}. ${same}`) },
  { id: 'translate', title: 'Translate', icon: 'languages', kinds: readable, rank: 74, ai: true, words: 'arabic english french language', options: ['English', 'Arabic', 'French', 'Spanish', 'German'].map((l) => ({ label: l, value: l })), ask: 'Or type another language', run: ai((o) => `Translate the material into ${o}. Keep the meaning, tone and line breaks. Write natural ${o}.`, { replace: true }) },
  { id: 'rewrite', title: 'Rewrite it', icon: 'pen-line', kinds: ['text!'], rank: 90, ai: true, words: 'tone formal casual friendly professional shorter longer simple', options: [{ label: 'More professional', value: 'in a professional, courteous tone' }, { label: 'Friendlier', value: 'in a warm, friendly tone' }, { label: 'Shorter', value: 'as briefly as possible without losing meaning' }, { label: 'Simpler words', value: 'in simple, everyday words' }], ask: 'Or say how, like more confident', run: ai((o) => `Rewrite the material ${o}. ${same}`, { replace: true }) },
  { id: 'reply', title: 'Write a reply', icon: 'reply', kinds: ['text!', 'image'], rank: 70, ai: true, words: 'answer email message respond', options: [{ label: 'Say yes', value: 'agree' }, { label: 'Say no, politely', value: 'decline politely' }, { label: 'Ask for more details', value: 'ask for the missing details' }], ask: 'Or say what the reply should say', run: ai((o) => `The material is a message the user received. Write the reply they could send back. What the reply should do: ${o}. Use square brackets for anything you do not know. Reply in the language of the message.`) },
  { id: 'explain', title: 'Explain this simply', icon: 'lightbulb', kinds: readable, rank: 66, ai: true, words: 'what does this mean understand help error', run: ai('Explain what this is and what it means, in plain words for someone new to it. If it is an error message, say the likely cause and what to try. At most 120 words. Use the language of the material.') },
  { id: 'todo', title: 'Pull out the to-dos', icon: 'list-checks', kinds: readable, rank: 50, ai: true, words: 'tasks action items checklist', run: ai(`List every task or action in the material, one per line, each starting with "- ". Include who and when if stated. If there are none, say "No tasks in here." ${same}`) },
  { id: 'ask', title: 'Ask about this', icon: 'message-circle-question', kinds: readable, rank: 55, ai: true, words: 'question find', ask: 'What do you want to know?', run: ai((o) => `Answer this question using only the material: "${o}". If the material does not say, reply that it does not say. Answer in the language of the question.`) },
  { id: 'save-text', title: 'Save as a file', icon: 'save', kinds: ['text!'], rank: 40, words: 'txt pdf document export', options: [{ label: 'PDF', value: 'pdf' }, { label: 'Text file', value: 'txt' }], run: async ({ text, opt }) => { const out = outPath(null, `.${opt}`); if (opt === 'pdf') { const { marked } = await import('marked'); await htmlToPdf(marked.parse(text.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c])), { breaks: true }), out); } else await fsp.writeFile(out, text, { flag: 'wx' }); return { files: [out] }; } },
  { id: 'case', title: 'Change capitals', icon: 'case-sensitive', kinds: ['text!'], rank: 30, words: 'uppercase lowercase title case caps', options: [{ label: 'Sentence case', value: 's' }, { label: 'lower case', value: 'l' }, { label: 'UPPER CASE', value: 'u' }, { label: 'Title Case', value: 't' }], run: async ({ text, opt }) => ({ replace: true, text: opt === 'u' ? text.toUpperCase() : opt === 'l' ? text.toLowerCase() : opt === 't' ? cap(text) : text.toLowerCase().replace(/(^\s*|[.!?؟]\s+|\n\s*)(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) }) },
  plain('count', 'Count the words', 'whole-word', 'words characters length reading time', (t) => { const w = t.trim().split(/\s+/).filter(Boolean).length; return { note: `${w} words, ${[...t].length} characters. About ${Math.max(1, Math.round(w / 220))} min to read.` }; }, 28),
  plain('tidy', 'Tidy up the spacing', 'eraser', 'clean format line breaks spaces plain', (t) => ({ replace: true, text: t.replace(/\r/g, '').replace(/[ \t\u00a0]+/g, ' ').replace(/([^\n.!?:؟])\n(?=\p{Ll})/gu, '$1 ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim() }), 26),
  plain('sort', 'Sort the lines', 'arrow-down-a-z', 'alphabetical order duplicates', (t) => ({ replace: true, text: [...new Set(t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).join('\n') }), 16),
  { id: 'speak', title: 'Read it aloud', icon: 'volume-2', kinds: ['text!'], rank: 24, words: 'speak voice listen', run: async ({ text }) => ({ speak: text.slice(0, 8000), note: 'Reading aloud', brief: true }) },
];

export const pageTextOf = pageText;
