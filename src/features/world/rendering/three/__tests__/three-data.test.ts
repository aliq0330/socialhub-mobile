import type { PlayerAnimation } from '../../../../../shared/venue/emotes.ts';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { describe, it } from 'node:test';

import { AVATAR_CLIPS, AVATAR_HEIGHT_CM } from '../../../../avatar/public.ts';
import { BUILT_IN_LAYOUTS } from '../../../engine/layouts/index.ts';
import { FULL_DETAIL_COUNT, MAX_PITCH, MAX_ZOOM, MIN_PITCH, MIN_ZOOM, chooseDetail, computeCamera, dragCamera, pinchZoom, toScene } from '../../../../../shared/venue/camera.ts';
import { disposeStandIns, standInGeometry, toneOf } from '../standIn.ts';
import { TAG_HEIGHT, arrangeTags, tagAt, type TagSpot } from '../labelHit.ts';
import { avatarHeightM, clipFor, defaultAvatarFor, sceneYaw, standInColors } from '../roomAvatars.ts';
import { WALL_HEIGHT, buildSceneSpec, classifyCollider } from '../sceneSpec.ts';

const ANIMATIONS: PlayerAnimation[] = ['idle', 'walk', 'run', 'wave', 'dance', 'sit', 'stand', 'clap', 'laugh', 'cry', 'celebrate', 'handOnHip', 'salute', 'kiss', 'macarena', 'twist', 'salsa', 'robot', 'samba', 'belly', 'shuffle'];

describe('players drawn with their 3D avatars', () => {
  it('movement and emotes pick a clip that exists in the avatar animation file; movement wins over an emote', () => {
    const clips = new Set<string>(AVATAR_CLIPS);
    for (const move of ['idle', 'walk', 'run', 'sit'] as const) for (const a of ANIMATIONS) assert.ok(clips.has(clipFor(move, a)), `${move}/${a}`);
    assert.equal(clipFor('walk', 'wave'), 'Walk');
    assert.equal(clipFor('run', 'idle'), 'Run');
    assert.equal(clipFor('sit', 'dance'), 'Sit');
    assert.equal(clipFor('idle', 'wave'), 'Wave');
    assert.equal(clipFor('idle', 'dance'), 'Hip_hop');
    assert.equal(clipFor('idle', 'cry'), 'Cry');
    assert.equal(clipFor('idle', 'handOnHip'), 'Hands_on_hips');
    assert.equal(clipFor('walk', 'handOnHip'), 'Walk');
    assert.equal(clipFor('sit', 'handOnHip'), 'Sit');
    assert.equal(clipFor('sit', 'laugh'), 'Sit_laugh');
    assert.equal(clipFor('idle', 'stand'), 'Idle');
  });
  it('someone without a 3D avatar gets the default one, the same every time, and both sexes occur', () => {
    const a = defaultAvatarFor('user-1');
    assert.equal(a, defaultAvatarFor('user-1'));
    assert.equal(a.schemaVersion, 7);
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
  it('the far-away stand-in has the avatars\' colours (bald, peach skin, black briefs) and the avatar\'s height', () => {
    for (const sex of ['male', 'female'] as const) {
      const col = standInColors(defaultAvatarFor(sex === 'male' ? 'm' : 'f'));
      for (const v of Object.values(col)) if (typeof v === 'string') assert.match(v, /^#[0-9a-f]{6}$/i);
      assert.equal(avatarHeightM({ sex }), AVATAR_HEIGHT_CM[sex] / 100);
    }
    assert.ok(avatarHeightM({ sex: 'male' }) > avatarHeightM({ sex: 'female' }));
  });
  it('somebody in other light than mine is coloured by that light, within reason', () => {
    const c = (r: number, g: number, b: number) => new THREE.Color(r, g, b);
    assert.deepEqual(toneOf(c(0, 0, 0), c(0.4, 0.3, 0.2), c(0.4, 0.3, 0.2)).toArray(), [1, 1, 1]);
    const t = toneOf(c(0, 0, 0), c(0.4, 0.3, 0.2), c(0.2, 0, 0.4)).toArray();
    assert.ok(Math.abs(t[0]! - 2) < 1e-6 && t[1] === 6 && Math.abs(t[2]! - 0.5) < 1e-6, String(t));
  });
  it('the far-away stand-in is dressed like the person: colours, sleeves, trousers, shoes, hair; a gown goes to the ground', () => {
    const man = { ...defaultAvatarFor('m'), sex: 'male' as const, top: 'male_top_green_tee' as const, bottom: 'male_bottom_black_jeans' as const, shoes: 'male_shoes_white_sneakers' as const, hair: 'male_hair_spiky' as const };
    const c = standInColors(man);
    assert.deepEqual([c.sleeves, c.trousers], [1, 2]);
    assert.equal(new Set([c.skin, c.body, c.legs, c.shoes, c.hair]).size, 5);
    // chosen colours of hair and skin show from afar as well; a helmet keeps its own, a crown shows the hair under it
    const other = standInColors({ ...man, skinTone: 'espresso', hairColor: 'blue' });
    assert.notEqual(other.skin, c.skin);
    assert.notEqual(other.hair, c.hair);
    assert.equal(standInColors({ ...man, hair: 'male_hair_knight_helmet', hairColor: 'blue' }).hair, standInColors({ ...man, hair: 'male_hair_knight_helmet' }).hair);
    assert.notEqual(standInColors({ ...man, hair: 'male_hair_king_crown', hairColor: 'blue' }).hair, standInColors({ ...man, hair: 'male_hair_king_crown' }).hair);
    const gown = standInColors({ ...defaultAvatarFor('f'), sex: 'female', top: 'female_top_champagne_gown', bottom: undefined, shoes: undefined, hair: undefined });
    assert.deepEqual([gown.legs, gown.trousers], [gown.body, 2]);
    assert.notEqual(standInGeometry(1.8, false, c), standInGeometry(1.8, false, gown));
    disposeStandIns();
  });
});

describe('stand-in figure', () => {
  it('is one small shared shape per height and pose: feet on the floor when standing, hips on the cushion when sitting', () => {
    const c = standInColors(defaultAvatarFor('m'));
    const stand = standInGeometry(1.8, false, c);
    assert.equal(standInGeometry(1.8, false, c), stand);
    stand.computeBoundingBox();
    assert.ok(Math.abs(stand.boundingBox!.min.y) < 0.03 && Math.abs(stand.boundingBox!.max.y - 1.8) < 0.08, JSON.stringify(stand.boundingBox));
    const sit = standInGeometry(1.8, true, c);
    sit.computeBoundingBox();
    assert.ok(sit.boundingBox!.max.y > 0.8 && sit.boundingBox!.max.y < 1.1 && sit.boundingBox!.min.y < -0.3 && sit.boundingBox!.max.z > 0.4);
    assert.ok(stand.index!.count / 3 < 2500);
    assert.ok(stand.attributes.position!.array.every(Number.isFinite) && stand.attributes.normal!.array.every(Number.isFinite));
    disposeStandIns();
  });
});

describe('plain room (stands in when a venue\'s files cannot be read)', () => {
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
    const s = buildSceneSpec({ ...BUILT_IN_LAYOUTS.find((l) => l.venueId === 'cafe')!, theme: 'outdoor' });
    assert.ok(s.boxes.some((b) => b.role === 'wall'));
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

  it('zooming in brings the camera closer', () => {
    const far = computeCamera({ x: 0, z: 0 }, 0, 0.7);
    const near = computeCamera({ x: 0, z: 0 }, 0, 2);
    assert.ok(Math.hypot(far.position.z, far.position.y) > Math.hypot(near.position.z, near.position.y));
    assert.equal(toScene(2, 3, 1).z, -3);
  });

  it('tilting the camera: no pitch is the old view; up lifts it, down lowers it, always above the ground', () => {
    assert.deepEqual(computeCamera({ x: 0, z: 0 }, 0.4, 1, 0), computeCamera({ x: 0, z: 0 }, 0.4, 1));
    const flat = computeCamera({ x: 0, z: 0 }, 0, 1, 0);
    const high = computeCamera({ x: 0, z: 0 }, 0, 1, 0.5);
    const low = computeCamera({ x: 0, z: 0 }, 0, 1, -0.2);
    assert.ok(high.position.y > flat.position.y && flat.position.y > low.position.y);
    for (const zoom of [MIN_ZOOM, 1, MAX_ZOOM, 9]) {
      for (const pitch of [MIN_PITCH, 0, MAX_PITCH, -5, 5]) {
        const c = computeCamera({ x: 3, z: -2 }, 1, zoom, pitch);
        assert.ok(c.position.y >= 0.55, `above the ground at zoom ${zoom} pitch ${pitch}`);
        assert.ok(Math.hypot(c.position.x - 3, c.position.z - 2) > 1, 'never inside the player');
      }
    }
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

describe('camera gestures (drag the 3D view)', () => {
  it('looking around: dragging right turns the camera right, so the scene slides left on the screen', () => {
    const v = dragCamera({ yaw: 0, pitch: 0 }, 60, 0);
    assert.ok(v.yaw > 0);
    assert.equal(v.pitch, 0);
    assert.ok(computeCamera({ x: 0, z: 0 }, v.yaw, 1).target.x > 0, 'now looks toward +x');
    assert.ok(dragCamera({ yaw: 0, pitch: 0 }, -60, 0).yaw < 0, 'dragging left turns the other way');
  });

  it('dragging down lifts the camera, dragging up lowers it, both stay within the tilt limits', () => {
    const down = dragCamera({ yaw: 0, pitch: 0 }, 0, 80);
    const up = dragCamera({ yaw: 0, pitch: 0 }, 0, -80);
    assert.ok(down.pitch > 0 && up.pitch < 0);
    assert.equal(dragCamera({ yaw: 0, pitch: 0 }, 0, 100000).pitch, MAX_PITCH);
    assert.equal(dragCamera({ yaw: 0, pitch: 0 }, 0, -100000).pitch, MIN_PITCH);
    assert.equal(dragCamera({ yaw: 1.2, pitch: 0.3 }, 0, 0).yaw, 1.2, 'a still finger changes nothing');
  });

  it('turning is not limited: a full circle returns to the same view', () => {
    let yaw = 0;
    for (let i = 0; i < 100; i += 1) yaw = dragCamera({ yaw, pitch: 0 }, 2 * Math.PI / 0.008 / 100, 0).yaw;
    const a = computeCamera({ x: 0, z: 0 }, yaw, 1);
    const b = computeCamera({ x: 0, z: 0 }, 0, 1);
    assert.ok(Math.abs(a.position.x - b.position.x) < 1e-6 && Math.abs(a.position.z - b.position.z) < 1e-6);
  });

  it('pinching apart zooms in, together zooms out, within the zoom limits; a bad ratio is ignored', () => {
    assert.ok(pinchZoom(1, 1.2) > 1 && pinchZoom(1, 0.8) < 1);
    assert.equal(pinchZoom(1, 100), MAX_ZOOM);
    assert.equal(pinchZoom(1, 0.001), MIN_ZOOM);
    assert.equal(pinchZoom(1.3, Number.NaN), 1.3);
    assert.equal(pinchZoom(1.3, 0), 1.3);
    assert.equal(pinchZoom(1.3, -2), 1.3);
  });
});

describe('name tags in a crowd', () => {
  const tag = (id: string, x: number, y: number, far: number, self = false) => ({ id, x, y, far, self });
  it('the nearest keeps its place, others move up a line, none covers another or the buttons at the top', () => {
    const out = arrangeTags([tag('far', 100, 300, 9), tag('near', 104, 302, 2), tag('me', 300, 300, 0, true), tag('high', 100, 90, 3)], 112);
    assert.equal(out.find((t) => t.id === 'near')!.y, 302);
    assert.ok(out.find((t) => t.id === 'far')!.y <= 302 - TAG_HEIGHT);
    assert.equal(out.some((t) => t.id === 'high'), false);
    // who speaks keeps a tag, below the buttons
    const speaks = arrangeTags([{ ...tag('high', 100, 90, 3), say: 'Hello' }], 112);
    assert.equal(speaks.length, 1);
    assert.ok(speaks[0]!.y > 112);
    const crowd = arrangeTags(Array.from({ length: 12 }, (_, i) => tag(`p${i}`, 100 + i, 300, i)), 0);
    for (const a of crowd) for (const b of crowd) if (a !== b) assert.ok(Math.abs(a.y - b.y) >= TAG_HEIGHT);
    assert.ok(crowd.length >= 3);
  });
});

describe('name tag taps', () => {
  const tags: TagSpot[] = [
    { id: 'me', x: 200, y: 300, self: true },
    { id: 'kai', x: 100, y: 200, self: false },
    { id: 'lea', x: 150, y: 210, self: false },
  ];

  it('a tap on a tag picks that player', () => {
    assert.equal(tagAt(tags, 100, 190), 'kai');
  });

  it('a tap a little outside the box still counts (a finger is wide)', () => {
    assert.equal(tagAt(tags, 100 - 60 - 6, 190), 'kai');
  });

  it('a tap in empty space picks nobody', () => {
    assert.equal(tagAt(tags, 20, 20), null);
    assert.equal(tagAt(tags, 100, 260), null);
  });

  it('your own tag is never a target', () => {
    assert.equal(tagAt(tags, 200, 290), null);
  });

  it('overlapping tags: the nearest centre wins', () => {
    assert.equal(tagAt(tags, 118, 200), 'kai');
    assert.equal(tagAt(tags, 135, 200), 'lea');
  });
});
