import sharp from 'sharp'; import fs from 'node:fs'; import path from 'node:path';
const d = process.argv[2], pre = process.argv[3], f = fs.readdirSync(d).filter((x) => x.startsWith(pre) && x.endsWith('.png')), W = 440;
const m = await sharp(path.join(d, f[0])).metadata(), y = Math.max(0, m.height - 640);
const parts = await Promise.all(f.map(async (n, i) => ({ input: await sharp(path.join(d, n)).extract({ left: 0, top: y, width: m.width, height: Math.min(640, m.height) }).toBuffer(), left: (i % 4) * (m.width + 8), top: Math.floor(i / 4) * 648 })));
await sharp({ create: { width: 4 * (m.width + 8), height: Math.ceil(f.length / 4) * 648, channels: 3, background: '#fff' } }).composite(parts).png().toFile(path.join(d, `sheet-${pre}.png`));
console.log(m.width, m.height);
