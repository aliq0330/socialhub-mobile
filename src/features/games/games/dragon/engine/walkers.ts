import type { Input } from '../../../kit/arena/types.ts';
import { cos, length, sin } from '../../../kit/physics/num.ts';

import { danger, go, victim, type Memory, type Skill } from './bot.ts';
import { PENDULUM, swing } from './clock.ts';
import { COLS, EYRIE, LEDGE, NEST, NOTHING, TILES, floorOf, groundAt, levelAt, nestEdge, nestMid, rowZ, tileX, tileZ } from './course.ts';
import { FLY, TAIL, frontZ, lasts } from './drakes.ts';
import { BTN, GLASS, HZ, type Person, type State } from './sim.ts';

/**
 * The computer's players on the ship, in the tower and in the temple. They walk both ways and have something to do at both ends; what they know is on the
 * screen of everybody: planks that creaked, gears that blink, stones while they showed (`State.shown`), and only as well as they remember.
 */
const NEAR = 998;
const FAR = 999;

/** Where it wants to be now: an island, or a place on the way. */
function aimOf(s: State, p: Person, seat: number, k: Skill, m: Memory, rand: () => number): { x: number; z: number; end: number } {
  const far = { x: 0, z: nestMid(s.rows), end: FAR };
  const near = { x: 0, z: 2.6, end: NEAR };
  if (s.map === 'kraken') {
    if (!p.load && (m.greed === undefined || p.g === LEDGE)) m.greed = 1 + Math.floor(rand() * 2.99);
    // little time is left: home with whatever there is
    const late = s.left < (-nestEdge(s.rows) / 3.1) * HZ;
    return (p.load ?? 0) >= (m.greed ?? 1) || (late && p.load) ? near : far;
  }
  if (s.map === 'clock') return far;
  const { sun } = s;
  const own = p.side ? { ...far, z: nestEdge(s.rows) - 2.6 } : { ...near };
  if (sun.by === seat) return p.side ? far : { ...near, z: NEST.eggZ };
  const holder = s.men[sun.by];
  if (!holder) return { x: sun.x, z: sun.z, end: -1 };
  if (holder.side !== p.side) return { x: holder.x, z: holder.z, end: -1 };
  // ahead of who carries it, ready for a pass; every third one keeps the rivals away
  const way = p.side ? -1 : 1;
  return seat % 3 === 2 || rand() > k.recall + 0.4 ? { x: holder.x, z: holder.z - way * 2, end: -1 } : { x: -holder.x, z: Math.max(own.z * (p.side ? 1 : 0) - (p.side ? 0 : 99), Math.min(p.side ? 99 : own.z, holder.z + way * 5.6)), end: -1 };
}

export function walk(s: State, seat: number, k: Skill, m: Memory, rand: () => number): Input {
  const p = s.men[seat]!;
  const { rows, map } = s;
  const aim = aimOf(s, p, seat, k, m, rand);
  const level = levelAt(p.z, rows, map);

  // the low sweep: stand still, then over it
  for (const d of s.drakes) {
    if (d.kind !== TAIL || p.g < TILES) continue;
    const at = d.t - d.warn;
    const time = (p.z - frontZ(TAIL, at, rows)) / FLY.tail;
    if (at > lasts(TAIL, rows) || time <= 0 || time >= 0.75) continue;
    if (m.tail !== s.k - d.t) { m.tail = s.k - d.t; m.hop = rand() < k.hop ? 1 : 0; }
    const n = p.g - TILES;
    return go(tileX(n) - p.x, tileZ(n) - p.z, length(tileX(n) - p.x, tileZ(n) - p.z) > 0.3 ? 0.6 : 0, m.hop && time < 0.24 ? BTN.jump : 0);
  }

  const far = aim.z < p.z;
  const row = p.g === LEDGE ? -1 : p.g === EYRIE ? rows : p.g >= TILES ? Math.floor((p.g - TILES) / COLS) : -9;
  const col = p.g >= TILES ? (p.g - TILES) % COLS : -1;

  // hands: at who is right there, sooner at who carries something
  if (p.cp === 0 && p.g !== NOTHING && p.y - level < 0.1) {
    if (s.sun.by === seat) {
      // a pass: to somebody nearer home, sooner when a rival is close
      const way = p.side ? -1 : 1;
      const rival = victim(s, p, seat, 2.6);
      if (rand() < (rival ? 0.09 : 0.012)) {
        const mate = s.men.find((q, i) => i !== seat && q.side === p.side && q.out === 0 && (q.z - p.z) * way > 1.5 && length(q.x - p.x, q.z - p.z) < 8);
        if (mate) return go(mate.x - p.x, mate.z - p.z, 0.3, BTN.push);
      }
    } else {
      const q = victim(s, p, seat, 1.15);
      if (q && rand() < (k.push * (q.load ? 5 : 1)) / 30) return go(q.x - p.x, q.z - p.z, 0.5, BTN.push);
    }
  }

  // on an island: to the thing that stands there, or to the edge where the way begins
  if (p.g === EYRIE || p.g === LEDGE) {
    m.to = -1;
    const inland = p.g === EYRIE ? aim.z < nestEdge(rows) - 0.5 : aim.z > 0.5;
    if (inland) {
      const mid = p.g === EYRIE ? nestMid(rows) : map === 'temple' ? NEST.eggZ : 99;
      // round about to a place of one's own beside the chest
      const a = (seat - 3.5) * 0.3;
      const [tx, tz] = aim.end === FAR && p.g === EYRIE ? [sin(a) * 1.5, mid + cos(a) * 1.5] : [aim.x, aim.z];
      const d = length(tx - p.x, tz - p.z);
      return go(tx - p.x, tz - p.z, d > 0.3 ? k.pace : 0, 0);
    }
  }

  if (p.g !== NOTHING) {
    const at = (n: number) => s.glass[n]!;
    const n = p.g - TILES;
    const sinking = p.g >= TILES && at(n) >= GLASS.cracking && at(n) <= GLASS.gone;
    const burning = s.drakes.some((d) => danger(d, p.x, p.z, rows, k.notice));
    const spoilt = m.to !== undefined && m.to >= 0 && m.to < NEAR && at(m.to) >= GLASS.cracking && at(m.to) <= GLASS.gone;
    if (m.to === undefined || m.to < 0 || spoilt || s.k >= (m.think ?? 0) || ((sinking || burning) && m.flee !== 1)) {
      m.think = s.k + 12 + Math.floor(rand() * 10);
      m.flee = sinking || burning ? 1 : 0;
      m.to = next(s, p, row, col, far, aim, k, m, sinking || burning, rand);
    }
  }
  const to = m.to ?? -1;
  if (to < 0) {
    const [wx, wz] = p.g >= TILES ? [tileX(p.g - TILES), tileZ(p.g - TILES)] : p.g === NOTHING ? [p.x, p.z] : [tileX(m.want ?? 1), p.g === LEDGE ? 0.9 : nestEdge(rows) - 0.9];
    const d = length(wx - p.x, wz - p.z);
    return go(wx - p.x, wz - p.z, d > 0.3 ? 0.7 : 0, 0);
  }
  const [tx, tz] = to === FAR ? [p.x * 0.8, nestEdge(rows) - 1.2] : to === NEAR ? [p.x * 0.8, 1.2] : [tileX(to), tileZ(to)];
  const edge = p.g === LEDGE ? 0.8 : p.g === EYRIE ? nestEdge(rows) - 0.8 : 0;
  if (edge !== 0 && Math.abs(p.x - tx) > 0.6) return go(tx - p.x, edge - p.z, k.pace, 0);
  const [dx, dz] = [tx - p.x, tz - p.z];
  const d = length(dx, dz);
  if (d < 0.22) { if (p.g !== NOTHING) m.to = -1; return [0, 0, 0]; }
  let buttons = 0;
  if (p.g !== NOTHING) {
    const under = groundAt(p.x + (dx / d) * 0.34, p.z + (dz / d) * 0.34, rows, 0, map);
    const hole = under === NOTHING || (under >= TILES && s.glass[under - TILES] === GLASS.gone) || floorOf(under, rows, map) > p.y + 0.06;
    if (hole) buttons |= BTN.jump;
  }
  return go(dx, dz, p.g === NOTHING ? Math.min(1, d * 1.6) : k.pace, p.b & BTN.jump && p.g !== NOTHING ? 0 : buttons);
}

/** The next plank, gear or stone, an island, or -1 = wait here. */
function next(s: State, p: Person, row: number, col: number, far: boolean, aim: { x: number; z: number; end: number }, k: Skill, m: Memory, flee: boolean, rand: () => number): number {
  const { rows, map } = s;
  const step = far ? 1 : -1;
  const sound = (n: number) => s.glass[n]! < GLASS.cracking || s.glass[n] === GLASS.shown;
  const burns = (n: number) => s.drakes.some((d) => danger(d, tileX(n), tileZ(n), rows, k.notice));
  const score = (n: number): number => {
    const c = n % COLS;
    const r = Math.floor(n / COLS);
    let v = rand() * 1.2 - (burns(n) ? 7 : 0) - s.men.filter((q) => q.g === TILES + n).length * 0.8 + (c === col ? 0.3 : 0) - Math.abs(tileX(n) - aim.x) * (aim.end < 0 ? 0.25 : 0);
    if (map === 'kraken') v += s.glass[n] === GLASS.whole ? 1.4 : 0;
    if (map === 'clock') {
      if ((PENDULUM.rows as readonly number[]).includes(r)) for (const t of [12, 20, 28]) if (Math.abs(swing(s.k + t, r)[0] - tileX(n)) < 1.25) v -= 4 * k.recall;
      // a gear that goes next was seen on the last beat
      if (s.glass[r * COLS + ((c - s.spin + COLS) % COLS)] === GLASS.gone) v -= 1.5;
    }
    if (map === 'temple') {
      if (s.glass[n] === GLASS.proven) v += 3;
      else if (recalls(s, r, k, m, rand)) v += s.shown[r] === c ? -9 : 3;
    }
    return v;
  };
  const r2 = row + step;
  // across, when what one wants is beside
  const beside = aim.end < 0 && p.g >= TILES && Math.abs(aim.z - rowZ(row)) < 1.5;
  const list: number[] = [];
  if (!beside) {
    if (r2 < 0 && row >= 0) return NEAR;
    if (r2 >= rows && row < rows) return FAR;
    for (let c = 0; c < COLS; c += 1) if ((col < 0 || Math.abs(c - col) <= 1) && sound(r2 * COLS + c)) list.push(r2 * COLS + c);
  }
  if (p.g >= TILES && (beside || flee || list.length === 0)) for (const c of [col - 1, col + 1]) if (c >= 0 && c < COLS && sound(row * COLS + c) && (!beside || Math.abs(tileX(row * COLS + c) - aim.x) < Math.abs(tileX(row * COLS + col) - aim.x) - 0.5)) list.push(row * COLS + c);
  let [best, top] = [-1, -1e9];
  for (const n of list) { const v = score(n); if (v > top) { top = v; best = n; } }
  if (best < 0) return -1;
  m.want = best % COLS;
  if (flee) return best;
  if (top < -3) return -1;
  if (map === 'temple' && s.glass[best] !== GLASS.proven && !recalls(s, Math.floor(best / COLS), k, m, rand)) {
    // nothing remembered: who dares?
    if (m.row !== row || m.since === undefined || m.since > s.k) { m.row = row; m.since = s.k; m.wait = Math.floor(rand() * rand() * k.doubt * 0.6); }
    if (s.k - m.since < (m.wait ?? 0)) return -1;
  }
  return best;
}

/** Was the false stone of this row noticed? Drawn once for every time they showed; while they show, everybody sees them. */
function recalls(s: State, row: number, k: Skill, m: Memory, rand: () => number): boolean {
  if (s.shown[row]! < 0 || s.flash > 0) return true;
  const key = `f${row}`;
  const turn = Math.floor((s.k + s.renew) / HZ);
  if (m.turn !== turn) { m.turn = turn; for (let r = 0; r < s.rows; r += 1) delete m[`f${r}`]; }
  m[key] ??= rand() < k.recall * 0.85 ? 1 : 0;
  return m[key] === 1;
}
