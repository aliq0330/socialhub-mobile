export interface OkeyStatRow { combo_key: string; with_bots: boolean; games: number; wins: number; hands_played: number; hands_won: number; score_total: number; last_played: string | null }

/** Totals over all table kinds; the win rate is wins / games (0 without games). */
export function totals(rows: readonly OkeyStatRow[]): { games: number; wins: number; handsPlayed: number; handsWon: number; winRate: number } {
  const games = rows.reduce((s, r) => s + r.games, 0);
  const wins = rows.reduce((s, r) => s + r.wins, 0);
  const handsPlayed = rows.reduce((s, r) => s + r.hands_played, 0);
  const handsWon = rows.reduce((s, r) => s + r.hands_won, 0);
  return { games, wins, handsPlayed, handsWon, winRate: games > 0 ? wins / games : 0 };
}

