/** Runs in the browser of take.mjs: one world, one courier, one still picture. */
import * as THREE from 'three';

import { autopilot } from '../../../src/features/games/games/subway/engine/autopilot.ts';
import { layoutOf } from '../../../src/features/games/games/subway/engine/layout.ts';
import type { CourseId, LevelId, RiderId } from '../../../src/features/games/games/subway/engine/rules.ts';
import { Run } from '../../../src/features/games/games/subway/engine/sim.ts';
import { createView } from '../../../src/features/games/games/subway/rendering/view.ts';

export interface Still {
  course: CourseId; rider: RiderId; level?: LevelId; seed?: number; suit?: string; jet?: string; width: number; height: number;
  /** Metres ridden when the picture is taken. */
  s: number;
  shot?: 'ride' | 'home';
  pos?: [number, number, number]; at?: [number, number, number]; fov?: number; light?: number; steer?: number;
}

(window as unknown as { take: (o: Still) => string }).take = (o) => {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  const scale = 2;
  const view = createView(renderer, o.width * scale, o.height * scale, { course: o.course, rider: o.rider, style: { suit: o.suit ?? 'lark', jet: o.jet ?? 'aqua' } });
  renderer.toneMappingExposure *= o.light ?? 1;
  const run = new Run(layoutOf({ course: o.course, level: o.level ?? 'easy', seed: o.seed ?? 5 }), { lives: 99 });
  const pilot = autopilot();
  while (run.s < o.s && run.finish === undefined && run.tick < 30000) run.step(pilot(run));
  if (o.steer) run.steer = o.steer;
  const still = o.pos ? { still: { pos: o.pos, at: o.at ?? ([0, 1, 0] as [number, number, number]), fov: o.fov ?? 40 } } : null;
  // The light behind the board needs a few pictures to grow.
  for (let i = 0; i < 26; i += 1) { if (!o.steer) run.step(pilot(run)); else { run.s += 0.25; run.time += 1 / 60; } view.draw(run, { shot: o.shot ?? 'ride', ...still }); }
  const out = document.createElement('canvas');
  out.width = o.width; out.height = o.height;
  const g = out.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(canvas, 0, 0, o.width, o.height);
  view.dispose(); renderer.dispose(); renderer.forceContextLoss();
  return out.toDataURL('image/webp', 0.86);
};
