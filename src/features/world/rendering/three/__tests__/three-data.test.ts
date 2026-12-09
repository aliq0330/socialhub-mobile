import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AVATAR_CATALOG } from '../../../../avatar/catalog/catalog.ts';
import { createDefaultAvatar, equipItem, normalizeAvatarConfig, validateAvatarConfig } from '../../../../avatar/domain/avatarLogic.ts';
import { BUILT_IN_LAYOUTS } from '../../../engine/layouts/index.ts';
import type { PlayerAnimation } from '../../../engine/types.ts';
import { demoAvatarFor } from '../../../services/mock/demoAvatars.ts';
import { buildAvatarSpec, fallbackAvatarSpec } from '../avatarSpec.ts';
import { FULL_DETAIL_COUNT, chooseDetail, computeCamera, toScene } from '../camera.ts';
import { poseFor } from '../pose.ts';
import { WALL_HEIGHT, buildSceneSpec, classifyCollider } from '../sceneSpec.ts';

const ANIMATIONS: PlayerAnimation[] = ['idle', 'walk', 'run', 'wave', 'dance', 'sit', 'stand', 'clap', 'laugh', 'cry', 'celebrate'];

describe('3D avatar recipe', () => {
  it('uses the avatar own skin, hair and outfit colours', () => {
    const config = createDefaultAvatar('masculine');
    const spec = buildAvatarSpec(config);
    assert.equal(spec.skin, AVATAR_CATALOG.skinTones.find((c) => c.id === config.skin.tone)!.hex);
    assert.equal(spec.hair.color, AVATAR_CATALOG.hairColors.find((c) => c.id === config.hair.color)!.hex);
    assert.equal(spec.top.color, '#3B82F6'); // default masculine top: blue tee
    assert.equal(spec.fallback, false);
  });

  it('a gown replaces top and bottom; a suit colours the torso and legs', () => {
    const fem = createDefaultAvatar('feminine');
    const gown = equipItem(fem, 'wedding.gown');
    assert.ok(gown.ok);
    const g = buildAvatarSpec(gown.config);
    assert.equal(g.dress?.shape, 'gown');
    const suit = equipItem(createDefaultAvatar('masculine'), 'suit.classic', 'navy');
    assert.ok(suit.ok);
    const s = buildAvatarSpec(suit.config);
    assert.equal(s.dress, null);
    assert.equal(s.top.color, '#25396F');
    assert.equal(s.bottom.color, '#25396F');
  });

  it('accessories and proportions come through', () => {
    let c = createDefaultAvatar('masculine');
    const hat = equipItem(c, 'hat.beanie');
    assert.ok(hat.ok);
    c = hat.config;
    c = { ...c, body: { ...c.body, height: 1.08, shoulders: 1.1, build: 'broad' } };
    const spec = buildAvatarSpec(c);
    assert.equal(spec.hat?.shape, 'beanie');
    assert.equal(spec.scale.height, 1.08);
    assert.ok(spec.scale.girth > 1);
  });

  it('never throws on unknown or damaged avatar data', () => {
    const odd = normalizeAvatarConfig({ characterType: 'robot', hair: { style: 'laser', color: 'x' }, outfit: { slots: { top: { itemId: 'top.future', colorId: 'z' } } } });
    const spec = buildAvatarSpec(odd);
    assert.match(spec.skin, /^#[0-9A-Fa-f]{6}$/);
    assert.match(spec.top.color, /^#[0-9A-Fa-f]{6}$/);
  });

  it('the stand-in is deterministic, flagged, and tells different people apart', () => {
    const a = fallbackAvatarSpec('user-a');
    assert.deepEqual(a, fallbackAvatarSpec('user-a'));
    assert.equal(a.fallback, true);
    const looks = new Set(['u1', 'u2', 'u3', 'u4', 'u5', 'u6'].map((id) => fallbackAvatarSpec(id).top.color + fallbackAvatarSpec(id).skin));
    assert.ok(looks.size >= 4);
  });

  it('demo avatars are valid catalogue avatars and vary', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 30; i += 1) {
      const c = demoAvatarFor(`bot-${i}`);
      assert.deepEqual(validateAvatarConfig(c), [], `bot-${i}`);
      seen.add(JSON.stringify(c));
    }
    assert.ok(seen.size >= 20);
    assert.deepEqual(demoAvatarFor('bot-1'), demoAvatarFor('bot-1'));
  });
});

describe('procedural poses', () => {
  it('every animation gives finite angles at any time', () => {
    for (const a of ANIMATIONS) {
      for (const move of ['idle', 'walk', 'run', 'sit'] as const) {
        for (const t of [0, 0.37, 1.9, 123.456]) {
          const p = poseFor(a, move, t);
          for (const v of [p.bodyY, p.bodyPitch, p.bodyRoll, p.headPitch, p.armL.pitch, p.armL.roll, p.armR.pitch, p.armR.roll, p.legL, p.legR]) assert.ok(Number.isFinite(v), `${a}/${move}/${t}`);
        }
      }
    }
  });

  it('walking swings the legs in opposite directions, running swings further', () => {
    let maxWalk = 0;
    let maxRun = 0;
    for (let t = 0; t < 1; t += 0.01) {
      const w = poseFor('walk', 'walk', t);
      const r = poseFor('run', 'run', t);
      assert.ok(Math.abs(w.legL + w.legR) < 1e-9);
      maxWalk = Math.max(maxWalk, Math.abs(w.legL));
      maxRun = Math.max(maxRun, Math.abs(r.legL));
    }
    assert.ok(maxRun > maxWalk);
  });

  it('sitting bends the hips: legs forward, body lowered flag set, walking ignored', () => {
    const p = poseFor('walk', 'sit', 1);
    assert.equal(p.seated, true);
    assert.ok(Math.abs(p.legL - Math.PI / 2) < 1e-9);
  });

  it('waving lifts the right arm above the shoulder; idle keeps arms down', () => {
    assert.ok(poseFor('wave', 'idle', 0.2).armR.roll > 2);
    assert.ok(poseFor('idle', 'idle', 0.2).armR.roll < 0.2);
  });
});

describe('3D venue recipe', () => {
  it('turns every layout into a scene whose boxes are exactly the colliders and whose seats are the seats', () => {
    for (const l of BUILT_IN_LAYOUTS) {
      const s = buildSceneSpec(l);
      assert.equal(s.boxes.length, l.colliders.length, l.venueId);
      assert.equal(s.seats.length, l.seats.length, l.venueId);
      assert.equal(s.markers.length, l.interactionPoints.length, l.venueId);
      for (const b of s.boxes) assert.ok(b.w > 0 && b.d > 0 && b.h > 0, l.venueId);
      assert.ok(s.floor.w > 0 && s.floor.d > 0);
    }
  });

  it('classifies perimeter and long thin boxes as walls, small ones as furniture', () => {
    const bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
    assert.equal(classifyCollider({ minX: -10, maxX: 10, minZ: 9.8, maxZ: 10 }, bounds).role, 'wall');
    assert.equal(classifyCollider({ minX: -10, maxX: 10, minZ: 9.8, maxZ: 10 }, bounds).side, 'north');
    assert.equal(classifyCollider({ minX: 2, maxX: 2.3, minZ: -4, maxZ: 4 }, bounds).side, null);
    assert.equal(classifyCollider({ minX: -0.5, maxX: 0.5, minZ: -0.5, maxZ: 0.5 }, bounds).role, 'furniture');
    assert.equal(classifyCollider({ minX: -3, maxX: 3, minZ: 2, maxZ: 3 }, bounds).role, 'counter');
    assert.equal(classifyCollider({ minX: 2, maxX: 2.3, minZ: -4, maxZ: 4 }, bounds).h, WALL_HEIGHT);
  });

  it('outdoor venues keep the sky open: boundary walls become low', () => {
    const outdoor = BUILT_IN_LAYOUTS.find((l) => l.theme === 'outdoor');
    assert.ok(outdoor);
    const s = buildSceneSpec(outdoor);
    for (const b of s.boxes) if (b.role === 'wall') assert.ok(b.h < 1.5);
  });
});

describe('follow camera', () => {
  it('sits behind the player and looks where they face (yaw 0 = engine +z = scene -z)', () => {
    const c = computeCamera({ x: 0, z: 0 }, 0, 1);
    assert.ok(c.position.z > 0, 'behind the player');
    assert.ok(c.target.z < 0, 'looks forward');
    assert.ok(Math.abs(c.position.x) < 1e-9);
    const east = computeCamera({ x: 0, z: 0 }, Math.PI / 2, 1);
    assert.ok(east.position.x < 0 && east.target.x > 0, 'yaw +90deg looks toward +x');
  });

  it('zooming in brings the camera closer; it is not dragged into the player at a wall', () => {
    const far = computeCamera({ x: 0, z: 0 }, 0, 0.7);
    const near = computeCamera({ x: 0, z: 0 }, 0, 2);
    assert.ok(Math.hypot(far.position.z, far.position.y) > Math.hypot(near.position.z, near.position.y));
    const atWall = computeCamera({ x: 0, z: -9.5 }, 0, 1);
    assert.ok(Math.hypot(atWall.position.z - toScene(0, -9.5).z, atWall.position.y) > 4, 'keeps its distance');
    assert.equal(toScene(2, 3, 1).z, -3);
  });

  it('gives full detail to the nearest few only', () => {
    const d = new Map<string, number>();
    for (let i = 0; i < 30; i += 1) d.set(`p${i}`, i + 1);
    d.set('far', 40);
    const full = chooseDetail(d);
    assert.equal(full.size, FULL_DETAIL_COUNT);
    assert.ok(full.has('p0') && !full.has('p20') && !full.has('far'));
  });
});
