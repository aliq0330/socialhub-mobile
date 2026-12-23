/** What other modules may use of a home without its screens: the plain document and how one walks through it. Pure: runs in Node. */
export * as homeEdit from './engine/edit.ts';
export { normalizeDoc } from './engine/normalize.ts';
export { elevation, type HomeDoc } from './engine/types.ts';
export { walkOf, type HomeSeat, type HomeWalk } from './engine/walk.ts';
/** The home seen from far away, for the world map. */
export { MINI_FORMAT, miniOf, miniSpace, readMini, type Mini, type MiniSpace, type MiniStuff, type MiniThing } from './engine/mini.ts';
/** Moves every edge of an outline outwards. */
export { grow } from './engine/geom.ts';
/** The ready-made plans. */
export { TEMPLATES } from './engine/templates/index.ts';
