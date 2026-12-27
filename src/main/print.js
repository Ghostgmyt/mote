// Prints files on any printer this computer knows. Everything is turned into page pictures first, so what comes out matches what is seen.
import { BrowserWindow } from 'electron';
import fs from 'node:fs'; import fsp from 'node:fs/promises'; import path from 'node:path'; import os from 'node:os'; import { pathToFileURL } from 'node:url';
import { kindOf, Friendly } from './util.js';
import { toPdf, drawPages } from './actions/documents.js'; import { jpegOf } from './actions/images.js';
export const PRINTS = ['pdf', 'image', 'doc', 'sheet', 'slides', 'text', 'data'];
let host = null; const viewer = () => (host && !host.isDestroyed() ? host : (host = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true } })));
export async function printers() {
  const l = await viewer().webContents.getPrintersAsync(); return l.map((p) => ({ name: p.name, title: p.displayName || p.name, note: p.description && p.description !== p.name ? p.description : '', main: !!p.isDefault, file: /print to pdf|xps|onenote|fax|save as pdf/i.test(`${p.name} ${p.displayName}`) })).sort((a, b) => b.main - a.main || a.file - b.file || a.title.localeCompare(b.title));
}
/** The pages, ready for paper: one picture each, turned the way that fits best. */
export async function paper(files, { signal, progress = () => {} } = {}) {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'mote-print-')), pages = [];
  try {
    for (const [i, f] of files.entries()) {
      signal?.throwIfAborted(); const kind = kindOf(f); progress(0.05 + 0.6 * (i / files.length), files.length > 1 ? `Getting ready, ${i + 1} of ${files.length}` : 'Getting ready');
      if (kind === 'image') { const p = path.join(dir, `${i}.jpg`), { default: sharp } = await import('sharp'); await sharp(await jpegOf(f)).rotate().flatten({ background: '#fff' }).resize(3500, 3500, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 92 }).toFile(p); const m = await sharp(p).metadata(); pages.push({ p, wide: m.width > m.height, photo: true }); continue; }
      let pdf = f; if (kind !== 'pdf') { const c = path.join(dir, `${i}${path.extname(f)}`); await fsp.copyFile(f, c); pdf = await toPdf(c, signal); if (path.dirname(pdf) !== dir) { const t = path.join(dir, `${i}-out.pdf`); await fsp.copyFile(pdf, t); await fsp.rm(pdf, { force: true }); pdf = t; } }
      await drawPages(pdf, { scale: 200 / 72, max: 400 }, async (png, n) => { const p = path.join(dir, `${i}-${String(n).padStart(4, '0')}.png`); await fsp.writeFile(p, png); pages.push({ p, wide: png.readUInt32BE(16) > png.readUInt32BE(20) }); }, signal);
    }
    if (!pages.length) throw new Friendly('There is nothing to print in that file.'); return { dir, pages };
  } catch (e) { await fsp.rm(dir, { recursive: true, force: true }); throw e; }
}
const sheet = (pages) => `<!doctype html><meta charset="utf-8"><style>@page{margin:0}*{margin:0}div{height:100vh;width:100vw;display:grid;place-items:center;overflow:hidden;break-after:page}div:last-child{break-after:auto}img{display:block;max-width:100vw;max-height:100vh;width:100vw;height:100vh;object-fit:contain}.photo img{width:94vw;height:95vh}</style>${pages.map((x) => `<div class="${x.photo ? 'photo' : ''}"><img src="${pathToFileURL(x.p).href}"></div>`).join('')}`;
async function load(pages, dir, wide) { const h = path.join(dir, `print-${wide ? 'w' : 't'}.html`); await fsp.writeFile(h, sheet(pages)); const w = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true } }); await w.loadURL(pathToFileURL(h).href); return w; }
/** The same pages as a PDF, to check the result without paper. */
export async function preview(files, out) { const { dir, pages } = await paper(files); try { const w = await load(pages, dir, pages[0].wide); try { await fsp.writeFile(out, await w.webContents.printToPDF({ landscape: pages[0].wide, pageSize: 'A4', margins: { top: 0, bottom: 0, left: 0, right: 0 }, printBackground: true })); } finally { w.destroy(); } return pages.length; } finally { await fsp.rm(dir, { recursive: true, force: true }); } }
export async function print({ files, opt = {}, signal, progress }) {
  const list = await printers(); if (!list.length) throw new Friendly('No printer is set up on this computer yet. Add one in your system settings, then try again.');
  const to = list.find((p) => p.name === opt.printer) ?? list[0], copies = Math.max(1, Math.min(99, Math.round(+opt.copies) || 1)), { dir, pages } = await paper(files, { signal, progress });
  try {
    // Tall and wide pages are sent as separate runs, in order, because a printer job has one direction.
    const runs = []; for (const p of pages) { if (runs.at(-1)?.wide === p.wide) runs.at(-1).pages.push(p); else runs.push({ wide: p.wide, pages: [p] }); } progress?.(0.8, `Sending to ${to.title}`);
    for (const r of runs) { signal?.throwIfAborted(); const w = await load(r.pages, dir, r.wide); try { await new Promise((ok, no) => w.webContents.print({ silent: true, deviceName: to.name, copies, landscape: r.wide, color: opt.colour !== false, printBackground: true, margins: { marginType: 'none' } }, (done, why) => (done ? ok() : no(new Friendly(/cancel/i.test(why) ? 'Printing was cancelled.' : `${to.title} did not take the job. Check that it is on and connected.`))))); } finally { w.destroy(); } }
    return { brief: true, note: `Sent to ${to.title}` };
  } finally { setTimeout(() => fs.rm(dir, { recursive: true, force: true }, () => {}), 4000); }
}
export const closePrint = () => { host?.destroy(); host = null; };
