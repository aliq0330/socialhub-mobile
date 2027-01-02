/**
 * The staff panel's page "3D performance" in the real app (docs/GAME-PERFORMANCE.md): a match of Dev Top is played, the page has it at once, by the hour,
 * with what its slow pictures were spent on; also in Arabic.
 *   node tools/live/perf.mjs <database> <dist> <folder for pictures>      (backend.mjs says how both are made)
 */
import { LOOKS, sleep, startApp, until } from './backend.mjs';

const [database, dist, out] = process.argv.slice(2);
const app = await startApp({ database, dist, out });
const { db, check, shot } = app;
const seen = (l, ms) => until(() => l.isVisible(), ms);
const go = (p, to) => p.evaluate((x) => { history.pushState({}, '', x); dispatchEvent(new PopStateEvent('popstate', { state: {} })); }, to);
try {
  const boss = await app.person('Patron', LOOKS[0]);
  await db.admin(`insert into public.platform_staff (user_id, role) values ('${boss}', 'admin') on conflict (user_id) do update set role = excluded.role; delete from public.analytics_events;
    insert into public.analytics_events (install_id, name, props, platform, app_version, env, occurred_at)
      select gen_random_uuid(), 'perf_sample', jsonb_build_object('area', a, 'fps', f, 'ms', 90, 'stops', 2, 'load', 3000, 'chip', 'Apple_A15', 'level', 'fine', 'want', 60), 'ios', '0.1.0', 'production', now() - w
        from (values ('giantball', 41, interval '10 minutes'), ('chess', 58, interval '5 hours'), ('okey', 59, interval '3 days')) x(a, f, w);`);
  const p = await app.phone(boss, '/games/solo/giantball');
  await p.getByRole('button', { name: /^(Başla|Oyna|Maçı başlat)/ }).last().tap({ timeout: 30_000 });
  await until(() => p.getByText('Sahne hazırlanıyor').isHidden(), 60_000);
  await sleep(25_000);
  await go(p, '/admin/performance');
  const tab = (name) => p.getByRole('radio', { name, exact: true });
  check('the last day: two games, and when', (await seen(p.getByText('Satranç'), 30_000)) && (await p.getByText('Okey', { exact: true }).count()) === 0 && (await p.getByText(/Son ölçüm/).count()) === 2, await p.locator('body').innerText());
  await sleep(600); await shot(p, 'perf-1-day');
  await tab('1 saat').tap();
  check('the last hour: one game', (await until(async () => (await p.getByText('Satranç').count()) === 0, 15_000)) && await seen(p.getByText('Dev Top')));
  await tab('7 gün').tap();
  check('a week: three', await seen(p.getByText('Okey', { exact: true }), 15_000));
  await tab('Bu telefon').tap();
  const mine = p.getByText('Dev Top').last();
  check('the match just played is there', await seen(mine, 15_000), await p.locator('body').innerText());
  await sleep(600); await shot(p, 'perf-2-mine');
  await mine.tap();
  check('what its slow pictures were spent on', await seen(p.getByText('Oyun kuralları, botlar, ağ').first(), 10_000), await p.locator('body').innerText());
  await sleep(900); await shot(p, 'perf-3-parts');
  const a = await app.phone(boss, '/admin/performance', { language: 'ar-EG' });
  check('in Arabic', await seen(a.getByText('هذا الهاتف'), 25_000) && await seen(a.getByText('الشطرنج').or(a.getByText('شطرنج')).first(), 15_000));
  await sleep(600); await shot(a, 'perf-4-arabic');
} catch (e) {
  check('to the end', false, String(e));
} finally {
  await app.stop();
}
