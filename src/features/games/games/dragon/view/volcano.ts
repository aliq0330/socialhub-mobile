import * as THREE from 'three';

import { loadModel, loadPicture, packed } from '../../../kit/stage/assets';
import { large } from '../../../kit/stage/halve';
import { NEST, nestEdge } from '../engine/course';
import type { Lava } from '../skins';

/* eslint-disable @typescript-eslint/no-require-imports */
const NEAR = packed('dragon', 'near.glb');
const FAR = packed('dragon', 'far.glb');
const NEAR_PICTURE = packed('dragon', 'near.jpg');
const FAR_PICTURE = packed('dragon', 'far.jpg');
const HEAT = packed('dragon', 'heat.jpg');
/** The brightest light the pictures hold (`tools/games/dragon/volcano.py`). */
const RANGE = 1.6;
export const LAKE = -13;
/** The crater was lit with its lake at -7: everything below `KNEE` is drawn longer, down to where the lake lies now. */
const [BAKED, KNEE] = [-7, -1.6];
const DEEPER = (LAKE - KNEE) / (BAKED - KNEE);
/** Where lava runs down the wall: angle round the crater and half its width (the same numbers as in `volcano.py`). */
const FALLS = [[-0.62, 1.7], [0.5, 1.9], [2.45, 2.0], [3.75, 1.7]] as const;
const RUN = [[8.0, 14.1], [4.6, 13.5], [3.5, 12.9], [3.1, 11.0], [2.9, 7.0], [2.8, 2.0], [2.7, -3.0], [2.6, -7.5], [2.5, LAKE + 0.05]] as const;

export interface Volcano {
  group: THREE.Group;
  /** The picture of crust, clouds and cracks: also for glass and fire. */
  heat: THREE.Texture;
  /** `flash` 0..1: fire lights the crater. */
  update(time: number, flash: number): void;
  dispose(): void;
}

const VERTEX = /* i18n-ignore: shader code */ 'varying vec2 u; varying float far; void main() { u = uv; vec4 p = viewMatrix * modelMatrix * vec4(position, 1.0); far = -p.z; gl_Position = projectionMatrix * p; }';
const OUT = /* i18n-ignore: shader code */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

const STONE = /* i18n-ignore: shader code */ `varying vec2 u; varying float far; void main() { u = uv; vec4 w = modelMatrix * vec4(position, 1.0); if (w.y < ${KNEE.toFixed(1)}) w.y = ${KNEE.toFixed(1)} + (w.y - ${KNEE.toFixed(1)}) * ${DEEPER.toFixed(4)}; vec4 p = viewMatrix * w; far = -p.z; gl_Position = projectionMatrix * p; }`;

/** The crater: everything that stands was lit in Blender and is drawn with one look into a picture; only lava, haze and flashes live. */
export async function loadVolcano(rows: number, style: Lava, quality: { detail: number }): Promise<Volcano> {
  const [near, far, nearPicture, farPicture, heat] = await Promise.all([loadModel(NEAR), loadModel(FAR), loadPicture(NEAR_PICTURE), loadPicture(FAR_PICTURE), loadPicture(HEAT, { color: false, repeat: 1 })]);
  large(farPicture);
  const group = new THREE.Group();
  const shared = {
    time: { value: 0 }, flash: { value: 0 }, heat: { value: heat }, crust: { value: new THREE.Color(style.crust) }, glow: { value: new THREE.Color(style.glow) }, core: { value: new THREE.Color(style.core) }, air: { value: new THREE.Color(style.air) },
  };
  // other lava than the red one: what it lights turns towards its colour
  const tint = new THREE.Color(style.glow).lerp(new THREE.Color('#F0420A'), 0.0);
  const strange = style.glow === '#F0420A' ? 0 : 1; // i18n-ignore: a colour
  const stone = (map: THREE.Texture, shade: THREE.Color) => new THREE.ShaderMaterial({
    uniforms: { ...shared, map: { value: map }, shade: { value: shade }, tint: { value: tint }, strange: { value: strange } }, vertexShader: STONE,
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform sampler2D map; uniform vec3 shade; uniform float flash; uniform vec3 air; uniform vec3 tint; uniform float strange; varying vec2 u; varying float far;
      void main() {
        vec3 c = texture2D(map, u).rgb * ${RANGE.toFixed(1)};
        // the warm part of the baked light is the lava's: it takes the colour of the lava
        float warm = max(0.0, c.r - max(c.g, c.b) * 1.12) * strange;
        c = c - vec3(warm, 0.0, 0.0) + tint * warm * 1.5;
        c *= shade * (1.0 + flash * vec3(1.1, 0.55, 0.3));
        c = mix(c, air * 0.55, smoothstep(16.0, 74.0, far) * 0.62);
        gl_FragColor = vec4(c, 1.0); ${OUT}
      }`,
  });
  // the crater stands back behind what is played on
  const [nearMat, farMat] = [stone(nearPicture, new THREE.Color(1, 1, 1)), stone(farPicture, new THREE.Color(0.8, 0.7, 0.84))];
  for (const [model, mat] of [[near, nearMat], [far, farMat]] as const) {
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.material = mat;
      // the nest is a mesh of its own: a longer bridge moves it away
      if (m.name === 'nest') m.position.z += nestEdge(rows);
    });
    group.add(model);
  }

  /* ------------------------------------------------ the lake: dark crust that drifts, light in its cracks, brighter below the bridge */
  const lava = new THREE.ShaderMaterial({
    uniforms: shared,
    vertexShader: /* i18n-ignore: shader code */ 'varying vec2 w; varying float far; void main() { vec4 q = modelMatrix * vec4(position, 1.0); w = q.xz; vec4 p = viewMatrix * q; far = -p.z; gl_Position = projectionMatrix * p; }',
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform sampler2D heat; uniform float time; uniform float flash; uniform vec3 crust; uniform vec3 glow; uniform vec3 core; uniform vec3 air; varying vec2 w; varying float far;
      void main() {
        vec2 q = w * 0.052 + vec2(0.0, time * 0.007);
        float cloud = texture2D(heat, w * 0.021 - vec2(time * 0.006, 0.0)).g;
        vec4 a = texture2D(heat, q + (cloud - 0.5) * 0.12);
        float open = 1.0 - smoothstep(0.04, 0.62 - cloud * 0.36, a.r);
        float beat = 0.82 + 0.18 * sin(time * 0.9 + cloud * 14.0);
        vec3 c = crust * (0.35 + a.r * 0.9) + glow * (0.10 + pow(cloud, 2.0) * 0.6) * beat;
        c = mix(c, glow * 1.25, smoothstep(0.05, 0.75, open) * beat);
        c = mix(c, core * 1.7, smoothstep(0.62, 1.0, open) * beat);
        c *= 1.0 + flash * 0.4;
        c = mix(c, glow * 0.42 + air * 0.3, smoothstep(14.0, 62.0, far) * 0.6);
        gl_FragColor = vec4(c, 1.0); ${OUT}
      }`,
  });
  const lake = new THREE.Mesh(new THREE.PlaneGeometry(68, 98).rotateX(-Math.PI / 2), lava);
  lake.position.set(0, LAKE, -23);
  group.add(lake);

  /* ------------------------------------------------ falls of lava, one mesh */
  const [px, uv, ix] = [[] as number[], [] as number[], [] as number[]];
  for (const [a, w] of FALLS) {
    const [sx, sz] = [Math.cos(a) * 21, Math.sin(a) * 41];
    const l = Math.hypot(sx, sz);
    const base = px.length / 3;
    let down = 0;
    RUN.forEach(([d, y], i) => {
      if (i > 0) down += Math.hypot(RUN[i - 1]![0] - d, RUN[i - 1]![1] - y);
      for (let k = 0; k < 5; k += 1) {
        const e = (k / 4 - 0.5) * 2;
        const bulge = (1 - e * e) * 0.45;
        px.push(Math.sin(a) * (21 + d - bulge) + (sx / l) * e * w, y, -22 - Math.cos(a) * (41 + d - bulge) + (sz / l) * e * w);
        uv.push(e, down);
      }
      if (i > 0) for (let k = 0; k < 4; k += 1) { const [p, q] = [base + (i - 1) * 5 + k, base + i * 5 + k]; ix.push(p, p + 1, q, q, p + 1, q + 1); }
    });
  }
  const run = new THREE.BufferGeometry();
  run.setAttribute('position', new THREE.Float32BufferAttribute(px, 3));
  run.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  run.setIndex(ix);
  const falls = new THREE.Mesh(run, new THREE.ShaderMaterial({
    uniforms: shared, side: THREE.DoubleSide, vertexShader: VERTEX,
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform sampler2D heat; uniform float time; uniform vec3 crust; uniform vec3 glow; uniform vec3 core; uniform vec3 air; varying vec2 u; varying float far;
      void main() {
        float a = texture2D(heat, vec2(u.x * 0.32, u.y * 0.035 - time * 0.11)).r; float b = texture2D(heat, vec2(u.x * 0.5 + 0.3, u.y * 0.05 - time * 0.19)).g;
        float mid = 1.0 - pow(abs(u.x), 3.0);
        vec3 c = mix(glow * 0.75, core * 1.8, smoothstep(0.25, 1.1, (1.0 - a) * 0.6 + b * 0.75) * mid);
        c = mix(crust * 1.2, c, smoothstep(0.02, 0.34, mid));
        gl_FragColor = vec4(mix(c, glow * 0.5, smoothstep(20.0, 80.0, far) * 0.35), 1.0); ${OUT}
      }`,
  }));
  group.add(falls);

  /* ------------------------------------------------ the mouth of the crater: evening sky behind smoke that takes the lava's light */
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(96, 130).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: shared, vertexShader: VERTEX, depthWrite: false,
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform sampler2D heat; uniform float time; uniform float flash; uniform vec3 glow; uniform vec3 air; varying vec2 u; varying float far;
      void main() {
        vec2 p = u - 0.5; float d = length(p) * 2.0;
        float a = texture2D(heat, u * 1.6 + vec2(time * 0.004, time * 0.006)).g; float b = texture2D(heat, u * 3.4 - vec2(time * 0.007, 0.0)).g;
        float smoke = smoothstep(0.32, 0.85, a * 0.65 + b * 0.4 + d * 0.28);
        vec3 c = mix(vec3(0.075, 0.085, 0.24), vec3(0.30, 0.10, 0.16), d);
        c = mix(c, air * 0.8 + glow * 0.16 * (0.5 + b + flash), smoke);
        gl_FragColor = vec4(c, 1.0); ${OUT}
      }`,
  }));
  sky.position.set(0, 34, -22);
  group.add(sky);

  /* ------------------------------------------------ embers that rise from the lake: moved by the graphics chip alone */
  const MANY = quality.detail < 1 ? 70 : 170;
  const at = new Float32Array(MANY * 3);
  const seed = new Float32Array(MANY);
  for (let i = 0; i < MANY; i += 1) { at[i * 3] = (Math.random() - 0.5) * 30; at[i * 3 + 1] = Math.random() * 26; at[i * 3 + 2] = 10 - Math.random() * 62; seed[i] = Math.random(); }
  const dots = new THREE.BufferGeometry();
  dots.setAttribute('position', new THREE.BufferAttribute(at, 3));
  dots.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const embers = new THREE.Points(dots, new THREE.ShaderMaterial({
    uniforms: { ...shared, tall: { value: 900 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* i18n-ignore: shader code */ `
      attribute float seed; uniform float time; uniform float tall; varying float k;
      void main() {
        float y = mod(position.y + time * (0.7 + seed * 1.3), 26.0);
        vec3 p = vec3(position.x + sin(time * (0.5 + seed) + seed * 40.0) * 0.9, ${LAKE.toFixed(1)} + y, position.z + cos(time * 0.4 + seed * 20.0) * 0.6);
        k = smoothstep(0.0, 1.5, y) * smoothstep(26.0, 11.0, y) * (0.55 + 0.45 * sin(time * (5.0 + seed * 9.0) + seed * 60.0));
        vec4 q = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * q; gl_PointSize = clamp((0.045 + seed * 0.05) * tall / -q.z, 1.5, 13.0);
      }`,
    fragmentShader: /* i18n-ignore: shader code */ 'uniform vec3 glow; uniform vec3 core; varying float k; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = max(0.0, 1.0 - d); gl_FragColor = vec4(mix(glow, core, a) * a * k * 1.3, 1.0); }',
  }));
  embers.renderOrder = 6;
  group.add(embers);
  embers.onBeforeRender = (r) => { (embers.material.uniforms.tall as { value: number }).value = r.getContext().drawingBufferHeight; };

  group.traverse((o) => { if (o === group) return; o.updateMatrix(); o.matrixAutoUpdate = false; (o as THREE.Mesh).frustumCulled = o.name === 'nest' || o.name.startsWith('head') || o.name === 'start'; });
  return { group, heat, update(time, flash) { shared.time.value = time; shared.flash.value = flash; }, dispose() { /* the scene's own clean-up frees it all */ } };
}
/** The egg's middle on the ground. */
export const eggAt = (rows: number): number => nestEdge(rows) - NEST.eggZ;
