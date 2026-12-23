import * as THREE from 'three';

import { CARD_H } from './places';

/**
 * One playing card as geometry: two sheets and a rim, rounded at the corners, fine enough along its length to bend. Position: x across, y up out
 * of the face, z towards the holder. Attribute `side`: 1 face, 0 back, 0.5 rim. A single geometry is drawn for every card on the table.
 */
export function cardGeometry(detail: number): THREE.BufferGeometry {
  const R = 0.085;
  const T = 0.0055;
  const bends = detail > 0.7 ? 8 : 5;
  const arc = detail > 0.7 ? [0, 0.12, 0.35, 0.65, 1] : [0, 0.3, 1];
  const xs = [...arc.map((a) => -0.5 + R * a), ...arc.map((a) => 0.5 - R * a).reverse()];
  /** Half the length at x: shorter where the corners are round. */
  const half = (x: number) => { const d = Math.max(0, Math.abs(x) - (0.5 - R)); return CARD_H / 2 - R + Math.sqrt(Math.max(0, R * R - d * d)); };
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const side: number[] = [];
  const index: number[] = [];
  const point = (x: number, y: number, z: number, n: readonly [number, number, number], s: number) => { pos.push(x, y, z); nor.push(...n); uv.push(x + 0.5, z / CARD_H + 0.5); side.push(s); return pos.length / 3 - 1; };
  for (const up of [true, false]) {
    const first = pos.length / 3;
    for (const x of xs) for (let j = 0; j <= bends; j += 1) point(x, up ? T : -T, half(x) * ((j / bends) * 2 - 1), [0, up ? 1 : -1, 0], up ? 1 : 0);
    for (let i = 0; i < xs.length - 1; i += 1) {
      for (let j = 0; j < bends; j += 1) {
        const a = first + i * (bends + 1) + j;
        const b = a + bends + 1;
        if (up) index.push(a, a + 1, b, b, a + 1, b + 1); else index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  // The rim, all the way round.
  const ring: [number, number, number, number][] = [];
  for (let i = 0; i < xs.length; i += 1) ring.push([xs[i]!, half(xs[i]!), xs[i]! / 0.5, 1]);
  for (let j = bends - 1; j > 0; j -= 1) ring.push([0.5, half(0.5) * ((j / bends) * 2 - 1), 1, 0]);
  for (let i = xs.length - 1; i >= 0; i -= 1) ring.push([xs[i]!, -half(xs[i]!), xs[i]! / 0.5, -1]);
  for (let j = 1; j < bends; j += 1) ring.push([-0.5, half(0.5) * ((j / bends) * 2 - 1), -1, 0]);
  const start = pos.length / 3;
  for (const [x, z, nx, nz] of ring) { const l = Math.hypot(nx, nz) || 1; point(x, T, z, [nx / l, 0, nz / l], 0.5); point(x, -T, z, [nx / l, 0, nz / l], 0.5); }
  for (let i = 0; i < ring.length; i += 1) { const a = start + i * 2; const b = start + ((i + 1) % ring.length) * 2; index.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('side', new THREE.Float32BufferAttribute(side, 1));
  g.setIndex(index);
  return g;
}

/** A soft card-shaped spot (alpha only): shadows and halos. `edge` = where the falling off begins, 0..1 of the way out. */
export function softCard(edge = 0.62): THREE.DataTexture {
  const [w, h] = [48, 68];
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const dx = Math.max(0, Math.abs((x + 0.5) / w - 0.5) * 2 - edge) / (1 - edge);
      const dy = Math.max(0, Math.abs((y + 0.5) / h - 0.5) * 2 - (1 - (1 - edge) * (w / h))) / ((1 - edge) * (w / h));
      const k = Math.max(0, 1 - Math.hypot(dx, dy));
      const i = (y * w + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(255 * k * k * (3 - 2 * k));
    }
  }
  const t = new THREE.DataTexture(data, w, h);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
