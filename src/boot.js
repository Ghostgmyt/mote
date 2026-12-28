// Starts Mote. If a newer version has been fetched and checked, it starts that one, and if that one ever fails to start, it goes back to the last one that worked.
import { app } from 'electron';
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
// First of all, before anything can go wrong: a surprise is written down, and never shown as a window with program code in it.
process.on('uncaughtException', (e) => console.error('uncaught', e)); process.on('unhandledRejection', (e) => console.error('unhandled', e));
// Rehearsing the Mac on another computer: every Mac branch runs, and whatever only exists on a Mac simply is not there. For tests only.
if (process.env.MOTE_TEST && process.env.MOTE_AS === 'mac') { await import('sharp'); Object.defineProperty(process, 'platform', { value: 'darwin' }); const { systemPreferences: s } = await import('electron'); s.askForMediaAccess ??= async () => true; s.subscribeNotification ??= () => 0; const g = s.getMediaAccessStatus.bind(s); s.getMediaAccessStatus = (k) => (k === 'screen' ? process.env.MOTE_SCREEN ?? 'denied' : g(k)); }
// An app opened from the Finder does not know where people keep their command-line tools.
if (process.platform === 'darwin') process.env.PATH = [...new Set([...(process.env.PATH ?? '').split(':'), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin', ...['.local/bin', '.claude/local', '.npm-global/bin', '.bun/bin'].map((d) => `${process.env.HOME}/${d}`)])].filter(Boolean).join(':');
const base = path.resolve(import.meta.dirname, '..'); process.env.MOTE_BASE = base;
if (!app.isPackaged && process.env.MOTE_PROFILE) app.setPath('userData', process.env.MOTE_PROFILE);   // a test may keep its things somewhere else
const { choose } = await import('./main/update.js');
let dir = base; if (!process.env.MOTE_TEST) try { dir = choose(base, path.join(app.getPath('userData'), 'updates')); } catch (e) { console.error('update', e.message); }
const go = (d) => import(pathToFileURL(path.join(d, 'src/main/main.js')).href);
try { await go(dir); } catch (e) { console.error('start', e); if (dir !== base) await go(base).catch((x) => { console.error('start', x); app.exit(1); }); else app.exit(1); }   // a new version that cannot even begin gives way to the installed one
