import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { balloonsSim } from '../../../games/balloons/engine/sim.ts';
import { copsrobbersSim } from '../../../games/copsrobbers/engine/sim.ts';
import { dodgeballSim } from '../../../games/dodgeball/engine/sim.ts';
import { dragonSim } from '../../../games/dragon/engine/sim.ts';
import { giantballSim } from '../../../games/giantball/engine/sim.ts';
import { hideseekSim } from '../../../games/hideseek/engine/sim.ts';
import { korebeSim, type State as Korebe } from '../../../games/korebe/engine/sim.ts';
import { serverGame } from '../../../games/serverGames.ts';
import { starshipSim, type State as Ship } from '../../../games/starship/engine/sim.ts';
import { seeded } from '../../../referee/__tests__/support.ts';
import { PARTY_AWAY_STEPS, PARTY_WAIT_MS, PartyMatch, isGone, type PartySim, type PartyView } from '../party.ts';

/* Who leaves has lost, and nobody plays in their place (docs/ARENA.md, "Who leaves"). A new game with more than two seats must be entered here. */
const SIMS = [balloonsSim, copsrobbersSim, dodgeballSim, dragonSim, giantballSim, hideseekSim, korebeSim, starshipSim] as unknown as PartySim[];
const PEOPLE = ['a', 'b', 'c', 'd', 'e', 'f'];
const SETTINGS: Record<string, Record<string, unknown>> = { dragon: { minutes: 3 }, korebe: { minutes: 3 }, starship: { minutes: 4 } };
const FRAME = 1000 / 60;

/** A match among people whose hands are led by the test. */
function table(sim: PartySim, people = PEOPLE, seed = 4) {
  const m = new PartyMatch(sim, SETTINGS[sim.id] ?? {}, people, 9, 0, seeded(seed));
  const said = people.map(() => [] as string[]);
  const lines = people.map((_, n) => (x: string) => { said[n]!.push(x); if (said[n]!.length > 4) said[n]!.shift(); });
  people.forEach((p, n) => m.join(p, '', lines[n]!, 0));
  const memory = people.map(() => ({}));
  const rand = seeded(8);
  const q = people.map(() => 0);
  const silent = new Set<number>();
  let now = 0;
  const step = (): void => {
    people.forEach((_, n) => { if (!silent.has(n)) m.input(n, (q[n]! += 1), [sim.bot(m.state, n, 'medium', memory[n]!, rand)]); });
    m.tick((now += FRAME)); m.tick((now += FRAME));
  };
  return { m, said, lines, silent, step, run: (n: number, each?: () => void) => { for (let i = 0; i < n && !m.result; i += 1) { step(); each?.(); } }, now: () => now, renew: (n: number) => { q[n] = 0; } };
}
/** A game may have sides only in some of its places (Efsane Geçitler): -1 = everybody for themselves. */
const sided = (sim: PartySim, m: PartyMatch): boolean => sim.sideOf !== undefined && sim.sideOf(m.state, 0) >= 0;
const sidesOf = (sim: PartySim, m: PartyMatch, n = PEOPLE.length): number[] => Array.from({ length: n }, (_, i) => sim.sideOf!(m.state, i));
const body = (m: PartyMatch, n: number): { x: number; y?: number; z: number } => { const p = (m.state as { men: { x: number; y?: number; z: number }[] }).men[n]!; return { x: p.x, y: p.y, z: p.z }; };
function referee(id: string, m: PartyMatch, people = PEOPLE) {
  const g = serverGame(id)!;
  const ctx = { now: 1, rand: seeded(1), report: m.result };
  const end = g.act(g.init([...people], {}, ctx).state, people[0]!, { type: 'report' }, ctx);
  return { ...end, how: (end.state as { how: string }).how };
}

for (const sim of SIMS) {
  describe(`who leaves: ${sim.id}`, () => {
    it('is out to the last whistle, whatever comes: no figure, no hand of a computer, no share in a win', () => {
      const t = table(sim);
      t.run(200);
      // somebody whose side does not become empty
      const side = sided(sim, t.m) ? sidesOf(sim, t.m) : null;
      const who = side ? side.findIndex((x, i) => side.some((y, j) => j !== i && y === x)) : 1;
      t.silent.add(who);
      t.m.leave(who);
      assert.equal(t.m.result, null, 'the others go on');
      let pictures = 0;
      const stood = body(t.m, who);
      t.run(30 * 60 * 25, () => {
        const v = sim.view(t.m.state, (who + 1) % PEOPLE.length);
        pictures += 1;
        assert.ok(JSON.stringify(v).length > 0);
        if (sim.id === 'giantball' || sim.id === 'copsrobbers' || sim.id === 'dragon') assert.ok(body(t.m, who).y! < -10, 'the body is nowhere');
        else if (sim.id === 'korebe') assert.deepEqual(body(t.m, who), stood);
        else if (sim.id === 'starship') assert.equal((v as unknown as { men: unknown[] }).men[who], null);
      });
      assert.ok(pictures > 30, String(pictures));
      const r = t.m.result!;
      assert.ok(r, 'and the match comes to its end');
      assert.equal(r.how, 'played');
      assert.deepEqual(r.idle, [who]);
      const end = referee(sim.id, t.m);
      assert.equal(end.scores[PEOPLE[who]!], 0);
      assert.ok(!(end.winners ?? []).includes(PEOPLE[who]!));
      for (const p of PEOPLE) if (p !== PEOPLE[who]) assert.ok(end.scores[p]! >= 1);
    });

    it('the pictures say who is gone, to every seat', () => {
      const t = table(sim);
      t.run(60);
      const side = sided(sim, t.m) ? sidesOf(sim, t.m) : null;
      const who = side ? side.findIndex((x, i) => side.some((y, j) => j !== i && y === x)) : 1;
      t.m.leave(who);
      t.run(4);
      const other = who === 0 ? 1 : 0;
      const seen = t.said[other]!.map((x) => JSON.parse(x) as { t: string; s?: PartyView }).filter((x) => x.t === 's').at(-1)!.s!;
      if (sim.rows === undefined) { assert.ok(isGone(seen, who)); assert.ok(!isGone(seen, other)); }
      else assert.ok(t.m.result === null);
    });

    it('the last one of a side goes: the others have won at once', () => {
      const t = table(sim);
      t.run(200);
      const quit: number[] = [];
      if (sided(sim, t.m)) {
        const side = sidesOf(sim, t.m);
        const few = [0, 1].map((x) => side.filter((y) => y === x).length);
        const loser = few[0]! <= few[1]! ? 0 : 1;
        assert.ok(few[loser]! > 0, 'both sides have people');
        side.forEach((x, i) => { if (x === loser) { assert.equal(t.m.result, null); quit.push(i); t.m.leave(i); } });
        assert.ok(t.m.result);
        const end = referee(sim.id, t.m);
        assert.deepEqual([...(end.winners ?? [])].sort(), PEOPLE.filter((_, i) => side[i] !== loser));
        for (const i of quit) assert.equal(end.scores[PEOPLE[i]!], 0);
      } else {
        for (const i of [0, 2, 3, 4, 5]) { assert.equal(t.m.result, null); quit.push(i); t.m.leave(i); }
        const r = t.m.result!;
        assert.equal(r.won, 1);
        assert.ok(r.score.every((x, i) => i === 1 || x < r.score[1]!), 'above the computers, too');
        const end = referee(sim.id, t.m);
        assert.deepEqual(end.scores.a, 0);
        assert.ok(end.scores.b! > 0);
      }
      assert.equal(t.m.result!.how, 'walkover');
      assert.deepEqual(t.m.result!.idle, quit);
    });

    it('a broken line: the figure stands, comes back within 30 seconds, and is out after them', () => {
      const t = table(sim);
      t.run(150);
      t.silent.add(1);
      t.m.drop(t.lines[1]!, t.now());
      t.run(20 * 30);
      if (t.m.result) return; // a short match that has ended meanwhile: nothing left to stand still in
      t.m.join('b', '', t.lines[1]!, t.now());
      t.renew(1);
      t.silent.delete(1);
      const gone = (): boolean => t.m.join('b', '', t.lines[1]!, t.now()) === -1;
      assert.equal(gone(), false, 'twenty seconds are forgiven');
      t.silent.add(1);
      t.m.drop(t.lines[1]!, t.now());
      t.run(PARTY_AWAY_STEPS - 20 * 30 + 10);
      if (!t.m.result) assert.equal(gone(), true, 'but only thirty in the whole match');
      else assert.ok(t.m.result.how === 'played' || t.m.result.idle?.includes(1));
    });

    it('many short breaks are used up, too', () => {
      const t = table(sim);
      t.run(100);
      let n = 0;
      for (; n < 40 && !t.m.result; n += 1) { t.m.drop(t.lines[1]!, t.now()); t.run(1); if (t.m.join('b', '', t.lines[1]!, t.now()) === -1) break; t.renew(1); t.run(1); }
      assert.ok(n > 10 && n < 20, String(n));
    });

    it('everybody goes: the match stops, and gives nobody anything', () => {
      const t = table(sim, ['a', 'b']);
      t.run(60);
      t.m.drop(t.lines[0]!, t.now()); t.m.drop(t.lines[1]!, t.now());
      t.silent.add(0); t.silent.add(1);
      t.run(PARTY_AWAY_STEPS + 40);
      const r = t.m.result!;
      assert.ok(r, 'after thirty seconds');
      assert.deepEqual(r.idle, [0, 1]);
      assert.equal(referee(sim.id, t.m, ['a', 'b']).how, 'lost');
    });

    it('people who never come do not hold it up', () => {
      const m = new PartyMatch(sim, SETTINGS[sim.id] ?? {}, PEOPLE, 9, 0, seeded(1));
      for (const p of PEOPLE.slice(0, 5)) m.join(p, '', () => {}, 0);
      let now = PARTY_WAIT_MS;
      while (now < PARTY_WAIT_MS + 45_000 && !m.result) m.tick((now += FRAME));
      if (!m.result) assert.equal(m.join('f', '', () => {}, now), -1);
    });
  });
}

describe('who leaves: what each game does with it', () => {
  it('Körebe: the blindfold goes to somebody who is there', () => {
    const t = table(korebeSim as unknown as PartySim);
    t.run(150);
    const s = t.m.state as Korebe;
    s.ebe = 2; s.ph = 'play';
    t.m.leave(2);
    assert.notEqual(s.ebe, 2);
    assert.equal(s.ph, 'intro');
    for (let i = 0; i < 4000 && !t.m.result; i += 1) { t.step(); assert.notEqual(s.ebe, 2); assert.notEqual(s.grab?.seat, 2); }
  });
  it('Körebe: whoever is held and leaves is let go of', () => {
    const t = table(korebeSim as unknown as PartySim);
    t.run(150);
    const s = t.m.state as Korebe;
    s.ebe = 0; s.ph = 'play';
    for (let i = 0; i < 9000 && !(s.grab && s.grab.seat < 6 && s.ebe !== s.grab.seat) && !t.m.result; i += 1) t.step();
    if (!s.grab) return;
    const held = s.grab.seat;
    if (held < 6) t.m.leave(held); else return;
    assert.equal(s.grab, null);
    assert.equal(s.ph, 'play');
  });
  it('Gemideki Hain: the jobs of who leaves are nobody’s, the last traitor who goes has given the ship back', () => {
    const t = table(starshipSim as unknown as PartySim);
    t.run(60);
    const s = t.m.state as Ship;
    s.men.forEach((p, i) => { p.role = i === 1 ? 1 : 0; });
    t.m.leave(0);
    assert.deepEqual([s.men[0]!.jobs.length, s.men[0]!.ice, s.men[0]!.out], [0, null, 2]);
    t.m.leave(1);
    assert.deepEqual([s.ph, s.won, s.why], ['over', 0, 'left']);
    assert.ok(!t.m.result!.side!.includes(1));
  });
  it('a match with one person among computers ends when they go', () => {
    for (const sim of SIMS) {
      const m = new PartyMatch(sim, SETTINGS[sim.id] ?? {}, ['a'], 1, 0, seeded(1));
      m.join('a', '', () => {}, 0);
      m.leave(0);
      assert.deepEqual([m.phase, m.result?.idle], ['over', [0]], sim.id);
    }
  });
});
