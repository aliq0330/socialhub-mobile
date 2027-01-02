import * as THREE from 'three';

import { isGone } from '../../../kit/arena/party';
import type { AvatarCreatorConfig } from '@/features/avatar/public';

import { zoom } from '../../../kit/arena/zoom';
import type { Input } from '../../../kit/arena/types';
import type { PartyScene } from '../../../kit/arena/useParty';
import { crewLooks } from '../../../kit/stage/crewLooks';
import { createConfetti } from '../../../kit/stage/confetti';
import type { FinishLook } from '../../../kit/stage/ultra';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { disposeScene, spotTexture } from '../../../kit/stage/studio';
import { together } from '../../../kit/stage/together';
import { TIME, sizeOf } from '../engine/body';
import { BALL_R, ORBS, Z, anchor, keep } from '../engine/field';
import { HOOKS, PLACE_IDS, TOGETHER } from '../engine/places';
import { FLAG, heatOf, type Happened, type View } from '../engine/sim';
import { TEAMS, type BallLook, type ClawLook, type GliderLook } from '../skins';

import { createBall } from './ball';
import { loadCars } from './cars';
import { createFx } from '../../../kit/stage/fx';
import type { Look } from './look';
import { createPlayers, type Shown } from './players';
import { MIRRORED, SUN, loadStreet } from './street';
import { loadPlace, type Square } from './place';

export interface GiantballStyle {
  /** From the game's store. */
  ball: BallLook; rope: string | null; glider: GliderLook; claw: ClawLook; sky: readonly [string, string, string, string]; boom: readonly string[];
  /** The ring where the hook would catch now. */
  guide: boolean; trails: boolean; shake: boolean; motion: boolean;
  crew: readonly AvatarCreatorConfig[]; mine: number;
  /** Where it is played: a number of `PLACE_IDS`. */
  place: number;
  /** The store's fitting room: this good is shown from near, nobody plays. */
  show?: 'ball' | 'rope' | 'claw' | 'glider' | 'sky' | 'boom' | null;
}
export interface Moment {
  v: View; seat: number; running: boolean; fresh: Happened[];
  /** Places of the names over the heads: x, y (0..1 of the picture) and 1 = shown, for every seat. */
  tags: number[];
  /** The ball in the picture: x, y, 1 = in sight; the way to turn (radians, 0 = up); metres. */
  ball: [number, number, number, number, number];
  /** How fast I am. */
  speed: number;
}
/** A cold night with warm lamps. */
const ULTRA: FinishLook = { glow: 0.5, from: 1.7, shadows: [0, 0.0005, 0.004], lights: [1.03, 1.0, 0.98], saturation: 1.14, corners: 0.2 };
const DANCES = ['Victory', 'Shuffle', 'K_pop', 'Celebrate', 'Hip_hop', 'Macarena', 'Samba', 'Twist'] as const; // i18n-ignore: clip names

export async function buildGiantball(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number; ultra?: boolean }, style: GiantballStyle, look: Look, on: { frame(dt: number, mine: Input): PartyScene<View> | null; input(): Input; moment(m: Moment): void }): Promise<StageScene> {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 700);
  const where = PLACE_IDS[style.place] ?? 'street';
  const square: Square | null = where === 'street' ? null : await loadPlace(where, quality, { sky: style.sky, seam: style.ball.seam, motion: style.motion });
  const street = square ?? await loadStreet(quality, { sky: style.sky, seam: style.ball.seam });
  scene.add(street.group);
  // only people, cars and wings are lit by lamps; the street brings its own light
  const hemi = new THREE.HemisphereLight(square?.lamps.over ?? '#E8ECFF', square?.lamps.under ?? '#5A4C78', square?.lamps.soft ?? 1.9);
  const key = new THREE.DirectionalLight(square?.lamps.key ?? '#FFF1DC', square?.lamps.hard ?? 1.9);
  key.position.copy(SUN);
  hemi.layers.enable(MIRRORED); key.layers.enable(MIRRORED);
  scene.add(hemi, key);
  const ball = createBall(style.ball, quality.detail, street.shine, street.haze);
  scene.add(ball.group);
  const cars = await loadCars(scene, street.lightAt, square?.thing);
  const players = createPlayers(scene, crewLooks(style.crew, quality.detail), style.mine, quality, { rope: style.rope, glider: style.glider, claw: style.claw, trails: style.trails });
  await together(players.first, players.all);
  const fx = createFx(quality.detail < 1 ? 150 : 340);
  scene.add(fx.group);
  const paper = createConfetti(style.boom.length ? style.boom : ['#FF5A3C', '#FFFFFF', '#2F9BFF', '#FFD23F'], quality.detail < 1 ? 120 : 260);
  scene.add(paper.mesh);
  const seats = style.crew.length;
  const spot = spotTexture(64, 1.8);

  /* ------------------------------------------------ burning spheres, and the ring where the hook would catch */
  const orbs = ORBS.map(([x, y, z]) => {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 2), new THREE.MeshBasicMaterial({ color: '#FFB13B', toneMapped: false }));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: spot, color: '#FF6A1E', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); halo.scale.setScalar(5);
    const band = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.05, 6, 40), new THREE.MeshBasicMaterial({ color: '#FFE08A', toneMapped: false }));
    core.layers.enable(MIRRORED); g.add(core, halo, band); g.position.set(x, y, z); scene.add(g);
    return { g, core, band, size: 1 };
  });
  const mark = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.86, 36), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.85, depthWrite: false, depthTest: false, toneMapped: false }));
  mark.renderOrder = 12; mark.visible = false; mark.frustumCulled = false;
  scene.add(mark);
  const stand = new THREE.Group();
  { const top = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.5, 0.7, 48), new THREE.MeshLambertMaterial({ color: '#3A3F5C' })); top.position.y = 0.35;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.07, 8, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#FFFFFF', toneMapped: false })); rim.position.y = 0.7;
    stand.add(top, rim); stand.traverse((o) => o.layers.enable(MIRRORED)); stand.visible = false; scene.add(stand); }
  const rim = (stand.children[1] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material;

  /* ------------------------------------------------ play */
  const lights = style.crew.map(() => new THREE.Color(1, 1, 1));
  const glow = new THREE.Color();
  const eye = new THREE.Vector3(0, 30, 60);
  const aim = new THREE.Vector3(0, 12, 0);
  const wantEye = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const wantAim = new THREE.Vector3();
  const head = new THREE.Vector3(0, 2, 0);
  const shot = new THREE.Vector3();
  const b = { x: 0, y: 13, z: 0, vx: 0, vy: 0, vz: 0 };
  let told = -1;
  let time = 0;
  let aspect = 1;
  let jolt = 0;
  let close = 0;
  let cut = true;
  let phase = '';
  let since = 0;
  let size = 1;
  let cheer = 0;
  let scorer = -1;
  let goalAt: [number, number, number] = [0, 5, Z];
  let fov = 62;
  let turn = 0;
  let party = false;
  let spray = 0;
  /** The ball as it is drawn: in the snow it grows. */
  let wide = BALL_R;
  /** How strongly each team holds the ball together, 0..1. */
  const grips = [0, 0];

  /** Where shadows are drawn: a little in front of the camera, on the ground. */
  const spotOn = { x: 0, z: 0 };
  const focus = () => {
    camera.getWorldDirection(shot);
    const flat = Math.hypot(shot.x, shot.z) || 1;
    spotOn.x = camera.position.x + (shot.x / flat) * 20;
    spotOn.z = camera.position.z + (shot.z / flat) * 20;
    return spotOn;
  };
  const goalBlast = (x: number, y: number, z: number, n: number) => {
    cheer = 1;
    const tones = style.boom.length ? style.boom : [TEAMS[n]!, '#FFFFFF', TEAMS[n]!];
    tones.forEach((c, i) => { fx.burst(x, y, z, c, Math.floor((quality.detail < 1 ? 70 : 170) / tones.length), 34, 1.5, 1.5, { drag: 1.9, fall: 5, bright: 1.6, grow: -0.6 }); if (i < 3) fx.wave(x, y, z, c, 15 + i * 9, 0.7 + i * 0.25); });
    paper.burst(x * 0.7, Math.max(6, y), z - Math.sign(z) * 14, 0.42, 22);
    street.hit(z < 0 ? 0 : 1, x, y);
  };
  const happened = (e: Happened, v: View) => {
    const [, kind, seat, x, y, z, n] = e;
    const mine = seat === v.me && seat >= 0;
    const tone = seat >= 0 ? TEAMS[v.team[seat]!]! : '#FFFFFF';
    const hot = v.ball.hot > 0;
    if (kind === 'shot') {
      ball.hit(0.3 + n / 40);
      fx.burst(x, y, z, hot ? '#FF8A2B' : tone, 26, 16, 0.9, 0.55, { grow: -0.6, bright: 1.3 });
      fx.wave(x, y, z, hot ? '#FF7A22' : tone, hot ? 9 : 5.5, 0.45);
      if (mine) jolt = Math.max(jolt, 0.55 + n * 0.008);
    } else if (kind === 'bounce') { ball.hit(Math.min(0.8, n / 40)); if (n > 9) { fx.burst(x, y < 5.4 ? 0.3 : y, z, '#B9B4C8', 12, 7, 1.6, 0.7, { solid: 0.2, grow: 2, bright: 0.35 }); if (n > 20) jolt = Math.max(jolt, 0.22); } }
    else if (kind === 'post') { ball.hit(0.8); fx.burst(x, y, z, '#FFFFFF', 22, 13, 0.6, 0.6, { fall: 10, bright: 1.4 }); jolt = Math.max(jolt, 0.4); }
    else if (kind === 'crash') fx.burst(x, y + 0.8, z, '#FFC46A', 18, 11, 0.42, 0.7, { fall: 16, bright: 1.5 });
    else if (kind === 'charge') fx.burst(x, y, z, tone, 8, 4, 0.9, 0.35, { bright: 0.9 });
    else if (kind === 'hook') { if (n === 1) fx.burst(x, y, z, tone, 9, 5, 0.45, 0.4, { bright: 1.3 }); }
    else if (kind === 'land') fx.burst(x, 0.2, z, '#A9A4BC', 12, 6, 1.3, 0.6, { solid: 0.2, grow: 1.6, bright: 0.35 });
    else if (kind === 'jump') { if (n > 0) fx.burst(x, y, z, '#CFE6FF', 8, 4, 0.7, 0.35, { bright: 0.6 }); }
    else if (kind === 'flat' || kind === 'tackle' || kind === 'down') { fx.burst(x, y + 1, z, '#FFE08A', 14, 8, 0.5, 0.7, { fall: 8, bright: 1.5 }); if (mine || n === v.me) jolt = Math.max(jolt, 0.8); }
    else if (kind === 'save') { fx.wave(x, y, z, '#7CFFC4', 7, 0.6); fx.burst(x, y, z, '#7CFFC4', 24, 11, 0.6, 0.7, { bright: 1.3 }); }
    else if (kind === 'orb') { fx.wave(x, y, z, '#FF8A2B', 6, 0.6); fx.burst(x, y, z, '#FF8A2B', 34, 12, 0.8, 0.7, { bright: 1.4 }); }
    else if (kind === 'puff') { fx.burst(x, y, z, '#EAF2FF', quality.detail < 1 ? 40 : 90, 15, 1.9, 1.1, { solid: 0.5, grow: 1.4, fall: 7, bright: 0.9 }); fx.wave(x, y, z, '#FFFFFF', 9, 0.5); jolt = Math.max(jolt, 0.35); }
    else if (kind === 'giant') { const c = TEAMS[n]!; ball.hit(0.9); fx.wave(x, y, z, c, 13, 0.6); fx.wave(x, y, z, '#FFFFFF', 8, 0.45); fx.burst(x, y, z, c, 44, 17, 1.0, 0.7, { bright: 1.5, grow: -0.6 }); jolt = Math.max(jolt, 0.4); }
    else if (kind === 'grab') { ball.hit(0.6); fx.burst(x, y + 4.5, z, '#FFC23F', 20, 9, 0.6, 0.6, { fall: 9, bright: 1.4 }); jolt = Math.max(jolt, 0.3); }
    else if (kind === 'go') fx.wave(0, 13, 0, style.ball.seam, 16, 0.8);
    else if (kind === 'golden') fx.wave(b.x, b.y, b.z, '#FFB13B', 26, 1.1);
    else if (kind === 'goal') {
      cheer = 1; scorer = n; goalAt = [x, y, z]; size = 0;
      goalBlast(x, y, z, n);
      jolt = 1.3;
    }
  };

  /* ------------------------------------------------ the fitting room: one good at a time, no match */
  let blast = 1.6;
  let blown = style.boom;
  const showroom = (dt: number, what: NonNullable<GiantballStyle['show']>): true => {
    const slow = style.motion ? 1 : 0;
    const a = 0.5 + Math.sin(time * 0.3) * 0.5 * slow;
    const men: (Shown | null)[] = Array.from({ length: seats }, () => null);
    const me = Math.max(0, style.mine);
    const at = { x: 0, y: BALL_R + 0.1, z: 0 };
    const stands = { r: 0, vx: 0, vy: 0, vz: 0, hook: null, team: 0, light: lights[me]!.setRGB(1.15, 1.12, 1.15) };
    let [ex, ey, ez, lx, ly, lz, angle] = [Math.sin(a) * 19, 6.5, Math.cos(a) * 19, 0, 5.2, 0, 44];
    if (what === 'claw') {
      Object.assign(at, { x: 0, y: -40, z: 0 });
      men[me] = { ...stands, x: 0, y: 0, z: 0, r: Math.PI, flags: FLAG.ground | FLAG.pull, hook: [1.0, 2.1, -3.0] };
      [ex, ey, ez, lx, ly, lz, angle] = [1.5 + a * 1.2, 2.6, -6.4, 0.7, 1.9, -2.4, 40];
    } else if (what === 'rope') {
      Object.assign(at, { x: 0, y: BALL_R + 4.2, z: -13 });
      const [dy, dz] = [at.y - 1.5, at.z]; const l = Math.hypot(dy, dz);
      men[me] = { ...stands, x: 0, y: 0, z: 0, r: Math.PI, flags: FLAG.ground | FLAG.pull, hook: [0, at.y - (dy / l) * BALL_R, at.z - (dz / l) * BALL_R] };
      [ex, ey, ez, lx, ly, lz, angle] = [4.6 + a, 2.2, 3.4, 0, 3.2, -4.6, 56];
    } else if (what === 'glider') {
      Object.assign(at, { x: 9, y: BALL_R + 0.1, z: -34 });
      men[me] = { ...stands, x: 0, y: 11 + Math.sin(time * 1.3) * 0.3 * slow, z: 0, r: Math.PI, vz: -9, flags: FLAG.glide };
      [ex, ey, ez, lx, ly, lz, angle] = [-2.4 + a * 2.4, 14.4, 6.2, 0, 11.6, -1.4, 50];
    } else if (what === 'sky') {
      Object.assign(at, { x: 5, y: BALL_R + 0.1, z: -20 });
      [ex, ey, ez, lx, ly, lz, angle] = [Math.sin(a - 0.5) * 6, 3.2, 40, 0, 17, -20, 66];
    } else if (what === 'boom') {
      Object.assign(at, { x: 0, y: -40, z: 0 });
      if (blown !== style.boom) { blown = style.boom; blast = 9; }
      // Without movement the goal stands still at its best moment (also the photograph of the store).
      if (!style.motion && blast > 0.34 && blast < 1) { cheer = 0.7; dt = 0; }
      blast += dt;
      if (blast > 2.2) { blast = 0; goalBlast(0, 8, -(Z + 3), 1); }
      cheer = Math.max(0, cheer - dt / 1.6);
      [ex, ey, ez, lx, ly, lz, angle] = [6 * (a - 0.5), 7, -(Z - 40), 0, 10, -Z, 56];
    }
    ball.update(dt, { ...at, vx: 3 * slow, vy: 0, vz: 0, hot: 0, size: BALL_R, light: street.lightAt(at.x, at.z, glow) });
    cars.update(dt, null);
    camera.position.set(ex, ey, ez); camera.lookAt(lx, ly, lz); camera.fov = angle * (aspect < 0.95 ? 1.28 : 1); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    players.update(dt, time, men, camera, fx);
    street.update(dt, { ball: ball.group.position, radius: what === 'boom' ? 0.01 : BALL_R, hot: 0, score: [0, 0], cheer: what === 'boom' ? cheer : 0, scorer: 1, feet: what === 'rope' ? [[0, 0, 0]] : [] });
    paper.step(dt, 9);
    fx.update(dt);
    street.reflect(renderer, scene, camera, focus());
    return true;
  };

  return {
    scene, camera,
    resize(w, h) { aspect = w / Math.max(1, h); cut = true; },
    update(dt) {
      time += dt;
      if (style.show) return showroom(dt, style.show);
      look.turn(dt);
      const f = on.frame(dt, on.input());
      const slow = style.motion ? 1 : 0;
      const feet: [number, number, number][] = [];
      if (!f) {
        // not here yet: along the street
        const a = time * 0.1 * slow;
        ball.update(dt, { x: 0, y: 13 + Math.sin(time) * 0.4, z: 0, vx: 4 * slow, vy: 0, vz: 0, hot: 0, size: BALL_R, light: street.lightAt(0, 0, glow) });
        cars.update(dt, null);
        players.update(dt, time, [], camera, null);
        street.update(dt, { ball: ball.group.position, radius: BALL_R, hot: 0, score: [0, 0], cheer: 0, scorer: -1, feet });
        fx.update(dt);
        camera.position.set(Math.sin(a) * 20, 9, Math.cos(a) * 44); camera.lookAt(0, 12, 0); camera.fov = 66; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
        eye.copy(camera.position); aim.set(0, 12, 0);
        street.reflect(renderer, scene, camera, focus());
        return true;
      }
      const v = f.v;
      if (v.ph !== phase) {
        if (v.ph === 'count') { look.face(v.own ? v.own.r : 0); size = 0.02; cut = phase !== 'intro'; }
        if (v.ph === 'end') cut = true;
        phase = v.ph; since = 0;
      }
      since += dt;
      const fresh = told < 0 ? [] : v.ev.filter((e) => e[0] > told);
      told = Math.max(told, v.ev.at(-1)?.[0] ?? 0, 0);
      for (const e of fresh) happened(e, v);
      cheer = Math.max(0, cheer - dt / 3.6);
      const over = v.ph === 'end' || v.ph === 'over';
      const away = v.ph === 'goal' || over;

      /* ---- the ball */
      const t = f.things[0];
      b.x = t ? t[0]! : v.ball.x; b.y = t ? t[1]! : v.ball.y; b.z = t ? t[2]! : v.ball.z; b.vx = v.ball.vx; b.vy = v.ball.vy; b.vz = v.ball.vz;
      const waits = v.ph === 'intro' || v.ph === 'count';
      if (waits) { b.y += Math.sin(time * 1.6) * 0.35 * slow; b.vx = 3 * slow; }
      if (!away) size += (1 - size) * Math.min(1, dt * 6);
      const heat = Math.max(v.ball.hot > 0 ? 0.9 : 0, v.left <= 0 && !away ? 0.35 + heatOf(v.gold) * 0.65 : 0);
      if (over) { Object.assign(b, { x: 0, y: BALL_R + 0.2, z: -13, vx: 2 * slow, vy: 0, vz: 0 }); size = 1; }
      wide += ((over ? BALL_R : sizeOf(v.ball)) - wide) * Math.min(1, dt * 10);
      ball.update(dt, { ...b, hot: heat, size: wide * size, light: street.lightAt(b.x, b.z, glow) });
      grips.forEach((g, n) => { const hands = v.men.reduce((k, m, i) => k + (v.team[i] === n && (i === v.me && v.own ? v.own.rope === 2 && v.own.down === 0 : (m?.[7] ?? 0) & FLAG.pull) ? 1 : 0), 0); grips[n] = g + ((TOGETHER[Math.min(4, hands)]! - 1) / 0.75 - g) * Math.min(1, dt * 6); });
      ball.grip(grips[0]! >= grips[1]! ? TEAMS[0] : TEAMS[1], over ? 0 : Math.max(grips[0]!, grips[1]!));
      if (heat > 0.2 && size > 0.5 && !over) { spray += dt * 60 * heat; while (spray > 1) { spray -= 1; const a = Math.random() * 6.28; const h = Math.random() * 2 - 1; const r = Math.sqrt(1 - h * h) * 4.9; fx.bit(b.x + Math.cos(a) * r, b.y + h * 4.9, b.z + Math.sin(a) * r, b.vx * 0.25, 3, b.vz * 0.25, Math.random() < 0.4 ? '#FFC23F' : '#FF5A12', 2.1, 0.6, { grow: -1.8, bright: 0.8 }); } }

      /* ---- everybody */
      const men: (Shown | null)[] = [];
      const won = v.score[0] === v.score[1] ? -1 : v.score[0] > v.score[1] ? 0 : 1;
      const best = over ? v.team.flatMap((x, i) => (!isGone(v, i) && (won === -1 || x === won) ? [i] : [])).sort((p, q) => v.points[q]! - v.points[p]!) : [];
      const rest = over ? v.team.flatMap((_, i) => (best.includes(i) || isGone(v, i) ? [] : [i])) : [];
      for (let i = 0; i < seats; i += 1) {
        if (isGone(v, i)) { men[i] = null; continue; }
        const light = lights[i]!;
        const team = v.team[i]!;
        if (over && v.men[i]) {
          const w = best.indexOf(i);
          if (w >= 0) { const row = w >= 4 ? 1 : 0; const j = w % 4; men[i] = { x: [-0.62, 0.62, -1.9, 1.9][j]!, y: 0.7, z: (j > 1 ? 1.0 : 1.7) - row * 2, r: 0, vx: 0, vy: 0, vz: 0, flags: FLAG.ground, hook: null, team, clip: DANCES[w % DANCES.length], light: light.setRGB(1.15, 1.1, 1.1) }; }
          else { const j = rest.indexOf(i); men[i] = { x: (j % 2 ? 1 : -1) * (5.5 + Math.floor(j / 2) * 1.3), y: 0, z: -1.6 - Math.floor(j / 2) * 0.8, r: j % 2 ? -0.5 : 0.5, vx: 0, vy: 0, vz: 0, flags: FLAG.ground, hook: null, team, clip: 'Clap', light: light.setRGB(0.75, 0.75, 0.9) }; } // i18n-ignore: clip name
          feet[i] = [men[i]!.x, men[i]!.z, men[i]!.y];
          continue;
        }
        const at = f.at[i];
        const m = v.men[i];
        if (!at || !m) { men[i] = null; continue; }
        const o = i === v.me ? v.own : null;
        const [x, z, r, y = 0] = at;
        const flags = o ? (o.g ? FLAG.ground : 0) | (o.glide ? FLAG.glide : 0) | (o.rope === 1 ? FLAG.swing : 0) | (o.rope === 2 ? FLAG.pull : 0) | (o.ch > 0 ? FLAG.charge : 0) | (o.down > 0 ? FLAG.down : 0) | (o.pow > 0 ? FLAG.power : 0) | (o.safe > 0 && o.down === 0 ? FLAG.safe : 0) | (o.hk === 1 ? FLAG.fast : o.hk === 2 ? FLAG.double : 0) : m[7];
        let hook: [number, number, number] | null = null;
        if (flags & FLAG.swing) hook = o ? [o.hx, o.hy, o.hz] : [m[8], m[9], m[10]];
        else if (flags & FLAG.pull) { const [dx, dy, dz] = [x - b.x, y + 1.5 - b.y, z - b.z]; const l = Math.hypot(dx, dy, dz) || 1; hook = [b.x + (dx / l) * wide, b.y + (dy / l) * wide, b.z + (dz / l) * wide]; }
        street.lightAt(x, z, light).multiplyScalar(0.5).addScalar((i === v.me ? 0.85 : 0.62) + Math.min(0.25, y * 0.012));
        men[i] = { x, y, z, r, vx: o ? o.vx : m[4], vy: o ? o.vy : m[5], vz: o ? o.vz : m[6], flags, hook, team, light, ...(waits ? { clip: i === v.me ? 'Idle' : (['Idle', 'Relaxed', 'Hands_on_hips'] as const)[i % 3] } : {}) }; // i18n-ignore: clip names
        feet[i] = [x, z, y];
      }
      players.close(over);

      /* ---- spheres, cars, winners */
      orbs.forEach((q, i) => {
        const there = v.orbs[i] === 1 && !over;
        q.size += ((there ? 1 : 0) - q.size) * Math.min(1, dt * 8);
        q.g.visible = q.size > 0.03;
        q.g.scale.setScalar(q.size * (1 + Math.sin(time * 4 + i) * 0.06)); q.band.rotation.set(time * 1.3 + i, time * 0.9, 0); q.core.rotation.y = time;
        if (there && style.trails && Math.random() < dt * 9) { const [x, y, z] = ORBS[i]!; fx.bit(x + (Math.random() - 0.5), y, z + (Math.random() - 0.5), 0, 1.6, 0, '#FF8A2B', 0.7, 0.8, { bright: 1 }); }
      });
      cars.update(dt, over ? null : v.cars);
      stand.visible = over;
      if (over) {
        rim.color.set(won === -1 ? '#FFFFFF' : TEAMS[won]!);
        cheer = 0.8; scorer = won;
        if (!party && since > 0.35) { party = true; paper.burst(0, 9, -1, 0.2, 9); }
        else if (party && style.motion && Math.random() < dt * 1.4) { const x = (Math.random() - 0.5) * 34; const y = 18 + Math.random() * 14; const c = Math.random() < 0.5 && won !== -1 ? TEAMS[won]! : ['#FFD23F', '#FFFFFF', '#7CFFC4'][Math.floor(Math.random() * 3)]!; fx.burst(x, y, -26, c, 34, 15, 1.1, 1.3, { drag: 1.6, fall: 5, bright: 1.6 }); }
      }

      /* ---- camera */
      const me = v.me >= 0 && !over ? men[v.me] : null;
      const portrait = aspect < 0.95;
      const speed = me ? Math.hypot(me.vx, me.vy, me.vz) : 0;
      let wantFov = portrait ? 64 : 53;
      let ease = 1;
      if (over) {
        const d = portrait ? 11.5 : 8.6; const a = Math.sin(time * 0.25 * slow) * 0.28;
        wantEye.set(Math.sin(a) * d, 2.5, 1 + Math.cos(a) * d); wantAim.set(0, portrait ? 2.6 : 2.35, 0); wantFov = portrait ? 58 : 46;
        ease = 1 - Math.exp(-dt * 4);
      } else if (v.ph === 'intro') {
        // from high over the far goal down the whole street to the own back
        const k = Math.min(1, 1 - v.t / TIME.intro); const s = k * k * (3 - 2 * k);
        const side = me ? (Math.cos(me.r) > 0 ? 1 : -1) : 1;
        const [hx, hy, hz] = me ? [me.x - Math.sin(me.r) * 9, me.y + 4.4, me.z - Math.cos(me.r) * 9] : [0, 12, -40];
        const p = 1 - s;
        wantEye.set(hx * s + Math.sin(s * 3.6) * 17 * p, hy * s + (34 - s * 8) * p, hz * s + side * (66 - s * 40) * p);
        // round the ball, never through it
        mid.set(b.x, b.y, b.z); wantEye.sub(mid); const off = wantEye.length(); if (off < BALL_R + 12) wantEye.multiplyScalar((BALL_R + 12) / Math.max(1, off)); wantEye.add(mid);
        if (wantEye.y < hy) wantEye.y = hy;
        wantAim.set((me ? me.x : 0) * s * 0.4, 13 - s * 3, -side * 20 * p * (1 - s));
        wantFov = portrait ? 78 : 66;
      } else if (v.ph === 'goal' && since > 0.55 && style.motion) {
        const s = Math.sign(goalAt[2]) || 1; const k = since - 0.55;
        wantEye.set(goalAt[0] * 0.2 + Math.sin(k * 0.5) * 14, 11 + k * 1.2, s * (Z - 40 + k * 2.5)); wantAim.set(goalAt[0] * 0.5, 14, s * (Z + 2)); ease = 1 - Math.exp(-dt * 5);
      } else if (me) {
        // beside the ball the camera rises and looks down on both, so that the ball does not fill the picture
        const beside = size > 0.5 ? Math.max(0, 1 - Math.max(0, Math.hypot(b.x - me.x, b.y - me.y, b.z - me.z) - wide) / 13) : 0;
        close += (beside * beside * (3 - 2 * beside) - close) * Math.min(1, dt * 2.6);
        // the own figure fills a third of the height of a phone on its side, a quarter of an upright one (docs/GIANTBALL.md)
        const d = close * 1.1 + (5.15 * zoom() + (portrait ? 0.5 : 0)) * (1 + Math.min(0.08, speed * 0.002 * slow));
        head.set(me.x, me.y + 2.1, me.z);
        const cp = Math.cos(look.pitch);
        const [fx_, fy, fz] = [Math.sin(look.yaw) * cp, Math.sin(look.pitch), Math.cos(look.yaw) * cp];
        const o = { x: head.x - fx_ * d, y: Math.max(1.1, head.y - fy * d + 0.75 + close * 3.1), z: head.z - fz * d };
        keep(o, 0.9, () => undefined);
        // never inside the ball
        const [dx, dy, dz] = [o.x - b.x, o.y - b.y, o.z - b.z]; const l = Math.hypot(dx, dy, dz) || 1;
        if (size > 0.5 && l < wide + 1) { const k = (wide + 1) / l; o.x = b.x + dx * k; o.y = Math.max(1, b.y + dy * k); o.z = b.z + dz * k; }
        wantEye.set(o.x, o.y, o.z);
        // looks a little down, so that the own feet are in the picture
        wantAim.set(head.x + fx_ * 14, head.y + fy * 14 - (portrait ? 0.2 : 1.1) - close * 1.6, head.z + fz * 14);
        wantFov += Math.min(6, speed * 0.15) * slow + close * 5;
        ease = 1 - Math.exp(-dt * 22);
      } else {
        // watching: from the side, along with the ball
        const a = time * 0.05 * slow;
        wantEye.set(Math.sin(a) * 25, 15, Math.max(-60, Math.min(60, b.z + Math.cos(a) * 34))); wantAim.set(b.x * 0.7, b.y * 0.6 + 3, b.z); ease = 1 - Math.exp(-dt * 2.4);
      }
      if (cut) ease = 1;
      cut = false;
      eye.lerp(wantEye, ease); aim.lerp(wantAim, ease); fov += (wantFov - fov) * Math.min(1, dt * 5);
      jolt = Math.max(0, jolt - dt * 2.6);
      const sh = style.shake && style.motion ? jolt * jolt * 0.55 : 0;
      camera.position.set(eye.x + Math.sin(time * 61) * sh, eye.y + Math.sin(time * 73) * sh, eye.z + Math.cos(time * 57) * sh);
      camera.lookAt(aim);
      camera.fov = fov;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();

      players.update(dt, time, men, camera, fx);
      paper.step(dt, over ? 5 : 9);
      fx.update(dt);
      street.update(dt, { ball: ball.group.position, radius: wide * size, hot: heat, score: v.score, cheer, scorer, feet, step: v.ph === 'play' ? v.k : undefined, held: v.ball.held });

      /* ---- where the hook would catch */
      turn += 1;
      const own = v.own;
      const flying = !!me && !!own && style.guide && v.ph === 'play' && own.rope !== 1 && own.down === 0;
      if (flying && turn % 3 === 0) { const [sx, sz] = look.way(); const h = anchor({ x: own.x, y: own.y + 1.5, z: own.z }, sx, sz, HOOKS[own.hk]!.swing); mark.visible = !!h; if (h) mark.position.set(h.x, h.y, h.z); } else if (!flying) mark.visible = false;
      if (mark.visible) { mark.quaternion.copy(camera.quaternion); mark.scale.setScalar((0.8 + camera.position.distanceTo(mark.position) * 0.018) * (1 + Math.sin(time * 6) * 0.06)); }

      const tags: number[] = [];
      for (let i = 0; i < seats; i += 1) {
        const s = men[i];
        if (!s || i === v.me && !over || v.ph === 'intro' || v.ph === 'goal' || (over && !best.slice(0, 4).includes(i))) { tags.push(0, 0, 0); continue; }
        shot.set(s.x, s.y + (over ? 2.15 : 3.1), s.z).project(camera);
        tags.push((shot.x + 1) / 2, (1 - shot.y) / 2, shot.z < 1 && Math.abs(shot.x) < 1.05 && Math.abs(shot.y) < 1.05 ? 1 : 0);
      }
      shot.set(b.x, b.y, b.z).applyMatrix4(camera.matrixWorldInverse);
      const behind = shot.z > 0; const turnTo = Math.atan2(shot.x, shot.y);
      shot.applyMatrix4(camera.projectionMatrix);
      const inSight = !behind && Math.abs(shot.x) < 1 && Math.abs(shot.y) < 1;
      on.moment({ v, seat: f.seat, running: f.running, fresh, tags, ball: [(shot.x + 1) / 2, (1 - shot.y) / 2, inSight || !me || v.ph !== 'play' ? 1 : 0, turnTo, me ? Math.max(0, Math.hypot(b.x - me.x, b.y - me.y, b.z - me.z) - wide) : 0], speed });
      look.ball(me ? [b.x - me.x, b.y - me.y - 2, b.z - me.z] : null);
      street.reflect(renderer, scene, camera, focus());
      return true;
    },
    lighten() { street.lighten(); },
    ...(quality.ultra ? { finish: ULTRA } : {}),
    dispose() { players.dispose(); street.dispose(); fx.dispose(); spot.dispose(); disposeScene(scene); },
  };
}
