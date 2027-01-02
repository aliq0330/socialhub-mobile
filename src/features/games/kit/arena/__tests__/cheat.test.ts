import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { describe, it } from 'node:test';

import { ArenaHub, type Ticket } from '../../../../../../server/arena/src/arena.ts';
import { balloonsSim } from '../../../games/balloons/engine/sim.ts';
import { copsrobbersSim } from '../../../games/copsrobbers/engine/sim.ts';
import { dodgeballSim } from '../../../games/dodgeball/engine/sim.ts';
import { dragonSim } from '../../../games/dragon/engine/sim.ts';
import { giantballSim } from '../../../games/giantball/engine/sim.ts';
import { headballSim } from '../../../games/headball/engine/sim.ts';
import { hideseekSim, type State as HideState } from '../../../games/hideseek/engine/sim.ts';
import { hockeySim } from '../../../games/hockey/engine/sim.ts';
import { korebeSim } from '../../../games/korebe/engine/sim.ts';
import { serverGame } from '../../../games/serverGames.ts';
import { newGame, nextTouch, run, touch } from '../../../games/starship/engine/jobs.ts';
import { JOB_KINDS } from '../../../games/starship/engine/world.ts';
import { starshipSim, type State as ShipState } from '../../../games/starship/engine/sim.ts';
import { seeded } from '../../../referee/__tests__/support.ts';
import { AWAY_BUDGET_MS, ArenaMatch, GONE_MS } from '../match.ts';
import { PartyMatch, type PartySim } from '../party.ts';
import { arenaReferee, partyReferee, readResult } from '../referee.ts';
import { UNKNOWN, type ArenaSim, type Input } from '../types.ts';

/*
 * Cheats at the games of the arena (docs/ANTI-CHEAT.md). A new game must be entered here, or the first test fails; the others then attack it
 * by themselves. `pads`: a hand running straight and one running diagonally, with the rest of the input.
 */
const DUELS: Record<string, ArenaSim> = { hockey: hockeySim as unknown as ArenaSim, headball: headballSim as unknown as ArenaSim };
const PARTIES: Record<string, PartySim> = Object.fromEntries(([balloonsSim, copsrobbersSim, dodgeballSim, dragonSim, giantballSim, hideseekSim, korebeSim, starshipSim] as unknown as PartySim[]).map((s) => [s.id, s]));
const FOLDERS = readdirSync(new URL('../../../games/', import.meta.url), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const LENGTH = { hockey: { length: 60, goals: 3 }, headball: { length: 60 }, starship: { minutes: 4 }, dragon: { minutes: 3 } } as Record<string, Record<string, number>>;

const range = (id: string, rand: () => number): number[] => {
  const n = (a: number): number => Math.floor(rand() * (2 * a + 1)) - a;
  const b = (most: number): number => Math.floor(rand() * (most + 1));
  if (id === 'hockey') return [n(600), n(1000)];
  if (id === 'headball') return [b(31)];
  if (id === 'balloons' || id === 'giantball') return [n(100), n(100), n(314), n(150), b(id === 'balloons' ? 31 : 15)];
  if (id === 'dodgeball') return [n(100), n(100), b(3), n(100), n(100)];
  if (id === 'starship') return [n(100), n(100), b(1), b(600)];
  return [n(100), n(100), b(3)];
};
const RUBBISH: unknown[] = [null, undefined, 1, 'x', {}, [], [NaN], [1e9], [Infinity, 0], [0.5, 0, 0], [101, 0, 0], [0, -101, 0], [0, 0, -1], [0, 0, 1e6], [0, 0, 0, 1e6], ['1', 0, 0], [101, 0, 0, 0, 0], [0, 0, 9999, 0, 0], [0, 0, 0, 0, 4096], [0, 0, 0, 0, 0, 0, 0], { length: 3, 0: 1 }];

describe('cheats at the arena: every game', () => {
  it('no game of the arena is missing here', () => {
    assert.deepEqual([...Object.keys(DUELS), ...Object.keys(PARTIES)].sort(), FOLDERS.filter((id) => serverGame(id)?.arena === true).sort());
  });

  for (const [id, sim] of [...Object.entries(DUELS), ...Object.entries(PARTIES)]) {
    it(`${id}: rubbish is refused, or cut down to what a hand can do`, () => {
      for (const raw of RUBBISH) {
        const i = sim.clean(raw);
        if (i) assert.ok(i.every((v) => Number.isInteger(v) && Math.abs(v) <= 4096), `${JSON.stringify(raw)} -> ${JSON.stringify(i)}`);
      }
      const rand = seeded(3);
      for (let i = 0; i < 50; i += 1) assert.ok(sim.clean(range(id, rand)), 'the hands of this test are real ones');
    });
  }

  for (const [id, sim] of Object.entries(PARTIES)) {
    it(`${id}: wild hands: the match ends in time with a result the referee can read`, () => {
      const rand = seeded(7);
      const settings = LENGTH[id] ?? {};
      const seats = sim.seats(settings, 2);
      const s = sim.create(settings, seats, 11, 2);
      const engine = serverGame(id)!;
      const start = engine.init(['a', 'b'], settings, { now: 0, rand });
      let hand: Input[] = [sim.rest, sim.rest];
      let steps = 0;
      const memory = Array.from({ length: seats }, () => ({}));
      while (!sim.over(s) && steps < 30 * 3000) {
        if (steps % 5 === 0) hand = [range(id, rand), range(id, rand)];
        sim.step(s, Array.from({ length: seats }, (_, i) => hand[i] ?? sim.bot(s, i, 'medium', memory[i]!, rand)));
        steps += 1;
      }
      assert.ok(sim.over(s), 'it ends');
      assert.ok((steps / 30) * 1000 <= start.deadline!, `${Math.round(steps / 30)} s, the referee waits ${start.deadline! / 1000} s`);
      assert.ok(readResult({ over: true, how: 'played', ...sim.result(s) }, 8, 99_999), JSON.stringify(sim.result(s)));
      for (const seat of [-1, 0, 1]) assert.ok(!/"rng"|null,"x"|NaN/.test(JSON.stringify(sim.view(s, seat))));
    });
    it(`${id}: nobody runs faster by pressing two ways at once`, () => {
      const go = (x: number, z: number): number => {
        const s = sim.create(LENGTH[id] ?? {}, sim.seats(LENGTH[id] ?? {}, 2), 5, 2);
        const n = sim.seats(LENGTH[id] ?? {}, 2);
        const at = (): readonly number[] | null => { const p = sim.places(sim.view(s, 0))[0]; return p ? [p[0], p[1]] : null; };
        let most = 0;
        // the others stand still: a push, or a ghost that floats faster, is not one's own running
        for (let i = 0; i < 30 * 45; i += 1) {
          const before = at();
          sim.step(s, Array.from({ length: n }, (_, seat) => (seat === 0 ? [x, z, ...sim.rest.slice(2)]  : sim.rest)));
          const now = at();
          const d = before && now ? Math.hypot(now[0]! - before[0]!, now[1]! - before[1]!) : 0;
          // a new round puts people somewhere else, that is no step
          if (d < 0.6) most = Math.max(most, d);
        }
        return most;
      };
      const straight = Math.max(go(100, 0), go(0, 100), go(-100, 0), go(0, -100));
      const across = Math.max(go(100, 100), go(-100, 100), go(100, -100), go(-100, -100));
      assert.ok(straight > 0.02 && across <= straight * 1.15, `${across.toFixed(3)} against ${straight.toFixed(3)} m a step`);
    });
  }
});

describe('cheats at the arena: the line switched off and on', () => {
  const line = () => { const send = () => {}; return () => send(); };
  for (const [id, sim] of Object.entries(DUELS)) {
    it(`${id}: who is behind cannot hold the match up`, () => {
      const m = new ArenaMatch(sim, { length: 600 }, ['cheat', 'fair'], 1, 0);
      m.join('fair', '', line(), 0);
      let send = line();
      m.join('cheat', '', send, 0);
      (m.state as { score: number[] }).score = [0, 3];
      let now = 0;
      while (m.phase !== 'over' && now < 600_000) {
        m.drop(send, now);
        // back in time, every time
        for (const end = now + GONE_MS - 1000; now < end && !m.result; now += 100) m.tick(now);
        if (m.result) break;
        send = line();
        m.join('cheat', '', send, now);
        for (let i = 0; i < 10; i += 1) m.tick((now += 16));
      }
      assert.deepEqual([m.result?.how, m.result?.won], ['walkover', 1]);
      assert.ok(now < AWAY_BUDGET_MS + 5000, `after ${Math.round(now / 1000)} s`);
      assert.ok(m.signs().some((x) => x.seat === 0 && x.kind === 'stalling'));
      assert.ok(!m.signs().some((x) => x.seat === 1));
    });
    it(`${id}: many very short breaks are used up too, one bad moment is not`, () => {
      const m = new ArenaMatch(sim, { length: 600 }, ['a', 'b'], 1, 0);
      m.join('b', '', line(), 0);
      let send = line();
      m.join('a', '', send, 0);
      let [now, breaks] = [0, 0];
      while (m.phase !== 'over' && breaks < 60) { m.drop(send, now); now += 20; m.tick(now); send = line(); m.join('a', '', send, now); now += 20; m.tick(now); breaks += 1; if (breaks === 3) assert.equal(m.phase, 'play'); }
      assert.equal(m.result?.won, 1);
      assert.ok(breaks > 10 && breaks < 20, String(breaks));
    });
  }

  for (const [id, sim] of Object.entries(PARTIES)) {
    it(`${id}: everybody's line breaks: the match is over after their thirty seconds, and gives nobody anything`, () => {
      const m = new PartyMatch(sim, LENGTH[id] ?? {}, ['a', 'b'], 9, 0, seeded(2));
      const [a, b] = [line(), line()];
      m.join('a', '', a, 0); m.join('b', '', b, 0);
      let now = 0;
      for (let i = 0; i < 120; i += 1) m.tick((now += 1000 / 60));
      m.drop(a, now); m.drop(b, now);
      while (!m.result && now < 60_000) m.tick((now += 1000 / 60));
      assert.ok(now < 40_000, `${now}`);
      assert.equal(m.result?.how, 'walkover');
      assert.deepEqual(m.result?.idle, [0, 1]);
      const engine = serverGame(id)!;
      const ctx = { now: 1, rand: seeded(1), report: m.result };
      const start = engine.init(['a', 'b'], {}, ctx);
      const end = engine.act(start.state, 'a', { type: 'report' }, ctx);
      assert.equal((end.state as { how: string }).how, 'lost');
      assert.deepEqual(end.scores, { a: 0, b: 0 });
    });
  }

  it('the computer does not win a match for somebody who is not there', () => {
    const g = partyReferee('x', () => 60);
    const ctx = { now: 0, rand: seeded(1), report: { over: true, score: [90, 10, 5], won: 0, how: 'played', stats: {}, side: [0, 1], idle: [0] } };
    const end = g.act(g.init(['a', 'b', 'c'], {}, ctx).state, 'a', { type: 'report' }, ctx);
    assert.deepEqual([end.winners, end.scores], [['b'], { a: 0, b: 10, c: 5 }]);
  });
  it('a walkover at the highest count is still a result', () => {
    const g = arenaReferee('x', () => 60);
    const ctx = { now: 0, rand: seeded(1), report: { over: true, score: [99, 100], won: 1, how: 'walkover', stats: {} } };
    assert.deepEqual(g.act(g.init(['a', 'b'], {}, ctx).state, 'a', { type: 'report' }, ctx).scores, { a: 99, b: 100 });
  });
});

describe('cheats at the arena: what a phone is told', () => {
  for (const [id, sim] of Object.entries(DUELS)) {
    it(`${id}: not which extra comes next, nor when`, () => {
      const m = new ArenaMatch(sim, {}, ['a', 'b'], 77, 0);
      const got: { s?: { rng: number; next: number; token: unknown } }[] = [];
      m.join('a', '', (x) => { got.push(JSON.parse(x)); }, 0); m.join('b', '', () => {}, 0);
      // long enough for the seconds in which the skills are chosen, and for the first extra after them
      for (let i = 0; i < 1900; i += 1) m.tick(i * 16);
      const told = got.flatMap((x) => (x.s ? [x.s] : []));
      assert.ok(told.length > 300 && told.every((s) => s.rng === UNKNOWN && s.next === 0));
      assert.ok(told.some((s) => s.token), 'the extra itself is seen when it is there');
      // and a phone that goes on by itself does not make one up
      const s = JSON.parse(JSON.stringify(told.find((x) => !x.token)));
      for (let i = 0; i < 30; i += 1) sim.step(s, s.in);
      assert.equal(s.token, null);
    });
  }
  it('starship: a spectator is not told who is where, who is frozen, or who the traitor is', () => {
    const s = starshipSim.create({}, 7, 4, 7) as ShipState;
    const memory: Record<string, number>[] = Array.from({ length: 7 }, () => ({}));
    const rand = seeded(5);
    let [play, frozen, meetings] = [0, 0, 0];
    for (let i = 0; i < 30 * 400 && s.ph !== 'end' && s.ph !== 'over'; i += 1) {
      starshipSim.step(s, s.men.map((_, n) => starshipSim.bot(s, n, 'hard', memory[n]!, rand)));
      const v = starshipSim.view(s, -1);
      if (s.ph === 'end' || s.ph === 'over') break;
      assert.equal(v.sides, null);
      assert.deepEqual(v.mates, []);
      assert.ok(!v.ev.some((e) => ['freeze', 'vent', 'job'].includes(e[1])), JSON.stringify(v.ev));
      if (s.ph !== 'play') { meetings += 1; continue; }
      play += 1;
      assert.ok(v.men.every((p) => p === null) && v.ice.length === 0);
      s.men.forEach((p, n) => { if (p.ice) { frozen += 1; assert.equal(v.out[n], 0); } });
    }
    assert.ok(play > 100 && frozen > 0 && meetings > 0, `${play} ${frozen} ${meetings}`);
  });
  it('hideseek: a spectator is told what the seekers know, and nothing while people hide', () => {
    const s = hideseekSim.create({ hide: 15, minutes: 1 }, 8, 4, 8) as HideState;
    const memory: Record<string, number>[] = Array.from({ length: 8 }, () => ({}));
    const rand = seeded(5);
    let disguised = 0;
    while (s.ph === 'meet' || s.ph === 'hide' || s.ph === 'seek') {
      hideseekSim.step(s, s.men.map((_, n) => hideseekSim.bot(s, n, 'hard', memory[n]!, rand)));
      if (s.ph !== 'meet' && s.ph !== 'hide' && s.ph !== 'seek') break;
      const v = hideseekSim.view(s, -1);
      if (s.ph !== 'seek') assert.equal(v.things.length, 0);
      s.men.forEach((p, n) => {
        if (p.side !== 0 || (p.form < 0 && s.ph === 'seek')) return;
        assert.equal(v.men[n], null);
        if (s.ph !== 'seek' || p.dead) return;
        disguised += 1;
        // among the things like any other
        assert.ok(v.things.some((t) => t[0] === p.id && t.length === s.things[0]!.length));
      });
      assert.ok(!v.ev.some((e) => e[2] >= 0 && s.men[e[2]]!.side === 0 && !['caught', 'rattle'].includes(e[1])), JSON.stringify(v.ev));
    }
    assert.ok(disguised > 500, String(disguised));
  });
  it('starship: a script does not finish a job in a blink', () => {
    for (const kind of JOB_KINDS) {
      const g = newGame(kind, 0, seeded(3));
      let k = 0;
      for (; !g.done && k < 3000; k += 1) { const n = nextTouch(g, k); if (n.touch !== undefined) touch(g, n.touch, k); run(g, k, n.hold === true); }
      assert.ok(g.done && k >= 45, `${kind}: ${k} steps`);
    }
  });
  it('the numbers to come cannot be worked out from the ones that were', () => {
    const play = () => { const m = new PartyMatch(PARTIES.balloons!, {}, ['a', 'b'], 1, 0, seeded(1), () => crypto.getRandomValues(new Uint32Array(1))[0]!); m.join('a', '', () => {}, 0); m.join('b', '', () => {}, 0); for (let i = 0; i < 20; i += 1) m.tick(i * 17); return (m.state as { rng: number }).rng; };
    assert.notEqual(play(), play());
  });
});

describe('cheats at the arena: the server notes them', () => {
  it('a message no app sends and a flood carry the name of the player, fair ones carry none', async () => {
    const ticket = (user: string): Ticket => ({ user, session: 's', game: 'dodgeball', players: ['a', 'b', 'c'], settings: {}, live: true });
    let now = 0;
    const hub = new ArenaHub(async (t) => ticket(t), () => now);
    const join = async (user: string) => { const c = hub.open({ send: () => {}, close: () => {}, buffered: () => 0 }); await hub.message(c, JSON.stringify({ t: 'join', token: user, room: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee' })); return c; };
    const [a, b, c] = [await join('a'), await join('b'), await join('c')];
    await hub.message(a, '{"t":"i","q":1,"l":[[5000,0,0,0,0]]}');
    for (let i = 0; i < 400; i += 1) await hub.message(b, '{"t":"ping"}');
    now += 100;
    await hub.message(c, '{"t":"i","q":1,"l":[[50,0,0,0,0]]}');
    const signs = hub.signs('s');
    assert.ok(signs.some((x) => x.user === 'a' && x.kind === 'refused'));
    assert.ok(signs.some((x) => x.user === 'b' && x.kind === 'flooding'));
    assert.ok(!signs.some((x) => x.user === 'c'));
  });
});
