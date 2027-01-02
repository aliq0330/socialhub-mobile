import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { SETTLE_MS, STAGES, STAGE_MS, createTrial, rowOf, rowsFrom, type Row } from '../meter.ts';
import { BALL, GRAVITY, HALF, JUMP, SPEED, createWorld, stepWorld } from '../world.ts';

const read = (p: string) => readFileSync(new URL(`../../../../../${p}`, import.meta.url), 'utf8');

test('the two worlds of the trial use the same numbers', () => {
  const gd = read('tools/engines/godot/world.gd');
  for (const [name, value] of Object.entries({ HALF, SPEED, GRAVITY, JUMP, BALL })) assert.equal(Number(new RegExp(`^const ${name} := ([\\d.]+)`, 'm').exec(gd)?.[1]), value, name);
  const ts = read('src/features/moderation/engines/world.ts');
  for (const n of ['16807', '2147483647', '7919', '0.81', '0.72']) for (const t of [gd, ts]) assert.ok(t.includes(n), n);
});

test('people stay in the square, move, jump, and the same start gives the same world', () => {
  const [a, b] = [createWorld(32), createWorld(32)];
  let jumped = 0;
  for (let i = 0; i < 1800; i += 1) {
    stepWorld(a, 1 / 60, null); stepWorld(b, 1 / 60, null);
    for (const m of a.men) { assert.ok(Math.abs(m.x) <= HALF && Math.abs(m.z) <= HALF && m.y >= 0); if (m.clip === 2) jumped += 1; }
    assert.ok(a.ball.y >= BALL && Math.abs(a.ball.x) <= HALF && Math.abs(a.ball.z) <= HALF);
  }
  assert.ok(jumped > 100);
  assert.deepEqual(a, b);
});

test('the thumb moves the first one only', () => {
  const w = createWorld(1);
  for (let i = 0; i < 60; i += 1) stepWorld(w, 1 / 60, { x: 0, z: -1, jump: false });
  assert.ok(Math.abs(w.men[0]!.z - (HALF - SPEED)) < 0.01);
  assert.equal(w.men[0]!.clip, 1);
});

test('the trial goes through its stages and leaves out the time people need to come', () => {
  const asked: number[] = [];
  let end: Row[] | null = null;
  const t = createTrial((c) => asked.push(c), (r) => { end = r; });
  const each = Math.ceil((SETTLE_MS + STAGE_MS) / 20) + 1;
  for (let i = 0; i < each * STAGES.length + 5; i += 1) t.frame(i * 20, i % each < 5 ? 900 : 20, 4);
  assert.deepEqual(asked, [...STAGES]);
  assert.ok(end);
  for (const [i, r] of (end as Row[]).entries()) assert.deepEqual(r, { count: STAGES[i], fps: 50, slow: 20, longest: 20, work: 4 });
});

test('numbers of a row, and what a page may send', () => {
  assert.deepEqual(rowOf(8, [0, 10, 10, 30, 9000], [1, 2, 3]), { count: 8, fps: 60, slow: 30, longest: 30, work: 2 });
  assert.deepEqual(rowOf(8, [], []), { count: 8, fps: 0, slow: 0, longest: 0, work: 0 });
  const rows = STAGES.map((count) => rowOf(count, [20], [5]));
  assert.deepEqual(rowsFrom(JSON.stringify({ way: 'godot', rows })), { way: 'godot', rows });
  for (const bad of ['', '{}', JSON.stringify({ ready: 'web' }), JSON.stringify({ way: 'x', rows }), JSON.stringify({ way: 'web', rows: [{}, {}, {}] })]) assert.equal(rowsFrom(bad), null);
});
