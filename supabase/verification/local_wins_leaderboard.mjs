// Ranking by wins for every game (20270401000000_wins_leaderboard.sql + rollback) on a database with every migration (run_all.mjs makes it).
//   node supabase/verification/local_wins_leaderboard.mjs <database>
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const DB = process.argv[2];
const PG = ['-X', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-d', DB, '-At', '-q', '-v', 'ON_ERROR_STOP=1'];
const psql = (...a) => execFileSync('psql', [...PG, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const sql = (q) => psql('-c', q);
const file = (f) => psql('-f', join(import.meta.dirname, '..', f));
const NAME = '20270401000000_wins_leaderboard';
let passed = 0;
let failed = 0;
const check = (name, ok, info = '') => { if (ok) passed += 1; else failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : info); };
const as = (user, q) => sql(`set role authenticated; select set_config('request.jwt.claim.sub', '${user}', false); ${q}`).split('\n').slice(1).join('\n');
const fails = (f) => { try { f(); return ''; } catch (e) { return String(e.stderr || e); } };
const board = (user, game = 'chess', period = 'all', scope = 'global') => JSON.parse(as(user, `select public.game_wins_leaderboard('${game}', '${period}', '${scope}', 50)`));

const [A, B, C, D] = ['a', 'b', 'c', 'd'].map((n) => {
  const id = sql(`insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), 'wins-${n}@x.co', '{"username":"wins_${n}","display_name":"Wins ${n}"}') returning id`).split('\n')[0];
  return id;
});
const match = (user, outcome, { game = 'chess', ranked = true, days = 0 } = {}) => sql(`insert into public.player_matches (match_id, user_id, game_id, played_at, outcome, rank, score, players, seconds, quick, real, counted, ranked, before)
  values (gen_random_uuid(), '${user}', '${game}', now() - interval '${days} days', '${outcome}', 1, 999, 2, 300, true, true, true, ${ranked}, false)`);
const mine = (rows) => rows.filter((r) => [A, B, C, D].includes(r.user_id)).map((r) => [[A, B, C, D].indexOf(r.user_id), r.wins, r.games]);

match(A, 'win'); match(A, 'win'); match(A, 'loss');
match(B, 'win'); match(B, 'win');
match(C, 'win', { days: 10 }); match(C, 'loss');
match(D, 'loss'); match(D, 'win', { ranked: false });
check('by wins, with equal wins the one with fewer matches first; nobody without a win', JSON.stringify(mine(board(A))) === '[[1,2,2],[0,2,3],[2,1,2]]', JSON.stringify(mine(board(A))));
check('I am marked, and only I', board(A).filter((r) => r.is_me).map((r) => r.user_id).join() === A);
check('the week leaves older wins out', JSON.stringify(mine(board(A, 'chess', 'week'))) === '[[1,2,2],[0,2,3]]');
check('another game is another ranking', mine(board(A, 'mangala')).length === 0);
check('friends only: no strangers', JSON.stringify(mine(board(A, 'chess', 'all', 'friends'))) === '[[0,2,3]]');
sql(`insert into public.user_blocks (blocker_id, blocked_id) values ('${B}', '${A}')`);
check('whoever blocked me is not shown to me', !mine(board(A)).some((r) => r[0] === 1) && mine(board(C)).some((r) => r[0] === 1));
check('wrong words are refused', fails(() => board(A, 'chess', 'year')).includes('invalid_settings') && fails(() => board(A, 'chess', 'all', 'x')).includes('invalid_settings'));
check('nobody without an account', sql("select has_function_privilege('anon', 'public.game_wins_leaderboard(text, text, text, integer)', 'execute')") === 'f');
file(`rollback/${NAME}.down.sql`);
check('the rollback takes it away', sql("select to_regprocedure('public.game_wins_leaderboard(text, text, text, integer)') is null") === 't');
file(`migrations/${NAME}.sql`);
file(`migrations/${NAME}.sql`);
check('applies twice', mine(board(A)).length > 0);
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
