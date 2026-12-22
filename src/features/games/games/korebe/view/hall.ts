import * as THREE from 'three';

import { loadModel, loadPicture } from '../../../kit/stage/assets';
import { spotTexture } from '../../../kit/stage/studio';
import { COLUMNS } from '../engine/hall';

/* eslint-disable @typescript-eslint/no-require-imports */
const MODEL = require('../../../../../../assets/games/korebe/hall.glb') as number;
const PICTURE = require('../../../../../../assets/games/korebe/hall.jpg') as number;
const PARQUET = require('../../../../../../assets/games/textures/parquet.jpg') as number;
const LIGHT = {
  day: { hall: require('../../../../../../assets/games/korebe/light_hall_day.jpg') as number, floor: require('../../../../../../assets/games/korebe/light_floor_day.jpg') as number },
  night: { hall: require('../../../../../../assets/games/korebe/light_hall_night.jpg') as number, floor: require('../../../../../../assets/games/korebe/light_floor_night.jpg') as number },
};
/** The brightest value of the light pictures (`tools/games/korebe/finish.py`). */
const RANGE = 2.6;
/** The floor's stain, also used while the light was baked (`tools/games/korebe/hall.py`). */
const FLOOR_TINT = [0.52, 0.3, 0.17] as const;
/** Lanterns, as in `hall.py`: x, z. */
export const LAMPS: readonly (readonly [number, number])[] = [[-1.75, -1.3], [1.75, -1.3], [-5.1, -1.2], [5.1, -1.2], [0, -3.6]];

export type Hour = keyof typeof LIGHT;
export interface Hall {
  group: THREE.Group;
  /** Light on a person who stands here. */
  lightAt(x: number, z: number, out: THREE.Color): THREE.Color;
  /** `eye` = the camera, `on` = who it looks at: columns and lanterns between the two become glass. */
  update(dt: number, time: number, eye: THREE.Vector3, on: { x: number; z: number }, motion: boolean): void;
  /** Leaves out the mirror in the floor, the beams of light and the dust. */
  lighten(): void;
  dispose(): void;
}

/** The palace hall: one picture, light baked into a second one, no lamp to compute. Only the water, the glow and the dust are alive. */
export async function loadHall(hour: Hour, quality: { reflections: boolean; detail: number }, lantern: string | null = null): Promise<Hall> {
  const [model, picture, parquet, hallLight, floorLight] = await Promise.all([loadModel(MODEL), loadPicture(PICTURE), loadPicture(PARQUET, { repeat: 1 }), loadPicture(LIGHT[hour].hall), loadPicture(LIGHT[hour].floor)]);
  for (const t of [hallLight, floorLight]) { t.channel = 1; t.anisotropy = 1; }
  const night = hour === 'night';
  const group = new THREE.Group();
  const strength = RANGE * Math.PI * (night ? 1.25 : 1.05);
  const baked = () => new THREE.MeshBasicMaterial({ map: picture, lightMap: hallLight, lightMapIntensity: strength });
  const wall = baked();
  // Windows shine by themselves: warm in the afternoon, deep blue at night.
  const pane = new THREE.MeshBasicMaterial({ map: picture, color: night ? new THREE.Color(0.2, 0.34, 0.85) : new THREE.Color(1.75, 1.6, 1.32) });
  const floor = new THREE.MeshBasicMaterial({ map: parquet, lightMap: floorLight, lightMapIntensity: strength, color: new THREE.Color(...FLOOR_TINT) });
  const water = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, low: { value: new THREE.Color(night ? '#0B2A3C' : '#157A80') }, high: { value: new THREE.Color(night ? '#E8A55A' : '#D9FFF6') } },
    vertexShader: 'varying vec2 p; void main() { p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float t; uniform vec3 low; uniform vec3 high; varying vec2 p;
      void main() {
        float d = length(p);
        float rings = sin(d * 26.0 - t * 6.0) * exp(-abs(d - 0.45) * 3.0);
        vec2 q = p * 6.0; float web = 0.0;
        for (int i = 0; i < 3; i++) { q += vec2(sin(q.y * 1.3 + t * 0.9), cos(q.x * 1.2 - t * 0.7)); web += abs(sin(q.x + q.y)); }
        float glint = pow(1.0 - web / 3.0, 3.0) * 1.6 + max(0.0, rings) * 0.35;
        gl_FragColor = vec4(mix(low, high, clamp(glint, 0.0, 0.85)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const columns: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; x: number; z: number; a: number }[] = [];
  const lampMat = baked();
  const parts: THREE.Mesh[] = [];
  model.traverse((o) => { if ((o as THREE.Mesh).isMesh) parts.push(o as THREE.Mesh); });
  for (const m of parts) {
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    const c = /^column(\d)/.exec(m.name);
    if (c) { const at = COLUMNS[Number(c[1])]!; const mat = baked(); mat.transparent = true; m.material = mat; columns.push({ mesh: m, mat, x: at.x, z: at.z, a: 1 }); }
    else m.material = m.name.startsWith('pane') ? pane : m.name.startsWith('floor') ? floor : m.name.startsWith('water') ? water : m.name.startsWith('lamps') ? lampMat : wall;
  }
  group.add(model);

  // A polished floor: the hall once more, upside down, seen faintly through the wood.
  const mirror = new THREE.Group();
  if (quality.reflections) {
    mirror.scale.y = -1;
    for (const m of parts) if (/^(hall|pane|fountain|column|lamps)/.test(m.name)) { const twin = new THREE.Mesh(m.geometry, m.name.startsWith('pane') ? pane : wall); twin.renderOrder = -2; mirror.add(twin); }
    group.add(mirror);
    floor.transparent = true;
    floor.opacity = night ? 0.8 : 0.86;
    const f = parts.find((m) => m.name.startsWith('floor'));
    if (f) f.renderOrder = -1;
  }

  const spot = spotTexture(64, 2);
  const glowMat = new THREE.MeshBasicMaterial({ map: spot, color: new THREE.Color(lantern ?? (night ? '#FF9A3C' : '#FFC98A')).multiplyScalar(night ? 0.85 : lantern ? 0.6 : 0.3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const glows = LAMPS.map(([x, z]) => { const g = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), glowMat); g.position.set(x, 3.0, z + 0.16); group.add(g); return g; });

  // Sun through the windows: slanted, soft sheets of light, and dust that floats in them.
  const beams: THREE.Mesh[] = [];
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { tone: { value: new THREE.Color(night ? '#2B4A9A' : '#FFD08A').multiplyScalar(night ? 0.1 : 0.17) } },
    vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 tone; varying vec2 u; void main() { float a = smoothstep(0.0, 0.35, u.x) * smoothstep(1.0, 0.65, u.x) * smoothstep(0.0, 0.55, u.y); gl_FragColor = vec4(tone * a, 1.0); }',
  });
  if (quality.detail >= 1) for (const [x, w] of [[-4.15, 1.2], [0, 1.4], [4.15, 1.2]] as const) for (const k of [-0.25, 0.25]) {
    // from the window (y 3.2 .. 1.6 at the wall) down to the floor, drifting to the right as the sun does
    const g = new THREE.BufferGeometry();
    const [a, b] = [x - w / 2 + k, x + w / 2 + k];
    g.setAttribute('position', new THREE.Float32BufferAttribute([a + 1.75, 0.02, -1.0, b + 1.75, 0.02, -1.0, b, 2.9, -4.85, a, 2.9, -4.85], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const m = new THREE.Mesh(g, beamMat);
    m.renderOrder = 3;
    group.add(m);
    beams.push(m);
  }
  const MOTES = quality.detail >= 1 ? 46 : 0;
  let motes = MOTES;
  const DROPS = quality.detail >= 1 ? 40 : 20;
  const small = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: spot, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), MOTES + DROPS);
  small.frustumCulled = false;
  small.renderOrder = 4;
  group.add(small);
  const c = new THREE.Color();
  for (let i = 0; i < MOTES + DROPS; i += 1) small.setColorAt(i, i < MOTES ? c.set(night ? '#FFB45A' : '#FFE2AE').multiplyScalar(0.5) : c.set(night ? '#FFC98A' : '#E6FFFB').multiplyScalar(0.55));
  const r = (i: number, k: number) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
  const o = new THREE.Object3D();

  return {
    group,
    lightAt(x, z, out) {
      if (night) {
        out.setRGB(0.5, 0.47, 0.62);
        for (const [lx, lz] of LAMPS) { const k = 1.35 / (1 + ((x - lx) ** 2 + (z - lz) ** 2) * 0.32); out.r += k; out.g += k * 0.66; out.b += k * 0.32; }
        const k = 0.75 * Math.max(0, 1 - Math.abs(z - 4.5) / 4.5);
        out.r += k; out.g += k * 0.68; out.b += k * 0.4;
        return out;
      }
      // brighter where the sun lies on the floor behind the fountain and by the left windows
      const sun = Math.exp(-((z + 2.2) ** 2) / 3) * 0.35 + Math.exp(-((x + 4.4) ** 2) / 3) * 0.3;
      return out.setRGB(1.12 + sun, 1.08 + sun * 0.86, 1.02 + sun * 0.6);
    },
    update(dt, time, eye, on, motion) {
      water.uniforms.t!.value = motion ? time : 0;
      const [dx, dz] = [on.x - eye.x, on.z - eye.z];
      const len = Math.max(1e-3, dx * dx + dz * dz);
      for (const k of columns) {
        const t = ((k.x - eye.x) * dx + (k.z - eye.z) * dz) / len;
        const off = Math.hypot(k.x - eye.x - dx * t, k.z - eye.z - dz * t);
        // a capital right in front of the lens hides half of the hall, wherever the player stands
        const close = Math.hypot(k.x - eye.x, k.z - eye.z) < 4.4 && k.z > on.z - 0.4;
        const want = close ? 0.1 : t > 0.25 && t < 0.985 && off < 0.95 ? 0.16 : 1;
        k.a += (want - k.a) * Math.min(1, dt * 7);
        const clear = k.a < 0.985;
        // always drawn as glass: turning `transparent` on and off would compile a new shader in the middle of the game
        k.mat.depthWrite = !clear;
        k.mat.opacity = clear ? k.a : 1;
      }
      const flicker = motion ? 1 + Math.sin(time * 9) * 0.03 + Math.sin(time * 23) * 0.02 : 1;
      for (const g of glows) { g.lookAt(eye); g.scale.setScalar(flicker); }
      for (let i = 0; i < motes; i += 1) {
        const t = motion ? time : 0;
        o.position.set(-6 + r(i, 1) * 12 + Math.sin(t * 0.2 + i) * 0.4, 0.3 + ((r(i, 2) * 2.8 + t * 0.03 * (0.5 + r(i, 3))) % 2.8), -4.4 + r(i, 4) * 6 + Math.cos(t * 0.17 + i * 2) * 0.4);
        o.lookAt(eye); o.scale.setScalar(0.022 + r(i, 5) * 0.03); o.updateMatrix(); small.setMatrixAt(i, o.matrix);
      }
      for (let i = 0; i < DROPS; i += 1) {
        // eight thin jets fall from the upper bowl into the basin
        const a = ((i % 8) / 8) * Math.PI * 2 + 0.2;
        const p = ((motion ? time * 1.5 : 0) + Math.floor(i / 8) / Math.ceil(DROPS / 8) + (i % 8) * 0.07) % 1;
        const d = 0.45 + p * 0.22;
        o.position.set(Math.cos(a) * d, 1.05 + p * 0.12 - p * p * 0.76, Math.sin(a) * d);
        o.lookAt(eye); o.scale.set(0.045, 0.045 + p * 0.09, 1); o.updateMatrix(); small.setMatrixAt(motes + i, o.matrix);
      }
      small.instanceMatrix.needsUpdate = true;
    },
    lighten() { mirror.visible = false; for (const b of beams) b.visible = false; motes = 0; small.count = DROPS; floor.opacity = 1; },
    dispose() { for (const t of [picture, parquet, hallLight, floorLight, spot]) t.dispose(); },
  };
}
