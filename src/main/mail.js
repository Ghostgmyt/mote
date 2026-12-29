// Email. Either Mote sends it itself, through the person's own address, or it opens in their mail app with everything already filled in.
import { safeStorage, shell } from 'electron'; import fs from 'node:fs'; import path from 'node:path';
import { isWin, isMac, run, Friendly, tmpFile } from './util.js'; import * as host from './host.js';
const SMTP = [[/@(gmail|googlemail)\.com$/i, 'Gmail', 'smtp.gmail.com', 465, 'https://myaccount.google.com/apppasswords'], [/@(yahoo|ymail|rocketmail)\./i, 'Yahoo', 'smtp.mail.yahoo.com', 465, 'https://login.yahoo.com/account/security'], [/@(icloud|me|mac)\.com$/i, 'iCloud', 'smtp.mail.me.com', 587, 'https://account.apple.com/account/manage'], [/@(zoho|zohomail)\./i, 'Zoho', 'smtp.zoho.com', 465, 'https://accounts.zoho.com/home'], [/@fastmail\./i, 'Fastmail', 'smtp.fastmail.com', 465, 'https://app.fastmail.com/settings/security']];
export const kind = (a) => SMTP.find(([r]) => r.test(a)) ?? null, good = (a) => /^[^\s@<>",;:]+@[^\s@<>",;:]+\.[a-z]{2,}$/i.test(a);
export const list = (s) => [...new Set(String(s ?? '').split(/[\s,;]+/).map((x) => x.replace(/^.*<|>.*$/g, '').trim()).filter(Boolean))];
let prefs, save; export const begin = (p, s) => { prefs = p; save = s; };
const open = async (acc) => { const { createTransport } = await import('nodemailer'); let pass; try { pass = safeStorage.decryptString(Buffer.from(acc.lock, 'base64')); } catch { throw new Friendly('Your email has to be linked again. Open Settings, Email.'); } return createTransport({ ...(acc.test ?? { host: acc.host, port: acc.port, secure: acc.port === 465, requireTLS: acc.port !== 465 }), auth: { user: acc.address, pass }, connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 120000 }); };
/** Links an address with an app password: one made for Mote alone, which can be taken back at any time. Tried out before it is kept, and kept locked with the computer's own sign-in. */
export async function link({ address, pass, test }) {
  address = String(address ?? '').trim(); pass = String(pass ?? '').replace(/\s/g, ''); if (!good(address)) return { error: 'That does not look like an email address.' }; if (/@(outlook|hotmail|live|msn)\./i.test(address)) return { error: 'Microsoft no longer lets small apps send with a password. Email still opens in Outlook, filled in and ready.' };
  const k = kind(address); if (!k && !test) return { error: 'Mote does not know this mail service yet. Email still opens in your mail app, filled in and ready.' }; if (pass.length < 8) return { error: 'Paste the code from the page that opened.' }; if (!safeStorage.isEncryptionAvailable()) return { error: 'This computer cannot keep passwords locked, so Mote will not store one.' };
  const acc = { address, name: k?.[1] ?? 'Email', host: k?.[2], port: k?.[3], lock: safeStorage.encryptString(pass).toString('base64'), ...(test ? { test } : {}) }; let t;
  try { t = await open(acc); await t.verify(); } catch (e) { if (e instanceof Friendly) return { error: e.message }; console.error('mail', e.code); return { error: e.code === 'EAUTH' ? `${acc.name} did not accept that code. It is the one from step 2, not your normal password.` : `${acc.name} could not be reached. Check your internet and try again.` }; } finally { t?.close(); }
  prefs.mail = acc; save(); return { ok: true, name: acc.name, address };
}
export const unlink = () => { delete prefs.mail; save(); return true; };
/** Takes one remembered address off the lists. */
export function forget(a) { prefs.mails = (prefs.mails ?? []).filter((x) => x !== a); prefs.mailFroms = (prefs.mailFroms ?? []).filter((x) => x !== a); if (prefs.mailFrom === a) prefs.mailFrom = prefs.mailFroms[0] ?? ''; save(); return true; }
export const helpPage = (a) => kind(String(a ?? ''))?.[4] ?? null;
let classic = null;
/** The ways to send on this computer, best first. */
export async function ways() {
  const o = []; if (prefs.mail) o.push({ id: 'direct', title: prefs.mail.name, sub: prefs.mail.address });
  if (isWin) { classic ??= await run('reg', ['query', 'HKCU\\Software\\Microsoft\\Office\\16.0\\Outlook\\Profiles'], { signal: null }).then((t) => /Profiles\\./i.test(t), () => false); if (classic) o.push({ id: 'outlook', title: 'Outlook' }); } if (isMac) o.push({ id: 'mac', title: 'Mail' });
  o.push({ id: 'gmail', title: 'Gmail' }, { id: 'app', title: 'My mail app' }); return { from: prefs.mail?.address ?? prefs.mailFrom ?? '', mine: [...new Set([prefs.mail?.address, prefs.mailFrom, ...(prefs.mailFroms ?? [])].filter(Boolean))], ways: o, recent: prefs.mails ?? [], linked: prefs.mail ? { address: prefs.mail.address, name: prefs.mail.name } : null };
}
const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, '\\n');
/** Each mail service has a page that opens with an email already filled in. */
const WEB = { gmail: (o, q) => `https://mail.google.com/mail/?${q({ authuser: o.from, view: 'cm', fs: '1', to: o.to, su: o.subject, body: o.body })}`, hotmail: (o, q) => `https://outlook.live.com/mail/0/deeplink/compose?${q({ to: o.to, subject: o.subject, body: o.body })}`, yahoo: (o, q) => `https://compose.mail.yahoo.com/?${q({ to: o.to, subject: o.subject, body: o.body })}` }, NAME = { gmail: 'Gmail', hotmail: 'Outlook', yahoo: 'Yahoo Mail' };
export async function send({ way, from = '', to, subject = '', text = '', files = [] }, c = {}) {
  const who = list(to), off = who.find((a) => !good(a)); if (off) throw new Friendly(`${off} is not an email address.`); files = files.filter((f) => fs.existsSync(f)); if (files.some((f) => fs.statSync(f).isDirectory())) throw new Friendly('Pack the folder into a zip first, then email that.');
  from = String(from).trim(); if (from && !good(from)) throw new Friendly('Check your own address, in From.'); if (from) { prefs.mailFrom = from; prefs.mailFroms = [...new Set([from, ...(prefs.mailFroms ?? [])])].slice(0, 6); save(); }
  subject = String(subject).replace(/[\r\n]+/g, ' ').slice(0, 300); if (!subject && files.length) subject = files.length > 1 ? `${files.length} files` : path.basename(files[0]); const keep = () => { if (who.length) { prefs.mails = [...new Set([...who, ...(prefs.mails ?? [])])].slice(0, 12); save(); } };
  if (way === 'direct') {
    if (!who.length) throw new Friendly('Who should it go to?'); if (!prefs.mail) throw new Friendly('Link your email in Settings first.'); if (files.reduce((a, f) => a + fs.statSync(f).size, 0) > 18e6) throw new Friendly('Email only takes about 18 MB. Make the file smaller first, or send a link.');
    const t = await open(prefs.mail); c.signal?.addEventListener('abort', () => t.close(), { once: true }); try { await t.sendMail({ from: prefs.mail.address, to: who, subject, text, attachments: files.map((f) => ({ filename: path.basename(f), path: f })) }); } catch (e) { console.error('mail', e.code); throw new Friendly(e.code === 'EAUTH' ? `${prefs.mail.name} no longer accepts the code. Link your email again in Settings.` : e.code === 'EENVELOPE' ? 'That address was refused. Check it and try again.' : 'It was not sent. Check your internet and try again.'); } finally { t.close(); }
    keep(); return { sent: true, note: `Sent to ${who.length > 1 ? `${who.length} people` : who[0]}.` };
  }
  keep();
  if (way === 'outlook') { const f = tmpFile('.json'); fs.writeFileSync(f, JSON.stringify({ to: who.join('; '), subject, text, files })); try { await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', `$ErrorActionPreference='Stop'; $m=[IO.File]::ReadAllText('${f.replace(/'/g, "''")}') | ConvertFrom-Json; $o=New-Object -ComObject Outlook.Application; $i=$o.CreateItem(0); $i.To=$m.to; $i.Subject=$m.subject; $i.Body=$m.text; foreach($x in $m.files){ [void]$i.Attachments.Add($x) }; $i.Display()`], { signal: null }); return { note: 'Ready in Outlook. Press Send there.' }; } catch (e) { console.error('outlook', e.message); throw new Friendly('Outlook did not open the message. Try another way of sending.'); } finally { fs.rmSync(f, { force: true }); } }
  if (way === 'mac') { await host.awake('Mail', `${files.map((f, i) => `set f${i} to (POSIX file "${esc(f)}") as alias`).join('\n')}\ntell application "Mail"\nset m to make new outgoing message with properties {subject:"${esc(subject)}", content:"${esc(text)}\\n\\n", visible:true}\ntell m\n${who.map((a) => `make new to recipient at end of to recipients with properties {address:"${esc(a)}"}`).join('\n')}\n${files.map((_, i) => `tell content to make new attachment with properties {file name:f${i}} at after the last paragraph`).join('\n')}\nend tell\nactivate\nend tell`); return { note: 'Ready in Mail. Press Send there.' }; }
  if (files.length) await host.copyFiles(files);
  const q = (o) => Object.entries(o).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&'), body = text.slice(0, 1600);
  await shell.openExternal(WEB[way] ? WEB[way]({ from, to: who.join(','), subject, body }, q) : `mailto:${who.map(encodeURIComponent).join(',')}?${q({ subject, body })}`);
  return { note: files.length ? `Ready in ${NAME[way] ?? 'your mail app'}. Paste to attach your file, then press Send.` : `Ready in ${NAME[way] ?? 'your mail app'}. Press Send there.` };
}
