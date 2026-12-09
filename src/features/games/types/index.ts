export type GameGenre = 'Trivia' | 'Party' | 'Strategy' | 'Puzzle' | 'Cards';

export interface Game {
  id: string;
  title: string;
  genre: GameGenre;
  tagline: string;
  playersOnline: number;
  minPlayers: number;
  maxPlayers: number;
  /** 0..5 */
  rating: number;
  icon: string;
  accent: number;
}
