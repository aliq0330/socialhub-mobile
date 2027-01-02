/**
 * The hall of a quick match (docs/GAME-HALLS.md) with the real app: one phone searches, the others are lines that only look at the room every few seconds.
 * The time of the hall is moved in the database, so nobody waits for two minutes.
 *   node tools/live/quick-halls.mjs <database> <dist> <folder for pictures> [parts, with commas: search,hall,ship,two,own]
 * The build needs EXPO_PUBLIC_ARENA_URL=ws://127.0.0.1:18757/arena besides the rest (backend.mjs).
 */
import { startWorker } from '../games/worker.mjs';

import { sleep, startApp, until } from './backend.mjs';

const [database, dist, out, parts = 'search,hall,ship,two,own'] = process.argv.slice(2);
const app = await startApp({ database, dist, out });
const { db, check, shot } = app;
const worker = await startWorker(18757, { SUPABASE_URL: db.url, SUPABASE_ANON_KEY: 'anon' });
await db.admin("update public.chat_limits set max_count = 100000 where action = 'game_queue';");
// searches and numbers an earlier tool left behind (match-panel.mjs) would fill the hall and change the words of the search
await db.admin('delete from public.game_matchmaking_queue; delete from public.game_hall_log;');
const ok = (r) => { if (r.error) throw new Error(r.error); return r.value; };
const has = (page, text, ms = 12_000) => until(() => page.getByText(text).first().isVisible(), ms);
const errors = [];
const phone = (u, path, opts = {}) => app.phone(u, path, { ...opts, before: async (p) => { p.on('pageerror', (e) => errors.push(String(e).slice(0, 300))); } });
/** Somebody who is there: searches, then looks at the room every three seconds until they go. */
function other(user) {
  const p = { room: null, state: null, on: true };
  const look = async () => { while (p.on) { if (!p.room && p.game) p.room = (await db.client(user, 'game_queue_status')).value?.room_id ?? null; if (p.room) { const r = await db.client(user, 'game_state', { room: p.room }); if (!r.error) p.state = r.value; } await sleep(1500); } };
  void look();
  p.search = async (game) => { p.game = game; p.room = ok(await db.client(user, 'game_queue_join', { game })).room_id; return p.room; };
  p.vote = (choice) => db.client(user, 'game_hall_vote', { room: p.room, choice });
  p.leave = async () => { const room = p.room; p.game = null; p.room = null; ok(await db.client(user, 'game_leave_room', { room })); };
  p.end = () => { p.on = false; };
  return p;
}
const due = (room) => db.admin(`update public.game_halls set until = now() + interval '1 second' where room_id = '${room}'; select public._game_emit('${room}', 'lobby');`);
const people = (n) => Promise.all(['Ali', 'Ece', 'Mert', 'Can', 'Su', 'Efe'].slice(0, n).map((x) => app.person(x)));
const SCENES = {
  async search() {
    const [a] = await people(1);
    const page = await phone(a, '/games/dodgeball/match');
    check('search: it says how it goes on', await has(page, /Bu ekran açık kaldıkça arama sürer\.|Eşleşme genelde/));
    await until(async () => await db.admin(`select count(*) from public.game_matchmaking_queue where user_id = '${a}' and status = 'waiting';`) === '1');
    await db.admin(`update public.game_matchmaking_queue set queued_at = now() - interval '121 seconds' where user_id = '${a}' and status = 'waiting';`);
    check('search: after two minutes it asks', await has(page, 'Beklemeye devam et') && await has(page, 'Bilgisayara karşı oyna (ödülsüz)'));
    await shot(page, 'search-asks');
    await page.getByText('Beklemeye devam et').first().click();
    check('search: go on: the question is gone, the truth stays', await until(async () => !(await page.getByText('Beklemeye devam et').first().isVisible()), 4000) && await has(page, /Şu an az oyuncu var/));
    await db.admin(`update public.game_matchmaking_queue set queued_at = now() - interval '241 seconds' where user_id = '${a}' and status = 'waiting';`);
    await has(page, 'Bilgisayara karşı oyna (ödülsüz)');
    await page.getByText('Bilgisayara karşı oyna (ödülsüz)').first().click();
    check('search: the computer: the match on the phone opens, the search is over', await until(async () => page.url().includes('/games/solo/dodgeball') && await db.admin(`select count(*) from public.game_matchmaking_queue where user_id = '${a}' and status = 'waiting';`) === '0', 8000), page.url());
    await page.context().close();
  },
  async hall() {
    const [a, b, c] = await people(3);
    const [B, C] = [other(b), other(c)];
    const page = await phone(a, '/games/dodgeball/match');
    await has(page, 'Bu ekran açık kaldıkça arama sürer.');
    const room = await B.search('dodgeball');
    check('hall: two people open it', !!room && await has(page, '2/8 kişi', 25_000));
    await sleep(3500);
    await shot(page, 'hall-waits');
    check('hall: nobody has a start button', !(await page.getByText('Başlat', { exact: true }).first().isVisible().catch(() => false)));
    await C.search('dodgeball');
    check('hall: a third is counted', await has(page, '3/8 kişi'));
    await due(room);
    check('hall: the question comes by itself', await has(page, 'Nasıl başlayalım?'));
    await sleep(500);
    await shot(page, 'hall-asks');
    await page.getByText('Ek süre').first().click(); await B.vote('more'); await C.vote('bots');
    check('hall: more time', await until(async () => B.state?.lobby.hall.round === 2 && !(await page.getByText('Nasıl başlayalım?').first().isVisible()), 8000), B.state?.lobby);
    await C.leave(); await B.leave();
    check('hall: alone: it waits, nothing counts', await has(page, /Oyuncu bekleniyor/));
    await sleep(600);
    await shot(page, 'hall-alone');
    await B.search('dodgeball');
    check('hall: somebody comes: two minutes again', await has(page, /^1:5\d$/));
    await C.search('dodgeball');
    await due(room);
    await has(page, 'Nasıl başlayalım?');
    await page.getByText('Botsuz başla').first().click(); await B.vote('plain'); await C.vote('bots');
    check('hall: it begins, two against one', await until(async () => B.state?.room.status === 'in_progress' && B.state.room.settings.plan.length === 3 && ['1', '2'].includes(String([...B.state.room.settings.plan].filter((x) => x === '1').length)), 8000), B.state?.room);
    await sleep(5000);
    check('hall: the match opens on the phone', await until(async () => !(await page.getByText('Sahaya bağlanılıyor').first().isVisible()) && await page.locator('canvas').first().isVisible(), 45_000));
    await sleep(3000);
    await shot(page, 'hall-match');
    B.end(); C.end();
    await page.context().close();
  },
  async ship() {
    const all = await people(4);
    const rest = all.slice(1).map(other);
    const page = await phone(all[0], '/games/starship/match');
    await page.setViewportSize({ width: 844, height: 390 });
    await sleep(2500);
    let room;
    for (const p of rest) { room = await p.search('starship') ?? room; await sleep(300); }
    check('ship: four people, three minutes', await has(page, '4/8 kişi', 25_000) && await has(page, /^2:5\d$/));
    await due(room);
    check('ship: without the computer is not offered', await has(page, 'Botlu başla') && !(await page.getByText('Botsuz başla').first().isVisible()));
    await sleep(400);
    await shot(page, 'ship-asks');
    check('ship: silence begins with the computer', await until(async () => rest[0].state?.room.status === 'in_progress' && rest[0].state.room.settings.company === 7, 22_000), rest[0].state?.lobby);
    rest.forEach((p) => p.end());
    await page.context().close();
  },
  async two() {
    const [a, b] = await people(2);
    const B = other(b);
    const page = await phone(a, '/games/headball/match');
    await has(page, 'Bu ekran açık kaldıkça arama sürer.');
    await B.search('headball');
    check('two chairs: it begins at once', await until(async () => B.state?.room.status === 'in_progress', 25_000), B.state?.lobby);
    await sleep(5000);
    await shot(page, 'two-match');
    B.end();
    await page.context().close();
  },
  async own() {
    const [a, b, c] = await people(3);
    const room = ok(await db.client(a, 'game_create_room', { game: 'giantball', room_name: 'Bizim oda', room_visibility: 'private', room_settings: {} }));
    const code = ok(await db.client(a, 'game_state', { room })).room.code;
    for (const u of [b, c]) { ok(await db.client(u, 'game_join_by_code', { room_code: code })); ok(await db.client(u, 'game_set_ready', { room, ready: true })); }
    const [B, C] = [other(b), other(c)];
    B.room = room; C.room = room;
    const page = await phone(a, `/games/room/${room}`);
    await has(page, 'Başlat', 25_000);
    await page.getByText('Başlat').first().click();
    check('own room: the owner starts, everybody is asked, without more time', await has(page, 'Nasıl başlayalım?') && !(await page.getByText('Ek süre').first().isVisible()));
    await sleep(400);
    await shot(page, 'own-asks');
    await page.getByText('Botlu başla').first().click(); await B.vote('bots'); await C.vote('plain');
    check('own room: as most of them chose', await until(async () => B.state?.room.status === 'in_progress' && B.state.room.settings.plan.length === 8 && [...B.state.room.settings.plan].filter((x) => x === '1').length === 4, 8000), B.state?.room);
    B.end(); C.end();
    await page.context().close();
  },
};
for (const part of parts.split(',')) await SCENES[part]().catch((e) => check(`${part}: the trial itself`, false, String(e?.stack ?? e)));
check('no error on the phone', errors.length === 0, errors);
worker.stop();
await app.stop();
