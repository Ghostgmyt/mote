// Hidden windows used to draw pages: PDF to pictures and text, HTML and web pages to PDF.
import { BrowserWindow, ipcMain, session } from 'electron';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { tmpFile, root, Friendly, task, goOn } from './util.js';

let win, ready, seq = 0;
const jobs = new Map();
ipcMain.on('pdf-reply', (e, m) => {
  if (!win || e.sender !== win.webContents) return;
  const j = jobs.get(m.id); if (!j) return;
  if (m.page) return j.onPage(m);
  jobs.delete(m.id); m.error ? j.rej(new Friendly(/password/i.test(m.error) ? 'This PDF is locked with a password.' : `This PDF could not be read: ${m.error}`)) : j.res(m.value);
});
function pdfWindow() {
  ready ??= (async () => {
    win = new BrowserWindow({ show: false, webPreferences: { preload: path.join(root, 'src/renderer/worker-preload.cjs'), sandbox: true, backgroundThrottling: false } });
    win.on('closed', () => { win = null; ready = null; });
    await win.loadFile(path.join(root, 'src/renderer/worker.html'));
  })();
  return ready;
}
async function pdfJob(task, file, opts, onPage = () => {}, signal) {
  await pdfWindow();
  const data = await fsp.readFile(file);
  return new Promise((res, rej) => {
    const id = ++seq;
    jobs.set(id, { res, rej, onPage });
    signal?.addEventListener('abort', () => { if (jobs.delete(id)) { win?.webContents.send('pdf-stop', id); rej(new DOMException('Stopped', 'AbortError')); } });
    win.webContents.send('pdf-job', { id, task, data, ...opts });
  });
}
/** Calls onPage({page,total,png}) for each page, in order. */
export const drawPdf = (file, opts, onPage, signal) => pdfJob('draw', file, opts, onPage, signal);
export const pdfLayout = (file, onPage, signal) => pdfJob('layout', file, {}, onPage, signal);
export const pdfText = (file, signal) => pdfJob('text', file, {}, undefined, signal);
export const closePages = () => win?.destroy();

const CSS = `@page{margin:20mm 18mm}body{font:11pt/1.55 "Segoe UI",-apple-system,"Helvetica Neue",Arial,sans-serif;color:#1d1a22;overflow-wrap:anywhere}
h1,h2,h3{line-height:1.25;break-after:avoid}img{max-width:100%}table{border-collapse:collapse;width:100%}td,th{border:1px solid #cfc9d8;padding:5px 8px;text-align:start;vertical-align:top}
pre{white-space:pre-wrap;background:#f5f3f8;padding:10px;border-radius:6px}code{font-family:Consolas,Menlo,monospace;font-size:.92em}blockquote{margin-inline:0;padding-inline-start:14px;border-inline-start:3px solid #cfc9d8}`;

export async function htmlToPdf(body, out) {
  const tmp = tmpFile('.html');
  // Scripts are off, so nothing inside a document can run.
  const w = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true } });
  try {
    await fsp.writeFile(tmp, `<!doctype html><meta charset="utf-8"><style>${CSS}</style><body dir="auto">${body}`);
    await w.loadURL(pathToFileURL(tmp).href);
    await fsp.writeFile(out, await w.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true, pageSize: 'A4' }), { flag: 'wx' });
    return out;
  } finally { w.destroy(); await fsp.rm(tmp, { force: true }); }
}

export async function withPage(url, fn, { width = 1280, height = 900 } = {}) {
  goOn(); const signal = task.getStore()?.signal, end = () => { if (!w.isDestroyed()) w.destroy(); };
  const ses = session.fromPartition('visit');
  ses.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  ses.removeAllListeners('will-download'); ses.on('will-download', (e) => e.preventDefault());
  const w = new BrowserWindow({ show: false, width, height, webPreferences: { session: ses, sandbox: true, backgroundThrottling: false } });
  w.webContents.setAudioMuted(true); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  signal?.addEventListener('abort', end, { once: true });
  try {
    const t = setTimeout(() => { if (!w.isDestroyed()) w.webContents.stop(); }, 25000);
    await w.loadURL(url).catch((e) => { goOn(); if (!/ERR_ABORTED/.test(e.message)) throw new Friendly('That page did not open. Check the link and your connection.'); });
    clearTimeout(t); goOn();
    await new Promise((r) => setTimeout(r, 1200)); goOn();
    return await fn(w);
  } finally { signal?.removeEventListener('abort', end); end(); }
}
