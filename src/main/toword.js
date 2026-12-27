// PDF to an editable Word file. Reads where every word sits, then rebuilds headings, paragraphs, lists, tables and pictures.
import fsp from 'node:fs/promises';
import { AlignmentType, BorderStyle, Document, HeadingLevel, ImageRun, LevelFormat, Packer, Paragraph, SectionType, Table, TableCell, TableRow, TextRun, WidthType } from 'docx';
import { pdfLayout } from './pages.js';
import { ocr } from './host.js';
import { tmpFile, Friendly } from './util.js';

const BULLET = /^\s*([•●◦▪■‣·∙○–-])\s+/, NUMBER = /^\s*(\(?\d{1,3}[.)]|\(?[a-z][.)])\s+/i;
const clean = (s) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '');
/** "ABCDEF+SegoeUI-Bold" to "Segoe UI". Word picks a close match if the font is not installed. */
const KNOWN = { segoeui: 'Segoe UI', arial: 'Arial', arialmt: 'Arial', helvetica: 'Arial', helveticaneue: 'Arial', timesnewroman: 'Times New Roman', timesnewromanps: 'Times New Roman', timesnewromanpsmt: 'Times New Roman', times: 'Times New Roman', timesroman: 'Times New Roman', courier: 'Courier New', couriernew: 'Courier New', couriernewpsmt: 'Courier New', calibri: 'Calibri', calibrilight: 'Calibri Light', cambria: 'Cambria', georgia: 'Georgia', verdana: 'Verdana', tahoma: 'Tahoma', consolas: 'Consolas', aptos: 'Aptos', garamond: 'Garamond', trebuchetms: 'Trebuchet MS', simplifiedarabic: 'Simplified Arabic', traditionalarabic: 'Traditional Arabic', sakkalmajalla: 'Sakkal Majalla' };
const family = (w) => KNOWN[(w.font ?? '').replace(/(PS)?MT$/, '').split(/[-,]/)[0].replace(/(Bold|Italic|Oblique|Regular|Semibold|Black)+$/i, '').replace(/[\s_]/g, '').toLowerCase()] ?? (w.mono ? 'Consolas' : undefined);
const median = (a) => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1] ?? 0; };

/** Words on one baseline, split into pieces wherever there is a wide gap. */
function linesOf(words) {
  const rows = [];
  for (const w of [...words].sort((a, b) => a.y - b.y || a.x - b.x)) { const r = rows.findLast((q) => Math.abs(q.y - w.y) < Math.min(q.size, w.size) * 0.45); if (r) { r.words.push(w); r.size = Math.max(r.size, w.size); } else rows.push({ y: w.y, size: w.size, words: [w] }); }
  const out = [];
  for (const r of rows) {
    const real = r.words.filter((w) => w.s.trim()); if (!real.length) continue;
    const pieces = []; let p = null;
    for (const w of r.words.sort((a, b) => a.x - b.x)) {
      if (!w.s.trim()) continue;
      const gap = p ? w.x - p.x1 : 0;
      if (!p || gap > r.size * 1.6) pieces.push((p = { x0: w.x, x1: w.x + w.w, words: [w] })); else { if (gap > r.size * 0.16) p.words.push({ ...w, s: ' ', w: 0 }); p.words.push(w); p.x1 = Math.max(p.x1, w.x + w.w); }
    }
    for (const q of pieces) { const c = q.words.filter((w) => w.s.trim()), n = c.filter((w) => w.rtl).length; q.rtl = n > c.length / 2; if (q.rtl) q.words.reverse(); q.text = q.words.map((w) => w.s).join(''); }
    out.push({ y: r.y, size: median(real.map((w) => w.size)), pieces, x0: pieces[0].x0, x1: pieces.at(-1).x1 });
  }
  return out;
}

/** Splits a page into left and right when text clearly runs in two columns. */
function columns(words, width) {
  const w = words.filter((q) => q.s.trim()); if (w.length < 30) return [{ words }];
  let best = null;
  for (let x = width * 0.35; x <= width * 0.65; x += 3) { const cross = w.filter((q) => q.x < x - 3 && q.x + q.w > x + 3); if (!best || cross.length < best.cross.length) best = { x, cross }; }
  if (best.cross.length > w.length * 0.06) return [{ words }];
  const left = words.filter((q) => q.x + q.w <= best.x + 3 && !best.cross.includes(q)), right = words.filter((q) => q.x >= best.x - 3 && !best.cross.includes(q)), L = linesOf(left), R = linesOf(right);
  const wide = (l) => median(l.map((q) => q.x1 - q.x0)) > width * 0.24;
  if (L.length < 8 || R.length < 8 || !wide(L) || !wide(R)) return [{ words }];
  // Anything that spans both columns, such as a title, stays in its place above or below them.
  const top = Math.min(L[0].y, R[0].y), above = best.cross.filter((q) => q.y <= top + 2), below = best.cross.filter((q) => q.y > top + 2), rtl = w.filter((q) => q.rtl).length > w.length / 2;
  const [a, b, wa, wb] = rtl ? [R, L, right, left] : [L, R, left, right], ax = Math.min(...a.map((l) => l.x0)), bx = Math.min(...b.map((l) => l.x0)), step = median(a.slice(1).map((l, i) => l.y - a[i].y)), dy = a.at(-1).y + step - b[0].y;
  const flow = [...wa, ...wb.map((q) => ({ ...q, x: q.x - bx + ax, y: q.y + dy }))];
  return [{ words: above }, { words: flow, cols: 2, gap: Math.max(12, Math.min(...R.map((l) => l.x0)) - Math.max(...L.map((l) => l.x1))) }, { words: below }].filter((g) => g.words.length);
}

/** Rows whose pieces start at the same places, one under another. */
function tableAt(lines, i) {
  const rows = [lines[i]]; let cols = lines[i].pieces.length; if (cols < 2) return null;
  for (let j = i + 1; j < lines.length; j++) { const l = lines[j]; if (l.y - rows.at(-1).y > Math.max(l.size, rows.at(-1).size) * 3.4) break; const fits = l.pieces.length >= 2 || (rows.length > 1 && l.pieces.length === 1 && l.x0 > lines[i].pieces[0].x1); if (!fits) break; rows.push(l); cols = Math.max(cols, l.pieces.length); }
  const full = rows.filter((r) => r.pieces.length === cols); if (rows.length < 2 || full.length < Math.max(2, rows.length * 0.5)) return null;
  // Columns are the ranges that pieces share. If ranges run into each other this is not a table.
  const ranges = Array.from({ length: cols }, (_, c) => [Math.min(...full.map((r) => r.pieces[c].x0)), Math.max(...full.map((r) => r.pieces[c].x1))]);
  if (ranges.some((r, c) => c && r[0] < ranges[c - 1][1] - 1)) return null;
  const cells = rows.map((r) => { const o = Array.from({ length: cols }, () => null); for (const p of r.pieces) { const mid = (p.x0 + p.x1) / 2, c = ranges.reduce((b, q, k) => (Math.abs((q[0] + q[1]) / 2 - mid) < Math.abs((ranges[b][0] + ranges[b][1]) / 2 - mid) ? k : b), 0); o[c] = o[c] ? { ...o[c], words: [...o[c].words, { ...p.words[0], s: ' ' }, ...p.words] } : p; } return { cells: o, size: r.size }; });
  return { rows: cells, ranges, count: rows.length, rtl: full.filter((r) => r.pieces.some((p) => p.rtl)).length > full.length / 2 };
}

const runs = (words, size) => {
  const o = [];
  for (const w of words) { const s = clean(w.s), l = o.at(-1), z = Math.max(12, Math.round((size ?? w.size) * 2)); if (!s) continue; if (l && (s === ' ' || (l.bold === w.bold && l.italics === w.italic && l.rightToLeft === w.rtl && l.font === family(w)))) l.text += s; else o.push({ text: s, bold: w.bold, italics: w.italic, rightToLeft: w.rtl, font: family(w), size: z }); }
  return o.map((r) => new TextRun({ ...r, sizeComplexScript: r.size, boldComplexScript: r.bold, italicsComplexScript: r.italics }));
};

export async function pdfToWord(file, { signal, progress } = {}) {
  const pages = [];
  await pdfLayout(file, (p) => { pages.push(p); progress?.((p.page / p.total) * 0.7, `Reading page ${p.page} of ${p.total}`); }, signal);
  const all = pages.flatMap((p) => p.words).filter((w) => w.s.trim());
  // Body size is the size most letters have. Clearly larger sizes become headings, biggest first.
  const tally = new Map(); for (const w of all) { const k = Math.round(w.size * 2) / 2; tally.set(k, (tally.get(k) ?? 0) + w.s.length); }
  const body = [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 11, heads = [...tally.keys()].filter((s) => s >= body * 1.18).sort((a, b) => b - a), level = (s) => { const i = heads.findIndex((h) => Math.abs(h - s) < 0.6); return i < 0 ? null : [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3][Math.min(i, 2)]; };
  const sections = [];
  for (const [n, p] of pages.entries()) {
    signal?.throwIfAborted(); progress?.(0.7 + (n / pages.length) * 0.28, 'Building the document');
    const words = p.words.filter((w) => w.s.trim() || w.w), blocks = [], parts = [], seen = words.filter((w) => w.s.trim());
    const x0 = Math.min(p.width * 0.18, ...seen.map((w) => w.x)), x1 = Math.max(p.width * 0.82, ...seen.map((w) => w.x + w.w)), y0 = Math.min(p.height * 0.12, ...seen.map((w) => w.y - w.size), ...p.pics.map((q) => q.y)), room = x1 - x0;
    if (!seen.length && p.pics.length) {
      // A scanned page: keep the picture and add the words read from it underneath.
      const big = p.pics.reduce((a, b) => (a.w * a.h > b.w * b.h ? a : b)), t = tmpFile('.png'); await fsp.writeFile(t, big.png); let text = ''; try { text = await ocr(t); } catch {} await fsp.rm(t, { force: true });
      for (const l of clean(text).split(/\n+/).filter(Boolean)) { const rtl = /[\u0590-\u08FF]/.test(l); blocks.push({ y: big.y + 1, node: new Paragraph({ bidirectional: rtl, children: [new TextRun({ text: l, rightToLeft: rtl })] }) }); }
    }
    let base = 0;
    for (const { words: group, cols, gap: gutter } of columns(words, p.width)) {
      const lines = linesOf(group), from = blocks.length; if (!lines.length) continue;
      const gx0 = Math.min(...lines.map((l) => l.x0)), gx1 = Math.max(...lines.map((l) => l.x1)), gw = gx1 - gx0;
      for (let i = 0; i < lines.length;) {
        const l = lines[i], table = tableAt(lines, i);
        if (table) {
          const total = room * 20, edge = table.ranges.map((r, c) => (c ? (table.ranges[c - 1][1] + r[0]) / 2 : gx0)), wd = edge.map((e, c) => Math.max(300, Math.round((((edge[c + 1] ?? gx1) - e) / gw) * total))), line = { style: BorderStyle.SINGLE, size: 4, color: 'BFBFC4' };
          blocks.push({ y: base + l.y, node: new Table({ columnWidths: wd, visuallyRightToLeft: table.rtl, width: { size: wd.reduce((a, b) => a + b, 0), type: WidthType.DXA }, borders: { top: line, bottom: line, left: line, right: line, insideHorizontal: line, insideVertical: line }, rows: table.rows.map((r) => new TableRow({ children: (table.rtl ? [...r.cells].reverse() : r.cells).map((c, k) => new TableCell({ width: { size: (table.rtl ? [...wd].reverse() : wd)[k], type: WidthType.DXA }, margins: { top: 50, bottom: 50, left: 90, right: 90 }, children: [new Paragraph({ bidirectional: table.rtl || !!c?.rtl, children: c ? runs(c.words, r.size) : [] })] })) })) }) }, { y: base + l.y, node: new Paragraph({ spacing: { after: 60 }, children: [] }) });
          i += table.count; continue;
        }
        const text = l.pieces.map((q) => q.text).join(' '), rtl = l.pieces.filter((q) => q.rtl).length > l.pieces.length / 2, joined = (q) => (rtl ? [...q.pieces].reverse() : q.pieces).flatMap((z, k) => (k ? [{ ...z.words[0], s: '  ' }, ...z.words] : z.words)), h = level(l.size), mark = BULLET.exec(text), num = NUMBER.exec(text);
        let ws = joined(l), j = i + 1, prev = l;
        // The next line belongs to this paragraph if the size matches, the spacing is normal and this line ran to the edge.
        while (j < lines.length) {
          const q = lines[j], qt = q.pieces.map((z) => z.text).join(' '), ended = rtl ? prev.x0 > gx0 + gw * 0.16 : prev.x1 < gx1 - gw * 0.16;
          if (q.pieces.length > 1 || Math.abs(q.size - l.size) > 0.7 || q.y - prev.y > l.size * 1.75 || BULLET.test(qt) || NUMBER.test(qt) || (ended && !(h && !/[.:!?]$/.test(text))) || (!mark && !num && !rtl && q.x0 > gx0 + l.size * 1.2 && prev.x0 <= gx0 + 2)) break;
          if (h && ended) break;
          const last = ws.at(-1); ws = /\p{L}-$/u.test(last.s) && /^\p{Ll}/u.test(qt) ? [...ws.slice(0, -1), { ...last, s: last.s.slice(0, -1) }, ...joined(q)] : [...ws, { ...last, s: ' ' }, ...joined(q)]; prev = q; j++;
        }
        const inner = lines.slice(i, j - 1), even = inner.length > 2 && (rtl ? Math.max(...inner.map((q) => q.x0)) - Math.min(...inner.map((q) => q.x0)) : Math.max(...inner.map((q) => q.x1)) - Math.min(...inner.map((q) => q.x1))) < 1.6;
        const mid = (l.x0 + l.x1) / 2, centred = j === i + 1 && Math.abs(mid - p.width / 2) < 6 && l.x0 > x0 + room * 0.08, right = !rtl && j === i + 1 && !centred && l.x0 > x0 + room * 0.55 && Math.abs(l.x1 - x1) < 4, gap = lines[j] ? Math.max(0, lines[j].y - prev.y - Math.max(l.size, lines[j].size) * 1.25) : 0;
        if (mark) { let cut = mark[0].length; ws = ws.flatMap((w) => { if (!cut) return [w]; const k = Math.min(cut, w.s.length); cut -= k; return w.s.length > k ? [{ ...w, s: w.s.slice(k) }] : []; }); if (ws[0]) ws[0] = { ...ws[0], s: ws[0].s.trimStart() }; }
        const indent = !mark && !centred && !right && !rtl ? Math.max(0, Math.min(room * 0.5, l.x0 - (cols ? gx0 : x0))) : 0;
        blocks.push({ y: base + l.y, node: new Paragraph({ heading: h ?? undefined, bidirectional: rtl, alignment: centred ? AlignmentType.CENTER : right ? AlignmentType.RIGHT : even ? AlignmentType.JUSTIFIED : undefined, numbering: mark ? { reference: 'dots', level: Math.min(2, Math.max(0, Math.floor((rtl ? gx1 - l.x1 : l.x0 - gx0) / 30))) } : undefined, indent: indent > 5 ? { left: Math.round(indent * 20) } : undefined, spacing: { before: 0, after: Math.min(480, Math.round(gap * 20)), line: 264 }, keepNext: !!h, children: runs(ws) }) });
        i = j;
      }
      parts.push({ from, cols, gutter }); base += 100000;   // keeps column order when pictures are slotted in
    }
    const single = base <= 100000;
    for (const q of p.pics) {
      if (seen.length && q.w * q.h > p.width * p.height * 0.85) continue;   // a full-page background behind real text
      const k = Math.min(1, room / q.w, (p.height * 0.8) / q.h), node = new Paragraph({ alignment: Math.abs(q.x + q.w / 2 - p.width / 2) < 12 ? AlignmentType.CENTER : undefined, spacing: { after: 100 }, children: [new ImageRun({ type: 'png', data: Buffer.from(q.png), transformation: { width: Math.round(q.w * k * 96 / 72), height: Math.round(q.h * k * 96 / 72) } })] });
      const at = single ? blocks.findIndex((b) => b.y > q.y + q.h * 0.5) : -1; at < 0 ? blocks.push({ y: q.y, node }) : blocks.splice(at, 0, { y: q.y, node });
    }
    const tw = (v) => Math.round(v * 20), m = (v) => Math.round(Math.max(20, v) * 20);
    const page = { size: { width: tw(p.width), height: tw(p.height) }, margin: { left: m(x0), right: m(p.width - x1), top: m(y0), bottom: 560, header: 280, footer: 280 } };
    if (!parts.some((q) => q.cols)) sections.push({ properties: { type: SectionType.NEXT_PAGE, page }, children: blocks.length ? blocks.map((b) => b.node) : [new Paragraph({})] });
    else parts.forEach((q, k) => { const own = blocks.slice(q.from, parts[k + 1]?.from).map((b) => b.node); if (own.length) sections.push({ properties: { type: k ? SectionType.CONTINUOUS : SectionType.NEXT_PAGE, page, ...(q.cols ? { column: { count: q.cols, space: tw(q.gutter), equalWidth: true } } : {}) }, children: own }); if (q.cols && !parts[k + 1]) sections.push({ properties: { type: SectionType.CONTINUOUS, page }, children: [new Paragraph({ spacing: { before: 0, after: 0, line: 20, lineRule: 'exact' }, children: [new TextRun({ text: '', size: 2 })] })] }); });   // Word only evens out columns when another section follows
  }
  if (!all.length && !pages.some((p) => p.pics.length)) throw new Friendly('This PDF has no text or pictures to put in a Word file.');
  const serif = all.filter((w) => w.serif).length > all.length / 2, votes = new Map(), font = (() => { for (const w of all) { const n = family(w); if (n) votes.set(n, (votes.get(n) ?? 0) + w.s.length); } return [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? (serif ? 'Times New Roman' : 'Calibri'); })(), plain = (size) => ({ run: { font, color: '1D1D1F', size: Math.round(size * 2) }, paragraph: {} });
  return Packer.toBuffer(new Document({ creator: 'Mote', numbering: { config: [{ reference: 'dots', levels: ['\u2022', '\u25E6', '\u2013'].map((text, level) => ({ level, format: LevelFormat.BULLET, text, alignment: AlignmentType.LEFT, style: { run: { font: 'Arial' }, paragraph: { indent: { left: 500 + level * 400, hanging: 280 } } } })) }] }, styles: { default: { document: { run: { font, size: Math.round(body * 2) } }, heading1: plain(heads[0] ?? 20), heading2: plain(heads[1] ?? 16), heading3: plain(heads[2] ?? 13) } }, sections }));
}
