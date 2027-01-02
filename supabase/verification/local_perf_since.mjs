// 20270406000000_perf_since.sql against a LOCAL throwaway Postgres: the sums of the last hours, who sees them, and the older function beside it.
// node supabase/verification/run_all.mjs perf_since
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { liveDb } from '../../tools/games/live-db.mjs';

const DB = process.argv[2] ?? 'perf_since';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
let failed = 0;
let passed = 0;
const check = (name, ok, info = '') => { if (ok) passed += 1; else failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : JSON.stringify(info).slice(0, 900)); };
const file = (f) => { try { execFileSync('psql', ['-X', '-h', '/tmp', '-p', '5544', '-U', 'postgres', '-d', DB, '-q', '-v', 'ON_ERROR_STOP=1', '-f', `${ROOT}${f}`], { stdio: ['ignore', 'ignore', 'pipe'] }); return ''; } catch (e) { return String(e.stderr); } };
const UP = 'migrations/20270406000000_perf_since.sql';
check('applies twice', file(UP) === '' && file(UP) === '');
const db = await liveDb(DB, 18763);
const [user, admin] = await Promise.all([db.person(), db.person()]);
await db.admin(`insert into public.platform_staff(user_id, role) values('${admin}', 'admin') on conflict (user_id) do update set role = excluded.role; delete from public.analytics_events;`);
const install = randomUUID();
const put = (area, fps, ago, platform = 'ios') => db.admin(`insert into public.analytics_events (install_id, name, props, platform, app_version, env, occurred_at)
  values ('${install}', 'perf_sample', '{"area":"${area}","fps":${fps},"ms":90,"stops":2,"load":3000,"chip":"Apple_A15","level":"fine","want":60}', '${platform}', '0.1.0', 'production', now() - interval '${ago}');`);
await put('giantball', 40, '10 minutes'); await put('giantball', 60, '5 hours'); await put('chess', 58, '3 days'); await put('okey', 58, '100 days'); await put('hockey', 5, '1 minute', 'web');
const since = async (hours) => (await db.client(admin, 'admin_perf_since', { hours })).value ?? {};
const [h1, h24, d7, all] = [await since(1), await since(24), await since(168), await since(999999)];
const names = (s) => (s.areas ?? []).map((a) => a.area).sort().join();
check('the last hour', h1.samples === 1 && names(h1) === 'giantball' && h1.areas[0].fps === 40 && h1.areas[0].slow === 100, h1);
check('the last day', h24.samples === 2 && h24.areas[0].fps === 50 && h24.areas[0].slow === 50, h24);
check('a week', names(d7) === 'chess,giantball', d7);
check('at most ninety days, browsers left out', names(all) === 'chess,giantball' && all.hours === 2160, all);
check('when a game was last measured', Math.abs(Date.now() - 600_000 - Date.parse(h24.areas[0].last)) < 60_000, h24.areas?.[0]);
check('no install id leaves the database', !JSON.stringify(all).includes(install));
check('the older function answers the same', (await db.client(admin, 'admin_perf_summary', { days: 1 })).value?.samples === 2);
const no = await db.client(user, 'admin_perf_since', { hours: 1 });
check('an ordinary person gets nothing', no.error !== undefined || no.value?.error !== undefined, no);
check('without a login nobody may even ask', (await db.call('anon', null, 'admin_perf_since', { hours: 1 })).error !== undefined);
check('rollback and forward again', file('rollback/20270406000000_perf_since.down.sql') === '' && (await db.client(admin, 'admin_perf_since', { hours: 1 })).error !== undefined && file(UP) === '' && (await since(1)).samples === 1);
db.stop();
console.log(failed ? `\n${failed} failed` : `\nall ${passed} passed`);
process.exit(failed ? 1 : 0);
