import * as THREE from 'three';

import { nestEdge, rowZ } from '../engine/course';
import type { View } from '../engine/sim';
import { GLASSES, KRAKENS, pick } from '../skins';

import { OUT, bakedMaterial, createMotes, loadPart, rest } from './bake';
import { createKraken, SEA } from './octopus';
import type { Place, PlaceStyle } from './place';
import { createTiles, rowPlace } from './tiles';
import { wayOf } from './way';

const LOW = -4;
/** Kraken Koyu: a night cove under the moon; the boat, the ribs of a broken ship and its stern with the chest were lit in Blender, water and sky live. */
export async function buildCove(rows: number, style: PlaceStyle, heat: THREE.Texture, quality: { detail: number }): Promise<Place> {
  const few = quality.detail < 1;
  const [near, far, guard] = await Promise.all([loadPart('dragonkraken', 'near', few), loadPart('dragonkraken', 'far', few), loadPart('dragonkraken', 'guard')]);
  const group = new THREE.Group();
  const way = wayOf('kraken', rows);
  const time = { value: 0 };
  const air = new THREE.Color('#16283E');
  const flash = { value: new THREE.Color(0, 0, 0) };
  const edge = nestEdge(rows);
  const stone = bakedMaterial(near.picture, { color: air, from: 24, to: 90, most: 0.35 }, flash, 1.55);
  const start = new THREE.Mesh(near.shape('start'), stone);
  const ship = new THREE.Mesh(near.shape('nest'), stone);
  ship.position.z = edge;
  const ribs = new THREE.InstancedMesh(near.shape('rib'), bakedMaterial(near.picture, { color: air, from: 20, to: 80, most: 0.5 }, flash, 1.35, { instanced: true }), rows + 1);
  const o = new THREE.Object3D();
  for (let r = 0; r <= rows; r += 1) { rowPlace(way, 0, 0, r - 0.5, o.position); o.scale.x = r % 2 ? -1 : 1; o.scale.y = 1 + ((r * 0.37) % 0.16); o.updateMatrix(); ribs.setMatrixAt(r, o.matrix); }
  // mirrored every second time: both sides are drawn
  (ribs.material as THREE.ShaderMaterial).side = THREE.DoubleSide;
  ribs.frustumCulled = false;
  const cove = new THREE.Mesh(far.shape('cove'), bakedMaterial(far.picture, { color: air, from: 2, to: 95, most: 0.72 }, flash, 1.9));
  group.add(start, ship, ribs, cove);

  /* ------------------------------------------------ the sky: moon, stars, clouds that drift */
  const MOON = new THREE.Vector3(-0.16, 0.30, -1).normalize();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(110, 24, 14), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { time, heat: { value: heat }, moon: { value: MOON } },
    vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform float time; uniform sampler2D heat; uniform vec3 moon; varying vec3 d;
      void main() {
        vec3 v = normalize(d); float up = max(0.0, v.y); float k = dot(v, moon); vec2 q = v.xz / (0.22 + up);
        vec3 c = mix(vec3(0.085, 0.16, 0.24), vec3(0.012, 0.022, 0.065), smoothstep(0.0, 0.65, up));
        float star = texture2D(heat, q * 1.9).b; c += vec3(0.8, 0.9, 1.0) * smoothstep(0.985, 1.0, star) * smoothstep(0.15, 0.5, up) * 0.5;
        float disc = smoothstep(0.99800, 0.99835, k); float mare = texture2D(heat, v.xy * 5.0 + 0.3).g; c = mix(c, vec3(1.25, 1.22, 1.05) * (0.72 + 0.4 * mare), disc);
        c += vec3(0.30, 0.42, 0.55) * (pow(max(0.0, k), 90.0) * 0.9 + pow(max(0.0, k), 10.0) * 0.28);
        float cloud = smoothstep(0.42, 0.86, texture2D(heat, q * 0.10 + vec2(time * 0.0016, 0.0)).g * 0.7 + texture2D(heat, q * 0.27 - vec2(time * 0.0022, 0.1)).g * 0.42);
        c = mix(c, vec3(0.035, 0.06, 0.105) + vec3(0.40, 0.50, 0.60) * pow(max(0.0, k), 14.0), cloud * 0.82 * smoothstep(0.0, 0.16, up + 0.05));
        gl_FragColor = vec4(c, 1.0); ${OUT}
      }`,
  }));
  sky.position.set(0, -2, -20); sky.renderOrder = -2;
  group.add(sky);

  /* ------------------------------------------------ the sea: two nets of waves over one another, the road of the moon, the glow of the lanterns */
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(170, 170, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { time, heat: { value: heat }, moon: { value: MOON }, air: { value: air }, edge: { value: edge }, rage: flash },
    vertexShader: 'varying vec3 w; void main() { vec4 q = modelMatrix * vec4(position, 1.0); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }',
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform float time; uniform sampler2D heat; uniform vec3 moon; uniform vec3 air; uniform float edge; uniform vec3 rage; varying vec3 w;
      void main() {
        vec3 e = cameraPosition - w; float far = length(e); e /= far;
        vec4 a = texture2D(heat, w.xz * 0.055 + vec2(time * 0.011, time * 0.017)); vec4 b = texture2D(heat, w.zx * 0.091 + vec2(-time * 0.019, time * 0.008));
        vec2 slope = (a.rg - 0.5) + (b.gr - 0.5); float calm = 1.0 / (1.0 + far * 0.02); vec3 n = normalize(vec3(slope.x * 0.62 * calm, 1.0, slope.y * 0.62 * calm));
        float fres = 0.04 + 0.96 * pow(1.0 - max(0.0, dot(e, n)), 4.0);
        vec3 c = mix(vec3(0.004, 0.030, 0.045), vec3(0.010, 0.105, 0.125), smoothstep(0.2, 0.9, a.g * b.g * 2.2));
        c = mix(c, vec3(0.10, 0.17, 0.25), fres * 0.8);
        vec3 r = reflect(-e, n); c += vec3(0.95, 1.0, 1.0) * (pow(max(0.0, dot(r, moon)), 130.0) * 1.9 + pow(max(0.0, dot(r, moon)), 16.0) * 0.16);
        // the lanterns of the boat and of the wreck lie on the water
        float boat = exp(-length(vec2((abs(w.x) - 3.8) * 0.55, w.z - 0.4)) * 0.42); float wreck = exp(-length(vec2((abs(w.x) - 3.6) * 0.5, w.z - edge + 6.0)) * 0.30);
        c += vec3(1.0, 0.48, 0.14) * (boat + wreck) * (0.10 + 1.2 * pow(max(0.0, a.g * 1.5 - b.r * 0.6), 3.0));
        // foam where the nets meet, and round the ribs
        float foam = smoothstep(0.80, 0.98, a.b * 0.6 + b.b * 0.6); float rib = smoothstep(1.3, 0.0, abs(abs(w.x) - 3.6)) * smoothstep(1.0, 0.0, abs(fract((w.z + 0.45) / 2.8) - 0.5) * 2.2) * step(edge - 1.0, w.z) * step(w.z, 0.5);
        c += vec3(0.30, 0.42, 0.45) * (foam * 0.14 + rib * smoothstep(0.35, 0.8, a.g) * 0.5) * calm; c *= 1.0 + rage * 0.5;
        c = mix(c, air, smoothstep(26.0, 95.0, far) * 0.75);
        gl_FragColor = vec4(c, 1.0); ${OUT}
      }`,
  }));
  sea.position.set(0, LOW, -20);
  group.add(sea);
  const mist = createMotes(few ? 26 : 60, [0, SEA + 0.3, edge / 2, 34, 9, -edge + 20], { color: '#7FB4D8', size: 0.07, rise: 0.02, sway: 1.1, blink: 0.9 }, time);
  group.add(mist);

  const look = pick(GLASSES, style.glass);
  const bridge = createTiles('kraken', { tile: near.shape('tile') }, near.picture, heat, rows, way, look, air, flash, 1.7, style.motion);
  group.add(bridge.group);
  const kraken = createKraken(guard, pick(KRAKENS, style.kraken), rows, air, few);
  group.add(kraken.group);
  rest(ribs); for (const m of [start, ship, ribs, cove, sky, sea, mist]) { m.updateMatrix(); m.matrixAutoUpdate = false; }
  return {
    way, sky: '#0A1626', exposure: 1.12,
    lamps: { above: '#9DB8E8', below: '#2A3A48', soft: 1.9, key: '#CFE0FF', bright: 1.9, from: [-5, 9, -4], rim: '#FFB066', edge: 1.5 },
    group, bridge, guards: kraken.guards, deep: LOW - 1.2, splash: '#BFE4F2', line: '#7AE8FF',
    update(_dt, t, f) { time.value = t; flash.value.setRGB(f * 0.25, f * 0.35, f * 0.4); void rowZ; },
    tint(f, out) { out.setRGB(0.94 + f * 0.1, 0.98 + f * 0.1, 1.04 + f * 0.12); },
    spare: [mist], dispose() { bridge.dispose(); },
  };
}
export type Seen = View;
