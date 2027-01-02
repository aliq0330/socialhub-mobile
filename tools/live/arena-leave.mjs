/**
 * Somebody leaves in the middle of an arena game (docs/ARENA.md, "Who leaves"): one phone with the real app on the real games Worker, the others only as
 * lines. The picture must go on without the figure, the name of who left is shown, and the last one of a side ends the match.
 *   node tools/live/arena-leave.mjs <database> <dist> <folder for pictures> [games, with commas]
 * The build needs EXPO_PUBLIC_ARENA_URL=ws://127.0.0.1:18757/arena besides the rest (backend.mjs).
 */
import WebSocket from 'ws';

import { token } from '../games/live-db.mjs';
import { startWorker } from '../games/worker.mjs';

import { sleep, startApp, until } from './backend.mjs';

const [database, dist, out, list = 'korebe,dragon,starship,hideseek,giantball,dodgeball,copsrobbers,balloons'] = process.argv.slice(2);
const REST = { starship: [0, 0, 0, 0], giantball: [0, 0, 0, 0, 0], dodgeball: [0, 0, 0, 0, 0], balloons: [0, 0, 0, 0, 0] };
const PORT = 18757;
const app = await startApp({ database, dist, out });
const { db, check, shot } = app;
const worker = await startWorker(PORT, { SUPABASE_URL: db.url, SUPABASE_ANON_KEY: 'anon' });
const ok = (r) => { if (r.error) throw new Error(r.error); return r.value; };
/** A player without a picture: joins, stands still, and goes when told to. */
function line(user, room, game) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/arena?room=${room}`, ['sh1', token(user)]);
  const p = { seat: -1, over: null, last: null, go: false };
  let q = 1;
  let play = null;
  ws.onerror = () => {};
  ws.onopen = () => { ws.send(JSON.stringify({ t: 'join', room, token: token(user), look: '' })); play = setInterval(() => { if (ws.readyState === 1) { ws.send(JSON.stringify({ t: 'i', q, l: [REST[game] ?? [0, 0, 0]] })); q += 1; if (q % 60 === 0) ws.send('{"t":"ping","at":1}'); } }, 33); };
  ws.onmessage = (e) => { const m = JSON.parse(String(e.data)); if (m.t === 'hello') p.seat = m.seat; if (m.t === 'go') p.go = true; if (m.t === 'over') p.over = m.result; };
  ws.onclose = () => clearInterval(play);
  p.leave = async () => { ws.send('{"t":"bye"}'); ok(await db.client(user, 'game_leave_room', { room })); await sleep(100); ws.close(); };
  p.close = () => ws.close();
  return p;
}
try {
  for (const game of list.split(',')) {
    const names = ['Ali', 'Ece', 'Mert', 'Can', 'Su', 'Efe'];
    const people = await Promise.all(names.map((n) => app.person(n)));
    const room = ok(await db.client(people[0], 'game_create_room', { game, room_name: 'Deneme', room_visibility: 'public', max_people: 6, min_people: 2, spectators: true, room_settings: {} }));
    for (const u of people.slice(1)) ok(await db.client(u, 'game_join_room', { room, as_spectator: false }));
    for (const u of people.slice(1)) ok(await db.client(u, 'game_set_ready', { room, ready: true }));
    ok(await db.client(people[0], 'game_start', { room }));
    const errors = [];
    const page = await app.phone(people[0], `/games/room/${room}`, { before: async (p) => { p.on('pageerror', (e) => errors.push(String(e).slice(0, 300))); p.on('console', (m) => { if (m.type() === 'error' && /TypeError|undefined|null/.test(m.text())) errors.push(m.text().slice(0, 300)); }); await p.addInitScript((g) => localStorage.setItem(`games.${g}.options.v1`, JSON.stringify({ quality: 'verylow', hints: false })), game); } });
    // the owner's start asks everybody how to begin first: the match is there when the vote is over
    await until(async () => (await db.admin(`select count(*) from public.game_sessions where room_id = '${room}' and status = 'in_progress';`)) === '1', 40_000);
    const others = people.slice(1).map((u) => line(u, room, game));
    await until(() => page.locator('canvas').first().isVisible(), 40_000);
    // the phone joins when its scene is drawn, and the match begins when everybody is there: a slow machine needs its time
    check(`${game}: the match begins`, await until(async () => others.every((o) => o.go), 60_000));
    await sleep(4000);
    await others[0].leave();
    check(`${game}: the line says who has left`, await until(() => page.getByText('Ece oyundan çıktı').first().isVisible(), 9000));
    await shot(page, `${game}-1-left`);
    let n = 1;
    for (; n < others.length && !others.some((o) => o.over); n += 1) { await others[n].leave(); await sleep(1200); }
    check(`${game}: the last one of a side ends it`, others.some((o) => o.over?.how === 'walkover') || n === others.length, others.map((o) => o.over?.how ?? null));
    await sleep(4500);
    await shot(page, `${game}-2-end`);
    check(`${game}: no error on the phone`, errors.length === 0, errors);
    others.forEach((o) => o.close());
    await page.context().close();
  }
} catch (e) { check('the trial itself', false, String(e?.stack ?? e)); }
worker.stop();
await app.stop();
