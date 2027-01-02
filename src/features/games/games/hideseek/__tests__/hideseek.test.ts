import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PARTY_HZ, PartyLine, PartyMatch, thin, whole } from '../../../kit/arena/party.ts';
import type { Input } from '../../../kit/arena/types.ts';
import { hideseekDefinition } from '../definition.ts';
import { BTN, HZ, POINTS, SEATS, TIME, create, hideseekSim as sim, listed, sees, step, view, type State } from '../engine/sim.ts';
import { PLACE_IDS, worldAt } from '../engine/places.ts';
import { THINGS, thing } from '../engine/things.ts';
import { BODY, reach, type World } from '../engine/world.ts';
import { digest, watched } from '../view/hud.ts';
import { inView, roomsInView } from '../view/rooms.ts';
import { SHINE } from '../view/shine.ts';
import { SHINE as SHINE_MUSEUM } from '../view/shineMuseum.ts';
import { SHINE as SHINE_TOYSHOP } from '../view/shineToyshop.ts';

const { clear, roomAt, rooms: ROOMS, spots: SPOTS } = worldAt(0);

const REST: Input = [0, 0, 0];
const press = (b: number): Input => [0, 0, b];
const every = (s: State, inputs: Record<number, Input> = {}): void => step(s, Array.from({ length: SEATS }, (_, i) => inputs[i] ?? REST));
const until = (s: State, ph: State['ph'], most = 60 * HZ): void => { for (let i = 0; s.ph !== ph && i < most; i += 1) every(s); assert.equal(s.ph, ph); };
/** One press: down for a step, then up. */
const tap = (s: State, seat: number, b: number): void => { every(s, { [seat]: press(b) }); every(s); };
const side = (s: State, n: 0 | 1): number[] => s.men.flatMap((p, i) => (p.side === n ? [i] : []));
/** A place in the middle of the gym with nothing near it, and everybody else far away. */
const SPOT = { x: 7.2, z: 17.5 };
const NEAREST = SPOTS.map((p, i) => [Math.hypot(p.x - SPOT.x, p.z - SPOT.z), i] as const).sort((a, b) => a[0] - b[0])[0]![1];
function stage(settings = {}): { s: State; h: number; q: number } {
  const s = create(settings, SEATS, 7);
  until(s, 'seek');
  s.things = [];
  // what the tests put down stands beside the nearest real place
  s.spots = s.spots.map(() => NEAREST);
  for (const [i, p] of s.men.entries()) { p.x = 2 + i * 0.8; p.z = 12.4; p.vx = 0; p.vz = 0; }
  const [h, q] = [side(s, 0)[0]!, side(s, 1)[0]!];
  Object.assign(s.men[h]!, SPOT);
  Object.assign(s.men[q]!, { x: SPOT.x, z: SPOT.z + 0.9, r: Math.PI, a: Math.PI });
  return { s, h, q };
}

/** Everywhere a body of radius `r` can walk to, in squares of 15 cm. */
function walk(w: World, r: number): (x: number, z: number) => boolean {
  const n = Math.ceil(w.w / 0.15);
  const seen = new Set<number>();
  const list = [[Math.round(w.hideFrom.x / 0.15), Math.round(w.hideFrom.z / 0.15)] as const];
  while (list.length) {
    const [a, b] = list.pop()!;
    if (seen.has(b * n + a) || !w.free(a * 0.15, b * 0.15, r)) continue;
    seen.add(b * n + a);
    list.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]);
  }
  return (x, z) => { for (let a = -7; a <= 7; a += 1) for (let b = -7; b <= 7; b += 1) if (seen.has((Math.round(z / 0.15) + b) * n + Math.round(x / 0.15) + a)) return true; return false; };
}

for (const [at, place] of PLACE_IDS.entries()) describe(`Hangisi Sahte: ${place}`, () => {
  const w = worldAt(at);
  const shine = [SHINE, SHINE_MUSEUM, SHINE_TOYSHOP][at]!;
  it('has a free place for every thing and every start, and a way to each of them', () => {
    const there = walk(w, BODY);
    for (const spot of w.spots) {
      for (const id of spot.k) { const t = THINGS[thing(id)]!; assert.ok(t, id); const p = { x: spot.x, z: spot.z }; w.settle(p, t.r); assert.ok(Math.hypot(p.x - spot.x, p.z - spot.z) < 0.45, `${id} at ${spot.x}/${spot.z}`); }
      assert.ok(there(spot.x, spot.z), `nobody gets to ${spot.x}/${spot.z}`);
    }
    for (const [x, z] of [[w.hideFrom.x, w.hideFrom.z] as const, ...w.seekFrom, [w.stage.x, w.stage.z] as const]) { assert.ok(w.free(x, z, BODY)); assert.ok(there(x, z)); }
    assert.ok(w.spots.length > 100 && w.kinds.length > 15);
    assert.equal(new Set(THINGS.map((t) => t.id)).size, THINGS.length);
  });
  it('has rooms with walls all round, light in each of them, and a camera that stays inside', () => {
    assert.ok(w.rooms.length >= 10);
    assert.ok(w.tour.length >= 8 && w.tour.every((id) => w.rooms.some((r) => r.id === id)));
    for (const s of w.spots) assert.notEqual(w.roomAt(s.x, s.z), '');
    for (const r of w.rooms) {
      const [x, z] = [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];
      const lit = shine.slice(Math.floor(r.z0 * 2), Math.ceil(r.z1 * 2)).map((row) => row.slice(Math.floor(r.x0 * 2) * 4, Math.ceil(r.x1 * 2) * 4)).join('');
      assert.ok([...lit].some((c) => c > '4'), `${r.id} is not black`);
      // the camera hangs behind the shoulder: from everywhere, in every direction, it ends in front of the wall
      for (let a = 0; a < 32; a += 1) { const [dx, dz] = [Math.sin((a * Math.PI) / 16), Math.cos((a * Math.PI) / 16)]; const l = reach(x, z, dx, dz, 2.3, w.high, 0.14); assert.ok(l >= 0 && l <= 2.3); const [ex, ez] = [x + dx * l, z + dz * l]; assert.ok(ex > 0.1 && ex < w.w - 0.1 && ez > 0.1 && ez < w.h - 0.1); }
    }
  });
  it('draws the rooms in sight and never leaves out something that can be seen', () => {
    let [left, all] = [0, 0];
    for (let n = 0; n < 400; n += 1) {
      const from = w.spots[Math.floor(rand() * w.spots.length)]!;
      const yaw = rand() * Math.PI * 2;
      const q = roomsInView(w, from.x, from.z, yaw, 0.9);
      assert.ok(q.parts.has(w.roomAt(from.x, from.z)));
      for (const s of w.spots) {
        all += 1;
        const d = Math.hypot(s.x - from.x, s.z - from.z);
        const a = Math.atan2(s.x - from.x, s.z - from.z) - yaw;
        const ahead = Math.cos(a) > Math.cos(0.9);
        if (ahead && d > 0.5 && w.clear(from.x, from.z, s.x, s.z)) assert.ok(q.parts.has(w.roomAt(s.x, s.z)) && inView(q, s.x, s.z, 0.3), `${from.x}/${from.z} ${yaw} -> ${s.x}/${s.z}`);
        else if (!inView(q, s.x, s.z, 0.3)) left += 1;
      }
    }
    assert.ok(left > all * 0.7, `most of the place is left out: ${left} of ${all}`);
  });
  it('a whole match is played there by computers, who find each other', () => {
    let [caught, tricks] = [0, 0];
    for (let n = 1; n <= 3; n += 1) {
      const s = create({ map: place, minutes: 2 }, SEATS, n);
      const mind: Record<number, Record<string, number>> = {};
      for (let k = 0; k < 220 * HZ && s.ph !== 'over'; k += 1) step(s, Array.from({ length: SEATS }, (_, i) => sim.bot(s, i, 'medium', (mind[i] ??= {}), rand)));
      assert.equal(s.ph, 'over');
      caught += s.men.reduce((m, p) => m + p.caught, 0); tricks += s.men.reduce((m, p) => m + p.tricks, 0);
      for (const p of s.men) assert.ok(w.roomAt(p.x, p.z) !== '', `${p.x}/${p.z}`);
    }
    assert.ok(caught > 0, 'somebody was caught'); assert.ok(tricks > 0, 'tricks were used');
  });
});
describe('Hangisi Sahte: the school', () => {
  it('walls stop the eye, doors do not', () => { assert.equal(clear(6, 4, 11, 4), false); assert.equal(clear(SPOT.x, SPOT.z, SPOT.x + 2, SPOT.z), true); });
});

describe('Hangisi Sahte: rules', () => {
  it('is always eight, four hide and four seek', () => {
    for (let seed = 0; seed < 20; seed += 1) { const s = create({}, sim.seats({}, 3), seed); assert.equal(s.men.length, 8); assert.equal(side(s, 0).length, 4); }
    for (const wish of ['hide', 'seek']) for (let seed = 0; seed < 8; seed += 1) { const s = create({ wish }, 8, seed); assert.equal(s.men[0]!.side, wish === 'hide' ? 0 : 1); assert.equal(side(s, 0).length, 4); }
  });
  it('searches for three minutes by default', () => {
    const s = create({}, SEATS, 1);
    until(s, 'hide'); until(s, 'seek');
    assert.equal(s.t, 180 * HZ);
  });
  it('turns into the nearest thing: at once, then after 3, 6 and 9 seconds', () => {
    const { s, h, q } = stage();
    s.men[q]!.x = 30;
    const put = (kind: string) => { s.things = [[901, thing(kind), SPOT.x + 0.9, SPOT.z, 0]]; };
    const kinds = ['chair', 'skeleton', 'carton', 'cone', 'barrel'];
    for (const [n, kind] of kinds.slice(0, 4).entries()) {
      put(kind);
      tap(s, h, BTN.main);
      assert.equal(THINGS[s.men[h]!.form]!.id, kind);
      const wait = (n + 1) * TIME.turn;
      assert.ok(Math.abs(s.men[h]!.cm - (wait - 1)) <= 1, `${n}: ${s.men[h]!.cm}`);
      put(kinds[n + 1]!);
      for (let i = 0; i < wait - 4; i += 1) every(s, i % 9 === 0 ? { [h]: press(BTN.main) } : {});
      assert.equal(THINGS[s.men[h]!.form]!.id, kind, 'too early');
      for (let i = 0; i < 6; i += 1) every(s);
    }
  });
  it('walks as a thing, slower than on foot, and never turns into nothing', () => {
    const { s, h, q } = stage();
    s.men[q]!.x = 30;
    tap(s, h, BTN.main);
    assert.equal(s.men[h]!.form, -1);
    assert.equal(s.men[h]!.cm, 0, 'a press beside nothing costs nothing');
    s.things = [[901, thing('carton'), SPOT.x + 0.8, SPOT.z, 0]];
    tap(s, h, BTN.main);
    const x = s.men[h]!.x;
    for (let i = 0; i < 30; i += 1) every(s, { [h]: [-100, 0, 0] });
    const way = x - s.men[h]!.x;
    assert.ok(way > 1 && way < 1.9, String(way));
    assert.equal(s.men[h]!.form, thing('carton'));
  });
  it('a touch brings the person out, who can run; the second one catches; the dead watch', () => {
    const { s, h, q } = stage();
    s.things = [[901, thing('carton'), SPOT.x + 0.8, SPOT.z, 0]];
    tap(s, h, BTN.main);
    s.things = [];
    s.men[q]!.x = s.men[h]!.x;
    tap(s, q, BTN.main);
    assert.equal(s.men[h]!.form, -1);
    assert.equal(s.men[h]!.dead, 0);
    assert.ok(s.men[h]!.flee > 0 && s.men[h]!.safe > 0);
    tap(s, q, BTN.main);
    assert.equal(s.men[h]!.dead, 0, 'a head start');
    for (let i = 0; i < TIME.safe + TIME.swing; i += 1) every(s);
    Object.assign(s.men[q]!, { x: s.men[h]!.x, z: s.men[h]!.z + 0.8, r: Math.PI, a: Math.PI, vx: 0, vz: 0 });
    tap(s, q, BTN.main);
    assert.equal(s.men[h]!.dead, 1);
    assert.equal(s.men[q]!.caught, 1);
    const v = view(s, h);
    assert.equal(v.own, null);
    const friend = watched(v, 0);
    assert.equal(v.side[friend], 0);
    assert.notEqual(watched(v, 1), friend);
    assert.equal(watched(v, 3), friend, 'three friends go round');
  });
  it('the hand follows the look: what is behind the back is not touched, what is looked at is copied', () => {
    const { s, h, q } = stage();
    s.men[h]!.x = 3;
    s.things = [[901, thing('carton'), SPOT.x, SPOT.z + 1.8, 0]];
    tap(s, q, BTN.main);
    assert.ok(!s.ev.some(({ e }) => e[1] === 'tap'), 'behind the back');
    for (let i = 0; i < TIME.swing; i += 1) every(s);
    Object.assign(s.men[q]!, { x: SPOT.x, z: SPOT.z + 0.9, vx: 0, vz: 0 });
    every(s, { [q]: [0, 0, 0, 0] });
    every(s, { [q]: [0, 0, BTN.main, 0] });
    assert.ok(s.ev.some(({ e }) => e[1] === 'tap'), 'turned round');
    const b = stage();
    b.s.men[b.q]!.x = 30;
    b.s.things = [[901, thing('carton'), SPOT.x + 0.9, SPOT.z, 0], [902, thing('cone'), SPOT.x - 0.9, SPOT.z, 0]];
    every(b.s, { [b.h]: [0, 0, 0, 270] });
    every(b.s, { [b.h]: [0, 0, BTN.main, 270] });
    assert.equal(THINGS[b.s.men[b.h]!.form]!.id, 'cone');
  });
  it('a thing turns while a button is held', () => {
    const { s, h, q } = stage();
    s.men[q]!.x = 30;
    s.things = [[901, thing('carton'), SPOT.x + 0.8, SPOT.z, 0]];
    tap(s, h, BTN.main);
    const r0 = s.men[h]!.r;
    for (let i = 0; i < 15; i += 1) every(s, { [h]: press(BTN.right) });
    const turned = s.men[h]!.r - r0;
    assert.ok(Math.abs(turned) > 1 && Math.abs(turned) < 1.6, String(turned));
    for (let i = 0; i < 15; i += 1) every(s, { [h]: press(BTN.left) });
    assert.ok(Math.abs(Math.sin(s.men[h]!.r - r0)) < 0.01);
  });
  it('a real thing costs a seeker nothing', () => {
    const { s, h, q } = stage();
    s.men[h]!.x = 3;
    s.things = [[901, thing('carton'), SPOT.x, SPOT.z, 0]];
    const before = { ...s.men[q]! };
    tap(s, q, BTN.main);
    assert.ok(s.ev.some(({ e }) => e[1] === 'tap' && e[5] === 901));
    for (let i = 0; i < TIME.swing; i += 1) every(s);
    assert.equal(s.men[q]!.stun, 0);
    assert.equal(s.men[q]!.cm, 0);
    assert.equal(s.men[q]!.found, before.found);
  });
  it('the counter-attack dazes: at once, then after 10, 20 and 30 seconds', () => {
    const { s, h, q } = stage({ minutes: 5 });
    for (let n = 1; n <= 3; n += 1) {
      Object.assign(s.men[q]!, { x: SPOT.x, z: SPOT.z + 1.2, awake: 0, stun: 0 });
      Object.assign(s.men[h]!, SPOT);
      tap(s, h, BTN.strike);
      assert.ok(s.men[q]!.stun > 0, `strike ${n}`);
      assert.ok(Math.abs(s.men[h]!.cs - (n * TIME.strike - 1)) <= 1);
      const was = s.men[q]!.x;
      for (let i = 0; i < 20; i += 1) every(s, { [q]: [100, 0, BTN.main] });
      assert.ok(Math.abs(s.men[q]!.x - was) < 0.3, 'who is dazed stands still');
      Object.assign(s.men[q]!, { stun: 0, awake: 0, x: SPOT.x, z: SPOT.z + 1.2 });
      tap(s, h, BTN.strike);
      assert.equal(s.men[q]!.stun, 0, 'not yet');
      for (let i = 0; i < n * TIME.strike; i += 1) every(s);
    }
    Object.assign(s.men[q]!, { x: 30 });
    const free0 = s.men[h]!.cs;
    tap(s, h, BTN.strike);
    assert.equal(s.men[h]!.cs, free0, 'nobody near: the attack is kept');
  });
  it('the radar shows the other side once a minute, that of the seekers after a minute', () => {
    const { s, h, q } = stage();
    assert.ok(s.men[q]!.cr > TIME.radar - 5);
    tap(s, q, BTN.radar);
    assert.equal(view(s, q).red.length, 0);
    tap(s, h, BTN.radar);
    assert.deepEqual(view(s, h).red.map((r) => r[0]).sort(), side(s, 1));
    assert.equal(view(s, side(s, 0)[1]!).red.length, 0, 'only who pressed');
    for (let i = 0; i < TIME.look; i += 1) every(s);
    assert.equal(view(s, h).red.length, 0);
    tap(s, h, BTN.radar);
    assert.equal(view(s, h).red.length, 0, 'once a minute');
    for (let i = 0; i < TIME.radar - TIME.look; i += 1) every(s);
    tap(s, q, BTN.radar);
    assert.deepEqual(view(s, q).red.map((r) => r[0]).sort(), side(s, 0));
    const none = create({ radar: 'off' }, SEATS, 3);
    until(none, 'seek');
    tap(none, side(none, 0)[0]!, BTN.radar);
    assert.equal(view(none, side(none, 0)[0]!).red.length, 0);
  });
  it('the hiders win with one left, the seekers when all are caught', () => {
    const a = stage({ minutes: 1 }).s;
    for (const i of side(a, 0).slice(1)) a.men[i]!.dead = 1;
    until(a, 'end', 61 * HZ);
    assert.equal(a.sheet[0]!.won, 0);
    assert.deepEqual(a.won, side(a, 0));
    const b = stage().s;
    for (const i of side(b, 0)) b.men[i]!.dead = 1;
    every(b);
    assert.equal(b.sheet[0]!.won, 1);
    until(b, 'over');
    const r = sim.result(b);
    assert.deepEqual(r.side, side(b, 1));
    assert.ok(r.side!.every((i) => r.score[i]! >= POINTS.win));
    assert.ok(r.side!.includes(r.won));
  });
  it('two halves: the teams change places and both count', () => {
    const { s } = stage({ minutes: 1, halves: 2 });
    const first = side(s, 0);
    for (const i of first) s.men[i]!.dead = 1;
    every(s);
    assert.equal(s.ph, 'swap');
    until(s, 'meet'); until(s, 'hide');
    assert.deepEqual(side(s, 1), first);
    assert.ok(s.men.every((p) => p.dead === 0 && p.cm === 0 && p.cs === 0));
    until(s, 'end', 120 * HZ);
    assert.deepEqual(s.won, side(s, 0), 'nobody of the second team was caught');
  });
});

describe('Hangisi Sahte: tricks', () => {
  const as = (kind: string, tr: 0 | 1 | 2) => { const q = stage(); q.s.things = [[901, thing(kind), SPOT.x + 0.8, SPOT.z, 0]]; tap(q.s, q.h, BTN.main); q.s.things = []; q.s.men[q.h]!.tr = tr; return q; };
  it('a copy walks ahead; whoever touches it is fooled and it is gone', () => {
    const { s, h, q } = as('carton', 0);
    Object.assign(s.men[q]!, { x: 30, z: 20 });
    tap(s, h, BTN.trick);
    assert.equal(s.copies.length, 1);
    for (let i = 0; i < TIME.walk; i += 1) every(s);
    const c = s.copies[0]!;
    assert.ok(Math.hypot(c.x - s.men[h]!.x, c.z - s.men[h]!.z) > 1);
    const seen = view(s, q); assert.ok(!JSON.stringify(seen).includes('"copies"'), 'a phone is never told what a copy is');
    Object.assign(s.men[q]!, { x: c.x, z: c.z + 0.9, r: Math.PI, a: Math.PI, vx: 0, vz: 0 });
    tap(s, q, BTN.main);
    assert.equal(s.copies.length, 0);
    assert.ok(s.ev.some(({ e }) => e[1] === 'fooled'));
    assert.ok(s.men[h]!.ct > 0, 'the trick waits');
  });
  it('who stands stiff feels like a real thing once, cannot move and is not on the radar', () => {
    const { s, h, q } = as('carton', 1);
    Object.assign(s.men[q]!, { x: SPOT.x, z: SPOT.z + 0.9, r: Math.PI, a: Math.PI });
    tap(s, h, BTN.trick);
    assert.ok(s.men[h]!.stiff > 0);
    const x = s.men[h]!.x;
    for (let i = 0; i < 10; i += 1) every(s, { [h]: [100, 0, 0] });
    assert.ok(Math.abs(s.men[h]!.x - x) < 0.05);
    s.men[q]!.look = 30;
    assert.ok(!view(s, q).red.some((r) => r[0] === h));
    tap(s, q, BTN.main);
    assert.equal(s.men[h]!.form, thing('carton'), 'not given away');
    for (let i = 0; i < TIME.swing; i += 1) every(s);
    tap(s, q, BTN.main);
    assert.equal(s.men[h]!.form, -1, 'the second touch does');
  });
  it('powder shows the steps of a false thing, the bell never proves anything, the camera calls', () => {
    const a = as('carton', 0);
    Object.assign(a.s.men[a.q]!, { x: SPOT.x, z: SPOT.z + 2, r: Math.PI, a: Math.PI, tr: 0, ct: 0 });
    tap(a.s, a.q, BTN.trick);
    assert.equal(a.s.dust.length, 1);
    for (let i = 0; i < 20; i += 1) every(a.s, { [a.h]: [i % 20 < 10 ? 60 : -60, 0, 0] });
    assert.ok(a.s.ev.some(({ e }) => e[1] === 'print'));
    const b = as('carton', 0);
    b.s.things = [[905, thing('cone'), SPOT.x + 1.5, SPOT.z, 0], [906, thing('cone'), SPOT.x - 1.5, SPOT.z, 0]];
    Object.assign(b.s.men[b.q]!, { tr: 1, ct: 0 });
    tap(b.s, b.q, BTN.trick);
    assert.equal(b.s.ev.filter(({ e }) => e[1] === 'shiver').length, 3, 'one false, two real');
    const c = as('carton', 0);
    Object.assign(c.s.men[c.q]!, { tr: 2, ct: 0, r: Math.PI, a: Math.PI });
    tap(c.s, c.q, BTN.trick);
    for (let i = 0; i < 90; i += 1) every(c.s, { [c.h]: [i % 20 < 10 ? 60 : -60, 0, 0] });
    assert.ok(c.s.ev.some(({ e }) => e[1] === 'alarm'));
  });
});

describe('Hangisi Sahte: what a phone is told', () => {
  it('a seeker never learns which thing is false', () => {
    const { s, h, q } = stage();
    s.things = [[901, thing('carton'), SPOT.x + 0.8, SPOT.z, 0], [33, thing('carton'), SPOT.x - 1.2, SPOT.z, 0]];
    tap(s, h, BTN.main);
    const v = view(s, q);
    const text = JSON.stringify(v);
    assert.equal(v.men[h], null);
    assert.equal(v.things.length, 3, 'three cartons, one of them walks');
    assert.ok(v.things.every((t) => t.length === 5));
    assert.deepEqual(v.things.map((t) => t[0]), [...v.things.map((t) => t[0])].sort((a, b) => a - b), 'sorted by numbers that say nothing');
    assert.ok(!/"id"|"turns"|"cm":\d+.*"cm"/.test(text));
    const id = s.men[h]!.id;
    s.men[h]!.cm = 0;
    s.things.push([500, thing('cone'), s.men[h]!.x, s.men[h]!.z + 0.6, 0]);
    tap(s, h, BTN.main);
    assert.notEqual(s.men[h]!.id, id, 'a new number for every disguise');
  });
  it('what is behind a wall is not told, and while the others hide only real things of one room', () => {
    const s = create({}, SEATS, 5);
    until(s, 'hide');
    const q = side(s, 1)[0]!;
    const real = new Set(s.things.map((t) => `${t[1]}:${t[2]}:${t[3]}`));
    const rooms = new Set<number>();
    while (s.ph === 'hide') {
      const v = view(s, q);
      rooms.add(v.tour);
      assert.ok(v.tour >= 0 && v.things.every((t) => t[0] < 0 && real.has(`${t[1]}:${t[2]}:${t[3]}`) && roomAt(t[2], t[3]) === ROOMS[v.tour]!.id));
      assert.ok(side(s, 0).every((i) => v.men[i] === null && view(s, i).tour === -1));
      if (s.t === 2) break;
      step(s, []);
    }
    assert.equal(rooms.size, 4);
    assert.ok(side(s, 0).every((i) => view(s, q).men[i] === null));
    until(s, 'seek');
    const all = s.things.length;
    const told = listed(s, q);
    assert.ok(told.length < all && told.every((t) => sees(s, q, t[2], t[3], 0.6)));
    const h = side(s, 0)[0]!;
    assert.equal(view(s, h).things.length, all, 'who hides knows every real thing');
  });
  it('who is out rattles a real thing near a seeker, far from the friends, and waits before the next', () => {
    let rattled = 0;
    for (let seed = 1; seed < 12; seed += 1) {
      const s = create({}, SEATS, seed);
      until(s, 'seek');
      const [h, friend] = side(s, 0);
      s.men[h!]!.dead = 1;
      const press = () => step(s, Array.from({ length: SEATS }, (_, i) => [0, 0, i === h ? BTN.main : 0]));
      press();
      const e = s.ev.find((x) => x.e[1] === 'rattle')?.e;
      if (!e) continue;
      rattled += 1;
      assert.ok(s.things.some((t) => t[0] === e[5]));
      assert.ok(Math.hypot(s.men[friend!]!.x - e[3], s.men[friend!]!.z - e[4]) > 4);
      assert.ok(view(s, side(s, 1)[0]!).ev.some((x) => x[1] === 'rattle'));
      assert.ok(view(s, h!).prank > 0);
      step(s, []); press();
      assert.equal(s.ev.filter((x) => x.e[1] === 'rattle').length, 1);
    }
    assert.ok(rattled > 3);
  });
  it('pictures shrink to what changed and come out whole', () => {
    const s = create({}, SEATS, 9);
    const seat = side(s, 1)[0]!;
    let last = JSON.parse(JSON.stringify(view(s, seat)));
    let before = last;
    let [small, big] = [0, 0];
    for (let i = 0; i < 40 * HZ; i += 1) {
      step(s, Array.from({ length: SEATS }, (_, n) => sim.bot(s, n, 'medium', (mem[n] ??= {}), rand)));
      if (i % 2) continue;
      const now = JSON.parse(JSON.stringify(view(s, seat)));
      const wire = JSON.stringify(thin(now, before, sim.rows!));
      small += wire.length; big += JSON.stringify(now).length;
      last = whole(JSON.parse(wire), last);
      // on the line every number is rounded to a thousandth, and what is the same after that is not sent
      const sorted = (v: { things: [number][] }) => JSON.parse(JSON.stringify({ ...v, things: [...v.things].sort((a, b) => a[0] - b[0]) }, (_, x: unknown) => (typeof x === 'number' ? Math.round(x * 1e3) / 1e3 : x)));
      assert.deepEqual(sorted(last), sorted(now));
      before = now;
    }
    assert.ok(small < big * 0.45, `${small} of ${big}`);
  });
});
const mem: Record<number, Record<string, number>> = {};
let seed = 11;
const rand = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

describe('Hangisi Sahte: on the line', () => {
  it('a phone and the server agree, also when pictures are left out', () => {
    const now = 1000;
    const m = new PartyMatch(sim, { bots: 'easy' }, ['a', 'b'], 4, now, rand);
    const lines: (PartyLine<State, ReturnType<typeof view>> | null)[] = [null, null];
    let n = 0;
    const send = (i: number) => (text: string) => {
      const msg = JSON.parse(text) as { t: string; s?: ReturnType<typeof view>; a?: number };
      if (msg.t !== 's' || !msg.s) return true;
      n += 1;
      if (i === 0 && n % 7 === 3) return false;
      if (!lines[i]) lines[i] = new PartyLine(sim, msg.s, i); else lines[i]!.correct(msg.s, msg.a ?? 0);
      return true;
    };
    m.join('a', 'girl', send(0), now); m.join('b', 'boy', send(1), now);
    let t = now;
    for (let i = 0; i < 40 * PARTY_HZ; i += 1) { t += 1000 / PARTY_HZ; m.tick(t); }
    for (const i of [0, 1]) {
      const got = lines[i]!.sure;
      const want = JSON.parse(JSON.stringify(sim.view(m.state, i)));
      assert.ok(want.k - got.k <= 3);
      assert.deepEqual(got.side, want.side);
      assert.ok(got.things.length > 0 || want.side[i] === 1);
      assert.equal(new Set(got.things.map((x) => x[0])).size, got.things.length);
    }
    assert.equal(m.state.men[0]!.girl, 1);
    assert.equal(m.state.men[1]!.girl, 0);
  });
  it('refuses inputs that are no inputs', () => { for (const bad of [null, [1, 2], [0, 0, 99], [101, 0, 0], [0.5, 0, 0], [0, 0, 0, 360], [0, 0, 0, -1], [0, 0, 0, 1.5], [0, 0, 0, 0, 3], [0, 0, 0, 0, 0, 0], 'x']) assert.equal(sim.clean(bad), null); assert.deepEqual(sim.clean([100, -100, 15]), [100, -100, 15]); assert.deepEqual(sim.clean([0, 0, 31, 359]), [0, 0, 31, 359]); });
  it('the words around the picture say how long each button waits', () => {
    const { s, h, q } = stage();
    s.things = [[901, thing('carton'), SPOT.x + 0.8, SPOT.z, 0]];
    assert.equal(digest(view(s, h)).own!.can, true);
    assert.equal(digest(view(s, h)).own!.strikes, true);
    tap(s, h, BTN.main);
    assert.equal(digest(view(s, h)).own!.main, 3);
    assert.equal(digest(view(s, q)).own!.radar, 60);
    assert.equal(digest(view(s, q)).alive, 4);
  });
  it('has the settings of its manifest', () => assert.deepEqual(hideseekDefinition.settings.map((x) => x.key), ['map', 'minutes', 'halves', 'hide', 'things', 'radar', 'bots']));
});
