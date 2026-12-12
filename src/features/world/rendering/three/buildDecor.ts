import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { SOFT_SHAPES, type DecorGroup, type DecorPart, type VenueDecor } from './decor/index.ts';
import { SURFACE_IDS, finishMaterial } from './finish.ts';
import { glowMaterial, lambertVertexMaterial, shadeMaterial, unlitVertexMaterial, windMaterial, SWAY_KINDS } from './threeShared.ts';

const HEART = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5);
  s.bezierCurveTo(-0.7, 0.05, -0.45, 0.6, 0, 0.25);
  s.bezierCurveTo(0.45, 0.6, 0.7, 0.05, 0, -0.5);
  return s;
})();

const SPHERE = new THREE.SphereGeometry(1, 6, 4);
const BOX = new THREE.BoxGeometry(1, 1, 1);

const scratch = { color: new THREE.Color(), matrix: new THREE.Matrix4(), position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), euler: new THREE.Euler(0, 0, 0, 'YXZ'), scale: new THREE.Vector3() };

/** One part as a bare geometry (position + normal + colour, not indexed), already moved to its place in the scene. Engine (x, z) maps to scene (x, -z). */
function partGeometry(p: DecorPart, tag: boolean): THREE.BufferGeometry {
  const [a = 1, b = 1, c = 1] = p.size;
  const scale = scratch.scale.set(1, 1, 1);
  let base: THREE.BufferGeometry;
  let fresh = true;
  switch (p.shape) {
    case 'box':
      base = BOX;
      fresh = false;
      scale.set(a, b, c);
      break;
    case 'sph':
      base = SPHERE;
      fresh = false;
      scale.set(a, a, a);
      break;
    case 'cyl':
      base = new THREE.CylinderGeometry(a, b, c, 8);
      break;
    case 'torus':
      base = new THREE.TorusGeometry(a, b, 5, a > 0.6 ? 20 : 12, c);
      break;
    case 'disc':
      base = new THREE.CircleGeometry(a, a < 0.1 ? 5 : 18, 0, b);
      break;
    default:
      base = new THREE.ShapeGeometry(HEART, 8);
      scale.set(a, a, a);
  }
  // Discs, rings and hearts have a front: they face the engine heading `ry`. Everything else is turned by `ry` as a whole.
  const faces = p.shape === 'torus' || p.shape === 'disc' || p.shape === 'heart';
  const ry = p.ry ?? 0;
  scratch.euler.set(p.rx ?? 0, faces ? Math.PI - ry : -ry, p.rz ?? 0, 'YXZ');
  scratch.quaternion.setFromEuler(scratch.euler);
  scratch.position.set(p.x, p.y, -p.z);
  scratch.matrix.compose(scratch.position, scratch.quaternion, scale);
  let g = base.clone();
  if (fresh) base.dispose();
  g.applyMatrix4(scratch.matrix);
  g.deleteAttribute('uv');
  if (g.index) g = g.toNonIndexed();
  const count = g.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  scratch.color.set(p.color);
  for (let i = 0; i < count; i += 1) {
    colors[i * 3] = scratch.color.r;
    colors[i * 3 + 1] = scratch.color.g;
    colors[i * 3 + 2] = scratch.color.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  // a hall with a finish: every solid part also says what it is made of (0 = plain colour), so one merged mesh can carry wood, tile, plaster, fabric and brick
  if (tag) g.setAttribute('aSurf', new THREE.BufferAttribute(new Float32Array(count).fill(p.surface ? SURFACE_IDS[p.surface] : 0), 1));
  return g;
}

/** Adds the wind attributes to a part that sways: its still point (scene coordinates) and how it moves, the same for every vertex of the part. */
function withSway(g: THREE.BufferGeometry, p: DecorPart): THREE.BufferGeometry {
  const s = p.sway!;
  const count = g.getAttribute('position').count;
  const base = new Float32Array(count * 3);
  const kind = new Float32Array(count).fill(SWAY_KINDS.indexOf(s.kind));
  for (let i = 0; i < count; i += 1) {
    base[i * 3] = s.x;
    base[i * 3 + 1] = s.y;
    base[i * 3 + 2] = -s.z;
  }
  g.setAttribute('aSwayBase', new THREE.BufferAttribute(base, 3));
  g.setAttribute('aSwayKind', new THREE.BufferAttribute(kind, 1));
  return g;
}


/** Soft shapes as plain triangles: [x, y, z, alpha] vertices in the part's own frame (three axes: forward is -z) and index triples. */
interface SoftMesh {
  v: number[][];
  tri: number[][];
}

function roundSoft(r: number, a: number, stretch: number): SoftMesh {
  const n = 12;
  const v: number[][] = [[0, 0, 0, a]];
  const tri: number[][] = [];
  for (const [f, alpha] of [[0.55, a * 0.7], [1, 0]] as const) {
    for (let i = 0; i < n; i += 1) {
      const t = (i / n) * Math.PI * 2;
      v.push([Math.cos(t) * r * f, 0, Math.sin(t) * r * f * stretch, alpha]);
    }
  }
  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n;
    tri.push([0, 1 + i, 1 + j], [1 + i, 1 + n + i, 1 + n + j], [1 + i, 1 + n + j, 1 + j]);
  }
  return { v, tri };
}

/** A rectangle that is `a` strong inside and fades to nothing over its outer edge band. */
function padSoft(w: number, d: number, a: number): SoftMesh {
  const ix = w / 2 - Math.min(w / 3, 0.7);
  const iz = d / 2 - Math.min(d / 3, 0.7);
  const ox = w / 2;
  const oz = d / 2;
  const v = [
    [-ix, 0, -iz, a], [ix, 0, -iz, a], [ix, 0, iz, a], [-ix, 0, iz, a],
    [-ox, 0, -oz, 0], [ox, 0, -oz, 0], [ox, 0, oz, 0], [-ox, 0, oz, 0],
  ];
  const tri = [[0, 1, 2], [0, 2, 3]];
  for (let i = 0; i < 4; i += 1) {
    const j = (i + 1) % 4;
    tri.push([i, 4 + i, 4 + j], [i, 4 + j, j]);
  }
  return { v, tri };
}

/** Height of the opening a beam comes through (metres). */
const SHAFT_OPENING = 2.4;

/**
 * A beam of light as two crossing sheets that are brightest at the window and gone at the floor. Local frame: the window's top edge is at the origin,
 * the beam falls `drop` and travels `run` forward (three -z), widening by a quarter on the way.
 */
function shaftSoft(w: number, drop: number, run: number, a: number, opening: number = SHAFT_OPENING): SoftMesh {
  const bw = w * 1.25;
  const v = [
    // the vertical sheet along the middle of the beam
    [0, 0, 0, a], [0, -drop, -run, 0], [0, -opening - drop, -run, 0], [0, -opening, 0, a],
    // the sheet across it, half way down the opening
    [-w / 2, -opening / 2, 0, a], [w / 2, -opening / 2, 0, a], [bw / 2, -opening / 2 - drop, -run, 0], [-bw / 2, -opening / 2 - drop, -run, 0],
  ];
  return { v, tri: [[0, 1, 2], [0, 2, 3], [4, 5, 6], [4, 6, 7]] };
}

/** One soft part as a geometry with an RGBA colour (the alpha fades the edge), already moved to its place. */
function softGeometry(p: DecorPart): THREE.BufferGeometry {
  const [a = 1, b = 1, c = 1, d = 1, e] = p.size;
  const mesh = p.shape === 'blob' ? roundSoft(a, b, c) : p.shape === 'pad' || p.shape === 'glow' ? padSoft(a, b, c) : shaftSoft(a, b, c, d, e);
  scratch.color.set(p.color);
  scratch.euler.set(0, -(p.ry ?? 0), 0, 'YXZ');
  scratch.quaternion.setFromEuler(scratch.euler);
  scratch.position.set(p.x, p.y, -p.z);
  scratch.scale.set(1, 1, 1);
  scratch.matrix.compose(scratch.position, scratch.quaternion, scratch.scale);
  const pos = new Float32Array(mesh.tri.length * 9);
  const col = new Float32Array(mesh.tri.length * 12);
  const tmp = new THREE.Vector3();
  let i = 0;
  for (const t of mesh.tri) {
    for (const idx of t) {
      const [vx = 0, vy = 0, vz = 0, va = 0] = mesh.v[idx]!;
      tmp.set(vx, vy, vz).applyMatrix4(scratch.matrix);
      pos[i * 3] = tmp.x;
      pos[i * 3 + 1] = tmp.y;
      pos[i * 3 + 2] = tmp.z;
      col[i * 4] = scratch.color.r;
      col[i * 4 + 1] = scratch.color.g;
      col[i * 4 + 2] = scratch.color.b;
      col[i * 4 + 3] = va;
      i += 1;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  return g;
}

export interface BuiltDecor {
  /** One object per group; a group holds at most two meshes (lit and unlit) plus the painted light and shade and, outdoors, one mesh that moves in the wind. */
  groups: Partial<Record<DecorGroup, THREE.Group>>;
}

/**
 * Merges the decoration's parts into a lit and an unlit mesh per group, plus one painted-shadow, one painted-light and one wind mesh per group that has some.
 * The merged geometries are added to `owned` for disposal.
 */
export function buildDecor(decor: VenueDecor, owned: THREE.BufferGeometry[]): BuiltDecor {
  type Bucket = Partial<Record<DecorGroup, THREE.BufferGeometry[]>>;
  const lit: Bucket = {};
  const unlit: Bucket = {};
  const shade: Bucket = {};
  const glow: Bucket = {};
  const wind: Bucket = {};
  for (const part of decor.parts) {
    const group = part.group ?? 'static';
    if (SOFT_SHAPES.includes(part.shape)) ((part.shape === 'blob' || part.shape === 'pad' ? shade : glow)[group] ??= []).push(softGeometry(part));
    else if (part.sway && !part.unlit) (wind[group] ??= []).push(withSway(partGeometry(part, false), part));
    else ((part.unlit ? unlit : lit)[group] ??= []).push(partGeometry(part, !part.unlit && decor.finish !== undefined));
  }
  const groups: Partial<Record<DecorGroup, THREE.Group>> = {};
  const groupOf = (g: DecorGroup) => (groups[g] ??= new THREE.Group());
  const emit = (set: Bucket, material: THREE.Material, renderOrder: number) => {
    for (const key of Object.keys(set) as DecorGroup[]) {
      const parts = set[key] ?? [];
      if (parts.length === 0) continue;
      const merged = mergeGeometries(parts, false);
      for (const part of parts) part.dispose();
      if (!merged) continue;
      owned.push(merged);
      const mesh = new THREE.Mesh(merged, material);
      mesh.renderOrder = renderOrder;
      groupOf(key).add(mesh);
    }
  };
  emit(lit, decor.finish ? finishMaterial(decor.venueId, decor.finish) : lambertVertexMaterial(), 0);
  emit(unlit, unlitVertexMaterial(), 0);
  emit(wind, windMaterial(), 0);
  emit(shade, shadeMaterial(), 1);
  emit(glow, glowMaterial(), 2);
  return { groups };
}
