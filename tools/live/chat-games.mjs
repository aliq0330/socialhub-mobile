/**
 * Games and gifts in a chat on two phones (docs/CHAT-GAMES.md): the two pictures beside the message box, the panels, a round of my own against a friend,
 * the result, the rounds once more, a board in turns, a live table, a gift that is opened and thanked for; and a group.
 *   node tools/live/chat-games.mjs <database> <dist> <folder for pictures> [light|dark] [rounds,boards,gifts,group]      (backend.mjs says how both are made)
 */
import { randomUUID } from 'node:crypto';

import { hoopsEngine } from '../../src/features/games/games/hoops/engine/engine.ts';
import { sleep, startApp, until } from './backend.mjs';
import { token } from '../games/live-db.mjs';

const [database, dist, out, theme = 'dark', parts = 'rounds,boards,gifts,group'] = process.argv.slice(2);
const app = await startApp({ database, dist, out });
const { db, check } = app;
const shot = (p, name) => app.shot(p, `${name}${theme === 'light' ? '-light' : ''}`);
const wants = (part) => parts.split(',').includes(part);
const ok = (r) => { if (r.error) throw new Error(r.error); return r.value; };
/** One intent (or, without, the start or the clock) to the judge, as that person's phone sends it. */
const judge = async (user, chat, action) => (await fetch(`${db.url}/functions/v1/game-referee`, {
  method: 'POST', headers: { authorization: `Bearer ${token(user)}`, 'content-type': 'application/json' }, body: JSON.stringify({ chat, ...(action ? { action, action_id: randomUUID() } : {}) }),
})).json();
/** A round of throws without a phone: the engine's own computer player throws at its moments. */
const playRound = async (user, chat, level = 'medium') => {
  await judge(user, chat);
  for (let i = 0; i < 80; i += 1) {
    const { play } = ok(await db.client(user, 'chat_game_picture', { message: chat }));
    if (!play || play.done) return;
    const move = hoopsEngine.bot(play.view, user, level, Math.random);
    if (move) {
      await sleep(Math.max(0, play.view.begun + move.throws[0].t - Date.now()));
      await judge(user, chat, move);
    } else { await sleep(1000); await judge(user, chat); }
  }
};
const newest = (cid) => db.admin(`select id from public.messages where conversation_id = '${cid}' order by created_at desc limit 1;`);
const button = (p, name) => p.getByRole('button', { name, exact: true });
try {
  const [ali, elif, mert] = await Promise.all([app.person('Ali'), app.person('Elif'), app.person('Mert')]);
  await app.friends(ali, elif);
  await app.friends(ali, mert);
  for (const u of [ali, elif]) await db.admin(`insert into public.wallets (user_id, balance) values ('${u}', 900) on conflict (user_id) do update set balance = 900;`).catch((e) => console.log('     wallet', e.message));
  const cid = ok(await db.client(ali, 'start_direct_conversation', { target: elif }));
  const chat = typeof cid === 'string' ? cid : cid.id;
  const [a, e] = await Promise.all([app.phone(ali, `/chat/${chat}`, { theme }), app.phone(elif, `/chat/${chat}`, { theme })]);
  check('the two pictures stand beside the message box', (await until(() => button(a, 'Oyunlar').isVisible(), 30_000)) && (await button(a, 'Hediye gönder').isVisible()));
  await sleep(1500);
  await shot(a, 'cg-01-composer');
  await a.getByRole('textbox').last().fill('Maç yapalım mı?');
  check('writing puts them away', await until(async () => !(await button(a, 'Oyunlar').isVisible())));
  await a.getByRole('textbox').last().fill('');

  if (wants('rounds')) {
    await button(a, 'Oyunlar').click();
    check('the panel names the friend', await until(() => a.getByText('Elif ile oyna').isVisible()));
    await sleep(700);
    await shot(a, 'cg-02-panel');
    await a.getByRole('button', { name: 'Basket Atışı' }).click();
    check('my round opens over the chat', await until(() => a.getByText('Tek hakkın var, süre Başla deyince işler.').isVisible()));
    await sleep(900);
    await shot(a, 'cg-03-start');
    const hoops = await newest(chat);
    check('the friend sees the card at once', await until(() => button(e, 'Oyna').isVisible()));
    await button(a, 'Başla').click();
    await sleep(6000);
    await shot(a, 'cg-04-hoops');
    const box = a.viewportSize();
    for (let i = 0; i < 5; i += 1) {
      await a.mouse.move(box.width / 2, box.height * 0.8);
      await a.mouse.down();
      await a.mouse.move(box.width / 2, box.height * 0.45, { steps: 6 });
      await a.mouse.up();
      await sleep(2600);
  }
  check('my round comes to its end', await until(() => a.getByText(/puan yaptın|Turun bitti/).first().isVisible(), 60_000));
  await sleep(900);
  await shot(a, 'cg-05-waiting');
  await button(a, 'Sohbete dön').click();
  await sleep(1200);
  await shot(a, 'cg-06-card-waits');
  await shot(e, 'cg-07-card-my-turn');
  check('the friend does not see my score', await until(() => e.getByText('? : –').isVisible()));
  await playRound(elif, hoops);
  check('the result stands on the card', await until(() => a.getByText(/Kazandın!|Kaybettin|Berabere/).first().isVisible(), 20_000));
  await sleep(1200);
  await shot(a, 'cg-08-result');
  const w = await app.phone(elif, `/games/chat/${hoops}`, { theme });
    check('the end of the match says who won', await until(() => w.getByText(/Kazandın!|Kaybettin|Berabere/).first().isVisible(), 30_000));
    await sleep(1200);
    await shot(w, 'cg-08b-end');
    await w.close();
    await button(a, 'İzle').click();
  check('the friend’s round runs once more', await until(() => a.getByText('Elif oynuyor').isVisible(), 20_000));
  await sleep(7000);
  await shot(a, 'cg-09-watch');
  await a.getByRole('button', { name: 'Kapat' }).first().click({ position: { x: 20, y: 10 } });
  await until(() => button(a, 'Oyunlar').isVisible());
  }

  if (wants('boards')) {
    await button(a, 'Oyunlar').click();
    await a.getByRole('button', { name: 'Dörtle' }).click();
    await sleep(6000);
    await shot(a, 'cg-10-fourup');
    const four = await newest(chat);
    const move = await judge(ali, four, { type: 'drop', col: 3 });
    check('a move on the board passes the turn', move.ok === true || move.version > 0, move);
    await sleep(1500);
    await shot(a, 'cg-11-fourup-moved');
    await button(e, 'Oyna').last().click();
    await sleep(5000);
    await shot(e, 'cg-12-fourup-other');
    await e.goBack();
    await a.goBack();

    await sleep(800);
    await button(a, 'Oyunlar').click();
    await sleep(500);
    await a.getByRole('button', { name: 'Hava Hokeyi' }).click();
    check('a live game waits in the chat', await until(() => button(e, 'Şimdi oyna').isVisible(), 20_000));
    await sleep(900);
    await shot(e, 'cg-13-live-card');
    await button(e, 'Şimdi oyna').click();
    check('both go into the room', (await until(async () => /games\/room/.test(e.url()), 20_000)) && (await until(async () => /games\/room/.test(a.url()), 20_000)), [a.url(), e.url()]);
    await sleep(4000);
    await shot(a, 'cg-14-live-room');
  }

  if (wants('gifts')) {
    const g = await app.phone(ali, `/chat/${chat}`, { theme });
    await until(() => button(g, 'Hediye gönder').isVisible(), 30_000);
    await button(g, 'Hediye gönder').click();
    check('the gifts name the friend', await until(() => g.getByText('Elif için hediye').isVisible()));
    await until(() => g.getByRole('radio', { name: /^Taç/ }).isVisible());
    await g.getByRole('radio', { name: /^Taç/ }).click();
    await g.getByLabel('Not (isteğe bağlı)').fill('Bugünün kraliçesi sensin!');
    await sleep(600);
    await shot(g, 'cg-15-gifts');
    await g.getByRole('button', { name: /^Taç gönder/ }).click();
    const r = await app.phone(elif, `/chat/${chat}`, { theme });
    check('the gift lies in the chat', await until(() => button(r, 'Hediyeyi al').isVisible(), 30_000));
    await sleep(900);
    await shot(r, 'cg-16-gift');
    await button(r, 'Hediyeyi al').click();
    await sleep(1300);
    await shot(r, 'cg-17-opened');
    check('a thank-you is one tap away', await until(() => button(r, 'Teşekkür et').isVisible(), 10_000));
    await sleep(2500);
    await button(r, 'Teşekkür et').click();
    check('the thanks arrive', await until(() => g.getByText('Çok teşekkür ederim! 💜').first().isVisible(), 15_000));
    check('the giver sees that it was opened', await until(() => g.getByText('Alındı').first().isVisible(), 15_000));
    await sleep(800);
    await shot(g, 'cg-18-thanked');
  }

  if (wants('group')) {
    // A group of three.
    const group = ok(await db.client(ali, 'create_group', { group_title: 'Gece Ekibi', member_ids: [elif, mert] }));
    const gid = typeof group === 'string' ? group : group.id;
    const m = ok(await db.client(ali, 'chat_game_create', { cid: gid, game: 'hoops', words: '🎮 Basket Atışı', client_id: randomUUID() }));
    await Promise.all([ali, elif].map((u) => playRound(u, m.id)));
    const t = await app.phone(mert, `/chat/${gid}`, { theme });
    check('in a group the third may still play', await until(() => button(t, 'Oyna').isVisible(), 30_000));
    await sleep(900);
    await shot(t, 'cg-19-group-card');
    await playRound(mert, m.id);
    await until(() => t.getByText('Bitti').isVisible(), 20_000);
    await button(t, 'Oyunlar').click();
    await until(() => t.getByText('Grupla oyna').isVisible());
    await sleep(1500);
    await shot(t, 'cg-20-group-panel');
  }
} catch (x) {
  check('no error', false, x.stack);
  // what stood on the screens when it went wrong
  let n = 0;
  for (const c of app.browser.contexts()) for (const p of c.pages()) await shot(p, `cg-error-${n += 1}`).catch(() => undefined);
}
await app.stop();
