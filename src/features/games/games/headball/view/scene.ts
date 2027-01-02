import * as THREE from 'three';

import { HEADBALL_PACKS, packedBytes } from '@/core/packs';

import { createBust, type AvatarBust } from '@/features/avatar';
import type { AvatarCreatorConfig } from '@/features/avatar/public';

import type { Frame } from '../../../kit/arena/useArena';
import type { Input } from '../../../kit/arena/types';
import { loadModel, loadPicture, meshGeometry, packed, parseModel } from '../../../kit/stage/assets';
import { createConfetti } from '../../../kit/stage/confetti';
import { drawn, skyPicture } from '../../../kit/stage/pictures';
import { createCrowd } from '../../../kit/stage/crowd';
import { loadCrowd } from '../../../kit/stage/crowdPictures';
import { createFlags } from './flags';
import type { StageScene } from '../../../kit/stage/Stage3D';
import { joinStill, swarm } from '../../../kit/stage/still';
import { createShadows, disposeScene, lightStudio, spotTexture } from '../../../kit/stage/studio';
import { BALL, BAR, HALF, MOUTH, barOf, headSize, type HeadState } from '../engine/sim';

import { buildFigure, type Outfit } from './figure';
import { createFence, createSock, isPlace, loadPlace } from './place';
import { createProps } from './props';

import { windOf } from '../engine/places';
import { DAYS, GOAL, HAIR, SHIRT, TRACE } from '../skins';

/* eslint-disable @typescript-eslint/no-require-imports */
const BALL_MODEL = require('../../../../../../assets/games/headball/ball.glb') as number;
const BALL_SKIN = require('../../../../../../assets/games/headball/ball.jpg') as number;
const TURF = packed('textures', 'turf.jpg');

/** The players travel in one pack (tools/packs.mjs); a match reads the body and the two heads it needs. */
const player = async (name: string): Promise<THREE.Object3D> => (await parseModel(await packedBytes(HEADBALL_PACKS, name))).scene;
const headOf = (id: string) => player(`heads/${HAIR[id] ? id : 'short'}.glb`);

/** The stands are a little greyer and darker than the pitch: the two players and the ball stand out. */
const DUSK = new THREE.Color('#4A5A78');

export const EXTRA_COLORS = ['#7FDBFF', '#FF6AC1', '#FFD21F', '#FF7A3D'] as const;
const FANS = ['#E3262F', '#FFD21F', '#FFFFFF', '#1F6BFF', '#17A85B', '#F28C28', '#7A3FE0'];

export interface HeadballStyle { /** A pitch of `engine/places.ts`, or how the stadium looks. */ stadium: string; /** From the store: frame and net, and what the ball leaves behind. */ goal: string; trace: string; outfits: readonly [Outfit, Outfit]; /** The avatars of the two, for who plays as themselves. */ people: readonly [AvatarCreatorConfig, AvatarCreatorConfig]; camera: string; trail: boolean; shake: boolean; motion: boolean; own: -1 | 0 | 1 }
export interface HeadballScene extends StageScene { goal(side: 0 | 1): void }

export async function buildHeadball(renderer: THREE.WebGLRenderer, quality: { reflections: boolean; detail: number }, style: HeadballStyle, on: { frame(dt: number, mine: Input): Frame<HeadState>; events(f: Frame<HeadState>): void; keys(): number }): Promise<HeadballScene> {
  const day = DAYS[style.stadium] ?? DAYS.night!;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 90);
  const freeLight = lightStudio(renderer, scene, { background: day.low, key: day.key, rim: day.rim, sky: day.key, ground: day.grass, glow: day.glow, keyPower: day.power }, quality.reflections);
  const heaven = skyPicture(day.top, day.low);
  scene.background = heaven;
  scene.fog = new THREE.Fog(new THREE.Color(day.fog), 26, 60);
  const [body, headA, headB, model, skin, turf, sheet] = await Promise.all([player('body.glb'), headOf(style.outfits[0].head), headOf(style.outfits[1].head), loadModel(BALL_MODEL), loadPicture(BALL_SKIN), loadPicture(TURF, { repeat: 7 }), loadCrowd()]);
  // somebody whose avatar cannot be fetched plays with a sculpted head
  const busts = await Promise.all(style.outfits.map((x, i): Promise<AvatarBust | null> => (x.head === 'me' ? createBust(style.people[i]!).catch(() => null) : Promise.resolve(null))));
  let seed = 5;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const place = isPlace(style.stadium) ? await loadPlace(style.stadium, quality.detail, style.motion, rand) : null;
  if (place) scene.add(place.group);
  const fence = style.stadium === 'street' ? createFence() : null;
  const sock = style.stadium === 'roof' ? createSock() : null;
  if (fence) scene.add(fence);
  if (sock) scene.add(sock.group);
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D = scene): THREE.Mesh => { const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); to.add(mesh); return mesh; };

  /* ------------------------------------------------ the pitch */
  const bands = [day.grass, day.grass2].map((x) => new THREE.MeshStandardMaterial({ map: turf, color: x, roughness: 0.95, envMapIntensity: 0.2 }));
  if (!place) for (let i = -7; i < 7; i += 1) add(new THREE.PlaneGeometry(1.8, 9).rotateX(-Math.PI / 2), bands[Math.abs(i) % 2]!, i * 1.8 + 0.9, 0, 0.7);
  const chalk = new THREE.MeshBasicMaterial({ color: day.falls ? '#D8433A' : '#FFFFFF', transparent: true, opacity: 0.88 });
  const flat = (w: number, d: number, x: number, z: number) => add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), chalk, x, 0.012, z);
  flat(13, 0.07, 0, -1.9);
  flat(13, 0.07, 0, 2.3);
  flat(0.07, 4.2, 0, 0.2);
  add(new THREE.RingGeometry(0.98, 1.05, 48).rotateX(-Math.PI / 2), chalk, 0, 0.012, 0.2);
  for (const s of [-1, 1]) { flat(0.07, 4.2, s * MOUTH, 0.2); flat(0.07, 2.4, s * 2.9, 0.2); flat(1.55, 0.07, s * 3.68, -1); flat(1.55, 0.07, s * 3.68, 1.4); }

  /* ------------------------------------------------ boards, stands, crowd, lamps */
  const plain = (color: string, rough = 0.8) => new THREE.MeshStandardMaterial({ color, roughness: rough, envMapIntensity: 0.35 });
  const boards = drawn(256, 32, (x, y) => {
    // Bright blocks with simple signs: a ball, stripes, a star of lines.
    const k = Math.floor(x / 64);
    const [u, v] = [(x % 64) - 32, y - 16];
    const [bg, fg] = [[[200, 35, 44], [255, 224, 61]], [[255, 224, 61], [20, 60, 34]], [[31, 107, 255], [255, 255, 255]], [[20, 60, 34], [255, 255, 255]]][k]! as [number[], number[]];
    const ink = k === 0 ? Math.abs(Math.hypot(u, v) - 8) < 1.6 || Math.hypot(u, v) < 2.6 : k === 1 ? (u + v + 64) % 12 < 5 : k === 2 ? Math.abs(v - Math.abs(((u + 32) % 16) - 8) + 4) < 2.2 : Math.abs(v) < 2 || Math.abs(u % 16) < 1.5;
    const q = ink ? fg : bg;
    return [q[0]!, q[1]!, q[2]!, 255];
  });
  boards.repeat.set(4, 1);
  if (!place) add(new THREE.BoxGeometry(17, 0.72, 0.12), new THREE.MeshBasicMaterial({ map: boards, color: day.lamps > 0.8 ? '#D8D8D8' : '#FFFFFF' }), 0, 0.36, -2.75);
  const step = plain(day.stand);
  const rows = quality.detail < 1 ? 6 : 9;
  const seats: { x: number; y: number; z: number; s: number; phase: number }[] = [];
  if (place) seats.push(...place.seats);
  else for (let r = 0; r < rows; r += 1) {
    const [y, z] = [0.9 + r * 0.62, -4.2 - r * 0.85];
    add(new THREE.BoxGeometry(24, y, 0.85), step, 0, y / 2, z);
    const n = quality.detail < 1 ? 22 : 30;
    for (let i = 0; i < n; i += 1) if (rand() < 0.9) seats.push({ x: ((i + 0.5) / n - 0.5) * 20 + (r % 2) * 0.3 + (rand() - 0.5) * 0.2, y, z: z + 0.1, s: 0.86 + rand() * 0.3, phase: rand() * 6.3 });
  }
  if (!place) {
    const roofY = 1.4 + rows * 0.62 + 1.7;
    const roofZ = -4.2 - rows * 0.85;
    add(new THREE.BoxGeometry(26, 0.22, 4.4), plain(day.stand, 0.5), 0, roofY, roofZ + 1.2).rotation.x = 0.13;
    for (const x of [-10, -5, 0, 5, 10]) add(new THREE.CylinderGeometry(0.08, 0.08, roofY, 8), plain('#D8DEE8', 0.4), x, roofY / 2, roofZ + 0.2);
  }
  const shirts = style.outfits.map((x) => SHIRT[x.shirt] ?? '#FFFFFF');
  // The left half of the stand wears one side's colour, the right half the other's.
  const tops = seats.map((q) => new THREE.Color(rand() < 0.55 ? shirts[q.x < 0 ? 0 : 1]! : FANS[Math.floor(rand() * FANS.length)]!));
  const crowd = createCrowd(sheet, seats, tops, { dim: 0.3 + day.crowd * 0.5, size: place ? 0.82 : 0.72, haze: DUSK, hazy: place ? 0.04 : 0.14 });
  scene.add(crowd.mesh);
  const flagged = place ? 0 : quality.detail < 1 ? 4 : 8;
  const flags = createFlags(Array.from({ length: flagged }, (_, i) => { const x = -8 + i * (16 / (flagged - 1)); return { x, y: 1.9 + (i % 3) * 1.24, z: -5 - (i % 3) * 1.7, phase: i * 1.7, color: shirts[x < 0 ? 0 : 1]! }; }), 0.3 + day.crowd * 0.5);
  scene.add(flags.mesh);
  const lamp = spotTexture(64, 1.2);
  const halos: THREE.Mesh[] = [];
  if (!place) for (const x of [-7.6, 7.6]) {
    add(new THREE.CylinderGeometry(0.12, 0.2, 11, 10), plain('#9FAABC', 0.5), x, 5.5, -9.5);
    add(new THREE.BoxGeometry(2.5, 1.5, 0.2), plain('#3A4358', 0.5), x, 11.3, -9.4);
    for (let i = 0; i < 6; i += 1) add(new THREE.CircleGeometry(0.3, 16), new THREE.MeshBasicMaterial({ color: day.lamps > 0 ? '#FFFFFF' : '#C9D6E6', fog: false }), x + ((i % 3) - 1) * 0.75, 11.65 - Math.floor(i / 3) * 0.7, -9.28);
    if (day.lamps > 0) { const h = add(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({ map: lamp, color: new THREE.Color('#DCE9FF').multiplyScalar(day.lamps * 0.8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), x, 11.3, -9.1); halos.push(h); }
  }

  /* ------------------------------------------------ goals */
  const cords = drawn(32, 32, (x, y) => { const a = Math.min((x + y) % 16, 16 - ((x + y) % 16)); const b = Math.min((x - y + 32) % 16, 16 - ((x - y + 32) % 16)); return [255, 255, 255, Math.min(a, b) < 1.5 ? 235 : 0]; });
  const net = (w: number, h: number) => { const g = new THREE.PlaneGeometry(w, h); const uv = g.attributes.uv!; for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * w * 2.6, uv.getY(i) * h * 2.6); return g; };
  const mesh = new THREE.MeshBasicMaterial({ map: cords, color: GOAL[style.goal]?.net ?? '#FFFFFF', transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
  const frame = GOAL[style.goal];
  const post = new THREE.MeshStandardMaterial({ color: frame?.post ?? '#FFFFFF', emissive: frame?.glow ?? '#000000', emissiveIntensity: 0.9, metalness: frame?.metal ?? 0, roughness: 0.25, envMapIntensity: frame?.metal ? 1.6 : 0.9 });
  const goals = [-1, 1].map((s) => {
    const g = new THREE.Group();
    g.position.x = s * MOUTH;
    scene.add(g);
    const deep = HALF - MOUTH;
    for (const z of [-1.15, 1.15]) { add(new THREE.CylinderGeometry(0.065, 0.065, BAR, 14), post, 0, BAR / 2, z, g); add(new THREE.CylinderGeometry(0.04, 0.04, BAR, 10), post, s * deep, BAR / 2, z, g); const top = add(new THREE.CylinderGeometry(0.045, 0.045, deep, 10), post, (s * deep) / 2, BAR + 0.06, z, g); top.rotation.z = Math.PI / 2; add(net(deep, BAR), mesh, (s * deep) / 2, BAR / 2, z, g); }
    const bar = add(new THREE.CylinderGeometry(0.07, 0.07, 2.36, 16), post, 0, BAR, 0, g);
    bar.rotation.x = Math.PI / 2;
    add(net(2.3, BAR), mesh, s * deep, BAR / 2, 0, g).rotation.y = Math.PI / 2;
    const roof = add(net(deep, 2.3), mesh, (s * deep) / 2, BAR + 0.05, 0, g);
    roof.rotation.x = Math.PI / 2;
    return g;
  });

  /* ------------------------------------------------ players, ball, tokens */
  const men = style.outfits.map((x, i) => { const f = buildFigure(x, i === 0 ? 1 : -1, quality.detail, { head: i === 0 ? headA : headB, body, bust: busts[i] }); scene.add(f.root, f.mesh); return f; });
  const shape = meshGeometry(model, 'ball').center();
  shape.computeBoundingSphere();
  shape.scale(BALL / shape.boundingSphere!.radius, BALL / shape.boundingSphere!.radius, BALL / shape.boundingSphere!.radius);
  // Painted black patches at the twelve corners of an icosahedron: the classic ball, readable in front of the stands.
  const leather = new THREE.MeshStandardMaterial({ map: skin, color: new THREE.Color(1.75, 1.8, 1.9), emissive: '#FFFFFF', emissiveMap: skin, emissiveIntensity: 0.35, roughness: 0.4, envMapIntensity: 0.9 });
  leather.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <map_fragment>', `#include <map_fragment>
      vec3 q = abs(normalize(vSpot));
      float near = max(max(dot(q, vec3(0.0, 0.5257, 0.8507)), dot(q, vec3(0.5257, 0.8507, 0.0))), dot(q, vec3(0.8507, 0.0, 0.5257)));
      float patchy = smoothstep(0.925, 0.94, near);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02, 0.02, 0.035), patchy);`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 1.0 - patchy;');
  };
  const ball = add(shape, leather, 0, 3, 0);
  const token = new THREE.Group();
  scene.add(token);
  const bubble = add(new THREE.SphereGeometry(0.36, 24, 16), new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.3, roughness: 0.05, clearcoat: 1, envMapIntensity: 1.5, depthWrite: false }), 0, 0, 0, token);
  const inside = [0, 1, 2, 3].map((k) => {
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: EXTRA_COLORS[k]!, emissive: EXTRA_COLORS[k]!, emissiveIntensity: 0.55, roughness: 0.3 });
    const white = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
    // Snowflake, big head, lightning, a taller goal.
    if (k === 0) for (let i = 0; i < 3; i += 1) add(new THREE.BoxGeometry(0.42, 0.055, 0.055), white, 0, 0, 0, g).rotation.z = (i * Math.PI) / 3;
    else if (k === 1) { add(new THREE.SphereGeometry(0.17, 18, 14), m, 0, 0.03, 0, g); for (const x of [-0.06, 0.06]) add(new THREE.SphereGeometry(0.032, 8, 6), white, x, 0.07, 0.155, g); }
    else if (k === 2) { const s = new THREE.Shape([[0.05, 0.22], [-0.13, -0.03], [-0.02, -0.03], [-0.06, -0.22], [0.13, 0.05], [0.02, 0.05]].map(([x, y]) => new THREE.Vector2(x, y))); add(new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }), m, 0, 0, -0.03, g); }
    else { for (const x of [-0.14, 0.14]) add(new THREE.BoxGeometry(0.05, 0.34, 0.05), white, x, -0.02, 0, g); add(new THREE.BoxGeometry(0.33, 0.05, 0.05), m, 0, 0.17, 0, g); }
    token.add(g);
    return g;
  });
  const props = createProps(scene, [SHIRT[style.outfits[0].shirt] ?? '#E3262F', SHIRT[style.outfits[1].shirt] ?? '#1F6BFF'], style.motion);
  const shadows = createShadows(4, day.falls ? 0.35 : 0.55);
  scene.add(shadows.mesh);

  const MANY = quality.detail < 1 ? 80 : 150;
  const fire = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: lamp, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), MANY);
  fire.frustumCulled = false;
  scene.add(fire);
  const dust = Array.from({ length: MANY }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, g: 0, life: 0, span: 1, size: 0.1, tone: '#FFFFFF' }));
  let next = 0;
  const speck = (x: number, y: number, z: number, vx: number, vy: number, g: number, span: number, size: number, tone: string) => { Object.assign(dust[next]!, { x, y, z, vx, vy, g, life: span, span, size, tone }); next = (next + 1) % MANY; };
  const flakes = day.falls ? new THREE.InstancedMesh(new THREE.CircleGeometry(0.035, 6), new THREE.MeshBasicMaterial({ color: day.falls }), 120) : null;
  const flake = Array.from({ length: 120 }, () => ({ x: (rand() - 0.5) * 16, y: rand() * 9, z: -4 + rand() * 7, v: 0.6 + rand() * 0.8 }));
  if (flakes) { flakes.frustumCulled = false; scene.add(flakes); }
  const confetti = createConfetti(FANS);
  scene.add(confetti.mesh);

  const sparkle = swarm(fire, camera);
  // Everything that stands still becomes a few shapes; the players and the goals each a few of their own.
  for (const g of goals) joinStill(g);
  for (const g of inside) joinStill(g);
  joinStill(scene, [...(place ? [place.group] : []), ...(sock ? [sock.group] : []), ball, token, ...goals, ...men.map((m) => m.root)]);

  /* ------------------------------------------------ play */
  let aspect = 1;
  let time = 0;
  let jolt = 0;
  let excited = 0;
  let cx = 0;
  /** How much of the height the picture shows on a phone held sideways. */
  let tall = 4.1;
  let fresh = true;
  let before = { x: 0, y: 3 };
  const trace = TRACE[style.trace];
  const streak = () => (!trace ? '#5F6B78' : trace.length === 1 ? trace[0]! : trace[Math.floor(time * 14) % trace.length]!);
  const roll = new THREE.Quaternion();
  const axis = new THREE.Vector3(0, 0, 1);

  return {
    scene, camera,
    resize(w, h) { aspect = w / Math.max(1, h); fresh = true; },
    goal(side) { excited = 3.4; men[side]!.mood(true); men[side === 0 ? 1 : 0]!.mood(false); if (style.motion) { confetti.burst(side === 0 ? 3.4 : -3.4, 1.5, 0.6, 0.1, 6.5); if (style.shake) jolt = 1; } },
    update(dt) {
      time += dt;
      place?.update(style.motion ? dt : 0);
      const f = on.frame(dt, [on.keys()]);
      const s = f.s;
      on.events(f);
      const [x0, y0, x1, y1, bx, by] = f.at as [number, number, number, number, number, number];
      [[x0, y0], [x1, y1]].forEach(([x, y], i) => {
        const m = s.men[i]!;
        men[i]!.update(m, x!, y!, m.vx, { x: bx, y: by }, dt, time, style.own === i, style.motion, props.holds(i as 0 | 1));
        props.update(s, i as 0 | 1, x!, y!, { x: bx, y: by }, goals[i]!, dt, time);
        shadows.set(i, x!, 0.02, 0.1, 0.62 * (headSize(m) / 0.56), Math.min(1.4, y! * 0.4));
        goals[i]!.scale.y += (barOf(m) / BAR - goals[i]!.scale.y) * Math.min(1, dt * 7);
        if (!style.motion) return;
        if (m.hot > 0 && Math.random() < dt * 40) speck(x! + (Math.random() - 0.5) * 0.9, y! + 0.3 + Math.random() * 1.2, 0.4, 0, 1.6, 0, 0.5, 0.42, '#FF6A1E');
        if (m.quick > 0 && Math.abs(m.vx) > 2 && Math.random() < dt * 45) speck(x! - Math.sign(m.vx) * 0.5, y! + 0.2 + Math.random() * 1.2, 0.3, -m.vx * 0.3, 0, 0, 0.3, 0.2, '#FFE763');
        if (m.y === 0 && Math.abs(m.vx) > 4 && Math.random() < dt * 14) speck(x!, 0.06, 0.4, -m.vx * 0.2, 0.9, 3, 0.35, 0.12, day.falls ? '#FFFFFF' : '#6FBF5A');
      });
      ball.position.set(bx, by, 0);
      const moved = Math.hypot(bx - before.x, by - before.y);
      if (moved < 1.5) ball.quaternion.premultiply(roll.setFromAxisAngle(axis, -(bx - before.x) / BALL * 0.75));
      if (style.trail && moved > 0.02 && moved < 1.5) {
        const hot = s.fire > 0;
        const quick = Math.hypot(s.ball[2], s.ball[3]) > 6;
        if (hot || quick) { const n = hot ? 3 : 1; for (let i = 0; i < n; i += 1) speck(before.x + ((bx - before.x) * i) / n, before.y + ((by - before.y) * i) / n, -0.05, 0, hot ? 0.7 : 0, 0, hot ? 0.45 : 0.22, hot ? 0.85 : 0.5, hot ? '#FF5A10' : streak()); if (trace && !hot && trace.length > 2 && Math.random() < 0.5) speck(bx, by, -0.05, (Math.random() - 0.5) * 1.4, 0.8 + Math.random(), 3, 0.5, 0.2, streak()); }
      }
      before = { x: bx, y: by };
      if (sock) {
        const wind = windOf(s);
        sock.update(wind.flag, style.motion ? time : 0);
        // what the wind carries along, so that one sees it without looking up
        if (style.motion && wind.push !== 0 && Math.random() < dt * 26) speck(-Math.sign(wind.push) * 7 + Math.random() * 5 * Math.sign(wind.push), 0.4 + Math.random() * 4.6, -0.6 - Math.random(), wind.push * 3.2, (Math.random() - 0.5) * 0.6, 0, 1.1, 0.13, '#E9D9FF');
      }
      shadows.set(2, bx, 0.021, 0.1, BALL * 1.35, Math.min(1.7, by * 0.3));
      token.visible = s.token !== null;
      if (s.token) {
        const k = s.token[2] - 1;
        token.position.set(s.token[0], s.token[1] + (style.motion ? Math.sin(time * 3) * 0.06 : 0), 0);
        inside.forEach((g, i) => { g.visible = i === k; g.rotation.y = Math.sin(time * 1.6) * 0.7; });
        (bubble.material as THREE.MeshPhysicalMaterial).color.set(EXTRA_COLORS[k]!);
        shadows.set(3, s.token[0], 0.02, 0.1, 0.34, 0.6);
      } else shadows.hide(3);

      for (const e of f.events) {
        const [, kind, x, y, power] = e;
        if (style.motion && (kind === 'kick' || kind === 'head' || kind === 'fire' || kind === 'bar')) { const n = kind === 'fire' ? 22 : 7; for (let i = 0; i < n; i += 1) { const a = Math.random() * 6.3; const v = 1 + Math.random() * (kind === 'fire' ? 5 : 2.6); speck(x, y, 0.3, Math.cos(a) * v, Math.sin(a) * v, 5, 0.35, kind === 'fire' ? 0.3 : 0.14, kind === 'fire' ? '#FF7A1E' : '#FFF3B0'); } }
        if (style.motion && (kind === 'echo' || kind === 'pull' || kind === 'soft' || kind === 'sheet')) for (let i = 0; i < 16; i += 1) { const a = (i / 16) * 6.3; speck(x, y, 0.2, Math.cos(a) * 3, Math.sin(a) * 3, 0, 0.4, 0.26, kind === 'echo' ? '#B98BFF' : kind === 'pull' ? '#7FF0E0' : '#FFF2C9'); }
        if (style.motion && kind === 'hop') for (let i = 0; i < 10; i += 1) { const a = (i / 10) * 6.3; speck(x + Math.cos(a) * 0.25, y + 0.05, 0.1 + Math.sin(a) * 0.25, Math.cos(a) * 2, -0.6, 0, 0.35, 0.22, '#FFB13D'); }
        if (kind === 'bounce' && style.motion && power > 4) for (let i = 0; i < 5; i += 1) speck(x, 0.08, 0.3, (Math.random() - 0.5) * 3, 1 + Math.random(), 5, 0.3, 0.12, day.falls ? '#FFFFFF' : '#7FCB66');
        if (kind === 'jump' && style.motion) for (let i = 0; i < 4; i += 1) speck(x, 0.08, 0.3, (Math.random() - 0.5) * 2.4, 0.6, 3, 0.3, 0.16, '#C9E8C0');
        if ((kind === 'fire' || kind === 'knock' || kind === 'bar') && style.shake && style.motion) jolt = Math.max(jolt, 0.45);
        if (kind === 'bar') excited = Math.max(excited, 0.8);
      }

      // The stands: breathing, jumping after a goal.
      excited = Math.max(0, excited - dt);
      const wild = Math.min(1, excited);
      if (fresh || style.motion) {
        crowd.step(time, style.motion ? wild : 0);
        flags.step(time, wild);
      }
      if (flakes) {
        flake.forEach((q, i) => { if (style.motion) { q.y -= q.v * dt; if (q.y < 0) q.y = 9; } o.position.set(q.x + Math.sin(time + i) * 0.3, q.y, q.z); o.quaternion.identity(); o.scale.setScalar(1); o.updateMatrix(); flakes.setMatrixAt(i, o.matrix); });
        flakes.instanceMatrix.needsUpdate = true;
      }
      sparkle.begin();
      for (let i = 0; i < MANY; i += 1) {
        const q = dust[i]!;
        if (q.life <= 0) continue;
        q.life -= dt; q.vy -= q.g * dt; q.x += q.vx * dt; q.y = Math.max(0.03, q.y + q.vy * dt);
        const k = Math.max(0, q.life / q.span);
        c.set(q.tone).multiplyScalar(0.75 * k);
        sparkle.add(q.x, q.y, q.z, q.size * (0.3 + 0.7 * k), c.r, c.g, c.b);
      }
      sparkle.end();
      confetti.step(dt, 6);

      /* The camera: the whole pitch, or closer and with the ball. */
      // A low, wide picture (phone on its side) is seen from further away with a longer lens: no stretched players at the edges.
      const low = aspect > 1.7;
      const lens = low ? 19 : 30;
      if (camera.fov !== lens) { camera.fov = lens; camera.updateProjectionMatrix(); }
      const v = Math.tan((camera.fov * Math.PI) / 360);
      let d: number;
      let look: number;
      if (low) {
        // Goal to goal fills the width; the picture opens upwards when the ball flies high, quickly, and closes again slowly.
        const least = Math.max(((HALF + 0.55) / aspect) * 2, 4.1);
        const need = Math.min(7.4, style.camera === 'full' ? 6.4 : Math.max(least, by * 1.25 + 1.2));
        tall = fresh || !style.motion ? Math.max(least, need) : tall + (need - tall) * (1 - Math.exp(-dt * (need > tall ? 5.5 : 1.3)));
        d = tall / (2 * v);
        look = tall / 2 - 0.62;
      } else {
        const wide = style.camera === 'follow' && aspect < 1.4 ? 4.15 : HALF + 0.35;
        d = Math.max(wide / (v * aspect), 3.75 / v);
        // Low screens show grass at the bottom, tall ones more of the stands.
        look = d * v - 0.85;
      }
      const half = d * v * aspect;
      const free = Math.max(0, HALF + 0.35 - half);
      const mine = style.own === 1 ? x1 : style.own === 0 ? x0 : bx;
      const goal = Math.max(-free, Math.min(free, bx * 0.7 + mine * 0.3));
      cx += (goal - cx) * (fresh || !style.motion ? 1 : 1 - Math.exp(-dt * 4.5));
      jolt = Math.max(0, jolt - dt * 2.8);
      const j = jolt * jolt * 0.16;
      camera.position.set(cx + (Math.random() - 0.5) * j, look + 0.75 + (Math.random() - 0.5) * j, d);
      camera.lookAt(cx, look - 0.05, 0);
      fresh = false;
      return true;
    },
    dispose() { for (const b of busts) b?.dispose(); place?.dispose(); freeLight(); shadows.dispose(); heaven.dispose(); lamp.dispose(); sheet.dispose(); cords.dispose(); disposeScene(scene); },
  };
}
