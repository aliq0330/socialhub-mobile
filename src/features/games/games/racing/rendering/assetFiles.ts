import type { EnvironmentKind } from '../engine/tracks';

/**
 * The files of SocialHub Racing (cars, scenery, skies). Built by `tools/racing/` from licensed models; sources and licences:
 * `assets/racing/THIRD_PARTY.md`. Names in `assets/racing`, as the packs list them
 * (`RACING_PACKS`; after a change run `node tools/packs.mjs`). Only what a race needs is loaded (`assets.ts`).
 */
export interface CarFiles {
  glb: string;
  /** Colour (2048), the same for the other cars (1024), masks (R paint, G roughness, B lamps), normals. */
  colour: string;
  colourSmall: string;
  mask: string;
  normal: string;
}

export const CAR_FILES: Readonly<Record<string, CarFiles>> = {
  aurora_gt: {
    glb: 'cars/aurora_gt.glb', colour: 'cars/aurora_gt_c.jpg', colourSmall: 'cars/aurora_gt_s.jpg',
    mask: 'cars/aurora_gt_m.png', normal: 'cars/aurora_gt_n.jpg',
  },
  vortex_r: {
    glb: 'cars/vortex_r.glb', colour: 'cars/vortex_r_c.jpg', colourSmall: 'cars/vortex_r_s.jpg',
    mask: 'cars/vortex_r_m.png', normal: 'cars/vortex_r_n.jpg',
  },
  nomad_x: {
    glb: 'cars/nomad_x.glb', colour: 'cars/nomad_x_c.jpg', colourSmall: 'cars/nomad_x_s.jpg',
    mask: 'cars/nomad_x_m.png', normal: 'cars/nomad_x_n.jpg',
  },
  falcon_s: {
    glb: 'cars/falcon_s.glb', colour: 'cars/falcon_s_c.jpg', colourSmall: 'cars/falcon_s_s.jpg',
    mask: 'cars/falcon_s_m.png', normal: 'cars/falcon_s_n.jpg',
  },
  pulse_e: {
    glb: 'cars/pulse_e.glb', colour: 'cars/pulse_e_c.jpg', colourSmall: 'cars/pulse_e_s.jpg',
    mask: 'cars/pulse_e_m.png', normal: 'cars/pulse_e_n.jpg',
  },
};

/**
 * One world: every model of it is in ONE file with one picture (`tools/racing/build_models.py`), so that everything beside the road is
 * drawn with a single material; the people have their own picture, the plants are cards on a sheet (`build_plants.py`).
 */
export interface WorldFiles {
  /** What the place sounds like, a loop. */
  sound: string;
  sky: string;
  env: string;
  models: string;
  colour: string;
  /** Lit windows and lamps (night worlds). */
  lights: string | null;
  people: string;
  plants: string;
  textures: Record<string, string>;
}

/** One world = these files and no others (tools/packs.mjs reads this list: what only one world needs travels in its own pack). */
export const WORLD_FILES: Readonly<Record<EnvironmentKind, WorldFiles>> = {
  city: {
    sound: 'sounds/amb_city.m4a',
    sky: 'world/city_sky.jpg',
    env: 'world/city_env.jpg',
    models: 'world/city.glb',
    colour: 'world/city_c.jpg',
    lights: 'world/city_e.jpg',
    people: 'world/city_p.jpg',
    plants: 'world/town_plants.png',
    textures: {
      asphalt: 'world/asphalt.jpg',
      concrete: 'world/concrete.jpg',
      signs: 'world/signs.jpg',
      facade0: 'world/facade0.jpg',
      facade1: 'world/facade1.jpg',
      facade2: 'world/facade2.jpg',
      facade3: 'world/facade3.jpg',
      facade4: 'world/facade4.jpg',
      facade5: 'world/facade5.jpg',
    },
  },
  neo: {
    sound: 'sounds/amb_neo.m4a',
    sky: 'world/neo_sky.jpg',
    env: 'world/neo_env.jpg',
    models: 'world/neo.glb',
    colour: 'world/neo_c.jpg',
    lights: 'world/neo_e.jpg',
    people: 'world/neo_p.jpg',
    plants: 'world/town_plants.png',
    textures: {
      asphalt: 'world/asphalt.jpg',
      concrete: 'world/concrete.jpg',
      signs: 'world/signs.jpg',
      facade0: 'world/facade0.jpg',
      facade1: 'world/facade1.jpg',
      facade2: 'world/facade2.jpg',
      facade3: 'world/facade3.jpg',
      facade4: 'world/facade4.jpg',
      facade5: 'world/facade5.jpg',
    },
  },
  coast: {
    sound: 'sounds/amb_coast.m4a',
    sky: 'world/coast_sky.jpg',
    env: 'world/coast_env.jpg',
    models: 'world/coast.glb',
    colour: 'world/coast_c.jpg',
    lights: null,
    people: 'world/coast_p.jpg',
    plants: 'world/coast_plants.png',
    textures: {
      asphalt: 'world/asphalt.jpg',
      concrete: 'world/concrete.jpg',
      signs: 'world/signs.jpg',
      ground: 'world/grass.jpg',
      rock: 'world/rock.jpg',
      sand: 'world/beach.jpg',
    },
  },
  forest: {
    sound: 'sounds/amb_forest.m4a',
    sky: 'world/forest_sky.jpg',
    env: 'world/forest_env.jpg',
    models: 'world/forest.glb',
    colour: 'world/forest_c.jpg',
    lights: null,
    people: 'world/forest_p.jpg',
    plants: 'world/forest_plants.png',
    textures: {
      asphalt: 'world/asphalt.jpg',
      concrete: 'world/concrete.jpg',
      signs: 'world/signs.jpg',
      ground: 'world/moss.jpg',
      rock: 'world/mossrock.jpg',
      sand: 'world/leaves.jpg',
    },
  },
  canyon: {
    sound: 'sounds/amb_canyon.m4a',
    sky: 'world/canyon_sky.jpg',
    env: 'world/canyon_env.jpg',
    models: 'world/canyon.glb',
    colour: 'world/canyon_c.jpg',
    lights: null,
    people: 'world/canyon_p.jpg',
    plants: 'world/canyon_plants.png',
    textures: {
      asphalt: 'world/asphalt.jpg',
      concrete: 'world/concrete.jpg',
      signs: 'world/signs.jpg',
      ground: 'world/redsand.jpg',
      rock: 'world/redrock.jpg',
      sand: 'world/drygrass.jpg',
    },
  },
  desert: {
    sound: 'sounds/amb_desert.m4a',
    sky: 'world/desert_sky.jpg',
    env: 'world/desert_env.jpg',
    models: 'world/desert.glb',
    colour: 'world/desert_c.jpg',
    lights: null,
    people: 'world/desert_p.jpg',
    plants: 'world/desert_plants.png',
    textures: {
      asphalt: 'world/asphalt.jpg',
      concrete: 'world/concrete.jpg',
      signs: 'world/signs.jpg',
      ground: 'world/dune.jpg',
      rock: 'world/rockface.jpg',
      sand: 'world/redsand.jpg',
    },
  },
};

/** Sounds of the drive and of the weather that travel in the packs (the engine's own layers are ordinary files: audio/useRacingSound.ts). */
export const DRIVE_SOUNDS = {
  skid: 'sounds/skid.m4a',
  wind: 'sounds/wind.m4a',
  nitro: 'sounds/nitro.m4a',
  nitroStart: 'sounds/nitro_start.m4a',
  shift: 'sounds/shift.m4a',
  hit: 'sounds/impact.m4a',
  falls: 'sounds/waterfall.m4a',
  rain: 'sounds/rain.m4a',
  tunnel: 'sounds/tunnel.m4a',
  thunder: 'sounds/thunder.m4a',
} as const;
