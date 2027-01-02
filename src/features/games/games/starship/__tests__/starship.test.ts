import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PartyLine, PartyMatch } from '../../../kit/arena/party.ts';
import { readResult } from '../../../kit/arena/referee.ts';
import type { Input } from '../../../kit/arena/types.ts';
import { PLACE_IDS, worldAt } from '../engine/places.ts';
import { JOB_KINDS } from '../engine/world.ts';
import { newGame, nextTouch, run, touch } from '../engine/jobs.ts';
import { starshipEngine } from '../engine/engine.ts';
import { BTN, REACH, SAY, TIME, starshipSim as sim, talkWord, wordOf, type State } from '../engine/sim.ts';

import { rng } from './help.ts';

const ship = worldAt(0);
const { jobs: JOBS, light: LIGHT_PANEL, table: TABLE, vents: VENTS, ids: ROOM_IDS } = ship;

const still: Input = [0, 0, 0, 0];
let turn = 0;
const tell = (word: number): Input => [0, 0, 0, wordOf(word, (turn += 1))];
/** One step in which seat `n` does `input` and everybody else nothing. */
const one = (s: State, n: number, input: Input): void => sim.step(s, s.men.map((p, i) => (i === n ? input : [0, 0, 0, p.word])));
const wait = (s: State, steps: number): void => { for (let i = 0; i < steps; i += 1) sim.step(s, s.men.map((p) => [0, 0, 0, p.word])); };
/** A match that has begun; seat 1 is the traitor. */
function begun(settings: Record<string, string | number> = {}, seats = 6): State {
  const s = sim.create(settings, seats, 7);
  s.men.forEach((p, i) => { p.role = i === 1 ? 1 : 0; });
  wait(s, TIME.intro + 1);
  assert.equal(s.ph, 'play');
  return s;
}
const put = (s: State, n: number, x: number, z: number): void => { Object.assign(s.men[n]!, { x, z, vx: 0, vz: 0 }); };

describe('starship: the ship', () => {
  it('every place that matters can be walked to, in every place and with any crossing under water', () => {
    PLACE_IDS.forEach((id, n) => {
      const w = worldAt(n);
      const ways = w.ways();
      const [x0, z0] = [w.table.x, w.table.z + 2.2];
      const open: [number, number][] = [];
      for (let x = 0.25; x < w.w; x += 0.5) for (let z = 0.25; z < w.h; z += 0.5) if (w.standable(x, z)) open.push([x, z]);
      for (const a of [...w.jobs, ...w.valves, ...w.vents, w.light, w.monitor]) {
        const best = Math.min(...open.map(([x, z]) => Math.hypot(x - a.x, z - a.z)));
        assert.ok(best < REACH.vent, `${id} ${a.x} ${a.z}: ${best}`);
        assert.ok(ways.length(x0, z0, a.x, a.z) < 70, `${id} ${a.x} ${a.z}`);
        for (let f = 1; f <= (w.floods?.length ?? 0); f += 1) assert.ok(w.ways(f).length(x0, z0, a.x, a.z) < 90, `${id} ${f} ${a.x} ${a.z}`);
      }
      for (const [x, z] of open) assert.ok(ways.length(x, z, x0, z0) < 90, `${id}: nobody gets out of ${x} ${z}`);
      for (const j of [...w.jobs, ...w.valves, w.light, w.monitor]) assert.equal(w.ids[w.roomAt(j.x + Math.sin(j.r) * 0.2, j.z + Math.cos(j.r) * 0.2)], j.room, `${id} ${JSON.stringify(j)}`);
      assert.ok(w.ids.length <= 16 && w.doors.length < 31 && w.vents.length <= 20, 'numbers that fit into the words');
      assert.ok(new Set(w.jobs.map((j) => j.kind)).size >= 11, id);
      for (const r of w.rooms) assert.ok(w.ids.includes(r.id));
      for (const room of w.ids) if (!w.halls.includes(room)) assert.ok(w.doorsOf(w.ids.indexOf(room)) !== 0, `${id} ${room} has a door`);
    });
  });
  it('walls stop bodies and eyes, and a locked door does both', () => {
    const p = { x: 6.9, z: 12 };
    ship.settle(p, 0);
    assert.ok(p.x < 6.6);
    assert.equal(ship.clearLine(6, 12, 8, 12, 0), false);
    assert.equal(ship.clearLine(6, 8, 8, 8, 0), true);
    const shut = ship.doorsOf(ROOM_IDS.indexOf('reactor'));
    assert.equal(ship.clearLine(6, 8, 8, 8, shut), false);
    const q = { x: 7.05, z: 8 };
    ship.settle(q, shut);
    assert.ok(Math.abs(q.x - 7) > 0.3);
    assert.equal(ship.rooms.length, 17);
  });
});

describe('starship: jobs', () => {
  it('each one can be done, only with the right touches', () => {
    for (const kind of JOB_KINDS) {
      const g = newGame(kind, 0, rng(3));
      let k = 0;
      let last = 0;
      for (; k < 2000 && !g.done; k += 1) { const n = nextTouch(g, k); if (n.touch !== undefined && k - last > 11) { last = k; touch(g, n.touch, k); } run(g, k, n.hold === true); }
      assert.equal(g.done, 1, kind);
      if (kind !== 'scan' && kind !== 'fuel') {
        const w = newGame(kind, 0, rng(3));
        touch(w, 63, 1); touch(w, 99, 1); touch(w, -1, 1);
        assert.equal(w.done, 0, kind);
      }
    }
  });
  it('a full tank spills', () => {
    const g = newGame('fuel', 0, rng(1));
    for (let k = 0; k < 101; k += 1) run(g, k, true);
    assert.equal(g.p, 0);
    assert.equal(g.done, 0);
  });
});

describe('starship: playing', () => {
  it('a job is done where it is, and never by a traitor', () => {
    const s = begun();
    for (const n of [0, 1]) {
      const at = s.men[n]!.jobs[0]!.at;
      put(s, n, JOBS[at]!.x + Math.sin(JOBS[at]!.r) * 0.4, JOBS[at]!.z + Math.cos(JOBS[at]!.r) * 0.4);
      one(s, n, tell(SAY.open));
      assert.equal(s.men[n]!.at, at);
      assert.equal(s.men[n]!.game !== null, n === 0);
      one(s, n, [100, 0, 0, s.men[n]!.word]);
      one(s, n, [100, 0, 0, s.men[n]!.word]);
      assert.equal(s.men[n]!.at, -1, 'walking away puts it down');
    }
    put(s, 0, TABLE.x, TABLE.z + 2.2);
    one(s, 0, tell(SAY.open));
    assert.ok(s.men[0]!.at < 0 || JOBS[s.men[0]!.at] !== undefined);
  });
  it('freezing needs the traitor, the time, the reach and a clear line', () => {
    const s = begun();
    put(s, 0, 20, 8); put(s, 1, 20.8, 8);
    one(s, 1, tell(SAY.freeze));
    assert.equal(s.men[0]!.out, 0, 'too early');
    s.men.forEach((p) => { p.cold = 0; });
    one(s, 0, tell(SAY.freeze));
    assert.equal(s.men[1]!.out, 0, 'the crew cannot');
    put(s, 0, 20, 7.5); put(s, 1, 20, 6.5);
    one(s, 1, tell(SAY.freeze));
    assert.equal(s.men[0]!.out, 0, 'through a wall');
    put(s, 0, 20, 8); put(s, 1, 20.8, 8);
    one(s, 1, tell(SAY.freeze));
    assert.equal(s.men[0]!.out, 1);
    assert.ok(s.men[0]!.ice);
    assert.ok(s.men[1]!.cold > 0);
  });
  it('a phone is told only what its player sees', () => {
    const s = begun();
    s.men.forEach((_, i) => put(s, i, 2 + i * 0.1, 8 + i * 0.5));
    put(s, 0, 33, 8.5); put(s, 1, 12, 8); put(s, 2, 12.6, 8); put(s, 3, 13.5, 8);
    s.men[1]!.cold = 0;
    one(s, 1, tell(SAY.freeze));
    const far = sim.view(s, 0);
    assert.equal(far.men[1], null);
    assert.equal(far.ice.length, 0);
    assert.equal(far.out[2], 0, 'does not know that somebody was frozen');
    assert.ok(!far.ev.some((e) => e[1] === 'freeze'));
    assert.equal(far.sides, null);
    assert.ok(!JSON.stringify(far).includes('"role":1'));
    const near = sim.view(s, 3);
    assert.equal(near.ice.length, 1);
    assert.ok(near.ev.some((e) => e[1] === 'freeze' && e[2] === 1), 'a witness');
    put(s, 0, 13, 8);
    assert.ok(!sim.view(s, 0).ev.some((e) => e[1] === 'freeze'), 'who comes later has not seen it');
    assert.equal(sim.view(s, 2).men[0]!.x > 0, true, 'the frozen see everything');
    assert.equal(sim.view(s, 0).men[2], null, 'nobody alive sees a ghost');
    assert.equal(sim.view(s, -1).sides, null, 'a spectator is not told who it is either');
  });
  it('report, talk, vote, pod', () => {
    const s = begun({ talk: 15 });
    put(s, 2, 12.6, 8); put(s, 1, 12, 8); put(s, 3, 13.5, 8);
    s.men[1]!.cold = 0;
    one(s, 1, tell(SAY.freeze));
    one(s, 3, tell(SAY.report));
    assert.equal(s.ph, 'talk');
    assert.deepEqual(s.meet, { by: 3, found: 2, room: ROOM_IDS.indexOf('hall'), ago: 0 });
    assert.equal(sim.view(s, 0).out[2], 1);
    one(s, 3, tell(talkWord('suspect', 1)));
    one(s, 2, tell(talkWord('suspect', 1)));
    assert.equal(s.said.length, 1, 'the frozen are silent');
    wait(s, 15 * 30);
    assert.equal(s.ph, 'vote');
    for (const n of [0, 3, 4]) one(s, n, tell(SAY.vote + 1));
    one(s, 0, tell(SAY.skip));
    assert.equal(s.men[0]!.vote, 1, 'a vote stays');
    assert.equal(sim.view(s, 0).votes, null);
    wait(s, TIME.vote);
    assert.equal(s.leaves, 1);
    assert.deepEqual(sim.view(s, 0).votes?.slice(0, 2), [1, -2]);
    wait(s, TIME.count);
    assert.equal(s.ph, 'eject');
    assert.equal(sim.view(s, 0).reveal, 1);
    wait(s, TIME.eject + TIME.end + 5);
    assert.equal(s.ph, 'over');
    assert.equal(s.won, 0);
    const r = sim.result(s);
    assert.deepEqual(r.side, [0, 2, 3, 4, 5]);
    assert.ok(Math.min(...r.side!.map((i) => r.score[i]!)) > r.score[1]!);
  });
  it('a tie throws nobody out', () => {
    const s = begun({ talk: 15 });
    put(s, 0, TABLE.x, TABLE.z + 2);
    s.callIn = 0;
    one(s, 0, tell(SAY.alarm));
    assert.equal(s.ph, 'talk');
    wait(s, 15 * 30);
    one(s, 0, tell(SAY.vote + 1)); one(s, 1, tell(SAY.vote + 0));
    wait(s, TIME.vote + TIME.count + 2);
    assert.equal(s.ph, 'play');
    assert.equal(s.men.every((p) => p.out === 0), true);
    assert.equal(s.men[0]!.calls, 0);
  });
  it('the reactor needs two hands at once', () => {
    const s = begun();
    s.men[1]!.sab = 0;
    one(s, 1, tell(SAY.melt));
    assert.ok(s.melt > 0);
    put(s, 0, 1.6, 9.4); put(s, 2, 1.6, 14.8);
    const words = s.men.map((p) => p.word);
    const both = (b2: number) => s.men.map((_, i) => (i === 0 ? [0, 0, BTN.use, wordOf(SAY.open, 1)] : i === 2 ? [0, 0, b2, wordOf(SAY.open, 1)] : [0, 0, 0, words[i]!]) as Input);
    for (let i = 0; i < 60; i += 1) sim.step(s, both(0));
    assert.ok(s.melt > 0, 'one is not enough');
    assert.equal(sim.view(s, 4).valves, 1);
    for (let i = 0; i < 60; i += 1) sim.step(s, both(1));
    assert.equal(s.melt, 0);
    s.men[1]!.sab = 0;
    one(s, 1, tell(SAY.melt));
    wait(s, TIME.melt + TIME.end + 2);
    assert.equal(s.won, 1);
    assert.equal(s.why, 'melt');
  });
  it('light, doors and air shafts', () => {
    const s = begun();
    s.men[1]!.sab = 0;
    one(s, 1, tell(SAY.lights));
    assert.equal(sim.view(s, 0).sight < 3, true);
    assert.equal(sim.view(s, 1).sight > 7, true);
    put(s, 0, LIGHT_PANEL.x + 0.5, LIGHT_PANEL.z);
    one(s, 0, tell(SAY.open));
    for (let i = 0; i < 5; i += 1) if (s.dark & (1 << i)) one(s, 0, tell(SAY.touch + i));
    assert.equal(s.dark, 0);
    put(s, 1, VENTS[0]!.x, VENTS[0]!.z - 0.3);
    one(s, 1, tell(SAY.vent));
    assert.equal(s.men[1]!.vent, 0);
    put(s, 0, VENTS[0]!.x - 1, VENTS[0]!.z);
    assert.equal(sim.view(s, 0).men[1], null);
    one(s, 1, tell(SAY.crawl + 3));
    assert.equal(s.men[1]!.vent, 0, 'another net');
    one(s, 1, tell(SAY.crawl + 2));
    one(s, 1, tell(SAY.vent));
    assert.equal(s.men[1]!.vent, -1);
    assert.ok(Math.abs(s.men[1]!.x - VENTS[2]!.x) < 0.3);
  });
  it('trades: a locked shaft, a watched door, the time of the ice', () => {
    const s = begun();
    const [mechanic, nurse, watcher] = [0, 2, 3];
    s.men.forEach((p, i) => { p.skill = i === mechanic ? 1 : i === nurse ? 2 : i === watcher ? 3 : 0; });
    put(s, mechanic, VENTS[0]!.x - 0.6, VENTS[0]!.z); put(s, 1, VENTS[0]!.x, VENTS[0]!.z - 0.2);
    one(s, mechanic, tell(SAY.seal));
    assert.ok(s.sealed[0]! > s.k && s.men[mechanic]!.tool > 0);
    one(s, 1, tell(SAY.vent));
    assert.equal(s.men[1]!.vent, -1, 'the shaft is locked');
    assert.equal(sim.view(s, 4).sealed, 1);
    put(s, 4, VENTS[3]!.x - 0.5, VENTS[3]!.z);
    one(s, 4, tell(SAY.seal));
    assert.equal(s.sealed[3], 0, 'without the trade nothing happens');
    // the watcher stands at the door of the garden and is told who walks through
    put(s, watcher, 9, 8.2);
    one(s, watcher, tell(SAY.eye));
    assert.equal(ship.doors[s.men[watcher]!.eye]!.room, 'garden');
    put(s, watcher, 30, 12);
    put(s, 4, 9, 7.6);
    for (let i = 0; i < 20; i += 1) one(s, 4, [0, -100, 0, s.men[4]!.word]);
    assert.deepEqual(s.men[watcher]!.passed.map((q) => q[1]), [4]);
    assert.deepEqual(sim.view(s, watcher).own!.passed.length, 1);
    // ice that is ten seconds old
    put(s, 5, 20, 8); put(s, 1, 20.8, 8);
    s.men[1]!.cold = 0;
    one(s, 1, tell(SAY.freeze));
    wait(s, 300);
    put(s, nurse, 19, 8);
    one(s, nurse, tell(SAY.report));
    assert.equal(sim.view(s, nurse).meet!.ago, 10);
    assert.equal(sim.view(s, 4).meet!.ago, -1, 'only the nurse can tell');
    assert.ok(sim.view(s, nurse).saw!.length === s.men.length);
  });
  it('tricks of the traitor: an alarm that is none, a dark moment, a cry', () => {
    const s = begun();
    s.men[1]!.sab = 0;
    one(s, 1, tell(SAY.fake));
    assert.ok(s.melt > 0 && s.fake === 1);
    assert.equal(sim.view(s, 0).fake, 0);
    assert.ok(sim.view(s, 0).melt > TIME.fake, 'its clock does not give it away');
    assert.equal(sim.view(s, 1).fake, 1);
    wait(s, TIME.fake + 2);
    assert.equal(s.ph, 'play');
    assert.equal(s.melt, 0);
    s.men[1]!.sab = 0;
    one(s, 1, tell(SAY.blink));
    assert.ok(sim.view(s, 0).sight < 3);
    wait(s, TIME.blink + 1);
    assert.ok(sim.view(s, 0).sight > 5);
    s.men[1]!.sab = 0;
    one(s, 1, tell(SAY.mimic + 2));
    assert.ok(sim.view(s, 0).ev.some((e) => e[1] === 'cry' && e[2] === -1 && e[5] === 2));
    assert.ok(s.men[1]!.sab > 0);
    one(s, 0, tell(SAY.blink));
    assert.equal(s.blink, 0, 'the crew knows no such trick');
  });
  it('the yard of the station: cold, footprints, less to be seen', () => {
    const s = begun({ map: 'polar' });
    put(s, 0, 10.5, 18);
    const inside = sim.view(s, 2).sight;
    assert.ok(sim.view(s, 0).sight < inside);
    const way = (): number => { const x = s.men[0]!.x; one(s, 0, [s.men[0]!.x > 11 ? -100 : 100, 0, 0, s.men[0]!.word]); return Math.abs(s.men[0]!.x - x); };
    for (let i = 0; i < 30; i += 1) way();
    const warm = Math.max(...Array.from({ length: 12 }, way));
    assert.ok(s.prints.length >= 3 && sim.view(s, 0).prints.length > 0);
    assert.equal(sim.view(s, 2).prints.length, 0, 'whoever is inside does not know of them');
    for (let i = 0; i < TIME.chill; i += 1) way();
    const cold = Math.max(...Array.from({ length: 12 }, way));
    assert.ok(cold < warm * 0.75, `${warm} ${cold}`);
    put(s, 0, 18.5, 6.2);
    wait(s, TIME.chill);
    assert.equal(s.men[0]!.chill, 0);
  });
  it('the submarine: a crossing is announced, shut and flooded, then dry again', () => {
    const s = begun({ map: 'submarine' });
    const w = worldAt(2);
    for (const p of s.men) p.cold = 1e6;
    wait(s, TIME.dry);
    assert.ok(s.flood > 0 && s.wet === 0);
    const f = w.floods![s.flood - 1]!;
    put(s, 0, f.x0 + 1, 11.5); put(s, 2, f.x0 + 1, 8.4);
    wait(s, TIME.warn);
    assert.equal(s.wet, 1);
    for (const d of f.doors) assert.ok(sim.view(s, 0).shut & (1 << d));
    for (let i = 0; i < 60; i += 1) one(s, 2, [0, 100, 0, s.men[2]!.word]);
    assert.ok(s.men[2]!.z < 9, 'nobody gets in');
    const z = s.men[0]!.z;
    for (let i = 0; i < 30; i += 1) one(s, 0, [0, 100, 0, s.men[0]!.word]);
    assert.ok(s.men[0]!.z - z < 2 && s.men[0]!.z > z, 'through water one wades');
    wait(s, TIME.flood);
    assert.equal(s.flood, 0);
    assert.equal(sim.view(s, 0).shut, 0);
  });
  it('refuses what is no input', () => {
    for (const bad of [null, [0, 0, 0], [101, 0, 0, 0], [0, 0, 2, 0], [0, 0, 0, -1], [0, 0, 0, 1e6], [0.5, 0, 0, 0], ['0', 0, 0, 0]]) assert.equal(sim.clean(bad), null);
    assert.ok(sim.clean([-100, 100, 1, wordOf(talkWord('saw', 7, 11), 3)]));
  });
  it('every match ends, for either side, within the time the referee waits', () => {
    const won = [0, 0];
    for (let g = 0; g < 12; g += 1) {
      const r = rng(g + 1);
      const seats = 5 + (g % 4);
      const settings = { minutes: 6, traitors: 1 + (g % 2), map: PLACE_IDS[g % 3]! };
      const s = sim.create(settings, seats, g * 13);
      assert.equal(s.men.filter((p) => p.role === 1).length, seats >= 7 ? settings.traitors : 1);
      const memory = s.men.map(() => ({}));
      const level = (['easy', 'medium', 'hard'] as const)[g % 3]!;
      while (!sim.over(s)) sim.step(s, s.men.map((_, i) => { const input = sim.bot(s, i, level, memory[i]!, r); assert.ok(sim.clean([...input]), String(input)); return input; }));
      assert.ok(s.k <= s.hard + TIME.end + 2);
      won[s.won]! += 1;
      const result = readResult({ over: true, how: 'played', ...sim.result(s) }, 8, 99_999);
      assert.ok(result?.side?.length);
    }
    assert.ok(won[0]! > 0 && won[1]! > 0, String(won));
  });
});

describe('starship: on the arena', () => {
  it('two phones, three computers; my own body runs ahead and ends where the server says', () => {
    const match = new PartyMatch(sim, { company: 5 }, ['a', 'b'], 5, 0, rng(9));
    const got: { a: string[]; b: string[] } = { a: [], b: [] };
    match.join('a', '', (x) => got.a.push(x), 0);
    match.join('b', '', (x) => got.b.push(x), 0);
    assert.equal(match.phase, 'play');
    const hello = got.a.map((x) => JSON.parse(x) as { t: string; s: never; a: number });
    const line = new PartyLine(sim, hello.find((m) => m.t === 's')!.s, 0);
    let now = 0;
    for (let i = 0; i < 60 * 9; i += 1) {
      now += 1000 / 60;
      line.advance(1 / 60, [60, 80, 0, 0]);
      const sent = line.send();
      if (sent.list.length) match.input(0, sent.from, sent.list);
      got.a.length = 0;
      match.tick(now);
      for (const x of got.a) { const m = JSON.parse(x) as { t: string; s: never; a: number }; if (m.t === 's') line.correct(m.s, m.a); }
    }
    const me = match.state.men[0]!;
    const seen = line.shown().at[0]!;
    assert.ok(Math.hypot(seen[0] - me.x, seen[1] - me.z) < 0.3, `${seen} ${me.x} ${me.z}`);
    assert.ok(me.z > 6);
    assert.ok(JSON.stringify(sim.view(match.state, 0)).length < 2600);
  });
  it('the referee writes the side that won, without who left', () => {
    const ctx = { now: 0, rand: rng(1), report: null as unknown };
    const start = starshipEngine.init(['a', 'b', 'c'], { minutes: 8 }, ctx as never);
    const gone = starshipEngine.leave(start.state, 'c', { ...ctx, now: 1000 } as never);
    const report = { over: true, how: 'played', score: [560, 20, 540, 700, 0], won: 3, side: [0, 2, 3], stats: {} };
    const done = starshipEngine.act(gone.state, 'a', { type: 'report' }, { ...ctx, report } as never);
    assert.deepEqual(done.winners, ['a']);
    const lost = starshipEngine.act(start.state, 'a', { type: 'report' }, { ...ctx, report: { ...report, side: [4] } } as never);
    assert.deepEqual(lost.winners, [], 'a computer won alone: everybody else lost');
  });
});

describe('the traitor and the crew both have a chance', () => {
  for (const map of PLACE_IDS) it(`seven players of the computer, medium, ${map}: neither side wins nearly always`, () => {
    const matches = 18;
    let traitor = 0;
    for (let g = 1; g <= matches; g += 1) {
      const settings = { map };
      const s = sim.create(settings, 7, g * 77, 1);
      const rand = rng(g);
      const minds = s.men.map(() => ({}));
      while (!sim.over(s) && s.k < 30 * 900) sim.step(s, s.men.map((_, i) => sim.bot(s, i, 'medium', minds[i]!, rand)));
      if (s.won === 1) traitor += 1;
    }
    assert.ok(traitor >= matches * 0.2 && traitor <= matches * 0.75, `the traitor won ${traitor} of ${matches}`);
  });
});
