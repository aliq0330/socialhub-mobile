import * as THREE from 'three';

import { putColor, putMatrix } from '../../../kit/stage/instances';
import type { World } from '../engine/world';

import type { Sight } from './sight';

/** What only some places have, and what the crew and the store add: footprints, flooded crossings, locked shafts, the hologram over the table. */
const NONE = new THREE.Matrix4().makeScale(0, 0, 0);

const SEEN = /* i18n-ignore: shader code */ `
  uniform sampler2D sight; uniform vec3 frame; uniform float all;
  float seen(vec3 w) { vec2 q = (w.xz - frame.xy) * frame.z; vec2 e = step(abs(q), vec2(0.49)); return max(all, texture2D(sight, q + 0.5).r * e.x * e.y); }`;

/** Pairs of soles in the snow; they fade as the snow falls. */
export function createPrints() {
  const MOST = 90;
  const c = picture(64, (x, y) => { const one = (cx: number, cy: number) => Math.hypot((x - cx) / 0.13, (y - cy) / 0.24); const d = Math.min(one(0.3, 0.64), one(0.7, 0.36), one(0.3, 0.36 + 0.02) * 1.35, one(0.7, 0.1) * 1.35); return Math.max(0, Math.min(1, (1.05 - d) * 4)); });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.5, 0.62).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#FFFFFF', alphaMap: c, transparent: true, opacity: 0.62, depthWrite: false }), MOST);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  const o = new THREE.Object3D();
  const tone = new THREE.Color();
  let last = -1;
  return {
    mesh,
    update(list: readonly (readonly [number, number, number, number])[], k: number) {
      if (k === last) return;
      last = k;
      for (let i = 0; i < MOST; i += 1) {
        const p = list[list.length - 1 - i];
        if (!p) { putMatrix(mesh, i, NONE); continue; }
        o.position.set(p[0], 0.022, p[1]); o.rotation.set(0, p[2], 0); o.scale.setScalar(1); o.updateMatrix(); putMatrix(mesh, i, o.matrix);
        // old prints take the colour of the snow again
        const old = Math.min(1, Math.max(0, (k - p[3]) / 900));
        putColor(mesh, i, tone.setRGB(0.13 + old * 0.34, 0.22 + old * 0.36, 0.4 + old * 0.36));
      }
    },
  };
}
/** A small grey picture made by a rule of x and y (0..1). */
function picture(n: number, f: (x: number, y: number) => number): THREE.DataTexture {
  const d = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) { const v = Math.round(f((i + 0.5) / n, (j + 0.5) / n) * 255); d.set([v, v, v, 255], (j * n + i) * 4); }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Water in a crossing of the submarine: first a red blink on the floor, then it rises, later it sinks away. */
export function createFloods(w: World) {
  const group = new THREE.Group();
  const shared = { sight: { value: null as THREE.Texture | null }, frame: { value: new THREE.Vector3() }, all: { value: 0.25 }, time: { value: 0 } };
  const water = new THREE.ShaderMaterial({
    uniforms: { ...shared }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 w; uniform float time; void main() { vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; p.y += sin(p.x * 3.1 + time * 2.6) * 0.02 + sin(p.z * 2.3 - time * 2.1) * 0.025; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* i18n-ignore: shader code */ `varying vec3 w; uniform float time; ${SEEN}
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() { vec2 q = w.xz * 2.4; float a = n(q + vec2(time * 0.7, time * 0.4)); float b = n(q * 1.7 - vec2(time * 0.5, time * 0.8)); float line = smoothstep(0.1, 0.0, abs(a - b)); float foam = smoothstep(0.62, 0.9, n(q * 3.0 + time)) * 0.35;
        vec3 c = mix(vec3(0.02, 0.22, 0.34), vec3(0.06, 0.48, 0.6), a) + vec3(0.5, 0.9, 1.0) * (line * 0.5 + foam); gl_FragColor = vec4(c * mix(0.25, 1.0, seen(w)), 0.8);
        #include <colorspace_fragment>
      }`,
  });
  const red = () => new THREE.MeshBasicMaterial({ color: '#FF3A2A', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const list = (w.floods ?? []).map((f) => {
    const [x, z] = [(f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2];
    const m = new THREE.Mesh(new THREE.PlaneGeometry(f.x1 - f.x0 - 0.2, f.z1 - f.z0 - 0.1, 6, 14).rotateX(-Math.PI / 2), water);
    m.position.set(x, 0, z); m.visible = false; m.renderOrder = 3;
    const r = new THREE.Mesh(new THREE.PlaneGeometry(f.x1 - f.x0 - 0.3, f.z1 - f.z0 - 0.3).rotateX(-Math.PI / 2), red());
    r.position.set(x, 0.03, z); r.visible = false; r.renderOrder = 2;
    group.add(m, r);
    return { m, r, up: 0 };
  });
  return {
    group,
    update(dt: number, time: number, flood: number, wet: number, sight: Sight) {
      shared.time.value = time; shared.sight.value = sight.texture; shared.frame.value.copy(sight.frame);
      list.forEach((f, i) => {
        const mine = flood === i + 1;
        f.up += ((mine && wet ? 1 : 0) - f.up) * Math.min(1, dt * 1.6);
        f.m.visible = f.up > 0.02;
        f.m.position.y = 0.02 + f.up * 0.5;
        f.r.visible = mine && !wet;
        if (f.r.visible) f.r.material.opacity = 0.16 + 0.16 * Math.sin(time * 7);
      });
    },
  };
}

/** Two bars across every shaft the mechanic has locked. */
export function createSeals(vents: World['vents']) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.08, 0.05, 0.13), new THREE.MeshStandardMaterial({ color: '#FFC23A', roughness: 0.45, metalness: 0.35 }), vents.length * 2);
  mesh.frustumCulled = false;
  const o = new THREE.Object3D();
  let last = -1;
  const update = (bits: number) => {
    if (bits === last) return;
    last = bits;
    vents.forEach((v, i) => { for (const s of [0, 1]) { if (!(bits & (1 << i))) { putMatrix(mesh, i * 2 + s, NONE); continue; } o.position.set(v.x, 0.08 + s * 0.03, v.z); o.rotation.set(0, Math.PI / 4 + s * (Math.PI / 2), 0); o.updateMatrix(); putMatrix(mesh, i * 2 + s, o.matrix); } });
  };
  update(0);
  return { mesh, update };
}

/** The hologram that turns over the meeting table. */
export function createTableHolo(look: { kind: number; tones: readonly [string, string] }, at: { x: number; z: number }) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, power: { value: 1 }, kind: { value: look.kind }, a: { value: new THREE.Color(look.tones[0]) }, b: { value: new THREE.Color(look.tones[1]) }, sight: { value: null as THREE.Texture | null }, frame: { value: new THREE.Vector3() }, all: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 p; varying vec3 w; void main() { p = uv * 2.0 - 1.0; vec4 q = modelMatrix * vec4(position, 1.0); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }',
    fragmentShader: /* i18n-ignore: shader code */ `varying vec2 p; varying vec3 w; uniform float time; uniform float power; uniform float kind; uniform vec3 a; uniform vec3 b; ${SEEN}
      float band(float d, float w2) { return smoothstep(w2, 0.0, abs(d)); }
      void main() {
        float r = length(p); float t = atan(p.y, p.x); float k = 0.0; float m = 0.0;
        if (kind > 3.5) { float s = 0.5 + 0.5 * cos(t * 12.0 + time * 0.6); k = smoothstep(0.34, 0.3, r) + smoothstep(0.02, 0.1, s * 0.5 - (r - 0.42) * 0.9) * step(0.4, r) * step(r, 0.95); m = r; }
        else if (kind > 2.5) { float arm = 0.5 + 0.5 * cos(t * 2.0 + r * 9.0 - time * 1.2); k = pow(arm, 3.0) * smoothstep(1.0, 0.25, r) + smoothstep(0.26, 0.0, r) * 1.3; m = r * 1.1; }
        else if (kind > 1.5) { float l = 0.52 + 0.4 * abs(cos(t * 3.0 + time * 0.35)); k = band(r - l, 0.05) + smoothstep(l, 0.0, r) * 0.35 + smoothstep(0.17, 0.14, r); m = r; }
        else if (kind > 0.5) { float turn = mod(t - time * 1.5, 6.2832) / 6.2832; k = (band(r - 0.32, 0.018) + band(r - 0.62, 0.018) + band(r - 0.94, 0.03)) * 0.8 + pow(turn, 5.0) * step(r, 0.94) * 0.85; m = turn; }
        else { k = band(r - 0.94, 0.025) * 0.55 + band(r - 0.8, 0.02) * step(0.5, fract(t * 1.9 + time * 0.2)) * 0.5; }
        k *= step(r, 1.0) * (0.86 + 0.14 * sin(p.y * 60.0 + time * 4.0));
        gl_FragColor = vec4(mix(a, b, clamp(m, 0.0, 1.0)) * k * power * mix(0.2, 1.0, seen(w)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1).rotateX(-Math.PI / 2), mat);
  mesh.position.set(at.x, 1.06, at.z);
  mesh.renderOrder = 5;
  return { mesh, update(time: number, power: number, sight: Sight, all: number) { const u = mat.uniforms; u.time!.value = time; u.power!.value = power; u.sight!.value = sight.texture; (u.frame!.value as THREE.Vector3).copy(sight.frame); u.all!.value = all; mesh.position.y = 1.06 + Math.sin(time * 1.3) * 0.02; } };
}
