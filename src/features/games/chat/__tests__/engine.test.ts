import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, it } from 'node:test';

import { handle } from '../../../../../supabase/functions/game-referee/handler.ts';
import { chatEngine } from '../../games/chatEngines.ts';
import { serverGame } from '../../games/serverGames.ts';
import { GAME_DEFINITIONS } from '../../games/definitions.ts';
import type { CommittedStep, StoredMatch } from '../../referee/core.ts';
import type { RefAction } from '../../referee/types.ts';
import { spotOf } from '../../games/hoops/engine/engine.ts';
import { chatReferee, seededBy } from '../engine/judge.ts';
import { CHAT_GAMES, CHAT_ONLY, chatGame, shownScore } from '../engine/kinds.ts';
import { createReplay, skipTo, type Tape } from '../engine/tape.ts';

const A = '11111111-2222-4333-8444-555555555555';
const B = '22222222-2222-4333-8444-555555555555';
const SQL = readFileSync(new URL('../../../../../supabase/migrations/20270312000000_chat_games_more.sql', import.meta.url), 'utf8');

/** A solo round played by the computer, like the server drives it: every state goes through JSON. */
function round(id: string, seed: string, level: 'easy' | 'hard' = 'hard') {
  const def = chatGame(id)!;
  const game = serverGame(id)!;
  const start = 1_900_000_000_000;
  let now = start;
  let row: StoredMatch = { players: [A], active: [A], phase: 'start', round: 0, deadline: null, state: { settings: def.settings } };
  let last: CommittedStep | null = null;
  const rand = seededBy(`${seed}-computer`);
  const moves: { t: number; action: RefAction }[] = [];
  const run = (action: RefAction | null) => {
    const out = chatReferee(game, { kind: 'solo', seed, want: null, match: row }, action ? { actor: A, action } : null, { now, rand: () => { throw new Error('a solo round has no other chance than its seed'); } });
    if (out.step) {
      last = JSON.parse(JSON.stringify(out.step)) as CommittedStep;
      row = { ...row, phase: last.phase, round: last.round, deadline: last.deadline, state: last.state };
    }
    return out.error;
  };
  run(null);
  const first = last!;
  for (let i = 0; i < 400 && !last!.done; i += 1) {
    const view = last!.state.views[A];
    now += Math.max(400, game.think?.(view, A, level, rand) ?? 1500);
    if (row.deadline !== null && row.deadline <= now) { run(null); continue; }
    const action = game.bot!(last!.state.views[A], A, level, rand);
    if (!action) continue;
    const t = now - start;
    if (run(action) === null) moves.push({ t, action });
  }
  assert.ok(last!.done, `${id} ends`);
  return { first, last: last!, tape: { gameId: id, seed, settings: def.settings, moves } satisfies Tape };
}

/** What later migrations added to the settings of a game in a chat (a new setting of the game itself). */
const MIGRATIONS = new URL('../../../../../supabase/migrations/', import.meta.url);
const ADDED = readdirSync(MIGRATIONS).filter((f) => f > '20270312').sort().flatMap((f) => [...readFileSync(new URL(f, MIGRATIONS), 'utf8').matchAll(/update public\.chat_game_kinds set settings = settings \|\| '(\{.*?\})'::jsonb where game_id = '(\w+)'/g)]);
const later = (id: string): object => Object.assign({}, ...ADDED.filter((m) => m[2] === id).map((m) => JSON.parse(m[1]!) as object)) as object;

describe('games of a chat', () => {
  it('the server has the same list', () => {
    const rows = [...SQL.slice(SQL.indexOf('insert into public.chat_game_kinds')).matchAll(/^ {2}\('(\w+)', '(\w+)', (\d), '(\{.*?\})', '(\{.*?\})', (true|false), (true|false), (\d+)\)/gm)];
    const picks = (m: RegExpMatchArray) => JSON.parse(m[5]!) as Record<string, unknown[]>;
    assert.deepEqual(
      rows.map((m) => ({ id: m[1], kind: m[2], maxSeats: Number(m[3]), settings: { ...(JSON.parse(m[4]!) as object), ...later(m[1]!) } as unknown, picks: Object.keys(picks(m)), secret: m[6] === 'false' })),
      CHAT_GAMES.map((g) => ({ id: g.id, kind: g.kind, maxSeats: g.maxSeats, settings: g.settings, picks: g.picks ?? [], secret: g.secret ?? false })),
    );
    assert.deepEqual(rows.map((m) => Number(m[8])), CHAT_GAMES.map((_, i) => i + 1));
    assert.deepEqual(rows.filter((m) => m[7] === 'true').map((m) => m[1]), ['categories'], 'sheets are compared');
    // what may be asked for is what the game itself knows
    for (const m of rows) for (const [key, values] of Object.entries(picks(m))) {
      const def = GAME_DEFINITIONS.find((d) => d.manifest.id === m[1])!.settings.find((x) => x.key === key)!;
      assert.ok(def.kind === 'choice');
      assert.deepEqual(values, def.options);
    }
  });

  it('the settings are ones the game knows (one hole, one rack and one round are the short ones of a chat)', () => {
    for (const g of CHAT_GAMES) {
      const def = GAME_DEFINITIONS.find((d) => d.manifest.id === g.id)!;
      for (const [key, value] of Object.entries(g.settings)) {
        const s = def.settings.find((x) => x.key === key);
        assert.ok(s, `${g.id}.${key}`);
        if ((g.id === 'hoops' && key === 'racks') || (g.id === 'golf' && key === 'holes') || (g.id === 'categories' && key === 'rounds') || (g.id === 'chess' && key === 'minutes')) continue;
        if (s.kind === 'choice') assert.ok((s.options as readonly unknown[]).includes(value), `${g.id}.${key}`);
        else if (s.kind === 'number') assert.ok(Number(value) >= s.min && Number(value) <= s.max, `${g.id}.${key}`);
      }
      assert.equal(Object.keys(g.settings).length, def.settings.length, g.id);
    }
    for (const id of CHAT_ONLY) assert.ok(chatGame(id));
  });

  it('the same seed gives everybody the same course, another one another', () => {
    const holes = new Set(Array.from({ length: 30 }, (_, i) => (round('golf', `s${i}`).first.state.engine as { course: string[] }).course[0]));
    assert.ok(holes.size > 5);
    const one = round('golf', 'same').first.state.engine as { course: string[] };
    assert.deepEqual((round('golf', 'same', 'easy').first.state.engine as { course: string[] }).course, one.course);
    assert.equal(one.course.length, 1);
    const spots = new Set(Array.from({ length: 40 }, (_, i) => spotOf(round('hoops', `h${i}`).first.state.engine as Parameters<typeof spotOf>[0]).id));
    assert.ok(spots.size >= 5, [...spots].join());
  });

  for (const id of ['hoops', 'golf', 'bowling']) {
    it(`${id}: a finished round played again from its tape ends the same`, () => {
      for (const seed of ['a', 'b', 'c', 'd']) {
        const { last, tape } = round(id, seed);
        const again = createReplay(serverGame(id)!, A, JSON.parse(JSON.stringify(tape)) as Tape);
        // at the pace of a screen, not move by move
        let end = again.at(0);
        for (let ms = 0; ms < again.length + 90_000 && !end.done; ms += 137) end = again.at(ms);
        assert.ok(end.done);
        assert.equal(end.state.scores[A], last.state.scores[A], `${id} ${seed}`);
        assert.equal(again.next(), null);
      }
    });
  }

  it('the time of thinking is left out while watching', () => {
    assert.equal(skipTo(3000, 1000, 60_000), 3000);
    assert.equal(skipTo(8100, 1000, 60_000), 58_500);
    assert.equal(skipTo(8100, 1000, 9000), 8100);
    assert.equal(skipTo(8100, 1000, null), 8100);
  });

  for (const id of ['fourup', 'battleship', 'pool', 'word_chain', 'sketch', 'chess', 'checkers', 'mangala']) {
    it(`${id}: a duel without a clock, begun by the one who shall`, () => {
      const def = chatGame(id)!;
      const game = chatEngine(id)!;
      for (const want of [A, B]) {
        const rand = seededBy(`${id}${want}`);
        let now = 1_900_000_000_000;
        let row: StoredMatch = { players: [A, B], active: [A, B], phase: 'start', round: 0, deadline: null, state: { settings: def.settings } };
        let out = chatReferee(game, { kind: 'turn', seed: 's', want, match: row }, null, { now, rand });
        const store = () => { const s = JSON.parse(JSON.stringify(out.step)) as CommittedStep; row = { ...row, phase: s.phase, round: s.round, deadline: s.deadline, state: s.state }; return s; };
        let last = store();
        assert.deepEqual(out.waiting, id === 'battleship' ? [A, B] : [want]);
        for (let i = 0; i < 400 && !last.done; i += 1) {
          // days go by between two moves
          now += 20 * 3_600_000;
          assert.ok(out.waiting.length > 0);
          const who = out.waiting[0]!;
          const action = game.bot!(last.state.views[who], who, id === 'chess' || id === 'checkers' ? 'easy' : 'hard', rand)!;
          const next = chatReferee(game, { kind: 'turn', seed: 's', want, match: row }, { actor: who, action }, { now, rand });
          assert.equal(next.error, null, `${id}: ${JSON.stringify(action)}`);
          out = next;
          last = store();
        }
        assert.ok(last.done, id);
        assert.deepEqual(out.waiting, []);
      }
    });
  }

  it('golf shows strokes', () => {
    assert.equal(shownScore('golf', 8), 1);
    assert.equal(shownScore('hoops', 8), 8);
  });

  it('Hafıza shows moves, and none for a board that was not cleared', () => {
    const m = serverGame('memory')!;
    for (const misses of [0, 3, 10]) {
      let now = 1_900_000_000_000;
      let row: StoredMatch = { players: [A], active: [A], phase: 'start', round: 0, deadline: null, state: { settings: chatGame('memory')!.settings } };
      const go = (action: RefAction | null) => {
        const out = chatReferee(m, { kind: 'solo', seed: 'cards', want: null, match: row }, action ? { actor: A, action } : null, { now, rand: Math.random });
        assert.equal(out.error, null);
        row = { ...row, phase: out.step!.phase, round: out.step!.round, deadline: out.step!.deadline, state: out.step!.state };
        return out.step!;
      };
      let last = go(null);
      const deck = (last.state.engine as { deck: number[] }).deck;
      for (let i = 0; i < misses; i += 1) {
        const other = deck.findIndex((x) => x !== deck[0]);
        go({ type: 'flip', index: 0 }); go({ type: 'flip', index: other });
        now += 5000;
        go(null);
      }
      for (let c = 0; c < 8; c += 1) { deck.forEach((x, index) => { if (x === c) last = go({ type: 'flip', index }); }); }
      assert.ok(last.done);
      assert.equal(shownScore('memory', last.state.scores[A]!), 8 + misses);
    }
    assert.equal(shownScore('memory', 300), null);
  });
});

describe('the referee function and a chat', () => {
  const CHAT = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const ACT = 'cccccccc-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const ENV = { url: 'https://example.supabase.co', serviceKey: 'service-key-for-tests' };
  const run = async (opened: unknown, body: Record<string, unknown>, conflicts = 0) => {
    const calls: { name: string; body: Record<string, unknown> }[] = [];
    let left = conflicts;
    const http = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: A }));
      const name = url.split('/rpc/')[1] ?? '';
      calls.push({ name, body: JSON.parse(String(init?.body)) as Record<string, unknown> });
      if (name === 'chat_judge_open') return new Response(JSON.stringify(opened));
      if (left > 0) { left -= 1; return new Response('{"conflict":true}'); }
      return new Response('{"state":{"card":{}}}');
    }) as typeof fetch;
    const res = await handle(new Request('https://x', { method: 'POST', headers: { Authorization: 'Bearer good' }, body: JSON.stringify(body) }), ENV, http);
    return { status: res.status, out: (await res.json()) as { ok?: boolean; error?: string | null }, calls };
  };
  const SOLO = { session: CHAT, game_id: 'hoops', kind: 'solo', seed: 'x', want: A, version: 0, now_ms: 1_900_000_000_000, match: { players: [A], active: [A], phase: 'start', round: 0, deadline: null, state: { settings: { racks: 1, seconds: 30, aid: 'normal', moving: 'off' } } } };

  it('a tick deals the round, a move is judged and written on the tape', async () => {
    const a = await run(SOLO, { chat: CHAT }, 1);
    assert.equal(a.status, 200);
    const commit = a.calls.filter((c) => c.name === 'chat_judge_commit');
    assert.equal(commit.length, 2, 'once more after a conflict');
    const step = commit[1]!.body.p_step as CommittedStep;
    assert.equal(commit[1]!.body.p_action, null);
    const b = await run({ ...SOLO, version: 1, now_ms: 1_900_000_005_000, match: { ...SOLO.match, phase: step.phase, round: 1, deadline: step.deadline, state: step.state } }, { chat: CHAT, action_id: ACT, action: { type: 'shoot', from: 0, throws: [{ side: 0, power: 500, t: 900 }] } });
    assert.deepEqual(b.out.error, null);
    const c = b.calls.find((x) => x.name === 'chat_judge_commit')!.body;
    assert.equal(c.p_action_id, ACT);
    assert.equal((c.p_action as { type: string }).type, 'shoot');
  });

  it('a refused move leaves no trace, and only games of a chat are judged here', async () => {
    const r = await run({ ...SOLO, version: 1 }, { chat: CHAT, action_id: ACT, action: { type: 'dance' } });
    assert.equal(r.out.ok, false);
    assert.equal(r.calls.at(-1)!.body.p_action_id, null);
    assert.equal(r.calls.at(-1)!.body.p_action, null);
    for (const game_id of ['ludo', 'hockey']) assert.equal((await run({ ...SOLO, game_id }, { chat: CHAT })).out.error, 'unknown_game');
    assert.equal((await run({}, { chat: CHAT, action_id: ACT, action: { type: 'x' } })).out.error, 'not_in_progress');
    assert.equal((await run({}, { chat: 'nonsense' })).status, 400);
  });
});
