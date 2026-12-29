// Liquid glass. Takes the picture of the screen behind the island and bends it the way a thick piece of glass would: strongest at the rim, soft in the middle.
// The picture stays on the graphics chip. It is never saved or sent. It only runs while the island is open.
const VS = `#version 300 es
in vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
const FS = `#version 300 es
precision highp float;uniform sampler2D t;uniform vec4 box;uniform vec2 res,off,disp;uniform float rad,dpr,on,dark,lid,fil,ink;out vec4 o;
float sd(vec2 q,vec2 b,float r){vec2 d=abs(q)-b+r;return min(max(d.x,d.y),0.)+pow(pow(max(d.x,0.),2.4)+pow(max(d.y,0.),2.4),1./2.4)-r;}
// The island with the soft curves that join it to the bar, or to the edge of the screen: one shape, so the light runs along it without a seam.
float sh(vec2 c){vec2 h=box.zw*.5,q=c-box.xy-h;float d=sd(q,h,rad);if(fil>.1){vec2 m=vec2(abs(q.x),c.y),C=vec2(h.x+fil,lid+fil);if(m.y<C.y)d=max(m.x<C.x?fil-length(m-C):max(m.y-lid,0.)+1.,c.y-box.y-box.w);}return d;}
vec3 tap(vec2 c,float l){return textureLod(t,clamp((off+vec2(c.x,max(c.y,lid>0.?lid+3.:0.)))/disp,vec2(.001),vec2(.999)),l).rgb;}   // never what is behind the bar: a wallpaper would glint in the corners
vec3 soft(vec2 c,float r,float l){vec3 s=tap(c,l)*2.;float a=.6;for(int i=0;i<10;i++){float k=sqrt((float(i)+.7)/10.);a+=2.39996;s+=tap(c+vec2(cos(a),sin(a))*r*k,l);}return s/12.;}
void main(){
 vec2 c=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)/dpr,h=box.zw*.5,q=c-box.xy-h;if(c.y<lid-1.){o=vec4(0.);return;}float d=sh(c);float a=clamp(.5-d*dpr,0.,1.);if(a<=0.){o=vec4(0.);return;}
 vec2 e=vec2(.75,0.);vec2 n=normalize(vec2(sh(c+e.xy)-sh(c-e.xy),sh(c+e.yx)-sh(c-e.yx))+1e-5);
 float band=min(26.,min(h.x,h.y)),x=clamp(1.+d/band,0.,1.),bend=1.-sqrt(max(0.,1.-x*x));        // the slope of a rounded rim
 vec2 push=-n*bend*band*1.5;float thin=1.-smoothstep(26.,60.,h.y),blur=mix(9.,mix(1.6,8.,thin),smoothstep(.35,1.,x)),lod=mix(2.6+thin,mix(.4,3.4,thin),smoothstep(.35,1.,x)),part=mix(.07,.015,thin);   // a thin piece is all rim: there, bent letters would only be noise
 float top=smoothstep(lid+fil*.4,lid+fil*2.+14.,c.y);       // the rim fades out upwards, so no line runs along the bar
 vec3 g=vec3(soft(c+push*(1.-part),blur,lod).r,soft(c+push,blur,lod).g,soft(c+push*(1.+part),blur,lod).b);       // colours part slightly at the rim
 float y=dot(g,vec3(.2126,.7152,.0722));g=max(mix(vec3(y),g,1.55),0.);vec3 raw=g;
 vec3 far=(tap(box.xy+h*vec2(.5,1.),7.)+tap(box.xy+h*vec2(1.5,1.),7.)+tap(box.xy+h*vec2(1.,.6),7.))/3.;float lum=dot(far,vec3(.2126,.7152,.0722)),veil=mix(dark-.12,dark+.24,smoothstep(.12,.8,lum));   // the brighter the page behind, the deeper the glass, so white words stay readable
 g=mix(g,mix(vec3(.03,.032,.042),far*.16,.6),min(veil*(1.-.5*smoothstep(.5,1.,x)*top*(1.-thin)),.93));
 if(lid>0.)g=mix(g,mix(mix(vec3(dot(raw,vec3(.2126,.7152,.0722))),raw,.55),vec3(.075,.075,.093),.8),1.-smoothstep(lid-6.,lid+26.,c.y));   // where it leaves the long bar it has the bar's shade, and melts from there into its own glass
 float fade=smoothstep(.2,1.02,(c.y-box.y)/box.w);g=mix(g,g*(.02+.98*fade*fade*(1.6-.6*fade)),ink);   // black at the top, like the pill it came from, and clear towards the foot
 vec2 L=normalize(vec2(-.55,-.83));float s=dot(n,L),low=dot(n,vec2(.35,.94)),rim=smoothstep(-1.5,-.3,d)*(1.-smoothstep(-.1,.6,d))*(fil>.1?top:1.);
 g+=rim*smoothstep(-h.y*.9,h.y,q.y)*(.1+.3*pow(max(low,0.),3.)+.12*pow(abs(n.x),6.));g+=(fil>.1?top:mix(1.,fade,ink))*pow(x,4.)*(.13*max(low,0.)+.05*max(s,0.)*(1.-ink));g+=.05*exp(-pow((q.y+h.y-46.)/26.,2.))*.5;   // light gathers along the lower edge, as it does in a thick drop
 o=vec4(g,1.)*a*on;}`;
const cv = document.createElement('canvas'); cv.id = 'glass'; cv.setAttribute('aria-hidden', 'true'); document.body.prepend(cv);
let gl, u = {}, frame = null, stream, off = [0, 0], disp = [1, 1], fresh = false, last = '', idleT, starting = null, tired = 0, want = false, ok = false, shown = 0, onReady = () => {};
function setup() {
  gl = cv.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false, powerPreference: 'low-power' }); if (!gl) return false;
  const mk = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p); gl.useProgram(p); for (const n of ['box', 'res', 'off', 'disp', 'rad', 'dpr', 'on', 'dark', 'lid', 'fil', 'ink']) u[n] = gl.getUniformLocation(p, n);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(p, 'p'), 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return true;
}
cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); gl = null; ok = false; painted = false; shown = 0; see(false); });
/** Gives the shader a picture by hand: used by the tests and the showcase video. */
export function still(img, o, s) { if (!gl && !setup()) return; off = o; disp = s; gl.bindTexture(gl.TEXTURE_2D, gl.getParameter(gl.TEXTURE_BINDING_2D)); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); ok = true; shown = 1; fresh = true; last = ''; }
/** Takes each new picture as it comes. When nothing on the screen changes, none come, and nothing is redrawn. */
let reader = null;
async function read(r, st) { for (;;) { const { value, done } = await r.read().catch(() => ({ done: true })); if (done || stream !== st) { value?.close(); return; } frame?.close(); frame = value; fresh = true; ok = true; onReady(); } }
export async function start(ask) {
  want = true; clearTimeout(idleT); clearTimeout(dropT); idleT = null; if (stream || starting || Date.now() < tired) return starting;   // after a refusal it waits before asking again, or every move of the mouse would ask
  starting = (async () => {
    try {
      const s = await ask(); if (!s) { tired = Date.now() + 8000; return; } ({ off, disp } = s); const st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: s.id, maxFrameRate: 30, maxWidth: 1920, maxHeight: 1200 } } });
      if (!want) { st.getTracks().forEach((t) => t.stop()); return; } stream = st; const track = st.getVideoTracks()[0]; track.onended = stop; reader = new MediaStreamTrackProcessor({ track, maxBufferSize: 1 }).readable.getReader(); read(reader, st);
    } catch (e) { tired = Date.now() + 8000; console.info('glass', e.name); } finally { starting = null; }
  })(); return starting;
}
/** Stops looking at the screen. The last picture stays on the graphics chip, so the next opening is glass from its first moment, and the new picture follows a blink later. */
let dropT; export function stop(forget = false) { want = false; clearTimeout(dropT); if (!forget && painted) dropT = setTimeout(() => { stop(true); if (gl) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([20, 20, 24, 255])); gl.generateMipmap(gl.TEXTURE_2D); } cv.width = cv.height = 1; last = ''; }, 180000);   // unused for three minutes: the memory goes back, the picture's and the canvas's own. The next drawing sizes it again
  clearTimeout(idleT); idleT = null; reader?.cancel().catch(() => {}); reader = null; stream?.getTracks().forEach((t) => t.stop()); stream = null; if (forget || !painted) { frame?.close(); frame = null; ok = false; painted = false; } shown = 0; last = ''; wipe(); }
let painted = false;
let seen = false; const see = (v) => { if (v !== seen) { seen = v; cv.style.visibility = v ? 'visible' : 'hidden'; } }; cv.style.visibility = 'hidden';
/** Takes the glass off the screen, all of it, at once. Whatever was painted last must never stay behind. */
export function wipe() { see(false); last = ''; if (gl) { gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } }
/** Keeps the picture ready for a few seconds, so opening again is instant. */
export const pause = () => { if (stream || starting) idleT ??= setTimeout(stop, 12000); };   // a countdown already running is never restarted
export const listen = (f) => { onReady = f; };
export const ready = () => ok;
export const amount = () => shown; export const visible = () => seen;
/** ink: how much of it is black at the top. more: a second piece under it, for the tabs: x, y, w, h, how much. */
export function draw(x, y, w, h, r, part = 1, lid = 0, fil = 0, ink = 0, more = null) {
  if (!ok || (!gl && !setup())) { if (seen) wipe(); return 0; } 
  shown = part; if (shown < 0.01) { shown = 0; if (seen) wipe(); return 0; } see(true);
 
  const d = devicePixelRatio, W = Math.round(innerWidth * d), H = Math.round(innerHeight * d), key = [x, y, w, h, r, shown, lid, fil, ink, ...(more ?? [])].map((v) => v.toFixed(2)).join(); if (!fresh && key === last) return shown; last = key;
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; gl.viewport(0, 0, W, H); }
  if (fresh && frame) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, frame); gl.generateMipmap(gl.TEXTURE_2D); painted = true; frame.close(); frame = null; }   /* it is on the graphics chip now, so the picture itself is put away at once */ fresh = false;
  gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST); const top = y - 2; gl.scissor(Math.floor((x - fil - 2) * d), Math.floor(H - (y + h + 2) * d), Math.ceil((w + 2 * fil + 4) * d), Math.ceil((y + h + 2 - top) * d));
  gl.uniform4f(u.box, x, y, w, h); gl.uniform2f(u.res, W, H); gl.uniform2f(u.off, ...off); gl.uniform2f(u.disp, ...disp); gl.uniform1f(u.rad, r); gl.uniform1f(u.dpr, d); gl.uniform1f(u.on, shown); gl.uniform1f(u.dark, ink === 0 && y > 0 && y < 12 && h < 90 ? 0.78 : 0.5);   /* a short message is read at a glance, so it is darker */ gl.uniform1f(u.lid, lid); gl.uniform1f(u.fil, fil); gl.uniform1f(u.ink, ink); gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (more) { const [X, Y, W2, H2, on] = more; gl.scissor(Math.floor((X - 2) * d), Math.floor(H - (Y + H2 + 2) * d), Math.ceil((W2 + 4) * d), Math.ceil((H2 + 4) * d)); gl.uniform4f(u.box, X, Y, W2, H2); gl.uniform1f(u.rad, H2 / 2); gl.uniform1f(u.on, shown * on); gl.uniform1f(u.ink, 0); gl.uniform1f(u.dark, 0.74); gl.drawArrays(gl.TRIANGLES, 0, 3); } return shown;
}
