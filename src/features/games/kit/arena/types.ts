import type { Talk } from '../../../voice/public.ts';

/**
 * Games of reflexes (Hava Hokeyi, Kafa Topu) are simulated 60 times a second. One pure simulation runs in three places: on the arena server, which
 * decides (`server/arena/src/arena.ts`, docs/ARENA.md), on each phone, which shows its own moves at once and is put right by the server (`predict.ts`), and
 * alone on the phone against the computer.
 */
export type Input = readonly number[];

/** What the runner needs to know about a state; the rest is the game's. States are plain JSON. */
export interface ArenaState {
  /** Steps so far. */
  k: number;
  /** Last input of each side, kept by the simulation. */
  in: [Input, Input];
  score: [number, number];
  /** Steps until the ball may move (count-in, after a goal). */
  hold: number;
  /** Steps left to play; 0 or less = the next goal wins. */
  left: number;
  /** 0, 1 = this side won, -1 = a draw, null = still playing. */
  won: 0 | 1 | -1 | null;
  /** The last few things that happened: step, what, where, strength. */
  ev: ArenaEvent[];
}
export type ArenaEvent = readonly [k: number, kind: string, x: number, y: number, power: number];

export type BotLevel = 'easy' | 'medium' | 'hard';
export type ArenaSettings = Readonly<Record<string, string | number | boolean>>;

export interface ArenaSim<S extends ArenaState = ArenaState> {
  id: string;
  create(settings: ArenaSettings, seed: number): S;
  /** Checks an input that came over the network; null = refused. */
  clean(raw: unknown): Input | null;
  /** One sixtieth of a second. Changes `s`. */
  step(s: S, inputs: readonly [Input, Input]): void;
  /** Positions that are smoothed on the screen when the server corrects them. */
  points(s: S): number[];
  /** A correction (or a step) larger than this is shown at once instead of being smoothed. */
  snap: number;
  /** The computer's hand. `memory` is its own, kept between calls. */
  bot(s: S, seat: 0 | 1, level: BotLevel, memory: Record<string, number>, rand: () => number): Input;
  /** Numbers for the result card. */
  stats(s: S): Record<string, [number, number]>;
}

export const HZ = 60;
export const DT = 1 / HZ;

/** What the arena says about a session, once it is over. */
export interface ArenaResult { over: true; /** By seat. */ score: number[]; /** The winner's seat, -1 = a draw. */ won: number; how: 'played' | 'walkover'; stats: Record<string, number[]>; /** Seats that won together, in a game of sides; an empty list = the sides drew. */ side?: number[]; /** Which side each seat was on at the end, in a game of sides. */ sides?: number[]; /** People who went, or were away for too long: they win nothing (docs/ANTI-CHEAT.md). */ idle?: number[] }
/** Something a fair phone hardly ever does; the staff read it, nobody is punished by it. */
export interface ArenaSign { seat: number; kind: 'refused' | 'flooding' | 'dropping' | 'stalling' | 'absent'; n: number }

/** What the server needs of a running match, whatever the number of seats. */
export interface ArenaMatchLike {
  readonly players: readonly string[];
  readonly phase: 'wait' | 'play' | 'gone' | 'over';
  readonly result: ArenaResult | null;
  readonly idleSince: number;
  join(player: string, look: string, send: (text: string) => void, now: number): number;
  drop(send: (text: string) => void, now: number): void;
  input(seat: number, from: number, list: readonly unknown[]): boolean;
  tick(now: number): void;
  /** This seat goes for good and says so. */
  leave(seat: number, now: number): void;
  /** Who may talk to whom: `null` = everybody again, the match is over; `undefined` = always everybody. */
  talk?(): Talk | null | undefined;
  /** What was odd about the lines of the players. */
  signs(): ArenaSign[];
}

/** Keeps a list of events short. */
export function note(s: ArenaState, kind: string, x: number, y: number, power: number): void {
  s.ev.push([s.k, kind, Math.round(x * 100) / 100, Math.round(y * 100) / 100, Math.round(power * 100) / 100]);
  if (s.ev.length > 10) s.ev.splice(0, s.ev.length - 10);
}

/** On a phone the numbers to come are not known (`UNKNOWN`): what chance decides, only the server says. */
export const UNKNOWN = -1;
/** Random numbers that live in the state (mulberry32). */
export function draw(s: { rng: number }): number {
  if (s.rng < 0) return 0.5;
  s.rng = (s.rng + 0x6d2b79f5) >>> 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const copy = <S>(s: S): S => JSON.parse(JSON.stringify(s)) as S;
