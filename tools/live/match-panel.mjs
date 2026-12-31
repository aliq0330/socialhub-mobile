/**
 * The page Eşleşme of the staff panel in the real app (docs/GAME-HALLS.md): an admin reads the numbers and changes a waiting time, a moderator only looks.
 *   node tools/live/match-panel.mjs <database> <dist> <folder for pictures>      (backend.mjs says how both are made)
 */
import { LOOKS, sleep, startApp, until } from './backend.mjs';

const [database, dist, out] = process.argv.slice(2);
const app = await startApp({ database, dist, out });
const { db, check, shot } = app;
const button = (p, name) => p.getByRole('button', { name }).last();
const seen = (l, ms) => until(() => l.isVisible(), ms);
try {
  const [boss, mod, ali] = await Promise.all([app.person('Patron', LOOKS[0]), app.person('Ece', LOOKS[1]), app.person('Ali', LOOKS[1])]);
  await db.admin(`insert into public.platform_staff (user_id, role) values ('${boss}', 'admin'), ('${mod}', 'moderator') on conflict (user_id) do update set role = excluded.role;
    delete from public.game_hall_log; delete from public.game_matchmaking_queue;
    update public.game_hall_conf set wait_s = case game_id when 'starship' then 180 else 120 end, extra_s = 60, extras = 2, vote_s = 15, open_at = 2, alone_s = 120;
    insert into public.game_matchmaking_queue (user_id, game_id, status, queued_at, matched_at)
      select '${ali}', g, case when n % 6 = 0 then 'cancelled' else 'matched' end, now() - interval '1 second' * n, case when n % 6 = 0 then null else now() - interval '1 second' * n + interval '48 seconds' end
        from unnest(array['dodgeball', 'balloons', 'chess', 'hockey']) g, generate_series(1, 24) n;
    insert into public.game_hall_log (game_id, kind, data)
      select g, 'start', jsonb_build_object('hall', 'quick', 'people', 3, 'figures', case when n < 11 and g = 'dodgeball' then 8 else 3 end, 'waited', 95) from unnest(array['dodgeball', 'balloons']) g, generate_series(1, 12) n;
    insert into public.game_hall_log (game_id, kind, data) values ('dodgeball', 'vote', '{"hall":"quick","bots":2,"plain":1,"more":1}'), ('dodgeball', 'left', '{}'), ('dodgeball', 'lost', '{}');`);
  const [b, m] = await Promise.all([app.phone(boss, '/admin'), app.phone(mod, '/admin/match')]);
  await button(b, /Eşleşme/).tap();
  check('the way from the panel, the busiest games', await seen(b.getByText('24 arama · 20 eşleşme · 48 sn').first(), 20_000), await b.locator('body').innerText());
  check('a mark where the numbers point at something', await b.getByText('Öneri var').count() === 1);
  await sleep(1500);
  await shot(b, 'match-1-list');
  await b.getByText('Yakan Top', { exact: true }).first().tap();
  check('the suggestion', await seen(b.getByText(/%83 kadarı bilgisayarla/)));
  await sleep(600);
  await shot(b, 'match-2-game');
  const more = b.getByRole('button', { name: 'Salonda bekleme süresi: artır' });
  await more.scrollIntoViewIfNeeded();
  for (let i = 0; i < 4; i += 1) await more.tap();
  check('two minutes become three', await seen(b.getByText('3 dk', { exact: true })));
  await shot(b, 'match-3-settings');
  await button(b, 'Kaydet').tap();
  check('saved, and the server has it', (await seen(b.getByText(/^Kaydedildi/))) && (await db.admin("select wait_s from public.game_hall_conf where game_id = 'dodgeball';")) === '180');
  check('written down', (await db.admin(`select count(*) from public.admin_audit_log where actor_id = '${boss}' and action = 'match_settings';`)) === '1');
  await button(b, 'Baştaki ayarlara dön').tap();
  check('and back', await until(async () => (await db.admin("select wait_s from public.game_hall_conf where game_id = 'dodgeball';")) === '120'));

  check('a moderator sees the list', await seen(m.getByText('24 arama · 20 eşleşme · 48 sn').first(), 20_000));
  await m.getByText('Hava Hokeyi', { exact: true }).first().tap();
  check('a game of two has one setting, and a moderator no buttons', (await seen(m.getByText('Tek başına arayana soru'))) && await m.getByText('Ek süre', { exact: true }).count() === 0 && await m.getByRole('button', { name: 'Kaydet' }).count() === 0);
  await shot(m, 'match-4-moderator');
} catch (e) {
  check('to the end', false, String(e));
} finally {
  await app.stop();
}
