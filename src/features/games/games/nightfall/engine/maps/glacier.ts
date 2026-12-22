import type { MapDef, SurfaceId } from '../mapKit.ts';
import { block, box, container, light, newBuilder, prop, stairs, wall } from '../mapKit.ts';

/**
 * "Glacier Base": a research station in the snow on a clear, cold morning. 112 x 92 m. The road runs through the middle; A is the radar
 * yard in the north-west, B the hangar in the north-east. The laboratory west of the road has a roof one can fight from; an ice tunnel
 * under the generator hall joins the south road, the middle and the square in front of the hangar.
 */
const CEIL = -0.6;
const DEEP = -3.3;

function buildGlacier(): MapDef {
  const b = newBuilder();
  const X = 56;
  const Z = 46;

  // ---- Ground: snow (4 m slab) with the ice tunnel cut out of it, trodden track on the road.
  const ground = (x0: number, z0: number, x1: number, z1: number, s: SurfaceId, y0 = -4) => box(b, x0, y0, z0, x1, 0, z1, s, 'ground');
  ground(-X, -Z, 22, -28, 'snow');
  ground(22, -Z, X, -18, 'concrete');
  ground(-X, -28, -7, -14.5, 'snow');
  ground(-7, -28, 7, -14.5, 'track');
  ground(7, -28, 22, -18, 'snow');
  ground(7, -18, 22, -14.5, 'snow');
  ground(22, -18, X, -14.5, 'track');
  ground(-X, -14.5, -32, 24.5, 'snow');
  ground(-32, -14.5, -12, 8, 'concrete');
  ground(-32, 8, -12, 24.5, 'snow');
  ground(-12, -14.5, -7, 24.5, 'snow');
  ground(-7, -14.5, 5.5, 24.5, 'track');
  ground(5.5, -14.5, 22, 3, 'track');
  ground(5.5, 7, 22, 24.5, 'track');
  ground(26, -14.5, X, 24.5, 'snow');
  ground(-X, 24.5, X, 31, 'track');
  ground(-X, 31, X, Z, 'snow');
  // The tunnel: north-south under the hall (x 22..26), a branch to the road (z 3..7).
  ground(22, -9, 26, 19, 'ice', CEIL);
  ground(11, 3, 22, 7, 'ice', CEIL);
  box(b, 22, -5, -14.5, 26, DEEP, 24.5, 'ice', 'floor');
  box(b, 5.5, -5, 3, 22, DEEP, 7, 'ice', 'floor');
  stairs(b, 22, -9, 'z-', 4, 10, 0.55, 'concrete', DEEP);
  stairs(b, 22, 19, 'z+', 4, 10, 0.55, 'concrete', DEEP);
  stairs(b, 11, 3, 'x-', 4, 10, 0.55, 'concrete', DEEP);
  for (const [x0, z0, x1, z1] of [[21.8, -14.5, 22, -8], [26, -14.5, 26.2, -8], [21.8, 18, 22, 24.5], [26, 18, 26.2, 24.5], [5.5, 2.8, 12, 3], [5.5, 7, 12, 7.2]] as const) box(b, x0, 0, z0, x1, 1, z1, 'plate', 'rail');
  // Ice left standing in the tunnel.
  box(b, 22, DEEP, 9.4, 23.3, CEIL, 11.4, 'ice', 'wall');
  box(b, 24.9, DEEP, -3.6, 26, CEIL, -1.4, 'ice', 'wall');
  prop(b, 'gl_crates', 25.2, 14, 0, true, DEEP);
  prop(b, 'gl_barrel', 22.5, 1.6, 0, true, DEEP);
  light(b, 'wall', 22.3, -1.3, -5, 0x9fd4ff, 1.8, 9);
  light(b, 'wall', 25.7, -1.3, 5, 0x9fd4ff, 2.0, 10);
  light(b, 'wall', 22.3, -1.3, 14.6, 0x9fd4ff, 1.8, 9);
  light(b, 'wall', 14, -1.3, 3.3, 0x9fd4ff, 1.6, 8, 1);

  // ---- The fence around the station: concrete, low enough to see the mountains.
  wall(b, -X, -Z, X, -Z, 0, 4.2, 1, 'concrete');
  wall(b, -X, Z, X, Z, 0, 4.2, 1, 'concrete');
  wall(b, -X, -Z, -X, Z, 0, 4.2, 1, 'concrete');
  wall(b, X, -Z, X, Z, 0, 4.2, 1, 'concrete');

  // ---- North: headquarters yard (x -14..14, z -46..-28), its passages and the gate to the road.
  block(b, -24, -Z, -14, -38, 5.4, 'profile_orange', 'office');
  block(b, -24, -31, -10, -14.5, 6.2, 'profile_white', 'office');
  block(b, 14, -Z, 22, -39.4, 5.6, 'profile_orange', 'office');
  block(b, 10, -33, 22, -18, 6.8, 'profile_dark', 'factory');
  wall(b, -10, -28, 10, -28, 0, 2.8, 0.5, 'concrete', [{ from: 5.4, to: 14.6, y0: 0, y1: 2.8 }]);
  prop(b, 'gl_jersey', -1.6, -31.4);
  prop(b, 'gl_crates', -8.4, -36.4);
  prop(b, 'gl_barrels', 11.8, -36.6);
  prop(b, 'gl_generator', -12.6, -32.4, 1);
  prop(b, 'gl_utility', 13.6, -43.8, 1);
  prop(b, 'gl_chest', 9.6, -44.8);
  prop(b, 'gl_flood', -12.6, -44.4);
  prop(b, 'gl_flood', 12.6, -34);
  prop(b, 'gl_crates', -18.6, -36.8, 1);
  prop(b, 'gl_barrels', -20.8, -32);
  prop(b, 'gl_boxes', 17.8, -34);
  prop(b, 'gl_gas', 20, -38.6);
  light(b, 'flood', -12.6, 2.4, -44.2, 0xfff0d0, 1.2, 12);
  light(b, 'flood', 12.6, 2.4, -34, 0xfff0d0, 1.2, 12);

  // ---- A: the radar yard (x -56..-24, z -46..-14.5).
  block(b, -44, -37.4, -38, -31.4, 3.2, 'concrete', 'none'); // the radar's foot, the dome stands on it
  container(b, -50.5, -44, 'x', true, 0, 'profile_orange');
  container(b, -50.5, -44, 'x', false, 2.6, 'profile_white');
  container(b, -33.4, -42.4, 'z', false, 0, 'profile_blue');
  container(b, -54.2, -29.6, 'z', true, 0, 'container_grey');
  container(b, -35.8, -23.6, 'x', false, 0, 'profile_orange');
  container(b, -47.8, -23.2, 'x', false, 0, 'profile_blue');
  prop(b, 'gl_jersey', -41, -27.4);
  prop(b, 'gl_jersey', -48.4, -36, 1);
  prop(b, 'gl_crates', -35.4, -32.2, 1);
  prop(b, 'gl_barrels', -45.6, -39.4);
  prop(b, 'gl_generator', -36.2, -38.4);
  prop(b, 'gl_utility', -44.9, -34.6, 1);
  prop(b, 'gl_utility_small', -37.4, -30.8);
  prop(b, 'gl_rock', -28, -26.6);
  prop(b, 'gl_rock_big', -31.6, -18.4, 1);
  prop(b, 'gl_flood', -34.4, -36.6);
  prop(b, 'gl_truck', -31.8, -39.6);
  light(b, 'flood', -34.4, 2.4, -36.6, 0xfff0d0, 1.2, 12);
  light(b, 'wall', -41, 2.6, -31.1, 0xffc890, 1.4, 9);

  // ---- The laboratory (x -32..-12, z -14.5..8): two rooms and a corridor, a roof with stairs from the radar yard.
  const L = { x0: -32, z0: -11.6, x1: -12, z1: 8 };
  const T = 0.3;
  const LS: SurfaceId = 'profile_white';
  wall(b, L.x0, L.z0, L.x1, L.z0, 0, 3.5, T, LS, [{ from: 14.4, to: 17, y0: 0, y1: 2.5 }, { from: 5, to: 8.4, y0: 1.2, y1: 2.4, glass: true }]);
  wall(b, L.x1, L.z0, L.x1, L.z1, 0, 3.5, T, LS, [{ from: 9, to: 11.6, y0: 0, y1: 2.5 }, { from: 2.4, to: 6.4, y0: 1.2, y1: 2.4, glass: true }, { from: 14, to: 18, y0: 1.2, y1: 2.4, glass: true }]);
  wall(b, L.x0, L.z1, L.x1, L.z1, 0, 3.5, T, LS, [{ from: 9.2, to: 11.8, y0: 0, y1: 2.5 }]);
  wall(b, L.x0, L.z0, L.x0, L.z1, 0, 3.5, T, LS);
  wall(b, -24.6, L.z0, -24.6, -1.4, 0, 3.5, 0.24, LS);
  wall(b, -24.6, 1.2, -24.6, L.z1, 0, 3.5, 0.24, LS);
  wall(b, -20.4, -1.4, L.x1, -1.4, 0, 3.5, 0.24, LS, [{ from: 4.4, to: 6.8, y0: 0, y1: 2.5 }]);
  box(b, L.x0 - 0.15, 3.5, L.z0 - 0.15, L.x1 + 0.15, 3.9, L.z1 + 0.15, 'concrete', 'roof');
  b.covered.push({ x0: L.x0, z0: L.z0, x1: L.x1, z1: L.z1 });
  stairs(b, -32, -14.5, 'x+', 2.7, 12, 0.74, 'plate');
  box(b, -23.12, 3.6, -14.5, -20.4, 3.9, -11.8, 'plate', 'floor');
  box(b, -20.6, 3.9, -14.5, -20.4, 4.9, -11.8, 'plate', 'rail');
  // Low walls on the roof, an air plant and boxes as cover.
  wall(b, L.x0, L.z0, -24, L.z0, 3.9, 4.8, T, 'concrete');
  wall(b, -20.4, L.z0, L.x1, L.z0, 3.9, 4.8, T, 'concrete');
  wall(b, L.x1, L.z0, L.x1, L.z1, 3.9, 4.8, T, 'concrete', [{ from: 12, to: 14, y0: 3.9, y1: 4.8 }]);
  wall(b, L.x0, L.z1, L.x1, L.z1, 3.9, 4.8, T, 'concrete');
  wall(b, L.x0, L.z0, L.x0, L.z1, 3.9, 4.8, T, 'concrete');
  box(b, -21, 3.9, -4, -17.4, 5.5, -1.6, 'profile_dark', 'cover');
  prop(b, 'gl_utility', -26, 3.6, 1, true, 3.9);
  prop(b, 'gl_crates', -15.4, 4.4, 0, true, 3.9);
  // Inside: benches, racks, the radio.
  box(b, -31.4, 0, -6, -30.4, 0.95, 3, 'plate', 'cover');
  box(b, -18, 0, 2.6, -14.6, 0.95, 3.6, 'plate', 'cover');
  prop(b, 'gl_rack', -28.4, -11.1);
  prop(b, 'gl_rack', -25.2, 5.4, 1);
  prop(b, 'gl_radio', -29, 7.4);
  prop(b, 'gl_rack', -20, -7, 1);
  prop(b, 'gl_boxes', -13.4, -9.8, 1);
  prop(b, 'gl_chest', -16.6, 7.4);
  prop(b, 'gl_barrels', -27.6, -4.4);
  light(b, 'hanging', -28.4, 3.1, -4, 0xe8f2ff, 1.8, 10);
  light(b, 'hanging', -28.4, 3.1, 4.4, 0xe8f2ff, 1.6, 9, 1);
  light(b, 'hanging', -17, 3.1, -6.6, 0xe8f2ff, 1.8, 10);
  light(b, 'hanging', -17, 3.1, 3.2, 0xe8f2ff, 1.8, 10);

  // ---- West: the snow lane (x -56..-44) beside the rock, the stores south of the laboratory with a cut between them.
  block(b, -44, -14.5, -32, 24.5, 6.4, 'rock', 'none');
  block(b, -32, 8.15, -24.4, 24.5, 4.8, 'profile_orange', 'office');
  block(b, -18.6, 8.15, -12, 24.5, 5, 'profile_blue', 'office');
  prop(b, 'gl_rock_wall', -45.4, -4, 1);
  prop(b, 'gl_rock_wall', -45.4, 16, 3);
  prop(b, 'gl_rock_big', -53.8, 3.4);
  prop(b, 'gl_rock', -50.6, 5.4, 1);
  prop(b, 'gl_crates', -54.4, -9.4);
  prop(b, 'gl_jersey_high', -49.4, -11.6);
  prop(b, 'gl_barrels', -46.4, 8.4);
  prop(b, 'gl_car', -52.6, 17.6, 0);
  prop(b, 'gl_gas', -23.6, 11.8);
  prop(b, 'gl_boxes', -19.4, 19.4, 1);

  // ---- The road (x -12..12, z -28..24.5).
  prop(b, 'gl_car', -4.6, -20.4, 0);
  prop(b, 'gl_jersey', 4, -14.6);
  prop(b, 'gl_jersey', -8, -6, 1);
  prop(b, 'gl_barrels', 9.8, -12.4);
  container(b, 1.6, -4.6, 'x', false, 0, 'profile_orange');
  prop(b, 'gl_crates', -2.8, -4.8);
  prop(b, 'gl_jersey_high', 2.2, 1.6, 1);
  prop(b, 'gl_generator', -10.6, 4.8, 1);
  prop(b, 'gl_car', -5, 13.4, 1);
  prop(b, 'gl_jersey', 6.6, 12.2);
  prop(b, 'gl_boxes', 10.8, 16.2, 1);
  prop(b, 'gl_flood', -10.8, 20.6);
  prop(b, 'gl_rock', 9.4, -23.4);
  light(b, 'flood', -10.8, 2.4, 20.6, 0xfff0d0, 1.2, 12);

  // ---- East: the generator hall over the tunnel, the square in front of the hangar, the fuel lane (x 38..56).
  block(b, 12, -8, 38, 18, 7, 'profile_white', 'factory');
  prop(b, 'gl_jersey', 16.6, -13.6, 1);
  prop(b, 'gl_crates', 30, -11.4);
  prop(b, 'gl_barrels', 29, -16.4);
  prop(b, 'gl_car', 48.6, -11.6, 1);
  box(b, 41, 0, 0, 44.2, 2.7, 8.4, 'profile_dark', 'cover'); // fuel tanks in their case
  prop(b, 'gl_gas', 46, 1.4);
  prop(b, 'gl_jersey', 52.4, 5.6);
  prop(b, 'gl_barrels', 40.4, 13.4);
  prop(b, 'gl_rock_big', 53.6, 16.4);
  prop(b, 'gl_jerry', 44.9, 7);
  prop(b, 'gl_utility', 39, -3.4, 1);

  // ---- B: the hangar (x 22..56, z -46..-18).
  const HH = 9;
  const HS: SurfaceId = 'profile_blue';
  wall(b, 22, -Z, X, -Z, 0, HH, 0.4, HS);
  wall(b, 22, -18, X, -18, 0, HH, 0.4, HS, [
    { from: 2.6, to: 5.2, y0: 0, y1: 2.6 },
    { from: 7, to: 12, y0: 5.6, y1: 7.6, glass: true },
    { from: 14, to: 23.4, y0: 0, y1: 5.4 },
    { from: 26, to: 32, y0: 5.6, y1: 7.6, glass: true },
  ]);
  wall(b, 22, -Z, 22, -18, 0, HH, 0.4, HS, [{ from: 7.4, to: 11.6, y0: 0, y1: 3.2 }]);
  wall(b, X, -Z, X, -18, 0, HH, 0.4, HS);
  // The roof has two long skylights.
  for (const [x0, x1] of [[22, 30], [32.4, 45], [47.4, X]] as const) box(b, x0, HH, -Z, x1, HH + 0.4, -18, 'profile_dark', 'roof');
  for (const x of [30, 45]) {
    box(b, x, HH, -Z, x + 2.4, HH + 0.4, -42, 'profile_dark', 'roof');
    box(b, x, HH, -22, x + 2.4, HH + 0.4, -18, 'profile_dark', 'roof');
  }
  b.covered.push({ x0: 22, z0: -Z, x1: X, z1: -18 });
  // Walk along the north wall, stairs along the east wall.
  box(b, 29, 3.3, -45.8, 55.8, 3.6, -41.4, 'plate', 'floor');
  box(b, 29, 3.6, -41.5, 52.4, 4.6, -41.3, 'plate', 'rail');
  box(b, 28.9, 3.6, -45.8, 29.1, 4.6, -41.4, 'plate', 'rail');
  stairs(b, 52.6, -31.8, 'z-', 3.2, 12, 0.8, 'plate');
  for (const x of [30, 36.6, 43.2, 49.8]) box(b, x - 0.2, 0, -41.8, x + 0.2, 3.3, -41.4, 'plate', 'wall');
  container(b, 27.6, -25, 'z', false, 0, 'profile_orange');
  container(b, 27.6, -25, 'z', false, 2.6, 'container_grey');
  container(b, 49.4, -24.4, 'x', false, 0, 'container_green');
  prop(b, 'gl_crates', 33.6, -36.6);
  prop(b, 'gl_crates', 34.8, -36.6);
  prop(b, 'gl_car', 41.4, -32, 1);
  prop(b, 'gl_compressor', 47.6, -34.6);
  prop(b, 'gl_barrels', 32.6, -28.4);
  prop(b, 'gl_chest', 45, -27.2, 1);
  prop(b, 'gl_boxes', 38.6, -26);
  prop(b, 'gl_rack', 54.9, -24, 1);
  prop(b, 'gl_rack', 54.9, -22.8, 1);
  prop(b, 'gl_generator', 25.2, -42.6, 1);
  prop(b, 'gl_gas', 47, -44);
  prop(b, 'gl_truck', 24.4, -31.4);
  prop(b, 'gl_crates', 40, -43.6, 1, true, 3.6);
  for (const [x, z] of [[33.6, -33], [43.4, -33], [38, -24]] as const) light(b, 'hanging', x, 7.4, z, 0xffe6c0, 2.4, 15);
  light(b, 'wall', 40, 2.6, -45.5, 0xffc890, 1.4, 9);

  // ---- South: the road along the fence (z 24.5..31) and the landing pad (x -18..18, z 31..46).
  block(b, -X, 31, -18, Z, 5.6, 'profile_dark', 'factory');
  block(b, 18, 31, 40, Z, 5.2, 'profile_orange', 'office');
  block(b, 40, 31, X, Z, 6.8, 'rock', 'none');
  prop(b, 'gl_jersey', -30, 27.6, 1);
  prop(b, 'gl_crates', -20, 26, 1);
  prop(b, 'gl_rock_big', -47.6, 29);
  prop(b, 'gl_car', 33, 28.6, 1);
  prop(b, 'gl_jersey', 17.4, 27.2, 1);
  prop(b, 'gl_barrels', 44.6, 28.6);
  prop(b, 'gl_rock_wall', 52.6, 29, 2);
  prop(b, 'gl_jersey', 0, 28.2);
  prop(b, 'gl_crates', -14.8, 34.8);
  prop(b, 'gl_barrels', 15.6, 35.2);
  prop(b, 'gl_flood', -16.4, 44);
  prop(b, 'gl_flood', 16.4, 44);
  prop(b, 'gl_jerry', 16.8, 38.6);
  light(b, 'flood', -16.4, 2.4, 44, 0xfff0d0, 1.2, 12);
  light(b, 'flood', 16.4, 2.4, 44, 0xfff0d0, 1.2, 12);

  // Looks: lamps and boxes on the walls.
  const on = (id: Parameters<typeof prop>[1], x: number, z: number, q: number, y = 0) => prop(b, id, x, z, q, false, y);
  for (const [x, z, q, y] of [[-23, -31.1, 2, 2.6], [-9.9, -24, 1, 2.6], [9.9, -28.8, 3, 2.6], [-11.74, -0.6, 1, 2.7], [-14.8, -11.85, 2, 2.7], [11.9, -2, 3, 2.7], [11.9, 10, 3, 2.7], [38.1, 3, 1, 2.7], [21.7, -36.3, 3, 3.3], [34.8, -17.7, 0, 5.5], [46.8, -17.7, 0, 5.5], [-21.5, 8.26, 0, 2.6]] as const) on('gl_security', x, z, q, y);
  for (const [x, z, q, y] of [[-9.85, -18.4, 1, 1.1], [11.85, 5.4 + 3.6, 3, 1.1], [-31.6, -12.0, 0, 1.2], [38.15, -6, 1, 1.1], [30, -17.7, 0, 1.2], [17.2, 30.9, 2, 1.1], [-24, 8.3, 0, 1.2]] as const) on('gl_power', x, z, q, y);
  on('gl_trash', 13.2, -41, 0);
  on('gl_trash', -11.2, 22.6, 0);
  on('gl_trash', 37, 25, 0);

  const row = (z: number, xs: readonly number[], yaw: number) => xs.map((x) => ({ x, z, yaw }));
  return {
    id: 'glacier',
    bounds: { x0: -X, z0: -Z, x1: X, z1: Z },
    boxes: b.boxes,
    props: b.props,
    lights: b.lights,
    puddles: [],
    sites: [
      { id: 'A', x0: -47.4, z0: -40.6, x1: -34.6, z1: -28.4, label: { x: -41, z: -29.6 } },
      { id: 'B', x0: 32, z0: -38.6, x1: 46.4, z1: -26, label: { x: 37.4, z: -29.4 } },
    ],
    spawns: {
      defenders: [...row(-42.4, [-6, -2, 2, 6, -9.4], Math.PI), ...row(-39.4, [0, -7, 7.6, -4, 4], Math.PI)],
      attackers: [...row(42.4, [-6, -2, 2, 6, -10], 0), ...row(38.8, [0, -4, 4, 8, -8], 0)],
    },
    buyZones: { defenders: { x0: -14, z0: -Z, x1: 14, z1: -31.8 }, attackers: { x0: -18, z0: 32, x1: 18, z1: Z } },
    covered: b.covered,
    facades: b.facades,
    glassCount: b.glass,
    // South-east, 24 degrees up: a low morning sun, long blue shadows.
    sun: [0.5649, 0.4067, 0.7179],
    shades: b.shades,
    overview: { x: 0, y: 26, z: 18 },
  };
}

export const GLACIER: MapDef = buildGlacier();
