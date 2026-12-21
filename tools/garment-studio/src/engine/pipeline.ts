/**
 * The whole fit, in two stages so a slider only redoes what it needs:
 *   topology (placement, outer layer, weld, reduction, holes, slits)  - when placement or the triangle budget changes;
 *   shape    (fit to the skin, cuts, drape, folds, brush, skin weights, hidden body triangles, UVs) - for everything else.
 * Pictures are made by the caller (the worker, with OffscreenCanvas), as are the GLB and the package.
 */
import { makeAtlas } from './atlas.ts';
import type { Body } from './body.ts';
import type { SourceMesh } from './glb.ts';
import { hiddenBodyTriangles, type HiddenTriangles } from './hide.ts';
import { fillHoles, openingPicker, zipSlits } from './holes.ts';
import { outerLayer, trimTurn } from './layers.ts';
import { adjacency, cloneMesh, dropSmallParts, fromRender, rims, toRender, triCount, vertexNormals, weld, type Mesh } from './mesh.ts';
import { FitError, LIMITS, TOPOLOGY_KEYS, type FitParams, type Slot } from './params.ts';
import { place } from './place.ts';
import { simplifyMesh, subdivide } from './simplify.ts';
import { clothThickness, EDGE_ROWS, thickenEdges, THICKNESS } from './edges.ts';
import { skinWeights, skirtWeights } from './skin.ts';
import { applyCuts, applyStrokes, conform, drape, gapStats, pushOutRigid, relaxFolds } from './fit.ts';
import { knitUvs } from './uv.ts';

export type Progress = (stage: string, fraction: number) => void;
export type UvMode = 'source' | 'knit' | 'atlas';

/**
 * Where each vertex of the garment lies in the file's own space. The placement moves the file's vertices one by one (the same
 * index), and the reduction keeps vertices where they are, so most vertices are found by position; the few made later (a hole
 * filled, a slit zipped) take the mean of their neighbours.
 */
export function restPositions(placed: Mesh, source: Float64Array, m: Mesh): Float64Array {
  const key = (p: ArrayLike<number>, i: number) => `${Math.fround(p[i * 3]!)},${Math.fround(p[i * 3 + 1]!)},${Math.fround(p[i * 3 + 2]!)}`;
  const at = new Map<string, number>();
  const np = placed.pos.length / 3;
  for (let i = 0; i < np; i += 1) at.set(key(placed.pos, i), i);
  const nv = m.pos.length / 3;
  const rest = new Float64Array(nv * 3);
  const known = new Uint8Array(nv);
  for (let v = 0; v < nv; v += 1) {
    const i = at.get(key(m.pos, v));
    if (i === undefined) continue;
    rest[v * 3] = source[i * 3]!;
    rest[v * 3 + 1] = source[i * 3 + 1]!;
    rest[v * 3 + 2] = source[i * 3 + 2]!;
    known[v] = 1;
  }
  const adj = adjacency(m);
  for (let round = 0; round < 200; round += 1) {
    let left = 0;
    const next = known.slice();
    for (let v = 0; v < nv; v += 1) {
      if (known[v]) continue;
      let x = 0, y = 0, z = 0, n = 0;
      for (let e = adj.start[v]!; e < adj.start[v + 1]!; e += 1) {
        const u = adj.list[e]!;
        if (!known[u]) continue;
        x += rest[u * 3]!;
        y += rest[u * 3 + 1]!;
        z += rest[u * 3 + 2]!;
        n += 1;
      }
      if (!n) {
        left += 1;
        continue;
      }
      rest[v * 3] = x / n;
      rest[v * 3 + 1] = y / n;
      rest[v * 3 + 2] = z / n;
      next[v] = 1;
    }
    known.set(next);
    if (!left) break;
  }
  return rest;
}

/** Test hook: called with each stage's mesh when set (never in the studio). */
const dump = (stage: string, m: Mesh) => (globalThis as { GARMENT_DUMP?: (s: string, m: Mesh) => void }).GARMENT_DUMP?.(stage, m);

export interface FitReport {
  triangles: number;
  vertices: number;
  openings: number[];
  holesClosed: number;
  gapMeanMm: number;
  gap95Mm: number;
  inside: number;
  folded: number;
  hiddenBodyTriangles: number;
  notes: string[];
  ms: Record<string, number>;
}

export interface FitResult {
  slot: Slot;
  /** render arrays (one vertex per position + uv) */
  pos: Float32Array;
  nor: Float32Array;
  uv: Float32Array;
  index: Uint32Array;
  joints: Uint16Array;
  weights: Float32Array;
  /** distance from the skin per render vertex (m; negative inside) - the studio's gap view */
  gap: Float32Array;
  /** source: the file's UVs; knit: the repeating knit; atlas: the garment's own layout (the picture is made from the file) */
  uvMode: UvMode;
  hides: HiddenTriangles;
  report: FitReport;
}

/**
 * The working copy of the file: reduced once to a size the fit can handle quickly (the picture's UVs kept). `full` is the file as
 * read (welded), kept for the detail written into the normal map (`bake.ts`).
 */
export function prepareSource(src: SourceMesh, budget = 60000): { mesh: Mesh; full: Mesh; triangles: number } {
  const m = fromRender(src.pos, src.uv, src.idx, 1e-6);
  return { mesh: simplifyMesh(m, budget), full: m, triangles: src.idx.length / 3 };
}

/**
 * Which triangles of `m` lie on a part the fit turned the right way out: the flag of each placed vertex (`turned`) found by
 * position; a vertex made later (a filled hole) takes its neighbours' majority; a triangle follows the majority of its corners.
 */
export function turnedFaces(placed: Mesh, turned: Uint8Array, m: Mesh): Uint8Array {
  const nt = m.faces.length / 3;
  const out = new Uint8Array(nt);
  if (!turned.some((x) => x)) return out;
  const key = (p: ArrayLike<number>, i: number) => `${Math.fround(p[i * 3]!)},${Math.fround(p[i * 3 + 1]!)},${Math.fround(p[i * 3 + 2]!)}`;
  const at = new Map<string, number>();
  for (let i = 0; i < placed.pos.length / 3; i += 1) at.set(key(placed.pos, i), turned[i]!);
  const nv = m.pos.length / 3;
  const flag = new Int8Array(nv).fill(-1);
  for (let v = 0; v < nv; v += 1) {
    const f = at.get(key(m.pos, v));
    if (f !== undefined) flag[v] = f;
  }
  const adj = adjacency(m);
  for (let round = 0; round < 200; round += 1) {
    let left = 0;
    const next = flag.slice();
    for (let v = 0; v < nv; v += 1) {
      if (flag[v]! >= 0) continue;
      let yes = 0, n = 0;
      for (let e = adj.start[v]!; e < adj.start[v + 1]!; e += 1) {
        const u = adj.list[e]!;
        if (flag[u]! < 0) continue;
        yes += flag[u]!;
        n += 1;
      }
      if (!n) {
        left += 1;
        continue;
      }
      next[v] = yes * 2 >= n ? 1 : 0;
    }
    flag.set(next);
    if (!left) break;
  }
  for (let t = 0; t < nt; t += 1) out[t] = (flag[m.faces[t * 3]!] === 1 ? 1 : 0) + (flag[m.faces[t * 3 + 1]!] === 1 ? 1 : 0) + (flag[m.faces[t * 3 + 2]!] === 1 ? 1 : 0) >= 2 ? 1 : 0;
  return out;
}

export function topologyKey(prm: FitParams): string {
  return JSON.stringify(TOPOLOGY_KEYS.map((k) => prm[k]));
}

export class FitJob {
  private topo: { key: string; mesh: Mesh; notes: string[]; openings: number[]; closed: number; thickness: number | null; atlas: { rest: Float64Array; chart: Int32Array; turned: Uint8Array } | null } | null = null;
  readonly source: Mesh;
  readonly body: Body;
  readonly slot: Slot;
  constructor(source: Mesh, body: Body, slot: Slot) {
    this.source = source;
    this.body = body;
    this.slot = slot;
  }

  /** The garment after the topology stage of the last run (the file's UVs, the parts turned the right way out), or null. */
  get topologyMesh(): Mesh | null {
    return this.topo?.mesh ?? null;
  }

  /**
   * Tops and bottoms, after the last run: the garment as laid out (its atlas UVs), its vertices in the file's space and the atlas
   * chart of each triangle and whether it lies on a part turned the right way out: what the pictures are made for (`bakeAtlas`). The fit only moves these vertices and the cuts split
   * triangles inside their charts, so the pictures follow the topology settings alone.
   */
  get atlasTarget(): { low: Mesh; rest: Float64Array; chart: Int32Array; turned: Uint8Array } | null {
    const t = this.topo;
    return t?.atlas ? { low: t.mesh, rest: t.atlas.rest, chart: t.atlas.chart, turned: t.atlas.turned } : null;
  }

  private topology(prm: FitParams, progress: Progress, ms: Record<string, number>) {
    const key = topologyKey(prm);
    if (this.topo && this.topo.key === key) return this.topo;
    const t0 = Date.now();
    progress('place', 0);
    dump('source', this.source);
    const placed = place(this.slot, cloneMesh(this.source), this.body, prm);
    const notes = [...placed.notes];
    let mesh = placed.mesh;
    dump('placed', mesh);
    ms.place = Date.now() - t0;
    let openings: number[] = [];
    let closed = 0;
    let turnedV: Uint8Array = new Uint8Array(0);
    let thickness: number | null = null;
    if (this.slot === 'top' || this.slot === 'bottom') {
      progress('layer', 0.15);
      const t1 = Date.now();
      const outer = outerLayer(mesh, this.body);
      turnedV = outer.turned;
      if (outer.flipped) notes.push(`${outer.flipped} part(s) faced the body: turned the right way out`);
      notes.push(`outer layer: ${outer.kept} of ${triCount(mesh)} triangles (${outer.seeds} met by ${outer.rays} rays from the body, the rest grown from them)`);
      mesh = dropSmallParts(weld(outer.mesh, 1e-4));
      // the cloth turning under at the openings goes: the edge then runs along the fold's crest
      const trim = trimTurn(mesh);
      mesh = trim.mesh;
      if (trim.trimmed) notes.push(`turn at the openings: ${trim.trimmed} triangles off`);
      thickness = clothThickness(placed.mesh, mesh);
      notes.push(thickness === null ? 'cloth thickness: no inner side in the file' : `cloth thickness at the openings: ${(thickness * 1000).toFixed(1)} mm`);
      // nothing met by the rays: the cloth lies nowhere near the skin (a wrong slot, or a file the placement could not read)
      if (triCount(mesh) === 0) throw new FitError('no_cloth', 'outer layer: no cloth found around the body (check the slot and the turn)');
      dump('outer', mesh);
      ms.layer = Date.now() - t1;
      progress('reduce', 0.35);
      const t2 = Date.now();
      const beforeReduce = triCount(mesh);
      // the strips that thicken the edges after the fit come on top of the budget, in the room left under the limit (taking them
      // out of the budget coarsened the whole garment: its hem stitch and neck lost their shape)
      const budget = prm.triangles;
      mesh = dropSmallParts(simplifyMesh(mesh, budget));
      notes.push(`reduced ${beforeReduce} -> ${triCount(mesh)} triangles`);
      dump('reduced', mesh);
      // slits first (a crack that a hole fill would close with long thin triangles is joined edge to edge), then the holes
      const zip = zipSlits(mesh);
      mesh = zip.mesh;
      if (zip.zipped) notes.push(`slits zipped: ${zip.zipped}`);
      const filled = fillHoles(mesh, openingPicker(this.slot));
      mesh = filled.mesh;
      openings = filled.kept;
      closed = filled.closed;
      // a coarse file (its outer layer far below the budget) is cut finer, then brought back to the budget
      if (triCount(mesh) * 2 < budget) {
        // each pass makes four triangles of one (the count is above zero here, so this ends)
        while (triCount(mesh) < budget) mesh = subdivide(mesh);
        mesh = simplifyMesh(mesh, budget);
        notes.push(`refined to ${triCount(mesh)} triangles`);
      }
      dump('filled', mesh);
      ms.reduce = Date.now() - t2;
    } else {
      progress('reduce', 0.3);
      const t2 = Date.now();
      mesh = dropSmallParts(weld(mesh, 1e-5), 4);
      mesh = simplifyMesh(mesh, prm.triangles);
      openings = rims(mesh).map((r) => r.perimeter);
      ms.reduce = Date.now() - t2;
    }
    let atlas: { rest: Float64Array; chart: Int32Array; turned: Uint8Array } | null = null;
    if (this.slot === 'top' || this.slot === 'bottom') {
      // the garment's own picture layout: the file's UVs often share one spot of the picture between several places of the cloth
      const t3 = Date.now();
      const rest = restPositions(placed.mesh, this.source.pos, mesh);
      const turned = turnedFaces(placed.mesh, turnedV, mesh);
      const a = makeAtlas(mesh);
      mesh = { ...mesh, uv: a.uv };
      atlas = { rest, chart: a.chart, turned };
      notes.push(`atlas: ${a.charts} charts, ${(a.fill * 100).toFixed(0)}% of the picture`);
      ms.atlas = Date.now() - t3;
    }
    this.topo = { key, mesh, notes, openings, closed, thickness, atlas };
    return this.topo;
  }

  run(prm: FitParams, progress: Progress = () => {}): FitResult {
    const ms: Record<string, number> = {};
    const body = this.body;
    const topo = this.topology(prm, progress, ms);
    const notes = [...topo.notes];
    let mesh = cloneMesh(topo.mesh);
    const t3 = Date.now();
    let foldedLeft = 0;
    if (this.slot === 'top' || this.slot === 'bottom') {
      progress('fit', 0.5);
      const c = conform(mesh, body, this.slot, prm, (f) => progress('fit', 0.5 + f * 0.25));
      mesh = { ...mesh, pos: c.pos };
      dump('conformed', mesh);
      ms.fit = Date.now() - t3;
      progress('cut', 0.78);
      const t4 = Date.now();
      mesh = applyCuts(mesh, body, this.slot, prm, notes);
      dump('cut', mesh);
      if (this.slot === 'top' && prm.drape > 0) {
        const moved = drape(mesh.pos, body, prm.drape);
        if (moved > 0.001) notes.push(`drape: up to ${(moved * 1000).toFixed(0)} mm out`);
      }
      dump('draped', mesh);
      applyStrokes(mesh, mesh.pos, body, prm.strokes, prm.ease * 0.8);
      foldedLeft = relaxFolds(mesh, mesh.pos, body, prm.ease * 0.9);
      if (prm.thickEdges) {
        const th = thickenEdges(mesh, topo.thickness ?? THICKNESS.fallback, body, LIMITS.maxTriangles - triCount(mesh));
        mesh = th.mesh;
        if (th.added) notes.push(`thick edges: ${th.edges} edges rolled by up to ${((topo.thickness ?? THICKNESS.fallback) * 1000).toFixed(1)} mm in ${th.rows} row(s) (+${th.added} triangles)`);
        if (th.edges && th.rows < EDGE_ROWS) notes.push(`thick edges: ${th.rows ? 'fewer rows' : 'none'}: no room under the ${LIMITS.maxTriangles}-triangle limit (lower the triangle budget for a rounder edge)`);
      }
      ms.cut = Date.now() - t4;
    } else {
      progress('fit', 0.5);
      const r = pushOutRigid(mesh, body, prm.ease);
      mesh = r.mesh;
      if (r.moved) notes.push(`${r.moved} vertices moved out of the body`);
      if (r.dropped) notes.push(`${r.dropped} triangles of the inner surface left inside the body dropped`);
      applyStrokes(mesh, mesh.pos, body, prm.strokes, prm.ease * 0.5);
      ms.fit = Date.now() - t3;
    }
    progress('skin', 0.85);
    const t5 = Date.now();
    let uvMode: UvMode = prm.texture === 'knit' && this.slot === 'top' ? 'knit' : topo.atlas ? 'atlas' : 'source';
    let cornerUv = mesh.uv;
    if (uvMode === 'knit') {
      const k = knitUvs(mesh, body);
      cornerUv = k.uv;
      notes.push(`knit: ${k.columns} columns round the body, ${k.armColumns} round each sleeve`);
    } else if (!cornerUv) {
      if (this.slot === 'top') {
        uvMode = 'knit';
        cornerUv = knitUvs(mesh, body).uv;
        notes.push('the file has no UVs: knit UVs made');
      } else {
        // one colour and a flat normal map: a patterned map on one UV point would shade with noise (the tangent frame of a
        // constant UV is only rounding error)
        cornerUv = new Float32Array(mesh.faces.length * 2).fill(0.5);
        notes.push('the file has no UVs: one colour');
      }
    }
    ms.uv = Date.now() - t5;
    const t6 = Date.now();
    const hides = hiddenBodyTriangles(mesh, body, this.slot);
    ms.hide = Date.now() - t6;
    const r = toRender(mesh, cornerUv);
    const vn = vertexNormals(mesh);
    const nor = new Float32Array(r.pos.length);
    for (let i = 0; i < r.src.length; i += 1) nor.set(vn.subarray(r.src[i]! * 3, r.src[i]! * 3 + 3), i * 3);
    const t7 = Date.now();
    // per garment vertex (the render copies of a vertex share its weights), then the skirt rule for a long top
    let meshSkin = skinWeights(mesh.pos, body, this.slot);
    if (this.slot === 'top') {
      const sk = skirtWeights(mesh, meshSkin, body);
      meshSkin = sk.skin;
      if (sk.blended) notes.push(`skirt weights: ${sk.blended} vertices below the crotch follow both thighs and the hips towards the centre`);
    }
    const skin = { joints: new Uint16Array(r.src.length * 4), weights: new Float32Array(r.src.length * 4) };
    for (let i = 0; i < r.src.length; i += 1) {
      skin.joints.set(meshSkin.joints.subarray(r.src[i]! * 4, r.src[i]! * 4 + 4), i * 4);
      skin.weights.set(meshSkin.weights.subarray(r.src[i]! * 4, r.src[i]! * 4 + 4), i * 4);
    }
    ms.skin = Date.now() - t7;
    const gaps = gapStats(mesh.pos, body);
    progress('done', 1);
    return {
      slot: this.slot,
      pos: r.pos,
      nor,
      uv: r.uv!,
      index: r.index,
      joints: skin.joints,
      weights: skin.weights,
      gap: Float32Array.from(r.src, (v) => gaps.perVertex[v]!),
      uvMode,
      hides,
      report: {
        triangles: triCount(mesh),
        vertices: r.pos.length / 3,
        openings: topo.openings,
        holesClosed: topo.closed,
        gapMeanMm: gaps.mean,
        gap95Mm: gaps.p95,
        inside: gaps.inside,
        folded: foldedLeft,
        hiddenBodyTriangles: hides.hidden,
        notes,
        ms,
      },
    };
  }
}
