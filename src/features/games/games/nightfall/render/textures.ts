import * as THREE from 'three';

/**
 * Small textures drawn in code (no image decoding needed on phones): soft glow, smoke puff and muzzle flash star. DataTextures upload the same in expo-gl and browsers.
 */
function make(size: number, fn: (u: number, v: number) => [number, number, number, number]): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = fn((x + 0.5) / size, (y + 0.5) / size);
      const i = (y * size + x) * 4;
      data[i] = Math.round(Math.min(1, Math.max(0, r)) * 255);
      data[i + 1] = Math.round(Math.min(1, Math.max(0, g)) * 255);
      data[i + 2] = Math.round(Math.min(1, Math.max(0, b)) * 255);
      data[i + 3] = Math.round(Math.min(1, Math.max(0, a)) * 255);
    }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

let cache: ReturnType<typeof build> | null = null;

function hash(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function noise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function build() {
  const glow = make(64, (u, v) => {
    const d = Math.hypot(u - 0.5, v - 0.5) * 2;
    const a = Math.max(0, 1 - d) ** 2.2;
    return [1, 1, 1, a];
  });
  const smoke = make(64, (u, v) => {
    const d = Math.hypot(u - 0.5, v - 0.5) * 2;
    const n = noise(u * 6, v * 6) * 0.6 + noise(u * 13, v * 13) * 0.4;
    const a = Math.max(0, 1 - d) ** 1.5 * (0.55 + 0.45 * n);
    return [1, 1, 1, a];
  });
  // Muzzle flash: a ragged burst with a white-hot middle, a few uneven tongues of flame and soft edges.
  const flash = make(128, (u, v) => {
    const x = u - 0.5;
    const y = v - 0.5;
    const d = Math.hypot(x, y) * 2;
    const ang = Math.atan2(y, x) / Math.PI + 1; // 0..2
    const ring = (k: number, s: number) => {
      const p = ang * k * 0.5;
      const i = Math.floor(p);
      const t = p - i;
      const e = t * t * (3 - 2 * t);
      return hash(i % k, s) * (1 - e) + hash((i + 1) % k, s) * e;
    };
    const reach = 0.16 + 0.5 * ring(9, 3) ** 2.4 + 0.24 * ring(23, 8) ** 2;
    const n = 0.7 + 0.3 * noise(u * 14, v * 14);
    const flame = Math.max(0, 1 - d / reach) ** 1.25 * n;
    const core = Math.max(0, 1 - d / 0.24) ** 1.5;
    const a = Math.min(1, flame * 1.1 + core) * Math.min(1, (1 - d) * 5);
    return [1, 0.62 + 0.38 * Math.min(1, core * 1.6 + flame * 0.3), 0.3 + 0.7 * core, Math.max(0, a)];
  });
  // Fire: a billowing cloud with bright folds and dark gaps, so many of them together boil instead of melting into one ball.
  const flame = make(128, (u, v) => {
    const d = Math.hypot(u - 0.5, v - 0.5) * 2;
    const wx = noise(u * 5 + 3, v * 5) - 0.5;
    const wy = noise(u * 5, v * 5 + 7) - 0.5;
    const n = noise((u + wx * 0.3) * 7, (v + wy * 0.3) * 7) * 0.55 + noise((u + wx * 0.2) * 16, (v + wy * 0.2) * 16) * 0.3 + noise(u * 34, v * 34) * 0.15;
    const fold = Math.max(0, 1 - Math.abs(n - 0.5) * 3.4);
    const edge = Math.max(0, 1 - d - (n - 0.45) * 0.9);
    const a = Math.min(1, edge * 2.4) * (0.12 + 0.88 * fold ** 1.6);
    return [1, 0.75 + 0.25 * fold, 0.5 + 0.5 * fold, Math.max(0, a) * Math.min(1, (1 - d) * 4)];
  });
  // Bullet hole: a dark pit, a bright chipped rim and fine cracks. Scorch: soot thrown outward by an explosion.
  const hole = make(64, (u, v) => {
    const x = u - 0.5;
    const y = v - 0.5;
    const ang = Math.atan2(y, x);
    const d = Math.hypot(x, y) * 2 * (1 + 0.22 * (noise(ang * 2.2 + 9, 3) - 0.5));
    const pit = Math.max(0, 1 - d / 0.24) ** 0.5;
    const chip = Math.max(0, 1 - Math.abs(d - 0.34) / 0.16) * (0.4 + 0.6 * noise(u * 18, v * 18));
    const crack = Math.max(0, 1 - Math.abs(Math.sin(ang * 3.5 + noise(d * 5, 1) * 2)) * 14 * d) * Math.max(0, 0.95 - d) * 0.8;
    const c = pit > 0.05 ? 0.02 : 0.5 * chip;
    return [c, c, c, Math.min(1, pit * 1.3 + chip * 0.75 + crack)];
  });
  const scorch = make(128, (u, v) => {
    const x = u - 0.5;
    const y = v - 0.5;
    const ang = Math.atan2(y, x);
    const d = Math.hypot(x, y) * 2;
    const ray = 0.55 + 0.45 * noise(Math.cos(ang) * 7 + 20, Math.sin(ang) * 7 + 20);
    const a = Math.max(0, 1 - d / ray) ** 0.8 * (0.6 + 0.4 * noise(u * 22, v * 22));
    return [0.012, 0.011, 0.012, Math.min(1, a * 1.25)];
  });
  return { glow, smoke, flash, flame, hole, scorch };
}

export function proceduralTextures() {
  if (!cache) cache = build();
  return cache;
}
