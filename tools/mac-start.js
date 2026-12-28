// Inside Mote.app. Finds the mote folder the app was made in, or the one it was made from if the app has been moved, and starts it.
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url'; import { app, dialog } from 'electron';
const here = import.meta.dirname, beside = path.resolve(here, '../../../..'), told = fs.readFileSync(path.join(here, 'home'), 'utf8').trim(), dir = [beside, told].find((d) => fs.existsSync(path.join(d, 'src/boot.js'))); process.env.MOTE_APP = '1';
if (dir) await import(pathToFileURL(path.join(dir, 'src/boot.js')).href); else { await app.whenReady(); dialog.showErrorBox('Mote cannot find its folder', 'Keep Mote in its “mote” folder, or open “Open Mote.command” there once more.'); app.quit(); }
