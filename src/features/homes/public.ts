/** What other modules may use of a home without its screens: the plain document and how one walks through it. Pure: runs in Node. */
export * as homeEdit from './engine/edit.ts';
export { normalizeDoc } from './engine/normalize.ts';
export { elevation, type HomeDoc } from './engine/types.ts';
export { walkOf, type HomeSeat, type HomeWalk } from './engine/walk.ts';
