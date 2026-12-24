import * as THREE from 'three';

import type { Input } from '../../../kit/arena/types';
import type { PartyScene } from '../../../kit/arena/useParty';
import { createConfetti } from '../../../kit/stage/confetti';
import { createSight } from '../../../kit/stage/sight';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { createShadows, disposeScene, spotTexture } from '../../../kit/stage/studio';
import { REACH, TIME, copyable, reachable, type Happened, type View } from '../engine/sim';
import { PLACE, clear } from '../engine/villa';
import { MARKS, PUFFS, SKIES, WAVES } from '../skins';

import { SIDE_COLORS, seenPeople, watched } from './hud';
import { loadPeople, type Figure, type Loop } from './people';
import { loadThings } from './things';
import { SIGHT_LINES, loadVilla, sharedOf } from './villa';

export interface HideStyle { camera: string; shake: boolean; marks: boolean; motion: boolean; puff: string; wave: string; mark: string; sky: string; /** The counter of the store one stands at in the fitting room: its goods show themselves again and again. */ trying: string }
export interface Moment { v: View; seat: number; running: boolean; fresh: Happened[]; /** Where I look from. */ at: readonly [number, number] }
export interface HideScene extends StageScene {
  /** The end: the winners dance in the garden, the others stand behind them. */
  finale(order: readonly number[], won: readonly number[]): void;
  /** Whom somebody who is out watches; +1 = the next friend. */
  next(by: number): void;
}

const DANCES: readonly Loop[] = ['Dance1', 'Dance2', 'Dance3']; // i18n-ignore: clip names
const SEATS = 8;
/** Where the winners dance. */
const STAGE = { x: 20.4, z: 19.2 };

export async function buildHideseek(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: HideStyle, on: { frame(dt: number, mine: Input): PartyScene<View> | null; input(): Input; moment(m: Moment): void }): Promise<HideScene> {
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const sky = SKIES[style.sky] ?? SKIES.noon!;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(sky.sky);
  const camera = new THREE.PerspectiveCamera(56, 1, 0.3, 70);
  const shared = sharedOf(sky.light);
  const sight = createSight(renderer, SIGHT_LINES, { span: 30, size: quality.detail < 1 ? 256 : 384 });
  shared.sight.value = sight.texture;
  shared.frame.value = sight.frame;
  const villa = await loadVilla(quality, shared);
  const [people, things] = await Promise.all([loadPeople(quality.detail < 1), loadThings(villa, shared)]);
  scene.add(villa.group, things.group);
  // only the people are lit by lamps; everything else brings its own light
  scene.add(new THREE.HemisphereLight('#FFFFFF', '#C9B79A', 2.1));
  const key = new THREE.DirectionalLight('#FFF4DC', 1.7);
  key.position.set(-4, 7, 3);
  scene.add(key);

  let weak = quality.detail < 1;
  const figures: Figure[] = [];
  const ghosts: Figure[] = [];
  const kinds: number[] = [];
  const shadows = createShadows(112, 0.5);
  scene.add(shadows.mesh);
  const spot = spotTexture(64, 1.4);
  const c = new THREE.Color();
  const light = new THREE.Color();
  const mood = new THREE.Color(sky.light);
  const o = new THREE.Object3D();
  const none = new THREE.Matrix4().makeScale(0, 0, 0);

  /* ------------------------------------------------ marks on the floor and in the air */
  const flat = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2);
  const paint = (color: string, opacity: number, test = true) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: test, toneMapped: false });
  const ringGeo = flat(new THREE.RingGeometry(0.35, 0.43, 40));
  const rings = Array.from({ length: SEATS }, (_, i) => { const m = new THREE.Mesh(ringGeo, paint(SIDE_COLORS[0], 0.9)); m.position.y = 0.03; m.renderOrder = 2; m.visible = false; m.name = `ring${i}`; scene.add(m); return m; });
  // an arrow over a friend who is a thing, and over myself: one always knows which one it is
  const tipGeo = new THREE.ConeGeometry(0.13, 0.2, 4).rotateX(Math.PI);
  const tips = Array.from({ length: SEATS }, () => { const m = new THREE.Mesh(tipGeo, paint(SIDE_COLORS[0], 0.95, false)); m.renderOrder = 41; m.visible = false; scene.add(m); return m; });
  const beamGeo = new THREE.CylinderGeometry(0.16, 0.34, 5, 14, 1, true).translate(0, 2.5, 0);
  // Whom the radar shows outside the picture: an arrow on the ground around the player points there.
  const arrow = new THREE.Shape([new THREE.Vector2(-0.34, 0), new THREE.Vector2(0, 0.62), new THREE.Vector2(0.34, 0), new THREE.Vector2(0, 0.16)]);
  const arrowGeo = new THREE.ShapeGeometry(arrow).rotateX(-Math.PI / 2);
  const arrows = Array.from({ length: SEATS }, (_, n) => { const m = new THREE.Mesh(arrowGeo, paint('#FF4B4B', 0, false)); m.renderOrder = 39; m.visible = false; m.name = `arrow${n}`; scene.add(m); return m; });
  const onScreen = new THREE.Vector3();
  const beams = Array.from({ length: SEATS }, () => { const m = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: '#FF2A2A', transparent: true, opacity: 0.24, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending })); m.renderOrder = 39; m.visible = false; scene.add(m); return m; });
  const target = new THREE.Mesh(flat(new THREE.RingGeometry(0.86, 1, 40)), paint('#FFE27A', 0.9));
  target.position.y = 0.032; target.renderOrder = 2; target.visible = false;
  scene.add(target);
  // rings that run outwards: radar and counter-attack
  const waveGeo = flat(new THREE.RingGeometry(0.86, 1, 64));
  const waves = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(waveGeo, paint('#FFFFFF', 0, false)); m.renderOrder = 38; m.visible = false; m.name = 'wave'; scene.add(m); return { m, age: 9, span: 1, size: 1, power: 0.9 }; });
  let nextWave = 0;
  const wave = (x: number, z: number, size: number, span: number, color: string, power = 0.9) => {
    const w = waves[nextWave % waves.length]!;
    nextWave += 1;
    w.age = 0; w.span = span; w.size = size; w.power = power;
    w.m.position.set(x, 0.06, z); w.m.material.color.set(color);
  };

  /* ------------------------------------------------ sparks, clouds, paper, stars around a dazed head */
  const quad = new THREE.PlaneGeometry(1, 1);
  const MANY = quality.detail < 1 ? 50 : 120;
  const pool = (blending: THREE.Blending, map: THREE.Texture, order: number) => {
    const mesh = new THREE.InstancedMesh(quad, new THREE.MeshBasicMaterial({ map, transparent: true, blending, depthWrite: false, toneMapped: false, ...(blending === THREE.NormalBlending ? { alphaMap: map } : null) }), MANY);
    mesh.frustumCulled = false; mesh.renderOrder = order;
    for (let i = 0; i < MANY; i += 1) { mesh.setMatrixAt(i, none); mesh.setColorAt(i, c.set('#FFFFFF')); }
    scene.add(mesh);
    const bits = Array.from({ length: MANY }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, fall: 0, life: 0, span: 1, size: 0.1, tone: '#FFFFFF' }));
    let next = 0;
    return {
      burst(n: number, x: number, y: number, z: number, power: number, size: number, tones: readonly string[], span = 0.7, fall = 5) {
        if (!style.motion && !style.trying) return; // in the fitting room they are what one came to see
        for (let i = 0; i < n; i += 1) {
          const a = Math.random() * 6.283;
          const h = Math.sqrt(Math.random());
          Object.assign(bits[next]!, { x, y, z, vx: Math.cos(a) * h * power, vz: Math.sin(a) * h * power, vy: power * (0.2 + Math.random() * 0.75), life: span * (0.7 + Math.random() * 0.3), span, size: size * (0.7 + Math.random() * 0.6), tone: tones[i % tones.length]!, fall });
          next = (next + 1) % MANY;
        }
      },
      step(dt: number, swell: boolean) {
        let any = false;
        for (let i = 0; i < MANY; i += 1) {
          const q = bits[i]!;
          if (q.life <= 0) continue;
          any = true;
          q.life -= dt;
          q.vy -= q.fall * dt;
          if (swell) { const f = Math.exp(-dt * 4); q.vx *= f; q.vy *= f; q.vz *= f; }
          q.x += q.vx * dt; q.y = Math.max(0.03, q.y + q.vy * dt); q.z += q.vz * dt;
          const k = Math.max(0, q.life / q.span);
          if (q.life <= 0) { mesh.setMatrixAt(i, none); continue; }
          o.position.set(q.x, q.y, q.z); o.quaternion.copy(camera.quaternion);
          o.scale.setScalar(Math.max(1e-4, q.size * (swell ? Math.sin(Math.min(1, (1 - k) * 2.2 + 0.25) * 1.5708) * Math.min(1, k * 2.4) : k)));
          o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
          mesh.setColorAt(i, swell ? c.set(q.tone) : c.set(q.tone).multiplyScalar(k));
        }
        mesh.visible = any;
        if (any) { mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
      },
    };
  };
  const puffPicture = spotTexture(64, 0.7);
  const sparks = pool(THREE.AdditiveBlending, spot, 6);
  const clouds = pool(THREE.NormalBlending, puffPicture, 7);
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i += 1) { const a = (i / 10) * Math.PI * 2; const r = i % 2 ? 0.45 : 1; if (i === 0) star.moveTo(Math.sin(a) * r, Math.cos(a) * r); else star.lineTo(Math.sin(a) * r, Math.cos(a) * r); }
  const stars = new THREE.InstancedMesh(new THREE.ShapeGeometry(star), new THREE.MeshBasicMaterial({ color: '#FFD23F', side: THREE.DoubleSide, toneMapped: false }), 16);
  stars.frustumCulled = false;
  scene.add(stars);
  const paper = createConfetti(['#2FE0A2', '#FFC93C', '#FF6FA8', '#5AC8FF', '#FFFFFF']);
  scene.add(paper.mesh);
  const puff = PUFFS[style.puff] ?? PUFFS.white!;
  const waveTone = WAVES[style.wave] ?? WAVES.sun!;
  const cloud = (x: number, z: number, mine: boolean) => { const tones = mine ? puff : PUFFS.white!; clouds.burst(weak ? 9 : 16, x, 0.45, z, 2.6, 0.75, tones, 0.62, -0.6); sparks.burst(8, x, 0.6, z, 2.6, 0.13, tones, 0.7, 3); };

  /* ------------------------------------------------ play */
  const before = Array.from({ length: SEATS }, () => ({ x: 0, z: 0, v: 0, rest: 0 }));
  const fallen: { x: number; z: number; r: number; age: number }[] = [];
  const ghostAt = Array.from({ length: SEATS }, () => ({ x: 0, z: 0, r: 0, on: 0 }));
  let told = -1;
  let time = 0;
  let picture = 0;
  let aspect = 1;
  let jolt = 0;
  let cut = true;
  let order: readonly number[] | null = null;
  let winners: readonly number[] = [];
  let since = 0;
  let turn = 0;
  let half = 0;
  let phase: View['ph'] | '' = '';
  let shade = 0;
  let sweep = 0;
  let display = 0;
  const eye = new THREE.Vector3(10, 14, 30);
  const aim = new THREE.Vector3(12, 0, 10);
  const wantEye = new THREE.Vector3();
  const wantAim = new THREE.Vector3();
  const shot = new THREE.Vector3();
  // the player's own turn of the camera: one finger on the free part of the picture
  const HOME = 0.86;
  const look = { yaw: 0, pitch: HOME, zoom: 1, y0: 0, p0: 0, z0: 1 };
  const orbit = {
    begin() { look.y0 = look.yaw; look.p0 = look.pitch; look.z0 = look.zoom; },
    drag(dx: number, dy: number) { look.yaw = look.y0 - dx * 4.2; look.pitch = Math.max(0.5, Math.min(1.25, look.p0 + dy * 1.8)); },
    pinch(s: number) { look.zoom = Math.max(0.72, Math.min(1.3, look.z0 / Math.max(0.2, s))); },
    step: () => false,
  } as unknown as NonNullable<StageScene['orbit']>;
  /** The stick points where the picture points. */
  const steer = (raw: Input): Input => {
    const [x = 0, z = 0, b = 0] = raw;
    const [s, k] = [Math.sin(look.yaw), Math.cos(look.yaw)];
    return [Math.max(-100, Math.min(100, Math.round(x * k + z * s))), Math.max(-100, Math.min(100, Math.round(z * k - x * s))), b];
  };

  const ensure = (girl: readonly number[]) => {
    girl.forEach((g, i) => {
      if (figures[i] && kinds[i] === g) return;
      if (figures[i]) scene.remove(figures[i]!.root, ghosts[i]!.root);
      figures[i] = people.make(g ? 'girl' : 'boy', i * 1.3);
      ghosts[i] = people.ghost(g ? 'girl' : 'boy', i * 0.7);
      figures[i]!.root.name = `seat${i}`;
      ghosts[i]!.root.visible = false;
      scene.add(figures[i]!.root, ghosts[i]!.root);
      kinds[i] = g;
    });
  };
  // One of each before the first picture, so that their shaders are ready (`Stage3D` draws everything once behind the loading screen).
  ensure([1, 0]);

  const happened = (e: Happened, v: View) => {
    const [, kind, seat, x, z, n] = e;
    const f = figures[seat];
    const mine = seat === v.me;
    if (kind === 'turn') cloud(x, z, mine);
    else if (kind === 'found') { cloud(x, z, mine); if (style.shake && (mine || n === v.me)) jolt = 0.45; }
    else if (kind === 'strike') {
      if (mine) cloud(x, z, true);
      f?.shot('Strike'); // i18n-ignore: clip names
      const tone = mine ? waveTone : WAVES.sun!;
      wave(x, z, REACH.strike, 0.5, tone); wave(x, z, REACH.strike * 0.7, 0.62, '#FFFFFF', 0.6);
      sparks.burst(22, x, 0.8, z, 5, 0.2, [tone, '#FFFFFF'], 0.6, 2);
    } else if (kind === 'stun') { sparks.burst(14, x, 1.5, z, 2.4, 0.18, ['#FFD23F', '#FFFFFF']); if (style.shake && mine) jolt = 0.9; }
    else if (kind === 'caught') {
      const p = before[seat]!;
      f?.shot('Caught'); // i18n-ignore: clip names
      fallen[seat] = { x, z, r: f?.root.rotation.y ?? 0, age: 0 };
      p.x = x; p.z = z;
      sparks.burst(24, x, 1, z, 3.2, 0.2, ['#FF6A6A', '#FFD23F', '#FFFFFF']);
      if (style.shake && (mine || n === v.me)) jolt = 0.9;
      if (n >= 0) figures[n]?.shot('Touch'); // i18n-ignore: clip names
    } else if (kind === 'tap') { f?.shot('Touch'); things.shake(n); sparks.burst(6, x, 0.6, z, 1.6, 0.12, ['#FFFFFF']); } // i18n-ignore: clip names
    else if (kind === 'swing') f?.shot('Touch'); // i18n-ignore: clip names
    else if (kind === 'radar') { sweep = 1; const tone = '#FF5A5A'; for (let i = 0; i < 3; i += 1) { wave(x, z, 9 + i * 4, 1.1 + i * 0.25, tone, 0.75); } }
    if (kind === 'found' && n >= 0) figures[n]?.shot('Touch'); // i18n-ignore: clip names
  };
  const lit = (f: Figure, x: number, z: number) => { villa.lightAt(x, z, light); f.light(light.setRGB(0.52 + light.r * 0.34, 0.52 + light.g * 0.34, 0.54 + light.b * 0.34).multiply(mood)); };

  return {
    scene, camera, orbit,
    resize(w, h) { aspect = w / Math.max(1, h); cut = true; },
    finale(list, won) { order = list; winners = won; since = 0; cut = true; if (style.motion) paper.burst(STAGE.x, 2.6, STAGE.z, 0.07, 6); },
    next(by) { turn += by; },
    update(dt) {
      time += dt; since += dt; picture += 1;
      shared.time.value = time;
      const f = on.frame(dt, steer(on.input()));
      if (!f) {
        for (const p of [...figures, ...ghosts]) p.root.visible = false;
        for (const m of [...rings, ...tips, ...beams]) m.visible = false;
        const a = time * 0.06;
        camera.fov = 46; camera.aspect = aspect; camera.updateProjectionMatrix();
        camera.position.set(12 + Math.sin(a) * 17, 13, 11 + Math.cos(a) * 17); camera.lookAt(12.5, 0, 10); eye.copy(camera.position); aim.set(12.5, 0, 10);
        shared.shade.value = 0; shared.focus.value.set(0, -50, 0);
        things.draw(time, null, style.motion, () => {});
        return true;
      }
      const v = f.v;
      ensure(v.girl);
      const over = order !== null;
      if (v.half !== half) { half = v.half; things.clear(); fallen.length = 0; for (const p of figures) p.up(); }
      if (v.ph !== phase) { phase = v.ph; since = over ? since : 0; if (v.ph === 'hide' || v.ph === 'meet') turn = 0; }
      const fresh = told < 0 ? [] : v.ev.filter((e) => e[0] > told);
      told = Math.max(told, v.ev.at(-1)?.[0] ?? 0, 0);
      for (const e of fresh) happened(e, v);

      const own = v.own;
      const hidesMe = v.me >= 0 && v.side[v.me] === 0;
      const playing = v.ph === 'hide' || v.ph === 'seek';
      const blind = !over && v.me >= 0 && !hidesMe && (v.ph === 'hide' || (v.ph === 'meet' && v.t < TIME.meet * 0.55));
      const who = over ? -1 : own ? v.me : watched(v, turn);
      const at = who >= 0 ? f.at[who] ?? null : null;
      const [lx, lz] = at ? [at[0], at[1]] : fallen[v.me] ? [fallen[v.me]!.x, fallen[v.me]!.z] : [aim.x, aim.z];

      /* ---- people */
      let shades = 0;
      let dizzy = 0;
      const weakStep = weak && picture % 2 === 0;
      for (let i = 0; i < SEATS; i += 1) {
        const p = figures[i]!;
        const ring = rings[i]!;
        const tip = tips[i]!;
        const q = before[i]!;
        const m = v.men[i] ?? null;
        let place = f.at[i] ?? null;
        let loop: Loop = 'Idle'; // i18n-ignore: clip names
        let fade = 1;
        if (over) {
          const won = winners.length === 0 || winners.includes(i);
          const group = order!.filter((s) => (winners.length === 0 || winners.includes(s)) === won);
          const n = group.indexOf(i);
          const wide = won ? 1.15 : 0.95;
          place = [STAGE.x + (n - (group.length - 1) / 2) * wide, STAGE.z + (won ? 0.9 + (n % 2) * 0.35 : -1.2), 0];
          loop = won ? DANCES[(i + (n === 0 ? 0 : 1)) % 3]! : 'Sad'; // i18n-ignore: clip names
          p.up();
        } else if (fallen[i] && v.dead[i]) {
          const d = fallen[i]!;
          d.age += dt;
          place = [d.x, d.z, d.r];
          fade = Math.max(0, Math.min(1, (3 - d.age) / 0.8));
        } else if (!m || (v.dead[i] && !over)) place = null;
        if (style.trying && i !== v.me) place = null; // the fitting room is for one
        const form = over || !place || fallen[i] ? -1 : i === v.me && own ? own.form : (m?.form ?? -1);
        if (!place || fade <= 0) { p.root.visible = false; ring.visible = tip.visible = false; things.noPerson(i); q.v = 0; continue; }
        const [x, z, r] = place;
        if (form >= 0) things.person(i, form, x, z, r, dt); else things.noPerson(i);
        const moved = Math.hypot(x - q.x, z - q.z) / Math.max(dt, 1e-3);
        const real = i === v.me && own && !over ? Math.hypot(own.vx, own.vz) : moved > 12 ? 0 : moved;
        q.v += (real - q.v) * Math.min(1, dt * 12);
        q.x = x; q.z = z;
        const side = v.side[i]!;
        const friend = v.me < 0 || side === v.side[v.me];
        const state = i === v.me && own ? own.m : (m?.m ?? 0);
        p.root.visible = form < 0;
        if (form < 0) {
          p.root.position.set(x, 0, z);
          p.root.rotation.y = r;
          lit(p, x, z);
          p.fade(fade);
          const fleeing = side === 0 && v.ph === 'seek';
          if (!over && !fallen[i]) loop = state === 3 ? 'Dizzy' : q.v > 0.5 ? (q.v > 2.6 ? 'Run' : 'Flee') : v.ph === 'hide' && side === 1 ? 'Count' : v.ph === 'end' || v.ph === 'swap' ? ((v.won === 0) === (side === 0) ? 'Cheer' : 'Sad') : fleeing ? 'Alert' : 'Idle'; // i18n-ignore: clip names
          q.rest += dt;
          if (!weakStep || i === v.me) { p.update(loop, q.v, q.rest); q.rest = 0; }
          if (shades < 112) { shadows.set(shades, x, 0.02, z, 0.4); shades += 1; }
          if (state === 3) for (let k = 0; k < 4 && dizzy < 16; k += 1) {
            const a = time * 5 + k * 1.571;
            o.position.set(x + Math.cos(a) * 0.32, 1.86 + Math.sin(time * 7 + k) * 0.04, z + Math.sin(a) * 0.32); o.quaternion.copy(camera.quaternion); o.scale.setScalar(0.09); o.updateMatrix(); stars.setMatrixAt(dizzy, o.matrix); dizzy += 1;
          }
        } else q.rest = 0;
        const mine = i === v.me;
        ring.visible = !over && fade === 1 && (style.marks || mine) && friend;
        ring.position.x = x; ring.position.z = z;
        ring.scale.setScalar((form >= 0 ? 1.15 : 1) * (mine ? 1.12 + (style.motion ? Math.sin(time * 4) * 0.05 : 0) : 0.92));
        ring.material.opacity = mine ? 1 : 0.6;
        ring.material.color.set((mine ? MARKS[style.mark] : null) ?? SIDE_COLORS[side]);
        tip.visible = ring.visible && form >= 0 && !blind;
        tip.position.set(x, (mine ? 1.75 : 1.6) + (style.motion ? Math.sin(time * 3.4 + i) * 0.08 : 0), z);
        tip.rotation.y = time * 1.6;
        tip.scale.setScalar(mine ? 1 : 0.7);
        tip.material.color.copy(ring.material.color);
      }
      stars.count = dizzy; stars.visible = dizzy > 0;
      if (dizzy) stars.instanceMatrix.needsUpdate = true;

      if (at && !over && (style.trying === 'puff' || style.trying === 'wave') && (display -= dt) < 0) {
        if (style.trying === 'puff') { display = 0.1; clouds.burst(3, lx + (Math.random() - 0.5) * 0.7, 0.45, lz, 1.7, 0.8, puff, 0.75, -0.6); sparks.burst(2, lx, 0.6, lz, 2.6, 0.14, puff, 0.7, 3); }
        else { display = 0.3; wave(lx, lz, REACH.strike, 1.1, waveTone); sparks.burst(6, lx, 0.8, lz, 4, 0.2, [waveTone, '#FFFFFF'], 0.6, 2); }
      }

      /* ---- the radar: red through everything */
      sweep = Math.max(0, sweep - dt * 0.5);
      for (let i = 0; i < SEATS; i += 1) {
        const g = ghostAt[i]!;
        const r = over ? undefined : v.red.find((x) => x[0] === i);
        g.on += ((r ? 1 : 0) - g.on) * Math.min(1, dt * 7);
        if (r) { const far = Math.hypot(r[1] - g.x, r[2] - g.z) > 2; const k = far ? 1 : Math.min(1, dt * 13); g.x += (r[1] - g.x) * k; g.z += (r[2] - g.z) * k; g.r = r[3]; }
        const show = g.on > 0.03;
        const p = ghosts[i]!;
        p.root.visible = beams[i]!.visible = show;
        arrows[i]!.visible = false;
        if (!show) continue;
        p.root.position.set(g.x, 0, g.z); p.root.rotation.y = g.r;
        p.fade(g.on * (0.62 + Math.sin(time * 9) * 0.16));
        p.update('Idle', 0, dt); // i18n-ignore: clip names
        beams[i]!.position.set(g.x, 0, g.z); beams[i]!.material.opacity = g.on * 0.26;
        onScreen.set(g.x, 0.9, g.z).project(camera);
        if (!at || (onScreen.z < 1 && Math.abs(onScreen.x) < 0.96 && Math.abs(onScreen.y) < 0.96)) continue;
        const way = Math.atan2(-(g.x - lx), -(g.z - lz));
        const out = 1.25 + (style.motion ? Math.sin(time * 9) * 0.08 : 0);
        arrows[i]!.visible = true; arrows[i]!.position.set(lx - Math.sin(way) * out, 0.06, lz - Math.cos(way) * out); arrows[i]!.rotation.y = way; arrows[i]!.material.opacity = g.on * 0.95;
      }

      /* ---- things */
      const looks = v.me >= 0 && !hidesMe && v.ph === 'seek' && at ? (x: number, z: number) => Math.hypot(x - lx, z - lz) < 1.2 || (clear(lx, lz, x, z) && clear(lx, lz, x + 0.2, z) && clear(lx, lz, x, z + 0.2)) : null;
      if (blind) things.clear(); else things.told(v.things, dt, looks);
      const thing = own && playing && !blind && own.cm === 0 && own.stun === 0 ? (hidesMe ? copyable(own, v.things) : (() => { const r = reachable(own, v.things, seenPeople(v)); return r?.at ?? null; })()) : null;
      const prey = own && !hidesMe && v.ph === 'seek' ? reachable(own, [], seenPeople(v)) : null;
      things.draw(time, thing?.[0] ?? null, style.motion, (x, z, r) => { if (shades < 112) { shadows.set(shades, x, 0.018, z, r); shades += 1; } });
      for (let i = shades; i < 112; i += 1) shadows.hide(i);
      const m = prey ? v.men[prey.seat] : null;
      target.visible = !!thing || !!m;
      if (m) { target.position.x = m.x; target.position.z = m.z; target.scale.setScalar(0.55); target.material.color.set('#FF5A5A'); }
      else if (thing) { target.position.x = thing[2]; target.position.z = thing[3]; target.scale.setScalar(0.5 + (style.motion ? Math.sin(time * 6) * 0.03 : 0)); target.material.color.set(hidesMe ? '#FFE27A' : '#FFFFFF'); }

      /* ---- rings that run outwards, sparks, paper */
      for (const w of waves) {
        w.age += dt;
        const k = w.age / w.span;
        w.m.visible = k < 1;
        if (k >= 1) continue;
        w.m.scale.setScalar(Math.max(0.05, (1 - (1 - k) ** 2) * w.size)); w.m.material.opacity = (1 - k) * w.power;
      }
      sparks.step(dt, false);
      clouds.step(dt, true);
      paper.step(dt, 3.4);

      /* ---- camera: raised behind the player, wide, turned by the player's finger */
      const tall = Math.max(0, Math.min(1, (1.25 - aspect) / 0.8));
      let speed = 9;
      let lens = 54 + tall * 10;
      if (over) { const a = Math.sin(since * 0.3) * 0.4; const d = 5.2 + tall * 3.4; wantAim.set(STAGE.x, 0.95 - tall * 0.2, STAGE.z + 0.4); wantEye.set(STAGE.x + Math.sin(a) * d, 2 + tall * 0.9, STAGE.z + 0.4 + Math.cos(a) * d); speed = 3; lens = 46; }
      else if (v.ph === 'meet' && v.t > TIME.meet * 0.55) { const k = 1 - (v.t / TIME.meet - 0.55) / 0.45; const a = 0.5 - k * 0.45; wantAim.set(12.5, 0, 9.5 + tall); const d = 17 + tall * 13 - k * 3; wantEye.set(12.5 + Math.sin(a) * d, 13 + tall * 9, 10 + Math.cos(a) * d); speed = 4; lens = 50; }
      else if (v.ph === 'end' || v.ph === 'swap') {
        // what was it? one after the other of those who were never found
        const left = v.side.flatMap((s, i) => (s === 0 && !v.dead[i] && f.at[i] ? [i] : []));
        const show = left.length > 0 ? f.at[left[Math.floor(since / 1.6) % left.length]!]! : ([lx, lz, 0] as const);
        const a = 0.5 + since * 0.18;
        const d = 3.6 + tall * 1.8;
        wantAim.set(show[0], 0.6, show[1]); wantEye.set(show[0] + Math.sin(a) * d, 3.1 + tall, show[1] + Math.cos(a) * d); speed = 4.5; lens = 50;
      } else if (blind) { const d = 3.1 + tall * 1.2; const a = Math.sin(time * 0.4) * 0.3; wantAim.set(lx, 1.05, lz); wantEye.set(lx + Math.sin(a + Math.PI) * d, 1.7, lz + Math.cos(a + Math.PI) * d); speed = 4; lens = 48; }
      else {
        const zoom = (style.camera === 'near' ? 0.82 : style.camera === 'far' ? 1.2 : 1) * look.zoom;
        const d = (7.4 + tall * 1.7) * zoom;
        const [x, z] = [Math.max(1.5, Math.min(PLACE.w - 1.5, lx)), Math.max(1, Math.min(PLACE.h - 1, lz))];
        // upright, the thumbs lie on the lower third: the player stands a little higher in the picture
        const low = tall * 1.05;
        const [s, k] = [Math.sin(look.yaw), Math.cos(look.yaw)];
        wantAim.set(x + s * low, 0.55, z + k * low);
        wantEye.set(x + s * (low + Math.cos(look.pitch) * d), 0.55 + Math.sin(look.pitch) * d, z + k * (low + Math.cos(look.pitch) * d));
      }
      const k = cut || !style.motion ? 1 : 1 - Math.exp(-dt * speed);
      eye.lerp(wantEye, k); aim.lerp(wantAim, k);
      camera.fov += (lens - camera.fov) * k;
      camera.aspect = aspect;
      cut = false;
      jolt = Math.max(0, jolt - dt * 2.4);
      const j = jolt * jolt * 0.2;
      camera.position.copy(eye).add(shot.set((Math.random() - 0.5) * j, (Math.random() - 0.5) * j, 0));
      camera.lookAt(aim);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();

      /* ---- what I can see */
      const wants = over || !at || !playing ? 0 : hidesMe || v.me < 0 ? (v.ph === 'hide' ? 0.25 : 0.7) : 1;
      shade += (wants - shade) * Math.min(1, dt * 4);
      shared.shade.value = shade;
      if (at && playing) sight.update(lx, lz, 20, 0);
      if (at && playing && !blind) shared.focus.value.set(lx, 0.75, lz); else shared.focus.value.set(0, -50, 0);
      on.moment({ v, seat: f.seat, running: f.running, fresh, at: [lx, lz] });
      return true;
    },
    lighten() { weak = true; },
    dispose() { people.dispose(); things.dispose(); villa.dispose(); sight.dispose(); shadows.dispose(); spot.dispose(); puffPicture.dispose(); disposeScene(scene); },
  };
}
