import * as T from 'three';

import { clamp, hash01, smooth } from '../../engine/math';
import type { QualityProfile } from '../../engine/quality';
import type { ModelAssets, RacingAssets } from '../assets';
import { box, merge, type RGB } from '../materials';
import { OUTPUT_GLSL, SCENE_GLSL, solidMaterial, withScene, type SceneUniforms } from '../shading';

/**
 * What a world is made of. A world (`worlds.ts`) only says what stands where; here it becomes few draw calls:
 *  - models: per kind one instanced mesh of the detailed and one of the plain version. Every few frames the ones in view and in reach are
 *    chosen, near ones detailed, far ones plain; buildings, furniture, cars, boats and people all go this way;
 *  - people: the same, with a shader that swings legs and arms with the distance walked (feet do not slide) or lets them breathe;
 *  - plants: cards from the world's plant sheet, one mesh per piece of the lap;
 *  - neon signs and screens, holograms, glows, mist and fog, sun shafts, waterfalls: one instanced mesh each.
 */

export interface Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** 0 hides it; between: grows in at the end of its way. */
  scale: number;
  pitch?: number;
}
interface Item {
  m: Float32Array;
  x: number;
  y: number;
  z: number;
  scale: number;
  move: ((t: number, p: Pose) => void) | null;
  /** Metres walked at time 0; NaN: stands. */
  gait: number;
}

const WALK_SPEED = 1.35;

/** Position on the way A -> B -> A at a walking pace, turning softly at the ends. */
export function walkPose(ax: number, ay: number, az: number, bx: number, by: number, bz: number, walked: number, p: Pose): void {
  const L = Math.max(1, Math.hypot(bx - ax, bz - az));
  const turn = 0.9; // metres of "way" one about-turn takes on the spot
  const lap = 2 * (L + turn);
  const d = ((walked % lap) + lap) % lap;
  const yaw = Math.atan2(bx - ax, bz - az);
  let k: number;
  if (d < L) {
    k = d / L;
    p.yaw = yaw;
  } else if (d < L + turn) {
    k = 1;
    p.yaw = yaw + Math.PI * smooth(0, 1, (d - L) / turn);
  } else if (d < 2 * L + turn) {
    k = 1 - (d - L - turn) / L;
    p.yaw = yaw + Math.PI;
  } else {
    k = 0;
    p.yaw = yaw + Math.PI * (1 + smooth(0, 1, (d - 2 * L - turn) / turn));
  }
  p.x = ax + (bx - ax) * k;
  p.y = ay + (by - ay) * k;
  p.z = az + (bz - az) * k;
}

const PEOPLE_VERT = `attribute vec4 _rig; attribute vec2 gait; varying vec3 vW; varying vec3 vN; varying vec2 vUv; varying vec3 vTone; varying float vFoot; uniform float clock;
void turnX(inout vec3 p, inout vec3 n, float pivot, float a){ float c = cos(a), s = sin(a); float y = p.y - pivot; p = vec3(p.x, pivot + y * c - p.z * s, y * s + p.z * c); n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c); }
void main(){
  vec3 p = position, n = normal; float seed = gait.y * 6.2831;
  if (gait.x > -0.5) {
    float ph = gait.x; float side = sign(_rig.x); float swing = sin(ph) * side;
    float knee = max(0.0, cos(ph) * side) * 0.95 + 0.08;
    turnX(p, n, 0.49, knee * _rig.y);
    turnX(p, n, 0.93, -0.42 * swing * abs(_rig.x));
    turnX(p, n, 1.42, 0.38 * sin(ph) * _rig.z);
    p.y += 0.022 * (cos(ph * 2.0) - 1.0);
    p.x += 0.012 * sin(ph) * p.y;
  } else {
    float b = sin(clock * 1.25 + seed);
    float upper = _rig.w * smoothstep(0.85, 1.7, position.y);
    p.x += (0.012 * b + 0.018 * sin(clock * 0.47 + seed * 3.0)) * upper; p.z += 0.012 * sin(clock * 0.8 + seed * 2.0) * upper; p.y += 0.004 * b * upper;
    turnX(p, n, 1.42, (0.07 * sin(clock * 1.7 + seed) + 0.05 * sin(clock * 2.9 + seed * 5.0)) * _rig.z);
  }
  mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(p, 1.0); vW = w.xyz; vN = normalize(mat3(m) * n + vec3(0.0, 0.0001, 0.0)); vUv = uv; vFoot = 1.0; vTone = vec3(0.94 + 0.12 * fract(seed * 7.3));
  gl_Position = projectionMatrix * viewMatrix * w; }`;

export class Herd {
  readonly items: Item[] = [];
  readonly meshes: T.InstancedMesh[] = [];
  private readonly picked: number[][] = [[], []];
  private readonly last: string[] = ['', ''];
  private gait: T.InstancedBufferAttribute[] = [];
  private moving = false;
  private readonly radius: number;
  private readonly midY: number;
  private near = 0;
  private reach = 0;
  private readonly model: ModelAssets;
  private readonly people: boolean;
  constructor(model: ModelAssets, people: boolean) {
    this.model = model;
    this.people = people;
    const s = model.near.boundingSphere!;
    this.radius = s.radius;
    this.midY = s.center.y;
  }
  add(p: Pose, move: Item['move'] = null, gait = NaN): void {
    const it: Item = { m: new Float32Array(16), x: 0, y: 0, z: 0, scale: 1, move, gait };
    write(it, p);
    this.items.push(it);
    if (move) this.moving = true;
  }
  build(group: T.Group, mat: T.Material, quality: QualityProfile): void {
    const k = clamp(quality.detail / 110, 0.6, 1.5);
    this.reach = this.people ? 95 * k : clamp(this.radius * 62 * k, 80 * k, quality.drawDistance);
    this.near = this.people || !this.model.far ? Infinity : quality.detail * clamp(this.radius / 13, 0.32, 1.9);
    for (const geo of [this.model.near, this.model.far]) {
      if (!geo || (geo === this.model.far && this.near === Infinity)) continue;
      const own = new T.BufferGeometry();
      own.setIndex(geo.index);
      for (const [name, a] of Object.entries(geo.attributes)) own.setAttribute(name, a);
      if (this.people) {
        const a = new T.InstancedBufferAttribute(new Float32Array(this.items.length * 2), 2);
        a.setUsage(T.DynamicDrawUsage);
        own.setAttribute('gait', a);
        this.gait.push(a);
      }
      const mesh = new T.InstancedMesh(own, mat, this.items.length);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.frustumCulled = false; // chosen below
      mesh.count = 0;
      mesh.visible = false;
      this.meshes.push(mesh);
      group.add(mesh);
    }
  }
  /** Chooses what is drawn. `full`: also look again at what stands still. */
  choose(t: number, cx: number, cy: number, cz: number, fx: number, fy: number, fz: number, cone: number, full: boolean): void {
    if (!full && !this.moving) return;
    const [a, b] = this.picked as [number[], number[]];
    a.length = b.length = 0;
    let ka = '',
      kb = '';
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i]!;
      if (it.move) {
        it.move(t, POSE);
        if (POSE.scale <= 0) continue;
        write(it, POSE);
      }
      const r = this.radius * it.scale;
      const dx = it.x - cx,
        dy = it.y + this.midY * it.scale - cy,
        dz = it.z - cz;
      const d2 = dx * dx + dy * dy + dz * dz;
      const reach = this.reach + r;
      if (d2 > reach * reach) continue;
      const along = dx * fx + dy * fy + dz * fz;
      if (d2 > (r + 9) * (r + 9)) {
        const d = Math.sqrt(d2);
        // Outside the cone of the view (a little wider: it is looked at again only a few frames later).
        if (along < d * cone - r - 6) continue;
      }
      if (d2 < this.near * this.near) {
        a.push(i);
        ka += `${i},`;
      } else {
        b.push(i);
        kb += `${i},`;
      }
    }
    this.fill(0, a, ka, t);
    if (this.meshes[1]) this.fill(1, b, kb, t);
  }
  private fill(which: number, list: readonly number[], key: string, t: number): void {
    const mesh = this.meshes[which]!;
    if (key === this.last[which] && !this.moving) return;
    this.last[which] = key;
    mesh.count = list.length;
    mesh.visible = list.length > 0;
    if (!list.length) return;
    const to = mesh.instanceMatrix.array as Float32Array;
    const g = this.gait[which];
    list.forEach((i, k) => {
      const it = this.items[i]!;
      to.set(it.m, k * 16);
      if (g) g.setXY(k, Number.isNaN(it.gait) ? -1 : (((it.gait + t * WALK_SPEED) / 1.5) % 100) * Math.PI * 2, (i * 0.618034) % 1);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (g) g.needsUpdate = true;
  }
  /** For the loading card: everything drawn once. */
  dispose(): void {
    for (const m of this.meshes) {
      m.geometry.dispose();
      m.dispose();
    }
  }
}
const POSE: Pose = { x: 0, y: 0, z: 0, yaw: 0, scale: 1 };
function write(it: Item, p: Pose): void {
  const s = p.scale,
    c = Math.cos(p.yaw) * s,
    n = Math.sin(p.yaw) * s,
    m = it.m;
  const pc = Math.cos(p.pitch ?? 0),
    ps = Math.sin(p.pitch ?? 0);
  // yaw around y, then pitch around the model's own x
  m[0] = c; m[1] = 0; m[2] = -n; m[3] = 0;
  m[4] = n * ps; m[5] = s * pc; m[6] = c * ps; m[7] = 0;
  m[8] = n * pc; m[9] = -s * ps; m[10] = c * pc; m[11] = 0;
  m[12] = p.x; m[13] = p.y; m[14] = p.z; m[15] = 1;
  it.x = p.x;
  it.y = p.y;
  it.z = p.z;
  it.scale = s;
}

const CARD_VERT = `attribute vec4 cell; varying vec2 vUv; varying vec3 vW; varying float vTone; varying float vUp; varying vec3 vSide; uniform float clock; uniform float sway;
void main(){
  vUv = cell.xy + vec2(uv.x, 1.0 - uv.y) * cell.zw; vUp = uv.y;
  mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(position, 1.0); vSide = normalize(mat3(m) * normal);
  float seed = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.3; float h = length(instanceMatrix[1].xyz);
  float g = uv.y * uv.y * sway * min(1.0, h * 0.12);
  w.x += (sin(clock * 1.3 + seed) + 0.4 * sin(clock * 3.1 + seed * 2.0)) * g; w.z += cos(clock * 1.1 + seed * 1.7) * g * 0.7;
  vTone = fract(sin(seed * 12.9898) * 43758.5453); vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const CARD_FRAG = `uniform sampler2D leaves; uniform vec3 tint; varying vec2 vUv; varying vec3 vW; varying float vTone; varying float vUp; varying vec3 vSide;
${SCENE_GLSL}
void main(){
  vec4 t = texture2D(leaves, vUv); vec3 V = vW - cameraPosition; float dist = length(V); V /= dist;
  // A card seen from its edge fades out: the crossed one shows the plant.
  float face = smoothstep(0.06, 0.22, abs(dot(vSide, V)));
  if (t.a * face * (1.0 + dist * 0.006) < 0.42) discard;
  float back = pow(max(dot(V, sunDir), 0.0), 3.0);
  vec3 light = skyLight * (0.55 + 0.45 * vUp) + groundLight * 0.3 + sunColor * (0.24 + 0.30 * vUp + back * 0.55 * vUp) + beamLight(vW) * 0.7 + night * vec3(0.42, 0.30, 0.30);
  vec3 c = t.rgb * tint * light * (0.72 + 0.45 * vTone) * (0.5 + 0.5 * smoothstep(0.0, 0.35, vUp));
  gl_FragColor = vec4(applyFog(c, dist), 1.0);
  ${OUTPUT_GLSL}
}`;

const SCREEN_VERT = `attribute vec4 cell; attribute float mode; varying vec2 vUv; varying vec2 vQ; varying vec3 vW; varying float vSeed; varying float vMode;
void main(){ vQ = uv; vUv = cell.xy; vUv += vec2(uv.x, 1.0 - uv.y) * cell.zw; vMode = mode; vSeed = fract(instanceMatrix[3].x * 0.317 + instanceMatrix[3].z * 0.713); vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
/** Modes: 0 neon sign, 1 moving advertisement, 2 hologram (added to what is behind it). */
const SCREEN_FRAG = `uniform sampler2D atlas; uniform float power; varying vec2 vUv; varying vec2 vQ; varying vec3 vW; varying float vSeed; varying float vMode;
${SCENE_GLSL}
vec3 hue(float h){ return clamp(abs(fract(h + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
void main(){
  float dist = distance(cameraPosition, vW); vec3 c;
  vec2 cellUv = vUv;
  if (vMode > 0.5) {
    // The board changes its picture every few seconds with a wipe.
    float turn = clock * 0.22 + vSeed * 7.0; float k = floor(turn); float wipe = smoothstep(0.0, 0.12, fract(turn));
    float show = vQ.x < wipe ? k : k - 1.0; float row = floor(hash12(vec2(show, vSeed * 91.0)) * 8.0); float style = hash12(vec2(show, vSeed * 17.0));
    vec3 a = hue(hash12(vec2(show, 3.0))) , b = hue(hash12(vec2(show, 3.0)) + 0.35);
    float wave = 0.5 + 0.5 * sin(vQ.x * 9.0 + sin(vQ.y * 7.0 + clock) * 2.0 - clock * 1.6);
    vec3 back = style < 0.34 ? mix(a, b, wave) * 0.35 : style < 0.67 ? a * step(0.5, fract((vQ.x + vQ.y) * 5.0 - clock * 0.6)) * 0.3 + b * 0.12 : mix(b, a, vQ.y) * (0.2 + 0.4 * step(vQ.y, 0.12 + 0.75 * hash12(vec2(floor(vQ.x * 18.0), floor(clock * 6.0)))));
    vec2 q = vec2(vQ.x, (vQ.y - 0.5) * 1.55 + 0.5);
    vec3 t = vec3(0.0); if (q.y > 0.0 && q.y < 1.0) t = texture2D(atlas, vec2(q.x * 0.5, (row + 1.0 - q.y) / 8.0)).rgb;
    float bar = 1.0 - smoothstep(0.0, 0.02, abs(vQ.x - wipe)) * 1.0;
    c = back + t * t * 1.5 + bar * 0.6 * step(wipe, 0.99);
    c *= 0.86 + 0.14 * sin(vQ.y * 700.0 / (1.0 + dist * 0.05));
    c *= power * 0.62;
  } else {
    vec3 t = texture2D(atlas, cellUv).rgb;
    float flick = 1.0 - 0.55 * step(0.93, hash12(vec2(floor(clock * 11.0), floor(vSeed * 97.0)))) * step(0.7, hash12(vec2(floor(vSeed * 89.0), 1.0)));
    c = vec3(0.012) + t * t * power * flick;
  }
  if (!gl_FrontFacing) c *= 0.12;
  gl_FragColor = vec4(applyFog(c, dist * 0.6), 1.0);
  ${OUTPUT_GLSL}
}`;
const HOLO_FRAG = `uniform sampler2D atlas; varying vec2 vUv; varying vec2 vQ; varying vec3 vW; varying float vSeed; varying float vMode;
${SCENE_GLSL}
void main(){
  vec2 q = vQ * 2.0 - 1.0; float r = length(q), a = atan(q.y, q.x); vec3 tone = mix(vec3(0.15, 0.85, 1.0), vec3(1.0, 0.2, 0.75), step(0.5, vSeed)); float v = 0.0;
  float ring = smoothstep(0.02, 0.0, abs(r - 0.88)) + smoothstep(0.03, 0.0, abs(r - 0.74)) * step(0.35, fract(a * 1.273 + clock * 0.25)) + smoothstep(0.015, 0.0, abs(r - 0.66)) * step(0.5, fract(a * 6.0 - clock * 0.5));
  vec2 t2 = vec2(vQ.x, (vQ.y - 0.5) * 3.2 + 0.5); float row = floor(vSeed * 7.99);
  vec3 t = vec3(0.0); if (t2.y > 0.0 && t2.y < 1.0) t = texture2D(atlas, vec2((0.08 + 0.84 * t2.x) * 0.5, (row + 1.0 - (0.14 + 0.72 * t2.y)) / 8.0)).rgb;
  vec3 globe = vec3(0.0); if (vMode > 2.5) { float z = sqrt(max(0.0, 0.36 - r * r)); float lon = atan(q.x, z) + clock * 0.4; globe = vec3(step(r, 0.6) * (0.25 * smoothstep(0.06, 0.0, abs(fract(lon * 3.0) - 0.5)) + 0.25 * smoothstep(0.08, 0.0, abs(fract(q.y * 6.0) - 0.5)) + 0.7 * smoothstep(0.45, 0.6, r))); t = vec3(0.0); }
  float scan = 0.7 + 0.3 * sin(vQ.y * 130.0 - clock * 9.0); float beam = (1.0 - vQ.y) * 0.05 * step(abs(q.x), 0.25 + 0.6 * vQ.y);
  vec3 c = (tone * (ring + beam + globe * 1.4) + t * t * 1.5 + t * tone * 0.5) * scan * (0.82 + 0.18 * hash12(vec2(floor(clock * 14.0), vSeed)));
  float dist = distance(cameraPosition, vW);
  gl_FragColor = vec4(c * 1.5 * exp(-fogDensity * fogDensity * dist * dist * 0.3), 1.0);
  ${OUTPUT_GLSL}
}`;

/** Quads that face the camera: glows (added), and mist, spray and fog banks (blended, drifting). */
const FACE_VERT = `varying vec2 vUv; varying vec3 vW; varying float vSeed; attribute vec4 tone; varying vec4 vTone; uniform float clock; uniform float drift;
void main(){
  vUv = uv; vTone = tone; vec4 center = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); vSeed = fract(center.x * 0.137 + center.z * 0.311);
  center.x += sin(clock * 0.13 + vSeed * 40.0) * drift; center.z += cos(clock * 0.11 + vSeed * 70.0) * drift;
  vec2 size = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec4 w = vec4(center.xyz + right * position.x * size.x + up * position.y * size.y, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`;
const GLOW_FRAG = `varying vec2 vUv; varying vec3 vW; varying vec4 vTone; uniform float fogDensity;
void main(){
  vec2 q = (vUv - 0.5) * 2.0; float d = length(q); if (d > 1.0) discard;
  float a = pow(1.0 - d, 3.0) * 0.55 + exp(-d * d * 90.0) * 2.4;
  a += (exp(-abs(q.y) * 60.0) * exp(-abs(q.x) * 5.0)) * 0.35 * (1.0 - smoothstep(0.7, 1.0, d));
  float dist = distance(cameraPosition, vW);
  gl_FragColor = vec4(vTone.rgb * a * exp(-fogDensity * fogDensity * dist * dist * 0.4), 1.0);
  ${OUTPUT_GLSL}
}`;
const MIST_FRAG = `varying vec2 vUv; varying vec3 vW; varying float vSeed; varying vec4 vTone;
${SCENE_GLSL}
void main(){
  vec2 q = (vUv - 0.5) * 2.0; float d = length(q); if (d > 1.0) discard;
  float n = vnoise(vUv * 3.0 + vSeed * 30.0 + vec2(clock * 0.05, -clock * 0.03)) * 0.65 + vnoise(vUv * 7.0 - vSeed * 11.0 + clock * 0.06) * 0.35;
  float dist = distance(cameraPosition, vW); float a = smoothstep(1.0, 0.15, d) * smoothstep(0.18, 0.75, n) * vTone.a * smoothstep(4.0, 26.0, dist);
  gl_FragColor = vec4(applyFog(vTone.rgb * (skyLight * 0.75 + sunColor * 0.22 + night * 0.4), dist), a);
  ${OUTPUT_GLSL}
}`;
/** Light through the crowns, or the search lights of a city: a long quad along its own up axis that turns towards the camera. */
const SHAFT_VERT = `attribute vec4 tone; varying vec4 vTone; varying vec2 vUv; varying vec3 vW; varying float vSeed;
void main(){ vUv = uv; vTone = tone; vec3 base = instanceMatrix[3].xyz; vec3 axis = instanceMatrix[1].xyz; float wide = length(instanceMatrix[0].xyz); vSeed = fract(base.x * 0.137 + base.z * 0.311);
  vec3 side = normalize(cross(axis, base + axis * 0.5 - cameraPosition)); vec3 w = base + axis * (position.y + 0.5) + side * position.x * wide * (tone.a > 0.5 ? 0.25 + 1.5 * uv.y : 1.0); vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`;
const SHAFT_FRAG = `varying vec4 vTone; varying vec2 vUv; varying vec3 vW; varying float vSeed;
${SCENE_GLSL}
void main(){ float x = abs(vUv.x - 0.5) * 2.0; float a = pow(1.0 - x, 1.6) * smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.35, 1.0, vUv.y));
  float dist = distance(cameraPosition, vW); a *= (0.65 + 0.35 * sin(clock * 0.5 + vSeed * 30.0)) * smoothstep(5.0, 30.0, dist) * exp(-dist * 0.006);
  gl_FragColor = vec4(vTone.rgb * a, 1.0);
  ${OUTPUT_GLSL}
}`;

const FALL_VERT = `varying vec2 vUv; varying vec3 vW; varying float vH; void main(){ vUv = uv; vH = length(instanceMatrix[1].xyz); vec3 p = position; p.z += 0.35 * sin(uv.x * 9.0) / max(1.0, length(instanceMatrix[2].xyz)); vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FALL_FRAG = `varying vec2 vUv; varying vec3 vW; varying float vH;
${SCENE_GLSL}
void main(){
  float y = vUv.y * vH; float t = clock * 6.5; float x = vUv.x * 9.0;
  float n = vnoise(vec2(x * 2.6, y * 0.42 + t)) * 0.5 + vnoise(vec2(x * 6.0, y * 0.9 + t * 1.25)) * 0.32 + vnoise(vec2(x * 13.0, y * 1.9 + t * 1.5)) * 0.18;
  float edge = smoothstep(0.0, 0.16, vUv.x + (n - 0.5) * 0.22) * smoothstep(1.0, 0.84, vUv.x + (n - 0.5) * 0.22);
  float a = edge * smoothstep(0.22, 0.52, n + 0.18 * (1.0 - vUv.y)) * smoothstep(1.0, 0.97, vUv.y);
  if (a < 0.02) discard;
  vec3 c = mix(vec3(0.42, 0.62, 0.68), vec3(1.0), smoothstep(0.35, 0.75, n)) * (skyLight * 0.9 + sunColor * 0.3);
  gl_FragColor = vec4(applyFog(c, distance(cameraPosition, vW)), a * 0.93);
  ${OUTPUT_GLSL}
}`;

/** Where the plant sheet keeps what: four kinds of trees, four strips of undergrowth. */
const TREE_CELLS = [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.25, 0.5], [0.25, 0.5, 0.25, 0.5]] as const;
const strip = (k: number) => [0.5, 0.5 + k * 0.125, 0.5, 0.125] as const;

interface Quad {
  m: T.Matrix4;
  tone: readonly number[];
}
const UP = new T.Vector3(0, 1, 0);

/** Balance of a world's source pictures; `paint`: models that take the colour of the land. */
export interface Tones {
  solid: number;
  plants: RGB;
  glow: number;
  paint?: Readonly<Record<string, RGB>>;
}

/** Collects one world; `finish` turns it into meshes. */
export class Scenery {
  readonly group = new T.Group();
  /** Not drawn in the mirror of the wet road. */
  readonly unmirrored: T.Object3D[] = [];
  private readonly herds = new Map<string, Herd>();
  private readonly trees = new Map<number, Quad[]>();
  private readonly tufts = new Map<number, Quad[]>();
  private readonly signs: { m: T.Matrix4; cell: readonly number[]; mode: number }[] = [];
  private readonly holos: { m: T.Matrix4; cell: readonly number[]; mode: number }[] = [];
  private readonly glows: Quad[] = [];
  private readonly mists: Quad[] = [];
  private readonly shafts: Quad[] = [];
  /** Feet of the waterfalls (for the sound). */
  readonly water: { x: number; z: number }[] = [];
  private readonly falls: T.Matrix4[] = [];
  private readonly solids: T.BufferGeometry[] = [];
  private readonly lit: T.BufferGeometry[] = [];
  private readonly own: { dispose(): void }[] = [];
  private readonly reached: { mesh: T.Object3D; x: number; z: number; r: number; reach: number }[] = [];
  private frame = 0;
  private readonly assets: RacingAssets;
  private readonly scene: SceneUniforms;
  private readonly quality: QualityProfile;
  constructor(assets: RacingAssets, scene: SceneUniforms, quality: QualityProfile) {
    this.assets = assets;
    this.scene = scene;
    this.quality = quality;
  }
  size(model: string): T.Box3 {
    const m = this.assets.models[model];
    if (!m) throw new Error(`no model ${model}`);
    return m.near.boundingBox!;
  }
  /** How many people (`walk` or `idle`) the world has. */
  people(kind: 'walk' | 'idle'): number {
    let n = 0;
    while (this.assets.models[`${kind}${n}`]) n++;
    return n;
  }
  private herd(model: string): Herd {
    let h = this.herds.get(model);
    if (!h) {
      const m = this.assets.models[model];
      if (!m) throw new Error(`no model ${model}`);
      h = new Herd(m, /^(walk|idle)\d/.test(model));
      this.herds.set(model, h);
    }
    return h;
  }
  put(model: string, x: number, y: number, z: number, yaw = 0, scale = 1, pitch = 0): void {
    this.herd(model).add({ x, y, z, yaw, scale, pitch });
  }
  mover(model: string, move: (t: number, p: Pose) => void): void {
    this.herd(model).add({ x: 0, y: -900, z: 0, yaw: 0, scale: 1 }, move);
  }
  walker(k: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number): void {
    const from = hash01(k * 7.13) * 60;
    this.herd(`walk${k % this.people('walk')}`).add({ x: ax, y: ay, z: az, yaw: 0, scale: 1 }, (t, p) => {
      p.scale = 1;
      p.pitch = 0;
      walkPose(ax, ay, az, bx, by, bz, from + t * WALK_SPEED, p);
    }, from);
  }
  tree(chunk: number, cell: number, x: number, y: number, z: number, wide: number, high: number, yaw: number): void {
    push(this.trees, chunk, { m: new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromAxisAngle(UP, yaw), new T.Vector3(wide, high, wide)), tone: TREE_CELLS[cell]! });
  }
  tuft(chunk: number, row: number, x: number, y: number, z: number, wide: number, high: number, yaw: number): void {
    push(this.tufts, chunk, { m: new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromAxisAngle(UP, yaw), new T.Vector3(wide, high, wide)), tone: strip(row) });
  }
  /** A neon sign (`wide` 0..7 or upright 0..7 of the atlas), or a screen with moving advertisements. */
  sign(x: number, y: number, z: number, yaw: number, w: number, h: number, n: number, upright = false, moving = false): void {
    const cell = upright ? [0.5 + (n % 4) / 8, n % 8 < 4 ? 0 : 0.5, 1 / 8, 0.5] : [0, (n % 8) / 8, 0.5, 1 / 8];
    this.signs.push({ m: new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromAxisAngle(UP, yaw), new T.Vector3(w, h, 1)), cell, mode: moving ? 1 : 0 });
  }
  holo(x: number, y: number, z: number, yaw: number, size: number, globe = false): void {
    this.holos.push({ m: new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromAxisAngle(UP, yaw), new T.Vector3(size, size, 1)), cell: [0, 0, 1, 1], mode: globe ? 3 : 2 });
  }
  glow(x: number, y: number, z: number, size: number, c: RGB): void {
    this.glows.push({ m: new T.Matrix4().makeScale(size, size, size).setPosition(x, y, z), tone: [...c, 1] });
  }
  mist(x: number, y: number, z: number, w: number, h: number, a: number, c: RGB = [1, 1, 1]): void {
    this.mists.push({ m: new T.Matrix4().makeScale(w, h, w).setPosition(x, y, z), tone: [...c, a] });
  }
  /** A ray from (x, y, z) along `dir` (its length), `wide` m; `cone` opens towards its end. */
  shaft(x: number, y: number, z: number, dir: T.Vector3, wide: number, c: RGB, cone = false): void {
    const m = new T.Matrix4().makeBasis(new T.Vector3(wide, 0, 0), dir, new T.Vector3(0, 0, 1)).setPosition(x, y, z);
    this.shafts.push({ m, tone: [...c, cone ? 1 : 0] });
  }
  waterfall(x: number, y: number, z: number, yaw: number, w: number, h: number): void {
    this.water.push({ x, z });
    this.falls.push(new T.Matrix4().compose(new T.Vector3(x, y + h / 2, z), new T.Quaternion().setFromAxisAngle(UP, yaw), new T.Vector3(w, h, 1)));
    const n = this.quality.post ? 4 : 2;
    for (let k = 0; k < n; k++) this.mist(x + Math.sin(yaw) * (2 + k * 2.5) + (hash01(x + k) - 0.5) * w * 0.7, y + 1.5 + k * 0.6, z + Math.cos(yaw) * (2 + k * 2.5) + (hash01(z + k * 3) - 0.5) * w * 0.7, w * 0.9 + 4, h * 0.28 + 3, 0.5);
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, c: RGB, yaw = 0, pitch = 0): void {
    this.solids.push(box(w, h, d, x, y, z, c, 0, 0).translate(-x, -y, -z).rotateX(pitch).rotateY(yaw).translate(x, y, z));
  }
  bar(w: number, h: number, d: number, x: number, y: number, z: number, c: RGB, yaw = 0): void {
    this.lit.push(box(w, h, d, x, y, z, c, 0, 0).translate(-x, -y, -z).rotateY(yaw).translate(x, y, z));
  }

  finish(tint: Tones): void {
    const { scene, assets, quality, own } = this;
    const solid = solidMaterial(scene, { map: assets.colour, lit: assets.lights, glow: tint.glow, tint: tint.solid, models: true, twoSided: true });
    const people = solidMaterial(scene, { map: assets.people, tint: 0.95, models: true, twoSided: true, vertex: PEOPLE_VERT });
    own.push(solid, people);
    for (const [name, h] of this.herds) {
      const paint = tint.paint?.[name];
      const mat = paint ? solidMaterial(scene, { map: assets.colour, lit: assets.lights, glow: tint.glow, tint: tint.solid, colour: paint, models: true, twoSided: true }) : null;
      if (mat) own.push(mat);
      h.build(this.group, mat ?? (/^(walk|idle)\d/.test(name) ? people : solid), quality);
      this.unmirrored.push(...h.meshes);
    }
    const cards = (from: Map<number, Quad[]>, planes: number, reach: number, sway: number) => {
      const mat = new T.ShaderMaterial({ vertexShader: CARD_VERT, fragmentShader: CARD_FRAG, side: T.DoubleSide, uniforms: withScene(scene, { leaves: { value: assets.plants }, tint: { value: new T.Color(...tint.plants) }, sway: { value: sway } }) });
      own.push(mat);
      for (const list of from.values()) {
        const g = crossed(planes);
        g.setAttribute('cell', new T.InstancedBufferAttribute(new Float32Array(list.flatMap((q) => [...q.tone])), 4));
        const mesh = this.instanced(g, mat, list.map((q) => q.m));
        const s = mesh.boundingSphere!;
        this.reached.push({ mesh, x: s.center.x, z: s.center.z, r: s.radius, reach });
        this.unmirrored.push(mesh);
      }
    };
    cards(this.trees, 2, quality.drawDistance * 0.72, 0.5);
    cards(this.tufts, 1, quality.plantReach, 0.35);
    const boards = (list: Scenery['signs'], frag: string, holo: boolean) => {
      if (!list.length || !assets.textures.signs) return;
      const g = new T.PlaneGeometry(1, 1);
      g.setAttribute('cell', new T.InstancedBufferAttribute(new Float32Array(list.flatMap((q) => [...q.cell])), 4));
      g.setAttribute('mode', new T.InstancedBufferAttribute(new Float32Array(list.map((q) => q.mode)), 1));
      const mat = new T.ShaderMaterial({ vertexShader: SCREEN_VERT, fragmentShader: frag, side: T.DoubleSide, ...(holo ? { transparent: true, depthWrite: false, blending: T.AdditiveBlending } : {}), uniforms: withScene(scene, { atlas: { value: assets.textures.signs }, power: { value: scene.night!.value > 0.5 ? 3.2 : 1.6 } }) });
      own.push(mat);
      const mesh = this.instanced(g, mat, list.map((q) => q.m));
      if (holo) mesh.renderOrder = 2;
    };
    boards(this.signs, SCREEN_FRAG, false);
    boards(this.holos, HOLO_FRAG, true);
    const quads = (list: Quad[], vert: string, frag: string, add: boolean, order: number, drift = 0) => {
      if (!list.length) return;
      const g = new T.PlaneGeometry(1, 1);
      g.setAttribute('tone', new T.InstancedBufferAttribute(new Float32Array(list.flatMap((q) => [...q.tone])), 4));
      const mat = new T.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, side: T.DoubleSide, transparent: true, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending, uniforms: withScene(scene, { drift: { value: drift } }) });
      own.push(mat);
      const mesh = this.instanced(g, mat, list.map((q) => q.m));
      mesh.renderOrder = order;
      if (!add) this.unmirrored.push(mesh);
    };
    quads(this.glows, FACE_VERT, GLOW_FRAG, true, 2);
    quads(this.mists, FACE_VERT, MIST_FRAG, false, 3, 3);
    quads(this.shafts, SHAFT_VERT, SHAFT_FRAG, true, 3);
    if (this.falls.length) {
      const mat = new T.ShaderMaterial({ vertexShader: FALL_VERT, fragmentShader: FALL_FRAG, side: T.DoubleSide, transparent: true, depthWrite: false, uniforms: withScene(scene, {}) });
      own.push(mat);
      this.instanced(new T.PlaneGeometry(1, 1, 6, 1), mat, this.falls).renderOrder = 1;
    }
    if (this.solids.length) {
      const mat = solidMaterial(scene, { tint: 0.62 });
      const g = merge(this.solids.splice(0));
      own.push(mat, g);
      this.group.add(new T.Mesh(g, mat));
    }
    if (this.lit.length) {
      const mat = new T.MeshBasicMaterial({ vertexColors: true });
      const g = merge(this.lit.splice(0));
      own.push(mat, g);
      this.group.add(new T.Mesh(g, mat));
    }
  }
  private instanced(g: T.BufferGeometry, mat: T.Material, list: readonly T.Matrix4[]): T.InstancedMesh {
    const mesh = new T.InstancedMesh(g, mat, list.length);
    list.forEach((m, k) => mesh.setMatrixAt(k, m));
    mesh.computeBoundingSphere();
    this.group.add(mesh);
    this.own.push(g, mesh);
    return mesh;
  }
  update(time: number, camera: T.PerspectiveCamera): void {
    const e = camera.matrixWorld.elements;
    const x = e[12]!,
      y = e[13]!,
      z = e[14]!;
    const full = this.frame++ % 5 === 0;
    const half = (camera.fov * Math.PI) / 360;
    const cone = Math.cos(Math.min(1.45, Math.atan(Math.tan(half) * Math.hypot(1, camera.aspect)) + 0.14));
    for (const h of this.herds.values()) h.choose(time, x, y, z, -e[8]!, -e[9]!, -e[10]!, cone, full);
    if (full) for (const r of this.reached) r.mesh.visible = Math.hypot(r.x - x, r.z - z) - r.r < r.reach;
  }
  dispose(): void {
    for (const h of this.herds.values()) h.dispose();
    for (const o of this.own) o.dispose();
  }
}

function push(map: Map<number, Quad[]>, key: number, q: Quad): void {
  const list = map.get(key);
  if (list) list.push(q);
  else map.set(key, [q]);
}

function crossed(planes: number): T.BufferGeometry {
  const pos: number[] = [],
    nor: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  for (let k = 0; k < planes; k++) {
    const a = (k / planes) * Math.PI,
      c = Math.cos(a) / 2,
      s = Math.sin(a) / 2,
      b = pos.length / 3;
    pos.push(-c, 0, -s, c, 0, s, -c, 1, -s, c, 1, s);
    for (let j = 0; j < 4; j++) nor.push(-s * 2, 0, c * 2);
    uv.push(0, 0, 1, 0, 0, 1, 1, 1);
    idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
