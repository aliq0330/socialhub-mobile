import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { layoutOf, type Layout, type Obstacle } from '../layout.ts';
import { HALF, type LevelId } from '../rules.ts';
import { Run, TURBO_COST, type Control } from '../sim.ts';

/** A road of the test's own. */
const road = (obstacles: Obstacle[], level: LevelId = 'easy', more: Partial<Layout> = {}): Layout => ({ setup: { course: 'reef', level, seed: 1 }, obstacles, sparks: [], pads: [], rails: [], ...more });
const go = (g: Run, seconds: number, u: Control | ((g: Run) => Control) = {}): Run => {
  for (let i = 0; i < seconds * 120 && g.mode !== 'over' && g.finish === undefined; i += 1) g.step(typeof u === 'function' ? u(g) : u);
  return g;
};
const until = (g: Run, s: number, u: Control = {}): Run => { while (g.s < s && g.mode === 'road') g.step(u); return g; };

describe('riding', () => {
  it('goes by itself, steers, and is held on the road by its rails on the easier levels', () => {
    const g = go(new Run(road([])), 3, { steer: 1 });
    assert.ok(g.s > 60);
    assert.ok(g.x > HALF - 1 && g.x <= HALF);
    assert.equal(g.falls, 0);
  });

  it('falls off the open edge on the hard level', () => {
    const g = go(new Run(road([], 'hard')), 3, { steer: 1 });
    assert.ok(g.falls >= 1);
    assert.equal(g.reason, 'edge');
  });

  it('a wall is passed through its opening only', () => {
    const wall: Obstacle = { kind: 'wall', s: 140, side: 1, edge: 0, sway: 0, phase: 0 };
    const hit = go(new Run(road([wall])), 6, { steer: -1 });
    assert.equal(hit.events.find((e) => e.type === 'fall') !== undefined, true);
    const past = until(new Run(road([wall])), 150, { steer: 1 });
    assert.equal(past.falls, 0);
  });

  it('missing road needs a jump', () => {
    const gap: Obstacle = { kind: 'gap', s: 140, end: 152 };
    assert.ok(go(new Run(road([gap])), 6).falls > 0);
    const g = new Run(road([gap]));
    until(g, 136);
    g.step({ jump: true });
    until(g, 170);
    assert.equal(g.falls, 0);
    assert.ok(g.events.some((e) => e.type === 'land'));
  });

  it('a fall costs a life, puts the courier back on the road before it, and the last one ends the run', () => {
    const wall: Obstacle = { kind: 'wall', s: 140, side: 1, edge: 0, sway: 0, phase: 0 };
    const g = new Run(road([wall]), { lives: 1 });
    go(g, 2.5, { steer: -1 });
    while (g.falls === 0) g.step({ steer: -1 });
    go(g, 1.2);
    assert.equal(g.mode, 'road');
    assert.ok(g.s < 145 && g.safe > 0, 'back, and untouchable for a moment');
  });

  it('beads fill the turbo, and the turbo needs enough of them', () => {
    const sparks = Array.from({ length: 12 }, (_, i) => ({ s: 100 + i * 4, x: 0, h: 0.8 }));
    const g = until(new Run(road([], 'easy', { sparks })), 160);
    assert.equal(g.sparks, 12);
    assert.ok(g.energy >= TURBO_COST);
    const before = g.speed;
    g.step({ turbo: true });
    go(g, 0.6);
    assert.ok(g.speed > before + 3);
    const poor = until(new Run(road([])), 60);
    poor.step({ turbo: true });
    assert.equal(poor.push, 0, 'nothing collected, no turbo');
  });

  it('computes only what every phone and the server compute alike', () => {
    for (const file of ['sim', 'layout', 'autopilot', 'race']) {
      const text = readFileSync(new URL(`../${file}.ts`, import.meta.url), 'utf8');
      const used = new Set([...text.matchAll(/Math\.([a-z0-9]+)/g)].map((m) => m[1]!));
      assert.deepEqual([...used].filter((x) => !['abs', 'max', 'min', 'floor', 'round', 'imul'].includes(x)), [], file);
      assert.doesNotMatch(text, / \*\* |new Date|Date\.now|Math\.random/, file);
    }
  });

  it('is the same ride for the same buttons', () => {
    const l = layoutOf({ course: 'volcano', level: 'hard', seed: 12 });
    const press = (g: Run): Control => ({ steer: (Math.floor(g.tick / 37) % 3) - 1, jump: g.tick % 91 === 0, flip: g.tick % 113 === 0, turbo: g.tick % 301 === 0 });
    const a = go(new Run(l, { lives: 99 }), 20, press);
    const b = go(new Run(l, { lives: 99 }), 20, press);
    assert.deepEqual([a.s, a.x, a.h, a.speed, a.falls, a.sparks], [b.s, b.x, b.h, b.speed, b.falls, b.sparks]);
  });
});
