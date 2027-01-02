import * as THREE from 'three';

import { ease } from '../../../kit/stage/soft';
import { NECK, type HeadState } from '../engine/sim';
import { CUSHION, LINE, SKILLS, activeOf, type Skill } from '../engine/skills';

/**
 * The things the skills bring onto the pitch: kite, rug, cushion, umbrella, washing line, springs, the rings of the echo. All of a thing is one mesh that carries
 * its colours in its corners; what neither player has chosen is never made.
 */
type Part = [g: THREE.BufferGeometry, color: string | ((x: number, y: number, z: number) => string)];
const tmp = new THREE.Color();

/** Parts with a colour each (or one that depends on the place) as one shape. */
function whole(parts: readonly Part[]): THREE.BufferGeometry {
  const [place, normal, color, index]: [number[], number[], number[], number[]] = [[], [], [], []];
  for (const [g, c] of parts) {
    if (!g.attributes.normal) g.computeVertexNormals();
    const [p, n] = [g.attributes.position!, g.attributes.normal!];
    const from = place.length / 3;
    for (let i = 0; i < p.count; i += 1) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      place.push(x, y, z);
      normal.push(n.getX(i), n.getY(i), n.getZ(i));
      tmp.set(typeof c === 'string' ? c : c(x, y, z)).toArray(color, color.length);
    }
    for (const i of g.index ? g.index.array : Array.from({ length: p.count }, (_, k) => k)) index.push(i + from);
    g.dispose();
  }
  const all = new THREE.BufferGeometry();
  all.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
  all.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  all.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  all.setIndex(index);
  return all;
}
const rod = (r: number, h: number, x: number, y: number, z: number, n = 10) => new THREE.CylinderGeometry(r, r, h, n).translate(x, y, z);
/** A coil standing on (x, 0, z). */
const coil = (x: number, z: number, turns: number, r: number, h: number): THREE.BufferGeometry => {
  const at = Array.from({ length: turns * 10 + 1 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return new THREE.Vector3(x + Math.cos(a) * r, (i / (turns * 10)) * h, z + Math.sin(a) * r); });
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(at), turns * 12, 0.022, 6);
};
/** Shades of one cloth in squares, like a weave. */
const weave = (a: string, b: string, size: number) => (x: number, _y: number, z: number) => ((Math.floor(x / size) + Math.floor(z / size)) % 2 === 0 ? a : b);

function cushion(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 36, 20);
  const p = g.attributes.position!;
  const q = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
  for (let i = 0; i < p.count; i += 1) {
    const [x, y, z] = [q(p.getX(i), 0.42), p.getY(i), q(p.getZ(i), 0.42)];
    // the corners stand out a little, the middle is pressed in by the button
    const corner = (x * z) ** 2;
    const dent = Math.exp(-(x * x + z * z) * 9) * 0.35;
    p.setXYZ(i, x * (1 + corner * 0.1), q(y, 0.8) * (1 - 0.5 * corner) * (1 - dent), z * (1 + corner * 0.1));
  }
  g.computeVertexNormals();
  g.scale(CUSHION.half * 0.86, CUSHION.high * 0.56, 0.48).translate(0, CUSHION.high * 0.5, 0);
  const tassels = [-1, 1].flatMap((a) => [-1, 1].map((b): Part => [new THREE.ConeGeometry(0.05, 0.16, 8).rotateZ(a * 1.1).translate(a * CUSHION.half * 0.98, CUSHION.high * 0.42, b * 0.52), '#FFD36B']));
  return whole([[g, (x, _y, z) => (Math.abs(x) + Math.abs(z) < 0.24 ? '#FFD36B' : Math.abs(Math.abs(x) - Math.abs(z)) < 0.035 ? '#F7B23C' : '#C22A4E')], [new THREE.SphereGeometry(0.05, 12, 8).translate(0, CUSHION.high * 0.8, 0), '#FFE9A8'], ...tassels]);
}
function umbrella(a: string): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 48, 10, 0, Math.PI * 2, 0, Math.PI * 0.42);
  const p = g.attributes.position!;
  for (let i = 0; i < p.count; i += 1) {
    const r = Math.hypot(p.getX(i), p.getZ(i));
    const t = (Math.atan2(p.getZ(i), p.getX(i)) / (Math.PI * 2)) * 8;
    // between two ribs the cloth hangs in
    const hang = Math.sin((t - Math.floor(t)) * Math.PI) * 0.07 * r * r;
    p.setXYZ(i, p.getX(i) * (1 - hang), p.getY(i) * 0.72 - hang * 0.4, p.getZ(i) * (1 - hang));
  }
  g.computeVertexNormals();
  const hook = new THREE.TorusGeometry(0.07, 0.022, 8, 14, Math.PI).rotateZ(Math.PI).translate(0.07, -1.02, 0);
  return whole([[g, (x, _y, z) => (Math.floor((Math.atan2(z, x) / (Math.PI * 2)) * 8 + 8) % 2 ? a : '#FFF7E6')], [rod(0.02, 1.72, 0, -0.16, 0), '#6B3F22'], [hook, '#6B3F22'], [new THREE.ConeGeometry(0.035, 0.16, 10).translate(0, 0.78, 0), '#FFD36B']]);
}
function kite(a: string): THREE.BufferGeometry {
  // four fields round the crossing of the two sticks, a little bent to the back
  const c = [[0, 0.62, 0], [0.42, 0.12, -0.1], [0, -0.7, 0], [-0.42, 0.12, -0.1], [0, 0.12, 0.05]];
  const field = (x: number, y: number, tint: string): Part => { const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute([4, x, y].flatMap((k) => c[k]!), 3)); return [s, tint]; };
  return whole([field(1, 0, '#FFF2C9'), field(0, 3, a), field(3, 2, '#FFD21F'), field(2, 1, a), [rod(0.014, 1.32, 0, -0.04, 0.03, 6), '#7A4A26'], [rod(0.014, 0.84, 0, 0, 0, 6).rotateZ(Math.PI / 2).translate(0, 0.12, 0), '#7A4A26']]);
}
function bows(): THREE.BufferGeometry {
  const bow = (y: number, c: string): Part[] => [-1, 1].map((s) => [new THREE.ConeGeometry(0.055, 0.13, 5).rotateZ(s * 1.5).translate(s * 0.06, y, 0), c]);
  return whole([[rod(0.008, 0.9, 0, -0.45, 0, 5), '#FFFFFF'], ...bow(-0.25, '#FF5FA8'), ...bow(-0.55, '#3FD0E8'), ...bow(-0.85, '#FFD21F')]);
}
function rug(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1.9, 1.15, 38, 23).rotateX(-Math.PI / 2);
  const pattern = (x: number, _y: number, z: number): string => {
    const edge = Math.min(0.95 - Math.abs(x), 0.575 - Math.abs(z));
    if (edge < 0.05) return '#F2D9A0';
    if (edge < 0.16) return weave('#1F3F7A', '#F2D9A0', 0.1)(x + 5, 0, z + 5);
    const d = Math.abs(((x + 5) % 0.56) - 0.28) / 0.28 + Math.abs(z) / 0.34;
    return d < 0.35 ? '#F2D9A0' : d < 0.62 ? '#1F3F7A' : d < 0.8 ? '#E8A33A' : '#A3202E';
  };
  const fringe = [-1, 1].flatMap((s) => Array.from({ length: 12 }, (_, i): Part => [new THREE.BoxGeometry(0.1, 0.012, 0.03).translate(s * 1.0, 0, -0.52 + i * 0.095), '#F7E9C8']));
  return whole([[g, pattern], ...fringe]);
}
function sheet(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1.9, LINE.high - LINE.low, 26, 16);
  return whole([[g, (x, y) => (Math.abs(y) > (LINE.high - LINE.low) / 2 - 0.2 || Math.abs(((x + 6) % 0.38) - 0.19) < 0.05 ? '#5FA8E8' : '#FFFFFF')]]);
}
const poles = (): THREE.BufferGeometry => whole([...[-1, 1].flatMap((s): Part[] => [[rod(0.045, LINE.high + 0.2, s * 1.08, (LINE.high + 0.2) / 2, 0, 12), '#A9743F'], [new THREE.SphereGeometry(0.075, 12, 8).translate(s * 1.08, LINE.high + 0.22, 0), '#FFD36B'], [new THREE.CylinderGeometry(0.16, 0.2, 0.1, 14).translate(s * 1.08, 0.05, 0), '#7A4A26']]),
  [rod(0.014, 2.16, 0, 0, 0, 6).rotateZ(Math.PI / 2).translate(0, LINE.high + 0.06, 0), '#F2EAD8'], ...[-0.7, 0, 0.7].map((x): Part => [new THREE.BoxGeometry(0.05, 0.16, 0.05).translate(x, LINE.high + 0.02, 0), '#E8A33A'])]);

export interface Props { update(s: HeadState, n: 0 | 1, x: number, y: number, ball: { x: number; y: number }, goal: THREE.Object3D, dt: number, time: number): void; /** The umbrella is held up, the string pulled. */ holds(n: 0 | 1): boolean }

/** Makes the things a match can need and moves them. `shirts`: the colours of the two players. */
export function createProps(scene: THREE.Scene, shirts: readonly [string, string], motion: boolean): Props {
  const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, envMapIntensity: 0.55, side: THREE.DoubleSide });
  const light = new THREE.MeshBasicMaterial({ color: '#C79BFF', transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending });
  const string = new THREE.MeshBasicMaterial({ color: '#FFF7E6' });
  const made = new Map<string, THREE.Group>();
  const size = new Map<string, number>();
  const get = (n: number, name: Skill, build: (g: THREE.Group) => void): THREE.Group => {
    const key = `${n}${name}`;
    let g = made.get(key);
    if (!g) { g = new THREE.Group(); build(g); g.visible = false; scene.add(g); made.set(key, g); size.set(key, 0); }
    return g;
  };
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material = cloth) => new THREE.Mesh(g, m);
  /** Grows with a little spring when it comes and shrinks when it goes; answers whether it is to be seen. */
  const grow = (n: number, name: Skill, g: THREE.Group, on: boolean, dt: number): number => {
    const key = `${n}${name}`;
    const v = ease(size.get(key)!, on ? 1 : 0, on ? 13 : 16, motion ? dt : 1);
    size.set(key, v);
    g.visible = v > 0.02;
    return Math.max(0.001, v * (on ? 1 + 0.25 * Math.sin(Math.min(1, v) * Math.PI) : 1));
  };
  const wave = (m: THREE.Mesh, f: (x: number, y: number) => number, axis: 1 | 2) => {
    const p = m.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i += 1) { if (axis === 1) p.setY(i, f(p.getX(i), p.getZ(i))); else p.setZ(i, f(p.getX(i), p.getY(i))); }
    p.needsUpdate = true;
  };
  const last = [{ x: 0 }, { x: 0 }];
  return {
    holds: (n) => (size.get(`${n}umbrella`) ?? 0) > 0.3 || (size.get(`${n}kite`) ?? 0) > 0.3,
    update(s, n, x, y, ball, goal, dt, time) {
      const m = s.men[n];
      const look = n === 0 ? 1 : -1;
      const color = shirts[n];
      const has = (name: Skill) => m.sk?.includes(SKILLS.indexOf(name)) ?? false;
      if (has('cushion')) {
        const on = activeOf(m, 'cushion');
        const g = get(n, 'cushion', (to) => to.add(mesh(cushion())));
        if (on) last[n]!.x = on[2];
        const k = grow(n, 'cushion', g, !!on, dt);
        const sunk = on && on[3] === 1 ? 0.72 : 1;
        g.position.set(last[n]!.x, 0, 0);
        g.scale.set(k * (2 - sunk) ** 0.5, k * ease(g.scale.y / k || 1, sunk, 14, dt), k);
      }
      if (has('umbrella')) {
        const g = get(n, 'umbrella', (to) => to.add(mesh(umbrella(color))));
        const k = grow(n, 'umbrella', g, !!activeOf(m, 'umbrella'), dt);
        g.position.set(x + look * 0.06, y + NECK + 0.94, -0.36);
        g.rotation.z = -look * 0.16 - m.vx * 0.03;
        g.rotation.y = time * 0.5;
        g.scale.set(0.98 * k, 0.98 * Math.min(1, k), 0.98 * k);
      }
      if (has('kite')) {
        const g = get(n, 'kite', (to) => { const body = mesh(kite(color)); const tail = mesh(bows()); tail.position.y = -0.7; body.add(tail); const line = mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 5).translate(0, 0.5, 0), string); to.add(body, line); });
        const on = activeOf(m, 'kite');
        const k = grow(n, 'kite', g, !!on, dt);
        const [body, line] = g.children as [THREE.Mesh, THREE.Mesh];
        // it flies over the ball and shows which one will be pulled
        const sway = motion ? Math.sin(time * 2.4) * 0.14 : 0;
        const to = [Math.max(-4.6, Math.min(4.6, ball.x - look * 0.3)) + sway, Math.max(2.5, Math.min(4.2, ball.y + 1.25))] as const;
        if (body.position.lengthSq() === 0 || k < 0.1) body.position.set(x, y + 1.6, -0.3);
        body.position.x = ease(body.position.x, to[0], 7, dt);
        body.position.y = ease(body.position.y, to[1], 7, dt);
        body.position.z = -0.35;
        body.scale.setScalar(k * 0.86);
        body.rotation.set(-0.1, 0, look * 0.35 + sway);
        body.children[0]!.rotation.z = (motion ? Math.sin(time * 5) * 0.25 : 0) - look * 0.3;
        const [hx, hy] = [x + look * 0.3, y + 0.62];
        const [dx, dy, dz] = [body.position.x - hx, body.position.y - hy, body.position.z - 0.3];
        const d = Math.hypot(dx, dy, dz);
        line.position.set(hx, hy, 0.3);
        line.scale.set(1, d * Math.min(1, k), 1);
        line.quaternion.setFromUnitVectors(UP, way.set(dx / d, dy / d, dz / d));
      }
      if (has('line')) {
        const g = get(n, 'line', (to) => { const s2 = mesh(sheet()); s2.position.y = (LINE.low + LINE.high) / 2; to.add(mesh(poles()), s2); });
        const on = activeOf(m, 'line');
        const k = grow(n, 'line', g, !!on, dt);
        g.position.set(-look * LINE.x, 0, 0);
        // turned to the camera, otherwise one would only see its edge
        g.rotation.y = look * 1.02;
        g.scale.set(1, k, 1);
        const push = on && on[1] < 72 ? Math.max(0, (on[1] - 30) / 42) : 0;
        if (g.visible && motion) wave(g.children[1] as THREE.Mesh, (px, py) => { const low = (LINE.high - LINE.low) / 2 - py; return (Math.sin(time * 3 + px * 3.4) * 0.05 + Math.sin(time * 9 + px * 2) * push * 0.1 - push * 0.34 * Math.exp(-px * px * 2)) * low; }, 2);
      }
      if (has('spring')) {
        const g = get(n, 'spring', (to) => { to.add(mesh(whole([...[-1, 1].flatMap((z): Part[] => [[coil(0, z * 1.15, 4, 0.13, 0.5), '#C9D3E0']]), [new THREE.CylinderGeometry(0.1, 0.1, 2.34, 16).rotateX(Math.PI / 2).translate(0, 0.56, 0), '#FFD21F'], ...[-0.8, -0.27, 0.27, 0.8].map((z): Part => [new THREE.CylinderGeometry(0.104, 0.104, 0.24, 16).rotateX(Math.PI / 2).translate(0, 0.56, z), '#8A3FF0'])]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.25, envMapIntensity: 0.9 }))); });
        const on = activeOf(m, 'spring');
        const k = grow(n, 'spring', g, !!on, dt);
        const hit = s.ev.some((e) => e[1] === 'bar' && s.k - e[0] < 24 && Math.sign(e[2]) === -look);
        // the coils sit on the lowered goal: the yellow roll is the bar
        g.position.set(goal.position.x, 2.05 * goal.scale.y * 1, 0);
        g.scale.set(k, k * (hit && motion ? 1 + 0.35 * Math.sin(time * 40) : 1), k);
      }
      const other = s.men[n === 0 ? 1 : 0];
      if (has('rug')) {
        const on = activeOf(other, 'rug');
        const g = get(n, 'rug', (to) => to.add(mesh(rug())));
        const k = grow(n, 'rug', g, !!on, dt);
        g.position.set(ease(g.position.x, s.men[n === 0 ? 1 : 0].x + look * 0.25, on ? 30 : 4, dt), 0.03, 0.1);
        g.scale.set(Math.min(1, k), 1, Math.min(1, k));
        if (g.visible && motion) wave(g.children[0] as THREE.Mesh, (px) => Math.max(0, Math.sin(px * 5 - time * 22 * look)) * 0.1, 1);
      }
      if (has('echo')) {
        const on = activeOf(m, 'echo');
        const g = get(n, 'echo', (to) => { for (let i = 0; i < 3; i += 1) to.add(mesh(new THREE.TorusGeometry(1, 0.035, 6, 40), light)); });
        const k = grow(n, 'echo', g, !!on, dt);
        g.position.set(ball.x, ball.y, 0.1);
        // three rings close round the ball: when they touch it, the shot comes
        const t = on ? on[1] / 90 : 0;
        g.children.forEach((r, i) => { r.scale.setScalar(k * (0.36 + t * (0.45 + i * 0.4))); r.rotation.set(Math.sin(time * 2 + i) * 0.5, Math.cos(time * 1.7 + i) * 0.5, 0); });
      }
      if (has('hop')) {
        const on = activeOf(m, 'hop');
        const g = get(n, 'hop', (to) => { for (const i of [0, 1]) { const q = mesh(new THREE.TorusGeometry(0.2, 0.045, 6, 4).rotateZ(Math.PI / 4), new THREE.MeshBasicMaterial({ color: i ? '#FFD21F' : '#FF7A1A', transparent: true, opacity: 0.9, depthWrite: false })); to.add(q); } });
        const k = grow(n, 'hop', g, !!on, dt);
        // two chalk squares circle the boots: one for every jump that is left
        g.position.set(x, y + 0.14, 0.1);
        g.children.forEach((q, i) => { const a = time * 4 + i * Math.PI; q.visible = !on || on[2] > i; q.position.set(Math.cos(a) * 0.62, 0, Math.sin(a) * 0.5); q.rotation.set(-1.2, 0, a); q.scale.setScalar(k); });
      }
    },
  };
}
const UP = new THREE.Vector3(0, 1, 0);
const way = new THREE.Vector3();
