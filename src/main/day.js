// The next things in the calendar. Reads calendar links (Google, Outlook, iCloud), calendar files, Outlook on this PC, or Calendar on a Mac.
import fs from 'node:fs/promises';
import ICAL from 'ical.js';
import { isWin, isMac, Friendly } from './util.js';
import { ask, awake, isUp } from './host.js';
const JOIN = /https:\/\/(?:[\w-]+\.)*(?:zoom\.us\/(?:j|my|w)\/|meet\.google\.com\/|teams\.microsoft\.com\/(?:l\/meetup-join|meet)\/|teams\.live\.com\/meet\/|[\w-]+\.webex\.com\/|whereby\.com\/|meet\.jit\.si\/)[^\s"'<>\\]*/i;
export const joinOf = (...t) => { const m = JOIN.exec(t.filter(Boolean).join('\n')); return m ? m[0].replace(/[).,;]+$/, '') : null; };
export const linkOf = (s) => { s = String(s).trim().replace(/^webcals?:/i, 'https:'); let u; try { u = new URL(s); } catch { return null; } return u.protocol === 'https:' ? u.href : null; };
/** Every event in the window, with repeats worked out. */
export function read(text, from, to) {
  const root = new ICAL.Component(ICAL.parse(text)); for (const z of root.getAllSubcomponents('vtimezone')) { try { const id = z.getFirstPropertyValue('tzid'); if (!ICAL.TimezoneService.has(id)) ICAL.TimezoneService.register(id, new ICAL.Timezone({ component: z, tzid: id })); } catch {} }
  const comps = root.getAllSubcomponents('vevent'), odd = new Map(), out = [];
  for (const c of comps) if (c.hasProperty('recurrence-id')) { const k = c.getFirstPropertyValue('uid'); if (!odd.has(k)) odd.set(k, []); odd.get(k).push(c); }
  const add = (e, s, end) => { const a = s.toJSDate().getTime(), b = end ? end.toJSDate().getTime() : a; if (b <= from || a >= to || e.component.getFirstPropertyValue('status') === 'CANCELLED') return; out.push({ id: `${e.uid}|${a}`, title: e.summary || 'Busy', start: a, end: b, allDay: s.isDate, where: e.location || '', join: joinOf(e.component.getFirstPropertyValue('x-google-conference'), e.component.getFirstPropertyValue('x-microsoft-skypeteamsmeetingurl'), e.component.getFirstPropertyValue('url'), e.location, e.description) }); };
  for (const c of comps) {
    if (c.hasProperty('recurrence-id')) continue;
    try {
      const e = new ICAL.Event(c, { exceptions: odd.get(c.getFirstPropertyValue('uid')) ?? [] }); odd.delete(e.uid); if (!e.startDate) continue;
      if (!e.isRecurring()) { add(e, e.startDate, e.endDate); continue; }
      const it = e.iterator(); let o, n = 0; while ((o = it.next()) && n++ < 20000) { if (o.toJSDate().getTime() >= to) break; const d = e.getOccurrenceDetails(o); add(d.item, d.startDate, d.endDate); }
    } catch (x) { console.error('event skipped', x.message); }
  }
  for (const l of odd.values()) for (const c of l) try { const e = new ICAL.Event(c); add(e, e.startDate, e.endDate); } catch {}
  return out;
}
async function fetchText(src) {
  if (!/^https:/.test(src)) return fs.readFile(src, 'utf8');
  const r = await fetch(src, { signal: AbortSignal.timeout(15000), headers: { accept: 'text/calendar' } }); if (!r.ok) throw new Friendly('That calendar link did not answer. Copy it again from your calendar.');
  if (+(r.headers.get('content-length') ?? 0) > 30e6) throw new Friendly('That calendar is too big.'); return r.text();
}
/** A calendar's private link, wherever it was copied from. */
export const calLink = (t) => { const m = /(?:https|webcals?):\/\/[^\s"'<>]+/i.exec(String(t ?? '').trim()); return m && /\.ics(\?|$)|\/ical\/|caldav\.icloud\.com\/published/i.test(m[0]) ? linkOf(m[0]) : null; };
export async function check(src) { const t = await fetchText(src); if (!/BEGIN:VCALENDAR/.test(t)) throw new Friendly('That link is not a calendar. In Google Calendar, use “Secret address in iCal format”.'); read(t, Date.now(), Date.now() + 864e5); return true; }
let woken = 0, last = [];   // a closed Calendar is opened, unseen, at most every half hour, and closed again
async function system(days, force) {
  if (isWin) return (await ask('outlook', { days }, 20000)).list.map((e) => ({ ...e, join: joinOf(e.where, e.body), body: undefined }));
  if (isMac) {
    if (!force && Date.now() - woken < 18e5 && !(await isUp('Calendar'))) return last.filter((e) => e.end > Date.now()); if (!(await isUp('Calendar'))) woken = Date.now();
    const t = await awake('Calendar', `set a to current date\nset b to a + ${days} * days\nset o to ""\ntell application "Calendar"\nrepeat with c in calendars\nrepeat with e in (every event of c whose end date > a and start date < b)\nset d to ""\ntry\nset d to description of e\nend try\nset l to ""\ntry\nset l to location of e\nend try\nset o to o & (summary of e) & character id 31 & ((start date of e) - a) & character id 31 & ((end date of e) - a) & character id 31 & (allday event of e) & character id 31 & l & character id 31 & d & character id 30\nend repeat\nend repeat\nend tell\no`, { quit: true });
    const now = Date.now(); return last = t.split('\x1e').filter((x) => x.trim()).map((x) => { const [title, s, e, all, where, d] = x.split('\x1f'); const start = now + parseFloat(s.replace(',', '.')) * 1000; return { id: `${title}|${Math.round(start / 6e4)}`, title: title.trim(), start, end: now + parseFloat(e.replace(',', '.')) * 1000, allDay: all === 'true', where: where === 'missing value' ? '' : where, join: joinOf(where, d) }; });
  }
  return [];
}
let cache = { at: 0, list: [], errors: 0 };
export async function upcoming({ links = [], own = false, force = false }) {
  if (!force && Date.now() - cache.at < 240e3) return cache;
  const from = Date.now(), to = from + 2 * 864e5, got = await Promise.allSettled([...links.map((l) => fetchText(l).then((t) => read(t, from, to))), ...(own ? [system(2, force)] : [])]);
  const list = got.flatMap((g) => (g.status === 'fulfilled' ? g.value : [])), errors = got.filter((g) => g.status === 'rejected'); errors.forEach((e) => console.error('calendar', e.reason?.message));
  const seen = new Set(), uniq = list.filter((e) => { const k = `${e.title}|${Math.round(e.start / 6e4)}`; if (seen.has(k) || e.end <= from) return false; seen.add(k); return true; }).sort((a, b) => a.start - b.start || a.end - b.end);
  // If every source failed, for example with no internet, keep showing what was known.
  if (errors.length && errors.length === got.length && cache.list.length) return (cache = { ...cache, at: Date.now() - 180e3, errors: errors.length, list: cache.list.filter((e) => e.end > from) });
  return (cache = { at: Date.now(), list: uniq, errors: errors.length });
}
export const forgetDay = () => { cache = { at: 0, list: [], errors: 0 }; };
