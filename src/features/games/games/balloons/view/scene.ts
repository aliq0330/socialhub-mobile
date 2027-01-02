import * as THREE from 'three';

import { isGone } from '../../../kit/arena/party';
import type { AvatarCreatorConfig } from '@/features/avatar/public';

import { zoom } from '../../../kit/arena/zoom';
import type { Input } from '../../../kit/arena/types';
import type { PartyScene } from '../../../kit/arena/useParty';
import { createConfetti } from '../../../kit/stage/confetti';
import { createFx } from '../../../kit/stage/fx';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { disposeScene, spotTexture } from '../../../kit/stage/studio';
import { together } from '../../../kit/stage/together';
import { TIME } from '../engine/body';
import { HZ, isleAt, isles as groundAt, ringAt, solid, windAt, type Field } from '../engine/isles';
import { ARENAS, type MapId, type ModeId } from '../engine/maps';
import { GIANT } from '../engine/modes';
import { FLAG, REACH, aimAt, flagsOf, helpFor, shotAt, type Happened, type View } from '../engine/sim';
import { TEAMS, type BalloonLook, type SkyLook } from '../skins';

import { createAims } from './aims';
import { loadArena, type Foot } from './arena';
import { createBalloons, createShreds } from './balloons';
import type { Look } from './look';
import { createPlayers, gunModel, type Shown } from './players';
import { SEA, SUN } from './sky';
import { WORLDS } from './worlds';

export interface BalloonsStyle {
  /** What is played, and where: known before the match begins, so that nothing has to be built while playing. */
  map: MapId; mode: ModeId;
  /** From the game's store. */
  balloon: BalloonLook; gun: readonly [string, string, string]; sky: SkyLook; burst: readonly string[]; trail: readonly string[] | null;
  /** The ring on the rival a shot would find. */
  guide: boolean; trails: boolean; shake: boolean; motion: boolean;
  crew: readonly AvatarCreatorConfig[]; mine: number;
  /** The store's fitting room: this good is shown from near, nobody plays. */
  show?: 'balloon' | 'gun' | 'sky' | 'burst' | 'trail' | null;
}
export interface Moment {
  v: View; seat: number; running: boolean; fresh: Happened[];
  /** Places of the names over the heads: x, y (0..1 of the picture) and 1 = shown, for every seat. */
  tags: number[];
  /** A friend who falls: x, y, 1 = in sight (2 = nobody falls); the way to turn (radians, 0 = up). */
  sos: [number, number, number, number];
  /** How fast I am. */
  speed: number;
}
const DANCES = ['Dance1', 'Dance2', 'Dance3', 'Dance4', 'Cheer'] as const; // i18n-ignore: clip names
const wrap = (a: number): number => { let v = a % 6.283185307179586; if (v > Math.PI) v -= 6.283185307179586; if (v < -Math.PI) v += 6.283185307179586; return v; };

export async function buildBalloons(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: BalloonsStyle, look: Look, on: { frame(dt: number, mine: Input): PartyScene<View> | null; input(): Input; moment(m: Moment): void }): Promise<StageScene> {
  // a cheerful sky keeps its colours: this curve only bends the brightest
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.25, 900);
  const { map, mode } = style;
  const { isles: ISLES, gifts: GIFTS } = ARENAS[map];
  const world = WORLDS[map];
  const arena = await loadArena(quality, map, mode, style.sky);
  /** Where the party at the end stands: on the ship further back, or its rail would hide them. */
  const aft = map === 'pirate' ? -6.2 : 0;
  const calm: Field = { map, mode: 'team', long: 1e7 };
  scene.add(arena.group);
  // only people and what they carry are lit by lamps; the isles bring their own light
  const hemi = new THREE.HemisphereLight(new THREE.Color(arena.look.fill).lerp(new THREE.Color('#FFFFFF'), 0.4), { isles: '#8FB070', candy: '#E8A8C8', pirate: '#C8B088', space: '#5A6AC0' }[map], 2.1 * arena.look.fillPower);
  const key = new THREE.DirectionalLight(arena.look.sun, 0.95 * arena.look.power);
  key.position.copy(SUN);
  scene.add(hemi, key);
  const seats = style.crew.length;
  const balloons = createBalloons(arena.air, SUN, seats, quality.detail);
  scene.add(balloons.group);
  const players = await createPlayers(scene, style.crew, style.mine, quality, balloons, { mine: style.balloon, gun: style.gun, trail: style.trail, trails: style.trails, motion: style.motion });
  await together(players.first, players.all);
  const aims = createAims({ air: arena.air, map, mode, detail: quality.detail, seats });
  scene.add(aims.group);
  const fx = createFx(quality.detail < 1 ? 150 : 320, -60);
  const shreds = createShreds(arena.air, quality.detail < 0.7 ? 60 : quality.detail < 1 ? 110 : 220);
  scene.add(fx.group, shreds.mesh);
  const paper = createConfetti([TEAMS[0], '#FFFFFF', TEAMS[1], '#FF5A6A', '#46B9FF'], quality.detail < 1 ? 120 : 240);
  scene.add(paper.mesh);
  const spot = spotTexture(64, 1.6);

  /* ------------------------------------------------ darts, bombs, the gift, ropes, the ring on a rival */
  const dartGeo = new THREE.CapsuleGeometry(0.085, 0.3, 4, 10).rotateX(Math.PI / 2);
  const darts = Array.from({ length: 28 }, () => { const m = new THREE.Mesh(dartGeo, new THREE.MeshBasicMaterial({ toneMapped: false })); m.visible = false; m.frustumCulled = false; scene.add(m); return m; });
  const bombGeo = new THREE.SphereGeometry(0.34, 20, 16);
  const bombs = Array.from({ length: 8 }, () => {
    const g = new THREE.Group(); const m = new THREE.Mesh(bombGeo, new THREE.MeshLambertMaterial()); const band = new THREE.Mesh(new THREE.TorusGeometry(0.345, 0.045, 8, 28), new THREE.MeshLambertMaterial({ color: '#FFFFFF' })); const knot = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.14, 10), m.material); knot.position.y = -0.38;
    g.add(m, band, knot); g.visible = false; g.traverse((o) => { o.frustumCulled = false; }); scene.add(g); return { g, m };
  });
  const gift = new THREE.Group();
  { const box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.52, 0.62), new THREE.MeshLambertMaterial({ color: '#FF5C93' })); const a = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.54, 0.14), new THREE.MeshLambertMaterial({ color: '#FFF3B8' })); const b = a.clone(); b.rotation.y = Math.PI / 2;
    const bow = [-1, 1].map((s) => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.04, 8, 16), a.material); m.position.set(s * 0.12, 0.34, 0); m.rotation.set(0, 0, s * 0.5); return m; });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 16).scale(1, 1.18, 1), new THREE.MeshLambertMaterial({ color: '#58D8A0' })); ball.position.y = 1.55; const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.8, 5), new THREE.MeshBasicMaterial({ color: '#F6EFE2' })); cord.position.y = 0.7;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: spot, color: '#FFE68A', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.55 })); halo.scale.setScalar(3.4);
    gift.add(box, a, b, ...bow, ball, cord, halo); gift.visible = false; scene.add(gift); }
  const ropeGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 12, true).translate(0, 0.5, 0).rotateX(Math.PI / 2);
  const ropes = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(ropeGeo, new THREE.ShaderMaterial({ uniforms: { k: { value: 1 }, sag: { value: 0 } }, vertexShader: /* i18n-ignore: shader code */ 'uniform float sag; varying float v; void main() { v = position.z; vec4 q = modelMatrix * vec4(position, 1.0); q.y -= sin(v * 3.14159) * sag; gl_Position = projectionMatrix * viewMatrix * q; }', fragmentShader: /* i18n-ignore: shader code */ 'uniform float k; varying float v; void main() { float t = step(0.5, fract(v * k * 2.2)); gl_FragColor = vec4(mix(vec3(1.0, 0.93, 0.75), vec3(0.95, 0.35, 0.28), t), 1.0);\n#include <colorspace_fragment>\n}' })); m.visible = false; m.frustumCulled = false; scene.add(m); return m; });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.6, 40), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, toneMapped: false }));
  ring.renderOrder = 12; ring.visible = false; ring.frustumCulled = false; scene.add(ring);

  /* ------------------------------------------------ play */
  const lights = style.crew.map(() => new THREE.Color(1, 1, 1));
  const eye = new THREE.Vector3(0, 30, 60); const aim = new THREE.Vector3(0, 4, 0);
  const [wantEye, wantAim, head, shot, muzzle, wind, hand] = Array.from({ length: 7 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  const place = arena.place;
  const begun = new Map<number, { x: number; y: number; z: number; t: number }>();
  const sizes = style.crew.map(() => 1);
  let told = -1;
  let time = 0;
  let clock = -1;
  let aspect = 1;
  let jolt = 0;
  let cut = true;
  let phase = '';
  let since = 0;
  let fov = 60;
  let back = 8;
  let party = false;
  let shotAgo = 9;
  let ready = 0;
  let turn = 0;
  let watched = -1;

  const puff = (x: number, y: number, z: number, n: number, power: number, size: number) => fx.burst(x, y, z, '#FFFFFF', quality.detail < 1 ? Math.ceil(n * 0.6) : n, power, size, 0.8, { solid: 0.75, grow: size * 0.9, bright: 0.85, drag: 2.6 });
  const flash = (x: number, y: number, z: number, by: number, team: number, big: number) => {
    const own = by === style.mine && by >= 0;
    const colors = own && style.burst.length ? style.burst : [TEAMS[team === 1 ? 1 : 0]];
    shreds.burst(x, y, z, colors, Math.round((quality.detail < 1 ? 12 : 22) * big), 9, 0.34);
    fx.burst(x, y, z, '#FFFFFF', 7, 5, 0.9, 0.22, { grow: -1.5, bright: 1.6 });
    fx.wave(x, y, z, '#FFFFFF', 1.5 * big, 0.26);
  };
  const boom = (x: number, y: number, z: number, team: number) => {
    if (team < 0) {
      // a cannon ball: fire, black smoke, splinters
      fx.wave(x, y, z, '#FFD08A', REACH.blast, 0.42); fx.burst(x, y, z, '#FF9A3C', quality.detail < 1 ? 16 : 30, 13, 1.3, 0.45, { bright: 1.7, grow: 1 });
      fx.burst(x, y, z, '#4A4650', quality.detail < 1 ? 10 : 20, 7, 1.7, 1.2, { solid: 0.8, grow: 1.6, bright: 0.5, drag: 2.4 }); shreds.burst(x, y, z, ['#A8693A', '#6B4226', '#E0AE68'], quality.detail < 1 ? 12 : 26, 13, 0.4);
      return;
    }
    fx.wave(x, y, z, '#FFFFFF', REACH.blast * 0.95, 0.4); fx.wave(x, y, z, TEAMS[team === 1 ? 1 : 0], REACH.blast * 0.7, 0.55);
    puff(x, y, z, 26, 10, 1.5); shreds.burst(x, y, z, [TEAMS[team === 1 ? 1 : 0], '#FFFFFF'], quality.detail < 1 ? 14 : 30, 13, 0.4);
  };
  const happened = (e: Happened, v: View) => {
    const [, kind, seat, x, y, z, n] = e;
    const mine = seat === v.me && seat >= 0;
    if (kind === 'fire') { players.fired(seat); const has = players.muzzle(seat, muzzle); const [a, b, c] = has ? [muzzle.x, muzzle.y, muzzle.z] : [x, y, z]; fx.burst(a, b, c, '#FFF3C8', 5, 3, 0.42, 0.16, { bright: 1.5 }); if (mine) jolt = Math.max(jolt, 0.16); }
    else if (kind === 'pop') { flash(x, y, z, seat, v.team[n]!, 1); players.struck(n); players.startled(n); balloons.jolt(n, 1); if (n === v.me) jolt = Math.max(jolt, 0.6); }
    else if (kind === 'hit') { players.struck(n); fx.burst(x, y, z, '#FFE08A', 12, 7, 0.42, 0.5, { bright: 1.4 }); if (n === v.me) jolt = Math.max(jolt, 0.6); }
    else if (kind === 'miss' || kind === 'block') fx.burst(x, y, z, kind === 'block' ? '#BFE8FF' : '#FFFFFF', 6, 4, 0.34, 0.35, { bright: 1.1 });
    else if (kind === 'lob') players.lobbed(seat);
    else if (kind === 'boom') { boom(x, y, z, seat < 0 ? -1 : v.team[seat] ?? 0); const o = v.own; if (o) jolt = Math.max(jolt, 1.1 - Math.hypot(o.x - x, o.y - y, o.z - z) / 16); }
    else if (kind === 'thrown') { players.struck(n); balloons.jolt(n, 1); }
    else if (kind === 'dash') { players.pushed(seat); puff(x, y - 0.6, z, 5, 3, 0.5); }
    else if (kind === 'shove') { players.struck(n); balloons.jolt(n, 1); fx.burst(x, y, z, '#FFE08A', 14, 9, 0.5, 0.45, { bright: 1.5 }); fx.wave(x, y, z, '#FFFFFF', 1.8, 0.28); if (mine || n === v.me) jolt = Math.max(jolt, 0.7); }
    else if (kind === 'flap') { puff(x, y + 0.2, z, 5, 2.4, 0.5); balloons.jolt(seat, 0.5); }
    else if (kind === 'jump') puff(x, y + 0.1, z, 5, 2.6, 0.45);
    else if (kind === 'land') puff(x, y + 0.12, z, Math.min(14, 4 + n), 3.4, 0.5);
    else if (kind === 'super') { fx.wave(x, y + 0.4, z, '#A8ECFF', 3.6, 0.45); puff(x, y + 0.2, z, 20, 7, 0.9); if (mine) jolt = Math.max(jolt, 0.5); }
    else if (kind === 'got') { fx.wave(x, y, z, '#58D8A0', 3, 0.5); fx.burst(x, y, z, '#FFE68A', 24, 8, 0.5, 0.7, { bright: 1.4 }); }
    else if (kind === 'gift') fx.wave(x, y, z, '#FFE68A', 2.6, 0.6);
    else if (kind === 'saved') { fx.wave(x, y, z, '#7CFFC4', 3.4, 0.6); fx.burst(x, y, z, '#7CFFC4', 24, 8, 0.5, 0.7, { bright: 1.4 }); }
    else if (kind === 'out') {
      const low = world.below === 'sea' ? SEA + 0.4 : -13; const many = quality.detail < 1 ? 16 : 26;
      fx.burst(x, low, z, world.splash, many, 9, 2.4, 0.8, { solid: world.below === 'space' ? 0 : 0.75, grow: 2.2, bright: world.below === 'space' ? 1.4 : 0.85, drag: 2.6 }); fx.wave(x, low, z, TEAMS[v.team[n]!]!, 5, 0.6);
      // water stands up where somebody fell in
      if (world.below === 'sea') for (let i = 0; i < 12; i += 1) { const a = i * 0.5236; fx.bit(x + Math.sin(a) * 0.7, low, z + Math.cos(a) * 0.7, Math.sin(a) * 2.6, 9 + (i % 3) * 2.5, Math.cos(a) * 2.6, '#E8FAFF', 0.9, 1.3, { fall: 16, solid: 0.7, grow: 0.5, bright: 0.95 }); }
    }
    else if (kind === 'crown') { const c = n === 0 || n === 1 ? TEAMS[n]! : '#FFFFFF'; fx.wave(0, 7.5, 0, c, 6, 0.7); fx.burst(0, 8.5, 0, c, quality.detail < 1 ? 12 : 26, 8, 0.6, 0.8, { bright: 1.5 }); }
    else if (kind === 'stole' || kind === 'home' || kind === 'spill') { const c = kind === 'home' ? '#7CFFC4' : '#FFE68A'; fx.wave(x, y, z, c, 2.8, 0.5); fx.burst(x, y, z, c, 18, 7, 0.5, 0.6, { bright: 1.4 }); if (mine) jolt = Math.max(jolt, 0.3); }
    else if (kind === 'brought') { fx.wave(x, y, z, '#FFE68A', 4.5, 0.7); paper.burst(x, y + 2, z, 0.2, 9); fx.burst(x, y, z, TEAMS[v.team[seat]!]!, 26, 9, 0.6, 0.8, { bright: 1.4 }); }
    else if (kind === 'bump') { aims.bump(n); fx.burst(x, y, z, '#FFFFFF', Math.min(16, 5 + n * 2), 6, 0.5, 0.35, { bright: 1.3 }); if (n > 3) fx.wave(x, y, z, '#FFB3C8', 2 + n * 0.3, 0.35); }
    else if (kind === 'goal') { const t = n === 1 ? 1 : 0; aims.goal(t); fx.wave(x, y, z, TEAMS[t], 9, 0.9); fx.wave(x, y, z, '#FFFFFF', 6, 0.6); shreds.burst(x, y, z, ['#FF4F7B', '#FFF4DC', TEAMS[t]], quality.detail < 1 ? 40 : 90, 17, 0.6); paper.burst(x, y + 3, z, 0.3, 15); jolt = Math.max(jolt, 0.8); }
    else if (kind === 'back') { fx.wave(x, y + 1, z, '#7CFFC4', 3, 0.6); fx.burst(x, y + 1, z, '#FFFFFF', 18, 6, 0.6, 0.6, { bright: 1.3 }); }
    else if (kind === 'filled') { fx.burst(x, y + 1.2, z, '#7CFFC4', 14, 5, 0.4, 0.6, { bright: 1.4 }); balloons.jolt(seat, 0.8); }
    else if (kind === 'swept') { fx.wave(x, y, z, '#FFB3DC', 2.4, 0.35); fx.burst(x, y, z, '#FFE08A', 14, 9, 0.5, 0.45, { bright: 1.4 }); players.struck(seat); if (mine) jolt = Math.max(jolt, 0.8); }
    else if (kind === 'pulse') { fx.burst(x, y + 0.3, z, '#8CF4FF', 16, 8, 0.6, 0.5, { bright: 1.6 }); if (mine) jolt = Math.max(jolt, 0.9); }
    else if (kind === 'ring') { fx.wave(x, y, z, '#8CF4FF', 3.4, 0.4); fx.burst(x, y, z, '#C6A8FF', 22, 10, 0.5, 0.6, { bright: 1.6 }); if (mine) jolt = Math.max(jolt, 0.4); }
    else if (kind === 'ride') fx.burst(x, y, z, '#FFE68A', 10, 4, 0.4, 0.4, { bright: 1.4 });
    else if (kind === 'bounce') { fx.wave(x, y + 0.2, z, '#FFB3DC', 2.6, 0.35); fx.burst(x, y + 0.2, z, '#FF8CC8', 12, 6, 0.45, 0.5, { bright: 1.2 }); }
    else if (kind === 'storm') { for (const [i, m] of v.men.entries()) if (!(m[7] & FLAG.out)) { flash(m[0], m[1] + 2.7, m[2], -1, v.team[i]!, 1); balloons.jolt(i, 1); } }
    else if (kind === 'round') { paper.burst(0, 9, 0, 0.3, 15); }
  };

  /** Between the camera and the head stands an isle: the camera comes closer. */
  const free = (from: THREE.Vector3, dx: number, dy: number, dz: number, far: number): number => {
    for (let t = 0.8; t <= far; t += 0.45) {
      const [x, y, z] = [from.x + dx * t, from.y + dy * t, from.z + dz * t];
      for (let i = 0; i < ISLES.length; i += 1) if (solid(ISLES[i]!, place[i]!, x, y, z, 0.36)) return Math.max(1.2, t - 0.6);
    }
    return far;
  };
  const noFeet: (Foot | null)[] = Array.from({ length: seats }, () => null);

  /* ------------------------------------------------ the fitting room: one good at a time, no match */
  let blast = 1;
  let blown = style.burst;
  const model = style.show === 'gun' ? gunModel(style.gun) : null;
  if (model) { model.scale.setScalar(4.4); scene.add(model); }
  const showroom = (dt: number, what: NonNullable<BalloonsStyle['show']>): true => {
    const slow = style.motion ? 1 : 0;
    const a = Math.sin(time * 0.4) * 0.5 * slow;
    const me = Math.max(0, style.mine);
    const men: (Shown | null)[] = Array.from({ length: seats }, () => null);
    const feet = [...noFeet];
    const body: Shown = { x: 0, y: 1.2, z: -30, r: Math.PI, vx: 0, vy: 0, vz: 0, flags: FLAG.ground, n: 3, team: 0, light: arena.lightAt(0, 1.2, -30, lights[me]!) };
    let [ex, ey, ez, lx, ly, lz, angle] = [a * 3 - 1.6, 3.4, -36.4, 0, 3.2, -30, 46];
    if (what === 'balloon') { body.r = Math.PI + 0.5 + a; [ex, ey, ez, lx, ly, lz, angle] = [-0.4, 3.9, -34.6, 0, 3.55, -30, 42]; }
    else if (what === 'gun' && model) { model.position.set(0, 3.25, -30); model.rotation.set(0.08, -Math.PI / 2 - 0.45 + time * 0.5 * slow, 0); [ex, ey, ez, lx, ly, lz, angle] = [0, 3.5, -34.2, 0, 3.25, -30, 42]; }
    else if (what === 'sky') { [ex, ey, ez, lx, ly, lz, angle] = [-20 + a * 4, 15, -46, 4, 3, 4, 62]; }
    else if (what === 'burst') {
      if (blown !== style.burst) { blown = style.burst; blast = 1.2; }
      // Without movement the burst stands still at its best moment (also the photograph of the store).
      if (!style.motion && blast > 0.12 && blast < 0.5) dt = 0;
      blast += dt; if (blast > 1.5) { blast = 0; flash(0, 4.1, -30, style.mine, 0, 1.7); }
      [ex, ey, ez, lx, ly, lz, angle] = [0, 4.2, -34.8, 0, 4.0, -30, 48];
    } else if (what === 'trail') {
      const t = time * 0.9 + 0.8; const r = 2.6;
      Object.assign(body, { x: Math.sin(t) * r, z: -30 + Math.cos(t) * r * 0.5, y: 3 + Math.sin(t * 2) * 0.5, vx: Math.cos(t) * 5, vz: -Math.sin(t) * 2.5, vy: 0.4, r: Math.atan2(Math.cos(t), -Math.sin(t) * 0.5), flags: FLAG.glide });
      if (style.trail) for (let n = 0; n < 4; n += 1) fx.bit(body.x + (Math.random() - 0.5) * 0.4, body.y + 0.4 + Math.random() * 0.8, body.z + (Math.random() - 0.5) * 0.4, 0, -0.2, 0, style.trail[Math.floor(Math.random() * style.trail.length)]!, 0.5, 1.9, { grow: -0.12, bright: 1.1, solid: 0.95 });
      [ex, ey, ez, lx, ly, lz, angle] = [0, 4.6, -36.4, 0, 4.1, -30, 62];
    }
    if (what === 'balloon' || what === 'trail') { men[me] = body; feet[me] = { x: body.x, y: body.y, z: body.z, team: 0, mine: true }; }
    camera.position.set(ex, ey, ez); camera.lookAt(lx, ly, lz); camera.fov = angle * (aspect < 0.95 ? 1.3 : 1); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    players.close(true);
    players.update(dt, time, men, camera, wind.set(0, 0, 0), null);
    arena.update(dt, { c: (style.motion ? time : 2) * HZ, seed: 0, field: calm, windX: 0, windZ: 0, feet, motion: style.motion, hold: null, eye: camera.position });
    fx.update(dt); shreds.update(dt, wind);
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
      if (!f) {
        // not here yet: round the isles
        const a = time * 0.08 * slow + 0.6;
        players.update(dt, time, [], camera, wind.set(0, 0, 0), null);
        arena.update(dt, { c: time * HZ * slow, seed: 0, field: calm, windX: 0, windZ: 0, feet: noFeet, motion: style.motion, hold: null, eye: camera.position });
        aims.group.visible = false;
        fx.update(dt); shreds.update(dt, wind);
        camera.position.set(Math.sin(a) * 50, 20, Math.cos(a) * 50); camera.lookAt(0, 0, 0); camera.fov = aspect < 0.95 ? 74 : 56; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
        eye.copy(camera.position); aim.set(0, 0, 0);
        return true;
      }
      const v = f.v;
      if (v.ph !== phase) {
        if (v.ph === 'count') { look.face(v.own ? v.own.r : 0); cut = phase !== 'intro'; begun.clear(); watched = -1; }
        if (v.ph === 'end') cut = true;
        phase = v.ph; since = 0;
      }
      since += dt;
      /* ---- the clock by which isles, darts and wind move: smooth, close to what the server says */
      if (clock < 0 || Math.abs(v.c - clock) > 12) clock = v.c; else { if (v.ph === 'play') clock += dt * HZ; clock += (v.c - clock) * Math.min(1, dt * 5); }
      const field: Field = { map: v.map, mode: v.mode, long: v.long };

      const all = told < 0 ? [] : v.ev.filter((e) => e[0] > told);
      told = Math.max(told, v.ev.at(-1)?.[0] ?? 0, 0);
      // my own shot is seen and heard when I press, not when the server says so
      const fresh: Happened[] = all.filter((e) => !(e[1] === 'fire' && e[2] === v.me));
      shotAgo += dt;
      if (v.own && v.ph === 'play') { const left = v.own.fc; if (left > ready + 6 && shotAgo > 0.25) { shotAgo = 0; const o = v.own; const e: Happened = [v.k, 'fire', v.me, o.x, o.y + 1.4, o.z, 0]; fresh.push(e); } ready = left; }
      const over = v.ph === 'end' || v.ph === 'over';

      const w = windAt(field, clock, v.seed, v.ph === 'play' ? v.wind : 0);
      wind.set(w.x * w.power, 0, w.z * w.power);

      /* ---- everybody */
      const now = groundAt(field, Math.floor(clock));
      const men: (Shown | null)[] = [];
      const feet: (Foot | null)[] = [];
      const won = v.wins[0] === v.wins[1] ? -1 : v.wins[0] > v.wins[1] ? 0 : 1;
      const best = over ? v.team.flatMap((x, i) => (!isGone(v, i) && (won === -1 || x === won) ? [i] : [])).sort((p, q) => v.points[q]! - v.points[p]!) : [];
      const rest = over ? v.team.flatMap((_, i) => (best.includes(i) || isGone(v, i) ? [] : [i])) : [];
      for (let i = 0; i < seats; i += 1) {
        const light = lights[i]!;
        const team = v.team[i];
        const m = v.men[i];
        if (team === undefined || !m || isGone(v, i)) { men[i] = null; feet[i] = null; continue; }
        if (over) {
          const q = best.indexOf(i);
          if (q >= 0) { const row = q >= 4 ? 1 : 0; const j = q % 4; men[i] = { x: [-0.7, 0.7, -2.1, 2.1][j]!, y: 0, z: (j > 1 ? 3.7 : 4.4) - row * 1.3 + aft, r: 0, vx: 0, vy: 0, vz: 0, flags: FLAG.ground, n: 3, team, clip: DANCES[q % DANCES.length], light: arena.lightAt(0, 0, 4, light) }; }
          else { const j = rest.indexOf(i); const s = j % 2 ? 1 : -1; men[i] = { x: s * (4.1 + Math.floor(j / 2) * 1.1), y: 0, z: 2.4 - Math.floor(j / 2) * 0.7 + aft, r: -s * 0.5, vx: 0, vy: 0, vz: 0, flags: FLAG.ground, n: 0, team, clip: j % 2 ? 'Clap' : 'Sad', light: arena.lightAt(0, 0, 4, light) }; } // i18n-ignore: clip names
          feet[i] = { x: men[i]!.x, y: 0, z: men[i]!.z, team, mine: false };
          continue;
        }
        const at = f.at[i];
        const o = i === v.me ? v.own : null;
        const flags = o ? flagsOf(o) : m[7];
        if (!at || flags & FLAG.out) { men[i] = null; feet[i] = null; continue; }
        const [x, z, r] = at;
        let y = at[3] ?? 0;
        const onto = o ? o.on : m[10];
        if (flags & FLAG.ground && onto >= 0) { const top = place[onto]!.y; if (Math.abs(y - top) < 0.55) y = top; }
        const waits = v.ph === 'intro' || v.ph === 'count';
        const glad = v.ph === 'won' && team === v.last && since > 0.4 && (flags & FLAG.ground) !== 0;
        men[i] = { x, y, z, r, vx: o ? o.vx : m[4], vy: o ? o.vy : m[5], vz: o ? o.vz : m[6], flags, n: o ? o.n : m[8], team, light: arena.lightAt(x, y, z, light), ...(waits ? { clip: 'Idle' } : glad ? { clip: 'Cheer' } : {}) }; // i18n-ignore: clip names
        if (waits || v.ph === 'won') Object.assign(men[i]!, { vx: 0, vy: 0, vz: 0 });
        feet[i] = { x, y, z, team, mine: i === v.me };
      }
      players.close(over);
      arena.update(dt, { c: clock, seed: v.seed, field, windX: wind.x, windZ: wind.z, feet, motion: style.motion, hold: v.mode === 'king' && !over ? v.aim.hold : null, eye: camera.position, party: over });

      /* ---- camera */
      const me = v.me >= 0 && !over ? men[v.me] ?? null : null;
      const portrait = aspect < 0.95;
      const speed = me ? Math.hypot(me.vx, me.vy, me.vz) : 0;
      let wantFov = portrait ? 67 : 56;
      let soft = 1;
      // the own figure fills a third of the height of a phone on its side, a quarter of an upright one (docs/BALLOONS.md)
      const reach = 5.35 * zoom() + (portrait ? 1.0 : 0);
      const behind = (s: Shown, yaw: number, pitch: number, d: number) => {
        head.set(s.x, s.y + 2.05, s.z);
        const cp = Math.cos(pitch); const [fx_, fy, fz] = [Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp];
        const lift = 0.16; const l = Math.hypot(fx_, fy - lift, fz);
        const go = free(head, -fx_ / l, -(fy - lift) / l, -fz / l, d);
        back = go < back ? go : Math.min(go, back + dt * 7);
        wantEye.set(head.x - (fx_ / l) * back, head.y - ((fy - lift) / l) * back, head.z - (fz / l) * back);
        wantAim.set(head.x + fx_ * 12, head.y + fy * 12 + 0.5, head.z + fz * 12);
      };
      if (over) {
        const d = portrait ? 9.6 : 6.6; const a = Math.sin(time * 0.25 * slow) * 0.25;
        wantEye.set(Math.sin(a) * d, aft ? 2.6 : 2.1, 4 + aft + Math.cos(a) * d); wantAim.set(0, portrait ? 2.3 : 2.05, 3.6 + aft); wantFov = portrait ? 60 : 50;
        soft = 1 - Math.exp(-dt * 4);
      } else if (v.ph === 'intro') {
        // round the isles and down behind one's own back
        const k = Math.min(1, 1 - v.t / TIME.intro); const s = k * k * (3 - 2 * k); const p = 1 - s;
        const from = me ?? { x: 0, y: 1.2, z: -28, r: 0 } as Shown;
        const side = Math.cos(from.r) > 0 ? 1 : -1;
        const a = p * 2.5; const d = 9 + p * 40;
        wantEye.set(from.x * s - Math.sin(from.r + a) * d * (1 - s) - Math.sin(from.r) * reach * s, (from.y + 3.3) * s + (15 + 14 * p) * p, from.z * s - side * Math.cos(a) * d * (1 - s) - Math.cos(from.r) * reach * s);
        wantAim.set(0, 1 + s * 1.5, 0); wantFov = portrait ? 76 : 62;
        soft = 1 - Math.exp(-dt * 9);
      } else if (me) {
        behind(me, look.yaw, look.pitch, reach * (1 + Math.min(0.10, speed * 0.004 * slow)));
        wantFov += Math.min(6, speed * 0.2) * slow;
        soft = 1 - Math.exp(-dt * 20);
      } else {
        // out, or watching: with somebody who still flies, a friend first
        const mineTeam = v.me >= 0 ? v.team[v.me] : -1;
        const alive = men.flatMap((m, i) => (m ? [i] : []));
        if (watched < 0 || !men[watched]) watched = alive.find((i) => v.team[i] === mineTeam) ?? alive[0] ?? -1;
        const s = watched >= 0 ? men[watched] : null;
        if (s && v.ph !== 'won') {
          // turned by the finger, or slowly by itself
          behind(s, v.me >= 0 ? look.yaw : s.r + Math.sin(time * 0.1) * 0.6, v.me >= 0 ? Math.min(look.pitch, -0.12) : -0.22, reach * 1.35); soft = 1 - Math.exp(-dt * 4);
        } else { const a = time * 0.1 * slow; wantEye.set(Math.sin(a) * 34, 15, Math.cos(a) * 34); wantAim.set(0, 1, 0); soft = 1 - Math.exp(-dt * 2.4); }
      }
      if (cut) { soft = 1; back = reach; }
      cut = false;
      eye.lerp(wantEye, soft); aim.lerp(wantAim, soft); fov += (wantFov - fov) * Math.min(1, dt * 5);
      jolt = Math.max(0, jolt - dt * 2.8);
      const sh = style.shake && style.motion ? jolt * jolt * 0.24 : 0;
      camera.position.set(eye.x + Math.sin(time * 61) * sh, eye.y + Math.sin(time * 73) * sh, eye.z + Math.cos(time * 57) * sh);
      camera.lookAt(aim);
      camera.fov = fov;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();

      balloons.window(me && v.ph === 'play' ? aspect : 0);
      players.update(dt, time, men, camera, wind, fx);
      for (const e of fresh) happened(e, v);
      aims.update(dt, time, { aim: v.aim, k: v.k, team: v.team, me: v.me, men, ring: v.ph === 'intro' ? 1e6 : ringAt(field, clock), over, motion: style.motion }, style.trails ? fx : null);

      /* ---- darts and bombs: where they are follows from when they left */
      let [d, b] = [0, 0];
      const known = new Set<number>();
      for (const s of v.shots) {
        known.add(s[0]);
        const [x, y, z] = shotAt(s, clock);
        let from = begun.get(s[0]);
        if (!from) { from = { x, y, z, t: time }; if (s[1] === 0 && players.muzzle(s[2], muzzle)) from = { x: muzzle.x, y: muzzle.y, z: muzzle.z, t: time }; else if (s[1] === 1 && players.hand(s[2], hand)) from = { x: hand.x, y: hand.y, z: hand.z, t: time }; begun.set(s[0], from); }
        // out of the hand onto its way
        const k = Math.min(1, (time - from.t) / (s[1] === 0 ? 0.09 : 0.22));
        const [px, py, pz] = [from.x + (x - from.x) * k, from.y + (y - from.y) * k, from.z + (z - from.z) * k];
        const team = v.team[s[2]] === 1 ? 1 : 0;
        if (s[1] === 0) {
          const m = darts[d]; d += 1; if (!m) continue;
          m.visible = true; m.position.set(px, py, pz); m.lookAt(px + s[7], py + s[8], pz + s[9]); m.material.color.set(TEAMS[team]).lerp(WHITE, 0.25);
          if (style.trails) fx.bit(px, py, pz, 0, 0, 0, TEAMS[team], 0.3, 0.2, { grow: -1, bright: 1.1, solid: 0.3 });
        } else {
          const q = bombs[b]; b += 1; if (!q) continue;
          const wob = Math.sin(time * 18 + s[0]) * 0.1;
          q.g.visible = true; q.g.position.set(px, py, pz); q.g.rotation.set(time * 5, s[0], time * 3); q.g.scale.set(1 + wob, 1 - wob, 1 + wob); q.m.material.color.set(TEAMS[team]);
          if (style.trails && Math.random() < dt * 40) fx.bit(px, py, pz, 0, 0.3, 0, '#FFFFFF', 0.36, 0.5, { solid: 0.6, grow: 0.5, bright: 0.9 });
        }
      }
      for (let i = d; i < darts.length; i += 1) darts[i]!.visible = false;
      for (let i = b; i < bombs.length; i += 1) bombs[i]!.g.visible = false;
      for (const id of begun.keys()) if (!known.has(id)) begun.delete(id);

      /* ---- ropes from friend to friend */
      let r = 0;
      if (!over) for (let i = 0; i < seats && r < ropes.length; i += 1) {
        const m = v.men[i]; const other = m?.[9] ?? -1;
        if (!m || !(m[7] & FLAG.save) || other < 0 || !men[i] || !men[other]) continue;
        const rope = ropes[r]!; r += 1;
        if (!players.hand(i, hand)) hand.set(men[i]!.x, men[i]!.y + 1.3, men[i]!.z);
        shot.set(men[other]!.x, men[other]!.y + 1.95, men[other]!.z);
        rope.visible = true; rope.position.copy(hand); rope.lookAt(shot); const l = hand.distanceTo(shot); rope.scale.set(0.04, 0.04, Math.max(0.1, l)); rope.material.uniforms.k!.value = l; rope.material.uniforms.sag!.value = Math.max(0, 0.5 - l * 0.04);
      }
      for (; r < ropes.length; r += 1) ropes[r]!.visible = false;

      /* ---- the gift */
      gift.visible = v.gift >= 0 && !over;
      if (gift.visible) { const g = GIFTS[v.gift]!; const p = place[g.on]!; gift.visible = !p.gone; gift.position.set(p.x + g.x, p.y + 1.3 + Math.sin(time * 2) * 0.14 * slow, p.z + g.z); gift.rotation.y = time * 0.9 * slow; }

      /* ---- whom a shot would find */
      turn += 1;
      const own = v.own;
      const bodies = v.men.map((m, i) => ({ x: men[i]?.x ?? m[0], y: men[i]?.y ?? m[1], z: men[i]?.z ?? m[2], vx: m[4], vy: m[5], vz: m[6], n: m[8], team: v.team[i]! as 0 | 1, out: m[7] & FLAG.out ? 1 as const : 0 as const, safe: m[7] & FLAG.safe ? 9 : 0, fall: m[7] & FLAG.fall ? 1 as const : 0 as const, g: m[7] & FLAG.ground ? 1 as const : 0 as const, spent: 0 as const }));
      let found = -1;
      if (me && own && v.ph === 'play' && own.fall === 0) found = aimAt(bodies, { x: me.x, y: me.y, z: me.z, team: v.team[v.me]! }, look.yaw, look.pitch, 36, v.aim.big).seat;
      ring.visible = style.guide && ((found >= 0 && !!men[found]) || (found === -2 && !!v.aim.big));
      if (ring.visible) {
        const m = men[found];
        if (m) { shot.set(m.x, m.y + (m.n > 0 ? 2.6 : 1.1), m.z); if (m.n > 0) balloons.place(found, 0, shot); } else { const b = v.aim.big!; shot.set(b[0], b[1], b[2]); shot.addScaledVector(head.copy(camera.position).sub(shot).normalize(), GIANT.r); }
        ring.position.lerp(shot, ring.userData.seat === found ? 0.5 : 1); ring.userData.seat = found;
        ring.quaternion.copy(camera.quaternion); const far = camera.position.distanceTo(ring.position); ring.scale.setScalar((0.75 + far * 0.022) * (1 + Math.sin(time * 7) * 0.05 * slow));
        ring.material.color.set(own && own.am > 0 ? '#FFFFFF' : '#FF8A7A');
      }
      if (me && turn % 4 === 0) {
        // the nearest rival that can be seen well enough
        let near: [number, number, number] | null = null; let least = 26;
        bodies.forEach((q, i) => { if (q.team === v.team[v.me] || q.out || q.fall || !men[i]) return; const l = Math.hypot(q.x - me.x, q.y - me.y, q.z - me.z); const off = Math.abs(wrap(Math.atan2(q.x - me.x, q.z - me.z) - look.yaw)); const cost = l + off * 7; if (l < 24 && cost < least) { least = cost; near = [q.x - me.x, q.y - me.y, q.z - me.z]; } });
        look.foe(v.ph === 'play' ? near : null);
      }

      paper.step(dt, 9);
      if (over) {
        if (!party && since > 0.35) { party = true; paper.burst(0, 7, 3, 0.16, 8); }
        else if (party && style.motion && Math.random() < dt * 1.6) { const c = won === -1 ? '#FFFFFF' : TEAMS[won]!; const x = (Math.random() - 0.5) * 18; const y = 6 + Math.random() * 6; fx.wave(x, y, -7, c, 2.6, 0.4); shreds.burst(x, y, -7, [c, '#FFFFFF'], 14, 9, 0.5); }
      }
      fx.update(dt);
      shreds.update(dt, wind);

      const tags: number[] = [];
      // names of rivals far away would only lie on top of each other
      const mine_ = v.me >= 0 ? v.team[v.me] : -1;
      for (let i = 0; i < seats; i += 1) {
        const s = men[i];
        if (!s || (i === v.me && !over) || v.ph === 'intro' || (over && !best.slice(0, 4).includes(i)) || (!over && mine_ !== v.team[i] && camera.position.distanceToSquared(shot.set(s.x, s.y, s.z)) > 1150)) { tags.push(0, 0, 0); continue; }
        sizes[i]! += ((s.n > 0 ? 4.0 : 2.35) - sizes[i]!) * Math.min(1, dt * 6);
        shot.set(s.x, s.y + sizes[i]!, s.z).project(camera);
        tags.push((shot.x + 1) / 2, (1 - shot.y) / 2, shot.z < 1 && Math.abs(shot.x) < 1.05 && Math.abs(shot.y) < 1.05 ? 1 : 0);
      }
      /* ---- a friend who needs a rope */
      const sos: Moment['sos'] = [0, 0, 2, 0];
      if (me && v.ph === 'play') {
        let who = helpFor(bodies.map((q, i) => (i === v.me ? { ...q, g: 1 as const } : q)), v.me);
        if (who < 0) who = bodies.findIndex((q, i) => i !== v.me && q.team === v.team[v.me] && !q.out && q.fall === 1 && Math.hypot(q.x - me.x, q.z - me.z) < 22);
        if (who >= 0) { shot.set(bodies[who]!.x, bodies[who]!.y + 1, bodies[who]!.z).applyMatrix4(camera.matrixWorldInverse); const hid = shot.z > 0; const a = Math.atan2(shot.x, shot.y); shot.applyMatrix4(camera.projectionMatrix); const inside = !hid && Math.abs(shot.x) < 0.92 && Math.abs(shot.y) < 0.86; sos[0] = (shot.x + 1) / 2; sos[1] = (1 - shot.y) / 2; sos[2] = inside ? 1 : 0; sos[3] = a; }
      }
      on.moment({ v, seat: f.seat, running: f.running, fresh, tags, sos, speed });
      return true;
    },
    lighten() { arena.lighten(); },
    dispose() { players.dispose(); arena.dispose(); fx.dispose(); spot.dispose(); disposeScene(scene); },
  };
}
const WHITE = new THREE.Color(1, 1, 1);
