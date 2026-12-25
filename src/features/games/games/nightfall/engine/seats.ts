import type { ArenaResult } from '../../../kit/arena/types.ts';
import type { MapId } from './map.ts';
import { MAP_IDS, isMapId } from './map.ts';
import type { BotLevel } from './protocol.ts';

/**
 * NIGHTFALL in a game room (docs/NIGHTFALL-SERVER.md): who sits in which group, how large the teams are, and what a finished match tells the referee.
 * Pure; the server, the phone and the voice rules (docs/VOICE.md) use the same functions. A group keeps its people when the sides change at half time.
 */
export type Group = 0 | 1;

export interface RoomRules { map: MapId | 'any'; size: number; together: boolean; wins: number; level: BotLevel }

export const MAX_PEOPLE = 10;
/** Seconds of a round at the longest: buying, the round, the bomb, the end. */
const ROUND_S = 12 + 115 + 40 + 6;

/** Group of the person in this seat: everybody in the first one against computers, or one here, one there. */
export const groupOf = (seat: number, together: boolean): Group => (together || seat % 2 === 0 ? 0 : 1);

/** The settings of the room, checked again; the teams grow when more people come than were asked for. */
export function roomRules(settings: Readonly<Record<string, unknown>>, people: number): RoomRules {
  const together = settings.sides === 'together';
  const asked = Number.isInteger(settings.size) ? (settings.size as number) : 4;
  const level = settings.bots === 'easy' || settings.bots === 'hard' ? settings.bots : 'medium';
  return {
    map: isMapId(settings.map) ? settings.map : 'any', together, level, wins: settings.wins === 4 ? 4 : 7,
    size: Math.max(1, Math.min(MAX_PEOPLE, Math.max(asked, together ? people : Math.ceil(people / 2)))),
  };
}

/** Rounds until the sides have played the same number of them. */
export const roundsOf = (wins: number): number => (wins - 1) * 2;
/** The longest a match can take. */
export const secondsOf = (wins: number): number => roundsOf(wins) * ROUND_S + 60;
export const pickMap = (map: MapId | 'any', random: () => number): MapId => (map === 'any' ? MAP_IDS[Math.floor(random() * MAP_IDS.length)]! : map);

export interface SeatScore { group: Group; score: number; kills: number; deaths: number; assists: number }

/** The people first, in the order of their seats, then the computers. `rounds`: won rounds of the two groups. */
export function matchResult(seats: readonly SeatScore[], rounds: readonly [number, number], how: ArenaResult['how']): ArenaResult {
  const win: Group | -1 = rounds[0] === rounds[1] ? -1 : rounds[0] > rounds[1] ? 0 : 1;
  const side = seats.flatMap((s, i) => (s.group === win ? [i] : []));
  const best = side.reduce((a, i) => (a === -1 || seats[i]!.score > seats[a]!.score ? i : a), -1);
  const col = (f: (s: SeatScore) => number) => seats.map(f);
  return { over: true, score: col((s) => Math.max(0, Math.round(s.score))), won: best, how, side, stats: { kills: col((s) => s.kills), deaths: col((s) => s.deaths), assists: col((s) => s.assists), rounds: col((s) => rounds[s.group]), group: col((s) => s.group) } };
}
