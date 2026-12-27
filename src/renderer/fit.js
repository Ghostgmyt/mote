// How big the small island is on a screen. The measure is a MacBook's own notch: 185 by 32 on a 14 inch screen of 1512 by 982, with corners of 14 below and curves of 6 above.
// So it takes about an eighth of the width, and is close to six times as wide as it is high. Everything else follows from its height, so it keeps one shape at any size.
const within = (v, a, b) => Math.min(b, Math.max(a, v)), even = (v) => Math.round(v / 2) * 2;
export const SIZES = { slim: 0.88, fit: 1, big: 1.14 };
/** W and H: the screen, in the units its owner sees. bar: the height of a Mac's menu bar, which it then matches exactly. */
export function fit(W, H, { bar = 0, size = 'fit' } = {}) {
  const k = SIZES[size] ?? 1, w = Math.min(W, H * 1.78), t = Math.min(H, W * 0.65);   // on a very wide screen only the middle counts, on an upright one only its width
  const h = bar ? Math.round(bar) : even(within(((t * 32) / 982 + (w * 32) / 1512) / 2 * k, 24, 40)), wide = even(within((w * 185) / 1512 * k, Math.max(140, h * 5), Math.min(272, h * 7.4)));
  return { w: wide, h, r: +(h * 0.44).toFixed(1), f: +(h * 0.19).toFixed(1), lip: even(wide * 0.56) };
}
