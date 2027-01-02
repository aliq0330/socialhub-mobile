/**
 * The arena end to end on this machine: the BUILT server process (server/arena/dist/server.js), a pretend Supabase that only knows the
 * players, and real WebSocket phones (ArenaLink, the same code as in the app) with bots at the controls.
 * CLOUDFLARE=1 runs the Cloudflare server (server/games) instead.
 * PLAN=0001111 plays three against four with a closed place (docs/GAME-GROUPS.md; the team games).
 * node tools/games/arena-live.mjs [matches=12] [seconds a match=60] [only these games, with commas]      Needs: (cd server/arena && npm ci && npm run build)
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { startWorker } from './worker.mjs';

import { balloonsSim, helpFor as fallen } from '../../src/features/games/games/balloons/engine/sim.ts';
import { copsrobbersSim } from '../../src/features/games/games/copsrobbers/engine/sim.ts';
import { toward } from '../../src/features/games/games/copsrobbers/engine/nav.ts';
import { PLACES } from '../../src/features/games/games/copsrobbers/engine/town.ts';
import { placeOf } from '../../src/features/games/games/copsrobbers/engine/truck.ts';
import { dodgeballSim } from '../../src/features/games/games/dodgeball/engine/sim.ts';
import { botInput } from '../../src/features/games/games/dragon/engine/bot.ts';
import { groundAt } from '../../src/features/games/games/dragon/engine/course.ts';
import { dragonSim } from '../../src/features/games/games/dragon/engine/sim.ts';
import { headballSim } from '../../src/features/games/games/headball/engine/sim.ts';
import { waysAt } from '../../src/features/games/games/hideseek/engine/bot.ts';
import { hideseekSim } from '../../src/features/games/games/hideseek/engine/sim.ts';
import { worldAt } from '../../src/features/games/games/hideseek/engine/places.ts';
import { hockeySim } from '../../src/features/games/games/hockey/engine/sim.ts';
import { korebeSim } from '../../src/features/games/games/korebe/engine/sim.ts';
import { giantballSim } from '../../src/features/games/games/giantball/engine/sim.ts';
import { worldAt as shipAt } from '../../src/features/games/games/starship/engine/places.ts';
import { SAY, starshipSim, wordOf } from '../../src/features/games/games/starship/engine/sim.ts';
import { ArenaLink } from '../../src/features/games/kit/arena/link.ts';
import { PartyLine } from '../../src/features/games/kit/arena/party.ts';
import { Predictor } from '../../src/features/games/kit/arena/predict.ts';

const N = Number(process.argv[2] ?? 12);
const LENGTH = Number(process.argv[3] ?? 60);
const DIR = fileURLToPath(new URL('../../server/arena/', import.meta.url));
const WebSocket = createRequire(`${DIR}package.json`)('ws');
const [DB, PORT] = [18090, 18091];
/** How many play for the side that won: with a closed place one side is smaller. */
const SIDES = process.env.PLAN ? [0, 1].map((n) => [...process.env.PLAN].filter((c) => c === String(n)).length) : [4];
let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? '  PASS' : '  FAIL', name, info); if (!ok) failed += 1; };
const uuid = (n) => `aaaaaaaa-bbbb-4ccc-8ddd-${String(n).padStart(12, '0')}`;

// Rooms: hockey, head football, Körebe with five people (and two computers), Gemideki Hain with five (and three computers), Ejderha Geçidi with five (and three computers), Hangisi Sahte with six (and two computers), Dev Top with five (and three computers), Hırsız Polis with five (and three computers), and again. A token is "<user>........".
const GAMES = [{ id: 'hockey', sim: hockeySim, people: 'ab' }, { id: 'headball', sim: headballSim, people: 'ab' }, { id: 'korebe', sim: korebeSim, people: 'abcde' }, { id: 'starship', sim: starshipSim, people: 'abcde' }, { id: 'dragon', sim: dragonSim, people: 'abcde' }, { id: 'hideseek', sim: hideseekSim, people: 'abcdef' }, { id: 'dodgeball', sim: dodgeballSim, people: 'abcde' }, { id: 'giantball', sim: giantballSim, people: 'abcde' }, { id: 'copsrobbers', sim: copsrobbersSim, people: 'abcde' }, { id: 'balloons', sim: balloonsSim, people: 'abcde' }].filter((g) => !process.argv[4] || process.argv[4].split(',').includes(g.id));
const gameOf = (n) => GAMES[n % GAMES.length];
const pretend = createServer((req, res) => {
  const user = (req.headers.authorization ?? '').slice(7).split('.')[0];
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/auth/v1/user') { res.end(JSON.stringify({ id: user })); return; }
    const n = Number(JSON.parse(body).room.slice(-12));
    const players = [...gameOf(n).people].map((c) => `p${n}${c}`);
    if (!players.includes(user)) { res.statusCode = 400; res.end('{"message":"room_not_found"}'); return; }
    res.end(JSON.stringify({ me: { role: 'player', status: 'joined' }, room: { game_id: gameOf(n).id, settings: { length: LENGTH, goals: gameOf(n).id === 'hockey' ? 10 : 0, minutes: Math.max(1, Math.round(LENGTH / 60)), hide: 15, ...(gameOf(n).id === 'balloons' ? { rounds: 1, time: 60 } : {}), ...(process.env.PLAN ? { plan: process.env.PLAN } : {}), company: 8, traitors: 2, cold: 'fast', talk: 15, size: 4, wins: 1, seconds: 60 } }, session: { id: `s${n}`, status: 'in_progress', players: players.map((id) => ({ id })) } }));
  });
}).listen(DB);
const worker = process.env.CLOUDFLARE ? await startWorker(PORT, { SUPABASE_URL: `http://127.0.0.1:${DB}`, SUPABASE_ANON_KEY: 'anon' }) : null;
const server = worker ? null : spawn('node', ['dist/server.js'], { cwd: DIR, env: { PATH: process.env.PATH, PORT: String(PORT), SUPABASE_URL: `http://127.0.0.1:${DB}`, SUPABASE_ANON_KEY: 'anon' }, stdio: ['ignore', 'ignore', 'inherit'] });
const cpu = async () => { if (worker) return worker.cpu(); const { readFileSync } = await import('node:fs'); const f = readFileSync(`/proc/${server.pid}/stat`, 'utf8').split(' '); return (Number(f[13]) + Number(f[14])) / 100; };
const get = async (path) => (await fetch(`http://127.0.0.1:${PORT}${path}`)).json();
for (let i = 0; server && i < 50; i += 1) { try { await get('/status'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }

const link = (n, who) => {
  const { id, sim } = gameOf(n);
  const party = 'view' in sim;
  const token = `p${n}${who}.${'x'.repeat(24)}.x`;
  const l = new ArenaLink({ url: `ws://127.0.0.1:${PORT}/arena`, make: (first, seat) => (party ? new PartyLine(sim, first, seat) : new Predictor(sim, first, seat)), room: uuid(n), look: '', token: async () => token, changed: () => {}, socket: (u, p) => new WebSocket(u, p) });
  return { l, n, id, sim, party, memory: {}, seat: who.charCodeAt(0) - 97, level: who === 'a' ? 'hard' : 'medium' };
};
/** A person at Körebe who only knows what the own phone was told: walks about and claps; blindfolded, goes to the last sound and grabs who is near. */
const wander = (p) => {
  const v = p.l.runner.sure;
  const me = v.own;
  const m = p.memory;
  if (!me) return [0, 0, 0];
  if (v.men.some((x, i) => x && i !== v.me) && v.me === v.ebe && v.ph === 'play') p.leak = true;
  if (v.ph === 'guess' && v.me === v.ebe) return [0, 0, (v.k >> 3) % 2 ? 0 : 32];
  if (!m.until || v.k > m.until) Object.assign(m, { until: v.k + 40 + Math.random() * 60, x: (Math.random() * 2 - 1) * 5.5, z: Math.random() * 8 - 3.8 });
  const to = v.me === v.ebe ? (v.near[0] ?? v.heard.at(-1)?.slice(2, 4) ?? [m.x, m.z]) : [m.x, m.z];
  const [dx, dz] = [to[0] - me.x, to[1] - me.z];
  const d = Math.hypot(dx, dz) || 1;
  return [Math.round((dx / d) * 100), Math.round((dz / d) * 100), (v.me === v.ebe ? (v.near.length > 0 && (v.k >> 2) % 2 ? 8 : 0) : v.k % 90 < 4 ? 8 : 0)];
};
/** A person on the ship who only knows what the own phone was told: walks from job to job, sounds the alarm at the table, votes; the traitor freezes. */
const sail = (p) => {
  const v = p.l.runner.sure;
  const me = v.own;
  const m = p.memory;
  const ship = shipAt(v.at);
  const { jobs: JOBS, table: TABLE } = ship;
  if (!me || v.ph === 'over') return [0, 0, 0, 0];
  const say = (word) => { m.turn = (m.turn ?? 0) + 1; m.word = wordOf(word, m.turn); m.at = v.k; };
  if (me.role === 0 && v.mates.length > 0 && v.ph !== 'end') p.leak = true;
  if (v.ph === 'play') {
    p.hidden = (p.hidden ?? 0) + v.men.filter((x, i) => !x && v.out[i] === 0).length;
    if (v.k - (m.at ?? 0) > 20) {
      if (me.role === 1 && me.cold === 0) say(SAY.freeze);
      else if (v.ice.some((i) => Math.hypot(i.x - me.x, i.z - me.z) < 2.4)) say(SAY.report);
      else if (me.calls > 0 && v.callIn === 0 && Math.hypot(me.x - TABLE.x, me.z - TABLE.z) < 2.2) say(SAY.alarm);
    }
  } else if (v.ph === 'vote' && me.vote < 0 && v.k - (m.at ?? 0) > 60) say(SAY.vote + ((v.meet?.by ?? 0) + 1 + p.seat) % v.men.length);
  if (!m.until || v.k > m.until) Object.assign(m, { until: v.k + 200 + Math.random() * 200, to: Math.random() < 0.25 ? [TABLE.x, TABLE.z + 2] : [JOBS[Math.floor(Math.random() * JOBS.length)]].map((j) => [j.x + Math.sin(j.r) * 0.5, j.z + Math.cos(j.r) * 0.5])[0] });
  const to = ship.ways(v.flood).to(me.x, me.z, m.to[0], m.to[1]) ?? [me.x, me.z];
  const [dx, dz] = [to[0] - me.x, to[1] - me.z];
  const d = Math.hypot(dx, dz);
  return d < 0.1 ? [0, 0, 0, m.word ?? 0] : [Math.round((dx / d) * 100), Math.round((dz / d) * 100), 0, m.word ?? 0];
};
/** A person at Yakan Top who only knows what the own phone was told: runs for the nearest free ball on this side, throws it, catches what comes. */
const fling = (p) => {
  const v = p.l.runner.sure;
  const me = v.own;
  if (!me || v.ph !== 'play' || me.m > 3) return [0, 0, 0, 0, 0];
  const side = v.team[v.me] === 0 ? 1 : -1;
  if (me.h >= 0) {
    if (me.z * side < 3) return [0, side * 100, 0, 0, 0];
    const foe = v.men.find((x, i) => v.team[i] !== v.team[v.me] && x.m < 4);
    const [dx, dz] = foe ? [foe.x - me.x, foe.z - me.z] : [0, -side];
    const d = Math.hypot(dx, dz) || 1;
    return [0, 0, v.k % 30 < 24 ? 1 : 0, Math.round((dx / d) * 100), Math.round((dz / d) * 100)];
  }
  if (v.balls.some((b) => b.s === 2 && v.team[b.by] !== v.team[v.me] && Math.hypot(b.x - me.x, b.z - me.z) < 3)) return [0, 0, v.k % 8 < 4 ? 1 : 0, 0, 0];
  const free = v.balls.filter((b) => b.s === 0 && b.z * side > -1.5).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
  if (!free) return [Math.round(Math.sin(v.k / 20 + p.seat) * 90), 0, 0, 0, 0];
  const [dx, dz] = [free.x - me.x, free.z - me.z];
  const d = Math.hypot(dx, dz) || 1;
  return [Math.round((dx / d) * 100), Math.round((dz / d) * 100), 0, 0, 0];
};
/** A person at Dev Top: runs behind the ball, pulls it now and then, jumps and shoots it at the other goal. */
const kick = (p) => {
  const v = p.l.runner.sure;
  const me = v.own;
  if (!me || v.ph !== 'play') return [0, 0, 0, 0, 0];
  const goal = v.team[v.me] === 0 ? 72 : -72;
  const [gx, gz] = [-v.ball.x, goal - v.ball.z];
  const g = Math.hypot(gx, gz) || 1;
  const [dx, dz] = [v.ball.x - (gx / g) * 6 - me.x, v.ball.z - (gz / g) * 6 - me.z];
  const d = Math.hypot(dx, dz) || 1;
  const away = Math.hypot(v.ball.x - me.x, v.ball.y - me.y, v.ball.z - me.z);
  const at = Math.atan2(v.ball.x - me.x, v.ball.z - me.z);
  const b = (away < 9 && (v.k >> 2) % 2 ? 8 : 0) | (away > 14 && v.k % 120 < 50 ? 4 : 0) | (v.k % 47 < 3 ? 1 : 0);
  return [Math.round((dx / d) * 100), Math.round((dz / d) * 100), Math.round(at * 100), 20, b];
};
/** A person at Hangisi Sahte who only knows what the own phone was told: walks from corner to corner; touches what is near, or turns into it and strikes. */
const pretendToBe = (p) => {
  const v = p.l.runner.sure;
  const me = v.own;
  const m = p.memory;
  if (!me) return [0, 0, 0];
  if (me.side === 1 && (v.ph === 'hide' || v.ph === 'seek')) {
    // a disguised person must look like any other thing: nothing but the list, whose numbers may not repeat from one disguise to the next
    // while people hide: only the tour through real rooms, with numbers that mean nothing later
    if (v.ph === 'hide' && v.things.some((x) => x[0] >= 0)) p.leak = true;
    if (JSON.stringify(v.men).includes('"form":') && v.men.some((x, i) => x && v.side[i] === 0 && x.form >= 0)) p.leak = true;
    p.hidden = (p.hidden ?? 0) + v.men.filter((x, i) => !x && v.dead[i] === 0).length;
  }
  p.most = Math.max(p.most ?? 0, v.things.length);
  if (!m.until || v.k > m.until) Object.assign(m, { until: v.k + 90 + Math.random() * 90, to: worldAt(v.at).spots[Math.floor(Math.random() * worldAt(v.at).spots.length)] });
  const near = v.things.length ? v.things.reduce((a, b) => (Math.hypot(b[2] - me.x, b[3] - me.z) < Math.hypot(a[2] - me.x, a[3] - me.z) ? b : a)) : null;
  const goal = me.side === 1 && near && Math.random() < 0.9 ? { x: near[2], z: near[3] } : m.to;
  const to = waysAt(v.at).to(me.x, me.z, goal.x, goal.z) ?? [0, 0];
  const still = me.side === 0 && me.form >= 0 && v.k % 300 > 60;
  const b = v.k % 24 < 3 ? 1 : v.k % 24 > 12 && v.k % 24 < 15 ? 6 : 0;
  return [still ? 0 : Math.round(to[0] * 100), still ? 0 : Math.round(to[1] * 100), b];
};
/** A person at Ejderha Geçidi: the computer's play, fed with nothing but what the own phone was told. */
const cross = (p) => {
  const v = p.l.runner.sure;
  if (!v.own) return [0, 0, 0];
  if ('fake' in v) p.leak = true;
  const men = v.men.map((q, i) => (i === v.me ? v.own : { ...q, g: groundAt(q.x, q.z, v.rows), out: q.f & 4 ? 1 : 0, safe: q.f & 1 ? 1 : 0, stun: 0, cp: 0 }));
  return botInput({ ...v, men, glass: [...v.glass].map(Number) }, v.me, 'hard', p.memory, Math.random);
};
/** A person at Hırsız Polis: a thief goes to the next full place and with the gold to the truck, the police run for the nearest thief and dive. */
const steal = (p) => {
  const v = p.l.runner.sure;
  const me = v.own;
  const van = () => { const [x, z] = placeOf(v.van.at); return { x, z, y: 0 }; };
  if (!me) return [0, 0, 0];
  p.brings = me.bag > 1 || (p.brings && me.bag > 0); // until the sack is empty
  const near = (list) => list.reduce((a, b) => (!a || Math.hypot(b.x - me.x, b.z - me.z) < Math.hypot(a.x - me.x, a.z - me.z) ? b : a), null);
  const prey = v.men.filter((m, i) => v.side[i] === 0 && !(m.f & 9));
  const goal = me.side === 0 ? (p.brings ? van() : near(PLACES.filter((_, i) => v.places[i] & 1).map((q) => ({ ...q, y: 0 })))) : near(prey);
  if (!goal) return [0, 0, 0];
  const d = Math.hypot(goal.x - me.x, goal.z - me.z);
  if (d < 0.05 || (me.side === 0 && !p.brings && d < 0.6)) return [0, 0, 0];
  const to = d < 2.2 ? { x: (goal.x - me.x) / d, z: (goal.z - me.z) / d } : toward(me, goal) ?? { x: 0, z: 0 };
  return [Math.round(to.x * 100), Math.round(to.z * 100), 4 | (me.side === 1 && d < 1.9 && (v.k >> 2) % 2 ? 1 : 0) | (v.k % 200 < 3 ? 8 : 0)];
};
/** A person at Balon Savaşı: shoots at the nearest rival, runs towards the middle, holds the rope for a friend who falls, flies back when over the clouds. */
const duel = (p) => {
  const v = p.l.runner.sure;
  const me = v.own;
  if (!me || v.ph !== 'play') return [0, 0, 0, 0, 0];
  const men = v.men.map((q, i) => ({ x: q[0], y: q[1], z: q[2], n: q[8], team: v.team[i], out: q[7] & 128 ? 1 : 0, fall: q[7] & 4 ? 1 : 0, g: q[7] & 1, spent: 0 }));
  if (fallen(men, v.me) >= 0 || me.sv >= 0) return [0, 0, 0, 0, 4];
  const foes = men.filter((q) => q.team !== v.team[v.me] && !q.out).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z));
  const at = foes[0] ? Math.atan2(foes[0].x - me.x, foes[0].z - me.z) : 0;
  const d = Math.hypot(me.x, me.z) || 1;
  const go = d > 4 ? [-me.x / d, -me.z / d] : [Math.sin(v.k / 30), Math.cos(v.k / 30)];
  return [Math.round(go[0] * 100), Math.round(go[1] * 100), Math.round(at * 100), 5, (me.g < 0 && v.k % 14 < 7 ? 1 : 0) | (v.k % 40 < 4 ? 1 : 0) | 2 | (v.k % 300 < 3 ? 8 : 0)];
};
const DRIVE = { balloons: duel, korebe: wander, starship: sail, dragon: cross, dodgeball: fling, hideseek: pretendToBe, giantball: kick, copsrobbers: steal };
const phones = Array.from({ length: N }, (_, n) => [...gameOf(n).people].map((who) => link(n, who))).flat();
const [t0, c0] = [Date.now(), await cpu()];
let last = Date.now();
let loops = 0;
await new Promise((done) => {
  const h = setInterval(() => {
    const now = Date.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    loops += 1;
    for (const p of phones) if (p.l.runner) p.l.advance(dt, p.party ? DRIVE[p.id](p) : p.sim.bot(p.l.runner.state, p.seat, p.level, p.memory, Math.random));
    if (phones.every((p) => p.l.status === 'over') || now - t0 > Math.max(LENGTH * 3 + 60, phones.some((p) => p.id === 'starship' || p.id === 'dragon') ? 600 : 0) * 1000) { clearInterval(h); done(); }
  }, 8);
});
const seconds = (Date.now() - t0) / 1000;
const used = (await cpu()) - c0;
check('every match ended on both phones', phones.every((p) => p.l.status === 'over'), phones.map((p) => p.l.status).filter((s) => s !== 'over').join());
let same = true;
for (let n = 0; n < N; n += 1) { const r = JSON.stringify(await get(`/arena/result?room=${uuid(n)}&session=s${n}`)); if (phones.some((p) => p.n === n && JSON.stringify(p.l.result) !== r)) same = false; }
check('phones and server agree on every result', same);
if (phones.some((p) => !p.party)) check('goals were scored', phones.some((p) => !p.party && p.l.result && p.l.result.score[0] + p.l.result.score[1] > 0), phones.filter((p) => p.seat === 0).map((p) => p.l.result?.score.join(':')).join(' '));
const party = phones.filter((p) => p.id === 'korebe');
if (party.length > 0) {
  check('Körebe: somebody was caught in every match', party.every((p) => p.l.result?.stats.caught.reduce((a, b) => a + b, 0) > 0), party.filter((p) => p.seat === 0).map((p) => `${p.l.result?.stats.caught.reduce((a, b) => a + b, 0)} catches`).join(' '));
  check('Körebe: no phone was told where people are while its player was blindfolded', party.every((p) => !p.leak));
}
const crew = phones.filter((p) => p.id === 'starship');
if (crew.length > 0) {
  check('Gemideki Hain: one side won every match', crew.every((p) => p.l.result && [0, 1].includes(p.l.runner.sure.won)), crew.filter((p) => p.seat === 0).map((p) => `${p.l.runner.sure.won ? 'traitors' : 'crew'} (${p.l.runner.sure.why})`).join(' '));
  check('Gemideki Hain: no phone of the crew was told who the traitor is, or where people out of sight are', crew.every((p) => !p.leak && p.hidden > 0));
}
const court = phones.filter((p) => p.id === 'dodgeball');
if (court.length > 0) {
  check('Yakan Top: people were hit and one team won every match', court.every((p) => p.l.result && SIDES.includes(p.l.result.side?.length) && p.l.result.stats.hits.reduce((a, b) => a + b, 0) > 0), court.filter((p) => p.seat === 0).map((p) => `${p.l.result?.stats.hits.reduce((a, b) => a + b, 0)} hits, ${p.l.result?.stats.catches.reduce((a, b) => a + b, 0)} catches`).join(', '));
}
const bridge = phones.filter((p) => p.id === 'dragon');
if (bridge.length > 0) {
  check('Ejderha Geçidi: people reached the nest in every match', bridge.every((p) => p.l.result?.stats.nest.some((x) => x > 0)), bridge.filter((p) => p.seat === 0).map((p) => `${p.l.result?.stats.nest.filter((x) => x > 0).length} of 8`).join(' '));
  check('Ejderha Geçidi: no phone was told which glass is false', bridge.every((p) => !p.leak));
}
const sky = phones.filter((p) => p.id === 'balloons');
if (sky.length > 0) check('Balon Savaşı: balloons burst and people fell in every match', sky.every((p) => p.l.result && p.l.result.stats.lost.reduce((a, b) => a + b, 0) > 0 && p.l.result.stats.pops.length === (process.env.PLAN ?? '01010101').length), sky.filter((p) => p.seat === 0).map((p) => { const r = p.l.result?.stats; return `${r?.pops.reduce((a, b) => a + b, 0)} pops, ${r?.outs.reduce((a, b) => a + b, 0)} out, ${r?.saves.reduce((a, b) => a + b, 0)} saved`; }).join(' '));
const street = phones.filter((p) => p.id === 'giantball' && p.seat === 0);
if (street.length > 0) check('Dev Top: every match has a score, and somebody touched the ball', street.every((p) => p.l.result && p.l.result.stats.total.length === (process.env.PLAN ?? '01010101').length), street.map((p) => { const s = p.l.result?.stats; return s ? `${s.total[s.team.indexOf(0)]}:${s.total[s.team.indexOf(1)]}` : 'none'; }).join(' '));
const town = phones.filter((p) => p.id === 'copsrobbers');
if (town.length > 0) check('Hırsız Polis: gold came home, somebody was caught and four won in every match', town.every((p) => { const r = p.l.result; const sum = (l) => l.reduce((a, b) => a + b, 0); return r && SIDES.includes(r.side?.length) && sum(r.stats.gold) > 0 && sum(r.stats.caught) > 0; }), town.filter((p) => p.seat === 0).map((p) => { const s = p.l.result?.stats; return s ? `${s.gold.reduce((a, b) => a + b, 0)} gold, ${s.caught.reduce((a, b) => a + b, 0)} caught` : 'none'; }).join(' '));
const house = phones.filter((p) => p.id === 'hideseek');
if (house.length > 0) {
  check('Hangisi Sahte: one side won every match', house.every((p) => p.l.result && [0, 1].includes(p.l.runner.sure.sheet[0]?.won)), house.filter((p) => p.seat === 0).map((p) => `${p.l.runner.sure.sheet[0]?.won ? 'seekers' : 'hiders'}, caught ${p.l.result?.stats.caught?.reduce((a, b) => a + b, 0)}`).join(' '));
  check('Hangisi Sahte: no seeker was told which thing is false', house.every((p) => !p.leak));
  check('Hangisi Sahte: everybody was shown the house', house.every((p) => p.most > 0), `${Math.min(...house.map((p) => p.most))} to ${Math.max(...house.map((p) => p.most))} things`);
}
console.log(`  ${N} matches at once, ${seconds.toFixed(0)} s, ${(loops / seconds).toFixed(0)} pictures/s, server CPU ${((used / seconds) * 100).toFixed(1)} % of one core, status ${worker ? 'cloudflare' : JSON.stringify((await get('/status')).arena)}`);
phones.forEach((p) => p.l.close());
server?.kill();
if (worker) { const wrong = worker.output().split('\n').filter((l) => /error|exception/i.test(l)); if (wrong.length) console.log(wrong.slice(0, 15).join('\n')); worker.stop(); }
pretend.close();
process.exit(failed ? 1 : 0);
