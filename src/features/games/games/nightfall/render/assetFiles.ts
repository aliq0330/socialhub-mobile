/* Bundled NIGHTFALL models and textures (assets/nightfall, licences in THIRD_PARTY.md). Static requires for the bundler. */

/** The four soldiers (two per team): model, colour, normal and roughness/metal pictures. */
export const SOLDIERS = {
  sentinel: {
    glb: require('../../../../../../assets/nightfall/models/soldiers/sentinel.glb') as number,
    color: require('../../../../../../assets/nightfall/models/soldiers/sentinel_c.jpg') as number,
    normal: require('../../../../../../assets/nightfall/models/soldiers/sentinel_n.jpg') as number,
    surface: require('../../../../../../assets/nightfall/models/soldiers/sentinel_m.jpg') as number,
  },
  visor: {
    glb: require('../../../../../../assets/nightfall/models/soldiers/visor.glb') as number,
    color: require('../../../../../../assets/nightfall/models/soldiers/visor_c.jpg') as number,
    normal: require('../../../../../../assets/nightfall/models/soldiers/visor_n.jpg') as number,
    surface: require('../../../../../../assets/nightfall/models/soldiers/visor_m.jpg') as number,
  },
  balaclava: {
    glb: require('../../../../../../assets/nightfall/models/soldiers/balaclava.glb') as number,
    color: require('../../../../../../assets/nightfall/models/soldiers/balaclava_c.jpg') as number,
    normal: require('../../../../../../assets/nightfall/models/soldiers/balaclava_n.jpg') as number,
    surface: require('../../../../../../assets/nightfall/models/soldiers/balaclava_m.jpg') as number,
  },
  shemagh: {
    glb: require('../../../../../../assets/nightfall/models/soldiers/shemagh.glb') as number,
    color: require('../../../../../../assets/nightfall/models/soldiers/shemagh_c.jpg') as number,
    normal: require('../../../../../../assets/nightfall/models/soldiers/shemagh_n.jpg') as number,
    surface: require('../../../../../../assets/nightfall/models/soldiers/shemagh_m.jpg') as number,
  },
};
export type SoldierId = keyof typeof SOLDIERS;

/** First-person arms per team. */
export const ARMS = {
  attackers: {
    glb: require('../../../../../../assets/nightfall/models/soldiers/arms_attackers.glb') as number,
    color: require('../../../../../../assets/nightfall/models/soldiers/arms_attackers_c.jpg') as number,
    normal: require('../../../../../../assets/nightfall/models/soldiers/arms_attackers_n.jpg') as number,
  },
  defenders: {
    glb: require('../../../../../../assets/nightfall/models/soldiers/arms_defenders.glb') as number,
    color: require('../../../../../../assets/nightfall/models/soldiers/arms_defenders_c.jpg') as number,
    normal: require('../../../../../../assets/nightfall/models/soldiers/arms_defenders_n.jpg') as number,
  },
};

/** Movements shared by the four soldiers. */
export const CLIPS_GLB = require('../../../../../../assets/nightfall/models/soldiers/clips.glb') as number;

/** Pictures drawn by tools/nightfall (baked light, sky, windows, wall marks, dirt). */
export const PICTURES = {
  lamp: require('../../../../../../assets/nightfall/textures/light_lamp.jpg') as number,
  sky: require('../../../../../../assets/nightfall/textures/light_sky.jpg') as number,
  panorama: require('../../../../../../assets/nightfall/textures/sky.jpg') as number,
  windows: require('../../../../../../assets/nightfall/textures/windows.jpg') as number,
  decals: require('../../../../../../assets/nightfall/textures/decals.jpg') as number,
  grime: require('../../../../../../assets/nightfall/textures/grime.jpg') as number,
};

export const PROP_GLB = {
  apc_wreck: require('../../../../../../assets/nightfall/models/props/apc_wreck.glb') as number,
  barrel: require('../../../../../../assets/nightfall/models/props/barrel.glb') as number,
  barrier: require('../../../../../../assets/nightfall/models/props/barrier.glb') as number,
  barrier_small: require('../../../../../../assets/nightfall/models/props/barrier_small.glb') as number,
  boxes: require('../../../../../../assets/nightfall/models/props/boxes.glb') as number,
  car_wreck: require('../../../../../../assets/nightfall/models/props/car_wreck.glb') as number,
  cone: require('../../../../../../assets/nightfall/models/props/cone.glb') as number,
  crate: require('../../../../../../assets/nightfall/models/props/crate.glb') as number,
  debris: require('../../../../../../assets/nightfall/models/props/debris.glb') as number,
  dumpster: require('../../../../../../assets/nightfall/models/props/dumpster.glb') as number,
  fence: require('../../../../../../assets/nightfall/models/props/fence.glb') as number,
  gas_tank: require('../../../../../../assets/nightfall/models/props/gas_tank.glb') as number,
  pallet: require('../../../../../../assets/nightfall/models/props/pallet.glb') as number,
  pallet_broken: require('../../../../../../assets/nightfall/models/props/pallet_broken.glb') as number,
  pipes: require('../../../../../../assets/nightfall/models/props/pipes.glb') as number,
  sandbags: require('../../../../../../assets/nightfall/models/props/sandbags.glb') as number,
  sandbags_small: require('../../../../../../assets/nightfall/models/props/sandbags_small.glb') as number,
  street_light: require('../../../../../../assets/nightfall/models/props/street_light.glb') as number,
  tires: require('../../../../../../assets/nightfall/models/props/tires.glb') as number,
  water_tower: require('../../../../../../assets/nightfall/models/props/water_tower.glb') as number,
};

export const WEAPON_GLB = {
  breacher: require('../../../../../../assets/nightfall/models/weapons/breacher.glb') as number,
  hornet: require('../../../../../../assets/nightfall/models/weapons/hornet.glb') as number,
  judge: require('../../../../../../assets/nightfall/models/weapons/judge.glb') as number,
  knife: require('../../../../../../assets/nightfall/models/weapons/knife.glb') as number,
  longbow: require('../../../../../../assets/nightfall/models/weapons/longbow.glb') as number,
  talon: require('../../../../../../assets/nightfall/models/weapons/talon.glb') as number,
  viper: require('../../../../../../assets/nightfall/models/weapons/viper.glb') as number,
  volk: require('../../../../../../assets/nightfall/models/weapons/volk.glb') as number,
};

/** [colour, normal, colour low, normal low] per surface texture set. */
export const TEXTURES = {
  asphalt: [require('../../../../../../assets/nightfall/textures/asphalt_c.jpg'), require('../../../../../../assets/nightfall/textures/asphalt_n.jpg'), require('../../../../../../assets/nightfall/textures/asphalt_c_lo.jpg'), require('../../../../../../assets/nightfall/textures/asphalt_n_lo.jpg')] as [number, number, number, number],
  brick: [require('../../../../../../assets/nightfall/textures/brick_c.jpg'), require('../../../../../../assets/nightfall/textures/brick_n.jpg'), require('../../../../../../assets/nightfall/textures/brick_c_lo.jpg'), require('../../../../../../assets/nightfall/textures/brick_n_lo.jpg')] as [number, number, number, number],
  concrete: [require('../../../../../../assets/nightfall/textures/concrete_c.jpg'), require('../../../../../../assets/nightfall/textures/concrete_n.jpg'), require('../../../../../../assets/nightfall/textures/concrete_c_lo.jpg'), require('../../../../../../assets/nightfall/textures/concrete_n_lo.jpg')] as [number, number, number, number],
  painted: [require('../../../../../../assets/nightfall/textures/painted_c.jpg'), require('../../../../../../assets/nightfall/textures/painted_n.jpg'), require('../../../../../../assets/nightfall/textures/painted_c_lo.jpg'), require('../../../../../../assets/nightfall/textures/painted_n_lo.jpg')] as [number, number, number, number],
  panel: [require('../../../../../../assets/nightfall/textures/panel_c.jpg'), require('../../../../../../assets/nightfall/textures/panel_n.jpg'), require('../../../../../../assets/nightfall/textures/panel_c_lo.jpg'), require('../../../../../../assets/nightfall/textures/panel_n_lo.jpg')] as [number, number, number, number],
  plate: [require('../../../../../../assets/nightfall/textures/plate_c.jpg'), require('../../../../../../assets/nightfall/textures/plate_n.jpg'), require('../../../../../../assets/nightfall/textures/plate_c_lo.jpg'), require('../../../../../../assets/nightfall/textures/plate_n_lo.jpg')] as [number, number, number, number],
  rust: [require('../../../../../../assets/nightfall/textures/rust_c.jpg'), require('../../../../../../assets/nightfall/textures/rust_n.jpg'), require('../../../../../../assets/nightfall/textures/rust_c_lo.jpg'), require('../../../../../../assets/nightfall/textures/rust_n_lo.jpg')] as [number, number, number, number],
  sheet: [require('../../../../../../assets/nightfall/textures/sheet_c.jpg'), require('../../../../../../assets/nightfall/textures/sheet_n.jpg'), require('../../../../../../assets/nightfall/textures/sheet_c_lo.jpg'), require('../../../../../../assets/nightfall/textures/sheet_n_lo.jpg')] as [number, number, number, number],
  tiles: [require('../../../../../../assets/nightfall/textures/tiles_c.jpg'), require('../../../../../../assets/nightfall/textures/tiles_n.jpg'), require('../../../../../../assets/nightfall/textures/tiles_c_lo.jpg'), require('../../../../../../assets/nightfall/textures/tiles_n_lo.jpg')] as [number, number, number, number],
  wood: [require('../../../../../../assets/nightfall/textures/wood_c.jpg'), require('../../../../../../assets/nightfall/textures/wood_n.jpg'), require('../../../../../../assets/nightfall/textures/wood_c_lo.jpg'), require('../../../../../../assets/nightfall/textures/wood_n_lo.jpg')] as [number, number, number, number],
};

export type TextureSet = keyof typeof TEXTURES;
