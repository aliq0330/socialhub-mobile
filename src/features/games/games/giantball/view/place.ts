import * as THREE from 'three';

import { large } from '@/core/gl/halve';

import { loadModel, loadPicture, meshGeometry, packed } from '../../../kit/stage/assets';
import { RANGE, createMotes, rest } from '../../../kit/stage/baked';
import { createCastShadow } from '../../../kit/stage/castShadow';
import { GOAL, Z } from '../engine/field';
import type { PlaceId } from '../engine/places';
import { TEAMS } from '../skins';

import { createClaw, createTrack } from './extras';
import { MIRRORED, THROWN, createDome, createGates } from './gates';
import { SUN, type Street, type StreetState, type StreetStyle } from './street';

/**
 * The winter square, the harbour and the moon base: one half of each, built and lit in Blender (`tools/games/giantball/places.py`) and drawn twice, the second time
 * turned round. The game adds what moves and what belongs to the teams: lines, nets, boards, sky, snow, the claw of the crane, the light of the ball.
 */
type Id = Exclude<PlaceId, 'street'>;
const PACK = { winter: 'giantballwinter', harbor: 'giantballharbor', moon: 'giantballmoon' } as const;
const DIGITS = packed('giantball', 'digits.jpg');
const GRAIN = packed('giantball', 'asphalt.jpg');
/** Triangles an old phone draws of a half: the pieces lie from the largest to the smallest (`worlds/order.py`). */
const FEW: Readonly<Record<Id, number>> = { winter: 15000, harbor: 15000, moon: 11000 };

interface Look {
  gain: number;
  /** Top, middle and foot of the sky, and what far walls fade into. */
  sky: readonly [string, string, string]; haze: string; fog: number;
  /** The light people and things stand in: in the middle of the square and along the walls. */
  mid: string; edge: string;
  /** Lamps for people: above, below, the strongest. */
  over: string; under: string; soft: number; key: string; hard: number;
  /** How bright the bare ground is in the picture, the colour of the lines, how much they cover, how strong the grain is. */
  ground: number; line: string; cover: number; grain: number;
}
const LOOKS: Readonly<Record<Id, Look>> = {
  winter: { gain: 1.1, sky: ['#050A26', '#1B2C66', '#5A5E9A'], haze: '#3A4C86', fog: 0.0034, mid: '#B9B4C4', edge: '#FFD9A8', over: '#DCE6FF', under: '#C9B7AE', soft: 1.9, key: '#FFE2BC', hard: 1.9, ground: 0.34, line: '#C8402E', cover: 0.62, grain: 0.3 },
  harbor: { gain: 1.1, sky: ['#221B3E', '#7A3A52', '#F09A5A'], haze: '#8A5A62', fog: 0.0030, mid: '#C8BCC0', edge: '#FFDDB0', over: '#F0DCE4', under: '#6E5A58', soft: 1.8, key: '#FFD9AE', hard: 2.1, ground: 0.2, line: '#F6F2E6', cover: 0.8, grain: 0.6 },
  moon: { gain: 1.1, sky: ['#02030A', '#060A1C', '#0C1434'], haze: '#22305C', fog: 0.0018, mid: '#B4C4E0', edge: '#E4F0FF', over: '#D8E8FF', under: '#4E5A78', soft: 1.7, key: '#F2F7FF', hard: 2.3, ground: 0.24, line: '#DFF4FF', cover: 0.7, grain: 0.45 },
};

const VARY = 'varying vec3 w; '; // i18n-ignore: shader code
const WORLD = 'vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p;'; // i18n-ignore: shader code
const END = /* i18n-ignore: shader code */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

/** What a place adds to the street: lamps of its own, and what stands about instead of cars. */
export interface Square extends Street {
  lamps: Pick<Look, 'over' | 'under' | 'soft' | 'key' | 'hard'>;
  thing: { geometry: THREE.BufferGeometry; material: THREE.Material; tone: THREE.Color };
}

export async function loadPlace(id: Id, quality: { reflections: boolean; detail: number; ultra?: boolean }, style: StreetStyle & { motion: boolean }): Promise<Square> {
  const few = quality.detail < 1;
  const look = LOOKS[id];
  const [floorModel, floorPicture, walls, wallPicture, digits, grain] = await Promise.all([loadModel(packed(PACK[id], 'ground.glb')), loadPicture(packed(PACK[id], 'ground.jpg')), loadModel(packed(PACK[id], 'walls.glb')), loadPicture(packed(PACK[id], 'walls.jpg')), loadPicture(DIGITS), loadPicture(GRAIN, { repeat: 1 })]);
  large(floorPicture);
  large(wallPicture);
  floorPicture.anisotropy = 8;
  const group = new THREE.Group();
  const teams = TEAMS.map((c) => new THREE.Color(c));
  // the sky one bought for the street hangs over the square and the harbour too, and tints every light a little
  const bought = style.sky[3] !== '#FFFFFF';
  const sky = bought && id !== 'moon' ? style.sky : look.sky;
  const shared = {
    time: { value: 0 }, haze: { value: new THREE.Color(look.haze).multiplyScalar(0.55) }, shade: { value: new THREE.Color('#FFFFFF').lerp(new THREE.Color(style.sky[3]), 0.7).multiplyScalar(look.gain * RANGE) },
    ball: { value: new THREE.Vector4(0, 13, 0, 5) }, ballTone: { value: new THREE.Color() }, a: { value: teams[0]! }, b: { value: teams[1]! }, cheer: { value: new THREE.Vector2(0, 0) },
  };
  const LIT = /* i18n-ignore: shader code */ `
    uniform vec4 ball; uniform vec3 ballTone; uniform vec3 haze; uniform vec3 shade;
    vec3 fromBall(vec3 at, vec3 n) { vec3 d = ball.xyz - at; float l = length(d); float far = max(l - ball.w, 0.3); return ballTone * (0.5 + 0.5 * dot(n, d / l)) * 5.0 / (7.0 + far * far); }
    vec3 misty(vec3 c, vec3 at) { float f = 1.0 - exp(-max(0.0, distance(at, cameraPosition) - 20.0) * ${look.fog.toFixed(4)}); return mix(c, haze, f); }`;

  /* ------------------------------------------------ walls: the picture, the light of the ball, a wave of the scorers' colour after a goal */
  const solid = new THREE.ShaderMaterial({
    uniforms: { ...shared, map: { value: wallPicture } },
    vertexShader: `varying vec2 u; ${VARY} void main() { u = uv; ${WORLD} }`, // i18n-ignore: shader code
    fragmentShader: /* i18n-ignore: shader code */ `uniform sampler2D map; uniform vec3 a; uniform vec3 b; uniform vec2 cheer; uniform float time; varying vec2 u; ${VARY} ${LIT}
      void main() {
        vec3 raw = texture2D(map, u).rgb; vec3 c = raw * shade;
        ${few ? '' : 'vec3 n = normalize(cross(dFdx(w), dFdy(w))); c += raw * fromBall(w, n) * 2.2;'}
        // the nearer to the goal, the sooner: the wave runs over the houses
        float side = step(0.0, w.z); float k = mix(cheer.x, cheer.y, side); float run = fract(time * 0.9) * 90.0; float d = distance(w, vec3(0.0, 8.0, side * 144.0 - 72.0));
        c += mix(a, b, side) * k * (0.10 + 0.55 * exp(-abs(d - run) * 0.16)) * (0.25 + dot(raw, vec3(0.6)));
        gl_FragColor = vec4(misty(c, w), 1.0); ${END}
      }`,
  });
  const half = meshGeometry(walls, 'walls');
  if (few) half.setDrawRange(0, FEW[id] * 3);
  const cast = quality.ultra ? createCastShadow(SUN, 56, 1536) : null;
  const marks = {
    ...shared, map: { value: floorPicture }, grain: { value: grain }, line: { value: new THREE.Color(look.line) },
    outlines: { value: cast?.texture ?? null }, castFrom: { value: cast?.from ?? new THREE.Matrix4() }, castDot: { value: cast?.dot ?? 0 },
    feet: { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, 0, 99)) },
  };
  const floor = new THREE.ShaderMaterial({
    uniforms: marks, defines: cast ? { CAST: '' } : {},
    vertexShader: `varying vec2 u; ${VARY} void main() { u = uv; ${WORLD} }`, // i18n-ignore: shader code
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform sampler2D map; uniform sampler2D grain; uniform vec3 a; uniform vec3 b; uniform vec3 line; uniform vec3 feet[8]; uniform vec2 cheer; uniform float time; varying vec2 u; ${VARY} ${LIT}
      #ifdef CAST
      ${THROWN}
      #endif
      float stroke(float d, float half_) { float e = fwidth(d) + 0.001; return 1.0 - smoothstep(half_ - e, half_ + e, abs(d)); }
      void main() {
        vec3 raw = texture2D(map, u).rgb * ${RANGE.toFixed(1)}; float ax = abs(w.x), az = abs(w.z), side = step(0.0, w.z); vec3 team = mix(a, b, side);
        vec3 g = texture2D(grain, w.xz * 0.23).rgb; raw *= 1.0 + ${look.grain.toFixed(2)} * (g.g * 2.9 - 1.0) * smoothstep(60.0, 8.0, distance(w, cameraPosition));
        float lit = dot(raw, vec3(0.333)) / ${look.ground.toFixed(3)};
        float paint = stroke(w.z, 0.17) * step(ax, 26.0); paint = max(paint, stroke(length(w.xz) - 11.0, 0.17) * ${id === 'moon' ? '0.0' : '1.0'}); paint = max(paint, 1.0 - smoothstep(0.55, 0.62, length(w.xz)));
        paint = max(paint, stroke(az - 52.0, 0.17) * step(ax, 19.0)); paint = max(paint, stroke(ax - 19.0, 0.17) * step(52.0, az) * step(az, 71.9)); paint = max(paint, stroke(length(vec2(w.x, az - 52.0)) - 9.0, 0.15) * step(az, 52.0));
        vec3 c = mix(raw, line * ${look.ground.toFixed(3)} * 2.0 * lit, paint * (0.55 + 0.45 * smoothstep(0.16, 0.34, g.r)) * ${look.cover.toFixed(2)});
        ${id === 'winter' ? 'vec3 cell = floor(vec3(w.xz * 9.0, 1.0)); float spark = fract(sin(dot(cell, vec3(12.98, 78.23, 37.7))) * 43758.5); vec3 see = normalize(cameraPosition - w); c += vec3(0.8, 0.9, 1.0) * step(0.985, spark) * pow(0.5 + 0.5 * sin(spark * 900.0 + see.x * 40.0 + see.z * 40.0), 12.0) * smoothstep(26.0, 4.0, distance(w, cameraPosition)) * 0.7;' : ''}
        c *= shade / ${RANGE.toFixed(1)};
        c += raw * fromBall(w, vec3(0.0, 1.0, 0.0)) * 2.2;
        float up = max(0.0, ball.y - ball.w); float d2 = distance(w.xz, ball.xz) / (ball.w * (0.95 + up * 0.035)); float dim = 1.0 - 0.66 * exp(-d2 * d2 * 1.5) / (1.0 + up * 0.09);
        #ifdef CAST
        for (int i = 0; i < 8; i++) { vec2 e = w.xz - feet[i].xy; dim *= 1.0 - 0.42 * exp(-dot(e, e) * 5.0) * max(0.0, 1.0 - feet[i].z * 0.5); }
        dim *= 1.0 - 0.6 * thrown(w);
        #else
        for (int i = 0; i < 8; i++) { vec2 e = w.xz - feet[i].xy; dim *= 1.0 - 0.6 * exp(-dot(e, e) * 3.2) * max(0.0, 1.0 - feet[i].z * 0.12); }
        #endif
        c *= dim;
        // the box glows a little in the colour of its team, the goal line more
        float box = step(az, 72.0) * step(52.0, az) * step(ax, 19.0); float net = box * (0.10 + 0.30 * step(0.86, fract((w.x + az) * 0.25))) * (0.5 + 0.5 * smoothstep(52.0, 72.0, az));
        c += team * (net * 0.5 + stroke(az - 72.0, 0.35) * step(ax, 13.0) * 3.0 + step(72.0, az) * 0.10) * (1.0 + 3.0 * mix(cheer.x, cheer.y, side));
        gl_FragColor = vec4(misty(c, w), 1.0); ${END}
      }`,
  });
  const ground = meshGeometry(floorModel, 'ground');
  for (const turn of [0, Math.PI]) for (const [g, m] of [[half, solid], [ground, floor]] as const) { const mesh = new THREE.Mesh(g, m); mesh.rotation.y = turn; group.add(mesh); }
  group.add(new THREE.Mesh(meshGeometry(walls, 'middle'), solid));

  /* ------------------------------------------------ the bars round the goals in the colours of the teams */
  const t = 0.5;
  const bars = [-1, 1].map((s, i) => {
    const mat = new THREE.MeshBasicMaterial({ color: teams[i]!.clone().multiplyScalar(1.9), toneMapped: false });
    for (const [w, h, x, y] of [[t, GOAL.high + t, -GOAL.half - t / 2, (GOAL.high + t) / 2], [t, GOAL.high + t, GOAL.half + t / 2, (GOAL.high + t) / 2], [GOAL.half * 2 + t * 2, t, 0, GOAL.high + t / 2]] as const) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.5), mat); m.position.set(x, y, s * (Z - 1.1)); group.add(m); }
    return { mat, own: mat.color.clone() };
  });
  const gates = createGates(group, shared, teams, digits, quality.ultra === true);

  /* ------------------------------------------------ the sky, and what floats */
  if (id === 'moon') group.add(createSpace(shared.time, style.sky, few)); else group.add(createDome(shared, [...sky]));
  if (style.motion) {
    if (id === 'winter') group.add(createMotes(few ? 150 : 480, [0, 0, 0, 62, 40, 150], { color: '#C8D4F0', size: 0.1, rise: -0.05, sway: 1.1, blink: 0.1 }, shared.time));
    else group.add(createMotes(few ? 24 : 70, [0, 0.5, 0, 56, 18, 140], id === 'moon' ? { color: '#9FC4FF', size: 0.09, rise: 0.008, sway: 1.2, blink: 0.5 } : { color: '#FFC27A', size: 0.08, rise: 0.02, sway: 1.0, blink: 0.6 }, shared.time));
  }
  rest(group);
  const claw = id === 'harbor' ? createClaw(teams) : null;
  const track = id === 'winter' ? createTrack(few ? 30 : 60) : null;
  if (claw) group.add(claw.group);
  if (track) group.add(track.mesh);
  group.traverse((o) => o.layers.enable(MIRRORED));

  /* ------------------------------------------------ the light people stand in */
  const [mid, edge] = [new THREE.Color(look.mid), new THREE.Color(look.edge).multiplyScalar(1.15)];
  // what the polished ball mirrors: the walls of this place instead of the street's
  const shine = new THREE.DataTexture(new Uint8Array([...edge.clone().multiplyScalar(0.3).toArray().map((x) => Math.min(255, x * 255)), 255]), 1, 1);
  shine.needsUpdate = true;
  const seam = new THREE.Color(style.seam);
  const fire = new THREE.Color('#FF7A22');
  const plain = new THREE.MeshBasicMaterial({ map: wallPicture });
  let time = 0;
  return {
    group, shine, haze: shared.haze.value,
    lamps: look,
    thing: { geometry: meshGeometry(walls, 'thing'), material: plain, tone: shared.shade.value.clone() },
    lightAt(x, z, out) { const k = Math.max(0, Math.min(1, (Math.max(Math.abs(x) / 30, Math.abs(z) / 72) - 0.35) / 0.65)); return out.copy(mid).lerp(edge, k); },
    hit: gates.hit,
    update(dt: number, s: StreetState) {
      time += dt;
      shared.time.value = time % 1000;
      shared.ball.value.set(s.ball.x, s.ball.y, s.ball.z, s.radius);
      shared.ballTone.value.copy(seam).lerp(fire, Math.min(1, s.hot * 1.4)).multiplyScalar(s.radius < 0.5 ? 0 : 1.1 + s.hot * 2.6);
      shared.cheer.value.set(s.scorer === 1 ? s.cheer : 0, s.scorer === 0 ? s.cheer : 0);
      bars.forEach((q, i) => q.mat.color.copy(q.own).multiplyScalar(1 + (s.scorer === 1 - i ? s.cheer : 0) * (1 + Math.sin(time * 26)) * 0.7));
      gates.update(dt, s);
      for (let i = 0; i < 8; i += 1) { const f = s.feet[i]; marks.feet.value[i]!.set(f ? f[0] : 0, f ? f[1] : 0, f ? f[2] : 99); }
      claw?.update(dt, s);
      track?.update(s);
    },
    reflect(renderer, scene, _camera, near) { cast?.draw(renderer, scene, near.x, near.z); },
    lighten() {},
    dispose() { cast?.dispose(); shine.dispose(); for (const x of [floorPicture, wallPicture, digits, grain]) x.dispose(); },
  };
}

/** Space over the dome: stars, a band of haze and the Earth, half in the light. */
function createSpace(time: { value: number }, tint: readonly string[], few: boolean): THREE.Mesh {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(420, 28, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { time, tint: { value: new THREE.Color(tint[1] ?? '#2B2F78') } }, defines: few ? {} : { RICH: '' },
    vertexShader: 'varying vec3 d; void main() { d = normalize(position); vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }', // i18n-ignore: shader code
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform float time; uniform vec3 tint; varying vec3 d;
      float h(vec3 p) { return fract(sin(dot(p, vec3(12.98, 78.23, 37.7))) * 43758.5); }
      float n(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main() {
        vec3 v = normalize(d); float band = exp(-pow(dot(v, normalize(vec3(0.55, 0.45, -0.7))) * 3.2, 2.0));
        vec3 c = vec3(0.004, 0.006, 0.016) + tint * 0.05 * (1.0 - v.y);
        #ifdef RICH
        float dust = n(v * 6.0) * 0.6 + n(v * 15.0) * 0.4; c += mix(tint, vec3(0.55, 0.6, 0.9), 0.5) * band * smoothstep(0.3, 0.9, dust) * 0.28;
        #endif
        for (int i = 0; i < 2; i++) { float s = i == 0 ? 110.0 : 210.0; vec3 g = floor(v * s); float r = h(g + float(i)); vec3 f = fract(v * s) - 0.5; c += mix(vec3(1.0, 0.86, 0.7), vec3(0.75, 0.86, 1.0), fract(r * 91.0)) * step(0.9945 - band * 0.006, r) * smoothstep(0.42, 0.0, length(f)) * (0.7 + 0.3 * sin(time * 1.6 + r * 700.0)) * (i == 0 ? 1.1 : 0.6); }
        // the Earth stands over one corner, big enough to be seen from everywhere
        vec3 to = normalize(vec3(-0.50, 0.62, -0.62)); vec3 x = normalize(cross(to, vec3(0.0, 1.0, 0.0))); vec3 y = cross(x, to); vec2 q = vec2(dot(v, x), dot(v, y)) / 0.20; float r2 = dot(q, q);
        if (dot(v, to) > 0.0) {
          float air = exp(-max(0.0, sqrt(r2) - 1.0) * 14.0) * step(1.0, r2); float day = smoothstep(-0.35, 0.5, dot(vec3(q, 0.3), normalize(vec3(0.7, 0.45, 0.45)))); c += vec3(0.20, 0.48, 1.0) * air * (0.15 + 0.55 * day);
          if (r2 < 1.0) {
            vec3 m = vec3(q, sqrt(1.0 - r2)); float sun = dot(m, normalize(vec3(0.7, 0.45, 0.45))); float turn = time * 0.006; vec3 o = vec3(m.x * cos(turn) + m.z * sin(turn), m.y, -m.x * sin(turn) + m.z * cos(turn));
            float land = n(o * 2.2 + 3.0) * 0.6 + n(o * 5.0) * 0.28 + n(o * 12.0) * 0.12; float cloud = n(o * 3.0 + vec3(0.0, 9.0, time * 0.01)) * 0.55 + n(o * vec3(7.0, 11.0, 7.0)) * 0.3 + n(o * 19.0) * 0.15;
            vec3 e = mix(vec3(0.02, 0.13, 0.38), mix(vec3(0.10, 0.30, 0.09), vec3(0.46, 0.36, 0.20), smoothstep(0.55, 0.72, land)), smoothstep(0.50, 0.53, land)); e = mix(e, vec3(0.9, 0.93, 0.96), smoothstep(0.84, 0.90, abs(o.y) + land * 0.1)); e = mix(e, vec3(0.95), smoothstep(0.52, 0.72, cloud) * 0.85);
            float k = smoothstep(-0.10, 0.45, sun); vec3 night = vec3(1.0, 0.68, 0.32) * step(0.74, n(o * 38.0)) * smoothstep(0.5, 0.56, land) * 0.5;
            e = e * (0.012 + 1.05 * k) + night * (1.0 - smoothstep(-0.2, 0.05, sun)) + vec3(0.25, 0.55, 1.0) * pow(1.0 - m.z, 2.6) * (0.08 + 0.75 * k); c = mix(c, e, smoothstep(1.0, 0.985, r2));
          }
        }
        gl_FragColor = vec4(c, 1.0); ${END}
      }`,
  }));
  dome.frustumCulled = false; dome.renderOrder = -10;
  return dome;
}
