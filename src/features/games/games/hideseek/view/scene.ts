import * as THREE from 'three';

import { zoom } from '../../../kit/arena/zoom';
import { isGone } from '../../../kit/arena/party';
import type { Input } from '../../../kit/arena/types';
import type { PartyScene } from '../../../kit/arena/useParty';
import { createConfetti } from '../../../kit/stage/confetti';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { createShadows, disposeScene, spotTexture } from '../../../kit/stage/studio';
import { inSteps } from '../../../kit/stage/together';
import { warmBots } from '../engine/bot';
import { worldAt } from '../engine/places';
import { THINGS } from '../engine/things';
import { reach } from '../engine/world';
import { REACH, TIME, copyable, reachable, type Happened, type View } from '../engine/sim';
import { LAMPS, MARKS, PUFFS, RADARS, SKIES, STAMPS, WAVES } from '../skins';

import { SIDE_COLORS, seenPeople, watched } from './hud';
import { loadPeople, type Figure, type Loop } from './people';
import { BEAMS, loadSchool, sharedOf } from './school';
import { loadThings } from './things';
import { createTricks } from './tricks';

export interface HideStyle { /** Goods of the store (`skins.ts`); none = ''. */ lamp: string; radar: string; stamp: string; /** The place (`engine/places.ts`). */ place: number; /** The match runs on this phone, with the computer's players. */ alone?: boolean; shake: boolean; marks: boolean; motion: boolean; /** How fast the picture turns under the finger. */ turn: string; puff: string; wave: string; sky: string; /** The counter of the store one stands at in the fitting room: its goods show themselves again and again. */ trying: string }
export interface Moment { v: View; seat: number; running: boolean; fresh: Happened[]; /** Where I look from. */ at: readonly [number, number] }
export interface HideScene extends StageScene {
  /** The end: the winners dance in the gym, the others stand behind them. */
  finale(order: readonly number[], won: readonly number[]): void;
  /** Whom somebody who is out watches; +1 = the next friend. */
  next(by: number): void;
}

const DANCES: readonly Loop[] = ['Dance1', 'Dance2', 'Dance3']; // i18n-ignore: clip names
const SEATS = 8;

export async function buildHideseek(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: HideStyle, on: { frame(dt: number, mine: Input): PartyScene<View> | null; input(): Input; moment(m: Moment): void }): Promise<HideScene> {
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const w = worldAt(style.place);
  const { high, walls } = w;
  const STAGE = w.stage;
  const sky = SKIES[style.sky] ?? SKIES.noon!;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(sky.sky);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.07, 60);
  const shared = sharedOf(sky.light);
  const school = await loadSchool(quality, shared, sky.sky, style.place);
  const [people, things] = await Promise.all([loadPeople(quality.detail < 1, shared), loadThings(school, shared, quality.detail < 1, style.place), style.alone ? inSteps(warmBots(style.place)) : null]);
  scene.add(school.group, things.group);

  let weak = quality.detail < 1;
  const figures: Figure[] = [];
  const ghosts: Figure[] = [];
  const kinds: number[] = [];
  const shadows = createShadows(112, 0.5);
  scene.add(shadows.mesh);
  const spot = spotTexture(64, 1.4);
  const c = new THREE.Color();
  const light = new THREE.Color();
  const o = new THREE.Object3D();
  const none = new THREE.Matrix4().makeScale(0, 0, 0);

  /* ------------------------------------------------ marks on the floor and in the air */
  const flat = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2);
  const paint = (color: string, opacity: number, test = true) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: test, toneMapped: false });
  // an arrow over a friend who is a thing, and over myself: one always knows which one it is
  const tipGeo = new THREE.ConeGeometry(0.13, 0.2, 4).rotateX(Math.PI);
  const tips = Array.from({ length: SEATS }, () => { const m = new THREE.Mesh(tipGeo, paint(SIDE_COLORS[0], 0.95, false)); m.renderOrder = 41; m.visible = false; scene.add(m); return m; });
  const beamGeo = new THREE.CylinderGeometry(0.16, 0.34, 5, 14, 1, true).translate(0, 2.5, 0);
  // Whom the radar shows outside the picture: an arrow on the ground around the player points there.
  const arrow = new THREE.Shape([new THREE.Vector2(-0.34, 0), new THREE.Vector2(0, 0.62), new THREE.Vector2(0.34, 0), new THREE.Vector2(0, 0.16)]);
  const arrowGeo = new THREE.ShapeGeometry(arrow).rotateX(-Math.PI / 2);
  const ping = RADARS[style.radar] ?? RADARS.red!;
  const arrows = Array.from({ length: SEATS }, (_, n) => { const m = new THREE.Mesh(arrowGeo, paint(ping, 0, false)); m.renderOrder = 39; m.visible = false; m.name = `arrow${n}`; scene.add(m); return m; });
  const onScreen = new THREE.Vector3();
  const beams = Array.from({ length: SEATS }, () => { const m = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: style.radar in RADARS && style.radar !== 'red' ? ping : '#FF2A2A', transparent: true, opacity: 0.24, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending })); m.renderOrder = 39; m.visible = false; scene.add(m); return m; });
  const target = new THREE.Mesh(flat(new THREE.RingGeometry(0.86, 1, 40)), paint('#FFE27A', 0.9));
  target.position.y = 0.032; target.renderOrder = 2; target.visible = false;
  scene.add(target);
  // rings that run outwards: radar and counter-attack
  const waveGeo = flat(new THREE.RingGeometry(0.86, 1, 64));
  const waves = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(waveGeo, paint('#FFFFFF', 0, false)); m.renderOrder = 38; m.visible = false; m.name = 'wave'; scene.add(m); return { m, age: 9, span: 1, size: 1, power: 0.9 }; });
  let nextWave = 0;
  const wave = (x: number, z: number, size: number, span: number, color: string, power = 0.9) => {
    const q = waves[nextWave % waves.length]!;
    nextWave += 1;
    q.age = 0; q.span = span; q.size = size; q.power = power;
    q.m.position.set(x, 0.06, z); q.m.material.color.set(color);
  };

  /* ------------------------------------------------ torches: the cone in the dusty air, the lamp itself */
  const rayGeo = new THREE.ConeGeometry(1, 1, 20, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2);
  const rays = Array.from({ length: BEAMS }, () => {
    const m = new THREE.Mesh(rayGeo, new THREE.ShaderMaterial({
      uniforms: { power: { value: 0 }, tone: { value: new THREE.Color(1, 0.92, 0.74) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: /* i18n-ignore: shader code */ `varying float l; varying vec3 n; varying vec3 v; void main() { l = position.z; vec4 p = modelViewMatrix * vec4(position, 1.0); v = p.xyz; n = normalMatrix * normal; gl_Position = projectionMatrix * p; }`,
      fragmentShader: /* i18n-ignore: shader code */ `uniform float power; uniform vec3 tone; varying float l; varying vec3 n; varying vec3 v; void main() { float e = abs(dot(normalize(n), normalize(v))); gl_FragColor = vec4(tone * power * (1.0 - l) * (1.0 - l) * e * smoothstep(0.15, 0.7, length(v)), 1.0); }`,
    }));
    m.renderOrder = 5; m.visible = false; scene.add(m);
    const lamp = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshBasicMaterial({ map: spot, color: '#FFE9BE', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    lamp.renderOrder = 6; lamp.visible = false; scene.add(lamp);
    return { m, lamp, far: 6 };
  });
  /** Dark corners of the picture; they turn red when a seeker is close to who hides. */
  const edge = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { red: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: /* i18n-ignore: shader code */ `varying vec2 u; void main() { u = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* i18n-ignore: shader code */ `varying vec2 u; uniform float red; void main() { float d = dot(u, u) * 0.5; gl_FragColor = vec4(vec3(0.32 * red, 0.0, 0.0), smoothstep(0.32, 1.05, d) * (0.62 + red * 0.2)); }`,
  }));
  edge.frustumCulled = false; edge.renderOrder = 30;
  if (quality.detail >= 1) scene.add(edge);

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

  /* ---- the light of my torch: the colour of the shop, as bright as everybody else's */
  const usual = shared.beamTone.value[0]!.clone();
  const RAY = new THREE.Color(1, 0.92, 0.74);
  const bright = (c: THREE.Color) => c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
  const myLight = usual.clone();
  const myRay = RAY.clone();
  if (style.lamp !== 'white' && LAMPS[style.lamp]) { const c = new THREE.Color(LAMPS[style.lamp]!); myLight.copy(c).multiplyScalar(bright(usual) / bright(c)); myRay.copy(c).multiplyScalar(bright(RAY) / bright(c)); }

  /* ---- the mark that rises where I caught somebody */
  const stampTones = STAMPS[style.stamp];
  const stamp = new THREE.Group();
  stamp.visible = false;
  let stampAge = 9;
  if (stampTones) {
    const shape = new THREE.ShapeGeometry(new THREE.Shape(MARKS[style.stamp]!.map(([x, y]) => new THREE.Vector2(x, y))));
    stampTones.forEach((tone, i) => { const m = new THREE.Mesh(shape, paint(tone, 1, false)); m.scale.setScalar(i ? 1.2 : 1); m.position.z = i ? -0.01 : 0; m.renderOrder = 43 - i; stamp.add(m); });
    scene.add(stamp);
  }
  const tricks = createTricks(scene, spot, style.motion);
  const copied = (x: number, z: number) => { clouds.burst(weak ? 6 : 12, x, 0.45, z, 2.2, 0.6, PUFFS.white!, 0.5, -0.6); };

  /* ------------------------------------------------ play */
  const before = Array.from({ length: SEATS }, () => ({ x: 0, z: 0, v: 0, rest: 0, hid: true }));
  const fallen: { x: number; z: number; r: number; age: number }[] = [];
  const ghostAt = Array.from({ length: SEATS }, () => ({ x: 0, z: 0, r: 0, on: 0, go: 0 }));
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
  let sweep = 0;
  let display = 0;
  const eye = new THREE.Vector3(2, 1.5, 9);
  const aim = new THREE.Vector3(12, 1.2, 9);
  const wantEye = new THREE.Vector3();
  const wantAim = new THREE.Vector3();
  const shot = new THREE.Vector3();
  let followed = -9;
  let shows = -1;
  let red = 0;
  // the player's own look: one finger on the free part of the picture. `a` as in the engine (0 = towards +z, growing towards +x), `p` > 0 = down.
  const look = { a: Math.PI, p: 0.1, a0: 0, p0: 0 };
  const quick = style.turn === 'slow' ? 0.62 : style.turn === 'fast' ? 1.5 : 1;
  const orbit = {
    begin() { look.a0 = look.a; look.p0 = look.p; },
    drag(dx: number, dy: number) { look.a = look.a0 - dx * 4.6 * quick * Math.min(1, aspect / 1.4); look.p = Math.max(-0.55, Math.min(0.95, look.p0 + dy * 1.7 * quick)); },
    pinch() {},
    step: () => false,
  } as unknown as NonNullable<StageScene['orbit']>;
  /** The stick walks where the picture looks; the look goes along in whole degrees. */
  const steer = (raw: Input): Input => {
    const [x = 0, z = 0, b = 0, trick = 0] = raw;
    const [s, k] = [Math.sin(look.a), Math.cos(look.a)];
    const keep = (v: number) => Math.max(-100, Math.min(100, Math.round(v)));
    return [keep(-x * k - z * s), keep(x * s - z * k), b, ((Math.round((look.a * 180) / Math.PI) % 360) + 360) % 360, trick];
  };
  /** How far behind the shoulder the camera hangs, how much of the figure is shown. */
  let away = 2;
  let near = 1;
  let height = 1.42;
  /** The camera behind somebody (or something `tall` metres high), never in a wall. */
  const behind = (x: number, z: number, tall: number, dt: number, down: number) => {
    const thing = tall > 0;
    const [s, k] = [Math.sin(look.a), Math.cos(look.a)];
    height += ((thing ? Math.max(1.05, Math.min(1.5, tall * 0.7 + 0.6)) : 1.42) - height) * (cut ? 1 : Math.min(1, dt * 7));
    const out = Math.max(0, reach(x, z, -k, s, thing ? 0.16 : 0.36, high, 0.13));
    const [px, pz] = [x - k * out, z + s * out];
    const p = Math.min(0.95, look.p + (thing ? 0.3 : 0) + down); // `down`: a watcher has buttons in the lower middle, the friend belongs above them
    const cp = Math.cos(p);
    let want = (1.95 * zoom()) * (thing ? 1.16 + Math.min(0.3, tall * 0.15) + (aspect < 1 ? 0.2 + tall * 0.25 : 0) : 1);
    if (p > 0.05) want = Math.min(want, (2.12 - height) / Math.sin(p)); // under the frame of a door
    if (p < -0.05) want = Math.min(want, (height - 0.16) / -Math.sin(p));
    const free = Math.max(0.05, reach(px, pz, -s, -k, want * cp, high, 0.14) / cp);
    want = Math.min(want, free);
    away += (want - away) * (cut || want < away ? 1 : Math.min(1, dt * 5));
    near = away;
    // with something right behind the back the camera rises and looks over the head
    const lift = Math.max(0, (thing ? 1.7 : 1.1) - away) * 0.55;
    wantEye.set(px - s * cp * away, Math.min(2.1, height + Math.sin(p) * away + lift), pz - k * cp * away);
    wantAim.set(px + s * cp * 4, height - Math.sin(p) * 4 - lift * 3, pz + k * cp * 4);
    // a thing is always seen whole: the less room behind it, the more the camera looks down at it
    if (thing) wantAim.lerp(shot.set(x, Math.min(1.1, tall * 0.6 + 0.2), z), Math.max(0.12, Math.min(0.9, 1.15 - (away - 0.5) / 1.7)));
  };

  /** The direction in which the camera has the most room behind somebody; the one it has now, if that is nearly as good. */
  const roomiest = (x: number, z: number, from: number): number => {
    let most = 0;
    let best = from;
    for (let n = 0; n < 8; n += 1) { const a = from + n * 0.7854; const room = reach(x, z, -Math.sin(a), -Math.cos(a), 2.6, high, 0.2); if (room > most + 0.35) { most = room; best = a; } }
    return best;
  };
  /** Turning into a thing beside a wall: the camera goes round to where the thing and whoever comes can be seen. */
  let toured = -1;
  let tourAt = 0;
  let swing: number | null = null;
  let was = -1;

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
      sparks.burst(24, x, 1, z, 3.2, 0.2, n === v.me && stampTones ? [...stampTones, '#FFFFFF'] : ['#FF6A6A', '#FFD23F', '#FFFFFF']);
      if (n === v.me && stampTones) { stamp.position.set(x, 1.5, z); stampAge = 0; wave(x, z, 1.8, 0.6, stampTones[0], 0.8); }
      if (style.shake && (mine || n === v.me)) jolt = 0.9;
      if (n >= 0) figures[n]?.shot('Touch'); // i18n-ignore: clip names
    } else if (kind === 'tap') { f?.shot('Touch'); things.shake(n); sparks.burst(6, x, 0.6, z, 1.6, 0.12, ['#FFFFFF']); } // i18n-ignore: clip names
    else if (kind === 'rattle' || kind === 'shiver') { things.shake(n); tricks.heard(x, z, kind === 'rattle' ? '#FFC93C' : '#B9F3FF'); }
    else if (kind === 'copy' || kind === 'gone') copied(x, z);
    else if (kind === 'fooled') { copied(x, z); f?.shot('Touch'); sparks.burst(10, x, 0.7, z, 2, 0.14, ['#B07CFF', '#FFFFFF']); if (style.shake && mine) jolt = 0.3; } // i18n-ignore: clip names
    else if (kind === 'stiff') { wave(x, z, 1.1, 0.5, '#8FE6FF'); sparks.burst(12, x, 0.7, z, 1.6, 0.14, ['#8FE6FF', '#FFFFFF'], 0.8, 2); }
    else if (kind === 'dust') clouds.burst(weak ? 10 : 20, x, 0.35, z, 4.2, 0.9, ['#FFD9EC', '#D8C8FF'], 0.8, -0.3);
    else if (kind === 'bell') { for (let i = 0; i < 3; i += 1) wave(x, z, REACH.bell * (1 - i * 0.22), 0.7 + i * 0.16, '#FFD23F', 0.7); tricks.heard(x, z, '#FFD23F'); }
    else if (kind === 'print') tricks.print(x, z, n);
    else if (kind === 'alarm') { tricks.alarm(x, z, n); tricks.heard(x, z, '#FF5A5A'); }
    else if (kind === 'swing') f?.shot('Touch'); // i18n-ignore: clip names
    else if (kind === 'radar') { sweep = 1; const tone = seat === v.me ? ping : RADARS.red!; for (let i = 0; i < 3; i += 1) { wave(x, z, 9 + i * 4, 1.1 + i * 0.25, tone, 0.75); } }
    if (kind === 'found' && n >= 0) figures[n]?.shot('Touch'); // i18n-ignore: clip names
  };
  const lit = (f: Figure, x: number, z: number) => { school.lightAt(x, z, light); f.light(light); };

  return {
    scene, camera, orbit,
    resize(w, h) { aspect = w / Math.max(1, h); cut = true; },
    finale(list, won) { order = list; winners = won; since = 0; cut = true; if (style.motion) paper.burst(STAGE.x, 2.6, STAGE.z, 0.07, 6); },
    next(by) { turn += by; },
    update(dt) {
      time += dt; since += dt; picture += 1;
      shared.time.value = time;
      // tired tubes: they dim and come back, never faster than twice a second
      const beat = time % 9;
      const flick = !style.motion ? 1 : beat < 0.35 ? 0.25 : beat < 0.9 ? 1 : beat < 1.35 ? 0.12 : beat > 6 && beat < 6.5 ? 0.45 : 0.94 + Math.sin(time * 3) * 0.06;
      shared.flick.value += (flick - shared.flick.value) * Math.min(1, dt * 22);
      const f = on.frame(dt, steer(on.input()));
      if (!f) {
        for (const p of [...figures, ...ghosts]) p.root.visible = false;
        for (const m of [...tips, ...beams]) m.visible = false;
        camera.fov = 58; camera.aspect = aspect; camera.updateProjectionMatrix();
        // before the match: a walk of the eye through the room everybody starts in
        eye.set(w.hideFrom.x - 1.6 + Math.sin(time * 0.1) * 0.6, 1.6, w.hideFrom.z + 0.5); aim.set(w.hideFrom.x + Math.sin(time * 0.17 + 1.2) * 6, 1.3, w.hideFrom.z + 4.5 + Math.cos(time * 0.17) * 2);
        camera.position.copy(eye); camera.lookAt(aim); camera.updateMatrixWorld();
        school.show(camera);
        things.draw(time, null, style.motion, -1, () => false, () => {});
        return true;
      }
      const v = f.v;
      ensure(v.girl);
      const over = order !== null;
      if (v.half !== half) { half = v.half; things.clear(); fallen.length = 0; for (const p of figures) p.up(); }
      if (v.ph !== phase) { phase = v.ph; since = over ? since : 0; if (v.ph === 'hide' || v.ph === 'meet') turn = 0; const hides = v.me < 0 || v.side[v.me] === 0; if (v.ph === 'meet' || v.ph === 'hide') { look.a = hides ? (v.me % 2 ? Math.PI / 2 : -Math.PI / 2) : 0; look.p = 0.1; cut = true; } if (v.ph === 'seek' && !hides) { look.a = Math.PI; cut = true; } }
      const fresh = told < 0 ? [] : v.ev.filter((e) => e[0] > told);
      told = Math.max(told, v.ev.at(-1)?.[0] ?? 0, 0);
      for (const e of fresh) happened(e, v);

      const own = v.own;
      const hidesMe = v.me >= 0 && v.side[v.me] === 0;
      const playing = v.ph === 'hide' || v.ph === 'seek';
      const blind = !over && v.me >= 0 && !hidesMe && (v.ph === 'hide' || (v.ph === 'meet' && v.t < TIME.meet * 0.55));
      const who = over ? -1 : own ? v.me : watched(v, turn);
      const at = who >= 0 ? f.at[who] ?? null : null;
      const [lx, lz] = at ? [at[0], at[1]] : fallen[v.me] ? [fallen[v.me]!.x, fallen[v.me]!.z] : [eye.x, eye.z];

      /* ---- camera: behind the shoulder, inside the rooms */
      const tall = Math.max(0, Math.min(1, (1.25 - aspect) / 0.8));
      let speed = 30;
      let lens = 59 + tall * 12;
      near = 9;
      /** Around a place, as far as the walls let it. */
      const round = (x: number, z: number, a: number, d: number, up: number, y: number) => { const l = Math.max(0.5, reach(x, z, Math.sin(a), Math.cos(a), d, high, 0.2)); wantAim.set(x, y, z); wantEye.set(x + Math.sin(a) * l, y + up * (l / d), z + Math.cos(a) * l); };
      if (over) { const a = Math.sin(since * 0.3) * 0.4; const d = 4.6 + tall * 3; wantAim.set(STAGE.x, 0.95 - tall * 0.2, STAGE.z + 0.4); wantEye.set(STAGE.x + Math.sin(a) * d, 1.7 + tall * 0.9, STAGE.z + 0.4 + Math.cos(a) * d); speed = 3; lens = 48 + tall * 8; }
      else if (v.ph === 'meet' && v.t > TIME.meet * 0.5) { const k = 1 - (v.t / TIME.meet - 0.5) / 0.5; wantAim.set(20, 1.15, 9); wantEye.set(2.4 + k * 5, 1.75 - k * 0.2, 9.1); lens = 56 + tall * 8; }
      else if (v.ph === 'end' || v.ph === 'swap') {
        // what was it? one after the other of those who were never found
        const left = v.side.flatMap((s, i) => (s === 0 && !v.dead[i] && f.at[i] ? [i] : []));
        const n = left.length > 0 ? Math.floor(since / 1.6) % left.length : 0;
        const show = left.length > 0 ? f.at[left[n]!]! : ([lx, lz, 0] as const);
        if (n !== shows) { shows = n; cut = true; }
        round(show[0], show[1], 0.5 + n * 1.9 + since * 0.22, 2.3 + tall * 0.6, 0.75, 0.75); lens = 56 + tall * 8;
      } else if (blind && v.tour >= 0) {
        // the rooms as they really are, from under the ceiling: whoever looks well finds the false things later
        const q = w.rooms[v.tour]!;
        const [mx, mz] = [(q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2];
        const [wide, d] = [(q.x1 - q.x0) / 2 - 0.45, (q.z1 - q.z0) / 2 - 0.45];
        if (v.tour !== toured) { toured = v.tour; cut = true; things.clear(); tourAt = time; }
        const a = (style.motion ? (time - tourAt) * 0.16 : 0) + v.tour * 1.3 + 0.7;
        const long = wide > d * 3;
        const [ex, ez] = long ? [mx + Math.cos(a) * wide * 0.92, mz] : [mx + Math.max(-1, Math.min(1, Math.sin(a) * 1.4)) * wide, mz + Math.max(-1, Math.min(1, Math.cos(a) * 1.4)) * d];
        wantEye.set(ex, Math.min(w.ceiling(q.id) - 0.35, 3.4), ez); wantAim.set(long ? mx - Math.cos(a) * wide * 0.4 : mx, 0.55, mz); speed = 9; lens = 66 + tall * 10;
      } else if (blind) { round(lx, lz, Math.PI + Math.sin(time * 0.4) * 0.3, 2.6 + tall * 0.6, 0.35, 1.25); speed = 4; lens = 52 + tall * 8; }
      else {
        const form = own ? own.form : (v.men[who]?.form ?? -1);
        // watching a friend: from the side with the most room, theirs if it has enough
        if (who !== followed || (!own && who >= 0 && away < 0.9)) {
          if (who !== followed) cut = true;
          followed = who;
          if (!own && who >= 0) {
            const a0 = v.men[who]?.a ?? look.a;
            let most = 0;
            for (let n = 0; n < 8; n += 1) {
              const a = a0 + n * 0.7854;
              const room = reach(lx, lz, -Math.sin(a), -Math.cos(a), 2, high, 0.2);
              if (room > most + 0.05) { most = room; look.a = a; }
            }
          }
        }
        if (own && form >= 0 && was < 0) { const a = roomiest(lx, lz, look.a); swing = a === look.a ? null : a; }
        if (form < 0 || !own) swing = null;
        was = own ? form : -1;
        if (swing !== null) { let d = (swing - look.a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; look.a += d * Math.min(1, dt * 5); if (Math.abs(d) < 0.03) swing = null; }
        behind(lx, lz, form >= 0 ? THINGS[form]!.h : 0, dt, own ? 0 : 0.3);
      }
      if (eye.distanceToSquared(wantEye) > 9) cut = true;
      const k = cut || !style.motion ? 1 : 1 - Math.exp(-dt * speed);
      eye.lerp(wantEye, k); aim.lerp(wantAim, k);
      camera.fov += (lens - camera.fov) * (cut ? 1 : Math.min(1, dt * 6));
      camera.aspect = aspect;
      cut = false;
      jolt = Math.max(0, jolt - dt * 2.4);
      const j = jolt * jolt * 0.12;
      const room = w.roomAt(eye.x, eye.z);
      eye.y = Math.max(0.14, Math.min(room ? w.ceiling(room) - 0.14 : 2.1, eye.y));
      camera.position.copy(eye).add(shot.set((Math.random() - 0.5) * j, (Math.random() - 0.5) * j, 0));
      camera.lookAt(aim);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const wanted = school.show(camera);
      /** How far a place is from the line between the camera and the one it follows. */
      const aside = (x: number, z: number): number => {
        const [dx, dz] = [lx - eye.x, lz - eye.z];
        const long = Math.max(0.01, Math.hypot(dx, dz));
        const along = Math.max(0, Math.min(long - 0.55, ((x - eye.x) * dx + (z - eye.z) * dz) / long));
        return Math.hypot(x - eye.x - (dx / long) * along, z - eye.z - (dz / long) * along);
      };
      /** Something high right at the camera, or on that line, would fill the screen: it is left out as long as it stands there. */
      const inTheWay = (x: number, z: number, wide: number, tall: number): boolean => tall >= eye.y * 0.6 && aside(x, z) < wide + 0.12;

      /* ---- people */
      let shades = 0;
      let dizzy = 0;
      const weakStep = weak && picture % 2 === 0;
      for (let i = 0; i < SEATS; i += 1) {
        const p = figures[i];
        if (!p) continue; // a match with a closed place has fewer seats
        const tip = tips[i]!;
        const q = before[i]!;
        const m = v.men[i] ?? null;
        let place = f.at[i] ?? null;
        let loop: Loop = 'Idle'; // i18n-ignore: clip names
        let fade = 1;
        if (over && v.side[i] !== undefined) {
          const won = winners.length === 0 || winners.includes(i);
          const group = order!.filter((s) => !isGone(v, s) && (winners.length === 0 || winners.includes(s)) === won);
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
        if ((style.trying && i !== v.me) || isGone(v, i)) place = null; // the fitting room is for one
        const form = over || !place || fallen[i] ? -1 : i === v.me && own ? own.form : (m?.form ?? -1);
        if (!place || fade <= 0) { p.root.visible = false; tip.visible = false; things.noPerson(i); q.v = 0; q.hid = true; continue; }
        const [x, z, r] = place;
        if (form >= 0) things.person(i, form, x, z, r, dt); else things.noPerson(i);
        const moved = Math.hypot(x - q.x, z - q.z) / Math.max(dt, 1e-3);
        const real = i === v.me && own && !over ? Math.hypot(own.vx, own.vz) : moved > 12 ? 0 : moved;
        q.v += (real - q.v) * (1 - Math.exp(-dt * 12));
        q.x = x; q.z = z;
        const side = v.side[i]!;
        const friend = v.me < 0 || side === v.side[v.me];
        const state = i === v.me && own ? own.m : (m?.m ?? 0);
        p.root.visible = form < 0 && wanted(x, z, 0.6);
        if (form < 0) {
          p.place(x, z, r, over ? 0 : q.v, dt, q.hid);
          q.hid = false;
          lit(p, x, z);
          // whoever stands right at the camera is not in the way: the own figure, and a friend walking past or standing between
          const far = i === who ? near + 0.12 : over || blind || who < 0 ? 9 : aside(x, z) + 0.25;
          p.fade(Math.min(fade, Math.max(0, Math.min(1, (far - 0.5) / 0.5))));
          const fleeing = side === 0 && v.ph === 'seek';
          if (!over && !fallen[i]) loop = state === 3 ? 'Dizzy' : v.ph === 'hide' && side === 1 ? 'Count' : v.ph === 'end' || v.ph === 'swap' ? ((v.won === 0) === (side === 0) ? 'Cheer' : 'Sad') : fleeing ? 'Alert' : 'Idle'; // i18n-ignore: clip names
          q.rest += dt;
          if (!weakStep || i === v.me) { p.update(loop, q.v, q.rest); q.rest = 0; }
          if (shades < 112) { shadows.set(shades, x, 0.02, z, 0.4); shades += 1; }
          if (state === 3) for (let k = 0; k < 4 && dizzy < 16; k += 1) {
            const a = time * 5 + k * 1.571;
            o.position.set(x + Math.cos(a) * 0.32, 1.86 + Math.sin(time * 7 + k) * 0.04, z + Math.sin(a) * 0.32); o.quaternion.copy(camera.quaternion); o.scale.setScalar(0.09); o.updateMatrix(); stars.setMatrixAt(dizzy, o.matrix); dizzy += 1;
          }
        } else { q.rest = 0; q.hid = true; }
        const mine = i === v.me;
        tip.visible = !over && fade === 1 && (style.marks || mine) && friend && form >= 0 && !blind;
        tip.position.set(x, (form >= 0 ? THINGS[form]!.h + 0.34 : 1.7) + (style.motion ? Math.sin(time * 3.4 + i) * 0.08 : 0), z);
        tip.rotation.y = time * 1.6;
        tip.scale.setScalar(mine ? 1 : 0.7);
        tip.material.color.set(SIDE_COLORS[side]);
      }
      stars.count = dizzy; stars.visible = dizzy > 0;
      if (dizzy) stars.instanceMatrix.needsUpdate = true;

      if (at && !over && (style.trying === 'puff' || style.trying === 'wave') && (display -= dt) < 0) {
        if (style.trying === 'puff') { display = 0.1; clouds.burst(3, lx + (Math.random() - 0.5) * 0.7, 0.45, lz, 1.7, 0.8, puff, 0.75, -0.6); sparks.burst(2, lx, 0.6, lz, 2.6, 0.14, puff, 0.7, 3); }
        else { display = 0.3; wave(lx, lz, REACH.strike, 1.1, waveTone); sparks.burst(6, lx, 0.8, lz, 4, 0.2, [waveTone, '#FFFFFF'], 0.6, 2); }
      }

      if (stampTones) {
        stampAge += dt;
        stamp.visible = stampAge < 1.9;
        if (stamp.visible) {
          const pop = Math.min(1, stampAge * 5);
          stamp.position.y = 1.5 + (style.motion ? Math.min(0.7, stampAge * 0.5) : 0.3);
          stamp.quaternion.copy(camera.quaternion);
          stamp.scale.setScalar(0.42 * (pop + Math.sin(pop * Math.PI) * 0.35));
          for (const m of stamp.children) ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = Math.min(1, (1.9 - stampAge) * 2.5);
        }
      }

      /* ---- the radar: through everything */
      sweep = Math.max(0, sweep - dt * 0.5);
      for (let i = 0; i < SEATS; i += 1) {
        const g = ghostAt[i]!;
        if (!ghosts[i]) continue;
        const r = over ? undefined : v.red.find((x) => x[0] === i);
        g.on += ((r ? 1 : 0) - g.on) * Math.min(1, dt * 7);
        if (r) { const far = Math.hypot(r[1] - g.x, r[2] - g.z) > 2; const k = far ? 1 : Math.min(1, dt * 13); const [ox, oz] = [g.x, g.z]; g.x += (r[1] - g.x) * k; g.z += (r[2] - g.z) * k; g.r = r[3]; g.go += ((far ? 0 : Math.min(6, Math.hypot(g.x - ox, g.z - oz) / Math.max(dt, 1e-3))) - g.go) * Math.min(1, dt * 6); }
        const show = g.on > 0.03;
        const p = ghosts[i]!;
        p.root.visible = beams[i]!.visible = show;
        arrows[i]!.visible = false;
        if (!show) continue;
        p.place(g.x, g.z, g.r, g.go, dt, false);
        p.fade(g.on * (0.62 + Math.sin(time * 9) * 0.16));
        p.update('Idle', g.go, dt); // i18n-ignore: clip names
        beams[i]!.position.set(g.x, 0, g.z); beams[i]!.material.opacity = g.on * 0.26;
        onScreen.set(g.x, 0.9, g.z).project(camera);
        if (!at || (onScreen.z < 1 && Math.abs(onScreen.x) < 0.96 && Math.abs(onScreen.y) < 0.96)) continue;
        const way = Math.atan2(-(g.x - lx), -(g.z - lz));
        const out = 1.25 + (style.motion ? Math.sin(time * 9) * 0.08 : 0);
        arrows[i]!.visible = true; arrows[i]!.position.set(lx - Math.sin(way) * out, 0.06, lz - Math.cos(way) * out); arrows[i]!.rotation.y = way; arrows[i]!.material.opacity = g.on * 0.95;
      }

      /* ---- things */
      const looks = at ? (x: number, z: number) => Math.hypot(x - lx, z - lz) < 1.2 || (w.clear(lx, lz, x, z) && w.clear(lx, lz, x + 0.2, z) && w.clear(lx, lz, x, z + 0.2)) : null;
      if (!blind && toured >= 0) { toured = -1; things.clear(); }
      if (blind && v.tour < 0) things.clear(); else things.told(v.things, dt, blind ? null : looks);
      const thing = own && playing && !blind && own.cm === 0 && own.stun === 0 ? (hidesMe ? copyable(own, v.things) : (() => { const r = reachable(own, v.things, seenPeople(v)); return r?.at ?? null; })()) : null;
      const prey = own && !hidesMe && v.ph === 'seek' ? reachable(own, [], seenPeople(v)) : null;
      things.draw(time, thing?.[0] ?? null, style.motion, who, over ? (x, z, wide) => Math.hypot(x - STAGE.x, z - STAGE.z) > 4.6 && wanted(x, z, wide) : (x, z, wide, tall) => wanted(x, z, wide) && !inTheWay(x, z, wide, tall), (x, z, r) => { if (shades < 112) { shadows.set(shades, x, 0.018, z, r); shades += 1; } });
      for (let i = shades; i < 112; i += 1) shadows.hide(i);
      const m = prey ? v.men[prey.seat] : null;
      target.visible = !!thing || !!m;
      if (m) { target.position.x = m.x; target.position.z = m.z; target.scale.setScalar(0.55); target.material.color.set('#FF5A5A'); }
      else if (thing) { target.position.x = thing[2]; target.position.z = thing[3]; target.scale.setScalar(0.5 + (style.motion ? Math.sin(time * 6) * 0.03 : 0)); target.material.color.set(hidesMe ? '#FFE27A' : '#FFFFFF'); }

      /* ---- torches of the seekers; at the end two of them light the dance */
      let lamps = 0;
      const shine = (x: number, y: number, z: number, a: number, p: number, mine: boolean) => {
        if (lamps >= BEAMS) return;
        const [dx, dz] = [Math.sin(a), Math.cos(a)];
        let far = 0;
        for (const t of [-0.3, 0, 0.3]) far = Math.max(far, reach(x, z, Math.sin(a + t), Math.cos(a + t), 13, walls, 0));
        const b = rays[lamps]!;
        b.far += (far + 0.5 - b.far) * Math.min(1, dt * 14);
        shared.beamAt.value[lamps]!.set(x, y, z, far + 0.7);
        shared.beamTo.value[lamps]!.set(dx * Math.cos(p), -Math.sin(p), dz * Math.cos(p));
        shared.beamTone.value[lamps]!.copy(mine ? myLight : usual);
        ((b.m.material as THREE.ShaderMaterial).uniforms.tone!.value as THREE.Color).copy(mine ? myRay : RAY);
        const long = Math.min(5.5, b.far);
        b.m.visible = b.lamp.visible = wanted(x, z, 0.3) || wanted(x + dx * 2.5, z + dz * 2.5, 1);
        b.lamp.visible = b.m.visible && !mine;
        b.m.position.set(x, y, z); b.m.scale.set(long * 0.3, long * 0.3, long); b.m.rotation.set(p, a, 0, 'YXZ');
        (b.m.material as THREE.ShaderMaterial).uniforms.power!.value = mine ? 0.05 : 0.2;
        b.lamp.position.set(x + dx * 0.06, y, z + dz * 0.06); b.lamp.quaternion.copy(camera.quaternion);
        lamps += 1;
      };
      if (over) { shine(STAGE.x - 3.4, 3.6, STAGE.z + 3, 2.3, 0.6, false); shine(STAGE.x + 3.4, 3.6, STAGE.z + 3, -2.3, 0.6, false); }
      else {
        const torch = (i: number) => {
          const m = v.men[i];
          const place = f.at[i];
          if (v.side[i] !== 1 || v.dead[i] || !m || !place || blind || (v.ph !== 'seek' && v.ph !== 'meet' && v.ph !== 'end') || m.m === 3) return;
          const mine = i === v.me;
          const a = mine ? look.a : m.a;
          shine(place[0] - Math.cos(a) * 0.2 + Math.sin(a) * 0.3, 1.18, place[1] + Math.sin(a) * 0.2 + Math.cos(a) * 0.3, a, mine ? Math.min(0.5, look.p * 0.8) + 0.04 : 0.08, mine);
        };
        if (who >= 0) torch(who);
        for (let i = 0; i < SEATS; i += 1) if (i !== who) torch(i);
      }
      for (; lamps < BEAMS; lamps += 1) { shared.beamAt.value[lamps]!.w = 0; rays[lamps]!.m.visible = rays[lamps]!.lamp.visible = false; }
      let danger = 0;
      if (own && hidesMe && v.ph === 'seek') v.men.forEach((m, i) => { if (m && v.side[i] === 1) danger = Math.max(danger, 1 - Math.hypot(m.x - lx, m.z - lz) / 4.5); });
      red += (danger - red) * Math.min(1, dt * 4);
      edge.visible = red > 0.01;
      (edge.material as THREE.ShaderMaterial).uniforms.red!.value = red * (style.motion ? 0.8 + Math.sin(time * 7) * 0.2 : 0.9);

      /* ---- rings that run outwards, sparks, paper */
      for (const q of waves) {
        q.age += dt;
        const k = q.age / q.span;
        q.m.visible = k < 1;
        if (k >= 1) continue;
        q.m.scale.setScalar(Math.max(0.05, (1 - (1 - k) ** 2) * q.size)); q.m.material.opacity = (1 - k) * q.power;
      }
      tricks.step(dt, time, v, lx, lz, at !== null && !over);
      sparks.step(dt, false);
      clouds.step(dt, true);
      paper.step(dt, 3.4);

      on.moment({ v, seat: f.seat, running: f.running, fresh, at: [lx, lz] });
      return true;
    },
    lighten() { weak = true; },
    dispose() { people.dispose(); things.dispose(); school.dispose(); shadows.dispose(); spot.dispose(); puffPicture.dispose(); disposeScene(scene); },
  };
}
