import * as T from 'three';

import { gridSlot } from '../engine/race';
import type { TrackDef } from '../engine/tracks';
import { pointAt, type Track } from '../engine/trackGeometry';
import type { RacingAssets } from './assets';
import { box, colored, merge, rgb, type RGB } from './materials';
import { OUTPUT_GLSL, SCENE_GLSL, SHADOW_FRAG_PARS, SHADOW_VERT, SHADOW_VERT_PARS, solidMaterial, withScene, type SceneUniforms } from './shading';

/**
 * Road surface, curbs, run-off, barriers, tunnels, bridge piers, the finish gantry and the grid boxes, all built from the
 * track's resampled centre line. The road is one draw call: real asphalt (colour + normal map) with worn markings, tar patches and
 * tyre marks drawn from (s, lat), lit by the sun (with shadows), the street lamps and the followed car's headlights. At night the
 * wet asphalt mirrors the city (`mirror.ts`). Barriers are extruded profiles: concrete with an LED strip in the city, a steel
 * guard rail on posts elsewhere. Draw calls: road 1, barriers 1, structures 1 (+ tunnel lights 1).
 */

/** What the road mirrors at night: the reflected picture, its projection and how strong it is (0 = no mirror pass). */
export interface MirrorUniforms {
  mirrorMap: { value: T.Texture | null };
  mirrorMatrix: { value: T.Matrix4 };
  mirrorOn: { value: number };
}

export interface TrackMeshes {
  group: T.Group;
  /** Meshes that lie on the ground: the mirror pass leaves them out. */
  ground: T.Object3D[];
  dispose(): void;
}

/** Cross-section of the road: lateral offsets (m) of the vertices across, given the half width and the barrier distance. */
function across(hw: number, barrier: number): number[] {
  return [-barrier, -hw - 0.9, -hw, 0, hw, hw + 0.9, barrier];
}
const COLS = 7;

const ROAD_VERT = `attribute float lat; attribute float sAlong; attribute float halfWidth; attribute float cover; varying float vCover;
varying float vLat; varying float vS; varying float vHw; varying vec3 vWorld;
${SHADOW_VERT_PARS}
void main(){ vLat = lat; vS = sAlong; vHw = halfWidth; vCover = cover;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0); vWorld = worldPosition.xyz;
  ${SHADOW_VERT}
  gl_Position = projectionMatrix * viewMatrix * worldPosition; }`;

const ROAD_FRAG = `${SHADOW_FRAG_PARS}
uniform vec3 asphalt; uniform vec3 runoff; uniform vec3 horizon; uniform float wet; uniform float trackLength; uniform float kind;
uniform sampler2D asphaltMap; uniform sampler2D runoffMap;
uniform sampler2D mirrorMap; uniform mat4 mirrorMatrix; uniform float mirrorOn;
varying float vLat; varying float vS; varying float vHw; varying vec3 vWorld; varying float vCover;
${SCENE_GLSL}
void main(){
  float a = abs(vLat);
  vec3 V = cameraPosition - vWorld; float dist = length(V); V /= dist;
  // Asphalt at two sizes, so that the picture does not repeat visibly.
  vec3 t1 = texture2D(asphaltMap, vWorld.xz / 2.6).rgb;
  vec3 t2 = texture2D(asphaltMap, vWorld.zx / 9.7).rgb;
  float macro = vnoise(vWorld.xz * 0.045) * 0.6 + vnoise(vWorld.xz * 0.21) * 0.4;
  float grain = t1.r * 1.25 + t2.r * 0.75;
  vec3 c = asphalt * grain * (0.72 + 0.5 * macro);
  float rough = 0.8;
  // Repaired strips with tar edges.
  float cell = floor(vS / 21.0); float h = hash12(vec2(cell, 11.0));
  float pw = 1.7 + 1.5 * hash12(vec2(cell, 5.0)); float pc = (h - 0.5) * vHw * 1.2;
  float px = abs(vLat - pc) - pw; float ps = abs(mod(vS, 21.0) - 10.5) - (4.0 + 5.0 * hash12(vec2(cell, 2.0)));
  float patchD = max(px, ps); float has = step(0.45, hash12(vec2(cell, 31.0)));
  c *= 1.0 - has * 0.22 * smoothstep(0.05, -0.05, patchD);
  c *= 1.0 - has * 0.5 * smoothstep(0.07, 0.02, abs(patchD));
  // Tyre-darkened lines and stray rubber.
  float rub = exp(-pow((a - vHw * 0.42) / 0.95, 2.0)) + 0.6 * exp(-pow((a - vHw * 0.42 - 1.7) / 0.5, 2.0));
  c *= 1.0 - 0.3 * rub * (0.6 + 0.4 * vnoise(vec2(vS * 0.05, vLat * 1.5)));
  // Markings, worn where the stones stick out.
  float worn = smoothstep(0.16, 0.42, grain * 0.5 + 0.14 * macro);
  float dash = step(fract(vS / 12.0), 0.42) * (1.0 - smoothstep(0.07, 0.1, a));
  float edge = smoothstep(vHw - 0.5, vHw - 0.47, a) * (1.0 - smoothstep(vHw - 0.33, vHw - 0.3, a));
  float line = max(dash, edge) * worn;
  c = mix(c, vec3(0.72, 0.72, 0.68), line * 0.92); rough = mix(rough, 0.55, line);
  // Curb: red / white blocks with a bevel at each joint.
  float curb = smoothstep(vHw - 0.02, vHw + 0.02, a) * (1.0 - smoothstep(vHw + 0.86, vHw + 0.9, a));
  float block = fract(vS / 1.6);
  vec3 curbC = mod(floor(vS / 1.6), 2.0) < 1.0 ? vec3(0.62, 0.03, 0.025) : vec3(0.78, 0.77, 0.74);
  curbC *= (0.62 + 0.5 * grain * 0.5 + 0.2 * macro) * (0.65 + 0.35 * smoothstep(0.0, 0.05, min(block, 1.0 - block))) * (0.8 + 0.35 * smoothstep(vHw, vHw + 0.9, a));
  c = mix(c, curbC, curb); rough = mix(rough, 0.6, curb);
  // Run-off beyond the curb.
  float off = smoothstep(vHw + 0.88, vHw + 0.93, a);
  vec3 ro = texture2D(runoffMap, vWorld.xz / 3.4).rgb * runoff * (0.75 + 0.5 * macro);
  float grime = smoothstep(vHw + 1.6, vHw + 0.9, a) * 0.35;
  c = mix(c, ro * (1.0 - grime), off); rough = mix(rough, 0.9, off);
  // What the wind and the wheels bring onto the road: sand, red dust, wet leaves; thickest at the edges.
  if (kind > 0.5) { float drift = smoothstep(0.45, 0.8, vnoise(vec2(vS * 0.06, vLat * 0.35)) * 0.6 + vnoise(vec2(vS * 0.5, vLat * 1.4)) * 0.25 + 0.42 * smoothstep(vHw * 0.55, vHw + 1.5, a)); vec3 dirt = kind < 1.5 ? vec3(0.42, 0.34, 0.24) : kind < 2.5 ? vec3(0.13, 0.11, 0.06) : kind < 3.5 ? vec3(0.36, 0.17, 0.10) : vec3(0.55, 0.38, 0.23); c = mix(c, dirt * (0.7 + 0.5 * macro), drift * (kind > 3.5 ? 0.72 : 0.45)); }
  // Start / finish: chequered band at s = 0.
  float sw = min(vS, trackLength - vS);
  if (sw < 1.6 && a < vHw) { float chk = mod(floor(vLat / 0.8) + floor(vS / 0.8), 2.0); c = mix(vec3(0.03), vec3(0.85), chk) * (0.6 + 0.4 * worn); }

  // Wetness: a film everywhere, standing water in the low spots.
  float puddle = smoothstep(0.5, 0.72, vnoise(vWorld.xz * vec2(0.13, 0.13)) * 0.62 + vnoise(vWorld.xz * 0.47) * 0.38);
  float film = wet * (1.0 - 0.45 * off) * (0.35 + 0.65 * puddle) * (1.0 - 0.45 * curb);
  c *= 1.0 - 0.45 * film;
  float bump = mix(0.55, 0.12, film);
  float fadeN = exp(-dist * 0.03);
  vec2 nxy = (t1.gb - 0.5) * 2.0 * bump * fadeN;
  vec3 n = normalize(vec3(nxy.x, 1.0, nxy.y));

  float shade = getShadowMask() * (1.0 - vCover);
  // Under the crowns of the forest: moving spots of sun, denser towards the edges.
  if (kind > 1.5 && kind < 2.5) { float leaf = vnoise(vWorld.xz * 0.33 + clock * 0.05) * 0.55 + vnoise(vWorld.xz * 1.15 - clock * 0.09) * 0.45; shade *= mix(1.0, smoothstep(0.36, 0.62, leaf + 0.10), 0.72 * smoothstep(0.36, 0.52, vnoise(vec2(vS * 0.022, 3.0)) + 0.16 * a / vHw)); }
  vec3 lamps = lampLight(vS, vLat, 0.0, vHw);
  // Tunnels: daylight stops at the mouth, a lamp every 12 m on both sides instead.
  float tl = 0.35 + 0.65 * pow(0.5 + 0.5 * cos(vS * 0.5236), 2.0);
  vec3 light = skyAmbient(n) * (1.0 - 0.82 * vCover) + sunColor * max(dot(n, sunDir), 0.0) * shade + lamps + beamLight(vWorld) + vCover * tl * vec3(1.5, 0.98, 0.52);
  vec3 col = c * light;
  // Sheen: the sky at grazing angles, the sun's glitter, the lamps' long streaks on wet ground.
  float f = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 5.0);
  float dry = 0.25 * (1.0 - rough);
  vec3 H = normalize(V + sunDir);
  float gloss = mix(38.0, 260.0, film);
  col += sunColor * pow(max(dot(n, H), 0.0), gloss) * shade * (0.05 + 0.5 * film + 0.35 * pow(1.0 - max(dot(V, H), 0.0), 5.0)) * (1.0 - off * 0.7);
  float refl = (1.0 - 0.8 * vCover) * clamp(film * (0.10 + 0.9 * f) + (dry + 0.12 * (1.0 - night)) * f, 0.0, 1.0);
  vec3 env = horizon * (0.5 + 0.5 * vnoise(vec2(vS * 0.03, vLat * 0.15)));
  if (mirrorOn > 0.5) {
    vec4 q = mirrorMatrix * vec4(vWorld, 1.0);
    vec2 uv = q.xy / q.w + nxy * vec2(0.10, 0.16);
    // Rough water stretches lights towards the viewer: a few samples along the vertical.
    float stretch = mix(0.075, 0.016, puddle);
    vec3 m = vec3(0.0); float jit = hash12(gl_FragCoord.xy) - 0.5;
    for (int i = 0; i < 5; i++) { float o = (float(i) - 2.0 + jit) * 0.5; m += texture2D(mirrorMap, uv + vec2(nxy.x * 0.05 * o, o * stretch)).rgb; }
    env = m * 0.2;
    refl = clamp(film * (0.20 + 0.8 * f) * 1.25, 0.0, 1.0);
  } else if (night > 0.5) {
    // Without a mirror pass: soft neon streaks.
    float lane = floor(vS / 37.0); vec3 neon = mix(vec3(1.0, 0.1, 0.6), vec3(0.1, 0.7, 1.0), hash12(vec2(lane, 3.0)));
    env += neon * exp(-pow((a - vHw * (0.25 + 0.6 * hash12(vec2(lane, 7.0)))) / 1.4, 2.0)) * smoothstep(0.0, 1.0, 1.0 - abs(fract(vS / 37.0) - 0.5) * 2.0);
  }
  col = mix(col, env, refl);
  gl_FragColor = vec4(applyFog(col, dist), 1.0);
  ${OUTPUT_GLSL}
}`;

/** How far inside a tunnel point `i` of the lap is: 0 outside, rising to 1 over the first 14 m. */
export function tunnelCover(track: Track, i: number): number {
  if (!track.tunnel[i]) return 0;
  const reach = Math.max(1, Math.round(14 / track.spacing));
  for (let k = 1; k <= reach; k++) if (!track.tunnel[(i + k) % track.n] || !track.tunnel[(i - k + track.n) % track.n]) return k / reach;
  return 1;
}

const WALL_VERT = `attribute float sAlong; attribute float part; attribute float up; attribute float lat; attribute float halfWidth;
varying float vS; varying float vPart; varying float vUp; varying float vLat; varying float vHw; varying vec3 vWorld; varying vec3 vN;
void main(){ vS = sAlong; vPart = part; vUp = up; vLat = lat; vHw = halfWidth; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
/** Parts: 0 concrete, 1 LED strip (night) / painted band (day), 2 galvanised steel, 3 dark post. */
const WALL_FRAG = `uniform vec3 stripeA; uniform vec3 stripeB; uniform sampler2D concreteMap; uniform vec3 horizon;
varying float vS; varying float vPart; varying float vUp; varying float vLat; varying float vHw; varying vec3 vWorld; varying vec3 vN;
${SCENE_GLSL}
void main(){
  vec3 n = normalize(vN); vec3 V = cameraPosition - vWorld; float dist = length(V); V /= dist;
  if (dot(n, V) < 0.0) n = -n;
  vec3 tex = texture2D(concreteMap, vec2(vS / 3.0, vUp / 3.0)).rgb;
  float joint = smoothstep(0.0, 0.02, abs(fract(vS / 4.0) - 0.5) * 4.0 * 0.5);
  float streaks = vnoise(vec2(vS * 2.3, vUp * 0.5));
  vec3 c = tex * mix(2.1, 1.25, night) * (0.7 + 0.4 * streaks) * (0.45 + 0.55 * joint) * (0.55 + 0.45 * smoothstep(0.0, 0.45, vUp));
  float gloss = 0.0;
  if (vPart > 1.5) {
    c = vec3(0.42, 0.44, 0.46) * (0.78 + 0.3 * vnoise(vec2(vS * 0.7, vUp * 9.0))) * (0.75 + 0.25 * smoothstep(0.0, 0.03, abs(fract(vS / 4.0) - 0.5)));
    gloss = 1.0;
    if (vPart > 2.5) { c = vec3(0.16, 0.165, 0.17); gloss = 0.3; }
  }
  // Red / white reflectors on the rail and the concrete.
  float refK = step(abs(fract(vS / 8.0) - 0.5), 0.012) * step(abs(vUp - 0.62), 0.05) * step(vPart, 2.5);
  vec3 light = skyAmbient(n) + sunColor * max(dot(n, sunDir), 0.0) + lampLight(vS, vLat, vUp, vHw) * (0.55 + 0.45 * max(n.y, 0.0)) + beamLight(vWorld) * 0.8;
  vec3 col = c * light;
  vec3 R = reflect(-V, n);
  col += gloss * (horizon * smoothstep(-0.2, 0.3, R.y) * 0.22 + sunColor * pow(max(dot(R, sunDir), 0.0), 24.0) * 0.4);
  col += refK * vec3(1.0, 0.25, 0.08) * (0.25 + 2.5 * beamLight(vWorld).g);
  float band = step(0.5, vPart) * (1.0 - step(1.5, vPart));
  vec3 led = mix(stripeA, stripeB, smoothstep(0.35, 0.65, 0.5 + 0.5 * sin(vS * 0.013)));
  float pulse = smoothstep(0.75, 1.0, sin(vS * 0.045 - clock * 5.0));
  col = mix(col, led * (1.5 + 2.2 * pulse), band * night);
  // The strip's glow on the concrete under it.
  col += led * night * (1.0 - band) * step(vPart, 0.5) * exp(-abs(vUp - 0.95) * 5.0) * 0.35;
  float chev = step(0.5, fract((vS + vUp * 1.5) / 3.0));
  col = mix(col, mix(vec3(0.62, 0.03, 0.02), vec3(0.8), chev) * light * 0.8, band * (1.0 - night));
  gl_FragColor = vec4(applyFog(col, dist), 1.0);
  ${OUTPUT_GLSL}
}`;

/** Barrier cross-sections: (away from the road, up, part) from the foot at the road side over the top to the back. */
const JERSEY: readonly (readonly [number, number, number])[] = [
  [0, 0, 0], [0.03, 0.1, 0], [0.2, 0.36, 0], [0.27, 0.88, 0], [0.27, 0.95, 1], [0.31, 0.99, 0], [0.5, 0.99, 0], [0.72, 0, 0],
];
const RAIL: readonly (readonly [number, number, number])[] = [
  [0.1, 0.44, 2], [0.02, 0.5, 2], [0.02, 0.55, 2], [0.09, 0.61, 2], [0.02, 0.67, 2], [0.02, 0.72, 2], [0.1, 0.78, 2],
];

export function buildTrackMeshes(def: TrackDef, track: Track, assets: RacingAssets, scene: SceneUniforms, mirror: MirrorUniforms, shadows: boolean, inside: { value: number }, groundAt: (x: number, z: number) => number): TrackMeshes {
  const look = def.look;
  const group = new T.Group();
  const n = track.n;
  const rows = n + 1;
  const sh = track.shape;
  const city = look.night;
  /** The motorway of the mega city stands on legs all the way. */
  const raised = look.kind === 'neo';

  // ---------- Road ribbon ----------
  const pos = new Float32Array(rows * COLS * 3);
  const lat = new Float32Array(rows * COLS);
  const sA = new Float32Array(rows * COLS);
  const hwA = new Float32Array(rows * COLS);
  const coverA = new Float32Array(rows * COLS);
  for (let r = 0; r < rows; r++) {
    const i = r % n;
    const hw = track.width[i]! / 2;
    const offs = across(hw, hw + sh.shoulder + 0.1);
    const tx = track.tx[i]!,
      tz = track.tz[i]!;
    for (let k = 0; k < COLS; k++) {
      const o = offs[k]!;
      const v = r * COLS + k;
      pos[v * 3] = track.x[i]! - tz * o;
      pos[v * 3 + 1] = track.y[i]! + track.bank[i]! * o + 0.02;
      pos[v * 3 + 2] = track.z[i]! + tx * o;
      lat[v] = o;
      sA[v] = r * track.spacing;
      hwA[v] = hw;
      coverA[v] = tunnelCover(track, i);
    }
  }
  const idx: number[] = [];
  for (let r = 0; r < n; r++) {
    for (let k = 0; k < COLS - 1; k++) {
      const a = r * COLS + k,
        b = a + 1,
        c = a + COLS,
        d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const road = new T.BufferGeometry();
  road.setAttribute('position', new T.BufferAttribute(pos, 3));
  road.setAttribute('lat', new T.BufferAttribute(lat, 1));
  road.setAttribute('sAlong', new T.BufferAttribute(sA, 1));
  road.setAttribute('halfWidth', new T.BufferAttribute(hwA, 1));
  road.setAttribute('cover', new T.BufferAttribute(coverA, 1));
  road.setIndex(idx);
  road.computeBoundingSphere();
  const runoff: RGB = { city: [0.5, 0.5, 0.55], neo: [0.4, 0.42, 0.52], coast: [1.15, 1.05, 0.9], forest: [1.1, 1.1, 0.98], canyon: [1.35, 1.0, 0.82], desert: [1.5, 1.2, 0.9] }[look.kind] as [number, number, number];
  const roadMat = new T.ShaderMaterial({
    vertexShader: ROAD_VERT,
    fragmentShader: ROAD_FRAG,
    lights: true,
    uniforms: withScene(
      scene,
      {
        asphalt: { value: rgb(look.asphalt) },
        runoff: { value: rgb(runoff) },
        horizon: { value: rgb(look.skyHorizon) },
        wet: { value: look.wet },
        kind: { value: { city: 0, neo: 0, coast: 1, forest: 2, canyon: 3, desert: 4 }[look.kind] },
        trackLength: { value: track.length },
        asphaltMap: { value: assets.textures.asphalt! },
        runoffMap: { value: look.kind === 'coast' ? assets.textures.sand! : assets.textures.concrete! },
        ...mirror,
      },
      true,
    ),
  });
  const roadMesh = new T.Mesh(road, roadMat);
  roadMesh.receiveShadow = shadows;
  group.add(roadMesh);

  // ---------- Barriers (both sides) ----------
  const wp: number[] = [];
  const wn: number[] = [];
  const ws: number[] = [];
  const wpart: number[] = [];
  const wup: number[] = [];
  const wlat: number[] = [];
  const whw: number[] = [];
  const wi: number[] = [];
  const vert = (i: number, r: number, side: number, out: number, up: number, no: number, nu: number, part: number) => {
    const o = side * (track.width[i]! / 2 + sh.shoulder + out);
    wp.push(track.x[i]! - track.tz[i]! * o, track.y[i]! + track.bank[i]! * o + up, track.z[i]! + track.tx[i]! * o);
    // (no, nu): normal in the cross-section, `no` pointing away from the road.
    wn.push(-track.tz[i]! * side * no, nu, track.tx[i]! * side * no);
    ws.push(r * track.spacing);
    wpart.push(part);
    wup.push(up);
    wlat.push(o);
    whw.push(track.width[i]! / 2);
  };
  const extrude = (profile: readonly (readonly [number, number, number])[], from: number, to: number, side: number) => {
    for (let p = 0; p < profile.length - 1; p++) {
      const [o0, u0, part] = profile[p]!,
        [o1, u1] = profile[p + 1]!;
      const len = Math.hypot(o1 - o0, u1 - u0);
      const no = -(u1 - u0) / len,
        nu = (o1 - o0) / len;
      const base = ws.length;
      for (let r = from; r <= to; r++) {
        vert(r % n, r, side, o0, u0, no, nu, part);
        vert(r % n, r, side, o1, u1, no, nu, part);
      }
      for (let r = 0; r < to - from; r++) {
        const a = base + r * 2;
        wi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
  };
  for (const side of [-1, 1]) {
    if (city) {
      extrude(JERSEY, 0, n, side);
      if (raised) extrude([[0.72, 0, 0], [0.95, -0.35, 0], [0.95, -1.5, 0], [-1.6, -2.3, 0]], 0, n, side);
    }
    else {
      extrude(RAIL, 0, n, side);
      // A low concrete foot, and the outer face down to below the ground where the road is raised.
      extrude([[0, 0, 0], [0.02, 0.14, 0], [0.42, 0.14, 0], [0.46, -0.6, 0], [0.5, -2.4, 0]], 0, n, side);
      const step = Math.max(1, Math.round(4 / track.spacing));
      for (let r = 0; r < n; r += step) {
        const i = r % n;
        const base = ws.length;
        const w = 0.09 / track.spacing;
        for (const [o, dz] of [[0.12, -1], [0.12, 1], [0.26, 1], [0.26, -1]] as const) {
          for (const up of [0.1, 0.74]) {
            vert(i, r, side, o, up, o < 0.2 ? -1 : 1, 0.2, 3);
            wp[wp.length - 3]! += track.tx[i]! * dz * w * track.spacing;
            wp[wp.length - 1]! += track.tz[i]! * dz * w * track.spacing;
          }
        }
        for (let q = 0; q < 4; q++) {
          const a = base + q * 2,
            b = base + ((q + 1) % 4) * 2;
          wi.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
    }
  }
  const walls = new T.BufferGeometry();
  walls.setAttribute('position', new T.Float32BufferAttribute(wp, 3));
  walls.setAttribute('normal', new T.Float32BufferAttribute(wn, 3));
  walls.setAttribute('sAlong', new T.Float32BufferAttribute(ws, 1));
  walls.setAttribute('part', new T.Float32BufferAttribute(wpart, 1));
  walls.setAttribute('up', new T.Float32BufferAttribute(wup, 1));
  walls.setAttribute('lat', new T.Float32BufferAttribute(wlat, 1));
  walls.setAttribute('halfWidth', new T.Float32BufferAttribute(whw, 1));
  walls.setIndex(wi);
  walls.computeBoundingSphere();
  const wallMat = new T.ShaderMaterial({
    vertexShader: WALL_VERT,
    fragmentShader: WALL_FRAG,
    side: T.DoubleSide,
    uniforms: withScene(scene, {
      concreteMap: { value: assets.textures.concrete! },
      horizon: { value: rgb(look.skyHorizon) },
      stripeA: { value: new T.Color(1.0, 0.08, 0.55) },
      stripeB: { value: new T.Color(0.05, 0.62, 1.0) },
    }),
  });
  group.add(new T.Mesh(walls, wallMat));

  // ---------- Structures: tunnels, bridge piers, finish gantry, grid boxes (one vertex-coloured mesh) ----------
  const parts: T.BufferGeometry[] = [];
  const flat: T.BufferGeometry[] = [];
  /** What hangs under a raised road (never in its mirror). */
  const under: T.BufferGeometry[] = [];
  const glow: T.BufferGeometry[] = [];
  const concrete: RGB = { city: [0.42, 0.42, 0.44], neo: [0.2, 0.21, 0.3], coast: [0.5, 0.48, 0.44], forest: [0.36, 0.34, 0.31], canyon: [0.5, 0.31, 0.22], desert: [0.55, 0.43, 0.31] }[look.kind] as [number, number, number];
  for (let i = 0; i < n; i += 2) {
    const p = pointAt(track, i * track.spacing);
    const yaw = Math.atan2(p.tx, p.tz);
    const half = p.width / 2 + sh.shoulder + 0.7;
    if (track.tunnel[i]) {
      // Arch of slabs + side walls; light strips along both shoulders of the ceiling.
      const segs = 10;
      for (let k = 0; k < segs; k++) {
        const a0 = (k / segs) * Math.PI,
          a1 = ((k + 1) / segs) * Math.PI;
        const am = (a0 + a1) / 2;
        const rx = half,
          ry = 6.5;
        const cx = Math.cos(am) * rx,
          cy = Math.sin(am) * ry + 1.2;
        const len = Math.hypot((Math.cos(a1) - Math.cos(a0)) * rx, (Math.sin(a1) - Math.sin(a0)) * ry);
        const slab = new T.BoxGeometry(len + 0.1, 0.5, track.spacing * 2 + 0.05);
        slab.rotateZ(Math.atan2((Math.sin(a1) - Math.sin(a0)) * ry, (Math.cos(a1) - Math.cos(a0)) * rx));
        slab.translate(cx, p.y + cy, 0);
        slab.rotateY(yaw);
        slab.translate(p.x, 0, p.z);
        parts.push(colorize(slab, concrete, (i % 12 === 0 ? 0.36 : 0.52) + 0.05 * (k % 2)));
      }
      for (const side of [-1, 1]) {
        const wall = new T.BoxGeometry(0.5, 1.4, track.spacing * 2 + 0.05);
        wall.translate(side * half, p.y + 0.7, 0);
        wall.rotateY(yaw);
        wall.translate(p.x, 0, p.z);
        parts.push(colorize(wall, [0.62, 0.6, 0.56], 0.8));
        if (i % 6 === 0) {
          const lamp = new T.BoxGeometry(0.34, 0.1, 3.4);
          lamp.rotateZ(side * -0.6);
          lamp.translate(side * half * 0.62, p.y + 6.05, 0);
          lamp.rotateY(yaw);
          lamp.translate(p.x, 0, p.z);
          glow.push(colorize(lamp, raised ? (side > 0 ? [0.6, 2.6, 4.4] : [3.8, 0.8, 3.2]) : [4.2, 3.0, 1.6], 1));
        }
      }
    }
    // Tunnel mouth: a stone portal with a lit rim.
    const before = track.tunnel[(i - 2 + track.n) % track.n],
      after = track.tunnel[(i + 2) % track.n];
    if (track.tunnel[i] && (!before || !after)) {
      const shape = new T.Shape();
      const w = half + 9,
        top = 12;
      shape.moveTo(-w, -3).lineTo(w, -3).lineTo(w, top - 3).lineTo(w - 4, top).lineTo(-w + 4, top).lineTo(-w, top - 3).closePath();
      const arch = (r: number) => {
        const path = new T.Path();
        path.moveTo(-half * r, -3);
        for (let k = 0; k <= 18; k++) {
          const t = Math.PI - (k / 18) * Math.PI;
          path.lineTo(Math.cos(t) * half * r, Math.sin(t) * 6.5 * r + 1.2);
        }
        path.lineTo(half * r, -3);
        return path;
      };
      shape.holes.push(arch(0.985));
      const put = (g: T.BufferGeometry) => g.rotateY(yaw).translate(p.x, p.y, p.z);
      const face = new T.ExtrudeGeometry(shape, { depth: 1.6, bevelEnabled: false, curveSegments: 4 }).translate(0, 0, -0.8);
      parts.push(colorize(put(face), concrete, 0.95));
      const out = before ? 0.86 : -0.86;
      for (let k = 0; k < 18; k++) {
        const t0 = Math.PI - (k / 18) * Math.PI,
          t1 = Math.PI - ((k + 1) / 18) * Math.PI;
        const x0 = Math.cos(t0) * half * 1.02, y0 = Math.sin(t0) * 6.63 + 1.2, x1 = Math.cos(t1) * half * 1.02, y1 = Math.sin(t1) * 6.63 + 1.2;
        const bar = new T.BoxGeometry(Math.hypot(x1 - x0, y1 - y0), 0.12, 0.12).rotateZ(Math.atan2(y1 - y0, x1 - x0)).translate((x0 + x1) / 2, (y0 + y1) / 2, out);
        glow.push(colorize(put(bar), [3.6, 2.4, 1.2], 1));
      }
    }
    if (raised && i % 18 === 0) {
      // Legs of the motorway: two slanted pillars under a cross beam with a line of light.
      for (const side of [-1, 1]) under.push(colorize(new T.BoxGeometry(1.7, p.y - 1.6, 2.4).translate(side * p.width * 0.27, (p.y - 1.6) / 2, 0).rotateY(yaw).translate(p.x, 0, p.z), concrete, 0.9));
      under.push(colorize(new T.BoxGeometry(half * 1.7, 1.5, 2.8).translate(0, p.y - 2.4, 0).rotateY(yaw).translate(p.x, 0, p.z), concrete, 0.8));
      under.push(colorize(new T.BoxGeometry(half * 1.72, 0.14, 2.9).translate(0, p.y - 3.0, 0).rotateY(yaw).translate(p.x, 0, p.z), i % 36 ? [0.3, 4, 7] : [6, 0.6, 4.6], 1));
    }
    if (raised && i % 6 === 0) under.push(colorize(new T.BoxGeometry(half * 2, 0.5, track.spacing * 6 + 1.5).translate(0, p.y - 1.25, 0).rotateY(yaw).translate(p.x, 0, p.z), concrete, 0.6));
    if (track.bridge[i] && i % 10 === 0) {
      for (const side of [-1, 1]) {
        const gx = p.x - p.tz * side * (p.width / 2 - 1),
          gz = p.z + p.tx * side * (p.width / 2 - 1);
        const h = Math.max(4, p.y - groundAt(gx, gz) + 3);
        const pier = new T.CylinderGeometry(0.8, 1.0, h, 10, 1, true);
        pier.translate(side * (p.width / 2 - 1), p.y - h / 2 - 0.3, 0);
        pier.rotateY(yaw);
        pier.translate(p.x, 0, p.z);
        parts.push(colorize(pier, concrete, 0.8));
      }
    }
    if (track.bridge[i] && i % 2 === 0) {
      // The deck in short pieces that follow the slope.
      const q = pointAt(track, (i + 2) * track.spacing);
      const deck = new T.BoxGeometry(half * 2, 0.7, track.spacing * 2 + 0.3);
      deck.rotateX(-Math.atan2(q.y - p.y, track.spacing * 2));
      deck.translate(0, p.y - 0.62, 0);
      deck.rotateY(yaw);
      deck.translate(p.x, 0, p.z);
      parts.push(colorize(deck, concrete, 0.7));
    }
  }
  // Finish gantry over the line: truss legs and beam, a light bar, chequered faces.
  {
    const p = pointAt(track, 0);
    const yaw = Math.atan2(p.tx, p.tz);
    const half = p.width / 2 + sh.shoulder + 1.1;
    const steel: RGB = [0.11, 0.115, 0.13];
    const pieces: T.BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      for (const [dx, dz] of [[-0.35, -0.35], [0.35, -0.35], [0.35, 0.35], [-0.35, 0.35]] as const) pieces.push(box(0.12, 8, 0.12, side * half + dx, p.y + 4, dz, steel));
      for (let y = 0; y < 8; y++) pieces.push(box(0.06, 1.2, 0.06, side * half, p.y + y + 0.5, 0.35, steel, 0, 0), box(0.74, 0.06, 0.74, side * half, p.y + y, 0, steel));
    }
    pieces.push(box(half * 2 + 1, 1.7, 0.55, 0, p.y + 7.2, 0, [0.02, 0.02, 0.025]));
    const cells = 22;
    for (let k = 0; k < cells; k++) {
      for (let r = 0; r < 2; r++) {
        const c: RGB = (k + r) % 2 ? [0.92, 0.92, 0.92] : [0.02, 0.02, 0.02];
        pieces.push(box(((half * 2) / cells) * 0.99, 0.42, 0.6, -half + ((k + 0.5) * half * 2) / cells, p.y + 6.6 + r * 0.42, 0, c));
      }
    }
    const lights = [box(half * 2 + 1, 0.09, 0.62, 0, p.y + 8.06, 0, city ? [0.4, 3.2, 5] : [3.2, 3.2, 3.4]), box(half * 2 + 1, 0.09, 0.62, 0, p.y + 6.32, 0, city ? [5, 0.5, 2.6] : [4, 0.4, 0.3])];
    for (const g of pieces) {
      g.rotateY(yaw);
      g.translate(p.x, 0, p.z);
      parts.push(g);
    }
    for (const g of lights) {
      g.rotateY(yaw);
      g.translate(p.x, 0, p.z);
      glow.push(g);
    }
  }
  // Grid boxes (white outlines) for 8 cars.
  for (let slot = 0; slot < 8; slot++) {
    const g = gridSlot(track, slot);
    const p = pointAt(track, g.s);
    const yaw = Math.atan2(p.tx, p.tz);
    const lines = [box(2.3, 0.02, 0.18, 0, 0, 2.6, [0.7, 0.7, 0.68]), box(0.15, 0.02, 1.6, 1.1, 0, 1.9, [0.7, 0.7, 0.68]), box(0.15, 0.02, 1.6, -1.1, 0, 1.9, [0.7, 0.7, 0.68])];
    for (const l of lines) {
      l.translate(-g.lat, 0, 0); // car-local +x is left; lat is metres to the right
      l.rotateY(yaw);
      l.translate(p.x, p.y + p.bank * g.lat + 0.035, p.z);
      flat.push(l);
    }
  }
  const structMat = solidMaterial(scene, { inside, tint: 0.62 });
  const glowMat = new T.MeshBasicMaterial({ vertexColors: true });
  if (parts.length) group.add(new T.Mesh(merge(parts), structMat));
  const flatMesh = new T.Mesh(merge(flat), structMat);
  group.add(flatMesh);
  const lying = [roadMesh, flatMesh];
  if (under.length) {
    const m = new T.Mesh(merge(under), structMat);
    group.add(m);
    lying.push(m);
  }
  if (glow.length) group.add(new T.Mesh(merge(glow), glowMat));

  return {
    group,
    ground: lying,
    dispose: () => {
      group.traverse((o) => (o as T.Mesh).geometry?.dispose());
      for (const m of [roadMat, wallMat, structMat, glowMat]) m.dispose();
    },
  };
}

/** Vertex colour with a brightness factor (fake ambient occlusion between slabs). */
function colorize(g: T.BufferGeometry, c: RGB, k: number): T.BufferGeometry {
  return colored(g, [c[0] * k, c[1] * k, c[2] * k]);
}
