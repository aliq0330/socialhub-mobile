/**
 * The group before a game on three phones (docs/GAME-GROUPS.md): the stage with everybody's avatar, chat, dances and emotes, the voice, sideways, and the
 * voice while one looks at other pages.
 *   node tools/live/group.mjs <database> <dist> <folder for pictures>      (backend.mjs says how both are made)
 */
import { LOOKS, sleep, startApp, until } from './backend.mjs';

const [database, dist, out] = process.argv.slice(2);
const app = await startApp({ database, dist, out });
const { db, check, shot } = app;
const mic = (p) => p.getByRole('switch', { name: 'Mikrofonum' });
try {
  const [ali, ece, mert] = await Promise.all([app.person('Ali', LOOKS[0]), app.person('Ece', LOOKS[1]), app.person('Mert', LOOKS[2])]);
  const ok = (r) => { if (r.error) throw new Error(r.error); return r.value; };
  const crew = ok(await db.client(ali, 'game_crew_create')).crew;
  for (const u of [ece, mert]) ok(await db.client(u, 'game_crew_join', { crew_code: crew.code }));
  ok(await db.client(ali, 'game_crew_set', { game: 'giantball' }));
  ok(await db.client(ece, 'game_crew_say', { ready: true }));
  ok(await db.client(mert, 'game_crew_say', { wish: 'korebe' }));
  const [a, e] = await Promise.all([app.phone(ali, '/games/group'), app.phone(ece, '/games')]);
  check('the stage says who stands on it', await until(() => a.getByLabel(/^Ece, Hazır/).isVisible(), 30_000));
  check('what somebody suggests stands over their head', await until(() => a.getByText('Körebe öneriyor').isVisible()));
  check('the microphone is there, and closed', (await until(() => mic(a).isVisible(), 20_000)) && (await mic(a).getAttribute('aria-checked')) !== 'true');
  await sleep(9000);
  await Promise.all([shot(a, 'group-1-upright'), shot(e, 'group-2-games')]);
  await e.getByRole('button', { name: 'Gruba git' }).tap();
  await until(() => e.getByRole('button', { name: 'Grup sohbeti' }).isVisible());
  await mic(a).tap();
  check('a tap opens the microphone', await until(async () => (await mic(a).getAttribute('aria-checked')) === 'true' && (await mic(a).getAttribute('aria-busy')) !== 'true', 20_000));
  check('the others hear it', await until(async () => (await e.locator('audio').count()) === 1, 20_000));
  await e.getByRole('button', { name: 'Grup sohbeti' }).tap();
  await e.getByRole('textbox', { name: 'Mesaj' }).fill('Hadi başlayalım!');
  await e.getByRole('button', { name: 'Gönder', exact: true }).tap();
  check('a line of the chat stands over the head', await until(() => a.getByText('Hadi başlayalım!').first().isVisible()));
  await e.getByRole('button', { name: 'Kapat' }).last().tap();
  await e.getByRole('button', { name: 'İfadeler' }).tap();
  await e.getByText('Dans', { exact: true }).tap();
  await sleep(400);
  await shot(e, 'group-3-wheel');
  await e.getByRole('button', { name: 'Macarena' }).tap();
  check('a dance is seen by the others', await until(() => a.getByLabel(/^Ece, .*Macarena/).isVisible()));
  await sleep(1500);
  await shot(a, 'group-4-dance');
  await a.setViewportSize({ width: 844, height: 390 });
  await sleep(5000);
  await shot(a, 'group-5-sideways');
  await a.getByRole('button', { name: 'Grup sohbeti' }).tap();
  await sleep(600);
  await shot(a, 'group-6-sideways-chat');
  await a.getByRole('button', { name: 'Kapat' }).last().tap();
  await a.setViewportSize({ width: 390, height: 664 });
  await a.getByRole('button', { name: 'Geri' }).first().tap();
  check('on another page the voice goes on, with its handle at the edge', (await until(() => mic(a).isVisible())) && (await mic(a).getAttribute('aria-checked')) === 'true');
  await sleep(1500);
  await shot(a, 'group-7-elsewhere');
} catch (e) { check('no error', false, e.stack); }
await app.stop();
