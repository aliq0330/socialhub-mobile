import * as T from 'three';

import { zoom } from '../../../kit/arena/zoom.ts';
import type { CourseId, RiderId } from '../engine/rules.ts';
import { DOWN_TIME, type EventType, type Run } from '../engine/sim.ts';
import { PLAIN_RIDER, type RiderStyle } from '../skins.ts';
import { RIDERS } from '../riders.ts';
import { FLOAT, makeDeck, RAIL_FLOAT } from './deck.ts';
import { Bursts, makeShadow, makeShield, makeVeil, Trail } from './effects.ts';
import { makeAirborne, makeEnv, makeSky } from './material.ts';
import { buildRoad, facing, frame, type Frame, type Road } from './path.ts';
import { makeRider, type Rider } from './rider.ts';
import { makeScenery } from './scenery.ts';

/** Another rider of a race, as its packets place it (see engine/ghost.ts). */
export interface OtherRider {
  p: readonly [number, number, number];
  q: readonly [number, number, number, number];
  t: number;
  lean: number;
  air: number;
  rider?: RiderId;
}
/** Riders of a race besides the player. */
export const MAX_OTHERS = 6;

/** What is filmed: the ride itself, the camera flying in before it, or the slow film behind the home page. */
export type Shot = 'ride' | 'intro' | 'home';
export interface DrawOptions {
  shot?: Shot;
  /** Seconds since the camera began to fly in, and how long that takes. */
  intro?: number;
  introLength?: number;
  /** Seconds since the last step of the run (a picture lies between two steps). */
  rest?: number;
  /** The courier one rides against alone. */
  rival?: Run | null;
  others?: readonly OtherRider[];
  /** For photographs (tools/subway/pictures): a camera beside the rider, across, up and ahead in metres. */
  still?: { pos: readonly [number, number, number]; at: readonly [number, number, number]; fov: number };
}
export interface ViewOptions { course: CourseId; rider: RiderId; rival?: RiderId; style?: RiderStyle; plain?: boolean }

export interface SubwayView {
  draw(run: Run, options?: DrawOptions): void;
  resize(width: number, height: number): void;
  /** Somebody else rides, or wears something else. */
  setRider(rider: RiderId, style: RiderStyle, rival: RiderId): void;
  scene: T.Scene;
  /** Leaves out what is only beautiful. */
  lighten(): void;
  /** Draws the whole world once, near and far, so that nothing has to be sent to the graphics chip during a run (with `showingAll`). */
  warm(): void;
  /** Less shaking of the camera. */
  calm: boolean;
  /** Gives everything back except the renderer, which can show another world after this one. */
  dispose(): void;
}

const V = (x = 0, y = 0, z = 0): T.Vector3 => new T.Vector3(x, y, z);
const ease = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Where the camera flies in before a run: from there back to here (metres), where the course is open to the sky. */
const FLIGHT: Readonly<Record<CourseId, readonly [number, number]>> = { reef: [330, 215], canyon: [300, 175], bosphorus: [440, 260], glacier: [560, 440], volcano: [250, 130] };

interface Place { p: T.Vector3; q: T.Quaternion; up: T.Vector3 }
const made = frame();
const upFrame: Frame = frame();
/** Where a run's board is in space. */
export function placeOf(road: Road, s: number, x: number, h: number, angle: number, onRail: boolean, out: Place): Place {
  road.at(s, made);
  if (onRail) {
    const c = Math.cos(angle);
    const n = Math.sin(angle);
    out.up.copy(made.u).multiplyScalar(c).addScaledVector(made.r, n);
    out.p.copy(made.p).addScaledVector(out.up, RAIL_FLOAT + h);
    upFrame.f.copy(made.f);
    upFrame.u.copy(out.up);
    upFrame.r.copy(made.f).cross(out.up).normalize();
    facing(upFrame, out.q);
  } else {
    out.up.copy(made.u);
    out.p.copy(made.p).addScaledVector(made.r, x).addScaledVector(made.u, FLOAT + h);
    facing(made, out.q);
  }
  return out;
}

/** A place and direction for the packets of a race. */
const roads = new Map<CourseId, Road>();
export function roadOf(course: CourseId): Road {
  let r = roads.get(course);
  if (!r) { r = buildRoad(course); roads.set(course, r); }
  return r;
}

export function createView(renderer: T.WebGLRenderer, width: number, height: number, o: ViewOptions): SubwayView {
  const plain = o.plain ?? false;
  const env = makeEnv(o.course, plain);
  const { theme } = env;
  renderer.setSize(width, height, false);
  renderer.autoClear = true;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = theme.exposure;
  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(66, width / height, 0.12, 1500);
  const road = roadOf(o.course);
  const sky = makeSky(env);
  scene.add(sky);
  const { land, sea } = makeScenery(env, road);
  scene.add(land.group);
  const deck = makeDeck(env, road);
  scene.add(deck.group);
  const air = makeAirborne(env, plain ? 150 : theme.air === 'rain' ? 620 : 420);
  scene.add(air.mesh);

  // The riders stand in the light of their world.
  const sun = new T.DirectionalLight(theme.sun.color, 1.4 + theme.sun.gain * 0.8);
  const back = new T.DirectionalLight(theme.rim.color, 1.5);
  scene.add(sun, sun.target, back, back.target, new T.HemisphereLight(theme.ambient.sky, theme.ambient.ground, 1.5));

  const shadow = makeShadow();
  const shield = makeShield(env, RIDERS[o.rider].light);
  const bursts = new Bursts(env);
  const veil = makeVeil(env);
  scene.add(shadow, shield, bursts.mesh, veil.mesh);

  let player: Rider;
  let rival: Rider;
  let trails: Trail[] = [];
  let rivalTrail: Trail;
  const others: { rider: Rider; id: RiderId }[] = [];
  function setRider(rider: RiderId, style: RiderStyle, other: RiderId): void {
    if (player!) { scene.remove(player.root); player.dispose(); }
    if (rival!) { scene.remove(rival.root); rival.dispose(); }
    for (const t of [...trails, ...(rivalTrail! ? [rivalTrail] : [])]) { scene.remove(t.mesh); t.mesh.geometry.dispose(); (t.mesh.material as T.Material).dispose(); }
    player = makeRider(rider, style.suit);
    rival = makeRider(other, 'lark', true);
    const jet = style.jet === PLAIN_RIDER.jet ? RIDERS[rider].jet : style.jet;
    trails = [new Trail(env, jet, 0.13), new Trail(env, jet, 0.13)];
    rivalTrail = new Trail(env, RIDERS[other].jet, 0.16, 0.6);
    scene.add(player.root, rival.root, rivalTrail.mesh, ...trails.map((t) => t.mesh));
    (shield.material as T.ShaderMaterial).uniforms.hue!.value = new T.Color(RIDERS[rider].light);
  }
  setRider(o.rider, o.style ?? PLAIN_RIDER, o.rival ?? 'karayel');

  const me: Place = { p: V(), q: new T.Quaternion(), up: V(0, 1, 0) };
  const it: Place = { p: V(), q: new T.Quaternion(), up: V(0, 1, 0) };
  const a = frame();
  const b = frame();
  const pos = V();
  const aim = V();
  const up = V(0, 1, 0);
  const flow = V();
  const seat = V();
  const spin = new T.Quaternion();
  const Z = V(0, 0, 1);
  const Y = V(0, 1, 0);
  const X = V(1, 0, 0);
  const flashHue = new T.Color();
  let game: Run | null = null;
  let seen = 0;
  let lastT = 0;
  /** Smoothed: across the road, height, lean on the rail, side of the rail, push, rail or road. */
  let sx = 0;
  let sh = 0;
  let sa = 0;
  let side = 0;
  let rush = 0;
  let onRail = 0;
  let hit = 0;
  let shake = 0;
  let flash = 0;
  let clock = 0;
  let stamp = 0;

  const since = (g: Run, type: EventType): number => {
    for (let i = g.events.length - 1; i >= 0 && i > g.events.length - 24; i -= 1) if (g.events[i]!.type === type) return g.time - g.events[i]!.t;
    return 99;
  };

  /** Reacts once to everything that happened in the run since the last picture. */
  function react(g: Run, f: Frame): void {
    for (; seen < g.events.length; seen += 1) {
      const e = g.events[seen]!;
      if (g.time - e.t > 0.4) continue;
      const at = me.p.clone().addScaledVector(me.up, 0.7);
      const go = f.f.clone().multiplyScalar(g.speed * 0.72);
      if (e.type === 'spark') bursts.add(at, go, 3.4, 7, 0x6fd0ff, 2.4, 0.5);
      else if (e.type === 'land') { hit = 1; bursts.add(me.p.clone(), go, 4.6, 14, theme.deck.line, 1.6, 0.5); }
      else if (e.type === 'catch') { hit = 1; shake = 0.5; bursts.add(me.p.clone(), go, 5, 20, theme.rail, 2.4, 0.6); }
      else if (e.type === 'flip') bursts.add(me.p.clone(), go, 4, 8, theme.rail, 2.2, 0.4);
      else if (e.type === 'near') { bursts.add(at, go, 2.6, 5, 0xffffff, 1.5, 0.35); }
      else if (e.type === 'pad' || e.type === 'turbo') { flash = 0.42; flashHue.set(theme.deck.pulse); shake = 0.45; bursts.add(me.p.clone(), go, 6, 26, theme.deck.pulse, 2.6, 0.7); }
      else if (e.type === 'fall') { flash = 0.75; flashHue.set(theme.danger); shake = 1; bursts.add(at, go.multiplyScalar(0.4), 9, 46, theme.danger, 3, 1.1); }
      else if (e.type === 'back') { flash = 0.55; flashHue.set(0xffffff); }
      else if (e.type === 'finish') { flash = 0.6; flashHue.set(theme.deck.pulse); for (const c of [0xffd23f, 0x35f0ff, 0xff5ca8]) bursts.add(at, go, 11, 30, c, 2.8, 1.6); }
    }
  }

  function draw(g: Run, options: DrawOptions = {}): void {
    const { shot = 'ride', rest = 0, intro = 0, introLength = 4 } = options;
    const now = typeof performance === 'undefined' ? 0 : performance.now() / 1000;
    const step = stamp ? Math.min(0.1, Math.max(0.001, now - stamp)) : 0.016;
    stamp = now;
    clock += step;
    env.time(clock);
    const t = g.time + rest;
    const fresh = game !== g || g.time < lastT || g.mode === 'road' && since(g, 'back') < 0.03;
    if (game !== g) { seen = 0; hit = shake = flash = rush = 0; }
    game = g;
    lastT = g.time;
    const moving = g.mode === 'road' || g.mode === 'rail' || g.mode === 'done';
    const s = g.s + (moving && shot !== 'intro' ? g.speed * rest : 0);
    const rail = g.mode === 'rail';
    const soft = (k: number): number => (fresh ? 1 : 1 - Math.exp(-step * k));
    sx += (g.x + (moving ? g.dx * rest : 0) - sx) * soft(rail || since(g, 'release') < 0.3 ? 14 : 30);
    sh += (g.h - sh) * soft(34);
    // Angles go round the near way.
    sa += Math.atan2(Math.sin(g.angle - sa), Math.cos(g.angle - sa)) * soft(24);
    side += ((rail ? g.flip : 0) - side) * soft(5);
    onRail += ((rail ? 1 : 0) - onRail) * soft(6);
    rush += ((g.push > 0 ? 1 : 0) - rush) * soft(5);
    hit *= Math.exp(-step * 7);
    shake *= Math.exp(-step * 5);
    flash *= Math.exp(-step * 4.5);

    placeOf(road, s, sx, sh, sa, rail, me);
    road.at(s, a);
    const f = a;
    react(g, f);

    // The rider.
    const down = g.mode === 'down' || g.mode === 'over' ? g.time - g.fellAt : -1;
    const airborne = rail ? 0 : ease(0, 1.1, sh);
    player.root.quaternion.copy(me.q);
    player.root.position.copy(me.p);
    if (down >= 0) {
      const k = Math.min(1.6, down);
      const deep = g.reason === 'gap' || g.reason === 'edge';
      player.root.position.addScaledVector(f.f, g.speed * 0.34 * k * (deep ? 1.4 : -0.35)).addScaledVector(Y, deep ? -13 * k * k : 4.4 * k - 8 * k * k * 0.9);
      player.root.quaternion.multiply(spin.setFromAxisAngle(X, -k * (deep ? 3 : 8))).multiply(spin.setFromAxisAngle(Z, k * 3.4));
    } else {
      const trick = since(g, 'jump');
      if (airborne > 0 && trick < 1.2) player.root.quaternion.multiply(spin.setFromAxisAngle(Y, ease(0.06, 0.74, trick) * Math.PI * 2 * (g.steer < -0.1 ? 1 : -1)));
      const leap = since(g, 'release');
      if (!rail && leap < 0.8) player.root.quaternion.multiply(spin.setFromAxisAngle(X, -ease(0.02, 0.5, leap) * Math.PI * 2));
      player.root.quaternion.multiply(spin.setFromAxisAngle(Z, -0.2 * g.steer * (rail ? 0.4 : 1)));
      player.root.rotateX(airborne * 0.16 * (g.dh > 0 ? 1 : -1) - 0);
    }
    const beat = shot === 'ride' ? t : clock;
    player.pose(beat, g.steer * (rail ? 0.4 : 1), airborne, Math.min(1, 0.34 + 0.14 * Math.sin(5 * beat) + 0.6 * hit + 0.2 * Math.abs(g.steer)), Math.sin(beat * 4.2) * airborne, rush);
    shadow.visible = !rail && down < 0;
    if (shadow.visible) {
      shadow.position.copy(a.p).addScaledVector(a.r, sx).addScaledVector(a.u, 0.03);
      shadow.quaternion.copy(me.q);
      shadow.scale.setScalar(1 + sh * 0.12);
      (shadow.material as T.ShaderMaterial).uniforms.k!.value = 1 - Math.min(0.8, sh * 0.16);
    }
    shield.visible = g.safe > 0 && down < 0;
    if (shield.visible) {
      shield.position.copy(me.p).addScaledVector(me.up, 0.95);
      (shield.material as T.ShaderMaterial).uniforms.k!.value = Math.min(1, g.safe * 1.6) * (0.65 + 0.35 * Math.sin(clock * 16));
    }
    trails.forEach((x, i) => {
      if (fresh || down >= 0) x.reset();
      x.mesh.visible = down < 0;
      x.push(seat.set(i ? 0.17 : -0.17, 0.12, 1.2).applyQuaternion(player.root.quaternion).add(player.root.position), f.f, rush);
    });

    // The rival and the others.
    const r = options.rival;
    rival.root.visible = !!r && r.s - g.s < 420 && (r.s > g.s - 2.4 || shot !== 'ride') && r.mode !== 'down';
    rivalTrail.mesh.visible = rival.root.visible;
    if (r && rival.root.visible) {
      const rr = r.mode === 'rail';
      placeOf(road, r.s + (shot === 'ride' ? r.speed * rest : 0), r.x + (rr ? 0 : 2.3 * Math.exp(-Math.abs(r.s - g.s) / 9) * (g.x > 1 ? -1 : 1)), r.h, r.angle, rr, it);
      rival.root.position.copy(it.p);
      rival.root.quaternion.copy(it.q).multiply(spin.setFromAxisAngle(Z, -0.2 * r.steer));
      rival.pose(r.time + rest + 3, r.steer, rr ? 0 : ease(0, 1.1, r.h), 0.4, 0, r.push > 0 ? 1 : 0);
      if (fresh) rivalTrail.reset();
      road.at(r.s, b);
      rivalTrail.push(seat.set(0, 0.12, 1.2).applyQuaternion(rival.root.quaternion).add(it.p), b.f, 0);
    }
    const list = options.others ?? [];
    const n = Math.min(MAX_OTHERS, list.length);
    const names = Object.keys(RIDERS) as RiderId[];
    for (let i = 0; i < Math.max(n, others.length); i += 1) {
      const x = i < n ? list[i] : undefined;
      if (!x) { others[i]!.rider.root.visible = false; continue; }
      const id = x.rider ?? names[i % names.length]!;
      let have = others[i];
      if (!have || have.id !== id) {
        if (have) { scene.remove(have.rider.root); have.rider.dispose(); }
        have = { rider: makeRider(id, 'lark', true), id };
        others[i] = have;
        scene.add(have.rider.root);
      }
      have.rider.root.visible = true;
      have.rider.root.position.set(x.p[0], x.p[1], x.p[2]);
      have.rider.root.quaternion.set(x.q[0], x.q[1], x.q[2], x.q[3]);
      have.rider.pose(x.t, x.lean, x.air, 0.41, 0);
    }

    // The camera.
    let fov = 0;
    let dark = 0;
    const tall = cam.aspect < 0.8;
    const chase = (): void => {
      const near = zoom();
      const far = ((tall ? 6.9 : 6.3) + rush * 0.9) * near - hit * 0.3;
      road.at(s - far, b);
      const cs = Math.cos(side * Math.PI);
      const high = mix(mix(2.75, 2.55, onRail) * mix(1, near, 0.75), -2.3, side) + sh * 0.42;
      pos.copy(b.p).addScaledVector(b.r, sx * 0.74 + Math.sin(sa) * 0.9 * onRail * cs).addScaledVector(b.u, high);
      up.copy(b.u);
      road.at(s + 9, b);
      aim.copy(b.p).addScaledVector(b.r, sx * 0.5).addScaledVector(b.u, mix(1.05, -0.5, side) + sh * 0.3);
      up.lerp(b.u, 0.4).normalize();
      fov = (tall ? 72 : 62) + rush * 11 + Math.sin(clock * 0.9) * 0.6;
    };
    if (shot === 'home') {
      // Under and over the rail there is no good place for a camera: the world from above instead.
      // The courier from the front, from the side, and the world from above, one after the other.
      const k = (clock % 21) / 7;
      const part = rail ? 1 : Math.floor(k);
      const w = k % 1;
      dark = Math.max(ease(0.05, 0, w), ease(0.95, 1, w));
      if (part === 0) {
        const turn = mix(-0.55, 0.35, w);
        pos.copy(me.p).addScaledVector(f.f, Math.cos(turn) * 4.5).addScaledVector(f.r, Math.sin(turn) * 4.5).addScaledVector(f.u, 1.25 + w * 0.5);
        aim.copy(me.p).addScaledVector(f.u, tall ? 0.55 : 1);
        fov = tall ? 52 : 44;
      } else if (part === 1) {
        road.at(s - 26 + w * 10, b);
        pos.copy(b.p).addScaledVector(b.r, mix(15, -11, w)).addScaledVector(Y, mix(15, 9, w));
        road.at(s + 34, b);
        aim.copy(b.p).addScaledVector(Y, 1);
        fov = tall ? 74 : 60;
      } else {
        pos.copy(me.p).addScaledVector(f.r, mix(-4.4, -3.4, w)).addScaledVector(f.f, mix(-1.6, 2.4, w)).addScaledVector(f.u, 0.9);
        aim.copy(me.p).addScaledVector(f.u, tall ? 0.6 : 1).addScaledVector(f.f, 0.4);
        fov = tall ? 58 : 48;
      }
      up.copy(part === 1 ? Y : f.u);
    } else if (shot === 'intro') {
      const k = intro / introLength;
      if (k < 0.42) {
        // Along the course from far ahead, high up, back towards the start.
        const w = ease(0, 0.42, k);
        const [far, near] = FLIGHT[o.course];
        const from = mix(far, near, w);
        road.at(from, b);
        pos.copy(b.p).addScaledVector(b.r, mix(-17, 9, w)).addScaledVector(Y, mix(19, 9, w));
        road.at(from + 85, b);
        aim.copy(b.p).addScaledVector(Y, 2);
        up.copy(Y);
        fov = tall ? 72 : 58;
        dark = Math.max(ease(0.05, 0, k), ease(0.38, 0.42, k));
      } else {
        // Round the courier, then in behind the back.
        const w = ease(0.42, 0.92, k);
        chase();
        const p1 = pos.clone();
        const a1 = aim.clone();
        const fov1 = fov;
        const turn = mix(0.45, 3.14, w);
        const d = mix(3.4, 6.6, w);
        pos.copy(me.p).addScaledVector(f.f, Math.cos(turn) * d).addScaledVector(f.r, Math.sin(turn) * d).addScaledVector(f.u, mix(0.55, 2.2, w));
        aim.copy(me.p).addScaledVector(f.u, 1.05);
        const e = ease(0.72, 0.98, k);
        pos.lerp(p1, e);
        aim.lerp(a1, e);
        fov = mix(tall ? 58 : 46, fov1, e);
        dark = ease(0.47, 0.42, k);
      }
    } else {
      chase();
      if (g.mode === 'done') {
        const w = t - (g.finish ?? t);
        const e = ease(0, 1.3, w);
        const turn = Math.PI - e * 2.5 - w * 0.12;
        const p1 = V().copy(me.p).addScaledVector(f.f, Math.cos(turn) * 5.2).addScaledVector(f.r, Math.sin(turn) * 5.2).addScaledVector(f.u, 1.5);
        pos.lerp(p1, e);
        aim.lerp(V().copy(me.p).addScaledVector(f.u, 1), e);
        fov = mix(fov, tall ? 62 : 50, e);
      } else if (down >= 0) {
        const e = ease(0, 0.7, down);
        pos.addScaledVector(up, e * 2.4).addScaledVector(f.f, -e * 1.4);
        aim.lerp(player.root.position, 0.75 * e);
        if (g.mode === 'down') dark = ease(DOWN_TIME - 0.24, DOWN_TIME, down);
      } else if (since(g, 'back') < 0.3) dark = 1 - since(g, 'back') / 0.3;
    }
    if (options.still) {
      const { pos: [px, py, pz], at: [ax, ay, az] } = options.still;
      pos.copy(me.p).addScaledVector(f.r, px).addScaledVector(f.u, py).addScaledVector(f.f, pz);
      aim.copy(me.p).addScaledVector(f.r, ax).addScaledVector(f.u, ay).addScaledVector(f.f, az);
      up.copy(f.u);
      fov = options.still.fov;
      dark = 0;
    }
    const tremor = (0.006 + rush * 0.02 + shake * 0.12) * (shot === 'ride' && !view.calm ? 1 : 0);
    pos.addScaledVector(f.r, Math.sin(clock * 61) * tremor).addScaledVector(up, Math.sin(clock * 47 + 1) * tremor);
    cam.position.copy(pos);
    cam.up.copy(up);
    cam.lookAt(aim);
    if (shot === 'ride' && down < 0) cam.rotateZ(-g.steer * 0.045 * (1 - onRail * 0.4));
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();

    sun.position.copy(me.p).addScaledVector(env.uniforms.sunDir!.value as T.Vector3, 40);
    sun.target.position.copy(me.p);
    back.position.copy(cam.position).addScaledVector(up, 3).addScaledVector(f.r, -5);
    back.target.position.copy(me.p);
    if (sea) { sea.position.set(cam.position.x, 0, cam.position.z); sea.updateMatrixWorld(); }
    const film = shot === 'ride' ? s : road.nearest(cam.position.x, cam.position.z, shot === 'intro' ? 200 : s, 260).s;
    land.update(film);
    deck.update(g, clock);
    flow.copy(f.f).multiplyScalar(down >= 0 || shot !== 'ride' ? 6 : g.speed);
    air.update(flow);
    veil.set(shot === 'ride' && down < 0 ? Math.max(rush, ease(38, 66, g.speed) * 0.5) : 0, flashHue, flash * 0.7, cam.aspect, dark);
    renderer.render(scene, cam);
  }

  function resize(w: number, h: number): void {
    renderer.setSize(w, h, false);
    cam.aspect = w / Math.max(1, h);
    env.uniforms.viewH!.value = h;
    cam.updateProjectionMatrix();
  }
  resize(width, height);
  const lighten = (): void => {
    for (const x of land.extras) { x.visible = false; x.parent?.remove(x); }
    env.plain = true;
  };
  if (plain) lighten();
  const view: SubwayView = {
    draw, resize, setRider, scene, lighten, calm: false,
    warm: () => renderer.render(scene, cam),
    dispose: () => {
      scene.traverse((x) => {
        const m = x as T.Mesh;
        m.geometry?.dispose();
        const mat = m.material;
        if (Array.isArray(mat)) mat.forEach((y) => y.dispose());
        else mat?.dispose();
        if (x instanceof T.InstancedMesh) x.dispose();
      });
      env.dispose();
    },
  };
  return view;
}
