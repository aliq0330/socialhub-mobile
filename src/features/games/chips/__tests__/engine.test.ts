import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import { STAKES } from '../../games/okey/rules.ts';
import { SupabaseGamesService } from '../../services/supabase/supabaseGamesService.ts';
import { CHIP_GAMES, chipPrizes, chosenTable, firstTable, freeChips, hasChips, playsInPairs, mapChipMatch, mapChipRoom, mapChipsMe, type ChipsMe } from '../engine.ts';

const SQL = readFileSync(new URL('../../../../../supabase/migrations/20270125000000_game_chips.sql', import.meta.url), 'utf8');
const NOW = Date.parse('2027-01-25T12:00:00Z');
const raw = (over: Record<string, unknown> = {}) => ({
  game_id: 'batak', balance: 1000, on_table: 0, level: 3, seats: 4, server_now: '2027-01-25T12:00:00Z',
  tables: [{ stake: 250, min_level: 3, refusal: null }, { stake: 50, min_level: 1, refusal: null }, { stake: 1000, min_level: 6, refusal: 'chips_level' }],
  free: { amount: 200, below: 200, hours: 4, low: false, next_at: null }, recent: [{ id: 1, delta: 1000, kind: 'start', at: '2027-01-25T11:00:00Z' }], ...over,
});
const me = (over: Record<string, unknown> = {}): ChipsMe => mapChipsMe(raw(over), NOW) as ChipsMe;

describe('chips: the server and the app speak about the same games', () => {
  test('the list of chip games is the one in the migration', () => {
    const block = SQL.slice(SQL.indexOf('insert into public.chip_games'));
    const ids = [...block.slice(0, block.indexOf(';')).matchAll(/\('([a-z0-9_]+)'/g)].map((m) => m[1]);
    // Air hockey went into the chats: the server closed its tables, so the app must not offer them.
    assert.match(readFileSync(new URL('../../../../../supabase/migrations/20270309000000_chat_games.sql', import.meta.url), 'utf8'), /update public\.chip_games set is_active = false where game_id = 'hockey'/);
    assert.deepEqual(ids.filter((id) => id !== 'hockey').sort(), [...CHIP_GAMES].sort());
    assert.equal(CHIP_GAMES.length, 17);
    assert.equal(hasChips('hockey'), false);
  });
  test('friendly games have none', () => {
    for (const id of ['trivia', 'vampire', 'estate', 'bowling']) assert.equal(hasChips(id), false, id);
  });
  test('the Okey tables are the ordinary three', () => assert.deepEqual([...STAKES], [50, 250, 1000]));
});

describe('chips: reading an answer', () => {
  test('tables come in order, unknown refusals close the table', () => {
    assert.deepEqual(me().tables.map((x) => x.stake), [50, 250, 1000]);
    assert.equal(me({ tables: [{ stake: 50, refusal: 'something_new' }] }).tables[0]?.refusal, 'chips_table');
    assert.equal(mapChipsMe(null, NOW), null);
  });
  test('a friendly room and a friendly match are null', () => {
    assert.equal(mapChipRoom(null), null);
    assert.equal(mapChipMatch(null), null);
    assert.deepEqual(mapChipRoom({ stake: 50, pot: 150, short: ['a', 3] }), { stake: 50, pot: 150, short: ['a'] });
    assert.equal(mapChipMatch({ stake: 50, pot: 100, status: 'settled', players: [{ user_id: 'a', payout: 100, net: 50 }] })?.players[0]?.net, 50);
  });
});

describe('chips: which table is chosen', () => {
  test('the smallest table I can sit at, but family games start friendly', () => {
    assert.equal(firstTable('batak', me()), 50);
    assert.equal(firstTable('ludo', me()), 0);
    assert.equal(firstTable('batak', null), 0);
    assert.equal(firstTable('batak', me({ tables: [{ stake: 50, min_level: 1, refusal: 'chips_short' }] })), 0);
  });
  test('a wish holds while the table is open to me', () => {
    assert.equal(chosenTable('batak', me(), 250), 250);
    assert.equal(chosenTable('batak', me(), 0), 0);
    assert.equal(chosenTable('batak', me(), null), 50);
    assert.equal(chosenTable('batak', me(), 1000), 0, 'closed: friendly');
    assert.equal(chosenTable('batak', me(), 77), 0, 'no such table');
    assert.equal(chosenTable('batak', null, 50), 0, 'no chips here');
  });
});

describe('chips: what a table pays', () => {
  test('two people: all to the winner; more: the second gets the entry back; nothing is made or lost', () => {
    assert.deepEqual(chipPrizes(50, 2), { pot: 100, first: 100, second: 0 });
    assert.deepEqual(chipPrizes(250, 4), { pot: 1000, first: 750, second: 250 });
    for (const stake of [50, 250, 500, 1000]) for (let n = 2; n <= 6; n++) { const p = chipPrizes(stake, n); assert.equal(p.first + p.second, p.pot); }
  });
});

test('chips: pairs only with four people and the setting of the game', () => {
  assert.equal(playsInPairs({ sides: 'pairs' }, 4), true);
  assert.equal(playsInPairs({ sides: 'pairs' }, 3), false);
  assert.equal(playsInPairs({ sides: 'single' }, 4), false);
});

describe('chips: the free ones', () => {
  const low = (next: string | null) => me({ free: { amount: 200, below: 200, hours: 4, low: true, next_at: next } });
  test('not while there are enough; at once the first time; then with a countdown on the server clock', () => {
    assert.deepEqual(freeChips(me(), NOW), { state: 'none' });
    assert.deepEqual(freeChips(low(null), NOW), { state: 'ready' });
    assert.deepEqual(freeChips(low('2027-01-25T13:00:00Z'), NOW), { state: 'wait', wait: 3_600_000 });
    assert.deepEqual(freeChips(low('2027-01-25T13:00:00Z'), NOW + 3_600_000), { state: 'ready' });
  });
  test('a phone whose clock is wrong counts the same', () => {
    const wrong = NOW + 5 * 3_600_000;
    const m = mapChipsMe(raw({ free: { amount: 200, below: 200, hours: 4, low: true, next_at: '2027-01-25T13:00:00Z' } }), wrong) as ChipsMe;
    assert.deepEqual(freeChips(m, wrong), { state: 'wait', wait: 3_600_000 });
  });
});

describe('chips: the calls', () => {
  const service = (answer: { data?: unknown; error?: unknown }) => {
    const calls: { fn: string; args: unknown }[] = [];
    const client = { rpc: (fn: string, args: unknown) => { calls.push({ fn, args }); return Promise.resolve({ data: answer.data ?? null, error: answer.error ?? null }); } };
    return { calls, s: new SupabaseGamesService(client as never) };
  };
  const input = { gameId: 'batak', name: ' Masa ', visibility: 'public' as const, minPlayers: 4, maxPlayers: 4, settings: {}, allowSpectators: true };
  test('a friendly table uses the old functions, a chip table the new ones, and no amount but the chosen table is sent', async () => {
    const { calls, s } = service({ data: 'room' });
    await s.createRoom(input);
    await s.createRoom({ ...input, stake: 50 });
    await s.queueJoin('batak');
    await s.queueJoin('batak', 250);
    assert.deepEqual(calls.map((c) => c.fn), ['game_create_room', 'game_create_table', 'game_queue_join', 'game_queue_join_table']);
    assert.deepEqual(calls[3]?.args, { game: 'batak', stake: 250 });
  });
  test('a database that does not know chips yet means: no chips, not an error', async () => {
    const r = await service({ error: { code: 'PGRST202', message: 'no function' } }).s.chipsMe('batak');
    assert.deepEqual(r, { ok: true, value: null });
    const other = await service({ error: { code: 'P0001', message: 'chips_wait' } }).s.chipsFree('batak');
    assert.equal(other.ok, false);
    if (!other.ok) assert.equal(other.error.code, 'chips_wait');
  });
});
