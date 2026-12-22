import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { COLUMNS, FLOOR, FOUNTAIN, HALL } from '../engine/hall.ts';
import { TIME, WHO, create, korebeSim, step, view } from '../engine/sim.ts';
import { digest, ranking, ruledOut } from '../view/hud.ts';
import { PACE } from '../view/pace.ts';

const DIR = join(import.meta.dirname, '../../../../../../assets/games/korebe');
interface Gltf { nodes: { name: string; mesh?: number }[]; meshes: { name: string; primitives: { attributes: Record<string, number>; indices: number }[] }[]; accessors: { count: number; min?: number[]; max?: number[] }[]; animations?: { name: string }[]; skins?: { joints: number[] }[] }
const glb = (name: string): Gltf => { const b = readFileSync(join(DIR, `${name}.glb`)); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as Gltf; };
const triangles = (g: Gltf): number => g.meshes.reduce((n, m) => n + g.accessors[m.primitives[0]!.indices]!.count / 3, 0);
const source = (f: string): string => readFileSync(join(import.meta.dirname, '../view', f), 'utf8');

describe('Körebe: what is shown', () => {
  it('the hall stands where the rules say its walls, columns and fountain are', () => {
    const g = glb('hall');
    const box = (name: string) => { const m = g.meshes.find((x) => x.name === name); assert.ok(m, `${name} is missing`); return g.accessors[m.primitives[0]!.attributes.POSITION!]!; };
    COLUMNS.forEach((c, i) => {
      const b = box(`column${i}`);
      assert.ok(Math.abs((b.min![0]! + b.max![0]!) / 2 - c.x) < 0.1 && Math.abs((b.min![2]! + b.max![2]!) / 2 - c.z) < 0.1, `column ${i}`);
    });
    const f = box('fountain');
    assert.ok(Math.abs((f.min![0]! + f.max![0]!) / 2 - FOUNTAIN.x) < 0.1 && Math.abs((f.min![2]! + f.max![2]!) / 2 - FOUNTAIN.z) < 0.1);
    const floor = box('floor');
    assert.ok(floor.min![0]! <= -FLOOR.x && floor.max![0]! >= FLOOR.x && floor.min![2]! <= FLOOR.back && floor.max![2]! >= FLOOR.front, 'nobody walks beside the floor');
    assert.ok(box('hall').max![0]! >= HALL.hx - 0.2);
    for (const n of ['panes', 'lamps', 'water']) box(n);
    assert.ok(triangles(g) < 60_000, `${triangles(g)} triangles`);
  });
  it('both people can do every movement the screen asks for, and stay light', () => {
    const wanted = [...source('people.ts').match(/const LOOPS = \[(.+?)\]/)![1]!.matchAll(/'(\w+)'/g)].map((m) => m[1]!).concat('Clap', 'Reach', 'Lunge', 'Stumble');
    for (const k of ['girl', 'boy'] as const) {
      const names = glb(`${k}_clips`).animations!.map((a) => a.name);
      assert.deepEqual(wanted.filter((w) => !names.includes(w)), [], k);
      for (const [name, v] of Object.entries(PACE[k])) assert.ok(names.includes(name) && v > 0.2 && v < 8, `${k} ${name}`);
      const [full, low] = [glb(k), glb(`${k}_low`)];
      assert.deepEqual(full.meshes.map((m) => m.name).sort(), ['blindfold', 'body']);
      assert.ok(triangles(full) < 12_000 && triangles(low) < 6_000);
      assert.equal(full.skins![0]!.joints.length, low.skins![0]!.joints.length);
    }
  });
  it('the summary for the screen changes a few times a second, not with every step', () => {
    const s = create({ minutes: 1 }, 7, 5);
    const memory = Array.from({ length: 7 }, () => ({}));
    let changes = 0;
    let last = '';
    let steps = 0;
    while (s.ph !== 'over' && steps < 900) {
      step(s, s.men.map((_, i) => korebeSim.bot(s, i, 'medium', memory[i]!, () => 0.4)));
      steps += 1;
      const now = JSON.stringify(digest(view(s, 1)));
      if (now !== last) changes += 1;
      last = now;
    }
    assert.ok(changes / (steps / 30) < 9, `${(changes / (steps / 30)).toFixed(1)} a second`);
  });
  it('clues rule names out one after the other, never the caught one', () => {
    const s = create({}, 7, 11);
    const ebe = s.men[s.ebe]!;
    const prey = (s.ebe + 3) % 7;
    s.ph = 'play';
    Object.assign(s.men[prey]!, { x: ebe.x, z: ebe.z + 0.4, safe: 0 });
    const still = s.men.map(() => [0, 0, 0]);
    step(s, still);
    assert.equal(s.ph, 'guess');
    let least = 3;
    for (let i = 0; i < TIME.clue3 + 5; i += 1) {
      step(s, still);
      const h = digest(view(s, s.ebe));
      assert.equal(h.grab!.seat, -1, 'the name is not told');
      assert.equal(ruledOut(prey, h.grab!, h.who), false);
      const left = h.grab!.options.filter((o) => !ruledOut(o, h.grab!, h.who)).length;
      assert.ok(left <= least);
      least = left;
    }
    assert.ok(least <= 2);
    assert.ok(WHO.girl !== WHO.tall);
  });
  it('nothing is made while playing: the stage gets everything ready, and no material is switched to another shader', () => {
    assert.match(readFileSync(join(import.meta.dirname, '../KorebeView.tsx'), 'utf8'), /<Stage3D[^>]* lively /);
    for (const f of ['scene.ts', 'hall.ts', 'people.ts']) assert.doesNotMatch(source(f), /needsUpdate = true; }|\.transparent = [a-z]+ [<>]/, f);
  });
  it('ranks by points, the lower seat first in a draw', () => { assert.deepEqual(ranking([10, 40, 10, 90]), [3, 1, 0, 2]); });
});
