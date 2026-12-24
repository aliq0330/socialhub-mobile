// Live multiplayer test of the Okey server with FOUR INDEPENDENT CLIENT PROCESSES (own WebSocket each, public protocol only).
//   CLOUDFLARE=1 runs the Cloudflare server (server/games) instead.
//   node tools/okey/live-match.mjs            (builds nothing: run `npm --prefix server/okey run build` first)
// Scenarios run in one real match:
//   P1 plays normally. P2 loses its connection for 1 s (inside the grace time) and returns: no bot may take the seat.
//   P3 loses its connection for longer than the grace time, a bot takes the seat, P3 returns and plays on.
//   P4 leaves for good after a few moves: a bot plays the seat to the end.
// The server runs with OKEY_FAST=1 (short clocks) and OKEY_ALLOW_GUESTS=1 (no Supabase token in this test; sign-in is not tested here).
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { startWorker } from '../games/worker.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const free = () => new Promise((res) => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
const port = await free();
const worker = process.env.CLOUDFLARE ? await startWorker(port, { OKEY_FAST: '1', OKEY_ALLOW_GUESTS: '1', SUPABASE_URL: '' }) : null;
const server = worker ? null : spawn('node', [join(root, 'server/okey/dist/server.js')], { env: { ...process.env, PORT: String(port), OKEY_FAST: '1', OKEY_ALLOW_GUESTS: '1', SUPABASE_URL: '', SUPABASE_ANON_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
server?.stdout.on('data', (d) => { serverLog += d; });
server?.stderr.on('data', (d) => { serverLog += d; });
await new Promise((r) => setTimeout(r, 800));

const game = { mode: process.env.OKEY_LIVE_MODE === 'e101' ? 'e101' : 'classic', team: false, fold: false, assisted: false, hands: 3 };
const url = `ws://127.0.0.1:${port}/${worker ? 'okey' : 'ws'}`;
const plans = [{}, { dropAfterMoves: 2, offlineMs: 1000 }, { dropAfterMoves: 2, offlineMs: 5000 }, { quitAfterMoves: 3 }];
const reports = [];
const clients = plans.map((p, i) => new Promise((resolve) => {
  const child = spawn('node', [join(here, 'live-client.ts'), url, `P${i + 1}`, JSON.stringify({ game, ...p })], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  child.on('close', () => { const l = out.split('\n').find((x) => x.startsWith('REPORT ')); resolve(l ? JSON.parse(l.slice(7)) : { name: `P${i + 1}`, crashed: out.slice(0, 400) }); });
}));
const status = await fetch(`http://127.0.0.1:${port}${worker ? '/okey' : ''}/status`).then((r) => r.json()).catch(() => null);
for (const c of await Promise.all(clients)) reports.push(c);
const after = await fetch(`http://127.0.0.1:${port}${worker ? '/okey' : ''}/status`).then((r) => r.json()).catch(() => null);
server?.kill('SIGTERM');
if (worker) { serverLog = worker.output(); worker.stop(); }

let pass = 0; let fail = 0;
const check = (name, ok, detail = '') => { if (ok) pass += 1; else { fail += 1; console.log(`FAIL: ${name} ${detail}`); } };
console.log(`server status while running: ${JSON.stringify(status)}`);
for (const r of reports) console.log(`  ${r.name}: ${JSON.stringify({ ...r, errors: [...new Set(r.errors ?? [])] })}`);
const [p1, p2, p3, p4] = reports;
check('no client crashed', reports.every((r) => !r.crashed), JSON.stringify(reports.filter((r) => r.crashed)));
check('four different seats', new Set(reports.map((r) => r.seat)).size === 4, JSON.stringify(reports.map((r) => r.seat)));
check('nobody ever received another player\'s tiles or the pile', reports.every((r) => r.leaks === 0), JSON.stringify(reports.map((r) => r.leaks)));
check('P1 (stayed all game) saw the game finish', p1.gameOver === true);
check('P2 (short drop) was never replaced by a bot', p2.sawBotOnMySeat === false, JSON.stringify(p2));
check('P2 came back and played on', p2.drops === 1 && p2.moves > 2);
check('the others saw a bot take P3\'s seat (same seat, still P3\'s identity)', p1.botSeatsSeen.includes(p3.seat) && p2.botSeatsSeen.includes(p3.seat), JSON.stringify([p1.botSeatsSeen, p3.seat]));
check('the others saw P3 get the seat back after reconnecting', p1.humanAgainSeats.includes(p3.seat), JSON.stringify(p1.humanAgainSeats));
check('P3 played again after the bot', p3.moves > 3);
check('the others saw a bot take P4\'s seat when P4 left for good', p1.botSeatsSeen.includes(p4.seat));
check('P4\'s seat was never handed back (P4 did not return)', !p1.humanAgainSeats.includes(p4.seat));
check('P2\'s short drop never showed as a bot to the others', !p1.botSeatsSeen.includes(p2.seat), JSON.stringify(p1.botSeatsSeen));
check('P4 (left for good) was replaced and the game still finished for the others', p1.gameOver && p2.gameOver && p3.gameOver);
check('everybody who stayed sees the same final scores', [p1, p2, p3].every((r) => JSON.stringify(r.finalScores) === JSON.stringify(p1.finalScores)), JSON.stringify([p1, p2, p3].map((r) => r.finalScores)));
check('other players\' discards were seen live', p1.sawOthersDiscards > 5);
check('server has no rooms left after the game lingers', after === null || after.rooms <= 1);
check('moves were all accepted (no rejected move)', [p1, p2, p3].every((r) => !(r.errors ?? []).some((e) => ['not_your_turn', 'tile_not_in_hand', 'wrong_phase', 'not_controller'].includes(e))), JSON.stringify(reports.map((r) => r.errors)));
console.log(`live Okey match: ${pass} passed, ${fail} failed`);
if (fail) console.log(serverLog.slice(-1500));
process.exit(fail ? 1 : 0);
