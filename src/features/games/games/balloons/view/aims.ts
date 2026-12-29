import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import type { Fx } from '../../../kit/stage/fx';
import type { MapId, ModeId } from '../engine/maps';
import { ARENAS } from '../engine/maps';
import { GIANT, KING, STEAL, gateZ, nestAt, type Aim } from '../engine/modes';
import { FLAG } from '../engine/sim';
import { TEAMS } from '../skins';

import { balloonMesh, cordMesh } from './balloons';
import type { Shown } from './players';
import { SUN, type Air } from './sky';

/** The drop of the balloons is as wide as its size and 2.72 times as high; its foot is at 0. */
const TALL = 2.72;
const END = /* i18n-ignore: shader code */ '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
const TONES = TEAMS.map((c) => new THREE.Color(c));
const GOLD = new THREE.Color('#FFC83A');
const WHITE = new THREE.Color(1, 1, 1);

const painted = (g: THREE.BufferGeometry, color: string): THREE.BufferGeometry => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); const c = new THREE.Color(color); q.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: q.getAttribute('position').count }, () => [c.r, c.g, c.b]).flat(), 3)); return q; };

/** A crown of gold with stones, one metre wide. */
function crownModel(): THREE.Mesh {
  const n = 8; const parts: THREE.BufferGeometry[] = [];
  const band = new THREE.CylinderGeometry(0.52, 0.46, 0.34, n * 4, 1, true); parts.push(painted(band, '#FFC22E'), painted(new THREE.CylinderGeometry(0.47, 0.42, 0.34, n * 4, 1, true).scale(-1, 1, 1), '#B8741A'));
  for (const [y, r] of [[-0.16, 0.465], [0.13, 0.52]] as const) parts.push(painted(new THREE.TorusGeometry(r, 0.04, 8, 32).rotateX(Math.PI / 2).translate(0, y, 0), '#FFE48A'));
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2; const [s, c] = [Math.sin(a), Math.cos(a)]; const big = i % 2 === 0;
    parts.push(painted(new THREE.ConeGeometry(0.15, big ? 0.46 : 0.32, 4).rotateY(Math.PI / 4).scale(1, 1, 0.45).rotateY(a).translate(s * 0.52, big ? 0.37 : 0.3, c * 0.52), '#FFC22E'));
    parts.push(painted(new THREE.SphereGeometry(big ? 0.075 : 0.05, 10, 8).translate(s * 0.53, big ? 0.62 : 0.48, c * 0.53), '#FFF0B8'));
    parts.push(painted(new THREE.SphereGeometry(0.06, 10, 8).scale(1, 1.25, 0.6).rotateY(a).translate(s * 0.505, -0.015, c * 0.505), ['#F23D5E', '#38B6F2', '#4FD08A', '#B06BFF'][i % 4]!));
  }
  return new THREE.Mesh(mergeGeometries(parts), new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: '#FFF2C0', emissive: '#4A2C00', side: THREE.DoubleSide }));
}
/** A woven nest with two flags in the colour of its team. */
function nestModel(color: string, side: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [painted(new THREE.CylinderGeometry(1.02, 0.86, 0.5, 26, 1, true).translate(0, 0.25, 0), '#B07A3E'), painted(new THREE.CylinderGeometry(0.92, 0.8, 0.48, 26, 1, true).scale(-1, 1, 1).translate(0, 0.26, 0), '#6E4520'), painted(new THREE.CircleGeometry(0.9, 26).rotateX(-Math.PI / 2).translate(0, 0.2, 0), '#4E3016')];
  for (let i = 0; i < 4; i += 1) parts.push(painted(new THREE.TorusGeometry(0.9 + i * 0.045, 0.055, 6, 30).rotateX(Math.PI / 2 + (i % 2 ? 0.03 : -0.03)).translate(0, 0.06 + i * 0.14, 0), i % 2 ? '#C98F4C' : '#9A6630'));
  parts.push(painted(new THREE.TorusGeometry(1.05, 0.1, 10, 34).rotateX(Math.PI / 2).translate(0, 0.52, 0), color));
  for (let i = 0; i < 14; i += 1) { const a = (i / 14) * Math.PI * 2; parts.push(painted(new THREE.CylinderGeometry(0.03, 0.03, 0.52, 5).translate(Math.sin(a) * 1.0, 0.27, Math.cos(a) * 1.0), '#E0AE68')); }
  for (const e of [-1, 1]) {
    parts.push(painted(new THREE.CylinderGeometry(0.045, 0.06, 2.7, 8).translate(e * 1.35, 1.35, -side * 0.3), '#F6EFE2'), painted(new THREE.SphereGeometry(0.1, 10, 8).translate(e * 1.35, 2.75, -side * 0.3), '#FFD75A'));
    const cloth = new THREE.PlaneGeometry(0.95, 0.6, 8, 1); const p = cloth.attributes.position!; for (let i = 0; i < p.count; i += 1) { const x = p.getX(i) + 0.475; p.setXYZ(i, e * (1.38 + x * 0.98), 2.3 + p.getY(i) * (1 - x * 0.35), -side * 0.3 + Math.sin(x * 6) * 0.09); }
    parts.push(painted(cloth, color));
  }
  return mergeGeometries(parts.map((g) => { g.computeVertexNormals(); return g; }));
}

/** What a way to play brings into the arena: the king's balloon with its crown, the wall of the closing ring, nests with their balloons, the giant one and its gates. */
export function createAims(o: { air: Air; map: MapId; mode: ModeId; detail: number; seats: number }) {
  const { air, map, mode, detail, seats } = o;
  const group = new THREE.Group();
  const low = detail < 0.7;
  const s2 = new THREE.Color();
  let wob = 0;
  const paint = (m: ReturnType<typeof balloonMesh>, i: number, body: THREE.Color, second: THREE.Color, pattern: number, skin: number) => { m.tone.setXYZ(i, body.r, body.g, body.b); m.second.setXYZ(i, second.r, second.g, second.b); m.look.setXY(i, pattern, skin); m.tone.needsUpdate = m.second.needsUpdate = m.look.needsUpdate = true; };
  /** Glowing ground and pillars: light that fades upwards. */
  const curtain = (r: number, h: number, extra: string) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, low ? 40 : 72, 1, true).translate(0, h / 2, 0), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: air.uTime, uTone: { value: new THREE.Color() }, uPower: { value: 1 } },
      vertexShader: /* i18n-ignore: shader code */ 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* i18n-ignore: shader code */ `uniform float uTime, uPower; uniform vec3 uTone; varying vec2 u; void main() { float a; ${extra} gl_FragColor = vec4(uTone * a * uPower, 1.0); }`,
    }));
    m.renderOrder = 7; m.frustumCulled = false; group.add(m); return m;
  };
  const uniform = (m: THREE.Mesh, k: string) => (m.material as THREE.ShaderMaterial).uniforms[k]!;

  /* ------------------------------------------------ Kral Balon */
  const king = mode === 'king' ? (() => {
    const b = balloonMesh(air, SUN, 1, low ? 24 : 44, low ? 16 : 30); const cord = cordMesh(air, 1); const crown = crownModel(); crown.scale.setScalar(1.5);
    const wall = curtain(ARENAS[map].zone, 2.6, 'a = pow(1.0 - u.y, 2.2) * (0.42 + 0.3 * smoothstep(0.4, 0.5, abs(fract(u.x * 36.0 + u.y * 1.5 - uTime * 0.35) - 0.5)));');
    const beam = curtain(1, 1, 'a = 0.16 * smoothstep(0.0, 0.25, u.y) * smoothstep(1.0, 0.7, u.y) * (0.7 + 0.3 * sin(u.x * 62.8 + uTime * 1.4));'); beam.scale.set(2.2, KING.high + 1, 2.2);
    group.add(b.mesh, cord.mesh, crown); return { b, cord, crown, wall, beam, tone: new THREE.Color(1, 1, 1), was: 9 };
  })() : null;

  /* ------------------------------------------------ Hayatta Kalma */
  const storm = mode === 'survival' ? (() => { const m = curtain(1, 46, 'float bolt = pow(0.5 + 0.5 * sin(u.x * 188.5 + sin(u.y * 23.0 - uTime * 2.6) * 2.2 + uTime * 1.3), 10.0); float mesh_ = smoothstep(0.42, 0.5, abs(fract(u.y * 9.0 - uTime * 0.22) - 0.5)); a = (0.1 + bolt * 0.32 + mesh_ * 0.12) * smoothstep(1.0, 0.45, u.y) * smoothstep(0.0, 0.1, u.y);'); m.position.y = -15; uniform(m, 'uTone').value.set('#C850FF'); return m; })() : null;

  /* ------------------------------------------------ Balon Kapmaca */
  const many = (STEAL.have + STEAL.need) * 2 + 4 + seats;
  const steal = mode === 'steal' ? (() => {
    const b = balloonMesh(air, SUN, many, low ? 14 : 22, low ? 10 : 16); const cord = cordMesh(air, many);
    const nests = [0, 1].map((t) => { const [x, y, z] = nestAt(map, t); const m = new THREE.Mesh(nestModel(TEAMS[t]!, t === 0 ? 1 : -1), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.position.set(x, y, z); group.add(m); const ring = curtain(STEAL.near, 1.1, 'a = pow(1.0 - u.y, 2.4) * (0.3 + 0.32 * step(0.5, fract(u.x * 18.0 + uTime * 0.12)));'); ring.position.set(x, y + 0.03, z); uniform(ring, 'uTone').value.copy(TONES[t]!); return { m, ring, x, y, z }; });
    group.add(b.mesh, cord.mesh);
    return { b, cord, nests, lag: Array.from({ length: seats }, () => new THREE.Vector3(0, -99, 0)) };
  })() : null;
  /** A balloon on a string from (x, y, z), `l` long; it sways. */
  const hang = (i: number, x: number, y: number, z: number, l: number, size: number, time: number, lean = 0, way = 0) => {
    const { b, cord } = steal!;
    const [ax, az] = [Math.sin(time * 0.9 + i * 1.7) * 0.1 + Math.sin(way) * lean, Math.cos(time * 0.8 + i * 2.3) * 0.1 + Math.cos(way) * lean];
    const [px, py, pz] = [x + ax * l, y + l * (1 - lean * 0.3), z + az * l];
    b.foot.setXYZW(i, px, py, pz, size); b.up.setXYZW(i, ax * 0.8, 1, az * 0.8, 0); cord.from.setXYZW(i, x, y, z, 0); cord.to.setXYZ(i, px, py + 0.02, pz);
  };
  const none = (i: number) => { const { b, cord } = steal!; b.foot.setXYZW(i, 0, -99, 0, 0); cord.from.setXYZW(i, 0, -99, 0, 0); cord.to.setXYZ(i, 0, -99, 0); };

  /* ------------------------------------------------ Dev Balon */
  const giant = mode === 'giant' ? (() => {
    const b = balloonMesh(air, SUN, 1, low ? 28 : 52, low ? 18 : 36); paint(b, 0, new THREE.Color('#FF4F7B'), new THREE.Color('#FFF4DC'), 1, 1); group.add(b.mesh);
    const R = GIANT.mouth + GIANT.r + 0.4;
    const gates = [0, 1].map((t) => {
      const g = new THREE.Group();
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(R, 0.3, low ? 10 : 16, low ? 48 : 90), new THREE.ShaderMaterial({
        uniforms: { ...air, uTone: { value: TONES[t]! }, uFlash: { value: 0 } }, vertexShader: /* i18n-ignore: shader code */ 'varying vec2 u; varying vec3 n; varying vec3 e; void main() { u = uv; n = normalize(mat3(modelMatrix) * normal); vec4 p = modelMatrix * vec4(position, 1.0); e = cameraPosition - p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
        fragmentShader: /* i18n-ignore: shader code */ `uniform vec3 uSun, uSky, uTone; uniform float uTime, uFlash; varying vec2 u; varying vec3 n; varying vec3 e; void main() { float s = smoothstep(0.46, 0.54, abs(fract(u.x * 20.0 + u.y) - 0.5) * 2.0); vec3 c = mix(uTone, vec3(1.0, 0.97, 0.9), s); vec3 m = normalize(n); float run = smoothstep(0.3, 0.0, abs(fract(u.x * 3.0 - uTime * 0.35) - 0.5));
          vec3 r = reflect(-normalize(e), m); gl_FragColor = vec4(c * (uSun * (0.14 + 0.24 * max(dot(m, normalize(vec3(0.45, 0.66, 0.6))), 0.0)) + uSky * (0.36 + 0.14 * m.y)) + uSun * pow(max(dot(r, normalize(vec3(0.45, 0.66, 0.6))), 0.0), 30.0) * 0.4 + uTone * (run * 0.35 + uFlash * 1.5), 1.0);${END}` }));
      const film = new THREE.Mesh(new THREE.CircleGeometry(R - 0.1, low ? 40 : 64), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: air.uTime, uTone: { value: TONES[t]! }, uFlash: { value: 0 }, uGoal: { value: 0 } },
        vertexShader: /* i18n-ignore: shader code */ 'varying vec2 u; void main() { u = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* i18n-ignore: shader code */ 'uniform float uTime, uFlash, uGoal; uniform vec3 uTone; varying vec2 u; void main() { float r = length(u); vec2 g = abs(fract(u * 5.0) - 0.5); float net = smoothstep(0.4, 0.5, max(g.x, g.y)); float in_ = smoothstep(0.5, 0.0, abs(fract(r * 2.0 - uTime * 0.7) - 0.5)); gl_FragColor = vec4(uTone * ((net * 0.2 + 0.05 + pow(r, 5.0) * 0.35) * (0.35 + 0.65 * uGoal) + in_ * uGoal * 0.3 * r + uFlash), 1.0); }' }));
      film.renderOrder = 7;
      g.add(hoop, film); g.position.set(0, GIANT.y, (t === 0 ? -1 : 1) * gateZ(map)); group.add(g);
      return { hoop, film, flash: 0 };
    });
    return { b, gates, at: new THREE.Vector3(0, GIANT.y, 0), to: new THREE.Vector3(0, GIANT.y, 0), v: new THREE.Vector3(), roll: new THREE.Vector2(), k: -1, age: 0 };
  })() : null;

  return {
    group,
    /** The giant balloon was hit; it went through the gate of a team. */
    bump(power: number) { wob = Math.min(1.4, wob + 0.25 + power * 0.14); },
    goal(by: number) { const g = giant?.gates[1 - by]; if (g) g.flash = 1; },
    update(dt: number, time: number, s: { aim: Aim; k: number; team: readonly number[]; me: number; men: readonly (Shown | null)[]; ring: number; over: boolean; motion: boolean }, fx: Fx | null) {
      group.visible = !s.over;
      if (s.over) return;
      wob *= Math.exp(-3.2 * dt);
      const t = s.motion ? time : 0;
      if (king) {
        const h = s.aim.hold;
        if (h !== king.was) { king.was = h; paint(king.b, 0, GOLD, h === 0 || h === 1 ? TONES[h]! : WHITE, 3, 2); }
        s2.copy(h === 0 || h === 1 ? TONES[h]! : h === 2 && Math.sin(time * 12) > 0 ? s2.set('#FF3020') : WHITE); king.tone.lerp(s2, Math.min(1, dt * 7));
        const [x, y, z] = [Math.sin(t * 0.5) * 0.35, KING.high + Math.sin(t * 0.9) * 0.22, Math.cos(t * 0.43) * 0.35]; const size = 1.75;
        king.b.foot.setXYZW(0, x, y, z, size); king.b.up.setXYZW(0, Math.sin(t * 0.5) * 0.06, 1, Math.cos(t * 0.43) * 0.06, Math.sin(time * 3) * 0.012); king.b.foot.needsUpdate = king.b.up.needsUpdate = true;
        king.crown.position.set(x * 1.3, y + size * TALL + 0.18, z * 1.3); king.crown.rotation.set(Math.cos(t * 0.43) * 0.06, t * 0.5, -Math.sin(t * 0.5) * 0.06);
        king.cord.from.setXYZW(0, 0, 0.9, 0, 0.15); king.cord.to.setXYZ(0, x, y + 0.05, z); king.cord.from.needsUpdate = king.cord.to.needsUpdate = true;
        const loud = h === 0 || h === 1 ? 1 : 0.3;
        uniform(king.wall, 'uTone').value.copy(king.tone); uniform(king.wall, 'uPower').value = 0.8 * loud; uniform(king.beam, 'uTone').value.copy(king.tone); uniform(king.beam, 'uPower').value = 0.15 + loud * 0.75;
        if (fx && (h === 0 || h === 1) && Math.random() < dt * 9) { const a = Math.random() * 6.283; const q = Math.random() * 2.2; fx.bit(Math.sin(a) * q, 1 + Math.random() * 4, Math.cos(a) * q, 0, 1.4, 0, TEAMS[h]!, 0.2, 1.1, { bright: 1.4, grow: -0.1 }); }
      }
      if (storm) { storm.visible = s.ring < 1e3; const r = Math.max(0.1, s.ring); storm.scale.set(r, 1, r); }
      if (steal) {
        let i = 0;
        const own = new THREE.Color();
        for (const n of [0, 1] as const) {
          const q = steal.nests[n]!;
          for (let k = 0; k < STEAL.have; k += 1) { if (k < s.aim.nest[n]) { const a = (k / STEAL.have) * 6.283 + 0.4; hang(i, q.x + Math.sin(a) * 0.62, q.y + 0.45, q.z + Math.cos(a) * 0.62, 1.05 + (k % 2) * 0.34, 0.4, t, 0.16, a); paint(steal.b, i, own.copy(TONES[n]!), WHITE, 3, 0); } else none(i); i += 1; }
          // what was brought home stands higher in the middle, in the colour of those who lost it
          for (let k = 0; k < STEAL.need; k += 1) { if (k < s.aim.got[n]) { const a = k * 2.1; hang(i, q.x + Math.sin(a) * 0.2, q.y + 0.5, q.z + Math.cos(a) * 0.2, 2.5 + k * 0.3, 0.46, t, 0.18, a); paint(steal.b, i, own.copy(TONES[1 - n]!), GOLD, 3, 2); } else none(i); i += 1; }
        }
        for (let k = 0; k < 4; k += 1) { const q = s.aim.loose[k]; if (q) { hang(i, q[1], q[2] + 0.1, q[3], 0.8, 0.5, t); paint(steal.b, i, own.copy(TONES[q[0]!]!), GOLD, 3, 2); if (fx && Math.random() < dt * 8) fx.bit(q[1] + (Math.random() - 0.5), q[2] + 0.4 + Math.random() * 1.6, q[3] + (Math.random() - 0.5), 0, 0.8, 0, '#FFE68A', 0.2, 0.8, { bright: 1.5, grow: -0.1 }); } else none(i); i += 1; }
        // in the arms of a thief: a big one, seen from far
        for (let k = 0; k < seats; k += 1) {
          const m = s.men[k]; const lag = steal.lag[k]!;
          if (m && m.flags & FLAG.load) {
            const [hx, hy, hz] = [m.x + Math.sin(m.r - 0.9) * 0.42, m.y + 1.25, m.z + Math.cos(m.r - 0.9) * 0.42];
            const [wx, wy, wz] = [hx - m.vx * 0.05, hy + 1.35, hz - m.vz * 0.05];
            if (lag.y < -50) lag.set(wx, wy, wz); else lag.lerp(s2v.set(wx, wy, wz), Math.min(1, dt * 9));
            steal.b.foot.setXYZW(i, lag.x, lag.y, lag.z, 0.58); steal.b.up.setXYZW(i, (lag.x - hx) * 0.5, 1, (lag.z - hz) * 0.5, 0.02 * Math.sin(time * 9)); steal.cord.from.setXYZW(i, hx, hy, hz, 0.02); steal.cord.to.setXYZ(i, lag.x, lag.y + 0.03, lag.z); paint(steal.b, i, own.copy(TONES[m.team === 1 ? 0 : 1]!), GOLD, 3, 2);
            if (fx && Math.random() < dt * 14) fx.bit(lag.x + (Math.random() - 0.5) * 0.8, lag.y + 0.4 + Math.random(), lag.z + (Math.random() - 0.5) * 0.8, 0, -0.3, 0, '#FFE68A', 0.2, 0.7, { bright: 1.5, grow: -0.1 });
          } else { lag.y = -99; none(i); }
          i += 1;
        }
        steal.b.foot.needsUpdate = steal.b.up.needsUpdate = steal.cord.from.needsUpdate = steal.cord.to.needsUpdate = true;
        const mine = s.me >= 0 ? s.team[s.me] : -1; const load = s.me >= 0 && ((s.men[s.me]?.flags ?? 0) & FLAG.load) !== 0;
        // the nest one should go to now glows
        steal.nests.forEach((q, n) => { const goal = mine === -1 || (load ? n === mine : n !== mine); uniform(q.ring, 'uPower').value = goal ? 1.1 + Math.sin(time * 4) * 0.35 : 0.3; });
      }
      if (giant && s.aim.big) {
        const b = s.aim.big;
        if (s.k !== giant.k) { giant.k = s.k; giant.age = 0; giant.to.set(b[0], b[1], b[2]); giant.v.set(b[3], b[4], b[5]); }
        giant.age = Math.min(0.4, giant.age + dt);
        s2v.copy(giant.to).addScaledVector(giant.v, giant.age);
        if (giant.at.distanceTo(s2v) > 6) giant.at.copy(s2v); else giant.at.addScaledVector(giant.v, dt).lerp(s2v, Math.min(1, dt * 9));
        const p = giant.at; const lean = 0.05;
        giant.b.foot.setXYZW(0, p.x, p.y - GIANT.r * 1.42 + Math.sin(t * 1.1) * 0.1, p.z, GIANT.r); giant.b.up.setXYZW(0, giant.v.x * lean, 1, giant.v.z * lean, Math.sin(time * 17) * wob * 0.085 + Math.sin(t * 2) * 0.012); giant.b.foot.needsUpdate = giant.b.up.needsUpdate = true;
        const mine = s.me >= 0 ? s.team[s.me]! : -1;
        giant.gates.forEach((g, n) => { g.flash = Math.max(0, g.flash - dt * 0.7); uniform(g.hoop, 'uFlash').value = g.flash; uniform(g.film, 'uFlash').value = g.flash * 0.6; uniform(g.film, 'uGoal').value = n !== mine ? 1 : 0; });
      }
    },
  };
}
const s2v = new THREE.Vector3();
export type Aims = ReturnType<typeof createAims>;
