#!/usr/bin/env node
// Count "text pixels" in PNG screenshots (stdlib only: zlib inflate + unfilter).
// A text pixel is one clearly different from the dominant dark background.
// Usage: node scripts/textpixels.mjs <file.png> [...]
// Exit 1 if any file has 0 text pixels or is < 180 KB.
import { readFileSync, statSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

function decodePNG(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let pos = 8, w = 0, h = 0, bitDepth = 0, colorType = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos), type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); bitDepth = data[8]; colorType = data[9]; }
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (bitDepth !== 8) throw new Error('only 8-bit PNG supported, got ' + bitDepth);
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  if (!ch) throw new Error('unsupported color type ' + colorType);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * ch;
  const px = Buffer.alloc(w * h * ch);
  let p = 0;
  for (let y = 0; y < h; y++) {
    const f = raw[p++];
    const row = raw.subarray(p, p + stride); p += stride;
    const prev = y ? px.subarray((y - 1) * stride, y * stride) : null;
    const out = px.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? out[x - ch] : 0, b = prev ? prev[x] : 0, c = (x >= ch && prev) ? prev[x - ch] : 0;
      const v = row[x];
      if (f === 0) out[x] = v;
      else if (f === 1) out[x] = (v + a) & 255;
      else if (f === 2) out[x] = (v + b) & 255;
      else if (f === 3) out[x] = (v + ((a + b) >> 1)) & 255;
      else if (f === 4) { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); out[x] = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255; }
      else throw new Error('bad filter ' + f);
    }
  }
  return { w, h, ch, px };
}

function toRGB(d, i) {
  const o = i * d.ch;
  if (d.ch === 1) return [d.px[o], d.px[o], d.px[o]];
  if (d.ch === 2) return [d.px[o], d.px[o], d.px[o]]; // gray+alpha: ignore alpha
  if (d.ch === 3) return [d.px[o], d.px[o + 1], d.px[o + 2]];
  return [d.px[o], d.px[o + 1], d.px[o + 2]]; // RGBA: ignore alpha
}

const files = process.argv.slice(2);
if (!files.length) { console.error('usage: textpixels.mjs <file.png> [...]'); process.exit(2); }
let bad = 0;
for (const f of files) {
  const size = statSync(f).size;
  const d = decodePNG(readFileSync(f));
  // dominant background: most common quantized color (sample every 7th pixel)
  const hist = new Map();
  const total = d.w * d.h;
  for (let i = 0; i < total; i += 7) {
    const [r, g, b] = toRGB(d, i);
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    hist.set(key, (hist.get(key) || 0) + 1);
  }
  let bgKey = 0, bgN = 0;
  for (const [k, v] of hist) if (v > bgN) { bgN = v; bgKey = k; }
  const bg = [((bgKey >> 8) & 15) * 17, ((bgKey >> 4) & 15) * 17, (bgKey & 15) * 17];
  let text = 0;
  for (let i = 0; i < total; i++) {
    const [r, g, b] = toRGB(d, i);
    if (Math.abs(r - bg[0]) + Math.abs(g - bg[1]) + Math.abs(b - bg[2]) > 110) text++;
  }
  const kb = (size / 1024).toFixed(1);
  const okSize = size >= 180 * 1024, okText = text > 0;
  console.log(`${f}: ${d.w}x${d.h} size=${kb} KB (${okSize ? '>=180KB OK' : 'UNDER 180KB'}) text_pixels=${text.toLocaleString('en-US')} bg=rgb(${bg.join(',')}) ${okText ? 'TEXT OK' : 'NO TEXT'}`);
  if (!okSize || !okText) bad++;
}
process.exit(bad ? 1 : 0);
