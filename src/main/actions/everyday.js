import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { clipboard } from 'electron';
import { Friendly, outPath, kindOf, stamp, homeDir, niceSize, goOn } from '../util.js';
import { withPage } from '../pages.js';
import { pageTextOf } from './words.js';

const any = ['image', 'pdf', 'doc', 'sheet', 'slides', 'video', 'audio', 'data', 'text', 'zip', 'file', 'folder'];
const TRACK = /^(utm_\w+|fbclid|gclid|gbraid|wbraid|dclid|msclkid|igshid|igsh|si|mc_cid|mc_eid|_hsenc|_hsmi|ref_src|ref_url|spm|yclid|twclid|ttclid|feature)$/i;
export function cleanUrl(u) { const x = new URL(u); for (const k of [...x.searchParams.keys()]) if (TRACK.test(k)) x.searchParams.delete(k); if (/(^|\.)amazon\./.test(x.hostname)) { const m = /\/(?:dp|gp\/product)\/([A-Z0-9]{10})/.exec(x.pathname); if (m) return `${x.origin}/dp/${m[1]}`; } return x.href.replace(/\?$/, ''); }

async function qr(text) {
  if (Buffer.byteLength(text) > 1800) throw new Friendly('That is too long for a QR code. Try a link or a short note.');
  const { default: QR } = await import('qrcode'), out = outPath(null, '.png', 'QR'); await fsp.writeFile(out, await QR.toBuffer(text, { width: 1024, margin: 3, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#FFFFFF' } }), { flag: 'wx' }); return { files: [out] };
}
export function password(len = 18) {
  const sets = ['abcdefghijkmnpqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '!@#$%*-_=+?'], all = sets.join(''), pick = (s) => s[crypto.randomInt(s.length)];
  const p = [...sets.map(pick), ...Array.from({ length: len - 4 }, () => pick(all))]; for (let i = p.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [p[i], p[j]] = [p[j], p[i]]; } return p.join('');
}
async function walk(p, base = path.dirname(p), o = []) { goOn(); const s = await fsp.lstat(p); if (s.isSymbolicLink()) return o; if (s.isDirectory()) for (const f of await fsp.readdir(p)) await walk(path.join(p, f), base, o); else o.push({ p, name: path.relative(base, p).split(path.sep).join('/'), size: s.size }); return o; }

export default [
  { id: 'zip', title: 'Pack into a zip', icon: 'package', kinds: any.filter((k) => k !== 'zip'), many: true, rank: 25, words: 'compress archive bundle send',
    run: async ({ files, progress, signal }) => {
      const { Zip, ZipDeflate, ZipPassThrough } = await import('fflate'), list = (await Promise.all(files.map((f) => walk(f)))).flat(), out = outPath(files.length > 1 ? path.join(path.dirname(files[0]), path.basename(path.dirname(files[0])) || 'Files') : files[0], '.zip');
      const ws = fs.createWriteStream(out, { flags: 'wx' }), done = new Promise((r, j) => { ws.on('finish', r); ws.on('error', j); });
      const zip = new Zip((e, d, last) => { if (e) return ws.destroy(e); ws.write(d); if (last) ws.end(); });
      try { for (const [i, f] of list.entries()) { signal.throwIfAborted(); const z = /\.(jpe?g|png|mp4|mov|mp3|zip|webp|docx|xlsx|pptx|pdf)$/i.test(f.name) ? new ZipPassThrough(f.name) : new ZipDeflate(f.name, { level: 6 }); zip.add(z); for await (const c of fs.createReadStream(f.p, { highWaterMark: 1 << 20 })) { signal.throwIfAborted(); z.push(c); if (ws.writableNeedDrain) await new Promise((r) => ws.once('drain', r)); } z.push(new Uint8Array(0), true); progress((i + 1) / list.length, f.name); } zip.end(); await done; } catch (e) { ws.destroy(); await fsp.rm(out, { force: true }); throw e; }
      return { files: [out] };
    } },
  { id: 'unzip', title: 'Unpack', icon: 'package-open', kinds: ['zip'], rank: 100, words: 'extract unzip open',
    run: async ({ files: [f] }) => {
      if (fs.statSync(f).size > 1.5e9) throw new Friendly('This zip is too big to unpack here.');
      const { unzip } = await import('fflate'), dir = outPath(f, ''); let total = 0;
      const all = await new Promise((r, j) => fs.readFile(f, (e, b) => (e ? j(e) : unzip(b, { filter: (x) => { total += x.originalSize; if (total > 4e9) throw new Friendly('This zip would unpack to more than 4 GB.'); return true; } }, (er, d) => (er ? j(new Friendly('This zip is damaged or locked with a password.')) : r(d))))));
      for (const [name, data] of Object.entries(all)) { goOn(); const to = path.resolve(dir, name); if (to !== dir && !to.startsWith(dir + path.sep)) throw new Friendly('This zip tries to write outside its folder, so it was not unpacked.'); if (name.endsWith('/')) await fsp.mkdir(to, { recursive: true }); else { await fsp.mkdir(path.dirname(to), { recursive: true }); await fsp.writeFile(to, data, { flag: 'wx' }); } }
      return { files: [dir] };
    } },
  { id: 'rename', title: 'Rename them all', icon: 'text-cursor-input', kinds: any, min: 2, many: true, rank: 38, words: 'batch bulk rename number', ask: 'New name, like Holiday. Numbers are added.',
    run: async ({ files, opt }) => {
      const name = String(opt).replace(/[<>:"/\\|?*\x00-\x1f]/g, '').trim(); if (!name) throw new Friendly('Type a name first.'); const w = String(files.length).length;
      const plan = [...files].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map((f, i) => [f, path.join(path.dirname(f), `${name} ${String(i + 1).padStart(w, '0')}${kindOf(f) === 'folder' ? '' : path.extname(f)}`)]);
      if (plan.some(([, b]) => fs.existsSync(b))) throw new Friendly(`Some files are already called ${name}. Pick another name.`);
      const did = []; try { for (const [a, b] of plan) { goOn(); await fsp.rename(a, b); did.push([b, a]); } } catch (e) { for (const [b, a] of did.reverse()) await fsp.rename(b, a).catch(() => {}); throw e; } return { files: plan.map(([, b]) => b), undo: plan.map(([a, b]) => [b, a]) };
    } },
  { id: 'send', title: 'Send to a device', icon: 'send', kinds: any.filter((k) => k !== 'folder'), many: true, rank: 58, card: true, words: 'phone iphone android tablet mac pc windows laptop airdrop nearby share transfer qr' },
  { id: 'mail', title: 'Email it', icon: 'envelope', kinds: [...any.filter((k) => k !== 'folder'), 'text!', 'url'], many: true, rank: 59, card: true, words: 'email mail gmail outlook send attach message' },
  { id: 'print', title: 'Print', icon: 'printer', kinds: ['pdf', 'image', 'doc', 'sheet', 'slides', 'text', 'data'], many: true, rank: 57, card: true, words: 'printer paper copies' },
  { id: 'copy-path', title: 'Copy where it is saved', icon: 'folder-symlink', kinds: any, many: true, rank: 12, words: 'path location address', run: async ({ files }) => { await clipboard.writeText(files.join('\n')); return { note: 'Location copied.', brief: true }; } },
  { id: 'size', title: 'See how big it is', icon: 'ruler', kinds: ['folder'], rank: 60, words: 'folder size space', run: async ({ files: [f] }) => { const l = await walk(f), big = l.sort((a, b) => b.size - a.size).slice(0, 5); return { text: `${niceSize(l.reduce((a, x) => a + x.size, 0))} in ${l.length} files\n\nBiggest:\n${big.map((x) => `${niceSize(x.size)}  ${x.name}`).join('\n')}` }; } },
  { id: 'fingerprint', title: 'Get the SHA-256 checksum', icon: 'fingerprint', kinds: any.filter((k) => k !== 'folder'), rank: 6, words: 'hash checksum verify', run: async ({ files: [f] }) => { const h = crypto.createHash('sha256'); for await (const c of fs.createReadStream(f, { highWaterMark: 1 << 20 })) { goOn(); h.update(c); } return { text: h.digest('hex') }; } },
  { id: 'qr', title: 'Make a QR code', icon: 'qr-code', kinds: ['text!', 'url'], rank: 45, words: 'qr code share phone link', run: async ({ text, url }) => qr(url ?? text) },
  { id: 'url-clean', title: 'Clean the link', icon: 'link-2-off', kinds: ['url'], rank: 80, words: 'tracking remove utm share short', run: async ({ url }) => { const c = cleanUrl(url); await clipboard.writeText(c); return { text: c, note: c === url ? 'This link was already clean. Copied.' : 'Tracking removed. Copied.' }; } },
  { id: 'url-pdf', title: 'Save the page as PDF', icon: 'file-down', kinds: ['url'], rank: 90, words: 'website article print offline', run: async ({ url }) => withPage(url, async (w) => { const out = path.join(homeDir(), path.basename(outPath(path.join(homeDir(), `${w.webContents.getTitle().replace(/[<>:"/\\|?*\x00-\x1f]/g, '').slice(0, 80).trim() || 'Page'}.pdf`), '.pdf'))); await fsp.writeFile(out, await w.webContents.printToPDF({ printBackground: true, pageSize: 'A4' }), { flag: 'wx' }); return { files: [out] }; }) },
  { id: 'url-shot', title: 'Picture of the whole page', icon: 'image-down', kinds: ['url'], rank: 60, words: 'screenshot full page website', run: async ({ url }) => withPage(url, async (w) => { const h = Math.min(12000, await w.webContents.executeJavaScript('Math.max(document.documentElement.scrollHeight,document.body?.scrollHeight||0)')); w.setContentSize(1280, Math.max(400, h)); await new Promise((r) => setTimeout(r, 900)); const out = outPath(null, '.png', 'page'); await fsp.writeFile(out, (await w.webContents.capturePage()).toPNG(), { flag: 'wx' }); return { files: [out] }; }) },
  { id: 'url-text', title: 'Get just the text', icon: 'text-select', kinds: ['url'], rank: 70, words: 'read article copy', run: async ({ url }) => ({ text: await pageTextOf(url) }) },
];
export const noteFile = () => path.join(homeDir(), 'Notes.md');
export async function addNote(t) { await fsp.appendFile(noteFile(), `- ${stamp().slice(0, 16).replace('.', ':')}  ${t}\n`); }
