/** Pure-TS surface of the okey module (relative `.ts` imports, loadable by `node --test`): the rule engine and the room layer. */
export { allCombinations, comboKey, makeConfig } from './engine/config.ts';
export type { GameConfig, Mode, Seat } from './engine/types.ts';
export { okeyLook } from './look.ts';
/** Tiles, racks and cloths, for the pictures of the game store. */
export { CLOTHS, RACKS, TILE_LOOKS, type RackLook, type TileLook } from './skins.ts';
/** The entries a table can have (chips: docs/GAME-CHIPS.md). */
export { STAKES } from './room/protocol.ts';
/** The rules, for the shared table (`games/games/okey`): one judge for people and computers alike. */
export { applyAction, gameWinners, newGame, safeMove, startNextHand, teamTotals } from './engine/game.ts';
export { viewFor, type PlayerView } from './engine/view.ts';
export { BOT_NAMES, botAction, thinkTime, type BotLevel as OkeyBotLevel } from './engine/bots.ts';
export { TURN_MS, partnerOf, type Action as OkeyAction, type ApplyResult, type GameState as OkeyGame, type PublicEvent } from './engine/types.ts';
export { parseAction } from './room/protocol.ts';
