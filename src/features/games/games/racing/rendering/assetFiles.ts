/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * The files of SocialHub Racing (cars, scenery, skies). Built by `tools/racing/` from licensed models; sources and licences:
 * `assets/racing/THIRD_PARTY.md`. Only what a race needs is loaded (`assets.ts`).
 */
export interface CarFiles {
  glb: number;
  /** Colour (2048), the same for the other cars (1024), masks (R paint, G roughness, B lamps), normals. */
  colour: number;
  colourSmall: number;
  mask: number;
  normal: number;
}

export const CAR_FILES: Readonly<Record<string, CarFiles>> = {
  aurora_gt: {
    glb: require('../../../../../../assets/racing/cars/aurora_gt.glb') as number, colour: require('../../../../../../assets/racing/cars/aurora_gt_c.jpg') as number, colourSmall: require('../../../../../../assets/racing/cars/aurora_gt_s.jpg') as number,
    mask: require('../../../../../../assets/racing/cars/aurora_gt_m.png') as number, normal: require('../../../../../../assets/racing/cars/aurora_gt_n.jpg') as number,
  },
  vortex_r: {
    glb: require('../../../../../../assets/racing/cars/vortex_r.glb') as number, colour: require('../../../../../../assets/racing/cars/vortex_r_c.jpg') as number, colourSmall: require('../../../../../../assets/racing/cars/vortex_r_s.jpg') as number,
    mask: require('../../../../../../assets/racing/cars/vortex_r_m.png') as number, normal: require('../../../../../../assets/racing/cars/vortex_r_n.jpg') as number,
  },
  nomad_x: {
    glb: require('../../../../../../assets/racing/cars/nomad_x.glb') as number, colour: require('../../../../../../assets/racing/cars/nomad_x_c.jpg') as number, colourSmall: require('../../../../../../assets/racing/cars/nomad_x_s.jpg') as number,
    mask: require('../../../../../../assets/racing/cars/nomad_x_m.png') as number, normal: require('../../../../../../assets/racing/cars/nomad_x_n.jpg') as number,
  },
  falcon_s: {
    glb: require('../../../../../../assets/racing/cars/falcon_s.glb') as number, colour: require('../../../../../../assets/racing/cars/falcon_s_c.jpg') as number, colourSmall: require('../../../../../../assets/racing/cars/falcon_s_s.jpg') as number,
    mask: require('../../../../../../assets/racing/cars/falcon_s_m.png') as number, normal: require('../../../../../../assets/racing/cars/falcon_s_n.jpg') as number,
  },
  pulse_e: {
    glb: require('../../../../../../assets/racing/cars/pulse_e.glb') as number, colour: require('../../../../../../assets/racing/cars/pulse_e_c.jpg') as number, colourSmall: require('../../../../../../assets/racing/cars/pulse_e_s.jpg') as number,
    mask: require('../../../../../../assets/racing/cars/pulse_e_m.png') as number, normal: require('../../../../../../assets/racing/cars/pulse_e_n.jpg') as number,
  },
};

export interface PropFiles {
  glb: number;
  colour: number;
  /** Lit windows (night circuit). */
  lights?: number;
}
export interface WorldFiles {
  sky: number | null;
  env: number;
  textures: Record<string, number>;
  props: Record<string, PropFiles>;
}

export const WORLD_FILES: Readonly<Record<'city' | 'coast' | 'mountain', WorldFiles>> = {
  city: {
    sky: null,
    env: require('../../../../../../assets/racing/world/city_env.jpg') as number,
    textures: {
      asphalt: require('../../../../../../assets/racing/world/asphalt.jpg') as number, concrete: require('../../../../../../assets/racing/world/concrete.jpg') as number, signs: require('../../../../../../assets/racing/world/signs.jpg') as number,
      facade0: require('../../../../../../assets/racing/world/facade0.jpg') as number, facade1: require('../../../../../../assets/racing/world/facade1.jpg') as number, facade2: require('../../../../../../assets/racing/world/facade2.jpg') as number,
      facade3: require('../../../../../../assets/racing/world/facade3.jpg') as number, facade4: require('../../../../../../assets/racing/world/facade4.jpg') as number, facade5: require('../../../../../../assets/racing/world/facade5.jpg') as number,
    },
    props: {
      lamp: { glb: require('../../../../../../assets/racing/world/lamp.glb') as number, colour: require('../../../../../../assets/racing/world/lamp_c.jpg') as number },
      billboard: { glb: require('../../../../../../assets/racing/world/billboard.glb') as number, colour: require('../../../../../../assets/racing/world/billboard_c.jpg') as number },
      glass: { glb: require('../../../../../../assets/racing/world/glass.glb') as number, colour: require('../../../../../../assets/racing/world/glass_c.jpg') as number, lights: require('../../../../../../assets/racing/world/glass_e.jpg') as number },
      office: { glb: require('../../../../../../assets/racing/world/office.glb') as number, colour: require('../../../../../../assets/racing/world/office_c.jpg') as number, lights: require('../../../../../../assets/racing/world/office_e.jpg') as number },
      deco: { glb: require('../../../../../../assets/racing/world/deco.glb') as number, colour: require('../../../../../../assets/racing/world/deco_c.jpg') as number, lights: require('../../../../../../assets/racing/world/deco_e.jpg') as number },
      hongkong: { glb: require('../../../../../../assets/racing/world/hongkong.glb') as number, colour: require('../../../../../../assets/racing/world/hongkong_c.jpg') as number, lights: require('../../../../../../assets/racing/world/hongkong_e.jpg') as number },
      cyber: { glb: require('../../../../../../assets/racing/world/cyber.glb') as number, colour: require('../../../../../../assets/racing/world/cyber_c.jpg') as number, lights: require('../../../../../../assets/racing/world/cyber_e.jpg') as number },
      corner: { glb: require('../../../../../../assets/racing/world/corner.glb') as number, colour: require('../../../../../../assets/racing/world/corner_c.jpg') as number, lights: require('../../../../../../assets/racing/world/corner_e.jpg') as number },
    },
  },
  coast: {
    sky: require('../../../../../../assets/racing/world/coast_sky.jpg') as number,
    env: require('../../../../../../assets/racing/world/coast_env.jpg') as number,
    textures: {
      asphalt: require('../../../../../../assets/racing/world/asphalt.jpg') as number, concrete: require('../../../../../../assets/racing/world/concrete.jpg') as number, signs: require('../../../../../../assets/racing/world/signs.jpg') as number,
      ground: require('../../../../../../assets/racing/world/grass.jpg') as number, rock: require('../../../../../../assets/racing/world/rock.jpg') as number, sand: require('../../../../../../assets/racing/world/sand.jpg') as number,
      tree1: require('../../../../../../assets/racing/world/palm1.png') as number, tree2: require('../../../../../../assets/racing/world/palm2.png') as number,
    },
    props: {
      lamp: { glb: require('../../../../../../assets/racing/world/lamp.glb') as number, colour: require('../../../../../../assets/racing/world/lamp_c.jpg') as number },
      billboard: { glb: require('../../../../../../assets/racing/world/billboard.glb') as number, colour: require('../../../../../../assets/racing/world/billboard_c.jpg') as number },
      villa: { glb: require('../../../../../../assets/racing/world/villa.glb') as number, colour: require('../../../../../../assets/racing/world/villa_c.jpg') as number },
      cliffhouse: { glb: require('../../../../../../assets/racing/world/cliffhouse.glb') as number, colour: require('../../../../../../assets/racing/world/cliffhouse_c.jpg') as number },
      hotel: { glb: require('../../../../../../assets/racing/world/hotel.glb') as number, colour: require('../../../../../../assets/racing/world/hotel_c.jpg') as number, lights: require('../../../../../../assets/racing/world/hotel_e.jpg') as number },
      apartment: { glb: require('../../../../../../assets/racing/world/apartment.glb') as number, colour: require('../../../../../../assets/racing/world/apartment_c.jpg') as number, lights: require('../../../../../../assets/racing/world/apartment_e.jpg') as number },
      glassoffice: { glb: require('../../../../../../assets/racing/world/glassoffice.glb') as number, colour: require('../../../../../../assets/racing/world/glassoffice_c.jpg') as number, lights: require('../../../../../../assets/racing/world/glassoffice_e.jpg') as number },
      lighthouse: { glb: require('../../../../../../assets/racing/world/lighthouse.glb') as number, colour: require('../../../../../../assets/racing/world/lighthouse_c.jpg') as number },
      yacht: { glb: require('../../../../../../assets/racing/world/yacht.glb') as number, colour: require('../../../../../../assets/racing/world/yacht_c.jpg') as number },
    },
  },
  mountain: {
    sky: require('../../../../../../assets/racing/world/mountain_sky.jpg') as number,
    env: require('../../../../../../assets/racing/world/mountain_env.jpg') as number,
    textures: {
      asphalt: require('../../../../../../assets/racing/world/asphalt.jpg') as number, concrete: require('../../../../../../assets/racing/world/concrete.jpg') as number, signs: require('../../../../../../assets/racing/world/signs.jpg') as number,
      ground: require('../../../../../../assets/racing/world/ground.jpg') as number, rock: require('../../../../../../assets/racing/world/rock.jpg') as number, sand: require('../../../../../../assets/racing/world/grass.jpg') as number,
      tree1: require('../../../../../../assets/racing/world/fir1.png') as number, tree2: require('../../../../../../assets/racing/world/fir2.png') as number,
    },
    props: {
      billboard: { glb: require('../../../../../../assets/racing/world/billboard.glb') as number, colour: require('../../../../../../assets/racing/world/billboard_c.jpg') as number },
      chalet: { glb: require('../../../../../../assets/racing/world/chalet.glb') as number, colour: require('../../../../../../assets/racing/world/chalet_c.jpg') as number },
      aframe: { glb: require('../../../../../../assets/racing/world/aframe.glb') as number, colour: require('../../../../../../assets/racing/world/aframe_c.jpg') as number },
      cliff: { glb: require('../../../../../../assets/racing/world/cliff.glb') as number, colour: require('../../../../../../assets/racing/world/cliff_c.jpg') as number },
    },
  },
};
