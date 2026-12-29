// Small surface other modules may import: who is in the venues right now (no screens, no module wiring).
export { useLiveVenues } from './hooks/useLiveVenues';
export type { LiveVenue, VenueFriend } from './services/liveVenues';
/** The room I stand in while a game covers it: a game that is left leads back there. */
export { roomBelow } from './store/worldSessionStore';
/** Reader of the 3D model files (tools/venues, tools/homes): pure, no three.js. */
export { parseGlb, type GlbFile, type GlbPrimitive } from './rendering/three/venue/glb';
