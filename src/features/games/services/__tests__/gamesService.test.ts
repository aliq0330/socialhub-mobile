import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, describe, it } from 'node:test';

import { setActiveLanguage } from '../../../../core/i18n/translate.ts';
import { gameErrorText, mapGameError } from '../errors.ts';
import { SupabaseGamesService } from '../supabase/supabaseGamesService.ts';
import { unavailableGamesService } from '../unavailableGamesService.ts';

afterEach(() => setActiveLanguage('en'));

interface Call { name: string; args: Record<string, unknown> | undefined }
function fake(answer: (name: string) => { data?: unknown; error?: unknown } = () => ({})) {
  const calls: Call[] = [];
  const client = {
    rpc: (name: string, args?: Record<string, unknown>) => {
      calls.push({ name, args });
      return Promise.resolve({ data: null, error: null, ...answer(name) });
    },
  } as unknown as ConstructorParameters<typeof SupabaseGamesService>[0];
  return { calls, service: new SupabaseGamesService(client) };
}

/** Parameter names of every public game function in the migration. */
function signatures(): Map<string, string[]> {
  const sql = readFileSync(new URL('../../../../../supabase/migrations/20260901000000_games_phase7.sql', import.meta.url), 'utf8');
  const out = new Map<string, string[]>();
  for (const m of sql.matchAll(/create or replace function public\.(game_[a-z_]+)\(([^)]*)\)/g)) {
    const params = m[2]!.split(',').map((p) => p.trim().split(/\s+/)[0]!).filter(Boolean);
    out.set(m[1]!, params);
  }
  return out;
}

describe('games service calls the database functions with their real parameter names', () => {
  it('every call matches a function of the migration', async () => {
    const { calls, service } = fake();
    await service.catalog();
    await service.listRooms('trivia');
    await service.myRooms();
    await service.friendsPlaying();
    await service.createRoom({ gameId: 'trivia', name: '  Room  ', visibility: 'friends', maxPlayers: 6, minPlayers: 2, settings: { rounds: 5 }, allowSpectators: false });
    await service.joinRoom('r1');
    await service.joinByCode(' abc234 ', true);
    await service.leaveRoom('r1');
    await service.setReady('r1', true);
    await service.kick('r1', 'u2');
    await service.updateRoom('r1', { settings: { rounds: 15 } });
    await service.start('r1');
    await service.rematch('r1');
    await service.state('r1');
    await service.act('r1', 'a1', { type: 'answer', choice: 2 });
    await service.invite('r1', 'u2');
    await service.myInvites();
    await service.respondInvite('i1', true);
    await service.queueJoin('memory');
    await service.queueStatus();
    await service.queueLeave();
    await service.leaderboard(null, 'week', 'friends');
    await service.history('2026-12-01T00:00:00Z');
    const sigs = signatures();
    for (const c of calls) {
      const params = sigs.get(c.name);
      assert.ok(params, `${c.name} is not defined in the migration`);
      for (const key of Object.keys(c.args ?? {})) assert.ok(params.includes(key), `${c.name}: unknown parameter ${key}`);
    }
    const byName = (n: string) => calls.find((c) => c.name === n)!.args;
    assert.deepEqual(byName('game_create_room'), { game: 'trivia', room_name: 'Room', room_visibility: 'friends', max_people: 6, min_people: 2, room_settings: { rounds: 5 }, spectators: false });
    assert.deepEqual(byName('game_join_by_code'), { room_code: 'ABC234', as_spectator: true });
    assert.deepEqual(byName('game_update_room'), { room: 'r1', room_name: null, room_visibility: null, max_people: null, room_settings: { rounds: 15 }, spectators: null });
    assert.deepEqual(byName('game_act'), { room: 'r1', action_id: 'a1', action: { type: 'answer', choice: 2 } });
  });

  it('sends only an intent for a move, never a score', async () => {
    const { calls, service } = fake(() => ({ data: { ok: true, error: null, state: { room: { status: 'in_progress' } } } }));
    const r = await service.act('r1', 'a2', { type: 'flip', index: 3 });
    assert.ok(r.ok && r.value.ok && r.value.snapshot.room.status === 'in_progress');
    assert.ok(!JSON.stringify(calls[0]!.args).includes('score'));
  });

  it('maps server codes to translated text and keeps the code', async () => {
    const { service } = fake(() => ({ error: { message: 'room_full' } }));
    const r = await service.joinRoom('r1');
    assert.ok(!r.ok && r.error.code === 'room_full' && r.error.message === 'The room is full.');
    setActiveLanguage('tr');
    assert.equal(gameErrorText('not_your_turn'), 'Sıra sende değil.');
    assert.equal(mapGameError({ message: 'too_late' }).code, 'too_late');
    assert.equal(gameErrorText('something_else'), 'Bir sorun oluştu. Tekrar dene.');
  });

  it('without a backend every call says so instead of inventing games', async () => {
    const r = await unavailableGamesService.catalog();
    assert.ok(!r.ok && r.error.code === 'not_configured');
    const s = await unavailableGamesService.state('r1');
    assert.ok(!s.ok);
  });
});
