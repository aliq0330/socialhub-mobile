/** The walk graph moved into the game engine (the server's computer players use it); the live test clients keep importing it from here. */
export type { Nav, NavNode } from '../../src/features/games/games/nightfall/engine/nav.ts';
export { buildNav, getNav, nearestNode, nodesIn, path } from '../../src/features/games/games/nightfall/engine/nav.ts';
