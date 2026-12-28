// The song as Spotify itself announces it on a Mac, all the way to the screen. MOTE_TEST=macsong MOTE_AS=mac MOTE_CALM=1
export default async function ({ win, isle, app }) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), js = (c) => win.webContents.executeJavaScript(c); let good = 0, bad = 0; const ok = (t, v, x = '') => { v ? good++ : bad++; console.log(v ? 'ok  ' : 'BAD ', t, v ? '' : JSON.stringify(x)); }; await wait(6500);
  const m = { t: 'media', on: true, song: 'Spotify|Never Gonna|Rick Astley|Whenever', title: 'Never Gonna', artist: 'Rick Astley', album: 'Whenever', app: 'Spotify', via: 'Spotify', track: '', playing: true, pos: 30, dur: 213.5, at: Date.now(), next: true, prev: true, seek: true }, song = () => js('(s=>s&&{title:s.title,app:s.app,playing:s.playing})(ui.isle.live.song)');
  isle.testHeard({ t: 'media', on: false }); await wait(300); isle.testHeard({ ...m }); await wait(600); let s = await song(); ok('the announced song arrives', s?.title === 'Never Gonna' && s.app === 'Spotify' && s.playing, s); isle.testHeard({ ...m, playing: false, pos: 41 }); await wait(600); s = await song(); ok('and its pause', s?.playing === false, s); isle.testHeard({ t: 'media', on: false }); await wait(400); ok('and its end', (await song()) === null);
  console.log(`DONE macsong: ${good} good, ${bad} bad`); app.exit(bad ? 1 : 0);
}
