import { limitFor } from './e101.ts';
import type { Okey, TileId } from './tiles.ts';
import type { GameConfig, GameState, HandSummary, OnTable, Seat } from './types.ts';

/**
 * What ONE player may know. Built from the full state by `viewFor`; it is the only thing that is ever sent to a phone or handed to a
 * bot. It holds the viewer's own tiles and only counts for everyone else's; the draw pile is just a number. (RULES.md J.1/J.2.)
 */
export interface PlayerView {
  config: GameConfig;
  seat: Seat;
  handNo: number;
  status: GameState['status'];
  version: number;
  scores: number[];
  history: HandSummary[];
  hand: TileId[];
  counts: number[];
  pileCount: number;
  indicator: TileId;
  okey: Okey;
  discards: TileId[][];
  taken: TileId[][];
  melds: OnTable[];
  turn: Seat;
  phase: 'draw' | 'act';
  starter: Seat;
  opened: boolean[];
  openedByPairs: boolean[];
  /** What I have to reach to open. */
  limit: { points: number; pairs: number };
  /** 101: tiles added this turn, by meld and end. Missing from an older server. */
  ends?: Record<string, number>;
  /** 101 penalty points collected so far in this hand (wrong open / geri topla), per seat. */
  extra: number[];
  /** True when the player to move has laid or added something this turn, so "Geri Topla" would cost 101. */
  laid: boolean;
  /** Only for the player whose turn it is: the tile just taken from the ground. */
  fromGround: TileId | null;
  /** Set when the hand is over: the result, with every seat's tiles revealed. */
  over: HandSummary | null;
}

export function viewFor(g: GameState, seat: Seat): PlayerView {
  const hs = g.hand;
  return {
    config: g.config,
    seat,
    handNo: g.handNo,
    status: g.status,
    version: g.version,
    scores: g.scores.slice(),
    history: g.history.map((h) => ({ ...h, hands: h.hands.map((x) => x.slice()) })),
    hand: (hs.hands[seat] as TileId[]).slice(),
    counts: hs.hands.map((h) => h.length),
    pileCount: hs.pile.length,
    indicator: hs.indicator,
    okey: { ...hs.okey },
    discards: hs.discards.map((d) => d.slice()),
    taken: hs.taken.map((d) => d.slice()),
    melds: JSON.parse(JSON.stringify(hs.melds)) as OnTable[],
    turn: hs.turn,
    phase: hs.phase,
    starter: hs.starter,
    opened: hs.opened.slice(),
    openedByPairs: hs.openedByPairs.slice(),
    limit: { ...limitFor(hs, seat) },
    ends: { ...hs.ends },
    extra: hs.extra.slice(),
    laid: hs.undo !== null,
    fromGround: hs.turn === seat ? hs.fromGround : null,
    over: hs.over ? { ...hs.over, hands: hs.over.hands.map((x) => x.slice()) } : null,
  };
}

/** The points beside every name: in teams both partners show what the team has. */
export const shownScores = (v: Pick<PlayerView, 'config' | 'scores'>): number[] =>
  v.scores.map((n, s) => (v.config.team ? n + (v.scores[(s + 2) % 4] ?? 0) : n));

/** The tile on top of the ground pile this player may take (the previous seat's last discard), or null. */
export function groundTile(v: PlayerView): TileId | null {
  const from = ((v.seat + 3) % 4) as Seat;
  const d = v.discards[from] as TileId[];
  return d.length ? (d[d.length - 1] as TileId) : null;
}
