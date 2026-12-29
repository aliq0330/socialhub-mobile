/** Away from the dance floor: the bar along the east wall, the booths along the west wall, the doors and the sofas beside them (docs/PLACES.md §11). */
const EAST = 7.4;
const WEST = -8.4;
const DOORS = -6.4;
/** Back among the dancers only this much further in, so that nobody stands on the line between the two. */
const STEP = 0.8;
export function farFromFloor(p: { x: number; z: number }, was: boolean): boolean {
  const k = was ? STEP : 0;
  return p.x > EAST - k || p.x < WEST + k || p.z < DOORS + k;
}
