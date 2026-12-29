import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { GAME_MANIFESTS } from '../catalog.ts';
import { addCrewLines, crewBlocked, crewCall, crewFit, crewGames, crewOpens, crewRange, crewSides, mapCrewState, readCrewEmote, type Crew, type CrewAction, type CrewLine } from '../crews.ts';

const game = (id: string) => GAME_MANIFESTS.find((g) => g.id === id)!;
const raw = (n: number, over: object = {}) => ({
  server_now: '2027-01-01T10:00:10Z', invites: [{ id: 'i', sender: { id: 'z', username: 'z' }, game_id: null, people: 2 }],
  crew: {
    id: 'c', code: 'ABCDEF', leader_id: 'p0', game_id: 'dodgeball', fill_seats: true, allow_bots: true, status: 'open', search_at: null, ask: false, room: null,
    members: Array.from({ length: n }, (_, i) => ({ user: { id: `p${i}`, username: `p${i}` }, user_id: `p${i}`, ready: i > 0, wish: null, here: true })), ...over,
  },
});
const crew = (n: number, over: object = {}): Crew => mapCrewState(raw(n, over)).crew!;

describe('groups before a game', () => {
  it('team games take a group of two to four as one side', () => {
    assert.deepEqual(GAME_MANIFESTS.filter((g) => g.crew).map((g) => g.id).toSorted(), ['balloons', 'copsrobbers', 'dodgeball', 'forbidden', 'giantball', 'hideseek']);
    assert.deepEqual(crewRange(game('dodgeball')), [2, 4]);
    // four people against four in one side, never more
    for (const g of GAME_MANIFESTS) if (g.crew) assert.ok(g.teams && g.crew.side * 2 <= g.maxPlayers, g.id);
  });

  it('says why a game does not suit the number of people', () => {
    assert.equal(crewFit(game('chess'), 2), null);
    assert.equal(crewFit(game('chess'), 3), 'many');
    assert.equal(crewFit(game('okey'), 4), null);
    assert.equal(crewFit(game('dodgeball'), 1), 'few');
    assert.equal(crewFit(game('hideseek'), 3), null);
    // every game that is offered suits some group
    for (const g of crewGames(GAME_MANIFESTS)) assert.ok([2, 3, 4].some((n) => crewFit(g, n) === null), g.id);
  });

  it('tells the leader what is missing', () => {
    const d = game('dodgeball');
    assert.equal(crewBlocked(crew(3), d), null);
    assert.equal(crewBlocked(crew(1), d), 'few');
    assert.equal(crewBlocked(crew(3, { game_id: null }), undefined), 'game');
    assert.equal(crewBlocked(crew(4, { game_id: 'chess' }), game('chess')), 'many');
    const c = crew(3);
    c.members[2]!.ready = false;
    assert.equal(crewBlocked(c, d), 'ready');
  });

  it('three with a closed place meet four; filled, they are four', () => {
    assert.deepEqual(crewSides(crew(3, { fill_seats: false }), game('dodgeball')), [3, 4]);
    assert.deepEqual(crewSides(crew(3), game('dodgeball')), [4, 4]);
    assert.equal(crewSides(crew(3, { game_id: 'okey' }), game('okey')), null);
  });

  it('opens a new match once, not one that is old', () => {
    const room = (at: string) => mapCrewState(raw(2, { room: { id: 'r', game_id: 'dodgeball', status: 'in_progress', at } }));
    assert.equal(crewOpens(room('2027-01-01T10:00:05Z'), new Set()), 'r');
    assert.equal(crewOpens(room('2027-01-01T10:00:05Z'), new Set(['r2027-01-01T10:00:05Z'])), null);
    assert.equal(crewOpens(room('2027-01-01T09:58:00Z'), new Set()), null);
    assert.equal(crewOpens(mapCrewState(raw(2)), new Set()), null);
  });

  it('an answer without a group, or a broken one, is no group', () => {
    assert.deepEqual(mapCrewState({ server_now: 'x', crew: null, invites: [] }), { available: true, now: 'x', crew: null, invites: [] });
    assert.equal(mapCrewState(null).crew, null);
    assert.equal(mapCrewState(raw(2)).invites[0]!.people, 2);
  });

  it('every action calls a function of the migration with its arguments', () => {
    const sql = readFileSync('supabase/migrations/20270221000000_game_groups.sql', 'utf8');
    const actions: CrewAction[] = [
      { type: 'create' }, { type: 'leave' }, { type: 'close' }, { type: 'go' }, { type: 'stop' }, { type: 'join', code: 'A' }, { type: 'respond', invite: 'i', accept: true },
      { type: 'remove', userId: 'u' }, { type: 'set', game: 'g' }, { type: 'say', ready: true }, { type: 'answer', computer: true },
    ];
    for (const a of actions) {
      const [name, args] = crewCall(a);
      const head = new RegExp(`function public\\.${name}\\(([^)]*)\\) returns jsonb`).exec(sql);
      assert.ok(head, name);
      assert.deepEqual(Object.keys(args).toSorted(), head[1]!.split(',').map((x) => x.trim().split(' ')[0]!).filter(Boolean).toSorted(), name);
    }
  });

  it('an emote counts only from somebody else of the group', () => {
    const c = crew(2);
    assert.deepEqual(readCrewEmote({ u: 'p1', a: 'dance', n: 3, more: 1 }, c, 'p0'), { u: 'p1', a: 'dance', n: 3 });
    for (const bad of [null, 'x', { u: 'p0', a: 'dance', n: 1 }, { u: 'stranger', a: 'dance', n: 1 }, { u: 'p1', a: 'x'.repeat(33), n: 1 }, { u: 'p1', a: 'dance' }]) assert.equal(readCrewEmote(bad, c, 'p0'), null);
  });

  it('lines of the chat stand once and in order, whichever way they came', () => {
    const line = (id: number) => ({ id }) as CrewLine;
    const some = addCrewLines([line(2)], [line(3), line(1), line(2), line(0)]);
    assert.deepEqual(some.map((l) => l.id), [1, 2, 3]);
    assert.equal(addCrewLines(some, [line(3)]), some);
    assert.equal(addCrewLines([], Array.from({ length: 130 }, (_, n) => line(n + 1))).length, 100);
  });
});
