/**
 * A room somebody runs, on four phones (docs/PLACES.md §2): opened and found in the list, the talking seats, a raised hand, a helper, silence, spectators,
 * the way from spectator into the room, and the voice that follows all of it.
 *   node tools/live/venue.mjs <database> <dist> <folder for pictures>      (backend.mjs says how both are made)
 */
import { LOOKS, sleep, startApp, until } from './backend.mjs';

const [database, dist, out] = process.argv.slice(2);
const app = await startApp({ database, dist, out });
const { db, check, shot } = app;
const button = (p, name) => p.getByRole('button', { name }).first();
const seen = (l, ms) => until(() => l.isVisible(), ms);
const talking = (p) => p.getByRole('button', { name: 'Mikrofonu kapat' }).first();
try {
  const people = await Promise.all(['Ali', 'Ece', 'Mert', 'Can'].map((n, i) => app.person(n, LOOKS[i % LOOKS.length])));
  const [ali, ece, mert, can] = people;
  await app.friends(ali, ece);
  const [a, e] = await Promise.all([app.phone(ali, '/world/venue/cafe'), app.phone(ece, '/world/venue/cafe')]);
  check('an empty venue asks for the first room', await seen(a.getByText('İlk odayı sen aç'), 30_000));
  await shot(a, 'venue-1-empty');
  await button(a, 'Oda aç').tap();
  await seen(a.getByText('Oda açmak ücretsiz'));
  await sleep(800);
  await shot(a, 'venue-2-create');
  await a.getByRole('switch', { name: 'Boş koltuğa herkes geçsin' }).tap();
  await button(a, 'Odayı aç').tap();
  check('the owner sits on the first seat', await seen(a.getByRole('button', { name: /^1\. koltuk: Ali/ }), 40_000));
  await e.reload();
  check('the room is in the list, with its owner', await seen(e.getByText(/arkadaşın içeride|Kuran: Ali/).first(), 30_000));
  await shot(e, 'venue-3-list');
  await button(e, 'Gir').tap();
  check('everybody sees who has a seat', await seen(e.getByRole('button', { name: /^1\. koltuk: Ali/ }), 40_000));
  const rid = JSON.parse(await db.admin(`select to_json(room_id) from public.room_participants where user_id = '${ece}' and left_at is null;`));
  const m = await app.phone(mert, `/world/join/${rid}?watch=1&v=cafe`);
  check('a spectator is told what that is', await seen(m.getByText(/Seni kimse görmüyor/), 40_000));

  await button(e, 'Söz iste').tap();
  check('the owner hears of a raised hand', await seen(a.getByRole('button', { name: /söz istiyor/ })));
  await sleep(6000);
  await Promise.all([shot(a, 'venue-4-owner'), shot(m, 'venue-5-spectator')]);
  await button(a, /söz istiyor/).tap();
  await seen(button(a, 'Söz ver'));
  await sleep(500);
  await shot(a, 'venue-6-hands');
  await button(a, 'Söz ver').tap();
  check('she sits on the second seat', await seen(e.getByRole('button', { name: /^2\. koltuk: Ece/ })));
  await a.getByRole('button', { name: 'Kapat' }).last().tap();
  await button(e, 'Mikrofonu aç').tap();
  check('her microphone opens', await seen(talking(e), 25_000));
  check('the owner and the spectator hear her', await until(async () => (await a.locator('audio').count()) > 0 && (await m.locator('audio').count()) > 0, 25_000));
  check('the ring goes to who talks', await seen(a.getByRole('button', { name: /^2\. koltuk: Ece, konuşuyor/i }), 15_000));
  await sleep(500);
  await shot(a, 'venue-7-talking');

  await a.getByRole('button', { name: /^2\. koltuk: Ece/ }).tap();
  await seen(button(a, 'Yardımcı yap'));
  await sleep(500);
  await shot(a, 'venue-8-card');
  await button(a, 'Mikrofonunu kapat').tap();
  check('muted by the owner: she is told and is not heard', await seen(e.getByText('Oda yönetimi mikrofonunu kapattı.')));

  await button(m, 'İfadeler').tap();
  await sleep(400);
  await m.getByRole('button', { name: 'Kalp' }).tap();
  check('an emote of a spectator flies over the others, with a name', await seen(a.getByText('Mert').first()));
  await shot(a, 'venue-9-flying');
  await button(m, 'Odaya gir').tap();
  check('from spectator into the room without leaving', await seen(button(m, 'Söz iste'), 20_000));

  await db.admin(`update public.virtual_rooms set max_capacity = 3 where id = '${rid}';`);
  const c = await app.phone(can, `/world/join/${rid}?v=cafe`);
  check('a full room says so, and what one may do', (await seen(c.getByText('Oda dolu'), 30_000)) && (await button(c, 'Yer açılınca haber ver').isVisible()));
  await shot(c, 'venue-10-full');
  await button(c, 'Yer açılınca haber ver').tap();
  check('told when a place is free', await seen(c.getByText('Tamam, yer açılınca bildirim gelecek.')));
  await a.setViewportSize({ width: 844, height: 390 });
  await sleep(4000);
  await shot(a, 'venue-11-sideways');
} catch (e) { check('no error', false, e.stack); }
await app.stop();
