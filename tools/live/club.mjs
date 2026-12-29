/**
 * A night in the club on two phones (docs/PLACES.md §11): the doorman, the bartender brings a drink, a player takes the decks from the house DJ, the hall goes wild.
 *   node tools/live/club.mjs <database> <dist> <folder for pictures> [parts]      (backend.mjs says how both are made)
 * Parts: door, drink, dj (all of them take about three minutes).
 */
import { LOOKS, sleep, startApp, until } from './backend.mjs';

const [database, dist, out, parts = 'door,drink,dj'] = process.argv.slice(2);
const does = (part) => parts.split(',').includes(part);
const app = await startApp({ database, dist, out });
const { db, check, shot } = app;
const button = (p, name) => p.getByRole('button', { name }).last();
const seen = (l, ms = 20_000) => until(async () => l.isVisible(), ms);
const menu = async (p, item) => {
  await p.getByRole('button', { name: /^(Diğer|Menü|Daha fazla|Seçenekler)/ }).first().tap();
  await sleep(700);
  await p.getByText(item, { exact: true }).last().tap();
  await sleep(900);
};
/** A finger on the joystick for some seconds: x to the right, y ahead. */
const walk = async (p, x, y, seconds) => {
  const pad = await p.getByLabel("Hareket joystick'i").first().boundingBox();
  const c = await p.context().newCDPSession(p);
  const at = { x: pad.x + pad.width / 2, y: pad.y + pad.height / 2 };
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
  for (let i = 1; i <= 5; i += 1) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at.x + (x * 50 * i) / 5, y: at.y - (y * 50 * i) / 5 }] });
  await sleep(seconds * 1000);
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
try {
  const [ali, ece] = await Promise.all([app.person('Ali', LOOKS[0]), app.person('Ece', LOOKS[1])]);
  await app.friends(ali, ece);
  for (const u of [ali, ece]) await db.admin(`insert into public.wallets (user_id, balance) values ('${u}', 500) on conflict (user_id) do update set balance = 500;`);
  const a = await app.phone(ali, '/world/create/nightclub');
  await button(a, 'Odayı aç').tap();
  check('the club is open', await seen(a.getByRole('button', { name: /DJ kabini$/ }).first(), 60_000));
  check('the doorman says hello by name', await seen(a.getByText('Hoş geldin Ali! Pist seni bekliyor.'), 60_000));
  await sleep(600);
  await shot(a, 'club-door');
  const rid = JSON.parse(await db.admin(`select to_json(room_id) from public.room_participants where user_id = '${ali}' and left_at is null;`));
  const e = await app.phone(ece, `/world/join/${rid}?v=nightclub`);
  check('two are in it', await seen(e.getByRole('button', { name: /DJ kabini$/ }).first(), 60_000));
  check('staff are not counted as people', (await a.getByText(/^3$|^4$|^5$/).count()) === 0);
  await sleep(4000);

  if (does('drink')) {
    console.log('== a drink in a booth');
    // into the raised corner and on along it until a sofa offers itself
    const sit = a.getByRole('button', { name: 'Otur', exact: true }).last();
    const free = () => sit.isVisible().catch(() => false);
    await walk(a, -0.93, 0.37, 5);
    for (let i = 0; i < 9 && !(await free()); i += 1) await walk(a, ...(i % 3 === 2 ? [0, 1] : [-1, 0.1]), 1.2);
    await shot(a, 'club-booth-near');
    check('there is a seat to sit on', await free());
    await sit.tap();
    await seen(button(a, 'Ayağa kalk'), 20_000);
    await sleep(3000);
    await shot(a, 'club-seated');
    await a.getByRole('button', { name: 'Ismarla' }).last().tap();
    await sleep(1200);
    await a.getByRole('radio', { name: /^Kokteyl|^Meyve/ }).first().tap();
    await button(a, 'Al').tap();
    check('the order is taken', await seen(a.getByText(/hazırlanıyor!/).first(), 12_000));
    const came = seen(a.getByText('Afiyet olsun!').first(), 90_000);
    for (let i = 0; i < 4; i += 1) {
      await sleep(4500);
      await shot(a, `club-way-${i}`);
    }
    check('and brought to the booth', await came);
    await shot(a, 'club-served');
    await button(a, 'Ayağa kalk').tap();
    check('stood up', await until(async () => !(await button(a, 'Ayağa kalk').isVisible()), 5000));
    await walk(a, 0.8, 0.2, 4);
    await sleep(1500);
    await shot(a, 'club-after');
  }

  if (does('dj')) {
    console.log('== Ali takes the decks');
    await menu(a, 'DJ kabini');
    await a.getByText('Voltaic', { exact: true }).last().tap();
    await button(a, 'Sıraya gir').tap();
    check('the server gives him the decks', await until(async () => (await db.admin(`select dj from public.club_state where room_id = '${rid}';`)).includes(ali), 15_000));
    await sleep(1500);
    await shot(a, 'club-dj-way');
    await sleep(13_000);
    await Promise.all([shot(a, 'club-dj-a'), shot(e, 'club-dj-e')]);
    await menu(a, 'DJ kabini');
    await a.getByRole('radio', { name: /3\. ışık/ }).tap();
    await button(a, 'Eller havaya!').tap();
    await sleep(400);
    await a.getByRole('button', { name: 'Kapat' }).last().tap().catch(() => undefined);
    check('everybody reads it', await seen(e.getByText('ELLER HAVAYA!'), 6000));
    await sleep(700);
    await Promise.all([shot(a, 'club-hands-a'), shot(e, 'club-hands-e')]);
    await sleep(5000);
    await e.getByRole('button', { name: /beğen/ }).first().tap();
    check('the hall goes wild', await seen(e.getByText('Pist coştu!').first(), 10_000));
    await sleep(1200);
    await Promise.all([shot(a, 'club-wild-a'), shot(e, 'club-wild-e')]);
    // Ali looks around from the decks: people far away are light figures in their own clothes
    for (let i = 0; i < 4; i += 1) {
      await a.mouse.move(375, 470); // the right half: the left one walks
      await a.mouse.down();
      for (let x = 375; x >= 215; x -= 16) await a.mouse.move(x, 470);
      await a.mouse.up();
      await sleep(900);
      await shot(a, `club-round-${i}`);
    }
  }
} catch (e) { check('no error', false, e.stack); }
await app.stop();
