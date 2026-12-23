import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { autopilot } from '../autopilot.ts';
import { layoutOf, RUN_OUT, RUN_UP } from '../layout.ts';
import { BODY, COURSE_IDS, COURSES, HALF, LEVEL_IDS, LEVELS, type RunSetup } from '../rules.ts';
import { Run } from '../sim.ts';

const SEEDS = [1, 77, 4021, 999_983, 2_147_483_647];
const all: RunSetup[] = COURSE_IDS.flatMap((course) => LEVEL_IDS.flatMap((level) => SEEDS.map((seed) => ({ course, level, seed }))));

describe('the obstacles of a run', () => {
  it('stand somewhere else in every game, and in the same places for the same seed', () => {
    for (const course of COURSE_IDS) {
      const places = SEEDS.map((seed) => JSON.stringify(layoutOf({ course, level: 'medium', seed }).obstacles));
      assert.equal(new Set(places).size, SEEDS.length, `${course}: every seed its own road`);
    }
    const setup: RunSetup = { course: 'glacier', level: 'hard', seed: 314159 };
    assert.deepEqual(structuredClone(layoutOf(setup)), structuredClone(layoutOf({ ...setup })));
  });

  it('can always be ridden without a fall', () => {
    for (const setup of all) {
      const g = new Run(layoutOf(setup));
      const pilot = autopilot();
      while (g.finish === undefined && g.tick < 24000) g.step(pilot(g));
      assert.ok(g.finish !== undefined, `${setup.course} ${setup.level} ${setup.seed}: finished`);
      assert.equal(g.falls, 0, `${setup.course} ${setup.level} ${setup.seed}: no fall`);
    }
  });

  it('leave the start, the finish and the loops alone', () => {
    for (const setup of all) {
      const { length, calm } = COURSES[setup.course];
      const l = layoutOf(setup);
      assert.ok(l.obstacles.length >= 8, 'enough to do');
      for (const o of l.obstacles) {
        assert.ok(o.s >= RUN_UP && o.s <= length - RUN_OUT, `${setup.course} ${o.kind} ${o.s}`);
        if (o.kind === 'gap' || o.kind === 'hurdle') for (const [a, b] of calm) assert.ok((o.kind === 'gap' ? o.end : o.s) < a || o.s > b, `${setup.course}: ${o.kind} at ${o.s} in a loop`);
      }
      assert.ok(l.rails.length >= 1 && l.rails.length <= COURSES[setup.course].rails, `${setup.course}: rails`);
    }
  });

  it('always leave an opening one fits through', () => {
    for (const setup of all) {
      for (const o of layoutOf(setup).obstacles) {
        if (o.kind === 'wall') assert.ok(HALF - o.side * o.edge - Math.abs(o.sway) > 2 * BODY + 0.4, `${setup.course} ${setup.level}: wall`);
        if (o.kind === 'gap') assert.ok(o.end - o.s <= LEVELS[setup.level].gap + 4, `${setup.course} ${setup.level}: gap of ${o.end - o.s}`);
      }
    }
  });
});

describe('courses and levels', () => {
  it('get harder one after the other', () => {
    const ordered = COURSE_IDS.map((c) => COURSES[c]);
    for (let i = 1; i < ordered.length; i += 1) {
      assert.ok(ordered[i]!.grade > ordered[i - 1]!.grade && ordered[i]!.pace > ordered[i - 1]!.pace && ordered[i]!.room < ordered[i - 1]!.room);
    }
    const levels = LEVEL_IDS.map((l) => LEVELS[l]);
    for (let i = 1; i < levels.length; i += 1) {
      const [a, b] = [levels[i - 1]!, levels[i]!];
      assert.ok(b.speed > a.speed && b.lives < a.lives && b.spacing < a.spacing && b.opening < a.opening && b.rival > a.rival);
    }
  });
});
