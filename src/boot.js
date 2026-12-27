// Starts Mote. If a newer version has been fetched and checked, it starts that one, and if that one ever fails to start, it goes back to the last one that worked.
import { app } from 'electron';
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const base = path.resolve(import.meta.dirname, '..'); process.env.MOTE_BASE = base;
if (!app.isPackaged && process.env.MOTE_PROFILE) app.setPath('userData', process.env.MOTE_PROFILE);   // a test may keep its things somewhere else
const { choose } = await import('./main/update.js');
let dir = base; if (!process.env.MOTE_TEST) try { dir = choose(base, path.join(app.getPath('userData'), 'updates')); } catch (e) { console.error('update', e.message); }
await import(pathToFileURL(path.join(dir, 'src/main/main.js')).href);
