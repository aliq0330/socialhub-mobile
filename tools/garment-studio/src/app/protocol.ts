/**
 * Messages between the studio page and its worker. The page never touches a mesh: it sends a garment file for a slot and the
 * settings, the worker answers with ready-to-draw arrays, the pictures and, at the end, the package. Each slot has its own file.
 */
import type { FitParams, Slot } from '../engine/params.ts';
import type { FitReport, UvMode } from '../engine/pipeline.ts';

export type Sex = 'female' | 'male';

export interface SourceInfo {
  fileName: string;
  triangles: number;
  workingTriangles: number;
  hasUv: boolean;
  hasPicture: boolean;
  hasNormalPicture: boolean;
  /** mean colour of the picture where the garment uses it (0..255) */
  meanColour: [number, number, number];
  /** size of the file's bounding box, in its own units */
  size: [number, number, number];
  /** made from the body ("Bedenden üret"): no file; the cut heights the sliders start at (m) */
  made?: { upperEdge: number; sleeveCut: number; hemCut: number; legCut: number };
}

export interface FittedMesh {
  pos: Float32Array;
  nor: Float32Array;
  uv: Float32Array;
  index: Uint32Array;
  joints: Uint16Array;
  weights: Float32Array;
  gap: Float32Array;
  /** hidden flag per body triangle */
  hidden: Uint8Array;
  uvMode: UvMode;
  report: FitReport;
  glbBytes: number;
}

/** What became of the file's fine geometry in the normal map. */
export type DetailState =
  | { state: 'baked'; fileTriangles: number; texels: number; share: number; meanTiltDeg: number; conflicts: number; turned: number; ms: number }
  | { state: 'atlas'; fileTriangles: number; texels: number; share: number; meanTiltDeg: number; covered: number; used: number; ms: number }
  | { state: 'made'; covered: number; quilted: boolean }
  | { state: 'off' | 'knit' | 'no_uv' | 'overlap' };

export interface Pictures {
  base: ArrayBuffer;
  normal: ArrayBuffer;
  baseBytes: number;
  normalBytes: number;
  wrap: 'repeat' | 'clamp';
  detail: DetailState;
}

export interface PackageMeta {
  id: string;
  names: { tr: string; en: string };
}

export type ToWorker =
  | { t: 'load'; seq: number; slot: Slot; file: ArrayBuffer; name: string }
  | { t: 'make'; seq: number; sex: Sex; slot: Slot }
  | { t: 'unload'; seq: number; slot: Slot }
  | { t: 'fit'; seq: number; sex: Sex; slot: Slot; prm: FitParams }
  | { t: 'pictures'; seq: number; slot: Slot; prm: FitParams }
  | { t: 'package'; seq: number; sex: Sex; slot: Slot; prm: FitParams; meta: PackageMeta };

export type FromWorker =
  | { t: 'progress'; seq: number; stage: string; f: number }
  | { t: 'loaded'; seq: number; info: SourceInfo }
  | { t: 'unloaded'; seq: number }
  | { t: 'fitted'; seq: number; mesh: FittedMesh }
  | { t: 'pictures'; seq: number; pictures: Pictures }
  | { t: 'package'; seq: number; json: string; glbBytes: number; baseBytes: number; normalBytes: number }
  | { t: 'error'; seq: number; message: string; code?: string };
