import * as T from 'three';

import { hash01, mix, smooth } from '../engine/math';
import type { QualityProfile } from '../engine/quality';
import type { TrackDef } from '../engine/tracks';
import type { Track } from '../engine/trackGeometry';
import { colored, FOG_GLSL, fogUniforms, merge, NOISE_GLSL, rgb, type RGB } from './materials';
import { chunkedInstances, PROP_CELLS } from './chunks';
import { inStand } from './trackDressing';

/**
 * EnvironmentSystem: sky, terrain and the props around the road for the three worlds (city at night, coast at sunset, mountain
 * pass). Everything is procedural (no texture files) and instanced. Draw calls: sky 1,
 * terrain 1, (sea 1), buildings 1, signs 1, lamp poles 1, lamp glows 1, light pools 1; trees and rocks up to 9 chunks each (phase 7: chunks off screen are culled).
 */

export interface Environment {
  group: T.Group;
  sky: T.Mesh;
  /** Height of the ground at (x, z) (props and the minimap use it). */
  heightAt(x: number, z: number): number;
  update(time: number, camera: T.Camera): void;
  dispose(): void;
}

/** Nearest centre-line sample to (x, z): coarse pass then refine (fast enough for a few thousand queries at build time). */
function nearest(track: Track, x: number, z: number): { i: number; d: number } {
  let bi = 0,
    bd = Infinity;
  for (let i = 0; i < track.n; i += 4) {
    const d = (track.x[i]! - x) ** 2 + (track.z[i]! - z) ** 2;
    if (d < bd) {
      bd = d;
      bi = i;
    }
  }
  for (let o = -4; o <= 4; o++) {
    const i = (bi + o + track.n) % track.n;
    const d = (track.x[i]! - x) ** 2 + (track.z[i]! - z) ** 2;
    if (d < bd) {
      bd = d;
      bi = i;
    }
  }
  return { i: bi, d: Math.sqrt(bd) };
}

/** Value noise on the CPU (same idea as the shader one). */
function vnoise(x: number, z: number): number {
  const ix = Math.floor(x),
    iz = Math.floor(z);
  const fx = x - ix,
    fz = z - iz;
  const u = fx * fx * (3 - 2 * fx),
    v = fz * fz * (3 - 2 * fz);
  const h = (a: number, b: number) => hash01(a * 157.31 + b * 113.97);
  return mix(mix(h(ix, iz), h(ix + 1, iz), u), mix(h(ix, iz + 1), h(ix + 1, iz + 1), u), v);
}
function fbm(x: number, z: number): number {
  return vnoise(x, z) * 0.55 + vnoise(x * 2.1, z * 2.1) * 0.28 + vnoise(x * 4.3, z * 4.3) * 0.17;
}

export function makeHeightField(def: TrackDef, track: Track): (x: number, z: number) => number {
  const kind = def.look.kind;
  const natural = (x: number, z: number): number => {
    if (kind === 'city') return -0.05;
    if (kind === 'coast') return -3.2 + 6 * fbm(x / 160, z / 160) + 70 * smooth(-120, -420, x) * fbm(x / 90, z / 90);
    return 18 + 75 * fbm(x / 210, z / 210) + 25 * Math.abs(vnoise(x / 70, z / 70) - 0.5);
  };
  return (x, z) => {
    const nat = natural(x, z);
    if (kind === 'city') return nat;
    const n = nearest(track, x, z);
    const edge = track.width[n.i]! / 2 + track.shape.shoulder + 0.8;
    let target = track.y[n.i]! - 0.45;
    if (track.bridge[n.i]) target = Math.min(nat, track.y[n.i]! - 9);
    if (track.tunnel[n.i]) target = track.y[n.i]! + 9;
    const k = n.d < edge ? 0 : smooth(edge, edge + (track.tunnel[n.i] ? 14 : 40), n.d);
    const h = mix(target, nat, k);
    // Never above the road under the road's own footprint.
    return n.d < edge ? Math.min(h, track.y[n.i]! - 0.45) : h;
  };
}

const SKY_VERT = `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const SKY_FRAG = `uniform vec3 top; uniform vec3 horizon; uniform vec3 fogC; uniform vec3 sunDir; uniform vec3 sunColor; uniform float night; uniform float clock;
varying vec3 vDir;
${NOISE_GLSL}
void main(){
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -1.0, 1.0);
  vec3 c = mix(horizon, top, pow(max(h, 0.0), 0.55));
  c = mix(c, fogC, 1.0 - smoothstep(-0.02, 0.12, h));
  float sd = max(dot(d, normalize(sunDir)), 0.0);
  c += sunColor * (pow(sd, 900.0) * (night > 0.5 ? 1.2 : 6.0) + pow(sd, 12.0) * 0.35 * (1.0 - night * 0.6));
  // Clouds by day, stars by night.
  vec2 uv = d.xz / max(0.08, d.y) * 0.6;
  float cl = smoothstep(0.55, 0.85, vnoise(uv * 2.0 + vec2(clock * 0.01, 0.0)) * 0.6 + vnoise(uv * 5.0) * 0.4);
  c = mix(c, mix(vec3(1.0), sunColor, 0.4) * (0.7 + 0.3 * sd), cl * (1.0 - night) * smoothstep(0.02, 0.25, h) * 0.75);
  float st = step(0.9975, hash12(floor(d.xz / max(0.15, d.y) * 260.0))) * smoothstep(0.08, 0.4, h);
  c += vec3(st) * night * (0.6 + 0.4 * sin(clock * 3.0 + d.x * 90.0));
  gl_FragColor = vec4(c, 1.0);
}`;

const TERRAIN_VERT = `varying vec3 vWorld; varying vec3 vN; void main(){ vN = normalize(normal); vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const TERRAIN_FRAG = `uniform vec3 low; uniform vec3 high; uniform vec3 rock; uniform vec3 snow; uniform vec3 sunDir; uniform vec3 sunColor; uniform vec3 hemiSky; uniform vec3 hemiGround; uniform float kind;
varying vec3 vWorld; varying vec3 vN;
${NOISE_GLSL}
${FOG_GLSL}
void main(){
  vec3 n = normalize(vN);
  float slope = 1.0 - n.y;
  float nz = vnoise(vWorld.xz * 0.08) * 0.6 + vnoise(vWorld.xz * 0.7) * 0.4;
  vec3 c = mix(low, high, clamp(vWorld.y / 60.0 + nz * 0.3, 0.0, 1.0));
  c = mix(c, rock, smoothstep(0.25, 0.5, slope + nz * 0.15));
  if (kind > 1.5) c = mix(c, snow, smoothstep(70.0, 95.0, vWorld.y + nz * 12.0) * (1.0 - smoothstep(0.5, 0.75, slope)));
  if (kind > 0.5 && kind < 1.5) c = mix(c, vec3(0.86, 0.78, 0.58), 1.0 - smoothstep(-1.4, 0.4, vWorld.y + nz));
  vec3 light = mix(hemiGround, hemiSky, n.y * 0.5 + 0.5) * 0.8 + sunColor * max(dot(n, normalize(sunDir)), 0.0) * 0.9;
  c *= light * (0.85 + 0.3 * nz);
  gl_FragColor = vec4(applyFog(c, distance(cameraPosition, vWorld)), 1.0);
}`;

const SEA_FRAG = `uniform vec3 deep; uniform vec3 shallow; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunColor; uniform float clock;
varying vec3 vWorld; varying vec3 vN;
${NOISE_GLSL}
${FOG_GLSL}
void main(){
  vec2 p = vWorld.xz;
  float w = vnoise(p * 0.05 + vec2(clock * 0.05, clock * 0.03)) * 0.6 + vnoise(p * 0.21 - vec2(clock * 0.11, 0.0)) * 0.4;
  vec3 n = normalize(vec3((w - 0.5) * 0.35, 1.0, (vnoise(p * 0.09 + clock * 0.04) - 0.5) * 0.35));
  vec3 V = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  vec3 c = mix(deep, shallow, w * 0.5) ;
  c = mix(c, horizon, fres * 0.8);
  vec3 R = reflect(-V, n);
  c += sunColor * pow(max(dot(R, normalize(sunDir)), 0.0), 120.0) * 3.0;
  gl_FragColor = vec4(applyFog(c, distance(cameraPosition, vWorld)), 1.0);
}`;

/** Buildings: facades with lit windows computed from the instance's own size (floors 3.2 m, bays 2.8 m). */
const BUILDING_VERT = `varying vec3 vLocal; varying vec3 vScale; varying vec3 vWorld; varying vec3 vN; varying float vSeed;
void main(){
  vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vScale = sc; vLocal = position; vSeed = instanceMatrix[3].x * 0.137 + instanceMatrix[3].z * 0.311;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const BUILDING_FRAG = `uniform vec3 facade; uniform vec3 warm; uniform vec3 cool; uniform float night; uniform vec3 sunDir; uniform vec3 hemiSky;
varying vec3 vLocal; varying vec3 vScale; varying vec3 vWorld; varying vec3 vN; varying float vSeed;
${NOISE_GLSL}
${FOG_GLSL}
void main(){
  vec3 n = normalize(vN);
  vec3 c = facade * (0.6 + 0.5 * hash12(vec2(vSeed, 1.0)));
  float lit = 0.35 + 0.65 * max(dot(n, normalize(sunDir)), 0.0);
  c *= mix(lit, 1.0, night * 0.5) * (0.7 + 0.3 * hemiSky.b);
  if (abs(n.y) < 0.5) {
    float u = (abs(n.x) > 0.5 ? vLocal.z * vScale.z : vLocal.x * vScale.x);
    float v = (vLocal.y) * vScale.y;
    vec2 cell = vec2(floor(u / 2.8), floor(v / 3.2));
    vec2 f = vec2(fract(u / 2.8), fract(v / 3.2));
    float win = step(0.18, f.x) * step(f.x, 0.82) * step(0.25, f.y) * step(f.y, 0.8) * step(4.0, v);
    float on = step(0.52, hash12(cell + vec2(vSeed * 13.0, n.x * 7.0 + n.z * 3.0)));
    vec3 wc = mix(warm, cool, hash12(cell * 1.7 + vSeed));
    c = mix(c, mix(vec3(0.08, 0.1, 0.13), wc * (0.8 + 0.6 * hash12(cell + 2.0)), on * night) + vec3(0.04) * (1.0 - night), win);
  } else if (n.y > 0.5) {
    c *= 0.45;
  }
  gl_FragColor = vec4(applyFog(c, distance(cameraPosition, vWorld)), 1.0);
}`;

/** Neon signs: glowing frames and bars that flicker gently. */
const SIGN_VERT = `varying vec2 vUv; varying vec3 vColor; varying vec3 vWorld; varying float vSeed;
void main(){ vUv = uv; vColor = instanceColor; vSeed = instanceMatrix[3].x + instanceMatrix[3].z; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const SIGN_FRAG = `uniform float clock; varying vec2 vUv; varying vec3 vColor; varying vec3 vWorld; varying float vSeed;
${NOISE_GLSL}
${FOG_GLSL}
void main(){
  vec2 p = abs(vUv - 0.5) * 2.0;
  float frame = smoothstep(0.86, 0.9, max(p.x, p.y)) * (1.0 - smoothstep(0.96, 1.0, max(p.x, p.y)));
  float bars = step(0.5, fract(vUv.y * 3.0 + 0.25)) * step(abs(vUv.x - 0.5), 0.38 - 0.22 * hash12(vec2(floor(vUv.y * 3.0), vSeed)));
  float flick = 0.75 + 0.25 * step(0.08, fract(sin(floor(clock * 8.0 + vSeed) * 12.9898) * 43758.5));
  vec3 c = vColor * (frame * 2.2 + bars * 1.4) * flick + vColor * 0.06;
  gl_FragColor = vec4(applyFog(c, distance(cameraPosition, vWorld) * 0.7), 1.0);
}`;

/** Soft additive glow quads (lamp heads, light pools on the road). */
const GLOW_VERT = `uniform float billboard; varying vec2 vUv; varying vec3 vColor; varying vec3 vWorld;
void main(){
  vUv = uv; vColor = instanceColor;
  vec4 center = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float size = length(instanceMatrix[0].xyz);
  vec4 w;
  if (billboard > 0.5) {
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    w = vec4(center.xyz + (right * position.x + up * position.y) * size, 1.0);
  } else {
    w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  }
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const GLOW_FRAG = `uniform float strength; varying vec2 vUv; varying vec3 vColor; varying vec3 vWorld;
${FOG_GLSL}
void main(){
  float d = length(vUv - 0.5) * 2.0;
  float a = pow(max(0.0, 1.0 - d), 2.2);
  float f = 1.0 - clamp(1.0 - exp(-fogDensity * fogDensity * pow(distance(cameraPosition, vWorld), 2.0)), 0.0, 1.0);
  gl_FragColor = vec4(vColor * a * strength * f, 1.0);
}`;

export function buildEnvironment(def: TrackDef, track: Track, quality: QualityProfile): Environment {
  const look = def.look;
  const kind = look.kind;
  const group = new T.Group();
  const heightAt = makeHeightField(def, track);
  const clockUniforms: T.IUniform[] = [];

  // ---------- Sky ----------
  const skyMat = new T.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: rgb(look.skyTop) },
      horizon: { value: rgb(look.skyHorizon) },
      fogC: { value: rgb(look.fog) },
      sunDir: { value: new T.Vector3(...look.sun).normalize() },
      sunColor: { value: rgb(look.sunColor) },
      night: { value: look.night ? 1 : 0 },
      clock: { value: 0 },
    },
  });
  clockUniforms.push(skyMat.uniforms.clock!);
  const sky = new T.Mesh(new T.SphereGeometry(100, 24, 14), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  group.add(sky);

  // ---------- Terrain ----------
  let minx = Infinity,
    maxx = -Infinity,
    minz = Infinity,
    maxz = -Infinity;
  for (let i = 0; i < track.n; i++) {
    minx = Math.min(minx, track.x[i]!);
    maxx = Math.max(maxx, track.x[i]!);
    minz = Math.min(minz, track.z[i]!);
    maxz = Math.max(maxz, track.z[i]!);
  }
  const margin = kind === 'city' ? 260 : 520;
  // Trees and rocks are drawn in up to PROP_CELLS x PROP_CELLS chunks over the circuit's box (frustum culling per chunk).
  const sizeX = maxx - minx + margin * 2,
    sizeZ = maxz - minz + margin * 2;
  // Height-field resolution (phase 7: Medium 88 instead of 104, ~6 k triangles less on the coast and the mountain).
  const res = kind === 'city' ? 8 : quality.level === 'low' ? 72 : quality.level === 'medium' ? 88 : 104;
  const terrain = new T.PlaneGeometry(sizeX, sizeZ, res, res);
  terrain.rotateX(-Math.PI / 2);
  terrain.translate((minx + maxx) / 2, 0, (minz + maxz) / 2);
  const tp = terrain.getAttribute('position') as T.BufferAttribute;
  for (let v = 0; v < tp.count; v++) tp.setY(v, heightAt(tp.getX(v), tp.getZ(v)));
  terrain.computeVertexNormals();
  const palette: Record<string, [RGB, RGB, RGB, RGB]> = {
    city: [[0.035, 0.035, 0.045], [0.05, 0.05, 0.06], [0.06, 0.06, 0.07], [0.1, 0.1, 0.1]],
    coast: [[0.3, 0.42, 0.14], [0.38, 0.4, 0.2], [0.45, 0.4, 0.33], [1, 1, 1]],
    mountain: [[0.16, 0.26, 0.09], [0.22, 0.28, 0.12], [0.36, 0.34, 0.31], [0.92, 0.94, 0.98]],
  };
  const pal = palette[kind]!;
  const terrainMat = new T.ShaderMaterial({
    vertexShader: TERRAIN_VERT,
    fragmentShader: TERRAIN_FRAG,
    uniforms: {
      low: { value: rgb(pal[0]) },
      high: { value: rgb(pal[1]) },
      rock: { value: rgb(pal[2]) },
      snow: { value: rgb(pal[3]) },
      sunDir: { value: new T.Vector3(...look.sun).normalize() },
      sunColor: { value: rgb(look.sunColor).multiplyScalar(look.night ? 0.3 : 0.6) },
      hemiSky: { value: rgb(look.hemiSky) },
      hemiGround: { value: rgb(look.hemiGround) },
      kind: { value: kind === 'city' ? 0 : kind === 'coast' ? 1 : 2 },
      ...fogUniforms(look),
    },
  });
  group.add(new T.Mesh(terrain, terrainMat));

  if (kind === 'coast') {
    const sea = new T.PlaneGeometry(sizeX * 3, sizeZ * 3, 1, 1);
    sea.rotateX(-Math.PI / 2);
    sea.translate((minx + maxx) / 2, -1.2, (minz + maxz) / 2);
    const seaMat = new T.ShaderMaterial({
      vertexShader: TERRAIN_VERT,
      fragmentShader: SEA_FRAG,
      uniforms: {
        deep: { value: new T.Color(0.02, 0.12, 0.22) },
        shallow: { value: new T.Color(0.06, 0.32, 0.4) },
        horizon: { value: rgb(look.skyHorizon) },
        sunDir: { value: new T.Vector3(...look.sun).normalize() },
        sunColor: { value: rgb(look.sunColor) },
        clock: { value: 0 },
        ...fogUniforms(look),
      },
    });
    clockUniforms.push(seaMat.uniforms.clock!);
    group.add(new T.Mesh(sea, seaMat));
  }

  // ---------- Props along the road ----------
  const density = quality.propDensity;
  /** Free spot test: no road (with its barrier) within `r` metres, and not in the grandstand (trackDressing.ts). */
  const clearOfRoad = (x: number, z: number, r: number) => {
    const n = nearest(track, x, z);
    return n.d > track.width[n.i]! / 2 + track.shape.shoulder + r && !inStand(track, n.i, n.d, r);
  };
  const along = (step: number, fn: (s: number, i: number, side: number, k: number) => void) => {
    let k = 0;
    for (let s = 0; s < track.length; s += step) {
      const i = Math.floor(s / track.spacing) % track.n;
      for (const side of [-1, 1]) fn(s, i, side, k++);
    }
  };
  const sideOf = (i: number, side: number, off: number) => {
    const o = side * (track.width[i]! / 2 + track.shape.shoulder + off);
    return { x: track.x[i]! - track.tz[i]! * o, z: track.z[i]! + track.tx[i]! * o, yaw: Math.atan2(track.tx[i]!, track.tz[i]!) };
  };
  const m4 = new T.Matrix4(),
    q = new T.Quaternion(),
    v3 = new T.Vector3(),
    sc = new T.Vector3();
  const up = new T.Vector3(0, 1, 0);

  if (kind === 'city') {
    // Buildings in two rows.
    const mats: T.Matrix4[] = [];
    const signs: { m: T.Matrix4; c: T.Color }[] = [];
    along(16, (s, i, side, k) => {
      if (hash01(k * 3.1) > density) return;
      for (const row of [0, 1]) {
        const w = 12 + 18 * hash01(k + row * 91),
          d = 12 + 16 * hash01(k * 1.7 + row * 33);
        const off = 6 + d / 2 + row * 34 + 6 * hash01(k * 2.9 + row);
        const p = sideOf(i, side, off);
        if (!clearOfRoad(p.x, p.z, Math.hypot(w, d) / 2 + 2)) continue;
        const h = (row ? 45 : 18) + (row ? 90 : 55) * Math.pow(hash01(k * 5.3 + row * 7), 1.6);
        q.setFromAxisAngle(up, p.yaw);
        mats.push(new T.Matrix4().compose(v3.set(p.x, 0, p.z), q, sc.set(w, h, d)));
        if (row === 0 && hash01(k * 7.7) < 0.55) {
          // A sign on the face toward the road.
          const sw = 3 + 5 * hash01(k * 4.1),
            sh = 4 + 9 * hash01(k * 8.3);
          const face = sideOf(i, side, off - d / 2 - 0.25);
          const sy = 8 + (h - 14) * hash01(k * 6.6) * 0.6;
          const qs = new T.Quaternion().setFromAxisAngle(up, p.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2));
          const hue = hash01(k * 9.9);
          signs.push({ m: new T.Matrix4().compose(new T.Vector3(face.x, sy, face.z), qs, new T.Vector3(sw, sh, 1)), c: new T.Color().setHSL(hue < 0.5 ? 0.88 + hue * 0.1 : 0.5 + hue * 0.12, 1, 0.55) });
        }
      }
    });
    const bgeo = new T.BoxGeometry(1, 1, 1);
    bgeo.translate(0, 0.5, 0);
    const bmat = new T.ShaderMaterial({
      vertexShader: BUILDING_VERT,
      fragmentShader: BUILDING_FRAG,
      uniforms: {
        facade: { value: new T.Color(0.07, 0.075, 0.1) },
        warm: { value: new T.Color(1.0, 0.72, 0.38) },
        cool: { value: new T.Color(0.45, 0.75, 1.0) },
        night: { value: 1 },
        sunDir: { value: new T.Vector3(...look.sun).normalize() },
        hemiSky: { value: rgb(look.hemiSky) },
        ...fogUniforms(look),
      },
    });
    const buildings = new T.InstancedMesh(bgeo, bmat, Math.max(1, mats.length));
    mats.forEach((m, k) => buildings.setMatrixAt(k, m));
    buildings.count = mats.length;
    buildings.computeBoundingSphere();
    group.add(buildings);

    const sgeo = new T.PlaneGeometry(1, 1);
    const smat = new T.ShaderMaterial({ vertexShader: SIGN_VERT, fragmentShader: SIGN_FRAG, side: T.DoubleSide, uniforms: { clock: { value: 0 }, ...fogUniforms(look) } });
    clockUniforms.push(smat.uniforms.clock!);
    const signMesh = new T.InstancedMesh(sgeo, smat, Math.max(1, signs.length));
    signs.forEach((sg, k) => {
      signMesh.setMatrixAt(k, sg.m);
      signMesh.setColorAt(k, sg.c);
    });
    signMesh.count = signs.length;
    signMesh.computeBoundingSphere();
    group.add(signMesh);
  }

  // Street lamps (city and coast), with glow heads and pools of light on the road at night.
  if (kind !== 'mountain') {
    const poles: T.Matrix4[] = [];
    const heads: T.Matrix4[] = [];
    const pools: T.Matrix4[] = [];
    along(kind === 'city' ? 32 : 46, (s, i, side, k) => {
      if ((k >> 1) % 2 !== (side > 0 ? 0 : 1)) return; // staggered sides
      const p = sideOf(i, side, 0.7);
      const y = track.y[i]!;
      q.setFromAxisAngle(up, p.yaw + (side > 0 ? 0 : Math.PI));
      poles.push(new T.Matrix4().compose(v3.set(p.x, y, p.z), q, sc.set(1, 1, 1)));
      // The lamp head hangs 2.6 m in from the pole, over the road.
      const hxr = p.x - track.tz[i]! * -side * 2.6,
        hzr = p.z + track.tx[i]! * -side * 2.6;
      heads.push(new T.Matrix4().compose(v3.set(hxr, y + 8.6, hzr), q.identity(), sc.setScalar(kind === 'city' ? 2.6 : 1.8)));
      const pr = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2);
      pools.push(new T.Matrix4().compose(v3.set(hxr, y + 0.06, hzr), pr, sc.set(13, 13, 1)));
    });
    const poleParts = [
      colored(new T.BoxGeometry(0.22, 9, 0.22).translate(0, 4.5, 0), [0.12, 0.12, 0.14]),
      colored(new T.BoxGeometry(0.14, 0.14, 2.8).translate(0, 8.8, 1.3), [0.12, 0.12, 0.14]),
      colored(new T.BoxGeometry(0.5, 0.16, 0.9).translate(0, 8.68, 2.6), [0.9, 0.9, 0.85]),
    ];
    // Pole local +z points across the road: rotate so the arm leans inward.
    const poleGeo = merge(poleParts);
    poleGeo.rotateY(Math.PI / 2);
    const poleMesh = new T.InstancedMesh(poleGeo, new T.MeshLambertMaterial({ vertexColors: true }), Math.max(1, poles.length));
    poles.forEach((m, k) => poleMesh.setMatrixAt(k, m));
    poleMesh.count = poles.length;
    poleMesh.computeBoundingSphere();
    group.add(poleMesh);
    if (look.night || kind === 'coast') {
      const glowCol = look.night ? new T.Color(1.0, 0.75, 0.45) : new T.Color(1.0, 0.85, 0.6);
      const makeGlow = (list: T.Matrix4[], billboard: boolean, strength: number) => {
        const g = new T.PlaneGeometry(1, 1);
        const mat = new T.ShaderMaterial({
          vertexShader: GLOW_VERT,
          fragmentShader: GLOW_FRAG,
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
          uniforms: { billboard: { value: billboard ? 1 : 0 }, strength: { value: strength }, ...fogUniforms(look, 0.6) },
        });
        const mesh = new T.InstancedMesh(g, mat, Math.max(1, list.length));
        list.forEach((m, k) => {
          mesh.setMatrixAt(k, m);
          mesh.setColorAt(k, glowCol);
        });
        mesh.count = list.length;
        mesh.computeBoundingSphere();
        mesh.renderOrder = 2;
        group.add(mesh);
      };
      makeGlow(heads, true, look.night ? 1.6 : 0.5);
      if (look.night) makeGlow(pools, false, 0.42);
    }
  }

  // Trees: palms on the coast, pines on the mountain; rocks on the mountain.
  if (kind !== 'city') {
    const trees: T.Matrix4[] = [];
    const rocks: T.Matrix4[] = [];
    along(kind === 'coast' ? 22 : 9, (s, i, side, k) => {
      if (hash01(k * 1.3) > density) return;
      for (let r = 0; r < (kind === 'mountain' ? 3 : 1); r++) {
        const off = 4 + 50 * Math.pow(hash01(k * 2.7 + r * 17), 1.4) + r * 14;
        const p = sideOf(i, side, off);
        const jx = p.x + (hash01(k + r * 5.1) - 0.5) * 8,
          jz = p.z + (hash01(k * 0.7 + r * 3.3) - 0.5) * 8;
        if (!clearOfRoad(jx, jz, 2.5)) continue;
        const y = heightAt(jx, jz);
        if (kind === 'coast' && y < -0.8) continue; // not in the sea
        const s0 = 0.8 + 0.6 * hash01(k * 9.1 + r);
        q.setFromAxisAngle(up, hash01(k * 4.4 + r) * Math.PI * 2);
        trees.push(new T.Matrix4().compose(v3.set(jx, y - 0.2, jz), q, sc.setScalar(s0)));
        if (kind === 'mountain' && hash01(k * 6.1 + r) < 0.25) {
          const rx = jx + 4,
            rz = jz - 3;
          if (clearOfRoad(rx, rz, 2)) rocks.push(new T.Matrix4().compose(v3.set(rx, heightAt(rx, rz) - 0.3, rz), q, sc.set(1.5 + 2 * hash01(k), 1 + hash01(k * 2), 1.5 + 2 * hash01(k * 3))));
        }
      }
    });
    let treeGeo: T.BufferGeometry;
    if (kind === 'coast') {
      const parts: T.BufferGeometry[] = [];
      // Trunk pieces without end caps: each cap sits inside the next piece, the crown or the ground (phase 7: ~60 triangles less per palm).
      for (let k = 0; k < 5; k++) parts.push(colored(new T.CylinderGeometry(0.16 - k * 0.015, 0.2 - k * 0.015, 1.7, 6, 1, true).translate(k * 0.12, 0.85 + k * 1.7, 0), [0.35, 0.25, 0.15]));
      for (let k = 0; k < 7; k++) {
        const leaf = new T.ConeGeometry(0.45, 3.6, 4);
        leaf.rotateZ(Math.PI / 2 - 0.35);
        leaf.translate(1.6, 0, 0);
        leaf.rotateY((k / 7) * Math.PI * 2);
        leaf.translate(0.6, 8.6, 0);
        parts.push(colored(leaf, [0.12, 0.36 + 0.06 * (k % 2), 0.1]));
      }
      treeGeo = merge(parts);
    } else {
      // The trunk is open-ended (phase 7): its caps sit in the ground and inside the lowest cone. The cones keep their bases:
      // on the mountain a tree up the slope is seen from below, and an open cone would look hollow.
      treeGeo = merge([
        colored(new T.CylinderGeometry(0.2, 0.3, 2.2, 5, 1, true).translate(0, 1.1, 0), [0.3, 0.2, 0.12]),
        colored(new T.ConeGeometry(2.4, 4.2, 7).translate(0, 3.8, 0), [0.08, 0.22, 0.1]),
        colored(new T.ConeGeometry(1.9, 3.6, 7).translate(0, 5.9, 0), [0.09, 0.25, 0.11]),
        colored(new T.ConeGeometry(1.3, 3, 7).translate(0, 7.8, 0), [0.1, 0.28, 0.12]),
      ]);
    }
    const bounds = { minx, maxx, minz, maxz };
    for (const mesh of chunkedInstances(treeGeo, new T.MeshLambertMaterial({ vertexColors: true }), trees, bounds, PROP_CELLS)) group.add(mesh);
    if (rocks.length) {
      const rockGeo = colored(new T.DodecahedronGeometry(1, 0), [0.38, 0.36, 0.33]);
      for (const mesh of chunkedInstances(rockGeo, new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }), rocks, bounds, PROP_CELLS)) group.add(mesh);
    }
  }

  return {
    group,
    sky,
    heightAt,
    update: (time, camera) => {
      for (const u of clockUniforms) u.value = time;
      sky.position.copy(camera.position);
    },
    dispose: () => {
      group.traverse((o) => {
        const m = o as T.Mesh;
        if (m.isMesh) {
          m.geometry.dispose();
          (m.material as T.Material).dispose();
        }
      });
    },
  };
}
