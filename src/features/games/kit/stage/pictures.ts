import * as THREE from 'three';

/** Pictures worked out point by point (no canvas on the phone). `paint` gets the point and answers red, green, blue and cover, 0..255. */
export function drawn(w: number, h: number, paint: (x: number, y: number) => readonly [number, number, number, number], repeat = true): THREE.DataTexture {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) data.set(paint(x, y), (y * w + x) * 4);
  const t = new THREE.DataTexture(data, w, h);
  if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** A sky: `low` at the bottom of the screen, `top` at the top. */
export function skyPicture(top: string, low: string): THREE.DataTexture {
  const [a, b] = [new THREE.Color(top), new THREE.Color(low)];
  return drawn(1, 64, (_, y) => { const c = b.clone().lerp(a, Math.min(1, (y / 63) * 1.25)).convertLinearToSRGB(); return [c.r * 255, c.g * 255, c.b * 255, 255]; }, false);
}
