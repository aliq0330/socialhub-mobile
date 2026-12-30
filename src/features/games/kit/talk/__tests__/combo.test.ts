import assert from 'node:assert/strict';
import { test } from 'node:test';

import { COMBO_MS, Combo, type ComboAnswer } from '../combo.ts';

/** A clock and a server by hand. */
function world(balance = 1000) {
  let now = 0;
  let n = 0;
  const jobs: { at: number; run: () => void; id: number }[] = [];
  const sent: { to: string; gift: string; total: number; id: string }[] = [];
  const booked = new Map<string, number>();
  let purse = balance;
  let answer: ((x: { total: number; id: string; price: number }) => ComboAnswer) | null = null;
  const done = { n: 0 };
  const combo = new Combo({
    send: async (to, gift, total, id) => {
      sent.push({ to, gift, total, id });
      if (answer) return answer({ total, id, price: 10 });
      const fresh = Math.max(0, total - (booked.get(id) ?? 0));
      booked.set(id, Math.max(total, booked.get(id) ?? 0));
      purse -= fresh * 10;
      return { ok: true, value: { total: booked.get(id)!, balance: purse } };
    },
    changed: () => {}, done: () => { done.n += 1; }, newId: () => `r${(n += 1)}`,
    later: (run, ms) => { const j = { at: now + ms, run, id: (n += 1) }; jobs.push(j); return j; },
    cancel: (j) => { const i = jobs.indexOf(j as (typeof jobs)[number]); if (i >= 0) jobs.splice(i, 1); },
  });
  combo.wallet(balance);
  const run = async (ms: number) => {
    const end = now + ms;
    for (;;) {
      const next = jobs.filter((j) => j.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      now = next.at;
      jobs.splice(jobs.indexOf(next), 1);
      next.run();
      for (let i = 0; i < 5; i += 1) await Promise.resolve();
    }
    now = end;
  };
  return { combo, sent, run, done, purse: () => purse, fail: (f: typeof answer) => { answer = f; } };
}

test('taps are counted at once and told together, as one row', async () => {
  const w = world();
  for (let i = 0; i < 6; i += 1) assert.equal(w.combo.tap('a', 'rose', 10), true);
  assert.equal(w.combo.row?.total, 6);
  assert.equal(w.combo.coins, 940);
  await w.run(400);
  w.combo.tap('a', 'rose', 10);
  await w.run(COMBO_MS + 2000);
  assert.deepEqual(w.sent.map((s) => s.total), [6, 7]);
  assert.equal(new Set(w.sent.map((s) => s.id)).size, 1);
  assert.equal(w.purse(), 930);
  assert.equal(w.combo.row, null);
  assert.ok(w.done.n >= 1);
});

test('nobody gives more than they have', async () => {
  const w = world(25);
  assert.equal(w.combo.tap('a', 'rose', 10), true);
  assert.equal(w.combo.tap('a', 'rose', 10), true);
  assert.equal(w.combo.tap('a', 'rose', 10), false);
  await w.run(5000);
  assert.equal(w.purse(), 5);
});

test('another gift or person begins a new row and the old one is still booked', async () => {
  const w = world();
  w.combo.tap('a', 'rose', 10);
  w.combo.tap('b', 'rose', 10);
  w.combo.tap('b', 'rose', 10);
  await w.run(8000);
  assert.deepEqual(w.sent.map((s) => [s.to, s.total]), [['a', 1], ['b', 2]]);
  assert.equal(w.purse(), 970);
});

test('a lost line is tried again with the same id; a refusal takes the unpaid ones back', async () => {
  const w = world();
  let lost = 1;
  w.fail(({ total }) => (lost-- > 0 ? { ok: false, error: { code: 'network', message: '' } } : { ok: true, value: { total, balance: 990 } }));
  w.combo.tap('a', 'rose', 10);
  await w.run(8000);
  assert.equal(w.sent.length, 2);
  assert.equal(w.sent[0]!.id, w.sent[1]!.id);
  assert.equal(w.combo.coins, 990);
  w.fail(() => ({ ok: false, error: { code: 'blocked', message: 'no' } }));
  w.combo.tap('a', 'rose', 10);
  await w.run(8000);
  assert.equal(w.combo.error?.code, 'blocked');
  assert.equal(w.combo.row, null);
  assert.equal(w.combo.coins, 990);
});

test('leaving the room still tells the server what was tapped', async () => {
  const w = world();
  w.combo.tap('a', 'rose', 10);
  w.combo.tap('a', 'rose', 10);
  w.combo.close();
  await w.run(0);
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
  assert.deepEqual(w.sent.map((s) => s.total), [2]);
  assert.equal(w.combo.tap('a', 'rose', 10), false);
});
