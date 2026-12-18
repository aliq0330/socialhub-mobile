import * as THREE from 'three';

/**
 * Small textures drawn in code (no image decoding needed on phones): soft glow, smoke puff, spark, muzzle flash star and the
 * window pattern of the distant city. DataTextures upload the same in expo-gl and browsers.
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
  const flash = make(64, (u, v) => {
    const x = u - 0.5;
    const y = v - 0.5;
    const d = Math.hypot(x, y) * 2;
    const ang = Math.atan2(y, x);
    const star = Math.pow(Math.abs(Math.cos(ang * 3)), 8) * 0.8;
    const a = Math.max(0, 1 - d / (0.35 + star)) ** 1.6;
    return [1, 0.85 + 0.15 * (1 - d), 0.55 + 0.4 * (1 - d), a];
  });
  // Distant city: rows of windows, some lit.
  const city = make(128, (u, v) => {
    const wx = Math.floor(u * 32);
    const wy = Math.floor(v * 64);
    const inX = (u * 32) % 1 > 0.3;
    const inY = (v * 64) % 1 > 0.35;
    const lit = hash(wx, wy) > 0.72;
    const warm = hash(wy, wx) > 0.4;
    if (inX && inY && lit) return warm ? [1, 0.78, 0.45, 1] : [0.7, 0.85, 1, 1];
    return [0.025, 0.03, 0.045, 1];
  });
  city.wrapS = THREE.RepeatWrapping;
  city.wrapT = THREE.RepeatWrapping;
  city.magFilter = THREE.NearestFilter;
  // Ground decals: a dark wet blotch for puddles (alpha falls off at the rim).
  const puddle = make(64, (u, v) => {
    const d = Math.hypot(u - 0.5, v - 0.5) * 2;
    const n = noise(u * 5 + 3, v * 5) * 0.35;
    const a = Math.max(0, Math.min(1, (1 - d - n * 0.5) * 4));
    return [1, 1, 1, a];
  });
  // Light streak on wet asphalt (reflection of a lamp): soft vertical bar.
  const streak = make(64, (u, v) => {
    const x = Math.abs(u - 0.5) * 2;
    const a = Math.max(0, 1 - x) ** 2 * Math.sin(v * Math.PI) ** 0.8;
    return [1, 1, 1, a];
  });
  return { glow, smoke, flash, city, puddle, streak };
}

export function proceduralTextures() {
  if (!cache) cache = build();
  return cache;
}
