import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { normalizeCreatorConfig } from '../../../../avatar/public.ts';
import { BUILT_IN_LAYOUTS } from '../../../engine/layouts/index.ts';
import type { PlayerAnimation } from '../../../engine/types.ts';
import { FULL_DETAIL_COUNT, chooseDetail, computeCamera, toScene } from '../camera.ts';
import { clipFor, defaultAvatarFor, sceneYaw, standInColors } from '../roomAvatars.ts';
import { WALL_HEIGHT, buildSceneSpec, classifyCollider } from '../sceneSpec.ts';

const ANIMATIONS: PlayerAnimation[] = ['idle', 'walk', 'run', 'wave', 'dance', 'sit', 'stand', 'clap', 'laugh', 'cry', 'celebrate'];

describe('players drawn with their 3D avatars', () => {
  it('movement and emotes pick a clip that exists in the avatar animation file; movement wins over an emote', () => {
    const clips = new Set(['Idle', 'Walk', 'Run', 'Wave', 'Cheer', 'Clap', 'Laugh', 'Talk', 'Dance (groove)', 'Bow', 'Thumbs up', 'Look around', 'Sit idle (chair)']);
    for (const move of ['idle', 'walk', 'run', 'sit'] as const) for (const a of ANIMATIONS) assert.ok(clips.has(clipFor(move, a)), `${move}/${a}`);
    assert.equal(clipFor('walk', 'wave'), 'Walk');
    assert.equal(clipFor('run', 'idle'), 'Run');
    assert.equal(clipFor('sit', 'dance'), 'Sit idle (chair)');
    assert.equal(clipFor('idle', 'wave'), 'Wave');
    assert.equal(clipFor('idle', 'dance'), 'Dance (groove)');
    assert.equal(clipFor('idle', 'cry'), 'Idle');
  });
  it('someone without a 3D avatar gets the default one, the same every time, and both sexes occur', () => {
    const a = defaultAvatarFor('user-1');
    assert.equal(a, defaultAvatarFor('user-1'));
    assert.equal(a.morphs.faceRealistic, 1);
    const sexes = new Set(Array.from({ length: 20 }, (_, i) => defaultAvatarFor(`u${i}`).sex));
    assert.deepEqual([...sexes].sort(), ['female', 'male']);
  });
  it('faces where the player walks: engine heading 0 (toward engine +z = scene -z) turns a +z-facing model half way round', () => {
    for (const rot of [0, 0.7, Math.PI / 2, -2]) {
      const y = sceneYaw(rot);
      // model forward (0,0,1) rotated by y about the up axis, compared with the engine direction mapped to the scene (x, -z)
      assert.ok(Math.abs(Math.sin(y) - Math.sin(rot)) < 1e-9 && Math.abs(Math.cos(y) - -Math.cos(rot)) < 1e-9, String(rot));
    }
  });
  it('the far-away stand-in takes skin, clothes and hair colours from the avatar', () => {
    const c = normalizeCreatorConfig({ sex: 'male', appearance: { skinTexture: 'young_african_male', skinTint: '#ffffff', hairColor: '#112233' }, hair: { styleId: 'short02' }, clothing: { top: 'tshirt' }, clothingColors: { tshirt: '#aa0000' } });
    const col = standInColors(c);
    assert.equal(col.skin, '#6b4430');
    assert.equal(col.body.toLowerCase(), '#aa0000');
    assert.match(col.hair, /^#[0-9a-f]{6}$/i);
    assert.match(standInColors(normalizeCreatorConfig({})).skin, /^#[0-9a-f]{6}$/i);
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
