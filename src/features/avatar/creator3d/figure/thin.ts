import * as THREE from 'three';

import { roughSphere } from '../../../../core/gl/quickPose.ts';

/**
 * The simplest thinning, for one closed body in one picture (the dragon): points that share a small cube of space become one of them. Only the list
 * of triangles is new. `apart`: points for which it says something different never become one (another colour). A dressed avatar needs `thinGeometry`: with seams in the picture this one tears.
 */
export function thinIndex(position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, uv: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined, index: ArrayLike<number>, cell: number, apart?: (i: number) => string | number): Uint32Array {
  const n = position.count;
  const first = new Map<string, number>();
  const to = new Int32Array(n).fill(-1);
  for (let i = 0; i < index.length; i += 1) {
    const v = index[i]!;
    if (to[v]! >= 0) continue;
    const key = `${Math.round(position.getX(v) / cell)},${Math.round(position.getY(v) / cell)},${Math.round(position.getZ(v) / cell)},${uv ? `${Math.round(uv.getX(v) * 6)},${Math.round(uv.getY(v) * 6)}` : ''}${apart ? `|${apart(v)}` : ''}`;
    let k = first.get(key);
    if (k === undefined) { k = v; first.set(key, v); }
    to[v] = k;
  }
  const out: number[] = [];
  const seen = new Set<string>();
  for (let i = 0; i + 2 < index.length; i += 3) {
    const [a, b, c] = [to[index[i]!]!, to[index[i + 1]!]!, to[index[i + 2]!]!];
    if (a === b || b === c || a === c) continue;
    // the same triangle from several small ones is drawn once
    const low = Math.min(a, b, c);
    const key = low === a ? `${a},${b},${c}` : low === b ? `${b},${c},${a}` : `${c},${a},${b}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(a, b, c);
  }
  return Uint32Array.from(out);
}

type Attribute = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
/** Three whole numbers as one (each less than 65536 from zero). */
const packed = (x: number, y: number, z: number): number => ((x + 65536) * 131072 + (y + 65536)) * 131072 + (z + 65536);
/** Where in the picture two points may be apart and still share one: further apart they lie on two sides of a seam. */
const SAME_PICTURE = 0.1;

/**
 * A lighter copy of one mesh of a dressed figure, for when it is small on the screen. Points close together become one, so that nothing tears:
 * - points at the same place (the two sides of a seam in the picture) always go to the same place, each side with its own piece of the picture;
 * - points that look different ways (the two sides of a finger or of a sleeve) stay apart;
 * - an open edge (the hem of a shirt) keeps its own points, so that it stays straight;
 * - of a group the point that lies furthest `out` stays (1: clothes and hair, -1: skin), so that skin does not come through the cloth over it.
 * `cell` is in the mesh's own units. The new geometry holds only the points it needs.
 */
export const thinGeometry = (g: THREE.BufferGeometry, cell: number, out: 1 | -1): THREE.BufferGeometry => atOnce(thinning(g, cell, out));
/** Works everything out now. */
export function atOnce<T>(steps: Generator<void, T>): T { for (;;) { const r = steps.next(); if (r.done) return r.value; } }
/** The same a part at a time, for somebody who comes in while the picture goes on. */
export function* thinning(g: THREE.BufferGeometry, cell: number, out: 1 | -1): Generator<void, THREE.BufferGeometry> {
  const index = g.index!.array;
  const pos = g.attributes.position as Attribute;
  const nor = g.attributes.normal as Attribute | undefined;
  const uv = g.attributes.uv as Attribute | undefined;
  const n = pos.count;
  const [px, py, pz] = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  const [nx, ny, nz] = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];

  // ---- one place for the points that lie on top of each other
  const place = new Int32Array(n).fill(-1);
  const places: number[] = [];
  const at = new Map<number, number>();
  const fine = 100 / cell;
  for (let i = 0; i < index.length; i += 1) {
    const v = index[i]!;
    if (place[v]! >= 0) continue;
    const [x, y, z] = [pos.getX(v), pos.getY(v), pos.getZ(v)];
    px[v] = x; py[v] = y; pz[v] = z;
    const key = packed(Math.round(x * fine), Math.round(y * fine), Math.round(z * fine));
    let p = at.get(key);
    if (p === undefined) { p = v; at.set(key, v); places.push(v); }
    place[v] = p;
    if (nor) { nx[p]! += nor.getX(v); ny[p]! += nor.getY(v); nz[p]! += nor.getZ(v); }
  }

  yield;
  // ---- the open edges: a side that only one triangle has
  const edge = new Uint8Array(n);
  const sidesOf = new Map<number, number>();
  for (let i = 0; i + 2 < index.length; i += 3) for (let k = 0; k < 3; k += 1) {
    const [a, b] = [place[index[i + k]!]!, place[index[i + ((k + 1) % 3)]!]!];
    const key = a < b ? a * n + b : b * n + a;
    sidesOf.set(key, (sidesOf.get(key) ?? 0) + 1);
  }
  for (const [key, many] of sidesOf) if (many === 1) { edge[Math.floor(key / n)] = 1; edge[key % n] = 1; }

  yield;
  // ---- groups of places: the same small cube, looking the same way
  const groupOf = new Int32Array(n);
  const groups: number[][] = [];
  const cubes = new Map<number, number>();
  for (const p of places) {
    const [ax, ay, az] = [Math.abs(nx[p]!), Math.abs(ny[p]!), Math.abs(nz[p]!)];
    const way = ax >= ay && ax >= az ? (nx[p]! < 0 ? 0 : 1) : ay >= az ? (ny[p]! < 0 ? 2 : 3) : nz[p]! < 0 ? 4 : 5;
    const key = packed(Math.round(px[p]! / cell) * 6 + way, Math.round(py[p]! / cell), Math.round(pz[p]! / cell));
    let k = cubes.get(key);
    if (k === undefined) { k = groups.length; cubes.set(key, k); groups.push([]); }
    groups[k]!.push(p);
    groupOf[p] = k;
  }
  yield;
  const stays = groups.map((list) => {
    let [mx, my, mz, dx, dy, dz] = [0, 0, 0, 0, 0, 0];
    for (const p of list) { mx += px[p]!; my += py[p]!; mz += pz[p]!; dx += nx[p]!; dy += ny[p]!; dz += nz[p]!; }
    mx /= list.length; my /= list.length; mz /= list.length;
    const long = Math.hypot(dx, dy, dz) || 1;
    dx /= long; dy /= long; dz /= long;
    let best = list[0]!;
    let most = -Infinity;
    for (const p of list) {
      const [x, y, z] = [px[p]! - mx, py[p]! - my, pz[p]! - mz];
      const up = x * dx + y * dy + z * dz;
      const aside = Math.sqrt(Math.max(0, x * x + y * y + z * z - up * up));
      const score = up * out - aside * 0.5 + (edge[p] ? cell * 4 : 0);
      if (score > most) { most = score; best = p; }
    }
    return best;
  });

  yield;
  // ---- the points of the new mesh: the place of the one that stays, with the picture and the light of the own side
  const sides: number[][] = groups.map(() => []);
  const from: number[] = [];
  const stay: number[] = [];
  const to = new Int32Array(n).fill(-1);
  for (let i = 0; i < index.length; i += 1) {
    const v = index[i]!;
    if (to[v]! >= 0) continue;
    const k = groupOf[place[v]!]!;
    let found = -1;
    for (const s of sides[k]!) {
      const w = from[s]!;
      if (uv && Math.abs(uv.getX(v) - uv.getX(w)) + Math.abs(uv.getY(v) - uv.getY(w)) > SAME_PICTURE) continue;
      found = s;
      break;
    }
    if (found < 0) { found = from.length; from.push(v); stay.push(stays[k]!); sides[k]!.push(found); } else {
      // the side's picture is taken as close as possible to the place that stays
      const [w, s] = [from[found]!, stay[found]!];
      const far = (a: number) => (px[a]! - px[s]!) ** 2 + (py[a]! - py[s]!) ** 2 + (pz[a]! - pz[s]!) ** 2;
      if (far(v) < far(w)) from[found] = v;
    }
    to[v] = found;
  }

  yield;
  const list: number[] = [];
  const seen = new Set<string>();
  for (let i = 0; i + 2 < index.length; i += 3) {
    const [a, b, c] = [to[index[i]!]!, to[index[i + 1]!]!, to[index[i + 2]!]!];
    const [p, q, r] = [stay[a]!, stay[b]!, stay[c]!];
    if (p === q || q === r || p === r) continue;
    // the same triangle from several small ones is drawn once
    const key = p < q && p < r ? `${p},${q},${r}` : q < r ? `${q},${r},${p}` : `${r},${p},${q}`;
    if (seen.has(key)) continue;
    seen.add(key);
    list.push(a, b, c);
  }

  yield;
  const thin = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes) as [string, Attribute][]) {
    const own = /^(uv|normal|tangent|color)/.test(name);
    const size = a.itemSize;
    const [array, step, first] = 'data' in a ? [a.data.array, a.data.stride, a.offset] : [a.array, size, 0];
    const Kind = array.constructor as new (length: number) => THREE.TypedArray;
    const copy = new Kind(from.length * size);
    for (let i = 0; i < from.length; i += 1) {
      const v = (own ? from[i]! : stay[i]!) * step + first;
      for (let k = 0; k < size; k += 1) copy[i * size + k] = array[v + k]!;
    }
    thin.setAttribute(name, new THREE.BufferAttribute(copy, size, a.normalized));
  }
  thin.setIndex(new THREE.BufferAttribute(from.length < 65536 ? Uint16Array.from(list) : Uint32Array.from(list), 1));
  return thin;
}

/** The thin meshes in use: the players of a team wear the same shirt, and working it out once is enough. */
const shared = new Map<string, { geometry: THREE.BufferGeometry; users: number }>();
function keyOf(g: THREE.BufferGeometry, name: string, cell: number): string {
  const index = g.index!.array;
  const pos = g.attributes.position as Attribute;
  let h = 7;
  for (let i = 0; i < index.length; i += 1) h = (Math.imul(h, 31) + index[i]!) | 0;
  // the face settings move points
  for (let v = 0; v < pos.count; v += 5) h = (Math.imul(h, 31) + Math.round((pos.getX(v) + pos.getY(v) * 3 + pos.getZ(v) * 7) * 1e5)) | 0;
  return `${name}#${index.length}#${pos.count}#${h}#${cell}`;
}

/** The same points with one strip in `of` (strips share no points, so a strip ends where the next one begins with points not seen yet). */
export function fewerStrips(g: THREE.BufferGeometry, of: number): THREE.BufferGeometry {
  const index = g.index!.array;
  const out: number[] = [];
  let [strip, last] = [-1, -1];
  for (let i = 0; i + 5 < index.length; i += 6) {
    if (index[i]! > last) strip += 1;
    for (let k = 0; k < 6; k += 1) last = Math.max(last, index[i + k]!);
    if (strip % of === 0) for (let k = 0; k < 6; k += 1) out.push(index[i + k]!);
  }
  const made = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) made.setAttribute(name, a);
  made.setIndex(out);
  return made;
}

/** Puts a thin twin next to every skinned mesh of a figure; `show(true)` draws the twins, `show(false)` the figure itself. `cell`, `fine` (head and hair): metres; `leave`: meshes that get no twin. */
export function thinFigure(root: THREE.Object3D, cell: number, fine: number, leave?: ReadonlySet<THREE.Object3D>): { show(thin: boolean): void; triangles: number; dispose(): void } {
  const pairs: { full: THREE.SkinnedMesh; thin: THREE.SkinnedMesh; key: string }[] = [];
  const all: THREE.SkinnedMesh[] = [];
  root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh && !leave?.has(o)) all.push(o as THREE.SkinnedMesh); });
  let triangles = 0;
  /** A twin that draws `geometry` in the place of `full` when the figure is small. */
  const twin = (full: THREE.SkinnedMesh, geometry: THREE.BufferGeometry, key: string) => {
    triangles += geometry.index!.count / 3;
    const thin = new THREE.SkinnedMesh(geometry, full.material);
    thin.name = `${full.name}:thin`;
    thin.frustumCulled = false;
    // three.js would move every point by its bones to find out where the mesh is
    roughSphere(thin);
    thin.renderOrder = full.renderOrder;
    thin.visible = false;
    full.parent!.add(thin);
    thin.bind(full.skeleton, full.bindMatrix);
    pairs.push({ full, thin, key });
  };
  for (const full of all) {
    if (!full.geometry.index) continue;
    // a beard is loose strips: joined points would tear it, every third strip is enough from afar
    if (full.name === 'Beard') {
      twin(full, fewerStrips(full.geometry, 3), '');
      continue;
    }
    // the model may be in other units than metres
    const size = full.getWorldScale(new THREE.Vector3()).x || 1;
    const step = (/^Head|_hair_/.test(full.name) ? fine : cell) / size;
    const key = keyOf(full.geometry, full.name, step);
    let made = shared.get(key);
    if (!made) { made = { geometry: thinGeometry(full.geometry, step, full.name.startsWith('Garment') ? 1 : -1), users: 0 }; shared.set(key, made); }
    made.users += 1;
    twin(full, made.geometry, key);
  }
  return {
    triangles,
    show(on) { for (const p of pairs) { p.thin.visible = on; p.full.visible = !on; } },
    dispose() {
      for (const p of pairs.splice(0)) {
        p.thin.removeFromParent();
        if (!p.key) p.thin.geometry.dispose();
        const made = shared.get(p.key);
        if (made && (made.users -= 1) <= 0) { shared.delete(p.key); made.geometry.dispose(); }
      }
    },
  };
}
