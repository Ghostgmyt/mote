import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { clipboard, ClipboardItem } from 'electron';
import { Friendly, outPath, tmpFile, run, ffmpegPath, kindOf } from '../util.js';
import { model3 } from '../ai.js';

// Without this, sharp keeps files open on Windows and people could not move or delete their own pictures.
sharp.cache(false);

/** A path or buffer that sharp can open, whatever the picture format. */
export async function jpegOf(f) {
  const e = path.extname(f).toLowerCase();
  if (e === '.heic' || e === '.heif') { const { default: heic } = await import('heic-convert'); return Buffer.from(await heic({ buffer: await fsp.readFile(f), format: 'JPEG', quality: 0.95 })); }
  if (e === '.bmp' || e === '.ico') { const p = tmpFile('.png'); await run(ffmpegPath(), ['-v', 'error', '-nostdin', '-i', f, '-frames:v', '1', p]); const b = await fsp.readFile(p); await fsp.rm(p, { force: true }); return b; }
  return f;
}
const open = async (f, o) => { try { const s = sharp(await jpegOf(f), o); await s.metadata(); return s.rotate(); } catch { throw new Friendly(`${path.basename(f)} could not be opened as a picture.`); } };
const each = (fn) => async (c) => { const o = []; for (const [i, f] of c.files.entries()) { c.signal.throwIfAborted(); c.progress(i / c.files.length); const r = await fn(f, c); if (r) o.push(r); } return o.length ? { files: o } : { note: 'Already as small as it gets.' }; };
const enc = { jpg: (s) => s.flatten({ background: '#fff' }).jpeg({ quality: 90, mozjpeg: true }), png: (s) => s.png(), webp: (s) => s.webp({ quality: 86 }), avif: (s) => s.avif({ quality: 60 }) };
const same = (f) => { const e = path.extname(f).slice(1).toLowerCase(); return e === 'png' ? 'png' : e === 'webp' ? 'webp' : e === 'avif' ? 'avif' : 'jpg'; };

export async function qrIn(f) {
  const { default: jsQR } = await import('jsqr');
  for (const w of [1000, 1800, 500]) {
    const { data, info } = await (await open(f)).ensureAlpha().resize(w, w, { fit: 'inside' }).raw().toBuffer({ resolveWithObject: true });
    const r = jsQR(new Uint8ClampedArray(data), info.width, info.height);
    if (r?.data) return r.data;
  }
  return null;
}
async function ico(f, out) {
  const sizes = [16, 32, 48, 256], pngs = [];
  for (const s of sizes) pngs.push(await (await open(f)).resize(s, s, { fit: 'contain', background: '#0000' }).png().toBuffer());
  const h = Buffer.alloc(6 + 16 * sizes.length); h.writeUInt16LE(1, 2); h.writeUInt16LE(sizes.length, 4);
  let at = h.length;
  sizes.forEach((s, i) => { const o = 6 + i * 16; h[o] = h[o + 1] = s % 256; h.writeUInt16LE(1, o + 4); h.writeUInt16LE(32, o + 6); h.writeUInt32LE(pngs[i].length, o + 8); h.writeUInt32LE(at, o + 12); at += pngs[i].length; });
  await fsp.writeFile(out, Buffer.concat([h, ...pngs]), { flag: 'wx' }); return out;
}

export default [
  { id: 'img-convert', title: 'Change format', icon: 'replace', kinds: ['image'], many: true, rank: 90, words: 'convert jpg jpeg png webp avif heic save as icon ico',
    options: [{ label: 'JPG', value: 'jpg' }, { label: 'PNG', value: 'png' }, { label: 'WebP', value: 'webp' }, { label: 'AVIF', value: 'avif' }, { label: 'Windows icon', value: 'ico' }],
    run: each(async (f, { opt }) => { const out = outPath(f, `.${opt}`); if (opt === 'ico') return ico(f, out); await enc[opt](await open(f)).toFile(out); return out; }) },
  { id: 'img-small', title: 'Make smaller', icon: 'shrink', kinds: ['image'], many: true, rank: 92, words: 'compress reduce size smaller email upload',
    run: each(async (f) => { const fmt = same(f), out = outPath(f, `.${fmt}`, 'small'); const s = (await open(f)).resize(2400, 2400, { fit: 'inside', withoutEnlargement: true }); const b = await (fmt === 'png' ? s.png({ palette: true, quality: 82, effort: 8 }) : fmt === 'webp' ? s.webp({ quality: 74 }) : fmt === 'avif' ? s.avif({ quality: 50 }) : s.flatten({ background: '#fff' }).jpeg({ quality: 74, mozjpeg: true })).toBuffer(); if (b.length > fs.statSync(f).size * 0.97) return null; await fsp.writeFile(out, b, { flag: 'wx' }); return out; }) },
  { id: 'img-cutout', title: 'Remove the background', icon: 'scissors', kinds: ['image'], many: true, rank: 94, words: 'background cut out transparent isolate subject bg',
    options: [{ label: 'Quick', value: 'quick' }, { label: 'Finest edges, slower', value: 'fine' }],
    run: async (c) => { const o = []; let fell = false; for (const f of c.files) { const src = tmpFile('.png'); await (await open(f)).toFile(src); try { const r = await model3('cutout', { file: src, out: outPath(f, '.png', 'cut out'), quality: c.opt }, c); o.push(r.out); fell ||= r.fell; } finally { await fsp.rm(src, { force: true }); } } return { files: o, ...(fell && { note: 'There was not enough free memory for the finest mode, so the quick one was used.' }) }; } },
  { id: 'img-resize', title: 'Resize', icon: 'scaling', kinds: ['image'], many: true, rank: 85, words: 'size dimensions width height pixels scale instagram',
    options: [{ label: 'Half the size', value: '50%' }, { label: 'Square post, 1080 × 1080', value: '1080x1080' }, { label: 'Story, 1080 × 1920', value: '1080x1920' }, { label: 'Full HD, 1920 wide', value: '1920' }], ask: 'Or type a size, like 800 or 800x600',
    run: each(async (f, { opt }) => {
      const s = await open(f), m = /^\s*(\d+(?:\.\d+)?)\s*(%|(?:x|×|by)\s*(\d+))?\s*(?:px)?\s*$/i.exec(opt); if (!m) throw new Friendly('Type a size like 800, 800x600 or 50%.');
      let w = Math.round(+m[1]), h = m[3] ? +m[3] : null;
      if (m[2] === '%') { const { info } = await s.clone().toBuffer({ resolveWithObject: true }); w = Math.round(info.width * m[1] / 100); }
      if (w < 1 || w > 16000 || h > 16000) throw new Friendly('Pick a size between 1 and 16000 pixels.');
      const fmt = same(f), out = outPath(f, `.${fmt}`, h ? `${w}x${h}` : `${w} wide`); await enc[fmt](s.resize(w, h, { fit: 'cover', position: 'attention' })).toFile(out); return out;
    }) },
  { id: 'img-pdf', title: 'Turn into PDF', icon: 'file-text', kinds: ['image'], many: true, rank: 75, words: 'convert document pdf', run: async ({ files, progress }) => ({ files: [await (await import('./documents.js')).imagesToPdf(files, progress)] }) },
  { id: 'img-crop', title: 'Crop to a shape', icon: 'crop', kinds: ['image'], many: true, rank: 60, words: 'circle square round avatar profile', options: [{ label: 'Circle', value: 'circle' }, { label: 'Square', value: 'square' }, { label: 'Rounded corners', value: 'round' }],
    run: each(async (f, { opt }) => {
      let b = await (await open(f)).png().toBuffer({ resolveWithObject: true }); let { width: w, height: h } = b.info;
      if (opt !== 'round') { w = h = Math.min(w, h); }
      const r = opt === 'circle' ? w / 2 : opt === 'round' ? Math.min(w, h) * 0.08 : 0, out = outPath(f, '.png', opt === 'round' ? 'rounded' : opt);
      const img = sharp(b.data).resize(w, h, { fit: 'cover', position: 'attention' }); if (r) img.ensureAlpha().composite([{ input: Buffer.from(`<svg width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${r}"/></svg>`), blend: 'dest-in' }]);
      await img.png().toFile(out); return out;
    }) },
  { id: 'img-rotate', title: 'Rotate or flip', icon: 'rotate-cw', kinds: ['image'], many: true, rank: 50, words: 'turn mirror sideways', options: [{ label: 'Right', value: 90 }, { label: 'Left', value: 270 }, { label: 'Upside down', value: 180 }, { label: 'Mirror', value: 'flip' }],
    run: each(async (f, { opt }) => { const fmt = same(f), out = outPath(f, `.${fmt}`, 'turned'), b = await (await open(f)).toBuffer(); await enc[fmt](opt === 'flip' ? sharp(b).flop() : sharp(b).rotate(opt)).toFile(out); return out; }) },
  { id: 'img-clean', title: 'Remove location and camera info', icon: 'shield-check', kinds: ['image'], many: true, rank: 45, words: 'privacy metadata exif gps strip', run: each(async (f) => { const fmt = same(f), out = outPath(f, `.${fmt}`, 'clean'); await enc[fmt](await open(f)).toFile(out); return out; }) },
  { id: 'img-grey', title: 'Make black and white', icon: 'contrast', kinds: ['image'], many: true, rank: 30, words: 'grayscale greyscale monochrome', run: each(async (f) => { const fmt = same(f), out = outPath(f, `.${fmt}`, 'black and white'); await enc[fmt]((await open(f)).grayscale()).toFile(out); return out; }) },
  { id: 'img-side', title: 'Put side by side', icon: 'columns-2', kinds: ['image'], min: 2, many: true, rank: 70, words: 'collage join combine before after stitch',
    run: async ({ files }) => { if (files.length > 12) throw new Friendly('Up to 12 pictures fit side by side.'); const parts = []; let x = 0; for (const f of files) { const { data, info } = await (await open(f)).resize({ height: 1000 }).png().toBuffer({ resolveWithObject: true }); parts.push({ input: data, left: x, top: 0 }); x += info.width + 16; } const out = outPath(files[0], '.png', 'side by side'); await sharp({ create: { width: x - 16, height: 1000, channels: 4, background: '#fff' } }).composite(parts).png().toFile(out); return { files: [out] }; } },
  { id: 'img-qr', title: 'Read the QR code', icon: 'scan-qr-code', kinds: ['image'], rank: 40, words: 'scan qr code link', run: async ({ files: [f] }) => { const t = await qrIn(f); return t ? { text: t } : { note: 'No QR code found in this picture.' }; } },
  { id: 'img-copy', title: 'Copy the picture', icon: 'copy', kinds: ['image'], rank: 55, words: 'clipboard', run: async ({ files: [f] }) => { await clipboard.write([new ClipboardItem({ 'image/png': new Blob([await (await open(f)).png().toBuffer()], { type: 'image/png' }) })]); return { note: 'Copied. Paste it anywhere.', brief: true }; } },
];
