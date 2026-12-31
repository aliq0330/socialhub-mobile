import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, it } from 'node:test';

import { memoryView, triviaView, wordView } from '../../../engine/mappers.ts';
import type { Person, SessionSnapshot } from '../../../engine/types.ts';
import { balloonsSim } from '../../../games/balloons/engine/sim.ts';
import { copsrobbersSim } from '../../../games/copsrobbers/engine/sim.ts';
import { GAME_DEFINITIONS } from '../../../games/definitions.ts';
import { dodgeballSim } from '../../../games/dodgeball/engine/sim.ts';
import { dragonSim } from '../../../games/dragon/engine/sim.ts';
import { giantballSim } from '../../../games/giantball/engine/sim.ts';
import { headballSim } from '../../../games/headball/engine/sim.ts';
import { hideseekSim } from '../../../games/hideseek/engine/sim.ts';
import { hockeySim } from '../../../games/hockey/engine/sim.ts';
import { korebeSim } from '../../../games/korebe/engine/sim.ts';
import { REFEREE_GAMES } from '../../../games/referees.ts';
import { starshipSim } from '../../../games/starship/engine/sim.ts';
import { createLocalMatch } from '../../../referee/local.ts';
import { seeded } from '../../../referee/__tests__/support.ts';
import { PartyMatch, type PartySim } from '../../arena/party.ts';
import type { ArenaSim } from '../../arena/types.ts';
import { BOARD_GAMES } from '../boards.ts';
import type { ScoreSource, ScoreTable } from '../types.ts';

/** Every game has a scoreboard, and what stands on it adds up at every moment of a match (docs/MATCH-TALK.md). */
/** Okey counts on its own board; in the two races one runs alone against the others' ghosts and the places stand on the picture. */
const OWN = ['okey', 'racing', 'subway'];
const person = (id: string): Person => ({ id, username: id, displayName: id, avatarUrl: null }) as unknown as Person;
const PEOPLE = ['me', 'bot-1', 'bot-2', 'bot-3'].map(person);
const t = ((key: string, v?: object) => `${key}${v ? JSON.stringify(v) : ''}`) as unknown as Parameters<ScoreSource>[0]['t'];
const source = async (id: string): Promise<ScoreSource> => {
  const m = (await import(`../../../games/${id}/score.ts`)) as Record<string, ScoreSource>;
  return Object.values(m).find((x) => typeof x === 'function')!;
};
const read = (from: ScoreSource, session: SessionSnapshot, live: unknown = null) => from({ session, live, me: 'me', t, name: (x) => (x === 'me' ? 'Sen' : x) });
/** A whole table: every row as wide as its heads, everybody once, nothing that is not a number or a word. */
function fine(id: string, table: ScoreTable | null, least: number) {
  assert.ok(table, `${id}: no board`);
  const rows = table.groups.flatMap((g) => g.rows);
  assert.ok(rows.length >= least, `${id}: ${rows.length} rows`);
  assert.equal(new Set(rows.map((r) => r.key)).size, rows.length, `${id}: somebody twice`);
  assert.equal(rows.filter((r) => r.mine).length, 1, `${id}: I am on it once`);
  assert.ok(table.note && !/undefined|NaN/.test(JSON.stringify(table)), `${id}: ${JSON.stringify(table)}`);
  for (const r of rows) {
    assert.equal(r.cells.length, table.columns.length, `${id}: ${r.key}`);
    for (const c of [...r.cells, r.total]) assert.ok(typeof c === 'string' || Number.isFinite(c), `${id}: ${String(c)}`);
  }
}
const session = (n: number, view: unknown): SessionSnapshot => ({ id: 's', status: 'in_progress', phase: 'play', round: 1, version: 1, deadline: null, startedAt: '', completedAt: null, players: PEOPLE.slice(0, n), active: PEOPLE.slice(0, n).map((p) => p.id), scores: {}, view });

describe('scoreboards', () => {
  it('every game has one, of a stuff of its own', async () => {
    const all = GAME_DEFINITIONS.map((d) => d.manifest.id).filter((id) => !OWN.includes(id)).toSorted();
    assert.deepEqual([...BOARD_GAMES].toSorted(), all);
    for (const id of all) {
      assert.ok(existsSync(new URL(`../../../games/${id}/score.ts`, import.meta.url)), id);
      assert.equal(typeof (await source(id)), 'function', id);
    }
  });

  it('every header with a gear of its own has the buttons of the desk beside it, sideways too', () => {
    const dir = new URL('../../../games/', import.meta.url);
    const files = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'));
    const missing = files.filter((f) => { const s = readFileSync(new URL(f, dir), 'utf8'); return s.includes("accessibilityLabel={t('arcade.kit.settings')}") && !s.includes('<DeskButtons'); });
    assert.deepEqual(missing, []);
  });

  for (const game of REFEREE_GAMES.filter((g) => !g.arena && !OWN.includes(g.id))) {
    it(`${game.id}: from the first move to the end`, async () => {
      const def = GAME_DEFINITIONS.find((d) => d.manifest.id === game.id)!;
      const n = Math.min(4, def.manifest.maxPlayers);
      const from = await source(game.id);
      const match = createLocalMatch({ game, me: PEOPLE[0]!, bots: PEOPLE.slice(1, n).map((p) => ({ person: p, level: 'easy' as const })), settings: {}, clock: true, rand: seeded(5) });
      const until = Date.now() + 1200;
      for (let i = 0; i < 4000 && Date.now() < until; i += 1) {
        const s = match.snapshot().session!;
        if (i % 5 === 0 || s.status !== 'in_progress') fine(game.id, read(from, s), n);
        if (s.status !== 'in_progress') break;
        match.advance(1000);
      }
    });
  }

  const parties = [balloonsSim, copsrobbersSim, dodgeballSim, dragonSim, giantballSim, hideseekSim, korebeSim, starshipSim] as unknown as PartySim<{ k: number }, unknown>[];
  for (const sim of parties) {
    it(`${sim.id}: from the pictures of the server`, async () => {
      const from = await source(sim.id);
      const people = ['me', 'b'];
      const m = new PartyMatch(sim as never, {}, people, 3, 0, seeded(3));
      const s: SessionSnapshot = { ...session(0, null), players: people.map(person), active: people };
      assert.equal(read(from, s), null, 'without a picture there is nothing to count');
      for (const p of people) m.join(p, '', () => {}, 0);
      let now = 0;
      for (let k = 0; k < 40; k += 1) {
        for (let i = 0; i < 30; i += 1) { now += 1000 / 60; m.tick(now); }
        fine(sim.id, read(from, s, sim.view(m.state as never, 0)), 2);
      }
    });
  }

  for (const sim of [hockeySim, headballSim] as unknown as ArenaSim[]) {
    it(`${sim.id}: two against each other`, async () => {
      const from = await source(sim.id);
      const s = sim.create({}, 7);
      const rand = seeded(2);
      const memory = [{}, {}] as [Record<string, number>, Record<string, number>];
      for (let i = 0; i < 1800; i += 1) {
        sim.step(s, [sim.bot(s, 0, 'hard', memory[0], rand), sim.bot(s, 1, 'easy', memory[1], rand)]);
        if (i % 60 === 0) fine(sim.id, read(from, session(2, null), s), 2);
      }
    });
  }

  it('the three games counted in the database', async () => {
    const ids = PEOPLE.map((p) => p.id);
    const s = (view: unknown) => ({ ...session(4, view), scores: { me: 30, 'bot-2': 50 } });
    for (const [id, view] of [['trivia', triviaView({ index: 1, total: 10, correct_counts: { me: 2 } })], ['word_chain', wordView({ order: ids, lives: { me: 2, 'bot-1': 0 } })], ['memory', memoryView({ pairs: { me: 1 }, moves: { me: 3 } })]] as const) {
      const table = read(await source(id), s(view));
      fine(id, table, 4);
      assert.equal(table!.groups[0]!.rows[0]!.key, 'bot-2', `${id}: the most points stand first`);
      assert.ok(table!.groups[0]!.rows[0]!.lead);
    }
  });
});
