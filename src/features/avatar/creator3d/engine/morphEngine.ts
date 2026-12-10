import type { AvatarCreatorConfig, CreatorManifest, PartId, ShapeEntry } from './types.ts';

/**
 * MorphTargetEngine: turns a creator config into real geometry.
 *
 * The shape morph targets are the exact vertex differences between two exports of the same MakeHuman character (see
 * `tools/avatar-creator/bake.py`), stored sparse and int16-quantised in `shapes.bin`. A slider value v gives weight v on the
 * `:plus` target (v > 0) or -v on the `:minus` target (v < 0); every target adds its delta times its weight to the base mesh.
 * Bone rest positions move the same way, so a longer leg bends at the new knee. Pure TypeScript: unit-tested under Node.
 *
 * Why CPU and not `mesh.morphTargetInfluences`: ~230 targets on a 15k-vertex body would need a ~70 MB morph texture on the GPU.
 * Shape changes happen only when a slider moves, so they are summed once into the base geometry. Facial EXPRESSIONS change every
 * frame and stay real three.js morph targets (`manifest.faceShapes`).
 */

/** Target name -> weight (only non-zero weights). */
export type TargetWeights = Map<string, number>;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The weights of every shape target for a config, without the height solve (see `targetWeights`). */
export function sliderWeights(config: Pick<AvatarCreatorConfig, 'morphs'>, manifest: CreatorManifest): TargetWeights {
  const out: TargetWeights = new Map();
  for (const [id, raw] of Object.entries(config.morphs)) {
    const morph = manifest.morphs[id];
    if (!morph || id === 'height' || typeof raw !== 'number' || !Number.isFinite(raw) || raw === 0) continue;
    if (morph.kind === 'unipolar') {
      const v = clamp(raw, 0, 1);
      if (v > 0) out.set(`${id}:plus`, v);
    } else if (raw > 0) {
      out.set(`${id}:plus`, clamp(raw, 0, 1));
    } else if (morph.targets.minus) {
      out.set(`${id}:minus`, clamp(-raw, 0, 1));
    }
  }
  return out;
}

function targetHeight(manifest: CreatorManifest, target: string): number | null {
  const [id, sign] = target.split(':') as [string, 'plus' | 'minus'];
  const info = manifest.morphs[id]?.targets[sign];
  return info ? info.height : null;
}

/** Estimated standing height (metres) for a set of weights: base + each target's measured height change times its weight. */
export function estimateHeight(weights: TargetWeights, manifest: CreatorManifest): number {
  let h = manifest.baseHeight;
  for (const [target, w] of weights) {
    const th = targetHeight(manifest, target);
    if (th !== null) h += (th - manifest.baseHeight) * w;
  }
  return h;
}

/** Lowest and highest reachable height (cm) for the other sliders as they are. */
export function heightRangeCm(config: Pick<AvatarCreatorConfig, 'morphs'>, manifest: CreatorManifest): { min: number; max: number } {
  const rest = estimateHeight(sliderWeights(config, manifest), manifest);
  const h = manifest.morphs.height?.targets;
  const up = h ? h.plus.height - manifest.baseHeight : 0;
  const down = h?.minus ? manifest.baseHeight - h.minus.height : 0;
  return { min: Math.round((rest - down) * 100), max: Math.round((rest + up) * 100) };
}

/**
 * All target weights, with the height macro solved so the whole body reaches `heightCm` (other sliders such as leg length or
 * age also change the height; the height macro makes up the rest, within its range).
 */
export function targetWeights(config: Pick<AvatarCreatorConfig, 'morphs' | 'heightCm'>, manifest: CreatorManifest): TargetWeights {
  const out = sliderWeights(config, manifest);
  const h = manifest.morphs.height?.targets;
  if (!h) return out;
  const rest = estimateHeight(out, manifest);
  const want = config.heightCm / 100;
  if (want > rest) {
    const span = h.plus.height - manifest.baseHeight;
    const w = span > 0 ? clamp((want - rest) / span, 0, 1) : 0;
    if (w > 0) out.set('height:plus', w);
  } else if (want < rest && h.minus) {
    const span = manifest.baseHeight - h.minus.height;
    const w = span > 0 ? clamp((rest - want) / span, 0, 1) : 0;
    if (w > 0) out.set('height:minus', w);
  }
  return out;
}

/** Bone rest-position offsets (parent space, metres) for a set of weights. */
export function jointOffsets(weights: TargetWeights, manifest: CreatorManifest): Map<string, [number, number, number]> {
  const out = new Map<string, [number, number, number]>();
  for (const [target, w] of weights) {
    const [id, sign] = target.split(':') as [string, 'plus' | 'minus'];
    const info = manifest.morphs[id]?.targets[sign];
    if (!info) continue;
    for (const [joint, d] of Object.entries(info.joints)) {
      const cur = out.get(joint) ?? [0, 0, 0];
      cur[0] = cur[0]! + d[0] * w;
      cur[1] = cur[1]! + d[1] * w;
      cur[2] = cur[2]! + d[2] * w;
      out.set(joint, cur);
    }
  }
  return out;
}

// ---- shapes.bin -----------------------------------------------------------------------------------------------------------

export interface DecodedShape {
  target: string;
  indices: Uint16Array;
  positions: Int16Array;
  positionScale: number;
  normals: Int16Array | null;
  normalScale: number;
}

/** Splits `shapes.bin` into per-part views (no copy). */
export function decodeShapes(buffer: ArrayBuffer, entries: readonly ShapeEntry[]): Map<PartId, DecodedShape[]> {
  const out = new Map<PartId, DecodedShape[]>();
  for (const e of entries) {
    if (e.indexOffset + e.count * 2 > buffer.byteLength || e.positionOffset + e.count * 6 > buffer.byteLength) {
      throw new Error(`shapes.bin is shorter than its manifest (${e.target}/${e.part})`);
    }
    const shape: DecodedShape = {
      target: e.target,
      indices: new Uint16Array(buffer, e.indexOffset, e.count),
      positions: new Int16Array(buffer, e.positionOffset, e.count * 3),
      positionScale: e.positionScale,
      normals: e.normalOffset >= 0 ? new Int16Array(buffer, e.normalOffset, e.count * 3) : null,
      normalScale: e.normalScale,
    };
    const list = out.get(e.part) ?? [];
    list.push(shape);
    out.set(e.part, list);
  }
  return out;
}

/**
 * Writes base + sum(weight * delta) into `outPositions` (and normals, renormalised, when given). Returns how many target
 * entries were applied. The buffers are flat xyz arrays of the part's vertex count.
 */
export function applyShapes(
  basePositions: Float32Array,
  outPositions: Float32Array,
  shapes: readonly DecodedShape[],
  weights: TargetWeights,
  baseNormals?: Float32Array | null,
  outNormals?: Float32Array | null,
): number {
  outPositions.set(basePositions);
  const doNormals = !!baseNormals && !!outNormals;
  if (doNormals) outNormals!.set(baseNormals!);
  let applied = 0;
  for (const s of shapes) {
    const w = weights.get(s.target);
    if (!w) continue;
    applied += 1;
    const k = w * s.positionScale;
    const idx = s.indices;
    const p = s.positions;
    for (let i = 0; i < idx.length; i++) {
      const o = idx[i]! * 3;
      outPositions[o] = outPositions[o]! + p[i * 3]! * k;
      outPositions[o + 1] = outPositions[o + 1]! + p[i * 3 + 1]! * k;
      outPositions[o + 2] = outPositions[o + 2]! + p[i * 3 + 2]! * k;
    }
    if (doNormals && s.normals) {
      const kn = w * s.normalScale;
      const n = s.normals;
      for (let i = 0; i < idx.length; i++) {
        const o = idx[i]! * 3;
        outNormals![o] = outNormals![o]! + n[i * 3]! * kn;
        outNormals![o + 1] = outNormals![o + 1]! + n[i * 3 + 1]! * kn;
        outNormals![o + 2] = outNormals![o + 2]! + n[i * 3 + 2]! * kn;
      }
    }
  }
  if (doNormals) {
    for (let o = 0; o < outNormals!.length; o += 3) {
      const len = Math.hypot(outNormals![o]!, outNormals![o + 1]!, outNormals![o + 2]!) || 1;
      outNormals![o] = outNormals![o]! / len;
      outNormals![o + 1] = outNormals![o + 1]! / len;
      outNormals![o + 2] = outNormals![o + 2]! / len;
    }
  }
  return applied;
}

/**
 * Moves a wardrobe item with the body: each item vertex is bound to 4 body vertices (bake time, nearest in the base pose) and
 * gets their weighted displacement. This is the deformation transfer that keeps clothes on the body for every body shape.
 */
export function followBody(
  itemBase: Float32Array,
  bindIndex: ArrayLike<number>,
  bindWeight: ArrayLike<number>,
  bodyBase: Float32Array,
  bodyNow: Float32Array,
  out: Float32Array,
): void {
  const n = itemBase.length / 3;
  for (let v = 0; v < n; v++) {
    let dx = 0;
    let dy = 0;
    let dz = 0;
    for (let k = 0; k < 4; k++) {
      const w = bindWeight[v * 4 + k]!;
      if (!w) continue;
      const b = bindIndex[v * 4 + k]! * 3;
      dx += (bodyNow[b]! - bodyBase[b]!) * w;
      dy += (bodyNow[b + 1]! - bodyBase[b + 1]!) * w;
      dz += (bodyNow[b + 2]! - bodyBase[b + 2]!) * w;
    }
    out[v * 3] = itemBase[v * 3]! + dx;
    out[v * 3 + 1] = itemBase[v * 3 + 1]! + dy;
    out[v * 3 + 2] = itemBase[v * 3 + 2]! + dz;
  }
}

/** Expands `[start, length]` runs into a per-vertex flag array. */
export function maskFromRuns(runs: ReadonlyArray<readonly [number, number]>, size: number, into?: Uint8Array): Uint8Array {
  const mask = into ?? new Uint8Array(size);
  for (const [start, len] of runs) mask.fill(1, Math.max(0, start), Math.min(size, start + len));
  return mask;
}

/** Keeps only the triangles with no hidden vertex (MakeHuman's rule: a face touching a deleted vertex goes). */
export function visibleTriangles(index: ArrayLike<number>, hidden: Uint8Array): Uint32Array {
  const out = new Uint32Array(index.length);
  let n = 0;
  for (let i = 0; i + 2 < index.length; i += 3) {
    const a = index[i]!;
    const b = index[i + 1]!;
    const c = index[i + 2]!;
    if (hidden[a] || hidden[b] || hidden[c]) continue;
    out[n++] = a;
    out[n++] = b;
    out[n++] = c;
  }
  return out.slice(0, n);
}

/**
 * "Tuck" a garment into another one: every garment vertex whose bound body vertices are `covered` is pulled towards the body
 * surface, keeping `keep` (0–1) of its distance; a vertex half over covered body moves half as much, so the hem bends in smoothly.
 * Used for a tucked top under trousers, shorts or a skirt: the top then sits inside the waistband instead of poking out of it.
 * Works on the rest shapes; `followBody` moves the result with the body as usual. Returns a new array.
 */
export function tuckRestPositions(
  itemRest: Float32Array,
  bindIndex: ArrayLike<number>,
  bindWeight: ArrayLike<number>,
  bodyRest: Float32Array,
  covered: Uint8Array,
  keep: number,
): Float32Array {
  const out = new Float32Array(itemRest);
  const n = itemRest.length / 3;
  for (let v = 0; v < n; v++) {
    let t = 0;
    let wSum = 0;
    let ax = 0;
    let ay = 0;
    let az = 0;
    for (let k = 0; k < 4; k++) {
      const w = bindWeight[v * 4 + k]!;
      if (!w) continue;
      const bi = bindIndex[v * 4 + k]!;
      const b = bi * 3;
      wSum += w;
      if (covered[bi]) t += w;
      ax += bodyRest[b]! * w;
      ay += bodyRest[b + 1]! * w;
      az += bodyRest[b + 2]! * w;
    }
    if (!wSum || !t) continue;
    t /= wSum;
    ax /= wSum;
    ay /= wSum;
    az /= wSum;
    const f = 1 - t * (1 - keep);
    out[v * 3] = ax + (itemRest[v * 3]! - ax) * f;
    out[v * 3 + 1] = ay + (itemRest[v * 3 + 1]! - ay) * f;
    out[v * 3 + 2] = az + (itemRest[v * 3 + 2]! - az) * f;
  }
  return out;
}

/**
 * Moves every garment vertex `distance` along the (bind-weighted) normal of the body under it: lifts a tight garment off the
 * skin without changing its shape. Works on the rest shapes; returns a new array.
 */
export function inflateRestPositions(
  itemRest: Float32Array,
  bindIndex: ArrayLike<number>,
  bindWeight: ArrayLike<number>,
  bodyNormals: Float32Array,
  distance: number,
): Float32Array {
  const out = new Float32Array(itemRest);
  const n = itemRest.length / 3;
  for (let v = 0; v < n; v++) {
    let nx = 0;
    let ny = 0;
    let nz = 0;
    for (let k = 0; k < 4; k++) {
      const w = bindWeight[v * 4 + k]!;
      if (!w) continue;
      const b = bindIndex[v * 4 + k]! * 3;
      nx += bodyNormals[b]! * w;
      ny += bodyNormals[b + 1]! * w;
      nz += bodyNormals[b + 2]! * w;
    }
    const len = Math.hypot(nx, ny, nz);
    if (!len) continue;
    out[v * 3] = itemRest[v * 3]! + (nx / len) * distance;
    out[v * 3 + 1] = itemRest[v * 3 + 1]! + (ny / len) * distance;
    out[v * 3 + 2] = itemRest[v * 3 + 2]! + (nz / len) * distance;
  }
  return out;
}
