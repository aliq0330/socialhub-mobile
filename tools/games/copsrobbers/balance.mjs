// How fair is Hırsız Polis? Plays halves with the computer's players and with policemen who think like people do, and counts the gold.
//   node --experimental-strip-types tools/games/copsrobbers/balance.mjs [halves] [medium,hard] [chase,ahead,guard,all,hide,last]
// chase: the computer's police as they are · ahead: two wait where the truck comes to · guard: two stay at the truck · all: all four do, step back at the
// horn and return · hide: thieves who lead stay in the depot · last: the round after a draw. The gold should be about the same in every row of a level.
import { botInput } from '../../../src/features/games/games/copsrobbers/engine/bot.ts';
import { toward } from '../../../src/features/games/games/copsrobbers/engine/nav.ts';
import { copsrobbersSim as sim, loose } from '../../../src/features/games/games/copsrobbers/engine/sim.ts';
import { DEN } from '../../../src/features/games/games/copsrobbers/engine/town.ts';
import { TRUCK, placeOf } from '../../../src/features/games/games/copsrobbers/engine/truck.ts';

const [, , count = '16', levels = 'medium,hard', ways = 'chase,ahead,guard,all,hide,last'] = process.argv;
const dice = (a) => () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 2 ** 32; };
const go = (x, z, b) => { const l = Math.hypot(x, z) || 1; return [Math.round((x / l) * 100), Math.round((z / l) * 100), b]; };
const guards = { ahead: 2, guard: 2, all: 4 };

/** A policeman with a map who has a place at the truck. */
function guard(s, i, n, way, bot) {
  const p = s.men[i];
  if (s.ph !== 'play' || p.held > 0 || p.down > 0) return [0, 0, 0];
  const [tx, tz] = placeOf(s.van.at);
  const out = s.van.horn > 0 || s.van.fog > 12;
  const a = (n * Math.PI) / 2 + 0.6;
  const r = out ? TRUCK.guard + 1.5 : 2.9;
  const [x, z] = way === 'ahead' ? placeOf(s.van.at + 7 + n * 2) : [tx + Math.cos(a) * r, tz + Math.sin(a) * r];
  let prey = null;
  let near = 99;
  for (const q of s.men) if (q.side === 0 && loose(q) && Math.abs(q.y - p.y) < 1.2) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < near) { near = d; prey = q; } }
  if (way === 'ahead' && prey && near < 14) return bot;
  if (prey && near < 2.5 && p.cm === 0 && !(p.b & 1)) return go(prey.x + prey.vx * 0.16 - p.x, prey.z + prey.vz * 0.16 - p.z, 1);
  const far = Math.hypot(x - p.x, z - p.z);
  if (prey && near < 7 && far < 8) return go(prey.x - p.x, prey.z - p.z, 4);
  if (far < 0.4) return [0, 0, 0];
  const w = far > 4 ? toward(p, { x, z, y: 0 }) : null;
  return w ? go(w.x, w.z, far > 5 ? 4 : 0) : go(x - p.x, z - p.z, 0);
}

function half(level, way, seed) {
  const s = sim.create({ minutes: 3 }, 8, seed, 1);
  const rand = dice(seed + 7);
  const mind = s.men.map(() => ({}));
  if (way === 'last') Object.assign(s, { half: 2, loot: [5, 5], thieves: [[0], [0]], ph: 'swap', t: 1 });
  let [caught, gas] = [0, 0];
  while (way === 'last' ? s.ph !== 'end' : s.half === 1 && s.ph !== 'swap' && s.ph !== 'end') {
    let n = 0;
    const inputs = s.men.map((p, i) => {
      const bot = botInput(s, i, level, mind[i], rand);
      if (p.side === 1) { const k = n; n += 1; return k < (guards[way] ?? 0) ? guard(s, i, k, way, bot) : bot; }
      if (way === 'hide' && s.ph === 'play' && s.t < s.play * 0.5 && p.jail + p.held === 0) { const w = toward(p, { x: DEN.x - 1, z: DEN.z, y: 0 }); if (p.x < DEN.x) return [0, 0, 0]; return w ? go(w.x, w.z, 4) : [-100, 0, 0]; }
      return bot;
    });
    sim.step(s, inputs);
    for (const e of s.ev) if (e[0] === s.k) { if (e[1] === 'caught') caught += 1; if (e[1] === 'gas') gas += 1; }
  }
  return { gold: s.loot[way === 'last' ? 2 : 0], caught, gas };
}

const N = Number(count);
for (const level of levels.split(',')) for (const way of ways.split(',')) {
  const all = Array.from({ length: N }, (_, i) => half(level, way, i * 977 + 50021));
  const mean = (k) => all.reduce((a, b) => a + b[k], 0) / N;
  const gold = mean('gold');
  const off = Math.sqrt(all.reduce((a, b) => a + (b.gold - gold) ** 2, 0)) / N;
  const more = way === 'last' ? `thieves win ${all.filter((x) => x.gold > 0).length} of ${N}` : `none at all ${all.filter((x) => x.gold === 0).length} of ${N}`;
  console.log(`${level.padEnd(7)}${way.padEnd(6)} gold ${gold.toFixed(1)} ±${off.toFixed(1)}  caught ${mean('caught').toFixed(1)}  gas ${mean('gas').toFixed(1)}  ${more}`);
}
