import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createRelief, easedShare, pictureShare, PICTURE_STEPS, startsCalm, type Relief, type ReliefWatch } from '../stage/relief.ts';

const run = (w: ReliefWatch, seconds: number, ms: number, waited = 0): Relief[] => {
  const steps: Relief[] = [];
  for (let t = 0; t < seconds * 1000; t += ms) {
    const s = w.frame(ms, waited);
    if (s) steps.push({ ...s });
  }
  return steps;
};
const watch = (o: Partial<Parameters<typeof createRelief>[0]> = {}) => createRelief({ fps: () => 60, workSteps: 1, measures: true, ...o });

describe('what a game gives up when the phone falls behind', () => {
  it('nothing while the pace is kept, also at a chosen limit of 30', () => {
    assert.deepEqual(run(watch(), 60, 16.7), []);
    assert.deepEqual(run(watch({ fps: () => 30 }), 60, 33.4), []);
  });
  it('softens the picture when the graphics chip is late, and lightens the work when it is not', () => {
    assert.deepEqual(run(watch(), 4, 25, 6), [{ picture: 1, work: 0 }]);
    assert.deepEqual(run(watch(), 4, 25, 0), [{ picture: 0, work: 1 }]);
    // A browser cannot tell: the picture first.
    assert.deepEqual(run(watch({ measures: false }), 4, 25, 0), [{ picture: 1, work: 0 }]);
  });
  it('goes step by step, tries the other kind at the end and then says that everything is used up', () => {
    const w = watch();
    const steps = run(w, 60, 30, 8);
    assert.deepEqual(steps.at(-1), { picture: PICTURE_STEPS.length - 1, work: 1 });
    assert.equal(steps.length, PICTURE_STEPS.length);
    assert.equal(w.spent, true);
  });
  it('gives one step back after a hot moment, but only once', () => {
    const w = watch();
    run(w, 4, 25, 6);
    assert.deepEqual(run(w, 60, 16.7), [{ picture: 0, work: 0 }]);
    assert.deepEqual(run(w, 4, 25, 6), [{ picture: 1, work: 0 }]);
    assert.deepEqual(run(w, 120, 16.7), []);
  });
  it('single stops say nothing about the pace', () => {
    const w = watch();
    for (let i = 0; i < 100; i++) assert.equal(w.frame(1900, 0), null);
  });
  it('never takes more than about half the pixels, nor less than half the sharpness together with the choice before the game', () => {
    assert.ok(pictureShare(99) ** 2 > 0.48);
    for (const fit of [1, 0.8, 0.6, 0.45]) for (let s = 0; s < 4; s++) assert.ok(fit * easedShare(s, fit) >= Math.min(fit, 0.5) - 1e-9);
    assert.equal(easedShare(0, 0.6), 1);
  });
  it('a phone that cannot come near sixty begins with thirty even pictures, and only then', () => {
    assert.equal(startsCalm([60, 31, 28, 27]), true);
    // the first pictures are always slow: the quickest one says what the phone can do
    assert.equal(startsCalm([60, 31, 15, 24]), false);
    assert.equal(startsCalm([90]), false);
    const w = watch({ fps: () => 30, workSteps: 2, work: 2 });
    assert.deepEqual(w.now, { picture: 0, work: 2 });
    // what is left to give is the sharpness of the picture
    assert.ok(run(w, 8, 50).every((s) => s.work === 2 && s.picture > 0));
  });
});
