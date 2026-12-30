import { autopilot } from './autopilot.ts';
import { NO_INPUT, type CarInput } from './input.ts';
import { clamp } from './math.ts';
import type { RaceCar, RacerEntry, RaceState } from './race.ts';
import { VEHICLES } from './vehicles.ts';

/**
 * The computer's drivers of a race alone on this phone (docs/RACING-GAME.md §16). They are real cars of the same race: the same physics, the same
 * inputs, contact and all. They never drive in an online race: there everybody is a person.
 *
 * Each has its own pace and its own line; nobody drives like a machine: the pace breathes a little, the one far ahead takes it easier and the one far
 * behind pushes, so that there is always somebody to fight with.
 */
export type RivalLevel = 'off' | 'easy' | 'medium' | 'hard';
export const RIVAL_LEVELS: readonly RivalLevel[] = ['off', 'easy', 'medium', 'hard'];
/** Share of the line-follower's speed: the slowest and the fastest of the field. */
const PACE: Readonly<Record<Exclude<RivalLevel, 'off'>, { from: number; to: number; nitro: number; pull: number }>> = {
  easy: { from: 0.74, to: 0.88, nitro: 0, pull: 0.07 },
  medium: { from: 0.86, to: 1.02, nitro: 0.4, pull: 0.06 },
  hard: { from: 1.0, to: 1.14, nitro: 1, pull: 0.04 },
};
export const RIVALS = { most: 5, few: 3 } as const;
/** People's names are the same in every language. */
export const RIVAL_NAMES = ['Rüzgâr', 'Defne', 'Atlas', 'Mira', 'Tuna'] as const; // i18n-ignore: people's names
export const rivalName = (id: string): string => RIVAL_NAMES[Number(id.slice(5)) % RIVAL_NAMES.length] ?? id;
export const isRival = (id: string): boolean => id.startsWith('rival');

/** Who stands on the grid: the player starts from the last place, everybody else in front. */
export function rivalEntries(me: RacerEntry, level: RivalLevel, count: number): RacerEntry[] {
  if (level === 'off' || count <= 0) return [me];
  // two kinds of cars at most: every other one would have to be loaded
  const cars = VEHICLES.map((v) => v.id).filter((id) => id !== me.vehicleId).slice(0, 2);
  // nobody wears the player's colour
  const paints = [0, 1, 2, 3, 4, 5, 6].filter((p) => p !== me.paint);
  const rivals = Array.from({ length: count }, (_, i): RacerEntry => ({ id: `rival${i}`, vehicleId: cars[i % cars.length]!, paint: paints[(i * 2 + 1) % paints.length]!, slot: i }));
  return [{ ...me, slot: count }, ...rivals];
}

interface Mind { lane: number; want: number; until: number; stuck: number }
export type Minds = Map<string, Mind>;

/** What a rival does in this step. Deterministic for a given race and `minds`. */
export function rivalInput(r: RaceState, car: RaceCar, level: RivalLevel, minds: Minds): CarInput {
  if (level === 'off' || r.phase !== 'racing') return NO_INPUT;
  const k = PACE[level];
  const n = Number(car.id.slice(5)) || 0;
  const field = r.cars.length - 1;
  let m = minds.get(car.id);
  if (!m) { m = { lane: 0, want: car.state.lat, until: 0, stuck: 0 }; minds.set(car.id, m); }
  const c = car.state;
  const half = r.track.width[Math.floor(c.s / r.track.spacing) % r.track.n]! / 2 - 1.6;
  // a line of its own, changed now and then; round a slower car in front
  if (r.tick > m.until) { m.want = Math.sin(n * 2.4 + r.tick * 0.0021) * half * 0.55; m.until = r.tick + 20; }
  for (const o of r.cars) {
    if (o === car) continue;
    const gap = ((o.state.s - c.s + r.track.length * 1.5) % r.track.length) - r.track.length / 2;
    if (gap < 1 || gap > 16 || Math.abs(o.state.lat - c.lat) > 2.4 || o.state.speed > c.speed + 1) continue;
    const side = o.state.lat > 0 ? -1 : 1;
    m.want = clamp(o.state.lat + side * 3.1, -half, half); m.until = r.tick + 45;
  }
  // beside somebody: room to the side; right behind somebody: off the throttle, a nose in the bumper helps nobody
  let near = false;
  for (const o of r.cars) {
    if (o === car) continue;
    const gap = ((o.state.s - c.s + r.track.length * 1.5) % r.track.length) - r.track.length / 2;
    const apart = c.lat - o.state.lat;
    if (Math.abs(gap) < 6 && Math.abs(apart) < 3) m.want = clamp(o.state.lat + (apart >= 0 ? 3.4 : -3.4), -half, half);
    if (gap > 0 && gap < 7.5 && Math.abs(apart) < 2 && o.state.speed < c.speed + 0.5) near = true;
  }
  m.lane += clamp(m.want - m.lane, -0.06, 0.06);
  // pace: one's own, breathing; pulled towards the player
  const me = r.cars.find((x) => !isRival(x.id));
  const lead = me ? clamp((car.progress.distance - me.progress.distance) / 140, -1, 1) : 0;
  const own = k.from + (k.to - k.from) * (field <= 1 ? 0.6 : 1 - n / (field - 1)) + Math.sin(r.tick * 0.004 + n * 1.7) * 0.02;
  const input = autopilot(c, r.track, { speedFactor: own - lead * k.pull, lane: m.lane });
  // a car that cannot get away from a wall is put back on the road, like the player's
  m.stuck = Math.abs(c.speed) < 2 && r.tick - r.goTick > 120 ? m.stuck + 1 : 0;
  const nitro = k.nitro > 0 && c.nitro > 1 - k.nitro * 0.6 && lead < 0.3 && Math.abs(input.steer) < 0.18 && input.throttle > 0 && c.speed > 15;
  if (m.stuck > 90) { m.stuck = 0; return { ...input, respawn: true }; }
  if (near) return { ...input, throttle: 0, nitro: false };
  return { ...input, nitro: nitro || (c.nitroOn && c.nitro > 0.05 && lead < 0.3 && Math.abs(input.steer) < 0.3) };
}
