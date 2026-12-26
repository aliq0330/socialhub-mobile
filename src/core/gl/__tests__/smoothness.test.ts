import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { createGovernor } from '../governor.ts';
import { FIRST_MS, createSmoothness } from '../smoothness.ts';

describe('how smoothly a view ran', () => {
  const run = (s: ReturnType<typeof createSmoothness>, ms: number, times: number) => { let out = null; for (let i = 0; i < times; i += 1) out = s.frame(ms) ?? out; return out; };
  it('answers after a minute: pictures a second, the longest one, stops a minute', () => {
    const s = createSmoothness();
    assert.equal(run(s, 20, 1500), null);
    assert.equal(s.frame(250), null);
    const out = run(s, 20, Math.ceil((FIRST_MS - 30_250) / 20));
    assert.ok(out && out.fps > 49 && out.fps < 50.1, JSON.stringify(out));
    assert.equal(out.ms, 250);
    assert.ok(out.stops > 0.9 && out.stops <= 1);
  });
  it('a rest is not a stop, and a short look says nothing', () => {
    const s = createSmoothness();
    assert.equal(s.frame(60_000), null);
    assert.equal(s.frame(0), null);
    run(s, 16, 100);
    assert.equal(s.rest(), null);
    run(s, 16, 1500);
    assert.equal(s.rest()?.ms, 16);
  });
});

describe('saving power', () => {
  it('halves the pictures while the phone saves, and gives them back at once', () => {
    let saving = false;
    const g = createGovernor({ measures: false, saving: () => saving });
    let now = 1000;
    const drawn = () => { let n = 0; for (let i = 0; i < 60; i += 1) { now += 1000 / 60; if (g.due(now)) { n += 1; g.frame(now, 1, 0, true); } } return n; };
    const all = drawn();
    saving = true;
    assert.ok(Math.abs(drawn() - all / 2) <= 2);
    saving = false;
    assert.ok(drawn() >= all - 1);
  });
});

describe('what a phone does not have', () => {
  // expo-gl has no `gl.canvas`: three.js reads it in `resetState`, and every game stopped with "Cannot read property 'width' of undefined".
  it('nothing in the app resets a renderer through the canvas', () => {
    const src = new URL('../../../', import.meta.url);
    const found = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !f.includes('__tests__'))
      .filter((f) => /\.resetState\(\);/.test(readFileSync(new URL(f, src), 'utf8')));
    assert.deepEqual(found, []);
  });
});
