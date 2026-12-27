// Answers that need no button: sums, units, dates, times, colours. No network, except typed currency.
const U = {
  length: { m: 1, meter: 1, metre: 1, km: 1000, kilometer: 1000, kilometre: 1000, cm: 0.01, centimeter: 0.01, mm: 0.001, mi: 1609.344, mile: 1609.344, yd: 0.9144, yard: 0.9144, ft: 0.3048, foot: 0.3048, feet: 0.3048, in: 0.0254, inch: 0.0254, inches: 0.0254 },
  weight: { kg: 1, kilo: 1, kilogram: 1, g: 0.001, gram: 0.001, mg: 1e-6, lb: 0.45359237, pound: 0.45359237, oz: 0.028349523125, ounce: 0.028349523125, stone: 6.35029318, ton: 1000, tonne: 1000 },
  volume: { l: 1, liter: 1, litre: 1, ml: 0.001, cup: 0.2365882365, tbsp: 0.01478676478, tsp: 0.00492892159, gallon: 3.785411784, gal: 3.785411784, pint: 0.473176473 },
  speed: { kmh: 1, kph: 1, 'km/h': 1, mph: 1.609344, 'm/s': 3.6, knot: 1.852 },
  data: { b: 1, byte: 1, kb: 1e3, mb: 1e6, gb: 1e9, tb: 1e12, kib: 1024, mib: 1048576, gib: 1073741824 },
  time: { sec: 1, second: 1, min: 60, minute: 60, hour: 3600, hr: 3600, day: 86400, week: 604800, year: 31557600 },
  area: { m2: 1, sqm: 1, 'm²': 1, sqft: 0.09290304, ft2: 0.09290304, acre: 4046.8564224, hectare: 10000, feddan: 4200.83 },
};
const unit = (s) => { s = s.toLowerCase(); for (const [k, t] of Object.entries(U)) for (const n of [s, s.replace(/s$/, ''), s.replace(/es$/, '')]) if (Object.hasOwn(t, n)) return [k, t[n]]; return null; };
export const fmt = (n) => (Math.abs(n) >= 1e15 || (n && Math.abs(n) < 1e-6) ? n.toExponential(4) : new Intl.NumberFormat('en-US', { maximumFractionDigits: Math.abs(n) < 1 ? 6 : 4 }).format(n));

/** Small arithmetic parser. Never evaluates code. */
export function calc(src) {
  const s = src.toLowerCase().replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/[×x](?=\s*[\d(])/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/\*\*/g, '^').replace(/(\d+(?:\.\d+)?)\s*%\s*(?:of)\s*/g, '($1/100)*').replace(/=\s*$/, '');
  let i = 0;
  const sp = () => { while (s[i] === ' ') i++; }, eat = (c) => { sp(); if (s.startsWith(c, i)) { i += c.length; return true; } return false; };
  const fns = { sqrt: Math.sqrt, sin: (d) => Math.sin(d * Math.PI / 180), cos: (d) => Math.cos(d * Math.PI / 180), tan: (d) => Math.tan(d * Math.PI / 180), log: Math.log10, ln: Math.log, abs: Math.abs, round: Math.round };
  const atom = () => { sp(); if (eat('(')) { const v = sum(); if (!eat(')')) throw 0; return v; } if (eat('-')) return -pow(); if (eat('+')) return pow(); const w = /^[a-z]+/.exec(s.slice(i)); if (w) { i += w[0].length; if (w[0] === 'pi') return Math.PI; if (w[0] === 'e') return Math.E; if (!Object.hasOwn(fns, w[0])) throw 0; return fns[w[0]](atom()); } const m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i)); if (!m) throw 0; i += m[0].length; return +m[0]; };
  const pow = () => { const b = atom(); return eat('^') ? b ** pow() : b; };
  const pct = () => { let v = pow(); sp(); if (s[i] === '%' && !/^%\s*[\d(]/.test(s.slice(i))) { i++; return { p: v / 100 }; } return v; };
  const val = (x) => (typeof x === 'object' ? x.p : x);
  const prod = () => { let v = pct(); for (;;) { if (eat('*')) v = val(v) * val(pct()); else if (eat('/')) v = val(v) / val(pct()); else if (eat('%')) v = val(v) % val(pct()); else return v; } };
  function sum() { let v = val(prod()); for (;;) { const sign = eat('+') ? 1 : eat('-') ? -1 : 0; if (!sign) return v; const r = prod(); v += sign * (typeof r === 'object' ? v * r.p : r); } }
  try { const v = sum(); sp(); return i === s.length && Number.isFinite(v) ? v : null; } catch { return null; }
}

const CITY = { cairo: 'Africa/Cairo', egypt: 'Africa/Cairo', alexandria: 'Africa/Cairo', london: 'Europe/London', paris: 'Europe/Paris', berlin: 'Europe/Berlin', 'new york': 'America/New_York', nyc: 'America/New_York', la: 'America/Los_Angeles', california: 'America/Los_Angeles', 'san francisco': 'America/Los_Angeles', riyadh: 'Asia/Riyadh', jeddah: 'Asia/Riyadh', saudi: 'Asia/Riyadh', uae: 'Asia/Dubai', 'abu dhabi': 'Asia/Dubai', india: 'Asia/Kolkata', mumbai: 'Asia/Kolkata', delhi: 'Asia/Kolkata', beijing: 'Asia/Shanghai', china: 'Asia/Shanghai', japan: 'Asia/Tokyo', korea: 'Asia/Seoul' };
function zone(name) { name = name.trim().toLowerCase(); return CITY[name] ?? Intl.supportedValuesOf('timeZone').find((z) => z.split('/').pop().replace(/_/g, ' ').toLowerCase() === name); }

export function parseColor(s) {
  let m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(s.trim()), c;
  if (m && (s.includes('#') || /[a-f]/i.test(s) && /\d/.test(s))) { const h = m[1].length === 3 ? [...m[1]].map((x) => x + x).join('') : m[1]; c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); }
  else if ((m = /^rgb\(?\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*\)?$/i.exec(s.trim()))) c = m.slice(1).map(Number);
  if (!c || c.some((v) => v > 255)) return null;
  const [r, g, b] = c.map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  const sat = d ? d / (1 - Math.abs(2 * l - 1)) : 0, hue = !d ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { hex: `#${c.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`, rgb: `rgb(${c.join(', ')})`, hsl: `hsl(${Math.round(hue * 60)}, ${Math.round(sat * 100)}%, ${Math.round(l * 100)}%)` };
}

/** "10 min tea", "1h 30m", "in 5 minutes to stretch" */
export function parseTimer(q) {
  const m = /^(?:set )?(?:a )?(?:timer|remind me|reminder|alarm)\b(.*)$/i.exec(q.trim()); if (!m) return null;
  let t = 0; const rest = m[1].replace(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b/gi, (_, n, u) => { t += +n * { h: 3600, m: 60, s: 1 }[u[0].toLowerCase()]; return ' '; });
  if (!t) { const n = /^\D*(\d+)\b/.exec(m[1]); if (!n) return null; return { seconds: +n[1] * 60, label: m[1].replace(n[1], '').replace(/^\s*(for|in|to)\b/i, '').trim() }; }
  return { seconds: t, label: rest.replace(/\b(in|for|and|at)\b/gi, ' ').replace(/\s+/g, ' ').trim().replace(/^to\s+/i, '') };
}

export function instant(q, now = new Date()) {
  q = q.trim(); if (!q) return null;
  const col = parseColor(q); if (col) return { answer: col.hex, detail: `${col.rgb}  ${col.hsl}`, color: col.hex, copy: col.hex };
  let m = /^(-?[\d.,]+)\s*°?\s*(c|f|celsius|fahrenheit)\s+(?:to|in|as)\s+°?(c|f|celsius|fahrenheit)$/i.exec(q);
  if (m && m[2][0].toLowerCase() !== m[3][0].toLowerCase()) { const v = +m[1].replace(/,/g, ''), f = m[3][0].toLowerCase() === 'f', r = f ? v * 9 / 5 + 32 : (v - 32) * 5 / 9; return { answer: `${fmt(+r.toFixed(2))} °${f ? 'F' : 'C'}`, detail: q, copy: String(+r.toFixed(2)) }; }
  m = /^(-?[\d.,]+)\s*([a-z²/2]+)\s+(?:to|in|as|=)\s+([a-z²/2]+)$/i.exec(q);
  if (m) { const a = unit(m[2]), b = unit(m[3]); if (a && b && a[0] === b[0]) { const r = +m[1].replace(/,/g, '') * a[1] / b[1]; return { answer: `${fmt(r)} ${m[3]}`, detail: q, copy: String(+r.toPrecision(10)) }; } }
  m = /^(?:what(?:'s| is) the )?time (?:is it )?in (.+?)\??$/i.exec(q);
  if (m) { const z = zone(m[1]); if (z) { const o = (x) => new Intl.DateTimeFormat('en-GB', { timeZone: z, ...x }).format(now); return { answer: o({ hour: 'numeric', minute: '2-digit', hour12: true }), detail: `${o({ weekday: 'long', day: 'numeric', month: 'long' })} in ${m[1]}`, copy: o({ hour: '2-digit', minute: '2-digit' }) }; } }
  m = /^(?:how many )?days (until|till|to|since) (.+?)\??$/i.exec(q);
  if (m) { let d = new Date(/\d{4}/.test(m[2]) ? m[2] : `${m[2]} ${now.getFullYear()}`); if (!Number.isNaN(+d)) { const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()); if (!/\d{4}/.test(m[2]) && m[1] !== 'since' && d < t0) d.setFullYear(d.getFullYear() + 1); const n = Math.abs(Math.round((d - t0) / 864e5)); return { answer: `${n} day${n === 1 ? '' : 's'}`, detail: d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), copy: String(n) }; } }
  if (/\d/.test(q) && /[+\-*/×÷^%()]|x|sqrt|\bof\b/i.test(q) && !/^\d[\d\s/.-]*$/.test(q.replace(/[*+×÷^%()]/g, 'k')) | /^[\d\s.]+[-/][\d\s.]+$/.test(q)) { const v = calc(q); if (v != null) return { answer: fmt(+v.toPrecision(12)), detail: q, copy: String(+v.toPrecision(12)) }; }
  return null;
}

export const isCurrency = (q) => /^([\d.,]+)\s*([a-z]{3})\s+(?:to|in)\s+([a-z]{3})$/i.exec(q.trim());
let rates;
export async function currency(q) {
  const m = isCurrency(q); if (!m) return null;
  if (!rates || Date.now() - rates.at > 6 * 36e5) { const r = await fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(6000) }); rates = { at: Date.now(), ...(await r.json()) }; }
  const a = rates.rates?.[m[2].toUpperCase()], b = rates.rates?.[m[3].toUpperCase()]; if (!a || !b) return null;
  const v = +m[1].replace(/,/g, '') / a * b;
  return { answer: `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(v)} ${m[3].toUpperCase()}`, detail: 'Daily rate from exchangerate-api.com', copy: v.toFixed(2) };
}
