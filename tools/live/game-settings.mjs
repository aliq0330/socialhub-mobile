/**
 * Pictures of the settings of every game: a match against the computer is begun, the gear pressed, every page looked at; in an arena game the keys are also arranged.
 *   node tools/live/game-settings.mjs <database> <dist> <folder for pictures> <games, comma separated> [tr-TR|ar-EG|ru-RU...] ["iPhone 13"]      (backend.mjs says how database and build are made)
 * Says what a program can see that is wrong: a page that is missing, words cut off, an error on the page.
 */
import { LOOKS, sleep, startApp } from './backend.mjs';

const [database, dist, out, list, language = 'tr-TR', device = 'iPhone 13'] = process.argv.slice(2);
const app = await startApp({ database, dist, out });
const START = /^(Başla|Start|Empezar|Comenzar|Iniciar|Começar|Mulai|Commencer|Начать|ابدأ|शुरू करें|Bắt đầu|เริ่ม)/;
const T = (await import(`../../src/core/i18n/locales/${language.slice(0, 2)}/arcade.ts`)).default.kit;
const okeyMenu = (await import(`../../src/core/i18n/locales/${language.slice(0, 2)}/okey.ts`)).default.table.menu;
const high = (await import(`../../src/core/i18n/locales/${language.slice(0, 2)}/arcade.ts`)).default.headball.high;
const cut = () => [...document.querySelectorAll('div[dir],span,h1,h2,h3')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && e.children.length === 0 && getComputedStyle(e).textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1; }).map((e) => e.textContent.slice(0, 40));
/** Played with others only: a room with a friend in it. */
const RACES = { racing: { track: 'city_night', laps: 1, mode: 'classic', nitro: true }, subway: { course: 'reef', difficulty: 'easy' } };
const ONLINE = ['memory', 'trivia', 'word_chain', ...Object.keys(RACES)];
const room = async (user, game) => {
  const mate = await app.person('Zeynep', LOOKS[1]);
  const ok = (r) => { if (r.error) throw new Error(r.error); return r.value; };
  const id = ok(await app.db.client(user, 'game_create_room', { game, room_name: 'Deneme', room_visibility: 'public', max_people: 2, min_people: 2, spectators: true, room_settings: RACES[game] ?? {} }));
  ok(await app.db.client(mate, 'game_join_room', { room: id, as_spectator: false }));
  // a race starts by itself when the last place is taken
  if ((await app.db.admin(`select status from public.game_rooms where id = '${id}';`)) === 'in_progress') return id;
  ok(await app.db.client(mate, 'game_set_ready', { room: id, ready: true }));
  ok(await app.db.client(user, 'game_start', { room: id }));
  return id;
};
/** This machine draws without a graphics chip. */
const light = (game) => (page) => page.addInitScript((g) => localStorage.setItem(`games.${g}.options.v1`, JSON.stringify({ quality: 'verylow' })), game);
const one = async (user, game) => {
  const p = await app.phone(user, ONLINE.includes(game) ? `/games/room/${await room(user, game)}` : `/games/solo/${game}`, { language, device, before: light(game) });
  if (!ONLINE.includes(game)) await p.getByRole('button', { name: START }).last().click({ timeout: 25_000 });
  await sleep(9000);
  // a game that wants the phone on its side: turned by hand here
  if (process.env.WIDE) { const v = p.viewportSize(); await p.setViewportSize({ width: v.height, height: v.width }); await sleep(2500); }
  if (game === 'okey') await p.getByRole('button', { name: okeyMenu }).first().click();
  await (game === 'okey' ? p.getByText(T.settings, { exact: true }).last() : p.getByRole('button', { name: T.settings, exact: true }).first()).click({ timeout: 25_000 });
  await p.getByRole('tab').first().waitFor();
  const tabs = await p.getByRole('tab').allTextContents();
  console.log(game, tabs.join(' · '));
  for (const [i, name] of tabs.entries()) {
    await p.getByRole('tab', { name, exact: true }).first().click();
    await sleep(350);
    await app.shot(p, `${game}-${i}`);
    const c = await p.evaluate(cut);
    if (c.length) console.log('  cut:', game, name, JSON.stringify(c));
  }
  app.check(`${game}: sound, picture and the rest`, tabs[0] === T.tabSound && tabs[1] === T.tabPicture, tabs);
  if (tabs.includes(T.tabKeys)) {
    await p.getByRole('button', { name: T.arrangeOpen, exact: true }).click();
    await sleep(700);
    await app.shot(p, `${game}-keys`);
    const stick = p.getByRole('button', { name: game === 'headball' ? high : T.stick, exact: true }).last();
    const from = await stick.boundingBox();
    await p.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await p.mouse.down();
    // the keys of Kafa Topu stay on their strip
    await p.mouse.move(from.x + from.width / 2 + (game === 'headball' ? -330 : 10), game === 'headball' ? from.y + 20 : from.y - 90, { steps: 6 });
    await p.mouse.up();
    await p.getByRole('button', { name: T.keySmaller, exact: true }).click();
    await sleep(500);
    const to = await stick.boundingBox();
    app.check(`${game}: a key was moved and made smaller`, (Math.abs(to.x - from.x) > 8 || Math.abs(to.y - from.y) > 8) && to.width < from.width, { from, to });
    await p.getByRole('button', { name: T.done, exact: true }).click();
    await sleep(900);
    await app.shot(p, `${game}-after`);
  } else {
    await p.getByRole('button', { name: T.backToGame, exact: true }).click();
    await sleep(700);
    await app.shot(p, `${game}-after`);
  }
  await p.context().close();
};
try {
  const all = list.split(',');
  const people = [await app.person('Ayşe', LOOKS[1]), await app.person('Mert', LOOKS[0]), await app.person('Kaan', LOOKS[2])];
  await Promise.all(people.map(async (u, i) => { for (const g of all.filter((_, n) => n % 3 === i)) await one(u, g).catch((e) => app.check(`${g}: opens`, false, e.message.slice(0, 200))); }));
} finally { await app.stop(); }
