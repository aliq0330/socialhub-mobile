import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import * as edit from '../../engine/edit.ts';
import { planOf, plansOf } from '../../engine/plan.ts';
import { TEMPLATES } from '../../engine/templates/index.ts';
import { buildHome, BuildMemory } from '../building.ts';
import { finish, Job, type Steps } from '../steps.ts';

const make = (id: string) => TEMPLATES.find((t) => t.id === id)!.make();

describe('long work in small steps', () => {
  it('stops when its time is over and goes on where it was', () => {
    let clock = 0;
    let done = 0;
    const job = new Job();
    job.order(function* (): Steps<void> {
      for (let i = 0; i < 10; i++) {
        clock += 2;
        done++;
        yield;
      }
    });
    assert.equal(job.step(5, () => clock), false);
    assert.equal(done, 3);
    while (!job.step(5, () => clock));
    assert.equal(done, 10);
    assert.equal(job.busy, false);
  });
  it('the newest order waits for the running one, the ones in between are never begun', () => {
    let clock = 0;
    const seen: string[] = [];
    const job = new Job();
    const work = (name: string) => function* (): Steps<void> {
      seen.push(name);
      clock += 3;
      yield;
      clock += 3;
    };
    job.order(work('a'));
    job.step(1, () => clock);
    job.order(work('b'));
    job.order(work('c'));
    while (job.busy) job.step(1, () => clock);
    assert.deepEqual(seen, ['a', 'c']);
  });
  it('finish hands on the value', () => {
    assert.equal(finish((function* (): Steps<number> { yield; return 7; })()), 7);
  });
});

describe('a house that is built again', () => {
  it('keeps the levels and the lawn nothing has changed on, and is the same house as one built anew', () => {
    const doc = make('villa');
    const memory = new BuildMemory();
    const before = buildHome(doc, plansOf(doc), memory);
    const upstairs = doc.walls.find((w) => w.l === doc.levels.length - 1 && w.k === 'wall')!;
    const next = edit.refit(edit.moveWall(doc, upstairs.id, 0.1, 0.1));
    const after = buildHome(next, plansOf(next), memory);
    const kept = after.chunks.filter((c) => before.chunks.includes(c));
    assert.ok(kept.some((c) => c.kind === 'ground'), 'the garden');
    assert.ok(after.chunks.some((c) => !before.chunks.includes(c)), 'the changed level');
    const fresh = buildHome(next, plansOf(next), new BuildMemory());
    const size = (b: typeof fresh) => b.chunks.map((c) => `${c.kind}${c.level}:${c.mesh.index.length}`);
    assert.deepEqual(size(after), size(fresh));
    assert.equal(after.leaves.length, fresh.leaves.length);
  });
  it('the plan of a level is the same object until something of that level changes', () => {
    const doc = make('villa');
    const [a, b] = [planOf(doc, 0), planOf({ ...doc, walls: [...doc.walls] }, 0)];
    assert.equal(a, b);
    const w = doc.walls.find((v) => v.l === 0)!;
    assert.notEqual(planOf(edit.moveWall(doc, w.id, 0.2, 0.2), 0), a);
  });
});
