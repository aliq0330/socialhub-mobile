/**
 * What lies over a match, on three phones (docs/MATCH-TALK.md): two lines of the chat that go by themselves, the whole chat behind its button, the circle of a
 * team, the scoreboard, a person's card with a message, and a row of gifts that everybody in the room sees.
 *   node tools/live/match-talk.mjs <database> <dist> <folder for pictures> [table,team,others]      (backend.mjs says how both are made)
 */
import { randomUUID } from 'node:crypto';

import { sleep, startApp, until } from './backend.mjs';

const [database, dist, out, parts = 'table,team,others'] = process.argv.slice(2);
const wants = (part) => parts.split(',').includes(part);
const app = await startApp({ database, dist, out });
const { db, check, shot } = app;
const ok = (r) => { if (r.error) throw new Error(r.error); return r.value; };
const button = (p, name) => p.getByRole('button', { name, exact: true });
const settled = async (p) => { await p.mouse.move(1, 1); await sleep(700); };
const say = (u, room, body) => db.client(u, 'game_room_say', { room, body, client_id: randomUUID() });
/** This machine draws without a graphics chip: the lowest level, or a picture takes longer than a line of the chat stays. */
const light = (game) => (page) => page.addInitScript((g) => localStorage.setItem(`games.${g}.options.v1`, JSON.stringify({ quality: 'verylow' })), game);
/** A room of these people with a running match. */
async function match(game, players, settings) {
  const room = ok(await db.client(players[0], 'game_create_room', { game, room_name: 'Akşam masası', room_visibility: 'public', max_people: players.length, min_people: 2, spectators: true, room_settings: settings }));
  for (const u of players.slice(1)) ok(await db.client(u, 'game_join_room', { room, as_spectator: false }));
  // a race starts by itself when the last place is taken
  if ((await db.admin(`select status from public.game_rooms where id = '${room}';`)) === 'in_progress') return room;
  for (const u of players.slice(1)) ok(await db.client(u, 'game_set_ready', { room, ready: true }));
  ok(await db.client(players[0], 'game_start', { room }));
  return room;
}
const RACES = { racing: { track: 'city_night', laps: 1, mode: 'classic', nitro: true }, subway: { course: 'reef', difficulty: 'easy' } };
const balance = async (u) => Number(await db.admin(`select balance from public.wallets where user_id = '${u}';`));
try {
  const [ali, ece, mert] = await Promise.all([app.person('Ali'), app.person('Ece'), app.person('Mert')]);
  for (const u of [ali, ece, mert]) await db.admin(`insert into public.wallets (user_id, balance) values ('${u}', 1000) on conflict (user_id) do update set balance = 1000;`);
  // Ali and Mert are friends (a message needs that by default); Ece is a stranger at the same table.
  await app.friends(ali, mert);

  if (wants('table')) {
  const table = await match('king', [ali, ece, mert], {});
  const [a, e] = await Promise.all([app.phone(ali, `/games/room/${table}`, { before: light('king') }), app.phone(ece, `/games/room/${table}`, { before: light('king') })]);
  check('the match has a scoreboard and a chat button', (await until(() => button(a, 'Skor tabelası').isVisible(), 30_000)) && (await button(a, 'Sohbeti aç').isVisible()));
  await sleep(3500);
  await say(ece, table, 'Bu el benim, haberin olsun');
  await say(mert, table, 'Hadi bakalım, kupayı kim alacak?');
  check('a line stands on the picture', await until(() => a.getByText(/kupayı kim alacak/).first().isVisible(), 10_000));
  await say(ece, table, 'Üçüncü satır eskisini iter');
  await until(() => a.getByText(/Üçüncü satır/).first().isVisible());
  check('never more than two', !(await a.getByText(/Bu el benim/).first().isVisible().catch(() => false)));
  await shot(a, 'mt-01-lines');
  check('they go by themselves', await until(async () => !(await a.getByText(/Üçüncü satır/).first().isVisible().catch(() => false)), 12_000));
  await button(a, 'Sohbeti aç, yeni mesaj var').click();
  check('the whole chat opens', await until(() => a.getByText('Maç sohbeti').isVisible()));
  check('it says who reads it', await until(() => a.getByText('Odadaki herkes okur').isVisible()));
  await a.getByRole('textbox').last().fill('Geliyorum!');
  await a.getByRole('textbox').last().press('Enter');
  check('the others read it on their picture', await until(() => e.getByText(/Geliyorum!/).first().isVisible(), 10_000));
  await settled(a);
  await shot(a, 'mt-02-chat');
  await a.getByRole('button', { name: 'Ece, profil kartını aç' }).last().click({ force: true });
  check('a name in the chat opens the card', await until(() => a.getByRole('button', { name: 'Mesaj yaz' }).isVisible()));
  await until(() => a.getByRole('radio', { name: /^Gül/ }).isVisible(), 15_000);
  await a.getByRole('radio', { name: /^Gül/ }).click();
  await settled(a);
  await shot(a, 'mt-03-card');
  const price = Number(await db.admin("select price_coins from public.gift_catalog where id = 'gift_rose';"));
  await a.getByRole('button', { name: /^Gönder: Gül/ }).click();
  for (let i = 0; i < 7; i += 1) { await a.getByRole('button', { name: 'Bir tane daha' }).click(); await sleep(230); }
  check('the row counts on the button', await until(() => a.getByText('×8').first().isVisible()));
  check('the others see the gift', await until(() => e.getByText('×8').first().isVisible(), 10_000));
  await Promise.all([shot(a, 'mt-04-row'), shot(e, 'mt-05-banner')]);
  check('it is one row in the books', await until(async () => (await db.admin(`select amount || ':' || price from public.user_gifts where sender_id = '${ali}' and recipient_id = '${ece}';`)) === `8:${8 * price}`, 10_000), await db.admin(`select amount || ':' || price from public.user_gifts where sender_id = '${ali}';`));
  check('and paid once', (await balance(ali)) === 1000 - 8 * price, await balance(ali));
  await a.getByRole('button', { name: 'Kapat' }).last().click();
  await sleep(500);
  if (await a.getByText('Maç sohbeti').isVisible()) await a.getByRole('button', { name: 'Kapat' }).last().click();

  await button(a, 'Skor tabelası').click();
  check('the scoreboard shows everybody', (await until(() => a.getByRole('button', { name: /^Mert/ }).last().isVisible())) && (await a.getByText('Kâhya 1').last().isVisible()));
  await settled(a);
  await shot(a, 'mt-06-board');
  await a.getByRole('button', { name: /^Mert/ }).last().click();
  check('a name on it opens the card', await until(() => a.getByRole('button', { name: 'Mesaj yaz' }).isVisible()));
  await a.getByRole('button', { name: 'Mesaj yaz' }).click();
  await a.getByRole('textbox', { name: /Mert için mesaj/ }).fill('Maçtan sonra konuşalım');
  await settled(a);
  await shot(a, 'mt-07-letter');
  await a.getByRole('button', { name: 'Gönder', exact: true }).click();
  check('the message is a real one', await until(async () => Number(await db.admin(`select count(*) from public.messages where sender_id = '${ali}' and content = 'Maçtan sonra konuşalım';`)) === 1, 10_000));
  await a.context().close();
  await e.context().close();
  }

  if (wants('team')) {

  // A game of two teams: the judge's word on who hears whom is written as the games server does it.
  const town = await match('copsrobbers', [ali, ece, mert], {});
  const wide = await app.phone(ali, `/games/room/${town}`, { device: 'iPhone 14 landscape', before: light('copsrobbers') });
  // the owner's start asks everybody how to begin first: the match is there when the vote is over
  check('the match has begun', await until(async () => (await db.admin(`select count(*) from public.game_sessions where room_id = '${town}';`)) === '1', 40_000));
  const session = await db.admin(`select id from public.game_sessions where room_id = '${town}';`);
  const team = (t, m) => ({ say: t, hear: [t], note: 'team', ...m });
  await db.service('http://db/rest/v1/rpc/game_talk_set', { body: JSON.stringify({ p_room: town, p_session: session, p_talk: { [ali]: team('0'), [ece]: team('1'), [mert]: team('0') } }) });
  check('the arena game has them too', await until(() => button(wide, 'Sohbeti aç').isVisible(), 30_000));
  await sleep(2500);
  await say(ece, town, 'Kuyumcudan kaçıyorlar, kapatın');
  await say(mert, town, 'Çatıdan gel, kamyon boş');
  check('my team is read', await until(() => wide.getByText(/kamyon boş/).first().isVisible(), 10_000));
  check('the other team is not', !(await wide.getByText(/Kuyumcudan/).first().isVisible().catch(() => false)));
  await shot(wide, 'mt-08-team');
  await button(wide, 'Sohbeti aç, yeni mesaj var').click();
  check('it says that only the team reads it', await until(() => wide.getByText('Yalnız takımın okur').isVisible()));
  await settled(wide);
  await shot(wide, 'mt-09-team-chat');
  await wide.getByRole('button', { name: 'Mert, profil kartını aç' }).last().click({ force: true });
  await until(() => wide.getByRole('radio', { name: /^Gül/ }).isVisible());
  await settled(wide);
  await shot(wide, 'mt-10-card-wide');
  await wide.context().close();

  }

  // The arena games written with a frame of their own, and the two races.
  for (const [game, device] of !wants('others') ? [] : [['balloons', 'iPhone 14'], ['racing', 'iPhone 14 landscape'], ['subway', 'iPhone 14']]) {
    const room = await match(game, [ali, mert], RACES[game] ?? {});
    const p = await app.phone(ali, `/games/room/${room}`, { device, before: light(game) });
    if (game === 'balloons') {
      await until(async () => (await db.admin(`select count(*) from public.game_sessions where room_id = '${room}';`)) === '1', 40_000);
      const one = { say: '0', hear: ['0'], note: 'team' };
      await db.service('http://db/rest/v1/rpc/game_talk_set', { body: JSON.stringify({ p_room: room, p_session: await db.admin(`select id from public.game_sessions where room_id = '${room}';`), p_talk: { [ali]: one, [mert]: one } }) });
    }
    check(`${game}: the chat button is there`, await until(() => button(p, 'Sohbeti aç').isVisible(), 40_000));
    await sleep(4000);
    await say(mert, room, 'Bu kez geçemezsin!');
    check(`${game}: the line is read`, await until(() => p.getByText(/Bu kez geçemezsin/).first().isVisible(), 10_000));
    await shot(p, `mt-11-${game}`);
    await p.context().close();
  }
} catch (x) {
  check('no error', false, x.stack);
  let n = 0;
  for (const c of app.browser.contexts()) for (const p of c.pages()) await shot(p, `mt-error-${n += 1}`).catch(() => undefined);
}
await app.stop();
