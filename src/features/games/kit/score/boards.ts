/** What a game's scoreboard is made of. Colours, letters and picture come from the game's own look (docs/GAME-LOOKS.md); this is only the frame around them. */
export type BoardStuff = 'paper' | 'wood' | 'led' | 'chalk' | 'stone' | 'marquee' | 'metal' | 'glass' | 'cloth' | 'cloud';

const STUFF: Readonly<Record<string, BoardStuff>> = {
  batak: 'paper', categories: 'paper', sketch: 'paper', golf: 'paper', copsrobbers: 'paper',
  backgammon: 'wood', checkers: 'wood', mangala: 'wood', domino: 'wood', ludo: 'wood', korebe: 'wood',
  hoops: 'led', headball: 'led', hockey: 'led', bowling: 'led', dodgeball: 'led', giantball: 'led',
  word_chain: 'chalk', hideseek: 'chalk', pool: 'chalk',
  chess: 'stone', dragon: 'stone', memory: 'stone',
  trivia: 'marquee', forbidden: 'marquee', pisti: 'marquee', fourup: 'marquee',
  battleship: 'metal', rummy51: 'metal', estate: 'metal',
  starship: 'glass', colorstorm: 'glass',
  king: 'cloth', bluff: 'cloth', vampire: 'cloth',
  balloons: 'cloud',
};
export const BOARD_GAMES = Object.keys(STUFF);
export const boardStuff = (gameId: string): BoardStuff => STUFF[gameId] ?? 'glass';
