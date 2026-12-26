// 20270212000000_perf_by_game.sql against a LOCAL throwaway Postgres: what a 3D sample may carry, who sees the sums, and that the sums are right.
// createdb -h /tmp -p 5544 -U postgres -T template0 -E UTF8 --locale=C.UTF-8 perf && node supabase/verification/local_referee.mjs perf none && node supabase/verification/local_perf_by_game.mjs perf
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { liveDb } from '../../tools/games/live-db.mjs';

const DB = process.argv[2] ?? 'perf';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
let failed = 0;
let passed = 0;
const check = (name, ok, info = '') => { if (ok) passed += 1; else failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : JSON.stringify(info).slice(0, 900)); };
const file = (f) => { try { execFileSync('psql', ['-X', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-d', DB, '-q', '-v', 'ON_ERROR_STOP=1', '-f', `${ROOT}${f}`], { stdio: ['ignore', 'ignore', 'pipe'] }); return ''; } catch (e) { return String(e.stderr); } };
const UP = 'migrations/20270212000000_perf_by_game.sql';
check('applies twice', file(UP) === '' && file(UP) === '');
const db = await liveDb(DB, 18762);
const [user, admin] = await Promise.all([db.person(), db.person()]);
await db.admin(`insert into public.platform_staff(user_id, role) values('${admin}', 'admin') on conflict (user_id) do update set role = excluded.role;`);
const staff = await db.client(admin, 'my_staff_role');
const now = () => new Date().toISOString();
const json = (v) => `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
const send = async (install, platform, props) => {
  const out = await db.admin(`begin; set local role authenticated; do $c$ begin perform set_config('request.jwt.claim.sub', '${user}', true); end $c$; select public.analytics_ingest('${install}', '${platform}', '0.1.0', 'production', ${json(props.map((p) => ({ name: 'perf_sample', at: now(), props: p })))}); commit;`);
  return JSON.parse(out);
};
const sample = (over) => ({ area: 'dragon', fps: 58, ms: 40, stops: 0, load: 3000, chip: 'Apple_A15', phone: 'middle', level: 'medium', auto: true, want: 60, eased: 0, ...over });
const [one, two] = [randomUUID(), randomUUID()];
let r = await send(one, 'ios', [sample(), sample({ fps: 56, load: 5000, email: 'a@b.co' }), sample({ area: 'world', fps: 29, want: 30, chip: 'Apple_A15' })]);
check('samples are kept', r.kept === 3 && r.dropped === 0, r);
await send(two, 'android', [sample({ fps: 24, ms: 420, stops: 9, chip: 'Adreno_610', level: 'low' }), sample({ fps: 30, want: 30, chip: 'Adreno_610', level: 'low' }), sample({ fps: 'fast', want: 'x' }), { area: 'dragon', fps: 5, ms: 3 }]);
await send(randomUUID(), 'web', [sample({ fps: 1, chip: 'web' })]);
check('nothing undeclared is stored', (await db.admin("select count(*) from public.analytics_events where props ? 'email';")) === '0');
check('the admin is staff', JSON.stringify(staff).includes('admin'), staff);
const seen = await db.client(admin, 'admin_perf_summary', { days: 7 });
const s = seen.value ?? {};
const dragon = s.areas?.find((a) => a.area === 'dragon');
check('the slowest game stands first; browsers, old samples and nonsense are not counted', s.samples === 5 && s.installs === 2 && s.areas?.[0]?.area === 'dragon' && s.areas.length === 2, seen);
check('the sums are right', dragon?.samples === 4 && dragon.installs === 2 && dragon.fps === 42 && dragon.slow === 25 && dragon.stops === 2.3 && dragon.load === 3000, dragon);
check('the slowest chip stands first, with its level', dragon?.chips.length === 2 && dragon.chips[0].chip === 'Adreno_610' && dragon.chips[0].slow === 50 && dragon.chips[0].fps === 27 && dragon.chips[0].level === 'low' && dragon.chips[1].slow === 0, dragon?.chips);
check('30 of 30 is not slow', s.areas?.[1]?.slow === 0, s.areas);
check('no install id leaves the database', !JSON.stringify(s).includes(one) && !JSON.stringify(s).includes(two));
const no = await db.client(user, 'admin_perf_summary', { days: 7 });
check('an ordinary person gets nothing', no.error !== undefined || no.value?.error !== undefined, no);
check('without a login nobody may even ask', (await db.call('anon', null, 'admin_perf_summary', { days: 7 })).error !== undefined);
check('rollback: the function is gone, the list is the old one', file('rollback/20270212000000_perf_by_game.down.sql') === '' && (await db.client(admin, 'admin_perf_summary', { days: 7 })).error !== undefined && (await db.admin("select array_length(props, 1) from public.analytics_schema where name = 'perf_sample';")) === '3');
check('and forward again', file(UP) === '' && (await db.client(admin, 'admin_perf_summary', { days: 7 })).value?.samples === 5);
db.stop();
console.log(failed ? `\n${failed} failed` : `\nall ${passed} passed`);
process.exit(failed ? 1 : 0);
