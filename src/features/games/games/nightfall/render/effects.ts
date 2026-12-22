import * as THREE from 'three';

import type { MapLook } from './looks.ts';
import { proceduralTextures } from './textures.ts';

/**
 * Visual effects: rain, snow or dust in the air (GPU, stays out of roofed areas), splashes, muzzle flashes, tracers, bullet impacts (sparks, chips and dust off
 * the wall, a hole that stays), blood, glass shards, explosions (flash, rolling fire that cools into smoke, pressure ring, thrown dirt,
 * embers, soot on the ground) and smoke grenade clouds. Everything is pooled: nothing is
 * allocated while playing. `particles` (0..1) scales the counts.
 */
export interface Effects {
  group: THREE.Group;
  update(dt: number, time: number, cam: THREE.Camera): void;
  /** `own`: the player's own shot (its flash is drawn with the first-person weapon; here only light and smoke). */
  muzzle(x: number, y: number, z: number, big: boolean, own?: boolean): void;
  tracer(ax: number, ay: number, az: number, bx: number, by: number, bz: number): void;
  /** `n` = way the surface faces (0, 0, 0 when unknown). */
  impact(x: number, y: number, z: number, kind: 'world' | 'flesh' | 'glass', nx: number, ny: number, nz: number): void;
  /** Drops from a step in a puddle. */
  splash(x: number, y: number, z: number): void;
  shards(x: number, y: number, z: number): void;
  explosion(x: number, y: number, z: number, big: boolean): void;
  smokeCloud(x: number, y: number, z: number, seconds: number): void;
  /** Fewer drops on the ground while the phone needs a rest. */
  setSparing(on: boolean): void;
  /** New round: smoke, holes and soot are gone. */
  clearSmokes(): void;
  dispose(): void;
}

interface RoofMap {
  data: Float32Array;
  w: number;
  h: number;
  x0: number;
  z0: number;
}

interface Particle {
  alive: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  size: number;
  grow: number;
  r: number;
  g: number;
  b: number;
  a: number;
  gravity: number;
  drag: number;
  /** Fire cools: the colour falls to nothing with this power of the life left (0 = keeps its colour). */
  cool: number;
}

/** A pool of camera-facing particles drawn as one Points object (size attenuated by distance). */
function particlePool(n: number, map: THREE.Texture, additive: boolean, look: MapLook) {
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 4);
  const size = new Float32Array(n);
  const geo = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(pos, 3);
  const color = new THREE.BufferAttribute(col, 4);
  const sizes = new THREE.BufferAttribute(size, 1);
  for (const at of [position, color, sizes]) at.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', position);
  geo.setAttribute('color', color);
  geo.setAttribute('size', sizes);
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, scale: { value: 600 }, fogColor: { value: new THREE.Color().setRGB(...(look.fog as [number, number, number])) }, fogDensity: { value: (0.012 * look.fogDensity) / 1.15 }, light: { value: additive ? 1 : look.smoke } },
    vertexShader: `attribute float size; attribute vec4 color; varying vec4 vC; varying float vFog; uniform float scale;
      void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; vFog = -mv.z; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 fogColor; uniform float fogDensity; uniform float light; varying vec4 vC; varying float vFog;
      void main(){ vec4 t = texture2D(map, gl_PointCoord); float f = 1.0 - exp(-fogDensity*fogDensity*vFog*vFog); vec4 c = vC * t; c.rgb *= light; c.rgb = mix(c.rgb, fogColor, ${additive ? '0.0' : 'f'}); c.a *= ${additive ? '1.0 - f' : '1.0'}; if (c.a < 0.01) discard; gl_FragColor = c;
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.visible = false;
  // Highest number of particles alive at once in the first slots, so an empty pool costs nothing, neither here nor on the graphics chip.
  let live = 0;
  const ps: Particle[] = Array.from({ length: n }, () => ({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 1, grow: 0, r: 1, g: 1, b: 1, a: 1, gravity: 0, drag: 0, cool: 0 }));
  let next = 0;
  return {
    points,
    mat,
    spawn(p: Partial<Particle> & { x: number; y: number; z: number; max: number }) {
      // An empty pool starts over at the first slot, so that only the slots in use are worked out and drawn.
      if (live === 0) next = 0;
      const q = ps[next] as Particle;
      next = (next + 1) % n;
      live = Math.max(live, next === 0 ? n : next);
      Object.assign(q, { alive: true, vx: 0, vy: 0, vz: 0, life: 0, size: 1, grow: 0, r: 1, g: 1, b: 1, a: 1, gravity: 0, drag: 0, cool: 0 }, p);
    },
    update(dt: number) {
      points.visible = live > 0;
      if (live === 0) return;
      const used = live;
      live = 0;
      for (let i = 0; i < used; i++) {
        const q = ps[i] as Particle;
        if (!q.alive) {
          col[i * 4 + 3] = 0;
          size[i] = 0;
          continue;
        }
        q.life += dt;
        if (q.life >= q.max) {
          q.alive = false;
          col[i * 4 + 3] = 0;
          size[i] = 0;
          continue;
        }
        live = i + 1;
        const k = q.drag > 0 ? Math.exp(-q.drag * dt) : 1;
        q.vx *= k;
        q.vy = q.vy * k - q.gravity * dt;
        q.vz *= k;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        q.z += q.vz * dt;
        if (q.gravity > 0 && q.y < 0.02) {
          q.y = 0.02;
          q.vy = -q.vy * 0.3;
          q.vx *= 0.6;
          q.vz *= 0.6;
        }
        const t = q.life / q.max;
        pos[i * 3] = q.x;
        pos[i * 3 + 1] = q.y;
        pos[i * 3 + 2] = q.z;
        // Cooling: white, yellow, orange, red (blue goes first).
        const c = q.cool > 0 ? (1 - t) ** q.cool : 1;
        col[i * 4] = q.r * c;
        col[i * 4 + 1] = q.g * c * (q.cool > 0 ? 1 - t * 0.55 : 1);
        col[i * 4 + 2] = q.b * c * (q.cool > 0 ? 1 - t * 0.9 : 1);
        col[i * 4 + 3] = q.a * (1 - t) * Math.min(1, q.life * 30);
        size[i] = q.size + q.grow * q.life;
      }
      geo.setDrawRange(0, used);
      position.needsUpdate = true;
      color.needsUpdate = true;
      sizes.needsUpdate = true;
    },
    clear() {
      for (const q of ps) q.alive = false;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

export function createEffects(particles: number, roof: RoofMap, look: MapLook, flashLightCount = 3): Effects {
  const group = new THREE.Group();
  group.matrixAutoUpdate = false;
  const tex = proceduralTextures();
  const k = Math.max(0.05, particles);

  // ------------------------------------------------------------ rain: line segments moved in the vertex shader
  const dropCount = Math.round(5000 * k);
  const rainGeo = new THREE.BufferGeometry();
  {
    const p = new Float32Array(dropCount * 2 * 3);
    const seed = new Float32Array(dropCount * 2);
    for (let i = 0; i < dropCount; i++) {
      const x = Math.random() * 40 - 20;
      const y = Math.random() * 24;
      const z = Math.random() * 40 - 20;
      p.set([x, y, z, x, y, z], i * 6);
      seed[i * 2] = 0;
      seed[i * 2 + 1] = 1;
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    rainGeo.setAttribute('tail', new THREE.BufferAttribute(seed, 1));
  }
  const roofTex = new THREE.DataTexture(new Float32Array(roof.data), roof.w, roof.h, THREE.RedFormat, THREE.FloatType);
  roofTex.needsUpdate = true;
  const rainMat = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      center: { value: new THREE.Vector3() },
      roof: { value: roofTex },
      roofOrigin: { value: new THREE.Vector2(roof.x0, roof.z0) },
      roofSize: { value: new THREE.Vector2(roof.w, roof.h) },
    },
    vertexShader: `attribute float tail; uniform float time; uniform vec3 center; uniform sampler2D roof; uniform vec2 roofOrigin; uniform vec2 roofSize; varying float vA;
      void main(){
        vec3 p = position;
        float speed = 17.0;
        float y = mod(p.y - time * speed, 24.0);
        vec3 w = vec3(center.x + mod(p.x - center.x + 20.0, 40.0) - 20.0, center.y - 6.0 + y, center.z + mod(p.z - center.z + 20.0, 40.0) - 20.0);
        w.x += (24.0 - y) * 0.06;
        vec2 uv = (w.xz - roofOrigin) / roofSize;
        float r = texture2D(roof, uv).r;
        vA = (r > 0.0 && w.y < r + 0.5) || w.y < 0.0 ? 0.0 : 1.0;
        w.y += tail * 0.55; w.x += tail * 0.03;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: 'varying float vA; void main(){ if (vA < 0.5) discard; gl_FragColor = vec4(0.42,0.52,0.72,0.2);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    transparent: true,
    depthWrite: false,
  });
  const raining = look.weather === 'rain';
  // Snow that drifts down, or dust that hangs in the sun: soft dots in the box around the player.
  const snowing = look.weather === 'snow';
  const flakeMat = new THREE.ShaderMaterial({
    uniforms: { ...rainMat.uniforms, scale: { value: 500 } },
    vertexShader: `uniform float time; uniform vec3 center; uniform sampler2D roof; uniform vec2 roofOrigin; uniform vec2 roofSize; uniform float scale; varying float vA;
      void main(){
        vec3 p = position;
        float h = fract(p.x * 13.7 + p.z * 7.3);
        float fall = ${snowing ? '0.9 + h * 0.7' : '0.05 + h * 0.08'};
        p.x += time * ${snowing ? '(0.9 + h * 0.6)' : '(0.35 + h * 0.3)'} + sin(time * 0.9 + p.y) * 0.4; p.z += sin(time * 0.6 + h * 40.0) * 0.5 + time * 0.25;
        float y = mod(p.y - time * fall, 24.0);
        vec3 w = vec3(center.x + mod(p.x - center.x + 20.0, 40.0) - 20.0, center.y - 6.0 + y, center.z + mod(p.z - center.z + 20.0, 40.0) - 20.0);
        float r = texture2D(roof, (w.xz - roofOrigin) / roofSize).r;
        vec4 mv = viewMatrix * vec4(w, 1.0);
        vA = (${snowing ? 'r > 0.0 && w.y < r + 0.5' : 'false'}) || w.y < 0.0 ? 0.0 : ${snowing ? '0.8' : '0.3'} * smoothstep(0.4, 1.6, -mv.z) * smoothstep(20.0, 12.0, -mv.z);
        gl_PointSize = clamp(${snowing ? '(0.018 + h * 0.022)' : '(0.008 + h * 0.012)'} * scale / max(0.3, -mv.z), 1.0, 6.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vA; void main(){ if (vA < 0.01) discard; float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.15, d) * vA; if (a < 0.02) discard; gl_FragColor = vec4(${snowing ? '1.0, 1.02, 1.06' : '1.1, 0.85, 0.6'}, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
  const flakeGeo = new THREE.BufferGeometry();
  if (!raining) {
    const count = Math.round((snowing ? 3600 : 1400) * k);
    const p = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) p.set([Math.random() * 40 - 20, Math.random() * 24, Math.random() * 40 - 20], i * 3);
    flakeGeo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  }
  const rain = raining ? new THREE.LineSegments(rainGeo, rainMat) : new THREE.Points(flakeGeo, flakeMat);
  rain.frustumCulled = false;
  if (dropCount > 0) group.add(rain);

  const sparks = particlePool(Math.round(260 * k) + 60, tex.glow, true, look);
  const smoke = particlePool(Math.round(300 * k) + 50, tex.smoke, false, look);
  const splash = particlePool(Math.round(160 * k) + 10, tex.glow, true, look);
  const flashes = particlePool(16, tex.flash, true, look);
  const fire = particlePool(Math.round(70 * k) + 30, tex.flame, true, look);
  const dirt = particlePool(Math.round(130 * k) + 24, tex.glow, false, look);
  group.add(splash.points, smoke.points, dirt.points, fire.points, sparks.points, flashes.points);

  // ------------------------------------------------------------ marks that stay: bullet holes, soot
  const flat = new THREE.PlaneGeometry(1, 1);
  const markMat = (map: THREE.Texture) => new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, emissive: 0x000000 });
  const holeMat = markMat(tex.hole);
  const sootMat = markMat(tex.scorch);
  const marks = (n: number, mat: THREE.Material) => {
    const m = new THREE.InstancedMesh(flat, mat, n);
    m.frustumCulled = false;
    m.count = 0;
    group.add(m);
    return { m, n, next: 0 };
  };
  const holes = marks(Math.round(70 * k) + 16, holeMat);
  const soots = marks(5, sootMat);
  const mark = new THREE.Object3D();
  const dir = new THREE.Vector3();
  const addMark = (set: typeof holes, x: number, y: number, z: number, nx: number, ny: number, nz: number, size: number) => {
    mark.position.set(x + nx * 0.006, y + ny * 0.006, z + nz * 0.006);
    mark.up.set(0, ny !== 0 ? 0 : 1, ny !== 0 ? 1 : 0);
    mark.lookAt(dir.set(mark.position.x + nx, mark.position.y + ny, mark.position.z + nz));
    mark.rotateZ(Math.random() * Math.PI * 2);
    mark.scale.set(size, size, 1);
    mark.updateMatrix();
    set.m.setMatrixAt(set.next % set.n, mark.matrix);
    set.next++;
    set.m.count = Math.min(set.n, set.next);
    set.m.instanceMatrix.needsUpdate = true;
  };

  // ------------------------------------------------------------ pressure ring of an explosion, on the ground
  const ringGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const rings = [0, 1].map(() => {
    const mat = new THREE.ShaderMaterial({
      uniforms: { t: { value: 1 } },
      vertexShader: 'varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float t; varying vec2 vP;
        void main(){ float d = length(vP); float r = 0.96; float w = mix(0.34, 0.1, t); float a = smoothstep(r - w, r - w * 0.12, d) * smoothstep(1.0, r, d) * (1.0 - t) * (1.0 - t);
        gl_FragColor = vec4(mix(vec3(1.2, 0.75, 0.4), vec3(0.2, 0.23, 0.3), min(1.0, t * 3.0)), a * 0.42);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.visible = false;
    group.add(mesh);
    return { mesh, mat, t: 1, dur: 1, reach: 1 };
  });
  let ringNext = 0;

  // ------------------------------------------------------------ tracers: thin glowing strips that always turn to the camera
  const TRACERS = 40;
  const trA = new Float32Array(TRACERS * 12);
  const trB = new Float32Array(TRACERS * 12);
  const trT = new Float32Array(TRACERS * 4).fill(1);
  const trSide = new Float32Array(TRACERS * 8);
  const trIdx = new Uint16Array(TRACERS * 6);
  for (let i = 0; i < TRACERS; i++) {
    trSide.set([-1, 0, 1, 0, -1, 1, 1, 1], i * 8);
    trIdx.set([0, 1, 2, 2, 1, 3].map((v) => v + i * 4), i * 6);
  }
  const trGeo = new THREE.BufferGeometry();
  trGeo.setAttribute('position', new THREE.BufferAttribute(trA, 3));
  trGeo.setAttribute('to', new THREE.BufferAttribute(trB, 3));
  trGeo.setAttribute('t', new THREE.BufferAttribute(trT, 1));
  trGeo.setAttribute('side', new THREE.BufferAttribute(trSide, 2));
  trGeo.setIndex(new THREE.BufferAttribute(trIdx, 1));
  const trMat = new THREE.ShaderMaterial({
    vertexShader: `attribute vec3 to; attribute float t; attribute vec2 side; varying vec2 vS; varying float vT;
      void main(){
        // A short streak runs from the muzzle to the hit.
        float head = min(1.0, t * 1.5); float tail = max(0.0, head - 0.3);
        vec4 a = viewMatrix * vec4(mix(position, to, tail), 1.0); vec4 b = viewMatrix * vec4(mix(position, to, head), 1.0);
        a.z = min(a.z, -0.08); b.z = min(b.z, -0.08);
        vec4 p = mix(a, b, side.y); vec3 d = b.xyz - a.xyz; vec3 n = cross(d, p.xyz); float l = length(n);
        float w = max(0.012, -p.z * 0.0016);
        if (l > 1e-5) p.xyz += n / l * side.x * w * (0.35 + 0.65 * side.y);
        vS = side; vT = t; gl_Position = projectionMatrix * p;
        if (t >= 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
    fragmentShader: `varying vec2 vS; varying float vT;
      void main(){ float e = 1.0 - vS.x * vS.x; float a = e * vS.y * vS.y * (1.0 - vT); gl_FragColor = vec4(mix(vec3(3.0, 1.3, 0.35), vec3(6.0, 4.4, 2.6), e * vS.y), a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const tracers = new THREE.Mesh(trGeo, trMat);
  tracers.frustumCulled = false;
  group.add(tracers);
  let trNext = 0;
  let trLive = 0;

  // ------------------------------------------------------------ dynamic flash lights (muzzle, explosions)
  const flashLights: { l: THREE.PointLight; t: number; max: number; peak: number }[] = [];
  // Every light in the scene is worked out for every pixel, also while it is dark.
  for (let i = 0; i < flashLightCount; i++) {
    const l = new THREE.PointLight(0xffb060, 0, 10, 2);
    group.add(l);
    flashLights.push({ l, t: 1, max: 1, peak: 0 });
  }
  let flNext = 0;
  const lightFlash = (x: number, y: number, z: number, color: number, peak: number, dur: number, range: number) => {
    const f = flashLights[flNext % flashLights.length] as (typeof flashLights)[number];
    flNext++;
    f.l.position.set(x, y, z);
    f.l.color.setHex(color);
    f.l.distance = range;
    f.t = 0;
    f.max = dur;
    f.peak = peak;
  };

  // ------------------------------------------------------------ smoke grenade clouds
  const clouds: { x: number; y: number; z: number; until: number; nextPuff: number }[] = [];
  let now = 0;
  let sparing = false;
  const camPos = new THREE.Vector3();

  return {
    group,
    update(dt, time, cam) {
      now = time;
      cam.getWorldPosition(camPos);
      rainMat.uniforms.time!.value = time;
      (rainMat.uniforms.center!.value as THREE.Vector3).copy(camPos);
      // Splashes on open ground around the player.
      const want = !raining ? 0 : 40 * k * dt * (sparing ? 4 : 10);
      for (let i = 0; i < want; i++) {
        const x = camPos.x + (Math.random() - 0.5) * 24;
        const z = camPos.z + (Math.random() - 0.5) * 24;
        const cx = Math.floor(x - roof.x0);
        const cz = Math.floor(z - roof.z0);
        if (cx < 0 || cz < 0 || cx >= roof.w || cz >= roof.h || (roof.data[cz * roof.w + cx] ?? 0) > 0) continue;
        splash.spawn({ x, y: 0.03, z, max: 0.18, size: 0.05, grow: 0.5, r: 0.7, g: 0.75, b: 0.85, a: 0.5 });
      }
      // Smoke clouds keep puffing while they last.
      for (let i = clouds.length - 1; i >= 0; i--) {
        const c = clouds[i] as (typeof clouds)[number];
        if (time > c.until) {
          clouds.splice(i, 1);
          continue;
        }
        if (time >= c.nextPuff) {
          c.nextPuff = time + 0.12 / Math.max(0.3, k);
          const left = c.until - time;
          const fade = Math.min(1, left / 3);
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * 3.6;
          smoke.spawn({ x: c.x + Math.cos(a) * r, y: c.y + 0.4 + Math.random() * 2.4, z: c.z + Math.sin(a) * r, vx: Math.cos(a) * 0.15, vy: 0.08, vz: Math.sin(a) * 0.15, max: 5, size: 3.4, grow: 0.25, r: 0.3, g: 0.34, b: 0.42, a: 0.75 * fade, drag: 0.5 });
        }
      }
      sparks.update(dt);
      smoke.update(dt);
      splash.update(dt);
      flashes.update(dt);
      if (trLive > 0) {
        trLive -= dt;
        for (let i = 0; i < trT.length; i++) trT[i] = Math.min(1, (trT[i] as number) + dt / 0.1);
        trGeo.attributes.t!.needsUpdate = true;
      }
      tracers.visible = trLive > 0;
      fire.update(dt);
      dirt.update(dt);
      for (const r of rings) {
        if (!r.mesh.visible) continue;
        r.t += dt / r.dur;
        r.mesh.visible = r.t < 1;
        const s = r.reach * (1 - (1 - r.t) ** 3);
        r.mesh.scale.set(s, 1, s);
        r.mat.uniforms.t!.value = r.t;
      }
      for (const f of flashLights) {
        f.t += dt;
        f.l.intensity = f.t >= f.max ? 0 : f.peak * (1 - f.t / f.max) ** 2;
      }
    },
    muzzle(x, y, z, big, own = false) {
      if (!own) flashes.spawn({ x, y, z, max: 0.06, size: big ? 0.9 : 0.6, r: 3.4, g: 2.5, b: 1.6, a: 1 });
      lightFlash(x, y, z, 0xffb060, big ? 30 : 18, 0.06, 9);
      if (k > 0.3) smoke.spawn({ x, y, z, vy: 0.3, max: 0.7, size: 0.25, grow: 0.8, r: 0.26, g: 0.27, b: 0.3, a: 0.3, drag: 1 });
    },
    tracer(ax, ay, az, bx, by, bz) {
      const i = trNext++ % TRACERS;
      for (let v = 0; v < 4; v++) {
        const o = (i * 4 + v) * 3;
        trA[o] = ax;
        trA[o + 1] = ay;
        trA[o + 2] = az;
        trB[o] = bx;
        trB[o + 1] = by;
        trB[o + 2] = bz;
        trT[i * 4 + v] = 0;
      }
      trGeo.attributes.position!.needsUpdate = true;
      trGeo.attributes.to!.needsUpdate = true;
      trLive = 0.12;
    },
    impact(x, y, z, kind, nx, ny, nz) {
      const spread = (n: number, v: number, w: number) => n * v * (0.5 + Math.random()) + (Math.random() - 0.5) * w;
      if (kind === 'flesh') {
        // A dark mist with a few drops; brief and not gory.
        for (let i = 0; i < 7 * k + 3; i++)
          dirt.spawn({ x, y, z, vx: spread(nx, 1.6, 2.2), vy: 0.4 + Math.random() * 1.6, vz: spread(nz, 1.6, 2.2), max: 0.5, size: 0.05 + Math.random() * 0.05, r: 0.16, g: 0.006, b: 0.008, a: 1, gravity: 7 });
        for (let i = 0; i < 2; i++) smoke.spawn({ x, y, z, vx: spread(nx, 0.5, 0.5), vy: 0.2, vz: spread(nz, 0.5, 0.5), max: 0.45, size: 0.22, grow: 0.9, r: 0.17, g: 0.012, b: 0.012, a: 0.7, drag: 2 });
        return;
      }
      if (kind === 'world' && (nx || ny || nz)) addMark(holes, x, y, z, nx, ny, nz, 0.085 + Math.random() * 0.05);
      flashes.spawn({ x: x + nx * 0.03, y: y + ny * 0.03, z: z + nz * 0.03, max: 0.05, size: 0.16, r: 2.4, g: 1.6, b: 0.8, a: 1 });
      for (let i = 0; i < 7 * k + 2; i++)
        sparks.spawn({ x, y, z, vx: spread(nx, 3.4, 4), vy: spread(ny, 3, 3) + 1.4, vz: spread(nz, 3.4, 4), max: 0.22 + Math.random() * 0.3, size: 0.035, r: 9, g: 5.4, b: 2.2, a: 1, gravity: 11, drag: 1, cool: 1.2 });
      for (let i = 0; i < 6 * k + 1; i++)
        dirt.spawn({ x, y, z, vx: spread(nx, 1.6, 1.6), vy: spread(ny, 1.8, 1) + 1, vz: spread(nz, 1.6, 1.6), max: 0.7, size: 0.03 + Math.random() * 0.03, r: 0.1, g: 0.1, b: 0.11, a: 1, gravity: 9 });
      // Dust jumps off the wall, then hangs.
      for (let i = 0; i < 1 + k * 2; i++)
        smoke.spawn({ x: x + nx * 0.05, y: y + ny * 0.05, z: z + nz * 0.05, vx: spread(nx, 1.5, 0.5), vy: spread(ny, 1.5, 0.3) + 0.15, vz: spread(nz, 1.5, 0.5), max: 0.7 + Math.random() * 0.7, size: 0.1, grow: 0.9, r: 0.15, g: 0.155, b: 0.17, a: 0.4, drag: 4 });
    },
    splash(x, y, z) {
      for (let i = 0; i < 8 * k + 2; i++)
        splash.spawn({ x: x + (Math.random() - 0.5) * 0.2, y: y + 0.03, z: z + (Math.random() - 0.5) * 0.2, vx: (Math.random() - 0.5) * 1.8, vy: 0.8 + Math.random() * 1.2, vz: (Math.random() - 0.5) * 1.8, max: 0.35, size: 0.035, r: 0.55, g: 0.7, b: 1, a: 0.6, gravity: 8 });
    },
    shards(x, y, z) {
      for (let i = 0; i < 26 * k + 6; i++)
        sparks.spawn({ x: x + (Math.random() - 0.5), y: y + (Math.random() - 0.5), z: z + (Math.random() - 0.5), vx: (Math.random() - 0.5) * 4, vy: Math.random() * 2, vz: (Math.random() - 0.5) * 4, max: 0.9, size: 0.08, r: 0.7, g: 0.85, b: 0.95, a: 0.8, gravity: 9.8 });
    },
    explosion(x, y, z, big) {
      const s = big ? 2.4 : 1;
      const q = 0.45 + 0.55 * k;
      const ground = y < 0.6 ? 0.02 : y;
      lightFlash(x, y + 1.2, z, 0xffd9a0, big ? 1400 : 420, 0.13, big ? 60 : 26);
      lightFlash(x, y + 1.6, z, 0xff7a2a, big ? 520 : 150, big ? 1.5 : 0.8, big ? 45 : 20);
      flashes.spawn({ x, y: y + 0.7, z, max: 0.1, size: 6 * s, r: 7, g: 5.2, b: 3.4, a: 1 });
      const r = rings[ringNext++ % rings.length] as (typeof rings)[number];
      r.t = 0;
      r.dur = big ? 0.75 : 0.42;
      r.reach = big ? 17 : 6.5;
      r.mesh.position.set(x, ground + 0.05, z);
      r.mesh.scale.set(0.01, 1, 0.01);
      r.mesh.visible = true;
      if (y < 1) addMark(soots, x, ground, z, 0, 1, 0, big ? 8 : 3.4);
      // Rolling fire: bursts outward, stops in the air, cools from white to red.
      for (let i = 0; i < 22 * q * (big ? 1.6 : 1); i++) {
        const a = Math.random() * Math.PI * 2;
        const v = (2.5 + Math.random() * 6) * s;
        const up = Math.random();
        fire.spawn({ x, y: y + 0.4, z, vx: Math.cos(a) * v * (1 - up * 0.6), vy: (1.2 + up * 6.5) * s, vz: Math.sin(a) * v * (1 - up * 0.6), max: (0.4 + Math.random() * 0.55) * (big ? 1.7 : 1), size: (0.8 + Math.random() * 0.9) * s, grow: 1.6 * s, r: big ? 1.7 : 2.4, g: big ? 0.8 : 1.15, b: big ? 0.27 : 0.38, a: 0.8, drag: 5, cool: 1.5 });
      }
      for (let i = 0; i < 38 * q * (big ? 1.7 : 1); i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 3 + Math.random() * 11 * (big ? 1.5 : 1);
        sparks.spawn({ x, y: y + 0.4, z, vx: Math.cos(a) * v, vy: 2 + Math.random() * 9 * (big ? 1.3 : 1), vz: Math.sin(a) * v, max: 0.5 + Math.random() * 1.1, size: 0.07 + Math.random() * 0.08, r: 14, g: 7, b: 2.4, a: 1, gravity: 10, drag: 0.8, cool: 1 });
      }
      // Dirt and stones thrown up, dust running along the ground, a dark column that hangs over the place.
      for (let i = 0; i < 46 * q; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 1.5 + Math.random() * 6 * s;
        dirt.spawn({ x, y: ground + 0.15, z, vx: Math.cos(a) * v, vy: 3 + Math.random() * 8 * (big ? 1.4 : 1), vz: Math.sin(a) * v, max: 1.1 + Math.random() * 0.8, size: 0.05 + Math.random() * 0.12, r: 0.03, g: 0.028, b: 0.028, a: 1, gravity: 12 });
      }
      for (let i = 0; i < 16 * q; i++) {
        const a = (i / (16 * q)) * Math.PI * 2 + Math.random() * 0.3;
        const v = (6 + Math.random() * 3) * s;
        smoke.spawn({ x, y: ground + 0.35, z, vx: Math.cos(a) * v, vy: 0.35, vz: Math.sin(a) * v, max: 1.6 + Math.random(), size: 0.9 * s, grow: 1.5, r: 0.13, g: 0.13, b: 0.15, a: 0.5, drag: 3 });
      }
      for (let i = 0; i < 18 * q * (big ? 1.5 : 1); i++) {
        const h = Math.random();
        smoke.spawn({ x: x + (Math.random() - 0.5) * 1.6 * s, y: y + 0.6 + h * 2.4 * s, z: z + (Math.random() - 0.5) * 1.6 * s, vx: (Math.random() - 0.5) * 1.5, vy: 1.2 + h * 2.2, vz: (Math.random() - 0.5) * 1.5, max: 2.6 + Math.random() * 2.8, size: 1.5 * s, grow: 0.95 * s, r: 0.045, g: 0.043, b: 0.05, a: 0.75, drag: 1 });
      }
    },
    smokeCloud(x, y, z, seconds) {
      clouds.push({ x, y, z, until: now + seconds, nextPuff: now });
      // Fill it at once.
      for (let i = 0; i < 18 * Math.max(0.4, k); i++) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * 3;
        smoke.spawn({ x: x + Math.cos(a) * r, y: y + 0.4 + Math.random() * 2.2, z: z + Math.sin(a) * r, vx: Math.cos(a) * 0.8, vy: 0.1, vz: Math.sin(a) * 0.8, max: 5, size: 3.4, grow: 0.25, r: 0.3, g: 0.34, b: 0.42, a: 0.8, drag: 0.6 });
      }
    },
    setSparing(on) {
      sparing = on;
    },
    clearSmokes() {
      clouds.length = 0;
      smoke.clear();
      for (const m of [holes, soots]) {
        m.next = 0;
        m.m.count = 0;
      }
    },
    dispose() {
      rainGeo.dispose();
      flakeGeo.dispose();
      flakeMat.dispose();
      rainMat.dispose();
      roofTex.dispose();
      sparks.dispose();
      smoke.dispose();
      splash.dispose();
      flashes.dispose();
      fire.dispose();
      dirt.dispose();
      flat.dispose();
      holeMat.dispose();
      sootMat.dispose();
      holes.m.dispose();
      soots.m.dispose();
      ringGeo.dispose();
      for (const r of rings) r.mat.dispose();
      trGeo.dispose();
      trMat.dispose();
      group.clear();
    },
  };
}
