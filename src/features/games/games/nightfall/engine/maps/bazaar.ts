import type { MapDef, SurfaceId } from '../mapKit.ts';
import { block, box, light, newBuilder, prop, stairs, wall } from '../mapKit.ts';

/**
 * "Red Bazaar": a desert town on a late afternoon. 112 x 92 m. The market street with the fountain runs through the middle; A is the
 * square with the domed kiosk in the north-west, B the courtyard of the caravanserai in the north-east.
 *
 *            defenders
 *   A square |  gate  | caravanserai (B)
 *   west lane, hamam, alley + house | market street | passage, covered souk
 *            south street, attackers
 */
function buildBazaar(): MapDef {
  const b = newBuilder();
  const X = 56;
  const Z = 46;

  // ---- Ground: sand with paved places (a 4 m slab, so nothing falls through).
  const ground = (x0: number, z0: number, x1: number, z1: number, s: SurfaceId) => box(b, x0, -4, z0, x1, 0, z1, s, 'ground');
  ground(-X, -Z, -24, -16, 'cobble');
  ground(-24, -Z, 24, -24, 'sand');
  ground(24, -Z, X, -16, 'cobble');
  ground(-X, -16, -44, 24, 'sand');
  ground(-44, -16, -12, -2, 'sandstone');
  ground(-44, -2, -12, 24, 'sand');
  ground(-24, -24, 24, -16, 'cobble');
  ground(-12, -16, 12, 24, 'cobble');
  ground(12, -16, X, 24, 'sand');
  ground(-X, 24, X, Z, 'sand');

  // ---- The town wall around everything.
  wall(b, -X, -Z, X, -Z, 0, 7.5, 1, 'sandstone');
  wall(b, -X, Z, X, Z, 0, 7.5, 1, 'sandstone');
  wall(b, -X, -Z, -X, Z, 0, 7.5, 1, 'sandstone');
  wall(b, X, -Z, X, Z, 0, 7.5, 1, 'sandstone');

  // ---- North: defender yard (x -14..14, z -46..-30), its two passages (z -38..-32) and the gate to the market.
  block(b, -24, -Z, -14, -38, 7, 'plaster_ochre', 'none');
  block(b, -24, -32, -14, -16, 6.4, 'plaster_white', 'none');
  block(b, 14, -Z, 24, -38, 6.6, 'plaster_rose', 'none');
  block(b, 14, -32, 24, -16, 7.4, 'plaster_sand', 'none');
  block(b, -14, -30, -4.5, -23, 7.8, 'sandstone', 'none');
  block(b, 4.5, -30, 14, -23, 7.8, 'sandstone', 'none');
  box(b, -4.5, 4.4, -30, 4.5, 7.8, -23, 'sandstone', 'roof'); // the arch of the gate
  b.covered.push({ x0: -4.5, z0: -30, x1: 4.5, z1: -23 });
  light(b, 'hanging', 0, 3.9, -26.5, 0xffb060, 1.6, 9);
  prop(b, 'bz_military', -9.5, -36);
  prop(b, 'bz_sacks', 5.5, -34.5);
  prop(b, 'bz_sacks', -5, -32.2, 0);
  prop(b, 'bz_barrels', 11.5, -43.5);
  prop(b, 'bz_crates', -12.6, -43.6, 1);
  prop(b, 'bz_lpg', -12.9, -40.6, 1);
  prop(b, 'bz_ladder', 12.4, -39.6, 1, true);
  // Things in the passages, so that nobody looks from square to square.
  prop(b, 'bz_crates', -18.4, -37.3);
  prop(b, 'bz_barrels', -20.5, -33.2);
  prop(b, 'bz_crates', 18.6, -32.8);
  prop(b, 'bz_barrels', 20.8, -36.9);

  // ---- A: the square with the domed kiosk (x -56..-24, z -46..-16).
  box(b, -47.6, 0, -40.6, -34.4, 0.3, -28.4, 'sandstone', 'floor');
  box(b, -47, 0.3, -40, -35, 0.6, -29, 'sandstone', 'floor');
  for (const x of [-45.2, -36.8]) for (const z of [-38.4, -30.6]) box(b, x - 0.4, 0.6, z - 0.4, x + 0.4, 4.6, z + 0.4, 'sandstone', 'wall');
  box(b, -46, 4.6, -39.2, -36, 5.2, -29.8, 'sandstone', 'roof');
  b.covered.push({ x0: -46, z0: -39.2, x1: -36, z1: -29.8 });
  box(b, -42.6, 0.6, -36.4, -39.4, 1.7, -34.8, 'sandstone', 'cover'); // the old trough under the dome
  prop(b, 'bz_military', -46.2, -34.6, 1, true, 0.6);
  prop(b, 'bz_sacks', -36.4, -34.4, 1, true, 0.6);
  // Long wall of the west lane gate and the shops along the east side.
  block(b, -29, -30, -24, -20, 5.6, 'plaster_blue', 'none');
  block(b, -56, -Z, -50, -36, 6.2, 'plaster_rose', 'none');
  prop(b, 'bz_car', -52.8, -29, 0);
  prop(b, 'bz_boulder', -50, -22.4);
  prop(b, 'bz_stand', -31, -42.8, 0);
  prop(b, 'bz_fruit', -27, -43.4, 1);
  prop(b, 'bz_barrels', -45.8, -44);
  prop(b, 'bz_crates', -36.5, -24.2, 0);
  prop(b, 'bz_chest', -36.4, -22.8);
  prop(b, 'bz_pots', -40.5, -44.4);
  prop(b, 'bz_cannon', -43.6, -22.2, 1);
  prop(b, 'bz_barrel', -30, -33.6);
  prop(b, 'bz_barrel', -30.1, -32.6);

  // ---- The hamam between the west lane, A, the alley and the market (x -44..-12, z -16..-2).
  const HH = 4.6;
  wall(b, -X, -16, -44, -16, 0, 6.5, 0.8, 'sandstone', [{ from: 2.4, to: 8.4, y0: 0, y1: 4 }]); // gate from the west lane to A
  wall(b, -44, -16, -24, -16, 0, HH, 0.6, 'plaster_white', [{ from: 10, to: 13, y0: 0, y1: 2.8 }]);
  wall(b, -44, -16, -44, -2, 0, HH, 0.6, 'plaster_white', [{ from: 6, to: 8.6, y0: 0, y1: 2.8 }]);
  wall(b, -44, -2, -12, -2, 0, HH, 0.6, 'plaster_white', [{ from: 15, to: 18.6, y0: 0, y1: 2.8 }]);
  wall(b, -12, -16, -12, -2, 0, HH, 0.6, 'plaster_white', [{ from: 4.6, to: 7.8, y0: 0, y1: 2.9 }]);
  // The roof is open over the pool; a dome of light falls through.
  box(b, -44, HH, -16, -33, HH + 0.4, -2, 'plaster_white', 'roof');
  box(b, -25, HH, -16, -12, HH + 0.4, -2, 'plaster_white', 'roof');
  box(b, -33, HH, -16, -25, HH + 0.4, -12.6, 'plaster_white', 'roof');
  box(b, -33, HH, -5.4, -25, HH + 0.4, -2, 'plaster_white', 'roof');
  b.covered.push({ x0: -44, z0: -16, x1: -12, z1: -2 });
  for (const x of [-34, -24]) for (const z of [-13, -5]) box(b, x - 0.45, 0, z - 0.45, x + 0.45, HH, z + 0.45, 'sandstone', 'wall');
  // The warm stone in the middle, benches along the walls.
  box(b, -31, 0, -10.6, -27, 0.9, -7.4, 'plaster_blue', 'cover');
  box(b, -21.4, 0, -15.6, -15.4, 0.5, -14.6, 'sandstone', 'cover');
  box(b, -43.4, 0, -4.4, -38.4, 0.5, -3.4, 'sandstone', 'cover');
  wall(b, -20, -9, -20, -2.4, 0, 2.6, 0.4, 'plaster_blue');
  wall(b, -38.4, -15.6, -38.4, -10.4, 0, 2.6, 0.4, 'plaster_blue');
  prop(b, 'bz_pots', -42, -14.4);
  prop(b, 'bz_pots', -14.2, -4, 1);
  light(b, 'hanging', -39.5, 3.7, -8, 0xffb468, 2.0, 11);
  light(b, 'hanging', -17, 3.7, -8.5, 0xffb468, 2.0, 11);

  // ---- West lane (x -56..-44, z -16..24).
  block(b, -44, -2, -30, 24, 7, 'plaster_sand', 'none');
  prop(b, 'bz_sacks', -47.4, -7, 1);
  prop(b, 'bz_car', -53.2, 2.4, 0);
  prop(b, 'bz_crates', -46.2, 6.6, 1);
  prop(b, 'bz_chest', -45.2, 6.6, 1);
  box(b, -X, 0, 11, -50.6, 3.2, 12, 'bricks', 'wall'); // a broken garden wall closes half the lane
  prop(b, 'bz_rocks', -49.4, 12.4);
  prop(b, 'bz_barrels', -46, 19);
  prop(b, 'bz_bench', -45, -12.6, 1);

  // ---- The alley (x -30..-24) and the house over the market (two floors).
  const H = { x0: -24, z0: 4, x1: -12, z1: 20 };
  const T = 0.3;
  const HS: SurfaceId = 'plaster_ochre';
  block(b, -24, -2, -12, 4, 6.2, 'plaster_rose', 'none');
  block(b, -24, 20, -12, 24, 6.2, 'plaster_white', 'none');
  wall(b, H.x1, H.z0, H.x1, H.z1, 0, 3.3, T, HS, [{ from: 10, to: 12.4, y0: 0, y1: 2.5 }]);
  wall(b, H.x1, H.z0, H.x1, H.z1, 3.6, 6.9, T, HS, [{ from: 2, to: 5, y0: 4.5, y1: 6, glass: true }, { from: 10.5, to: 13.5, y0: 4.5, y1: 6, glass: true }]);
  wall(b, H.x0, H.z0, H.x0, H.z1, 0, 3.3, T, HS, [{ from: 2, to: 4.4, y0: 0, y1: 2.5 }]);
  wall(b, H.x0, H.z0, H.x0, H.z1, 3.6, 6.9, T, HS, [{ from: 6, to: 8.5, y0: 4.6, y1: 6, glass: true }]);
  wall(b, H.x0, H.z0, H.x1, H.z0, 0, 6.9, T, HS);
  wall(b, H.x0, H.z1, H.x1, H.z1, 0, 6.9, T, HS);
  // Stairs along the south wall, going up to the west (x -14 → -23.6, z 17..19.85).
  stairs(b, -13.4, 17, 'x-', 2.85, 11, 0.72, 'wood');
  box(b, H.x0, 3.3, H.z0, H.x1, 3.6, 16.8, 'wood', 'floor');
  box(b, H.x0, 3.3, 16.8, -21.3, 3.6, H.z1, 'wood', 'floor');
  box(b, H.x0, 6.9, H.z0, H.x1, 7.2, H.z1, HS, 'roof');
  b.covered.push({ x0: H.x0, z0: H.z0, x1: H.x1, z1: H.z1 });
  prop(b, 'bz_dresser', -18, 4.65, 0);
  prop(b, 'bz_stand', -19.5, 11.5, 1);
  prop(b, 'bz_military', -14, 12.2, 1, true, 3.6);
  prop(b, 'bz_chest', -22.6, 6, 1, true, 3.6);
  light(b, 'hanging', -18, 2.9, 9, 0xffb468, 1.6, 8);
  light(b, 'hanging', -18, 6.3, 11, 0xffb468, 1.4, 8);
  prop(b, 'bz_bin', -29.3, 20);
  prop(b, 'bz_crates', -25, 15, 1);
  prop(b, 'bz_barrel', -29.2, 7.5);
  prop(b, 'bz_pots', -28.8, 1.6, 1);

  // ---- The market street (x -12..12, z -23..24): fountain, stalls, cloth from roof to roof.
  box(b, -3, 0, -3, 3, 0.75, 3, 'sandstone', 'cover');
  box(b, -0.7, 0.75, -0.7, 0.7, 2.3, 0.7, 'sandstone', 'cover');
  prop(b, 'bz_stand', -9.4, -17.4, 1);
  prop(b, 'bz_stand', -9.4, -14.6, 1);
  prop(b, 'bz_stand', 9.2, -11, 1);
  prop(b, 'bz_fruit', 9.2, -8.6, 1);
  prop(b, 'bz_stand', 8.8, 9.6, 1);
  prop(b, 'bz_stand', 8.8, 12.4, 1);
  prop(b, 'bz_fruit', -9.2, 1.2, 1);
  prop(b, 'bz_stand', -9.2, 8.8, 1);
  prop(b, 'bz_sacks', 2.6, -15.4);
  prop(b, 'bz_barrels', -4.6, -18.4);
  prop(b, 'bz_crates', 5.4, 17.6);
  prop(b, 'bz_chest', 5.4, 18.7);
  prop(b, 'bz_car', -4.2, 14.4, 1);
  prop(b, 'bz_pots', 10.8, -19.2, 1);
  prop(b, 'bz_pots', -10.8, 21.6, 1);
  prop(b, 'bz_bench', 6, -2.4, 1);
  prop(b, 'bz_plant', -11, -21.8);

  // ---- East of the market: two houses with a passage between them, the covered souk (x 26..38), the back alley to B.
  block(b, 12, -16, 26, 2, 7.2, 'plaster_ochre', 'none');
  block(b, 12, 6.4, 26, 24, 6.6, 'plaster_white', 'none');
  box(b, 14, 3.4, 2, 24, 6.4, 6.4, 'plaster_rose', 'roof'); // a room across the passage
  b.covered.push({ x0: 14, z0: 2, x1: 24, z1: 6.4 });
  prop(b, 'bz_barrel', 13.6, 5.7);
  prop(b, 'bz_crates', 22.6, 2.6);
  block(b, 38, -8, X, 24, 7, 'plaster_rose', 'none');
  // Boards with gaps over the souk: the sun falls through in stripes.
  for (let z = -7.6; z < 23; z += 2.5) box(b, 26, 4.3, z, 38, 4.45, z + 1.75, 'wood', 'roof');
  for (const x of [28.9, 35.1]) box(b, x - 0.12, 4.05, -8, x + 0.12, 4.3, 24, 'wood', 'roof');
  b.covered.push({ x0: 26, z0: -8, x1: 38, z1: 24 });
  for (const z of [-7.6, 0, 8.4, 16, 23.6]) for (const x of [28.9, 35.1]) box(b, x - 0.2, 0, z - 0.2, x + 0.2, 4.05, z + 0.2, 'wood', 'wall');
  prop(b, 'bz_stand', 36.9, 4, 1);
  prop(b, 'bz_stand', 36.9, 12, 1);
  prop(b, 'bz_fruit', 27, 11.6, 1);
  prop(b, 'bz_stand', 27.1, 18.4, 1);
  prop(b, 'bz_dresser', 27.2, -3.4, 1);
  prop(b, 'bz_sacks', 32, 8.8);
  prop(b, 'bz_crates', 33.4, 19.4);
  prop(b, 'bz_barrels', 31.2, -3.4);
  light(b, 'hanging', 32, 3.6, 4, 0xffb060, 1.6, 9);
  light(b, 'hanging', 32, 3.6, 15, 0xffb060, 1.6, 9);
  // Back alley z -16..-8.
  prop(b, 'bz_car', 45.6, -10.2, 1);
  prop(b, 'bz_pots', 54.4, -9.2);
  prop(b, 'bz_bin', 27.4, -14.6);

  // ---- B: the courtyard of the caravanserai (x 24..56, z -46..-16).
  wall(b, 24, -16, X, -16, 0, 6.4, 0.8, 'bricks', [{ from: 5.6, to: 11.6, y0: 0, y1: 4.2 }, { from: 24.4, to: 27.4, y0: 0, y1: 2.9 }]);
  // North arcade, its roof a terrace nobody reaches.
  box(b, 24, 3.7, -45.5, 50, 4.2, -41.6, 'bricks', 'roof');
  b.covered.push({ x0: 24, z0: -46, x1: 50, z1: -41.6 });
  for (let x = 26.4; x < 50; x += 4.4) box(b, x - 0.35, 0, -42.3, x + 0.35, 3.7, -41.6, 'bricks', 'wall');
  // East gallery: rooms below, a walk above with stairs from the south.
  box(b, 50, 3.3, -45.5, 55.5, 3.6, -28, 'bricks', 'floor');
  b.covered.push({ x0: 50, z0: -45.5, x1: 55.5, z1: -28 });
  for (let z = -44.6; z < -28; z += 4.1) box(b, 50, 0, z - 0.35, 50.7, 3.3, z + 0.35, 'bricks', 'wall');
  box(b, 49.9, 3.6, -45.5, 50.1, 4.6, -30, 'wood', 'rail');
  stairs(b, 52.6, -18.4, 'z-', 2.9, 12, 0.8, 'bricks');
  prop(b, 'bz_military', 51.6, -40, 1, true, 3.6);
  // The well and what the caravans left.
  box(b, 37.6, 0, -34.6, 40.4, 0.95, -31.8, 'sandstone', 'cover');
  prop(b, 'bz_military', 44.6, -36.4);
  prop(b, 'bz_military', 44.6, -35.7);
  prop(b, 'bz_sacks', 34.2, -27.6, 1);
  prop(b, 'bz_crates', 43.8, -26.2, 1);
  prop(b, 'bz_chest', 42.8, -26.2, 1);
  prop(b, 'bz_barrels', 31.4, -38.6);
  prop(b, 'bz_car', 27.2, -25.6, 0);
  prop(b, 'bz_boulder', 47.4, -20.4);
  prop(b, 'bz_stand', 36.6, -44.2);
  prop(b, 'bz_dresser', 53.6, -33.4, 1);
  prop(b, 'bz_barrel', 48.6, -40);
  prop(b, 'bz_barrel', 48.4, -39);
  light(b, 'hanging', 52.8, 2.9, -36.5, 0xffb060, 1.6, 9);
  light(b, 'hanging', 37, 3.2, -43.6, 0xffb060, 1.4, 8);

  // ---- South street (z 24..34) and the attackers' yard (x -16..16, z 34..46).
  block(b, -X, 34, -16, Z, 6.4, 'plaster_rose', 'none');
  block(b, 16, 34, X, Z, 6.8, 'plaster_ochre', 'none');
  prop(b, 'bz_car', -36, 29.4, 1);
  prop(b, 'bz_sacks', -20.4, 28.4, 0);
  prop(b, 'bz_boulder', -51.4, 30.6);
  prop(b, 'bz_stand', -28.6, 33.2);
  prop(b, 'bz_crates', 14, 25.4);
  prop(b, 'bz_car', 22.8, 30.2, 0);
  prop(b, 'bz_barrels', 40.6, 27.4);
  prop(b, 'bz_rocks', 50, 31);
  prop(b, 'bz_stand', 31, 33.2);
  prop(b, 'bz_sacks', 0, 29.6);
  prop(b, 'bz_military', -7.6, 38);
  prop(b, 'bz_crates', 9, 37.8, 1);
  prop(b, 'bz_barrels', -13.6, 43.6);
  prop(b, 'bz_ladder', 14.6, 42, 1);
  prop(b, 'bz_lpg', 14.8, 38.4, 1);

  // Looks: doors, shutters, lanterns and air units on the houses (flat on the wall or above the heads).
  const on = (id: Parameters<typeof prop>[1], x: number, z: number, q: number, y = 0) => prop(b, id, x, z, q, false, y);
  for (const [x, z, q] of [[-13.88, -20.4, 1], [13.9, -27.2, 1], [-20, 34.0, 0], [-46, 34.0, 0], [24, 34.0, 0], [46, 34.0, 0], [-37, 24.02, 0], [47, 24.02, 0], [12, 15.6, 1], [12, -5.4, 1], [-44, 14, 1], [-24, -24.4, 1], [24, -20.4, 1], [38, -0.6, 1], [-30.02, 11, 1]] as const) on('bz_door', x, z, q);
  for (const [x, z, q] of [[-32, 34.05, 0], [-36, 34.05, 0], [36, 34.05, 0], [12.05, -12.6, 1], [12.05, 20.4, 1], [26, -9.8, 1], [26, 14.4, 1], [38, 8, 1], [38, 16.6, 1], [-29, -25, 1], [-29, -23.6, 1]] as const) on('bz_shutter', x, z, q);
  for (const [x, z, q, y] of [[-11.65, -11.4, 3, 2.7], [-11.65, 1, 3, 2.7], [11.7, -1.2, 1, 2.7], [11.7, 8.6, 1, 2.7], [-4.2, -22.7, 0, 2.7], [4.2, -22.7, 0, 2.7], [-16.3, 33.7, 2, 2.9], [16.3, 33.7, 2, 2.9], [29.2, -15.3, 0, 2.7], [36.2, -15.3, 0, 2.7], [-54.2, -15.3, 0, 2.7], [-47, -15.3, 0, 2.7]] as const) on('bz_lantern', x, z, q, y);
  for (const [x, z, q, y] of [[-11.8, -7, 1, 3.4], [12.22, 11, 1, 3.6], [-24.2, 12, 3, 4.6], [-30, 17.2, 1, 3.2], [25.8, 9, 3, 3.1], [-14, -34.6, 1, 3.4], [22, 33.8, 2, 3.4], [-27, 33.8, 2, 3.3], [43, -7.8, 2, 3.4]] as const) on('bz_aircon', x, z, q, y);
  for (const [x, z] of [[-10.8, -4.2], [10.8, 4.6 - 9], [-13.4, 35.6], [13.4, 35.6], [-31, -18], [30, -18]] as const) prop(b, 'bz_pot', x, z);
  for (const [x, z, q] of [[-10.9, 3.2, 0], [10.9, 16.4, 0], [7.5, 25.6, 0], [-48.6, 24.2, 0], [-33, -26.4, 0], [34.6, -22, 0], [0, 34.6, 0]] as const) prop(b, 'bz_lamp', x, z, q);

  // Cloth across the market and the squares (seen and drawn by the renderer at these places).
  for (const [x0, z0, x1, z1, y] of [[-12, -13, -2, -9, 5.2], [1, -8, 12, -4.4, 5.4], [-12, 4.6, 0, 8.6, 5.0], [0.5, 8, 12, 12, 5.3], [-12, 17.4, 12, 20.8, 5.4], [-30, 8, -24, 11.6, 4.9], [-30, 16, -24, 18.6, 5.1], [-36, 24, -30, 33.8, 5.3], [28, 24.4, 34, 33.8, 5.2], [-34, -46, -24, -41, 4.2]] as const)
    b.shades.push({ min: [x0, y, z0], max: [x1, y + 0.06, z1] });

  const row = (z: number, xs: readonly number[], yaw: number) => xs.map((x) => ({ x, z, yaw }));
  return {
    id: 'bazaar',
    bounds: { x0: -X, z0: -Z, x1: X, z1: Z },
    boxes: b.boxes,
    props: b.props,
    lights: b.lights,
    puddles: [],
    sites: [
      { id: 'A', x0: -47.6, z0: -40.6, x1: -34.4, z1: -28.4, label: { x: -41, z: -31.6 } },
      { id: 'B', x0: 32, z0: -39, x1: 46.5, z1: -26, label: { x: 39, z: -29.4 } },
    ],
    spawns: {
      defenders: [...row(-42.4, [-6, -2, 2, 6, -9], Math.PI), ...row(-39, [0, -8, 8, -4, 4], Math.PI)],
      attackers: [...row(42.6, [-6, -2, 2, 6, -10], 0), ...row(39.4, [0, -4, 4, 6.8, -11], 0)],
    },
    buyZones: { defenders: { x0: -14, z0: -Z, x1: 14, z1: -31 }, attackers: { x0: -16, z0: 34, x1: 16, z1: Z } },
    covered: b.covered,
    facades: b.facades,
    glassCount: b.glass,
    // South-west, 33 degrees up: the sun shines along the market street and lights its east side.
    sun: [-0.4774, 0.5446, 0.6895],
    shades: b.shades,
    overview: { x: 0, y: 26, z: 18 },
  };
}

export const BAZAAR: MapDef = buildBazaar();
