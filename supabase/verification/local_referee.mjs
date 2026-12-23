// Referee games (20261227000000_game_referee.sql, 20261227000001_games_wave1.sql, later waves) against a LOCAL throwaway Postgres with every migration applied.
// Whole matches are played by independent users through the REAL Edge Function handler (supabase/functions/game-referee/handler.ts + bundle):
// only the HTTP hop is replaced by psql. Not for production.
// Setup: createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 ref && node supabase/verification/local_referee.mjs ref [game ... | platform]
// All parts at once, each in its own database: sh supabase/verification/local_referee.sh
import { execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { REFEREE_GAMES } from '../../src/features/games/games/referees.ts';
import { handle } from '../functions/game-referee/handler.ts';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const [DB = 'ref', ...ONLY] = process.argv.slice(2);
const ARGS = ['-X', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-d', DB];
let passed = 0;
let failed = 0;
const check = (name, ok, info = '') => {
  if (ok) passed += 1; else failed += 1;
  if (!ok) console.log('  FAIL', name, String(typeof info === 'object' ? JSON.stringify(info) : info).slice(0, 400));
  else console.log('  PASS', name);
};
const file = (f, stop = 1) => {
  try {
    execFileSync('psql', [...ARGS, '-q', '-v', `ON_ERROR_STOP=${stop}`, '-f', f], { stdio: ['ignore', 'ignore', 'pipe'] });
    return '';
  } catch (e) { return String(e.stderr).split('\n').filter((l) => !l.includes('NOTICE')).join('\n'); }
};

/** One database connection (a psql process that stays open), used like a connection of the API server's pool. */
class Session {
  constructor() {
    this.p = spawn('psql', [...ARGS, '-qAt', '-v', 'VERBOSITY=terse'], { stdio: ['pipe', 'pipe', 'pipe'] });
    this.buf = '';
    this.err = '';
    this.wait = null;
    this.queue = Promise.resolve();
    this.p.stdout.on('data', (d) => { this.buf += d; this.poll(); });
    this.p.stderr.on('data', (d) => { this.err += d; });
  }
  poll() {
    const end = this.buf.indexOf('\n~~end~~\n');
    if (end < 0 || !this.wait) return;
    const out = this.buf.slice(0, end).trim();
    this.buf = this.buf.slice(end + 9);
    const done = this.wait;
    this.wait = null;
    // stderr arrives on its own pipe: give it a moment only when the answer is empty (an error leaves no row).
    if (out === '') setTimeout(() => done({ out, err: this.take() }), 6); else done({ out, err: this.take() });
  }
  take() { const e = this.err; this.err = ''; return e; }
  sql(text) {
    const run = () => new Promise((resolve) => { this.wait = resolve; this.p.stdin.write(`${text}\n\\echo\n\\echo ~~end~~\n`); });
    const r = this.queue.then(run);
    this.queue = r.catch(() => {});
    return r;
  }
  close() { this.p.stdin.end('\\q\n'); }
}
const lit = (v) => (v === null || v === undefined ? 'null' : `$q$${typeof v === 'object' ? JSON.stringify(v) : String(v)}$q$`);
const errCode = (err) => /ERROR:\s+(.*)/.exec(err)?.[1]?.trim() ?? null;

console.log('== migrations');
const NEW = ['20261227000000_game_referee.sql', ...readdirSync(`${ROOT}migrations`).filter((f) => /_games_wave\d+\.sql$/.test(f)).sort()];
if (execFileSync('psql', [...ARGS, '-Atc', "select to_regclass('public.games') is null"]).toString().trim() === 't') {
  execFileSync('psql', [...ARGS, '-qc', "do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role bypassrls; end if; end $$"], { stdio: 'ignore' });
  for (const f of ['shim.sql', 'shim_realtime.sql', 'shim_chat.sql']) file(`${ROOT}verification/${f}`, 0); // the roles are shared by every database of the cluster
  for (const f of readdirSync(`${ROOT}migrations`).sort()) { const e = file(`${ROOT}migrations/${f}`); if (e) check(`apply ${f}`, false, e); }
}
for (const f of NEW) check(`${f} applies again without an error`, file(`${ROOT}migrations/${f}`) === '');

const pool = Array.from({ length: 4 }, () => new Session());
let turn = 0;
const db = () => pool[(turn += 1) % pool.length];
/** A signed-in client's own call. */
async function client(uid, fn, args = {}) {
  const list = Object.entries(args).map(([k, v]) => `${k} => ${lit(v)}`).join(', ');
  const { out, err } = await db().sql(`begin; set local role authenticated; select set_config('request.jwt.claim.sub', '${uid}', true) where false; do $c$ begin perform set_config('request.jwt.claim.sub', '${uid}', true); end $c$; select public.${fn}(${list}); commit;`);
  const code = errCode(err);
  if (code) return { error: code };
  try { return { value: JSON.parse(out) }; } catch { return { value: out }; }
}
const admin = async (sql) => { const { out, err } = await db().sql(sql); const c = errCode(err); if (c) throw new Error(c); return out; };

/** The network between the function and Supabase, answered by the database. The token is the user's id. */
const http = async (input, init) => {
  const url = String(input);
  if (url.startsWith('http://arena')) return new Response(JSON.stringify(arena.get(url.split('session=')[1]) ?? { over: false }));
  if (url.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: init.headers.Authorization.slice(7) }));
  const fn = url.split('/rpc/')[1];
  const list = Object.entries(JSON.parse(init.body)).map(([k, v]) => `${k} => ${lit(v)}`).join(', ');
  const { out, err } = await db().sql(`begin; set local role service_role; select public.${fn}(${list}); commit;`);
  const code = errCode(err);
  return code ? new Response(JSON.stringify({ message: code }), { status: 400 }) : new Response(out || 'null');
};
/** The results the arena server would give (docs/ARENA.md), by session. */
const arena = new Map();
const ENV = { url: 'http://db', serviceKey: 'local', arena: 'http://arena' };
async function referee(uid, room, action = null, id = randomUUID()) {
  const res = await handle(new Request('http://f', { method: 'POST', headers: { Authorization: `Bearer ${uid}` }, body: JSON.stringify(action ? { room, action, action_id: id } : { room }) }), ENV, http);
  return { status: res.status, ...(await res.json()) };
}

const users = Array.from({ length: 13 }, () => randomUUID());
for (const [i, u] of users.entries()) {
  await admin(`insert into auth.users(id,email,raw_user_meta_data) values('${u}','ref${i}-${u.slice(0, 6)}@x.co','{"username":"ref_${i}_${u.slice(0, 6)}","display_name":"Ref ${i}"}');`);
}
await admin('grant usage on schema public, auth to service_role;');
await admin(`update public.chat_limits set max_count = 100000 where action in ('game_action','game_tick','game_room_create','game_join');`);

async function room(game, players, settings = {}) {
  const c = await client(players[0], 'game_create_room', { game, room_name: 'Ref', room_visibility: 'public', room_settings: settings });
  if (c.error) return c;
  for (const p of players.slice(1)) {
    await client(p, 'game_join_room', { room: c.value });
    await client(p, 'game_set_ready', { room: c.value, ready: true });
  }
  const st = await client(players[0], 'game_start', { room: c.value });
  return st.error ? st : { value: c.value };
}
const expire = (id) => admin(`update public.game_sessions set deadline = now() - interval '1 second' where room_id = '${id}' and status = 'in_progress' and deadline is not null;`);

const passes = (id, ms) => admin(`update public.game_sessions set state = jsonb_set(state, '{engine,begun}', to_jsonb((state->'engine'->>'begun')::bigint - ${ms})) where room_id = '${id}' and status = 'in_progress';`);
/** Blöf: the moment in which everybody may call before the next cards are laid is over. */
const unguard = (id) => admin(`update public.game_sessions set state = jsonb_set(state, '{engine,guard}', '0') where room_id = '${id}' and status = 'in_progress';`);

console.log('== privileges');
const [a, b, c] = users;
for (const fn of ['referee_open(uuid,uuid,uuid,integer)', 'referee_commit(uuid,uuid,uuid,integer,uuid,jsonb)', '_referee_view(public.game_sessions,uuid)', '_referee_settings(text,jsonb)']) {
  for (const role of ['anon', 'authenticated']) check(`${role} cannot execute ${fn}`, (await admin(`select has_function_privilege('${role}', 'public.${fn}', 'execute');`)) === 'f');
}
for (const fn of ['referee_open(uuid,uuid,uuid,integer)', 'referee_commit(uuid,uuid,uuid,integer,uuid,jsonb)']) check(`the function's key can execute ${fn}`, (await admin(`select has_function_privilege('service_role', 'public.${fn}', 'execute');`)) === 't');

const games = REFEREE_GAMES.filter((g) => ONLY.length === 0 || ONLY.includes(g.id));
for (const g of games) {
  console.log(`== ${g.id}`);
  const row = JSON.parse(await admin(`select row_to_json(x) from public.games x where id = '${g.id}';`));
  check('is in the catalogue as a referee game with its own reward policy', row.manifest.referee === true && (await admin(`select count(*) from public.game_reward_configs where game_id = '${g.id}' and is_active;`)) === '1');
  const bad = row.manifest.settings.find((f) => f.kind === 'choice');
  if (bad) check('refuses a setting that is not on the list', (await room(g.id, [a, b], { [bad.key]: 'nonsense' })).error === 'invalid_settings');
  const n = row.manifest.settings.find((f) => f.kind === 'number');
  if (n) {
    const r = await client(a, 'game_create_room', { game: g.id, room_name: 'S', room_settings: { [n.key]: 99999, junk: 1 } });
    const s = (await client(a, 'game_state', { room: r.value })).value.room.settings;
    check('limits a number and drops unknown settings', s[n.key] === n.max && !('junk' in s), s);
    await client(a, 'game_leave_room', { room: r.value });
  }
  const counts = [...new Set([row.min_players, Math.min(row.max_players, 4), row.max_players])].map((x) => Math.max(2, x));
  for (const count of [...new Set(counts)]) {
    const players = users.slice(0, count);
    const made = await room(g.id, players);
    if (made.error) { check(`${count} players start`, false, made); continue; }
    const id = made.value;
    const watch = async (p) => (await client(p, 'game_state', { room: id })).value;
    check(`${count} players: waits for the referee, shows nothing yet`, (await watch(players[0])).session.phase === 'setup' && JSON.stringify((await watch(players[0])).session.view) === '{}');
    // Everybody asks at once: exactly one deal.
    await Promise.all(players.map((p) => referee(p, id)));
    const v0 = (await watch(players[0])).session;
    check('dealt once although everyone asked at the same time', v0.phase !== 'setup' && v0.version === 2, { phase: v0.phase, version: v0.version });
    check('a client cannot move past the referee', (await client(players[0], 'game_act', { room: id, action_id: randomUUID(), action: { type: 'roll' } })).value?.error === 'invalid_action');
    check('a stranger is refused', (await referee(users[12], id)).status === 403);
    check("no secret in anyone's answer", (await Promise.all(players.map(watch))).every((s) => !('state' in s.session) && !JSON.stringify(s).includes('"engine"')));
    let moves = 0;
    let refused = null;
    let stuck = 0;
    let waits = 0;
    let retried = false;
    if (g.arena) {
      // The match itself runs on the arena server; here only its result reaches the database.
      const claim = { type: 'report', result: { over: true, score: [0, 9], won: 1, how: 'played', stats: {} } };
      check('a report before the end changes nothing', (await referee(players[1], id, claim)).error === 'wrong_phase');
      check('a player cannot move past the arena', (await referee(players[0], id, { type: 'win' })).error === 'invalid_action');
      // Games for more than two have a score for every seat, the computers' too.
      const score = row.max_players > 2 ? [310, 120, 455, 90, 260, 505, 75, 40] : [5, 2];
      if (row.max_players > 2) {
        arena.set(v0.id, { over: true, score: score.slice(0, count - 1), won: 0, how: 'played', stats: {} });
        check('a result with too few seats is not believed', (await referee(players[0], id, claim)).error === 'wrong_phase');
      }
      arena.set(v0.id, { over: true, score, won: score.indexOf(Math.max(...score)), how: 'played', stats: { hits: score.map(() => 7) } });
      const both = await Promise.all(players.map((p) => referee(p, id, claim)));
      check('both report at the same time: it is booked once', both.filter((x) => x.ok).length === 1, both.map((x) => x.error));
      moves += 1;
    }
    while (moves < 4000 && !refused) {
      let moved = false;
      let over = false;
      for (const [i, p] of players.entries()) {
        const s = await watch(p);
        if (s.room.status !== 'in_progress') { over = true; break; }
        const action = g.bot(s.session.view, p, i % 2 ? 'easy' : 'hard', Math.random);
        if (!action) continue;
        const aid = randomUUID();
        const r = await referee(p, id, action, aid);
        // Games without turns: the last ball still rolls. Time passes by moving the start of the round back.
        if (r.error === 'too_fast' && s.session.view.begun) { await passes(id, 4000); moved = true; waits += 1; if (waits > 3000) refused = 'waits for ever'; continue; }
        if (r.error === 'too_early' && s.session.view.guard) { await unguard(id); moved = true; waits += 1; if (waits > 3000) refused = 'waits for ever'; continue; }
        if (!r.ok) { refused = { action, r: r.error }; break; }
        if (!retried) {
          retried = true;
          const again = await referee(p, id, action, aid);
          check('the same move sent twice counts once', again.error === 'duplicate' || again.error === 'not_in_progress', again.error);
        }
        moved = true;
        moves += 1;
      }
      if (over) break;
      if (!moved) {
        await expire(id);
        await referee(players[0], id);
        stuck += 1;
        if (stuck > 400) { refused = 'never ends'; break; }
      }
    }
    const end = await watch(players[0]);
    check(`${count} players finish a whole match (${moves} moves)`, end.room.status === 'completed' && !refused, refused ?? end.room.status);
    check('one result per player, the best score first', end.results.length === count && end.results.every((r, i, l) => i === 0 || l[i - 1].score >= r.score), end.results);
    const top = end.results.filter((r) => r.score === end.results[0].score);
    if (g.id === 'forbidden') check('the side with more points wins together, equal sides draw', end.results.every((r) => r.outcome === (top.length === count ? 'draw' : top.includes(r) ? 'win' : 'loss')), end.results);
    if (g.id === 'vampire') {
      // whose side won is read from the roles that are open at the end: when only computers were vampires and they won, every person has lost
      const { winner, known } = end.session?.view ?? {};
      const good = (id) => (winner === 'jester' ? known?.[id] === 'jester' : winner === 'vampires' ? known?.[id] === 'vampire' : known?.[id] === 'villager' || known?.[id] === 'seer' || known?.[id] === 'doctor' || known?.[id] === 'hunter');
      check(`everybody of the winning side wins, nobody draws (${winner})`, !!winner && end.results.every((r) => !!known?.[r.user_id] && r.outcome === (good(r.user_id) ? 'win' : 'loss')), [winner, known, end.results]);
    }
    check('rewards come from the server', Number(await admin(`select count(*) from public.reward_events where session_id = '${end.session.id}';`)) <= count);
    for (const p of players) await client(p, 'game_leave_room', { room: id });
  }
  // Someone leaves in the middle: the referee takes them out on the next call.
  const players = users.slice(0, Math.max(2, row.min_players));
  const made = await room(g.id, players);
  await referee(players[0], made.value);
  const gone = players.at(-1);
  await client(gone, 'game_leave_room', { room: made.value });
  await referee(players[0], made.value);
  const s = (await client(players[0], 'game_state', { room: made.value })).value;
  check('a player who leaves is out (the match ends or goes on without them)', s.room.status === 'completed' ? s.results.at(-1).user_id === gone && s.results.at(-1).outcome === 'loss' : !s.session.active.includes(gone), s.room.status);
  // Everyone's phone is off for a long time: one call later runs every overdue phase.
  for (let i = 0; i < 300 && (await client(players[0], 'game_state', { room: made.value })).value.room.status === 'in_progress'; i += 1) { await expire(made.value); await referee(players[0], made.value); }
  check('an abandoned match ends by itself', (await client(players[0], 'game_state', { room: made.value })).value.room.status !== 'in_progress');
  for (const p of players) await client(p, 'game_leave_room', { room: made.value });
}

if (ONLY.length === 0 || ONLY.includes('platform')) {
  console.log('== rate limit and rollback');
  await admin(`update public.chat_limits set max_count = 3 where action = 'game_tick';`);
  await admin(`delete from public.rate_events;`);
  const made = await room('ludo', [a, b]);
  const codes = [];
  for (let i = 0; i < 5; i += 1) codes.push((await referee(a, made.value)).status);
  check('too many requests are refused', codes.filter((x) => x === 429).length === 2, codes);
  const drawn = await room('sketch', [a, b]);
  const topic = (who, r = drawn.value) => `game:${r}:draw:${who}`;
  const may = async (uid, t, sending) => (await client(uid, 'can_use_draw_topic', { topic: t, sending })).value === 't';
  check('live drawing: I send on my own topic only', (await may(a, topic(a), true)) && !(await may(a, topic(b), true)));
  check('live drawing: the room receives', (await may(a, topic(b), false)) && (await may(b, topic(a), false)));
  check('live drawing: a stranger neither sends nor receives', !(await may(c, topic(c), true)) && !(await may(c, topic(a), false)));
  check('live drawing: only in rooms of this game and only with a well-formed topic', !(await may(a, topic(a, made.value), true)) && !(await may(a, `${topic(a)}x`, true)) && !(await may(a, 'game:x:draw:y', false)));
  for (const f of [...NEW].reverse()) check(`rollback of ${f}`, file(`${ROOT}rollback/${f.replace('.sql', '.down.sql')}`) === '');
  check('running referee matches are cancelled by the rollback', (await client(a, 'game_state', { room: made.value })).value.room.status === 'cancelled');
  check('the older games still work after the rollback', !(await room('memory', [b, c])).error);
  for (const f of NEW) check(`${f} applies again after the rollback`, file(`${ROOT}migrations/${f}`) === '');
}
for (const s of pool) s.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
