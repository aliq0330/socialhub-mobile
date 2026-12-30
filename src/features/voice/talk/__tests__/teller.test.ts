import assert from 'node:assert/strict';
import { it } from 'node:test';

import { OPEN, talkOf, type TalkWord } from '../ears.ts';
import { TalkTeller } from '../teller.ts';

const flush = async () => { for (let i = 0; i < 40; i += 1) await Promise.resolve(); };

it('tells the voice server only what is new, repeats itself once a minute, and does not lose a word', async () => {
  let now = 0;
  let broken = false;
  const got: TalkWord[] = [];
  const t = new TalkTeller(async (w) => { if (broken) throw new Error('away'); got.push(w); return true; }, () => now, async () => undefined);
  const open = talkOf(['a', 'b'], () => OPEN);
  t.say('r', 's', undefined);
  for (let i = 0; i < 5; i += 1) t.say('r', 's', open);
  await flush();
  assert.equal(got.length, 1);
  t.say('r', 's', talkOf(['a'], () => OPEN));
  t.say('r', 's', open);
  await flush();
  assert.deepEqual(got.at(-1)!.talk, open, 'the last word wins');
  const n = got.length;
  now += 59_000; t.say('r', 's', open); await flush();
  assert.equal(got.length, n);
  now += 2000; t.say('r', 's', open); await flush();
  assert.equal(got.length, n + 1);
  broken = true;
  t.say('r', 's', null); await Promise.resolve(); await Promise.resolve();
  broken = false; await flush();
  assert.equal(got.at(-1)!.talk, null);
});

it('leaves a voice server alone that is not set up', async () => {
  let now = 0;
  let asked = 0;
  const t = new TalkTeller(async () => { asked += 1; return false; }, () => now);
  for (let i = 0; i < 9; i += 1) { t.say('r', `s${i}`, null); await flush(); now += 60_000; }
  assert.equal(asked, 1);
  now += 10 * 60_000;
  t.say('r', 's', null); await flush();
  assert.equal(asked, 2);
});

it('tells the database less often than the voice server: a written word is kept there', async () => {
  let now = 0;
  let asked = 0;
  const t = new TalkTeller(async () => { asked += 1; return true; }, () => now, async () => undefined, 10 * 60_000);
  const open = talkOf(['a'], () => OPEN);
  for (let i = 0; i < 10; i += 1) { t.say('r', 's', open); await flush(); now += 59_000; }
  assert.equal(asked, 1);
  now += 60_000; t.say('r', 's', open); await flush();
  assert.equal(asked, 2);
});
