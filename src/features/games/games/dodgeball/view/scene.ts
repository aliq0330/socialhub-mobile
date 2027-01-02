import * as THREE from 'three';

import { isGone } from '../../../kit/arena/party';
import type { AvatarCreatorConfig } from '@/features/avatar/public';

import { zoom } from '../../../kit/arena/zoom';
import type { PartyScene } from '../../../kit/arena/useParty';
import type { Input } from '../../../kit/arena/types';
import { createConfetti } from '../../../kit/stage/confetti';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { Turner } from '../../../kit/stage/soft';
import { createShadows, disposeScene, spotTexture } from '../../../kit/stage/studio';
import { together } from '../../../kit/stage/together';
import { BALL, half } from '../engine/court';
import { PLACE_IDS } from '../engine/places';
import { FLAG, THROW, TIME, flight, roll, standing, target, type Ball, type Happened, type View } from '../engine/sim';
import { FLOORS, LIGHTS, TEAMS, pick, readLook } from '../skins';

import { createBalls, createTrails } from './ball';
import { createEffects } from './effects';
import { loadHall } from './hall';
import { createDots, createSkids } from './marks';
import { FAR, loadPlace, type Place } from './place';
import { loadPlayers, type Doing, type Loop, type Player } from './players';

export interface DodgeballStyle { camera: string; timing: boolean; shake: boolean; flash: boolean; motion: boolean; ball: string; floor: string; light: string; /** Number of the place (`PLACE_IDS`). */ place: number; mine: number; crew: readonly AvatarCreatorConfig[]; numbers: readonly number[]; team: readonly number[] }
export interface Moment { v: View; seat: number; running: boolean; fresh: Happened[] }
export interface DodgeballScene extends StageScene {
  /** The end: the winning seats dance in the middle, the others watch. */
  finale(winners: readonly number[]): void;
}
export interface Hooks { frame(dt: number, mine: Input): PartyScene<View> | null; input(): Input; moment(m: Moment): void; tags(at: number[]): void; looks(): readonly string[] }

/** Balls on the court at most: six, and the second ones of twins. */
const MOST = 8;
/** The rim of a ball that lies there, by its trick. */
const WAITS = ['#FFFFFF', '#39F0FF', '#C070FF', '#FFB030', '#A8FF3C'];
const DANCES: readonly Loop[] = ['Dance1', 'Dance2', 'Dance3', 'Dance4']; // i18n-ignore: clip names

export async function buildDodgeball(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: DodgeballStyle, on: Hooks): Promise<DodgeballScene> {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const weak = quality.detail < 1;
  const old = quality.detail < 0.7;
  const light = pick(LIGHTS, style.light);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0A0E1E');
  const camera = new THREE.PerspectiveCamera(46, 1, 0.25, style.place > 0 ? FAR : 60);
  const id = PLACE_IDS[style.place] ?? 'gym';
  const [hall, players] = await Promise.all([id === 'gym' ? loadHall(quality, pick(FLOORS, style.floor), light) : loadPlace(id, quality, pick(FLOORS, style.floor), light, style.motion), loadPlayers(quality)]);
  const place = id === 'gym' ? null : (hall as Place);
  scene.add(hall.group);
  // Only the people and the balls are lit by lamps; the hall brings its own light.
  const own = place?.look;
  const sky = new THREE.HemisphereLight(own?.sky ?? light.hall, own?.earth ?? '#8A7A92', own?.soft ?? 1.75);
  const key = new THREE.DirectionalLight(own?.key ?? '#FFFFFF', own?.hard ?? 2.1);
  if (id === 'beach') key.position.set(...own!.from);
  else key.position.set(-2.5, 7, 3.5 * (style.mine >= 0 && style.team[style.mine] === 1 ? -1 : 1));
  const rims = [0, 1].map((i) => { const l = new THREE.DirectionalLight(i === 0 ? light.blue : light.red, own?.rim ?? 0.9); l.position.set(i === 0 ? -5 : 5, 2.5, half(i) * 6); return l; });
  scene.add(sky, key, ...rims);

  const n = style.crew.length;
  const men: Player[] = style.crew.map((c, i) => { const p = players.make(i, c, style.team[i]!, style.numbers[i]!, i === style.mine); scene.add(p.root); return p; });
  const spot = spotTexture(64, 1.5);
  const shadows = createShadows(n + MOST, id === 'ice' ? 0.42 : 0.6);
  scene.add(shadows.mesh);
  const balls = createBalls(MOST, style.ball, weak);
  const trails = createTrails(MOST);
  scene.add(balls.mesh, trails.mesh);
  const fx = createEffects(scene, camera, spot, quality);
  const paper = createConfetti([TEAMS[0], TEAMS[1], '#FFD21F', '#FFFFFF', '#37E0A0']);
  scene.add(paper.mesh);

  /* ------------------------------------------------ marks on the floor */
  const flat = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2);
  const mark = (g: THREE.BufferGeometry, color: string, name = '') => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); m.renderOrder = 3; m.position.y = 0.02; m.visible = false; m.name = name; scene.add(m); return m; };
  // the timing of a catch: a ring that closes around my feet, and is there when the ball is
  const closing = mark(flat(new THREE.RingGeometry(0.93, 1, 56)), '#FFFFFF');
  const reticle = mark(flat(new THREE.RingGeometry(0.5, 0.6, 4, 1)), '#FFFFFF');
  const dots = createDots(weak ? 12 : 18);
  const skids = createSkids(weak ? 24 : 60, id);
  scene.add(dots.mesh, skids.mesh);
  // the light a flying ball throws on the floor, and the halo of a ball that waits to be picked up
  const pools = Array.from({ length: MOST }, () => { const m = new THREE.Mesh(flat(new THREE.PlaneGeometry(2, 2)), new THREE.MeshBasicMaterial({ map: spot, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); m.renderOrder = 2; m.position.y = 0.018; m.visible = false; scene.add(m); return m; });
  // calling for a ball: a bubble over the head
  const bubbles = men.map((_, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { tone: { value: new THREE.Color(TEAMS[style.team[i]!]) }, k: { value: 0 } },
    vertexShader: 'varying vec2 p; void main() { p = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 tone; uniform float k; varying vec2 p; void main() { vec2 q = p - vec2(0.0, 0.14); float body = smoothstep(0.74, 0.7, length(q)); float tip = step(abs(p.x), (p.y + 0.95) * 0.5) * step(p.y, -0.4) * step(-0.95, p.y);
      float b = length(q); float ball = smoothstep(0.42, 0.38, b); float seam = smoothstep(0.05, 0.02, min(abs(q.x), min(abs(q.y), abs(length(vec2(abs(q.x) - 0.42, q.y)) - 0.28))));
      float a = max(body, tip) * k; vec3 c = mix(vec3(1.0), mix(tone, vec3(1.0), seam * 0.85), ball); gl_FragColor = vec4(c, a);
      #include <colorspace_fragment>
      }`,
  })); m.renderOrder = 9; m.visible = false; scene.add(m); return m; });
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { tone: { value: new THREE.Color() }, k: { value: 0 } },
    vertexShader: 'varying vec2 p; void main() { p = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform vec3 tone; uniform float k; varying vec2 p; void main() { gl_FragColor = vec4(tone * k * (0.35 + 0.65 * dot(p, p) * 0.5), 1.0); }',
  }));
  flash.frustumCulled = false; flash.renderOrder = 50; flash.visible = false;
  scene.add(flash);

  /* ------------------------------------------------ play */
  const seen = men.map(() => ({ x: 0, z: 0, y: 0, vx: 0, vz: 0, known: false, cheer: 0, sad: 0 }));
  const flying = Array.from({ length: MOST }, () => ({ at: new THREE.Vector3(0, -5, 0), turn: new THREE.Quaternion(), axis: new THREE.Vector3(1, 0, 0), known: false, last: new THREE.Vector3(), since: 0, n: -1, s: -1, vy: 0, press: 0 }));
  const rest: number[] = men.map(() => 0);
  const turns = men.map(() => new Turner());
  let told = -1;
  let time = 0;
  let picture = 0;
  let aspect = 1;
  let jolt = 0;
  let punch = 0;
  let burst = 0;
  let pause = 0;
  let cut = true;
  let round = 0;
  let winners: readonly number[] | null = null;
  let since = 0;
  const eye = new THREE.Vector3(0, 6, 14);
  const aim = new THREE.Vector3(0, 0.8, 0);
  const wantEye = new THREE.Vector3();
  const wantAim = new THREE.Vector3();
  const v3 = new THREE.Vector3();
  const palm = new THREE.Vector3();
  const spin = new THREE.Quaternion();
  const tagAt: number[] = Array.from({ length: n * 3 }, () => 0);
  /** Whose balls look how: from the words the phones told each other. */
  const looks = new Map<string, ReturnType<typeof readLook>>();
  const lookAt = (seat: number): { trail: readonly [string, string]; burst: readonly [string, string]; glove: readonly [string, string] | null; number: string } => {
    const word = on.looks()[seat] ?? '';
    let l = looks.get(word);
    if (!l) { l = readLook(word); looks.set(word, l); }
    const own = TEAMS[style.team[seat] === 1 ? 1 : 0]!;
    return { trail: l.trail ?? [own, '#FFFFFF'], burst: l.burst ?? [own, '#FFFFFF'], glove: l.glove, number: l.number };
  };
  const big = (k: number, tone: string) => { if (!style.flash || !style.motion) return; burst = Math.max(burst, k); (flash.material.uniforms.tone!.value as THREE.Color).set(tone); };

  const happened = (e: Happened, v: View) => {
    const [, kind, seat, x, y, z, power, other] = e;
    const mine = seat === v.me && seat >= 0;
    const about = mine || (other === v.me && other >= 0);
    if (kind === 'throw') {
      const l = lookAt(seat);
      men[seat]?.thrown(false);
      if (!style.motion) return;
      fx.wave(x, y, z, 0.55 + power * 0.6, 0.28, false, l.trail);
      fx.fan(5 + power * 8, x, y, z, 1.6 + power * 2, 0.13, 0.3, l.trail, 2);
      if (mine) jolt = Math.max(jolt, 0.12 + power * 0.22);
    } else if (kind === 'pass') men[seat]?.thrown(true);
    else if (kind === 'hit') {
      const l = lookAt(other);
      const size = 1.1 + power * 0.9;
      hall.flare(style.team[other]!, 0.75 + power * 0.25);
      hall.cheer(1.6 + power);
      for (const [i, s] of seen.entries()) if (style.team[i] === style.team[other]) s.cheer = Math.max(s.cheer, 1.2);
      if (!style.motion) { fx.glow(x, y, z, 1.1, 0.25, l.burst[1]); return; }
      fx.glow(x, y, z, 2.1 + power * 1.4, 0.2, l.burst[1]);
      fx.wave(x, y, z, size * 1.35, 0.42, false, l.burst, 1);
      fx.wave(x, 0.04, z, size * 2.3, 0.6, true, l.burst);
      fx.fan(26 + power * 26, x, y, z, 3.4 + power * 3.2, 0.2, 0.6, l.burst);
      jolt = Math.max(jolt, style.shake ? (about ? 1 : 0.55) : 0);
      punch = Math.max(punch, about ? 1 : 0.4);
      big(about ? 0.5 : 0.2, l.burst[0]);
      pause = about ? 0.085 : 0.035;
    } else if (kind === 'catch' || kind === 'perfect') {
      const own = TEAMS[style.team[seat] === 1 ? 1 : 0]!;
      const l: readonly [string, string] = lookAt(seat).glove ?? [kind === 'perfect' ? '#FFD84A' : own, '#FFFFFF'];
      men[seat]?.caught();
      hall.flare(style.team[seat]!, 1);
      hall.cheer(2.4);
      seen[seat]!.cheer = 0.9;
      if (!style.motion) { fx.glow(x, y, z, 1.1, 0.3, l[0]); return; }
      fx.glow(x, y, z, kind === 'perfect' ? 3.2 : 2.2, 0.26, l[0]);
      fx.wave(x, y, z, 1.25, 0.5, false, l, 1);
      fx.wave(x, 0.04, z, 2.4, 0.7, true, l);
      fx.wave(x, 0.05, z, 1.5, 0.45, true, ['#FFFFFF', l[0]]);
      fx.fan(kind === 'perfect' ? 46 : 28, x, y, z, 3, 0.17, 0.75, l, 3);
      jolt = Math.max(jolt, style.shake ? (about ? 0.7 : 0.25) : 0);
      punch = Math.max(punch, about ? 1.2 : 0.3);
      big(about ? 0.42 : 0.14, l[0]);
    } else if (kind === 'back') { if (style.motion) fx.fan(10, x, 1, z, 2, 0.15, 0.5, [TEAMS[style.team[seat] === 1 ? 1 : 0]!, '#FFFFFF']); }
    else if (kind === 'near') {
      if (!style.motion) return;
      // a breath of light where the ball went by, and the camera leans in for a moment
      const l = lookAt(other).trail;
      const b = v.balls.find((q) => q.by === other && q.s === 2);
      const d = b ? Math.hypot(b.vx, b.vz) || 1 : 1;
      for (let i = 0; i < (weak ? 4 : 9); i += 1) { const k = (i / 8 - 0.5) * 1.5; fx.speck(x + (b ? (b.vx / d) * k : 0), 1 + Math.random() * 0.5, z + (b ? (b.vz / d) * k : 0), b ? b.vx * 0.22 : 0, 0.2, b ? b.vz * 0.22 : 0, 0, 0.32, 0.22, l[0]); }
      if (mine) { punch = Math.max(punch, 0.65); jolt = Math.max(jolt, style.shake ? 0.18 : 0); }
    } else if (kind === 'dead') { if (style.motion) { const l = lookAt(seat).trail; fx.fan(7 + power * 8, x, Math.max(0.12, y), z, 1.8 + power * 1.6, 0.14, 0.4, l); fx.wave(x, 0.03, z, 0.7 + power * 0.5, 0.35, true, l); } }
    else if (kind === 'bounce') { if (style.motion && power > 1.4) fx.fan(4, x, 0.1, z, 0.9, 0.1, 0.25, ['#FFE9C8', '#FFFFFF']); }
    else if (kind === 'slide' || kind === 'jump' || kind === 'tumble') { if (style.motion) fx.fan(id === 'beach' || id === 'ice' ? 12 : 6, x, 0.08, z, id === 'beach' ? 1.9 : 1.2, 0.16, 0.45, id === 'beach' ? ['#E8B878', '#FFE9C8'] : ['#BFD0FF', '#FFFFFF'], 1); }
    else if (kind === 'return') { if (style.motion && seat >= 0) { fx.wave(x, 0.04, z, 1.6, 0.6, true, ['#5CFFA8', '#FFFFFF']); fx.fan(16, x, 0.6, z, 2, 0.16, 0.6, ['#5CFFA8', '#FFFFFF'], 1); } }
    else if (kind === 'shake') { if (style.motion) { fx.wave(x, 0.04, z, 3.2, 0.7, true, ['#FFC24A', '#FFFFFF'], 1); fx.wave(x, 0.05, z, 1.9, 0.5, true, ['#FF7A2A', '#FFE2B0']); fx.fan(weak ? 12 : 30, x, 0.1, z, 3.6, 0.22, 0.7, ['#E8B070', '#FFF0D0']); } jolt = Math.max(jolt, style.shake ? 0.9 : 0); }
    else if (kind === 'spring') { if (style.motion) { fx.wave(x, y, z, 1.1, 0.35, false, ['#9CFF2E', '#FFFFFF']); fx.fan(10, x, y, z, 2.4, 0.14, 0.4, ['#9CFF2E', '#FFFFFF']); } }
    else if (kind === 'breath') { hall.flare(style.team[seat]!, 0.9); hall.cheer(2.5); if (style.motion) { fx.wave(x, 0.05, z, 2.2, 0.8, true, ['#FFE14A', '#FFFFFF'], 1); fx.fan(26, x, 0.5, z, 2.4, 0.16, 0.9, ['#FFE14A', '#FFFFFF'], -2); } }
    else if (kind === 'go') { hall.cheer(2); hall.flare(-1, 0.8); }
    else if (kind === 'point') { hall.cheer(4); if (power >= 0) { hall.flare(power, 1); if (style.motion) paper.burst(0, 3.2, half(power) * 4.5, 0.07, 6); } }
  };

  /** Which way a player's loop goes when nothing is played. */
  const pastime = (v: View, i: number): Loop | null => {
    const m = v.men[i]!;
    if (v.ph === 'point' && v.last >= 0) return v.team[i] === v.last ? (standing(m) ? DANCES[i % 4]! : 'Cheer') : m.m === 5 ? 'Shame' : 'Sad'; // i18n-ignore: clip names
    if (m.m === 5) return seen[i]!.cheer > 0 ? 'Cheer' : (['Idle', 'Clap', 'Sad'] as const)[(i + Math.floor(time / 5)) % 3]!; // i18n-ignore: clip names
    if (v.ph === 'count' && v.round === 1 && v.t > TIME.count) return i % 3 === 0 ? 'Excited' : 'Idle'; // i18n-ignore: clip names
    return null;
  };

  players.start();
  await together(players.first, players.all);

  return {
    scene, camera,
    resize(w, h) { aspect = w / Math.max(1, h); cut = true; },
    finale(list) { winners = list; since = 0; hall.cheer(9); hall.flare(list.length ? style.team[list[0]!]! : -1, 1); if (style.motion) paper.burst(0, 3.4, 0, 0.075, 6.4); },
    update(dt) {
      time += dt;
      since += dt;
      picture += 1;
      const f = on.frame(dt, on.input());
      const tall = Math.max(0, Math.min(1, (1.3 - aspect) / 0.8));
      if (!f) {
        for (const p of men) p.root.visible = false;
        balls.mesh.visible = trails.mesh.visible = false;
        for (const m of [...pools, closing, reticle, dots.mesh]) m.visible = false;
        camera.position.set(Math.sin(time * 0.1) * 6, 5.4, 12.5); camera.lookAt(0, 1, 0);
        hall.update(dt, time, style.motion);
        return true;
      }
      const v = f.v;
      const over = winners !== null;
      balls.mesh.visible = true;
      if (v.round !== round) { round = v.round; if (round > 1) cut = true; for (const s of seen) s.known = false; for (const b of flying) b.known = false; }
      const fresh = told < 0 ? [] : v.ev.filter((e) => e[0] > told);
      told = Math.max(told, v.ev.at(-1)?.[0] ?? 0, 0);
      for (const e of fresh) happened(e, v);
      on.moment({ v, seat: f.seat, running: f.running, fresh });
      hall.wins(v.wins[0], v.wins[1], v.need);

      /* ---- people */
      const me = v.me;
      const myTeam = me >= 0 ? v.team[me]! : 0;
      const h = half(myTeam);
      place?.tick(v.k);
      // a hit: for a blink everything stands still
      pause = Math.max(0, pause - dt);
      const pace = pause > 0 ? 0.06 : 1;
      const losers = over ? men.map((_, i) => i).filter((i) => !winners!.includes(i) && !isGone(v, i)) : [];
      const there = over ? winners!.filter((i) => !isGone(v, i)) : [];
      const tones = v.balls.map((b) => (b.by >= 0 ? lookAt(b.by).trail : null));
      men.forEach((p, i) => {
        const m = v.men[i]!;
        const s = seen[i]!;
        if (isGone(v, i)) { p.root.visible = bubbles[i]!.visible = false; shadows.hide(i); return; }
        let [x, z, r] = f.at[i] ?? [m.x, m.z, m.r];
        let loop = pastime(v, i);
        let doing: Doing;
        s.cheer = Math.max(0, s.cheer - dt);
        if (over) {
          // the winners dance in the middle, the others stand aside and watch
          const w = there.indexOf(i);
          const list = w >= 0 ? there : losers;
          const k = w >= 0 ? w : losers.indexOf(i);
          const c = k - (list.length - 1) / 2;
          [x, z, r] = w >= 0 || winners!.length === 0 ? [c * 1.35 * h, (Math.abs(c) * 0.3 + (winners!.length ? 0 : (i % 2) * 1.2)) * -h, h > 0 ? 0 : Math.PI] : [(k % 2 === 0 ? 1 : -1) * (3.6 + (k >> 1) * 0.8), h * (-1.1 - (k >> 1) * 0.7), 0];
          if (w < 0 && winners!.length) r = Math.atan2(-x, h * 0.6 - z);
          loop = w >= 0 ? DANCES[(k + (winners![0] ?? 0)) % 4]! : winners!.length === 0 ? 'Clap' : k % 3 === 0 ? 'Shame' : k % 3 === 1 ? 'Sad' : 'Clap'; // i18n-ignore: clip names
          doing = { m: 0, f: 0, h: -1, vx: 0, vz: 0, r, y: 0 };
        } else {
          const jump = !s.known || Math.abs(x - s.x) + Math.abs(z - s.z) > 1.4;
          const own = i === me ? v.own : null;
          const [vx, vz] = jump ? [0, 0] : [(x - s.x) / Math.max(dt, 1e-3), (z - s.z) / Math.max(dt, 1e-3)];
          const k = Math.min(1, dt * 12);
          s.vx += ((own && m.m < 4 ? own.vx : vx) - s.vx) * k; s.vz += ((own && m.m < 4 ? own.vz : vz) - s.vz) * k;
          if (jump) { s.vx = 0; s.vz = 0; s.y = m.y; }
          s.y += (m.y - s.y) * Math.min(1, dt * 22);
          doing = { m: m.m, f: m.f, h: m.h, vx: s.vx, vz: s.vz, r, y: s.y };
          s.known = true;
        }
        s.x = x; s.z = z;
        p.root.visible = true;
        p.root.position.set(x, over ? 0 : s.y, z);
        const turn = turns[i]!;
        turn.step(r, over || m.m >= 4 ? 0 : Math.max(0, doing.vx * Math.sin(r) + doing.vz * Math.cos(r)), dt, 18);
        p.root.rotation.set(turn.pitch, turn.yaw, turn.lean, 'YXZ'); // i18n-ignore: order of the axes
        // close to the camera: everybody at the end, one's own figure always; an old phone draws only the winners whole
        p.whole(over ? !old || winners!.includes(i) : i === me && !old);
        const safe = !over && (m.f & FLAG.safe) !== 0;
        p.fade(safe && style.motion && Math.sin(time * 30) > 0.45 ? 0 : 1);
        // on a weak phone the others' bones move with every second picture
        rest[i] = rest[i]! + dt;
        if (!weak || i === me || (picture + i) % 2 === 0) { p.update(doing, rest[i]! * pace, time, loop); p.ink(lookAt(i).number); rest[i] = 0; }
        if (!over && m.m === 3) skids.add(i, x, z);
        else skids.lift(i);
        if (!over && (m.f & FLAG.breath) !== 0 && style.motion && Math.random() < dt * 30) fx.speck(x + (Math.random() - 0.5) * 0.5, 0.2 + Math.random() * 1.4, z + (Math.random() - 0.5) * 0.5, 0, 1.6, 0, 0, 0.5, 0.12, '#FFE14A');
        shadows.set(i, x, 0.012, z, m.m === 4 && !over ? 0.75 : 0.46, over ? 0 : Math.min(1, s.y * 0.6));
        const b = bubbles[i]!;
        b.visible = !over && (m.f & FLAG.call) !== 0;
        if (b.visible) { b.position.set(x, 2.25 + (style.motion ? Math.sin(time * 7) * 0.05 : 0), z); b.quaternion.copy(camera.quaternion); b.material.uniforms.k!.value = 1; }
      });

      /* ---- balls */
      let threat: { t: number; b: Ball } | null = null;
      for (let i = 0; i < MOST; i += 1) {
        const q = flying[i]!;
        const b = v.balls[i];
        const pool = pools[i]!;
        if (!b || over) { balls.set(i, v3.set(0, -20, 0), q.turn, '#000000', 0); trails.follow(i, v3, 0, '#000000', '#000000', dt); shadows.hide(n + i); pool.visible = false; q.known = false; continue; }
        const holder = b.s === 1 ? men[b.by] : undefined;
        const m = b.s === 1 ? v.men[b.by] : undefined;
        if (b.x !== q.last.x || b.y !== q.last.y || b.z !== q.last.z) { q.last.set(b.x, b.y, b.z); q.since = 0; } else q.since = Math.min(0.09, q.since + dt);
        const before = v3.copy(q.at).clone();
        if (holder && m) {
          const armed = (m.f & (FLAG.charge | FLAG.wind)) !== 0 && (m.f & FLAG.pass) === 0;
          if (!holder.hand(palm, armed)) palm.set(holder.root.position.x + Math.sin(holder.root.rotation.y) * 0.3, holder.root.position.y + 1.1, holder.root.position.z + Math.cos(holder.root.rotation.y) * 0.3);
          if (q.known) q.at.lerp(palm, q.s === 1 ? Math.min(1, dt * 38) : Math.min(1, dt * 20)); else q.at.copy(palm);
        } else {
          // where it is now, a little further than the last step; what was off before fades away
          palm.set(b.x + b.vx * q.since, Math.max(BALL, b.y + b.vy * q.since), b.z + b.vz * q.since);
          if (!q.known || palm.distanceTo(q.at) > 5) q.at.copy(palm);
          else { q.at.addScaledVector(v3.set(b.vx, b.vy, b.vz), dt); q.at.y = Math.max(BALL, q.at.y); q.at.lerp(palm, 1 - Math.exp(-dt * (b.s === 2 ? 17 : 13))); }
        }
        if (!q.known) trails.cut(i, q.at);
        q.known = true; q.s = b.s; q.n = b.n;
        // it turns the way it flies
        const [mx, mz] = [q.at.x - before.x, q.at.z - before.z];
        const far = Math.hypot(mx, mz);
        if (far > 1e-4 && far < 1.5) q.turn.premultiply(spin.setFromAxisAngle(q.axis.set(mz / far, 0, -mx / far), (far / BALL) * (b.s === 2 ? 0.55 : 1)));
        const speed = Math.hypot(b.vx, b.vz);
        // pressed flat for a moment where it bounces
        q.press = Math.max(0, q.press - dt * 9);
        if (q.vy < -2.2 && b.vy > 0.5 && b.s !== 1) q.press = Math.min(1, -q.vy * 0.14);
        q.vy = b.s === 1 ? 0 : b.vy;
        const flat_ = style.motion ? q.press : 0;
        const hot = b.s === 2 ? 0.45 + 0.55 * Math.min(1, Math.max(0, (speed - THROW.slow) / (THROW.fast - THROW.slow))) : b.s === 3 ? 0.22 : 0;
        const tone = tones[i] ?? ['#FFFFFF', '#FFFFFF'];
        const charging = m ? ((m.f & FLAG.charge) !== 0 ? (b.by === me && v.own ? Math.min(1, v.own.ch / TIME.charge) : 0.5) : 0) : 0;
        balls.set(i, q.at, q.turn, b.s === 0 ? WAITS[b.a] ?? '#FFFFFF' : tone[0], b.s === 0 ? (b.a > 0 ? 0.45 : 0) + (v.ph === 'play' && v.own && v.own.h < 0 && standing(v.own) ? 0.35 + (style.motion ? Math.sin(time * 5) * 0.15 : 0) : 0.05) : hot * 1.1 + charging * 1.2, b.a, flat_);
        trails.follow(i, q.at, style.motion ? hot : 0, tone[0], tone[1], dt);
        if (style.motion && b.s === 2 && Math.random() < dt * (weak ? 22 : 34 + hot * 50)) fx.speck(q.at.x + (Math.random() - 0.5) * 0.18, q.at.y + (Math.random() - 0.5) * 0.18, q.at.z + (Math.random() - 0.5) * 0.18, b.vx * 0.12 + (Math.random() - 0.5), (Math.random() - 0.3) * 1.2, b.vz * 0.12 + (Math.random() - 0.5), 1.5, 0.42, 0.09 + hot * 0.1, tone[Math.random() < 0.3 ? 1 : 0]);
        if (style.motion && charging > 0.05 && Math.random() < dt * 40 * charging) { const a = Math.random() * 6.28; fx.speck(q.at.x + Math.cos(a) * 0.4, q.at.y + (Math.random() - 0.5) * 0.5, q.at.z + Math.sin(a) * 0.4, -Math.cos(a) * 1.5, 0, -Math.sin(a) * 1.5, 0, 0.24, 0.1, tone[0]); }
        pool.visible = hot > 0 || charging > 0;
        if (pool.visible) { pool.position.x = q.at.x; pool.position.z = q.at.z; const k = hot > 0 ? hot : charging * 0.7; pool.scale.setScalar(0.7 + q.at.y * 0.45); pool.material.color.set(tone[0]); pool.material.opacity = 0.62 * k * Math.max(0.25, 1 - q.at.y * 0.28); }
        if (b.s === 1) shadows.hide(n + i); else shadows.set(n + i, q.at.x, 0.013, q.at.z, 0.2, Math.min(1.2, q.at.y * 0.5));
        // a ball that comes at me
        if (b.s === 2 && me >= 0 && v.own && standing(v.own) && v.team[b.by] !== myTeam) {
          const [dx, dz] = [v.own.x - q.at.x, v.own.z - q.at.z];
          const t = (dx * b.vx + dz * b.vz) / Math.max(1, speed * speed);
          const off = Math.abs(dx * b.vz - dz * b.vx) / Math.max(1, speed);
          if (t > 0 && t < 1.2 && off < 0.9 && (!threat || t < threat.t)) threat = { t, b };
        }
      }
      balls.end();

      /* ---- marks: the closing ring, my aim */
      const own = v.own;
      const mineAt = me >= 0 ? f.at[me] : null;
      closing.visible = !over && style.timing && !!threat && !!mineAt && !!own && v.ph === 'play';
      if (closing.visible && threat && mineAt) {
        closing.position.x = mineAt[0]; closing.position.z = mineAt[1];
        closing.scale.setScalar(0.48 + threat.t * 2.6);
        const ripe = own!.h < 0 && threat.t < v.window / 30 * 0.8;
        closing.material.color.set(own!.h >= 0 ? '#FF7A6A' : ripe ? '#7DFFB0' : '#FFFFFF');
        closing.material.opacity = Math.min(1, 1.25 - threat.t);
      }
      const charge = own && own.h >= 0 && (own.ch > 0 || own.wi > 0) && own.wk === 0 ? Math.min(1, own.ch / TIME.charge) : -1;
      const last = on.input();
      const [ax, az] = own && own.wi > 0 ? [own.ax, own.az] : [last[3]!, last[4]!];
      const armed = !over && !!mineAt && !!own && charge >= 0 && v.ph === 'play';
      dots.mesh.visible = armed;
      const prey = !over && own && own.h >= 0 && v.ph === 'play' && standing(own) ? target(v.men, v.team, me, ax, az) : -1;
      reticle.visible = prey >= 0;
      if (prey >= 0) { const at = f.at[prey] ?? [0, 0, 0]; reticle.position.x = at[0]; reticle.position.z = at[1]; reticle.rotation.y = style.motion ? time * 1.6 : 0; reticle.scale.setScalar(1 + (armed ? 0.14 * Math.sin(time * 10) : 0)); reticle.material.color.set(armed ? '#FFE14A' : '#FFFFFF'); reticle.material.opacity = armed ? 1 : 0.55; }
      if (armed && own) {
        // the way the ball would take, dot after dot; the harder the room makes catching, the less of it is shown
        const b = flight(v, me, THROW.tap + (1 - THROW.tap) * charge, ax, az);
        if (b) {
          const steps = v.window <= 8 ? 10 : v.window <= 11 ? 18 : 30;
          dots.begin(lookAt(me).trail[0], charge, style.motion ? time : 0);
          for (let i = 0, open = 2; i < steps && open > 0; i += 1) { dots.add(b.x, b.y, b.z, i / steps); for (let j = 0; j < 3; j += 1) { const hit = roll(b, 1 / 90, v.map, v.k + i); if (hit) open = hit & 4 ? open - 1 : 0; } }
          dots.end();
        }
      }

      fx.update(dt);
      paper.step(dt, 3.6);

      /* ---- camera: behind the own team, over the shoulder of the whole half */
      let [px, pz] = mineAt && !over ? [mineAt[0], mineAt[1]] : [0, 5.5 * h];
      if (own && own.m === 5) {
        // out: from the middle of my half, along with whoever is still playing
        let [sum, many] = [0, 0];
        v.men.forEach((m, i) => { if (standing(m)) { sum += f.at[i]?.[0] ?? m.x; many += 1; } });
        px = (sum / Math.max(1, many)) * 0.8; pz = 5.4 * h;
      }
      const depth = Math.max(0, Math.min(9.3, pz * h));
      let speed = own && own.m === 5 ? 2.2 : 6;
      let lens = 42 + tall * 16;
      if (over) { const a = Math.sin(since * 0.32) * 0.5; const d = 5.2 + tall * 6; wantAim.set(0, 1 + tall * 0.7, 0); wantEye.set(Math.sin(a) * d, 1.75 + tall * 0.7, h * (0.4 + Math.cos(a) * d)); speed = since < 0.4 ? 30 : 2.6; lens = 44 + tall * 14; }
      else if (v.ph === 'count' && v.round === 1 && v.t > TIME.count + 4) {
        // before the first round: past both teams, then behind the own one
        const k = 1 - (v.t - TIME.count) / (TIME.meet - TIME.count);
        wantAim.set(0, 1, h * (-6 + 12 * k)); wantEye.set((5.2 - 2.4 * k) * h, 1.9 + k * 1.6, h * (-1.5 + 4.5 * k)); speed = cut ? 99 : 5;
      } else if (v.ph === 'point' && v.last >= 0 && v.t < TIME.point - 40) {
        const s = half(v.last);
        const on5 = v.men.map((m, i) => ({ m, i })).filter(({ m, i }) => v.team[i] === v.last && standing(m));
        const cx = on5.reduce((q, w) => q + w.m.x, 0) / Math.max(1, on5.length);
        const cz = on5.reduce((q, w) => q + w.m.z, 0) / Math.max(1, on5.length);
        wantAim.set(cx, 1 + tall * 0.8, cz); wantEye.set(cx * 0.6 + 1.2, 2.2 + tall * 0.4, cz - s * (5 + tall * 3)); speed = 4;
      } else if (me < 0) { wantAim.set(0, 0.2, 0); wantEye.set(9.6 + tall * 3.5, 7.2 + tall * 4, 0.01); speed = 4; }
      else {
        const near = (style.camera === 'high' ? 0.96 : 0.82) * zoom();
        const up = style.camera === 'high' ? 1.3 : 1;
        // the camera never turns sideways, so that the lines of the court stay level
        const x = px * (0.56 + tall * 0.24);
        wantAim.set(x, 1.1 - tall * 0.6, h * (depth * 0.62 - 1.15 + tall * 0.75));
        wantEye.set(x, (6.3 + tall * 1.6) * near * up, h * (depth * 0.62 + (9.6 + tall * 1.8) * near));
      }
      const k = cut || !style.motion ? 1 : 1 - Math.exp(-dt * speed);
      eye.lerp(wantEye, k); aim.lerp(wantAim, k);
      cut = false;
      hall.roof(eye.y < 4.8);
      place?.seen(eye);
      skids.draw(dt);
      jolt = Math.max(0, jolt - dt * 2.9);
      punch = Math.max(0, punch - dt * 3.6);
      const j = style.motion && style.shake ? jolt * jolt * 0.2 : 0;
      camera.position.copy(eye).add(v3.set((Math.random() - 0.5) * j, (Math.random() - 0.5) * j, (Math.random() - 0.5) * j * 0.5));
      camera.lookAt(aim);
      const fov = lens - (style.motion ? punch * punch * 3.4 : 0);
      if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
      camera.updateMatrixWorld();
      trails.draw(camera.position, time);
      burst = Math.max(0, burst - dt * 5);
      flash.visible = burst > 0.01;
      flash.material.uniforms.k!.value = burst * burst;
      hall.update(dt, time, style.motion);

      for (let i = 0; i < n; i += 1) {
        const p = men[i]!.root.position;
        const lying = v.men[i]!.m === 4 && !over;
        v3.set(p.x, p.y + (lying ? 1.1 : 2.02), p.z).project(camera);
        tagAt[i * 3] = v3.x * 0.5 + 0.5; tagAt[i * 3 + 1] = 0.5 - v3.y * 0.5; tagAt[i * 3 + 2] = v3.z < 1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05 && !isGone(v, i) ? 1 : 0;
      }
      on.tags(tagAt.slice());
      return true;
    },
    lighten() { hall.lighten(); },
    dispose() { players.dispose(); hall.dispose(); shadows.dispose(); spot.dispose(); disposeScene(scene); },
  };
}
