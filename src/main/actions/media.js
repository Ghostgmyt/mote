import fsp from 'node:fs/promises';
import { Friendly, outPath, tmpFile, ff, probe, kindOf, run, ffmpegPath } from '../util.js';
import { model3 } from '../ai.js';

const each = (fn) => async (c) => { const o = []; for (const f of c.files) { const p = await probe(f).catch(() => { throw new Friendly('This file could not be opened. It may be damaged.'); }); o.push(await fn(f, { ...c, info: p, go: (a, out, d = p.duration) => ff(a, out, { ...c, duration: d }) })); } return { files: o }; };
const even = 'scale=trunc(iw/2)*2:trunc(ih/2)*2';
const x264 = ['-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart'];

export function parseTime(s) {
  s = String(s).trim();
  if (/^\d+(:\d{1,2}){1,2}(\.\d+)?$/.test(s)) return s.split(':').reduce((a, b) => a * 60 + +b, 0);
  let t = 0, hit = false;
  for (const [, n, u] of s.matchAll(/(\d+(?:\.\d+)?)\s*(h|m|s|$)/gi)) { t += +n * ({ h: 3600, m: 60 }[u.toLowerCase()] ?? 1); hit = true; }
  if (!hit) throw new Friendly('Type times like 0:10 to 0:45.');
  return t;
}
const range = (s, dur) => {
  const [a, b] = String(s).split(/\s*(?:-|–|\bto\b)\s*/i); const from = b == null ? 0 : parseTime(a), to = /end/i.test(b ?? '') ? dur : parseTime(b ?? a);
  if (to <= from || from >= dur) throw new Friendly(`Pick a part inside the file, which is ${Math.round(dur)} seconds long.`);
  return [from, Math.min(to, dur)];
};
const clock = (t, sep = ',') => { t = Math.round(t * 1000) / 1000; const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = Math.floor(t % 60), ms = Math.round((t % 1) * 1000) % 1000, z = (n, l = 2) => String(n).padStart(l, '0'); return `${z(h)}:${z(m)}:${z(s)}${sep}${z(ms, 3)}`; };

async function listen(c, f) {
  const info = await probe(f); if (!info.hasAudio) throw new Friendly('There is no sound in this file.');
  const pcm = tmpFile('.f32');
  try {
    await run(ffmpegPath(), ['-v', 'error', '-nostdin', '-i', f, '-vn', '-ac', '1', '-ar', '16000', '-f', 'f32le', pcm], { signal: c.signal });
    const lines = await model3('transcribe', { pcm }, c); if (!lines.length) throw new Friendly('No speech was heard in this file.');
    return lines;
  } finally { await fsp.rm(pcm, { force: true }); }
}

export default [
  { id: 'vid-small', title: 'Make smaller', icon: 'shrink', kinds: ['video'], many: true, rank: 95, words: 'compress reduce size smaller whatsapp email discord',
    options: [{ label: 'Good for sharing', value: { h: 1080, crf: 27 } }, { label: 'As small as possible', value: { h: 720, crf: 32 } }],
    run: each((f, { opt, go }) => go(['-i', f, '-vf', `scale=-2:'min(${opt.h},trunc(ih/2)*2)'`, ...x264, '-crf', String(opt.crf)], outPath(f, '.mp4', 'small'))) },
  { id: 'vid-mp4', title: 'Turn into MP4', icon: 'file-video', kinds: ['video'], many: true, rank: 80, words: 'convert mov mkv format play anywhere', run: each((f, { go }) => go(['-i', f, '-vf', even, ...x264, '-crf', '21'], outPath(f, '.mp4'))) },
  { id: 'vid-gif', title: 'Turn into GIF', icon: 'image-play', kinds: ['video'], rank: 78, words: 'animated gif convert meme', run: each((f, { go, info }) => { if (info.duration > 60) throw new Friendly('GIFs work best under a minute. Cut the part you want first.'); return go(['-i', f, '-filter_complex', "fps=14,scale='min(560,iw)':-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4"], outPath(f, '.gif')); }) },
  { id: 'vid-audio', title: 'Save just the sound', icon: 'music', kinds: ['video'], many: true, rank: 85, words: 'extract audio mp3 sound music', run: each((f, { go, info }) => { if (!info.hasAudio) throw new Friendly('This video has no sound.'); return go(['-i', f, '-vn', '-c:a', 'libmp3lame', '-q:a', '2'], outPath(f, '.mp3')); }) },
  { id: 'cut', title: 'Cut out a part', icon: 'scissors', kinds: ['video', 'audio'], rank: 88, words: 'trim clip shorten', ask: 'From and to, like 0:10 to 0:45',
    run: each((f, { opt, go, info }) => { const [a, b] = range(opt, info.duration), v = kindOf(f) === 'video'; return go(['-ss', String(a), '-i', f, '-t', String(b - a), ...(v ? ['-vf', even, ...x264, '-crf', '20'] : ['-c:a', 'libmp3lame', '-q:a', '2'])], outPath(f, v ? '.mp4' : '.mp3', 'cut'), b - a); }) },
  { id: 'transcribe', title: 'Write down what is said', icon: 'captions', kinds: ['video', 'audio'], rank: 90, words: 'transcribe transcript speech text whisper lecture meeting voice note', run: async (c) => ({ text: (await listen(c, c.files[0])).map((l) => l.text).join(' ') }) },
  { id: 'subtitles', title: 'Make a subtitle file', icon: 'subtitles', kinds: ['video', 'audio'], rank: 60, words: 'srt captions', run: async (c) => { const l = await listen(c, c.files[0]), out = outPath(c.files[0], '.srt'); await fsp.writeFile(out, l.map((x, i) => `${i + 1}\n${clock(x.start)} --> ${clock(x.end)}\n${x.text}\n`).join('\n'), { flag: 'wx' }); return { files: [out] }; } },
  { id: 'vid-mute', title: 'Remove the sound', icon: 'volume-x', kinds: ['video'], many: true, rank: 50, words: 'mute silent', run: each((f, { go }) => go(['-i', f, '-an', '-c:v', 'copy'], outPath(f, null, 'silent'))) },
  { id: 'speed', title: 'Change the speed', icon: 'gauge', kinds: ['video', 'audio'], rank: 48, words: 'faster slower slow motion timelapse', options: [{ label: '1.5 times faster', value: 1.5 }, { label: 'Twice as fast', value: 2 }, { label: 'Half speed', value: 0.5 }],
    run: each((f, { opt, go, info }) => { const v = kindOf(f) === 'video', a = info.hasAudio ? ['-filter:a', `atempo=${opt}`] : []; return go(['-i', f, ...(v ? ['-filter:v', `setpts=PTS/${opt},${even}`, ...a, ...x264, '-crf', '20'] : [...a, '-c:a', 'libmp3lame', '-q:a', '2'])], outPath(f, v ? '.mp4' : '.mp3', opt > 1 ? 'faster' : 'slower'), info.duration / opt); }) },
  { id: 'vid-frame', title: 'Save a still picture', icon: 'camera', kinds: ['video'], rank: 45, words: 'frame screenshot thumbnail', ask: 'At what time, like 0:12', run: each((f, { opt, go, info }) => { const t = parseTime(opt); if (t >= info.duration) throw new Friendly(`This video is ${Math.round(info.duration)} seconds long.`); return go(['-ss', String(t), '-i', f, '-frames:v', '1', '-update', '1'], outPath(f, '.png', `at ${Math.round(t)}s`)); }) },
  { id: 'vid-turn', title: 'Rotate', icon: 'rotate-cw', kinds: ['video'], rank: 40, words: 'turn sideways', options: [{ label: 'Right', value: 'transpose=1' }, { label: 'Left', value: 'transpose=2' }, { label: 'Upside down', value: 'hflip,vflip' }], run: each((f, { opt, go }) => go(['-i', f, '-vf', `${opt},${even}`, ...x264, '-crf', '20'], outPath(f, '.mp4', 'turned'))) },
  { id: 'aud-convert', title: 'Change format', icon: 'replace', kinds: ['audio'], many: true, rank: 85, words: 'convert mp3 wav m4a flac', options: [{ label: 'MP3', value: ['.mp3', '-c:a', 'libmp3lame', '-q:a', '2'] }, { label: 'WAV', value: ['.wav'] }, { label: 'M4A', value: ['.m4a', '-c:a', 'aac', '-b:a', '192k'] }, { label: 'FLAC', value: ['.flac'] }], run: each((f, { opt: [e, ...a], go }) => go(['-i', f, '-vn', ...a], outPath(f, e))) },
  { id: 'aud-loud', title: 'Even out the volume', icon: 'audio-lines', kinds: ['audio', 'video'], many: true, rank: 55, words: 'louder normalize quiet volume boost', run: each((f, { go, info }) => { if (!info.hasAudio) throw new Friendly('There is no sound in this file.'); const v = kindOf(f) === 'video'; return go(['-i', f, '-af', 'loudnorm=I=-15:TP=-1.5:LRA=11', '-ar', '48000', ...(v ? ['-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k'] : ['-c:a', 'libmp3lame', '-q:a', '2'])], outPath(f, v ? null : '.mp3', 'even')); }) },
  { id: 'aud-join', title: 'Join into one', icon: 'combine', kinds: ['audio'], min: 2, many: true, rank: 100, words: 'merge combine', run: async (c) => ({ files: [await ff([...c.files.flatMap((f) => ['-i', f]), '-filter_complex', `${c.files.map((_, i) => `[${i}:a]aresample=48000,aformat=channel_layouts=stereo[a${i}];`).join('')}${c.files.map((_, i) => `[a${i}]`).join('')}concat=n=${c.files.length}:v=0:a=1`, '-c:a', 'libmp3lame', '-q:a', '2'], outPath(c.files[0], '.mp3', 'joined'), c)] }) },
];
