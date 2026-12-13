import * as T from 'three';

import type { QualityProfile } from '../engine/quality';
import { FOG_GLSL, fogUniforms } from './materials';
import type { TrackLook } from '../engine/tracks';

/**
 * ParticleSystem + skid marks + nitro flames (the effect layer; the Subway Game's idea of one instanced mesh for every spark,
 * redesigned for cars). Particles live in fixed pools of typed arrays (no allocation per frame); each pool is ONE instanced draw:
 * `smoke` (soft, alpha-blended: tyre smoke, landing dust) and `glow` (additive: sparks, nitro fire, impact flashes).
 * Skid marks are a ring buffer of quads in one mesh; only the newly written quads are uploaded.
 */

const P_VERT = `attribute vec3 iPos; attribute vec2 iSize; attribute vec4 iColor; varying vec2 vUv; varying vec4 vColor; varying float vDist;
void main(){
  vUv = uv; vColor = iColor;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float c = cos(iSize.y), s = sin(iSize.y);
  vec2 q = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * iSize.x;
  vec3 w = iPos + right * q.x + up * q.y;
  vDist = distance(cameraPosition, w);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const SMOKE_FRAG = `varying vec2 vUv; varying vec4 vColor; varying float vDist;
${FOG_GLSL}
void main(){ float d = length(vUv - 0.5) * 2.0; float a = smoothstep(1.0, 0.2, d) * vColor.a; if (a < 0.01) discard; gl_FragColor = vec4(applyFog(vColor.rgb, vDist), a); }`;
const GLOW_FRAG = `varying vec2 vUv; varying vec4 vColor; varying float vDist;
uniform float fogDensity;
void main(){ float d = length(vUv - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 1.6) * vColor.a; float f = exp(-fogDensity * fogDensity * vDist * vDist); gl_FragColor = vec4(vColor.rgb * a * f, 1.0); }`;

/** Floats per particle in the simulation array. */
const F = 17;

export interface ParticlePool {
  mesh: T.Mesh;
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size0: number, size1: number, r: number, g: number, b: number, a: number, gravity?: number, drag?: number): void;
  update(dt: number): void;
  dispose(): void;
}

function makePool(max: number, additive: boolean, look: TrackLook): ParticlePool {
  const sim = new Float32Array(max * F);
  let count = 0;
  const base = new T.PlaneGeometry(1, 1);
  const geo = new T.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.getAttribute('position'));
  geo.setAttribute('uv', base.getAttribute('uv'));
  const iPos = new T.InstancedBufferAttribute(new Float32Array(max * 3), 3);
  const iSize = new T.InstancedBufferAttribute(new Float32Array(max * 2), 2);
  const iColor = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4);
  for (const a of [iPos, iSize, iColor]) a.setUsage(T.DynamicDrawUsage);
  geo.setAttribute('iPos', iPos);
  geo.setAttribute('iSize', iSize);
  geo.setAttribute('iColor', iColor);
  geo.instanceCount = 0;
  const mat = new T.ShaderMaterial({
    vertexShader: P_VERT,
    fragmentShader: additive ? GLOW_FRAG : SMOKE_FRAG,
    transparent: true,
    depthWrite: false,
    blending: additive ? T.AdditiveBlending : T.NormalBlending,
    uniforms: fogUniforms(look),
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = additive ? 5 : 4;
  return {
    mesh,
    emit(x, y, z, vx, vy, vz, life, size0, size1, r, g, b, a, gravity = 0, drag = 0) {
      if (count >= max) return;
      const o = count++ * F;
      sim[o] = x;
      sim[o + 1] = y;
      sim[o + 2] = z;
      sim[o + 3] = vx;
      sim[o + 4] = vy;
      sim[o + 5] = vz;
      sim[o + 6] = 0;
      sim[o + 7] = life;
      sim[o + 8] = size0;
      sim[o + 9] = size1;
      sim[o + 10] = r;
      sim[o + 11] = g;
      sim[o + 12] = b;
      sim[o + 13] = a;
      sim[o + 14] = gravity;
      sim[o + 15] = (x * 13.7 + z * 7.1) % 6.28; // the sprite's starting spin
      sim[o + 16] = 2.2 + drag;
    },
    update(dt) {
      let w = 0;
      for (let i = 0; i < count; i++) {
        const o = i * F;
        const age = sim[o + 6]! + dt;
        if (age >= sim[o + 7]!) continue;
        if (w !== i) sim.copyWithin(w * F, o, o + F);
        const p = w * F;
        sim[p + 6] = age;
        const k = Math.exp(-sim[p + 16]! * dt);
        sim[p + 3] = sim[p + 3]! * k;
        sim[p + 5] = sim[p + 5]! * k;
        sim[p + 4] = sim[p + 4]! * k - sim[p + 14]! * dt;
        sim[p] = sim[p]! + sim[p + 3]! * dt;
        sim[p + 1] = sim[p + 1]! + sim[p + 4]! * dt;
        sim[p + 2] = sim[p + 2]! + sim[p + 5]! * dt;
        const t = age / sim[p + 7]!;
        iPos.setXYZ(w, sim[p]!, sim[p + 1]!, sim[p + 2]!);
        iSize.setXY(w, sim[p + 8]! + (sim[p + 9]! - sim[p + 8]!) * t, sim[p + 15]! + age * 0.8);
        const fade = additive ? 1 - t : Math.min(1, t * 6) * (1 - t);
        iColor.setXYZW(w, sim[p + 10]!, sim[p + 11]!, sim[p + 12]!, sim[p + 13]! * fade);
        w++;
      }
      count = w;
      geo.instanceCount = count;
      if (count > 0) {
        iPos.clearUpdateRanges();
        iSize.clearUpdateRanges();
        iColor.clearUpdateRanges();
        iPos.addUpdateRange(0, count * 3);
        iSize.addUpdateRange(0, count * 2);
        iColor.addUpdateRange(0, count * 4);
        iPos.needsUpdate = iSize.needsUpdate = iColor.needsUpdate = true;
      }
    },
    dispose() {
      geo.dispose();
      base.dispose();
      mat.dispose();
    },
  };
}

export interface SkidMarks {
  mesh: T.Mesh;
  /** Lays a mark from the last point of `track` (a wheel id) to (x, y, z); `on` false lifts the pen. */
  mark(wheel: number, x: number, y: number, z: number, on: boolean, strength: number): void;
  dispose(): void;
}

function makeSkids(max: number, look: TrackLook): SkidMarks {
  const pos = new Float32Array(max * 4 * 3);
  const alpha = new Float32Array(max * 4);
  const idx: number[] = [];
  for (let q = 0; q < max; q++) idx.push(q * 4, q * 4 + 2, q * 4 + 1, q * 4 + 1, q * 4 + 2, q * 4 + 3);
  const geo = new T.BufferGeometry();
  const pa = new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage);
  const aa = new T.BufferAttribute(alpha, 1).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position', pa);
  geo.setAttribute('skid', aa);
  geo.setIndex(idx);
  const mat = new T.ShaderMaterial({
    vertexShader: `attribute float skid; varying float vA; varying vec3 vW; void main(){ vA = skid; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying float vA; varying vec3 vW; ${FOG_GLSL} void main(){ gl_FragColor = vec4(applyFog(vec3(0.01), distance(cameraPosition, vW)), vA); }`,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: fogUniforms(look),
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  let head = 0;
  const last = new Map<number, { x: number; y: number; z: number }>();
  return {
    mesh,
    mark(wheel, x, y, z, on, strength) {
      if (!on) {
        last.delete(wheel);
        return;
      }
      const prev = last.get(wheel);
      if (!prev) {
        last.set(wheel, { x, y, z });
        return;
      }
      const dx = x - prev.x,
        dz = z - prev.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.35) return;
      if (d > 6) {
        last.set(wheel, { x, y, z });
        return;
      }
      const nx = (-dz / d) * 0.13,
        nz = (dx / d) * 0.13;
      const q = head;
      head = (head + 1) % max;
      const o = q * 12;
      const lift = 0.045;
      pos.set([prev.x + nx, prev.y + lift, prev.z + nz, prev.x - nx, prev.y + lift, prev.z - nz, x + nx, y + lift, z + nz, x - nx, y + lift, z - nz], o);
      const a = Math.min(0.75, 0.25 + strength * 0.5);
      alpha.set([a, a, a, a], q * 4);
      pa.clearUpdateRanges();
      aa.clearUpdateRanges();
      pa.addUpdateRange(o, 12);
      aa.addUpdateRange(q * 4, 4);
      pa.needsUpdate = aa.needsUpdate = true;
      last.set(wheel, { x, y, z });
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

/** A nitro flame cone (additive) that flickers: one shared geometry and material for every car. */
export function makeFlameAssets(): { geo: T.BufferGeometry; mat: T.ShaderMaterial; dispose(): void } {
  const geo = new T.ConeGeometry(0.11, 1.1, 10, 1, true);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -0.55);
  const mat = new T.ShaderMaterial({
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float clock; varying vec3 vP; void main(){ float t = clamp(-vP.z / 1.1, 0.0, 1.0); vec3 hot = vec3(0.7, 0.85, 1.6); vec3 fire = vec3(1.6, 0.55, 0.12); vec3 c = mix(hot, fire, smoothstep(0.1, 0.6, t)); float a = (1.0 - t) * (0.7 + 0.3 * sin(clock * 60.0 + t * 12.0)); gl_FragColor = vec4(c * a, 1.0); }`,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    uniforms: { clock: { value: 0 } },
  });
  return { geo, mat, dispose: () => (geo.dispose(), mat.dispose()) };
}

export interface Effects {
  smoke: ParticlePool;
  glow: ParticlePool;
  skids: SkidMarks;
  group: T.Group;
  update(dt: number): void;
  /** Sparks + flash at a hit; `strength` ~ impact speed (m/s). */
  impact(x: number, y: number, z: number, strength: number): void;
  /** Dust ring on landing. */
  dust(x: number, y: number, z: number, strength: number): void;
  dispose(): void;
}

export function buildEffects(look: TrackLook, quality: QualityProfile): Effects {
  const smoke = makePool(Math.round(quality.particles * 0.6), false, look);
  const glow = makePool(Math.round(quality.particles * 0.5), true, look);
  const skids = makeSkids(quality.skidMarks, look);
  const group = new T.Group();
  group.add(skids.mesh, smoke.mesh, glow.mesh);
  let seed = 1;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const dustCol = look.kind === 'coast' ? [0.75, 0.66, 0.5] : look.kind === 'mountain' ? [0.6, 0.58, 0.52] : [0.45, 0.45, 0.5];
  return {
    smoke,
    glow,
    skids,
    group,
    update(dt) {
      smoke.update(dt);
      glow.update(dt);
    },
    impact(x, y, z, strength) {
      const n = Math.min(40, 8 + Math.round(strength * 1.5));
      for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2,
          up = rnd();
        const sp = 4 + strength * 0.5 * rnd();
        glow.emit(x, y, z, Math.cos(a) * sp, 2 + up * 6, Math.sin(a) * sp, 0.25 + rnd() * 0.45, 0.09, 0.02, 2.2, 1.1, 0.35, 1, 18, 0);
      }
      glow.emit(x, y, z, 0, 0, 0, 0.14, 0.6, 2.4 + strength * 0.06, 1.4, 1.0, 0.8, 0.9);
    },
    dust(x, y, z, strength) {
      const n = Math.min(14, 4 + Math.round(strength));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        smoke.emit(x, y + 0.2, z, Math.cos(a) * 3, 0.6, Math.sin(a) * 3, 0.9 + rnd() * 0.5, 0.6, 2.4, dustCol[0]!, dustCol[1]!, dustCol[2]!, 0.45, -0.5, 0);
      }
    },
    dispose() {
      smoke.dispose();
      glow.dispose();
      skids.dispose();
    },
  };
}
