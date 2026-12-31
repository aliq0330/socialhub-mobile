import * as THREE from 'three';

import { isGone } from '../../../kit/arena/party';
import type { AvatarCreatorConfig } from '@/features/avatar/public';

import { zoom } from '../../../kit/arena/zoom';
import type { Input } from '../../../kit/arena/types';
import type { PartyScene } from '../../../kit/arena/useParty';
import { createConfetti } from '../../../kit/stage/confetti';
import { createFx } from '../../../kit/stage/fx';
import { ease } from '../../../kit/stage/soft';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { canShine, type FinishLook } from '../../../kit/stage/ultra';
import { disposeScene } from '../../../kit/stage/studio';
import { ALONE_WAIT_MS, MOST_WAIT_MS, inSteps, together } from '../../../kit/stage/together';
import { warmBots } from '../engine/bot';
import { AIRS, DAYS, FLAG, HZ, JEWEL, M, REACH, TIME, type Air, type Day, type Happened, type Move, type View } from '../engine/sim';
import { DEN, JAIL, JAIL_DOOR, PLACES, blocked, clear, floorAt, reach } from '../engine/town';
import { TRUCK, beside } from '../engine/truck';
import { SIDES, readLook, type Worn } from '../skins';

import { lead } from './hud';
import { createLife } from './life';
import type { Look } from './look';
import { createMarks } from './marks';
import { createPeople, type Shown } from './people';
import { createThings } from './things';
import { loadTown } from './town';
import { createTruck } from './truck';
import { createWeather } from './weather';

export type Fitting = 'jersey' | 'cap' | 'sack' | 'smoke' | 'wave' | 'ring';
export interface CopsStyle {
  crew: readonly AvatarCreatorConfig[]; mine: number;
  ring: string | null;
  /** The arrow on the ground, small arrows at wires and drains; shaking; movement of the picture; prints and rings on the ground. */
  guide: boolean; shake: boolean; motion: boolean; prints: boolean;
  day: Day; air: Air;
  /** A match on this phone alone: nobody waits for it, and its computer players think here. */
  alone?: boolean;
  /** The store's fitting room: this good is shown from near, nobody plays. */
  show?: Fitting | null;
}
export interface Moment {
  v: View; seat: number; fresh: Happened[];
  /** Names over the heads: x, y (0..1 of the picture), 1 = shown. */
  tags: number[];
  /** On the map: x, z, direction, 1 = shown (2 = marked), for every seat, and last for the truck. */
  map: number[];
  speed: number; thunder: boolean; flutter: number;
}
const CELL = new THREE.Color(0.42, 0.33, 0.25);
const STAGE = { x: 0, z: 1.7 } as const;
const DANCES = ['Victory', 'Shuffle', 'Celebrate', 'Hip_hop', 'Macarena', 'Samba', 'Twist', 'K_pop'] as const; // i18n-ignore: clip names
/** How "Ultra" ends every picture. */
const ULTRA: FinishLook = { glow: 0.22, from: 2.2, shadows: [-0.001, 0.0008, 0.005], lights: [1.02, 1.0, 0.975], saturation: 1.03, corners: 0.22, grain: 0.01, contact: 0.55 };
/** Is this seat a thief? In the last round too. */
const cop = (v: View, i: number): boolean => v.side[i] === 1;

export async function buildCopsrobbers(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number; ultra?: boolean }, style: CopsStyle, look: Look, on: { frame(dt: number, mine: Input): PartyScene<View> | null; input(): Input; moment(m: Moment): void; /** What everybody wears (`lookOf`), by seat; may come late. */ looks(): readonly string[] }): Promise<StageScene> {
  const weak = quality.detail < 0.7;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.12, 420);
  const worn: Worn[] = style.crew.map((_, i) => readLook(on.looks()[i]));
  const heard: (string | undefined)[] = style.crew.map((_, i) => on.looks()[i]);
  const ultra = !!quality.ultra && canShine(renderer);
  const place = loadTown(quality, style.day, style.air, ultra ? renderer : null);
  const people = createPeople(scene, style.crew, worn, style.mine, quality, ultra ? place.then((t) => t.fine, () => null) : null);
  const dressed = () => { const now = on.looks(); for (let i = 0; i < worn.length; i += 1) if (now[i] !== heard[i]) { heard[i] = now[i]; worn[i] = readLook(now[i]); people.wear(i, worn[i]!); } };
  const town = await place;
  const { fine } = town;
  scene.add(town.group);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = town.exposure * (fine ? 0.92 : 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const { night } = town.look;
  // the street brings its own light; these two are for people, birds and gold, and every body is dyed by the light of its place
  const hemi = new THREE.HemisphereLight('#FFFFFF', '#8C8278', 2.3);
  const key = new THREE.DirectionalLight('#FFFFFF', 1.5);
  key.position.set(town.sun.dir[0], town.sun.dir[1], town.sun.dir[2]).multiplyScalar(40);
  scene.add(hemi, key);
  const marks = createMarks({ color: new THREE.Vector3(...town.look.haze), thick: town.look.thick }, style.crew.length);
  scene.add(marks.mesh);
  const life = createLife(town.look, style.air, quality.detail, town.lightAt, town.sun.tone);
  scene.add(life.group);
  const weather = createWeather(style.day, style.air, quality.detail, night);
  if (weather.mesh) scene.add(weather.mesh);
  const things = createThings({ fill: '#FFC533', bell: '#FF3B3B' }, !!fine);
  scene.add(things.group);
  const truck = createTruck(!!night, fine);
  scene.add(truck.group);
  const truckTone = new THREE.Color(1, 1, 1);
  const fx = createFx(weak ? 130 : 260);
  scene.add(fx.group);
  const paper = createConfetti(['#FF9A2E', '#3D86FF', '#FFC533', '#FFFFFF', '#FF5D9E'], weak ? 90 : 200);
  scene.add(paper.mesh);
  // the ways of the computer's players, a few milliseconds at a time
  await together(people.first, style.alone ? Promise.all([people.all, inSteps(warmBots())]) : people.all, style.alone ? ALONE_WAIT_MS : MOST_WAIT_MS);

  /* ------------------------------------------------ my ring, the arrow, rings that run over the ground */
  const flat = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2);
  const paint = (color: string, opacity: number, test = true) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: test, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  const ring = new THREE.Mesh(flat(new THREE.RingGeometry(0.42, 0.5, 40)), paint('#FFFFFF', 0.95)); ring.renderOrder = 3; ring.visible = false;
  const arrowShape = new THREE.Shape([new THREE.Vector2(-0.26, 0), new THREE.Vector2(0, 0.46), new THREE.Vector2(0.26, 0), new THREE.Vector2(0, 0.13)]);
  const arrow = new THREE.Mesh(flat(new THREE.ShapeGeometry(arrowShape)), paint('#FFC533', 0.95, false)); arrow.renderOrder = 39; arrow.visible = false;
  scene.add(ring, arrow);
  const waveGeo = flat(new THREE.RingGeometry(0.93, 1, 72));
  const waves = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(waveGeo, paint('#FFFFFF', 0, false)); m.renderOrder = 38; m.visible = false; scene.add(m); return { m, age: 9, span: 1, size: 1, power: 1 }; });
  let nextWave = 0;
  const wave = (x: number, y: number, z: number, size: number, span: number, color: string, power = 0.85) => { const w = waves[nextWave]!; nextWave = (nextWave + 1) % waves.length; w.m.position.set(x, y + 0.06, z); w.m.material.color.set(color); Object.assign(w, { age: 0, span, size, power }); };
  // marked thieves are seen through the houses: a red drop over each of them
  const pinGeo = new THREE.OctahedronGeometry(0.17, 0).scale(1, 1.5, 1);
  const pins = style.crew.map(() => { const m = new THREE.Mesh(pinGeo, paint('#FF3B4E', 0.95, false)); m.renderOrder = 40; m.visible = false; scene.add(m); return m; });

  const tones = style.crew.map(() => new THREE.Color(1, 1, 1));
  const [sr, sg, sb] = town.sun.tone;
  /** The light on somebody: the sky of the place and as much sun as reaches it. */
  const lit = (x: number, z: number, y: number, out: THREE.Color): number => { const s = town.lightAt(x, z, y, out); if (fine) return s; out.r = out.r * 0.9 + sr * s * 0.42; out.g = out.g * 0.9 + sg * s * 0.42; out.b = out.b * 0.9 + sb * s * 0.42; const low = night ? 0.13 : 0.2; out.r = Math.max(low, out.r); out.g = Math.max(low, out.g); out.b = Math.max(low * 1.1, out.b); return s; };
  const flatSun = Math.hypot(town.sun.dir[0], town.sun.dir[2]);
  const shade = { a: Math.atan2(-town.sun.dir[0], -town.sun.dir[2]), long: Math.min(3.3, (1.8 * flatSun) / Math.max(0.2, town.sun.dir[1])), k: fine ? 0 : town.look.sun * (night ? 0.5 : 1) };

  const eye = new THREE.Vector3(20, 14, 16);
  const aim = new THREE.Vector3(0, 1, 0);
  const wantEye = new THREE.Vector3();
  const wantAim = new THREE.Vector3();
  const shot = new THREE.Vector3();
  const before = style.crew.map(() => ({ x: 0, z: 0, y: 0, v: 0, step: 0, foot: 1, air: 0 }));
  const men: (Shown | null)[] = style.crew.map(() => null);
  const feet: [number, number, number][] = style.crew.map(() => [0, -99, 0]);
  const map: number[] = [];
  let told = -1;
  let time = 0;
  let since = 0;
  let aspect = 1;
  let phase = '';
  let half = 0;
  let cut = true;
  let jolt = 0;
  let away = 5;
  let tall = 1.6;
  let fov = 60;
  let party = false;
  let puff = 0;
  let punch = 0;
  let lighter = false;

  const happened = (e: Happened, v: View) => {
    const [, kind, seat, x, z, n, y] = e;
    const mine = seat === v.me && seat >= 0;
    const w = worn[seat];
    if (kind === 'caught') {
      fx.burst(x, y + 1.1, z, '#FFE08A', weak ? 10 : 20, 6, 0.34, 0.6, { fall: 7, bright: 1.5 }); fx.wave(x, y + 1, z, '#7FB2FF', 2.6, 0.4); wave(x, y, z, 3, 0.45, '#FFFFFF');
      if (mine || n === v.me) { jolt = 0.9; punch = 1; }
    } else if (kind === 'smoke') { people.hand(seat, 'Throw'); fx.burst(x, y + 0.8, z, w?.smoke[1] ?? '#FFFFFF', weak ? 12 : 26, 7, 1.7, 1.1, { solid: 0.9, grow: 1.6, drag: 3.4 }); } // i18n-ignore: clip name
    else if (kind === 'whistle') { people.hand(seat, 'Whistle'); const c = w?.wave ?? ['#3D7BFF', '#FF3B4E']; wave(x, y, z, REACH.whistle, 0.9, c[0]); wave(x, y, z, REACH.whistle * 0.8, 1.05, c[1]); wave(x, y, z, REACH.whistle * 0.55, 1.2, c[0], 0.6); } // i18n-ignore: clip name
    else if (kind === 'alarm') { const p = PLACES[n]!; fx.burst(p.x, 1, p.z, '#FFC533', weak ? 8 : 18, 5, 0.3, 0.7, { fall: 8, bright: 1.6 }); wave(p.x, 0.12, p.z, 9, 0.9, '#FF3B3B'); }
    else if (kind === 'pick' || kind === 'back') fx.burst(x, y + 0.5, z, '#FFD75E', 7, 3.2, 0.24, 0.45, { bright: 1.5 });
    else if (kind === 'gem') { fx.burst(x, y + 1, z, '#7DEBFF', weak ? 14 : 30, 7, 0.4, 0.9, { bright: 1.6 }); wave(x, y, z, 10, 0.9, '#39D7FF'); if (mine) punch = 1; }
    else if (kind === 'gemhere') { wave(x, 0, z, 16, 1.4, '#39D7FF'); fx.burst(x, 1, z, '#39D7FF', weak ? 14 : 30, 8, 0.5, 1, { bright: 1.5 }); }
    else if (kind === 'fizz') { fx.burst(x, y + 0.7, z, '#FF9A3C', 14, 4.5, 0.26, 0.6, { fall: 4, bright: 1.3 }); fx.burst(x, y + 0.7, z, '#FFFFFF', 8, 3, 0.2, 0.6, { bright: 1.1 }); }
    else if (kind === 'home') { people.hand(seat, 'Throw'); const c = truck.now; fx.burst(c.x - Math.sin(c.r) * 0.9, c.y + 1.4, c.z - Math.cos(c.r) * 0.9, '#FFC533', weak ? 12 : 24, 6, 0.32, 0.8, { fall: 7, bright: 1.6 }); wave(c.x, c.y, c.z, 5, 0.7, '#FFC533'); if (mine) punch = 0.7; } // i18n-ignore: clip name
    else if (kind === 'owed') { people.hand(seat, 'Throw'); fx.burst(x, y + 1.2, z, '#7FB2FF', 10, 4, 0.28, 0.6, { fall: 7, bright: 1.4 }); } // i18n-ignore: clip name
    else if (kind === 'horn') wave(x, 0, z, TRUCK.guard, 0.5, '#FF9A2E');
    else if (kind === 'gas') { wave(x, 0, z, TRUCK.guard + 1, 0.7, '#A6C95A'); fx.burst(x, 0.7, z, cloudy.set('#C2CB9A').convertLinearToSRGB().clone(), weak ? 14 : 30, 8, 1.5, 1.2, { solid: 0.9, grow: 1.6, drag: 3.2 }); if (v.own?.side === 1 && v.own.slow === 3) jolt = 0.6; }
    else if (kind === 'free') { wave(JAIL_DOOR.x, 0.12, JAIL_DOOR.z, 8, 0.9, '#8CFF6A'); fx.burst(JAIL_DOOR.x + 0.8, 1.2, JAIL_DOOR.z, '#8CFF6A', weak ? 14 : 30, 8, 0.4, 0.8, { bright: 1.4 }); if (mine) punch = 1; }
    else if (kind === 'gang') { wave(JAIL_DOOR.x, 0.12, JAIL_DOOR.z, 14, 1.2, '#7FB2FF'); fx.burst(JAIL_DOOR.x, 2, JAIL_DOOR.z, '#7FB2FF', weak ? 18 : 40, 10, 0.5, 1, { bright: 1.5 }); }
  };

  /** Prints in the snow, rings in the rain, dust in the sun, each time a foot comes down. */
  const step = (i: number, s: Shown, dt: number) => {
    const q = before[i]!;
    const grounded = s.m === M.run || s.m === M.slide;
    if (!grounded || s.speed < 1.2 || s.jail) return;
    q.step += s.speed * dt;
    const stride = s.m === M.slide ? 0.3 : 0.55 + s.speed * 0.13;
    if (q.step < stride) return;
    q.step = 0; q.foot = -q.foot;
    const side = q.foot * 0.11; const [x, z] = [s.x + Math.cos(s.r) * side, s.z - Math.sin(s.r) * side];
    if (style.prints && style.air === 'snow' && s.x > DEN.x) marks.foot(x, s.y, z, s.r);
    else if (style.prints && style.air === 'rain') { marks.ripple(x, s.y, z, 0.75); if (!weak && s.seen === 2) fx.burst(x, s.y + 0.06, z, '#B9CDE6', 2, 1.6, 0.09, 0.3, { fall: 6, solid: 0.3, bright: 0.7 }); }
    else if (s.seen === 2 && s.speed > 5.4 && !weak) fx.bit(x, s.y + 0.12, z, -Math.sin(s.r) * 0.6, 0.5, -Math.cos(s.r) * 0.6, dusty, 0.42, 0.5, { solid: 0.22, grow: 1.1, bright: 0.7 });
    if (s.m === M.slide) fx.bit(x, s.y + 0.15, z, -Math.sin(s.r), 0.8, -Math.cos(s.r), dusty, 0.6, 0.5, { solid: 0.3, grow: 1.4, bright: 0.8 });
  };
  const dusty = new THREE.Color(...town.look.haze).multiplyScalar(night ? 1.6 : 0.9);

  /** Bodies, shadows, prints. */
  const draw = (dt: number) => {
    people.update(dt, time, men);
    men.forEach((s, i) => {
      if (!s) { marks.none(i); return; }
      const ground = s.m === M.wire || s.m === M.air ? floorAt(s.x, s.z, s.y) : s.y;
      const sun = lit(s.x, s.z, s.y, tones[i]!);
      if (s.jail && !night) tones[i]!.add(CELL); // the bulb of the cage
      if (s.m === M.hole || s.jail || s.seen === 0) marks.none(i);
      else marks.person(i, s.x, ground, s.z, s.y - ground, sun * shade.k, shade.a, shade.long, s.speed > 0.6 ? Math.sin(time * (4 + s.speed * 1.35) + i) : 0.25, s.m === M.dive || s.m === M.slide || s.m === M.down);
      step(i, s, dt);
    });
  };
  const air = (dt: number): boolean => { const w = weather.update(dt, camera, style.motion); town.flash(w.flash); return w.thunder; };
  const lay = (dt: number) => { for (const w of waves) { w.age += dt; const k = w.age / w.span; w.m.visible = k < 1; if (k >= 1) continue; w.m.scale.setScalar(Math.max(0.05, (1 - (1 - k) ** 2) * w.size)); w.m.material.opacity = (1 - k) * w.power; } };
  // the particles are drawn without the last step from light to screen, so a colour is given as it should look
  const cloudy = new THREE.Color();
  const smoke = (dt: number, list: readonly (readonly [number, number, number, number])[], tone: (n: number) => readonly [string, string]) => {
    // few thick puffs: every one that lies over the others is painted again over the whole cloud
    puff += (dt * (weak || lighter ? 6 : 11)) / Math.max(1, Math.sqrt(list.length));
    while (puff > 1) { puff -= 1; list.forEach(([x, z, y, left], n) => { if (left <= 1) return; const a = Math.random() * 6.28; const r = Math.sqrt(Math.random()) * REACH.smoke * 0.85; const [dark, pale] = tone(n); fx.bit(x + Math.cos(a) * r, y + 0.4 + Math.random() * 1.3, z + Math.sin(a) * r, 0, 0.25, 0, cloudy.set(Math.random() < 0.5 ? dark : pale).convertLinearToSRGB(), 2.7, 1.9, { solid: 0.94, grow: 0.6, bright: night ? 0.5 : 0.84 }); }); }
  };
  /** The truck, its exhaust and the gas that hangs around it. */
  const drive = (dt: number, v: View | null) => {
    const over = !!v && (v.ph === 'end' || v.ph === 'over');
    const c = truck.now;
    lit(c.x, c.z, 0, truckTone);
    truckTone.addScalar(night ? 0.04 : 0.16); // it is looked for: never quite dark
    truck.update(dt, v && !over ? v.van : null, v?.ph === 'play' || v?.ph === 'head', v?.loot[Math.min(v.half, v.loot.length) - 1] ?? 0, truckTone, time, style.motion);
    if (!c.shown || !v) return;
    const [s, o] = [Math.sin(c.r), Math.cos(c.r)];
    exhaust += dt * (c.drives ? 5 : 2);
    if (exhaust > 1) { exhaust = 0; if (!weak) fx.bit(c.x + o * 0.5 - s * 2.2, c.y + 0.45, c.z - s * 0.5 - o * 2.2, -s * 0.6, 0.5, -o * 0.6, dusty, 0.5, 0.9, { solid: 0.25, grow: 1.6, bright: 0.7 }); }
    if (v.van.fog > 10) { gas += dt * (weak || lighter ? 9 : 16); while (gas > 1) { gas -= 1; const a = Math.random() * 6.28; const r = 1.2 + Math.sqrt(Math.random()) * (TRUCK.guard - 1.4); fx.bit(c.x + Math.cos(a) * r, c.y + 0.35 + Math.random() * 1.1, c.z + Math.sin(a) * r, 0, 0.2, 0, cloudy.set(Math.random() < 0.5 ? '#A9B37E' : '#D3DBB0').convertLinearToSRGB(), 2.6, 1.6, { solid: 0.85, grow: 0.6, bright: night ? 0.5 : 0.84 }); } }
  };
  let exhaust = 0;
  let gas = 0;
  const nothing = { places: [1, 1, 1, 1, 1], fizz: [1, 1, 1, 1], drops: [], gem: 0, truck: null, thief: true, busy: null, save: 0, jailed: false, locked: true, inside: false, playing: true, motion: style.motion, tips: false } as const;

  /* ------------------------------------------------ the fitting room: one good at a time, nobody plays */
  let blast = -1;
  const showroom = (dt: number, what: Fitting): true => {
    const me = Math.max(0, style.mine);
    const police = what === 'cap' || what === 'wave';
    const back = what === 'sack';
    const at = { x: STAGE.x, z: STAGE.z + 1.2 };
    men.fill(null);
    const turn = style.motion ? Math.sin(time * 0.5) * 0.45 : 0.25;
    men[me] = { x: at.x, y: 0, z: at.z, r: (back ? Math.PI : 0) + turn, speed: 0, m: M.stand, cop: police, bag: back ? 3 : 0, jail: false, opens: false, safe: false, tone: tones[me]!, seen: 2, clip: 'Idle' }; // i18n-ignore: clip name
    const beat = Math.floor(Date.now() / 1500);
    const w = worn[me]!;
    if (what === 'wave' && beat !== blast) { blast = beat; people.hand(me, 'Whistle'); wave(at.x, 0, at.z, 7, 1, w.wave[0]); wave(at.x, 0, at.z, 5.4, 1.15, w.wave[1]); wave(at.x, 0, at.z, 3.6, 1.3, w.wave[0], 0.7); } // i18n-ignore: clip name
    if (what === 'smoke') smoke(dt, [[at.x, at.z - 1.6, 0, 9]], () => w.smoke);
    const [far, up, to] = what === 'cap' ? [2.3, 1.75, 1.62] : what === 'jersey' ? [3.0, 1.55, 1.2] : what === 'sack' ? [3.2, 1.7, 1.15] : what === 'ring' ? [4.2, 2.6, 0.7] : [6.4, 2.7, 0.9];
    draw(dt);
    ring.visible = what === 'ring'; if (what === 'ring') { ring.position.set(at.x, 0.03, at.z); ring.scale.setScalar(1.5); ring.material.color.set(style.ring ?? SIDES[0]); }
    things.update(dt, { ...nothing, playing: false });
    town.update(style.motion ? dt : 0); life.update(dt, feet, style.motion); fx.update(dt); lay(dt); paper.step(dt, 9);
    camera.position.set(at.x + 0.35, up, at.z + far * (aspect < 0.95 ? 1.3 : 1)); camera.lookAt(at.x, to, at.z); camera.fov = 42; camera.aspect = aspect; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    air(dt);
    fine?.frame(scene, camera, at.x, at.z);
    return true;
  };

  /** The camera behind somebody: never in a wall; with something right behind the back it rises and looks over the head. */
  const behind = (x: number, y: number, z: number, dt: number, inside: boolean, van: View['van'] | null) => {
    const upright = aspect < 0.95;
    const want = (5.3 * zoom() + (upright ? 1.4 : 0));
    const p = look.pitch; const cp = Math.cos(p); const [s, c] = [Math.sin(look.yaw), Math.cos(look.yaw)];
    tall = cut ? y : ease(tall, y, y < tall ? 9 : 7, dt);
    const head = tall + 1.55;
    let free = inside ? want : Math.max(0.5, reach(x, z, tall, -s, -c, want * cp, 0.3) / cp);
    // stairs and awnings: a few looks along the way back; whoever stands under an awning is seen from under it
    if (!inside && !blocked(x, head, z)) for (let d = 0.8; d < Math.min(free, want); d += 0.45) if (blocked(x - s * cp * d, head + 0.25 + Math.sin(p) * d, z - c * cp * d)) { free = Math.max(0.5, d - 0.45); break; }
    away = cut || free < away ? Math.max(free, cut ? free : away - dt * 26) : ease(away, Math.min(want, free), 4.5, dt);
    away = Math.min(away, Math.max(free, 0.5));
    const lift = Math.max(0, 1 - away / 3.4);
    wantEye.set(x - s * cp * away, head + 0.25 + Math.sin(p) * away + lift * 1.5, z - c * cp * away);
    if (inside) { wantEye.x = Math.max(wantEye.x, DEN.x - DEN.deep + 0.7); wantEye.z = Math.max(DEN.z - 3.6, Math.min(DEN.z + 3.6, wantEye.z)); wantEye.y = Math.min(wantEye.y, 3.1); }
    // not inside the truck: over it
    if (van && !inside && beside(van, wantEye.x, wantEye.z) < 0.35) wantEye.y = Math.max(wantEye.y, y + 2.9);
    wantAim.set(x + s * 3.2, head + 0.05 - Math.sin(p) * 1.2 - lift * 0.8, z + c * 3.2);
  };

  return {
    scene, camera,
    ...(ultra ? { finish: ULTRA } : {}),
    resize(w, h) { aspect = w / Math.max(1, h); cut = true; },
    lighten() { lighter = true; town.lighten(); weather.lighten(); },
    update(dt) {
      time += dt; since += dt;
      if (style.show) return showroom(dt, style.show);
      const f = on.frame(dt, on.input());
      if (!f) {
        // not here yet: over the roofs of the neighbourhood
        const a = 0.6 + (style.motion ? time * 0.05 : 0);
        men.fill(null); draw(dt); ring.visible = arrow.visible = false;
        things.update(dt, nothing); drive(dt, null); town.update(dt); life.update(dt, feet, style.motion); fx.update(dt);
        camera.position.set(Math.sin(a) * 25, 13, Math.cos(a) * 17); camera.lookAt(0, 1, 0); camera.fov = 56; camera.aspect = aspect; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
        eye.copy(camera.position); aim.set(0, 1, 0);
        air(dt);
        fine?.frame(scene, camera, 0, 0);
        return true;
      }
      const v = f.v;
      const over = v.ph === 'end' || v.ph === 'over';
      if (v.half !== half) { half = v.half; marks.clear(); }
      if (v.ph !== phase) {
        if (v.ph === 'meet') { look.face(v.me >= 0 ? (cop(v, v.me) ? -Math.PI / 2 : Math.PI / 2) : 0); cut = phase !== ''; }
        if (v.ph === 'end') cut = true;
        if (!(v.ph === 'over' && phase === 'end')) since = 0;
        phase = v.ph;
      }
      const fresh = told < 0 ? [] : v.ev.filter((e) => e[0] > told);
      told = Math.max(told, v.ev.at(-1)?.[0] ?? 0, 0);
      for (const e of fresh) happened(e, v);
      const mineCop = v.me >= 0 && cop(v, v.me);

      /* ---- everybody */
      const jailed = v.men.some((m) => m.f & FLAG.jail);
      const lineUp = over ? (v.won.length ? v.won : v.side.map((_, i) => i)).filter((i) => !isGone(v, i)) : [];
      const losers = over ? v.side.flatMap((_, i) => (lineUp.includes(i) || isGone(v, i) ? [] : [i])) : [];
      let close = -1;
      let closest = 4.6;
      for (let i = 0; i < style.crew.length; i += 1) {
        const at = f.at[i]; const m = v.men[i]; const q = before[i]!;
        if (!at || !m || isGone(v, i)) { men[i] = null; feet[i]![1] = -99; continue; }
        if (over) {
          const w = lineUp.indexOf(i); const l = losers.indexOf(i);
          const [x, z, r] = w >= 0 ? [STAGE.x + [-0.6, 0.6, -1.75, 1.75][w % 4]!, STAGE.z + (w % 4 > 1 ? -0.35 : 0.4) - Math.floor(w / 4) * 1.3, 0] : [STAGE.x + (l % 2 ? 1 : -1) * (3.0 + Math.floor(l / 2) * 1.0), STAGE.z - 0.4 - Math.floor(l / 2) * 0.7, l % 2 ? -0.7 : 0.7];
          men[i] = { x, y: 0, z, r, speed: 0, m: M.stand, cop: cop(v, i), bag: w >= 0 && !cop(v, i) ? 3 : 0, jail: false, opens: false, safe: false, tone: tones[i]!, seen: 2, full: w >= 0, clip: w >= 0 ? DANCES[(w + i) % DANCES.length] : 'Shame' }; // i18n-ignore: clip name
          feet[i] = [x, z, 0];
          continue;
        }
        const [x, z, r, y = 0] = at;
        const o = i === v.me ? v.own : null;
        const moved = Math.hypot(x - q.x, z - q.z) / Math.max(dt, 1e-3);
        const real = o ? Math.hypot(o.vx, o.vz) : moved > 16 ? 0 : moved;
        q.v = moved > 40 ? 0 : ease(q.v, real, o ? 18 : 12, dt); q.x = x; q.z = z; q.y = y;
        const jail = (o ? o.jail > 0 : (m.f & FLAG.jail) !== 0) && m.m !== M.held;
        const move: Move = o ? (m.m === M.take && o.m === M.stand ? M.take : o.m) : m.m;
        // in the picture? near?
        shot.set(x, y + 1, z);
        const far = shot.distanceTo(eye);
        shot.project(camera);
        const seen = i === v.me ? 2 : shot.z > 1 ? (far < 2.5 ? 1 : 0) : Math.abs(shot.x) > 1.25 + 2 / far || Math.abs(shot.y) > 1.4 + 2 / far ? 0 : far < 13 ? 2 : 1;
        men[i] = { x, y, z, r, speed: q.v, m: jail && move === M.held ? M.stand : move, cop: cop(v, i), bag: m.n, jail, opens: !cop(v, i) && !jail && m.w > 0 && jailed && q.v < 0.4 && Math.hypot(x - JAIL_DOOR.x, z - JAIL_DOOR.z) < JAIL_DOOR.r, safe: (m.f & FLAG.safe) !== 0, tone: tones[i]!, seen };
        // one of the others at the most has every triangle, or eight people at one place would cost more than the whole street
        if (i !== v.me && seen === 2 && far < closest) { close = i; closest = far; }
        feet[i] = [x, z, y];
      }
      if (close >= 0) men[close]!.full = true;
      dressed();
      draw(dt);

      /* ---- the camera */
      const me = !over && v.me >= 0 ? men[v.me] ?? null : null;
      const own = v.own;
      const upright = aspect < 0.95;
      let wantFov = (upright ? 70 : 60) + (style.motion ? Math.min(7, Math.max(0, (me?.speed ?? 0) - 4.6) * 3.2) : 0);
      let k = 1;
      const follow = me && v.ph !== 'swap' && !(v.ph === 'meet' && v.half === 1 && v.t > 1.1 * HZ);
      if (over) {
        const d = upright ? 8.4 : 5.6; const a = style.motion ? Math.sin(since * 0.35) * 0.3 : 0.1;
        wantEye.set(STAGE.x + Math.sin(a) * d, 1.75, STAGE.z + 0.6 + Math.cos(a) * d); wantAim.set(STAGE.x, 1.12, STAGE.z - 0.4); wantFov = upright ? 56 : 48; k = 1 - Math.exp(-dt * 4);
        if (style.motion) { if (!party && since > 0.35) { party = true; paper.burst(STAGE.x, 3.4, STAGE.z, 0.06, 6); } else if (Math.random() < dt * 1.5) { const c = ['#FF9A2E', '#3D86FF', '#FFC533', '#FF5D9E', '#8CFF6A'][Math.floor(Math.random() * 5)]!; fx.burst((Math.random() - 0.5) * 16, 9 + Math.random() * 5, -8 - Math.random() * 6, c, weak ? 16 : 30, 8, 0.5, 1.2, { drag: 1.6, fall: 3, bright: 1.7 }); } }
      } else if (me && follow) {
        const inside = me.x < DEN.x - 0.2 && Math.abs(me.z - DEN.z) < 4.2;
        if (me.jail) { look.face(-Math.PI / 2); wantEye.set(JAIL.x1 + 0.35, 2.55, JAIL_DOOR.z + (me.z - JAIL_DOOR.z) * 0.35); wantAim.set(JAIL.x0 - 3, 0.75, JAIL_DOOR.z + (me.z - JAIL_DOOR.z) * 0.2); k = cut ? 1 : 1 - Math.exp(-dt * 7); tall = 0; away = 3; }
        else {
          const steady = me.m === M.dive || me.m === M.down || me.m === M.held || me.m === M.hole;
          look.turn(dt, own ? Math.atan2(own.vx, own.vz) : me.r, steady ? 0 : Math.min(1, me.speed / 4.6));
          if (eye.distanceToSquared(shot.set(me.x, me.y, me.z)) > 200) cut = true;
          behind(me.x, me.m === M.hole ? 0 : me.y, me.z, dt, inside, v.van);
          k = 1 - Math.exp(-dt * (since < 1.2 && v.ph === 'meet' ? 5 : 24));
        }
      } else {
        // over the roofs down to the own back; between the halves behind the truck and what lies in it; without a seat along with whoever carries most
        const best = v.me < 0 ? men.reduce<Shown | null>((a, b) => (b && !b.jail && (!a || b.bag * 4 + b.speed > a.bag * 4 + a.speed) ? b : a), null) : null;
        if (v.ph === 'swap') { const a = 1.2 + (style.motion ? since * 0.16 : 0); const c = truck.now; wantEye.set(c.x + Math.cos(c.r) * 2 - Math.sin(c.r) * 7 + Math.sin(a), 3.6, c.z - Math.sin(c.r) * 2 - Math.cos(c.r) * 7); wantEye.x = Math.max(-27, Math.min(27, wantEye.x)); wantEye.z = Math.max(-17.6, Math.min(17.6, wantEye.z)); wantAim.set(c.x, 1, c.z); wantFov = upright ? 66 : 54; }
        else if (best && v.ph !== 'meet') { wantEye.set(best.x * 0.7, best.y + 8.5, Math.min(17, best.z + 9)); wantAim.set(best.x, best.y + 1, best.z); wantFov = upright ? 66 : 54; }
        else { const p = Math.min(1, 1 - (v.t - 1.1 * HZ) / (TIME.meet - 1.1 * HZ)); const s = p * p * (3 - 2 * p); const to = me ? me.x : 0; const w = me && mineCop ? 1 : -1; wantEye.set(to * s * 0.85 + w * (1 - s) * -13, 17 - s * 11.5, 15 - s * 11); wantAim.set(to * s, 1 + (1 - s), (me ? me.z : 0) * s); wantFov = upright ? 74 : 60; }
        k = 1 - Math.exp(-dt * 3.2);
      }
      if (cut) k = 1;
      cut = false;
      eye.lerp(wantEye, k); aim.lerp(wantAim, k);
      punch = Math.max(0, punch - dt * 2.6);
      fov = ease(fov, wantFov - (style.motion ? punch * punch * 5 : 0), 7, dt);
      jolt = Math.max(0, jolt - dt * 2.6);
      const sh = style.shake && style.motion ? jolt * jolt * 0.13 : 0;
      camera.position.set(eye.x + Math.sin(time * 61) * sh, eye.y + Math.sin(time * 73) * sh, eye.z + Math.cos(time * 57) * sh);
      camera.lookAt(aim);
      camera.fov = fov; camera.aspect = aspect; camera.updateProjectionMatrix(); camera.updateMatrixWorld();

      /* ---- what lies and shines */
      const playing = v.ph === 'play' || v.ph === 'head';
      const spot = own && own.spot >= 0 ? own.spot : -1;
      const secs = spot === JEWEL ? TIME.gemSecs : (PLACES[spot]?.secs ?? 2) * HZ;
      things.update(dt, { places: v.places, fizz: v.fizz, drops: over ? [] : v.drops, gem: v.gem, truck: over ? null : truck.now, thief: !mineCop, busy: spot >= 0 && own!.busy > 0 ? { at: spot, share: own!.busy / secs } : null, save: own && own.save > 0 ? own.save / TIME.free : 0, jailed, locked: jailed, inside: !!me?.jail, playing, motion: style.motion, tips: style.guide && playing });
      drive(dt, v);
      smoke(dt, over ? [] : v.clouds, () => { const w = worn[v.side.findIndex((s) => s === 0)]; return w?.smoke ?? ['#B9BEC8', '#F0F2F6']; });
      fx.update(dt); lay(dt); paper.step(dt, over ? 3.4 : 9);
      town.update(style.motion ? dt : dt * 0.25);
      const flew = life.update(dt, feet, style.motion);

      const free = me && !me.jail && me.m !== M.hole && own;
      ring.visible = !!free;
      if (free) { ring.position.set(me.x, floorAt(me.x, me.z, me.y) + 0.03, me.z); ring.scale.setScalar(1 + (style.motion ? Math.sin(time * 4) * 0.04 : 0)); ring.material.color.set(style.ring ?? SIDES[mineCop ? 1 : 0]); }
      const to = style.guide && free ? lead(v, truck.now) : null;
      arrow.visible = !!to && Math.hypot(to.x - me!.x, to.z - me!.z) > 3.2;
      if (arrow.visible) { const a = Math.atan2(to!.x - me!.x, to!.z - me!.z); const d = 1.05 + (style.motion ? Math.sin(time * 6) * 0.07 : 0); arrow.position.set(me!.x + Math.sin(a) * d, me!.y + 0.08, me!.z + Math.cos(a) * d); arrow.rotation.y = a + Math.PI; arrow.material.color.set({ home: '#8CFF6A', gold: '#FFC533', jail: '#8CFF6A', thief: '#FF3B4E', bell: '#FF3B3B', gem: '#39D7FF' }[to!.kind]); }

      /* ---- names and the map */
      // a list of its own for every picture: the thread that draws the names takes a list it knows for unchanged
      const tags: number[] = [];
      map.length = 0;
      for (let i = 0; i < style.crew.length; i += 1) {
        const s = men[i]; const m = v.men[i];
        const friend = v.me < 0 || v.side[i] === v.side[v.me];
        const marked = !!m && (m.f & FLAG.marked) !== 0 && !over;
        const pin = pins[i]!;
        pin.visible = marked && mineCop && !!s;
        if (pin.visible) { pin.position.set(s!.x, s!.y + 2.55 + Math.sin(time * 5) * 0.08, s!.z); pin.rotation.y = time * 2; pin.scale.setScalar(1 + eye.distanceTo(pin.position) * 0.035); }
        const bare = !!s && s.m !== M.hole;
        map.push(s?.x ?? 0, s?.z ?? 0, i === v.me ? look.yaw : s?.r ?? 0, !bare || over ? 0 : friend ? 1 : marked || (own && Math.hypot(s.x - own.x, s.z - own.z) < 9) ? 2 : 0);
        if (!bare || i === v.me && !over || v.ph === 'swap' || (over && !lineUp.includes(i))) { tags.push(0, 0, 0); continue; }
        people.top(i, shot); const d = eye.distanceTo(shot);
        const clearly = friend || over || (d < 15 && clear(eye.x, eye.z, eye.y - 1, s.x, s.z, s.y));
        shot.project(camera);
        tags.push((shot.x + 1) / 2, (1 - shot.y) / 2, clearly && d < 26 && shot.z < 1 && Math.abs(shot.x) < 1.02 && Math.abs(shot.y) < 1.02 ? 1 : 0);
      }
      map.push(truck.now.x, truck.now.z, truck.now.r, truck.now.shown ? 1 : 0);
      const thunder = air(dt);
      fine?.frame(scene, camera, me?.x ?? aim.x, me?.z ?? aim.z);
      on.moment({ v, seat: f.seat, fresh, tags, map, speed: me?.speed ?? 0, thunder, flutter: flew ? Math.max(0, 1 - Math.hypot(flew[0] - eye.x, flew[1] - eye.z) / 22) : 0 });
      return true;
    },
    dispose() { people.dispose(); town.dispose(); life.dispose(); fx.dispose(); disposeScene(scene); },
  };
}
export const dayOf = (v: Pick<View, 'day' | 'air'>): { day: Day; air: Air } => ({ day: DAYS[v.day] ?? 'noon', air: AIRS[v.air] ?? 'clear' });
