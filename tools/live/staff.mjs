/**
 * Who works in the arcade, the cinema and the wedding hall (docs/PLACES.md §12), on one phone: the hello, an order, where it ends up.
 *   node tools/live/staff.mjs <database> <dist> <folder for pictures> [arcade,cinema,wedding]      (backend.mjs says how both are made)
 */
import { LOOKS, sleep, startApp, until } from './backend.mjs';

const [database, dist, out, parts = 'arcade,cinema,wedding'] = process.argv.slice(2);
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
const enter = async (user, venue) => {
  const p = await app.phone(user, `/world/create/${venue}`);
  await button(p, 'Odayı aç').tap();
  check(`${venue} is open`, await seen(p.getByRole('button', { name: /^(Diğer|Menü|Daha fazla|Seçenekler)/ }).first(), 60_000));
  return p;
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
/** A finger drawn sideways across the picture turns the camera. */
const drag = async (p, by) => {
  const c = await p.context().newCDPSession(p);
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 60, y: 400 }] });
  for (let i = 1; i <= 12; i += 1) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 60 + (by * i) / 12, y: 400 }] }); await sleep(40); }
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
const order = async (p, what, item) => {
  await menu(p, what);
  await p.getByRole('radio', { name: new RegExp(`^${item}`) }).tap();
  await p.getByRole('button', { name: 'Al', exact: true }).last().tap();
  check('it is being made', await seen(p.getByText(`${item} hazırlanıyor!`).last(), 8000));
};
try {
  const people = await Promise.all(['Ali', 'Ece', 'Mert'].map((n, i) => app.person(n, LOOKS[i])));
  for (const u of people) await db.admin(`insert into public.wallets (user_id, balance) values ('${u}', 500) on conflict (user_id) do update set balance = 500;`);
  if (does('arcade')) {
    const p = await enter(people[0], 'game-arcade');
    await sleep(6000);
    await shot(p, 'staff-arcade');
    await order(p, 'Ismarla', 'Patlamış mısır');
    check('the order is ready', await seen(p.getByText('Afiyet olsun!').last(), 40_000));
    await shot(p, 'staff-arcade-served');
    await p.context().close();
  }
  if (does('cinema')) {
    const p = await enter(people[1], 'cinema-hall');
    await shot(p, 'staff-cinema-hall');
    // the hello is short: it is watched for from now on
    const met = seen(p.getByText('Hoş geldin Ece! Salon arkada.').last(), 45_000);
    // turned round (800 points of finger are a full turn), to the wall, and along it until the opening lets one through, into the foyer
    await drag(p, 230);
    await drag(p, 170);
    await walk(p, 0, 1, 1.2);
    await walk(p, 1, 0.05, 6);
    await walk(p, -0.3, 0.95, 2.6);
    await walk(p, -0.05, 1, 3);
    check('the ticket desk says hello by name', await met);
    await sleep(600);
    await shot(p, 'staff-cinema');
    await order(p, 'Mısır al', 'Patlamış mısır');
    check('the order is ready', await seen(p.getByText('Afiyet olsun!').last(), 40_000));
    await shot(p, 'staff-cinema-served');
    await p.context().close();
  }
  if (does('wedding')) {
    const p = await enter(people[2], 'wedding-registry-office');
    check('the host says hello by name', await seen(p.getByText('Hoş geldin Mert! Bu salonda nikâh kıyabilirsiniz.').last(), 110_000));
    await sleep(600);
    await shot(p, 'staff-wedding');
    await p.context().close();
  }
} catch (e) {
  check('went through', false, String(e.stack ?? e));
}
await app.stop();
