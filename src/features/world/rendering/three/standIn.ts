import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface StandInColours {
  skin: string;
  body: string;
  /** How far the sleeves go: 0 none, 1 to the elbow, 2 to the wrist. */
  sleeves: number;
  legs: string;
  /** How far the trousers or the skirt go: 0 briefs, 1 to the knee, 2 to the ankle. */
  trousers: number;
  shoes: string;
  hair: string;
}

/** Height of a seated stand-in's hips above its own origin (metres): the renderer puts them on the cushion. */
export const STAND_IN_HIPS = 0.09;

const cache = new Map<string, THREE.BufferGeometry>();
let material: THREE.MeshLambertMaterial | null = null;

/** A rounded limb between two points. */
function limb(from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number, colour: string, flat = 1): THREE.BufferGeometry {
  const len = from.distanceTo(to);
  const g = new THREE.CapsuleGeometry(1, 1, 2, 7);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i += 1) {
    const y = p.getY(i);
    const up = y > 0;
    const r = up ? r1 : r0;
    // the straight part gets the length, the round ends keep the radius
    p.setXYZ(i, p.getX(i) * r, up ? len / 2 + (y - 0.5) * r : -len / 2 + (y + 0.5) * r, p.getZ(i) * r * flat);
  }
  g.computeVertexNormals();
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()));
  g.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
  return paint(g, colour);
}

function paint(g: THREE.BufferGeometry, colour: string): THREE.BufferGeometry {
  const c = new THREE.Color(colour);
  const n = g.attributes.position!.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) c.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
}

/**
 * The light figure drawn for people far away and while a full 3D avatar loads: head, body, arms and legs in the avatar's colours, standing (origin at the feet)
 * or sitting (origin at the seat cushion). One mesh and one draw call per person; the shape is shared by everyone with the same height and pose. Faces local +z.
 */
export function standInGeometry(height: number, sitting: boolean, c: StandInColours): THREE.BufferGeometry {
  const key = `${height}|${sitting}|${c.skin}|${c.body}|${c.sleeves}|${c.legs}|${c.trousers}|${c.shoes}|${c.hair}`;
  let g = cache.get(key);
  if (g) return g;
  const h = height;
  const hip = sitting ? STAND_IN_HIPS : h * 0.5;
  const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
  const parts = [
    limb(v(0, hip + h * 0.06), v(0, hip + h * 0.27), 0.105, 0.125, c.body, 0.72),
    limb(v(0, hip), v(0, hip + h * 0.03), 0.125, 0.12, c.legs, 0.78),
    limb(v(0, hip + h * 0.33), v(0, hip + h * 0.37), 0.045, 0.045, c.skin),
    paint(new THREE.SphereGeometry(1, 10, 7).scale(0.085, 0.115, 0.1).translate(0, hip + h * 0.43, 0.012), c.skin),
  ];
  // a cap of hair over the crown and the back of the head
  if (c.hair !== c.skin) parts.push(paint(new THREE.SphereGeometry(1, 10, 7).scale(0.1, 0.112, 0.112).translate(0, hip + h * 0.45, -0.018), c.hair));
  for (const s of [-1, 1]) {
    const shoulder = v(s * 0.165, hip + h * 0.29);
    const elbow = sitting ? v(s * 0.2, hip + h * 0.14, 0.05) : v(s * 0.21, hip + h * 0.13, -0.01);
    parts.push(limb(shoulder, elbow, 0.036, 0.043, c.sleeves > 0 ? c.body : c.skin), limb(elbow, sitting ? v(s * 0.12, hip + 0.09, 0.27) : v(s * 0.22, hip - h * 0.02, 0.05), 0.028, 0.034, c.sleeves > 1 ? c.body : c.skin));
    const top = v(s * 0.075, hip - 0.01);
    const knee = sitting ? v(s * 0.1, hip - 0.01, h * 0.25) : v(s * 0.085, h * 0.27, 0.015);
    const foot = sitting ? v(s * 0.1, hip - h * 0.25, h * 0.24) : v(s * 0.09, 0.05);
    parts.push(limb(top, knee, 0.055, 0.08, c.trousers > 0 ? c.legs : c.skin), limb(knee, foot, 0.034, 0.052, c.trousers > 1 ? c.legs : c.skin), limb(v(foot.x, foot.y - 0.02, foot.z), v(foot.x, foot.y - 0.02, foot.z + 0.12), 0.033, 0.03, c.shoes));
  }
  g = mergeGeometries(parts);
  cache.set(key, g);
  return g;
}

export function standInMaterial(): THREE.MeshLambertMaterial {
  material ??= new THREE.MeshLambertMaterial({ vertexColors: true });
  return material;
}

/** Everybody is lit by the two lamps that belong to the place of the player; a figure elsewhere is coloured by how its own place differs from that. */
export function toneOf(out: THREE.Color, there: THREE.Color, here: THREE.Color): THREE.Color {
  const part = (a: number, b: number) => Math.min(6, Math.max(0.15, a / Math.max(b, 0.02)));
  return out.setRGB(part(there.r, here.r), part(there.g, here.g), part(there.b, here.b));
}

/** The same for a full avatar (every rig owns its materials: skin, garments, hair, wings). Cheap when nothing changed. */
export function toneRig(root: THREE.Object3D, tone: THREE.Color): void {
  let kept = root.userData.toned as { m: THREE.MeshStandardMaterial; own: THREE.Color }[] | undefined;
  if (!kept) {
    kept = [];
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const m of (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.MeshStandardMaterial[]) if (m.color) kept!.push({ m, own: m.color.clone() });
    });
    root.userData.toned = kept;
  }
  for (const { m, own } of kept) m.color.copy(own).multiply(tone);
}

export function disposeStandIns(): void {
  for (const g of cache.values()) g.dispose();
  cache.clear();
  material?.dispose();
  material = null;
}
