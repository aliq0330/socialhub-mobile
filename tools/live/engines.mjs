/**
 * The engine trial in the staff panel (docs/ENGINE-TRIAL.md) in the real app: the list, the app's own way drawn and measured, its numbers kept; in Turkish and Arabic.
 *   node tools/live/engines.mjs <database> <dist> <folder for pictures>      (backend.mjs says how both are made; the build also needs EXPO_PUBLIC_ENGINES_URL=/engines)
 */
import { LOOKS, sleep, startApp, until } from './backend.mjs';

const [database, dist, out] = process.argv.slice(2);
const app = await startApp({ database, dist, out });
const { db, check, shot } = app;
const button = (p, name) => p.getByRole('button', { name }).last();
const seen = (l, ms) => until(() => l.isVisible(), ms);
try {
  const boss = await app.person('Patron', LOOKS[0]);
  await db.admin(`insert into public.platform_staff (user_id, role) values ('${boss}', 'admin') on conflict (user_id) do update set role = excluded.role;`);
  const p = await app.phone(boss, '/admin/engines');
  check('three ways, nothing measured yet', (await seen(p.getByText('Henüz ölçülmedi').first(), 25_000)) && (await p.getByText('Henüz ölçülmedi').count()) === 3);
  await shot(p, 'engines-1-list');
  await p.getByRole('button', { name: 'Aç', exact: true }).first().tap();
  check('the app draws the scene', await seen(button(p, 'Ölç'), 60_000), await p.locator('body').innerText());
  await sleep(2500);
  await shot(p, 'engines-2-app');
  await button(p, 'Ölç').tap();
  check('the measurement ends and comes back to the list', await seen(p.getByText(/^32 kişi: /), 70_000));
  check('its numbers stand in the list', (await p.getByText(/^(8|16|32) kişi: /).count()) === 3 && (await p.getByText('Henüz ölçülmedi').count()) === 2);
  await shot(p, 'engines-3-result');
  const a = await app.phone(boss, '/admin/engines', { language: 'ar-EG' });
  check('in Arabic', await seen(a.getByText('داخل التطبيق (الحالي)'), 25_000));
  await sleep(800);
  await shot(a, 'engines-4-arabic');
} catch (e) {
  check('to the end', false, String(e));
} finally {
  await app.stop();
}
