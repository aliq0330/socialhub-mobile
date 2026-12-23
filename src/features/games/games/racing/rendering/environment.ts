import * as T from 'three';

import { hash01, mix, smooth } from '../engine/math';
import type { QualityProfile } from '../engine/quality';
import type { TrackDef } from '../engine/tracks';
import type { Track } from '../engine/trackGeometry';
import { SKY_SCALE, type RacingAssets } from './assets';
import { chunkedInstances, PROP_CELLS } from './chunks';
import { rgb } from './materials';
import { lampAt, lampCount, lampRow, OUTPUT_GLSL, SCENE_GLSL, solidMaterial, withScene, type SceneUniforms } from './shading';
import { inStand } from './trackDressing';

/**
 * EnvironmentSystem: sky, terrain and the scenery around the road for the three worlds (city at night, coast at sunset, mountain
 * pass). Skies are photographed panoramas, buildings / houses / lamps are real models, near city blocks use photographed facades,
 * trees are cards rendered from real tree models. Everything repeated is instanced. Draw calls: sky 1, far ridge or skyline 1,
 * terrain 1, (sea 1), facades up to 6, signs 1, one per prop kind and chunk, lamp glows 1, trees up to 9 chunks per kind.
 */

export interface Environment {
  group: T.Group;
  sky: T.Mesh;
  /** Height of the ground at (x, z) (props and the minimap use it). */
  heightAt(x: number, z: number): number;
  /** What the night mirror leaves out: things that lie on the ground, and the detailed models (too costly to draw twice). */
  ground: T.Object3D[];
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
/** Day: the panorama (upper half of an equirect, sqrt encoded) with a bright sun core for the glow pass. */
const SKY_PHOTO_FRAG = `uniform sampler2D sky; uniform vec3 fogC; uniform vec3 sunDir; uniform vec3 sunTint; uniform float sunCore;
varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir);
  float el = asin(clamp(d.y, -1.0, 1.0)) / 1.5707963;
  vec2 uv = vec2(atan(d.z, d.x) * 0.15915494 + 0.5, 1.0 - clamp(el, 0.002, 0.998));
  vec3 t = textureLod(sky, uv, 0.0).rgb;
  vec3 c = t * t * ${SKY_SCALE.toFixed(1)};
  float sd = max(dot(d, sunDir), 0.0);
  c += sunTint * (pow(sd, 1800.0) * 14.0 * sunCore + pow(sd, 90.0) * 0.9 * sunCore + pow(sd, 10.0) * 0.16);
  c = mix(c, fogC, (1.0 - smoothstep(-0.01, 0.13, d.y)) * 0.8);
  gl_FragColor = vec4(c, 1.0);
  ${OUTPUT_GLSL}
}`;
/** Night: deep sky, stars, a moon and low clouds lit from below by the city. */
const SKY_NIGHT_FRAG = `uniform vec3 top; uniform vec3 horizon; uniform vec3 fogC; uniform vec3 moonDir;
varying vec3 vDir;
${SCENE_GLSL}
void main(){
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  vec3 c = mix(horizon, top, pow(h, 0.42));
  float side = 0.5 + 0.5 * sin(atan(d.z, d.x) * 2.0 + 0.7);
  c += mix(vec3(0.20, 0.035, 0.16), vec3(0.03, 0.10, 0.24), side) * exp(-h * 7.0);
  vec2 uv = d.xz / max(0.1, d.y + 0.08) * 0.55;
  float cl = vnoise(uv * 1.7 + clock * 0.006) * 0.5 + vnoise(uv * 4.1 - clock * 0.004) * 0.3 + vnoise(uv * 9.3) * 0.2;
  cl = smoothstep(0.46, 0.82, cl) * smoothstep(0.02, 0.2, h);
  vec2 cell = d.xz / max(0.15, d.y) * 170.0; vec2 id = floor(cell);
  float st = step(0.9955, hash12(id)) * smoothstep(0.45, 0.05, length(fract(cell) - 0.5)) * smoothstep(0.1, 0.45, h);
  c += st * (0.7 + 0.5 * sin(clock * 2.5 + id.x)) * vec3(0.8, 0.88, 1.0) * (1.0 - cl);
  float md = dot(d, moonDir);
  float disc = smoothstep(0.99955, 0.99965, md);
  c += disc * vec3(1.9, 1.85, 1.65) * (0.75 + 0.35 * vnoise(d.xy * 160.0)) + pow(max(md, 0.0), 260.0) * vec3(0.16, 0.18, 0.26) + pow(max(md, 0.0), 14.0) * vec3(0.025, 0.03, 0.055);
  c = mix(c, vec3(0.10, 0.055, 0.12) * (0.6 + 1.2 * exp(-h * 3.0)) + pow(max(md, 0.0), 20.0) * vec3(0.12, 0.13, 0.16), cl * 0.8);
  c = mix(c, fogC, (1.0 - smoothstep(-0.02, 0.1, d.y)) * 0.75);
  gl_FragColor = vec4(c, 1.0);
  ${OUTPUT_GLSL}
}`;

/** Far mountains: a ring of ridges that moves with the camera (never gets closer). */
const RIDGE_VERT = `attribute float ridge; varying float vH; varying vec3 vP; varying float vR; void main(){ vH = uv.y; vP = position; vR = ridge; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const RIDGE_FRAG = `uniform vec3 fogC; uniform vec3 rockC; uniform vec3 snowC; uniform float snowLine; varying float vH; varying vec3 vP; varying float vR;
${SCENE_GLSL}
void main(){
  float a = atan(vP.z, vP.x);
  float n = vnoise(vec2(a * 60.0, vP.y * 1.3)) * 0.6 + vnoise(vec2(a * 190.0, vP.y * 3.7)) * 0.4;
  float slope = vnoise(vec2(a * 34.0 + vP.y * 0.9, vP.y * 0.5));
  float lit = 0.5 + 0.5 * smoothstep(0.35, 0.65, slope + 0.25 * (n - 0.5));
  vec3 c = rockC * (0.6 + 0.6 * n);
  c = mix(c, snowC, smoothstep(snowLine, snowLine + 1.2, vP.y + (n - 0.5) * 4.5));
  c *= skyLight * 0.45 + sunColor * 0.42 * lit;
  c = mix(c, fogC, clamp(mix(0.46, 0.72, vR) + 0.5 * exp(-vP.y * 0.55), 0.0, 1.0));
  gl_FragColor = vec4(c, 1.0);
  ${OUTPUT_GLSL}
}`;

const TERRAIN_VERT = `varying vec3 vWorld; varying vec3 vN; void main(){ vN = normalize(normal); vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const TERRAIN_FRAG = `uniform sampler2D groundMap; uniform sampler2D rockMap; uniform sampler2D sandMap; uniform vec3 groundTint; uniform vec3 rockTint; uniform vec3 sandTint; uniform float kind;
varying vec3 vWorld; varying vec3 vN;
${SCENE_GLSL}
void main(){
  vec3 n = normalize(vN);
  float dist = distance(cameraPosition, vWorld);
  float slope = 1.0 - n.y;
  float m1 = vnoise(vWorld.xz * 0.021), m2 = vnoise(vWorld.xz * 0.13), m3 = vnoise(vWorld.xz * 1.1);
  float nz = m1 * 0.5 + m2 * 0.35 + m3 * 0.15;
  vec3 g = mix(texture2D(groundMap, vWorld.xz / 4.6).rgb, texture2D(groundMap, vWorld.zx / 19.0).rgb, 0.45) * groundTint * (0.55 + 0.9 * nz);
  vec2 ruv = abs(n.x) > abs(n.z) ? vWorld.zy : vWorld.xy; ruv = mix(ruv, vWorld.xz, step(0.75, n.y));
  vec3 r = mix(texture2D(rockMap, ruv / 7.0).rgb, texture2D(rockMap, ruv / 31.0).rgb, 0.5) * rockTint * (0.6 + 0.8 * m2);
  vec3 s = texture2D(sandMap, vWorld.xz / 5.0).rgb * sandTint * (0.75 + 0.5 * nz);
  vec3 c = mix(g, r, smoothstep(0.16, 0.34, slope + (nz - 0.5) * 0.22));
  if (kind > 1.5) { c = mix(c, vec3(0.82, 0.86, 0.92) * (0.85 + 0.3 * m3), smoothstep(58.0, 82.0, vWorld.y + (nz - 0.5) * 40.0) * (1.0 - smoothstep(0.3, 0.55, slope))); }
  else {
    c = mix(c, s, 1.0 - smoothstep(-0.6, 1.3, vWorld.y + (nz - 0.5) * 2.0));
    c *= 1.0 - 0.45 * smoothstep(-0.75, -1.15, vWorld.y);
  }
  vec3 light = skyAmbient(n) + sunColor * max(dot(n, sunDir), 0.0) + beamLight(vWorld) * 0.6;
  gl_FragColor = vec4(applyFog(c * light, dist), 1.0);
  ${OUTPUT_GLSL}
}`;

const SEA_FRAG = `uniform vec3 deep; uniform vec3 horizon; uniform sampler2D sky; uniform vec3 fogC;
varying vec3 vWorld; varying vec3 vN;
${SCENE_GLSL}
void main(){
  vec2 p = vWorld.xz; vec3 V = cameraPosition - vWorld; float dist = length(V); V /= dist;
  float fade = 1.0 / (1.0 + dist * 0.006);
  vec2 g = vec2(vnoise(p * 0.11 + vec2(clock * 0.35, 0.0)) - vnoise(p * 0.11 + vec2(clock * 0.35 + 0.6, 0.0)), vnoise(p.yx * 0.13 + vec2(clock * 0.3, 4.0)) - vnoise(p.yx * 0.13 + vec2(clock * 0.3 + 0.6, 4.0))) * 0.42;
  g += (vec2(vnoise(p * 0.55 - clock * 0.8), vnoise(p.yx * 0.6 + clock * 0.7 + 9.0)) - 0.5) * 0.34 * fade;
  g += (vec2(vnoise(p * 2.1 + clock * 1.3), vnoise(p.yx * 2.3 - clock * 1.1)) - 0.5) * 0.2 * fade * fade;
  vec3 n = normalize(vec3(g.x, 1.0, g.y));
  float f = 0.03 + 0.97 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  vec3 R = reflect(-V, n); R.y = abs(R.y);
  float el = asin(clamp(R.y, 0.0, 1.0)) / 1.5707963;
  vec3 t = textureLod(sky, vec2(atan(R.z, R.x) * 0.15915494 + 0.5, 1.0 - clamp(el, 0.01, 0.99)), 0.0).rgb;
  vec3 c = mix(deep * (0.6 + skyLight), t * t * ${SKY_SCALE.toFixed(1)}, clamp(f, 0.0, 1.0));
  c += sunColor * pow(max(dot(normalize(R), sunDir), 0.0), 420.0) * 5.0;
  c += sunColor * pow(max(dot(normalize(R), sunDir), 0.0), 40.0) * 0.22;
  gl_FragColor = vec4(applyFog(c, dist * 0.7), 1.0);
  ${OUTPUT_GLSL}
}`;

/** City blocks: boxes with a photographed night facade in metres, shop fronts at street level, a lit roof edge on some. */
const FACADE_VERT = `varying vec3 vLocal; varying vec3 vScale; varying vec3 vWorld; varying vec3 vN; varying vec3 vNl; varying float vSeed;
void main(){
  vScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vLocal = position; vNl = normal; vSeed = fract(instanceMatrix[3].x * 0.137 + instanceMatrix[3].z * 0.311);
  vN = normalize(mat3(instanceMatrix) * (normal / vScale));
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FACADE_FRAG = `uniform sampler2D facade; uniform float tile; uniform vec3 horizon;
varying vec3 vLocal; varying vec3 vScale; varying vec3 vWorld; varying vec3 vN; varying vec3 vNl; varying float vSeed;
${SCENE_GLSL}
void main(){
  float dist = distance(cameraPosition, vWorld);
  float up = vLocal.y * vScale.y; vec3 col;
  float roof = step(0.5, vNl.y);
  float across = abs(vNl.x) > 0.5 ? vLocal.z * vScale.z : vLocal.x * vScale.x;
  float width = abs(vNl.x) > 0.5 ? vScale.z : vScale.x;
  vec2 uv = vec2(across, -vWorld.y) / tile + vec2(floor(vSeed * 7.0) / 7.0, floor(vSeed * 5.0) / 5.0);
  vec3 t = texture2D(facade, uv).rgb;
  float lum = max(t.r, max(t.g, t.b));
  col = t * (0.55 + 2.6 * smoothstep(0.18, 0.6, lum)) * (0.7 + 0.5 * hash12(vec2(vSeed, 3.0)));
  // Curtain-wall sheen: the glowing horizon in dark glass.
  vec3 V = normalize(cameraPosition - vWorld);
  float f = pow(1.0 - abs(dot(normalize(vN), V)), 3.0);
  col += horizon * (0.10 + 0.8 * f) * (1.0 - smoothstep(0.1, 0.3, lum));
  // Corner pillars and slab edges.
  float edge = smoothstep(0.55, 0.4, width * 0.5 - abs(across));
  col = mix(col, vec3(0.035, 0.036, 0.045), edge * 0.85);
  // Street level: shops.
  if (vWorld.y < 5.2 && roof < 0.5) {
    float bay = floor(across / 5.5); vec2 q = vec2(fract(across / 5.5), vWorld.y / 5.2);
    float hh = hash12(vec2(bay, vSeed * 91.0));
    vec3 tone = hh < 0.35 ? vec3(1.0, 0.62, 0.3) : hh < 0.6 ? vec3(0.55, 0.8, 1.0) : hh < 0.8 ? vec3(1.0, 0.25, 0.6) : vec3(0.04);
    float inset = smoothstep(0.03, 0.05, q.x) * smoothstep(0.97, 0.95, q.x);
    float glassQ = inset * smoothstep(0.05, 0.07, q.y) * smoothstep(0.68, 0.66, q.y);
    // A lit room behind the glass: bright ceiling, shelves with goods, a few dark figures; thin frames in front.
    float item = hash12(vec2(floor(across * 2.6), floor(vWorld.y * 2.2) + bay));
    float shelf = smoothstep(0.1, 0.35, fract(vWorld.y * 2.2)) * (0.55 + 0.45 * item) * (0.7 + 0.3 * smoothstep(0.0, 0.3, fract(across * 2.6)));
    float room = mix(shelf * 0.55, 1.15, smoothstep(0.42, 0.66, q.y));
    float px = across / 1.35; float man = step(0.72, hash12(vec2(floor(px), vSeed * 57.0)));
    float bodyQ = 1.0 - smoothstep(0.13, 0.2, length(vec2(fract(px) - 0.5, max(0.0, vWorld.y - 1.25) * 0.55)));
    room *= 1.0 - 0.85 * man * bodyQ * step(vWorld.y, 1.9);
    float frame = smoothstep(0.015, 0.03, abs(fract(across / 1.8333) - 0.5) * 1.8333 * 0.5 + 0.0) ;
    vec3 goods = mix(vec3(1.0), 0.5 + 0.7 * vec3(hash12(vec2(item, 1.0)), hash12(vec2(item, 2.0)), hash12(vec2(item, 3.0))), 0.3 * (1.0 - smoothstep(0.42, 0.6, q.y)));
    float sign = smoothstep(0.06, 0.08, q.x) * smoothstep(0.94, 0.92, q.x) * smoothstep(0.76, 0.78, q.y) * smoothstep(0.93, 0.91, q.y);
    float glyph = step(0.35, hash12(vec2(floor(across * 3.2), bay))) * smoothstep(0.79, 0.81, q.y) * smoothstep(0.9, 0.88, q.y);
    vec3 st = hh < 0.6 ? vec3(0.15, 0.75, 1.0) : vec3(1.0, 0.2, 0.55);
    col = vec3(0.018, 0.018, 0.022) * (0.6 + q.y) + tone * goods * glassQ * room * frame * 0.95 + sign * (st * 0.12 + st * glyph * 2.4);
  }
  // The street's glow climbs the first floors.
  col += vec3(0.16, 0.08, 0.09) * exp(-vWorld.y * 0.11) * (1.0 - roof) * 0.6;
  // LED outline of the roof on a third of the towers, red beacons on the high ones.
  float outline = step(0.62, hash12(vec2(vSeed, 8.0))) * smoothstep(0.62, 0.5, vScale.y - up) * smoothstep(0.12, 0.2, vScale.y - up) * (1.0 - roof);
  vec3 lc = hash12(vec2(vSeed, 2.0)) < 0.5 ? vec3(0.1, 0.75, 1.0) : vec3(1.0, 0.12, 0.6);
  col += lc * outline * 3.0 + lc * step(0.62, hash12(vec2(vSeed, 8.0))) * exp(-(vScale.y - up) * 0.55) * 0.12 * (1.0 - roof);
  col = mix(col, vec3(0.02, 0.02, 0.028), roof);
  gl_FragColor = vec4(applyFog(col, dist * 0.85), 1.0);
  ${OUTPUT_GLSL}
}`;

/** Neon signs from the atlas; the cell comes with the instance. */
const SIGN_VERT = `attribute vec4 cell; varying vec2 vUv; varying vec3 vWorld; varying float vSeed;
void main(){ vUv = cell.xy + vec2(uv.x, 1.0 - uv.y) * cell.zw; vSeed = instanceMatrix[3].x + instanceMatrix[3].z; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const SIGN_FRAG = `uniform sampler2D atlas; uniform float power; varying vec2 vUv; varying vec3 vWorld; varying float vSeed;
${SCENE_GLSL}
void main(){
  vec3 t = texture2D(atlas, vUv).rgb; if (!gl_FrontFacing) t *= 0.12;
  float flick = 1.0 - 0.55 * step(0.93, hash12(vec2(floor(clock * 11.0), floor(vSeed)))) * step(0.7, hash12(vec2(floor(vSeed), 1.0)));
  vec3 c = vec3(0.012) + t * t * power * flick;
  gl_FragColor = vec4(applyFog(c, distance(cameraPosition, vWorld) * 0.6), 1.0);
  ${OUTPUT_GLSL}
}`;

/** Soft additive glow quads around lamp heads (always facing the camera), with a thin star. */
const GLOW_VERT = `varying vec2 vUv; varying vec3 vWorld;
void main(){
  vUv = uv;
  vec4 center = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float size = length(instanceMatrix[0].xyz);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec4 w = vec4(center.xyz + (right * position.x + up * position.y) * size, 1.0);
  vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`;
const GLOW_FRAG = `uniform vec3 tint; varying vec2 vUv; varying vec3 vWorld; uniform float fogDensity;
void main(){
  vec2 q = (vUv - 0.5) * 2.0; float d = length(q);
  float a = pow(max(0.0, 1.0 - d), 3.0) * 0.55 + exp(-d * d * 90.0) * 2.4;
  a += (exp(-abs(q.y) * 60.0) * exp(-abs(q.x) * 5.0)) * 0.35 * (1.0 - smoothstep(0.7, 1.0, d));
  float dist = distance(cameraPosition, vWorld);
  gl_FragColor = vec4(tint * a * exp(-fogDensity * fogDensity * dist * dist * 0.4), 1.0);
  ${OUTPUT_GLSL}
}`;

/** Trees: crossed cards of a rendered tree, leaning a little in the wind. */
const TREE_VERT = `varying vec2 vUv; varying vec3 vWorld; varying float vTone; uniform float clock; uniform float sway;
void main(){
  vUv = vec2(uv.x, 1.0 - uv.y);
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  float seed = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.3;
  w.x += sin(clock * 1.3 + seed) * uv.y * uv.y * sway; w.z += cos(clock * 1.1 + seed * 1.7) * uv.y * uv.y * sway * 0.7;
  vTone = fract(sin(seed * 12.9898) * 43758.5453); vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const TREE_FRAG = `uniform sampler2D leaves; uniform vec3 tint; varying vec2 vUv; varying vec3 vWorld; varying float vTone;
${SCENE_GLSL}
void main(){
  vec4 t = texture2D(leaves, vUv);
  float dist = distance(cameraPosition, vWorld);
  float a = t.a * (1.0 + dist * 0.006);
  if (a < 0.45) discard;
  vec3 V = normalize(vWorld - cameraPosition);
  // Leaves let the low sun through: brighter against the light.
  float back = pow(max(dot(V, sunDir), 0.0), 3.0);
  vec3 c = t.rgb * tint * (0.72 + 0.5 * vTone) * (0.45 + 0.65 * (1.0 - vUv.y));
  c *= 1.0 + back * 1.2;
  gl_FragColor = vec4(applyFog(c, dist), 1.0);
  ${OUTPUT_GLSL}
}`;

function crossedCards(width: number, height: number, planes: number): T.BufferGeometry {
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  for (let k = 0; k < planes; k++) {
    const a = (k / planes) * Math.PI,
      c = (Math.cos(a) * width) / 2,
      s = (Math.sin(a) * width) / 2;
    const b = pos.length / 3;
    pos.push(-c, 0, -s, c, 0, s, -c, height, -s, c, height, s);
    uv.push(0, 0, 1, 0, 0, 1, 1, 1);
    idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Width of the finely modelled strips beside the road (m). */
const VERGE = 26;
/** The ground right behind the barriers: two strips that follow the road, fine enough for banks and slopes. */
function vergeGeometry(track: Track, heightAt: (x: number, z: number) => number): T.BufferGeometry {
  const step = Math.max(1, Math.round(5 / track.spacing));
  const rows = Math.ceil(track.n / step);
  const cols = [-0.9, 1.6, 5, 10, 17, VERGE];
  const pos: number[] = [],
    idx: number[] = [];
  for (const side of [-1, 1]) {
    const base = pos.length / 3;
    for (let r = 0; r <= rows; r++) {
      const i = (r * step) % track.n;
      for (const col of cols) {
        // Beside a hairpin the strip ends half way to the other piece of road.
        let off = col,
          x = 0,
          z = 0,
          lap = { i: 0, d: 0 };
        for (let t = 0; t < 9; t++) {
          const o = side * (track.width[i]! / 2 + track.shape.shoulder + off);
          x = track.x[i]! - track.tz[i]! * o;
          z = track.z[i]! + track.tx[i]! * o;
          lap = nearest(track, x, z);
          if (lap.d > Math.abs(o) - 0.7 || col < 2) break;
          off *= 0.8;
        }
        const inside = lap.d < track.width[lap.i]! / 2 + track.shape.shoulder + 0.5;
        const cover = track.tunnel[i] || track.tunnel[(i + step) % track.n] || track.tunnel[(i - step + track.n) % track.n] || track.tunnel[lap.i];
        pos.push(x, cover ? Math.min(track.y[i]! - 5, heightAt(x, z)) : heightAt(x, z) - (col === VERGE ? 0.6 : 0) - (inside ? 0.3 : 0), z);
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < cols.length - 1; k++) {
        const a = base + r * cols.length + k,
          b = a + 1,
          c = a + cols.length,
          d = c + 1;
        if (side > 0) idx.push(a, b, c, b, d, c);
        else idx.push(a, c, b, b, c, d);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Metres one repeat of each facade picture covers. */
const FACADE_TILE = [30, 40, 21, 21, 52, 104] as const;

export function buildEnvironment(def: TrackDef, track: Track, quality: QualityProfile, assets: RacingAssets, scene: SceneUniforms): Environment {
  const look = def.look;
  const kind = look.kind;
  const group = new T.Group();
  const ground: T.Object3D[] = [];
  const heightAt = makeHeightField(def, track);
  const own: { dispose(): void }[] = [];
  const add = (geo: T.BufferGeometry, mat: T.Material, ownGeo = true): T.Mesh => {
    if (ownGeo) own.push(geo);
    own.push(mat);
    const mesh = new T.Mesh(geo, mat);
    group.add(mesh);
    return mesh;
  };
  const far: T.Object3D[] = [];

  // ---------- Sky ----------
  const skyMat = new T.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: assets.sky ? SKY_PHOTO_FRAG : SKY_NIGHT_FRAG,
    side: T.BackSide,
    depthWrite: false,
    uniforms: withScene(scene, {
      sky: { value: assets.sky },
      top: { value: rgb(look.skyTop) },
      horizon: { value: rgb(look.skyHorizon) },
      fogC: { value: rgb(look.fog) },
      moonDir: { value: new T.Vector3(...look.sun).normalize() },
      sunTint: { value: rgb(look.sunColor) },
      sunCore: { value: 1 },
    }),
  });
  const sky = add(new T.SphereGeometry(100, 32, 18), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  far.push(sky);

  if (kind !== 'city') {
    // Two rings of ridges; on the coast only low hills inland (away from the sun).
    const seg = 220;
    const sunA = Math.atan2(look.sun[2], look.sun[0]);
    const pos: number[] = [],
      uv: number[] = [],
      layer: number[] = [],
      idx: number[] = [];
    for (const ring of [1, 0]) {
      const base = pos.length / 3;
      for (let k = 0; k <= seg; k++) {
        const a = (k / seg) * Math.PI * 2;
        const q = (k % seg) / seg;
        const wave = (f: number, o: number) => fbm(20 + Math.cos(q * Math.PI * 2) * f + o, 20 + Math.sin(q * Math.PI * 2) * f);
        let h = kind === 'mountain' ? 3 + 21 * Math.pow(wave(5, ring * 31), 1.5) + 3.4 * Math.abs(wave(26, 7) - 0.5) : 1 + 6.5 * wave(4, ring * 17);
        if (ring) h *= 1.32;
        if (kind === 'coast') h *= smooth(0.7, 1.5, Math.abs(Math.atan2(Math.sin(a - sunA), Math.cos(a - sunA))));
        const r = 92 - ring;
        pos.push(Math.cos(a) * r, -3, Math.sin(a) * r, Math.cos(a) * r, h, Math.sin(a) * r);
        uv.push(k / seg, 0, k / seg, 1);
        layer.push(ring, ring);
        if (k < seg) idx.push(base + k * 2, base + k * 2 + 1, base + k * 2 + 2, base + k * 2 + 1, base + k * 2 + 3, base + k * 2 + 2);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setAttribute('ridge', new T.Float32BufferAttribute(layer, 1));
    g.setIndex(idx);
    const ridge = add(
      g,
      new T.ShaderMaterial({
        vertexShader: RIDGE_VERT,
        fragmentShader: RIDGE_FRAG,
        side: T.DoubleSide,
        depthWrite: false,
        uniforms: withScene(scene, {
          fogC: { value: rgb(look.fog) },
          rockC: { value: kind === 'mountain' ? new T.Color(0.13, 0.15, 0.17) : new T.Color(0.13, 0.12, 0.1) },
          snowC: { value: new T.Color(0.85, 0.89, 0.96) },
          snowLine: { value: kind === 'mountain' ? 7 : 1000 },
        }),
      }),
    );
    ridge.frustumCulled = false;
    ridge.renderOrder = -9;
    far.push(ridge);
  }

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
  const margin = kind === 'city' ? 420 : 520;
  const sizeX = maxx - minx + margin * 2,
    sizeZ = maxz - minz + margin * 2;
  // Height-field resolution (phase 7 budget: Medium 88 cells per side).
  const res = kind === 'city' ? 2 : quality.level === 'verylow' ? 48 : quality.level === 'low' ? 72 : quality.level === 'medium' ? 88 : 112;
  const terrain = new T.PlaneGeometry(sizeX, sizeZ, res, res);
  terrain.rotateX(-Math.PI / 2);
  terrain.translate((minx + maxx) / 2, 0, (minz + maxz) / 2);
  const tp = terrain.getAttribute('position') as T.BufferAttribute;
  for (let v = 0; v < tp.count; v++) {
    const x = tp.getX(v),
      z = tp.getZ(v);
    let y = heightAt(x, z);
    if (kind !== 'city') {
      // The grid is far too coarse for the road's edge: near the road it sinks away under the verge strips below.
      const n = nearest(track, x, z);
      const edge = track.width[n.i]! / 2 + track.shape.shoulder;
      y -= track.tunnel[n.i] ? 20 * (1 - smooth(edge + 5, edge + 20, n.d)) : 5 * (1 - smooth(edge + VERGE * 0.55, edge + VERGE * 1.1, n.d));
    }
    tp.setY(v, y);
  }
  terrain.computeVertexNormals();
  const land =
    kind === 'city'
      ? new T.MeshBasicMaterial({ color: new T.Color(0.012, 0.011, 0.018) })
      : new T.ShaderMaterial({
          vertexShader: TERRAIN_VERT,
          fragmentShader: TERRAIN_FRAG,
          uniforms: withScene(scene, {
            groundMap: { value: assets.textures.ground! },
            rockMap: { value: assets.textures.rock! },
            sandMap: { value: assets.textures.sand! },
            groundTint: { value: kind === 'coast' ? new T.Color(1.5, 1.25, 0.8) : new T.Color(0.4, 0.43, 0.4) },
            rockTint: { value: kind === 'coast' ? new T.Color(1.9, 1.6, 1.25) : new T.Color(1.55, 1.55, 1.5) },
            sandTint: { value: kind === 'coast' ? new T.Color(1.35, 1.2, 0.95) : new T.Color(1, 1, 1) },
            kind: { value: kind === 'coast' ? 1 : 2 },
          }),
        });
  ground.push(add(terrain, land));
  if (kind !== 'city') ground.push(add(vergeGeometry(track, heightAt), land));

  if (kind === 'coast') {
    const sea = new T.PlaneGeometry(sizeX * 4, sizeZ * 4, 1, 1);
    sea.rotateX(-Math.PI / 2);
    sea.translate((minx + maxx) / 2, -1.2, (minz + maxz) / 2);
    add(
      sea,
      new T.ShaderMaterial({
        vertexShader: TERRAIN_VERT,
        fragmentShader: SEA_FRAG,
        uniforms: withScene(scene, { deep: { value: new T.Color(0.012, 0.05, 0.075) }, horizon: { value: rgb(look.skyHorizon) }, fogC: { value: rgb(look.fog) }, sky: { value: assets.sky } }),
      }),
    );
  }

  // ---------- Placement helpers ----------
  const density = quality.propDensity;
  /** Free spot test: no road (with its barrier) within `r` metres, and not in the grandstand (trackDressing.ts). */
  const clearOfRoad = (x: number, z: number, r: number) => {
    const n = nearest(track, x, z);
    return n.d > track.width[n.i]! / 2 + track.shape.shoulder + r && !inStand(track, n.i, n.d, r);
  };
  const taken: { x: number; z: number; r: number }[] = [];
  const free = (x: number, z: number, r: number) => taken.every((t) => (t.x - x) ** 2 + (t.z - z) ** 2 > (t.r + r) ** 2);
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
  const q = new T.Quaternion(),
    v3 = new T.Vector3(),
    sc = new T.Vector3();
  const up = new T.Vector3(0, 1, 0);
  const place = (x: number, y: number, z: number, yaw: number, s: number) => new T.Matrix4().compose(v3.set(x, y, z), q.setFromAxisAngle(up, yaw), sc.setScalar(s));
  /** Yaw that turns a model's front (+z) towards the road from `side`. */
  const facing = (yaw: number, side: number) => yaw + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
  const bounds = { minx, maxx, minz, maxz };

  /** Instances of a real model, one draw call per chunk. */
  const props = (name: string, list: readonly T.Matrix4[], glow = 1, cells = 1, tint = kind === 'coast' ? 0.62 : name === 'cliff' ? 0.5 : 0.8): void => {
    const p = assets.props[name];
    if (!p || !list.length) return;
    const mat = solidMaterial(scene, { map: p.colour, lit: p.lights, glow, tint, twoSided: name === 'cliff' });
    own.push(mat);
    // On an old phone corners cost more than calls: smaller pieces, so that what is behind the car or in the haze is not worked out.
    for (const mesh of chunkedInstances(p.geometry, mat, list, bounds, quality.post || list.length < 5 ? cells : Math.max(3, cells))) {
      group.add(mesh);
      ground.push(mesh);
    }
  };

  if (kind === 'city') {
    // Named towers first (they are what you see from far away), then blocks with facades on both sides, two rows deep.
    const towers: Record<string, T.Matrix4[]> = { glass: [], office: [], deco: [], hongkong: [], cyber: [], corner: [] };
    const radius: Record<string, number> = { glass: 30, office: 33, deco: 20, hongkong: 18, cyber: 17, corner: 15 };
    const put = (name: string, x: number, z: number, yaw: number, s: number) => {
      const r = radius[name]! * s;
      if (!clearOfRoad(x, z, r * 0.8) || !free(x, z, r * 0.8)) return;
      taken.push({ x, z, r: r * 0.8 });
      towers[name]!.push(place(x, -0.05, z, yaw, s));
    };
    const order = ['cyber', 'corner', 'hongkong', 'corner', 'office', 'cyber', 'corner', 'glass', 'hongkong', 'deco'];
    along(58, (s, i, side, k) => {
      if (hash01(k * 2.3) > 0.35 + 0.65 * density) return;
      const name = order[k % order.length]!;
      const p = sideOf(i, side, radius[name]! * 0.8 + 34);
      put(name, p.x, p.z, facing(p.yaw, side) + (name === 'corner' ? 0 : Math.round(hash01(k) * 3) * (Math.PI / 2)), 1);
    });
    for (const [name, list] of Object.entries(towers)) props(name, list, name === 'cyber' ? 4.5 : 3.6, 2, 0.5);

    const blocks: T.Matrix4[][] = FACADE_TILE.map(() => []);
    const signs: { m: T.Matrix4; cell: readonly [number, number, number, number] }[] = [];
    const solid = (list: T.Matrix4[], x: number, y: number, z: number, yaw: number, w: number, h: number, d: number) => list.push(new T.Matrix4().compose(v3.set(x, y, z), q.setFromAxisAngle(up, yaw), sc.set(w, h, d)));
    // The skyline: tall plain blocks further out, all around (seen from 200 m and more).
    const cx = (minx + maxx) / 2,
      cz = (minz + maxz) / 2;
    const skyline = Math.round(20 + 50 * density);
    for (let k = 0; k < skyline; k++) {
      const a = (k / skyline) * Math.PI * 2 + hash01(k * 3.3) * 0.2,
        r = 250 + 210 * hash01(k * 7.7);
      const x = cx + Math.cos(a) * r * 1.15,
        z = cz + Math.sin(a) * r,
        w = 22 + 20 * hash01(k * 2.1),
        h = 90 + 150 * hash01(k * 1.9) ** 1.7,
        yaw = hash01(k) * 3;
      if (!clearOfRoad(x, z, 30) || !free(x, z, w * 0.7)) continue;
      taken.push({ x, z, r: w * 0.7 });
      const list = blocks[[0, 1, 4, 5][k % 4]!]!;
      solid(list, x, -0.05, z, yaw, w, h, w * 0.85);
      solid(list, x, h - 0.05, z, yaw, w * 0.66, 12 + 26 * hash01(k * 4.7), w * 0.56);
      if (k % 3 === 0) solid(list, x, h + 20, z, yaw, 2.2, 40, 2.2);
    }
    along(17, (s, i, side, k) => {
      if (hash01(k * 3.1) > 0.25 + 0.75 * density) return;
      for (const row of [0, 1]) {
        const w = 13 + 15 * hash01(k + row * 91),
          d = 13 + 13 * hash01(k * 1.7 + row * 33);
        const off = 5 + d / 2 + row * 36 + 4 * hash01(k * 2.9 + row);
        const p = sideOf(i, side, off);
        const r = Math.hypot(w, d) / 2;
        if (!clearOfRoad(p.x, p.z, r + 1) || !free(p.x, p.z, r * 0.82)) continue;
        taken.push({ x: p.x, z: p.z, r: r * 0.82 });
        const h = (row ? 48 : 20) + (row ? 80 : 46) * Math.pow(hash01(k * 5.3 + row * 7), 1.6);
        const f = Math.floor(hash01(k * 8.9 + row * 3) * FACADE_TILE.length) % FACADE_TILE.length;
        const list = blocks[f]!;
        // Podium, tower with a set-back, plant room: three simple boxes read as a building.
        const pod = 7 + 5 * hash01(k * 6.1);
        solid(list, p.x, -0.05, p.z, p.yaw, d, pod, w);
        const inset = 0.72 + 0.2 * hash01(k * 2.2 + row);
        solid(list, p.x, pod - 0.05, p.z, p.yaw, d * inset, h - pod, w * inset);
        if (h > 40) solid(list, p.x, h - 0.05, p.z, p.yaw, d * inset * 0.62, 6 + 9 * hash01(k * 3.9), w * inset * 0.62);
        if (row === 0 && hash01(k * 7.7) < 0.72) {
          const wide = hash01(k * 4.1) < 0.45;
          const n = Math.floor(hash01(k * 8.3) * 8) % 8;
          const cell: readonly [number, number, number, number] = wide ? [0, n / 8, 0.5, 1 / 8] : [0.5 + (n % 4) / 8, n < 4 ? 0 : 0.5, 1 / 8, 0.5];
          const base = 3.4 + 2.6 * hash01(k * 1.1);
          if (wide) {
            const face = sideOf(i, side, off - d / 2 - 0.22);
            signs.push({ m: new T.Matrix4().compose(new T.Vector3(face.x, pod * 0.8, face.z), new T.Quaternion().setFromAxisAngle(up, facing(p.yaw, side)), new T.Vector3(Math.min(w * 0.8, base * 3.4), Math.min(w * 0.2, base * 0.85), 1)), cell });
          } else {
            // Upright signs stick out over the pavement and face the cars.
            const face = sideOf(i, side, off - d / 2 - base * 0.42);
            signs.push({ m: new T.Matrix4().compose(new T.Vector3(face.x + track.tx[i]! * w * 0.3, 6.5 + base * 1.7, face.z + track.tz[i]! * w * 0.3), new T.Quaternion().setFromAxisAngle(up, p.yaw + Math.PI), new T.Vector3(base * 0.8, base * 3.2, 1)), cell });
          }
        }
      }
    });
    const bgeo = new T.BoxGeometry(1, 1, 1);
    bgeo.translate(0, 0.5, 0);
    own.push(bgeo);
    blocks.forEach((list, f) => {
      const tex = assets.textures[`facade${f}`];
      if (!list.length || !tex) return;
      const mat = new T.ShaderMaterial({ vertexShader: FACADE_VERT, fragmentShader: FACADE_FRAG, uniforms: withScene(scene, { facade: { value: tex }, tile: { value: FACADE_TILE[f]! }, horizon: { value: rgb(look.skyHorizon) } }) });
      own.push(mat);
      const mesh = new T.InstancedMesh(bgeo, mat, list.length);
      list.forEach((m, k) => mesh.setMatrixAt(k, m));
      mesh.computeBoundingSphere();
      group.add(mesh);
    });
    if (signs.length && assets.textures.signs) {
      const sgeo = new T.PlaneGeometry(1, 1);
      sgeo.setAttribute('cell', new T.InstancedBufferAttribute(new Float32Array(signs.flatMap((x) => x.cell)), 4));
      const mat = new T.ShaderMaterial({ vertexShader: SIGN_VERT, fragmentShader: SIGN_FRAG, side: T.DoubleSide, uniforms: withScene(scene, { atlas: { value: assets.textures.signs }, power: { value: 3.2 } }) });
      own.push(sgeo, mat);
      const mesh = new T.InstancedMesh(sgeo, mat, signs.length);
      signs.forEach((x, k) => mesh.setMatrixAt(k, x.m));
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  }

  // ---------- Street lamps: a real model, a glow at the head (its light on the road is in the road shader) ----------
  const lamps = lampRow(look);
  if (lamps) {
    const poles: T.Matrix4[] = [];
    const heads: T.Vector3[] = [];
    for (let k = 0; k < lampCount(lamps, track); k++) {
      const l = lampAt(lamps, track, k);
      const i = Math.floor(l.s / track.spacing) % track.n;
      if (track.tunnel[i]) continue;
      const p = sideOf(i, l.side, 1.6);
      const h = sideOf(i, l.side, -lamps.reach);
      const y = track.y[i]!;
      poles.push(place(p.x, y - 0.1, p.z, facing(p.yaw, l.side), 1));
      heads.push(new T.Vector3(h.x, y + lamps.height - 0.15, h.z));
    }
    props('lamp', poles, 1, 2, look.night ? 0.5 : 0.8);
    const g = new T.PlaneGeometry(1, 1);
    const tint = look.night ? new T.Color(2.2, 1.45, 0.8) : new T.Color(1.3, 0.85, 0.5);
    const mat = new T.ShaderMaterial({ vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG, transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { tint: { value: tint }, fogDensity: scene.fogDensity! } });
    own.push(g, mat);
    const mesh = new T.InstancedMesh(g, mat, Math.max(1, heads.length));
    const size = look.night ? 5.2 : 2.6;
    heads.forEach((p, k) => mesh.setMatrixAt(k, new T.Matrix4().makeScale(size, size, size).setPosition(p)));
    mesh.count = heads.length;
    mesh.computeBoundingSphere();
    mesh.renderOrder = 2;
    group.add(mesh);
  }

  // ---------- Houses, rocks, boats ----------
  const onLand = (name: string, step: number, gap: number, r: number, chance: number, seed: number, minY: number, scale = 1, turn = 0, glow = 1.5, cells = 1) => {
    const list: T.Matrix4[] = [];
    along(step, (s, i, side, k) => {
      if (hash01(k * 3.7 + seed) > chance * (0.4 + 0.6 * density) || track.bridge[i] || track.tunnel[i]) return;
      const p = sideOf(i, side, gap + r + 14 * hash01(k * 1.9 + seed));
      if (!clearOfRoad(p.x, p.z, r + 1) || !free(p.x, p.z, r)) return;
      // The lowest corner decides, so that nothing floats on a slope.
      let y = Infinity,
        top = -Infinity;
      for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]] as const) {
        const hh = heightAt(p.x + dx * 0.7, p.z + dz * 0.7);
        y = Math.min(y, hh);
        top = Math.max(top, hh);
      }
      if (y < minY || top - y > 7) return;
      taken.push({ x: p.x, z: p.z, r });
      list.push(place(p.x, y - 0.25, p.z, facing(p.yaw, side) + turn + (hash01(k * 5.1 + seed) - 0.5) * 0.3, scale));
    });
    props(name, list, glow, cells);
  };
  if (kind === 'coast') {
    onLand('hotel', 96, 44, 15, 0.7, 1, -0.4, 1, 0, 1.4);
    onLand('apartment', 120, 40, 18, 0.75, 2, -0.4, 1, 0, 1.2);
    onLand('glassoffice', 170, 12, 19, 0.7, 3, -0.4, 1, 0, 1.3);
    onLand('villa', 40, 6, 9, 0.85, 4, -0.5);
    onLand('cliffhouse', 88, 8, 15, 0.7, 5, -0.5, 1.1);
    // The lighthouse stands off the bridge, yachts on the water around it.
    const bridge: number[] = [];
    for (let i = 0; i < track.n; i += 6) if (track.bridge[i]) bridge.push(i);
    const mid = bridge[Math.floor(bridge.length / 2)];
    const boats: T.Matrix4[] = [];
    if (mid !== undefined) {
      const p = sideOf(mid, 1, 90);
      const side = clearOfRoad(p.x, p.z, 40) ? 1 : -1;
      const l = sideOf(mid, side, 90);
      props('lighthouse', [place(l.x, Math.max(-2.6, heightAt(l.x, l.z) - 1), l.z, facing(l.yaw, side), 1.35)]);
      taken.push({ x: l.x, z: l.z, r: 26 });
    }
    for (let k = 0; k < 60 && boats.length < 12; k++) {
      const x = minx - 160 + (maxx - minx + 320) * hash01(k * 3.9),
        z = minz - 160 + (maxz - minz + 320) * hash01(k * 7.1);
      if (heightAt(x, z) > -1.9 || !clearOfRoad(x, z, 26) || !free(x, z, 22)) continue;
      taken.push({ x, z, r: 22 });
      boats.push(place(x, -2.3, z, hash01(k) * 6.28, 1 + 0.5 * hash01(k * 2)));
    }
    props('yacht', boats);
  } else if (kind === 'mountain') {
    onLand('chalet', 60, 7, 9, 0.62, 1, -100, 1.15);
    onLand('aframe', 52, 6, 6, 0.6, 2, -100, 1.1);
    onLand('cliff', 15, 1.5, 5, 0.7, 3, -100, 1.05, 0, 1, 2);
  }

  // ---------- Trees: palms on the coast, firs on the mountain ----------
  if (kind !== 'city') {
    const kinds: T.Matrix4[][] = [[], []];
    along(kind === 'coast' ? 15 : 7.5, (s, i, side, k) => {
      if (hash01(k * 1.3) > density) return;
      for (let r = 0; r < (kind === 'mountain' ? 4 : 2); r++) {
        // On the coast the first row is an avenue: regular, right behind the rail.
        const avenue = kind === 'coast' && r === 0;
        const off = avenue ? 3.2 : 4 + 60 * Math.pow(hash01(k * 2.7 + r * 17), 1.4) + r * 9;
        const p = sideOf(i, side, off);
        const jx = p.x + (avenue ? 0 : (hash01(k + r * 5.1) - 0.5) * 8),
          jz = p.z + (avenue ? 0 : (hash01(k * 0.7 + r * 3.3) - 0.5) * 8);
        if (!clearOfRoad(jx, jz, 2.2) || !free(jx, jz, 1.5)) continue;
        const y = heightAt(jx, jz);
        if (kind === 'coast' && y < -0.8) continue; // not in the sea
        kinds[hash01(k * 9.7 + r * 1.3) < 0.55 ? 0 : 1]!.push(place(jx, y - 0.25, jz, hash01(k * 4.4 + r) * Math.PI, 0.78 + 0.5 * hash01(k * 9.1 + r)));
      }
    });
    kinds.forEach((list, t) => {
      const tex = assets.textures[`tree${t + 1}`];
      if (!list.length || !tex) return;
      const geo = kind === 'coast' ? crossedCards(6.2, 11.8, 3) : t === 0 ? crossedCards(8.6, 17, 3) : crossedCards(6, 11, 3);
      const mat = new T.ShaderMaterial({
        vertexShader: TREE_VERT,
        fragmentShader: TREE_FRAG,
        side: T.DoubleSide,
        uniforms: withScene(scene, { leaves: { value: tex }, tint: { value: kind === 'coast' ? new T.Color(0.95, 0.72, 0.6) : new T.Color(1.5, 1.6, 1.4) }, sway: { value: kind === 'coast' ? 0.35 : 0.12 } }),
      });
      own.push(geo, mat);
      for (const mesh of chunkedInstances(geo, mat, list, bounds, PROP_CELLS)) group.add(mesh);
    });
  }

  return {
    group,
    sky,
    ground,
    heightAt,
    update: (_time, camera) => {
      for (const o of far) o.position.copy(camera.position);
    },
    dispose: () => {
      group.traverse((o) => {
        if ((o as T.InstancedMesh).isInstancedMesh) (o as T.InstancedMesh).dispose();
      });
      for (const o of own) o.dispose();
    },
  };
}
