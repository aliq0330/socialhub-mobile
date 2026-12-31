import { botAction } from '../bots.ts';
import type { BotLevel } from '../bots.ts';
import { applyAction, newGame, startNextHand } from '../game.ts';
import type { Rng, TileId } from '../tiles.ts';
import { FALSE_OKEY_A, FALSE_OKEY_B, TILE_COUNT, seededRng } from '../tiles.ts';
import type { Action, GameConfig, GameState, Seat } from '../types.ts';
import { viewFor } from '../view.ts';

/** Every tile of the hand exactly once somewhere: hands + pile + discards + table + indicator. */
export function allTiles(g: GameState): TileId[] {
  const hs = g.hand;
  const onTable = hs.melds.flatMap((m) => m.meld.tiles.map((t) => t.id));
  return [...hs.hands.flat(), ...hs.pile, ...hs.discards.flat(), ...onTable, hs.indicator];
}

export function assertConserved(g: GameState): void {
  const all = allTiles(g);
  if (all.length !== TILE_COUNT || new Set(all).size !== TILE_COUNT) throw new Error(`tiles not conserved: ${all.length} / ${new Set(all).size}`);
}

export interface SimResult { game: GameState; moves: number; illegal: string[]; /** 101: okeys taken from the table, and throws that cost 101. */ okeysTaken: number; thrown: number }

/** Plays whole games with bots only (the bots see their own `PlayerView` and nothing else). */
export function simulate(config: GameConfig, levels: BotLevel[], seed: number, maxMoves = 4000): SimResult {
  const rng: Rng = seededRng(seed);
  const g = newGame(config, rng, 0);
  const illegal: string[] = [];
  let moves = 0;
  let okeysTaken = 0;
  let thrown = 0;
  while (g.status !== 'gameOver' && moves < maxMoves) {
    if (g.status === 'handOver') { startNextHand(g, rng); continue; }
    const seat = g.hand.turn as Seat;
    const view = viewFor(g, seat);
    const action: Action = botAction(view, levels[seat] as BotLevel, rng);
    const r = applyAction(g, seat, action);
    if (!r.ok) { illegal.push(`seat ${seat} ${JSON.stringify(action)} -> ${r.error}`); break; }
    for (const e of r.events) { if (e.e === 'okeyTaken') okeysTaken += 1; if (e.e === 'penalty' && (e.reason === 'islek' || e.reason === 'okey_throw')) thrown += 1; }
    assertConserved(g);
    moves += 1;
  }
  return { game: g, moves, illegal, okeysTaken, thrown };
}

export const F1 = FALSE_OKEY_A;
export const F2 = FALSE_OKEY_B;
