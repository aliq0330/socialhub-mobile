import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, it } from 'node:test';

import { GAME_MANIFESTS, GAME_SETTINGS } from '../catalog.ts';
import { ROOM_TRANSITIONS } from '../lifecycle.ts';
import { AFTER_FIRST, COUNTDOWN_SECONDS, RACE_LIMIT } from '../../games/subway/engine/race.ts';
import { COURSE_IDS, LEVEL_IDS } from '../../games/subway/engine/rules.ts';
import { RACE_LIMIT_SECONDS } from '../../games/racing/engine/config.ts';
import { TRACKS } from '../../games/racing/engine/tracks.ts';
import { RACING_LAPS, RACING_TRACK_IDS } from '../../games/racing/room.ts';
import { tolerance } from '../matchmaking.ts';
import { MEMORY_DIFFICULTIES, MEMORY_SECONDS, boardSize } from '../../games/memory/rules.ts';
import { TRIVIA_CATEGORIES, TRIVIA_ROUNDS, TRIVIA_SECONDS } from '../../games/trivia/rules.ts';
import { WORD_MAX_WORDS, WORD_SECONDS } from '../../games/word_chain/rules.ts';
import { ROOM_STATUSES } from '../types.ts';
import { GAME_CODE_KEYS } from '../../services/errors.ts';

/**
 * The server is the judge; the client mirrors a few of its numbers to show the right forms and texts. These tests read the
 * migration itself, so a change on one side without the other fails here instead of on a phone.
 */
const SQL = readFileSync(new URL('../../../../../supabase/migrations/20260901000000_games_phase7.sql', import.meta.url), 'utf8');
const SQL2 = readFileSync(new URL('../../../../../supabase/migrations/20261001000000_games_venue_chat.sql', import.meta.url), 'utf8');
const COURIERS = readFileSync(new URL('../../../../../supabase/migrations/20270126000000_wind_couriers.sql', import.meta.url), 'utf8');
const SUBWAY = readFileSync(new URL('../../../../../supabase/migrations/20261212000000_subway_race.sql', import.meta.url), 'utf8');
const RACING = readFileSync(new URL('../../../../../supabase/migrations/20261212100000_racing_race.sql', import.meta.url), 'utf8');
/** The last migration that says which circuits there are. */
const RACING_WORLDS = readFileSync(new URL('../../../../../supabase/migrations/20270202000000_racing_worlds.sql', import.meta.url), 'utf8');
/** Every migration that seeds referee games (docs/GAME-REFEREE.md). */
const MIGRATIONS = new URL('../../../../../supabase/migrations/', import.meta.url);
/** Games that a later migration takes out of the app again. */
const GONE = readdirSync(MIGRATIONS).filter((f) => /_remove_\w+\.sql$/.test(f)).map((f) => /gid\s+constant text := '(\w+)'/.exec(readFileSync(new URL(f, MIGRATIONS), 'utf8'))![1]!);
const REFEREE = readdirSync(MIGRATIONS).filter((f) => /_(games_wave\d+|rooms)\.sql$/.test(f)).map((f) => readFileSync(new URL(f, MIGRATIONS), 'utf8')).join('\n');

/** A game that became another one later (new settings): the last migration that gives it a version says which. */
const RENEWED = new Map(readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort().flatMap((f) => [...readFileSync(new URL(f, MIGRATIONS), 'utf8').matchAll(/update public\.games set version = '(\d+\.\d+\.\d+)'[^;]*?where id = '(\w+)'/g)].map((x): [string, string] => [x[2]!, x[1]!])));

describe('client mirrors match the migration', () => {
  it('seeds the same games (id, category, version, seats, minutes, icon) as GAME_MANIFESTS', () => {
    const seeds = [...(SQL + SUBWAY + RACING + REFEREE).matchAll(/\('([a-z0-9_]+)', '([a-z]+)', '(\d+\.\d+\.\d+)', (\d+), (\d+), (true|false), (true|false), (\d+), '([a-z-]+)', \d+,/g)].filter((x) => !GONE.includes(x[1]!));
    assert.deepEqual(GONE, ['nightfall']);
    assert.equal(seeds.length, GAME_MANIFESTS.length);
    for (const m of GAME_MANIFESTS) {
      const s = seeds.find((x) => x[1] === m.id);
      assert.ok(s, `${m.id} is not seeded`);
      assert.deepEqual([s[2], RENEWED.get(m.id) ?? s[3], Number(s[4]), Number(s[5]), s[6] === 'true', s[7] === 'true', Number(s[8]), s[9]], [m.category, m.version, m.minPlayers, m.maxPlayers, m.teams, m.spectators, m.estimatedMinutes, m.icon], m.id);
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

  it('venue and chat functions: every raised code is translated (chat codes go through the shared chat mapping)', () => {
    const raised = new Set([...SQL2.matchAll(/raise exception '([a-z_]+)'/g)].map((m) => m[1]!));
    const shared = new Set(['not_signed_in', 'not_found', 'rate_limited', 'blocked', 'not_member', 'forbidden', 'closed', 'muted', 'conflict']);
    assert.deepEqual([...raised].filter((c) => !GAME_CODE_KEYS[c] && !shared.has(c)), []);
  });

  it('venue and chat functions: definer with empty search_path, signed-in users only, helpers internal', () => {
    const fns = [...SQL2.matchAll(/create or replace function public\.([a-z_]+)\(/g)].map((m) => m[1]!);
    assert.ok(fns.includes('game_join_from_chat') && fns.includes('game_create_venue_room'));
    const bodies = SQL2.split('create or replace function ').slice(1);
    for (const b of bodies) assert.ok(/security definer set search_path = ''/.test(b.slice(0, 400)), b.slice(0, 60));
    const grant = SQL2.slice(SQL2.lastIndexOf('grant execute on function'));
    for (const f of fns.filter((n) => n.startsWith('game_'))) assert.ok(grant.includes(`public.${f}(`), `${f} granted to authenticated`);
    for (const f of fns.filter((n) => n.startsWith('_game_venue') || n.startsWith('_game_chat'))) assert.ok(!grant.includes(`public.${f}(`), `${f} stays internal`);
    assert.ok(!/to anon/.test(SQL2), 'nothing for anon');
    assert.ok(SQL2.includes("'game_invite'") && !/send_message/.test(SQL2.replace(/--.*$/gm, '')), 'send_message is not changed: clients cannot send a game_invite');
  });

  it('keeps every game table behind RLS and grants functions only to signed-in users', () => {
    const tables = [...SQL.matchAll(/create table if not exists public\.([a-z_]+)/g)].map((m) => m[1]!);
    assert.ok(tables.length >= 10);
    for (const t of tables) assert.ok(SQL.includes(`alter table public.${t} enable row level security`), `${t}: RLS`);
    assert.ok(!/grant [a-z, ]+ on (table )?public\.game_[a-z_]+ to (anon|authenticated)/.test(SQL), 'no direct table grants on game tables');
    assert.ok(!/grant execute on function public\.game_[a-z_]+\([^)]*\) to anon/.test(SQL), 'no game function for anon');
  });

  it('subway race: the same seats, autoStart, clocks and translated codes as the migration', () => {
    const m = GAME_MANIFESTS.find((x) => x.id === 'subway')!;
    assert.ok(m.autoStart && SUBWAY.includes('"autoStart": true'), 'autoStart on both sides');
    const fields = Object.fromEntries((GAME_SETTINGS.subway ?? []).map((f) => [f.key, f]));
    const options = (k: string) => (fields[k]?.kind === 'choice' ? [...fields[k].options] : []);
    assert.deepEqual(options('course'), [...COURSE_IDS]);
    assert.ok(COURIERS.includes(`if t not in (${COURSE_IDS.map((x) => `'${x}'`).join(', ')})`), 'courses');
    assert.deepEqual(options('difficulty'), [...LEVEL_IDS]);
    assert.ok(COURIERS.includes(`'difficulty', 'easy') not in (${LEVEL_IDS.map((x) => `'${x}'`).join(', ')})`), 'levels');
    assert.ok(SUBWAY.includes(`when 'countdown' then ${COUNTDOWN_SECONDS} when 'limit_ms' then ${RACE_LIMIT * 1000} when 'after_first_ms' then ${AFTER_FIRST * 1000}`), 'race clocks');
    const raised = new Set([...(SUBWAY + COURIERS).matchAll(/raise exception '([a-z_]+)'/g)].map((x) => x[1]!));
    const shared = new Set(['not_signed_in', 'not_found', 'rate_limited']);
    assert.deepEqual([...raised].filter((c) => !GAME_CODE_KEYS[c] && !shared.has(c)), []);
  });

  it('subway race: definer functions, service-only submissions, signed-in-only reads, RLS on the runs', () => {
    const bodies = [SUBWAY, COURIERS].flatMap((x) => x.split('create or replace function ').slice(1));
    for (const b of bodies.filter((x) => !x.startsWith('public._game_settings(') && !x.startsWith('public._subway_const(') && !x.startsWith('public._subway_since('))) {
      assert.ok(/security definer set search_path = ''/.test(b.slice(0, 400)), b.slice(0, 60));
    }
    assert.ok(SUBWAY.includes('alter table public.subway_runs enable row level security') && SUBWAY.includes('revoke all on public.subway_runs from anon, authenticated'));
    assert.match(SUBWAY, /grant execute on function public\.subway_submit_open\(uuid, text, uuid\), public\.subway_submit_record\([^)]*\)\s+to service_role;/);
    assert.ok(!/subway_submit_[a-z]+\([^)]*\)[^;]*to authenticated/.test(SUBWAY), 'clients cannot submit');
    assert.ok(!/subway_submit_[a-z]+\([^)]*\)[^;]*to authenticated/.test(COURIERS), 'clients still cannot submit');
    assert.ok(!/to anon/.test(SUBWAY + COURIERS), 'nothing for anon');
  });

  it('racing: the same seats, autoStart, settings, clock and translated codes as the migration', () => {
    const m = GAME_MANIFESTS.find((x) => x.id === 'racing')!;
    assert.ok(m.autoStart && RACING.includes('"autoStart": true'), 'autoStart on both sides');
    const fields = Object.fromEntries((GAME_SETTINGS.racing ?? []).map((f) => [f.key, f]));
    const opts = (k: string) => (fields[k]?.kind === 'choice' ? [...fields[k].options] : []);
    assert.deepEqual(opts('track'), [...RACING_TRACK_IDS]);
    const tracks = RACING_TRACK_IDS.map((x) => `'${x}'`).join(', ');
    for (const place of [`if t not in (${tracks})`, `if track not in (${tracks})`, `check (track_id in (${tracks}))`]) assert.ok(RACING_WORLDS.includes(place), place);
    assert.deepEqual([...RACING_TRACK_IDS], TRACKS.map((x) => x.id), 'the circuits of the engine');
    assert.deepEqual(opts('laps'), [...RACING_LAPS]);
    assert.ok(RACING.includes(`if n not in (${RACING_LAPS.join(', ')})`), 'laps');
    assert.ok(RACING.includes(`coalesce(v->>'mode', 'classic') not in (${opts('mode').map((x) => `'${x}'`).join(', ')})`), 'modes');
    assert.ok(RACING.includes(`coalesce(v->>'track', '${fields.track!.default}')`) && RACING.includes(`coalesce((v->>'laps')::int, ${fields.laps!.default})`), 'defaults');
    assert.ok(RACING.includes(`when 'limit_ms' then ${RACE_LIMIT_SECONDS * 1000}`), 'race limit');
    const raised = new Set([...RACING.matchAll(/raise exception '([a-z_]+)'/g)].map((x) => x[1]!));
    const shared = new Set(['not_signed_in', 'not_found', 'rate_limited']);
    assert.deepEqual([...raised].filter((c) => !GAME_CODE_KEYS[c] && !shared.has(c)), []);
  });

  it('racing: definer functions, service-only submissions, RLS on the runs', () => {
    const bodies = RACING.split('create or replace function ').slice(1);
    for (const b of bodies.filter((x) => !x.startsWith('public._racing_const('))) {
      assert.ok(/security definer set search_path = ''/.test(b.slice(0, 400)), b.slice(0, 60));
    }
    assert.ok(RACING.includes('alter table public.racing_runs enable row level security') && RACING.includes('revoke all on public.racing_runs from anon, authenticated'));
    assert.match(RACING, /grant execute on function public\.racing_submit_open\(uuid, uuid\), public\.racing_submit_record\([^)]*\)\s+to service_role;/);
    assert.ok(!/racing_submit_[a-z]+\([^)]*\)[^;]*to authenticated/.test(RACING), 'clients cannot submit');
    assert.ok(!/to anon/.test(RACING), 'nothing for anon');
  });
});
