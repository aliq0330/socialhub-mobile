// Small surface other modules may import: who is in the venues right now (no screens, no module wiring).
export { useLiveVenues } from './hooks/useLiveVenues';
export type { LiveVenue, VenueFriend } from './services/liveVenues';
/** Reader of the 3D model files (tools/venues, tools/homes): pure, no three.js. */
export { parseGlb, type GlbFile, type GlbPrimitive } from './rendering/three/venue/glb';
