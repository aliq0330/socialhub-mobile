/** Reads the pixels of a small PNG (8 or 16 bits, grey or colour, not interlaced): what the phone writes when a picture is made small. Pure. */
import { unzlibSync } from 'fflate';

import type { Pixels } from './colour.ts';

const CHANNELS: Readonly<Record<number, number>> = { 0: 1, 2: 3, 4: 2, 6: 4 };
const LARGEST = 512;

export function readPng(file: Uint8Array): Pixels | null {
  try {
    const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
    if (view.getUint32(0) !== 0x89504e47) return null;
    let width = 0;
    let height = 0;
    let depth = 0;
    let channels = 0;
    const parts: Uint8Array[] = [];
    for (let at = 8; at + 8 <= file.length; ) {
      const size = view.getUint32(at);
      const name = String.fromCharCode(...file.subarray(at + 4, at + 8));
      const body = file.subarray(at + 8, at + 8 + size);
      if (name === 'IHDR') {
        width = view.getUint32(at + 8);
        height = view.getUint32(at + 12);
        depth = body[8]!;
        channels = CHANNELS[body[9]!] ?? 0;
        if (body[12] !== 0 || channels === 0 || (depth !== 8 && depth !== 16) || width > LARGEST || height > LARGEST) return null;
      } else if (name === 'IDAT') parts.push(body);
      else if (name === 'IEND') break;
      at += size + 12;
    }
    const packed = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let to = 0;
    for (const p of parts) { packed.set(p, to); to += p.length; }
    const raw = unzlibSync(packed);
    const wide = depth / 8;
    const step = channels * wide;
    const line = width * step;
    if (raw.length < (line + 1) * height) return null;
    const out = new Uint8Array(width * height * 4);
    let above = new Uint8Array(line);
    for (let y = 0; y < height; y += 1) {
      const filter = raw[y * (line + 1)]!;
      const row = raw.slice(y * (line + 1) + 1, (y + 1) * (line + 1));
      for (let i = 0; i < line; i += 1) {
        const a = i >= step ? row[i - step]! : 0;
        const b = above[i]!;
        const c = i >= step ? above[i - step]! : 0;
        let add = 0;
        if (filter === 1) add = a;
        else if (filter === 2) add = b;
        else if (filter === 3) add = (a + b) >> 1;
        else if (filter === 4) {
          const p = a + b - c;
          const pa = Math.abs(p - a);
          const pb = Math.abs(p - b);
          const pc = Math.abs(p - c);
          add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        }
        row[i] = (row[i]! + add) & 255;
      }
      for (let x = 0; x < width; x += 1) {
        const from = x * step;
        const grey = channels < 3;
        const o = (y * width + x) * 4;
        out[o] = row[from]!;
        out[o + 1] = row[from + (grey ? 0 : wide)]!;
        out[o + 2] = row[from + (grey ? 0 : 2 * wide)]!;
        out[o + 3] = 255;
      }
      above = row;
    }
    return { width, height, data: out };
  } catch {
    return null;
  }
}
