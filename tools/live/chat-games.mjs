/**
 * Games and gifts in a chat on two phones (docs/CHAT-GAMES.md): the two pictures beside the message box, the panels, a round of my own against a friend,
 * the result, the rounds once more, a board in turns, a live table, a gift that is opened and thanked for; and a group.
 *   node tools/live/chat-games.mjs <database> <dist> <folder for pictures> [light|dark] [rounds,boards,gifts,group,words,sketch]      (backend.mjs says how both are made)
 */
import { randomUUID } from 'node:crypto';

import { hoopsEngine } from '../../src/features/games/games/hoops/engine/engine.ts';
import { sleep, startApp, until } from './backend.mjs';
import { token } from '../games/live-db.mjs';

const [database, dist, out, theme = 'dark', parts = 'rounds,boards,gifts,group,words,sketch'] = process.argv.slice(2);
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
  // The arena behind the panel is drawn by the processor here: a tap can take long.
  await button(a, 'Sohbete dön').click({ timeout: 60_000 });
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
  if (wants('words')) {
    const p = await app.phone(ali, `/chat/${chat}`, { theme });
    await until(() => button(p, 'Oyunlar').isVisible(), 30_000);
    await button(p, 'Oyunlar').click();
    check('three shelves', (await until(() => p.getByText('Hızlı').isVisible())) && (await p.getByText('Sırayla').isVisible()) && (await p.getByText('Birlikte').count()) > 0);
    await sleep(700);
    await shot(p, 'cg-21-shelves');
    await p.getByRole('button', { name: 'Bil Bakalım' }).click();
    check('the topics are asked first', await until(() => button(p, 'Tarih').isVisible()));
    await sleep(500);
    await shot(p, 'cg-22-topics');
    await button(p, 'Tarih').click();
    await until(() => button(p, 'Başla').isVisible());
    await sleep(800);
    await shot(p, 'cg-23-trivia-start');
    const quiz = await newest(chat);
    await button(p, 'Başla').click();
    await until(() => p.getByRole('button', { name: /^A / }).isVisible());
    await sleep(600);
    await shot(p, 'cg-24-trivia');
    await p.getByRole('button', { name: /^A / }).click();
    check('a wrong question can be reported', await until(() => button(p, 'Bu soru hatalı').isVisible()));
    await button(p, 'Bu soru hatalı').click();
    check('and was', await until(async () => (await db.admin('select count(*) from public.game_question_reports;')) === '1'));
    await shot(p, 'cg-25-trivia-answer');
    for (let i = 0; i < 4; i += 1) { await until(() => p.getByRole('button', { name: /^B /, disabled: false }).isVisible(), 20_000); await p.getByRole('button', { name: /^B / }).click(); await sleep(800); }
    check('five questions are the round', await until(() => p.getByText(/puan yaptın|Turun bitti/).first().isVisible(), 20_000));
    await sleep(900);
    await shot(p, 'cg-26-trivia-end');
    const other = await db.client(elif, 'chat_game_state', { message: quiz });
    check('hidden from the friend, with its topic', ok(other).topic === 'history' && ok(other).players.some((x) => x.hidden), ok(other));
    await button(p, 'Sohbete dön').click();

    // İsim Şehir: my sheet on the phone, the friend's from here.
    await until(() => button(p, 'Oyunlar').isVisible());
    await sleep(800);
    await button(p, 'Oyunlar').click();
    await p.getByRole('button', { name: 'İsim Şehir' }).click();
    await until(() => button(p, 'Başla').isVisible());
    await sleep(700);
    await shot(p, 'cg-27-categories-start');
    const names = await newest(chat);
    await button(p, 'Başla').click();
    await until(() => p.getByLabel('Hayvan').isVisible(), 20_000);
    const letter = ok(await db.client(ali, 'chat_game_picture', { message: names })).play.view.letter;
    await p.getByLabel('İsim', { exact: true }).fill(`${letter}aaa`);
    await p.getByLabel('Eşya', { exact: true }).fill(`${letter}eee`);
    await sleep(500);
    await shot(p, 'cg-28-categories');
    p.once('dialog', (d) => void d.accept());
    await button(p, 'Bitti!').click();
    check('my sheet is in, without points yet', await until(() => p.getByText('Turun bitti').first().isVisible(), 20_000));
    await sleep(700);
    await shot(p, 'cg-29-categories-wait');
    await judge(elif, names);
    await judge(elif, names, { type: 'stop', words: [`${letter}aaa`, '', `${letter}ooo`, '', ''] });
    check('the words stand side by side', await until(() => p.getByText(`${letter}ooo`).isVisible(), 20_000));
    await sleep(700);
    await shot(p, 'cg-30-categories-compared');
    await button(p, 'Sohbete dön').click();

    // Kelime Zinciri: the card says the word and its letter.
    await until(() => button(p, 'Oyunlar').isVisible());
    await sleep(800);
    await button(p, 'Oyunlar').click();
    await p.getByRole('button', { name: 'Kelime Zinciri' }).click();
    await sleep(5000);
    await shot(p, 'cg-31-chain');
    const chain = await newest(chat);
    const pic = ok(await db.client(ali, 'chat_game_picture', { message: chain })).play.view;
    const { WORDS } = await import('../../src/features/games/games/word_chain/engine/words.ts');
    const word = WORDS.tr.find((w) => w.startsWith(pic.required) && w.length > 3 && !w.endsWith('ğ'));
    const said = await judge(ali, chain, { type: 'word', word });
    check('a word of the big dictionary is taken', !said.error, said);
    await p.goBack();
    check('the card shows it', await until(() => p.getByLabel(new RegExp(`Son kelime ${word}`)).isVisible(), 20_000));
    await sleep(500);
    await shot(p, 'cg-32-chain-card');
    for (const [game, name] of [['Hafıza', 'memory'], ['Satranç', 'chess'], ['Dama', 'checkers'], ['Mangala', 'mangala']]) {
      await button(p, 'Oyunlar').click();
      await p.getByRole('button', { name: game, exact: true }).click();
      if (name === 'memory') { await until(() => button(p, 'Başla').isVisible()); await button(p, 'Başla').click(); }
      await sleep(5000);
      await shot(p, `cg-33-${name}`);
      check(`${game} opens`, (await newest(chat)) !== chain && !(await p.getByText('Maç hazırlanıyor…').isVisible()));
      await p.goto(p.url().replace(/\/games\/chat\/.*/, `/chat/${chat}`));
      await until(() => button(p, 'Oyunlar').isVisible(), 30_000);
      await sleep(600);
    }
    await p.close();
  }

  if (wants('sketch')) {
    const p = await app.phone(ali, `/chat/${chat}`, { theme });
    // Who starts a game begins: the friend.
    const m = ok(await db.client(elif, 'chat_game_create', { cid: chat, game: 'sketch', words: '🎮 Çiz ve Tahmin Et', client_id: randomUUID() }));
    await judge(elif, m.id);
    let v;
    {
      // the friend draws first: a house from here
      await judge(elif, m.id, { type: 'pick', index: 0 });
      const at = (...xy) => xy.map((n) => n.toString(32).padStart(2, '0')).join('');
      await judge(elif, m.id, { type: 'art', art: { paper: null, strokes: [{ c: 3, w: 1, p: at(200, 500, 500, 200, 800, 500, 200, 500), f: 4 }, { c: 14, w: 1, p: at(250, 500, 250, 850, 750, 850, 750, 500), f: 5 }] } });
      await p.goto(p.url().replace(/\/chat\/.*/, `/games/chat/${m.id}`));
      check('I watch it being drawn', await until(() => p.getByText('Elif bunu çizdi. Ne olabilir?').isVisible(), 30_000));
      await sleep(1500);
      await shot(p, 'cg-40-film');
      const field = p.getByLabel('Tahminini yaz');
      for (const w of ['zürafa', 'kalem']) { await field.fill(w); await button(p, 'Tahmini gönder').click(); await until(() => p.getByText(w, { exact: true }).isVisible()); }
      await sleep(2000);
      await shot(p, 'cg-41-guess');
      const word = ok(await db.client(elif, 'chat_game_picture', { message: m.id })).play.view.word;
      await field.fill(word);
      await button(p, 'Tahmini gönder').click();
    }
    check('my turn to choose a word', await until(() => p.getByText('Bir kelime seç').isVisible(), 30_000));
    await sleep(700);
    await shot(p, 'cg-42-pick');
    await p.getByRole('button', { name: /zorluk 2/ }).click();
    check('my sheet', await until(() => p.getByLabel('Çizim kâğıdın').isVisible()));
    await sleep(500);
    const box = await p.getByLabel('Çizim kâğıdın').boundingBox();
    const line = async (...xy) => { await p.mouse.move(box.x + box.width * xy[0], box.y + box.height * xy[1]); await p.mouse.down(); for (let i = 2; i < xy.length; i += 2) await p.mouse.move(box.x + box.width * xy[i], box.y + box.height * xy[i + 1], { steps: 8 }); await p.mouse.up(); await sleep(150); };
    await line(0.2, 0.3, 0.5, 0.1, 0.8, 0.3, 0.8, 0.8, 0.2, 0.8, 0.2, 0.3);
    await button(p, 'Kırmızı').click();
    await line(0.4, 0.8, 0.4, 0.5, 0.6, 0.5, 0.6, 0.8);
    await sleep(400);
    await shot(p, 'cg-43-draw');
    await button(p, 'Bitti, gönder').click();
    check('sent, and kept by the server', await until(async () => ok(await db.client(elif, 'chat_game_picture', { message: m.id })).play.view.art?.strokes.length === 2));
    await sleep(700);
    await shot(p, 'cg-44-sent');
    v = ok(await db.client(elif, 'chat_game_picture', { message: m.id })).play.view;
    check('the word is not in what the friend gets', v.word === null && !v.options);
    const word = ok(await db.client(ali, 'chat_game_picture', { message: m.id })).play.view.word;
    await judge(elif, m.id, { type: 'guess', text: word });
    v = ok(await db.client(elif, 'chat_game_picture', { message: m.id })).play;
    if (!v.done) { await judge(elif, m.id, { type: 'pick', index: 0 }); await judge(elif, m.id, { type: 'art', art: v.view.history[0].art }); await judge(ali, m.id, { type: 'pass' }); }
    await p.reload();
    check('both drawings at the end', await until(() => p.getByText(/Kazandın!|Kaybettin|Berabere/).first().isVisible(), 40_000));
    await sleep(900);
    await shot(p, 'cg-45-end');
    await p.close();
  }
} catch (x) {
  check('no error', false, x.stack);
  // what stood on the screens when it went wrong
  let n = 0;
  for (const c of app.browser.contexts()) for (const p of c.pages()) await shot(p, `cg-error-${n += 1}`).catch(() => undefined);
}
await app.stop();
