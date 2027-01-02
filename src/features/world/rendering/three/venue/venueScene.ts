import * as THREE from 'three';

import type { WorldMood } from '../../rendererRegistry';

import { buildEffects } from './effects.ts';
import { createShow } from './show.ts';
import { bytesOf, type GlbFile } from './glb.ts';
import { buildProps, type PropField } from './props.ts';
import type { VenueSceneData } from './sceneFile.ts';
import { sceneClock } from '../threeShared.ts';
import { propMaterial, skyMaterial, surfaceMaterial, venueUniforms, type VenueUniforms } from './shaders.ts';

/** How much of a dressed venue a phone draws. */
export interface VenueQuality {
  /** Polished surfaces mirror the room. */
  mirror: boolean;
  /** Fine bumps on the furniture. */
  detail: boolean;
  /** Distance (metres, for a piece one metre in size) at which the light meshes take over. */
  reach: number;
  /** Beams, halos and glows in the air: large see-through sheets that lie over each other. What shines itself (screens, candles, a dance floor) always stays. */
  effects: boolean;
}

export const VENUE_HIGH: VenueQuality = { mirror: true, detail: true, reach: 7, effects: true };
export const VENUE_MEDIUM: VenueQuality = { mirror: true, detail: true, reach: 4.5, effects: true };
export const VENUE_LOW: VenueQuality = { mirror: false, detail: false, reach: 2.5, effects: true };
/** Old phones: the light meshes from arm's length on, and nothing see-through in the air. */
export const VENUE_VERY_LOW: VenueQuality = { mirror: false, detail: false, reach: 1.2, effects: false };

export interface VenueParts {
  file: GlbFile;
  light: THREE.Texture;
  env: THREE.Texture;
  sky: THREE.Texture | null;
  /** Only venues with fine light: where the light on the building comes from, and the light on every corner of the furniture (three bytes each). */
  dir?: THREE.Texture | null;
  corners?: THREE.DataTexture | null;
  surfaces: ReadonlyMap<string, THREE.Texture>;
  /** Bumps and roughness of the surfaces, by the same names. */
  bumps?: ReadonlyMap<string, THREE.Texture>;
  models: ReadonlyMap<string, { file: GlbFile; color: THREE.Texture; detail: THREE.Texture | null }>;
}

/** The light at a spot, for the people walking there: from above, from below and from the four sides (linear, display brightness). */
export interface SpotLight {
  up: THREE.Color;
  down: THREE.Color;
  /** Where most of the light comes from (unit vector, three.js axes) and how much stronger that side is. */
  dir: THREE.Vector3;
  key: THREE.Color;
  fill: THREE.Color;
}

export interface VenueScene {
  data: VenueSceneData;
  root: THREE.Group;
  /** Chooses which furniture is drawn; call every few frames and whenever the camera jumped. */
  sort(camera: THREE.PerspectiveCamera): void;
  /** Where the player's head is; null: nobody the camera has to see. */
  look(head: THREE.Vector3 | null): void;
  /** Its lights in time with the music, or null (`show.ts`). */
  show(mood: WorldMood | null, now: number, dt: number): void;
  /** New shaders are put on by `dress`, one sort with every call. */
  setQuality(q: VenueQuality): void;
  /** The next step of a change of quality; call with every picture. True: there is more to come. */
  dress(): boolean;
  lightAt(x: number, z: number, out: SpotLight): SpotLight;
  /** Triangles drawn right now. */
  triangles(): number;
  dispose(): void;
}

export function spotLight(): SpotLight {
  return { up: new THREE.Color(), down: new THREE.Color(), dir: new THREE.Vector3(0, 1, 0), key: new THREE.Color(), fill: new THREE.Color() };
}

/** Corners per row of the picture that carries the light of the furniture. */
const CORNER_ROW = 2048;

/** light.bin (three bytes a corner) as a picture the corner shader reads by number. */
export function cornerLight(bytes: Uint8Array): THREE.DataTexture {
  const n = bytes.length / 3;
  const rows = Math.max(1, Math.ceil(n / CORNER_ROW));
  const px = new Uint8Array(CORNER_ROW * rows * 4);
  for (let i = 0; i < n; i++) {
    px[i * 4] = bytes[i * 3]!;
    px[i * 4 + 1] = bytes[i * 3 + 1]!;
    px[i * 4 + 2] = bytes[i * 3 + 2]!;
    px[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(px, CORNER_ROW, rows);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

interface SurfaceExtras {
  kind?: 'surface' | 'glow' | 'glass';
  tex?: string;
  gloss?: number;
  rough?: number;
  metal?: number;
  double?: boolean;
  hangs?: boolean;
}

function uniformsOf(data: VenueSceneData, env: THREE.Texture): VenueUniforms {
  const u = venueUniforms();
  u.uEnv.value = env;
  u.uEnvAt.value.set(...data.env.at);
  const [x0, x1, y0, y1, z0, z1] = data.env.box;
  u.uEnvMin.value.set(x0, y0, z0);
  u.uEnvMax.value.set(x1, y1, z1);
  u.uEnvRange.value = data.env.range * data.env.strength;
  u.uRange.value = data.range;
  u.uExposure.value = data.exposure;
  if (data.fog) {
    u.uFog.value.set(...data.fog.color, data.fog.near);
    u.uFogFar.value = data.fog.far;
  }
  return u;
}

/** Puts a venue together from its loaded files. Nothing in it is shared with other scenes except the textures and model files, which belong to the loader. */
export function buildVenue(parts: VenueParts, quality: VenueQuality): VenueScene {
  const data = parts.file.extras as unknown as VenueSceneData;
  const u = uniformsOf(data, parts.env);
  const show = createShow(u);
  const root = new THREE.Group();
  root.matrixAutoUpdate = false;
  let q = quality;
  let materials: THREE.Material[] = [];

  // ---- the building
  const shell = parts.file.meshes[0]!.map((p) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(p.normal, 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2));
    if (p.uv2) g.setAttribute('uv1', new THREE.BufferAttribute(p.uv2, 2, true));
    if (p.color) g.setAttribute('aTint', new THREE.BufferAttribute(p.color, 4, true));
    g.setIndex(new THREE.BufferAttribute(p.index, 1));
    const mesh = new THREE.Mesh(g);
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = p.extras.kind === 'glass' ? 6 : 1;
    root.add(mesh);
    return { mesh, extras: p.extras as SurfaceExtras };
  });

  // ---- the far view
  let sky: THREE.Mesh | null = null;
  if (data.sky && parts.sky) {
    sky = new THREE.Mesh(new THREE.SphereGeometry(60, 32, 20), skyMaterial(u, parts.sky, data.sky.turn, data.sky.gain, data.sky.tint ?? [1, 1, 1], data.sky.band));
    sky.frustumCulled = false;
    sky.renderOrder = 2; // after the building: most of it is hidden there and never shaded
    sky.onBeforeRender = (_r, _s, camera) => {
      sky!.modelViewMatrix.copy(camera.matrixWorldInverse).setPosition(0, 0, 0);
    };
    root.add(sky);
  }

  // ---- the furniture
  const lookup = new Map<string, THREE.Material>();
  const propMat = (m: string, name: string, wind: boolean, fine: boolean, hangs: boolean): THREE.Material => {
    const key = `${m}|${name}|${wind}|${fine}|${hangs}`;
    let mat = lookup.get(key);
    if (!mat) {
      const model = parts.models.get(m)!;
      const kind = name === 'glass' || name === 'cut' ? name : 'solid';
      const rough = Number(model.file.extras.rough ?? 0.6);
      mat = propMaterial(u, { kind, map: model.color, detail: kind === 'cut' || q.detail ? model.detail : null, rough, mirror: q.mirror && kind !== 'cut', wind, corners: fine ? parts.corners! : null, hangs });
      lookup.set(key, mat);
      materials.push(mat);
    }
    return mat;
  };
  const fields: { field: PropField; m: string; wind: boolean; fine: boolean; hangs: boolean }[] = [];
  for (const b of data.props) {
    const model = parts.models.get(b.m);
    if (!model) continue; // a model that failed to load leaves a gap, not an empty venue
    const fine = b.v !== undefined && !!parts.corners;
    const field = buildProps(model.file, fine ? b : { ...b, v: undefined }, (name) => propMat(b.m, name, !!b.w, fine, !!b.h));
    root.add(...field.objects);
    fields.push({ field, m: b.m, wind: !!b.w, fine, hangs: !!b.h });
  }

  // ---- moving light
  const effects = buildEffects(data.fx, u);
  if (effects.objects.length) root.add(...effects.objects);
  const airy = (on: boolean) => {
    for (const o of effects.objects) if (o.userData.air) o.visible = on;
  };
  airy(q.effects);

  const shellMat = (extras: (typeof shell)[number]['extras']) => {
    const mat = surfaceMaterial(u, {
      kind: extras.kind ?? 'surface',
      map: extras.tex ? (parts.surfaces.get(extras.tex) ?? null) : null,
      repeat: [1, 1],
      light: parts.light,
      bump: q.detail && extras.tex ? (parts.bumps?.get(extras.tex) ?? null) : null,
      dir: parts.dir ?? null,
      gloss: extras.gloss ?? 0,
      rough: extras.rough ?? 0,
      metal: extras.metal ?? 0,
      mirror: q.mirror,
      double: extras.double,
      hangs: extras.hangs,
    });
    materials.push(mat);
    return mat;
  };
  for (const { mesh, extras } of shell) mesh.material = shellMat(extras);

  const grid = data.grid;
  const cells = bytesOf(grid.l);
  const decoded = new Float32Array(cells.length);
  for (let i = 0; i < cells.length; i++) decoded[i] = (cells[i]! / 255) ** 2 * data.range;
  const six = new Float32Array(18);

  /** A change of quality under way: what still wears the old materials, by the shader it gets; and those materials. */
  let undressed: (() => void)[][] = [];
  let worn: THREE.Material[] = [];

  const planes = Array.from({ length: 6 }, () => new THREE.Plane());
  const frustum = new THREE.Frustum(...(planes as [THREE.Plane, THREE.Plane, THREE.Plane, THREE.Plane, THREE.Plane, THREE.Plane]));
  const pv = new THREE.Matrix4();
  const eye = new THREE.Vector3();

  return {
    data,
    root,
    sort(camera) {
      const now = new Date();
      u.uDay.value = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds() - sceneClock.value;
      camera.updateMatrixWorld();
      pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(pv);
      eye.setFromMatrixPosition(camera.matrixWorld);
      for (const f of fields) f.field.sort(frustum.planes, eye, q.reach);
    },
    show: (mood, now, dt) => show.update(mood, now, dt),
    look(head) {
      if (head) u.uHead.value.set(head.x, head.y, head.z, 1);
      else u.uHead.value.w = 0;
    },
    setQuality(next) {
      if (next === q) return;
      const same = next.mirror === q.mirror && next.detail === q.detail;
      q = next;
      airy(q.effects);
      if (same) return;
      // new shaders for everything: one sort with every picture (`dress`), for this happens when a phone is late already
      worn.push(...materials);
      materials = [];
      lookup.clear();
      const sorts = new Map<string, (() => void)[]>();
      const put = (o: THREE.Mesh, mat: THREE.Material) => {
        const sort = `${(mat as THREE.ShaderMaterial).fragmentShader.length}|${Object.keys(mat.defines ?? {}).join()}|${mat.side}`;
        sorts.set(sort, [...(sorts.get(sort) ?? []), () => { o.material = mat; }]);
      };
      for (const { mesh, extras } of shell) put(mesh, shellMat(extras));
      for (const f of fields) for (const o of f.field.objects) put(o, propMat(f.m, o.userData.part as string, f.wind, f.fine, f.hangs));
      undressed = [...sorts.values()];
    },
    dress() {
      const sort = undressed.shift();
      if (!sort) return false;
      for (const change of sort) change();
      if (undressed.length) return true;
      for (const m of worn) m.dispose();
      worn = [];
      return false;
    },
    lightAt(x, z, out) {
      const fx = Math.max(0, Math.min(grid.nx - 1, (x - grid.x) / grid.stepx - 0.5));
      const fz = Math.max(0, Math.min(grid.nz - 1, (z - grid.z) / grid.stepz - 0.5));
      const i = Math.min(grid.nx - 2, Math.floor(fx));
      const j = Math.min(grid.nz - 2, Math.floor(fz));
      const a = fx - i;
      const b = fz - j;
      for (let k = 0; k < 18; k++) {
        const at = (jj: number, ii: number) => decoded[(jj * grid.nx + ii) * 18 + k]!;
        six[k] = (at(j, i) * (1 - a) + at(j, i + 1) * a) * (1 - b) + (at(j + 1, i) * (1 - a) + at(j + 1, i + 1) * a) * b;
      }
      out.up.setRGB(six[6]!, six[7]!, six[8]!);
      out.down.setRGB(six[9]!, six[10]!, six[11]!);
      const lum = (k: number) => six[k]! * 0.3 + six[k + 1]! * 0.59 + six[k + 2]! * 0.11;
      out.dir.set(lum(0) - lum(3), Math.max(0.15, lum(6) - lum(9)), lum(12) - lum(15));
      const len = out.dir.length();
      if (len > 1e-4) out.dir.multiplyScalar(1 / len);
      out.fill.setRGB(0, 0, 0);
      out.key.setRGB(0, 0, 0);
      const d = [out.dir.x, -out.dir.x, out.dir.y, -out.dir.y, out.dir.z, -out.dir.z];
      for (let s = 0; s < 6; s++) {
        const w = Math.max(0, d[s]!) ** 2;
        out.key.r += six[s * 3]! * w;
        out.key.g += six[s * 3 + 1]! * w;
        out.key.b += six[s * 3 + 2]! * w;
        out.fill.r += six[s * 3]! / 6;
        out.fill.g += six[s * 3 + 1]! / 6;
        out.fill.b += six[s * 3 + 2]! / 6;
      }
      return out;
    },
    triangles: () => shell.reduce((s, m) => s + (m.mesh.geometry.index?.count ?? 0) / 3, 0) + fields.reduce((s, f) => s + f.field.triangles(), 0),
    dispose() {
      for (const { mesh } of shell) mesh.geometry.dispose();
      for (const f of fields) f.field.dispose();
      for (const m of [...materials, ...worn]) m.dispose();
      effects.dispose();
      if (sky) {
        sky.geometry.dispose();
        (sky.material as THREE.Material).dispose();
      }
      root.clear();
    },
  };
}
