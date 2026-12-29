import * as THREE from 'three';

import type { Effect } from './sceneFile.ts';
import { VEIL, type VenueUniforms } from './shaders.ts';
import { PICTURES, SHOW } from './show.ts';

/**
 * The moving light of a venue: stage beams, lasers, LED walls, water, flames, flags, light strings. Everything moves in the shaders on the scene clock,
 * so the phone's processor does nothing per frame. Effects of one kind are merged into one mesh where they can be.
 */
export interface Effects {
  objects: THREE.Object3D[];
  dispose(): void;
}

const VERTEX = /* glsl */ `
attribute vec3 aAt;
attribute vec4 aInfo;
attribute vec3 aCol, aCol2;
varying vec2 vUv;
varying vec4 vInfo;
varying vec3 vCol, vCol2, vW;
uniform float uClock;
`;
const HEAD = /* glsl */ `
precision highp float;
uniform float uClock, uDay;
varying vec2 vUv;
varying vec4 vInfo;
varying vec3 vCol, vCol2, vW;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 show(vec3 c) { return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }
`;

interface Piece {
  position: number[];
  uv: number[];
  index: number[];
}

/** Flat sheet, `w` wide and `h` high, standing, front towards +z, centre at the origin. */
function sheet(w: number, h: number, nx = 1, ny = 1): Piece {
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      position.push((i / nx - 0.5) * w, (j / ny - 0.5) * h, 0);
      uv.push(i / nx, j / ny);
    }
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      index.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1);
    }
  return { position, uv, index };
}

/** Lying sheet facing up. */
function mat(w: number, d: number, nx = 1, ny = 1): Piece {
  const s = sheet(w, d, nx, ny);
  for (let i = 0; i < s.position.length; i += 3) {
    s.position[i + 2] = -s.position[i + 1]!;
    s.position[i + 1] = 0;
  }
  return s;
}

/** Open cone from the origin down to `len`, radius `r1` at the top and `r2` at the bottom; v runs along it. */
function cone(r1: number, r2: number, len: number, seg = 14): Piece {
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    position.push(Math.cos(a) * r1, 0, Math.sin(a) * r1, Math.cos(a) * r2, -len, Math.sin(a) * r2);
    uv.push(i / seg, 0, i / seg, 1);
  }
  for (let i = 0; i < seg; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  return { position, uv, index };
}

function merge(list: { e: Effect; piece: Piece }[]): THREE.BufferGeometry {
  let nv = 0;
  let ni = 0;
  for (const l of list) {
    nv += l.piece.position.length / 3;
    ni += l.piece.index.length;
  }
  const position = new Float32Array(nv * 3);
  const uv = new Float32Array(nv * 2);
  const at = new Float32Array(nv * 3);
  const info = new Float32Array(nv * 4);
  const col = new Float32Array(nv * 3);
  const col2 = new Float32Array(nv * 3);
  const index = new Uint32Array(ni);
  let v = 0;
  let i = 0;
  for (const { e, piece } of list) {
    const n = piece.position.length / 3;
    for (const k of piece.index) index[i++] = k + v;
    for (let k = 0; k < n; k++, v++) {
      position.set(piece.position.slice(k * 3, k * 3 + 3), v * 3);
      uv.set(piece.uv.slice(k * 2, k * 2 + 2), v * 2);
      at.set(e.p, v * 3);
      info.set(e.k === 'aura' ? [0, 0, e.s[0], e.s[1]] : [e.r?.[0] ?? 0, e.r?.[1] ?? 0, e.v ?? 0, e.t ?? 0], v * 4);
      col.set(e.c ?? [1, 1, 1], v * 3);
      col2.set(e.k === 'motes' ? e.s : (e.c2 ?? e.c ?? [1, 1, 1]), v * 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aAt', new THREE.BufferAttribute(at, 3));
  g.setAttribute('aInfo', new THREE.BufferAttribute(info, 4));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aCol2', new THREE.BufferAttribute(col2, 3));
  g.setIndex(new THREE.BufferAttribute(nv > 65535 ? index : Uint16Array.from(index), 1));
  return g;
}

const TURN = /* glsl */ `
vec3 turned(vec3 p, float ry, float rx) {
  float c = cos(rx), s = sin(rx);
  p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
  c = cos(ry); s = sin(ry);
  return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
}
`;
const PLACE = /* glsl */ `
  vUv = uv; vInfo = aInfo; vCol = aCol; vCol2 = aCol2;
  vec3 q = position;
`;
const END = /* glsl */ `
  vW = turned(q, aInfo.x, aInfo.y) + aAt;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
`;

interface Look {
  vertex?: string;
  fragment: string;
  additive?: boolean;
  transparent?: boolean;
  double?: boolean;
  /** Reads the room's mirror picture. */
  env?: boolean;
}

const LOOKS: Record<Effect['k'], Look> = {
  // a stage light's cone: swings on its own slow path, soft at the rim and fading downwards
  beam: {
    additive: true,
    double: true,
    vertex: /* glsl */ `
      float swing = aInfo.z;
      float ph = aInfo.w;
      // with music they go to and fro once in sixteen beats
      float a = aInfo.y + swing * 0.38 * mix(sin(uClock * 0.55 + ph), sin(uBeat.x * 0.3927 + ph), uBeat.w);
      float b = swing * 0.42 * mix(cos(uClock * 0.42 + ph * 1.7), cos(uBeat.x * 0.3927 + ph * 1.7), uBeat.w);
      float c1 = cos(b), s1 = sin(b);
      q = vec3(q.x * c1 - q.y * s1, q.x * s1 + q.y * c1, q.z);
      vW = turned(q, aInfo.x, a) + aAt;
      gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);`,
    fragment: /* glsl */ `
      vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
      vec3 v = normalize(cameraPosition - vW);
      float rim = pow(abs(dot(n, v)), 1.6);
      float fall = pow(1.0 - vUv.y, 1.5);
      float mixc = 0.5 + 0.5 * sin(uClock * 0.35 + vInfo.w);
      vec3 c = mix(dyed(vCol, vInfo.w), dyed(vCol2, vInfo.w + 1.0), mixc) * beatLight() * (1.0 + uWild);
      float dust = 0.75 + 0.25 * noise(vW.xy * 2.0 + vec2(uClock * 0.2, -uClock * 0.3));
      float near = smoothstep(0.4, 2.2, distance(cameraPosition, vW));
      gl_FragColor = vec4(c * rim * fall * dust * near * 0.55, 1.0);`,
  },
  laser: {
    additive: true,
    double: true,
    vertex: /* glsl */ `
      float a = aInfo.y + aInfo.z * mix(sin(uClock * 0.7 + aInfo.w), sin(uBeat.x * 0.7854 + aInfo.w), uBeat.w);
      vW = turned(q, aInfo.x + 0.25 * aInfo.z * cos(uClock * 0.5 + aInfo.w * 2.0), a) + aAt;
      gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);`,
    fragment: /* glsl */ `
      float x = abs(vUv.x - 0.5) * 2.0;
      float core = exp(-x * x * 18.0) + 0.25 * exp(-x * x * 3.0);
      float on = smoothstep(-0.2, 0.3, sin(uClock * 0.6 + vInfo.w * 0.5));
      // with music: every second one in turn on the beat, only where somebody plays for the floor
      float turn = step(0.5, fract((floor(uBeat.x) + vInfo.w) * 0.5)) * smoothstep(0.32, 0.6, uBeat.z);
      on = mix(on, max(turn, uWild) * (0.5 + 0.5 * uBeat.y), uBeat.w);
      vec3 ray = mix(vCol, tintOf(vInfo.w), uBeat.w);
      gl_FragColor = vec4(ray * core * on * (1.0 - vUv.y * 0.6) * 0.8, 1.0);`,
  },
  // LED walls and screens: `v` picks the programme
  screen: {
    fragment: /* glsl */ `
      vec2 p = vUv;
      float kind = floor(vInfo.z + 0.5);
      float t = uClock + vInfo.w;
      vec3 c;
      if (kind < 0.5) { // dance visuals: ribbons of light that breathe across the dark, with a slow pulse of rings
        vec2 q = (p - 0.5) * vec2(2.3, 1.0);
        c = mix(vCol, vCol2, p.y) * 0.05;
        for (float i = 0.0; i < 7.0; i += 1.0) {
          float y = 0.3 * sin(q.x * (1.6 + 0.22 * i) + t * (0.5 + 0.07 * i) + i * 0.7) * cos(t * 0.23 + i * 0.35) + 0.05 * sin(q.x * 5.0 - t + i);
          float d = abs(q.y - y);
          c += mix(vCol, vCol2, 0.5 + 0.5 * sin(i * 0.9 + q.x * 1.5 + t * 0.4)) * (0.006 / (d + 0.006) + 0.05 * exp(-d * 9.0)) * 0.75;
        }
        float ring = abs(length(q) - fract(t * 0.18) * 1.5);
        c += mix(vCol2, vec3(1.0), 0.25) * 0.004 / (ring + 0.008) * (1.0 - fract(t * 0.18));
        if (uBeat.w > 0.01) c = mix(c, abs(vInfo.w) > 5.0 ? wall(p, 0.33, 1.0) : wall(p, 2.29, 0.0), uBeat.w);
      } else if (kind < 1.5) { // equaliser
        float n = 28.0;
        float i = floor(p.x * n);
        float h = 0.15 + 0.75 * noise(vec2(i * 0.7, t * 1.8)) * (0.6 + 0.4 * sin(t * 2.0 + i));
        h *= mix(1.0, 0.45 + 0.75 * uBeat.y, uBeat.w);
        float bar = step(0.14, fract(p.x * n)) * step(fract(p.y * 18.0), 0.8) * step(p.y, h);
        c = mix(dyed(vCol, 0.0), dyed(vCol2, 1.0), p.y * 1.2) * bar + dyed(vCol, 0.0) * 0.05;
      } else if (kind < 2.5) { // a film: three slow scenes that fade into each other
        float cycle = mod(t, 54.0);
        float part = floor(cycle / 18.0);
        float into = fract(cycle / 18.0);
        vec2 q = vec2((p.x - 0.5) * 2.39, p.y - 0.5);
        float drift = t * 0.012;
        if (part < 0.5) { // the sun going down over the sea
          vec2 s = q - vec2(0.35, 0.02 - into * 0.05);
          float sun = length(s);
          float cloud = noise(vec2(p.x * 5.0 + drift * 3.0, p.y * 16.0)) * 0.6 + noise(vec2(p.x * 11.0 - drift * 4.0, p.y * 30.0)) * 0.4;
          vec3 sky = mix(vec3(0.95, 0.42, 0.14), vec3(0.1, 0.16, 0.42), clamp(q.y * 2.0 + 0.1, 0.0, 1.0));
          sky += vec3(1.0, 0.55, 0.2) * exp(-sun * 4.0) * 0.8 + vec3(1.0, 0.9, 0.7) * smoothstep(0.075, 0.068, sun) * 1.4;
          sky = mix(sky, vec3(0.75, 0.32, 0.3), smoothstep(0.5, 0.85, cloud) * 0.55);
          float z = 0.05 / max(0.004, -q.y - 0.055);
          float w = noise(vec2(q.x * z * 9.0, z * 14.0 + t * 1.4)) * 0.6 + noise(vec2(q.x * z * 21.0 + t, z * 30.0 + t * 2.0)) * 0.4;
          vec3 sea = mix(vec3(0.03, 0.07, 0.17), vec3(0.55, 0.24, 0.16), smoothstep(0.35, 0.8, w) * 0.7);
          sea += vec3(1.0, 0.6, 0.25) * smoothstep(0.5, 0.9, w) * exp(-abs(q.x - 0.35) * (3.0 + 2.0 / z));
          c = q.y > -0.06 ? sky : sea;
          float hill = 0.035 * noise(vec2(p.x * 7.0, 3.0)) + 0.05 * smoothstep(0.42, 0.0, p.x);
          c = q.y > -0.06 && q.y < -0.06 + hill ? vec3(0.09, 0.05, 0.1) : c;
        } else if (part < 1.5) { // mountains at dawn, one range behind the other
          c = mix(vec3(0.98, 0.78, 0.55), vec3(0.28, 0.45, 0.68), clamp(p.y * 1.3 - 0.35, 0.0, 1.0));
          c += vec3(1.0, 0.8, 0.5) * 0.5 * exp(-length(q - vec2(-0.45, 0.14)) * 5.0);
          for (float i = 0.0; i < 5.0; i += 1.0) {
            float x = p.x * (2.2 + i * 1.3) + drift * (1.0 + i * 1.6) + i * 7.3;
            float h = 0.62 - i * 0.12 + 0.2 * (noise(vec2(x, i)) - 0.5) + 0.07 * noise(vec2(x * 4.0, i + 9.0)) + 0.02 * noise(vec2(x * 15.0, i));
            vec3 m = mix(vec3(0.62, 0.62, 0.72), vec3(0.05, 0.1, 0.13), i / 4.0);
            c = mix(c, m, smoothstep(h + 0.004, h - 0.004, p.y));
          }
        } else { // a night drive towards the city
          float y = q.y + 0.08;
          c = mix(vec3(0.2, 0.08, 0.24), vec3(0.015, 0.02, 0.07), clamp(y * 2.4, 0.0, 1.0));
          float col = floor(p.x * 46.0);
          float tall = 0.05 + 0.24 * hash(vec2(col, 2.0)) * exp(-abs(q.x) * 1.4);
          vec2 cell = vec2(fract(p.x * 46.0), fract(y * 60.0));
          float lamp = step(0.55, hash(vec2(col, floor(y * 60.0)))) * step(0.25, cell.x) * step(cell.x, 0.7) * step(0.3, cell.y);
          if (y > 0.0 && y < tall) c = vec3(0.02, 0.025, 0.05) + mix(vec3(1.0, 0.7, 0.3), vec3(0.4, 0.75, 1.0), hash(vec2(col, 5.0))) * lamp * 0.7;
          if (y <= 0.0) {
            float z = 0.1 / (0.012 - y);
            float x = q.x * z * 1.6;
            c = vec3(0.025, 0.027, 0.045) + vec3(0.25, 0.12, 0.2) * exp(y * 18.0) * 0.5;
            c += vec3(1.0, 0.85, 0.5) * step(abs(x), 0.035) * step(0.55, fract(z * 0.8 + t * 1.6)) * 0.8;
            for (float i = 0.0; i < 3.0; i += 1.0) {
              float d = fract(t * (0.1 + 0.03 * i) + i * 0.37);
              float yy = -0.012 - 0.1 / mix(9.0, 0.35, d * d) * 0.9;
              float xx = (0.55 + 0.25 * i) * (-yy) * 6.0;
              c += vec3(1.0, 0.96, 0.85) * 0.0018 / (0.0004 + dot(q - vec2(-xx, yy + 0.0), q - vec2(-xx, yy)) * 6.0) * 0.12;
              c += vec3(1.0, 0.1, 0.06) * 0.0018 / (0.0004 + dot(q - vec2(xx * 0.8, yy), q - vec2(xx * 0.8, yy)) * 6.0) * 0.1;
            }
          }
        }
        c *= smoothstep(0.0, 0.05, into) * smoothstep(1.0, 0.95, into);
      } else if (kind < 3.5) { // football pitch seen from above, a ball wandering over it
        vec2 q = (p - 0.5) * vec2(1.7, 1.0);
        c = mix(vec3(0.05, 0.32, 0.1), vec3(0.07, 0.4, 0.13), step(0.5, fract(p.x * 6.0)));
        float line = smoothstep(0.012, 0.004, abs(abs(q.x) - 0.76)) * step(abs(q.y), 0.44) + smoothstep(0.012, 0.004, abs(abs(q.y) - 0.43)) * step(abs(q.x), 0.77);
        line += smoothstep(0.01, 0.003, abs(length(q) - 0.14)) + smoothstep(0.01, 0.003, abs(q.x)) * step(abs(q.y), 0.43);
        c += line * 0.7;
        vec2 b = vec2(sin(t * 0.5) * 0.6, sin(t * 0.83) * 0.32);
        c = mix(c, vec3(1.0), smoothstep(0.03, 0.02, length(q - b)));
      } else if (kind < 4.5) { // arcade demo: falling blocks
        vec2 g = floor(p * vec2(10.0, 14.0));
        float drop = floor(t * 3.0);
        float on = step(0.72, hash(vec2(g.x, floor((g.y + drop) / 3.0)))) + step(g.y, 1.0 + 3.0 * hash(vec2(g.x, 7.0)));
        vec2 f = fract(p * vec2(10.0, 14.0));
        float cell = step(0.08, f.x) * step(0.08, f.y);
        c = mix(vec3(0.02, 0.02, 0.06), 0.55 + 0.45 * cos(6.283 * (hash(vec2(g.x, 3.0)) + vec3(0.0, 0.33, 0.6))), min(on, 1.0) * cell);
      } else if (kind > 5.5) { // slow colour clouds (light art in lobbies and lounges)
        float f = noise(p * 3.0 + t * 0.08) * 0.6 + noise(p * 7.0 - t * 0.05) * 0.4;
        float g = noise(p * 2.0 - t * 0.06 + 9.0);
        c = mix(vCol, vCol2, smoothstep(0.25, 0.75, f)) * (0.35 + 0.9 * g);
      } else { // race on a road
        vec2 q = p - vec2(0.5, 0.55);
        if (q.y > 0.0) {
          c = mix(vec3(1.0, 0.42, 0.24), vec3(0.09, 0.08, 0.34), clamp(q.y * 2.6, 0.0, 1.0));
          vec2 s = vec2((q.x - 0.06 * sin(t * 0.4)) * 2.4, q.y - 0.1);
          c = mix(c, vec3(1.0, 0.85, 0.45), smoothstep(0.17, 0.16, length(s)) * step(0.25, fract(s.y * 26.0 + 0.3) + step(0.04, s.y)));
          c = mix(c, vec3(0.13, 0.05, 0.2), step(q.y, 0.05 + 0.07 * noise(vec2(p.x * 9.0 + sin(t * 0.4) * 0.5, 2.0))));
        }
        else {
          float z = 0.12 / (0.02 - q.y);
          float x = q.x * z * 3.0 + sin(t * 0.4) * z * 0.25;
          float road = step(abs(x), 1.0);
          float dash = step(0.5, fract(z * 2.0 + t * 3.0));
          c = mix(mix(vec3(0.16, 0.05, 0.2), vec3(0.22, 0.07, 0.26), dash), vec3(0.09, 0.08, 0.12), road);
          c = mix(c, vec3(0.9), road * (step(abs(x), 0.04) * dash + step(0.94, abs(x))));
        }
      }
      // the tiny lamps of an LED wall, seen only from near
      float px = length(fwidth(vUv * vec2(180.0, 100.0)));
      vec2 f = fract(vUv * vec2(180.0, 100.0)) - 0.5;
      if (kind > 1.5 && kind < 2.5 || kind > 3.5) px = 1.0; // a projected film and small screens have no lamps
      float dots = mix(1.0, smoothstep(0.5, 0.25, length(f)) * 1.5, smoothstep(0.7, 0.2, px));
      gl_FragColor = vec4(show(c * dots * 1.15), 1.0);`,
  },
  // a soft halo that always faces the camera (bulbs, lamps, stage lights)
  glow: {
    additive: true,
    vertex: /* glsl */ `
      vec4 e = viewMatrix * vec4(aAt, 1.0);
      e.xy += q.xy;
      e.z += 0.12;
      vW = aAt;
      gl_Position = projectionMatrix * e;`,
    fragment: /* glsl */ `
      float d = length(vUv - 0.5) * 2.0;
      float a = pow(max(0.0, 1.0 - d), 2.2);
      float beat = vInfo.z > 0.5 ? 0.6 + 0.4 * sin(uClock * vInfo.z + vInfo.w) : 1.0;
      gl_FragColor = vec4(dyed(vCol, vW.x) * a * beat * beatLight() * 0.5, 1.0);`,
  },
  // the shine around a tube or a line of light: a soft capsule that always faces the camera. `c2` is the way the line runs, `s` half its length and how wide the shine is
  aura: {
    additive: true,
    vertex: /* glsl */ `
      vec3 mid = aAt + aCol2 * aInfo.z * (uv.x * 2.0 - 1.0);
      vec3 to = normalize(cameraPosition - mid);
      vec3 across = cross(aCol2, to);
      float side = length(across);
      across = side > 0.02 ? across / side : vec3(0.0, 1.0, 0.0);
      vec3 along = normalize(cross(to, across));
      // the ends: the capsule reaches one radius past the line
      vW = mid + across * aInfo.w * (uv.y * 2.0 - 1.0) + along * aInfo.w * position.x;
      vInfo = vec4(position.x, uv.y * 2.0 - 1.0, side, distance(cameraPosition, mid));
      vCol = dyed(vCol, step(vCol.b, vCol.r)) * (vCol.b > vCol.g * 1.25 ? beatLight() : 1.0) * veil(mid); // gone with its lamp
      // brought forward by its own width, so the wall behind the lamp does not cut it in half
      vec4 e = viewMatrix * vec4(vW, 1.0);
      float k = max(0.2, 1.0 - aInfo.w * 1.2 / max(0.3, -e.z));
      gl_Position = projectionMatrix * vec4(e.xyz * k, 1.0);`,
    fragment: /* glsl */ `
      float d = length(vInfo.xy);
      float a = max(0.0, 1.0 - d);
      gl_FragColor = vec4(show(vCol) * (0.55 * pow(a, 5.0) + 0.2 * a * a) * smoothstep(0.15, 1.2, vInfo.w), 1.0);`,
  },
  // small bulbs of a light string: glow points that breathe slightly
  string: {
    additive: true,
    vertex: /* glsl */ `
      vec4 e = viewMatrix * vec4(aAt, 1.0);
      e.xy += q.xy;
      vW = aAt;
      gl_Position = projectionMatrix * e;`,
    fragment: /* glsl */ `
      float d = length(vUv - 0.5) * 2.0;
      float core = smoothstep(0.32, 0.2, d);
      float a = core + 0.45 * pow(max(0.0, 1.0 - d), 2.5);
      gl_FragColor = vec4(mix(vCol, vec3(1.0, 0.97, 0.9), core * 0.7) * a * (0.9 + 0.1 * sin(uClock * 2.0 + vInfo.w)), 1.0);`,
  },
  // water: a pool or stream; `v` 1 = round; `v` 2 = the sea, whose shore lies on the line z = `t` (engine metres)
  water: {
    transparent: true,
    env: true,
    vertex: /* glsl */ `
      vW = turned(q, aInfo.x, aInfo.y) + aAt;
      if (aInfo.z > 1.5) {
        float d = -vW.z - aInfo.w;
        vW.y += smoothstep(1.0, 16.0, d) * (0.10 * sin(d * 0.7 + uClock * 0.9 + sin(vW.x * 0.13) * 1.3) + 0.05 * sin(vW.x * 0.6 + uClock * 0.7));
      }
      gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);`,
    fragment: /* glsl */ `
      float t = uClock;
      if (vInfo.z > 1.5) {
        float d = -vW.z - vInfo.w;
        vec2 s = vW.xz;
        float far = distance(cameraPosition, vW);
        float calm = 1.0 / (1.0 + far * 0.03);
        vec2 e1 = vec2(0.35, 0.0);
        vec2 q1 = s * vec2(0.55, 1.1) + vec2(t * 0.12, t * 0.35), q2 = s * vec2(1.9, 3.1) + vec2(-t * 0.3, t * 0.7);
        float h0 = noise(q1) + 0.45 * noise(q2);
        vec2 sl = vec2(noise(q1 + e1.xy) + 0.45 * noise(q2 + e1.xy) - h0, noise(q1 + e1.yx) + 0.45 * noise(q2 + e1.yx) - h0);
        vec3 n = normalize(vec3(sl.x * 0.55 * calm, 1.0, sl.y * 0.8 * calm));
        vec3 v = normalize(cameraPosition - vW);
        float f = 0.03 + 0.97 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 r = reflect(-v, n);
        vec2 uv = vec2(atan(r.x, -r.z) * 0.15915494 + 0.5, acos(clamp(abs(r.y), 0.0, 1.0)) * 0.31830989);
        vec3 sky = textureLod(uEnv, uv, 0.5).rgb; sky = sky * sky * uEnvRange; float lit = min(sky.r, sky.g); sky.b = max(sky.b, 0.75 * lit * smoothstep(0.4, 1.0, lit));
        vec3 c = mix(vCol, vCol2, smoothstep(0.0, 17.0, d + h0 * 2.0));
        c = c * (0.8 + 0.35 * h0) + min(sky, vec3(3.0)) * f;
        // waves that run up the sand and break into foam
        float edge = noise(vec2(vW.x * 0.35, t * 0.12)) * 1.6 + noise(vec2(vW.x * 1.4, t * 0.2)) * 0.5;
        float run = 1.1 * sin(t * 0.55 + vW.x * 0.07) + edge - 0.9;
        float lace = noise(s * 3.4 + vec2(t * 0.25, 0.0)) * 0.6 + noise(s * 8.5 - vec2(0.0, t * 0.5)) * 0.4;
        float foam = smoothstep(0.9, 0.0, abs(d - run - 0.25)) * smoothstep(0.32, 0.6, lace + 0.12);
        for (float i = 0.0; i < 2.0; i += 1.0) {
          float at = 9.5 * (1.0 - fract(t * 0.045 + i * 0.5)) + run * 0.6 + edge;
          float k = smoothstep(1.1, 0.0, abs(d - at)) * smoothstep(10.5, 5.0, at);
          foam = max(foam, k * smoothstep(0.42, 0.66, lace) * 0.85);
        }
        c = mix(c, vec3(0.93, 0.9, 0.86), foam * 0.85);
        float a = smoothstep(run - 0.05, run + 0.5, d) * mix(0.55, 1.0, smoothstep(0.0, 5.0, d));
        gl_FragColor = vec4(pow(max(c, 0.0), vec3(1.0 / 2.2)), max(a, foam * step(run - 0.4, d)));
        return;
      }
      vec2 p = vW.xz * 1.3;
      vec2 g = vec2(noise(p * 2.0 + vec2(t * 0.35, t * 0.2)) - noise(p * 2.0 + vec2(0.4 + t * 0.35, t * 0.2)), noise(p * 2.0 + vec2(-t * 0.25, t * 0.3)) - noise(p * 2.0 + vec2(-t * 0.25, 0.4 + t * 0.3)));
      vec3 n = normalize(vec3(g.x * 0.5, 1.0, g.y * 0.5));
      vec3 v = normalize(cameraPosition - vW);
      float f = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
      vec3 r = reflect(-v, n);
      vec2 uv = vec2(atan(r.x, -r.z) * 0.15915494 + 0.5, acos(clamp(r.y, 0.0, 1.0)) * 0.31830989);
      vec3 sky = textureLod(uEnv, uv, 1.5).rgb; sky = sky * sky * uEnvRange; float lit = min(sky.r, sky.g); sky.b = max(sky.b, 0.75 * lit * smoothstep(0.4, 1.0, lit));
      vec2 e = abs(vUv - 0.5) * 2.0;
      float rim = vInfo.z > 0.5 ? length(vUv - 0.5) * 2.0 : max(e.x, e.y);
      float sparkle = pow(max(0.0, noise(p * 9.0 + t) - 0.72) * 3.6, 2.0) * 0.5;
      vec3 c = mix(vCol2, vCol, clamp(rim * rim, 0.0, 1.0)) + sky * f * 1.2 + sparkle * 0.25;
      float a = vInfo.z > 0.5 ? smoothstep(1.0, 0.985, rim) : 1.0;
      gl_FragColor = vec4(pow(max(c, 0.0), vec3(1.0 / 2.2)), a * (0.86 + 0.14 * f));`,
  },
  // a fountain's jet: droplets that rise and fall
  jet: {
    additive: false,
    transparent: true,
    double: true,
    vertex: /* glsl */ `
      vec3 to = cameraPosition - aAt;
      float ry = atan(to.x, to.z);
      vW = turned(q, ry, 0.0) + aAt;
      gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);`,
    fragment: /* glsl */ `
      vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);
      float w = 0.07 + 0.75 * pow(p.y < 0.999 ? 1.0 - p.y : 0.0, 1.0) * smoothstep(0.0, 0.55, 1.0 - p.y);
      float up = noise(vec2(p.x * 26.0, p.y * 7.0 - uClock * 5.0));
      float fall = noise(vec2(p.x * 20.0, p.y * 9.0 + uClock * 6.0));
      float arc = smoothstep(0.16, 0.0, abs(abs(p.x) - sqrt(max(0.0, (0.96 - p.y) * 0.55)) * 0.75)) * step(p.y, 0.96);
      float core = smoothstep(0.09, 0.0, abs(p.x)) * step(p.y, 0.97);
      float a = core * (0.45 + 0.55 * up) + arc * smoothstep(0.35, 0.8, fall) * 0.8;
      gl_FragColor = vec4(show(vec3(0.72, 0.8, 0.86) * vCol), clamp(a, 0.0, 1.0) * 0.55);`,
  },
  flame: {
    additive: true,
    vertex: /* glsl */ `
      vec3 to = cameraPosition - aAt;
      vW = turned(q, atan(to.x, to.z), 0.0) + aAt;
      gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);`,
    fragment: /* glsl */ `
      vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);
      float t = uClock * 1.6 + vInfo.w;
      p.x += (noise(vec2(p.y * 3.0 - t * 2.0, vInfo.w)) - 0.5) * 0.9 * p.y;
      float w = (1.0 - p.y) * (0.55 + 0.3 * noise(vec2(vInfo.w, t * 2.0)));
      float a = smoothstep(w, w * 0.2, abs(p.x)) * smoothstep(1.0, 0.55, p.y) * smoothstep(0.0, 0.08, p.y);
      vec3 c = mix(vec3(1.0, 0.75, 0.32), vec3(1.0, 0.25, 0.04), p.y * 1.1);
      gl_FragColor = vec4(c * a * 0.95, 1.0);`,
  },
  // steam over a hot cup: a thin veil that rises, bends and thins out; `v` = how much
  steam: {
    transparent: true,
    vertex: /* glsl */ `
      vec3 to = cameraPosition - aAt;
      vW = turned(q, atan(to.x, to.z), 0.0) + aAt;
      vInfo = vec4(aInfo.z * smoothstep(9.0, 5.0, length(to)) * smoothstep(0.25, 0.7, length(to)), aInfo.w, 0.0, 0.0);
      gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);`,
    fragment: /* glsl */ `
      if (vInfo.x < 0.01) discard; // too far away to be seen
      vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);
      float t = uClock * 0.55 + vInfo.y;
      p.x += (noise(vec2(p.y * 2.2 - t, vInfo.y)) - 0.5) * 1.1 * p.y;
      float wisp = noise(vec2(p.x * 2.6 + vInfo.y, p.y * 2.4 - t * 1.5)) * 0.65 + noise(vec2(p.x * 5.0, p.y * 5.0 - t * 2.4)) * 0.35;
      float a = smoothstep(0.38, 0.78, wisp) * smoothstep(0.3 + 0.5 * p.y, 0.0, abs(p.x)) * smoothstep(0.0, 0.16, p.y) * smoothstep(1.0, 0.35, p.y);
      gl_FragColor = vec4(show(vCol), a * vInfo.x);`,
  },
  // sunlight standing in the air of a room: a sheet from a line in the window along the sun's way (`c2`)
  shaft: {
    additive: true,
    double: true,
    vertex: /* glsl */ `
      vW = aAt + vec3(0.0, q.y, 0.0) + aCol2 * q.x;
      gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);`,
    fragment: /* glsl */ `
      float t = uClock * 0.05;
      float along = vUv.x, up = vUv.y;
      float dust = 0.55 + 0.45 * noise(vec2(along * 5.0 - t, up * 4.0 + vInfo.w)) + 0.25 * noise(vec2(along * 16.0 - t * 2.0, up * 14.0));
      // the panes of the window: brighter and darker stripes along the way
      float panes = 0.7 + 0.3 * smoothstep(0.1, 0.4, abs(fract(up * 3.0) - 0.5) * 2.0);
      float edge = smoothstep(0.0, 0.12, up) * smoothstep(1.0, 0.88, up) * smoothstep(1.0, 0.25, along) * smoothstep(0.0, 0.3, along);
      vec3 view = normalize(cameraPosition - vW);
      vec3 flat_ = normalize(cross(vCol2, vec3(0.0, 1.0, 0.0)));
      float side = smoothstep(0.08, 0.5, abs(dot(view, flat_))) * smoothstep(0.3, 1.6, distance(cameraPosition, vW));
      gl_FragColor = vec4(show(vCol) * dust * panes * edge * side * 0.2 * step(0.02, vW.y), 1.0);`,
  },
  // dust that dances in the sun: `v` specks in a box
  motes: {
    additive: true,
    vertex: /* glsl */ `
      vec3 seed = position;
      float t = uClock * 0.09;
      vec3 off = vec3(sin(t * (0.7 + seed.x) + seed.y * 40.0), sin(t * (0.5 + seed.z) + seed.x * 40.0) * 0.7, cos(t * (0.6 + seed.y) + seed.z * 40.0)) * 0.35;
      vec3 box = aCol2;
      vec4 e = viewMatrix * vec4(aAt + (seed - 0.5) * box + off, 1.0);
      vW = aAt;
      vec2 corner = uv * 2.0 - 1.0;
      e.xy += corner * 0.009;
      vInfo = vec4(corner, 0.55 + 0.45 * sin(uClock * (0.6 + seed.x) + seed.z * 30.0), smoothstep(8.0, 3.0, -e.z) * smoothstep(0.4, 1.2, -e.z));
      gl_Position = projectionMatrix * e;`,
    fragment: /* glsl */ `
      float a = max(0.0, 1.0 - length(vInfo.xy));
      gl_FragColor = vec4(show(vCol) * a * a * vInfo.z * vInfo.w * 0.9, 1.0);`,
  },
  // a round clock whose hands show the phone's own time
  clock: {
    fragment: /* glsl */ `
      vec2 p = (vUv - 0.5) * 2.0;
      float r = length(p);
      if (r > 1.0) discard;
      float day = uDay + uClock;
      float turn = atan(p.x, p.y) / 6.2831853;
      float w = fwidth(r) + 0.004;
      vec3 c = vCol * (0.62 + 0.12 * p.y);
      float h = abs(fract(turn * 12.0 + 0.5) - 0.5) / 12.0 * 6.2831853 * r;
      float m = abs(fract(turn * 60.0 + 0.5) - 0.5) / 60.0 * 6.2831853 * r;
      float ink = smoothstep(0.018 + w, 0.018, h) * step(0.76, r) * step(r, 0.92) + smoothstep(0.006 + w, 0.006, m) * step(0.86, r) * step(r, 0.92);
      vec3 hands = vec3(floor(day) / 60.0, day / 3600.0, day / 43200.0);
      vec2 a = vec2(sin(hands.z * 6.2831853), cos(hands.z * 6.2831853));
      vec2 b = vec2(sin(hands.y * 6.2831853), cos(hands.y * 6.2831853));
      vec2 s = vec2(sin(hands.x * 6.2831853), cos(hands.x * 6.2831853));
      ink = max(ink, smoothstep(0.034 + w, 0.034, abs(p.x * a.y - p.y * a.x)) * step(-0.08, dot(p, a)) * step(dot(p, a), 0.5));
      ink = max(ink, smoothstep(0.022 + w, 0.022, abs(p.x * b.y - p.y * b.x)) * step(-0.1, dot(p, b)) * step(dot(p, b), 0.76));
      ink = max(ink, smoothstep(0.05 + w, 0.05, r));
      float red = smoothstep(0.008 + w, 0.008, abs(p.x * s.y - p.y * s.x)) * step(-0.16, dot(p, s)) * step(dot(p, s), 0.82);
      c = mix(c, vCol2, min(ink, 1.0));
      c = mix(c, vec3(0.5, 0.05, 0.03), red);
      gl_FragColor = vec4(show(c), 1.0);`,
  },
  // a turning mirror ball's spots wandering over floor and walls
  spin: {
    additive: true,
    fragment: /* glsl */ `
      vec2 q = vW.xz - vInfo.zw * 0.0;
      float a = uClock * 0.12;
      vec2 r = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a)) * 1.05;
      vec2 i = floor(r), f = fract(r) - 0.5;
      vec2 o = vec2(hash(i), hash(i + 5.0)) - 0.5;
      float s = smoothstep(0.17, 0.05, length(f - o * 0.6)) * step(0.45, hash(i + 11.0));
      float edge = smoothstep(1.0, 0.6, length(vUv - 0.5) * 2.0);
      gl_FragColor = vec4(mix(vCol, vCol2, hash(i + 3.0)) * s * edge * 0.34, 1.0);`,
  },
  // cloth on a pole edge (u = 0): ripples run to the free side; `v` 1 = hangs from its top edge
  flag: {
    double: true,
    vertex: /* glsl */ `
      float free = aInfo.z > 0.5 ? 1.0 - uv.y : uv.x;
      q.z += (sin(uClock * 3.2 - free * 7.0 + aInfo.w) * 0.09 + sin(uClock * 1.4 + aInfo.w * 2.0) * 0.06) * free;
      vW = turned(q, aInfo.x, aInfo.y) + aAt;
      gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);`,
    fragment: /* glsl */ `
      vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
      float l = 0.62 + 0.38 * abs(dot(n, normalize(vec3(0.35, 0.75, 0.55))));
      float band = smoothstep(0.32, 0.34, vUv.y) * smoothstep(0.68, 0.66, vUv.y);
      gl_FragColor = vec4(show(mix(vCol, vCol2, band) * l), 1.0);`,
  },
  // light panels of a dance floor
  floor: {
    additive: true,
    fragment: /* glsl */ `
      vec2 g = vUv * vInfo.zz;
      vec2 i = floor(g), f = fract(g) - 0.5;
      float h = hash(i + floor(uClock * 0.9 + hash(i) * 3.0));
      float on = smoothstep(0.35, 0.9, h) * (0.55 + 0.45 * sin(uClock * 2.2 + hash(i) * 6.28));
      vec2 e = smoothstep(vec2(0.47), vec2(0.36), abs(f));
      vec3 c = mix(vCol, vCol2, hash(i + 2.0));
      if (uBeat.w > 0.01) { // three patterns, each for sixteen beats: chance, squares in turn, rings from the middle
        float b = floor(uBeat.x), kind = mod(floor(uBeat.x / 16.0), 3.0), n = floor(vInfo.z + 0.5);
        float ring = floor(length(i + 0.5 - n * 0.5));
        float lit = kind < 0.5 ? step(0.6, hash(i + b * 3.1)) : kind < 1.5 ? step(0.5, fract((i.x + i.y + b) * 0.5)) : step(mod(ring - b + 0.25, 4.0), 0.5);
        lit = max(lit, uWild * step(0.4, hash(i + floor(uBeat.x * 2.0))));
        vec3 d = tintOf(kind < 1.5 ? floor(hash(i + b) * 3.0) : ring);
        c = mix(c, d, uBeat.w);
        on = mix(on, lit * (0.3 + (0.45 + 0.75 * uBeat.z) * uBeat.y) + 0.05, uBeat.w);
      }
      gl_FragColor = vec4(c * on * e.x * e.y * 0.5, 1.0);`,
  },
  // moving steps of an escalator: stripes that travel along the slope
  stairs: {
    fragment: /* glsl */ `
      float s = fract(vUv.y * vInfo.z - uClock * 0.55 * sign(vInfo.w));
      float rib = 0.75 + 0.25 * step(0.5, fract(vUv.x * 34.0));
      float edge = smoothstep(0.0, 0.05, s) * smoothstep(1.0, 0.94, s);
      vec3 c = mix(vec3(0.75, 0.6, 0.05), vCol * rib * (0.45 + 0.55 * s), edge);
      gl_FragColor = vec4(show(c), 1.0);`,
  },
};

const PIECES: Record<Effect['k'], (e: Effect) => Piece> = {
  beam: (e) => cone(e.s[0], e.s[1], e.s[2]),
  laser: (e) => {
    const a = sheet(e.s[0], e.s[2]);
    const b: Piece = { position: [], uv: [...a.uv], index: a.index.map((i) => i + 4) };
    for (let i = 0; i < a.position.length; i += 3) {
      a.position[i + 1] = a.position[i + 1]! - e.s[2] / 2;
      b.position.push(a.position[i + 2]!, a.position[i + 1]!, a.position[i]!);
    }
    const uv = [...a.uv, ...b.uv].map((v, i) => (i % 2 ? 1 - v : v));
    return { position: [...a.position, ...b.position], uv, index: [...a.index, ...b.index] };
  },
  screen: (e) => sheet(e.s[0], e.s[1]),
  glow: (e) => sheet(e.s[0], e.s[0]),
  aura: () => ({ position: [-1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0], uv: [0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 1, 1, 1, 1], index: [0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6] }),
  string: (e) => sheet(e.s[0], e.s[0]),
  water: (e) => ((e.v ?? 0) > 1.5 ? mat(e.s[0], e.s[2], 40, 60) : mat(e.s[0], e.s[2])),
  jet: (e) => {
    const s = sheet(e.s[0], e.s[1]);
    for (let i = 1; i < s.position.length; i += 3) s.position[i] = s.position[i]! + e.s[1] / 2;
    return s;
  },
  flame: (e) => {
    const s = sheet(e.s[0], e.s[1]);
    for (let i = 1; i < s.position.length; i += 3) s.position[i] = s.position[i]! + e.s[1] / 2;
    return s;
  },
  spin: (e) => mat(e.s[0], e.s[2]),
  flag: (e) => {
    const s = sheet(e.s[0], e.s[1], 10, 8);
    if ((e.v ?? 0) < 0.5) for (let i = 0; i < s.position.length; i += 3) s.position[i] = s.position[i]! + e.s[0] / 2;
    else for (let i = 1; i < s.position.length; i += 3) s.position[i] = s.position[i]! - e.s[1] / 2;
    return s;
  },
  steam: (e) => {
    const s = sheet(e.s[0], e.s[1]);
    for (let i = 1; i < s.position.length; i += 3) s.position[i] = s.position[i]! + e.s[1] / 2;
    return s;
  },
  // x runs from the window into the room
  shaft: (e) => {
    const s = sheet(e.s[1], e.s[0], 6, 1);
    for (let i = 0; i < s.position.length; i += 3) s.position[i] = s.position[i]! + e.s[1] / 2;
    return s;
  },
  // every speck is a small square whose four corners share three random numbers (its place in the box); the box travels in the second colour
  motes: (e) => {
    const p: Piece = { position: [], uv: [], index: [] };
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < (e.v ?? 40); i++) {
      const at = [rnd(), rnd(), rnd()];
      for (const c of [0, 0, 1, 0, 1, 1, 0, 1]) p.uv.push(c);
      for (let k = 0; k < 4; k++) p.position.push(...at);
      p.index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    }
    return p;
  },
  clock: (e) => sheet(e.s[0], e.s[1]),
  floor: (e) => mat(e.s[0], e.s[2]),
  stairs: (e) => mat(e.s[0], e.s[2]),
};

/** Light that only hangs in the air: the first to go on an old phone. */
const AIR: ReadonlySet<Effect['k']> = new Set<Effect['k']>(['beam', 'glow', 'aura', 'steam', 'shaft', 'motes']);

export function buildEffects(list: readonly Effect[], u: VenueUniforms): Effects {
  const objects: THREE.Mesh[] = [];
  const kinds = [...new Set(list.map((e) => e.k))];
  for (const k of kinds) {
    const look = LOOKS[k];
    const g = merge(list.filter((e) => e.k === k).map((e) => ({ e, piece: PIECES[k](e) })));
    const m = new THREE.ShaderMaterial({
      uniforms: { uClock: u.uClock, uDay: u.uDay, uHead: u.uHead, uEnv: u.uEnv, uEnvRange: u.uEnvRange, uBeat: u.uBeat, uTint: u.uTint, uWild: u.uWild },
      vertexShader: [VERTEX, SHOW, k === 'aura' ? VEIL.split('float grain')[0] : '', TURN, 'void main() {', PLACE, look.vertex ?? END, '}'].join(''),
      fragmentShader: [HEAD, SHOW, k === 'screen' ? PICTURES : '', look.env ? 'uniform sampler2D uEnv; uniform float uEnvRange;' : '', 'void main() {', look.fragment, '}'].join(''),
      transparent: !!(look.additive || look.transparent),
      depthWrite: !(look.additive || look.transparent),
      blending: look.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      side: look.double ? THREE.DoubleSide : THREE.FrontSide,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = look.additive ? 8 : look.transparent ? 4 : 0;
    mesh.userData.air = AIR.has(k);
    objects.push(mesh);
  }
  return {
    objects,
    dispose() {
      for (const o of objects) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    },
  };
}
