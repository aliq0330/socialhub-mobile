/**
 * Balon Savaşı: how long the matches of the computer are, who wins, and what happens in them. After a change of the numbers in `engine/body.ts` or `engine/bot.ts`.
 *   node tools/games/balloons/balance.mjs [matches = 14] [way = team] [arena = isles] [levels = easy,medium,hard]
 * Aims at: a round of 35 to 75 s, the first balloon within 8 s, both teams about even, few drawn rounds.
 */
import { balloonsSim as sim } from '../../../src/features/games/games/balloons/engine/sim.ts';

const N = Number(process.argv[2] ?? 14);
const [mode, map] = [process.argv[3] ?? 'team', process.argv[4] ?? 'isles'];
const levels = (process.argv[5] ?? 'easy,medium,hard').split(',');
const seeded = (a) => () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
for (const level of levels) {
  const count = {}; const wins = [0, 0, 0]; const lengths = []; const first = []; let seconds = 0;
  for (let seed = 1; seed <= N; seed += 1) {
    const s = sim.create({ time: 75, rounds: 3, mode, map }, 8, seed * 77, 2);
    const rand = seeded(seed); const memory = s.men.map(() => ({})); let popped = 0;
    while (!sim.over(s) && s.k < 30 * 900) {
      sim.step(s, s.men.map((_, i) => sim.bot(s, i, level, memory[i], rand)));
      for (const e of s.ev) if (e[0] === s.k) {
        count[e[1]] = (count[e[1]] ?? 0) + 1;
        if (e[1] === 'pop' && popped !== s.round) { popped = s.round; first.push(s.c / 30); }
        if (e[1] === 'round') { lengths.push(s.c / 30); wins[e[6] < 0 ? 2 : e[6]] += 1; }
      }
    }
    seconds += s.k / 30;
  }
  const mean = (l) => (l.reduce((a, b) => a + b, 0) / l.length).toFixed(0);
  console.log(`${mode} ${map} ${level}: a match ${(seconds / N).toFixed(0)} s, a round ${mean(lengths)} s (${Math.min(...lengths).toFixed(0)} to ${Math.max(...lengths).toFixed(0)}), first balloon after ${mean(first)} s, rounds won ${wins.join('/')} (drawn last)`);
  console.log(' ', ['pop', 'out', 'saved', 'shove', 'boom', 'got', 'storm', 'back', 'filled', 'crown', 'stole', 'spill', 'home', 'brought', 'bump', 'goal', 'swept', 'pulse', 'ring', 'ride', 'bounce'].filter((k) => count[k]).map((k) => `${k} ${((count[k] ?? 0) / lengths.length).toFixed(1)}`).join(', '), 'a round');
}
