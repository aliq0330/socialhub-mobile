/**
 * The switches of the staff panel on two phones (docs/INFRASTRUCTURE-SEAMS.md §1): an admin closes and opens sections and games, an ordinary person's app follows.
 *   node tools/live/switches.mjs <database> <dist> <folder for pictures>      (backend.mjs says how both are made)
 */
import { LOOKS, sleep, startApp, until } from './backend.mjs';

const [database, dist, out] = process.argv.slice(2);
const app = await startApp({ database, dist, out });
const { db, check, shot } = app;
const button = (p, name) => p.getByRole('button', { name }).last();
const seen = (l, ms) => until(() => l.isVisible(), ms);
const text = (p, words) => p.getByText(words).last();
/** The app reads the switches when it starts, so a fresh start stands for coming back to it after a minute. */
const go = (p, where) => p.goto(new URL(where, p.url()).href);
try {
  await db.admin("update public.app_config set value = value - 'games' - 'notes' || '{\"disabled_features\": []}' where key = 'app_gate';");
  const [boss, ali] = await Promise.all([app.person('Patron', LOOKS[0]), app.person('Ali', LOOKS[1])]);
  await db.admin(`insert into public.platform_staff (user_id, role) values ('${boss}', 'admin') on conflict (user_id) do update set role = 'admin';`);
  const [b, a] = await Promise.all([app.phone(boss, '/admin'), app.phone(ali, '/admin/features')]);
  check('an ordinary person is not let in', await seen(text(a, /yetki|ekip/i), 20_000), await a.locator('body').innerText());
  await button(b, /Özellikler/).tap();
  const map = b.getByRole('switch', { name: 'Dünya haritası anahtarı' });
  check('the admin sees every section', (await seen(map, 15_000)) && (await seen(text(b, /39 oyun, hepsi açık/))), await b.locator('body').innerText());
  check('two sections have no switch', await b.getByText('Her zaman açık').count() === 2);
  await shot(b, 'switches-1-sections');

  const world = b.getByRole('switch', { name: 'Sanal dünya anahtarı' });
  await world.scrollIntoViewIfNeeded();
  await world.tap();
  check('told what falls with it', (await seen(text(b, /kapatılsın mı/))) && (await seen(text(b, 'Bununla birlikte kapanacaklar'))));
  await b.getByLabel('Not (isteğe bağlı)').fill('Yarın sabah açılıyor');
  await sleep(500);
  await shot(b, 'switches-2-close');
  await button(b, 'Herkes için kapat').tap();
  check('the row says so', await seen(text(b, 'Yarın sabah açılıyor')));
  check('and so do those that need it', await seen(b.getByText('Sanal dünya kapalı olduğu için kapalı').first()));
  await go(a, '/world');
  check('closed for the other phone, with the words', await seen(text(a, 'Yarın sabah açılıyor'), 15_000), await a.locator('body').innerText());
  await shot(a, 'switches-3-closed');
  await world.tap();
  check('open again with one tap', await until(async () => !(await b.getByText('Yarın sabah açılıyor').isVisible())));
  await go(a, '/world');
  check('and for the other phone', await until(async () => !(await a.locator('body').innerText()).includes('Geçici olarak') && (await a.locator('body').innerText()).length > 40, 15_000));

  await b.getByText(/39 oyun, hepsi açık/).tap();
  check('the games, one by one', await seen(b.getByText('Okey', { exact: true }).first()));
  await shot(b, 'switches-4-games');
  const set = async (name, state, note) => {
    await b.getByText(name, { exact: true }).first().scrollIntoViewIfNeeded();
    await b.getByText(name, { exact: true }).first().tap();
    await b.getByText(state, { exact: true }).last().tap();
    if (note) await b.getByLabel('Not (isteğe bağlı)').fill(note);
    await sleep(500);
    await shot(b, `switches-5-${state}`);
    await button(b, 'Kaydet').tap();
    return until(async () => !(await button(b, 'Kaydet').isVisible().catch(() => false)));
  };
  check('Okey for the staff only', await set('Okey', 'Yalnız ekip', 'Deneniyor'));
  await go(a, '/games/okey');
  check('its page is closed for the other phone', await seen(text(a, 'Deneniyor'), 15_000), await a.locator('body').innerText());
  for (const [where, what] of [['/games/shop/okey', 'its store'], ['/games/solo/okey', 'the game against the computer'], ['/games/okey/match', 'the quick match']]) {
    await go(a, where);
    check(`and ${what}`, await seen(text(a, 'Deneniyor'), 15_000));
  }
  await go(a, '/games/solo');
  check('gone from the list, the others are there', (await seen(a.getByText(/Tavla/).first(), 15_000)) && await a.getByText('Okey', { exact: true }).count() === 0);
  await go(b, '/games/okey');
  check('the staff still plays', await seen(button(b, /Hızlı|Oda/), 15_000), await b.locator('body').innerText());
  await shot(b, 'switches-6-staff');
  await go(b, '/admin/games');
  await seen(b.getByText('Okey', { exact: true }).first(), 15_000);
  check('Okey closed', await set('Okey', 'Kapalı'));
  await go(b, '/games/okey');
  check('for the staff too', await (await seen(text(b, 'Geçici olarak kullanılamıyor'), 15_000)) && (await seen(text(b, 'Deneniyor'))));
  await button(b, 'Geri').tap();
  check('and there is a way back', await until(async () => new URL(b.url()).pathname !== '/games/okey'), b.url());
  await go(b, '/admin/audit');
  check('all of it is in the audit log', (await seen(b.getByText('Oyun açıldı ya da kapatıldı').first(), 15_000)) && (await seen(b.getByText('Özellik açıldı ya da kapatıldı').first())), await b.locator('body').innerText());
  await shot(b, 'switches-7-log');
  await go(b, '/features');
  check('the settings page has no switches of modules any more', (await seen(text(b, /Sürüm/), 15_000)) && await b.getByRole('switch', { name: /anahtarı|modülü/ }).count() === 0);
  await shot(b, 'switches-8-settings');
} catch (e) {
  check('to the end', false, String(e));
} finally {
  await db.admin("update public.app_config set value = value - 'games' - 'notes' || '{\"disabled_features\": []}' where key = 'app_gate';").catch(() => undefined);
  await app.stop();
}
