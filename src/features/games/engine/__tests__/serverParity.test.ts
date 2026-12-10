import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { GAME_MANIFESTS, GAME_SETTINGS } from '../catalog.ts';
import { ROOM_TRANSITIONS } from '../lifecycle.ts';
import { tolerance } from '../matchmaking.ts';
import { MEMORY_DIFFICULTIES, MEMORY_SECONDS, boardSize } from '../rules/memory.ts';
import { TRIVIA_CATEGORIES, TRIVIA_ROUNDS, TRIVIA_SECONDS } from '../rules/trivia.ts';
import { WORD_MAX_WORDS, WORD_SECONDS } from '../rules/word.ts';
import { ROOM_STATUSES } from '../types.ts';
import { GAME_CODE_KEYS } from '../../services/errors.ts';

/**
 * The server is the judge; the client mirrors a few of its numbers to show the right forms and texts. These tests read the
 * migration itself, so a change on one side without the other fails here instead of on a phone.
 */
const SQL = readFileSync(new URL('../../../../../supabase/migrations/20260901000000_games_phase7.sql', import.meta.url), 'utf8');

describe('client mirrors match the migration', () => {
  it('seeds the same games (id, category, version, seats, minutes, icon) as GAME_MANIFESTS', () => {
    const seeds = [...SQL.matchAll(/\('([a-z_]+)', '([a-z]+)', '(\d+\.\d+\.\d+)', (\d+), (\d+), (true|false), (true|false), (\d+), '([a-z-]+)', \d+,/g)];
    assert.equal(seeds.length, GAME_MANIFESTS.length);
    for (const m of GAME_MANIFESTS) {
      const s = seeds.find((x) => x[1] === m.id);
      assert.ok(s, `${m.id} is not seeded`);
      assert.deepEqual([s[2], s[3], Number(s[4]), Number(s[5]), s[6] === 'true', s[7] === 'true', Number(s[8]), s[9]], [m.category, m.version, m.minPlayers, m.maxPlayers, m.teams, m.spectators, m.estimatedMinutes, m.icon], m.id);
    }
  });

  it('uses the same room statuses and transitions', () => {
    const check = SQL.match(/status\s+text not null default 'waiting' check \(status in \(([^)]+)\)\)/);
    assert.ok(check, 'game_rooms.status check not found');
    assert.deepEqual(check[1]!.split(',').map((x) => x.trim().replace(/'/g, '')), [...ROOM_STATUSES]);
    assert.deepEqual(Object.keys(ROOM_TRANSITIONS), [...ROOM_STATUSES]);
  });

  it('validates the same settings', () => {
    assert.ok(SQL.includes(`t not in (${['mixed', ...TRIVIA_CATEGORIES].map((c) => `'${c}'`).join(', ')})`), 'trivia categories');
    assert.ok(SQL.includes(`n not in (${TRIVIA_ROUNDS.join(', ')})`), 'trivia rounds');
    assert.ok(SQL.includes(`greatest(${TRIVIA_SECONDS.min}, least(${TRIVIA_SECONDS.max}, coalesce((v->>'seconds')::int, ${TRIVIA_SECONDS.default})))`), 'trivia seconds');
    assert.ok(SQL.includes(`greatest(${WORD_SECONDS.min}, least(${WORD_SECONDS.max}, coalesce((v->>'seconds')::int, ${WORD_SECONDS.default})))`), 'word seconds');
    assert.ok(SQL.includes(`greatest(${WORD_MAX_WORDS.min}, least(${WORD_MAX_WORDS.max}, coalesce((v->>'max_words')::int, ${WORD_MAX_WORDS.default})))`), 'word max');
    assert.ok(SQL.includes(`t not in (${MEMORY_DIFFICULTIES.map((c) => `'${c}'`).join(', ')})`), 'memory difficulty');
    assert.ok(SQL.includes(`greatest(${MEMORY_SECONDS.min}, least(${MEMORY_SECONDS.max}, coalesce((v->>'seconds')::int, ${MEMORY_SECONDS.default})))`), 'memory seconds');
    for (const d of MEMORY_DIFFICULTIES) {
      const { cols, rows } = boardSize(d);
      assert.ok(d === 'expert' ? SQL.includes(`else array[${cols}, ${rows}]`) : SQL.includes(`when '${d}' then array[${cols}, ${rows}]`), d);
    }
    assert.deepEqual(Object.keys(GAME_SETTINGS).sort(), GAME_MANIFESTS.map((m) => m.id).sort());
  });

  it('scores trivia and widens matchmaking with the same formulas', () => {
    assert.ok(SQL.includes('100 + floor(50.0 * greatest(0, secs * 1000 - greatest(0, elapsed_ms)) / (secs * 1000))::int'));
    assert.ok(SQL.includes('least(2000, 150 + 10 * greatest(0, floor(waited_seconds))::int)'));
    assert.equal(tolerance(0), 150);
  });

  it('has a translated message for every error code the functions raise', () => {
    const raised = new Set([...SQL.matchAll(/raise exception '([a-z_]+)'/g)].map((m) => m[1]!));
    const answered = new Set([...SQL.matchAll(/'error', '([a-z_]+)'/g)].map((m) => m[1]!));
    const shared = new Set(['not_signed_in', 'not_found', 'rate_limited', 'blocked']);
    const missing = [...raised, ...answered].filter((c) => !GAME_CODE_KEYS[c] && !shared.has(c));
    assert.deepEqual(missing, []);
  });

  it('keeps every game table behind RLS and grants functions only to signed-in users', () => {
    const tables = [...SQL.matchAll(/create table if not exists public\.([a-z_]+)/g)].map((m) => m[1]!);
    assert.ok(tables.length >= 10);
    for (const t of tables) assert.ok(SQL.includes(`alter table public.${t} enable row level security`), `${t}: RLS`);
    assert.ok(!/grant [a-z, ]+ on (table )?public\.game_[a-z_]+ to (anon|authenticated)/.test(SQL), 'no direct table grants on game tables');
    assert.ok(!/grant execute on function public\.game_[a-z_]+\([^)]*\) to anon/.test(SQL), 'no game function for anon');
  });
});
