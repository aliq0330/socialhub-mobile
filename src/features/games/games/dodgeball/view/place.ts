import * as THREE from 'three';

import { large } from '@/core/gl/halve';

import { loadModel, loadPicture, meshGeometry, packed } from '../../../kit/stage/assets';
import { OUT, RANGE, bakedMaterial, createMotes, rest, type Air } from '../../../kit/stage/baked';
import { createCrowd, type Seat } from '../../../kit/stage/crowd';
import { loadCrowd } from '../../../kit/stage/crowdPictures';
import { drawn } from '../../../kit/stage/pictures';
import { BOARDS } from '../engine/court';
import { VENTS, WAVE, blows, water, waveSoon, type PlaceId } from '../engine/places';
import { TEAMS, type Floor, type Light } from '../skins';
import type { Hall } from './hall';

/**
 * The beach, the roof and the rink: models with their light in the picture (`tools/games/dodgeball/places.py`). The game adds what moves: sea and waves, nets, air from
 * the blowers, sky, snow. Paint and lines of the court come from the same mask as in the sports hall, in the colours of the own floor.
 */
type Id = Exclude<PlaceId, 'gym'>;
const PACK = { beach: 'dodgeballbeach', roof: 'dodgeballroof', ice: 'dodgeballice' } as const;
const MASK = packed('dodgeball', 'court.jpg');
/** Triangles an old phone draws of each part: the pieces lie from the largest to the smallest (`worlds/order.py`). */
const FEW: Readonly<Record<Id, { near: number; end: number; far: number }>> = { beach: { near: 9000, end: 6500, far: 15000 }, roof: { near: 9000, end: 5000, far: 11000 }, ice: { near: 12000, end: 8000, far: 12000 } };

interface Look {
  gain: number; air: Air;
  /** How bright the bare ground is in the picture, and how much paint and lines cover. */
  ground: number; paint: number; line: number;
  /** Light for people and balls: from above, from below, the strongest lamp, where it stands. */
  sky: string; earth: string; soft: number; key: string; hard: number; from: readonly [number, number, number]; rim: number;
  /** Shirts in the stands: how dark. */
  dim: number;
}
const LOOKS: Readonly<Record<Id, Look>> = {
  beach: { gain: 1, air: { color: new THREE.Color('#F2B48A'), from: 26, to: 95, most: 0.5 }, ground: 0.42, paint: 0.64, line: 0.9, sky: '#CFE0FF', earth: '#C98F5A', soft: 1.5, key: '#FFC88E', hard: 3.1, from: [7, 4.2, -2.2], rim: 0.5, dim: 0.92 },
  roof: { gain: 1.25, air: { color: new THREE.Color('#4A3478'), from: 30, to: 90, most: 0.5 }, ground: 0.12, paint: 0.72, line: 0.92, sky: '#CBB8FF', earth: '#4E3C66', soft: 1.5, key: '#FFE2BE', hard: 2.0, from: [-2.5, 7, 3.5], rim: 1.5, dim: 0.5 },
  ice: { gain: 1.05, air: { color: new THREE.Color('#4E77B8'), from: 26, to: 92, most: 0.5 }, ground: 0.33, paint: 0.42, line: 0.9, sky: '#CFE6FF', earth: '#8FB4D8', soft: 1.75, key: '#FFF0DA', hard: 1.8, from: [-2.5, 7, 3.5], rim: 1.1, dim: 0.62 },
};
export type PlaceLook = Look;
/** The camera must see this far: sky and sea. */
export const FAR = 150;

/** People on the steps (`stands` in places.py): beside both halves, on the beach only away from the sea. */
function seatsOf(id: Id, few: boolean, rand: () => number): { seats: Seat[]; teams: number[] } {
  const seats: Seat[] = [];
  const teams: number[] = [];
  for (const side of id === 'beach' ? [-1] : [-1, 1]) for (const s of [-1, 1]) for (let r = 0; r < 3; r += 1) for (let z = 1.5; z < 8.1; z += few ? 0.86 : 0.58) {
    if (rand() > 0.84) continue;
    seats.push({ x: side * (7.9 + r * 0.85 + (rand() - 0.5) * 0.12), y: 0.54 + r * 0.5, z: s * (z + (rand() - 0.5) * 0.14), s: 0.94 + rand() * 0.2, phase: rand() * 6.3 });
    teams.push(rand() < 0.66 ? (s > 0 ? 0 : 1) : 2 + Math.floor(rand() * 5));
  }
  return { seats, teams };
}

const SKY: Readonly<Record<Id, string>> = /* i18n-ignore: shader code */ {
  beach: `
    vec3 sun = normalize(vec3(30.0, 11.0, -9.0)); float up = max(d.y, 0.0); float k = max(dot(d, sun), 0.0);
    vec3 c = mix(vec3(1.0, 0.62, 0.36), vec3(0.42, 0.55, 0.86), smoothstep(0.0, 0.34, up)); c = mix(c, vec3(0.14, 0.27, 0.62), smoothstep(0.25, 0.95, up));
    float side = pow(k, 3.0); c += vec3(0.55, 0.22, 0.05) * side * (1.0 - up);
    #ifdef CLOUDS
    vec2 q = d.xz / (up + 0.16); float n = cloud(q * 0.9 + t * 0.006); float w = smoothstep(0.52, 0.80, n) * smoothstep(0.02, 0.14, up); vec3 lit = mix(vec3(1.0, 0.66, 0.50), vec3(1.0, 0.90, 0.74), smoothstep(0.55, 0.95, n)); c = mix(c, lit + side * 0.3, w * 0.75);
    #endif
    c += vec3(1.0, 0.82, 0.52) * (smoothstep(0.9975, 0.9988, k) * 2.0 + pow(k, 220.0) * 0.7 + pow(k, 18.0) * 0.22);`,
  roof: `
    float up = max(d.y, 0.0); vec3 c = mix(vec3(0.42, 0.16, 0.34), vec3(0.09, 0.06, 0.20), smoothstep(0.0, 0.42, up)); c = mix(c, vec3(0.018, 0.016, 0.07), smoothstep(0.3, 0.9, up));
    vec3 moon = normalize(vec3(-0.45, 0.42, -0.9)); float k = dot(d, moon); vec2 m = vec2(dot(d, normalize(cross(moon, vec3(0.0, 1.0, 0.0)))), d.y - moon.y); float disc = smoothstep(0.0345, 0.033, length(m)) * step(0.0, k); c = mix(c, vec3(1.0, 0.94, 0.82) * (0.84 + 0.16 * sin(m.x * 190.0) * sin(m.y * 160.0 + 1.3)), disc); c += vec3(0.45, 0.35, 0.5) * pow(max(k, 0.0), 90.0) * 0.5;
    #ifdef CLOUDS
    vec3 g = floor(d * 130.0); float h = fract(sin(dot(g, vec3(12.99, 78.23, 37.7))) * 43758.5); vec3 f = fract(d * 130.0) - 0.5; c += vec3(0.9, 0.9, 1.0) * step(0.9965, h) * smoothstep(0.35, 0.0, length(f)) * smoothstep(0.1, 0.4, up) * (0.6 + 0.4 * sin(t * 2.0 + h * 900.0));
    #endif`,
  ice: `
    float up = max(d.y, 0.0); vec3 c = mix(vec3(0.20, 0.36, 0.62), vec3(0.035, 0.07, 0.22), smoothstep(0.0, 0.5, up)); c = mix(c, vec3(0.010, 0.018, 0.075), smoothstep(0.4, 1.0, up));
    #ifdef CLOUDS
    vec3 g = floor(d * 130.0); float h = fract(sin(dot(g, vec3(12.99, 78.23, 37.7))) * 43758.5); vec3 f = fract(d * 130.0) - 0.5; c += vec3(0.85, 0.92, 1.0) * step(0.9955, h) * smoothstep(0.35, 0.0, length(f)) * smoothstep(0.1, 0.4, up);
    #endif
    float a = atan(d.x, d.z); for (int i = 0; i < CURTAINS; i++) { float n = float(i); float at = 0.30 + 0.15 * n + 0.07 * sin(a * (2.0 + n) + t * 0.10 + n * 2.1) + 0.035 * sin(a * 7.0 - t * 0.16 + n); float y = up - at; float ray = 0.62 + 0.38 * sin(a * 46.0 + sin(a * 9.0 + t * 0.3) * 4.0 + n * 3.0);
      float b = smoothstep(-0.02, 0.012, y) * exp(-max(y, 0.0) * (7.0 - n)) * ray; c += mix(vec3(0.10, 0.95, 0.52), vec3(0.50, 0.22, 0.95), clamp(y * 3.2 + n * 0.16, 0.0, 1.0)) * b * (0.62 - 0.13 * n); }`,
};

export interface Place extends Hall {
  look: Look;
  /** The step of the match: waves and blowers follow it. */
  tick(k: number): void;
  /** Leaves out the end the camera stands in. */
  seen(eye: THREE.Vector3): void;
}

export async function loadPlace(id: Id, quality: { reflections: boolean; detail: number }, floor: Floor, light: Light, motion: boolean): Promise<Place> {
  const few = quality.detail < 1;
  const look = LOOKS[id];
  const [near, nearPicture, far, farPicture, field, fieldPicture, mask, sheet] = await Promise.all([loadModel(packed(PACK[id], 'near.glb')), loadPicture(packed(PACK[id], 'near.jpg')), loadModel(packed(PACK[id], 'far.glb')), loadPicture(packed(PACK[id], 'far.jpg')), loadModel(packed(PACK[id], 'court.glb')), loadPicture(packed(PACK[id], 'court.jpg')), loadPicture(MASK, { color: false }), loadCrowd()]);
  for (const p of [nearPicture, farPicture, fieldPicture]) large(p);
  fieldPicture.anisotropy = 8;
  mask.anisotropy = 8;
  const group = new THREE.Group();
  const flash = { value: new THREE.Color(0, 0, 0) };
  // the light one bought for the hall tints the place a little
  const shade = new THREE.Color('#FFFFFF').lerp(new THREE.Color(light.hall), 0.6).multiplyScalar(0.55 + 0.45 * light.power);
  const mats = [bakedMaterial(nearPicture, look.air, flash, look.gain, { shade, both: true }), bakedMaterial(farPicture, look.air, flash, look.gain, { shade, both: true })] as const;
  const part = (model: THREE.Object3D, name: string, mat: THREE.Material, most = Infinity): THREE.Mesh => { const g = meshGeometry(model as never, name); g.setDrawRange(0, few ? most * 3 : Infinity); const m = new THREE.Mesh(g, mat); group.add(m); return m; };
  const solid = part(near, 'near', mats[0], FEW[id].near);
  const ends = [part(near, 'blue', mats[0], FEW[id].end), part(near, 'red', mats[0], FEW[id].end)] as const;
  part(far, 'far', mats[1], FEW[id].far);

  /* ---- the court: its ground from the picture, paint and lines over it, in the same light */
  const mirrored = id === 'ice' && quality.reflections;
  const court = part(field, 'court', new THREE.ShaderMaterial({
    transparent: mirrored,
    uniforms: { map: { value: fieldPicture }, mask: { value: mask }, flash, shade: { value: shade.clone().multiplyScalar(look.gain * RANGE) }, blue: { value: new THREE.Color(floor.blue) }, red: { value: new THREE.Color(floor.red) }, line: { value: new THREE.Color(floor.line) }, solid: { value: mirrored ? 0 : 1 }, wet: { value: 99 }, t: { value: 0 } },
    vertexShader: /* i18n-ignore: shader code */ 'varying vec2 u; varying vec3 at; void main() { u = uv; at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform sampler2D map; uniform sampler2D mask; uniform vec3 shade; uniform vec3 flash; uniform vec3 blue; uniform vec3 red; uniform vec3 line; uniform float solid; uniform float wet; varying vec2 u; varying vec3 at;
      void main() {
        vec3 raw = texture2D(map, u).rgb * ${RANGE.toFixed(2)}; vec3 base = raw * shade / ${RANGE.toFixed(2)};
        vec2 q = vec2(at.x / ${(BOARDS.x * 2).toFixed(2)} + 0.5, at.z / ${(BOARDS.z * 2).toFixed(2)} + 0.5); vec3 m = texture2D(mask, q).rgb; float in_ = step(abs(q.x - 0.5), 0.5) * step(abs(q.y - 0.5), 0.5);
        float lit = dot(raw, vec3(0.333)) / ${look.ground.toFixed(3)}; vec3 dye = mix(red, blue, step(0.0, at.z)) * lit * ${id === 'ice' ? '0.85' : id === 'roof' ? '0.5' : '0.72'};
        vec3 c = mix(base, dye * shade / ${RANGE.toFixed(2)}, m.r * in_ * ${look.paint.toFixed(2)}); c = mix(c, line * min(lit, 1.5) * shade / ${RANGE.toFixed(2)} * ${id === 'roof' ? '0.72' : '0.86'}, smoothstep(0.25, 0.85, m.g) * in_ * ${look.line.toFixed(2)});
        ${id === 'beach' ? 'c *= 1.0 - 0.38 * smoothstep(wet - 0.5, wet + 0.25, at.x);' : ''}
        gl_FragColor = vec4(c * (1.0 + flash), mix(0.80, 1.0, solid)); ${OUT} }`,
  }));
  const ground = (court.material as THREE.ShaderMaterial).uniforms;

  /* ---- ice mirrors what stands around it */
  const mirror = new THREE.Group();
  if (mirrored) {
    mirror.scale.y = -1;
    for (const m of [solid, ...ends]) { const twin = new THREE.Mesh(m.geometry, m.material); twin.renderOrder = -2; mirror.add(twin); }
    group.add(mirror);
    court.renderOrder = -1;
  }

  /* ---- the sky */
  const time = { value: 0 };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(FAR * 0.92, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { t: time }, defines: { ...(few ? {} : { CLOUDS: 1 }), CURTAINS: few ? 1 : 3 },
    vertexShader: /* i18n-ignore: shader code */ 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* i18n-ignore: shader code */ `uniform float t; varying vec3 at;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
      float cloud(vec2 p) { return noise(p) * 0.52 + noise(p * 2.1 + 3.0) * 0.27 + noise(p * 4.3 + 7.0) * 0.14 + noise(p * 8.9) * 0.07; }
      void main() { vec3 d = normalize(at); ${SKY[id]} gl_FragColor = vec4(c, 1.0); ${OUT} }`,
  }));
  sky.renderOrder = -3;
  group.add(sky);

  /* ---- what carries the ball back: a net between the posts, clear panes over the boards of the rink */
  const wire = id === 'ice' ? null : drawn(32, 32, (x, y) => {
    if (id === 'beach') return [238, 226, 200, x < 3 || y < 3 ? 235 : 0];
    const a = Math.min((x + y) % 16, 16 - ((x + y) % 16)); const b = Math.min((x - y + 32) % 16, 16 - ((x - y + 32) % 16));
    return [150, 156, 190, Math.min(a, b) < 1.1 ? 190 : 0];
  });
  const high = id === 'beach' ? 2.3 : id === 'roof' ? 3.55 : 1.75;
  const foot = id === 'ice' ? 0.92 : 0.06;
  const cloth = id === 'ice'
    ? new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: /* i18n-ignore: shader code */ 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: /* i18n-ignore: shader code */ 'varying vec2 u; void main() { float pane = fract(u.x / 2.44); float seam = smoothstep(0.012, 0.004, min(pane, 1.0 - pane)); float top = smoothstep(0.94, 0.99, u.y); float shine = smoothstep(0.10, 0.0, abs(fract(u.x * 0.31 + u.y * 0.5) - 0.5)) * 0.05; gl_FragColor = vec4(vec3(0.55, 0.78, 1.0) * (0.035 + seam * 0.35 + top * 0.5 + shine), 1.0); }' })
    : new THREE.MeshBasicMaterial({ map: wire, color: id === 'beach' ? '#FFF1DC' : '#FFFFFF', transparent: true, opacity: id === 'beach' ? 0.5 : 0.62, depthWrite: false, side: THREE.DoubleSide });
  const mesh = id === 'beach' ? 3.2 : 2.6;
  const pane = (long: number): THREE.PlaneGeometry => { const g = new THREE.PlaneGeometry(long, high - foot).translate(0, (high + foot) / 2, 0); const uv = g.attributes.uv!; for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * long * (wire ? mesh : 1), uv.getY(i) * (wire ? (high - foot) * mesh : 1)); return g; };
  const hang = (g: THREE.BufferGeometry, x: number, z: number, turn: number): THREE.Mesh => { const m = new THREE.Mesh(g, cloth); m.position.set(x, 0, z); m.rotation.y = turn; m.renderOrder = 4; group.add(m); return m; };
  const nets = [hang(pane(11.8), 0, 9.92, 0), hang(pane(11.8), 0, -9.92, 0)] as const;
  for (const s of [-1, 1]) hang(pane(19.8), s * 5.92, 0, Math.PI / 2);

  /* ---- the sea and the wave that runs up the court */
  let wave: THREE.ShaderMaterial | null = null;
  if (id === 'beach') {
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(132, 260).rotateX(-Math.PI / 2).translate(73, -0.1, 0), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: time, eye: { value: new THREE.Vector3() } },
      vertexShader: /* i18n-ignore: shader code */ 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* i18n-ignore: shader code */ `uniform float t; varying vec3 at;
        void main() {
          vec3 v = normalize(at - cameraPosition); float away = length(at - cameraPosition); float calm = 1.0 / (1.0 + away * 0.045);
          vec2 p = at.xz; vec2 n = vec2(cos(p.x * 1.1 + p.y * 0.4 + t * 1.1) + 0.7 * cos(p.x * 2.3 - p.y * 1.7 + t * 1.9), cos(p.y * 0.9 - p.x * 0.3 + t * 0.8) + 0.7 * cos(p.y * 2.6 + p.x * 1.9 - t * 1.6)) * 0.055 * calm;
          vec3 normal = normalize(vec3(n.x, 1.0, n.y)); vec3 r = reflect(v, normal); float f = 0.05 + 0.75 * pow(1.0 - max(dot(-v, normal), 0.0), 4.0);
          float deep = smoothstep(7.0, 32.0, at.x); vec3 c = mix(vec3(0.10, 0.46, 0.44), vec3(0.015, 0.13, 0.26), deep);
          vec3 sky = mix(vec3(1.0, 0.62, 0.38), vec3(0.34, 0.46, 0.78), smoothstep(0.0, 0.4, r.y)); c = mix(c, sky, f);
          float k = max(dot(r, normalize(vec3(30.0, 11.0, -9.0))), 0.0); c += vec3(1.0, 0.70, 0.36) * (pow(k, 260.0) * 2.4 + pow(k, 24.0) * 0.28);
          float crest = at.x + 0.5 * sin(at.z * 0.45 + t * 0.5) + 0.22 * sin(at.z * 1.7 - t * 0.7); for (int i = 0; i < 2; i++) { float at2 = 8.2 + float(i) * 3.6 - fract(t * 0.11 + float(i) * 0.5) * 2.2; c += vec3(0.85, 0.80, 0.72) * smoothstep(0.24, 0.0, abs(crest - at2)) * (0.55 + 0.45 * sin(at.z * 6.0 + t * 2.0 + sin(at.z * 2.3) * 3.0)) * 0.55; }
          gl_FragColor = vec4(c, smoothstep(6.95, 8.6, crest * 0.3 + at.x * 0.7)); ${OUT} }`,
    }));
    sea.renderOrder = 1;
    wave = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: time, edge: { value: 99 }, k: { value: 0 } },
      vertexShader: /* i18n-ignore: shader code */ 'varying vec2 at; void main() { at = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* i18n-ignore: shader code */ `uniform float t; uniform float edge; uniform float k; varying vec2 at;
        void main() {
          float shore = edge + 0.16 * sin(at.y * 1.3 + 0.6) + 0.09 * sin(at.y * 3.7 + t * 0.9) + 0.04 * sin(at.y * 9.0 - t); float d = at.x - shore; if (d < 0.0) discard;
          vec2 q = at * 2.4 + vec2(t * 0.5, 0.0); float lace = sin(q.x + 1.7 * sin(q.y * 0.9 + t * 0.4)) * sin(q.y + 1.5 * sin(q.x * 0.8 - t * 0.3)); lace = smoothstep(0.16, 0.0, abs(lace));
          float front = smoothstep(0.30, 0.03, d); float foam = clamp(front + lace * (0.55 * smoothstep(2.6, 0.2, d) + 0.16), 0.0, 1.0);
          vec3 c = mix(vec3(0.16, 0.52, 0.52), vec3(1.0, 0.94, 0.86), foam); gl_FragColor = vec4(c, (0.34 + 0.6 * foam) * k * smoothstep(0.0, 0.05, d)); ${OUT} }`,
    });
    const run = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 27).rotateX(-Math.PI / 2).translate(5.5, 0.03, 0), wave);
    run.renderOrder = 2;
    group.add(sea, run);
    if (motion && !few) group.add(createGulls(time));
  }

  /* ---- air from the blowers: streaks that rise, a ring of light around the grate */
  let air: THREE.ShaderMaterial | null = null;
  if (id === 'roof') {
    const parts: number[] = []; const uv: number[] = []; const pair: number[] = []; const index: number[] = [];
    VENTS.at.forEach(([x, z], i) => {
      const N = few ? 12 : 20;
      for (const [r0, r1, y0, y1, kind] of [[0.72, 1.0, 0.05, 3.5, 0], [0.38, 0.62, 0.05, 2.9, 0.5], [0.95, 1.22, 0.03, 0.03, 2]] as const) {
        const b = parts.length / 3;
        for (let k = 0; k <= N; k += 1) { const a = (k / N) * Math.PI * 2; for (const [r, y, v] of [[r0, y0, 0], [r1, y1, 1]] as const) { parts.push(x + Math.cos(a) * r, y, z + Math.sin(a) * r); uv.push(k / N + kind, v); pair.push(i < 2 ? 0 : 1); } if (k < N) index.push(b + k * 2, b + k * 2 + 1, b + k * 2 + 2, b + k * 2 + 1, b + k * 2 + 3, b + k * 2 + 2); }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(parts, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('pair', new THREE.Float32BufferAttribute(pair, 1)); g.setIndex(index);
    air = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: time, on: { value: new THREE.Vector2() } },
      vertexShader: /* i18n-ignore: shader code */ 'attribute float pair; uniform vec2 on; varying vec2 u; varying float k; void main() { u = uv; k = pair < 0.5 ? on.x : on.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* i18n-ignore: shader code */ `uniform float t; varying vec2 u; varying float k;
        void main() {
          if (k < 0.01) discard;
          if (u.x > 1.9) { float a = (u.x - 2.0) * 6.2831853; float w = smoothstep(0.0, 0.3, u.y) * smoothstep(1.0, 0.5, u.y); gl_FragColor = vec4(vec3(0.20, 0.85, 1.0) * w * k * (0.75 + 0.35 * sin(a * 6.0 + t * 9.0)), 1.0); return; }
          float lane = floor(u.x * 26.0); float h = fract(sin(lane * 91.7) * 437.5); float s = fract(u.y * 1.15 - t * (1.5 + h) + h * 7.0); float x = abs(fract(u.x * 26.0) - 0.5) * 2.0;
          float a = smoothstep(0.0, 0.12, s) * smoothstep(0.62, 0.14, s) * (1.0 - x) * step(0.28, h) * smoothstep(0.0, 0.08, u.y) * smoothstep(1.0, 0.35, u.y);
          gl_FragColor = vec4(vec3(0.42, 0.85, 1.0) * (a * 0.85 + 0.05 * (1.0 - u.y)) * k, 1.0); }`,
    });
    const m = new THREE.Mesh(g, air);
    m.frustumCulled = false; m.renderOrder = 6;
    group.add(m);
  }

  /* ---- what floats: pollen, sparks of the city, snow */
  if (motion) group.add(id === 'beach' ? createMotes(few ? 20 : 50, [0, 0.3, 0, 24, 4, 30], { color: '#FFD9A0', size: 0.045, rise: 0.02, sway: 0.5, blink: 0.5 }, time) : id === 'roof' ? createMotes(few ? 20 : 50, [0, 0.4, 0, 26, 7, 34], { color: '#FFB46A', size: 0.05, rise: 0.05, sway: 0.6, blink: 0.7 }, time) : createMotes(few ? 90 : 260, [0, 0, 0, 30, 10, 38], { color: '#DCEBFF', size: 0.06, rise: -0.085, sway: 0.5, blink: 0 }, time));

  /* ---- the stands */
  let seed = 11;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const { seats, teams } = seatsOf(id, few, rand);
  const SHIRTS = [TEAMS[0], TEAMS[1], '#F2F4FF', '#FFD21F', '#25C08A', '#8A5CFF', '#FF8A2B'];
  const crowd = createCrowd(sheet, seats, teams.map((k) => new THREE.Color(SHIRTS[k]!)), { dim: look.dim, size: 0.78 });
  group.add(crowd.mesh);
  rest(group);
  mirror.updateMatrix();

  const flares = [0, 0];
  const tint = [new THREE.Color(light.blue), new THREE.Color(light.red)] as const;
  const sum = new THREE.Color();
  let wild = 0;
  let step = 0;
  let shown = 0;
  return {
    group, look,
    flare(team, power) { for (const i of [0, 1]) if (team === -1 || team === i) flares[i] = Math.max(flares[i]!, power); },
    roof() {},
    cheer(seconds) { wild = Math.max(wild, seconds); },
    wins() {},
    tick(k) { step = k; },
    seen(eye) {
      for (const [i, s] of [1, -1].entries()) { const on = eye.z * s < 8.6; ends[i as 0 | 1].visible = on; nets[i as 0 | 1].visible = eye.z * s < 9.6; const twin = mirror.children[i + 1]; if (twin) twin.visible = on; }
    },
    update(dt, now, moving) {
      time.value = moving ? now : 0;
      wild = Math.max(0, wild - dt);
      crowd.step(moving ? now : 0, moving ? Math.min(1, wild) : 0);
      sum.setRGB(0, 0, 0);
      for (const i of [0, 1] as const) { flares[i] = Math.max(0, flares[i]! - dt * 2.6); sum.add(new THREE.Color().copy(tint[i]).multiplyScalar(flares[i]! * flares[i]! * 0.35)); }
      flash.value.copy(sum);
      if (wave) {
        // smooth between two steps of the match
        const w = water(step);
        shown += (w - shown) * Math.min(1, dt * 14);
        const soon = moving && waveSoon(step) ? 0.35 + 0.35 * Math.sin(now * 5) : 0;
        const edge = shown > 0.02 ? WAVE.edge - shown : 6.1 - soon;
        wave.uniforms.edge!.value = edge; wave.uniforms.k!.value = 1;
        ground.wet!.value = Math.min(edge, Math.max(edge, (ground.wet!.value as number) + dt * (edge < (ground.wet!.value as number) ? -99 : 0.35)));
      }
      if (air) { const on = air.uniforms.on!.value as THREE.Vector2; const go = Math.min(1, dt * 6); on.x += ((blows(step, 0) ? 1 : 0) - on.x) * go; on.y += ((blows(step, 2) ? 1 : 0) - on.y) * go; }
    },
    lighten() { mirror.visible = false; ground.solid!.value = 1; },
    dispose() { for (const t of [nearPicture, farPicture, fieldPicture, mask, sheet.people, sheet.mask, wire]) t?.dispose(); },
  };
}

/** A few gulls that glide over the water: two wings each, moved by the graphics chip. */
function createGulls(time: { value: number }): THREE.Mesh {
  const at: number[] = []; const own: number[] = [];
  for (let i = 0; i < 6; i += 1) for (const s of [-1, 1]) for (const [x, z, tip] of [[0, -0.14, 0], [0, 0.2, 0], [0.62, 0, 1], [0.62, 0, 1], [0, 0.2, 0], [0, -0.14, 0]] as const) { at.push(x * s, tip, z); own.push(i); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('own', new THREE.Float32BufferAttribute(own, 1));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { t: time },
    vertexShader: /* i18n-ignore: shader code */ `attribute float own; uniform float t; varying float k;
      void main() { float a = t * (0.16 + own * 0.012) + own * 1.9; float r = 9.0 + own * 2.3; vec3 c = vec3(20.0 + cos(a) * r, 6.5 + own * 0.8 + sin(t * 0.6 + own) * 0.5, -6.0 + own * 3.0 + sin(a) * r);
        float beat = sin(t * 6.0 + own * 2.0) * (0.35 + 0.35 * sin(t * 0.7 + own * 1.3)); vec3 p = vec3(position.x, position.y * beat * 0.5, position.z); float y = -a; p = vec3(p.x * cos(y) + p.z * sin(y), p.y, -p.x * sin(y) + p.z * cos(y)); k = 0.72 + position.y * 0.2; gl_Position = projectionMatrix * modelViewMatrix * vec4(c + p * 1.5, 1.0); }`,
    fragmentShader: /* i18n-ignore: shader code */ `varying float k; void main() { gl_FragColor = vec4(vec3(1.0, 0.9, 0.82) * k, 1.0); ${OUT} }`,
  }));
  m.frustumCulled = false;
  return m;
}
