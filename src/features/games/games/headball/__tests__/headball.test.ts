import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, it } from 'node:test';

import { BAR, BTN, MOUTH, headballSim, type HeadState } from '../engine/sim.ts';
import { MOST_INPUT } from '../engine/skills.ts';
import { dropped, fromSaved, groundOf, mirrored, rectsOf, standard, toSaved } from '../../../kit/arena/keys.ts';
import { headballKeys, PAD_KEYS, steerAt } from '../keys.ts';
import { EYES, FLESH, HAIR, SHIRT, SKIN } from '../skins.ts';
import { mouthAt, mouthPlace } from '../view/face.ts';

/** One shot of the left player with the ball in front of the boot; the other one stands in his own goal. */
function shot(button: number, x: number, rival = 4.3, high = 0.3): { s: HeadState; top: number; low: number } {
  const s = headballSim.create({ extras: 'off' }, 1);
  s.hold = 0;
  s.men[0].x = x; s.men[1].x = rival; s.ball = [x + 0.62, high, 0, 0];
  headballSim.step(s, [[button], [0]]);
  let [top, low] = [0, 9];
  for (let i = 0; i < 45 && s.score[0] === 0; i += 1) { headballSim.step(s, [[button], [0]]); if (s.ball[0] < rival - 1) { top = Math.max(top, s.ball[1]); if (i > 10) low = Math.min(low, s.ball[1]); } }
  return { s, top, low };
}

describe('head football: two kinds of shot', () => {
  it('the flat one stays under the crossbar and is faster, the high one goes over a rival', () => {
    const flat = shot(BTN.low, -2);
    const high = shot(BTN.kick, -2);
    assert.ok(flat.top < 1.1, `flat: ${flat.top}`);
    assert.ok(high.top > BAR, `high: ${high.top}`);
    assert.equal(flat.s.kicks[0], 1);
    assert.equal(high.s.kicks[0], 1);
  });
  it('a rival right in front stops the flat one and is passed by the high one', () => {
    const over = shot(BTN.kick, -3, -0.2);
    const into = shot(BTN.low, -3, -0.2);
    assert.ok(over.s.ball[0] > 0.5, `over: ${over.s.ball[0]}`);
    assert.ok(into.s.ball[0] < 0.5, `into: ${into.s.ball[0]}`);
  });
  it('a flat shot at an empty goal is a goal', () => {
    const s = headballSim.create({ extras: 'off' }, 1);
    s.hold = 0;
    s.men[0].x = 1; s.men[1].x = -3; s.ball = [1.62, 0.3, 0, 0];
    headballSim.step(s, [[BTN.low], [0]]);
    for (let i = 0; i < 60 && s.score[0] === 0; i += 1) headballSim.step(s, [[BTN.low], [0]]);
    assert.equal(s.score[0], 1);
  });
  it('one press is one shot, whichever button; both at once is the high one', () => {
    const s = headballSim.create({ extras: 'off' }, 1);
    s.hold = 0;
    for (let i = 0; i < 80; i += 1) headballSim.step(s, [[BTN.low | BTN.kick], [0]]);
    assert.equal(s.men[0].flat, 0);
    assert.equal(s.men[0].kick, 0);
  });
  it('the server takes the new button and nothing above it', () => {
    assert.deepEqual(headballSim.clean([BTN.low | BTN.right]), [34]);
    assert.deepEqual(headballSim.clean([BTN.second]), [64]);
    assert.equal(headballSim.clean([MOST_INPUT]), null);
    assert.equal(headballSim.clean([-1]), null);
  });
  it('the computer uses both shots', () => {
    const seen = { high: 0, flat: 0 };
    for (let seed = 1; seed <= 6; seed += 1) {
      const s = headballSim.create({ length: 60 }, seed);
      let r = seed;
      const rand = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
      const memory = [{}, {}];
      for (let i = 0; i < 60 * 60 && s.won === null; i += 1) {
        headballSim.step(s, [headballSim.bot(s, 0, 'hard', memory[0]!, rand), headballSim.bot(s, 1, 'medium', memory[1]!, rand)]);
        for (const e of s.ev) if (e[0] === s.k && e[1] === 'kick') seen[e[4] === 2 ? 'flat' : 'high'] += 1;
      }
    }
    assert.ok(seen.high > 5 && seen.flat > 5, JSON.stringify(seen));
  });
});

/** That the keys fit, never overlap and come back from memory is tested for all games in `kit/arena/__tests__/keys.test.ts`. */
describe('head football: the strip with the keys', () => {
  const flat = { top: 0, bottom: 21, left: 59, right: 59 };
  const g = groundOf(headballKeys, 852, 393, flat, false);
  it('a thumb that slides from one arrow to the other changes the direction', () => {
    const at = rectsOf(g, standard(g));
    assert.equal(steerAt(at.left!.x + 10, at.left!.y, at), -1);
    assert.equal(steerAt(at.right!.x + at.right!.w / 2 - 5, at.right!.y + 60, at), 1);
  });
  it('a layout kept by an older version (without sizes) still stands', () => {
    const now = toSaved(g, dropped(g, standard(g), 'jump', standard(g).high![0], standard(g).high![1]));
    const old = Object.fromEntries(Object.entries(now).map(([k, v]) => [k, v.slice(0, 2)]));
    const p = fromSaved(g, old);
    for (const k of PAD_KEYS) assert.ok(Math.abs(p[k]![0] - now[k]![0]! * g.field.w) < 1.5 && p[k]![2] === 1, k);
  });
  it('for the other hand left stays left of right', () => {
    const m = mirrored(g, standard(g));
    assert.ok(m.left![0] < m.right![0] && m.left![0] > m.high![0]);
  });
});

describe('head football: the sculpted players', () => {
  const dir = new URL('../../../../../../assets/games/headball/', import.meta.url);
  const read = (name: string) => {
    const b = readFileSync(new URL(name, dir));
    const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) as { scenes: { extras: Record<string, unknown> }[]; nodes: { name: string; mesh: number; translation: number[]; scale: number[] }[]; meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[]; accessors: { bufferView: number; count: number }[]; bufferViews: { byteOffset: number }[]; skins?: unknown[]; animations?: unknown[] };
    return { json, bin: b.subarray(28 + b.readUInt32LE(12)) };
  };
  it('every head of the settings and the store has its model, its hair and its eyes; light enough for an old phone', () => {
    for (const id of Object.keys(HAIR)) {
      const url = new URL(`heads/${id}.glb`, dir);
      assert.ok(existsSync(url), id);
      assert.ok(statSync(url).size < 360_000, `${id}: ${statSync(url).size}`);
      assert.ok(EYES[id], id);
      const { json } = read(`heads/${id}.glb`);
      assert.ok(!json.skins && !json.animations);
      const names = json.nodes.map((n) => n.name);
      for (const n of ['skin', 'brow']) assert.ok(names.includes(n), `${id}: ${n}`);
      const triangles = json.meshes.reduce((n, m) => n + json.accessors[m.primitives[0]!.indices]!.count / 3, 0);
      assert.ok(triangles < 22_000, `${id}: ${triangles} triangles`);
      for (const k of ['eye', 'eyeR', 'brow', 'mouth']) assert.ok(json.scenes[0]!.extras[k] !== undefined, `${id}: ${k}`);
    }
    assert.deepEqual(read('body.glb').json.nodes.map((n) => n.name), ['trunk', 'arm', 'leg']);
    assert.deepEqual(Object.keys(FLESH), Object.keys(SKIN));
    assert.ok(SHIRT.blue);
  });
  it('the mouth of every head shuts: the lips meet and nothing outside the mouth moves', () => {
    for (const id of Object.keys(HAIR)) {
      const { json, bin } = read(`heads/${id}.glb`);
      const node = json.nodes.find((n) => n.name === 'skin')!;
      const a = json.accessors[json.meshes[node.mesh]!.primitives[0]!.attributes.POSITION!]!;
      const start = json.bufferViews[a.bufferView]!.byteOffset;
      const mouth = json.scenes[0]!.extras.mouth as number;
      const gap = { open: 9, shut: 9 };
      let moved = 0;
      const [upper, lower] = [{ open: 9, shut: 9 }, { open: -9, shut: -9 }];
      for (let i = 0; i < a.count; i += 1) {
        const [x, y, z] = [0, 1, 2].map((k) => (bin.readInt16LE(start + i * 8 + k * 2) / 32767) * node.scale[k]! + node.translation[k]!) as [number, number, number];
        const p = mouthPlace(x, y, z, mouth);
        if (!p) continue;
        moved += 1;
        const to = [0, 0, 0];
        mouthAt(p, 1, 0, to, 0);
        assert.ok(Math.abs(to[1]! - y) < 1e-6, 'as made');
        mouthAt(p, 0, 0, to, 0);
        // The lips themselves, in the middle.
        if (Math.abs(z) > 0.05 || x < 0.475) continue;
        if (y > mouth && y < mouth + 0.12) { upper.open = Math.min(upper.open, y); upper.shut = Math.min(upper.shut, to[1]!); }
        else if (y <= mouth && y > mouth - 0.12) { lower.open = Math.max(lower.open, y); lower.shut = Math.max(lower.shut, to[1]!); }
      }
      gap.open = upper.open - lower.open;
      gap.shut = upper.shut - lower.shut;
      assert.ok(gap.open > 0.05, `${id}: open ${gap.open}`);
      assert.ok(gap.shut < 0.022, `${id}: shut ${gap.shut}`);
      assert.ok(moved > 100 && moved < a.count * 0.6, `${id}: ${moved} of ${a.count}`);
    }
  });
  it('the goal mouth of the scene and of the rules is one', () => { assert.ok(MOUTH > 4 && BAR > 2); });
});
