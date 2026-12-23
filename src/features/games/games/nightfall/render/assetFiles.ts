/* Bundled NIGHTFALL models and textures (assets/nightfall, licences in THIRD_PARTY.md). Names of files inside the packs
   `NIGHTFALL_PACKS` (`tools/packs.mjs`; run it after adding or changing one). */

/** The four soldiers (two per team): model, colour, normal and roughness/metal pictures. */
export const SOLDIERS = {
  sentinel: {
    glb: 'models/soldiers/sentinel.glb',
    color: 'models/soldiers/sentinel_c.jpg',
    normal: 'models/soldiers/sentinel_n.jpg',
    surface: 'models/soldiers/sentinel_m.jpg',
  },
  visor: {
    glb: 'models/soldiers/visor.glb',
    color: 'models/soldiers/visor_c.jpg',
    normal: 'models/soldiers/visor_n.jpg',
    surface: 'models/soldiers/visor_m.jpg',
  },
  balaclava: {
    glb: 'models/soldiers/balaclava.glb',
    color: 'models/soldiers/balaclava_c.jpg',
    normal: 'models/soldiers/balaclava_n.jpg',
    surface: 'models/soldiers/balaclava_m.jpg',
  },
  shemagh: {
    glb: 'models/soldiers/shemagh.glb',
    color: 'models/soldiers/shemagh_c.jpg',
    normal: 'models/soldiers/shemagh_n.jpg',
    surface: 'models/soldiers/shemagh_m.jpg',
  },
};
export type SoldierId = keyof typeof SOLDIERS;

/** First-person arms per team. */
export const ARMS = {
  attackers: {
    glb: 'models/soldiers/arms_attackers.glb',
    color: 'models/soldiers/arms_attackers_c.jpg',
    normal: 'models/soldiers/arms_attackers_n.jpg',
  },
  defenders: {
    glb: 'models/soldiers/arms_defenders.glb',
    color: 'models/soldiers/arms_defenders_c.jpg',
    normal: 'models/soldiers/arms_defenders_n.jpg',
  },
};

/** Movements shared by the four soldiers. */
export const CLIPS_GLB = 'models/soldiers/clips.glb';

/** Pictures drawn by tools/nightfall (baked light, sky, windows, wall marks, dirt). */
export const PICTURES = {
  lamp: 'textures/light_lamp.jpg',
  sky: 'textures/light_sky.jpg',
  panorama: 'textures/sky.jpg',
  windows: 'textures/windows.jpg',
  decals: 'textures/decals.jpg',
  grime: 'textures/grime.jpg',
};

export const PROP_GLB = {
  apc_wreck: 'models/props/apc_wreck.glb',
  barrel: 'models/props/barrel.glb',
  barrier: 'models/props/barrier.glb',
  barrier_small: 'models/props/barrier_small.glb',
  boxes: 'models/props/boxes.glb',
  car_wreck: 'models/props/car_wreck.glb',
  cone: 'models/props/cone.glb',
  crate: 'models/props/crate.glb',
  debris: 'models/props/debris.glb',
  dumpster: 'models/props/dumpster.glb',
  fence: 'models/props/fence.glb',
  gas_tank: 'models/props/gas_tank.glb',
  pallet: 'models/props/pallet.glb',
  pallet_broken: 'models/props/pallet_broken.glb',
  pipes: 'models/props/pipes.glb',
  sandbags: 'models/props/sandbags.glb',
  sandbags_small: 'models/props/sandbags_small.glb',
  street_light: 'models/props/street_light.glb',
  tires: 'models/props/tires.glb',
  water_tower: 'models/props/water_tower.glb',
};

export const WEAPON_GLB = {
  breacher: 'models/weapons/breacher.glb',
  hornet: 'models/weapons/hornet.glb',
  judge: 'models/weapons/judge.glb',
  knife: 'models/weapons/knife.glb',
  longbow: 'models/weapons/longbow.glb',
  talon: 'models/weapons/talon.glb',
  viper: 'models/weapons/viper.glb',
  volk: 'models/weapons/volk.glb',
};

/** [colour, normal, colour low] per surface texture set (the first ones also have a low normal picture, unused). */
export const TEXTURES = {
  asphalt: ['textures/asphalt_c.jpg', 'textures/asphalt_n.jpg', 'textures/asphalt_c_lo.jpg', 'textures/asphalt_n_lo.jpg'] as [string, string, string, string],
  brick: ['textures/brick_c.jpg', 'textures/brick_n.jpg', 'textures/brick_c_lo.jpg', 'textures/brick_n_lo.jpg'] as [string, string, string, string],
  concrete: ['textures/concrete_c.jpg', 'textures/concrete_n.jpg', 'textures/concrete_c_lo.jpg', 'textures/concrete_n_lo.jpg'] as [string, string, string, string],
  painted: ['textures/painted_c.jpg', 'textures/painted_n.jpg', 'textures/painted_c_lo.jpg', 'textures/painted_n_lo.jpg'] as [string, string, string, string],
  panel: ['textures/panel_c.jpg', 'textures/panel_n.jpg', 'textures/panel_c_lo.jpg', 'textures/panel_n_lo.jpg'] as [string, string, string, string],
  plate: ['textures/plate_c.jpg', 'textures/plate_n.jpg', 'textures/plate_c_lo.jpg', 'textures/plate_n_lo.jpg'] as [string, string, string, string],
  rust: ['textures/rust_c.jpg', 'textures/rust_n.jpg', 'textures/rust_c_lo.jpg', 'textures/rust_n_lo.jpg'] as [string, string, string, string],
  sheet: ['textures/sheet_c.jpg', 'textures/sheet_n.jpg', 'textures/sheet_c_lo.jpg', 'textures/sheet_n_lo.jpg'] as [string, string, string, string],
  tiles: ['textures/tiles_c.jpg', 'textures/tiles_n.jpg', 'textures/tiles_c_lo.jpg', 'textures/tiles_n_lo.jpg'] as [string, string, string, string],
  wood: ['textures/wood_c.jpg', 'textures/wood_n.jpg', 'textures/wood_c_lo.jpg', 'textures/wood_n_lo.jpg'] as [string, string, string, string],
  bricks: ['maps/bazaar/bricks_c.jpg', 'maps/bazaar/bricks_n.jpg', 'maps/bazaar/bricks_c_lo.jpg'] as [string, string, string],
  cobble: ['maps/bazaar/cobble_c.jpg', 'maps/bazaar/cobble_n.jpg', 'maps/bazaar/cobble_c_lo.jpg'] as [string, string, string],
  plaster: ['maps/bazaar/plaster_c.jpg', 'maps/bazaar/plaster_n.jpg', 'maps/bazaar/plaster_c_lo.jpg'] as [string, string, string],
  sand: ['maps/bazaar/sand_c.jpg', 'maps/bazaar/sand_n.jpg', 'maps/bazaar/sand_c_lo.jpg'] as [string, string, string],
  sandstone: ['maps/bazaar/sandstone_c.jpg', 'maps/bazaar/sandstone_n.jpg', 'maps/bazaar/sandstone_c_lo.jpg'] as [string, string, string],
  worn: ['maps/bazaar/worn_c.jpg', 'maps/bazaar/worn_n.jpg', 'maps/bazaar/worn_c_lo.jpg'] as [string, string, string],
  profile: ['maps/glacier/profile_c.jpg', 'maps/glacier/profile_n.jpg', 'maps/glacier/profile_c_lo.jpg'] as [string, string, string],
  rock: ['maps/glacier/rock_c.jpg', 'maps/glacier/rock_n.jpg', 'maps/glacier/rock_c_lo.jpg'] as [string, string, string],
  snow: ['maps/glacier/snow_c.jpg', 'maps/glacier/snow_n.jpg', 'maps/glacier/snow_c_lo.jpg'] as [string, string, string],
  track: ['maps/glacier/track_c.jpg', 'maps/glacier/track_n.jpg', 'maps/glacier/track_c_lo.jpg'] as [string, string, string],
};

export type TextureSet = keyof typeof TEXTURES;

/** Light, sky, trees and the models (one file, one pair of pictures: `surface` = way it faces in R and G, roughness in B) of the later maps. */
export const MAP_FILES = {
  bazaar: {
    lamp: 'maps/bazaar/light_lamp.jpg',
    sky: 'maps/bazaar/light_sky.jpg',
    panorama: 'maps/bazaar/sky.jpg',
    trees: 'maps/bazaar/trees.jpg',
    props: { glb: 'maps/bazaar/props.glb', color: 'maps/bazaar/props_c.jpg', surface: 'maps/bazaar/props_n.jpg', colorLow: 'maps/bazaar/props_c_lo.jpg', surfaceLow: 'maps/bazaar/props_n_lo.jpg' },
  },
  glacier: {
    lamp: 'maps/glacier/light_lamp.jpg',
    sky: 'maps/glacier/light_sky.jpg',
    panorama: 'maps/glacier/sky.jpg',
    trees: 'maps/glacier/trees.jpg',
    props: { glb: 'maps/glacier/props.glb', color: 'maps/glacier/props_c.jpg', surface: 'maps/glacier/props_n.jpg', colorLow: 'maps/glacier/props_c_lo.jpg', surfaceLow: 'maps/glacier/props_n_lo.jpg' },
  },
};
