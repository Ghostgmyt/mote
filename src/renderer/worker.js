import * as pdfjs from '../../node_modules/pdfjs-dist/build/pdf.mjs';
const base = new URL('../../node_modules/pdfjs-dist/', import.meta.url).href;
pdfjs.GlobalWorkerOptions.workerSrc = `${base}build/pdf.worker.mjs`;
const stopped = new Set();

const get = (store, name) => new Promise((r) => { const t = setTimeout(() => r(null), 4000); store.get(name, (v) => { clearTimeout(t); r(v); }); });
const times = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
/** Words with their place, size and style, and the pictures, for rebuilding a page as an editable document. */
async function layout(page) {
  const v = page.getViewport({ scale: 1 }), ops = await page.getOperatorList(), tc = await page.getTextContent({ disableNormalization: false }), fonts = {}, words = [], pics = [];
  for (const t of tc.items) {
    if (!t.str) continue;
    if (!(t.fontName in fonts)) { const f = await get(page.commonObjs, t.fontName), n = f?.name ?? ''; fonts[t.fontName] = { font: n.replace(/^[A-Z]{6}\+/, ''), bold: !!(f?.bold || f?.black || /bold|black|heavy|semibold|demi/i.test(n)), italic: !!(f?.italic || /italic|oblique/i.test(n)), mono: !!f?.isMonospace || /courier|consol|mono/i.test(n), serif: !!f?.isSerifFont }; }
    const m = times(v.transform, t.transform), size = Math.hypot(m[2], m[3]) || t.height, angle = Math.atan2(m[1], m[0]);
    if (Math.abs(angle) > 0.2) continue;   // slanted text is almost always a watermark
    words.push({ s: t.str, x: m[4], y: m[5], w: t.width, size, rtl: t.dir === 'rtl', ...fonts[t.fontName] });
  }
  let ctm = v.transform; const stack = [], O = pdfjs.OPS, dots = [];
  for (let i = 0; i < ops.fnArray.length; i++) {
    const f = ops.fnArray[i], a = ops.argsArray[i];
    if (f === O.save) stack.push(ctm); else if (f === O.restore) ctm = stack.pop() ?? ctm; else if (f === O.transform) ctm = times(ctm, a);
    else if (f === O.paintFormXObjectBegin) { stack.push(ctm); if (a?.[0]) ctm = times(ctm, a[0]); } else if (f === O.paintFormXObjectEnd) ctm = stack.pop() ?? ctm;
    else if (f === O.constructPath && a?.[2]?.length === 4 && dots.length < 3000) {
      // Many programs draw list bullets as small shapes. Remember where they are.
      const [p, q, r, s] = a[2], c = [[p, q], [r, s]].map(([x, y]) => [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]]), w = Math.abs(c[1][0] - c[0][0]), h = Math.abs(c[1][1] - c[0][1]);
      if (w > 1.4 && w < 8 && h > 1.4 && h < 8 && Math.abs(w - h) < 1.2) dots.push({ x: Math.min(c[0][0], c[1][0]), y: (c[0][1] + c[1][1]) / 2, w });
    }
    else if ((f === O.paintImageXObject || f === O.paintInlineImageXObject) && pics.length < 60) {
      const im = f === O.paintInlineImageXObject ? a[0] : await get(a[0].startsWith('g_') ? page.commonObjs : page.objs, a[0]); if (!im) continue;
      const w = Math.hypot(ctm[0], ctm[1]), h = Math.hypot(ctm[2], ctm[3]), x = Math.min(ctm[4], ctm[4] + ctm[0] + ctm[2]), y = Math.min(ctm[5], ctm[5] + ctm[1] + ctm[3]);
      if (w < 14 || h < 14) continue;
      const k = Math.min(1, 2200 / Math.max(im.width, im.height)), c = new OffscreenCanvas(Math.max(1, Math.round(im.width * k)), Math.max(1, Math.round(im.height * k))), g = c.getContext('2d');
      if (im.bitmap) g.drawImage(im.bitmap, 0, 0, c.width, c.height);
      else if (im.data) { const px = new Uint8ClampedArray(im.width * im.height * 4), d = im.data; if (d.length === px.length) px.set(d); else if (d.length === im.width * im.height * 3) for (let p = 0, q = 0; q < px.length; p += 3, q += 4) { px[q] = d[p]; px[q + 1] = d[p + 1]; px[q + 2] = d[p + 2]; px[q + 3] = 255; } else continue; const t = new OffscreenCanvas(im.width, im.height); t.getContext('2d').putImageData(new ImageData(px, im.width, im.height), 0, 0); g.drawImage(t, 0, 0, c.width, c.height); }
      else continue;
      pics.push({ x, y, w, h, png: new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer()) });
    }
  }
  for (const d of dots) {
    const near = (t) => t.s.trim() && d.y < t.y && d.y > t.y - t.size * 0.75, own = words.filter(near);
    const after = own.filter((t) => { const g = t.x - (d.x + d.w); return !t.rtl && g > 1 && g < t.size * 1.55; })[0], before = own.filter((t) => { const g = d.x - (t.x + t.w); return t.rtl && g > 1 && g < t.size * 1.55; })[0], t = after ?? before;
    // A real bullet starts its line: nothing sits on its outer side.
    if (t && !own.some((o) => (after ? o.x + o.w <= d.x + 1 && o.x + o.w > d.x - 60 : o.x >= d.x + d.w - 1 && o.x < d.x + 60)) && !words.some((o) => o.dot && Math.abs(o.x - d.x) < 2 && Math.abs(o.y - t.y) < 2)) words.push({ ...t, s: '\u2022', x: d.x, w: d.w, dot: true, bold: false, italic: false });
  }
  return { width: v.width, height: v.height, words, pics };
}
jobs.onStop((id) => stopped.add(id));
jobs.on(async (m) => {
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: m.data, isEvalSupported: false, fontExtraProperties: m.task === 'layout', enableXfa: false, cMapUrl: `${base}cmaps/`, cMapPacked: true, standardFontDataUrl: `${base}standard_fonts/`, wasmUrl: `${base}wasm/` }).promise;
    const total = Math.min(doc.numPages, m.max ?? 500), parts = [];
    for (let i = 1; i <= total && !stopped.has(m.id); i++) {
      const page = await doc.getPage(i);
      if (m.task === 'layout') { jobs.reply({ id: m.id, page: i, total, ...(await layout(page)) }); page.cleanup(); continue; }
      if (m.task === 'text') {
        let y = null, line = '';
        for (const t of (await page.getTextContent()).items) { const ny = t.transform[5]; if (y != null && Math.abs(ny - y) > 2 && line && !line.endsWith('\n')) line += '\n'; line += t.str; if (t.hasEOL) line += '\n'; if (t.str) y = ny; }
        parts.push(line.trim());
      } else {
        const v0 = page.getViewport({ scale: 1 }), v = page.getViewport({ scale: Math.min(m.scale, 5000 / Math.max(v0.width, v0.height)) }), c = new OffscreenCanvas(Math.ceil(v.width), Math.ceil(v.height));
        await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: v, background: '#fff' }).promise;
        jobs.reply({ id: m.id, page: i, total, png: new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer()) });
      }
      page.cleanup();
    }
    jobs.reply({ id: m.id, value: parts.join('\n\n') });
  } catch (e) { jobs.reply({ id: m.id, error: e.message }); } finally { stopped.delete(m.id); doc?.destroy(); }
});
