// Springs that can be redirected at any moment and keep their speed. One loop drives them all, and it sleeps when nothing moves.
const live = new Set(), after = new Set();
let running = false, prev = 0;
export const still = matchMedia('(prefers-reduced-motion: reduce)');
function frame(now) {
  const dt = Math.min(0.034, (now - prev) / 1000 || 0.016); prev = now;
  for (const s of live) {
    // Four small steps per frame keep stiff springs steady.
    for (let i = 0; i < 4; i++) { const h = dt / 4; s.v += (-s.k * (s.x - s.to) - s.c * s.v) * h; s.x += s.v * h; }
    if (Math.abs(s.v) < s.eps * 8 && Math.abs(s.x - s.to) < s.eps) { s.x = s.to; s.v = 0; live.delete(s); }
  }
  for (const f of after) f();
  if (live.size) requestAnimationFrame(frame); else running = false;
}
export const wake = () => { if (!running) { running = true; prev = performance.now(); requestAnimationFrame(frame); } };
export const onFrame = (f) => after.add(f);
/** speed: how quickly it answers, in seconds. bounce: 0 none, 1 endless. */
export class Spring {
  constructor(x, { speed = 0.4, bounce = 0, eps = 0.01 } = {}) { this.x = this.to = x; this.v = 0; this.eps = eps; this.tune(speed, bounce); }
  tune(speed, bounce = 0) { const w = (2 * Math.PI) / speed; this.k = w * w; this.c = 2 * (1 - bounce) * w; return this; }
  go(to) { if (to === this.to && !live.has(this) && this.x === to) return this; this.to = to; if (still.matches) { this.x = to; this.v = 0; } live.add(this); wake(); return this; }
  set(x) { this.x = this.to = x; this.v = 0; live.delete(this); wake(); return this; }
  kick(v) { if (!still.matches) { this.v += v; live.add(this); wake(); } return this; }
  get moving() { return live.has(this); }
}
