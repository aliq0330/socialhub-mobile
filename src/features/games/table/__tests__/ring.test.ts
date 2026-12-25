import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Ring, type RingRow } from '../ring.ts';

describe('the backup of the tables', () => {
  it('one row holds everything that changed', () => {
    const r = new Ring<number>(4);
    for (let i = 0; i < 100; i += 1) r.set(`m${i}`, i);
    const out = r.flush();
    assert.equal(out.length, 1);
    assert.equal(Object.keys(out[0]!.row.m).length, 100);
    assert.equal(r.waiting, false);
    assert.deepEqual(r.flush(), []);
  });

  it('whenever it stops, every running match comes back in its newest state and no finished one does', () => {
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const disk = new Map<number, RingRow<{ v: number }>>();
    const truth = new Map<string, { v: number }>();
    let r = new Ring<{ v: number }>(5);
    let writes = 0;
    for (let step = 0; step < 3000; step += 1) {
      for (let i = 0; i < 1 + rand() * 3; i += 1) {
        const k = `m${Math.floor(rand() * 40)}`;
        if (rand() < 0.2) { truth.delete(k); r.set(k, null); } else { const v = { v: step }; truth.set(k, v); r.set(k, v); }
      }
      const rows = r.flush();
      writes += rows.length;
      for (const { slot, row } of rows) disk.set(slot, structuredClone(row));
      if (rand() < 0.1) {
        r = new Ring<{ v: number }>(5);
        const back = r.load([...disk.values()]);
        assert.deepEqual(back.map((x) => x.v).sort((a, b) => a - b), [...truth.values()].map((x) => x.v).sort((a, b) => a - b), `after step ${step}`);
      }
    }
    assert.ok(disk.size <= 5);
    assert.ok(writes <= 3000, `${writes} rows for 3000 changes`);
  });

  it('splits what does not fit in one row, and writes nothing for a match that never was stored', () => {
    const r = new Ring<string>(8, 1000);
    for (let i = 0; i < 6; i += 1) r.set(`m${i}`, 'x'.repeat(400));
    const out = r.flush();
    assert.equal(out.length, 3);
    assert.deepEqual(new Ring<string>(8, 1000).load(out.map((o) => o.row)).length, 6);
    const q = new Ring<string>();
    q.set('a', 'x');
    q.set('a', null);
    assert.equal(q.waiting, false);
  });
});
