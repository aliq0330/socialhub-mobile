import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import * as THREE from 'three';

import { BUILT_IN_LAYOUTS } from '../../../engine/layouts/index.ts';
import { BEACH_PIER, BEACH_SEA_MIN_Z } from '../../../engine/layouts/beach.ts';
import { buildAtmosphere, SEA_Y, SKY_RADIUS } from '../atmosphere.ts';
import { buildDecor } from '../buildDecor.ts';
import { CAMERA_FAR } from '../camera.ts';
import { BEACH_ATMOSPHERE, BEACH_SUN } from '../decor/beach.ts';
import { decorFor } from '../decor/index.ts';
import { crownShadow, postShadow, shadowReach, unitSun } from '../decor/sun.ts';
import { sceneClock, shadeMaterial, windMaterial } from '../threeShared.ts';

const layout = BUILT_IN_LAYOUTS.find((l) => l.venueId === 'beach')!;
const decor = decorFor(layout)!;

describe('painted shadows follow the sun', () => {
  const sun = unitSun([0, 1, 1]); // 45 degrees up, due north

  it('a point h metres up throws its shadow h / tan(elevation) away, on the far side from the sun', () => {
    const r = shadowReach(sun, 2);
    assert.ok(Math.abs(r.length - 2) < 1e-9, String(r.length));
    assert.ok(Math.abs(Math.abs(r.heading) - Math.PI) < 1e-9, `heading ${r.heading}`); // south (-z)
    assert.ok(shadowReach(unitSun([0, 1, 0.5]), 2).length < r.length, 'a higher sun throws a shorter shadow');
    assert.equal(shadowReach([0, 0, 1], 2).length, 0, 'a sun on the horizon throws none at all (no endless streaks)');
  });

  it('a crown shadow moves away from the sun; a post shadow runs from the foot to the tip', () => {
    const c = crownShadow(sun, 3, 4, 1, 2);
    assert.ok(Math.abs(c.x - 3) < 1e-9 && Math.abs(c.z - 2) < 1e-9, `${c.x},${c.z}`);
    assert.ok(c.stretch >= 1 && c.stretch <= 1.6);
    const p = postShadow(sun, 0, 0, 0.1, 2);
    assert.ok(Math.abs(p.z + 1) < 1e-9 && Math.abs(p.x) < 1e-9, 'centred half way to the tip');
    assert.ok(Math.abs(p.r * p.stretch - 1) < 1e-9, 'reaches 1 m each way from its centre');
  });

  it('the beach sun is over the sea, high enough for short shadows, and every shadow with a heading falls away from it', () => {
    const [sx, sy, sz] = BEACH_SUN;
    assert.ok(Math.abs(Math.hypot(sx, sy, sz) - 1) < 1e-9);
    const elevation = Math.asin(sy) * (180 / Math.PI);
    assert.ok(elevation > 35 && elevation < 65, `elevation ${elevation}`);
    assert.ok(sz > 0, 'north: behind the sea, so the shore view looks towards the light');
    const away = shadowReach(BEACH_SUN, 1).heading;
    const sunShadows = decor.parts.filter((p) => p.shape === 'blob' && p.ry !== undefined && (p.size[2] ?? 1) > 1.05 && Math.abs(p.ry - away) < 1e-9);
    assert.ok(sunShadows.length >= 16, `palm, parasol and tower shadows: ${sunShadows.length}`);
  });

  it('painted shadows are drawn from above (the soft shapes face down; a one-sided material hid every one of them)', () => {
    assert.equal(shadeMaterial().side, THREE.DoubleSide);
  });
});

describe('the beach moves in the wind', () => {
  it('palms, beach grass and two flags sway; each palm moves around its own foot', () => {
    const kinds = new Map<string, number>();
    for (const p of decor.parts) if (p.sway) kinds.set(p.sway.kind, (kinds.get(p.sway.kind) ?? 0) + 1);
    assert.equal(kinds.get('tree'), 6 * 11, 'six palms of eleven parts');
    assert.ok((kinds.get('grass') ?? 0) >= 20);
    assert.equal(kinds.get('flag'), 10, 'two flags of five strips');
    const feet = new Set(decor.parts.filter((p) => p.sway?.kind === 'tree').map((p) => `${p.sway!.x},${p.sway!.z}`));
    assert.equal(feet.size, 6);
    for (const p of decor.parts) {
      if (!p.sway) continue;
      assert.ok(!p.unlit, 'only lit parts sway');
      if (p.sway.kind === 'flag') assert.ok(p.z <= p.sway.z + 1e-9, 'a flag blows inland, away from the sea');
      else assert.ok(Math.hypot(p.x - p.sway.x, p.z - p.sway.z) < 1.5, 'a part sways around a base under it');
    }
  });

  it('the swaying parts become one more mesh with their base and kind on every vertex; the budget still holds', () => {
    const owned: THREE.BufferGeometry[] = [];
    const built = buildDecor(decor, owned);
    const meshes = Object.values(built.groups).flatMap((g) => g!.children as THREE.Mesh[]);
    assert.ok(meshes.length <= 22, `${meshes.length} meshes`);
    const wind = meshes.filter((m) => m.material === windMaterial());
    assert.equal(wind.length, 1);
    const g = wind[0]!.geometry;
    const n = g.getAttribute('position').count;
    assert.equal(g.getAttribute('aSwayBase').count, n);
    assert.equal(g.getAttribute('aSwayKind').count, n);
    for (const m of owned) m.dispose();
  });
});

describe('the beach atmosphere: sky, sea, gulls and sand', () => {
  it('the static sea is gone from the decoration: the shader draws it from the shore line out', () => {
    assert.equal(BEACH_ATMOSPHERE.sea!.shoreZ, BEACH_SEA_MIN_Z);
    for (const p of decor.parts) {
      const flatOnWater = p.shape === 'box' && p.z > BEACH_SEA_MIN_Z && p.y < 0.05 && (p.size[1] ?? 1) < 0.03;
      assert.ok(!flatOnWater, `an old sea band, foam line or sparkle at ${p.x},${p.z} ${p.color}`);
    }
    assert.equal(decor.atmosphere, BEACH_ATMOSPHERE);
    assert.equal(decor.palette.fog, BEACH_ATMOSPHERE.sky.horizon, 'the fog and the haze at the horizon are the same colour');
  });

  it('the sea lies clear of the sand and under the pier planks; the sky dome fits inside the far plane', () => {
    assert.ok(SEA_Y >= 0.008, 'at least 8 mm over the sand (RULES K.5)');
    assert.ok(SEA_Y < BEACH_PIER.height - 0.04 - 0.008, 'under the underside of the planks');
    assert.ok(SKY_RADIUS < CAMERA_FAR - 5);
  });

  it('gulls circle over the water, well above heads', () => {
    assert.ok(BEACH_ATMOSPHERE.gulls.length >= 5);
    for (const g of BEACH_ATMOSPHERE.gulls) {
      assert.ok(g.z - g.r > BEACH_SEA_MIN_Z + 4, `gull circle at z ${g.z}`);
      assert.ok(g.y > 6 && g.y < 20);
      assert.ok(g.speed !== 0 && Math.abs(g.speed) < 1);
    }
  });

  it('builds three meshes on the shared clock and a sand material for the ground; the sky follows the camera', () => {
    const air = buildAtmosphere(BEACH_ATMOSPHERE);
    assert.equal(air.objects.length, 3, 'sky, sea, gulls');
    assert.ok(air.ground instanceof THREE.MeshLambertMaterial);
    for (const o of air.objects) {
      const m = (o as THREE.Mesh).material as THREE.ShaderMaterial;
      assert.equal(m.uniforms.uClock, sceneClock, 'every moving material reads the one clock the render loop sets');
    }
    air.follow(new THREE.Vector3(3, 2, -5));
    assert.deepEqual(air.objects[0]!.position.toArray(), [3, 2, -5]);
    air.dispose();
  });
});
