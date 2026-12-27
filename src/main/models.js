// Runs in its own process so heavy work never makes the interface stutter.
import fs from 'node:fs/promises'; import { createWriteStream } from 'node:fs'; import { createHash } from 'node:crypto'; import path from 'node:path';
import os from 'node:os';
import sharp from 'sharp';
import { env, pipeline, AutoModel, AutoProcessor, RawImage } from '@huggingface/transformers';

const dir = process.argv.at(-1);
env.localModelPath = dir; env.cacheDir = dir; env.allowLocalModels = true; env.allowRemoteModels = false;
const port = process.parentPort;
let speech, idle;
// The big files are fetched the first time they are needed, when they did not come with this copy. Each is one exact version, and is only used if it is byte for byte the one that was tested.
const HUB = 'https://huggingface.co/onnx-community', FILES = {
  speech: [['whisper-base/resolve/27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c/onnx', 'encoder_model_quantized.onnx', 23201314, '5862993336bf33acd23736071aae2b32261d3b1b2f37780194460d4ef974dd46'], ['whisper-base/resolve/27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c/onnx', 'decoder_model_merged_quantized.onnx', 53693315, 'fa3ef9902734ce5ae6f9ef2bdb2ba9a6c4b5785b09f4f420ce036573dc9d090b']],
  cutout: [['BiRefNet_lite-ONNX/resolve/de15b22ba131738a16dff04aab8bdf8dc32e3ac1/onnx', 'model_fp16.onnx', 114538221, 'd39b897ceb16ae654c1731f3dba0cf9b368d9cae74b5a57459b455cc8bfec402']],
  'cutout-light': [['ormbg-ONNX/resolve/034e2d884afbab897e10e78fc5bb566b29533fd6/onnx', 'model_fp16.onnx', 88117930, '06e4236d2c2fae771f56b6e4723b6ed870a554b661ea4da4a74f650bbd53cf57']],
};
async function need(name, tell) {
  const todo = []; for (const x of FILES[name]) { const at = path.join(dir, name, 'onnx', x[1]); if ((await fs.stat(at).catch(() => null))?.size !== x[2]) todo.push([...x, at]); } if (!todo.length) return;
  const all = todo.reduce((n, x) => n + x[2], 0); let got = 0, said = 0;
  for (const [from, file, size, sum, at] of todo) {
    const part = `${at}.part`; await fs.mkdir(path.dirname(at), { recursive: true });
    try {
      const r = await fetch(`${HUB}/${from}/${file}`); if (!r.ok) throw new Error(`answer ${r.status}`); const hash = createHash('sha256'), out = createWriteStream(part); let n = 0;
      for await (const c of r.body) { hash.update(c); n += c.length; got += c.length; if (!out.write(c)) await new Promise((ok) => out.once('drain', ok)); if (Date.now() - said > 250) { said = Date.now(); tell(0.02 + 0.9 * got / all, `Fetching this tool, only once: ${Math.round(got / 1e6)} of ${Math.round(all / 1e6)} MB`); } }
      await new Promise((ok, no) => { out.end((e) => (e ? no(e) : ok())); }); if (n !== size || hash.digest('hex') !== sum) throw new Error('not the right file'); await fs.rename(part, at);
    } catch (e) { await fs.rm(part, { force: true }).catch(() => {}); console.error('fetching', name, e.message); throw Object.assign(new Error('This tool has to be fetched once, and that did not work. Check your internet and try again.'), { plain: true }); }
  }
}
const LEAN = { enableCpuMemArena: false, enableMemPattern: false };

async function maskFrom(name, img, tell) {
  await need(name, tell); tell(0.1, 'Looking for the subject');
  const m = await AutoModel.from_pretrained(name, { dtype: 'fp16', device: 'cpu', session_options: LEAN });
  try {
    const x = (await (await AutoProcessor.from_pretrained(name))(img)).pixel_values; tell(0.35, 'Cutting it out');
    const o = await m({ [m.sessions.model.inputNames[0]]: x }), t = Object.values(o)[0], [h, w] = t.dims.slice(-2), v = t.data, data = Buffer.alloc(w * h), raw = name === 'cutout';
    for (let i = 0; i < data.length; i++) data[i] = Math.max(0, Math.min(255, Math.round(255 * (raw ? 1 / (1 + Math.exp(-v[i])) : v[i]))));
    return { data, w, h };
  } finally { await m.dispose(); }   // hand the memory back straight away
}

const tasks = {
  async transcribe({ pcm, language }, tell) {
    await need('speech', tell); tell(0.02, 'Waking up the listener');
    speech ??= await pipeline('automatic-speech-recognition', 'speech', { dtype: 'q8', device: 'cpu' });
    const b = await fs.readFile(pcm);
    const audio = new Float32Array(b.buffer, b.byteOffset, b.byteLength >> 2);
    // Step through the audio ourselves so progress is real and long files stay light on memory.
    const rate = 16000, win = 28 * rate, chunks = [];
    for (let at = 0; at < audio.length; at += win) {
      const part = audio.slice(at, at + win);
      if (part.length < rate / 4) break;
      let peak = 0; for (const s of part) peak = Math.max(peak, Math.abs(s));
      if (peak > 0.005) {
        const r = await speech(part, { return_timestamps: true, ...(language ? { language } : {}) });
        for (const c of r.chunks ?? []) if (c.text.trim()) chunks.push({ start: at / rate + (c.timestamp[0] ?? 0), end: at / rate + (c.timestamp[1] ?? part.length / rate), text: c.text.trim() });
      }
      tell(Math.min(0.99, (at + win) / audio.length), 'Listening');
    }
    return chunks;
  },
  async cutout({ file, out, quality }, tell) {
    const { data, info } = await sharp(file).rotate().removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
    const img = new RawImage(new Uint8ClampedArray(data), info.width, info.height, info.channels);
    // The finest model needs about 7 GB of memory while it works. The light one needs under 1 GB and is much quicker.
    let mask;
    if (quality === 'fine' && os.freemem() > 7.2e9) try { mask = await maskFrom('cutout', img, tell); } catch (e) { console.error('fine cut-out failed, using the light one', e.message); }
    const fell = quality === 'fine' && !mask; mask ??= await maskFrom('cutout-light', img, tell);
    tell(0.95, 'Saving');
    const m = await sharp(mask.data, { raw: { width: mask.w, height: mask.h, channels: 1 } }).resize(info.width, info.height, { fit: 'fill' }).extractChannel(0).raw().toBuffer();
    await sharp(data, { raw: info }).joinChannel(m, { raw: { width: info.width, height: info.height, channels: 1 } }).png().toFile(out);
    return { out, fell };
  },
};
port.on('message', async ({ data: m }) => {
  const tell = (progress, note) => port.postMessage({ id: m.id, progress, note });
  clearTimeout(idle);
  try { port.postMessage({ id: m.id, value: await tasks[m.task](m, tell) }); }
  catch (e) { port.postMessage({ id: m.id, error: e.message, plain: !!e.plain }); }
  idle = setTimeout(async () => { await speech?.dispose(); speech = null; process.exit(0); }, 90000);   // no memory is held while Mote rests
});
