/**
 * The arena end to end on this machine: the BUILT server process (server/nightfall/dist/server.js), a pretend Supabase that only knows the
 * players, and real WebSocket phones (ArenaLink, the same code as in the app) with bots at the controls.
 * node tools/nightfall/arena-live.mjs [matches=8] [seconds a match=60]      Needs: (cd server/nightfall && npm ci && npm run build)
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { headballSim } from '../../src/features/games/games/headball/engine/sim.ts';
import { hockeySim } from '../../src/features/games/games/hockey/engine/sim.ts';
import { ArenaLink } from '../../src/features/games/kit/arena/link.ts';
import { Predictor } from '../../src/features/games/kit/arena/predict.ts';

const N = Number(process.argv[2] ?? 8);
const LENGTH = Number(process.argv[3] ?? 60);
const DIR = fileURLToPath(new URL('../../server/nightfall/', import.meta.url));
const WebSocket = createRequire(`${DIR}package.json`)('ws');
const [DB, PORT] = [18090, 18091];
let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? '  PASS' : '  FAIL', name, info); if (!ok) failed += 1; };
const uuid = (n) => `aaaaaaaa-bbbb-4ccc-8ddd-${String(n).padStart(12, '0')}`;

// Rooms: even ones play hockey, odd ones head football. A token is "<user>........".
const pretend = createServer((req, res) => {
  const user = (req.headers.authorization ?? '').slice(7).split('.')[0];
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/auth/v1/user') { res.end(JSON.stringify({ id: user })); return; }
    const n = Number(JSON.parse(body).room.slice(-12));
    const players = [`p${n}a`, `p${n}b`];
    if (!players.includes(user)) { res.statusCode = 400; res.end('{"message":"room_not_found"}'); return; }
    res.end(JSON.stringify({ room: { game_id: n % 2 ? 'headball' : 'hockey', settings: { length: LENGTH, goals: n % 2 ? 0 : 10 } }, session: { id: `s${n}`, status: 'in_progress', players: players.map((id) => ({ id })) } }));
  });
}).listen(DB);
const server = spawn('node', ['dist/server.js'], { cwd: DIR, env: { PATH: process.env.PATH, PORT: String(PORT), SUPABASE_URL: `http://127.0.0.1:${DB}`, SUPABASE_ANON_KEY: 'anon' }, stdio: ['ignore', 'ignore', 'inherit'] });
const cpu = async () => { const { readFileSync } = await import('node:fs'); const f = readFileSync(`/proc/${server.pid}/stat`, 'utf8').split(' '); return (Number(f[13]) + Number(f[14])) / 100; };
const get = async (path) => (await fetch(`http://127.0.0.1:${PORT}${path}`)).json();
for (let i = 0; i < 50; i += 1) { try { await get('/status'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }

const link = (n, who) => {
  const sim = n % 2 ? headballSim : hockeySim;
  const token = `p${n}${who}.${'x'.repeat(24)}`;
  const l = new ArenaLink({ url: `ws://127.0.0.1:${PORT}/arena`, make: (first, seat) => new Predictor(sim, first, seat), room: uuid(n), look: '', token: async () => token, changed: () => {}, socket: (u) => new WebSocket(u) });
  return { l, sim, memory: {}, seat: who === 'a' ? 0 : 1, level: who === 'a' ? 'hard' : 'medium' };
};
const phones = Array.from({ length: N }, (_, n) => [link(n, 'a'), link(n, 'b')]).flat();
const [t0, c0] = [Date.now(), await cpu()];
let last = Date.now();
let loops = 0;
await new Promise((done) => {
  const h = setInterval(() => {
    const now = Date.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    loops += 1;
    for (const p of phones) if (p.l.runner) p.l.advance(dt, p.sim.bot(p.l.runner.state, p.seat, p.level, p.memory, Math.random));
    if (phones.every((p) => p.l.status === 'over') || now - t0 > (LENGTH * 3 + 60) * 1000) { clearInterval(h); done(); }
  }, 8);
});
const seconds = (Date.now() - t0) / 1000;
const used = (await cpu()) - c0;
check('every match ended on both phones', phones.every((p) => p.l.status === 'over'), phones.map((p) => p.l.status).filter((s) => s !== 'over').join());
let same = true;
for (let n = 0; n < N; n += 1) { const r = JSON.stringify(await get(`/arena/result?session=s${n}`)); if (JSON.stringify(phones[n * 2].l.result) !== r || JSON.stringify(phones[n * 2 + 1].l.result) !== r) same = false; }
check('phones and server agree on every result', same);
check('goals were scored', phones.some((p) => p.l.result && p.l.result.score[0] + p.l.result.score[1] > 0), phones.filter((_, i) => i % 2 === 0).map((p) => p.l.result?.score.join(':')).join(' '));
console.log(`  ${N} matches at once, ${seconds.toFixed(0)} s, ${(loops / seconds).toFixed(0)} pictures/s, server CPU ${((used / seconds) * 100).toFixed(1)} % of one core, status ${JSON.stringify((await get('/status')).arena)}`);
phones.forEach((p) => p.l.close());
server.kill();
pretend.close();
process.exit(failed ? 1 : 0);
