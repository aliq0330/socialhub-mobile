import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, it } from 'node:test';

import { hears, readTalkWord, type Talk } from '../../../voice/public.ts';
import { PartyMatch, type PartySim } from '../../kit/arena/party.ts';
import type { Step } from '../../referee/types.ts';
import { GAME_DEFINITIONS } from '../definitions.ts';
import { balloonsSim } from '../balloons/engine/sim.ts';
import { copsrobbersSim } from '../copsrobbers/engine/sim.ts';
import { dodgeballSim } from '../dodgeball/engine/sim.ts';
import { forbiddenEngine } from '../forbidden/engine/engine.ts';
import { giantballSim } from '../giantball/engine/sim.ts';
import { hideseekSim } from '../hideseek/engine/sim.ts';
import { REFEREE_GAMES } from '../referees.ts';
import { sketchEngine } from '../sketch/engine/engine.ts';
import { starshipSim } from '../starship/engine/sim.ts';
import { vampireEngine } from '../vampire/engine/engine.ts';

/** Who may talk to whom in the voice chat, by the rules of each game (docs/VOICE.md). */
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const people = (n: number) => Array.from({ length: n }, (_, i) => id(i + 1));
let seed = 11;
const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
const who = (t: Talk, x: string) => Object.keys(t).filter((y) => y !== x && hears(t[x]!, t[y]!)).toSorted();
const fine = (t: Talk, players: readonly string[]) => {
  assert.deepEqual(Object.keys(t).toSorted(), [...players].toSorted());
  assert.ok(readTalkWord({ room: id(1), session: id(2), talk: JSON.parse(JSON.stringify(t)) }), 'the voice server takes it');
};

describe('games with rules for talking', () => {
  it('are exactly the ones whose manifest says so, here and in the database', () => {
    const said = GAME_DEFINITIONS.filter((d) => d.manifest.voice === 'judged').map((d) => d.manifest.id).toSorted();
    const parties: Record<string, PartySim> = Object.fromEntries([balloonsSim, starshipSim, hideseekSim, copsrobbersSim, dodgeballSim, giantballSim].map((s) => [s.id, s as unknown as PartySim]));
    const real = [...REFEREE_GAMES.filter((e) => e.talk).map((e) => e.id), ...Object.values(parties).filter((s) => s.talk).map((s) => s.id)].toSorted();
    assert.deepEqual(said, real);
    const dir = new URL('../../../../../supabase/migrations/', import.meta.url);
    const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).toSorted();
    const voice = files.find((f) => f.endsWith('_voice.sql'))!;
    const read = (f: string) => readFileSync(new URL(f, dir), 'utf8');
    const inSql = new Set([.../where id in \(([^)]*)\)/.exec(read(voice))![1]!.matchAll(/'(\w+)'/g)].map((m) => m[1]!));
    // a game that came later says it in the manifest of its own row
    for (const f of files.slice(files.indexOf(voice) + 1)) for (const m of read(f).matchAll(/\(\s*'(\w+)',\s*'\w+',\s*'[\d.]+',[^{}]*'\{[^{}[]*"voice": "judged"/g)) inSql.add(m[1]!);
    // and a game that left the app says nothing any more
    for (const f of files) for (const m of read(f).matchAll(/gid\s+constant text := '(\w+)'/g)) inSql.delete(m[1]!);
    assert.deepEqual([...inSql].toSorted(), said);
  });

  it('Vampir Köylü: the village is still at night, the pack whispers, the dead are heard only by the dead', () => {
    const p = people(6);
    let step: Step<unknown> = vampireEngine.init(p, { seats: 6, roles: 'classic', reveal: 'on', seconds: 45 }, { now: 0, rand }) as Step<unknown>;
    const seen = new Set<string>();
    for (let i = 0; i < 60 && !step.done; i += 1) {
      const s = step.state as Parameters<typeof vampireEngine.view>[0];
      const t = vampireEngine.talk!(s);
      fine(t, p);
      const [dead, alive] = [p.filter((x) => s.dead[x]), p.filter((x) => !s.dead[x])];
      seen.add(s.phase);
      for (const x of alive) {
        const heard = who(t, x);
        assert.ok(!heard.some((y) => s.dead[y]), 'nobody alive hears the dead');
        if (s.phase === 'night') assert.deepEqual(heard, s.roles[x] === 'vampire' ? alive.filter((y) => y !== x && s.roles[y] === 'vampire') : []);
        else assert.deepEqual(heard, alive.filter((y) => y !== x));
      }
      for (const x of dead) assert.deepEqual(who(t, x), s.phase === 'night' ? dead.filter((y) => y !== x) : p.filter((y) => y !== x));
      step = vampireEngine.timeout(s, { now: (step.deadline ?? 0) + 1, rand }) as Step<unknown>;
    }
    assert.ok(seen.has('night') && seen.has('day'));
    const over = vampireEngine.talk!({ ...(step.state as Parameters<typeof vampireEngine.view>[0]), phase: 'done' });
    assert.equal(who(over, p[0]!).length, 5);
  });

  it('Çiz ve Tahmin Et: who knows the word is not heard by those who guess', () => {
    const p = people(4);
    let step = sketchEngine.init(p, { lang: 'tr', laps: 1, seconds: 80 }, { now: 0, rand });
    const drawer = step.state.drawer;
    const others = p.filter((x) => x !== drawer);
    fine(sketchEngine.talk!(step.state), p);
    for (const x of others) assert.ok(!who(sketchEngine.talk!(step.state), x).includes(drawer), 'not even while the word is chosen');
    step = sketchEngine.timeout(step.state, { now: step.deadline! + 1, rand });
    assert.equal(step.phase, 'draw');
    const solved = { ...step.state, solved: [{ by: others[0]!, left: 0.5 }] } as typeof step.state;
    const t = sketchEngine.talk!(solved);
    assert.deepEqual([who(t, drawer), who(t, others[0]!), who(t, others[1]!)], [others, p.filter((x) => x !== others[0]).toSorted(), [others[2]!]]);
    assert.deepEqual(who(sketchEngine.talk!({ ...solved, phase: 'reveal' }), others[1]!), p.filter((x) => x !== others[1]));
  });

  it('Yasak Kelime: whoever describes writes, and is not heard before the turn is over', () => {
    const p = people(4);
    const { state } = forbiddenEngine.init(p, { lang: 'tr' }, { now: 0, rand });
    for (const phase of ['ready', 'play', 'steal', 'recap', 'done'] as const) {
      const t = forbiddenEngine.talk!({ ...state, phase });
      fine(t, p);
      const other = p.find((x) => x !== state.speaker)!;
      assert.equal(who(t, other).includes(state.speaker), phase === 'recap' || phase === 'done', phase);
      assert.equal(who(t, state.speaker).length, 3);
    }
  });

  it('Gemideki Hain: silence at work, everybody in a meeting, and nobody alive hears who is out', () => {
    const p = people(5);
    const s = starshipSim.create({}, 8, 5, 5);
    for (const [ph, open] of [['intro', false], ['play', false], ['talk', true], ['vote', true], ['count', true], ['eject', true], ['end', true], ['over', true]] as const) {
      Object.assign(s, { ph });
      s.men.forEach((m, i) => { m.out = i === 1 || i === 2 ? 1 : 0; });
      const t = starshipSim.talk!(s, p);
      fine(t, p);
      const end = ph === 'end' || ph === 'over';
      assert.deepEqual(who(t, p[0]!), end ? [p[1], p[2], p[3], p[4]] : open ? [p[3], p[4]] : [], ph);
      assert.deepEqual(who(t, p[1]!), end || open ? p.filter((x) => x !== p[1]) : [p[2]], ph);
    }
  });

  it('team games: only the own team, until the match is over', () => {
    const p = people(6);
    const party = <S>(sim: PartySim<S>, settings: Record<string, string | number>, side: (s: S, i: number) => number) => {
      const seats = sim.seats(settings, 6);
      const s = sim.create(settings, seats, 9, 6);
      const t = sim.talk!(s, p);
      fine(t, p);
      p.forEach((x, i) => assert.deepEqual(who(t, x), p.filter((y, k) => k !== i && side(s, k) === side(s, i)), sim.id));
      Object.assign(s as object, { ph: 'over' });
      assert.equal(who(sim.talk!(s, p), p[0]!).length, 5);
    };
    party(hideseekSim, {}, (s, i) => s.men[i]!.side);
    party(dodgeballSim, { size: 4 }, (s, i) => s.men[i]!.team);
    party(dodgeballSim, { size: 4, sides: 'together' }, (s, i) => s.men[i]!.team);
    party(balloonsSim, {}, (s, i) => s.men[i]!.team);
    party(balloonsSim, { sides: 'together' }, (s, i) => s.men[i]!.team);
    party(giantballSim, { size: 4 }, (s, i) => s.men[i]!.team);
    party(copsrobbersSim, {}, (s, i) => s.men[i]!.side);
    party(copsrobbersSim, { sides: 'together' }, (s, i) => s.men[i]!.side);
  });

  it('the arena passes it on, and says when the match is over', () => {
    const p = people(3);
    const m = new PartyMatch(starshipSim as unknown as PartySim, {}, p, 1, 0, rand);
    fine(m.talk()!, p);
    m.phase = 'over';
    assert.equal(m.talk(), null);
  });
});
