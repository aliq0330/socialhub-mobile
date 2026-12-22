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

export interface PropFiles {
  glb: string;
  colour: string;
  /** Lit windows (night circuit). */
  lights?: string;
}
export interface WorldFiles {
  sky: string | null;
  env: string;
  textures: Record<string, string>;
  props: Record<string, PropFiles>;
}

export const WORLD_FILES: Readonly<Record<'city' | 'coast' | 'mountain', WorldFiles>> = {
  city: {
    sky: null,
    env: 'world/city_env.jpg',
    textures: {
      asphalt: 'world/asphalt.jpg', concrete: 'world/concrete.jpg', signs: 'world/signs.jpg',
      facade0: 'world/facade0.jpg', facade1: 'world/facade1.jpg', facade2: 'world/facade2.jpg',
      facade3: 'world/facade3.jpg', facade4: 'world/facade4.jpg', facade5: 'world/facade5.jpg',
    },
    props: {
      lamp: { glb: 'world/lamp.glb', colour: 'world/lamp_c.jpg' },
      billboard: { glb: 'world/billboard.glb', colour: 'world/billboard_c.jpg' },
      glass: { glb: 'world/glass.glb', colour: 'world/glass_c.jpg', lights: 'world/glass_e.jpg' },
      office: { glb: 'world/office.glb', colour: 'world/office_c.jpg', lights: 'world/office_e.jpg' },
      deco: { glb: 'world/deco.glb', colour: 'world/deco_c.jpg', lights: 'world/deco_e.jpg' },
      hongkong: { glb: 'world/hongkong.glb', colour: 'world/hongkong_c.jpg', lights: 'world/hongkong_e.jpg' },
      cyber: { glb: 'world/cyber.glb', colour: 'world/cyber_c.jpg', lights: 'world/cyber_e.jpg' },
      corner: { glb: 'world/corner.glb', colour: 'world/corner_c.jpg', lights: 'world/corner_e.jpg' },
    },
  },
  coast: {
    sky: 'world/coast_sky.jpg',
    env: 'world/coast_env.jpg',
    textures: {
      asphalt: 'world/asphalt.jpg', concrete: 'world/concrete.jpg', signs: 'world/signs.jpg',
      ground: 'world/grass.jpg', rock: 'world/rock.jpg', sand: 'world/sand.jpg',
      tree1: 'world/palm1.png', tree2: 'world/palm2.png',
    },
    props: {
      lamp: { glb: 'world/lamp.glb', colour: 'world/lamp_c.jpg' },
      billboard: { glb: 'world/billboard.glb', colour: 'world/billboard_c.jpg' },
      villa: { glb: 'world/villa.glb', colour: 'world/villa_c.jpg' },
      cliffhouse: { glb: 'world/cliffhouse.glb', colour: 'world/cliffhouse_c.jpg' },
      hotel: { glb: 'world/hotel.glb', colour: 'world/hotel_c.jpg', lights: 'world/hotel_e.jpg' },
      apartment: { glb: 'world/apartment.glb', colour: 'world/apartment_c.jpg', lights: 'world/apartment_e.jpg' },
      glassoffice: { glb: 'world/glassoffice.glb', colour: 'world/glassoffice_c.jpg', lights: 'world/glassoffice_e.jpg' },
      lighthouse: { glb: 'world/lighthouse.glb', colour: 'world/lighthouse_c.jpg' },
      yacht: { glb: 'world/yacht.glb', colour: 'world/yacht_c.jpg' },
    },
  },
  mountain: {
    sky: 'world/mountain_sky.jpg',
    env: 'world/mountain_env.jpg',
    textures: {
      asphalt: 'world/asphalt.jpg', concrete: 'world/concrete.jpg', signs: 'world/signs.jpg',
      ground: 'world/ground.jpg', rock: 'world/rock.jpg', sand: 'world/grass.jpg',
      tree1: 'world/fir1.png', tree2: 'world/fir2.png',
    },
    props: {
      billboard: { glb: 'world/billboard.glb', colour: 'world/billboard_c.jpg' },
      chalet: { glb: 'world/chalet.glb', colour: 'world/chalet_c.jpg' },
      aframe: { glb: 'world/aframe.glb', colour: 'world/aframe_c.jpg' },
      cliff: { glb: 'world/cliff.glb', colour: 'world/cliff_c.jpg' },
    },
  },
};
