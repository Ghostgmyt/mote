// Peak memory and time of the background remover with different settings.
import path from 'node:path'; import sharp from 'sharp'; import { env, AutoModel, AutoProcessor, RawImage, Tensor } from '@huggingface/transformers';
env.localModelPath = path.resolve('models'); env.allowRemoteModels = false; const [, , mode, size, threads] = process.argv, F = process.env.MOTE_FX;
let peak = 0; const w = setInterval(() => { peak = Math.max(peak, process.memoryUsage().rss); }, 60);
const so = mode === 'lean' ? { enableCpuMemArena: false, enableMemPattern: false, executionMode: 'sequential' } : {}; if (threads) so.intraOpNumThreads = +threads;
try {
  const m = await AutoModel.from_pretrained('cutout', { dtype: 'fp16', device: 'cpu', session_options: so }), p = await AutoProcessor.from_pretrained('cutout'), t0 = Date.now();
  const { data, info } = await sharp(`${F}/subject.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true }); let { pixel_values: x } = await p(new RawImage(new Uint8ClampedArray(data), info.width, info.height, info.channels));
  if (+size !== 1024) { const s = +size, a = await sharp(data, { raw: info }).resize(s, s, { fit: 'fill' }).raw().toBuffer(), f = new Float32Array(3 * s * s), M = [0.485, 0.456, 0.406], S = [0.229, 0.224, 0.225]; for (let i = 0; i < s * s; i++) for (let c = 0; c < 3; c++) f[c * s * s + i] = (a[i * 3 + c] / 255 - M[c]) / S[c]; x = new Tensor('float32', f, [1, 3, s, s]); }
  const o = await m({ input_image: x }); clearInterval(w); const u = process.resourceUsage().maxRSS / 1048576; const v = Object.values(o)[0]; console.log(mode, size, threads ?? '', `${((Date.now() - t0) / 1000).toFixed(1)}s  peak ${(Math.max(peak / 1073741824, u)).toFixed(1)} GB  out ${v.dims}`);
} catch (e) { console.log(mode, size, 'FAILED', e.message.slice(0, 160)); }
