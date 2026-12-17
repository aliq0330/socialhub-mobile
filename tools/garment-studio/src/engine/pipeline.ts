/**
 * The whole fit, in two stages so a slider only redoes what it needs:
 *   topology (placement, outer layer, weld, reduction, holes, slits)  - when placement or the triangle budget changes;
 *   shape    (fit to the skin, cuts, drape, folds, brush, skin weights, hidden body triangles, UVs) - for everything else.
 * Pictures are made by the caller (the worker, with OffscreenCanvas), as are the GLB and the package.
 */
import type { Body } from './body.ts';
import type { SourceMesh } from './glb.ts';
import { hiddenBodyTriangles, type HiddenTriangles } from './hide.ts';
import { fillHoles, openingPicker, zipSlits } from './holes.ts';
import { outerLayer } from './layers.ts';
import { cloneMesh, dropSmallParts, fromRender, rims, toRender, triCount, vertexNormals, weld, type Mesh } from './mesh.ts';
import { FitError, TOPOLOGY_KEYS, type FitParams, type Slot } from './params.ts';
import { place } from './place.ts';
import { simplifyMesh, subdivide } from './simplify.ts';
import { skinWeights } from './skin.ts';
import { applyCuts, applyStrokes, conform, drape, gapStats, pushOutRigid, relaxFolds } from './fit.ts';
import { knitUvs } from './uv.ts';

export type Progress = (stage: string, fraction: number) => void;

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
  uvMode: 'source' | 'knit';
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

export function topologyKey(prm: FitParams): string {
  return JSON.stringify(TOPOLOGY_KEYS.map((k) => prm[k]));
}

export class FitJob {
  private topo: { key: string; mesh: Mesh; notes: string[]; openings: number[]; closed: number } | null = null;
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
    if (this.slot === 'top' || this.slot === 'bottom') {
      progress('layer', 0.15);
      const t1 = Date.now();
      const outer = outerLayer(mesh, this.body);
      if (outer.flipped) notes.push(`${outer.flipped} part(s) faced the body: turned the right way out`);
      notes.push(`outer layer: ${outer.kept} of ${triCount(mesh)} triangles (${outer.seeds} met by ${outer.rays} rays from the body, the rest grown from them)`);
      mesh = dropSmallParts(weld(outer.mesh, 1e-4));
      // nothing met by the rays: the cloth lies nowhere near the skin (a wrong slot, or a file the placement could not read)
      if (triCount(mesh) === 0) throw new FitError('no_cloth', 'outer layer: no cloth found around the body (check the slot and the turn)');
      dump('outer', mesh);
      ms.layer = Date.now() - t1;
      progress('reduce', 0.35);
      const t2 = Date.now();
      const beforeReduce = triCount(mesh);
      mesh = dropSmallParts(simplifyMesh(mesh, prm.triangles));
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
      if (triCount(mesh) * 2 < prm.triangles) {
        // each pass makes four triangles of one (the count is above zero here, so this ends)
        while (triCount(mesh) < prm.triangles) mesh = subdivide(mesh);
        mesh = simplifyMesh(mesh, prm.triangles);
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
    this.topo = { key, mesh, notes, openings, closed };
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
    let uvMode: 'source' | 'knit' = prm.texture === 'knit' && this.slot === 'top' ? 'knit' : 'source';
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
    const skin = skinWeights(r.pos, body, this.slot);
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
