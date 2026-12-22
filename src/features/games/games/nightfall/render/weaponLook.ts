import * as THREE from 'three';

import { WEAPON_GLB } from './assetFiles.ts';
import { FINISHES } from '../skins.ts';
import { bake } from './baked.ts';
import { loadGlb, loadPicture } from './loader.ts';
import { PICTURES } from './assetFiles.ts';

/**
 * The weapon models are plain low-poly shapes with flat colours; this gives them a surface: bright worn metal along the hard edges,
 * brushed and smudged faces, grain on wood. The distance to the nearest hard edge is worked out once per model from its geometry, so
 * no extra picture or model is needed.
 */
type WeaponKey = keyof typeof WEAPON_GLB;

/** Adds `edge` (metres to the three sides of the triangle, far for sides that are not hard edges). */
function withEdges(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  const p = g.attributes.position as THREE.BufferAttribute;
  const n = p.count;
  const key = (i: number) => `${Math.round(p.getX(i) * 5000)},${Math.round(p.getY(i) * 5000)},${Math.round(p.getZ(i) * 5000)}`;
  const v = (i: number, out: THREE.Vector3) => out.fromBufferAttribute(p, i);
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const normals: THREE.Vector3[] = [];
  const sides = new Map<string, number[]>();
  for (let t = 0; t < n / 3; t++) {
    v(t * 3, a);
    v(t * 3 + 1, b);
    v(t * 3 + 2, c);
    normals.push(new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize());
    for (let s = 0; s < 3; s++) {
      const k0 = key(t * 3 + ((s + 1) % 3));
      const k1 = key(t * 3 + ((s + 2) % 3));
      const k = k0 < k1 ? `${k0}|${k1}` : `${k1}|${k0}`;
      const l = sides.get(k);
      if (l) l.push(t);
      else sides.set(k, [t]);
    }
  }
  const edge = new Float32Array(n * 3);
  for (let t = 0; t < n / 3; t++) {
    const pts = [v(t * 3, new THREE.Vector3()), v(t * 3 + 1, new THREE.Vector3()), v(t * 3 + 2, new THREE.Vector3())];
    const area2 = b.copy(pts[1]!).sub(pts[0]!).cross(c.copy(pts[2]!).sub(pts[0]!)).length();
    for (let s = 0; s < 3; s++) {
      const p0 = pts[(s + 1) % 3]!;
      const p1 = pts[(s + 2) % 3]!;
      const k0 = key(t * 3 + ((s + 1) % 3));
      const k1 = key(t * 3 + ((s + 2) % 3));
      const near = sides.get(k0 < k1 ? `${k0}|${k1}` : `${k1}|${k0}`) ?? [];
      const hard = near.some((o) => o !== t && normals[o]!.dot(normals[t]!) < 0.86) || near.length < 2;
      const h = area2 / Math.max(1e-6, p0.distanceTo(p1));
      for (let q = 0; q < 3; q++) edge[(t * 3 + q) * 3 + s] = hard ? (q === s ? h : 0) : 1;
    }
  }
  g.setAttribute('edge', new THREE.BufferAttribute(edge, 3));
  return g;
}

const grime = { value: null as THREE.Texture | null };
/** The finish on the weapon in my hands: the surface tells wood from metal by the model's OWN colour, not by the finish on it. */
const worn = { value: new THREE.Color(1, 1, 1) };
const bare = { value: new THREE.Color(1, 1, 1) };

function material(kind: 'object' | 'hand', rich: boolean): THREE.MeshStandardMaterial {
  const mat = bake(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55, envMapIntensity: 1.5 }), kind);
  if (!rich) return mat;
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    base.call(mat, sh, r);
    sh.uniforms.wGrime = grime;
    sh.uniforms.wFinish = kind === 'hand' ? worn : bare;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 edge; varying vec3 vEdge; varying vec3 vObj; varying vec3 vObjN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = edge; vObj = position; vObjN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vEdge; varying vec3 vObj; varying vec3 vObjN; uniform sampler2D wGrime; uniform vec3 wFinish; float wWear; float wDust;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 n = abs(vObjN);
          vec2 q = n.x > n.y ? vObj.zy : vObj.zx;
          vec3 g = texture2D(wGrime, q * 2.6).rgb; vec3 fine = texture2D(wGrime, q.yx * vec2(9.0, 1.4)).rgb;
          vec3 own = diffuseColor.rgb / wFinish; float wood = step(1.22, own.r / max(own.b, 0.001));
          float e = min(vEdge.x, min(vEdge.y, vEdge.z));
          wWear = (1.0 - smoothstep(0.0003, 0.0011 + g.r * 0.0016, e)) * mix(0.35, 1.0, smoothstep(0.35, 0.7, g.b));
          wDust = g.r;
          diffuseColor.rgb = diffuseColor.rgb * mix(0.8, 1.7, wood) * mix(0.72, 1.25, fine.g * 0.5 + g.b * 0.5);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (0.6 + 0.8 * fine.g), wood);
          diffuseColor.rgb = mix(diffuseColor.rgb, wood > 0.5 ? diffuseColor.rgb * 2.1 : vec3(0.3, 0.31, 0.33), wWear * 0.75);
          wWear *= 1.0 - wood; wDust += wood;
        }`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor * (0.7 + 0.55 * wDust) - wWear * 0.16, 0.16, 1.0);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = clamp(metalnessFactor - max(0.0, wDust - 1.0) * 0.6 + wWear * 0.4, 0.0, 1.0);');
  };
  mat.customProgramCacheKey = () => `nf-weapon-${kind}`;
  return mat;
}

const cache = new Map<string, Promise<THREE.Group>>();

/** The finish I wear on the weapon in my hands (skins.ts): colours the shared 'hand' materials, from their own colour every time. */
export function finishWeapon(group: THREE.Object3D, finish: string): void {
  const k = FINISHES[finish] ?? [1, 1, 1];
  worn.value.setRGB(k[0], k[1], k[2]);
  group.traverse((o) => {
    const mat = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (!mat?.color) return;
    const base = (mat.userData.base ??= mat.color.clone()) as THREE.Color;
    mat.color.setRGB(base.r * k[0], base.g * k[1], base.b * k[2]);
  });
}

/** A weapon model with its surface. The group is shared: clone it before adding it to a scene. */
export function loadWeapon(id: WeaponKey, kind: 'object' | 'hand', rich: boolean): Promise<THREE.Group> {
  const k = `${id}-${kind}-${rich ? 1 : 0}`;
  let p = cache.get(k);
  if (!p) {
    p = (async () => {
      const [gltf, tex] = await Promise.all([loadGlb(WEAPON_GLB[id]), rich ? loadPicture(PICTURES.grime, true) : Promise.resolve(null)]);
      if (tex) grime.value = tex;
      const mat = material(kind, rich);
      const out = new THREE.Group();
      const src = gltf.scene;
      src.updateMatrixWorld(true);
      src.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const flat = (m.material as THREE.MeshStandardMaterial).color;
        const own = flat && flat.getHex() !== 0xffffff ? Object.assign(mat.clone(), { onBeforeCompile: mat.onBeforeCompile, customProgramCacheKey: mat.customProgramCacheKey }) : mat;
        if (own !== mat) own.color.copy(flat);
        const mesh = new THREE.Mesh(rich ? withEdges(m.geometry) : m.geometry, own);
        m.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
        out.add(mesh);
      });
      return out;
    })();
    cache.set(k, p);
    p.catch(() => cache.delete(k));
  }
  return p;
}
