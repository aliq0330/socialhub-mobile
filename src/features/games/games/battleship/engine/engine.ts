import { RuleError, int, shuffled, zeroScores } from '../../../referee/types.ts';
import type { BotLevel, RefAction, RefereeContext, RefereeGame, Settings, Step } from '../../../referee/types.ts';

/**
 * Battleship (Amiral Battı): two fleets on two hidden 10 x 10 seas. Pure rules; the referee runs them on the server (docs/GAME-REFEREE.md).
 * Modes: classic (one shot), salvo (as many shots as ships still afloat), arsenal (classic + one radar, one air strike, one depth bomb each).
 */
export const SIZE = 10;
export const CELLS = SIZE * SIZE;
/** Ship lengths, longest first. The index is the ship's id. */
export const FLEET = [5, 4, 3, 3, 2] as const;
export const FLEET_CELLS = FLEET.reduce((a, b) => a + b, 0);
export const PLACE_SECONDS = 75;
/** Turns in a row a player may let run out before the match is lost. */
export const MAX_IDLE = 3;
export const MODES = ['classic', 'salvo', 'arsenal'] as const;
export type Mode = (typeof MODES)[number];
export const SPECIALS = ['radar', 'strike', 'bomb'] as const;
export type Special = (typeof SPECIALS)[number];

export interface Ship {
  /** Top-left cell. */
  cell: number;
  vertical: boolean;
}

export interface ShotEvent {
  seq: number;
  by: string;
  kind: 'fire' | Special | 'skip';
  cells: number[];
  /** Cells of `cells` that hit. */
  hits: number[];
  /** Ships sunk by this shot. */
  sunk: number[];
}

export interface State {
  mode: Mode;
  seconds: number;
  again: boolean;
  players: string[];
  fleets: Record<string, Ship[] | null>;
  /** Shots received, by the player whose sea it is. */
  shots: Record<string, number[]>;
  /** Radar answers, by the player who asked: centre cell -> ship cells within the 3 x 3 square. */
  radar: Record<string, Record<string, number>>;
  specials: Record<string, Special[]>;
  idle: Record<string, number>;
  turn: string;
  winner: string | null;
  /** End of the placing phase, ms. */
  placeUntil: number;
  log: ShotEvent[];
  seq: number;
}

export const rowOf = (cell: number): number => Math.floor(cell / SIZE);
export const colOf = (cell: number): number => cell % SIZE;

/** The cells a ship covers, or null when it leaves the sea. */
export function shipCells(id: number, ship: Ship): number[] | null {
  const len = FLEET[id];
  if (len === undefined || !Number.isInteger(ship.cell) || ship.cell < 0 || ship.cell >= CELLS) return null;
  if (ship.vertical ? rowOf(ship.cell) + len > SIZE : colOf(ship.cell) + len > SIZE) return null;
  return Array.from({ length: len }, (_, i) => ship.cell + i * (ship.vertical ? SIZE : 1));
}

/** Every ship on the sea and none crossing another (touching is allowed). */
export function fleetOk(ships: readonly Ship[]): boolean {
  if (ships.length !== FLEET.length) return false;
  const used = new Set<number>();
  for (let i = 0; i < ships.length; i += 1) {
    const cells = shipCells(i, ships[i]!);
    if (!cells) return false;
    for (const c of cells) {
      if (used.has(c)) return false;
      used.add(c);
    }
  }
  return true;
}

export function randomFleet(rand: () => number): Ship[] {
  for (;;) {
    const ships: Ship[] = [];
    const used = new Set<number>();
    for (let i = 0; i < FLEET.length; i += 1) {
      let placed = false;
      for (let tries = 0; tries < 200 && !placed; tries += 1) {
        const ship = { cell: Math.floor(rand() * CELLS), vertical: rand() < 0.5 };
        const cells = shipCells(i, ship);
        if (!cells || cells.some((c) => used.has(c))) continue;
        for (const c of cells) used.add(c);
        ships.push(ship);
        placed = true;
      }
    }
    if (fleetOk(ships)) return ships;
  }
}

const fleetCells = (ships: readonly Ship[]): Set<number> => new Set(ships.flatMap((s, i) => shipCells(i, s) ?? []));

/** Ids of the ships whose every cell was hit. */
export function sunkShips(ships: readonly Ship[], shots: readonly number[]): number[] {
  const hit = new Set(shots);
  return ships.flatMap((s, i) => ((shipCells(i, s) ?? []).every((c) => hit.has(c)) ? [i] : []));
}

export const other = (s: Pick<State, 'players'>, p: string): string => s.players.find((x) => x !== p) ?? p;

/** Cells a special weapon touches around its centre, clipped to the sea. */
export function specialCells(kind: Special, cell: number): number[] {
  const r = rowOf(cell);
  const c = colOf(cell);
  const at = (dr: number, dc: number) => (r + dr >= 0 && r + dr < SIZE && c + dc >= 0 && c + dc < SIZE ? [cell + dr * SIZE + dc] : []);
  if (kind === 'strike') return [-1, 0, 1].flatMap((d) => at(0, d));
  if (kind === 'bomb') return [...at(-1, 0), ...at(0, -1), ...at(0, 0), ...at(0, 1), ...at(1, 0)];
  return [-1, 0, 1].flatMap((dr) => [-1, 0, 1].flatMap((dc) => at(dr, dc)));
}

/** Shots the player must place now. */
export function salvoSize(s: State, p: string): number {
  if (s.mode !== 'salvo') return 1;
  const mine = s.fleets[p] ?? [];
  const afloat = FLEET.length - sunkShips(mine, s.shots[p] ?? []).length;
  return Math.max(1, Math.min(afloat, CELLS - (s.shots[other(s, p)] ?? []).length));
}

function scores(s: State): Record<string, number> {
  return Object.fromEntries(s.players.map((p) => {
    const foe = other(s, p);
    const target = s.fleets[foe] ? fleetCells(s.fleets[foe]!) : new Set<number>();
    const hits = (s.shots[foe] ?? []).filter((c) => target.has(c)).length;
    return [p, hits * 10 + (s.winner === p ? 200 : 0)];
  }));
}

const step = (s: State, phase: string, deadline: number | null, event: string, round: number, done = false): Step<State> => ({ state: s, phase, deadline, round, scores: scores(s), event, done });
const push = (s: State, e: Omit<ShotEvent, 'seq'>): State => ({ ...s, seq: s.seq + 1, log: [...s.log, { ...e, seq: s.seq + 1 }].slice(-8) });

function battle(s: State, ctx: RefereeContext, event: string): Step<State> {
  return step(s, 'battle', ctx.now + s.seconds * 1000, event, s.seq);
}

function finish(s: State, winner: string): Step<State> {
  const next = { ...s, winner };
  return step(next, 'done', null, 'FLEET_SUNK', next.seq, true);
}

function shoot(s: State, actor: string, kind: 'fire' | Special, cells: number[], ctx: RefereeContext): Step<State> {
  const foe = other(s, actor);
  const ships = s.fleets[foe]!;
  const target = fleetCells(ships);
  const before = s.shots[foe] ?? [];
  const fresh = cells.filter((c) => !before.includes(c));
  const hits = fresh.filter((c) => target.has(c));
  const after = [...before, ...fresh];
  const sunk = sunkShips(ships, after).filter((i) => !sunkShips(ships, before).includes(i));
  const next = push({ ...s, shots: { ...s.shots, [foe]: after }, idle: { ...s.idle, [actor]: 0 } }, { by: actor, kind, cells: fresh, hits, sunk });
  if (sunkShips(ships, after).length === FLEET.length) return finish(next, actor);
  const keep = s.again && s.mode !== 'salvo' && hits.length > 0;
  return battle({ ...next, turn: keep ? actor : foe }, ctx, 'SHOT');
}

function readFleet(v: unknown): Ship[] {
  if (!Array.isArray(v)) throw new RuleError('invalid_action');
  const ships = v.map((x) => {
    const o = (x ?? {}) as { cell?: unknown; vertical?: unknown };
    return { cell: int(o.cell, 0, CELLS - 1), vertical: o.vertical === true };
  });
  if (!fleetOk(ships)) throw new RuleError('bad_fleet');
  return ships;
}

export const battleshipEngine: RefereeGame<State> = {
  id: 'battleship',

  init(players, settings: Settings, ctx) {
    const order = shuffled(players, ctx.rand);
    const each = <T>(make: () => T): Record<string, T> => Object.fromEntries(players.map((p) => [p, make()]));
    const mode = (MODES as readonly string[]).includes(String(settings.mode)) ? (settings.mode as Mode) : 'classic';
    const s: State = {
      mode, seconds: Number(settings.seconds) || 30, again: settings.again !== 'off', players: [...players],
      fleets: each(() => null), shots: each(() => []), radar: each(() => ({})), specials: each(() => (mode === 'arsenal' ? [...SPECIALS] : [])),
      idle: each(() => 0), turn: order[0]!, winner: null, placeUntil: ctx.now + PLACE_SECONDS * 1000, log: [], seq: 0,
    };
    return { ...step(s, 'place', ctx.now + PLACE_SECONDS * 1000, 'PLACING', 0), scores: zeroScores(players) };
  },

  act(s, actor, a, ctx) {
    const placing = s.players.some((p) => !s.fleets[p]);
    if (a.type === 'place') {
      if (!placing) throw new RuleError('wrong_phase');
      if (s.fleets[actor]) throw new RuleError('already_answered');
      const next = { ...s, fleets: { ...s.fleets, [actor]: readFleet(a.ships) } };
      if (next.players.every((p) => next.fleets[p])) return battle(next, ctx, 'BATTLE');
      return step(next, 'place', s.placeUntil, 'FLEET_READY', 0);
    }
    if (placing) throw new RuleError('wrong_phase');
    if (s.turn !== actor) throw new RuleError('not_your_turn');
    const foe = other(s, actor);
    const taken = s.shots[foe] ?? [];
    if (a.type === 'fire') {
      const need = salvoSize(s, actor);
      const cells = Array.isArray(a.cells) ? a.cells.map((c) => int(c, 0, CELLS - 1)) : [];
      if (cells.length !== need || new Set(cells).size !== need) throw new RuleError('invalid_action');
      if (cells.some((c) => taken.includes(c))) throw new RuleError('cell_taken');
      return shoot(s, actor, 'fire', cells, ctx);
    }
    if (a.type === 'special') {
      const kind = SPECIALS.find((x) => x === a.kind);
      const cell = int(a.cell, 0, CELLS - 1);
      if (!kind || !(s.specials[actor] ?? []).includes(kind)) throw new RuleError('no_weapon');
      const left = { ...s, specials: { ...s.specials, [actor]: s.specials[actor]!.filter((x) => x !== kind) } };
      const cells = specialCells(kind, cell);
      if (kind === 'radar') {
        const ships = fleetCells(s.fleets[foe]!);
        const count = cells.filter((c) => ships.has(c)).length;
        // The radar does not use up the turn; only the asker sees the number.
        const next = push({ ...left, radar: { ...s.radar, [actor]: { ...s.radar[actor], [cell]: count } }, idle: { ...s.idle, [actor]: 0 } }, { by: actor, kind, cells: [cell], hits: [], sunk: [] });
        return battle(next, ctx, 'RADAR');
      }
      if (cells.every((c) => taken.includes(c))) throw new RuleError('cell_taken');
      return shoot(left, actor, kind, cells, ctx);
    }
    throw new RuleError('invalid_action');
  },

  timeout(s, ctx) {
    if (s.players.some((p) => !s.fleets[p])) {
      const fleets = Object.fromEntries(s.players.map((p) => [p, s.fleets[p] ?? randomFleet(ctx.rand)]));
      return battle({ ...s, fleets }, ctx, 'BATTLE');
    }
    const idle = (s.idle[s.turn] ?? 0) + 1;
    const next = push({ ...s, idle: { ...s.idle, [s.turn]: idle } }, { by: s.turn, kind: 'skip', cells: [], hits: [], sunk: [] });
    const foe = other(s, s.turn);
    if (idle >= MAX_IDLE) return finish(next, foe);
    return battle({ ...next, turn: foe }, ctx, 'TURN_TIMEOUT');
  },

  leave(s, actor) {
    return finish(s, other(s, actor));
  },

  view(s, viewer): View {
    const over = s.winner !== null;
    const placing = s.players.some((p) => !s.fleets[p]);
    const sea = (p: string): SeaView => {
      const ships = s.fleets[p];
      const shots = s.shots[p] ?? [];
      const sunk = ships ? sunkShips(ships, shots) : [];
      const target = ships ? fleetCells(ships) : new Set<number>();
      const open = over || p === viewer;
      return {
        ready: ships !== null && ships !== undefined,
        // My own fleet, ships already sunk, and everything once the match is over. Nothing else leaves the server.
        ships: ships ? ships.map((x, i) => (open || sunk.includes(i) ? x : null)) : FLEET.map(() => null),
        shots: shots.map((c) => ({ cell: c, hit: target.has(c) })),
        sunk,
      };
    };
    return {
      mode: s.mode, seconds: s.seconds, turn: placing || over ? null : s.turn, winner: s.winner,
      order: s.players, seas: Object.fromEntries(s.players.map((p) => [p, sea(p)])),
      salvo: Object.fromEntries(s.players.map((p) => [p, placing ? 1 : salvoSize(s, p)])),
      specials: s.specials, radar: viewer ? (s.radar[viewer] ?? {}) : {},
      log: s.log,
    };
  },

  bot(raw, me, level, rand): RefAction | null {
    const v = raw as View;
    const mine = v.seas[me];
    if (!mine) return null;
    if (!mine.ready) return { type: 'place', ships: randomFleet(rand) };
    if (v.turn !== me) return null;
    const foe = v.order.find((p) => p !== me)!;
    const sea = v.seas[foe]!;
    const weapon = (v.specials[me] ?? []).filter((x) => x !== 'radar')[0];
    const best = aim(sea, level, rand, v.salvo[me] ?? 1);
    if (weapon && level !== 'easy' && rand() < 0.35) return { type: 'special', kind: weapon, cell: best[0]! };
    return { type: 'fire', cells: best };
  },
};

export interface SeaView {
  ready: boolean;
  ships: (Ship | null)[];
  shots: { cell: number; hit: boolean }[];
  sunk: number[];
}

export interface View {
  mode: Mode;
  seconds: number;
  turn: string | null;
  winner: string | null;
  order: string[];
  seas: Record<string, SeaView>;
  salvo: Record<string, number>;
  specials: Record<string, Special[]>;
  radar: Record<string, number>;
  log: ShotEvent[];
}

/**
 * Where the computer shoots: count, for every cell, how many positions of the ships still afloat could cover it, much more when the position
 * runs through an open hit. Easy mostly guesses, medium sometimes, hard always takes the best cell.
 */
export function aim(sea: Pick<SeaView, 'shots' | 'ships' | 'sunk'>, level: BotLevel, rand: () => number, count: number): number[] {
  const shot = new Map(sea.shots.map((x) => [x.cell, x.hit]));
  const dead = new Set(sea.sunk.flatMap((i) => (sea.ships[i] ? (shipCells(i, sea.ships[i]!) ?? []) : [])));
  const open = (c: number) => shot.get(c) === true && !dead.has(c);
  const weight = new Array<number>(CELLS).fill(0);
  FLEET.forEach((_, id) => {
    if (sea.sunk.includes(id)) return;
    for (let cell = 0; cell < CELLS; cell += 1) {
      for (const vertical of [false, true]) {
        const cells = shipCells(id, { cell, vertical });
        if (!cells || cells.some((c) => shot.has(c) && !open(c))) continue;
        const through = cells.filter(open).length;
        for (const c of cells) if (!shot.has(c)) weight[c]! += 1 + through * through * 60;
      }
    }
  });
  const free = Array.from({ length: CELLS }, (_, c) => c).filter((c) => !shot.has(c));
  const out: number[] = [];
  const guess = level === 'easy' ? 0.6 : level === 'medium' ? 0.15 : 0;
  while (out.length < Math.min(count, free.length)) {
    const rest = free.filter((c) => !out.includes(c));
    const hunting = rest.some((c) => weight[c]! >= 60);
    if (rand() < (hunting ? guess / 2 : guess)) {
      out.push(rest[Math.floor(rand() * rest.length)]!);
      continue;
    }
    const top = Math.max(...rest.map((c) => weight[c]!));
    const bestCells = rest.filter((c) => weight[c]! >= top * 0.97);
    out.push(bestCells[Math.floor(rand() * bestCells.length)]!);
  }
  return out;
}
