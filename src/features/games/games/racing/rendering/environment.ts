import * as T from 'three';

import type { QualityProfile } from '../engine/quality';
import type { TrackDef } from '../engine/tracks';
import type { Track } from '../engine/trackGeometry';
import type { RacingAssets } from './assets';
import { makeLand, type Land } from './scenery/ground';
import { Scenery } from './scenery/kit';
import { buildAir, buildLand, buildRibbons, buildSky, buildWater } from './scenery/surfaces';
import type { Weather } from './scenery/weather';
import { furnish, Site, TONES } from './scenery/worlds';
import type { SceneUniforms } from './shading';

/**
 * EnvironmentSystem: puts one of the six worlds around the circuit. Sky with its horizon (a picture), land, water, streets and air are in
 * `scenery/surfaces.ts`; what stands where is in `scenery/worlds.ts`, how it is drawn with few calls in `scenery/kit.ts`; the shape of the
 * land in `scenery/ground.ts`. Only the chosen world's files are loaded (`assets.ts`), everything is freed with the race.
 */

export interface Environment {
  group: T.Group;
  sky: T.Mesh;
  /** Height of the ground at (x, z) (the dressing and the piers use it). */
  heightAt(x: number, z: number): number;
  /** What the night mirror leaves out: things that lie on the ground, and the detailed models (too costly to draw twice). */
  ground: T.Object3D[];
  /** 0..1: how near a waterfall is. */
  waterAt(x: number, z: number): number;
  update(time: number, camera: T.PerspectiveCamera): void;
  dispose(): void;
}

/** The land of a circuit; worked out once per race (the picture levels share it). */
export { makeLand, type Land };

export function buildEnvironment(def: TrackDef, track: Track, land: Land, quality: QualityProfile, assets: RacingAssets, scene: SceneUniforms, weather: Weather, height: number): Environment {
  const look = def.look;
  const group = new T.Group();
  const own: { dispose(): void }[] = [];
  const ground: T.Object3D[] = [];

  const sky = buildSky(look, scene, assets.sky, weather);
  own.push(sky);
  group.add(sky.mesh);
  for (const m of buildLand(look, track, land, quality, assets.textures, scene, own)) {
    group.add(m);
    ground.push(m);
  }
  for (const w of land.water) group.add(buildWater(w, look, land, quality, assets.sky, scene, own));

  const scenery = new Scenery(assets, scene, quality);
  const site = new Site(def, track, land, scenery, quality);
  furnish(site);
  scenery.finish(TONES[look.kind]);
  group.add(scenery.group);
  ground.push(...scenery.unmirrored);
  site.blocks.finish(group, scene, assets.textures, look.skyHorizon, look.kind === 'neo', own);
  const streets = buildRibbons(site.ribbons, track, land, assets.textures, scene, own);
  if (streets) {
    group.add(streets);
    ground.push(streets);
  }
  const air = buildAir(weather.air, quality.weather, height, scene, own);
  if (air) {
    group.add(air);
    ground.push(air);
  }
  return {
    group,
    sky: sky.mesh,
    ground,
    heightAt: land.heightAt,
    waterAt: (x, z) => scenery.water.reduce((k, w) => Math.max(k, 1 - Math.hypot(w.x - x, w.z - z) / 130), 0),
    update(time, camera) {
      sky.mesh.position.copy(camera.position);
      scenery.update(time, camera);
    },
    dispose() {
      scenery.dispose();
      for (const o of own) o.dispose();
    },
  };
}
