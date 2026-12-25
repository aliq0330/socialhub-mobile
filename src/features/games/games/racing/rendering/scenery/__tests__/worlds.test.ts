import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { edges, pointAt } from '../../../engine/trackGeometry.ts';
import { getTrack, TRACKS } from '../../../engine/tracks.ts';
import { makeLand } from '../ground.ts';
import { lightningAt, underWeather, weatherOf } from '../weather.ts';

describe('the six racing worlds', () => {
  it('every circuit has a world of its own', () => {
    assert.equal(TRACKS.length, 6);
    assert.equal(new Set(TRACKS.map((t) => t.look.kind)).size, 6);
  });

  for (const def of TRACKS) {
    it(`${def.id}: the land never stands above the road, water never covers it`, () => {
      const t = getTrack(def.id);
      const land = makeLand(def, t);
      for (let s = 0; s < t.length; s += 9) {
        const p = pointAt(t, s);
        const wide = edges(t, s).road;
        if (t.tunnel[Math.floor(s / t.spacing) % t.n]) continue; // the mountain is above it there
        for (const lat of [-wide, -wide / 2, 0, wide / 2, wide]) {
          const x = p.x - p.tz * lat,
            z = p.z + p.tx * lat;
          assert.ok(land.heightAt(x, z) < p.y + p.bank * lat + 0.02, `land ${land.heightAt(x, z)} over road ${p.y} at ${s}, ${lat}`);
          for (const w of land.water) assert.ok(!(x > w.minx && x < w.maxx && z > w.minz && z < w.maxz) || w.level < p.y - 0.3, `water at ${s}`);
        }
      }
    });
  }

  it('the weather of a race comes from its number alone, each world has at least two, and rain wets the road', () => {
    for (const { look } of TRACKS) {
      const seen = new Set<string>();
      for (let seed = 0; seed < 200; seed++) {
        const w = weatherOf(look.kind, seed);
        assert.equal(w, weatherOf(look.kind, seed));
        seen.add(`${w.id} ${w.air}`);
        assert.ok(underWeather(look, w).wet >= look.wet);
        if (w.air === 'rain') assert.ok(underWeather(look, w).wet >= 0.5);
      }
      assert.ok(seen.size >= 2, look.kind);
    }
  });

  it('lightning is a short flash now and then', () => {
    let lit = 0;
    for (let t = 0; t < 120; t += 1 / 60) {
      const k = lightningAt(t);
      assert.ok(k >= 0 && k <= 1);
      if (k > 0.1) lit++;
    }
    assert.ok(lit > 60 && lit < 600, `${lit} pictures of 7200`);
  });
});
