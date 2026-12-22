import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createScreenQueue, PICTURES_AHEAD } from '../stage/screenQueue.ts';

describe('pictures on their way to the graphics chip', () => {
  /** A phone whose chip needs `chip` ms per picture while the game asks for one every `every` ms. Answers the most pictures ever waiting. */
  const play = (chip: number, every: number, waiting: boolean) => {
    let now = 0;
    let busyUntil = 0;
    const q = createScreenQueue(waiting ? () => void (now = Math.max(now, busyUntil)) : undefined, () => true, () => now);
    let most = 0;
    let waited = 0;
    for (let i = 0; i < 300; i++) {
      const next = now + every;
      waited += q.wait();
      busyUntil = Math.max(busyUntil, now) + chip;
      most = Math.max(most, (busyUntil - now) / chip);
      now = Math.max(now, next);
    }
    return { most, waited };
  };
  it('never pile up on a slow chip, and nothing is waited for on a fast one', () => {
    assert.ok(play(25, 16.7, false).most > 50); // the fault: seconds of pictures behind the thumb
    const held = play(25, 16.7, true);
    assert.ok(held.most <= PICTURES_AHEAD + 0.01, `${held.most}`);
    assert.ok(held.waited > 0);
    assert.equal(play(8, 16.7, true).waited, 0);
  });
  it('waits only in front, only where it can, and survives a view that is gone', () => {
    let asked = 0;
    let front = false;
    const q = createScreenQueue(() => void asked++, () => front);
    for (let i = 0; i < 6; i++) q.wait();
    assert.equal(asked, 0);
    front = true;
    for (let i = 0; i < 6; i++) q.wait();
    assert.ok(asked >= 3 && asked <= 4);
    assert.equal(createScreenQueue(undefined, () => true).measures, false);
    const gone = createScreenQueue(() => { throw new Error('gone'); }, () => true);
    for (let i = 0; i < 4; i++) assert.equal(gone.wait(), 0);
  });
});
