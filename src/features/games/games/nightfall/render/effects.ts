import * as THREE from 'three';

import { proceduralTextures } from './textures.ts';

/**
 * Visual effects: rain (GPU, stays out of roofed areas), splashes, muzzle flashes, tracers, bullet impacts with sparks and dust,
 * blood, glass shards, HE explosions with a flash and debris, smoke grenade clouds and ambient smoke. Everything is pooled: nothing is
 * allocated while playing. `particles` (0..1) scales the counts.
 */
export interface Effects {
  group: THREE.Group;
  update(dt: number, time: number, cam: THREE.Camera): void;
  muzzle(x: number, y: number, z: number, big: boolean): void;
  tracer(ax: number, ay: number, az: number, bx: number, by: number, bz: number): void;
  impact(x: number, y: number, z: number, kind: 'world' | 'flesh' | 'glass'): void;
  shards(x: number, y: number, z: number): void;
  explosion(x: number, y: number, z: number, big: boolean): void;
  smokeCloud(x: number, y: number, z: number, seconds: number): void;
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
}

/** A pool of camera-facing particles drawn as one Points object (size attenuated by distance). */
function particlePool(n: number, map: THREE.Texture, additive: boolean) {
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 4);
  const size = new Float32Array(n);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, scale: { value: 600 }, fogColor: { value: new THREE.Color(0x0b0f16) }, fogDensity: { value: 0.012 } },
    vertexShader: `attribute float size; attribute vec4 color; varying vec4 vC; varying float vFog; uniform float scale;
      void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; vFog = -mv.z; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 fogColor; uniform float fogDensity; varying vec4 vC; varying float vFog;
      void main(){ vec4 t = texture2D(map, gl_PointCoord); float f = 1.0 - exp(-fogDensity*fogDensity*vFog*vFog); vec4 c = vC * t; c.rgb = mix(c.rgb, fogColor, ${additive ? '0.0' : 'f'}); c.a *= ${additive ? '1.0 - f' : '1.0'}; if (c.a < 0.01) discard; gl_FragColor = c; }`,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  const ps: Particle[] = Array.from({ length: n }, () => ({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 1, grow: 0, r: 1, g: 1, b: 1, a: 1, gravity: 0, drag: 0 }));
  let next = 0;
  return {
    points,
    mat,
    spawn(p: Partial<Particle> & { x: number; y: number; z: number; max: number }) {
      const q = ps[next] as Particle;
      next = (next + 1) % n;
      Object.assign(q, { alive: true, vx: 0, vy: 0, vz: 0, life: 0, size: 1, grow: 0, r: 1, g: 1, b: 1, a: 1, gravity: 0, drag: 0 }, p);
    },
    update(dt: number) {
      for (let i = 0; i < n; i++) {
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
        const k = Math.exp(-q.drag * dt);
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
        col[i * 4] = q.r;
        col[i * 4 + 1] = q.g;
        col[i * 4 + 2] = q.b;
        col[i * 4 + 3] = q.a * (1 - t) * Math.min(1, q.life * 30);
        size[i] = q.size + q.grow * q.life;
      }
      geo.attributes.position!.needsUpdate = true;
      geo.attributes.color!.needsUpdate = true;
      geo.attributes.size!.needsUpdate = true;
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

export function createEffects(particles: number, roof: RoofMap): Effects {
  const group = new THREE.Group();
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
    fragmentShader: 'varying float vA; void main(){ if (vA < 0.5) discard; gl_FragColor = vec4(0.62,0.68,0.78,0.32); }',
    transparent: true,
    depthWrite: false,
  });
  const rain = new THREE.LineSegments(rainGeo, rainMat);
  rain.frustumCulled = false;
  if (dropCount > 0) group.add(rain);

  const sparks = particlePool(Math.round(240 * k) + 40, tex.glow, true);
  const smoke = particlePool(Math.round(260 * k) + 40, tex.smoke, false);
  const splash = particlePool(Math.round(160 * k) + 10, tex.glow, true);
  const flashes = particlePool(16, tex.flash, true);
  group.add(splash.points, smoke.points, sparks.points, flashes.points);

  // ------------------------------------------------------------ tracers
  const TRACERS = 48;
  const trPos = new Float32Array(TRACERS * 6);
  const trCol = new Float32Array(TRACERS * 8);
  const trLife = new Float32Array(TRACERS);
  const trGeo = new THREE.BufferGeometry();
  trGeo.setAttribute('position', new THREE.BufferAttribute(trPos, 3));
  trGeo.setAttribute('color', new THREE.BufferAttribute(trCol, 4));
  const trMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const tracers = new THREE.LineSegments(trGeo, trMat);
  tracers.frustumCulled = false;
  group.add(tracers);
  let trNext = 0;
  const trData: { a: number[]; b: number[]; t: number }[] = Array.from({ length: TRACERS }, () => ({ a: [0, 0, 0], b: [0, 0, 0], t: 1 }));

  // ------------------------------------------------------------ dynamic flash lights (muzzle, explosions)
  const flashLights: { l: THREE.PointLight; t: number; max: number; peak: number }[] = [];
  for (let i = 0; i < 3; i++) {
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
  const camPos = new THREE.Vector3();

  return {
    group,
    update(dt, time, cam) {
      now = time;
      cam.getWorldPosition(camPos);
      rainMat.uniforms.time!.value = time;
      (rainMat.uniforms.center!.value as THREE.Vector3).copy(camPos);
      // Splashes on open ground around the player.
      const want = 40 * k * dt * 10;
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
          smoke.spawn({ x: c.x + Math.cos(a) * r, y: c.y + 0.4 + Math.random() * 2.4, z: c.z + Math.sin(a) * r, vx: Math.cos(a) * 0.15, vy: 0.08, vz: Math.sin(a) * 0.15, max: 5, size: 3.4, grow: 0.25, r: 0.62, g: 0.64, b: 0.67, a: 0.75 * fade, drag: 0.5 });
        }
      }
      sparks.update(dt);
      smoke.update(dt);
      splash.update(dt);
      flashes.update(dt);
      // Tracers fade fast.
      for (let i = 0; i < TRACERS; i++) {
        const d = trData[i] as (typeof trData)[number];
        d.t += dt / 0.09;
        const t = Math.min(1, d.t);
        // The tracer is a short bright streak that travels from the muzzle to the hit point.
        const head = Math.min(1, t * 1.6);
        const tail = Math.max(0, head - 0.35);
        for (let j = 0; j < 3; j++) {
          trPos[i * 6 + j] = (d.a[j] as number) + ((d.b[j] as number) - (d.a[j] as number)) * tail;
          trPos[i * 6 + 3 + j] = (d.a[j] as number) + ((d.b[j] as number) - (d.a[j] as number)) * head;
        }
        const alpha = t >= 1 ? 0 : 0.9 * (1 - t);
        trCol.set([1, 0.8, 0.5, alpha * 0.2, 1, 0.9, 0.7, alpha], i * 8);
        trLife[i] = t;
      }
      trGeo.attributes.position!.needsUpdate = true;
      trGeo.attributes.color!.needsUpdate = true;
      for (const f of flashLights) {
        f.t += dt;
        f.l.intensity = f.t >= f.max ? 0 : f.peak * (1 - f.t / f.max);
      }
    },
    muzzle(x, y, z, big) {
      flashes.spawn({ x, y, z, max: 0.06, size: big ? 0.7 : 0.45, r: 1, g: 0.85, b: 0.55, a: 1 });
      lightFlash(x, y, z, 0xffb060, big ? 30 : 18, 0.06, 9);
      if (k > 0.3) smoke.spawn({ x, y, z, vy: 0.3, max: 0.7, size: 0.25, grow: 0.8, r: 0.6, g: 0.6, b: 0.6, a: 0.25, drag: 1 });
    },
    tracer(ax, ay, az, bx, by, bz) {
      const d = trData[trNext % TRACERS] as (typeof trData)[number];
      trNext++;
      d.a = [ax, ay, az];
      d.b = [bx, by, bz];
      d.t = 0;
    },
    impact(x, y, z, kind) {
      if (kind === 'flesh') {
        for (let i = 0; i < 6 * k + 2; i++)
          sparks.spawn({ x, y, z, vx: (Math.random() - 0.5) * 2, vy: Math.random() * 1.5, vz: (Math.random() - 0.5) * 2, max: 0.35, size: 0.12, r: 0.45, g: 0.02, b: 0.02, a: 0.9, gravity: 6 });
        smoke.spawn({ x, y, z, max: 0.5, size: 0.35, grow: 0.6, r: 0.35, g: 0.02, b: 0.02, a: 0.6, drag: 2 });
        return;
      }
      for (let i = 0; i < 5 * k + 2; i++)
        sparks.spawn({ x, y, z, vx: (Math.random() - 0.5) * 5, vy: Math.random() * 3, vz: (Math.random() - 0.5) * 5, max: 0.25 + Math.random() * 0.2, size: 0.05, r: 1, g: 0.75, b: 0.4, a: 1, gravity: 9, drag: 1 });
      smoke.spawn({ x, y, z, vy: 0.4, max: 1.1, size: 0.3, grow: 1.1, r: 0.55, g: 0.53, b: 0.5, a: 0.5, drag: 1.5 });
    },
    shards(x, y, z) {
      for (let i = 0; i < 26 * k + 6; i++)
        sparks.spawn({ x: x + (Math.random() - 0.5), y: y + (Math.random() - 0.5), z: z + (Math.random() - 0.5), vx: (Math.random() - 0.5) * 4, vy: Math.random() * 2, vz: (Math.random() - 0.5) * 4, max: 0.9, size: 0.08, r: 0.7, g: 0.85, b: 0.95, a: 0.8, gravity: 9.8 });
    },
    explosion(x, y, z, big) {
      const s = big ? 2.5 : 1;
      lightFlash(x, y + 1, z, 0xff8a3a, big ? 400 : 120, big ? 0.8 : 0.35, big ? 40 : 18);
      flashes.spawn({ x, y: y + 0.6, z, max: 0.25, size: 6 * s, r: 1, g: 0.7, b: 0.35, a: 1 });
      for (let i = 0; i < 24 * s; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 2 + Math.random() * 7 * s;
        sparks.spawn({ x, y: y + 0.4, z, vx: Math.cos(a) * v, vy: 2 + Math.random() * 6 * s, vz: Math.sin(a) * v, max: 0.6 + Math.random() * 0.6, size: 0.12, r: 1, g: 0.6, b: 0.25, a: 1, gravity: 12 });
      }
      for (let i = 0; i < 12 * s; i++)
        smoke.spawn({ x: x + (Math.random() - 0.5) * 2 * s, y: y + 0.5 + Math.random() * 2 * s, z: z + (Math.random() - 0.5) * 2 * s, vy: 0.8, max: 3 + Math.random() * 2, size: 2 * s, grow: 0.8, r: 0.16, g: 0.15, b: 0.14, a: 0.8, drag: 0.6 });
    },
    smokeCloud(x, y, z, seconds) {
      clouds.push({ x, y, z, until: now + seconds, nextPuff: now });
      // Fill it at once.
      for (let i = 0; i < 18 * Math.max(0.4, k); i++) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * 3;
        smoke.spawn({ x: x + Math.cos(a) * r, y: y + 0.4 + Math.random() * 2.2, z: z + Math.sin(a) * r, vx: Math.cos(a) * 0.8, vy: 0.1, vz: Math.sin(a) * 0.8, max: 5, size: 3.4, grow: 0.25, r: 0.62, g: 0.64, b: 0.67, a: 0.8, drag: 0.6 });
      }
    },
    clearSmokes() {
      clouds.length = 0;
      smoke.clear();
    },
    dispose() {
      rainGeo.dispose();
      rainMat.dispose();
      roofTex.dispose();
      sparks.dispose();
      smoke.dispose();
      splash.dispose();
      flashes.dispose();
      trGeo.dispose();
      trMat.dispose();
      group.clear();
    },
  };
}
