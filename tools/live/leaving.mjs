/**
 * The way out of a room, on two phones (docs/PLACES.md §2): leaving never leads back in, whoever runs the room chooses between leaving and closing, a closing
 * that fails says so, and the others hear of it at once.
 *   node tools/live/leaving.mjs <database> <dist> <folder for pictures>      (backend.mjs says how both are made)
 */
import { LOOKS, sleep, startApp, until } from './backend.mjs';

const [database, dist, out] = process.argv.slice(2);
const app = await startApp({ database, dist, out });
const { db, check, shot } = app;
const button = (p, name) => p.getByRole('button', { name, exact: true }).last();
const seen = (l, ms) => until(() => l.isVisible(), ms);
const at = (p) => new URL(p.url()).pathname;
/** Back where one came from, and still there a while later. */
const outside = async (p, where) => (await until(async () => at(p) === where, 3000)) && (await sleep(2500), at(p) === where);
const inside = (p) => seen(button(p, 'Odadan ayrıl'), 40_000);
const open = async (p) => { await button(p, 'Oda aç').tap(); await button(p, 'Odayı aç').tap(); return inside(p); };
try {
  // rooms of an earlier run would stand in the list too
  await db.admin("update public.virtual_rooms set status = 'closed' where status <> 'closed'; update public.room_participants set left_at = now(), left_reason = 'left' where left_at is null;");
  const [ali, ece] = await Promise.all([app.person('Ali', LOOKS[0]), app.person('Ece', LOOKS[1])]);
  await app.friends(ali, ece);
  const [a, e] = await Promise.all([app.phone(ali, '/world/venue/cafe'), app.phone(ece, '/world/venue/cafe')]);
  const status = async () => (await db.admin(`select status from public.virtual_rooms where owner_id = '${ali}' order by created_at desc limit 1;`)).trim().replaceAll('"', '');
  check('Ali opens a room', await open(a));
  await button(a, 'Odadan ayrıl').tap();
  check('alone: out at once, and not back in', await outside(a, '/world/venue/cafe'), a.url());
  check('and the room is closed', await status() === 'closed');

  check('another one', await open(a));
  await seen(button(e, 'Gir'), 20_000);
  await button(e, 'Gir').tap();
  check('Ece comes in', await inside(e));
  await button(e, 'Odadan ayrıl').tap();
  check('a guest is not asked, goes out and stays out', await outside(e, '/world/venue/cafe'), e.url());
  await button(e, 'Gir').tap();
  check('and can come in again', await inside(e));
  await until(async () => /· 2 kişi ·/.test(await a.locator('body').innerText()), 15_000);
  await button(a, 'Odadan ayrıl').tap();
  check('who runs it is told what leaving does', (await seen(a.getByText(/oda seni 3 dakika bekler/))) && (await seen(a.getByText(/içerideki 1 kişi de çıkar/))));
  await sleep(600);
  await shot(a, 'leaving-1-choice');
  await a.context().route('**/rpc/close_room', (r) => r.abort());
  await button(a, 'Odayı herkes için kapat').tap();
  check('no line: still in the room, with a way to try again', (await seen(a.getByText('Oda kapatılamadı'))) && (await seen(button(a, 'Tekrar dene'))) && await status() === 'open');
  await shot(a, 'leaving-2-failed');
  await a.context().unroute('**/rpc/close_room');
  await a.context().route('**/rpc/close_room', async (r) => { await sleep(700); await r.continue(); });
  await button(a, 'Tekrar dene').tap();
  check('the button works at once', await seen(button(a, 'Kapatılıyor…'), 500));
  check('Ece hears it', await seen(e.getByText('Oda sahibi odayı kapattı.'), 5000));
  const heard = Date.now();
  console.log(`     at most ${heard - Number(await db.admin(`select round(extract(epoch from closed_at) * 1000) from public.virtual_rooms where owner_id = '${ali}' order by created_at desc limit 1;`))} ms after the database closed it`);
  check('Ali is back at the venue', await outside(a, '/world/venue/cafe'), a.url());
  await shot(e, 'leaving-3-guest');
  await button(e, 'Dünyaya dön').tap();
  check('Ece goes to the world and stays there', await outside(e, '/world'), e.url());

  check('a third room', await open(a));
  const rid = JSON.parse(await db.admin(`select to_json(room_id) from public.room_participants where user_id = '${ali}' and left_at is null;`));
  const e2 = await app.phone(ece, `/world/join/${rid}?v=cafe`);
  check('Ece comes by a link', await inside(e2));
  await until(async () => /· 2 kişi ·/.test(await a.locator('body').innerText()), 15_000);
  await db.client(ali, 'set_moderator', { rid, target: ece, make_moderator: true });
  await button(a, 'Odadan ayrıl').tap();
  check('the helper is named', await seen(a.getByText(/Ayrılırsan odayı Ece yönetir/), 22_000));
  await sleep(500);
  await shot(a, 'leaving-4-helper');
  await button(a, 'Ayrıl').tap();
  check('Ali is out, Ece runs it', (await outside(a, '/world/venue/cafe')) && await status() === 'open' && (await db.admin(`select host_id = '${ece}' from public.virtual_rooms where id = '${rid}';`)).trim() === 't');
} catch (e) { check('no error', false, e.stack); }
await app.stop();
