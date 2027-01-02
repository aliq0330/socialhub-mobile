import * as THREE from 'three';

import { isGone } from '../../../kit/arena/party';
import type { AvatarCreatorConfig } from '@/features/avatar/public';

import type { PartyScene } from '../../../kit/arena/useParty';
import type { Input } from '../../../kit/arena/types';
import { putColor, putMatrix } from '../../../kit/stage/instances';
import { crewLooks } from '../../../kit/stage/crewLooks';
import { createConfetti } from '../../../kit/stage/confetti';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { zoom } from '../../../kit/arena/zoom';
import { createShadows, disposeScene, spotTexture } from '../../../kit/stage/studio';
import { inSteps, together } from '../../../kit/stage/together';
import { worldAt } from '../engine/places';
import { trail, warmWays } from '../engine/world';
import { FLAG, REACH, TIME, spotOf, usable, ventNear, type Happened, type View } from '../engine/sim';

import { createCrew, type Shown } from './crew';
import { goalOf } from './hud';
import { createFloods, createPrints, createSeals, createTableHolo } from './props';
import { loadShip } from './ship';
import { linesOf, createSight } from './sight';
import { createBackdrop, createPod, createWeather } from './space';

export interface StarshipStyle {
  /** Light and screens of the ship, ice, ring, colours of space: from the game's store. */
  light: string; screens: string; ice: string; space: readonly [string, string]; pod: readonly [string, string]; trail: readonly [string, string]; holo: string | null; table: { kind: number; tones: readonly [string, string] };
  /** Number of the place (`engine/places.ts`). */
  place: number;
  /** The row of lights on the floor to the next job. */
  guide: boolean; shake: boolean; motion: boolean;
  crew: readonly AvatarCreatorConfig[]; mine: number;
}
export interface Moment {
  v: View; seat: number; running: boolean; fresh: Happened[];
  /** Places of the names over the heads: x, y (0..1 of the picture) and 1 = shown, for every seat. */
  tags: number[];
}
export interface StarshipScene extends StageScene {
  /** The share of the picture (0..1) that words cover now, below and on the right: the camera looks past them. */
  cover(bottom: number, right: number): void;
}

/** Far below the ship: there the pod flies, and there the winners stand. */
const DEEP = -80;
const DANCES = ['Macarena', 'Shuffle', 'K_pop', 'Hip_hop', 'Celebrate', 'Victory', 'Samba', 'Twist'] as const; // i18n-ignore: clip names
const WAITS = ['Idle', 'Relaxed', 'Hands_on_hips', 'Idle', 'Relaxed', 'Think', 'Idle', 'Hands_on_hips'] as const; // i18n-ignore: clip names

export async function buildStarship(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: StarshipStyle, on: { frame(dt: number, mine: Input): PartyScene<View> | null; input(): Input; moment(m: Moment): void }): Promise<StarshipScene> {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const world = worldAt(style.place);
  const { table: TABLE, vents: VENTS, valves: VALVES } = world;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#02040A');
  const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 160);
  const ship = await loadShip(quality, style.place, { light: style.light, screens: style.screens });
  scene.add(ship.group);
  const sight = createSight(renderer, linesOf(world));
  const space = createBackdrop(style.place, style.space, quality.detail);
  scene.add(space.mesh);
  // only people and the pod are lit by lamps; the ship brings its own light
  scene.add(new THREE.HemisphereLight('#F2F6FF', '#6A7488', 1.75));
  const key = new THREE.DirectionalLight('#FFFFFF', 1.7);
  key.position.set(-3, 7, 4);
  scene.add(key);

  const seats = style.crew.length;
  const crew = createCrew(scene, crewLooks(style.crew, quality.detail), style.mine, quality, { ice: style.ice, holo: style.holo });
  await together(crew.first, Promise.all([crew.all, inSteps(warmWays(world))]));
  const shadows = createShadows(seats, 0.6);
  scene.add(shadows.mesh);
  const spot = spotTexture(64, 1.5);
  const weather = createWeather(style.place, world, quality.detail);
  const prints = world.open ? createPrints() : null;
  const floods = world.floods ? createFloods(world) : null;
  const seals = createSeals(VENTS);
  const emblem = createTableHolo(style.table, TABLE);
  for (const m of [weather?.mesh, prints?.mesh, floods?.group, seals.mesh, emblem.mesh]) if (m) scene.add(m);
  const o = new THREE.Object3D();
  const c = new THREE.Color();

  /* ------------------------------------------------ marks: the own jobs, what is broken, the way there, what can be used */
  const additive = (tone: string, opacity = 1) => new THREE.MeshBasicMaterial({ color: tone, transparent: true, opacity, depthWrite: false, toneMapped: false });
  const MARKS = 12;
  const gem = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.17).scale(0.8, 1.25, 0.8), additive('#FFFFFF', 0.95), MARKS);
  gem.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: spot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), MARKS);
  const DOTS = 16;
  const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.09, 14).rotateX(-Math.PI / 2), additive('#FFFFFF', 0.85), DOTS);
  const use = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 40).rotateX(-Math.PI / 2), additive('#FFFFFF', 0.9));
  const shaft = VENTS.map((v) => { const m = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.6, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2), additive('#FF4D5E', 0.9)); m.position.set(v.x, 0.06, v.z); m.visible = false; scene.add(m); return m; });
  for (const m of [gem, pool, dots, use]) { m.frustumCulled = false; m.renderOrder = 3; scene.add(m); }
  gem.renderOrder = 8;
  const none = new THREE.Matrix4().makeScale(0, 0, 0);
  let way: [number, number][] = [];
  let wayIn = 0;

  /* ------------------------------------------------ sparks, paper, pod, the winners' platform */
  const MANY = quality.detail < 1 ? 50 : 110;
  const sparks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: spot, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), MANY);
  sparks.frustumCulled = false;
  sparks.renderOrder = 9;
  scene.add(sparks);
  const spark = Array.from({ length: MANY }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, span: 1, size: 0.1, fall: 4, tone: '#FFFFFF' }));
  let next = 0;
  const burst = (n: number, x: number, y: number, z: number, power: number, size: number, tone: string, fall = 4) => {
    if (!style.motion) return;
    for (let i = 0; i < n; i += 1) { const a = Math.random() * 6.283; const h = Math.random(); Object.assign(spark[next]!, { x, y, z, vx: Math.cos(a) * h * power, vz: Math.sin(a) * h * power, vy: power * (0.25 + Math.random() * 0.8), life: 0.9, span: 0.9, size: size * (0.6 + Math.random() * 0.8), fall, tone }); next = (next + 1) % MANY; }
  };
  const paper = createConfetti(['#3D8BFF', '#FFC93C', '#38D66B', '#FFFFFF', '#FF7AC6']);
  scene.add(paper.mesh);
  const pod = createPod(style.pod, style.trail, style.place === 2);
  pod.group.visible = false;
  scene.add(pod.group);
  const stand = new THREE.Group();
  { const top = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.3, 0.34, 56), new THREE.MeshStandardMaterial({ color: '#39404F', roughness: 0.35, metalness: 0.55 })); top.position.y = -0.17;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(3.58, 0.045, 8, 72).rotateX(Math.PI / 2), additive('#59D8FF')); const inner = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.02, 6, 72).rotateX(Math.PI / 2), additive('#59D8FF', 0.8)); inner.position.y = 0.01;
    stand.add(top, rim, inner); stand.position.set(0, DEEP, 0); stand.visible = false; scene.add(stand); }
  const rims = stand.children.slice(1) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[];

  /* ------------------------------------------------ play */
  const before = style.crew.map(() => ({ x: 0, z: 0, v: 0 }));
  const lights = style.crew.map(() => new THREE.Color(1, 1, 1));
  const wave = style.crew.map(() => ({ clip: '', until: 0 }));
  let told = -1;
  let time = 0;
  let aspect = 1;
  let jolt = 0;
  let cut = true;
  let hidden = 0;
  let covered = 0;
  let beside = 0;
  let aside = 0;
  let reach = 6;
  let phase = '';
  let since = 0;
  let party = false;
  let blinked = 0;
  const eye = new THREE.Vector3(18, 24, 34);
  const aim = new THREE.Vector3(18, 0, 11);
  const wantEye = new THREE.Vector3();
  const wantAim = new THREE.Vector3();
  const shot = new THREE.Vector3();
  const lens = { fov: 42, want: 42 };

  const happened = (e: Happened, v: View) => {
    const [, kind, seat, x, z, n] = e;
    if (kind === 'freeze') { burst(34, x, 1.1, z, 3.2, 0.26, style.ice, 2.4); if (style.shake && (seat === v.me || n === v.me)) jolt = 0.8; }
    else if (kind === 'blink') blinked = 0.5;
    else if (kind === 'seal') burst(24, x, 0.2, z, 2.4, 0.2, '#FFD27A', 3);
    else if (kind === 'flood') for (const f of world.floods?.[n - 1] ? [world.floods[n - 1]!] : []) for (let i = 0; i < 3; i += 1) burst(14, (f.x0 + f.x1) / 2, 0.3, f.z0 + 0.8 + i * 1.7, 2.6, 0.45, '#9FE4FF', 5);
    else if (kind === 'vent') burst(16, x, 0.1, z, 1.5, 0.42, '#7F93AD', -0.4);
    else if (kind === 'job') burst(20, x, 1.2, z, 2, 0.16, '#7DFFB0', 1.5);
    else if (kind === 'cooled') for (const q of VALVES) burst(26, q.x + 0.3, 0.8, q.z, 2.2, 0.5, '#BFE9FF', -0.6);
    else if (kind === 'found' || kind === 'alarm') { if (style.shake) jolt = 0.6; }
    else if (kind === 'voted') wave[seat] = { clip: 'Hands_on_hips', until: time + 1.6 }; // i18n-ignore: clip name
  };

  return {
    scene, camera,
    resize(w, h) { aspect = w / Math.max(1, h); cut = true; },
    cover(bottom, right) { covered = bottom; beside = right; },
    update(dt) {
      time += dt;
      const f = on.frame(dt, on.input());
      const still = style.motion ? time : 0;
      if (!f) {
        // not here yet: around the whole ship
        const a = still * 0.09;
        ship.group.visible = true; pod.group.visible = stand.visible = false;
        crew.update(dt, time, [], []);
        for (const m of [gem, pool, dots, use]) m.visible = false;
        for (let i = 0; i < seats; i += 1) shadows.hide(i);
        const d = 32 * Math.max(1, 1.05 / aspect);
        camera.position.set(18 + Math.sin(a) * d * 0.55, d * 0.72, 11.5 + Math.cos(a) * d * 0.55); camera.lookAt(18, 0, 11.5);
        camera.fov = 42; camera.clearViewOffset(); camera.updateProjectionMatrix();
        eye.copy(camera.position); aim.set(18, 0, 11.5);
        sight.update(18, 11, 1, 0);
        ship.update(dt, time, { shut: 0, dark: 0, alarm: 0, drift: 0, valves: 0, scan: false, all: true }, sight, style.motion);
        prints?.update([], 0); floods?.update(dt, still, 0, 0, sight); seals.update(0); emblem.update(still, 1, sight, 1); weather?.update(still, 18, 11.5, false);
        space.update(still, aspect, eye.x, eye.z, 1, [0.62, 0.62, 0.42]);
        return true;
      }
      const v = f.v;
      if (v.ph !== phase) { if ((phase === 'eject') !== (v.ph === 'eject') || (v.ph === 'end') || (phase === 'intro' && !cut)) cut = v.ph !== 'play' || phase !== 'intro'; phase = v.ph; since = 0; }
      since += dt;
      const fresh = told < 0 ? [] : v.ev.filter((e) => e[0] > told);
      told = Math.max(told, v.ev.at(-1)?.[0] ?? 0, 0);
      for (const e of fresh) happened(e, v);

      const own = v.own;
      const over = v.ph === 'end' || v.ph === 'over';
      const table = v.ph === 'talk' || v.ph === 'vote' || v.ph === 'count';
      const play = v.ph === 'play';
      const deep = over || v.ph === 'eject';
      const me = v.me >= 0 ? f.at[v.me] ?? null : null;
      const flies = v.sight > 50;
      const looks: readonly [number, number] = me ? [me[0], me[1]] : [18, 11];

      /* ---- everybody */
      const men: (Shown | null)[] = [];
      const ghosts: (Shown | null)[] = [];
      const winners = over ? v.men.flatMap((_, i) => ((v.sides?.[i] ?? 0) === v.won && !isGone(v, i) ? [i] : [])) : [];
      const others = over ? v.men.flatMap((_, i) => (winners.includes(i) || isGone(v, i) ? [] : [i])) : [];
      for (let i = 0; i < seats; i += 1) {
        men[i] = ghosts[i] = null;
        if (isGone(v, i)) continue;
        const light = lights[i]!;
        if (over) {
          const w = winners.indexOf(i);
          if (w >= 0) {
            const row = winners.length > 4 && w >= Math.ceil(winners.length / 2) ? 1 : 0;
            const many = winners.length > 4 ? (row ? Math.floor(winners.length / 2) : Math.ceil(winners.length / 2)) : winners.length;
            const j = row ? w - Math.ceil(winners.length / 2) : w;
            men[i] = { x: (j - (many - 1) / 2) * 1.12 + (row ? 0.16 : -0.16), y: DEEP, z: row ? -0.95 : 0.8, r: 0, speed: 0, as: 'man', clip: v.won === 1 ? (w % 2 ? 'Laugh' : 'Victory') : DANCES[w % DANCES.length], light: light.setRGB(1.05, 1.06, 1.12), seen: 1 }; // i18n-ignore: clip names
          } else if (v.won === 1) {
            // the traitors laugh among those they caught
            const j = others.indexOf(i);
            const a = Math.PI + (j - (others.length - 1) / 2) * (2.5 / Math.max(3, others.length));
            men[i] = { x: Math.sin(a) * 2.55, y: DEEP, z: Math.cos(a) * 1.9 + 0.2, r: a + Math.PI, speed: 0, as: 'man', clip: 'Cry', light: light.setRGB(0.4, 0.5, 0.75), seen: 1 }; // i18n-ignore: clip name
          } else { const j = others.indexOf(i); men[i] = { x: (j ? -1 : 1) * 2.7, y: DEEP, z: -1.0, r: j ? 0.5 : -0.5, speed: 0, as: 'man', clip: 'Cry', light: light.setRGB(0.95, 0.34, 0.3), seen: 1 }; } // i18n-ignore: clip name
          continue;
        }
        const at = f.at[i];
        const m = v.men[i] ?? null;
        const mine = i === v.me;
        const bits = m?.f ?? 0;
        const ghost = mine ? own?.ghost === 1 : (bits & FLAG.ghost) !== 0;
        const q = before[i]!;
        if (v.ph === 'eject') { if (i === v.leaves) men[i] = { x: 0, y: 0, z: 0, r: 0, speed: 0, as: 'man', clip: 'Wave', light: light.setRGB(1, 1, 1.08), seen: 1 }; continue; } // i18n-ignore: clip name
        const ice = v.ice.find((k) => k.seat === i);
        if (ice) men[i] = { x: ice.x, z: ice.z, r: ice.r, speed: 0, as: 'ice', light: ship.lightAt(ice.x, ice.z, light), seen: 1 };
        if (!at || (mine ? (own?.vent ?? -1) >= 0 : (bits & FLAG.vent) !== 0)) { q.v = 0; continue; }
        const [x, z, r] = at;
        const moved = Math.hypot(x - q.x, z - q.z) / Math.max(dt, 1e-3);
        const real = mine && own ? Math.hypot(own.vx, own.vz) : moved > 12 ? 0 : moved;
        q.v += (real - q.v) * Math.min(1, dt * 12);
        q.x = x; q.z = z;
        const far = me && !mine && !flies && play ? Math.hypot(x - me[0], z - me[1]) : 0;
        const lift = v.drift > 0 && style.place === 0 && play && !ghost ? 0.22 + Math.sin(still * 1.7 + i) * 0.12 : 0;
        const talks = table && v.said.some((k) => k[1] === i && v.k - k[0] < 50);
        const clip = table ? (wave[i]!.until > time ? wave[i]!.clip : talks ? 'Salute' : WAITS[i % 8]) // i18n-ignore: clip names
          : v.ph === 'intro' ? (mine ? 'Relaxed' : WAITS[i % 8]) // i18n-ignore: clip name
          : play && q.v < 0.25 && (bits & FLAG.busy || (mine && (own?.at ?? -1) >= 0)) ? 'Think' : undefined; // i18n-ignore: clip name
        const shown: Shown = { x, y: lift, z, r, speed: q.v, as: 'man', clip, light: ghost ? light : ship.lightAt(x, z, light), seen: far > 0 ? Math.max(0.1, Math.min(1, (reach + 0.2 - far) / 1.1)) : 1 };
        if (ghost) { shown.y = 0; ghosts[i] = shown; } else men[i] = shown;
      }
      if (v.ph === 'eject') {
        // the pod leaves: past the camera, out to the stars
        const u = Math.min(1, since / (TIME.eject / 30));
        const p = pod.group;
        p.visible = v.leaves >= 0;
        const go = u * u * 26 + u * 2;
        p.position.set(Math.sin(u * 1.3) * 2.6 * u, DEEP + u * 6.5, -go);
        p.rotation.set(-0.12 - u * 0.5, Math.sin(still * 0.9) * 0.18, Math.sin(still * 1.1) * 0.07, 'YXZ');
        pod.update(still);
        const s = men[v.leaves];
        if (s) { shot.set(0, 0.12, 0.05).applyEuler(p.rotation).add(p.position); s.x = shot.x; s.y = shot.y; s.z = shot.z; s.r = p.rotation.y; }
      } else pod.group.visible = false;
      stand.visible = over;
      if (over) for (const m of rims) m.material.color.set(v.won === 1 ? '#FF3B3B' : '#59D8FF');
      ship.group.visible = !deep;
      crew.close(table || deep || v.ph === 'intro');
      crew.update(dt, time, men, ghosts);
      for (let i = 0; i < seats; i += 1) { const s = men[i]; if (s && v.ph !== 'eject') shadows.set(i, s.x, (s.y && s.y < -1 ? s.y : 0) + 0.018, s.z, 0.46, s.y && s.y > 0 ? s.y : 0); else shadows.hide(i); }
      if (over && !party) { party = true; if (style.motion && v.won === 0) paper.burst(0, DEEP + 3.4, 0.8, 0.07, 5); }

      /* ---- what is where */
      const busy = play && !!own;
      const broken = v.melt > 0 ? VALVES : v.dark > 0 ? [world.light] : [];
      const alive = own?.out === 0;
      let n = 0;
      if (busy) {
        const put = (x: number, z: number, tone: string, quick: number) => {
          if (n >= MARKS) return;
          o.position.set(x, 1.95 + Math.sin(still * quick + x) * 0.09, z); o.rotation.set(0, still * 2, 0); o.scale.setScalar(1); o.updateMatrix(); putMatrix(gem, n, o.matrix); putColor(gem, n, c.set(tone));
          o.position.y = 0.03; o.rotation.set(0, 0, 0); o.scale.setScalar(0.9 + Math.sin(still * quick) * 0.08); o.updateMatrix(); putMatrix(pool, n, o.matrix); putColor(pool, n, c.multiplyScalar(0.55)); n += 1;
        };
        if (alive) for (const b of broken) put(b.x + Math.sin(b.r) * 0.45, b.z + Math.cos(b.r) * 0.45, '#FF4D4D', 7);
        for (const j of v.jobs) if (!j.done) { const s = spotOf(world, j.at)!; put(s.x + Math.sin(s.r) * 0.35, s.z + Math.cos(s.r) * 0.35, own!.role === 1 ? '#9FB4CC' : '#FFD84A', 2.4); }
      }
      for (let i = n; i < MARKS; i += 1) { putMatrix(gem, i, none); putMatrix(pool, i, none); }
      gem.visible = pool.visible = n > 0;
      const goal = busy && style.guide && me && own!.at < 0 ? goalOf(v, me[0], me[1]) : null;
      wayIn -= dt;
      if (!goal || !me) way = []; else if (wayIn <= 0) { wayIn = 0.18; way = trail(world.ways(v.flood), me[0], me[1], goal.x, goal.z, DOTS); }
      dots.visible = way.length > 1;
      if (dots.visible) {
        for (let i = 0; i < DOTS; i += 1) {
          const p = way[i];
          if (!p) { putMatrix(dots, i, none); continue; }
          const k = 0.75 + 0.45 * Math.max(0, Math.sin(still * 5 - i * 0.8));
          o.position.set(p[0], 0.03, p[1]); o.rotation.set(0, 0, 0); o.scale.setScalar(k * (1 - i / DOTS) + 0.1); o.updateMatrix(); putMatrix(dots, i, o.matrix); putColor(dots, i, c.set(goal!.red ? '#FF6A5A' : '#FFD84A'));
        }
      }
      const at = busy && own!.vent < 0 && own!.at < 0 ? usable(world, own!, v.jobs, v, own!.role, own!.out) : -1;
      const spotNow = at >= 0 ? spotOf(world, at) : null;
      use.visible = !!spotNow;
      if (spotNow) { use.position.set(spotNow.x + Math.sin(spotNow.r) * 0.35, 0.04, spotNow.z + Math.cos(spotNow.r) * 0.35); use.scale.setScalar(1 + Math.sin(still * 6) * 0.06); }
      const knows = busy && alive && (own!.role === 1 || own!.skill === 1);
      const close = knows ? ventNear(world, own!, own!.role === 1 ? undefined : REACH.seal) : -1;
      shaft.forEach((m, i) => { m.visible = knows && !(v.sealed & (1 << i)) && (own!.vent >= 0 ? VENTS[i]!.net === VENTS[own!.vent]!.net : true); m.material.opacity = i === own?.vent || i === close ? 0.65 + Math.sin(still * 7) * 0.3 : 0.4; });

      /* ---- sparks and paper */
      for (let i = 0; i < MANY; i += 1) {
        const q = spark[i]!;
        if (q.life <= 0) { putMatrix(sparks, i, none); continue; }
        q.life -= dt; q.vy -= q.fall * dt; q.x += q.vx * dt; q.y = Math.max(0.03, q.y + q.vy * dt); q.z += q.vz * dt;
        const k = Math.max(0, q.life / q.span);
        o.position.set(q.x, q.y, q.z); o.quaternion.copy(camera.quaternion); o.scale.setScalar(Math.max(1e-4, q.size * (0.4 + k * 0.6))); o.updateMatrix(); putMatrix(sparks, i, o.matrix); putColor(sparks, i, c.set(q.tone).multiplyScalar(k));
      }
      paper.step(dt, 3.4);

      /* ---- camera */
      const tall = Math.max(0, Math.min(1, (1.3 - aspect) / 0.85));
      let speed = 6;
      lens.want = 42;
      if (over) { const a = Math.sin(since * 0.3) * 0.3; const d = 6.4 + tall * 5.2; wantAim.set(0, DEEP + 0.9, 0); wantEye.set(Math.sin(a) * d, DEEP + 2.5 + tall * 1.5, Math.cos(a) * d); speed = 2.5; }
      else if (v.ph === 'eject') { wantAim.set(0, DEEP + 1.1 + since * 0.5, -since); wantEye.set(1.5 - since * 0.1, DEEP + 1.7, 5.4 + tall * 2.6); speed = 3; }
      else if (table) {
        const a = Math.sin(still * 0.16) * 0.22;
        const d = 6.3 + tall * 5.0;
        wantAim.set(TABLE.x, 0.75, TABLE.z + 0.1);
        wantEye.set(TABLE.x + Math.sin(a) * d, 3.9 + tall * 6.4, TABLE.z + Math.cos(a) * d); speed = 3.2;
      } else if (v.ph === 'intro' && me && v.t > TIME.intro * 0.3) {
        // one's own face first, from the middle of the table
        const [dx, dz] = [me[0] - TABLE.x, me[1] - TABLE.z]; const l = Math.hypot(dx, dz) || 1;
        const turn = Math.sin(since * 0.5) * 0.25;
        const [nx, nz] = [-dx / l, -dz / l];
        const [rx, rz] = [nx * Math.cos(turn) - nz * Math.sin(turn), nx * Math.sin(turn) + nz * Math.cos(turn)];
        const d = 1.95 + tall * 0.55;
        wantAim.set(me[0], 1.24 + tall * 0.12, me[1]); wantEye.set(me[0] + rx * d, 1.62, me[1] + rz * d); speed = 4;
      } else {
        // upright the width decides: about eight metres of the ship; on its side the height does
        const d = Math.max(9.7, 7.4 / (2 * Math.tan((42 * Math.PI) / 360) * aspect)) * zoom() * (flies ? 1.15 : 1);
        const x = Math.max(2, Math.min(34, looks[0])); const z = Math.max(1, Math.min(22, looks[1]));
        const down = 0.95;
        wantAim.set(x, 0.5, z + tall * 0.9); wantEye.set(x, 0.5 + Math.sin(down) * d, z + tall * 0.9 + Math.cos(down) * d); speed = v.ph === 'intro' ? 2.4 : 9;
      }
      const k = cut || !style.motion ? 1 : 1 - Math.exp(-dt * speed);
      eye.lerp(wantEye, k); aim.lerp(wantAim, k);
      hidden += ((table || over || v.ph === 'intro' ? covered : 0) - hidden) * (cut ? 1 : Math.min(1, dt * 5));
      aside += ((table || over || v.ph === 'intro' ? beside : 0) - aside) * (cut ? 1 : Math.min(1, dt * 5));
      cut = false;
      jolt = Math.max(0, jolt - dt * 2.4);
      // under the ice and under water the floor itself trembles
      const quake = v.drift > 0 && play && style.place === 2 && style.shake && style.motion ? 0.022 + 0.02 * Math.sin(time * 7) : 0;
      const j = jolt * jolt * 0.22 + quake;
      camera.position.copy(eye).add(shot.set((Math.random() - 0.5) * j, (Math.random() - 0.5) * j, 0));
      camera.lookAt(aim);
      camera.fov = lens.want;
      // the middle of the picture is the middle of what the words leave free
      camera.aspect = aspect;
      if (hidden > 0.01 || aside > 0.01) camera.setViewOffset(1000 * aspect, 1000, aside * 500 * aspect, hidden * 500, 1000 * aspect, 1000); else camera.clearViewOffset();
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();

      /* ---- the ship and what can be seen of it */
      const want = flies ? 30 : v.sight;
      reach += (want - reach) * Math.min(1, dt * 4);
      if (!deep) {
        sight.update(looks[0], looks[1], Math.min(reach, 20), v.shut);
        ship.clear(play && me && !flies ? shot.set(me[0], 1.1, me[1]) : null, eye);
        blinked = Math.max(0, blinked - dt);
        prints?.update(v.prints, v.k); floods?.update(dt, still, v.flood, v.wet, sight); seals.update(v.sealed); emblem.update(still, table ? 1 : 0.45, sight, flies || !play ? 1 : 0);
        ship.update(dt, time, { shut: v.shut, dark: v.dark > 0 || v.blink > 0 || blinked > 0 ? 1 : 0, alarm: v.melt > 0 ? 1 : 0, drift: v.drift > 0 ? 1 : 0, valves: v.valves, scan: v.men.some((m) => m && m.f & FLAG.scan), all: flies || !play }, sight, style.motion);
      }
      for (const m of [prints?.mesh, floods?.group, seals.mesh, emblem.mesh]) if (m) m.visible = !deep;
      if (weather) { weather.mesh.visible = !deep; weather.update(still, aim.x, aim.z, v.blink > 0); }
      space.update(still, aspect, eye.x, eye.z, v.ph === 'eject' ? 1 + since * 0.4 : 1, deep ? [-0.35, 0.3 + (over ? 0.25 : 0), 0.5] : [2.2, 0.6, 0.5]);

      const tags: number[] = [];
      for (let i = 0; i < seats; i += 1) {
        const s = ghosts[i] ?? (men[i]?.as === 'man' ? men[i] : null);
        if (!s || v.ph === 'eject' || (v.ph === 'intro' && v.t > TIME.intro * 0.3)) { tags.push(0, 0, 0); continue; }
        shot.set(s.x, (s.y ?? 0) + (table || over ? 2.02 : 2.15), s.z).project(camera);
        tags.push((shot.x + 1) / 2, (1 - shot.y) / 2, s.seen > 0.5 && Math.abs(shot.x) < 1.1 && Math.abs(shot.y) < 1.1 ? 1 : 0);
      }
      on.moment({ v, seat: f.seat, running: f.running, fresh, tags });
      return true;
    },
    lighten() { ship.lighten(); },
    dispose() { crew.dispose(); ship.dispose(); sight.dispose(); shadows.dispose(); spot.dispose(); weather?.dispose(); disposeScene(scene); },
  };
}
