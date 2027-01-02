import * as THREE from 'three';

import { JELLY_R, jellyAt, type Place } from '../engine/places';
import { HALF, type HockeyState } from '../engine/sim';

/** What a place puts on and over the table: scratches in the ice, the small planet, the two jellyfish with the fish under the glass. */
export interface Extras { group: THREE.Group; update(dt: number, s: HockeyState, flip: 1 | -1): void; /** A puck was thrown back by the jellyfish of this side of the screen. */ sting(x: number): void }

const NONE: Extras = { group: new THREE.Group(), update() { /* the arcade has nothing of its own */ }, sting() { /* nor this */ } };
const HASH = 'float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }';

export function createExtras(place: Place, y: number, detail: number, motion: boolean): Extras {
  if (place === 'lake') return scratches(y);
  if (place === 'orbit') return planet(y, detail, motion);
  if (place === 'deep') return jellies(y, detail, motion);
  return NONE;
}

/** Thin white lines from mark to mark, the newest the brightest. */
function scratches(y: number): Extras {
  const MOST = 44;
  const at = new Float32Array(MOST * 4 * 3);
  const shade = new Float32Array(MOST * 4 * 2);
  const index: number[] = [];
  for (let i = 0; i < MOST; i += 1) { const k = i * 4; index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); shade.set([0, 0, 0, 1, 0, 0, 0, 1], i * 8); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3).setUsage(THREE.DynamicDrawUsage));
  const tone = new THREE.BufferAttribute(shade, 2).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('shade', tone);
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute vec2 shade; varying vec2 v; varying vec2 at; void main() { v = shade; at = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* i18n-ignore: shader code */ `varying vec2 v; varying vec2 at; ${HASH}
      void main() { float e = 1.0 - abs(v.y * 2.0 - 1.0); float k = (smoothstep(0.0, 0.35, e) * 0.35 + smoothstep(0.62, 1.0, e) * 0.75) * (0.55 + 0.6 * noise(at * 160.0)) * v.x; gl_FragColor = vec4(0.96, 0.99, 1.0, k); }`,
  }));
  mesh.frustumCulled = false;
  mesh.position.y = y + 0.0012;
  const group = new THREE.Group();
  group.add(mesh);
  let last = -1;
  return {
    group, sting() { /* no jellyfish here */ },
    update(_, s, flip) {
      const top = s.marks.length > 0 ? s.marks[s.marks.length - 1]![2] : 0;
      if (top === last) return;
      last = top;
      let n = 0;
      for (let i = 1; i < s.marks.length && n < MOST; i += 1) {
        const [a, b] = [s.marks[i - 1]!, s.marks[i]!];
        const [ax, az, bx, bz] = [(a[0] * flip) / 1000, (a[1] * flip) / 1000, (b[0] * flip) / 1000, (b[1] * flip) / 1000];
        const l = Math.hypot(bx - ax, bz - az);
        // from goal to middle, or another puck: no line between
        if (b[2] - a[2] > 12 || l > 0.34 || l < 1e-4) continue;
        const [px, pz] = [(-(bz - az) / l) * 0.02, ((bx - ax) / l) * 0.02];
        const k = n * 12;
        at.set([ax - px, 0, az - pz, ax + px, 0, az + pz, bx - px, 0, bz - pz, bx + px, 0, bz + pz], k);
        const [f0, f1] = [(i - 1) / s.marks.length, i / s.marks.length].map((f) => 0.25 + 0.75 * f) as [number, number];
        shade[n * 8] = shade[n * 8 + 2] = f0; shade[n * 8 + 4] = shade[n * 8 + 6] = f1;
        n += 1;
      }
      g.setDrawRange(0, n * 6);
      g.attributes.position!.needsUpdate = true;
      tone.needsUpdate = true;
    },
  };
}

/** A small planet floats over the middle; rings on the table run into it, so one sees what pulls. */
function planet(y: number, detail: number, motion: boolean): Extras {
  const group = new THREE.Group();
  const time = { value: 0 };
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.062, detail < 1 ? 24 : 40, detail < 1 ? 16 : 28), new THREE.ShaderMaterial({
    uniforms: { time },
    vertexShader: 'varying vec3 p; varying vec3 n; varying vec3 w; void main() { p = normalize(position); vec4 q = modelMatrix * vec4(position, 1.0); w = q.xyz; n = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * q; }',
    fragmentShader: /* i18n-ignore: shader code */ `uniform float time; varying vec3 p; varying vec3 n; varying vec3 w; ${HASH}
      void main() {
        // bands of a gas planet, torn by noise, with one storm
        float lon = atan(p.z, p.x) + time * 0.5; float w1 = noise(vec2(lon * 2.0, p.y * 9.0)) - 0.5; float band = sin(p.y * 17.0 + w1 * 2.6);
        vec3 c = mix(vec3(0.72, 0.30, 0.14), vec3(1.0, 0.78, 0.48), smoothstep(-0.7, 0.8, band)); c = mix(c, vec3(1.0, 0.93, 0.80), smoothstep(0.55, 1.0, band) * 0.7);
        vec2 s = vec2(sin(lon * 0.5 - 0.6) * 2.0, (p.y + 0.28) * 3.4); c = mix(c, vec3(0.86, 0.20, 0.12), smoothstep(0.42, 0.25, length(s)));
        vec3 m = normalize(n); vec3 eye = normalize(cameraPosition - w); float lit = 0.20 + 0.95 * max(dot(m, normalize(vec3(-0.55, 0.65, 0.4))), 0.0); float rim = pow(1.0 - max(dot(m, eye), 0.0), 2.4);
        gl_FragColor = vec4(c * lit + vec3(1.0, 0.62, 0.30) * rim * 0.9, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  ball.position.y = y + 0.155;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.084, 0.135, detail < 1 ? 48 : 72), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 p; void main() { float r = length(p); float k = 0.45 + 0.4 * sin(r * 620.0) * sin(r * 233.0 + 1.0); k *= smoothstep(0.084, 0.088, r) * smoothstep(0.135, 0.128, r) * (1.0 - 0.9 * smoothstep(0.0012, 0.0, abs(r - 0.113))); gl_FragColor = vec4(1.0, 0.84, 0.62, k);\n#include <colorspace_fragment>\n}',
  }));
  ring.position.copy(ball.position);
  ring.rotation.set(-1.15, 0.28, 0);
  const pull = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.66).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time },
    vertexShader: 'varying vec2 p; void main() { p = position.xz / 0.33; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float time; varying vec2 p; void main() { float r = length(p); float a = atan(p.y, p.x); float wave = smoothstep(0.80, 1.0, sin(r * 20.0 + time * 4.0)); float arm = 0.55 + 0.45 * sin(a * 3.0 + r * 9.0 + time * 1.2); float k = (wave * 0.55 * arm + 0.35 * smoothstep(0.5, 0.0, r)) * smoothstep(1.0, 0.55, r); gl_FragColor = vec4(vec3(1.0, 0.60, 0.26) * k, 1.0);\n#include <colorspace_fragment>\n}',
  }));
  pull.position.y = y + 0.0014;
  const shade = new THREE.Mesh(new THREE.CircleGeometry(0.075, 28).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 p; void main() { p = position.xz / 0.075; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 p; void main() { gl_FragColor = vec4(0.0, 0.0, 0.02, 0.6 * smoothstep(1.0, 0.2, length(p))); }',
  }));
  shade.position.set(0.02, y + 0.0011, 0.015);
  group.add(shade, pull, ring, ball);
  let now = 0;
  return { group, sting() { /* no jellyfish here */ }, update(dt) { now += dt; if (!motion) return; time.value = now % 3600; ball.position.y = y + 0.155 + Math.sin(now * 1.1) * 0.006; ring.position.y = ball.position.y; } };
}

/** Two jellyfish swim along the boards, fish pass under the glass. */
function jellies(y: number, detail: number, motion: boolean): Extras {
  const group = new THREE.Group();
  const time = { value: 0 };
  const sides = detail < 1 ? 20 : 30;
  // one geometry: the bell with its frilled edge, and eight arms; `part` 0 bell, 1 arm
  const pos: number[] = []; const part: number[] = []; const idx: number[] = [];
  const rows = 9;
  for (let j = 0; j <= rows; j += 1) for (let i = 0; i <= sides; i += 1) { const t = j / rows; const a = (i / sides) * Math.PI * 2; const r = Math.sin(Math.min(1, t * 1.08) * Math.PI * 0.56) * 0.062 * (1 + (j === rows ? 0.07 * Math.sin(a * 8) : 0)); pos.push(Math.cos(a) * r, Math.cos(t * Math.PI * 0.56) * 0.058, Math.sin(a) * r); part.push(0, t); }
  for (let j = 0; j < rows; j += 1) for (let i = 0; i < sides; i += 1) { const k = j * (sides + 1) + i; idx.push(k, k + 1, k + sides + 1, k + 1, k + sides + 2, k + sides + 1); }
  for (let n = 0; n < 8; n += 1) {
    const a = (n / 8) * Math.PI * 2 + 0.2; const r = n % 2 ? 0.045 : 0.022; const base = pos.length / 3; const L = 7;
    for (let j = 0; j <= L; j += 1) { const t = j / L; const w = (n % 2 ? 0.0035 : 0.008) * (1 - t * 0.7); const [cx, cz] = [Math.cos(a) * r, Math.sin(a) * r]; pos.push(cx - Math.sin(a) * w, -t * 0.075 - 0.002, cz + Math.cos(a) * w, cx + Math.sin(a) * w, -t * 0.075 - 0.002, cz - Math.cos(a) * w); part.push(1, t, 1, t); }
    for (let j = 0; j < L; j += 1) { const k = base + j * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(part, 2)); g.setIndex(idx); g.computeVertexNormals();
  const one = (tone: string, phase: number) => {
    const u = { time, tone: { value: new THREE.Color(tone) }, phase: { value: phase }, sting: { value: 0 } };
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'attribute vec2 part; uniform float time; uniform float phase; uniform float sting; varying vec2 v; varying vec3 n; varying vec3 w; varying float a; void main() { v = part; a = atan(position.z, position.x); float beat = sin(time * 3.2 + phase); vec3 q = position; if (part.x < 0.5) { float k = 1.0 + beat * 0.10 * part.y + sting * 0.35 * part.y; q.xz *= k; q.y *= 1.0 - beat * 0.10 - sting * 0.2; } else { q.x += sin(time * 2.6 + part.y * 4.0 + a * 2.0 + phase) * 0.014 * part.y; q.z += cos(time * 2.2 + part.y * 3.4 + a * 3.0 + phase) * 0.014 * part.y; } vec4 p = modelMatrix * vec4(q, 1.0); w = p.xyz; n = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: /* i18n-ignore: shader code */ `uniform vec3 tone; uniform float time; uniform float phase; uniform float sting; varying vec2 v; varying vec3 n; varying vec3 w; varying float a;
        void main() {
          float face = abs(dot(normalize(n), normalize(cameraPosition - w))); float rim = pow(1.0 - face, 1.6); float k;
          if (v.x < 0.5) { float rib = smoothstep(0.90, 1.0, abs(cos(a * 4.0))) * smoothstep(0.1, 0.5, v.y); k = 0.28 + rim * 0.9 + rib * 0.35 + smoothstep(0.90, 1.0, v.y) * 0.8 + 0.25 * smoothstep(0.35, 0.0, v.y); }
          else k = 0.55 * (1.0 - v.y * 0.8);
          float beat = 0.9 + 0.1 * sin(time * 3.2 + phase); vec3 c = mix(tone * 0.55, mix(tone, vec3(1.0), 0.55), clamp(k - 0.25, 0.0, 1.0)); gl_FragColor = vec4(mix(c, vec3(1.0), sting * 0.6) * beat, clamp(0.34 + k * 0.5 + sting * 0.4, 0.0, 0.96) * (v.x < 0.5 ? 1.0 : 1.0 - v.y * 0.6));
          #include <colorspace_fragment>
        }`,
    }));
    mesh.frustumCulled = false;
    return { mesh, u };
  };
  const pair = [one('#FF6EB6', 0), one('#4FE8FF', 2.4)];
  // where a jellyfish is, its light lies on the board and on the glass
  const glow = pair.map(({ u }) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.3, JELLY_R * 2.6).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { tone: u.tone, sting: u.sting }, vertexShader: /* i18n-ignore: shader code */ `varying vec2 p; void main() { p = vec2(position.x / 0.15, position.z / ${(JELLY_R * 1.3).toFixed(4)}); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, fragmentShader: 'uniform vec3 tone; uniform float sting; varying vec2 p; void main() { gl_FragColor = vec4(tone * smoothstep(1.0, 0.0, length(p)) * (0.32 + sting), 1.0);\n#include <colorspace_fragment>\n}' })); m.position.y = y + 0.0016; return m; });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(HALF.x * 2, HALF.z * 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { time }, defines: { FISH: detail < 1 ? 5 : 9 },
    vertexShader: 'varying vec2 p; void main() { p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* i18n-ignore: shader code */ `uniform float time; varying vec2 p; ${HASH}
      // a fish seen from above: body, tail that beats; returns its cover
      float fish(vec2 q, float s, float beat) { q /= s; q.y += sin(q.x * 3.0 - beat) * 0.10 * smoothstep(0.4, -1.2, q.x); float body = 1.0 - length(vec2(q.x * 0.95, q.y * (1.9 + q.x * 0.35))); float tail = min(-q.x - 0.75, min(0.42 - abs(q.y) + (q.x + 1.1) * -0.5, q.x + 1.38)); return max(smoothstep(0.0, 0.10, body), smoothstep(0.0, 0.05, tail)); }
      void main() {
        vec4 c = vec4(0.0);
        for (int i = 0; i < FISH; i++) {
          float f = float(i); float dir = mod(f, 2.0) < 0.5 ? 1.0 : -1.0; float speed = 0.05 + 0.05 * h(vec2(f, 1.0)); float s = 0.045 + 0.035 * h(vec2(f, 2.0));
          float x = mod(time * speed + h(vec2(f, 3.0)) * 1.6, 1.6) - 0.8; vec2 at = vec2(x * dir, (h(vec2(f, 4.0)) - 0.5) * 1.5 + sin(time * 0.3 + f) * 0.06); vec2 q = (p - at) * vec2(dir, 1.0);
          float k = fish(q, s, time * 7.0 + f); vec3 t = mod(f, 3.0) < 0.5 ? vec3(1.0, 0.55, 0.20) : mod(f, 3.0) < 1.5 ? vec3(1.0, 0.85, 0.35) : vec3(0.45, 0.85, 1.0); t *= 0.75 + 0.5 * smoothstep(0.02, 0.0, abs(abs(q.y) - s * 0.10)) * step(-s, q.x);
          c = mix(c, vec4(t, 0.62), k * step(c.a, 0.1)); c = mix(c, vec4(0.0, 0.05, 0.10, 0.30), fish(q - vec2(0.02, 0.05), s, time * 7.0 + f) * step(c.a, 0.05));
        }
        // the net of light that waves throw
        vec2 w = p * 7.0; w += vec2(noise(w * 0.9 + time * 0.35), noise(w * 0.9 - time * 0.30 + 5.0)) * 1.6; float net = smoothstep(0.16, 0.0, abs(noise(w) - 0.5)); c.rgb = mix(c.rgb, vec3(0.65, 1.0, 0.95), net * 0.35 * (1.0 - c.a)); c.a = max(c.a, net * 0.20);
        gl_FragColor = c;
        #include <colorspace_fragment>
      }`,
  }));
  glass.position.y = y + 0.0009;
  group.add(glass, ...glow, ...pair.map((p) => p.mesh));
  let now = 0;
  return {
    group,
    sting(x) { for (const { mesh, u } of pair) if (mesh.position.x * x > 0) u.sting.value = 1; },
    update(dt, s, flip) {
      now += dt;
      if (motion) time.value = now % 3600;
      pair.forEach(({ mesh, u }, n) => {
        const side = n === 0 ? 1 : -1;
        mesh.position.set(side * (HALF.x + 0.045) * flip, y + 0.15 + (motion ? Math.sin(now * 1.6 + n * 2) * 0.012 : 0), jellyAt(n as 0 | 1, s.k) * flip);
        u.sting.value *= Math.exp(-dt * 4);
        glow[n]!.position.x = side * (HALF.x - 0.02) * flip; glow[n]!.position.z = mesh.position.z;
      });
    },
  };
}
