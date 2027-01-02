/**
 * The bag in the real app on this machine: the page of everything I own, a game's bag, putting things on and taking them off, the profile's frame,
 * buying, and "My look" in a waiting room (docs/GAME-STORE.md, "The bag"). Database and build: see backend.mjs.
 *   node tools/live/bag.mjs <database> <dist> <folder for pictures> [tr-TR|ar-EG|…] [dark|light] ["iPhone SE"]
 * PART=pages or PART=rooms looks at one half only (the 3D waiting room is slow without a graphics card).
 */
import { LOOKS, sleep, startApp, until } from './backend.mjs';

const [database, dist, out, language = 'tr-TR', theme = 'dark', device = 'iPhone 13'] = process.argv.slice(2);
const app = await startApp({ database, dist, out });
const { db, check } = app;
const tr = language === 'tr-TR';
const part = process.env.PART;
const pic = (p, name) => app.shot(p, `bag-${name}-${theme}-${language.slice(0, 2)}`);
try {
  const u = await app.person('Ayşe', LOOKS[1]);
  const poor = await app.person('Deniz', LOOKS[0]);
  await db.admin(`insert into public.wallets (user_id, balance) values ('${u}', 2000), ('${poor}', 300) on conflict (user_id) do update set balance = excluded.balance;
    insert into public.game_player_progress (user_id, game_id, xp, level, games_played, wins) values ('${u}', 'chess', 5000, 8, 30, 12), ('${u}', 'balloons', 900, 4, 11, 5), ('${u}', 'pool', 400, 3, 6, 2)
      on conflict (user_id, game_id) do update set xp = excluded.xp, level = excluded.level, games_played = excluded.games_played, wins = excluded.wins;
    insert into public.game_item_ownership (user_id, item_id, game_id, source, acquired_at)
      select '${u}', i.id, i.game_id, case when i.game_id in ('chess', 'pool') then 'purchase' else 'level' end, now() - row_number() over (order by md5(i.id)) * interval '7 hours'
      from public.game_items i join public.game_item_categories c on c.id = i.category_id
      where i.is_active and c.slot <> 'collection' and ((i.game_id in ('chess', 'balloons', 'pool', 'racing', 'hoops') and md5(i.id) < '7') or i.id in ('chess_board_royal', 'global_frame_neon', 'global_frame_gold', 'global_badge_star', 'global_title_regular'))
      on conflict do nothing;`);
  const worn = async (game, slot) => String(await db.admin(`select coalesce((select item_id from public.game_equipped_items where user_id = '${u}' and game_id = '${game}' and slot = '${slot}'), '');`)).trim();
  const p = await app.phone(u, '/games/bag', { theme, language, device });
  const go = async (at, wait = 3000) => { await p.goto(`http://localhost:18754${at}`); await sleep(wait); };
  const text = () => p.evaluate(() => document.body.innerText);

  if (part !== 'rooms') {
  await sleep(5000);
  await pic(p, 'list');
  await p.mouse.wheel(0, 700); await sleep(600); await pic(p, 'list2');
  if (tr) check('the page counts my things', /eşyan var/.test(await text()), (await text()).slice(0, 400));
  await go('/games/shop'); await pic(p, 'store');
  await p.mouse.wheel(0, 700); await sleep(600); await pic(p, 'store2');

  await go('/games/shop/chess?tab=bag'); await pic(p, 'chess');
  if (tr) {
    const label = String(await db.admin(`select count(*) from public.game_item_ownership where user_id = '${u}' and item_id = 'chess_board_royal';`)).trim();
    check('the board is mine', label === '1', label);
    await p.getByRole('radio').nth(1).waitFor({ timeout: 8000 });
    const board = p.getByRole('radiogroup').nth(1);
    await board.getByRole('radio').nth(1).click();
    check('a tap puts a thing on, on the server', await until(async () => (await worn('chess', 'board')) !== ''), await worn('chess', 'board'));
    await sleep(900); await pic(p, 'worn');
    await board.getByRole('radio').nth(0).click();
    check('the standard look takes it off', await until(async () => (await worn('chess', 'board')) === ''), await worn('chess', 'board'));
    await board.getByRole('radio').nth(1).click();
    await until(async () => (await worn('chess', 'board')) !== '');
  }
  await go('/games/shop/chess?item=chess_board_royal&tab=bag'); await pic(p, 'item');

  await go('/games/bag/profile'); await pic(p, 'profile');
  if (tr) {
    await p.getByRole('radio', { name: 'Neon çerçeve' }).click();
    check('the frame is on my profile', await until(async () => (await worn('global', 'frame')) === 'global_frame_neon'), await worn('global', 'frame'));
    await sleep(900); await pic(p, 'framed');
  }

  await go('/games/shop/chess');
  if (tr) {
    const before = Number(await db.admin(`select count(*) from public.game_item_ownership where user_id = '${u}';`));
    await p.getByRole('button', { name: /jeton$|, \d+ jeton/ }).last().click().catch(() => undefined);
    const buy = p.getByRole('button', { name: /jetona al$/ }).last();
    await buy.click({ timeout: 6000 });
    check('bought', await until(async () => Number(await db.admin(`select count(*) from public.game_item_ownership where user_id = '${u}';`)) > before));
    await sleep(2200); await pic(p, 'bought');
    check('it says that it is in the bag', /Çantana eklendi/.test(await text()));
    await p.getByRole('button', { name: 'Çantada gör' }).click();
    await sleep(900);
    check('and leads there', /Takılı olanlar/.test(await text()));
  }
  }

  if (tr && part !== 'pages') {
    p.setDefaultTimeout(40_000);
    const room = async (game, name) => {
      await go(`/games/${game}/new`);
      await p.getByRole('button', { name: /^Odayı kur/ }).last().click({ timeout: 8000 });
      await sleep(name === 'hall' ? 7000 : 3000);
      if (name === 'hall') await p.getByRole('button', { name: 'Diğer', exact: true }).first().dispatchEvent('click');
      await sleep(700); await pic(p, name);
      const mine = p.getByRole('button', { name: 'Görünümüm' });
      check(`my look stands in the waiting room (${name})`, (await mine.count()) > 0, (await text()).slice(0, 500));
      await mine.first().dispatchEvent('click'); await sleep(name === 'hall' ? 4000 : 1500); await pic(p, `${name}-look`);
    };
    await room('chess', 'lobby');
    await p.getByRole('radiogroup').last().waitFor();
    // the board may be worn already (bought above): a tap would take it off
    if ((await worn('chess', 'board')) === '') await p.getByRole('radiogroup').first().getByRole('radio').nth(1).click();
    await until(async () => (await worn('chess', 'board')) !== '');
    await sleep(600);
    const before = await worn('chess', 'board');
    await p.getByRole('radio', { name: 'Standart' }).first().click();
    check('changed without leaving the room', await until(async () => (await worn('chess', 'board')) !== before), before);
    check('still in the room', /\/games\/room\//.test(p.url()), p.url());
    await room('balloons', 'hall');
  }
  await p.context().close();

  if (part !== 'rooms') {
  const q = await app.phone(poor, '/games/bag', { theme, language, device });
  await sleep(4500); await pic(q, 'empty');
  await q.goto('http://localhost:18754/games/shop/chess?tab=bag'); await sleep(3000); await pic(q, 'chess-empty');
  }
} catch (e) {
  check('ran to its end', false, e.message);
} finally {
  await app.stop();
}
