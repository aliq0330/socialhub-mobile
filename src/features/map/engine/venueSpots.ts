/** Where the venues stand on the main island. Plain numbers: x right, z towards the viewer, 1 = about 2.5 m. */
export interface Spot {
  x: number;
  z: number;
}
export interface VenueSpot extends Spot {
  id: string;
  ry: number;
  /** Half the ground it takes up (touch and camera). */
  size: number;
  /** Height its sign stands at. */
  top: number;
}

const venue = (id: string, x: number, z: number, top = 6, size = 9.5, ry = 0): VenueSpot => ({ id, x, z, ry, size, top });
export const VENUE_SPOTS: readonly VenueSpot[] = [
  venue('cinema-hall', -38, -13, 9.5),
  venue('cafe', -14, -12),
  venue('restaurant', 13, -12, 7.5),
  venue('shopping-mall', 36, -12, 7.5),
  venue('hotel-lobby', -38, 13, 12),
  venue('game-arcade', -15, 13, 8.5),
  venue('wedding-registry-office', 13, 13, 7),
  venue('courtroom', 36, 13, 7.5),
  venue('stadium', -72, -13, 11, 13),
  venue('concert-arena', -72, 15, 8.5, 10, 0.5),
  venue('park', -17, -36, 4, 12),
  venue('park-evening', 11, -36, 4, 10),
  venue('festival', 61, -12, 11.5),
  venue('nightclub', 60, 13, 8.5),
  venue('beach', 84, 0, 5, 11),
];
