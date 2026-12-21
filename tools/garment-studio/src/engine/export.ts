/**
 * The garment GLB the app loads (the same layout as `fit_garment.py` writes): the body's nodes and skin (inverse bind matrices
 * copied), one skinned mesh with POSITION, NORMAL, TEXCOORD_0, JOINTS_0 and WEIGHTS_0, and in the mesh's extras the body triangles it
 * hides and how its pictures lie. The pictures sit beside it as JPEG files (`<id>_base.jpg`, `<id>_normal.jpg`).
 */
import type { Body } from './body.ts';
import { GlbWriter, readAccessor, viewBytes, type GltfDoc } from './glb.ts';
import type { Slot } from './params.ts';

export interface GarmentLook {
  wrap: 'repeat' | 'clamp';
  roughness: number;
  metalness: number;
}

export interface GarmentGeometry {
  pos: Float32Array;
  nor: Float32Array;
  uv: Float32Array;
  index: Uint32Array;
  joints: Uint16Array;
  weights: Float32Array;
}

export function writeGarmentGlb(body: Body, g: GarmentGeometry, name: string, hides: { count: number; mask: string }, look: GarmentLook, studio: Record<string, unknown>, armSpread = 0): Uint8Array {
  const w = new GlbWriter();
  const attrs = {
    POSITION: w.accessor(g.pos, 5126, 'VEC3', 34962, true),
    NORMAL: w.accessor(g.nor, 5126, 'VEC3', 34962),
    TEXCOORD_0: w.accessor(g.uv, 5126, 'VEC2', 34962),
    JOINTS_0: w.accessor(g.joints, 5123, 'VEC4', 34962),
    WEIGHTS_0: w.accessor(g.weights, 5126, 'VEC4', 34962),
  };
  const indices = w.accessor(g.index, 5125, 'SCALAR', 34963);
  const bdoc = body.glb.doc;
  const skin = { ...bdoc.skins![0]! };
  const ibmIndex = skin.inverseBindMatrices!;
  const ibmAcc = bdoc.accessors![ibmIndex]!;
  const ibm = readAccessor(body.glb, ibmIndex).data as Float32Array;
  void viewBytes;
  skin.inverseBindMatrices = w.accessor(Float32Array.from(ibm), ibmAcc.componentType, ibmAcc.type);
  const doc: GltfDoc = {
    asset: { version: '2.0', generator: 'tools/garment-studio' },
    scene: 0,
    scenes: bdoc.scenes,
    nodes: bdoc.nodes,
    skins: [skin],
    meshes: [{
      name,
      primitives: [{ attributes: attrs, indices, material: 0 }],
      // read by the app (three.js puts a mesh's extras in its userData)
      // armSpread (degrees, only when asked for): the app turns the upper arms that far from the body (`creator3d/engine/armSpread.ts`)
      extras: { hidesBodyTriangles: { count: hides.count, mask: hides.mask }, garmentLook: look, ...(armSpread > 0 ? { armSpread } : {}), studio },
    }],
    materials: [{ name, doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: look.metalness, roughnessFactor: look.roughness } }],
  };
  return w.glb(doc);
}

/** What the studio sends: the GLB, both pictures and the facts the importer needs to register the garment. */
export interface GarmentPackage {
  format: 'socialhub-garment';
  version: 1;
  meta: {
    id: string;
    slot: Slot;
    sex: 'female' | 'male';
    names: { tr: string; en: string };
    triangles: number;
    source: { fileName: string; triangles: number };
    settings: Record<string, unknown>;
    report: Record<string, unknown>;
    createdAt: string;
  };
  glb: string;
  base: string;
  normal: string;
}

export const ID_PATTERN = /^(female|male)_(top|bottom|shoes|hair)_[a-z0-9]+(?:_[a-z0-9]+)*$/;
