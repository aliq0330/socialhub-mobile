// Runs the local SQL checks side by side, each in a database of its own, on the throwaway Postgres of supabase/verification/README.md (/tmp:5544).
//   node supabase/verification/run_all.mjs             everything in CHECKS
//   node supabase/verification/run_all.mjs chat voice  only these
//   JOBS=2 node supabase/verification/run_all.mjs      fewer at once (default: one per processor, at most four)
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const PG = ['-h', '/tmp', '-p', '5544', '-U', 'postgres'];
const OWN = 'local_anti_cheat local_hockey_places local_giantball_arenas local_dodgeball_courts local_starship_places local_hideseek_places local_headball_pitches local_legendary_passes local_trust_safety local_release_phase10 local_frames_gifts local_message_notifications local_game_stores local_store_offers local_game_chips local_live_hints local_wind_couriers local_places local_homes local_land local_buildings local_moving local_leaving local_inbox local_home_street local_server_jobs local_bug_reports local_bag local_no_rings local_more_languages local_six_languages local_game_stats local_table_cheats local_chat_polls local_chat_games local_chat_games_more local_match_talk local_hockey_chips local_feature_switches local_chat_clear local_chat_deleted local_balloon_modes local_app_gate local_avatar_creator local_canli local_chat_together local_demo_content local_economy local_events local_game_rewards local_games local_games_integration local_language local_lighter_lists local_okey local_profile_pairs local_racing local_racing_boards local_racing_lobby local_racing_rewards local_racing_worlds local_rate_limit local_room_creator_avatars local_social_posts local_subway local_together';
const READY = 'local_demo_open_venues local_wins_leaderboard local_okey_rules local_perf_by_game local_hosted_rooms local_leave_or_close local_game_tables local_last_sql_games local_okey_rooms local_quick_halls local_room_sides local_match_panel local_voice';
const name = (s) => s.replace('local_', '');
/** Scripts of the time of one migration (they take it back, which later ones would forbid): they get a database that ends with it. */
const UNTIL = {
  'local_rls.py': '20260301000000', 'local_world.py': '20260401000000', 'local_chat.py': '20260603000000',
  'local_remove_nightfall.mjs': '20270219000000', 'local_game_groups.mjs': '20270221000000',
};
/** `own`: the script builds everything from the migrations. Otherwise it gets a copy of a database with every migration applied. */
const CHECKS = [
  ...Object.entries(UNTIL).map(([file, until]) => ({ id: name(file).split('.')[0], file, own: true, until })),
  ...OWN.split(' ').map((s) => ({ id: name(s), file: `${s}.py`, own: true })), ...READY.split(' ').map((s) => ({ id: name(s), file: `${s}.mjs`, own: false })),
];
/** Scripts that need more than one database. */
const TWO = new Set(['remove_nightfall']);
/** Run one by one after the others: `rate_limit` takes 90 of the 100 connections, so another check's simultaneous writes are refused; `together` measures a time. */
const ALONE = new Set(['rate_limit', 'together']);

const run = (cmd, args) => new Promise((done) => {
  const p = spawn(cmd, args, { cwd: join(HERE, '../..'), env: { ...process.env, NODE_NO_WARNINGS: '1' } });
  let out = '';
  p.stdout.on('data', (d) => (out += d));
  p.stderr.on('data', (d) => (out += d));
  p.on('error', (e) => done({ code: 1, out: String(e) }));
  p.on('close', (code) => done({ code, out }));
});
const make = async (db, template) => {
  await run('dropdb', [...PG, '--if-exists', db]);
  const r = await run('createdb', [...PG, '-T', template, ...(template === 'template0' ? ['-E', 'UTF8', '--locale=C.UTF-8'] : []), db]);
  if (r.code !== 0) throw new Error(r.out);
};

/** The stand-ins of Supabase and every migration up to this one. */
const build = async (db, until) => {
  const role = "do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role bypassrls; end if; exception when duplicate_object or unique_violation then null; end $$";
  await run('psql', ['-X', ...PG, '-d', db, '-qc', role]);
  for (const f of ['shim.sql', 'shim_realtime.sql', 'shim_chat.sql']) await run('psql', ['-X', ...PG, '-d', db, '-q', '-f', join(HERE, f)]);
  const files = readdirSync(join(HERE, '../migrations')).filter((f) => f.slice(0, 14) <= until).sort();
  const r = await run('psql', ['-X', ...PG, '-d', db, '-q', '-v', 'ON_ERROR_STOP=1', ...files.flatMap((f) => ['-f', join(HERE, '../migrations', f)])]);
  if (r.code !== 0) throw new Error(r.out.split('\n').filter((l) => !l.includes('NOTICE')).join('\n'));
};

const wanted = process.argv.slice(2);
const unknown = wanted.filter((w) => !CHECKS.some((c) => c.id === w));
if (unknown.length > 0) {
  console.error(`unknown: ${unknown.join(', ')}`);
  process.exit(2);
}
const chosen = CHECKS.filter((c) => wanted.length === 0 || wanted.includes(c.id));
const queue = chosen.filter((c) => !ALONE.has(c.id));
const READY_DB = 'all_ready';
if (chosen.some((c) => !c.own)) {
  await make(READY_DB, 'template0');
  const r = await run('node', ['supabase/verification/local_referee.mjs', READY_DB, 'none']);
  if (r.code !== 0) {
    console.error(r.out);
    process.exit(1);
  }
}
let bad = 0;
const worker = async () => {
  for (let c = queue.shift(); c; c = queue.shift()) {
    const started = Date.now();
    const dbs = (TWO.has(c.id) ? ['a', 'b'] : ['a']).map((x) => `all_${c.id}_${x}`);
    // two copies of one database cannot be made at the same moment
    for (const db of dbs.slice(0, 1)) await (making = making.then(() => make(db, c.own ? 'template0' : READY_DB)));
    if (c.until) await build(dbs[0], c.until);
    if (dbs[1]) await (making = making.then(() => make(dbs[1], dbs[0])));
    const r = await run(c.file.endsWith('.py') ? 'python3' : 'node', [`supabase/verification/${c.file}`, ...dbs]);
    for (const db of dbs) await run('dropdb', [...PG, '--if-exists', db]);
    const failed = r.code !== 0 || /^\s*FAIL/m.test(r.out);
    if (failed) bad += 1;
    const lines = r.out.trim().split('\n');
    console.log(`${failed ? 'FAILED' : 'ok    '} ${c.id} (${Math.round((Date.now() - started) / 1000)} s): ${lines.at(-1)}`);
    if (failed) console.log(lines.filter((l) => /FAIL|Error|ERROR/.test(l)).slice(0, 12).map((l) => `       ${l.slice(0, 300)}`).join('\n'));
  }
};
let making = Promise.resolve();
await Promise.all(Array.from({ length: Number(process.env.JOBS) || Math.min(4, availableParallelism()) }, worker));
queue.push(...chosen.filter((c) => ALONE.has(c.id)));
await worker();
if (!wanted.length || READY.split(' ').some((s) => wanted.includes(name(s)))) await run('dropdb', [...PG, '--if-exists', READY_DB]);
console.log(bad === 0 ? 'every check passed' : `${bad} failed`);
process.exit(bad === 0 ? 0 : 1);
