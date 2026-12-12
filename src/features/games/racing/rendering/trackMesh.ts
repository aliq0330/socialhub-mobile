import * as T from 'three';

import { gridSlot } from '../engine/race';
import type { TrackDef } from '../engine/tracks';
import { pointAt, type Track } from '../engine/trackGeometry';
import { box, colored, FOG_GLSL, fogUniforms, merge, NOISE_GLSL, rgb, type RGB } from './materials';

/**
 * Road surface, curbs, run-off, barriers, tunnels, bridge piers, the finish gantry and the grid boxes, all built from the
 * track's resampled centre line. Markings, curbs and the wet look are drawn by one shader from (s, lat), so the whole road is
 * one draw call and has no texture files. Draw calls: road 1, barriers 1, structures 1 (+ tunnel lights 1 when there are tunnels).
 */

export interface TrackMeshes {
  group: T.Group;
  /** Shader clock (animated barrier lights). */
  update(time: number): void;
  dispose(): void;
}

/** Cross-section of the road: lateral offsets (m) of the 6 vertices across, given the half width and the barrier distance. */
function across(hw: number, barrier: number): number[] {
  return [-barrier, -hw - 0.9, -hw, hw, hw + 0.9, barrier];
}

const ROAD_VERT = `attribute float lat; attribute float sAlong; attribute float halfWidth;
varying float vLat; varying float vS; varying float vHw; varying vec3 vWorld;
void main(){ vLat = lat; vS = sAlong; vHw = halfWidth; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

const ROAD_FRAG = `uniform vec3 asphalt; uniform vec3 runoff; uniform vec3 horizon; uniform vec3 neonA; uniform vec3 neonB; uniform float wet; uniform float trackLength; uniform float night;
varying float vLat; varying float vS; varying float vHw; varying vec3 vWorld;
${NOISE_GLSL}
${FOG_GLSL}
void main(){
  float a = abs(vLat);
  // Asphalt: grain + patches.
  float grain = vnoise(vec2(vS, vLat) * 3.1) * 0.5 + vnoise(vec2(vS, vLat) * 0.35) * 0.5;
  vec3 c = asphalt * (0.78 + 0.45 * grain);
  // Tyre-darkened racing line in the middle of each half.
  c *= 1.0 - 0.12 * exp(-pow((a - vHw * 0.45) / 1.6, 2.0));
  // Markings: dashed centre line, solid edge lines.
  float dash = step(fract(vS / 12.0), 0.5) * (1.0 - smoothstep(0.1, 0.16, a));
  float edge = smoothstep(vHw - 0.62, vHw - 0.56, a) * (1.0 - smoothstep(vHw - 0.36, vHw - 0.3, a));
  c = mix(c, vec3(0.85), max(dash, edge) * 0.9);
  // Curb: red / white blocks between the road edge and the run-off.
  float curb = smoothstep(vHw - 0.02, vHw + 0.02, a) * (1.0 - smoothstep(vHw + 0.86, vHw + 0.9, a));
  vec3 curbC = mod(floor(vS / 2.0), 2.0) < 1.0 ? vec3(0.75, 0.04, 0.03) : vec3(0.85);
  c = mix(c, curbC, curb);
  // Run-off beyond the curb.
  float off = smoothstep(vHw + 0.88, vHw + 0.95, a);
  c = mix(c, runoff * (0.7 + 0.5 * vnoise(vec2(vS, vLat) * 0.8)), off);
  // Start / finish: chequered band at s = 0.
  float sw = min(vS, trackLength - vS);
  if (sw < 1.6 && a < vHw) { float chk = mod(floor(vLat / 0.8) + floor(vS / 0.8), 2.0); c = mix(vec3(0.03), vec3(0.92), chk); }
  // Wet look: a fresnel sky sheen plus long smeared streaks of the neon lights along the road.
  vec3 V = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - clamp(V.y, 0.0, 1.0), 4.0);
  float puddle = smoothstep(0.45, 0.75, vnoise(vec2(vS * 0.08, vLat * 0.3)));
  float wetK = wet * (1.0 - off) * (0.55 + 0.45 * puddle);
  c += horizon * fres * wetK * 0.9;
  float lane = floor(vS / 37.0);
  vec3 neon = mix(neonA, neonB, hash12(vec2(lane, 3.0)));
  float streak = exp(-pow((a - vHw * (0.25 + 0.6 * hash12(vec2(lane, 7.0)))) / 1.4, 2.0)) * smoothstep(0.0, 1.0, 1.0 - abs(fract(vS / 37.0) - 0.5) * 2.0);
  c += neon * streak * wetK * night * (0.25 + 0.75 * fres);
  gl_FragColor = vec4(applyFog(c, distance(cameraPosition, vWorld)), 1.0);
}`;

const WALL_VERT = `attribute float sAlong; attribute float part; varying float vS; varying float vPart; varying vec3 vWorld; varying vec3 vN;
void main(){ vS = sAlong; vPart = part; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const WALL_FRAG = `uniform vec3 wallColor; uniform vec3 stripeA; uniform vec3 stripeB; uniform float clock; uniform float night; uniform vec3 sunDir;
varying float vS; varying float vPart; varying vec3 vWorld; varying vec3 vN;
${NOISE_GLSL}
${FOG_GLSL}
void main(){
  float lit = 0.55 + 0.45 * max(0.0, dot(normalize(vN), normalize(sunDir)));
  vec3 c = wallColor * lit * (0.85 + 0.3 * vnoise(vec2(vS * 0.6, vWorld.y * 4.0)));
  // Chevrons / hazard stripes by day, a running light strip on top by night.
  float band = step(0.5, vPart);
  float chev = step(0.5, fract((vS + vWorld.y * 1.5) / 3.0));
  c = mix(c, mix(stripeA * 0.8, vec3(0.9), chev), band * (1.0 - night));
  float pulse = 0.55 + 0.45 * sin(vS * 0.08 - clock * 6.0);
  c = mix(c, mix(stripeA, stripeB, 0.5 + 0.5 * sin(vS * 0.013)) * (1.2 + pulse), band * night);
  gl_FragColor = vec4(applyFog(c, distance(cameraPosition, vWorld)), 1.0);
}`;

export function buildTrackMeshes(def: TrackDef, track: Track): TrackMeshes {
  const look = def.look;
  const group = new T.Group();
  const n = track.n;
  const rows = n + 1;
  const sh = track.shape;

  // ---------- Road ribbon ----------
  const pos = new Float32Array(rows * 6 * 3);
  const lat = new Float32Array(rows * 6);
  const sA = new Float32Array(rows * 6);
  const hwA = new Float32Array(rows * 6);
  for (let r = 0; r < rows; r++) {
    const i = r % n;
    const hw = track.width[i]! / 2;
    const offs = across(hw, hw + sh.shoulder);
    const tx = track.tx[i]!,
      tz = track.tz[i]!;
    for (let k = 0; k < 6; k++) {
      const o = offs[k]!;
      const v = r * 6 + k;
      pos[v * 3] = track.x[i]! - tz * o;
      pos[v * 3 + 1] = track.y[i]! + track.bank[i]! * o + 0.02;
      pos[v * 3 + 2] = track.z[i]! + tx * o;
      lat[v] = o;
      sA[v] = r * track.spacing;
      hwA[v] = hw;
    }
  }
  const idx: number[] = [];
  for (let r = 0; r < n; r++) {
    for (let k = 0; k < 5; k++) {
      const a = r * 6 + k,
        b = a + 1,
        c = a + 6,
        d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const road = new T.BufferGeometry();
  road.setAttribute('position', new T.BufferAttribute(pos, 3));
  road.setAttribute('lat', new T.BufferAttribute(lat, 1));
  road.setAttribute('sAlong', new T.BufferAttribute(sA, 1));
  road.setAttribute('halfWidth', new T.BufferAttribute(hwA, 1));
  road.setIndex(idx);
  road.computeBoundingSphere();
  const runoff: RGB = look.kind === 'city' ? [0.09, 0.09, 0.1] : look.kind === 'coast' ? [0.55, 0.48, 0.34] : [0.3, 0.3, 0.27];
  const roadMat = new T.ShaderMaterial({
    vertexShader: ROAD_VERT,
    fragmentShader: ROAD_FRAG,
    uniforms: {
      asphalt: { value: rgb(look.asphalt) },
      runoff: { value: rgb(runoff) },
      horizon: { value: rgb(look.skyHorizon) },
      neonA: { value: new T.Color(1.0, 0.1, 0.6) },
      neonB: { value: new T.Color(0.1, 0.7, 1.0) },
      wet: { value: look.wet },
      night: { value: look.night ? 1 : 0 },
      trackLength: { value: track.length },
      ...fogUniforms(look),
    },
  });
  group.add(new T.Mesh(road, roadMat));

  // ---------- Barriers (both sides): inner face + top, a skirt down to the ground under raised road ----------
  const wp: number[] = [];
  const wn: number[] = [];
  const ws: number[] = [];
  const wpart: number[] = [];
  const wi: number[] = [];
  const height = look.kind === 'city' ? 1.05 : 0.85;
  const quad = (a: number[], b: number[], c: number[], d: number[], nrm: number[], s0: number, s1: number, part: number) => {
    const base = wp.length / 3;
    wp.push(...a, ...b, ...c, ...d);
    for (let k = 0; k < 4; k++) wn.push(...nrm);
    ws.push(s0, s1, s0, s1);
    for (let k = 0; k < 4; k++) wpart.push(part);
    wi.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  };
  for (let r = 0; r < n; r++) {
    const i = r,
      j = (r + 1) % n;
    for (const side of [-1, 1]) {
      const pt = (q: number, o: number, up: number) => [track.x[q]! - track.tz[q]! * o, track.y[q]! + track.bank[q]! * o + up, track.z[q]! + track.tx[q]! * o];
      const oi = side * (track.width[i]! / 2 + sh.shoulder),
        oj = side * (track.width[j]! / 2 + sh.shoulder);
      const inward = [track.tz[i]! * side, 0, -track.tx[i]! * side];
      const s0 = r * track.spacing,
        s1 = (r + 1) * track.spacing;
      // inner face (lower part concrete, upper band stripe)
      quad(pt(i, oi, 0), pt(j, oj, 0), pt(i, oi, height * 0.62), pt(j, oj, height * 0.62), inward, s0, s1, 0);
      quad(pt(i, oi, height * 0.62), pt(j, oj, height * 0.62), pt(i, oi, height), pt(j, oj, height), inward, s0, s1, 1);
      // top
      const oi2 = oi + side * 0.35,
        oj2 = oj + side * 0.35;
      quad(pt(i, oi, height), pt(j, oj, height), pt(i, oi2, height), pt(j, oj2, height), [0, 1, 0], s0, s1, 0);
      // outer skirt down to below the ground where the road is raised
      const drop = Math.max(0.6, track.y[i]! + 1.5);
      quad(pt(i, oi2, height), pt(j, oj2, height), pt(i, oi2, -drop), pt(j, oj2, -drop), [-inward[0]!, 0, -inward[2]!], s0, s1, 0);
    }
  }
  const walls = new T.BufferGeometry();
  walls.setAttribute('position', new T.Float32BufferAttribute(wp, 3));
  walls.setAttribute('normal', new T.Float32BufferAttribute(wn, 3));
  walls.setAttribute('sAlong', new T.Float32BufferAttribute(ws, 1));
  walls.setAttribute('part', new T.Float32BufferAttribute(wpart, 1));
  walls.setIndex(wi);
  walls.computeBoundingSphere();
  const wallMat = new T.ShaderMaterial({
    vertexShader: WALL_VERT,
    fragmentShader: WALL_FRAG,
    side: T.DoubleSide,
    uniforms: {
      wallColor: { value: look.kind === 'city' ? new T.Color(0.12, 0.12, 0.14) : new T.Color(0.62, 0.62, 0.6) },
      stripeA: { value: look.night ? new T.Color(1.0, 0.1, 0.65) : new T.Color(0.85, 0.08, 0.05) },
      stripeB: { value: new T.Color(0.1, 0.75, 1.0) },
      clock: { value: 0 },
      night: { value: look.night ? 1 : 0 },
      sunDir: { value: new T.Vector3(...look.sun).normalize() },
      ...fogUniforms(look),
    },
  });
  group.add(new T.Mesh(walls, wallMat));

  // ---------- Structures: tunnels, bridge piers, finish gantry, grid boxes (one vertex-coloured mesh) ----------
  const parts: T.BufferGeometry[] = [];
  const tunnelLights: T.BufferGeometry[] = [];
  const concrete: RGB = look.kind === 'mountain' ? [0.36, 0.34, 0.31] : [0.42, 0.42, 0.44];
  for (let i = 0; i < n; i += 2) {
    const p = pointAt(track, i * track.spacing);
    const yaw = Math.atan2(p.tx, p.tz);
    const half = p.width / 2 + sh.shoulder + 0.4;
    if (track.tunnel[i]) {
      // Arch of 5 slabs + side walls; a light strip on the ceiling.
      const segs = 6;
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
        parts.push(colorize(slab, concrete, 0.55 + 0.1 * (k % 2)));
      }
      for (const side of [-1, 1]) {
        const wall = new T.BoxGeometry(0.5, 1.4, track.spacing * 2 + 0.05);
        wall.translate(side * half, p.y + 0.7, 0);
        wall.rotateY(yaw);
        wall.translate(p.x, 0, p.z);
        parts.push(colorize(wall, concrete, 0.5));
      }
      if (i % 6 === 0) {
        const lamp = new T.BoxGeometry(0.5, 0.08, 2.2);
        lamp.translate(0, p.y + 7.4, 0);
        lamp.rotateY(yaw);
        lamp.translate(p.x, 0, p.z);
        tunnelLights.push(colorize(lamp, [1, 0.85, 0.55], 1));
      }
    }
    if (track.bridge[i] && i % 10 === 0) {
      for (const side of [-1, 1]) {
        const h = p.y + 6;
        const pier = new T.BoxGeometry(1.2, h, 1.2);
        pier.translate(side * (p.width / 2 - 1), p.y - h / 2 - 0.3, 0);
        pier.rotateY(yaw);
        pier.translate(p.x, 0, p.z);
        parts.push(colorize(pier, concrete, 0.8));
      }
      const deck = new T.BoxGeometry(half * 2, 0.6, track.spacing * 10);
      deck.translate(0, p.y - 0.35, 0);
      deck.rotateY(yaw);
      deck.translate(p.x, 0, p.z);
      parts.push(colorize(deck, concrete, 0.7));
    }
  }
  // Finish gantry over the line.
  {
    const p = pointAt(track, 0);
    const yaw = Math.atan2(p.tx, p.tz);
    const half = p.width / 2 + sh.shoulder + 0.6;
    const pieces = [
      box(0.6, 7, 0.6, half, p.y + 3.5, 0, [0.15, 0.15, 0.17]),
      box(0.6, 7, 0.6, -half, p.y + 3.5, 0, [0.15, 0.15, 0.17]),
      box(half * 2 + 0.6, 1.2, 0.5, 0, p.y + 6.6, 0, [0.06, 0.06, 0.07]),
    ];
    // Chequered banner faces.
    const cells = 16;
    for (let k = 0; k < cells; k++) {
      for (let r = 0; r < 2; r++) {
        const c: RGB = (k + r) % 2 ? [0.95, 0.95, 0.95] : [0.02, 0.02, 0.02];
        pieces.push(box(((half * 2) / cells) * 0.98, 0.5, 0.54, -half + ((k + 0.5) * half * 2) / cells, p.y + 6.35 + r * 0.5, 0, c));
      }
    }
    for (const g of pieces) {
      g.rotateY(yaw);
      g.translate(p.x, 0, p.z);
      parts.push(g);
    }
  }
  // Grid boxes (white outlines) for 8 cars.
  for (let slot = 0; slot < 8; slot++) {
    const g = gridSlot(track, slot);
    const p = pointAt(track, g.s);
    const yaw = Math.atan2(p.tx, p.tz);
    const lines = [box(2.3, 0.02, 0.18, 0, 0, 2.6, [0.85, 0.85, 0.85]), box(0.15, 0.02, 1.6, 1.1, 0, 1.9, [0.85, 0.85, 0.85]), box(0.15, 0.02, 1.6, -1.1, 0, 1.9, [0.85, 0.85, 0.85])];
    for (const l of lines) {
      l.translate(-g.lat, 0, 0); // car-local +x is left; lat is metres to the right
      l.rotateY(yaw);
      l.translate(p.x, p.y + p.bank * g.lat + 0.035, p.z);
      parts.push(l);
    }
  }
  const structMat = new T.MeshLambertMaterial({ vertexColors: true });
  if (parts.length) group.add(new T.Mesh(merge(parts), structMat));
  if (tunnelLights.length) group.add(new T.Mesh(merge(tunnelLights), new T.MeshBasicMaterial({ vertexColors: true })));

  return {
    group,
    update: (time) => {
      wallMat.uniforms.clock!.value = time;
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

/** Vertex colour with a brightness factor (fake ambient occlusion between slabs). */
function colorize(g: T.BufferGeometry, c: RGB, k: number): T.BufferGeometry {
  return colored(g, [c[0] * k, c[1] * k, c[2] * k]);
}
