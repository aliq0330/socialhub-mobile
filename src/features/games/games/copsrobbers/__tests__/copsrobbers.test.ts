import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { Input } from '../../../kit/arena/types.ts';
import { copsrobbersEngine } from '../engine/engine.ts';
import { LINKS, reachable, toward, way } from '../engine/nav.ts';
import { BAG, BTN, GEM_WORTH, HZ, JEWEL, M, SEATS, SEIZED, TIME, copsrobbersSim, create, drive, holeAt, step, view, wireAt, type State } from '../engine/sim.ts';
import { AIRS, DAYS, skyOf } from '../engine/sky.ts';
import { coarse, digest, hintOf } from '../view/hud.ts';
import { DEN, EDGE, FIZZ, GEM, HOLES, HOUSES, JAIL, JAIL_DOOR, PLACES, ROOF, START, WIRES, floorAt, free, inDen } from '../engine/town.ts';
import { LAP, TRUCK, beside, park, placeOf, roll, stands } from '../engine/truck.ts';

let seed = 5;
const rand = (): number => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
const REST: Input = [0, 0, 0];
const at = (x: number, z: number, y = 0) => ({ x, z, y });
/** A match in play with seat 0 a thief and seat 1 a policeman, everybody else far away from what is tested. */
function ready(settings: Record<string, string | number> = {}, people = 2): State {
  const s = create({ day: 'noon', weather: 'clear', wish: 'thief', extras: 'off', ...settings }, SEATS, 3, people);
  for (let i = 0; i < TIME.meet + TIME.head + 2; i += 1) step(s, []);
  assert.equal(s.ph, 'play');
  s.men.forEach((p, i) => { if (i > 1) { p.x = p.side === 0 ? DEN.x + 1 + i * 0.3 : 24; p.z = p.side === 0 ? 0.3 : -8 + i; } });
  s.ev = [];
  return s;
}
const put = (s: State, seat: number, x: number, z: number, y = 0): void => { Object.assign(s.men[seat]!, { x, z, y, vx: 0, vz: 0, vy: 0, g: 1 }); };
/** Beside the truck, `off` metres from its middle to the side. */
const atTruck = (s: State, seat: number, off = 1.6): void => { const [x, z, r] = placeOf(s.van.at); put(s, seat, x + Math.cos(r) * off, z - Math.sin(r) * off); };
const run = (s: State, n: number, inputs: readonly Input[] = []): void => { for (let i = 0; i < n; i += 1) step(s, inputs); };
const kinds = (s: State): string[] => s.ev.map((e) => e[1]);

describe('the neighbourhood', () => {
  it('has free ground at every place that matters', () => {
    for (const p of [...PLACES, GEM, JAIL_DOOR]) assert.ok(free(p.x, p.z, 0), JSON.stringify(p));
    for (const [x, z] of [...START.thieves, ...START.cops, ...HOLES]) assert.ok(free(x, z, 0) || inDen(x, z), `${x},${z}`);
    for (const [x, z, y] of FIZZ) assert.ok(free(x, z, y), `${x},${z},${y}`);
  });
  it('lets one walk from the depot to every place, roof and back', () => {
    const den = at(DEN.x + 4, DEN.z);
    const goals = [...PLACES.map((p) => at(p.x, p.z)), at(GEM.x, GEM.z), at(JAIL_DOOR.x, JAIL_DOOR.z), ...FIZZ.map(([x, z, y]) => at(x, z, y)), ...WIRES.map((w) => at(w.a[0], w.a[1], w.a[2]))];
    for (const g of goals) { assert.ok(reachable(den, g), `there ${JSON.stringify(g)}`); assert.ok(reachable(g, den), `back ${JSON.stringify(g)}`); assert.ok(toward(den, g)); }
    assert.ok(way(den, at(PLACES[3]!.x, PLACES[3]!.z)) > 10);
    assert.ok(LINKS.some((l) => l.kind === 'jump') && LINKS.some((l) => l.kind === 'drop'));
  });
  it('never lets a body into a wall, whatever it does', () => {
    const s = create({ day: 'noon', weather: 'clear', wish: 'thief' }, SEATS, 3, 2);
    const p = s.men[0]!;
    for (let run = 0; run < 60; run += 1) {
      do { p.x = (rand() * 2 - 1) * (EDGE.x - 1); p.z = (rand() * 2 - 1) * (EDGE.z - 1); } while (!free(p.x, p.z, 0));
      Object.assign(p, { y: 0, vx: 0, vz: 0, vy: 0, g: 1, wire: -1, hole: 0, b: 0 });
      for (let k = 0; k < 240; k += 1) {
        const a = Math.floor(k / 30) * 1.7 + run;
        drive(p, [Math.round(Math.sin(a) * 100), Math.round(Math.cos(a) * 100), (k % 60 === 0 ? BTN.jump : 0) | (k % 80 === 7 ? BTN.main : 0) | BTN.run], false, run % 2 === 0, []);
        const h = HOUSES.find((q) => p.x > q.x0 + 0.05 && p.x < q.x1 - 0.05 && p.z > q.z0 + 0.05 && p.z < q.z1 - 0.05 && p.y < (q.top ?? ROOF) - 0.7);
        assert.ok(!h, `${p.x},${p.z},${p.y} in ${h?.id}`);
        assert.ok(p.y > -0.01);
      }
    }
  });
  it('stands on flat roofs', () => { const h = HOUSES.find((q) => q.top === ROOF)!; assert.equal(floorAt((h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2, ROOF), ROOF); });
});

describe('hour and weather', () => {
  it('are the same on every phone, follow the settings, and every one of them comes', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 400; i += 1) { const s = skyOf({}, `match-${i}`); assert.deepEqual(s, skyOf({ day: 'surprise', weather: 'surprise' }, `match-${i}`)); seen.add(`${s.day}${s.air}`); }
    assert.equal(seen.size, DAYS.length * AIRS.length);
    assert.deepEqual(skyOf({ day: 'night', weather: 'snow' }, 'x'), { day: 2, air: 2 });
    const s = create({ match: 'abc' }, SEATS, 77);
    assert.deepEqual({ day: s.day, air: s.air }, skyOf({}, 'abc'));
  });
});

describe('rules', () => {
  it('four against four; people split or stay together', () => {
    for (let n = 1; n <= 8; n += 1) for (const sides of ['split', 'together']) {
      const s = create({ sides }, SEATS, n * 7, n);
      assert.equal(s.men.filter((p) => p.side === 0).length, 4);
      const mine = s.men.slice(0, Math.min(n, 4)).filter((p) => p.side === s.men[0]!.side).length;
      assert.equal(mine, sides === 'together' ? Math.min(n, 4) : Math.ceil(Math.min(n, 4) / 2));
    }
  });
  it('thieves leave before the police', () => {
    const s = create({ wish: 'thief' }, SEATS, 3, 2);
    run(s, TIME.meet);
    assert.equal(s.ph, 'head');
    const [a, b] = [{ ...s.men[0]! }, { ...s.men[1]! }];
    run(s, 40, [[100, 0, 0], [-100, 0, 0]]);
    assert.ok(Math.abs(s.men[0]!.x - a.x) > 2);
    assert.ok(Math.abs(s.men[1]!.x - b.x) < 0.01);
  });
  it('gold is taken in a circle, fills again, and counts in the truck; three fit into a sack', () => {
    const s = ready();
    const p = PLACES[0]!;
    put(s, 0, p.x, p.z);
    run(s, Math.round(p.secs * HZ) + 1);
    assert.equal(s.men[0]!.bag, p.worth);
    assert.ok(kinds(s).includes('alarm'));
    run(s, 60);
    assert.equal(s.men[0]!.bag, p.worth, 'empty for a while');
    s.men[0]!.bag = BAG;
    run(s, TIME.refill);
    assert.equal(s.men[0]!.bag, BAG, 'no more than three');
    put(s, 0, DEN.x - 1, DEN.z);
    run(s, 1);
    assert.equal(s.loot[0], 0, 'the depot takes nothing');
    for (let n = 1; n <= BAG; n += 1) { atTruck(s, 0); run(s, 1); assert.equal(s.loot[0], n, 'one after the other'); atTruck(s, 0); run(s, 1); assert.equal(s.loot[0], n); for (let i = 0; i < TRUCK.gap; i += 1) { put(s, 0, 0, 0); run(s, 1); } }
    assert.equal(s.men[0]!.bag, 0);
    s.t = TIME.last; s.men[0]!.bag = 1; atTruck(s, 0);
    run(s, 1);
    assert.equal(s.loot[0], BAG + 2, 'double at the end');
  });
  it('a dive that hits catches, scatters the gold and leads behind bars; one that misses ends on the ground', () => {
    const s = ready();
    put(s, 0, 0, 0); put(s, 1, 1.6, 0);
    s.men[0]!.bag = 2;
    run(s, 12, [REST, [-100, 0, BTN.main]]);
    assert.ok(s.men[0]!.held > 0);
    assert.equal(s.men[1]!.caught, 1);
    assert.equal(s.drops.length, 2);
    run(s, TIME.held);
    const p = s.men[0]!;
    assert.ok(p.jail > 0 && p.x > JAIL.x0 && p.x < JAIL.x1 && p.z > JAIL.z0 && p.z < JAIL.z1);
    put(s, 1, 10, 0);
    step(s, []);
    step(s, [REST, [100, 0, BTN.main]]);
    run(s, TIME.dive + 2, [REST, [100, 0, 0]]);
    assert.equal(s.men[1]!.m, M.down);
  });
  it('nobody is caught in the depot, but not for long', () => {
    const s = ready();
    put(s, 0, DEN.x + 1, DEN.z); put(s, 1, DEN.x + 5, DEN.z);
    for (let i = 0; i < 90; i += 1) step(s, [REST, [-100, 0, i % 2 ? BTN.main : 0]]);
    assert.equal(s.men[0]!.held + s.men[0]!.jail, 0);
    assert.ok(kinds(s).includes('hide'));
    run(s, TIME.hide);
    for (const i of [2, 4, 6]) put(s, i, 0, 0);
    put(s, 1, DEN.x + 2.4, DEN.z); s.men[1]!.cm = 0; s.men[1]!.down = 0; s.men[1]!.b = 0;
    run(s, 8, [REST, [-100, 0, BTN.main]]);
    assert.ok(s.men[0]!.held > 0);
  });
  it('a friend opens the cage; alone one comes out later', () => {
    const s = ready();
    for (const i of [2, 4]) { s.men[i]!.jail = TIME.jail; put(s, i, 30, 5); }
    put(s, 0, JAIL_DOOR.x, JAIL_DOOR.z); put(s, 1, -10, -16);
    run(s, TIME.free + 1);
    assert.equal(s.men[0]!.freed, 2);
    assert.ok(s.men[2]!.jail === 0 && s.men[2]!.safe > 0);
    s.men[2]!.jail = 5; put(s, 0, 0, 0);
    run(s, 6);
    assert.ok(kinds(s).includes('self'));
  });
  it('the whole gang behind bars costs a part of the loot', () => {
    const s = ready();
    s.loot[0] = 10;
    for (const p of s.men) if (p.side === 0) p.jail = 60;
    step(s, []);
    assert.equal(s.loot[0], 10 - SEIZED);
    assert.equal(s.gangs[0], 1);
    assert.ok(s.men.every((p) => p.jail === 0 && p.rush === 0));
    // an empty truck: the next gold is theirs
    s.loot[0] = 1; s.debt = 0;
    for (const p of s.men) if (p.side === 0) p.jail = 60;
    step(s, []);
    assert.deepEqual([s.loot[0], s.debt], [0, SEIZED - 1]);
    for (let n = 0; n < SEIZED; n += 1) { s.men[0]!.bag = 1; s.men[0]!.toss = 0; atTruck(s, 0); step(s, []); }
    assert.deepEqual([s.loot[0], s.debt], [1, 0]);
  });
  it('the truck keeps to the street, pushes people aside and is where the phone thinks it is', () => {
    for (let m = 0; m < LAP; m += 0.25) {
      const [x, z, r] = placeOf(m);
      for (let a = -TRUCK.long; a <= TRUCK.long + 0.01; a += TRUCK.long / 5) for (const w of [-TRUCK.wide, 0, TRUCK.wide]) {
        const [px, pz] = [x + Math.cos(r) * w + Math.sin(r) * a, z - Math.sin(r) * w + Math.cos(r) * a];
        assert.ok(free(px, pz, 0, 0.02), `${m}: ${px},${pz}`);
      }
    }
    const v = park(0); let rests = 0;
    for (let k = 0; k < TRUCK.round; k += 1) { if (stands(v)) rests += 1; roll(v); }
    assert.equal(rests, TRUCK.stop);
    const s = ready(); s.van.k = TRUCK.stop;
    const [x, z] = placeOf(s.van.at + 3.2);
    put(s, 0, x, z);
    const phone = view(s, 0);
    for (let k = 0; k < 120; k += 1) { step(s, []); copsrobbersSim.predict!(phone, REST); assert.ok(beside(s.van, s.men[0]!.x, s.men[0]!.z) > 0.2, `${k}`); }
    assert.ok(Math.abs(phone.van.at - s.van.at) < 0.01);
    assert.ok(Math.hypot(phone.own!.x - s.men[0]!.x, phone.own!.z - s.men[0]!.z) < 0.02);
  });
  it('police who stay at the truck hear the horn and stand in gas; who leaves in time does not', () => {
    const s = ready();
    const stay = (n: number, input: Input = REST): void => { for (let i = 0; i < n; i += 1) { atTruck(s, 1, 3); step(s, [REST, input]); } };
    stay(TRUCK.warn + 1);
    assert.ok(s.van.horn > 0 && kinds(s).includes('horn'));
    stay(TRUCK.horn);
    assert.ok(s.van.fog > 0 && kinds(s).includes('gas'));
    stay(1, [100, 0, BTN.main]);
    assert.equal(s.men[1]!.slow, 3);
    assert.equal(s.men[1]!.dive, 0, 'no diving in the gas');
    stay(TRUCK.fog - TRUCK.choke / 2);
    assert.equal(s.men[1]!.slow, 3, 'as long as it hangs there');
    put(s, 1, 0, 0); run(s, TRUCK.choke + 2);
    assert.equal(s.men[1]!.slow, 0);
    s.van.rest = 0;
    stay(TRUCK.warn + 1);
    assert.ok(s.van.horn > 0);
    for (let i = 0; i < TRUCK.horn + 2; i += 1) { put(s, 1, 0, 0); step(s, []); }
    assert.ok(s.van.fog > 0);
    assert.equal(s.men[1]!.slow, 0);
  });
  it('whoever waits at a door gets slow; whistle marks, smoke slows', () => {
    const s = ready();
    put(s, 0, -10, 0); put(s, 1, JAIL_DOOR.x - 3, JAIL_DOOR.z); s.men[2]!.jail = TIME.jail; put(s, 2, 30, 5);
    run(s, TIME.camp + 1);
    assert.equal(s.men[1]!.slow, 2);
    put(s, 1, 0, 0); put(s, 0, 6, 0);
    run(s, TIME.camp * 2);
    step(s, [REST, [0, 0, BTN.use]]);
    assert.ok(s.men[0]!.mark > 0);
    step(s, [[0, 0, BTN.use], REST]);
    put(s, 1, 6, 0);
    step(s, []);
    assert.equal(s.men[1]!.slow, 1);
  });
  it('wires and the drain lead where they should; only thieves fit through the drain', () => {
    const s = ready();
    WIRES.forEach((w, i) => {
      put(s, 0, w.a[0], w.a[1], w.a[2]); s.men[0]!.b = 0;
      assert.equal(wireAt(s.men[0]!), i);
      step(s, [[0, 0, BTN.jump]]);
      assert.equal(s.men[0]!.m, M.wire);
      for (let k = 0; k < 400 && s.men[0]!.m === M.wire; k += 1) step(s, []);
      assert.ok(Math.hypot(s.men[0]!.x - w.b[0], s.men[0]!.z - w.b[1]) < 1.2, `wire ${i}`);
      run(s, 60);
      assert.equal(s.men[0]!.g, 1);
    });
    put(s, 0, HOLES[0]![0], HOLES[0]![1]); s.men[0]!.b = 0;
    assert.equal(holeAt(s.men[0]!), 0);
    step(s, [[0, 0, BTN.jump]]); run(s, TIME.hole + 1);
    assert.ok(Math.hypot(s.men[0]!.x - HOLES[1]![0], s.men[0]!.z - HOLES[1]![1]) < 0.5);
    put(s, 1, HOLES[0]![0], HOLES[0]![1]);
    step(s, [REST, [0, 0, BTN.jump]]);
    assert.notEqual(s.men[1]!.m, M.hole);
  });
  it('nothing special happens while the thieves have their head start', () => {
    const s = create({ wish: 'thief' }, SEATS, 3, 2);
    run(s, TIME.meet + 30);
    assert.equal(s.ph, 'head');
    s.men[0]!.bag = 1; atTruck(s, 0);
    run(s, 2);
    assert.equal(s.gem, 0);
    assert.equal(s.loot[0], 1);
  });
  it('the jewel comes in the second part of a half and is worth three', () => {
    const s = ready({ extras: 'on' });
    s.t = Math.floor(s.play * (1 - TIME.gem));
    put(s, 0, GEM.x, GEM.z); put(s, 1, 20, 17);
    run(s, TIME.gemSecs + 4);
    assert.equal(s.men[0]!.gem, 1);
    atTruck(s, 0);
    run(s, 1);
    assert.equal(s.loot[0], GEM_WORTH);
  });
  it('sides change; more gold wins; a draw is settled in the square', () => {
    const play = (first: number, second: number): State => {
      const s = ready();
      const side = s.men[0]!.side;
      s.loot[0] = first; s.t = 1; step(s, []);
      assert.equal(s.ph, 'swap');
      run(s, TIME.swap + TIME.meet + TIME.head + 1);
      assert.equal(s.ph, 'play');
      assert.notEqual(s.men[0]!.side, side);
      s.loot[1] = second; s.t = 1; step(s, []);
      return s;
    };
    const won = play(5, 3);
    assert.equal(won.ph, 'end');
    assert.deepEqual(won.won, won.thieves[0]);
    const lost = play(2, 3);
    assert.deepEqual(lost.won, lost.thieves[1]);
    const even = play(4, 4);
    assert.equal(even.ph, 'swap');
    run(even, TIME.swap + TIME.meet + 2);
    assert.equal(even.ph, 'play', 'nobody goes first');
    assert.equal(even.half, 3);
    assert.ok(even.drops.some((d) => d[4] === JEWEL));
    const thieves = even.thieves[2]!;
    const seat = thieves[0]!;
    even.men[seat]!.gem = 1; atTruck(even, seat);
    step(even, []);
    assert.equal(even.ph, 'end');
    assert.deepEqual(even.won, thieves);
  });
});

describe('phone and server', () => {
  it('a phone that runs ahead with the same rules arrives where the server does', () => {
    const s = ready({ weather: 'rain' });
    put(s, 0, -4, 0); put(s, 1, 24, 14);
    const v = view(s, 0);
    let k = 0;
    const input = (): Input => [Math.round(Math.sin(k / 17) * 100), Math.round(Math.cos(k / 23) * 100), (k % 50 < 25 ? BTN.run : 0) | (k % 41 === 0 ? BTN.jump : 0) | (k % 97 === 0 ? BTN.main : 0)];
    for (; k < 240; k += 1) { const i = input(); step(s, [i]); copsrobbersSim.predict!(v, i); }
    assert.ok(s.men[0]!.jail === 0);
    assert.ok(Math.hypot(v.own!.x - s.men[0]!.x, v.own!.z - s.men[0]!.z) < 0.02, `${v.own!.x},${v.own!.z} / ${s.men[0]!.x},${s.men[0]!.z}`);
  });
  it('takes only whole, bounded inputs', () => {
    for (const bad of [null, [1, 2], [1, 2, 3, 4], [101, 0, 0], [0, 0.5, 0], [0, 0, 16], [0, 0, -1], ['1', 0, 0], [NaN, 0, 0]]) assert.equal(copsrobbersSim.clean(bad), null);
    assert.deepEqual(copsrobbersSim.clean([100, -100, 15]), [100, -100, 15]);
  });
  it('a view is small, survives JSON and says nothing that only the server should know', () => {
    const s = ready();
    const v = view(s, 0);
    assert.deepEqual(JSON.parse(JSON.stringify(v)), v);
    assert.ok(JSON.stringify(v).length < 3600, `${JSON.stringify(v).length}`);
    assert.ok(!('rng' in v));
  });
});

describe('the computer', () => {
  it('plays whole matches: gold, arrests, open cages, a winner; the booking takes it', () => {
    let [gold, caught, freed] = [0, 0, 0];
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const s = create({ minutes: 2, match: level }, SEATS, 9, 1);
      const memories = s.men.map(() => ({}));
      for (let n = 0; n < 20000 && s.ph !== 'over'; n += 1) step(s, s.men.map((_, i) => copsrobbersSim.bot(s, i, level, memories[i]!, rand)));
      assert.equal(s.ph, 'over', level);
      for (const p of s.men) { gold += p.gold; caught += p.caught; freed += p.freed; assert.ok(Number.isFinite(p.x + p.y + p.z)); }
      const r = copsrobbersSim.result(s);
      assert.equal(r.score.length, SEATS);
      assert.equal((r.side ?? []).length, 4);
    }
    assert.ok(gold > 12 && caught > 5, `${gold} ${caught} ${freed}`);
  });
  it('knows the same ways whether a distance is asked for piece by piece or the whole town was worked out before', async () => {
    // two copies of the module: each keeps its own fields
    const load = (name: string) => import(`../engine/nav.ts?${name}`) as Promise<typeof import('../engine/nav.ts')>;
    const [lazy, whole] = [await load('lazy'), await load('whole')];
    const spots = [...PLACES, JAIL_DOOR].map((p) => at(p.x, p.z)).concat([at(DEN.x - 1, DEN.z), at(-8.8, -10, ROOF), at(9.4, -10, ROOF)]);
    let pieces = 0;
    for (const _ of whole.warmWays(spots)) pieces += 1;
    assert.equal(pieces, spots.length + 1);
    for (let n = 0; n < 4000; n += 1) {
      const from = at((rand() - 0.5) * 54, (rand() - 0.5) * 32, rand() < 0.3 ? ROOF : 0);
      const to = spots[Math.floor(rand() * spots.length)]!;
      assert.equal(lazy.way(from, to), whole.way(from, to));
      assert.deepEqual(lazy.toward(from, to), whole.toward(from, to));
    }
  });
  it('does not think with all heads in the same step', () => {
    const s = ready({}, 1);
    const memories = s.men.map((): Record<string, number> => ({}));
    s.men.forEach((_, i) => copsrobbersSim.bot(s, i, 'hard', memories[i]!, rand));
    assert.ok(new Set(memories.map((m) => m.plan)).size >= 4);
  });
  it('is booked under its own name', () => { assert.equal(copsrobbersEngine.id, 'copsrobbers'); });
});

describe('the display', () => {
  it('draws the view again only for what the view itself shows', () => {
    const s = ready();
    const a = structuredClone(digest(view(s, 0)));
    s.men[0]!.wind = 3; s.men[0]!.cs = 40; s.men[0]!.cm = 9;
    run(s, HZ);
    const b = digest(view(s, 0));
    assert.notDeepEqual(b, a);
    assert.deepEqual(coarse(b), coarse(a));
    s.loot[0] = 4;
    assert.notDeepEqual(coarse(digest(view(s, 0))), coarse(a));
  });
  it('says what to do', () => {
    const s = ready();
    assert.equal(hintOf(null), null);
    assert.equal(hintOf(digest(view(s, 0))), 'hintThief');
    s.men[0]!.bag = 1;
    assert.equal(hintOf(digest(view(s, 0))), 'hintHome');
    s.men[0]!.bag = BAG;
    assert.equal(hintOf(digest(view(s, 0))), 'hintFull');
    s.men[0]!.jail = 60;
    assert.equal(hintOf(digest(view(s, 0))), 'hintJail');
  });
});
