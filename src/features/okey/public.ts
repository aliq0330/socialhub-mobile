/** Pure-TS surface of the okey module (relative `.ts` imports, loadable by `node --test`): the rule engine and the room layer. */
export { allCombinations, comboKey, makeConfig } from './engine/config.ts';
export type { GameConfig, Mode, Seat } from './engine/types.ts';
export { okeyLook } from './look.ts';
