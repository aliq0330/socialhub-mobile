import * as T from 'three';

import { clamp, smooth } from '../../engine/math';
import type { QualityProfile } from '../../engine/quality';
import type { TrackLook } from '../../engine/tracks';
import type { Track } from '../../engine/trackGeometry';
import { SKY_SCALE } from '../assets';
import { rgb } from '../materials';
import { OUTPUT_GLSL, SCENE_GLSL, withScene, type SceneUniforms } from '../shading';
import type { Land, WaterSpec } from './ground';

/** The large surfaces of a world: sky, land, water, streets and squares, and what falls or drifts through the air. */

const SKY_VERT = `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
/** Sky picture: sqrt encoded; the row of elevation e is 1 - sqrt(e / 90 degrees), the horizon has the most points (tools/racing/build_sky.py). */
export const SKY_LOOKUP = `vec3 skyAt(vec3 d){ float el = asin(clamp(d.y, 0.0, 1.0)) / 1.5707963; vec3 t = textureLod(sky, vec2(atan(d.z, d.x) * 0.15915494 + 0.5, clamp(1.0 - sqrt(el), 0.001, 0.998)), 0.0).rgb; return t * t * ${SKY_SCALE.toFixed(1)}; }`;
const SKY_FRAG = `uniform sampler2D sky; uniform vec3 sunTint; uniform float sunCore; uniform float veil; uniform vec3 cloudTint; uniform float gloom;
varying vec3 vDir;
${SCENE_GLSL}
${SKY_LOOKUP}
void main(){
  vec3 d = normalize(vDir); vec3 c = skyAt(d); float h = max(d.y, 0.0);
  float sd = max(dot(d, sunDir), 0.0);
  c += sunTint * (pow(sd, 1800.0) * 14.0 + pow(sd, 90.0) * 0.8 + pow(sd, 10.0) * 0.12) * sunCore * smoothstep(0.02, 0.12, d.y);
  // Clouds that really move, under the photographed ones.
  vec2 uv = d.xz / (h + 0.22) * 0.9; float cl = vnoise(uv * 1.6 + clock * 0.012) * 0.5 + vnoise(uv * 3.9 - clock * 0.009) * 0.3 + vnoise(uv * 8.7 + clock * 0.016) * 0.2;
  cl = smoothstep(0.62 - veil * 0.4, 0.95 - veil * 0.3, cl) * smoothstep(0.14, 0.42, h) * (0.3 + 0.7 * veil);
  c = mix(c, cloudTint * (0.75 + 0.5 * vnoise(uv * 2.2)) * (1.0 + pow(sd, 6.0)), cl);
  c = mix(c, fogColor * (0.7 + 0.3 * h), gloom * (1.0 - 0.55 * h)); c += flash * vec3(0.5, 0.55, 0.8) * (0.4 + cl);
  if (night > 0.5) { vec2 cell = d.xz / max(0.15, d.y) * 170.0; vec2 id = floor(cell); c += step(0.9965, hash12(id)) * smoothstep(0.45, 0.05, length(fract(cell) - 0.5)) * smoothstep(0.25, 0.6, h) * (0.6 + 0.4 * sin(clock * 2.5 + id.x)) * vec3(0.7, 0.8, 1.0) * (1.0 - cl); }
  c = mix(c, fogColor, (1.0 - smoothstep(-0.01, 0.05, d.y)) * 0.75);
  gl_FragColor = vec4(c, 1.0);
  ${OUTPUT_GLSL}
}`;
export function buildSky(look: TrackLook, scene: SceneUniforms, sky: T.Texture, weather: { veil: number; gloom: number }): { mesh: T.Mesh; dispose(): void } {
  const geo = new T.SphereGeometry(100, 32, 18);
  const mat = new T.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: T.BackSide,
    depthWrite: false,
    uniforms: withScene(scene, {
      sky: { value: sky },
      sunTint: { value: rgb(look.sunColor) },
      sunCore: { value: look.night ? 0 : 1 - weather.gloom },
      veil: { value: weather.veil },
      gloom: { value: weather.gloom },
      cloudTint: { value: look.night ? rgb(look.fog).multiplyScalar(1.6) : rgb(look.skyHorizon).lerp(new T.Color(1, 1, 1), 0.35).multiplyScalar(0.85) },
    }),
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, dispose: () => { geo.dispose(); mat.dispose(); } };
}

const TERRAIN_VERT = `varying vec3 vWorld; varying vec3 vN; void main(){ vN = normalize(normal); vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const TERRAIN_FRAG = `uniform sampler2D groundMap; uniform sampler2D rockMap; uniform sampler2D sandMap; uniform vec3 groundTint; uniform vec3 rockTint; uniform vec3 sandTint; uniform float kind; uniform float level; uniform vec4 shoreBox;
varying vec3 vWorld; varying vec3 vN;
${SCENE_GLSL}
void main(){
  vec3 n = normalize(vN); float dist = distance(cameraPosition, vWorld); float slope = 1.0 - n.y;
  float shore = vWorld.x > shoreBox.x && vWorld.x < shoreBox.y && vWorld.z > shoreBox.z && vWorld.z < shoreBox.w ? level : -1000.0;
  float m1 = vnoise(vWorld.xz * 0.021), m2 = vnoise(vWorld.xz * 0.13), m3 = vnoise(vWorld.xz * 1.1); float nz = m1 * 0.5 + m2 * 0.35 + m3 * 0.15;
  vec3 g = mix(texture2D(groundMap, vWorld.xz / 4.6).rgb, texture2D(groundMap, vWorld.zx / 19.0).rgb, 0.45) * groundTint * (0.6 + 0.8 * nz);
  vec2 ruv = abs(n.x) > abs(n.z) ? vWorld.zy : vWorld.xy; ruv = mix(ruv, vWorld.xz, step(0.75, n.y));
  vec3 r = mix(texture2D(rockMap, ruv / 7.0).rgb, texture2D(rockMap, ruv / 31.0).rgb, 0.5) * rockTint * (0.6 + 0.8 * m2);
  vec3 s = texture2D(sandMap, vWorld.xz / 5.0).rgb * sandTint * (0.75 + 0.5 * nz); vec3 c;
  if (kind < 1.5) { // coast: beach by the water, grass above, rock where it is steep
    c = mix(g, r, smoothstep(0.16, 0.34, slope + (nz - 0.5) * 0.22)); c = mix(c, s, 1.0 - smoothstep(shore + 1.3, shore + 3.2, vWorld.y + (nz - 0.5) * 2.4)); c *= 1.0 - 0.42 * smoothstep(shore + 0.55, shore + 0.1, vWorld.y);
  } else if (kind < 2.5) { // forest: moss and grass, carpets of leaves, mossy rock
    c = mix(g, s, smoothstep(0.46, 0.66, vnoise(vWorld.xz * 0.055 + 7.0) * 0.6 + m2 * 0.4)); c = mix(c, r, smoothstep(0.17, 0.36, slope + (nz - 0.5) * 0.2)); c *= 1.0 - 0.45 * smoothstep(shore + 0.9, shore + 0.1, vWorld.y);
  } else if (kind < 3.5) { // canyon: red earth, dry grass on the flats, layered walls
    c = mix(g, s, smoothstep(0.52, 0.72, nz) * 0.75); float layer = vWorld.y * 0.42 + (m2 - 0.5) * 2.2; float bandV = vnoise(vec2(floor(layer), 3.0)); float edgeL = smoothstep(0.0, 0.25, fract(layer));
    r *= mix(vec3(0.72, 0.55, 0.5), vec3(1.35, 1.12, 0.92), bandV) * (0.72 + 0.28 * edgeL); c = mix(c, r, smoothstep(0.12, 0.26, slope + (nz - 0.5) * 0.12)); c *= 1.0 - 0.4 * smoothstep(shore + 1.2, shore + 0.2, vWorld.y);
  } else { // desert: rippled dunes, red sand in the hollows, table rock
    float rip = sin((vWorld.x * 0.8 + vWorld.z * 0.35 + vnoise(vWorld.xz * 0.22) * 5.0) * 3.6) * exp(-dist * 0.018); c = mix(g, s * 1.15, smoothstep(0.55, 0.8, m1) * 0.5) * (1.0 + 0.13 * rip);
    float layer = vWorld.y * 0.3 + (m2 - 0.5) * 1.6; r *= mix(vec3(0.8, 0.68, 0.6), vec3(1.2, 1.05, 0.92), vnoise(vec2(floor(layer), 9.0))) * (0.75 + 0.25 * smoothstep(0.0, 0.25, fract(layer)));
    c = mix(c, r, smoothstep(0.26, 0.42, slope + (nz - 0.5) * 0.08)); c = mix(c, vec3(0.16, 0.2, 0.08) * (0.6 + m3), smoothstep(shore + 3.4, shore + 1.2, vWorld.y) * smoothstep(0.3, 0.6, nz) * step(-900.0, shore)); c *= 1.0 - 0.4 * smoothstep(shore + 0.7, shore + 0.1, vWorld.y);
  }
  vec3 light = skyAmbient(n) + sunColor * max(dot(n, sunDir), 0.0) + beamLight(vWorld) * 0.6;
  // Clouds throw slow shadows.
  light *= 1.0 - 0.28 * smoothstep(0.52, 0.72, vnoise(vWorld.xz * 0.006 + clock * 0.012)) * (1.0 - night);
  gl_FragColor = vec4(applyFog(c * light, dist), 1.0);
  ${OUTPUT_GLSL}
}`;
const TINTS = {
  coast: [[1.35, 1.35, 0.85], [1.9, 1.65, 1.35], [2.1, 1.85, 1.5]],
  forest: [[0.36, 0.5, 0.24], [0.72, 0.8, 0.62], [0.72, 0.62, 0.5]],
  canyon: [[1.35, 0.95, 0.75], [1.5, 1.05, 0.9], [0.8, 0.6, 0.38]],
  desert: [[1.45, 1.05, 0.68], [1.45, 1.1, 0.85], [1.6, 1.1, 0.75]],
} as const;

/** Width of the finely modelled strips beside the road (m). */
const VERGE = 26;
/** The ground right behind the barriers: two strips that follow the road, fine enough for banks and slopes. */
function vergeGeometry(track: Track, land: Land): T.BufferGeometry {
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
          lap = land.nearest(x, z);
          if (lap.d > Math.abs(o) - 0.7 || col < 2) break;
          off *= 0.8;
        }
        const inside = lap.d < track.width[lap.i]! / 2 + track.shape.shoulder + 0.5;
        const cover = track.tunnel[i] || track.tunnel[(i + step) % track.n] || track.tunnel[(i - step + track.n) % track.n] || track.tunnel[lap.i];
        pos.push(x, cover ? Math.min(track.y[i]! - 5, land.heightAt(x, z)) : land.heightAt(x, z) - (col === VERGE ? 0.6 : 0) - (inside ? 0.3 : 0), z);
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


/** The land as tiles (what is behind the car is skipped), and the finely modelled strips beside the road. */
export function buildLand(look: TrackLook, track: Track, land: Land, quality: QualityProfile, textures: Record<string, T.Texture>, scene: SceneUniforms, own: { dispose(): void }[]): T.Mesh[] {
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
  const out: T.Mesh[] = [];
  const margin = 560;
  if (look.kind === 'city' || look.kind === 'neo') {
    const g = new T.PlaneGeometry(maxx - minx + margin * 4, maxz - minz + margin * 4).rotateX(-Math.PI / 2).translate((minx + maxx) / 2, -0.25, (minz + maxz) / 2);
    const mat = new T.ShaderMaterial({ vertexShader: TERRAIN_VERT, fragmentShader: CITY_FLOOR, uniforms: withScene(scene, { neo: { value: look.kind === 'neo' ? 1 : 0 } }) });
    own.push(g, mat);
    return [new T.Mesh(g, mat)];
  }
  const t = TINTS[look.kind];
  const wet = land.water[0];
  const mat = new T.ShaderMaterial({
    vertexShader: TERRAIN_VERT,
    fragmentShader: TERRAIN_FRAG,
    uniforms: withScene(scene, {
      groundMap: { value: textures.ground! }, rockMap: { value: textures.rock! }, sandMap: { value: textures.sand! },
      groundTint: { value: rgb(t[0]) }, rockTint: { value: rgb(t[1]) }, sandTint: { value: rgb(t[2]) },
      kind: { value: { coast: 1, forest: 2, canyon: 3, desert: 4 }[look.kind] }, level: { value: wet?.level ?? -1000 }, shoreBox: { value: wet ? new T.Vector4(wet.minx, wet.maxx, wet.minz, wet.maxz) : new T.Vector4() },
    }),
  });
  own.push(mat);
  const tiles = 5;
  const per = { verylow: 9, low: 14, medium: 19, high: 26, ultra: 34 }[quality.level];
  const res = tiles * per;
  const x0 = minx - margin,
    z0 = minz - margin,
    dx = (maxx - minx + margin * 2) / res,
    dz = (maxz - minz + margin * 2) / res;
  const row = res + 1;
  const h = new Float32Array(row * row);
  for (let a = 0; a < row; a++) {
    for (let b = 0; b < row; b++) {
      const x = x0 + b * dx,
        z = z0 + a * dz;
      let y = land.heightAt(x, z);
      // The grid is far too coarse for the road's edge: near the road it sinks away under the strips below.
      const n = land.nearest(x, z);
      const edge = track.width[n.i]! / 2 + track.shape.shoulder;
      y -= track.tunnel[n.i] ? 20 * (1 - smooth(edge + 5, edge + 20, n.d)) : 5 * (1 - smooth(edge + VERGE * 0.55, edge + VERGE * 1.1, n.d));
      h[a * row + b] = y;
    }
  }
  const at = (a: number, b: number) => h[Math.min(res, Math.max(0, a)) * row + Math.min(res, Math.max(0, b))]!;
  for (let ta = 0; ta < tiles; ta++) {
    for (let tb = 0; tb < tiles; tb++) {
      const pos = new Float32Array((per + 1) ** 2 * 3),
        nor = new Float32Array((per + 1) ** 2 * 3);
      const idx: number[] = [];
      let v = 0;
      for (let a = 0; a <= per; a++) {
        for (let b = 0; b <= per; b++) {
          const ga = ta * per + a,
            gb = tb * per + b;
          pos[v] = x0 + gb * dx;
          pos[v + 1] = at(ga, gb);
          pos[v + 2] = z0 + ga * dz;
          const nx = (at(ga, gb - 1) - at(ga, gb + 1)) / (2 * dx),
            nz = (at(ga - 1, gb) - at(ga + 1, gb)) / (2 * dz),
            l = Math.hypot(nx, 1, nz);
          nor[v] = nx / l;
          nor[v + 1] = 1 / l;
          nor[v + 2] = nz / l;
          v += 3;
          if (a < per && b < per) {
            const i = a * (per + 1) + b;
            idx.push(i, i + per + 1, i + 1, i + 1, i + per + 1, i + per + 2);
          }
        }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3));
      g.setAttribute('normal', new T.BufferAttribute(nor, 3));
      g.setIndex(idx);
      own.push(g);
      out.push(new T.Mesh(g, mat));
    }
  }
  const g = vergeGeometry(track, land);
  own.push(g);
  out.push(new T.Mesh(g, mat));
  return out;
}
/** The floor of the night cities: dark roofs and yards, in the mega city the lit grid of the streets far below. */
const CITY_FLOOR = `uniform float neo; varying vec3 vWorld; varying vec3 vN;
${SCENE_GLSL}
void main(){
  float dist = distance(cameraPosition, vWorld); vec3 c = vec3(0.012, 0.011, 0.018) * (0.7 + 0.6 * vnoise(vWorld.xz * 0.2));
  if (neo > 0.5) {
    vec2 g = vWorld.xz / vec2(62.0, 74.0); vec2 q = abs(fract(g) - 0.5); vec2 m = q * vec2(62.0, 74.0); float st = max(smoothstep(7.0, 6.4, m.x), smoothstep(7.0, 6.4, m.y));
    vec3 street = vec3(0.02, 0.022, 0.035) + vec3(0.25, 0.4, 0.8) * (smoothstep(0.35, 0.0, abs(m.x - 6.2)) + smoothstep(0.35, 0.0, abs(m.y - 6.2))) * 0.8;
    float carX = step(0.82, hash12(vec2(floor(vWorld.z / 9.0 - clock * 1.6), floor(g.x)))) * smoothstep(1.1, 0.4, abs(m.x - 2.4)); float carZ = step(0.82, hash12(vec2(floor(vWorld.x / 9.0 + clock * 1.6), floor(g.y)))) * smoothstep(1.1, 0.4, abs(m.y - 2.4));
    street += carX * vec3(1.6, 1.4, 1.1) + carZ * vec3(1.7, 0.12, 0.08); vec3 roofC = vec3(0.012, 0.012, 0.022) + step(0.93, hash12(floor(vWorld.xz / 3.0))) * vec3(0.3, 0.22, 0.12); c = mix(roofC, street, st);
  }
  gl_FragColor = vec4(applyFog(c + beamLight(vWorld) * 0.02, dist), 1.0);
  ${OUTPUT_GLSL}
}`;

const WATER_VERT = `attribute float depth; varying vec3 vWorld; varying float vDepth; void main(){ vDepth = depth; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const WATER_FRAG = `uniform vec3 deep; uniform vec3 shallow; uniform sampler2D sky; uniform vec2 flow; uniform float swell;
varying vec3 vWorld; varying float vDepth;
${SCENE_GLSL}
${SKY_LOOKUP}
void main(){
  vec2 p = vWorld.xz - flow * clock; vec3 V = cameraPosition - vWorld; float dist = length(V); V /= dist; float fade = 1.0 / (1.0 + dist * 0.006);
  vec2 g = vec2(vnoise(p * 0.11 + vec2(clock * 0.35, 0.0)) - vnoise(p * 0.11 + vec2(clock * 0.35 + 0.6, 0.0)), vnoise(p.yx * 0.13 + vec2(clock * 0.3, 4.0)) - vnoise(p.yx * 0.13 + vec2(clock * 0.3 + 0.6, 4.0))) * 0.42;
  g += (vec2(vnoise(p * 0.55 - clock * 0.8), vnoise(p.yx * 0.6 + clock * 0.7 + 9.0)) - 0.5) * 0.34 * fade;
  g += (vec2(vnoise(p * 2.1 + clock * 1.3), vnoise(p.yx * 2.3 - clock * 1.1)) - 0.5) * 0.2 * fade * fade;
  vec3 n = normalize(vec3(g.x * swell, 1.0, g.y * swell)); float f = 0.03 + 0.97 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  vec3 R = reflect(-V, n); R.y = abs(R.y); vec3 L = normalize(R);
  vec3 body = mix(shallow, deep, smoothstep(0.3, 7.5, vDepth + g.x * 2.0)) * (0.35 + skyLight + sunColor * 0.12);
  body += shallow * 0.35 * pow(vnoise(p * 0.9 + g * 3.0), 3.0) * (1.0 - smoothstep(0.0, 4.0, vDepth));
  vec3 c = mix(body, skyAt(L), clamp(f, 0.0, 1.0));
  c += sunColor * (pow(max(dot(L, sunDir), 0.0), 700.0) * 3.0 + pow(max(dot(L, sunDir), 0.0), 40.0) * 0.12);
  // Foam: a line that breathes at the shore, broken crests on a river.
  float edge = 0.55 + 0.4 * sin(clock * 0.8 + vnoise(vWorld.xz * 0.05) * 9.0); float lace = vnoise(p * 1.7 + g * 2.0) * 0.6 + vnoise(p * 4.1) * 0.4;
  float foam = smoothstep(edge + 0.35, edge - 0.1, vDepth) * smoothstep(0.42, 0.66, lace) * 0.8 + smoothstep(0.4, 0.0, vDepth) * 0.45 + length(flow) * 0.10 * smoothstep(0.62, 0.8, vnoise(p * vec2(0.9, 0.35)));
  c = mix(c, (skyLight * 0.8 + sunColor * 0.3), clamp(foam, 0.0, 0.85) * exp(-dist * 0.003));
  gl_FragColor = vec4(applyFog(c, dist * 0.8), 1.0);
  ${OUTPUT_GLSL}
}`;
export function buildWater(spec: WaterSpec, look: TrackLook, land: Land, quality: QualityProfile, sky: T.Texture, scene: SceneUniforms, own: { dispose(): void }[]): T.Mesh {
  const n = quality.level === 'verylow' ? 36 : quality.level === 'low' ? 52 : 84;
  const cx = (spec.minx + spec.maxx) / 2,
    cz = (spec.minz + spec.maxz) / 2;
  const power = spec.kind === 'sea' ? 2.1 : 1; // small meshes near the road, large ones at the horizon
  const pos: number[] = [],
    depth: number[] = [],
    idx: number[] = [];
  const warp = (k: number, half: number) => {
    const u = (k / n) * 2 - 1;
    return Math.sign(u) * Math.abs(u) ** power * half;
  };
  for (let a = 0; a <= n; a++) {
    for (let b = 0; b <= n; b++) {
      const x = cx + warp(b, (spec.maxx - spec.minx) / 2),
        z = cz + warp(a, (spec.maxz - spec.minz) / 2);
      pos.push(x, spec.level, z);
      depth.push(clamp(spec.level - land.heightAt(x, z), -4, 12));
      if (a < n && b < n) {
        const i = a * (n + 1) + b;
        idx.push(i, i + n + 1, i + 1, i + 1, i + n + 1, i + n + 2);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('depth', new T.Float32BufferAttribute(depth, 1));
  g.setIndex(idx);
  const colours = { sea: [[0.004, 0.075, 0.11], [0.06, 0.42, 0.40]], lake: look.kind === 'desert' ? [[0.01, 0.10, 0.10], [0.08, 0.30, 0.24]] : [[0.01, 0.045, 0.05], [0.06, 0.16, 0.12]], river: [[0.03, 0.12, 0.12], [0.20, 0.30, 0.24]] }[spec.kind] as [[number, number, number], [number, number, number]];
  const mat = new T.ShaderMaterial({
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    uniforms: withScene(scene, { deep: { value: rgb(colours[0]) }, shallow: { value: rgb(colours[1]) }, sky: { value: sky }, flow: { value: spec.kind === 'river' ? new T.Vector2(0.6, -3.2) : new T.Vector2(0, 0) }, swell: { value: spec.kind === 'lake' ? 0.45 : 1 } }),
  });
  own.push(g, mat);
  return new T.Mesh(g, mat);
}

/** Pavements, squares, promenades and side streets: ribbons that follow the road. `kind`: 0 paving, 1 street, 2 boardwalk, 3 deck of the mega city. */
export interface Ribbon {
  kind: 0 | 1 | 2 | 3;
  side: 1 | -1;
  /** From and to, metres outside the barrier. */
  from: number;
  to: number;
  /** Height above the road. */
  up: number;
  /** Where along the lap (sample -> yes). */
  where(i: number): boolean;
}
const STREET_VERT = `attribute vec4 street; varying vec4 vS; varying vec3 vWorld; void main(){ vS = street; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
/** street: metres along, metres across from the ribbon's inner edge, its width, kind. */
const STREET_FRAG = `uniform sampler2D concreteMap; uniform sampler2D asphaltMap; uniform float hwBase; varying vec4 vS; varying vec3 vWorld;
${SCENE_GLSL}
void main(){
  float dist = distance(cameraPosition, vWorld); float s = vS.x, q = vS.y, w = vS.z; vec3 c; float macro = vnoise(vWorld.xz * 0.2) * 0.6 + vnoise(vWorld.xz * 0.9) * 0.4; float gloss = 0.25;
  if (vS.w > 0.5 && vS.w < 1.5) {
    float t = texture2D(asphaltMap, vWorld.xz / 3.0).r; c = vec3(0.075, 0.075, 0.085) * (0.6 + 1.1 * t) * (0.75 + 0.5 * macro); gloss = 0.6;
    float park = smoothstep(0.08, 0.04, abs(q - 2.6)) * 0.8 + step(q, 2.6) * smoothstep(0.08, 0.04, abs(fract(s / 6.0) - 0.5) * 6.0) * 0.8; float mid = smoothstep(0.09, 0.05, abs(q - (w + 2.6) * 0.5)) * step(fract(s / 7.0), 0.45);
    float zebra = step(fract(s / 96.0) * 96.0, 3.2) * step(0.5, fract(q / 1.1)); c = mix(c, vec3(0.6), clamp(park + mid + zebra, 0.0, 1.0) * 0.7);
  } else if (vS.w > 1.5 && vS.w < 2.5) {
    float plank = fract(s / 0.32); c = mix(vec3(0.40, 0.27, 0.17), vec3(0.52, 0.37, 0.25), hash12(vec2(floor(s / 0.32), 4.0))) * (0.75 + 0.35 * vnoise(vec2(s * 3.0, q * 0.8))) * smoothstep(0.0, 0.08, min(plank, 1.0 - plank));
  } else {
    vec3 t = texture2D(concreteMap, vWorld.xz / 2.4).rgb; vec2 b = vec2(s / 1.2 + 0.5 * step(0.5, fract(q / 2.4)), q / 1.2); vec2 e = abs(fract(b) - 0.5); float joint = smoothstep(0.5, 0.475, max(e.x, e.y));
    c = t * (vS.w > 2.5 ? vec3(0.42, 0.45, 0.6) : night > 0.5 ? vec3(0.72, 0.68, 0.7) : vec3(1.45, 1.32, 1.15)) * (0.55 + 0.45 * joint) * (0.8 + 0.25 * hash12(floor(b))) * (0.75 + 0.5 * macro);
    float kerb = smoothstep(0.32, 0.26, min(q, w - q)); c = mix(c, vec3(0.5) * (0.6 + 0.4 * macro), kerb * 0.6);
    c = mix(c, vec3(0.72, 0.56, 0.1) * (0.7 + 0.3 * macro), step(vS.w, 0.5) * night * smoothstep(0.24, 0.2, abs(q - w + 0.75)));
    if (vS.w > 2.5) c += (smoothstep(0.1, 0.05, abs(q - 0.35)) * vec3(0.1, 1.4, 2.2) + smoothstep(0.1, 0.05, abs(q - w + 0.35)) * vec3(1.8, 0.2, 1.3)) * (0.5 + 0.5 * smoothstep(0.2, 1.0, sin(s * 0.12 - clock * 2.0)));
  }
  vec3 light = skyAmbient(vec3(0.0, 1.0, 0.0)) + sunColor * max(sunDir.y, 0.0) + lampLight(s, 0.0, 0.0, hwBase) * exp(-q * 0.10) * 0.5 + beamLight(vWorld) * 0.4 + night * vec3(0.62, 0.40, 0.34) * (0.35 + 0.65 * vnoise(vec2(s * 0.09, q * 0.12)));
  vec3 V = normalize(cameraPosition - vWorld); vec3 col = c * light;
  // Damp stone: the lights of the shops lie on it as long soft stains.
  float f = pow(1.0 - clamp(V.y, 0.0, 1.0), 4.0); col += night * gloss * f * mix(vec3(0.9, 0.35, 0.5), vec3(0.25, 0.55, 0.95), vnoise(vec2(s * 0.05, 7.0))) * 0.4 * smoothstep(0.35, 0.8, vnoise(vec2(s * 0.35, q * 0.05 + 3.0)));
  gl_FragColor = vec4(applyFog(col, dist), 1.0);
  ${OUTPUT_GLSL}
}`;
export function buildRibbons(list: readonly Ribbon[], track: Track, land: Land, textures: Record<string, T.Texture>, scene: SceneUniforms, own: { dispose(): void }[]): T.Mesh | null {
  const pos: number[] = [],
    st: number[] = [],
    idx: number[] = [];
  const step = 2;
  for (const r of list) {
    const off = (i: number, m: number) => r.side * (track.width[i]! / 2 + track.shape.shoulder + m);
    const ok = (i: number) => r.where(i) && ribbonFits(track, land, i, r.side, r.to);
    let open = -1;
    for (let k = 0; k <= track.n; k += step) {
      const i = k % track.n;
      if (!ok(i)) {
        open = -1;
        continue;
      }
      const base = pos.length / 3;
      const y = track.y[i]! + r.up;
      for (const [m, dy] of [[r.from, -2.5], [r.from, 0], [r.to, 0], [r.to, -2.5]] as const) {
        const o = off(i, m);
        pos.push(track.x[i]! - track.tz[i]! * o, y + dy, track.z[i]! + track.tx[i]! * o);
        st.push(i * track.spacing, m - r.from, r.to - r.from, r.kind);
      }
      if (open >= 0) for (let j = 0; j < 3; j++) {
        const a = open + j,
          b = a + 1,
          c = base + j,
          d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
      open = base;
    }
  }
  if (!idx.length) return null;
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('street', new T.Float32BufferAttribute(st, 4));
  g.setIndex(idx);
  const mat = new T.ShaderMaterial({ vertexShader: STREET_VERT, fragmentShader: STREET_FRAG, side: T.DoubleSide, uniforms: withScene(scene, { concreteMap: { value: textures.concrete! }, asphaltMap: { value: textures.asphalt! }, hwBase: { value: track.shape.width / 2 } }) });
  own.push(g, mat);
  return new T.Mesh(g, mat);
}
/** Whether a ribbon up to `to` metres outside the barrier has room here: no other piece of road, no fold on the inside of a bend. */
export function ribbonFits(track: Track, land: Land, i: number, side: number, to: number): boolean {
  const o = side * (track.width[i]! / 2 + track.shape.shoulder + to);
  const n = land.nearest(track.x[i]! - track.tz[i]! * o, track.z[i]! + track.tx[i]! * o);
  return n.d > Math.abs(o) - 1.2;
}

/** Rain, mist drops, pollen, sand: points or streaks in a box that travels with the camera (they wrap around, nothing is made or thrown away). */
export type AirKind = 'rain' | 'dust' | 'pollen' | 'spray' | 'none';
const AIR_VERT = `attribute vec3 seed; attribute float tip; uniform float clock; uniform vec3 boxSize; uniform vec3 fall; uniform float stretch; uniform float size; varying float vA; varying float vSeed;
void main(){
  vec3 p = seed * boxSize + fall * clock * (0.8 + 0.4 * fract(seed.x * 7.0)); p += vec3(sin(clock * 0.7 + seed.y * 40.0), sin(clock * 0.5 + seed.z * 50.0) * 0.4, cos(clock * 0.6 + seed.x * 60.0)) * (stretch > 0.0 ? 0.0 : 0.9);
  vec3 c = cameraPosition + vec3(-viewMatrix[0][2], 0.0, -viewMatrix[2][2]) * boxSize.x * 0.35; vec3 w = mod(p - c, boxSize) - boxSize * 0.5 + c;
  w -= normalize(fall + vec3(0.0001)) * stretch * tip; vec4 v = viewMatrix * vec4(w, 1.0); vA = smoothstep(0.5, 2.5, -v.z) * (1.0 - smoothstep(boxSize.x * 0.35, boxSize.x * 0.55, length(v.xyz))); vSeed = seed.x;
  gl_Position = projectionMatrix * v; gl_PointSize = size * (0.5 + seed.y) / max(0.4, -v.z); }`;
const AIR_FRAG = `uniform vec4 tone; varying float vA; varying float vSeed;
${SCENE_GLSL}
void main(){ float a = tone.a * vA;
#ifdef ROUND
  float d = length(gl_PointCoord - 0.5) * 2.0; a *= smoothstep(1.0, 0.2, d);
#endif
  gl_FragColor = vec4(tone.rgb * (skyLight * 0.9 + sunColor * 0.25 + night * 0.35 + beamLight(carPos + carDir * 8.0) * 0.1), a);
  ${OUTPUT_GLSL}
}`;
export function buildAir(kind: AirKind, count: number, height: number, scene: SceneUniforms, own: { dispose(): void }[]): T.Object3D | null {
  if (kind === 'none' || count <= 0) return null;
  const rain = kind === 'rain';
  const n = rain ? count : Math.round(count * 0.7);
  const seed: number[] = [],
    tip: number[] = [];
  for (let k = 0; k < n; k++) {
    const s = [(k * 0.754877666) % 1, (k * 0.569840291) % 1, (k * 0.362419) % 1];
    seed.push(...s);
    tip.push(0);
    if (rain) {
      seed.push(...s);
      tip.push(1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(tip.length * 3), 3));
  g.setAttribute('seed', new T.Float32BufferAttribute(seed, 3));
  g.setAttribute('tip', new T.Float32BufferAttribute(tip, 1));
  const o = { rain: { box: [34, 20, 34], fall: [2, -17, 1], tone: [0.75, 0.85, 1, 0.34], size: 0 }, dust: { box: [60, 14, 60], fall: [9, -0.1, 4], tone: [1.0, 0.74, 0.48, 0.34], size: height * 0.09 }, pollen: { box: [46, 16, 46], fall: [0.5, -0.18, 0.3], tone: [1.0, 0.95, 0.7, 0.55], size: height * 0.045 }, spray: { box: [60, 16, 60], fall: [1.6, 0.05, 0.7], tone: [1, 1, 1, 0.32], size: height * 0.045 } }[kind];
  const mat = new T.ShaderMaterial({
    vertexShader: AIR_VERT,
    fragmentShader: AIR_FRAG,
    defines: rain ? {} : { ROUND: '' },
    transparent: true,
    depthWrite: false,
    uniforms: withScene(scene, { boxSize: { value: new T.Vector3(...(o.box as [number, number, number])) }, fall: { value: new T.Vector3(...(o.fall as [number, number, number])) }, stretch: { value: rain ? 0.75 : 0 }, size: { value: o.size }, tone: { value: new T.Vector4(...(o.tone as [number, number, number, number])) } }),
  });
  own.push(g, mat);
  const mesh = rain ? new T.LineSegments(g, mat) : new T.Points(g, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  return mesh;
}
