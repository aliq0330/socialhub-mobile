import * as THREE from 'three';

import { isGone } from '../../../kit/arena/party';
import type { AvatarCreatorConfig } from '@/features/avatar/public';

import { zoom as farther } from '../../../kit/arena/zoom';
import type { Input } from '../../../kit/arena/types';
import type { PartyScene } from '../../../kit/arena/useParty';
import { crewLooks } from '../../../kit/stage/crewLooks';
import { loadModel, loadPicture, packed } from '../../../kit/stage/assets';
import { createConfetti } from '../../../kit/stage/confetti';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { createShadows, disposeScene, spotTexture } from '../../../kit/stage/studio';
import { together } from '../../../kit/stage/together';
import { NEST, NOTHING, groundAt, nestEdge, nestMid, tileX, tileZ } from '../engine/course';
import { REST, TAIL, frontZ, marks, type Drake } from '../engine/drakes';
import { FLAG, TIME, type Happened, type View } from '../engine/sim';
import { DRAGONS, EGGS, GLASSES, LAVAS, RINGS, SECOND, SECOND_ELSE, pick } from '../skins';

import { createEgg } from './egg';
import { createDragon, type Dragon } from './dragon';
import { createFire } from './fire';
import { createFlight, type Flight } from './flight';
import { createBridge } from './glass';
import { createPeople, type Shown } from './people';
import { LAKE, loadVolcano } from './volcano';

/* eslint-disable @typescript-eslint/no-require-imports */
const DRAGON = packed('dragon', 'dragon.glb');
const HIDE = packed('dragon', 'dragon.jpg');
const DYE = packed('dragon', 'dragon_dye.jpg');

export interface DragonStyle {
  shake: boolean; motion: boolean; glass: string; dragon: string; lava: string; egg: string; ring: string;
  crew: readonly AvatarCreatorConfig[]; mine: number; rows: number;
}
/** Told to the words around the picture in every picture: what happened, and where the heads are (x, y in shares of the picture, 1 = to be seen). */
export interface Moment { v: View; seat: number; running: boolean; fresh: Happened[]; tags: number[] }
export interface DragonScene extends StageScene {
  finale(order: readonly number[]): void;
  /** The camera turns back behind the player. */
  straighten(): void;
  /** Degrees by which the camera stands turned, for the arrow on the screen. */
  turned(): number;
}
export const TAGS = 8;
const DANCES = ['Celebrate', 'Hip_hop', 'Victory', 'Samba', 'Excited', 'Twist', 'K_pop', 'Ymca']; // i18n-ignore: clip names

export async function buildDragon(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: DragonStyle, on: { frame(dt: number, mine: Input): PartyScene<View> | null; input(): Input; moment(m: Moment): void }): Promise<DragonScene> {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const { rows } = style;
  const lava = pick(LAVAS, style.lava);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(lava.air).multiplyScalar(0.4);
  const camera = new THREE.PerspectiveCamera(56, 1, 0.35, 130);
  const [volcano, root, picture, dye] = await Promise.all([loadVolcano(rows, lava, quality), loadModel(DRAGON), loadPicture(HIDE), loadPicture(DYE, { color: false })]);
  scene.add(volcano.group);
  // Lamps for who lives here; the rock brings its own light.
  scene.add(new THREE.HemisphereLight('#C6C2F0', new THREE.Color(lava.glow).lerp(new THREE.Color('#FFB080'), 0.35), 2.0));
  const key = new THREE.DirectionalLight('#FFE8D0', 2.1);
  key.position.set(-4, 9, 7);
  const rim = new THREE.DirectionalLight(new THREE.Color(lava.glow).lerp(new THREE.Color('#FFFFFF'), 0.25), 1.2);
  rim.position.set(3, -2, -7);
  scene.add(key, rim);

  const bridge = createBridge(rows, pick(GLASSES, style.glass), volcano.heat, quality, style.motion);
  scene.add(bridge.group);
  const people = createPeople(scene, crewLooks(style.crew, quality.detail), style.mine, quality, pick(RINGS, style.ring));
  const shadows = createShadows(TAGS + 2, 0.6);
  shadows.mesh.renderOrder = 2;
  scene.add(shadows.mesh);
  const spot = spotTexture(64, 1.5);

  /* ------------------------------------------------ the dragons */
  const coat = pick(DRAGONS, style.dragon);
  const beasts: { body: Dragon; flight: Flight }[] = [coat, style.dragon === 'night' ? SECOND_ELSE : SECOND].map((c, i) => {
    const body = createDragon({ root, picture, dye }, c, quality.detail);
    const fire = createFire(volcano.heat, quality);
    body.root.name = `dragon${i}`; // i18n-ignore: name for the store's photographs
    scene.add(body.root, fire.group);
    return { body, flight: createFlight(body, fire, i, rows) };
  });

  /* ------------------------------------------------ the golden egg */
  const shell = pick(EGGS, style.egg);
  const middle = nestMid(rows);
  const egg = createEgg(shell, lava.glow, quality.detail);
  egg.position.set(0, 1.18, middle);
  egg.name = 'egg'; // i18n-ignore: name for the store's photographs
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const halo = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map: spot, color: shell.glow, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.position.set(0, 0.05, middle); halo.scale.setScalar(6.4); halo.renderOrder = 2;
  scene.add(egg, halo);

  /* ------------------------------------------------ the tail's line, sparks, paper */
  const line = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map: spot, color: '#FF5A1E', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  line.renderOrder = 4; line.position.y = 0.05; line.scale.set(12, 1, 1.5);
  scene.add(line);
  const MANY = quality.detail < 1 ? 50 : 110;
  const sparks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: spot, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), MANY);
  sparks.frustumCulled = false;
  sparks.renderOrder = 7;
  const c = new THREE.Color();
  for (let i = 0; i < MANY; i += 1) sparks.setColorAt(i, c.set('#FFFFFF'));
  scene.add(sparks);
  const spark = Array.from({ length: MANY }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, span: 1, size: 0.1 }));
  let next = 0;
  let flying = 0;
  const burst = (n: number, x: number, y: number, z: number, power: number, size: number, tone: string) => {
    if (!style.motion) return;
    for (let i = 0; i < n; i += 1) { const a = Math.random() * 6.283; const h = Math.random(); Object.assign(spark[next]!, { x, y, z, vx: Math.cos(a) * h * power, vz: Math.sin(a) * h * power, vy: power * (0.35 + Math.random() * 0.8), life: 0.75, span: 0.75, size }); sparks.setColorAt(next, c.set(tone)); next = (next + 1) % MANY; }
    sparks.instanceColor!.needsUpdate = true;
    flying = 1;
  };
  const paper = createConfetti(['#FFD23F', '#FF7A2C', '#FF4D6A', '#FFF1D6', '#4CF0C8'], quality.detail < 1 ? 80 : 140);
  scene.add(paper.mesh);
  const o = new THREE.Object3D();
  const none = new THREE.Matrix4().makeScale(0, 0, 0);

  /* ------------------------------------------------ play */
  const seen = Array.from({ length: TAGS }, () => ({ x: 0, z: 0, y: 0, v: 0, lost: false, sunk: false, burnt: 0 }));
  const list: (Shown | null)[] = [];
  const tags: number[] = [];
  const light = new THREE.Color();
  let told = -1;
  let time = 0;
  let aspect = 1;
  let jolt = 0;
  let cut = true;
  let order: readonly number[] | null = null;
  let since = 0;
  let flash = 0;
  let turn = 0;
  let goal = 0;
  let tilt = 0;
  let drag: { x: number; y: number; turn: number; tilt: number } | null = null;
  const eye = new THREE.Vector3(0, 6, 14);
  const aim = new THREE.Vector3(0, 0.5, -4);
  const wantEye = new THREE.Vector3();
  const wantAim = new THREE.Vector3();
  const shot = new THREE.Vector3();
  /** From where the camera looks at the player who falls. */
  const from = new THREE.Vector3();
  let fell = false;

  const happened = (e: Happened, v: View) => {
    const [, kind, seat, x, z] = e;
    const p = seen[seat];
    if (kind === 'crack') burst(5, p?.x ?? x, 0.1, p?.z ?? z, 1.4, 0.12, '#FFD27A');
    else if (kind === 'break') burst(8, tileX(x), 0, tileZ(x), 2.2, 0.16, pick(GLASSES, style.glass).hot);
    else if (kind === 'proven') burst(6, x, 0.08, z, 1.2, 0.12, pick(GLASSES, style.glass).hot);
    else if (kind === 'burnt') { if (p) p.burnt = 1; burst(16, x, 0.8, z, 2.6, 0.26, '#FFA040'); if (style.shake && seat === v.me) jolt = 1; }
    else if (kind === 'hit' || kind === 'swept') { burst(12, x, 0.9, z, 2, 0.2, '#FFF0C8'); if (style.shake && seat === v.me) jolt = 0.8; }
    else if (kind === 'arrive') { if (style.motion) paper.burst(x, 1.6, z, 0.055, seat === v.me ? 5 : 3.4); }
    else if (kind === 'renew') bridge.wave();
    else if (kind === 'blow' && style.shake) jolt = Math.max(jolt, 0.55);
    else if (kind === 'roar' && style.shake) jolt = Math.max(jolt, 0.35);
    else if (kind === 'land' && seat === v.me) burst(3, x, 0.06, z, 0.9, 0.1, '#FFC080');
  };

  await together(people.first, people.all);
  return {
    scene, camera,
    resize(w, h) { aspect = w / Math.max(1, h); cut = true; },
    finale(l) { order = l; since = 0; if (style.motion) paper.burst(0, 2.6, middle + 2, 0.07, 6); },
    straighten() { goal = 0; tilt = 0; },
    turned: () => Math.round(THREE.MathUtils.radToDeg(turn)),
    grab: {
      start(at) { drag = { x: at.x, y: at.y, turn: goal, tilt }; return true; },
      move(at) { if (!drag) return; goal = drag.turn - (at.x - drag.x) * (aspect < 1 ? 1.5 : 2.4); tilt = THREE.MathUtils.clamp(drag.tilt - (at.y - drag.y) * 0.9, -0.55, 0.7); },
      end() { drag = null; goal = Math.atan2(Math.sin(goal), Math.cos(goal)); turn = Math.atan2(Math.sin(turn), Math.cos(turn)); if (Math.abs(goal - turn) > Math.PI) turn += Math.sign(goal - turn) * Math.PI * 2; },
    },
    update(dt) {
      time += dt;
      since += dt;
      // the stick means what the player sees: forward is away from the camera
      const [ix, iz, buttons] = on.input();
      const [cs, sn] = [Math.cos(turn), Math.sin(turn)];
      const f = on.frame(dt, turn === 0 ? [ix!, iz!, buttons!] : [Math.round(ix! * cs + iz! * sn), Math.round(-ix! * sn + iz! * cs), buttons!]);
      turn += (goal - turn) * (1 - Math.exp(-dt * 12));
      if (Math.abs(goal) < 1e-3 && Math.abs(turn) < 2e-3) turn = 0;
      (egg.material.uniforms.time as { value: number }).value = time;
      const high = THREE.MathUtils.clamp((aspect - 0.6) / 1.1, 0, 1);
      if (!f) {
        people.update(dt, time, [], light);
        for (const b of beasts) b.flight.update(dt, time, b === beasts[0] ? IDLE : null, high);
        volcano.update(time, 0); bridge.update(dt, time, '', () => 0);
        camera.position.set(Math.sin(time * 0.1) * 9, 6.4, 13); camera.lookAt(0, 0.5, -14); eye.copy(camera.position); aim.set(0, 0.5, -14);
        return true;
      }
      const v = f.v;
      const over = order !== null;
      const fresh = told < 0 ? [] : v.ev.filter((e) => e[0] > told);
      told = Math.max(told, v.ev.at(-1)?.[0] ?? 0, 0);
      for (const e of fresh) happened(e, v);

      /* ---- the dragons, their fire, the red on the glass */
      let burning = 0;
      const live: { d: Drake; soon: number }[] = [];
      beasts.forEach((b, i) => {
        const d = over ? (i === 0 ? IDLE : null) : (v.drakes[i] ?? null);
        burning = Math.max(burning, b.flight.update(dt, time, d, high));
        const soon = d ? b.flight.soon(d) : 0;
        if (d && soon > 0) live.push({ d, soon });
        const p = b.flight.at;
        const over_ = !!d && p.z < 6 && p.z > nestEdge(rows) - NEST.deep && Math.abs(p.x) < 6;
        if (over_) shadows.set(TAGS + i, p.x, 0.025, p.z, 2.6); else shadows.hide(TAGS + i);
      });
      flash += (burning - flash) * Math.min(1, dt * 9);
      const flicker = flash * (0.82 + Math.sin(time * 31) * 0.1 + Math.sin(time * 47) * 0.08);
      volcano.update(time, flicker);
      (egg.material.uniforms.flash as { value: number }).value = flicker;
      bridge.update(dt, time, v.glass, (tile) => { let w = 0; for (const l of live) if (marks(l.d, tile)) w = Math.max(w, l.soon); return w; });
      const sweep = over ? undefined : v.drakes.find((d) => d.kind === TAIL && d.t > d.warn * 0.35);
      line.material.opacity = sweep ? 0.95 : 0;
      line.visible = !!sweep;
      if (sweep) line.position.z = frontZ(TAIL, Math.max(0, sweep.t - sweep.warn), rows);
      halo.material.opacity = 0.5 + Math.sin(time * 1.8) * 0.08;

      /* ---- people */
      light.setRGB(1 + flicker * 0.5, 0.95 + flicker * 0.16, 0.92);
      for (let i = 0; i < TAGS; i += 1) {
        const p = seen[i]!;
        const m = v.men[i];
        let at = f.at[i] ?? null;
        if (!m || i >= style.crew.length || isGone(v, i)) { list[i] = null; shadows.hide(i); continue; }
        const own = i === v.me && v.own ? v.own : null;
        let clip: string | undefined;
        if (over) {
          const rank = order!.indexOf(i);
          const a = rank < 3 ? [0, 0.62, -0.62][rank]! : (rank - 3 - (order!.length - 4) / 2) * 0.34;
          const r = rank < 3 ? 1.75 : 2.9;
          at = [Math.sin(a) * r, middle + Math.cos(a) * r + (rank === 0 ? 0.35 : 0), a * 0.6];
          clip = rank < 3 ? DANCES[(i + rank) % DANCES.length] : rank % 2 ? 'Clap' : 'Idle'; // i18n-ignore: clip names
        } else if (v.ph === 'intro') clip = i % 3 === 1 ? 'Excited' : 'Idle'; // i18n-ignore: clip names
        if (!at) { list[i] = null; shadows.hide(i); continue; }
        const [x, z, r] = at;
        const flags = m.f;
        const lost = !over && (own ? own.out > 0 : (flags & FLAG.out) !== 0);
        // the height glides between the steps of the game like the place does
        p.y = over ? 0 : (at[3] ?? m.y);
        const moved = Math.hypot(x - p.x, z - p.z) / Math.max(dt, 1e-3);
        const quick = own && !over ? Math.hypot(own.vx, own.vz) : moved > 14 ? 0 : moved;
        p.v += (quick - p.v) * (1 - Math.exp(-dt * 12));
        p.lost = lost; p.x = x; p.z = z;
        p.burnt = lost ? p.burnt : Math.max(0, p.burnt - dt * 2);
        const air = !over && !lost && (own ? own.m === 2 : m.m === 2);
        const show = p.y > LAKE - 0.8;
        // into the lava: where it goes under, when it goes under
        if (lost && !p.sunk && p.y < LAKE + 0.6) { p.sunk = true; burst(18, x, LAKE + 0.3, z, 5.4, 0.8, lava.core); } else if (!lost) p.sunk = false;
        const flung = !over && ((own ? own.stun > 0 : (flags & FLAG.stun) !== 0) || (lost && p.burnt > 0.5));
        const push = !over && !lost && (own ? own.cp > TIME.pushAgain - 6 : (flags & FLAG.push) !== 0);
        const s = (list[i] ??= { x: 0, y: 0, z: 0, r: 0, speed: 0, air: false, lost: false, flung: false, push: false, burnt: 0, safe: false, full: false });
        Object.assign(s, { x, y: p.y, z, r, speed: over || v.ph === 'intro' ? 0 : p.v, air, lost, flung, push, burnt: p.burnt, safe: !over && style.motion && v.ph === 'play' && (own ? own.safe > 0 : (flags & FLAG.safe) !== 0), clip, full: over || (i === v.me && (farther() < 0.86 || lost)) });
        if (!show) list[i] = null;
        if (show && !lost && groundAt(x, z, rows) !== NOTHING) shadows.set(i, x, 0.022, z, 0.4 * Math.max(0.5, 1 - Math.max(0, p.y) * 0.35)); else shadows.hide(i);
      }
      people.update(dt, time, list, light);

      /* ---- the camera */
      const tall = Math.max(0, Math.min(1, (1.25 - aspect) / 0.75));
      let zoom = 50 + tall * 13;
      let speed = 9;
      const me = v.me >= 0 && seen[v.me] && v.men[v.me] ? seen[v.me]! : null;
      if (over) {
        const a = Math.sin(since * 0.22) * 0.5;
        wantAim.set(0, 1.0, middle + 1.2); wantEye.set(Math.sin(a) * (6.6 + tall * 1.6), 2.3, middle + 1.2 + Math.cos(a) * (6.6 + tall * 1.6)); speed = 2.4;
      } else if (v.ph === 'intro') {
        // from the egg back over the bridge to the own place
        const k = Math.min(1, (TIME.intro - v.t) / (TIME.intro * 0.82));
        const s = k * k * (3 - 2 * k);
        wantAim.set(0, 1 - s * 0.6, THREE.MathUtils.lerp(middle, (me?.z ?? 3) - 3.4, s)); wantEye.set(Math.sin(s * Math.PI) * 5, 3.2 + Math.sin(s * Math.PI) * 4.2 + s * 1.2, THREE.MathUtils.lerp(middle + 7.5, (me?.z ?? 3) + 6.4, s)); speed = 14;
        if (v.t > TIME.intro - 3) cut = true;
      } else {
        // a spectator follows who leads
        const lead = me ?? seen[v.order[0] ?? v.way.indexOf(Math.max(...v.way))] ?? seen[0]!;
        const size = farther();
        const reach = (6.0 + tall * 1.1) * size;
        const high = 3.7 * size + tall * 0.5 + tilt * 3.4;
        if (lead.lost) {
          // who falls is watched all the way down: the camera dives after them, close by and from the side, and stays above the lava
          const deep = Math.max(LAKE, lead.y);
          if (!fell) {
            fell = true;
            const [ox, oz] = [lead.x, lead.z - middle];
            const l = Math.hypot(ox, oz) || 1;
            // off the nest: from outside, away from its rock; between the glasses: along the gap, towards the middle
            if (lead.z < nestEdge(rows) + 0.2) from.set(ox / l, 0, oz / l); else from.set(lead.x > 0.3 ? -1 : lead.x < -0.3 ? 1 : v.k % 2 ? 1 : -1, 0, 0.3);
          }
          const near = 2.5 + tall * 0.5;
          wantAim.set(lead.x, deep + 0.75, lead.z);
          wantEye.set(lead.x + from.x * near, Math.max(LAKE + 2.4, deep + 2.0), lead.z + from.z * near);
          if (from.z === 0.3) wantEye.z = THREE.MathUtils.clamp(wantEye.z, nestEdge(rows) + 0.5, -0.5);
          zoom = 46 + tall * 8;
          speed = 8;
        } else {
          fell = false;
          const low = Math.max(0, lead.y) * 0.35;
          wantAim.set(lead.x * 0.86 - Math.sin(turn) * 2.7, 0.75 + low - tilt * 1.4, lead.z - Math.cos(turn) * 2.7);
          wantEye.set(lead.x * 0.86 + Math.sin(turn) * reach, high + low, lead.z + Math.cos(turn) * reach);
          // back at the start after a fall: a short ride, not a jump
          speed = eye.distanceTo(wantEye) > 7 ? 5 : 10;
        }
      }
      const k = cut || !style.motion ? 1 : 1 - Math.exp(-dt * speed);
      eye.lerp(wantEye, k); aim.lerp(wantAim, fell && !cut ? Math.max(k, 1 - Math.exp(-dt * 11)) : k);
      camera.fov = cut ? zoom : camera.fov + (zoom - camera.fov) * (1 - Math.exp(-dt * 6));
      cut = false;
      jolt = Math.max(0, jolt - dt * 2.4);
      const j = jolt * jolt * 0.13;
      camera.position.copy(eye).add(shot.set((Math.random() - 0.5) * j, (Math.random() - 0.5) * j, 0));
      camera.lookAt(aim);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();

      /* ---- sparks and paper */
      if (flying > 0) {
        let left = 0;
        spark.forEach((q, i) => {
          if (q.life <= 0) { sparks.setMatrixAt(i, none); return; }
          left += 1; q.life -= dt; q.vy -= 6 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
          o.position.set(q.x, q.y, q.z); o.quaternion.copy(camera.quaternion); o.scale.setScalar(Math.max(0, q.life / q.span) * q.size * 1.6); o.updateMatrix(); sparks.setMatrixAt(i, o.matrix);
        });
        sparks.instanceMatrix.needsUpdate = true;
        flying = left;
      }
      sparks.visible = flying > 0;
      paper.step(dt, 5);

      for (let i = 0; i < TAGS; i += 1) {
        const s = list[i];
        const p = seen[i]!;
        const t = i * 3;
        tags[t + 2] = 0;
        if (!s || p.lost || i === v.me || v.ph === 'intro' || over) continue;
        shot.set(s.x, s.y + 2.05, s.z).project(camera);
        if (shot.z > 1 || Math.abs(shot.x) > 1 || Math.abs(shot.y) > 1 || camera.position.distanceTo(o.position.set(s.x, s.y, s.z)) > 26) continue;
        tags[t] = shot.x * 0.5 + 0.5; tags[t + 1] = 0.5 - shot.y * 0.5; tags[t + 2] = 1;
      }
      on.moment({ v, seat: f.seat, running: f.running, fresh, tags: tags.slice() });
      return true;
    },
    lighten() { volcano.group.children.at(-1)!.visible = false; },
    dispose() { people.dispose(); for (const b of beasts) b.body.dispose(); bridge.dispose(); shadows.dispose(); spot.dispose(); volcano.dispose(); disposeScene(scene); },
  };
}
const IDLE: Drake = { kind: REST, a: 0, side: 1, t: 60, warn: 48 };
