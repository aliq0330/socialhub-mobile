import * as T from 'three';
import {
  V,
  Y,
  axes,
  L,
  PI,
  sin,
  cos,
  C,
  gaps,
  jaws,
  jawEdge,
  cuts,
  cutterAngle,
  clamp,
  mix,
  smooth,
  road,
} from '../engine/course.ts';
import { PLAIN_RIDER, type RiderStyle } from '../skins.ts';
import { makeRider } from './rider.ts';
import { makeWorld } from './world.ts';
import { makeCity } from './architecture.ts';
import { Effects } from './effects.ts';
import type { Run } from '../engine/sim.ts';

/*
 * Chase camera, lights and the draw call of the "Subway Game" (MIT, (c) 2026 avenoxai, see docs/SUBWAY-GAME.md).
 * The original renders through a bloom / vignette pass with half-float targets; a phone's GL context gets the scene drawn straight
 * to the screen instead (tone mapping on the renderer replaces the final curve), which keeps the frame time and memory in budget.
 */
const echoPos = (g: Run): T.Vector3 | undefined => g.ghost()?.p;

/** Another rider of a race, as its ghost packets place it (see engine/ghost.ts). */
export interface OtherRider {
  p: readonly [number, number, number];
  q: readonly [number, number, number, number];
  t: number;
  lean: number;
  air: number;
}

/** Riders of a race besides the player (2..7 riders). Each is a translucent rider like the solo ghost, built when first needed. */
export const MAX_OTHERS = 6;

export interface SubwayView {
  /**
   * Draw the state of `g`. `live` is the player's own run (closer, steadier camera); otherwise a cinematic camera for demo / replay.
   * `others`: the other riders of a race (at most MAX_OTHERS are drawn).
   */
  draw(g: Run, live?: boolean, others?: readonly OtherRider[]): void;
  resize(width: number, height: number): void;
  /** For making every shader ready behind the loading screen. */
  scene: T.Scene;
  /** Leaves out what is only beautiful: the upper clouds of the well and the drifting glints. */
  lighten(): void;
  dispose(): void;
}

export function createView(renderer: T.WebGLRenderer, width: number, height: number, style: RiderStyle = PLAIN_RIDER, plain = false): SubwayView {
  renderer.setSize(width, height, false);
  renderer.autoClear = true;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(62, width / height, 0.061, 4000);
  scene.background = new T.Color(0x74aebd);
  const sun = new T.DirectionalLight(0xffdfae, 2.28);
  sun.position.set(-400, 320, -600);
  scene.add(sun);
  const kick = new T.DirectionalLight(0xabeaff, 1.21);
  kick.position.set(90, 62, 130);
  scene.add(kick);
  scene.add(new T.HemisphereLight(0xfff2ea, 0x8096c7, 1.61));
  const world = makeWorld(scene),
    city = makeCity(scene);
  const player = makeRider(false, style.suit),
    ghost = makeRider(true);
  scene.add(player.root, ghost.root);
  const rivals: ReturnType<typeof makeRider>[] = [];
  const fx = new Effects(scene, style.jet, plain);
  let game: Run | null = null,
    lastT = -1,
    filtered = V(),
    orient = new T.Quaternion();
  const impact = (g: Run, types: string[], fade: number): number => {
    for (let i = g.events.length - 1; i >= 0; i--) {
      const e = g.events[i]!;
      if (types.includes(e.type)) return Math.exp(-fade * (g.time - e.t));
    }
    return 0;
  };
  function drawOthers(others: readonly OtherRider[]): void {
    const n = Math.min(MAX_OTHERS, others.length);
    while (rivals.length < n) {
      const r = makeRider(true);
      scene.add(r.root);
      rivals.push(r);
    }
    for (let i = 0; i < rivals.length; i++) {
      const r = rivals[i]!;
      const o = i < n ? others[i] : undefined;
      r.root.visible = !!o;
      if (!o) continue;
      r.root.position.set(o.p[0], o.p[1], o.p[2]);
      r.root.quaternion.set(o.q[0], o.q[1], o.q[2], o.q[3]);
      r.root.rotateZ(-0.17 * o.lean);
      r.pose(o.t, o.lean, o.air, 0.41, 0);
    }
  }
  function draw(g: Run, live = false, others: readonly OtherRider[] = []): void {
    drawOthers(others);
    const t = g.time,
      first = g.lap === 1,
      age = t - (g.gate ?? 100),
      crashed = g.mode === 'crash',
      done = g.mode === 'done',
      p = g.p.clone(),
      s = g.s;
    const gate = age >= 0 && age < 2;
    const hit = impact(g, ['land', 'catch', 'shortcut', 'win', 'fail'], 8);
    const reset = game !== g || t < lastT || t - lastT > 0.09;
    const h = reset ? 1 : t - lastT;
    game = g;
    lastT = t;
    // The lens follows the tangent of the deck instead of rolling upside down with the boots.
    let a = road(s);
    if (g.mode === 'flight' && g.startD === 0) a = road(Math.min(43, age * 51));
    if (done) a = road(0);
    const f = a.f.clone();
    if (first && s > 480 && s < 770) {
      let bend = smooth(480, 536, s) * (1 - smooth(720, 770, s));
      const front = V(),
        top = V();
      for (let i = -6; i <= 6; i++) {
        const r = road(s + i * 1.98),
          w = 7 - Math.abs(i);
        front.addScaledVector(r.f, w);
        top.addScaledVector(r.u, w);
      }
      f.lerp(front.normalize(), bend).normalize();
      a.u.lerp(top.normalize(), bend).normalize();
    }
    const normal = axes(f).u.applyAxisAngle(f, a.bank * 0.29);
    if (first) normal.lerp(a.u, smooth(472, 527, s) * (1 - smooth(730, 766, s)) * 0.71).normalize();
    const right = f.clone().cross(normal).normalize();
    let chaseDist = live ? 7.05 : 5.54,
      look = 1.43,
      side = 0.87 * sin(t * 1.92),
      lift = first ? 2.39 : 1.99;
    if (!live) {
      const push = smooth(0, 0.73, t);
      chaseDist += -1.47 * (1 - push) + 0.69 * sin(2 * t) * sin(2 * t);
      side += first ? -g.steer * 1.24 : 1.72 * sin(t * 1.53);
      // Floating terrain reveal in the two air windows.
      const flight = first
        ? smooth(0.95, 1.95, t) * (1 - smooth(2.1, 3.2, t)) +
          smooth(14.45, 15.3, t) * (1 - smooth(15.6, 16.65, t))
        : 0;
      side -= 5.9 * flight;
      lift += 1.29 * flight;
      const fall = smooth(18.9, 20.24, t) * (1 - smooth(20.63, 21.64, t));
      side += 4.87 * fall;
      lift += 0.58 * fall;
      chaseDist += flight * 0.91;
      look += 0.78 * flight;
    }
    if (!first) {
      lift -= smooth(1.7, 3, g.angle) * 2.92;
    }
    if (first) {
      const loop = smooth(484, 540, s) * (1 - smooth(714, 770, s));
      lift += loop * 0.4;
      side *= 1 - loop * 0.79;
      chaseDist -= loop * 1.38;
    }
    let pos = p
      .clone()
      .addScaledVector(f, -chaseDist)
      .addScaledVector(normal, lift)
      .addScaledVector(right, side);
    if (first) {
      const wall = smooth(0.55, 1.28, Math.abs(a.bank));
      const wallPos = p
        .clone()
        .addScaledVector(f, -chaseDist)
        .addScaledVector(a.u, 2.92)
        .addScaledVector(a.r, 0.66 * g.steer);
      pos.lerp(wallPos, wall);
    } else if (g.mode === 'rail') {
      const edge = smooth(0.05, 0.91, Math.abs(g.steer));
      const edgePos = p
        .clone()
        .addScaledVector(g.f, -chaseDist)
        .addScaledVector(g.u, 3.15)
        .addScaledVector(a.u, -1.24);
      pos.lerp(edgePos, edge * 0.91);
    }
    let aim = p.clone().addScaledVector(f, look).addScaledVector(normal, 0.91);
    if (!first) aim.addScaledVector(normal, -smooth(1.55, 3, g.angle) * 1.03);
    let up = normal;
    if (!live && first) {
      const k = smooth(420, 502, s) * (1 - smooth(511, 545, s));
      const away = V(-1, 0.28, 0.42).normalize();
      const offset = p.clone().addScaledVector(away, 9.6).addScaledVector(f, -3.6);
      pos.lerp(offset, k);
      aim.lerp(p.clone().lerp(V(4, 10, -100), 0.07), k);
      up = normal.clone().lerp(Y, k).normalize();
    }
    // Ease off the tail to see THROUGH the ring. Track the falling body, then catch up.
    if (!first && !done && !crashed) {
      let since =
        g.mode === 'flight'
          ? t - g.launchT
          : g.events.some((e) => e.type === 'shortcut')
            ? t - g.launchT
            : 0;
      let k = smooth(431, 492, s) * (1 - smooth(763, 809, s));
      if (g.mode === 'flight' && g.startD > 0) k = smooth(431, 492, s);
      if (k > 0) {
        const fall = smooth(0, 1.42, since);
        let offset = V(
          -13.4 + 8.9 * fall,
          3.4 + 6.5 * sin(PI * fall),
          6.91 + 9.54 * sin(PI * fall * 0.96),
        );
        if (live) offset.multiplyScalar(0.75);
        const center = V(2, 10, -100);
        let sight = p
          .clone()
          .add(V(1.9, -1.91, 0))
          .lerp(center, 0.043);
        if (!live && since > 0 && echoPos(g))
          sight.lerp(echoPos(g)!, 0.09 * smooth(0.04, 0.58, since) * (1 - smooth(1.21, 1.7, since)));
        sight.y -= 3.6 * smooth(0.31, 0.74, since) * (1 - smooth(1.09, 1.41, since));
        pos.lerp(p.clone().add(offset), k);
        aim.lerp(sight, k);
        up = normal.clone().lerp(Y, k).normalize();
      }
    }
    if (!live && (done || (!first && s > 985))) {
      const k = done ? 1 : smooth(1015, 1066, s),
        out = done ? smooth(0, 1.19, t - (g.finish ?? t)) : 0;
      const offset = V(2.2 - 6.2 * out, 1.97 + 0.64 * out, -6.36 + 2.7 * out);
      pos.lerp(p.clone().add(offset), k);
      aim.lerp(p.clone().add(V(0, 0.62, 0)), k);
      up = normal.clone().lerp(Y, k).normalize();
    }
    if (crashed) {
      pos.lerp(p.clone().add(V(4, 7, 4)), smooth(0, 0.82, t - (g.dead ?? t)));
      aim.lerp(p, 0.82);
    }
    if (reset) filtered.copy(pos);
    else filtered.lerp(pos, 1 - Math.exp(-h * 32));
    cam.position.copy(filtered);
    const tremor = 0.009 + hit * 0.061;
    cam.position
      .addScaledVector(right, sin(101 * t) * tremor)
      .addScaledVector(normal, sin(73 * t) * tremor);
    cam.up.copy(up);
    cam.lookAt(aim);
    cam.fov = (live ? 68 : 58.8) + 2 * sin(t * 1.5) - 6 * smooth(37.78, 39.7, t);
    cam.updateProjectionMatrix();
    world.update(t);
    city(g, t, cam);
    let q = g.q.clone();
    if (crashed)
      q.multiply(new T.Quaternion().setFromEuler(new T.Euler((t - (g.dead ?? t)) * 7, 0, (t - (g.dead ?? t)) * 4)));
    if (first && g.air > 0) {
      const jump = g.events.findLast((e) => e.type === 'jump');
      const k = (t - (jump?.t ?? t)) / 1.47;
      q.multiply(
        new T.Quaternion().setFromAxisAngle(Y, 2 * PI * smooth(0.05, 0.9, k) * (s > 500 ? -1 : 1)),
      );
      q.multiply(new T.Quaternion().setFromAxisAngle(V(0, 0, 1), g.air * 0.46));
    }
    if (reset) orient.copy(q);
    else orient.slerp(q, 1 - Math.exp(-h * 33));
    player.root.quaternion.copy(orient);
    const slide = first ? 0 : clamp(sin(g.angle), -1, 1);
    player.root.position.copy(p).addScaledVector(g.r, 0.203 * slide);
    player.root.rotateZ(-0.17 * g.steer);
    player.pose(
      t,
      g.steer,
      g.air,
      clamp(0.37 + 0.18 * sin(5 * t) + 0.56 * hit + 0.23 * Math.abs(g.steer)),
      sin(t * 4.2) * g.air,
    );
    const echo = g.ghost();
    ghost.root.visible = !!echo;
    if (echo) {
      ghost.root.position.copy(echo.p);
      ghost.root.quaternion.copy(echo.q || g.q);
      ghost.pose(echo.t, echo.lean, echo.air, 0.41, 0);
      ghost.root.scale.setScalar(1 - smooth(0.023, 0.18, g.ghostTime() - (g.gate ?? 0)));
    }
    fx.update(g, cam, player.root, echo, reset);
    renderer.render(scene, cam);
  }
  function resize(w: number, h: number): void {
    renderer.setSize(w, h, false);
    cam.aspect = w / Math.max(1, h);
    cam.updateProjectionMatrix();
  }
  function dispose(): void {
    scene.traverse((o) => {
      const m = o as T.Mesh;
      m.geometry?.dispose();
      const mat = m.material;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
    renderer.dispose();
  }
  const lighten = (): void => {
    for (const o of world.extras) o.visible = false;
  };
  if (plain) lighten();
  return { draw, resize, dispose, scene, lighten };
}
