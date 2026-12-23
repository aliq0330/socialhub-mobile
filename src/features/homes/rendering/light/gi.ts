import * as THREE from 'three';

import { GI, LAMPS, SKY } from '../glsl.ts';
import { ATLAS_WIDTH, SIDES, type Probes } from './probes.ts';
import type { Voxels } from './voxels.ts';

/**
 * Light that bounces: from every point of every room a few rays go out through the cubes of the house (`voxels.ts`) in each picture; what they meet, lit by sun, sky,
 * lamps and the light of the last round, is added up. After some dozens of pictures the light has settled and the work stops until something changes.
 */
export interface LightField {
  /** The picture the materials read. */
  texture(): THREE.Texture;
  readonly size: THREE.Vector2;
  readonly eight: boolean;
  setHouse(v: Voxels, p: Probes): void;
  /** Something about the light changed. `fresh`: another house, so nothing is worth keeping. */
  wake(fresh: boolean): void;
  settled(): boolean;
  /** 0..1: how much of the light is there. */
  done(): number;
  /** One round of rays, or one of `slices` parts of it: a phone that has a picture to draw as well does a round in several. True when a round is complete. */
  step(renderer: THREE.WebGLRenderer, slices?: number): boolean;
  dispose(): void;
}

const VERT = /* glsl */ `
attribute vec4 aRect; attribute vec4 aInfo;
uniform vec2 uGiSize;
flat varying vec4 vInfo; flat varying vec2 vAt;
void main() { vInfo = aInfo; vAt = aRect.xy; vec2 p = (aRect.xy + position.xy * aRect.zw) / uGiSize; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const fragment = (rays: number, steps: number) => /* glsl */ `
#define RAYS ${rays}
${SKY}
${GI}
${LAMPS}
uniform highp sampler2D tVox;
uniform highp sampler2D tCells;
uniform ivec4 uGrid; // nx, ny, nz, columns
uniform vec4 uBox; // lower corner, size of a cube
uniform vec3 uRays[RAYS];
uniform float uMix, uWindow;
flat varying vec4 vInfo; flat varying vec2 vAt;
vec4 vox(ivec3 c) { return texelFetch(tVox, ivec2((c.y % uGrid.w) * uGrid.x + c.x, (c.y / uGrid.w) * uGrid.z + c.z), 0); }
// 1 = met something
bool walk(vec3 o, vec3 d, int most, inout float room, out vec4 v, out vec3 n, out vec3 p, inout float tint) {
  ivec3 c = ivec3(floor(o)), s = ivec3(sign(d));
  vec3 inv = 1.0 / max(abs(d), vec3(1e-5));
  vec3 t = (vec3(s) * (vec3(c) - o) + vec3(s) * 0.5 + 0.5) * inv;
  n = vec3(0.0); p = o; v = vec4(0.0);
  for (int i = 0; i < most; i++) {
    float dist;
    if (t.x < t.y && t.x < t.z) { dist = t.x; t.x += inv.x; c.x += s.x; n = vec3(-s.x, 0, 0); }
    else if (t.y < t.z) { dist = t.y; t.y += inv.y; c.y += s.y; n = vec3(0, -s.y, 0); }
    else { dist = t.z; t.z += inv.z; c.z += s.z; n = vec3(0, 0, -s.z); }
    p = o + d * dist;
    if (any(lessThan(c, ivec3(0))) || any(greaterThanEqual(c, uGrid.xyz))) return false;
    v = vox(c);
    float k = v.a * 255.0;
    if (k < 40.0) room = floor(v.r * 255.0 + 0.5);
    else if (k > 200.0) tint *= 0.8;
    else return true;
  }
  return false;
}
vec3 incoming(vec3 o, vec3 d, float room0) {
  float room = room0, tint = 1.0;
  vec4 v; vec3 n, p;
  if (!walk(o, d, ${steps}, room, v, n, p, tint)) {
    vec3 c = d.y < -0.02 ? uGround * 1.2 : skyAt(normalize(d));
    return c * tint * (room0 > 0.5 ? uWindow : 1.0);
  }
  vec3 base = v.a * 255.0 < 120.0 ? roomTexel(room, n.y > 0.5 ? 4 : n.y < -0.5 ? 5 : 3).rgb : v.rgb * v.rgb;
  vec3 w = uBox.xyz + p * uBox.w;
  vec3 light = gi(w, n, room) + lampLight(w, n, room, 14);
  float nl = dot(n, uSunDir);
  if (nl > 0.0) {
    float r2 = room, t2 = 1.0; vec4 v2; vec3 n2, p2;
    if (!walk(p + n * 0.02, uSunDir, ${Math.round(steps * 0.7)}, r2, v2, n2, p2, t2)) light += uSunColor * 0.32 * nl * t2;
  }
  // what stands in the garden is seen through the window as brightly as the sky
  return base * light * tint * (room0 > 0.5 && room < 0.5 ? uWindow : 1.0);
}
void main() {
  vec2 q = floor(gl_FragCoord.xy) - vAt;
  float side = floor(q.x / vInfo.y);
  vec4 cell = texelFetch(tCells, ivec2(int(vAt.x / 6.0 + 0.5) + int(mod(q.x, vInfo.y)), int(gl_FragCoord.y)), 0);
  vec4 old = texelFetch(tGi, ivec2(gl_FragCoord.xy), 0);
  if (cell.a < 0.5) { gl_FragColor = old; return; }
  vec3 o = floor(cell.rgb * 255.0 + 0.5) + 0.5;
  vec3 z = side < 0.5 ? vec3(1, 0, 0) : side < 1.5 ? vec3(-1, 0, 0) : side < 2.5 ? vec3(0, 1, 0) : side < 3.5 ? vec3(0, -1, 0) : side < 4.5 ? vec3(0, 0, 1) : vec3(0, 0, -1);
  vec3 x = abs(z.y) > 0.5 ? vec3(1, 0, 0) : vec3(0, 1, 0);
  vec3 y = cross(z, x);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < RAYS; i++) { vec3 r = uRays[i]; sum += min(incoming(o, normalize(x * r.x + y * r.y + z * r.z), vInfo.x), vec3(20.0)); }
  sum /= float(RAYS);
  #ifdef GI8
    sum = sqrt(clamp(sum / 8.0, 0.0, 1.0));
  #endif
  gl_FragColor = vec4(mix(old.rgb, sum, uMix), 1.0);
}`;

export interface LightOptions {
  rays: number;
  steps: number;
  /** Rounds until the light is called settled. */
  rounds: number;
}

/** `shared`: the uniforms of sky, sun and the table of rooms, which the materials use too. */
export function createLightField(renderer: THREE.WebGLRenderer, shared: Record<string, THREE.IUniform>, o: LightOptions): LightField {
  let eight = false;
  const target = (h: number) =>
    new THREE.WebGLRenderTarget(ATLAS_WIDTH, h, { type: eight ? THREE.UnsignedByteType : THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false, stencilBuffer: false });
  let a = target(4);
  renderer.setRenderTarget(a);
  const gl = renderer.getContext();
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    eight = true;
    a.dispose();
    a = target(4);
  }
  renderer.setRenderTarget(null);
  let b = target(4);
  const size = new THREE.Vector2(ATLAS_WIDTH, 4);
  const own: Record<string, THREE.IUniform> = {
    ...shared,
    tGi: { value: b.texture },
    tVox: { value: null },
    tCells: { value: null },
    uGiSize: { value: size },
    uGrid: { value: new Int32Array(4) },
    uBox: { value: new THREE.Vector4() },
    uRays: { value: Array.from({ length: o.rays }, () => new THREE.Vector3(0, 0, 1)) },
    uMix: { value: 1 },
    uWindow: { value: 4.6 },
  };
  const material = new THREE.ShaderMaterial({ defines: eight ? { GI8: '' } : {}, uniforms: own, vertexShader: VERT, fragmentShader: fragment(o.rays, o.steps), depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
  let geometry = new THREE.InstancedBufferGeometry();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  const cam = new THREE.Camera();
  let round = 0;
  let sample = 0;
  let ready = false;
  /** First line of the picture that this round still has to do. */
  let line = 0;
  const free = () => {
    (own.tVox!.value as THREE.Texture | null)?.dispose();
    (own.tCells!.value as THREE.Texture | null)?.dispose();
  };
  const bytes = (d: Uint8Array, w: number, h: number) => {
    const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.needsUpdate = true;
    return t;
  };

  return {
    texture: () => a.texture,
    size,
    eight,
    setHouse(v, p) {
      free();
      own.tVox!.value = bytes(v.data, v.width, v.height);
      own.tCells!.value = bytes(p.cells, p.cellsWidth, p.height);
      (own.uGrid!.value as Int32Array).set([v.nx, v.ny, v.nz, v.cols]);
      (own.uBox!.value as THREE.Vector4).set(v.x0, v.y0, v.z0, v.cell);
      geometry.dispose();
      geometry = new THREE.InstancedBufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3));
      geometry.setIndex([0, 1, 2, 0, 2, 3]);
      const rect = new Float32Array(p.grids.length * 4);
      const info = new Float32Array(p.grids.length * 4);
      p.grids.forEach((g, i) => {
        rect.set([g.x, g.y, g.n[0] * SIDES, g.n[1] * g.n[2]], i * 4);
        info.set([g.room, g.n[0], g.n[2], 0], i * 4);
      });
      geometry.setAttribute('aRect', new THREE.InstancedBufferAttribute(rect, 4));
      geometry.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 4));
      geometry.instanceCount = p.grids.length;
      mesh.geometry = geometry;
      if (p.height !== size.y) {
        size.y = p.height;
        a.setSize(ATLAS_WIDTH, p.height);
        b.setSize(ATLAS_WIDTH, p.height);
      }
      ready = true;
    },
    wake(fresh) {
      line = 0;
      round = fresh ? 0 : Math.min(round, 3);
    },
    settled: () => !ready || round >= o.rounds,
    done: () => Math.min(1, round / Math.max(1, o.rounds * 0.4)),
    step(r, slices = 1) {
      if (!ready || round >= o.rounds) return false;
      if (line === 0) {
        // later rounds count less, and the first ones are forgotten once light has bounced a few times
        const from = round < 8 ? 0 : round < 24 ? 5 : 16;
        own.uMix!.value = Math.min(1, Math.max(1 / (round - from + 1), 1.5 / o.rounds));
        for (const d of own.uRays!.value as THREE.Vector3[]) {
          sample = (sample + 1) % 65536;
          const u = (0.5 + sample * 0.7548776662466927) % 1;
          const w = ((0.5 + sample * 0.5698402909980532) % 1) * Math.PI * 2;
          const k = Math.sqrt(u);
          d.set(k * Math.cos(w), k * Math.sin(w), Math.sqrt(1 - u) + 0.02);
        }
        own.tGi!.value = a.texture;
      }
      const lines = Math.min(size.y - line, Math.ceil(size.y / slices));
      const auto = r.autoClear;
      const was = r.getRenderTarget();
      r.autoClear = false;
      b.scissorTest = lines < size.y;
      b.scissor.set(0, line, ATLAS_WIDTH, lines);
      r.setRenderTarget(b);
      r.render(scene, cam);
      r.setRenderTarget(was);
      r.autoClear = auto;
      line += lines;
      if (line < size.y) return false;
      line = 0;
      [a, b] = [b, a];
      round++;
      return true;
    },
    dispose() {
      free();
      a.dispose();
      b.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
