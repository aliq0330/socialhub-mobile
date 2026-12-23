import type * as T from 'three';

import type { CourseId } from '../engine/rules.ts';
import { Land, type GroundRule } from './land.ts';
import type { Env } from './material.ts';
import type { Road } from './path.ts';
import { buildBosphorus, bosphorusGround } from './worlds/bosphorus.ts';
import { buildCanyon, canyonGround } from './worlds/canyon.ts';
import { buildGlacier, glacierGround } from './worlds/glacier.ts';
import { buildReef, reefGround } from './worlds/reef.ts';
import { buildVolcano, volcanoGround } from './worlds/volcano.ts';

const WORLDS: Readonly<Record<CourseId, { ground: GroundRule; build: (land: Land) => { sea?: T.Mesh } | void }>> = {
  reef: { ground: reefGround, build: buildReef },
  canyon: { ground: canyonGround, build: buildCanyon },
  bosphorus: { ground: bosphorusGround, build: buildBosphorus },
  glacier: { ground: glacierGround, build: buildGlacier },
  volcano: { ground: volcanoGround, build: buildVolcano },
};

export interface Scenery { land: Land; sea: T.Mesh | null }
export function makeScenery(env: Env, road: Road): Scenery {
  const w = WORLDS[env.course];
  const land = new Land(env, road, w.ground, 4711);
  const sea = (w.build(land) || {}).sea ?? null;
  if (sea) land.group.add(sea);
  land.finish();
  return { land, sea };
}
