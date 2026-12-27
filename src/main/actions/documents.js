import { AsyncLocalStorage } from 'node:async_hooks';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument, PDFName, PDFNumber, PDFRawStream, StandardFonts, degrees, rgb } from 'pdf-lib';
import sharp from 'sharp';
import { Friendly, isWin, outPath, tmpFile, run, readText, kindOf, goOn } from '../util.js';
import { officeScript, ocr } from '../host.js';
import { drawPdf, pdfText, htmlToPdf } from '../pages.js';
import { jpegOf } from './images.js';

const load = async (f) => {
  try { return await PDFDocument.load(await fsp.readFile(f)); }
  catch (e) { throw new Friendly(/encrypt/i.test(e.message) ? `${path.basename(f)} is locked with a password.` : `${path.basename(f)} is damaged or is not a real PDF.`); }
};
const save = async (doc, out) => { await fsp.writeFile(out, await doc.save({ useObjectStreams: true }), { flag: 'wx' }); return out; };

const officeApp = { doc: 'Winword.exe', sheet: 'excel.exe', slides: 'powerpnt.exe' };
const offices = {};
async function hasOffice(kind) {
  if (!isWin) return false;
  return offices[kind] ??= await run('reg', ['query', `HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\${officeApp[kind]}`], { signal: null }).then(() => true, () => false);
}
const libre = () => ['C:/Program Files/LibreOffice/program/soffice.exe', '/Applications/LibreOffice.app/Contents/MacOS/soffice', '/usr/bin/soffice'].find((p) => fs.existsSync(p));

/** One at a time, and the next begins only when the last Office is really gone. Otherwise one that is being stopped could take the new one down with it. */
let officeTurn = Promise.resolve();
function office(file, out, to, signal) { const p = officeTurn.then(() => { signal?.throwIfAborted(); return useOffice(file, out, to, signal); }); officeTurn = p.catch(() => {}); return p; }
async function useOffice(file, out, to, signal) {
  // Office only ever opens a throwaway copy. If it is stopped halfway, Office blacklists the file it had open, and that must never be the person's own.
  const tmp = tmpFile(path.extname(out)), copy = tmpFile(path.extname(file)), limit = AbortSignal.timeout(180000); let pid;
  await fsp.copyFile(file, copy); await fsp.chmod(copy, 0o666);
  // Stopping closes the Office copy we started, never the script first: Office would be left running with nobody to close it.
  let ended = false; const close = () => { ended = true; if (pid) try { process.kill(+pid); } catch {} };
  signal?.addEventListener('abort', close); limit.addEventListener('abort', close);
  try {
    signal?.throwIfAborted();
    await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', officeScript, '-In', copy, '-Out', tmp, '-To', to], { signal: null, onOut: (d) => { if (!pid && (pid = /PID=(\d+)/.exec(d)?.[1]) && ended) close(); } });
  } catch (e) {
    signal?.throwIfAborted();
    if (limit.aborted) throw new Friendly('Office took too long with this file. Try opening it there first.');
    if (/password|كلمة/i.test(e.full ?? '')) throw new Friendly(`${path.basename(file)} is locked with a password. Open it, remove the password, then try again.`);
    throw e;
  }
  finally { fsp.rm(copy, { force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {}); }
  signal?.throwIfAborted();
  await fsp.copyFile(tmp, out, fs.constants.COPYFILE_EXCL); await fsp.rm(tmp, { force: true });
  return out;
}

export async function toPdf(file, signal) {
  const kind = kindOf(file), out = outPath(file, '.pdf');
  if (officeApp[kind] && await hasOffice(kind)) return office(file, out, 'pdf', signal);
  if (officeApp[kind] && libre()) {
    const dir = await fsp.mkdtemp(tmpFile('-lo'));
    await run(libre(), ['--headless', '--convert-to', 'pdf', '--outdir', dir, file], { signal });
    await fsp.copyFile(path.join(dir, `${path.basename(file, path.extname(file))}.pdf`), out, fs.constants.COPYFILE_EXCL);
    return out;
  }
  if (/\.docx$/i.test(file)) {
    const { default: mammoth } = await import('mammoth');
    return htmlToPdf((await mammoth.convertToHtml({ path: file })).value, out);
  }
  if (kind === 'text' || kind === 'data') return htmlToPdf(await asHtml(file), out);
  throw new Friendly('This file needs Microsoft Office or LibreOffice (free) on this computer.');
}
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
async function asHtml(file) {
  const t = await readText(file, 4e6);
  if (/\.(md|markdown)$/i.test(file)) { const { marked } = await import('marked'); return marked.parse(t); }
  if (/\.html?$/i.test(file)) return t;
  return `<pre>${esc(t)}</pre>`;
}

/** Text from anything readable. Scanned PDFs fall back to reading the page pictures. */
export async function textOf(file, { signal, progress } = {}) {
  const k = kindOf(file);
  if (k === 'pdf') {
    const t = await pdfText(file, signal);
    if (t.replace(/\s/g, '').length > 20) return t;
    const parts = [];
    await drawPages(file, { scale: 2, max: 40 }, async (png, i, n) => { const p = tmpFile('.png'); await fsp.writeFile(p, png); goOn(); parts.push(await ocr(p)); await fsp.rm(p, { force: true }); progress?.(i / n, `Reading page ${i} of ${n}`); }, signal);
    return parts.join('\n\n');
  }
  if (k === 'image') { const p = tmpFile('.png'); await sharp(await jpegOf(file)).png().toFile(p); try { return await ocr(p); } finally { await fsp.rm(p, { force: true }); } }
  if (/\.docx$/i.test(file)) { const { default: m } = await import('mammoth'); return (await m.extractRawText({ path: file })).value.replace(/\n{3,}/g, '\n\n').trim(); }
  if (k === 'text' || k === 'data') return readText(file);
  if (officeApp[k]) { const p = await toPdf(file, signal); try { return await pdfText(p, signal); } finally { await fsp.rm(p, { force: true }); } }
  throw new Friendly(`There is no text to read in ${path.basename(file)}.`);
}

export async function drawPages(file, opts, each, signal) {
  // Pages arrive as messages, outside the job they belong to, so each one is tied back to it. After Stop no further page is touched, and the one being saved is finished first so it can be cleared away.
  const page = AsyncLocalStorage.bind((m) => { signal?.throwIfAborted(); goOn(); return each(Buffer.from(m.png), m.page, m.total); }); let chain = Promise.resolve();
  try { await drawPdf(file, opts, (m) => { chain = chain.then(() => page(m)); chain.catch(() => {}); }, signal); } catch (e) { await chain.catch(() => {}); throw e; }
  await chain;
}

/** "1-3, 5, last" to zero-based page numbers. */
export function parsePages(s, n) {
  const num = (x) => (/last|end/i.test(x) ? n : parseInt(x, 10)), out = [];
  for (const part of String(s).split(/[,;]|\band\b/i).map((x) => x.trim()).filter(Boolean)) {
    const [a, b = a] = part.split(/\s*(?:-|–|to)\s*/i).map(num);
    if (!(a >= 1 && b >= 1 && a <= n && b <= n)) throw new Friendly(`This PDF has ${n} page${n > 1 ? 's' : ''}. Try something like 1-3, 5.`);
    for (let i = a; a <= b ? i <= b : i >= b; i += a <= b ? 1 : -1) out.push(i - 1);
  }
  if (!out.length) throw new Friendly('Type the pages you want, like 1-3, 5.');
  return out;
}

async function shrinkPdf(file, { max, quality }, signal) {
  const doc = await load(file);
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    signal.throwIfAborted();
    if (!(obj instanceof PDFRawStream)) continue;
    const d = obj.dict, name = (k) => d.get(PDFName.of(k))?.toString();
    if (name('Subtype') !== '/Image' || name('Filter') !== '/DCTDecode' || d.get(PDFName.of('Decode'))) continue;
    const src = Buffer.from(obj.contents);
    if (src.length < 20000) continue;
    try {
      const meta = await sharp(src).metadata();
      if (meta.channels === 4) continue;
      const { data, info } = await sharp(src).resize(max, max, { fit: 'inside', withoutEnlargement: true }).toColourspace(meta.channels === 1 ? 'b-w' : 'srgb').jpeg({ quality, mozjpeg: true }).toBuffer({ resolveWithObject: true });
      if (data.length > src.length * 0.9 || info.channels !== meta.channels) continue;
      d.set(PDFName.of('Width'), PDFNumber.of(info.width)); d.set(PDFName.of('Height'), PDFNumber.of(info.height)); d.set(PDFName.of('Length'), PDFNumber.of(data.length));
      doc.context.assign(ref, PDFRawStream.of(d, data));
    } catch {}
  }
  const bytes = await doc.save({ useObjectStreams: true });
  if (bytes.length > fs.statSync(file).size * 0.97) return null;
  const out = outPath(file, '.pdf', 'small');
  await fsp.writeFile(out, bytes, { flag: 'wx' });
  return out;
}

const office3 = ['doc', 'sheet', 'slides'];
export default [
  { id: 'to-pdf', title: 'Turn into PDF', icon: 'file-text', kinds: [...office3, 'text', 'data'], many: true, rank: 100, words: 'convert export save pdf word excel powerpoint',
    run: async ({ files, signal, progress }) => { const o = []; for (const [i, f] of files.entries()) { progress(i / files.length, 'Making the PDF'); o.push(await toPdf(f, signal)); } return { files: o }; } },
  { id: 'pdf-merge', title: 'Join into one PDF', icon: 'combine', kinds: ['pdf', 'image', ...office3], min: 2, many: true, rank: 120, words: 'merge combine join together one',
    run: async ({ files, signal, progress }) => {
      const doc = await PDFDocument.create();
      for (const [i, f] of files.entries()) {
        progress(i / files.length, `Adding ${path.basename(f)}`);
        if (kindOf(f) === 'image') await addImagePage(doc, f);
        else { const tmp = kindOf(f) === 'pdf' ? null : await toPdf(f, signal); const s = await load(tmp ?? f); for (const p of await doc.copyPages(s, s.getPageIndices())) doc.addPage(p); if (tmp) await fsp.rm(tmp, { force: true }); }
      }
      return { files: [await save(doc, outPath(files[0], '.pdf', 'joined'))] };
    } },
  { id: 'pdf-small', title: 'Make smaller', icon: 'shrink', kinds: ['pdf'], many: true, rank: 95, words: 'compress reduce size smaller email',
    options: [{ label: 'Good for email', value: { max: 1500, quality: 62 } }, { label: 'As small as possible', value: { max: 900, quality: 42 } }, { label: 'Keep it sharp', value: { max: 2400, quality: 78 } }],
    run: async ({ files, opt, signal }) => { const o = []; for (const f of files) { const r = await shrinkPdf(f, opt, signal); if (r) o.push(r); } if (!o.length) return { note: 'Already as small as it gets. There are no large pictures inside to shrink.' }; return { files: o }; } },
  { id: 'pdf-pages', title: 'Keep some pages', icon: 'file-stack', kinds: ['pdf'], rank: 80, words: 'extract pages split select remove delete reorder', ask: 'Pages to keep, like 1-3, 5',
    run: async ({ files: [f], opt }) => { const s = await load(f), doc = await PDFDocument.create(); for (const p of await doc.copyPages(s, parsePages(opt, s.getPageCount()))) doc.addPage(p); return { files: [await save(doc, outPath(f, '.pdf', `pages ${String(opt).replace(/[^\w, -]/g, '').trim()}`))] }; } },
  { id: 'pdf-split', title: 'Split into single pages', icon: 'split', kinds: ['pdf'], rank: 60, words: 'separate each page burst',
    run: async ({ files: [f], progress }) => { const s = await load(f), o = []; const n = s.getPageCount(); for (let i = 0; i < n; i++) { const d = await PDFDocument.create(); d.addPage((await d.copyPages(s, [i]))[0]); o.push(await save(d, outPath(f, '.pdf', `page ${i + 1}`))); progress(i / n); } return { files: o }; } },
  { id: 'pdf-word', title: 'Turn into Word', icon: 'file-type', kinds: ['pdf'], rank: 78, words: 'docx edit editable convert document', 
    run: async ({ files: [f], signal, progress }) => { const { pdfToWord } = await import('../toword.js'), b = await pdfToWord(f, { signal, progress }), out = outPath(f, '.docx'); await fsp.writeFile(out, b, { flag: 'wx' }); return { files: [out] }; } },
  { id: 'pdf-images', title: 'Turn pages into pictures', icon: 'images', kinds: ['pdf'], rank: 65, words: 'jpg png image export convert',
    run: async ({ files: [f], signal, progress }) => { const o = []; await drawPages(f, { scale: 2 }, async (png, i, n) => { const p = outPath(f, '.png', n > 1 ? `page ${i}` : ''); await fsp.writeFile(p, png, { flag: 'wx' }); o.push(p); progress(i / n, `Page ${i} of ${n}`); }, signal); return { files: o }; } },
  { id: 'pdf-rotate', title: 'Rotate pages', icon: 'rotate-cw', kinds: ['pdf'], rank: 40, words: 'turn sideways', options: [{ label: 'Right', value: 90 }, { label: 'Upside down', value: 180 }, { label: 'Left', value: 270 }],
    run: async ({ files: [f], opt }) => { const d = await load(f); for (const p of d.getPages()) p.setRotation(degrees((p.getRotation().angle + opt) % 360)); return { files: [await save(d, outPath(f, '.pdf', 'rotated'))] }; } },
  { id: 'pdf-numbers', title: 'Add page numbers', icon: 'hash', kinds: ['pdf'], rank: 35, words: 'number footer',
    run: async ({ files: [f] }) => { const d = await load(f), font = await d.embedFont(StandardFonts.Helvetica), n = d.getPageCount(); d.getPages().forEach((p, i) => { const s = `${i + 1} of ${n}`; p.drawText(s, { x: (p.getWidth() - font.widthOfTextAtSize(s, 9)) / 2, y: 18, size: 9, font, color: rgb(0.3, 0.3, 0.3) }); }); return { files: [await save(d, outPath(f, '.pdf', 'numbered'))] }; } },
  { id: 'pdf-mark', title: 'Stamp a watermark', icon: 'stamp', kinds: ['pdf'], rank: 30, words: 'watermark draft confidential', ask: 'Words to stamp, like Draft',
    run: async ({ files: [f], opt }) => {
      const d = await load(f), font = await d.embedFont(StandardFonts.HelveticaBold);
      try { font.encodeText(opt); } catch { throw new Friendly('Watermarks can only use Latin letters for now.'); }
      for (const p of d.getPages()) { const { width: w, height: h } = p.getSize(), size = Math.min(90, (w * 0.95) / font.widthOfTextAtSize(opt, 1)), half = font.widthOfTextAtSize(opt, size) / 2 * Math.SQRT1_2; p.drawText(opt, { x: w / 2 - half, y: h / 2 - half, size, font, rotate: degrees(45), opacity: 0.16, color: rgb(0.2, 0.1, 0.3) }); }
      return { files: [await save(d, outPath(f, '.pdf', 'stamped'))] };
    } },
  { id: 'get-text', title: 'Copy the text out', icon: 'text-select', kinds: ['pdf', 'image', ...office3], rank: 70, words: 'extract ocr read text words scan recognise',
    run: async ({ files: [f], signal, progress }) => { const t = (await textOf(f, { signal, progress })).trim(); return t ? { text: t } : { note: 'No text found in there.' }; } },
  { id: 'csv-json', title: 'Switch between CSV and JSON', icon: 'braces', kinds: ['data'], rank: 70, words: 'convert table',
    run: async ({ files: [f] }) => {
      const t = await readText(f, 5e7);
      if (/\.json$/i.test(f)) {
        let rows; try { rows = JSON.parse(t); } catch { throw new Friendly('This JSON has a mistake in it, so it cannot be read.'); }
        if (!Array.isArray(rows)) rows = Object.values(rows).find(Array.isArray) ?? [rows];
        const keys = [...new Set(rows.flatMap((r) => Object.keys(r ?? {})))], q = (v) => { v = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
        const out = outPath(f, '.csv'); await fsp.writeFile(out, `\uFEFF${[keys.map(q).join(','), ...rows.map((r) => keys.map((k) => q(r?.[k])).join(','))].join('\r\n')}`, { flag: 'wx' }); return { files: [out] };
      }
      const [head, ...rows] = parseCsv(t, /\.tsv$/i.test(f) ? '\t' : undefined), out = outPath(f, '.json');
      await fsp.writeFile(out, JSON.stringify(rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? '']))), null, 2), { flag: 'wx' }); return { files: [out] };
    } },
];

export function parseCsv(t, sep) {
  const first = t.split('\n')[0];
  sep ??= [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = []; let row = [], v = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { v += '"'; i++; } else q = false; } else v += c; }
    else if (c === '"' && !v) q = true;
    else if (c === sep) { row.push(v); v = ''; }
    else if (c === '\n') { row.push(v.replace(/\r$/, '')); rows.push(row); row = []; v = ''; }
    else v += c;
  }
  if (v || row.length) { row.push(v); rows.push(row); }
  return rows.filter((r) => r.length > 1 || r[0]);
}

export async function addImagePage(doc, f) {
  const { data, info } = await sharp(await jpegOf(f)).rotate().flatten({ background: '#fff' }).jpeg({ quality: 88 }).toBuffer({ resolveWithObject: true });
  const img = await doc.embedJpg(data), wide = info.width > info.height, [W, H] = wide ? [842, 595] : [595, 842];
  const s = Math.min((W - 40) / info.width, (H - 40) / info.height), w = info.width * s, h = info.height * s;
  doc.addPage([W, H]).drawImage(img, { x: (W - w) / 2, y: (H - h) / 2, width: w, height: h });
}
export async function imagesToPdf(files, progress) {
  const doc = await PDFDocument.create();
  for (const [i, f] of files.entries()) { progress(i / files.length); await addImagePage(doc, f); }
  return save(doc, outPath(files[0], '.pdf'));
}
