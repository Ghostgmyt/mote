// The weather for one city. Open-Meteo is free and needs no key. Only the city is ever sent: never where the computer really is.
const get = async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(9000) }); if (!r.ok) throw new Error(`weather ${r.status}`); return r.json(); };
const F = (country) => ['US', 'LR', 'BS', 'BZ', 'KY', 'PW'].includes(country);   // the places that use Fahrenheit
export const zoneCity = (z = Intl.DateTimeFormat().resolvedOptions().timeZone) => (/^(Etc|UTC|GMT)/.test(z ?? '') || !z?.includes('/') ? null : z.split('/').pop().replace(/_/g, ' '));
/** Finds a city by name. With a time zone, the match has to be in it, so Cairo is not the one in Illinois. */
export async function findCity(name, zone) {
  const l = (await get(`https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({ name: String(name).trim().slice(0, 80), count: 10, language: 'en' })}`)).results ?? [], c = (zone && l.find((x) => x.timezone === zone)) || (zone ? null : l[0]);
  return c ? { name: c.name, lat: +c.latitude.toFixed(2), lon: +c.longitude.toFixed(2), country: c.country_code ?? '' } : null;
}
/** What the number codes mean, in words short enough for the island. */
export const word = (c, day) => (c === 0 ? (day ? 'Sunny' : 'Clear') : c <= 2 ? 'Partly cloudy' : c === 3 ? 'Cloudy' : c <= 48 ? 'Fog' : c <= 57 ? 'Drizzle' : c <= 67 ? 'Rain' : c <= 77 ? 'Snow' : c <= 82 ? 'Showers' : c <= 86 ? 'Snow' : 'Storm');
export const kind = (c) => (c === 0 ? 'clear' : c <= 2 ? 'partly' : c === 3 ? 'cloud' : c <= 48 ? 'fog' : c <= 67 || (c >= 80 && c <= 82) ? 'rain' : c <= 86 ? 'snow' : 'storm');
export const unit = (p) => p.degrees ?? (F(p.city?.country) ? 'f' : 'c');
let last = null, busy = null;
export const forget = () => { last = null; };
/** Asks at most every 20 minutes. With no internet it keeps the last answer for three hours, then says so. */
export async function sky(prefs, save) {
  if (prefs.weather === false) return { off: true }; const old = Date.now() - (last?.at ?? 0); if (last && old < 12e5) return last;
  busy ??= (async () => {
    try {
      if (!prefs.city) { const z = Intl.DateTimeFormat().resolvedOptions().timeZone, n = zoneCity(z), c = n && (await findCity(n, z)); if (!c) return { ask: true }; prefs.city = c; save(); }
      const p = prefs.city, f = unit(prefs) === 'f', d = await get(`https://api.open-meteo.com/v1/forecast?${new URLSearchParams({ latitude: p.lat, longitude: p.lon, current: 'temperature_2m,weather_code,is_day', daily: 'temperature_2m_max,temperature_2m_min', timezone: 'auto', forecast_days: 1, ...(f ? { temperature_unit: 'fahrenheit' } : {}) })}`), c = d.current, day = !!c.is_day;
      return (last = { at: Date.now(), city: p.name, unit: f ? 'f' : 'c', temp: Math.round(c.temperature_2m), high: Math.round(d.daily.temperature_2m_max[0]), low: Math.round(d.daily.temperature_2m_min[0]), word: word(c.weather_code, day), kind: kind(c.weather_code), day });
    } catch (e) { console.error('weather', e.message); return last && old < 108e5 ? last : { none: true, city: prefs.city?.name }; } finally { busy = null; }
  })(); return busy;
}
