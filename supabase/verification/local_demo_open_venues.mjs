// Sample content at open venues only (20270331000000_demo_open_venues.sql + rollback) on a database with every migration (run_all.mjs makes it).
//   node supabase/verification/local_demo_open_venues.mjs <database>
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const DB = process.argv[2];
const PG = ['-X', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-d', DB, '-At', '-q', '-v', 'ON_ERROR_STOP=1'];
const psql = (...a) => execFileSync('psql', [...PG, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const sql = (q) => psql('-c', q);
const file = (f) => psql('-f', join(import.meta.dirname, '..', f));
const NAME = '20270331000000_demo_open_venues';
const SHUT = '(select venue_id from public.venue_doors where not open)';
let passed = 0;
let failed = 0;
const check = (name, ok, info = '') => { if (ok) passed += 1; else failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : info); };
const shut = () => sql(`select (select count(*) from public.world_events where public._is_demo(owner_id) and venue_id in ${SHUT}) || '/' || (select count(*) from public.posts where public._is_demo(author_id) and venue_id in ${SHUT})`);
const numbers = () => sql('select (select count(*) from public.world_events where public._is_demo(owner_id)) || \'/\' || (select count(*) from public.posts where public._is_demo(author_id))');
const load = () => sql('select public._demo_load()');
const body = () => sql("select md5(pg_get_functiondef('public._demo_load()'::regprocedure))");

load();
check('a fresh load names open venues only', shut() === '0/0', shut());
check('nothing is missing: 8 events, 40 posts', numbers() === '8/40', numbers());
check('posts at open venues keep them', Number(sql('select count(*) from public.posts where public._is_demo(author_id) and venue_id is not null')) > 10);
check('the app cannot call the helper', sql("select has_function_privilege('authenticated', 'public._demo_venue(text)', 'execute')") === 'f');
const after = body();
file(`rollback/${NAME}.down.sql`);
sql('select public._demo_remove()');
load();
check('without it the old content comes back (the check can fail)', shut() !== '0/0', shut());
// somebody real, at a closed venue: none of our business
const real = sql("insert into auth.users (id, email) values (gen_random_uuid(), 'gercek@x.co') returning id").split('\n')[0];
const post = sql(`insert into public.posts (id, author_id, body, visibility, venue_id) values (gen_random_uuid(), '${real}', 'merhaba', 'public', 'park') returning id`).split('\n')[0];
file(`migrations/${NAME}.sql`);
check('the rows that were there are moved', shut() === '0/0' && numbers() === '8/40', `${shut()} ${numbers()}`);
check("a real person's post is not touched", sql(`select venue_id from public.posts where id = '${post}'`) === 'park');
check('the loader is the same as before', body() === after);
file(`migrations/${NAME}.sql`);
check('applies twice', body() === after && shut() === '0/0');
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
