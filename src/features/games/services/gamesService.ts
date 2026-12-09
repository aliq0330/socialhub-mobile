import { delay } from '@/shared/utils';

import type { Game } from '../types';

export interface GamesService {
  listPopular(): Promise<Game[]>;
}

const MOCK_GAMES: Game[] = [
  { id: 'game-quizrush', title: 'QuizRush', genre: 'Trivia', tagline: 'Race friends to the right answer', playersOnline: 2840, minPlayers: 2, maxPlayers: 8, rating: 4.7, icon: 'help-circle', accent: 3 },
  { id: 'game-sketchwave', title: 'SketchWave', genre: 'Party', tagline: 'Draw it, guess it, laugh about it', playersOnline: 1930, minPlayers: 3, maxPlayers: 10, rating: 4.8, icon: 'brush', accent: 2 },
  { id: 'game-wordforge', title: 'WordForge', genre: 'Puzzle', tagline: 'Build words, steal the board', playersOnline: 1275, minPlayers: 2, maxPlayers: 4, rating: 4.5, icon: 'text', accent: 1 },
  { id: 'game-tacticore', title: 'Tacticore', genre: 'Strategy', tagline: 'Short, sharp turn-based duels', playersOnline: 860, minPlayers: 2, maxPlayers: 2, rating: 4.4, icon: 'extension-puzzle', accent: 0 },
  { id: 'game-highcard', title: 'High Card Club', genre: 'Cards', tagline: 'Bluff your way to the top table', playersOnline: 640, minPlayers: 2, maxPlayers: 6, rating: 4.3, icon: 'albums', accent: 4 },
];

export const mockGamesService: GamesService = {
  listPopular: () => delay([...MOCK_GAMES].sort((a, b) => b.playersOnline - a.playersOnline)),
};

export const gamesService: GamesService = mockGamesService;
