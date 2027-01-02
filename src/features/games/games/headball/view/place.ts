import * as THREE from 'three';

import { large } from '@/core/gl/halve';

import { loadModel, loadPicture, meshGeometry, packed } from '../../../kit/stage/assets';
import { drawn } from '../../../kit/stage/pictures';
import { bakedMaterial, createMotes, rest } from '../../../kit/stage/baked';
import type { Seat } from '../../../kit/stage/crowd';

import type { PlaceId as Pitch } from '../engine/places';

/**
 * The pitches that are places and no stadium: the court between the houses, the roof over the city, the night in the snow. Each is two models (what is near, what is
 * behind) with a picture that holds its light (`tools/games/headball/pitches.py`); who watches stands where people would stand there.
 */
export type PlaceId = Exclude<Pitch, 'stadium'>;
export const isPlace = (id: string): id is PlaceId => id in PACK;
const PACK = { street: 'headballstreet', roof: 'headballroof', winter: 'headballsnow' } as const;
/** Triangles an old phone draws: the pieces lie from the largest to the smallest (`worlds/order.py`). */
const FEW: Readonly<Record<PlaceId, { near: number; far: number }>> = { street: { near: 13000, far: 15000 }, roof: { near: 11000, far: 9000 }, winter: { near: 13000, far: 15000 } };

export interface Place { group: THREE.Group; seats: Seat[]; update(dt: number): void; dispose(): void }

function seatsOf(id: PlaceId, few: boolean, rand: () => number): Seat[] {
  const out: Seat[] = [];
  const stand = (x: number, y: number, z: number, s = 1) => out.push({ x: x + (rand() - 0.5) * 0.16, y, z, s: s * (0.9 + rand() * 0.24), phase: rand() * 6.3 });
  if (id === 'street') {
    // behind the painted wall, in two rows; the trees, the cats and the cart keep their places
    const taken = (x: number) => [-11.4, -2.3, 5.4, 12.6, 9.7, 10.4].some((t) => Math.abs(x - t) < 0.75);
    for (let x = -13; x < 13; x += few ? 0.95 : 0.62) { if (!taken(x) && rand() < 0.84) stand(x, 0.02, -4.25, 1.1); if (!few && !taken(x) && rand() < 0.55) stand(x + 0.3, 0.02, -6.0, 1.12); }
  } else if (id === 'roof') for (let x = -7.2; x < 7.3; x += few ? 0.8 : 0.56) { if (Math.abs(x) > 0.3 && !(x > 3.6 && x < 7.5) && rand() < 0.86) stand(x, 0.03, -4.5 - rand() * 0.5, 1.1); }
  else for (const s of [-1, 1]) for (let r = 0; r < 3; r += 1) for (let k = 0; k < (few ? 7 : 10); k += 1) if (rand() < 0.88) stand(s * 4 - 2.9 + (k + 0.5) * (5.8 / (few ? 7 : 10)), 0.6 + r * 0.55, -4.45 - r * 0.85);
  return out;
}

export async function loadPlace(id: PlaceId, detail: number, motion: boolean, rand: () => number): Promise<Place> {
  const few = detail < 1;
  const parts = await Promise.all((['near', 'far'] as const).map(async (name) => {
    const [model, picture] = await Promise.all([loadModel(packed(PACK[id], `${name}.glb`)), loadPicture(packed(PACK[id], `${name}.jpg`))]);
    large(picture);
    const g = meshGeometry(model, name);
    g.setDrawRange(0, few ? FEW[id][name] * 3 : Infinity);
    return { g, picture };
  }));
  const group = new THREE.Group();
  const flash = { value: new THREE.Color(0, 0, 0) };
  const air = { street: { color: new THREE.Color('#F4C9A0'), from: 24, to: 60, most: 0.5 }, roof: { color: new THREE.Color('#6B4C8C'), from: 30, to: 80, most: 0.55 }, winter: { color: new THREE.Color('#5C7FB8'), from: 30, to: 95, most: 0.55 } }[id];
  for (const { g, picture } of parts) group.add(new THREE.Mesh(g, bakedMaterial(picture, air, flash, { street: 0.84, roof: 1.25, winter: 1.08 }[id])));
  const time = { value: 0 };
  // what hangs in the air: pollen in the evening sun, sparks over the roofs; snow falls in the scene itself
  if (id !== 'winter' && !few && motion) group.add(id === 'street' ? createMotes(60, [0, 0.3, -3, 22, 6, 8], { color: '#FFD9A0', size: 0.05, rise: 0.02, sway: 0.5, blink: 0.4 }, time) : createMotes(40, [0, 0.5, -4, 22, 7, 6], { color: '#FFB46A', size: 0.045, rise: 0.05, sway: 0.4, blink: 0.7 }, time));
  rest(group);
  return { group, seats: seatsOf(id, few, rand), update(dt) { time.value += dt; }, dispose() { for (const p of parts) p.picture.dispose(); } };
}

/** The wire of the court in the street: it hangs between the posts of the scene and swallows the ball behind the goals. */
export function createFence(): THREE.Mesh {
  const wire = drawn(32, 32, (x, y) => { const a = Math.min((x + y) % 16, 16 - ((x + y) % 16)); const b = Math.min((x - y + 32) % 16, 16 - ((x - y + 32) % 16)); return [196, 206, 210, Math.min(a, b) < 1.15 ? 190 : 0]; });
  const g = new THREE.PlaneGeometry(28, 2.4).translate(0, 2.22, -3.55);
  const uv = g.attributes.uv!;
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * 62, uv.getY(i) * 5.3);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: wire, transparent: true, opacity: 0.55, depthWrite: false }));
}

/** The striped sock over the roof: it hangs in the calm and shows which way, and how hard, the wind blows. */
export function createSock(): { group: THREE.Group; update(flag: number, time: number): void } {
  const group = new THREE.Group();
  group.position.set(3.35, 3.05, -4.1);
  const RINGS = 6;
  const AROUND = 10;
  const at = new Float32Array((RINGS + 1) * AROUND * 2 * 3);
  const color = new Float32Array(at.length);
  const index: number[] = [];
  const tones = [new THREE.Color('#FF6A2B'), new THREE.Color('#FFF3E2')];
  for (let r = 0; r < RINGS; r += 1) for (let k = 0; k < AROUND; k += 1) {
    const a = r * AROUND * 2 + k;
    const b = r * AROUND * 2 + ((k + 1) % AROUND);
    index.push(a, a + AROUND, b, b, a + AROUND, b + AROUND);
    // painted like cloth in the evening: lighter above
    for (const v of [a, a + AROUND]) tones[r % 2]!.clone().multiplyScalar(0.72 + 0.28 * Math.sin((k / AROUND) * Math.PI * 2)).toArray(color, v * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setIndex(index);
  const cloth = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  cloth.frustumCulled = false;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 3.15, 8).translate(0, -1.47, 0), new THREE.MeshBasicMaterial({ color: '#C9CBE0' }));
  group.add(cloth, pole);
  let lift = 0;
  return {
    group,
    update(flag, time) {
      lift += (flag - lift) * 0.12;
      const way = lift < 0 ? -1 : 1;
      const up = Math.min(1, Math.abs(lift));
      let [x, y] = [way * 0.05, 0];
      const ring = (r: number, slot: number) => {
        const size = 0.25 - (r / RINGS) * 0.11;
        // from hanging down to lying flat in the air
        const bend = (1 - up) * 1.42 + Math.sin(time * 9 - r * 1.1) * 0.13 * up + Math.sin(time * 1.3 - r * 0.5) * 0.05;
        const [dx, dy] = [Math.cos(bend) * way, -Math.sin(bend)];
        for (let k = 0; k < AROUND; k += 1) {
          const a = (k / AROUND) * Math.PI * 2;
          const s = Math.sin(a) * size;
          const i = (slot * AROUND + k) * 3;
          at[i] = x - dy * s; at[i + 1] = y + dx * s * way; at[i + 2] = Math.cos(a) * size;
        }
        return [dx, dy] as const;
      };
      for (let r = 0; r < RINGS; r += 1) {
        const [dx, dy] = ring(r, r * 2);
        x += dx * 0.25; y += dy * 0.25;
        ring(r + 1, r * 2 + 1);
      }
      g.attributes.position!.needsUpdate = true;
    },
  };
}
