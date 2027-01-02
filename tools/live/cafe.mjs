/**
 * An evening in the café on two phones (docs/PLACES.md §3): to a table, into the game, out of it in every way there is, and each time back in the café.
 *   node tools/live/cafe.mjs <database> <dist> <folder for pictures> [parts] [hour]      (backend.mjs says how both are made)
 * Parts: leave, back, watch, barista (all of them take about six minutes, one about two). `hour`: what the phones' clocks show, for the light of the venue.
 */
import { LOOKS, sleep, startApp, until } from './backend.mjs';

const [database, dist, out, parts = 'leave,back,watch,barista', hour] = process.argv.slice(2);
const does = (part) => parts.split(',').includes(part);
const app = await startApp({ database, dist, out });
const { db, check, shot } = app;
const button = (p, name) => p.getByRole('button', { name }).last();
const seen = (l, ms = 20_000) => until(async () => l.isVisible(), ms);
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
/** One comes in at a place that depends on who one is: beside a table "sit" and "play" stand in place of the list, so a few steps away from it first. */
const list = async (p, ms = 60_000) => {
  const pick = button(p, 'Bir masa seç');
  await until(async () => (await pick.isVisible()) || (await p.getByRole('button', { name: /^(Oyna|İzle)$/ }).last().isVisible()), ms);
  for (const [x, y] of [[0, -1], [1, 0], [0, -1], [-1, 0]]) {
    if (await seen(pick, 1200)) return true;
    await walk(p, x, y, 1.5);
  }
  return seen(pick, 1200);
};
const LEAVE = /^(Oyundan ayrıl|Odadan ayrıl|İzlemeyi bırak)$/;
const row = async (q) => JSON.parse((await db.admin(q)) || 'null');
try {
  const [ali, ece] = await Promise.all([app.person('Ali', LOOKS[0]), app.person('Ece', LOOKS[1])]);
  await app.friends(ali, ece);
  await db.admin(`insert into public.wallets (user_id, balance) values ('${ali}', 500) on conflict (user_id) do update set balance = 500;`);
  const clock = (p) => (hour ? p.addInitScript((h) => { Date.prototype.getHours = () => h; }, Number(hour)) : undefined);
  const a = await app.phone(ali, '/world/create/cafe', { before: clock });
  a.on('dialog', (d) => void d.accept());
  await button(a, 'Odayı aç').tap();
  check('the café is open', await list(a));
  if (does('barista')) {
    check('the barista says hello by name', await seen(a.getByText('Hoş geldin Ali!'), 40_000));
    await sleep(500);
    await shot(a, `cafe-hello-${hour ?? 'now'}`);
  }
  const rid = await row(`select to_json(room_id) from public.room_participants where user_id = '${ali}' and left_at is null;`);
  const e = await app.phone(ece, `/world/join/${rid}?v=cafe`, { before: clock });
  e.on('dialog', (d) => void d.accept());
  check('two are in it', await list(e));
  const inCafe = async (p, name, ms = 15_000, who = p === a ? ali : ece) => {
    const at = await until(async () => new URL(p.url()).pathname === `/world/room/${rid}`, ms);
    const hud = at && (await seen(button(p, 'Odadan ayrıl'), 8000));
    const here = await row(`select to_json(exists (select 1 from public.room_participants where room_id = '${rid}' and user_id = '${who}' and left_at is null));`);
    check(`${name}: back in the café, in the same room`, hud && here, { url: p.url(), hud, here });
  };
  /** The first to an empty table through the list, the other one through the sign that somebody waits; into the match. */
  const play = async (n, game = 'Tavla') => {
    const sitting = await button(a, 'Ayağa kalk').isVisible().catch(() => false);
    if (!sitting) {
      await list(a);
      await button(a, 'Bir masa seç').tap();
      await sleep(600);
      await a.getByText(game, { exact: true }).first().tap();
    }
    // exactly this name: the sign over a free table says "otur ve oyna" while one walks to it
    const start = a.getByRole('button', { name: 'Oyna', exact: true }).last();
    await seen(start, 40_000);
    await start.tap();
    check(`match ${n}: the first one waits at the table`, await seen(a.getByRole('button', { name: /^Bekliyor/ }), 8000));
    const go = e.getByRole('button', { name: /^(Otur|Masaya katıl)$/ }).first();
    await seen(go, 15_000);
    await go.tap();
    const ok = await until(async () => /\/games\/room\//.test(a.url()) && /\/games\/room\//.test(e.url()), 40_000);
    check(`match ${n}: the game opened for both`, ok, [a.url(), e.url()]);
    if (!ok) await Promise.all([shot(a, `cafe-${n}-stuck-a`), shot(e, `cafe-${n}-stuck-e`)]);
    await sleep(3000);
  };
  /** The match is dealt and its board is there. */
  const dealt = (p) => until(async () => !(await p.getByText('Maç hazırlanıyor...').isVisible()) && (await p.getByRole('button', { name: LEAVE }).first().isVisible()), 25_000);
  const leave = async (p) => { await p.getByRole('button', { name: LEAVE }).first().tap(); };
  await shot(a, 'cafe-1-room');

  if (does('leave')) {
    console.log('== out half-way, and the other one from the result');
    await play(1);
    check('the match is dealt', await dealt(a));
    await shot(a, 'cafe-2-match');
    await leave(a);
    await inCafe(a, 'left half-way');
    check('the other one sees the result', await seen(button(e, 'Mekâna dön'), 25_000));
    await button(e, 'Mekâna dön').tap();
    await inCafe(e, 'after the result');
    await sleep(1500);
    await Promise.all([shot(a, 'cafe-3-back-a'), shot(e, 'cafe-3-back-e')]);
  }

  if (does('back')) {
    console.log('== the phone\'s back button, back into the match, and the app closed in the middle of it');
    await play(2);
    await dealt(a);
    await a.goBack();
    await inCafe(a, 'the back button');
    check('the match waits for me', await seen(button(a, 'Oyuna dön'), 15_000));
    await button(a, 'Oyuna dön').tap();
    check('and I am back in it', await until(async () => /\/games\/room\//.test(a.url()), 8000) && await dealt(a));
    await a.reload();
    check('opened again after a crash: still in the match', await dealt(a));
    await leave(a);
    await inCafe(a, 'left after the app was opened again', 40_000);
    await seen(button(e, 'Mekâna dön'), 25_000);
    await e.goBack();
    await inCafe(e, 'the back button on the result');
  }

  if (does('watch')) {
    console.log('== somebody watches, and the table is closed under everybody');
    await play(3);
    await dealt(e);
    const can = await app.person('Can', LOOKS[2]);
    const w = await app.phone(can, `/world/join/${rid}?v=cafe`, { before: clock });
    w.on('dialog', (d) => void d.accept());
    if (!(await list(w))) await shot(w, 'cafe-4-stuck');
    await button(w, 'Bir masa seç').tap();
    await sleep(700);
    await w.getByText(/Oynanıyor/).last().tap();
    check('the third one watches the match', await until(async () => /\/games\/room\//.test(w.url()), 15_000));
    await dealt(w);
    await shot(w, 'cafe-4-watching');
    await leave(w);
    await inCafe(w, 'watched and left', 15_000, can);
    await db.admin(`with r as (update public.game_rooms set status = 'cancelled' where venue_room_id = '${rid}' and status = 'in_progress' returning id) update public.game_sessions s set status = 'cancelled' from r where s.room_id = r.id and s.status = 'in_progress';`);
    for (const [p, n] of [[a, 'a'], [e, 'e']]) {
      check(`${n}: a closed table shows the way back`, await seen(button(p, 'Mekâna dön'), 40_000));
      await button(p, 'Mekâna dön').tap();
      await inCafe(p, `${n}: the table was closed`);
    }
  }

  if (does('watch')) {
    console.log('== getting up');
    if (!(await button(a, 'Ayağa kalk').isVisible())) check('still on the same chair', false);
    await button(a, 'Ayağa kalk').tap();
    check('stood up', await seen(button(a, 'Otur'), 5000));
    await sleep(700);
    await shot(a, 'cafe-5-stood');
  }

  if (does('barista')) {
    console.log('== the barista: hello, an order to the table, a game against the computer');
    // beside a table the button to sit down stands in place of the list
    if (await button(a, 'Bir masa seç').isVisible()) {
      await button(a, 'Bir masa seç').tap();
      await sleep(600);
      await a.getByText('Tavla', { exact: true }).first().tap();
    } else await a.getByRole('button', { name: 'Otur', exact: true }).last().tap();
    await seen(button(a, 'Ayağa kalk'), 25_000);
    await sleep(2500);
    await shot(a, 'cafe-seated');
    await a.getByRole('button', { name: /^(Diğer|Menü|Daha fazla|Seçenekler)/ }).first().tap().catch(() => undefined);
    await sleep(700);
    await a.getByText('Ismarla', { exact: true }).first().tap();
    await sleep(1500);
    await a.getByRole('radio', { name: /^Kahve/ }).first().tap();
    await button(a, 'Al').tap();
    check('the order is taken', await seen(a.getByText('Kahve hemen geliyor!'), 12_000));
    // the card is there for a few seconds only: watched for while the pictures are taken
    const came = seen(a.getByText('Afiyet olsun!').first(), 90_000);
    for (let i = 0; i < 3; i += 1) {
      await sleep(4000);
      await shot(a, `cafe-way-${i}`);
    }
    check('and brought to the table', await came);
    await shot(a, 'cafe-served');
    await a.getByRole('button', { name: /^(Diğer|Menü|Daha fazla|Seçenekler)/ }).first().tap().catch(() => undefined);
    await sleep(700);
    await a.getByText('Bilgisayara karşı okey').first().tap();
    check('okey against the computer opens and is dealt', await until(async () => /\/games\/solo\/okey/.test(a.url()), 10_000) && await seen(a.getByRole('button', { name: 'Menü', exact: true }).last(), 40_000));
    await sleep(3000);
    await shot(a, 'cafe-practice');
    // held upright, the table first asks to be turned
    await a.getByRole('button', { name: 'Böyle devam et' }).last().tap({ timeout: 4000 }).catch(() => undefined);
    await a.getByRole('button', { name: 'Menü', exact: true }).last().tap();
    await a.getByText('Masadan ayrıl', { exact: true }).last().tap();
    await inCafe(a, 'left the game against the computer');
    check('on the same chair', await seen(button(a, 'Ayağa kalk'), 5000));
  }
} catch (e) { check('no error', false, e.stack); }
await app.stop();
