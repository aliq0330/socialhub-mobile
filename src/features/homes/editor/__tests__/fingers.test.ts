import assert from 'node:assert/strict';
import { it } from 'node:test';

import { FingerQueue, type Fingers } from '../fingers.ts';

function written(): { hands: Fingers; log: string[] } {
  const log: string[] = [];
  const say = (n: string) => (...a: number[]) => void log.push([n, ...a].join(' '));
  return { log, hands: { begin: say('begin'), move: say('move'), end: say('end'), cancel: say('cancel'), tap: say('tap'), slide: say('slide'), zoom: say('zoom') } };
}

it('many movements between two pictures become one', () => {
  const { hands, log } = written();
  const q = new FingerQueue(() => hands);
  q.begin(1, 1);
  for (let i = 1; i <= 8; i++) q.move(1 + i, 1, 1, 0);
  assert.deepEqual(log, ['begin 1 1']);
  q.flush();
  q.flush();
  assert.deepEqual(log, ['begin 1 1', 'move 9 1 8 0']);
});
it('nothing is lost when the finger is lifted before the next picture', () => {
  const { hands, log } = written();
  const q = new FingerQueue(() => hands);
  q.begin(0, 0);
  q.move(5, 5, 5, 5);
  q.end();
  assert.deepEqual(log, ['begin 0 0', 'move 5 5 5 5', 'end']);
});
it('two fingers: slides add up, zooms multiply', () => {
  const { hands, log } = written();
  const q = new FingerQueue(() => hands);
  q.slide(1, 2);
  q.slide(3, 4);
  q.zoom(2);
  q.zoom(1.5);
  q.flush();
  assert.deepEqual(log, ['slide 4 6', 'zoom 3']);
});
it('without hands it forgets', () => {
  const q = new FingerQueue(() => null);
  q.move(1, 1, 1, 1);
  q.flush();
  q.end();
});
