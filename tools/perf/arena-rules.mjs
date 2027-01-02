/**
 * What the rules and the computer's players of the arena games cost, a step at a time, without the compiler (about how Hermes runs it):
 *   node tools/perf/arena-rules.mjs [games, or all] [--profile]     about half a minute for all; --profile = where the time goes, by function
 * `plays` is a sum of every move of the match: the same number before and after a change = the computer's players play exactly as before.
 * Times compare two versions on one computer; they are no phone's (docs/GAME-PERFORMANCE.md).
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';

const SRC = fileURLToPath(new URL('../../src/features/games/games/', import.meta.url));
/** Each place of a game by itself; `ready` = what the loading screen works out beforehand. */
const GAMES = {
  hideseek: [{}], copsrobbers: [{}], starship: [{}], korebe: [{}], dodgeball: [{}], giantball: [{}],
  dragon: ['dragon', 'kraken', 'clock', 'temple'].map((map) => ({ map })),
  balloons: ['isles', 'candy', 'pirate', 'space'].map((map) => ({ map })),
  hockey: [{}], headball: [{}],
};
const READY = { hideseek: ['bot', 'warmBots'], copsrobbers: ['bot', 'warmBots'], starship: ['paths', 'warmWays'] };
const TWO = ['hockey', 'headball'];
const STEPS = 3600;
const profile = process.argv.includes('--profile');
const asked = process.argv.slice(2).filter((a) => !a.startsWith('--'))[0] ?? 'all';
const jobs = (asked === 'all' ? Object.keys(GAMES) : asked.split(',')).flatMap((g) => GAMES[g].map((set) => [g, set]));

const folder = mkdtempSync(path.join(tmpdir(), 'arena-rules-'));
const code = (game, set) => `
import { ${game}Sim as sim } from '${SRC}${game}/engine/sim.ts';
import { ${game}Definition as about } from '${SRC}${game}/definition.ts';
${READY[game] ? `import { ${READY[game][1]} as ready } from '${SRC}${game}/engine/${READY[game][0]}.ts';` : 'const ready = null;'}
import { PartySolo } from '${SRC}../kit/arena/party.ts';
let a = 7; const rand = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
const settings = { ...Object.fromEntries(about.settings.map((q) => [q.key, q.default])), ...${JSON.stringify(set)} };
let t = performance.now(); if (ready) for (const _ of ready()); const prepared = performance.now() - t;
const two = ${TWO.includes(game)}; const seats = two ? 2 : sim.seats(settings, 1); const levels = ['medium', 'hard', 'easy'];
const all = [[], [], [], [], []]; let sum = 0; const add = (v) => { if (typeof v === 'number') sum = (sum * 31 + Math.round(v * 1e4)) | 0; else if (Array.isArray(v)) v.forEach(add); };
let s; let memory; let seed = 0;
const fresh = () => { seed += 1; s = two ? sim.create(settings, seed) : sim.create(settings, seats, seed, 0); memory = Array.from({ length: seats }, () => ({})); };
fresh();
for (let k = 0; k < ${STEPS}; k += 1) {
  if (two ? s.won !== null : sim.over(s)) fresh();
  const t0 = performance.now(); const inputs = memory.map((m, i) => sim.bot(s, i, levels[i % 3], m, rand));
  const t1 = performance.now(); sim.step(s, inputs);
  const t2 = performance.now(); if (!two) sim.view(s, 0);
  const t3 = performance.now(); all[0].push(t3 - t0); all[1].push(t1 - t0); all[2].push(t2 - t1); all[3].push(t3 - t2); add(inputs);
}
// a match on a phone with 60 pictures a second: what one picture has to work out
if (!two) { fresh(); const solo = new PartySolo(sim, s, Array.from({ length: seats - 1 }, (_, i) => levels[i % 3]), rand); for (let k = 0; k < ${STEPS}; k += 1) { const t0 = performance.now(); solo.advance(1 / 60, sim.rest); all[4].push(performance.now() - t0); } } else all[4].push(0);
const of = (l) => { const o = [...l].sort((x, y) => x - y); return [o.reduce((x, y) => x + y, 0) / o.length, o[Math.floor(o.length * 0.99)], o[o.length - 1]]; };
console.log(JSON.stringify({ prepared, sum, parts: all.map(of) }));`;

const run = async ([game, set], n) => {
  const file = path.join(folder, `${n}.cjs`);
  writeFileSync(path.join(folder, `${n}.mjs`), code(game, set));
  await build({ entryPoints: [path.join(folder, `${n}.mjs`)], bundle: true, format: 'cjs', platform: 'node', outfile: file, logLevel: 'error' });
  const flags = ['--no-warnings', '--jitless', ...(profile ? ['--cpu-prof', `--cpu-prof-dir=${path.join(folder, `p${n}`)}`] : []), file];
  const text = await new Promise((ok, bad) => { let out = ''; const p = spawn(process.execPath, flags, { stdio: ['ignore', 'pipe', 'pipe'] }); let said = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { said += d; }); p.on('exit', (c) => (c ? bad(new Error(`${game}: ${said.slice(-800)}`)) : ok(out))); });
  const r = JSON.parse(text.slice(text.indexOf('{')));
  const f = (v) => v.toFixed(1).padStart(6);
  let line = `${(game + (set.map ? ` ${set.map}` : '')).padEnd(18)} ${r.parts.map((p) => p.map(f).join('')).join(' |')} | ${f(r.prepared)}  ${r.sum}`;
  if (profile) {
    const dir = path.join(folder, `p${n}`);
    const p = JSON.parse(readFileSync(path.join(dir, readdirSync(dir)[0]), 'utf8'));
    const node = new Map(p.nodes.map((q) => [q.id, q.callFrame]));
    const own = new Map();
    let whole = 0;
    p.samples.forEach((id, i) => { const c = node.get(id); const k = `${c.functionName || '(nameless)'}:${c.lineNumber + 1}`; own.set(k, (own.get(k) ?? 0) + p.timeDeltas[i]); whole += p.timeDeltas[i]; });
    line += `\n${[...own].sort((x, y) => y[1] - x[1]).slice(0, 9).map(([k, v]) => `     ${((v / whole) * 100).toFixed(1).padStart(5)} %  ${k}`).join('\n')}`;
  }
  return line;
};
try {
  console.log(`ms a step: average, 99 of 100, longest\n${''.padEnd(18)}   everything        | players           | rules             | what I see        | one picture of 60 | prepared  plays`);
  // two at a time: more of them would measure each other
  const lines = [];
  let next = 0;
  await Promise.all([0, 1].map(async () => { while (next < jobs.length) { const n = next; next += 1; lines[n] = await run(jobs[n], n); } }));
  console.log(lines.join('\n'));
} finally { rmSync(folder, { recursive: true, force: true }); }
