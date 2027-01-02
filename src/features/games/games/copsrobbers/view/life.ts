import * as THREE from 'three';

import { putColor, putMatrix } from '../../../kit/stage/instances';
import { spotTexture } from '../../../kit/stage/studio';
import { ROOF } from '../engine/town';

import { HALOS } from './light';

/** What lives in the neighbourhood: pigeons that fly up when somebody runs through them, a kite, a cat on the wall, smoke from the chimneys, lamps that glow. All of it decoration: it changes nothing in the game. */
type P3 = readonly [number, number, number];
const FLOCK: readonly P3[] = [[2.6, 0, 1.2], [3.3, 0, 0.7], [2.9, 0, 2.0], [3.9, 0, 1.5], [2.2, 0, 1.9], [3.6, 0, 2.4], [-2.9, 0, 0.3], [-3.5, 0, 0.9], [-2.5, 0, 1.1], [-16.6, ROOF, 8.4], [-16.1, ROOF, 9.0], [8.0, ROOF, -9.2], [8.5, ROOF, -8.7], [-3.1, 0, 1.7]];
const CHIMNEYS: readonly P3[] = [[-18.96, 9.4, -9.3], [16.84, 9.4, -9.3], [16.7, 9.4, 9.3]];

/** One pigeon of a few faces; the wings know that they are wings (`flap` = how far from the shoulder). */
function pigeon(): THREE.BufferGeometry {
  const at: number[] = []; const tone: number[] = []; const flap: number[] = []; const face: number[] = [];
  const add = (v: readonly P3[], f: readonly number[], c: string, w: readonly number[] = []) => { const from = at.length / 3; const q = new THREE.Color(c); v.forEach((p, i) => { at.push(...p); tone.push(q.r, q.g, q.b); flap.push(w[i] ?? 0); }); face.push(...f.map((i) => i + from)); };
  const ring = (x: number, y: number, r: number, h: number): P3[] => [[0, y + h, x], [r, y, x], [0, y - h, x], [-r, y, x]];
  const body = [...ring(-0.13, 0.15, 0.02, 0.02), ...ring(-0.03, 0.14, 0.058, 0.055), ...ring(0.07, 0.17, 0.05, 0.055), ...ring(0.115, 0.235, 0.03, 0.035)];
  const sides: number[] = [];
  for (let j = 0; j < 3; j += 1) for (let i = 0; i < 4; i += 1) { const a = j * 4 + i; const b = j * 4 + ((i + 1) % 4); sides.push(a, a + 4, b, b, a + 4, b + 4); }
  add(body, sides, '#7E8798');
  add([...ring(0.10, 0.25, 0.028, 0.03), [0, 0.262, 0.165]], [0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4], '#3E6B62');
  add([[-0.03, 0.15, -0.12], [0.03, 0.15, -0.12], [0.045, 0.145, -0.24], [-0.045, 0.145, -0.24]], [0, 1, 2, 0, 2, 3, 2, 1, 0, 3, 2, 0], '#4A5162');
  for (const s of [-1, 1]) add([[0.045 * s, 0.185, 0.06], [0.045 * s, 0.18, -0.08], [0.19 * s, 0.185, 0.045], [0.19 * s, 0.18, -0.09], [0.33 * s, 0.18, -0.05]], [0, 1, 2, 2, 1, 3, 2, 3, 4, 2, 1, 0, 3, 1, 2, 4, 3, 2], '#A9B1C0', [0, 0, 0.5, 0.5, 1]);
  add([[0.02, 0.1, 0.0], [0.03, 0, 0.02], [0.012, 0, 0.03], [-0.02, 0.1, 0.0], [-0.03, 0, 0.02], [-0.012, 0, 0.03]], [0, 1, 2, 2, 1, 0, 3, 4, 5, 5, 4, 3], '#C96A5A');
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3)); g.setAttribute('flap', new THREE.Float32BufferAttribute(flap, 1)); g.setIndex(face); g.computeVertexNormals();
  return g;
}

/** A sitting cat: rounds of points over each other, ears, a tail that moves. */
function cat(): THREE.BufferGeometry {
  const at: number[] = []; const tone: number[] = []; const flap: number[] = []; const face: number[] = [];
  const egg = (x: number, y: number, z: number, a: number, b: number, c: number, color: string, tail = 0) => {
    const from = at.length / 3; const q = new THREE.Color(color); const [n, m] = [10, 7];
    for (let j = 0; j <= m; j += 1) for (let i = 0; i <= n; i += 1) { const p = (j / m) * Math.PI; const t = (i / n) * Math.PI * 2; at.push(x + Math.sin(p) * Math.sin(t) * a, y + Math.cos(p) * b, z + Math.sin(p) * Math.cos(t) * c); tone.push(q.r, q.g, q.b); flap.push(tail); }
    for (let j = 0; j < m; j += 1) for (let i = 0; i < n; i += 1) { const k = from + j * (n + 1) + i; face.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2); }
  };
  const [fur, pale] = ['#D9853B', '#F7E6CF'];
  egg(0, 0.13, -0.05, 0.10, 0.13, 0.13, fur); egg(0, 0.21, 0.03, 0.075, 0.14, 0.075, fur); egg(0, 0.19, 0.07, 0.05, 0.11, 0.045, pale); egg(0, 0.375, 0.06, 0.075, 0.066, 0.068, fur); egg(0, 0.352, 0.115, 0.036, 0.027, 0.03, pale);
  for (const s of [-1, 1]) {
    egg(s * 0.035, 0.09, 0.09, 0.024, 0.095, 0.028, pale); egg(s * 0.085, 0.07, -0.02, 0.045, 0.07, 0.085, fur); egg(s * 0.029, 0.386, 0.122, 0.011, 0.013, 0.007, '#151515');
    const from = at.length / 3; const q = new THREE.Color(fur); for (const p of [[s * 0.07, 0.40, 0.055], [s * 0.022, 0.43, 0.06], [s * 0.062, 0.485, 0.05], [s * 0.05, 0.42, 0.03]] as const) { at.push(...p); tone.push(q.r, q.g, q.b); flap.push(0); } face.push(...[0, 1, 2, 1, 3, 2, 3, 0, 2, 2, 1, 0, 2, 3, 1, 2, 0, 3].map((i) => i + from));
  }
  for (let i = 0; i < 7; i += 1) egg(0.05 + i * 0.024, 0.035 - i * 0.034, -0.16 + i * 0.012, 0.026, 0.03, 0.026, i > 4 ? pale : fur, i / 7);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3)); g.setAttribute('flap', new THREE.Float32BufferAttribute(flap, 1)); g.setIndex(face); g.computeVertexNormals();
  return g;
}

export function createLife(look: { night: number; glow: number; sun: number; haze: readonly number[]; mid: readonly number[]; low: readonly number[] }, air: string, detail: number, light: (x: number, z: number, y: number, c: THREE.Color) => number, sun: readonly number[]) {
  const group = new THREE.Group();
  const time = { value: 0 };
  const extra: { dispose(): void }[] = [];
  const c = new THREE.Color();
  const lit = (x: number, z: number, y: number): THREE.Color => { const s = light(x, z, y, c); c.r += sun[0]! * s * 0.6; c.g += sun[1]! * s * 0.6; c.b += sun[2]! * s * 0.6; return c; };

  /* ------------------------------------------------ pigeons: only the numbers of flight are worked out here, wings beat on the graphics chip */
  const many = air === 'rain' ? 0 : FLOCK.length;
  const birds = FLOCK.map((home, i) => ({ home, x: home[0], y: home[1], z: home[2], a: i * 2.1, up: 0, away: 0, peck: i, t: 0 }));
  const flight = new THREE.InstancedBufferAttribute(new Float32Array(FLOCK.length), 1).setUsage(THREE.DynamicDrawUsage);
  const birdGeo = pigeon(); birdGeo.setAttribute('fly', flight);
  const feather = new THREE.MeshLambertMaterial({ vertexColors: true });
  feather.onBeforeCompile = (s) => {
    s.uniforms.time = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float flap; attribute float fly; uniform float time;') // i18n-ignore: shader code
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat beat = sin(time * 26.0 + fly * 40.0); float open = clamp(fly, 0.0, 1.0); transformed.y += flap * open * (0.05 + 0.24 * beat); transformed.x *= mix(mix(1.0, 0.42, step(0.01, flap)), 1.0, open); transformed.z -= flap * (1.0 - open) * 0.12; transformed.y -= flap * (1.0 - open) * 0.03;');
  };
  feather.customProgramCacheKey = () => 'copsrobbers-pigeon';
  const flock = new THREE.InstancedMesh(birdGeo, feather, FLOCK.length);
  flock.frustumCulled = false; flock.count = many;
  for (let i = 0; i < FLOCK.length; i += 1) putColor(flock, i, lit(FLOCK[i]![0], FLOCK[i]![2], FLOCK[i]![1]));
  group.add(flock);

  /* ------------------------------------------------ the cat on the wall of the roof, and its place in the light */
  const catGeo = cat();
  const furry = new THREE.MeshLambertMaterial({ vertexColors: true });
  furry.onBeforeCompile = (s) => { s.uniforms.time = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float flap; uniform float time;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x += flap * flap * (0.05 + 0.10 * sin(time * 1.7)); transformed.y += flap * 0.03 * sin(time * 1.7 + 1.0);'); }; // i18n-ignore: shader code
  furry.customProgramCacheKey = () => 'copsrobbers-cat';
  const puss = new THREE.Mesh(catGeo, furry);
  puss.position.set(6.1, 3.95, 9.9); puss.rotation.y = -Math.PI / 2; puss.scale.setScalar(1.15); furry.color.copy(lit(6, 9.9, 4));
  group.add(puss);

  /* ------------------------------------------------ the kite, high over the houses in the south */
  const kite = new THREE.Group();
  if (air !== 'rain' && !look.night) {
    const g = new THREE.BufferGeometry(); const tone: number[] = []; const at: number[] = [];
    const tri = (color: string, ...p: P3[]) => { const q = new THREE.Color(color); for (const v of p) { at.push(...v); tone.push(q.r, q.g, q.b); } };
    const [T, B, L, R, M]: P3[] = [[0, 0.9, 0], [0, -1.2, 0], [-0.75, 0.1, 0], [0.75, 0.1, 0], [0, 0.1, 0.12]];
    tri('#E8323C', T!, L!, M!); tri('#FFC533', T!, M!, R!); tri('#FFC533', L!, B!, M!); tri('#2F7BFF', M!, B!, R!);
    for (let i = 0; i < 7; i += 1) { const y = -1.35 - i * 0.36; const x = Math.sin(i * 1.1) * 0.16; tri(['#E8323C', '#FFC533', '#2F7BFF'][i % 3]!, [x - 0.13, y + 0.07, 0], [x + 0.13, y - 0.07, 0], [x - 0.13, y - 0.07, 0]); tri('#FFFFFF', [x + 0.13, y + 0.07, 0], [x + 0.13, y - 0.07, 0], [x - 0.13, y + 0.07, 0]); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3)); g.computeVertexNormals();
    const paper = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, color: new THREE.Color(look.sun ? 0.95 : 0.7, look.sun ? 0.9 : 0.72, look.sun ? 0.85 : 0.76) });
    kite.add(new THREE.Mesh(g, paper)); kite.scale.setScalar(1.5); group.add(kite);
  }

  /* ------------------------------------------------ soft pictures that always face the camera: halos of lamps and smoke of chimneys, one draw each */
  const spot = spotTexture(64, 1.9); extra.push(spot);
  const boards = (count: number, blending: THREE.Blending, move: string, face: string) => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4); const tone = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    g.setAttribute('at', at); g.setAttribute('tone', tone); g.instanceCount = count;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending, uniforms: { time, map: { value: spot } },
      vertexShader: `attribute vec4 at; attribute vec4 tone; uniform float time; varying vec2 u; varying vec4 c; void main() { u = position.xy + 0.5; c = tone; vec3 p = at.xyz; float s = at.w; ${move} vec4 v = viewMatrix * vec4(p, 1.0); v.xy += position.xy * s; ${blending === THREE.AdditiveBlending ? 'v.z += 0.35;' : ''} gl_Position = projectionMatrix * v; }`, // i18n-ignore: shader code
      fragmentShader: `uniform sampler2D map; varying vec2 u; varying vec4 c; void main() { float a = texture2D(map, u).a; ${face} #include <tonemapping_fragment>\n #include <colorspace_fragment>\n }`.replace('#include <tonemapping', '\n #include <tonemapping'), // i18n-ignore: shader code
    }));
    m.frustumCulled = false; m.renderOrder = 7; group.add(m);
    return { at, tone, m };
  };
  const power = look.night ? 0.8 : air !== 'clear' ? 0.42 : look.glow > 0.5 ? 0.3 : 0;
  if (power > 0) {
    const h = boards(HALOS.length, THREE.AdditiveBlending, '', 'gl_FragColor = vec4(c.rgb * a, 1.0);');
    const wide = air === 'fog' ? 1.7 : air === 'rain' ? 1.12 : 1;
    HALOS.forEach(([x, y, z, s, blue], i) => { h.at.setXYZW(i, x, y, z, s * wide); const k = power * (s > 2 ? 0.62 : 0.4); if (blue) h.tone.setXYZW(i, 0.25 * k, 0.5 * k, 1.6 * k, 1); else h.tone.setXYZW(i, 1.25 * k, 0.72 * k, 0.3 * k, 1); });
  }
  const each = detail < 0.7 ? 5 : 8;
  const smoke = boards(CHIMNEYS.length * each, THREE.NormalBlending, 'float k = fract(time * 0.11 + tone.a); p.y += k * 4.6; p.x += k * k * 2.6 + sin(k * 9.0 + tone.a * 20.0) * 0.22; s *= 0.35 + k * 1.9; c.a = 0.34 * smoothstep(0.0, 0.12, k) * (1.0 - k);', 'gl_FragColor = vec4(c.rgb, c.a * a);');
  CHIMNEYS.forEach(([x, y, z], n) => { for (let i = 0; i < each; i += 1) { const j = n * each + i; smoke.at.setXYZW(j, x, y, z, 1); const t = (k: number) => (look.low[k]! * 0.6 + look.mid[k]! * 0.4) * (look.night ? 1.5 : 0.9) + (look.night ? 0.02 : 0.08); smoke.tone.setXYZW(j, t(0), t(1), t(2), (i + n * 0.37) / each); } });

  const o = new THREE.Object3D();
  o.rotation.order = 'YXZ';
  let turn = 0;
  return {
    group,
    /** `feet` = where people are; returns the place of a flock that has just flown up. */
    update(dt: number, feet: readonly (readonly [number, number, number])[], motion: boolean): readonly [number, number] | null {
      time.value = (time.value + (motion ? dt : 0)) % 3000;
      const t = time.value;
      kite.position.set(-8 + Math.sin(t * 0.31) * 3.4, 25 + Math.sin(t * 0.53) * 1.5, 40 + Math.cos(t * 0.27) * 2); kite.rotation.set(-0.35, Math.PI + Math.sin(t * 0.4) * 0.3, Math.sin(t * 0.9) * 0.24);
      let flew: readonly [number, number] | null = null;
      turn = (turn + 1) % 3;
      for (let i = 0; i < many; i += 1) {
        const b = birds[i]!;
        b.t += dt;
        const [hx, hy, hz] = b.home;
        if (b.away <= 0) {
          if (i % 3 === turn) for (const f of feet) if (Math.abs(f[2] - hy) < 2 && (f[0] - b.x) ** 2 + (f[1] - b.z) ** 2 < 6.5) { b.away = 9 + (i % 5) * 1.3; b.a = Math.atan2(b.x - f[0], b.z - f[1]) + Math.sin(i * 7) * 0.5; b.t = 0; flew ??= [b.x, b.z]; break; }
          b.up = Math.max(0, b.up - dt * 3);
          // pecks, walks a little
          const p = Math.sin(b.t * 1.3 + i * 2) > 0.2 ? Math.max(0, Math.sin(b.t * 9 + i)) : 0;
          o.position.set(b.x + Math.sin(b.t * 0.5 + i) * 0.16, hy + (hy ? 0.02 : 0), b.z + Math.cos(b.t * 0.43 + i) * 0.16); o.rotation.set(p * 0.55, b.a + Math.sin(b.t * 0.4 + i * 3) * 0.9, 0);
        } else {
          b.away -= dt;
          b.up = Math.min(1, b.up + dt * 6);
          const s = 7.6; b.a += dt * (0.55 + 0.25 * Math.sin(i * 3.3));
          const back = b.away < 2.6 ? 1 - b.away / 2.6 : 0;
          if (back === 0) { b.x += Math.sin(b.a) * s * dt; b.z += Math.cos(b.a) * s * dt; b.y += ((hy + 11 + (i % 4) * 0.9) - b.y) * (1 - Math.exp(-dt * 0.9)); } else { const k = 1 - Math.exp(-dt * (1.4 + back * 5)); b.x += (hx - b.x) * k; b.z += (hz - b.z) * k; b.y += (hy - b.y) * k; }
          if (b.away <= 0) { b.x = hx; b.z = hz; b.y = hy; b.t = i; }
          o.position.set(b.x, b.y, b.z); o.rotation.set(b.t < 1.2 ? -0.5 : -0.05, back > 0 ? Math.atan2(hx - b.x, hz - b.z) : b.a, back > 0 ? 0 : -0.25);
        }
        o.scale.setScalar(1.12); o.updateMatrix(); putMatrix(flock, i, o.matrix); flight.setX(i, b.away > 0 || b.up > 0 ? Math.max(0.02, b.up) : 0);
      }
      if (many) { flight.needsUpdate = true; }
      return flew;
    },
    dispose() { for (const x of extra) x.dispose(); },
  };
}
