// Finds what makes the first opening slow, by timing long tasks and trying the parts one at a time.
export default async function ({ win, app }) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), js = (s) => win.webContents.executeJavaScript(s); await wait(4000);
  const frames = (act, ms = 700) => js(`(async()=>{const t=[];let go=1;const f=(n)=>{t.push(n);go&&requestAnimationFrame(f)};requestAnimationFrame(f);await new Promise(r=>setTimeout(r,60));const s=performance.now();${act};const sync=performance.now()-s;await new Promise(r=>setTimeout(r,${ms}));go=0;return 'sync '+sync.toFixed(0)+'ms, slow frames: '+t.slice(1).map((x,i)=>[Math.round(t[i]-s),Math.round(x-t[i])]).filter(([,d])=>d>12).map(([a,d])=>d+'@'+a).join(' ')})()`);
  const mode = process.env.MOTE_PROBE; console.log(mode, await frames(mode === 'nofocus' ? 'ui.q.focus=()=>{};ui.show()' : mode === 'mainonly' ? 'mote.send("open",true)' : mode === 'inputonly' ? 'document.getElementById("panel").inert=false;ui.q.focus()' : 'ui.show()')); console.log(mode, 'again', await frames('ui.hide()'), '|', await frames('ui.show()')); app.exit(0);
}
