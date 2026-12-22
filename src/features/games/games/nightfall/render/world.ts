import * as THREE from 'three';

import type { Box, LightDef, MapDef, PropId, SurfaceId } from '../engine/map.ts';
import type { GraphicsSettings } from '../client/settingsModel.ts';
import { MOON_DIR } from '../engine/lightGrid.ts';
import { PICTURES, PROP_GLB, TEXTURES } from './assetFiles.ts';
import type { TextureSet } from './assetFiles.ts';
import { bake, bakedFrame, bakedMoonShadow } from './baked.ts';
import { loadGlb, loadPicture, loadTexture } from './loader.ts';
import { addDressing, decalGeometry } from './dressing.ts';
import { SKY_GLSL } from './sky.ts';
import { proceduralTextures } from './textures.ts';

/**
 * The "Abandoned Industrial District" drawn from the same boxes the server collides with: one merged mesh per surface (world-space
 * UVs), lit by the baked lamps, sky and moon (`baked.ts`), wet ground that mirrors the lamps, props as instanced CC0 models, roof
 * edges, pipes, cables, signs and paint (`dressing.ts`, looks only), windows with rooms behind them, lamps with glow and soft light
 * cones, a few real lights that follow the player for the shine and the flicker, and the evening sky with the city. Quality settings
 * decide textures, normal maps, shadows, lights and reflections.
 */
export interface WorldView {
  group: THREE.Group;
  /** Called every frame with the camera. */
  update(dt: number, time: number, cam: THREE.Camera): void;
  setGlassBroken(id: number, broken: boolean): void;
  resetGlass(): void;
  /** Lightning: brightens the sky and the moon for a moment. */
  flash(strength: number): void;
  hemi: THREE.HemisphereLight;
  moon: THREE.DirectionalLight;
  dispose(): void;
}

/** `albedo`: how light the surface is on average; `mean`: the average of its picture (linear), so the colour can be set to match. */
const SURFACE_TEX: Record<SurfaceId, { set: TextureSet | null; scale: number; color: number; rough: number; metal: number; albedo: number; mean: number }> = {
  asphalt: { set: 'asphalt', scale: 5, color: 0x9a9ca2, rough: 0.5, metal: 0.02, albedo: 0.062, mean: 0.066 },
  concrete: { set: 'concrete', scale: 3.5, color: 0xb0aca4, rough: 0.85, metal: 0, albedo: 0.24, mean: 0.092 },
  panel: { set: 'panel', scale: 3, color: 0x9aa6ae, rough: 0.6, metal: 0.12, albedo: 0.24, mean: 0.114 },
  brick: { set: 'brick', scale: 2.5, color: 0xb09484, rough: 0.88, metal: 0, albedo: 0.17, mean: 0.072 },
  sheet: { set: 'sheet', scale: 3, color: 0x93a0a8, rough: 0.5, metal: 0.22, albedo: 0.21, mean: 0.078 },
  painted: { set: 'painted', scale: 3, color: 0xb0b0b0, rough: 0.6, metal: 0.1, albedo: 0.24, mean: 0.058 },
  plate: { set: 'plate', scale: 2, color: 0x949ba0, rough: 0.45, metal: 0.35, albedo: 0.2, mean: 0.041 },
  rust: { set: 'rust', scale: 2.5, color: 0xa88870, rough: 0.8, metal: 0.12, albedo: 0.12, mean: 0.0104 },
  wood: { set: 'wood', scale: 2, color: 0xb09a78, rough: 0.85, metal: 0, albedo: 0.21, mean: 0.108 },
  tiles: { set: 'tiles', scale: 3, color: 0xa0a0a0, rough: 0.8, metal: 0, albedo: 0.18, mean: 0.041 },
  glass: { set: null, scale: 1, color: 0x8fb0c0, rough: 0.05, metal: 0.2, albedo: 0.2, mean: 1 },
  container_red: { set: 'painted', scale: 2.5, color: 0xa05548, rough: 0.5, metal: 0.15, albedo: 0.15, mean: 0.058 },
  container_blue: { set: 'painted', scale: 2.5, color: 0x4d6f94, rough: 0.5, metal: 0.15, albedo: 0.15, mean: 0.058 },
  container_green: { set: 'painted', scale: 2.5, color: 0x5d7d5a, rough: 0.5, metal: 0.15, albedo: 0.15, mean: 0.058 },
  container_grey: { set: 'painted', scale: 2.5, color: 0x80868c, rough: 0.5, metal: 0.15, albedo: 0.15, mean: 0.058 },
};

/** The surface colour that makes the picture average `albedo`, keeping the hue of `color`. */
function surfaceColor(d: { color: number; albedo: number; mean: number }, textured: boolean): THREE.Color {
  const c = new THREE.Color(d.color);
  const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  return c.multiplyScalar(d.albedo / Math.max(0.01, l) / (textured ? d.mean : 1));
}

export interface GeoBuf {
  pos: number[];
  nor: number[];
  uv: number[];
  col: number[];
  idx: number[];
}

export const newBuf = (): GeoBuf => ({ pos: [], nor: [], uv: [], col: [], idx: [] });

export function hash(n: number): number {
  const s = Math.sin(n * 91.345 + 12.9898) * 43758.5453;
  return s - Math.floor(s);
}

/** Adds the visible faces of a box with world-space UVs and a darkening toward the ground (cheap ambient occlusion). */
export function addBox(buf: GeoBuf, b: Pick<Box, 'min' | 'max'>, scale: number, seed: number, skipBottom: boolean): void {
  const [x0, y0, z0] = b.min;
  const [x1, y1, z1] = b.max;
  const tint = 0.88 + hash(seed) * 0.16;
  const faces: { n: [number, number, number]; v: [number, number, number][] }[] = [
    { n: [1, 0, 0], v: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]] },
    { n: [-1, 0, 0], v: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]] },
    { n: [0, 1, 0], v: [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]] },
    { n: [0, -1, 0], v: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]] },
    { n: [0, 0, 1], v: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]] },
    { n: [0, 0, -1], v: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]] },
  ];
  for (const f of faces) {
    if (f.n[1] === -1 && skipBottom) continue;
    const base = buf.pos.length / 3;
    for (const v of f.v) {
      buf.pos.push(v[0], v[1], v[2]);
      buf.nor.push(f.n[0], f.n[1], f.n[2]);
      if (f.n[0] !== 0) buf.uv.push(v[2] / scale, v[1] / scale);
      else if (f.n[1] !== 0) buf.uv.push(v[0] / scale, v[2] / scale);
      else buf.uv.push(v[0] / scale, v[1] / scale);
      // Ambient occlusion: walls get darker in their lowest metre, floors are left as they are.
      const ao = f.n[1] === 0 ? 0.8 + 0.2 * Math.min(1, Math.max(0, v[1] - Math.max(0, y0)) / 1.2) : f.n[1] < 0 ? 0.6 : 1;
      const c = tint * ao;
      buf.col.push(c, c, c);
    }
    buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

export function toGeometry(buf: GeoBuf): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(buf.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
  g.setIndex(buf.idx);
  g.computeBoundingSphere();
  return g;
}

/** A light cone that fades at its rim and toward the ground instead of showing a hard triangle. */
function coneMaterial(color: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, power: { value: 0.1 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vH; varying float vD;
      void main(){ vH = -position.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; vD = -mv.z; vN = normalMatrix * vec3(normal.x, 0.0, normal.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 color; uniform float power; varying vec3 vN; varying vec3 vV; varying float vH; varying float vD;
      void main(){
        float rim = abs(dot(normalize(vN), normalize(vV)));
        float a = pow(rim, 2.4) * pow(1.0 - vH, 1.5) * smoothstep(0.4, 3.0, vD) * exp(-vD * 0.018);
        gl_FragColor = vec4(color * a * power, 1.0);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

export function buildWorld(map: MapDef, gfx: GraphicsSettings): WorldView {
  const group = new THREE.Group();
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(o: T): T => {
    disposables.push(o);
    return o;
  };
  const tex = proceduralTextures();
  const shadows = gfx.shadows !== 'off';
  const cheap = gfx.preset === 'verylow' || gfx.preset === 'low';

  // ------------------------------------------------------------ surfaces
  const bySurface = new Map<SurfaceId, GeoBuf>();
  const glassMeshes = new Map<number, THREE.Mesh>();
  const glassMat = keep(new THREE.MeshStandardMaterial({ color: 0x5f7f98, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.32, envMapIntensity: 2, depthWrite: false }));
  map.boxes.forEach((b, i) => {
    if (b.glass !== undefined) {
      const geo = keep(new THREE.BoxGeometry(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]));
      const m = new THREE.Mesh(geo, glassMat);
      m.position.set((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
      m.renderOrder = 2;
      glassMeshes.set(b.glass, m);
      group.add(m);
      return;
    }
    const s = b.s;
    let buf = bySurface.get(s);
    if (!buf) {
      buf = newBuf();
      bySurface.set(s, buf);
    }
    addBox(buf, b, SURFACE_TEX[s].scale, i, b.min[1] <= 0.001 && b.tag !== 'ground');
  });
  // Looks only (no collision): roof edges, plinths, gutters, air units, window sills, cables.
  addDressing(map, (surface) => {
    const got = bySurface.get(surface) ?? newBuf();
    bySurface.set(surface, got);
    return { buf: got, scale: SURFACE_TEX[surface].scale };
  });
  bakedMoonShadow(shadows);
  for (const [s, buf] of bySurface) {
    const def = SURFACE_TEX[s];
    const mat = keep(
      cheap
        ? new THREE.MeshLambertMaterial({ vertexColors: true })
        : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: def.rough, metalness: def.metal, envMapIntensity: 0.9 }),
    );
    mat.color.copy(surfaceColor(def, false));
    bake(mat, s === 'asphalt' ? 'ground' : 'wall', { rich: !cheap, ...(def.set ? { flatten: { mean: def.mean, keep: s.startsWith('container') || s === 'painted' || s === 'rust' ? 0.3 : 0.75 } } : {}) });
    if (def.set) {
      const files = TEXTURES[def.set];
      const hi = gfx.textures === 'high';
      loadTexture(hi ? files[0] : files[2], true)
        .then((t) => {
          mat.map = t;
          mat.color.copy(surfaceColor(def, true));
          mat.needsUpdate = true;
        })
        .catch(() => undefined);
      if (hi && !cheap && mat instanceof THREE.MeshStandardMaterial)
        loadTexture(files[1], false)
          .then((t) => {
            mat.normalMap = t;
            mat.normalScale.set(0.8, 0.8);
            mat.needsUpdate = true;
          })
          .catch(() => undefined);
    }
    const mesh = new THREE.Mesh(keep(toGeometry(buf)), mat);
    mesh.receiveShadow = shadows;
    mesh.castShadow = shadows && s !== 'asphalt';
    group.add(mesh);
  }

  // ------------------------------------------------------------ building windows (facades)
  {
    const lit = newBuf();
    const dark = newBuf();
    for (const f of map.facades) {
      const b = map.boxes[f.box];
      if (!b || f.windows === 'none') continue;
      const floorH = f.windows === 'office' ? 3.2 : 4.2;
      const ww = f.windows === 'office' ? 1.3 : 2.4;
      const wh = f.windows === 'office' ? 1.4 : 1.6;
      const sides: { n: [number, number, number]; a: number; b: number; fixed: number; axis: 'x' | 'z' }[] = [
        { n: [0, 0, 1], a: b.min[0], b: b.max[0], fixed: b.max[2] + 0.02, axis: 'x' },
        { n: [0, 0, -1], a: b.min[0], b: b.max[0], fixed: b.min[2] - 0.02, axis: 'x' },
        { n: [1, 0, 0], a: b.min[2], b: b.max[2], fixed: b.max[0] + 0.02, axis: 'z' },
        { n: [-1, 0, 0], a: b.min[2], b: b.max[2], fixed: b.min[0] - 0.02, axis: 'z' },
      ];
      let k = f.seed * 31;
      for (const sd of sides) {
        const len = sd.b - sd.a;
        const n = Math.floor((len - 1) / 3.4);
        if (n < 1) continue;
        const step = len / n;
        for (let fl = 1.2; fl + wh < b.max[1] - 0.6; fl += floorH) {
          for (let i = 0; i < n; i++) {
            k++;
            const c = sd.a + step * (i + 0.5);
            const r = hash(k);
            const on = r > 0.74;
            const buf = on ? lit : dark;
            // One of eight pictures: rooms with light, or dark, blinded, broken and boarded panes.
            const cell = Math.floor(hash(k + 7) * 3.999);
            const bright = 0.75 + hash(k + 11) * 0.5;
            const color = [bright, bright, bright];
            const base = buf.pos.length / 3;
            const pts: [number, number][] = [
              [c - ww / 2, fl],
              [c + ww / 2, fl],
              [c + ww / 2, fl + wh],
              [c - ww / 2, fl + wh],
            ];
            const mirror = sd.n[2] === -1 || sd.n[0] === 1;
            for (const [pi, [u, y]] of pts.entries()) {
              if (sd.axis === 'x') buf.pos.push(u, y, sd.fixed);
              else buf.pos.push(sd.fixed, y, u);
              buf.nor.push(...sd.n);
              const left = (pi === 0 || pi === 3) !== mirror;
              buf.uv.push((cell + (left ? 0.01 : 0.99)) / 4, ((on ? 1 : 0) + (pi < 2 ? 0.99 : 0.01)) / 2);
              buf.col.push(color[0] as number, color[1] as number, color[2] as number);
            }
            // Wind the quad to face outward.
            if (mirror) buf.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
            else buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
          }
        }
      }
    }
    const litMat = keep(new THREE.MeshBasicMaterial({ vertexColors: true, fog: true, color: 0x8a6a40 }));
    const darkMat = bake(keep(cheap ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0, envMapIntensity: 1.6 })), 'object');
    loadPicture(PICTURES.windows, false, true)
      .then((t) => {
        litMat.map = t;
        litMat.color.setRGB(1.25, 1.2, 1.15);
        litMat.needsUpdate = true;
        darkMat.map = t;
        darkMat.needsUpdate = true;
      })
      .catch(() => undefined);
    if (lit.idx.length) group.add(new THREE.Mesh(keep(toGeometry(lit)), litMat));
    if (dark.idx.length) group.add(new THREE.Mesh(keep(toGeometry(dark)), darkMat));
  }

  // ------------------------------------------------------------ paint and dirt marks on walls and ground
  {
    const mat = bake(keep(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })), 'object');
    const mesh = new THREE.Mesh(keep(toGeometry(decalGeometry(map))), mat);
    mesh.visible = false;
    mesh.renderOrder = 1;
    group.add(mesh);
    loadPicture(PICTURES.decals, false)
      .then((t) => {
        mat.alphaMap = t;
        mat.needsUpdate = true;
        mesh.visible = true;
      })
      .catch(() => undefined);
  }

  // ------------------------------------------------------------ props (instanced CC0 models)
  {
    const groups = new Map<PropId, { x: number; y: number; z: number; q: number }[]>();
    for (const p of map.props) {
      const l = groups.get(p.id) ?? [];
      l.push(p);
      groups.set(p.id, l);
    }
    for (const [id, list] of groups) {
      loadGlb(PROP_GLB[id])
        .then((gltf) => {
          gltf.scene.updateMatrixWorld(true);
          gltf.scene.traverse((o) => {
            const mesh = o as THREE.Mesh;
            if (!mesh.isMesh) return;
            const src = mesh.material as THREE.MeshStandardMaterial;
            const mat = bake(
              cheap
                ? keep(new THREE.MeshLambertMaterial({ vertexColors: true, color: src.color }))
                : keep(new THREE.MeshStandardMaterial({ vertexColors: true, color: src.color, roughness: Math.min(src.roughness, 0.7), metalness: Math.min(src.metalness, 0.3), envMapIntensity: 0.8 })),
              'object',
            );
            mat.color.multiplyScalar(id === 'street_light' || id === 'barrier' || id === 'water_tower' || id === 'sandbags' || id === 'sandbags_small' || id === 'barrier_small' ? 0.62 : 0.9);
            const inst = new THREE.InstancedMesh(mesh.geometry, mat, list.length);
            const m = new THREE.Matrix4();
            const q = new THREE.Quaternion();
            list.forEach((p, i) => {
              q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (p.q * Math.PI) / 2);
              m.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(1, 1, 1)).multiply(mesh.matrixWorld);
              inst.setMatrixAt(i, m);
            });
            inst.instanceMatrix.needsUpdate = true;
            inst.castShadow = shadows;
            inst.receiveShadow = shadows;
            inst.computeBoundingSphere();
            group.add(inst);
          });
        })
        .catch(() => undefined);
    }
  }

  // ------------------------------------------------------------ lamps: bulbs, glows, soft light cones
  const glowMat = (color: number, opacity: number) =>
    keep(new THREE.SpriteMaterial({ map: tex.glow, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: true }));
  interface Lamp {
    def: LightDef;
    glow: THREE.Sprite;
    cone: THREE.Mesh | null;
    level: number;
    phase: number;
  }
  const lamps: Lamp[] = [];
  const bulbGeo = keep(new THREE.SphereGeometry(0.14, 8, 6));
  const coneGeo = keep(new THREE.ConeGeometry(1, 1, 18, 1, true));
  coneGeo.translate(0, -0.5, 0);
  map.lights.forEach((def, i) => {
    const bulb = new THREE.Mesh(bulbGeo, keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(def.color).multiplyScalar(5) })));
    bulb.position.set(def.x, def.y, def.z);
    group.add(bulb);
    const glow = new THREE.Sprite(glowMat(def.color, 0.85));
    glow.position.copy(bulb.position);
    const gs = def.kind === 'fire' ? 3 : 1.4 + def.intensity * 0.5;
    glow.scale.set(gs, gs, 1);
    group.add(glow);
    let cone: THREE.Mesh | null = null;
    if ((def.kind === 'street' || def.kind === 'flood' || def.kind === 'hanging') && gfx.particles > 0.2) {
      const h = Math.max(1, def.y);
      cone = new THREE.Mesh(
        coneGeo,
        keep(coneMaterial(def.color)),
      );
      cone.position.copy(bulb.position);
      cone.scale.set(h * (def.kind === 'flood' ? 0.75 : 0.5), h, h * (def.kind === 'flood' ? 0.75 : 0.5));
      group.add(cone);
    }
    lamps.push({ def, glow, cone, level: 1, phase: hash(i * 7.7) * 100 });
  });

  // Real lights: a few point lights move to the lamps nearest to the player.
  const pool: THREE.PointLight[] = [];
  for (let i = 0; i < gfx.dynamicLights; i++) {
    const l = new THREE.PointLight(0xffffff, 0, 10, 1.6);
    l.castShadow = false;
    pool.push(l);
    group.add(l);
  }
  const assigned: (Lamp | null)[] = pool.map(() => null);
  let reassignAt = 0;

  // ------------------------------------------------------------ sky, moon, city
  const hemiLevel = cheap ? 2.6 : 2.1;
  const hemi = new THREE.HemisphereLight(0x7f9fdc, 0x3a3f52, hemiLevel);
  group.add(hemi);
  const moon = new THREE.DirectionalLight(0xb4ccff, 2.1);
  moon.position.set(MOON_DIR[0] * 100, MOON_DIR[1] * 100, MOON_DIR[2] * 100);
  moon.target.position.set(0, 0, 0);
  group.add(moon, moon.target);
  if (shadows) {
    moon.castShadow = true;
    const size = gfx.shadows === 'high' ? 2048 : 1024;
    moon.shadow.mapSize.set(size, size);
    const c = moon.shadow.camera;
    c.left = -40;
    c.right = 40;
    c.top = 40;
    c.bottom = -40;
    c.near = 10;
    c.far = 200;
    moon.shadow.bias = -0.0008;
    moon.shadow.normalBias = 0.04;
  }

  // Evening sky: gradient, clouds lit by the city, the moon and the skyline (one picture around the horizon).
  const skyMat = keep(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { flash: { value: 0 }, pano: { value: null }, on: { value: 0 }, time: { value: 0 } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float flash; uniform sampler2D pano; uniform float on; uniform float time; varying vec3 vP; ${SKY_GLSL} // i18n-ignore: shader code
        void main(){ gl_FragColor = vec4(nfSkyColor(normalize(vP), pano, on, time, flash), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    }),
  );
  const sky = new THREE.Mesh(keep(new THREE.SphereGeometry(300, 32, 16)), skyMat);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  group.add(sky);
  loadPicture(PICTURES.panorama, true)
    .then((t) => {
      skyMat.uniforms.pano!.value = t;
      skyMat.uniforms.on!.value = 1;
    })
    .catch(() => undefined);

  let flashLevel = 0;
  const camPos = new THREE.Vector3();

  return {
    group,
    hemi,
    moon,
    update(dt, time, cam) {
      cam.getWorldPosition(camPos);
      bakedFrame(time, camPos);
      // Lamp flicker.
      for (const l of lamps) {
        let level = 1;
        if (l.def.flicker === 1) {
          const t = time * 7 + l.phase;
          level = Math.sin(t) > 0.92 || Math.sin(t * 0.37) > 0.97 ? 0.15 : 0.9 + 0.1 * Math.sin(t * 13);
        } else if (l.def.flicker === 2) {
          level = Math.random() > 0.9 ? 1.3 : Math.random() > 0.6 ? 0.2 : 0.7;
        } else if (l.def.kind === 'fire') level = 0.75 + 0.25 * Math.sin(time * 11 + l.phase) * Math.sin(time * 5.3);
        l.level = level;
        (l.glow.material as THREE.SpriteMaterial).opacity = 0.85 * level;
        if (l.cone) (l.cone.material as THREE.ShaderMaterial).uniforms.power!.value = (0.1 + 0.035 * l.def.intensity) * level * (gfx.effects ? 1 : 0.4);
      }
      // Re-pick the lamps that get a real light (nearest to the camera) twice a second.
      if (time >= reassignAt && pool.length) {
        reassignAt = time + 0.5;
        const sorted = [...lamps].sort((a, b) => (a.def.x - camPos.x) ** 2 + (a.def.z - camPos.z) ** 2 - ((b.def.x - camPos.x) ** 2 + (b.def.z - camPos.z) ** 2));
        pool.forEach((pl, i) => {
          const l = sorted[i] ?? null;
          assigned[i] = l;
          if (!l) {
            pl.intensity = 0;
            return;
          }
          pl.position.set(l.def.x, l.def.y - 0.25, l.def.z);
          pl.color.setHex(l.def.color);
          pl.distance = l.def.range * 1.4;
        });
      }
      pool.forEach((pl, i) => {
        const l = assigned[i];
        if (l) pl.intensity = l.def.intensity * 3.2 * l.level;
      });
      // Shadows follow the player.
      if (shadows) {
        moon.position.set(camPos.x + MOON_DIR[0] * 100, MOON_DIR[1] * 100, camPos.z + MOON_DIR[2] * 100);
        moon.target.position.set(camPos.x, 0, camPos.z);
      }
      flashLevel = Math.max(0, flashLevel - dt * 4);
      hemi.intensity = hemiLevel + flashLevel * 4;
      skyMat.uniforms.flash!.value = flashLevel;
      skyMat.uniforms.time!.value = time % 1000;
      sky.position.set(camPos.x, 0, camPos.z);
    },
    setGlassBroken(id, broken) {
      const m = glassMeshes.get(id);
      if (m) m.visible = !broken;
    },
    resetGlass() {
      for (const m of glassMeshes.values()) m.visible = true;
    },
    flash(strength) {
      flashLevel = Math.max(flashLevel, strength);
    },
    dispose() {
      for (const d of disposables) d.dispose();
      group.clear();
    },
  };
}

/** Roof height per 1 m cell (0 = open sky): the rain does not fall indoors. */
export function roofMap(map: MapDef): { data: Float32Array; w: number; h: number; x0: number; z0: number } {
  const x0 = map.bounds.x0;
  const z0 = map.bounds.z0;
  const w = Math.ceil(map.bounds.x1 - x0);
  const h = Math.ceil(map.bounds.z1 - z0);
  const data = new Float32Array(w * h);
  for (const r of map.covered) {
    // Roof top: the lowest roof slab over the rect (an inner floor such as the catwalk only counts when there is no roof).
    let top = 99;
    const roofed = map.boxes.some((b) => b.tag === 'roof' && b.min[0] < r.x1 && b.max[0] > r.x0 && b.min[2] < r.z1 && b.max[2] > r.z0);
    for (const b of map.boxes)
      if (b.tag === (roofed ? 'roof' : 'floor') && b.min[1] > 2 && b.min[0] < r.x1 && b.max[0] > r.x0 && b.min[2] < r.z1 && b.max[2] > r.z0) top = Math.min(top, b.min[1]);
    if (top === 99) top = 3;
    for (let z = Math.floor(r.z0 - z0); z < Math.ceil(r.z1 - z0); z++)
      for (let x = Math.floor(r.x0 - x0); x < Math.ceil(r.x1 - x0); x++) if (x >= 0 && z >= 0 && x < w && z < h) data[z * w + x] = top;
  }
  // Closed buildings: their whole footprint.
  for (const b of map.boxes) {
    if (b.tag !== 'block') continue;
    for (let z = Math.floor(b.min[2] - z0); z < Math.ceil(b.max[2] - z0); z++)
      for (let x = Math.floor(b.min[0] - x0); x < Math.ceil(b.max[0] - x0); x++) if (x >= 0 && z >= 0 && x < w && z < h) data[z * w + x] = b.max[1];
  }
  return { data, w, h, x0, z0 };
}
