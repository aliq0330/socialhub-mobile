import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { COURSE_IDS, COURSES, RIDER_IDS } from '../../engine/rules.ts';
import { buildRoad, frame } from '../path.ts';
import { RIDERS, RIVAL_OF } from '../../riders.ts';

describe('the roads in space', () => {
  for (const course of COURSE_IDS) {
    it(`${course}: smooth, as long as the rules say, upside down only where nothing has to be jumped`, () => {
      const road = buildRoad(course);
      const { length, calm } = COURSES[course];
      assert.ok(Math.abs(road.length - length) < 1);
      const a = frame();
      const b = frame();
      for (let s = 0; s < length; s += 4) {
        road.at(s, a);
        road.at(s + 4, b);
        const d = a.p.distanceTo(b.p);
        assert.ok(d > 3.7 && d < 4.05, `${s}: ${d.toFixed(2)} m instead of 4`);
        assert.ok(a.f.dot(b.f) > 0.94, `${s}: bends too sharply`);
        assert.ok(Math.abs(a.f.dot(a.u)) < 1e-3 && Math.abs(a.u.length() - 1) < 1e-3, `${s}: square frame`);
        if (!calm.some(([x, y]) => s >= x && s <= y)) assert.ok(a.u.y > 0.55, `${s}: tilted outside a calm stretch (${a.u.y.toFixed(2)})`);
      }
    });
  }
});

describe('the couriers', () => {
  it('each have a rival, and nobody races against themselves', () => {
    for (const r of RIDER_IDS) assert.ok(RIDERS[RIVAL_OF[r]] && RIVAL_OF[r] !== r, r);
  });
});
