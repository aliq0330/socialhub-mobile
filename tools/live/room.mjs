/**
 * The room before a match, which is one page for every game (RULES.md J.29): faces, sides and how one changes them, the chat on the page, the menu, a phone
 * lying on its side, and the pages before it. One or two real phones, the others are lines.
 *   node tools/live/room.mjs <database> <dist> <folder for pictures> [parts: sides,kinds,code,before,places] [tr-TR|ar-EG|…] ["iPhone SE"]      (backend.mjs says how both are made)
 * The checks by words are for Turkish; in other languages only the pictures are made.
 */
import { LOOKS, sleep, startApp, until } from './backend.mjs';

const [database, dist, out, parts = 'sides,kinds,code,before,places', language = 'tr-TR', device = 'iPhone 14'] = process.argv.slice(2);
const app = await startApp({ database, dist, out });
const { db, check } = app;
const turkish = language === 'tr-TR';
const mark = `${turkish ? '' : `${language.slice(0, 2)}-`}${device === 'iPhone 14' ? '' : `${device.replace(/ /g, '')}-`}`;
const shot = (p, name) => app.shot(p, `${mark}${name}`);
const ok = (r) => { if (r.error) throw new Error(r.error); return r.value; };
const phone = (u, path, opts = {}) => app.phone(u, path, { language, device, ...opts });
/** Words cut off, buttons too small, a page wider than the phone. */
const look = () => {
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
  const cut = [...document.querySelectorAll('div[dir],span')].filter((e) => seen(e) && e.children.length === 0 && getComputedStyle(e).textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent.slice(0, 40));
  const small = [...document.querySelectorAll('[role=button],button')].filter((e) => seen(e) && (e.getBoundingClientRect().height < 27 || e.getBoundingClientRect().width < 27)).map((e) => (e.getAttribute('aria-label') || e.textContent).slice(0, 30));
  return { cut: [...new Set(cut)], small, wide: document.documentElement.scrollWidth > innerWidth + 1 };
};
const tidy = async (p, name) => { const f = await p.evaluate(look); check(`${name}: nothing cut, small or too wide`, f.cut.length + f.small.length === 0 && !f.wide, f); };
const NAMES = ['Ali', 'Ece', 'Mert', 'Zeynep', 'Can', 'Su', 'Efe', 'Deniz'];
const all = await Promise.all(NAMES.map((n, i) => app.person(n, LOOKS[i % 3])));
/** Somebody's room with these people in it. */
const room = async (list, game, max, extra = {}) => {
  const id = ok(await db.client(list[0], 'game_create_room', { game, room_name: 'Oda', room_visibility: 'public', min_people: 2, max_people: max, room_settings: {}, spectators: true, ...extra }));
  for (const u of list.slice(1)) ok(await db.client(u, 'game_join_room', { room: id }));
  return id;
};
const SCENES = {
  async sides() {
    const [a, b, c, d, e] = all;
    const id = await room([a, b, c, d, e], 'dodgeball', 8);
    for (const u of [b, c]) ok(await db.client(u, 'game_set_ready', { room: id, ready: true }));
    for (const [u, body] of [[b, 'Selam! Mavi olalım mı?'], [c, 'Ben sağ tarafı tutarım'], [a, 'Tamam, bir kişi daha gelsin başlatıyorum']]) ok(await db.client(u, 'game_room_say', { room: id, body, client_id: crypto.randomUUID() }));
    const [p, q] = await Promise.all([phone(a, `/games/room/${id}`), phone(b, `/games/room/${id}`)]);
    await until(() => p.getByText('Ben sağ tarafı tutarım').isVisible(), 25_000);
    await sleep(3000);
    await shot(p, 'sides-owner');
    await tidy(p, 'sides');
    if (turkish) {
      const teams = async () => (ok(await db.client(a, 'game_state', { room: id }))).lobby.sides.teams;
      check('sides: both have their name and number', await p.getByText('Mavi takım').isVisible() && await p.getByText('3/4').isVisible() && await p.getByText('2/4').isVisible());
      check('sides: the chat stands on the page', await p.getByText('Selam! Mavi olalım mı?').isVisible());
      await q.getByRole('button', { name: 'Karşı takıma geç' }).first().tap();
      check('sides: a free place over there takes me there', await until(async () => (await teams())[b] === 0) && await until(() => p.getByText('4/4').isVisible(), 8000), await teams());
      await p.getByRole('button', { name: 'Mert, Hazır' }).tap();
      await p.getByText('Karşı takıma geçir').tap();
      check('sides: the owner sends somebody over', await until(async () => (await teams())[c] === 1), await teams());
      await q.getByPlaceholder('Mesaj yaz').tap();
      await q.getByPlaceholder('Mesaj yaz').fill('Geldim');
      await sleep(400);
      await shot(q, 'sides-writing');
      await q.getByRole('button', { name: 'Gönder' }).tap();
      check('sides: a line written here is read there', await until(() => p.getByText('Geldim').isVisible(), 12_000));
      ok(await db.client(d, 'game_leave_room', { room: id }));
      check('sides: who goes is said in the chat', await until(() => p.getByText('Zeynep ayrıldı').isVisible(), 12_000));
      await p.getByRole('button', { name: 'Oda menüsü' }).tap();
      await sleep(700);
      await shot(p, 'sides-menu');
      await p.getByRole('button', { name: 'Kapat' }).last().tap();
      for (const u of [e]) ok(await db.client(u, 'game_set_ready', { room: id, ready: true }));
      await q.getByText('Geldim').first().tap();
      check('sides: everybody ready, the owner can start', await until(async () => !(await p.getByRole('button', { name: 'Başlat' }).isDisabled()), 12_000));
      await p.getByRole('button', { name: 'Başlat' }).tap();
      check('sides: the question about empty places', await until(() => p.getByText('Nasıl başlayalım?').isVisible()));
      await sleep(500);
      await shot(p, 'sides-question');
      check('sides: the box for a message stays on the page', await p.getByPlaceholder('Mesaj yaz').isVisible());
      await tidy(p, 'question');
    }
    const s = whole(p);
    await p.setViewportSize({ width: s.height, height: s.width });
    await sleep(900);
    await shot(p, 'sides-lying');
    await Promise.all([p.context().close(), q.context().close()]);
  },
  async kinds() {
    const [a, b, c, d, e, f, g, h] = all;
    const kinds = [['chess', 2, [a, b]], ['okey', 4, [b, a, c]], ['trivia', 12, [c, d, e, f, g, h]], ['korebe', 7, [d, a, b, c]], ['racing', 8, [e, a, b]], ['copsrobbers', 8, [f, a, b, c, d, e, g, h]], ['hideseek', 8, [g, a]]];
    await Promise.all(kinds.map(async ([game, max, list]) => {
      const id = await room(list, game, max);
      const p = await phone(list[0], `/games/room/${id}`);
      await sleep(8000);
      await shot(p, `kind-${game}`);
      await tidy(p, game);
      await p.context().close();
    }));
  },
  /** A wrong code: the words stand over the box, on the games page and on the page of the group. */
  async code() {
    for (const [name, path, words] of [['room', '/games', 'Bu kodla açık bir oda yok'], ['group', '/games/group', 'Bu kodla bir grup yok']]) {
      const p = await phone(all[0], path);
      const box = p.getByPlaceholder(turkish ? '6 karakter' : /^6 /);
      await box.waitFor({ state: 'visible', timeout: 25_000 });
      // as a person does it: first the box clear of the floating bar
      await box.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await box.fill('ZZZZZZ');
      await box.press('Enter');
      const alert = p.getByRole('alert');
      const there = await until(async () => alert.first().isVisible());
      await sleep(400);
      const [b, e] = [await box.boundingBox(), there ? await alert.first().boundingBox() : null];
      check(`code of a ${name}: what is wrong stands right over the box, on the screen`, !!e && e.y + e.height <= b.y && b.y - e.y - e.height < 50 && e.y >= 0 && b.y < p.viewportSize().height, { b, e });
      if (turkish) check(`code of a ${name}: it says what is wrong`, await p.getByText(words).count() === 1);
      await shot(p, `code-${name}`);
      await box.fill('ZZZZZ');
      check(`code of a ${name}: gone with the next letter`, await until(async () => await alert.count() === 0, 3000));
      if (name === 'room') {
        const id = await room([all[1]], 'chess', 2);
        await box.fill(ok(await db.client(all[1], 'game_state', { room: id })).room.code.toLowerCase());
        await box.press('Enter');
        check('code of a room: the right one leads in', await until(async () => p.url().includes(id), 10_000), p.url());
      }
      await p.context().close();
    }
  },
  /** Games with several places: the picture on the page, the host chooses another, everybody sees it. */
  async places() {
    const [a, b] = all;
    const id = await room([a, b], 'dragon', 8);
    const [p, q] = await Promise.all([phone(a, `/games/room/${id}`), phone(b, `/games/room/${id}`)]);
    if (!turkish) { await sleep(5000); await shot(p, 'place'); await tidy(p, 'place'); await p.context().close(); await q.context().close(); return; }
    check('place: a new room is a surprise', await until(() => q.getByText('Sürpriz').isVisible(), 25_000));
    await shot(p, 'place'); await tidy(p, 'place');
    check('place: a guest cannot change it', await q.getByRole('button', { name: /Sürpriz/ }).count() === 0);
    await p.getByRole('button', { name: /Sürpriz/ }).click();
    const card = p.getByRole('radio', { name: 'Kraken Koyu' });
    await card.waitFor({ state: 'visible', timeout: 10_000 });
    await sleep(700); await shot(p, 'place-choose'); await tidy(p, 'place-choose');
    await card.click();
    await p.getByRole('button', { name: 'Ayarları kaydet' }).click();
    check('place: both phones show the new one', await until(async () => await p.getByText('Kraken Koyu').first().isVisible() && q.getByText('Kraken Koyu').first().isVisible(), 15_000));
    check('place: the database has it', ok(await db.client(a, 'game_state', { room: id })).room.settings.map === 'kraken');
    await sleep(700); await shot(q, 'place-guest');
    await p.context().close(); await q.context().close();
  },
  async before() {
    const u = all[7];
    await Promise.all([['new', '/games/dodgeball/new'], ['newchess', '/games/chess/new'], ['match', '/games/dodgeball/match'], ['matchtrivia', '/games/okey/match']].map(async ([name, path], i) => {
      const p = await phone(i === 3 ? all[6] : u, path);
      await sleep(5000);
      await shot(p, name);
      await tidy(p, name);
      await p.context().close();
    }));
  },
};
const whole = (p) => p.viewportSize();
try {
  await db.admin("update public.chat_limits set max_count = 100000;");
  for (const part of parts.split(',')) await SCENES[part]();
} catch (e) {
  check("ran to the end", false, String(e).slice(0, 700));
} finally {
  await app.stop();
}
