import * as THREE from 'three';

import { drawn } from '../../../kit/stage/pictures';
import type { GliderLook } from '../skins';

/** The cloth of a patterned wing, from the body (x 0) to the tip (x 1), from the front edge (y 0) to the back (y 1). Made once, at the start of a match. */
export function wingPicture(cloth: THREE.Color, ink: THREE.Color, kind: NonNullable<GliderLook[2]>): THREE.DataTexture {
  const [a, b] = [cloth, ink].map((c) => { const q = c.clone().convertLinearToSRGB(); return [q.r * 255, q.g * 255, q.b * 255]; }) as [number[], number[]];
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  const soft = (v: number, w: number) => clamp(v / w + 0.5);
  const wave = (x: number) => Math.sin(x * 11.3) * 0.5 + Math.sin(x * 23.7 + 1.3) * 0.3 + Math.sin(x * 41.1 + 4) * 0.2;
  const [W, H] = [256, 160];
  return drawn(W, H, (px, py) => {
    const [x, y] = [(px + 0.5) / W, (py + 0.5) / H];
    let k = 0;
    let light = 1;
    if (kind === 'check') k = (Math.floor(x * 8) + Math.floor(y * 5)) % 2;
    else if (kind === 'feather') {
      // three rows of feathers, each over the one behind it
      for (const [from, to, n, tone] of [[0.5, 1, 9, 0.85], [0.24, 0.68, 11, 0.45], [0, 0.36, 13, 0.12]] as const) {
        const u = x * n - 0.5 * ((n + 1) % 2);
        const f = u - Math.floor(u) - 0.5;
        const end = to - 0.12 * (Math.abs(f) * 2) ** 2.4;
        if (y > end) continue;
        const v = clamp((y - from) / (to - from));
        k = tone + 0.15 * v; light = (0.72 + 0.28 * clamp((0.5 - Math.abs(f)) * 7)) * (1 - 0.3 * clamp(1 - (end - y) * 40)) * (Math.abs(f) < 0.035 ? 1.2 : 1) * (0.94 + 0.06 * Math.sin((v * 46 + Math.abs(f) * 30)));
      }
    } else if (kind === 'flame') {
      const tongue = (n: number, low: number, high: number, off: number) => { const f = Math.abs((((x * n + off + wave(y) * 0.09) % 1) + 1) % 1 - 0.5) * 2; return low + (high - low) * f ** 0.7 + wave(x + off) * 0.05; };
      k = soft(y - tongue(5, 0.16, 0.66, 0.2), 0.03); light = 1;
      if (y > tongue(4, 0.5, 1.05, 0.7)) { k = 1; light = 0.55; }
      if (y < tongue(6, 0.02, 0.3, 0.45)) { k = -0.35; light = 1.05; }
    } else {
      // stars in rows, small ones between them, a hem along the back
      const star = (cx: number, cy: number, r: number) => { const [dx, dy] = [(x - cx) * 1.6, y - cy]; const ang = Math.atan2(dy, dx) + Math.PI / 2; const seg = (((ang % (Math.PI * 0.4)) + Math.PI * 0.4) % (Math.PI * 0.4)) - Math.PI * 0.2; const edge = (r * 0.42) / Math.max(0.2, Math.cos(Math.abs(seg) - Math.PI * 0.2 + 0.98) + 0.05); return soft(Math.min(r, edge) - Math.hypot(dx, dy), 0.012); };
      for (const [cx, cy, r] of [[0.1, 0.3, 0.13], [0.34, 0.56, 0.16], [0.56, 0.24, 0.12], [0.74, 0.6, 0.15], [0.9, 0.28, 0.1], [0.14, 0.7, 0.07], [0.3, 0.16, 0.06], [0.54, 0.72, 0.07], [0.78, 0.2, 0.05], [0.95, 0.62, 0.06]] as const) k = Math.max(k, star(cx, cy, r));
      if (y > 0.9) k = 1;
      light = 0.85 + 0.3 * (1 - y);
    }
    return [0, 1, 2].map((i) => Math.max(0, Math.min(255, (a[i]! * (1 - k) + b[i]! * k) * light))).concat(255) as unknown as [number, number, number, number];
  }, false);
}
