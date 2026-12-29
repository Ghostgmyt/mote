// Bigger AIs, through accounts the person already has, and a view of what Claude Code is doing.
// Nothing here ever approves anything by itself: a request waits for a click, or goes back to Claude's own prompt.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import crypto from 'node:crypto'; import { spawn } from 'node:child_process';
import { isWin, Friendly } from './util.js';
const HOME = process.env.MOTE_CLAUDE_HOME || os.homedir(), FILE = path.join(HOME, '.claude', 'settings.json'), PORT = +process.env.MOTE_CLAUDE_PORT || 47812, MARK = '/mote-island/';
const EVENTS = { UserPromptSubmit: 5, PreToolUse: 5, PostToolUse: 5, PermissionRequest: 120, Notification: 5, Stop: 5, SessionEnd: 5 };
let server = null, tell = () => {}, key = ''; const sessions = new Map(), asking = new Map();

// ---------- Claude Code ----------
const readSettings = () => { let t; try { t = fs.readFileSync(FILE, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return {}; throw e; } const v = JSON.parse(t.replace(/^\uFEFF/, '') || '{}'); if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('not an object'); return v; };
const without = (s) => { if (!s.hooks || typeof s.hooks !== 'object') return s; const hooks = {}; for (const [e, l] of Object.entries(s.hooks)) { if (!Array.isArray(l)) { hooks[e] = l; continue; } const keep = l.map((g) => (Array.isArray(g?.hooks) ? { ...g, hooks: g.hooks.filter((h) => !String(h?.url ?? '').includes(MARK)) } : g)).filter((g) => !Array.isArray(g?.hooks) || g.hooks.length); if (keep.length) hooks[e] = keep; } const { hooks: _, ...rest } = s; return Object.keys(hooks).length ? { ...rest, hooks } : rest; };
function writeSettings(change) {
  let s; try { s = readSettings(); } catch { throw new Friendly('Claude’s settings file could not be read, so it was left alone. Fix or move ~/.claude/settings.json, then try again.'); }
  const next = change(without(s)); fs.mkdirSync(path.dirname(FILE), { recursive: true }); const real = fs.existsSync(FILE) ? fs.realpathSync(FILE) : FILE;
  if (fs.existsSync(real) && !fs.existsSync(`${real}.before-mote`)) fs.copyFileSync(real, `${real}.before-mote`);
  fs.writeFileSync(`${real}.mote-new`, `${JSON.stringify(next, null, 2)}\n`); fs.renameSync(`${real}.mote-new`, real);
}
export const isLinked = () => { try { return JSON.stringify(readSettings().hooks ?? {}).includes(MARK); } catch { return false; } };
export function link(k) { key = k; writeSettings((s) => { const hooks = { ...(s.hooks ?? {}) }; for (const [e, timeout] of Object.entries(EVENTS)) hooks[e] = [...(Array.isArray(hooks[e]) ? hooks[e] : []), { hooks: [{ type: 'http', url: `http://127.0.0.1:${PORT}${MARK}${key}`, timeout }] }]; return { ...s, hooks }; }); }
export const unlink = () => { if (isLinked()) writeSettings((s) => s); };

/** Claude writes with marks for bold, lists and links. In one small card they are only noise. */
export const unmark = (t) => String(t ?? '').replace(/```[\s\S]*?```/g, ' ').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '').replace(/^\s*\|?[-:| ]{3,}\|?\s*$/gm, '').replace(/(\*\*|__|~~|`)/g, '').replace(/(^|\s)[*_](\S[^*_]*)[*_](?=\s|[.,!?]|$)/g, '$1$2').replace(/\s*\|\s*/g, ' ');
const short = (t, n = 160) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, n), base = (p) => path.basename(String(p ?? '').replace(/\\/g, '/'));
export function step(name, i = {}) {
  switch (name) {
    case 'Bash': case 'PowerShell': return i.description ? short(i.description) : `Running ${short(i.command, 100)}`; case 'Read': return `Reading ${base(i.file_path)}`; case 'Edit': case 'MultiEdit': case 'NotebookEdit': return `Changing ${base(i.file_path ?? i.notebook_path)}`; case 'Write': return `Writing ${base(i.file_path)}`;
    case 'Grep': case 'Glob': return `Looking for ${short(i.pattern, 60)}`; case 'WebFetch': return `Reading ${short(i.url, 80)}`; case 'WebSearch': return `Searching for ${short(i.query, 80)}`; case 'Agent': case 'Task': return short(i.description) || 'Asking a helper'; default: return `Using ${short(String(name).replace(/^mcp__/, '').replace(/_+/g, ' '), 60)}`;
  }
}
/** The same in one word, for the small island. */
export const doing = (n) => (/^(Edit|MultiEdit|NotebookEdit|Write)$/.test(n) ? 'Editing' : /^(Read|WebFetch)$/.test(n) ? 'Reading' : /^(Grep|Glob|WebSearch|ToolSearch)$/.test(n) ? 'Searching' : /^(Bash|PowerShell)$/.test(n) ? 'Running' : 'Working');
/** What exactly would run, in full: the person has to see all of it before they say yes. */
export const exact = (name, i = {}) => (i.command ?? (i.file_path ? `${i.file_path}${i.new_string != null ? `\n\n${i.new_string}` : i.content != null ? `\n\n${i.content}` : ''}` : i.url ?? JSON.stringify(i, null, 2)));
const show = () => [...sessions.values()].filter((s) => Date.now() - s.at < 6 * 36e5).sort((a, b) => b.at - a.at).slice(0, 6).map(({ id, name, state, step: st, last, at, tool, what, doing }) => ({ id, name, state, step: st, last, at, tool, what, doing }));
export const list = show;
const push = (event) => tell({ list: show(), event });
/** The name a session has in Claude, from the end of its own notes on this computer. It can change, so it is looked up again. Without one it is the folder. */
export async function nameOf(file, max = 1 << 19) {
  if (!/\.jsonl$/.test(String(file ?? ''))) return null; let h; try {
    h = await fs.promises.open(file, 'r'); const { size } = await h.stat(), n = Math.min(size, max), b = Buffer.alloc(n); await h.read(b, 0, n, size - n);
    const l = b.toString('utf8').split('\n'); for (let i = l.length - 1; i >= 0; i--) if (/"type":"custom-title"/.test(l[i].slice(0, 200))) try { const t = JSON.parse(l[i]).customTitle; if (t) return short(t, 60); } catch {}
  } catch {} finally { await h?.close().catch(() => {}); } return null;
}
const naming = async (s, m) => { const n = await Promise.race([nameOf(m.transcript_path), new Promise((r) => setTimeout(r, 600, null))]); if (n) s.name = n; };
function heard(m, res) {
  const id = String(m.session_id ?? '?').slice(0, 80), s = sessions.get(id) ?? { id, name: base(m.cwd) || 'Claude Code', state: 'working', step: 'Starting', at: Date.now() }; if (m.hook_event_name !== 'SessionEnd') sessions.set(id, s); s.at = Date.now(); const done = () => { res.writeHead(200); res.end(); };
  switch (m.hook_event_name) {
    case 'UserPromptSubmit': Object.assign(s, { state: 'working', step: short(m.prompt) || 'Thinking', last: null, doing: 'Thinking' }); done(); naming(s, m).then(() => push()); return push();
    case 'PreToolUse': if (s.state !== 'asking') Object.assign(s, { state: 'working', step: step(m.tool_name, m.tool_input), doing: doing(m.tool_name) }); done(); return push();
    case 'PostToolUse': if (s.state === 'asking' && !asking.has(id)) s.state = 'working'; done(); return push();
    case 'Notification': done(); return;
    case 'Stop': answer(id, null); Object.assign(s, { state: 'done', doing: null, step: 'Finished', last: short(unmark(m.last_assistant_message), 600) }); done(); naming(s, m).then(() => push({ kind: 'done', id, name: s.name, text: short(unmark(m.last_assistant_message), 200) })); return;
    case 'SessionEnd': answer(id, null); sessions.delete(id); done(); return push();
    case 'PermissionRequest': {
      answer(id, null); const what = String(exact(m.tool_name, m.tool_input)).slice(0, 20000); Object.assign(s, { state: 'asking', tool: m.tool_name, what, step: step(m.tool_name, m.tool_input) });
      const t = setTimeout(() => answer(id, null), 110e3); asking.set(id, { res, t }); res.on('close', () => { if (asking.get(id)?.res === res) { clearTimeout(t); asking.delete(id); if (s.state === 'asking') s.state = 'working'; push({ kind: 'settled', id }); } });
      naming(s, m).then(() => { if (asking.get(id)?.res === res) push({ kind: 'ask', id, name: s.name, tool: m.tool_name, what, step: s.step }); }); return;
    }
    default: return done();
  }
}
/** When the limit is reached, Claude Code writes down until when, in its own notes on this computer. How much of it is used is never written there, so Mote does not know that. */
const SPAN = { five_hour: 5 * 36e5 }; let limited = null, lookedAt = 0; const noted = new Map();
export function readLimit(text, now = Date.now()) {
  let l = null; for (const line of text.split('\n')) { if (!/"quotaLimits"|"type":"assistant"/.test(line)) continue; try { const j = JSON.parse(line), q = j.quotaLimits; if (q?.status === 'rejected' && q.resetsAt > 0 && !q.isUsingOverage) l = { until: q.resetsAt * 1000, from: q.resetsAt * 1000 - (SPAN[q.rateLimitType] ?? 7 * 864e5) }; else if (j.type === 'assistant' && !j.isApiErrorMessage) l = null; } catch {} }
  return l && l.until > now && l.until < now + 8 * 864e5 ? l : null;
}
export function limit(now = Date.now()) {
  if (now - lookedAt < 14000) return limited && limited.until > now ? limited : null; lookedAt = now; const root = path.join(HOME, '.claude', 'projects'), all = [];
  try { for (const d of fs.readdirSync(root, { withFileTypes: true })) if (d.isDirectory()) for (const f of fs.readdirSync(path.join(root, d.name))) if (f.endsWith('.jsonl')) { const p = path.join(root, d.name, f), s = fs.statSync(p); if (now - s.mtimeMs < 8 * 864e5) all.push({ p, at: s.mtimeMs, size: s.size }); } } catch { return limited = null; }
  const [f] = all.sort((a, b) => b.at - a.at); if (!f) return limited = null; const k = `${f.at}|${f.size}`; if (noted.get(f.p) !== k) { noted.clear(); noted.set(f.p, k); let fd; try { fd = fs.openSync(f.p, 'r'); const n = Math.min(f.size, 4e5), b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, f.size - n); limited = readLimit(b.toString('utf8'), now); } catch { limited = null; } finally { if (fd) fs.closeSync(fd); } }
  return limited && limited.until > now ? limited : null;
}

/** yes, no, or null to leave it to Claude's own prompt. */
export function answer(id, yes) {
  const a = asking.get(id); if (!a) return false; asking.delete(id); clearTimeout(a.t); const s = sessions.get(id); if (s) s.state = 'working'; if (a.res.writableEnded || a.res.destroyed) return false;
  a.res.writeHead(200, { 'Content-Type': 'application/json' }); a.res.end(yes === null ? '' : JSON.stringify({ hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: yes ? { behavior: 'allow' } : { behavior: 'deny', message: 'The person said no.' } } })); push({ kind: 'settled', id }); return true;
}
export function serve(k, fn) {
  stop(); key = k; tell = fn;
  const s = server = http.createServer((q, r) => {
    // Only this computer, only with the key, and never a web page: browsers always send an Origin.
    const want = Buffer.from(`${MARK}${key}`), got = Buffer.from(String(q.url)); if (q.method !== 'POST' || q.headers.origin || !/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(q.headers.host ?? '') || got.length !== want.length || !crypto.timingSafeEqual(got, want)) { r.writeHead(404); return r.end(); }
    let b = '', n = 0; q.setEncoding('utf8'); q.on('data', (d) => { n += d.length; if (n > 8e6) q.destroy(); else b += d; }); q.on('end', () => { try { heard(JSON.parse(b), r); } catch (e) { console.error('claude', e.message); if (!r.headersSent) { r.writeHead(200); r.end(); } } });
  }); s.requestTimeout = 0; s.keepAliveTimeout = 1000;
  return new Promise((ok) => { s.once('error', (e) => { console.error('claude link', e.message); server = null; ok(false); }); s.listen(PORT, '127.0.0.1', () => ok(true)); });
}
export function stop() { for (const id of [...asking.keys()]) answer(id, null); server?.close(); server?.closeAllConnections?.(); server = null; sessions.clear(); }

// ---------- Asking Claude or ChatGPT ----------
const NAMES = { claude: 'Claude', chatgpt: 'ChatGPT' }, CLI = { claude: 'claude', chatgpt: 'codex' }; const where = new Map();
export function find(who) {
  const had = where.get(who); if (had && Date.now() - had.at < 60000) return had.p; const n = CLI[who], dirs = [...(process.env.PATH ?? '').split(path.delimiter), path.join(HOME, '.local/bin'), ...(isWin ? [path.join(process.env.APPDATA ?? '', 'npm')] : ['/opt/homebrew/bin', '/usr/local/bin', path.join(HOME, '.npm-global/bin'), path.join(HOME, '.claude/local')])].filter(Boolean);
  const p = dirs.flatMap((d) => (isWin ? [`${n}.exe`, `${n}.cmd`] : [n]).map((x) => path.join(d, x))).find((x) => fs.existsSync(x)) ?? null; where.set(who, { p, at: Date.now() }); return p;
}
export const forget = () => where.clear();
/** Where to continue in the browser when the command-line app is not installed. Only a short typed question goes in the address, never a file or copied text. */
export const page = (who, q) => (who === 'claude' ? `https://claude.ai/new${q ? `?q=${encodeURIComponent(q)}` : ''}` : `https://chatgpt.com/${q ? `?q=${encodeURIComponent(q)}` : ''}`);
export function ask(who, prompt, { signal, onText = () => {} } = {}) {
  const bin = find(who); if (!bin) return Promise.reject(new Error('missing'));
  const args = who === 'claude' ? ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--no-session-persistence', '--disallowedTools', '*'] : ['exec', '--skip-git-repo-check', '--ephemeral', '--sandbox', 'read-only', '-'], cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'mote-ask-'));
  return new Promise((ok, no) => {
    // The question goes in through the input, never the command line, so nothing in it can be read as a command.
    const cmd = /\.cmd$/i.test(bin), p = spawn(cmd ? `"${bin}"` : bin, cmd ? args.map((a) => (a === '*' ? '"*"' : a)) : args, { cwd, shell: cmd, windowsHide: true, env: { ...process.env, CLAUDECODE: undefined } }); let out = '', buf = '', err = '', text = '', final = null, bad = false;
    const kill = () => { if (isWin) spawn('taskkill', ['/PID', String(p.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); else p.kill(); }; signal?.addEventListener('abort', kill, { once: true });
    p.stdout.setEncoding('utf8').on('data', (d) => { if (who !== 'claude') { out += d; return onText(out.trim()); } buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); try { const m = JSON.parse(l); if (m.type === 'stream_event' && m.event?.delta?.type === 'text_delta') { text += m.event.delta.text; onText(text); } else if (m.type === 'result') { final = m.result; bad = !!m.is_error; } } catch {} } });
    p.stderr.setEncoding('utf8').on('data', (d) => { err = (err + d).slice(-2000); }); p.stdin.on('error', () => {}); p.on('error', no);
    p.on('close', (code) => { signal?.removeEventListener('abort', kill); fs.rm(cwd, { recursive: true, force: true }, () => {}); if (signal?.aborted) return no(Object.assign(new Error('stopped'), { name: 'AbortError' })); const t = (who === 'claude' ? final ?? text : out).trim(), all = `${t} ${err}`;
      if (code || bad || !t) { console.error(who, code, err.slice(-300)); return no(new Friendly(/log ?in|auth|api key|401|credential/i.test(all) ? `${NAMES[who]} is not signed in. Open a terminal, run “${CLI[who]}” once and sign in.` : /limit|quota|429/i.test(all) ? `${NAMES[who]} says you have reached your limit for now.` : `${NAMES[who]} did not answer. Check your internet and try again.`)); } ok(t); });
    p.stdin.end(prompt);
  });
}
