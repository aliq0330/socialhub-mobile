import assert from 'node:assert/strict';
import test from 'node:test';

import { createPersonQueue } from '../personQueue.ts';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

/** A clock the test turns by hand. */
function clock() {
  const waiting: Array<{ run: () => void; ms: number }> = [];
  return {
    waiting,
    later: (run: () => void, ms: number) => waiting.push({ run, ms }),
    async tick() {
      for (const w of waiting.splice(0)) w.run();
      await new Promise((done) => setImmediate(done));
    },
  };
}

test('people asked for together go out as one question; computer players are never asked about', async () => {
  const c = clock();
  const questions: string[][] = [];
  const answers: Array<Record<string, string | null>> = [];
  const q = createPersonQueue<string>((found) => answers.push(found), c.later);
  q.register(async (ids) => { questions.push([...ids]); return new Map([[A, 'gold']]); });
  for (const id of [A, B, 'bot-1', 'me', A]) q.ask(id);
  await c.tick();
  assert.deepEqual(questions, [[A, B]]);
  assert.deepEqual(answers, [{ [A]: 'gold', [B]: null }]);
});

test('a failed question is asked again, a few times and then no more', async () => {
  const c = clock();
  let asked = 0;
  let broken = true;
  const answers: Array<Record<string, string | null>> = [];
  const q = createPersonQueue<string>((found) => answers.push(found), c.later);
  q.register(async () => { asked += 1; if (broken) throw new Error('offline'); return new Map([[A, 'gold']]); });
  q.ask(A);
  await c.tick();
  q.ask(A); // already waits for its next try
  assert.equal(c.waiting.length, 1);
  assert.ok(c.waiting[0]!.ms >= 1000);
  broken = false;
  await c.tick();
  assert.deepEqual(answers, [{ [A]: 'gold' }]);

  broken = true;
  asked = 0;
  q.ask(B);
  for (let i = 0; i < 10; i++) await c.tick();
  assert.equal(asked, 4);
  assert.equal(c.waiting.length, 0);
  // the next screen may ask anew
  q.ask(B);
  await c.tick();
  assert.equal(asked, 5);
});
