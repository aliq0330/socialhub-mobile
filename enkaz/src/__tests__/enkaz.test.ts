import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { Bot } from '../sim/bot.ts';
import { HALF } from '../sim/city.ts';
import { HEIGHT1 } from '../sim/monster.ts';
import { Rng, dist, v3 } from '../sim/math.ts';
import { idle } from '../sim/player.ts';
import { Rubble } from '../sim/rubble.ts';
import { BONES, Pose, type SlotDef } from '../sim/skeleton.ts';
import { MATCH, World } from '../sim/world.ts';
import { WORDS } from '../ui/text.ts';

const file = fs.readFileSync(path.join(import.meta.dirname, '../../assets/monster.bin'));
const head = JSON.parse(file.subarray(4, 4 + file.readUInt32LE(0)).toString()) as { bones: { name: string; parent: number }[]; slots: SlotDef[] };

test('the sculpted body and the simulation have the same bones', () => {
  assert.deepEqual(head.bones.map((b) => b.name), BONES.map((b) => b.name)); assert.deepEqual(head.bones.map((b) => b.parent), BONES.map((b) => b.parent));
  assert.ok(head.slots.length > 300); for (const s of head.slots) assert.ok(s[0] >= 0 && s[0] < BONES.length && s[7] > 0);
});

test('the same seed builds the same city, and every part of it stands on something', () => {
  const a = new World(head.slots, 7).city, b = new World(head.slots, 7).city; assert.deepEqual(a.ci, b.ci); assert.deepEqual(a.cl, b.cl); assert.ok(a.ci.length > 6000 && a.ci.length < 11000, String(a.ci.length));
  for (const x of a.buildings) assert.equal(a.unsupported(x).length, 0);
});

test('a building whose ground floor is gone comes down', () => {
  const w = new World(head.slots, 3); w.begin(); w.skip(); const b = w.city.buildings.find((x) => x.levels > 7); assert.ok(b); for (const c of b.chunks) if (w.city.cl[c] === 1) w.city.remove(c);
  for (let i = 0; i < 60 * 12; i++) w.step(idle()); const left = b.chunks.filter((c) => (w.city.cl[c] ?? 0) > 1 && w.city.alive[c]).length; assert.equal(left, 0); assert.ok(w.falls.every((f) => !f.live || f.age <= 16.1));
});

test('a swallowed piece ends where its place on the body is; a dropped one comes to rest on the ground', () => {
  const r = new Rubble(head.slots, new Rng(1)), pose = new Pose(); pose.s = 2; pose.t.forEach((t, i) => { t.x = i; t.y = 10; });
  const n = r.drop(0, v3(5, 30, 5), 4, 0.2, 0, v3(6, 8, -3)); const p = r.pieces[n]; assert.ok(p); const end = r.where(n, p.t0 + p.land + 6, pose).p; assert.ok(end.y >= 0 && end.y < 4, String(end.y));
  let last = r.where(n, 0, pose).p; for (let t = 1 / 60; t < p.land + 2; t += 1 / 60) { const q = r.where(n, t, pose).p; assert.ok(dist(q, last) < 1.5, `jump at ${t}`); last = q; }
});

test('the hook carries a person over the roofs, never through the street', () => {
  const w = new World(head.slots, 11); w.begin(); w.skip(); const me = w.me; let top = 0; const yaw = me.yaw + Math.PI;
  for (let i = 0; i < 60 * 14; i++) { w.monster.p.x = 150; const beat = i % 110; w.step({ ...idle(), my: 1, yaw, pitch: 0.2, hook: beat > 20 && beat < 85, jump: beat === 1 }); top = Math.max(top, me.speed); assert.ok(me.p.y >= 0); assert.ok(Math.abs(me.p.x) < HALF + 8 && Math.abs(me.p.z) < HALF + 8); } assert.ok(top > 24, String(top));
});

for (const [seed, plays] of [[11, true], [12, false]] as const) test(`a whole match (city ${seed}, ${plays ? 'somebody plays' : 'nobody touches the screen'})`, () => {
  const w = new World(head.slots, seed), pilot = new Bot(w.me, new Rng(5)); w.begin(); let steps = 0, tall = 0, ripped = 0; const all = w.city.alive.reduce((a, b) => a + b, 0);
  while (w.phase !== 'result' && steps++ < 60 * (MATCH + 40)) { w.step(plays ? pilot.step(w, 1 / 60) : idle()); tall = Math.max(tall, w.monster.h); for (const e of w.events) if (e.t === 'ripped') ripped++; w.events.length = 0; w.changed.length = 0; if (steps % 30 === 0) for (const p of w.people) assert.ok(Number.isFinite(p.p.x + p.p.y + p.p.z) && p.p.y >= -1, p.name); }
  assert.equal(w.phase, 'result'); assert.ok(tall > 60 && tall <= HEIGHT1 + 0.01, String(tall)); const left = w.city.alive.reduce((a, b) => a + b, 0) / all; assert.ok(left > 0.3 && left < 0.95, String(left)); assert.ok(w.rubble.filled >= 0); if (plays) assert.ok(ripped > 3, String(ripped));
});

test('both languages say everything, with the same blanks', () => {
  const blanks = (s: string): string => (s.match(/\{\w+\}/g) ?? []).sort().join(); for (const k of Object.keys(WORDS.tr) as (keyof typeof WORDS.tr)[]) { assert.ok(WORDS.en[k], k); assert.equal(blanks(WORDS.en[k]), blanks(WORDS.tr[k]), k); }
});
