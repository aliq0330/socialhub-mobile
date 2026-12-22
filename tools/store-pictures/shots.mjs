/**
 * Where the camera stands for each counter of the stores with 3D goods. `pos`, `at` and `fov` are in the units of the game's own scene
 * (games/<id>/view/scene.ts). `back` = so many scenes before the last one drawn (Okey draws the table, then the rack); `tap` = a
 * button of the game pressed first (the dice must lie on the board); `wait` = seconds until the picture is worth taking;
 * `near` = the camera stands beside something that moves (`turned`: seen from its own axes); `drag` = a finger on the picture first (the cue
 * appears while aiming); `light` = more or less exposure.
 */
export const SHOTS = {
  chess_board: { pos: [5.2, 6.4, 8.6], at: [0, -0.2, 0.5], fov: 30 },
  chess_pieces: { pos: [2.9, 1.9, 7.4], at: [0.35, 0.72, 3.3], fov: 24 },
  chess_table: { pos: [8.4, 4.2, 9.4], at: [3.2, -0.6, 3.6], fov: 32 },
  backgammon_board: { pos: [-4.4, 9.4, 12.4], at: [0, -0.4, 0.7], fov: 38 },
  backgammon_men: { pos: [-7.2, 4.2, 8.6], at: [-5.4, 0, 2.6], fov: 30 },
  backgammon_dice: { pos: [-3.2, 4.4, 4.4], at: [-4, 0.2, -0.7], fov: 30, tap: /^Zar/, wait: 6 },
  backgammon_table: { pos: [12, 5.5, 14], at: [6, -0.8, 6], fov: 34 },
  ludo_board: { pos: [5.5, 11.5, 12], at: [0, 0.3, 0.3], fov: 38 },
  ludo_pawn: { pos: [-4.2, 2.6, 8.8], at: [-4.2, 0.95, 4.1], fov: 24 },
  ludo_dice: { pos: [1.8, 4.6, 14], at: [0, 0.7, 8.2], fov: 32, tap: /^Zar/, wait: 6 },
  ludo_table: { pos: [11, 5, 12.5], at: [5.4, 0.1, 5.4], fov: 34 },
  hockey_table: { pos: [1.35, 1.95, 1.75], at: [0, 0.76, 0.05], fov: 42 },
  hockey_color: { pos: [0.24, 1.06, 1.2], at: [0, 0.83, 0.66], fov: 26 },
  hockey_mallet: { pos: [0.24, 1.06, 1.2], at: [0, 0.83, 0.66], fov: 26 },
  headball_head: { pos: [-1.9, 1.35, 4.2], at: [-2.5, 1.0, 0.2], fov: 26 },
  headball_shirt: { pos: [-1.6, 0.75, 1.9], at: [-2.45, 0.52, 0.2], fov: 34 },
  headball_stadium: { pos: [-3.5, 2.8, 11], at: [0, 2.2, -3], fov: 44 },
  hoops_court: { pos: [2.6, 2.1, 7.4], at: [0, 1.9, 0], fov: 46 },
  hoops_ball: { near: 'my-ball', pos: [0.32, 0.18, 0.62], at: [0, 0, 0], fov: 38 },
  hoops_net: { pos: [0.75, 2.15, 1.9], at: [0, 2.9, 0], fov: 34 },
  pool_cloth: { pos: [-1.7, 1.45, 1.5], at: [0, -0.05, 0.02], fov: 42 },
  pool_wood: { pos: [-1.95, 0.55, 1.2], at: [-1.1, -0.02, 0.55], fov: 34 },
  pool_cue: { near: 'cue', turned: true, pos: [0.42, 0.42, 0.18], at: [0, -0.02, -0.42], fov: 44, drag: true },
  golf_time: { near: 5, pos: [1.4, 3.6, 3.4], at: [0, 0, -2.4], fov: 46 },
  golf_wall: { near: 5, pos: [1.5, 0.95, 1.5], at: [-0.1, -0.05, -0.55], fov: 40 },
  golf_ball: { near: 5, pos: [0.34, 0.3, 0.8], at: [0, 0.01, 0], fov: 24 },
  korebe_band: { near: 'blindfold', turned: true, pos: [0.5, 1.62, 1.35], at: [0, 1.38, 0], fov: 30 },
  korebe_ring: { near: 'seat0', pos: [-0.9, 1.8, 2.2], at: [0, 0.4, 0], fov: 38 },
  korebe_lantern: { pos: [0.9, 2.35, 1.5], at: [1.75, 2.95, -1.15], fov: 36 },
  okey_cloth: { back: 1, pos: [0.42, 1.36, 0.6], at: [0.02, 0.93, -0.04], fov: 50, light: 1.4 },
  okey_rack: { pos: [0.03, 0.2, 0.4], at: [0.0, 0.03, 0], fov: 49 },
  okey_tile: { back: 1, pos: [0.24, 1.16, 0.3], at: [0.015, 0.965, 0], fov: 25, light: 1.6 },
  nightfall_weapon: { pos: [1.2, 0.5, 0.42], at: [0, 0.29, 0], fov: 31 },
  racing_wheels: { pos: [2.9, 0.75, 3.1], at: [0.75, 0.4, 1.15], fov: 28 },
  racing_livery: { pos: [3.7, 1.55, 4.3], at: [0, 0.5, 0], fov: 30 },
  racing_neon: { pos: [4.2, 1.2, 4.1], at: [0, 0.35, 0], fov: 34 },
  racing_vehicle: { pos: [3.7, 1.55, 4.3], at: [0, 0.5, 0], fov: 30 },
  racing_paint: { pos: [3.7, 1.55, 4.3], at: [0, 0.5, 0], fov: 30 },
  subway_suit: { near: 'Maglev', turned: true, pos: [-0.7, 1.7, 2.8], at: [0, 1.12, 0], fov: 38, wait: 6 },
  subway_jet: { near: 'Maglev', turned: true, pos: [-2.5, 1.5, 2.1], at: [0, 0.5, 0.7], fov: 42, wait: 6 },
};
