import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, it } from 'node:test';

import { BAR, BTN, MOUTH, headballSim, type HeadState } from '../engine/sim.ts';
import { PAD_KEYS, dropped, fromSaved, keyWidth, mirrored, padArea, settled, standard, steerAt, toSaved, type PadArea, type Places } from '../pad.ts';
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
    assert.equal(headballSim.clean([64]), null);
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

const SCREENS: [name: string, w: number, h: number][] = [['iPhone 14 Pro', 734, 393], ['iPhone SE', 635, 375], ['small Android', 608, 360], ['fitting room', 390, 390]];
const areas = (): PadArea[] => [...SCREENS.flatMap(([, w, h]) => [padArea(w, h, true, false), padArea(w, h, true, true)]), ...[390, 375, 360, 320, 430].flatMap((w) => [padArea(w - 28, 800, false, false), padArea(w - 28, 800, false, true)])];
const free = (p: Places, a: PadArea) => {
  for (const k of PAD_KEYS) {
    assert.ok(p[k][0] - keyWidth(k, a) / 2 >= -0.6 && p[k][0] + keyWidth(k, a) / 2 <= a.w + 0.6 && p[k][1] - a.u / 2 >= -0.6 && p[k][1] + a.u / 2 <= a.h + 0.6, `${k} leaves the strip ${a.w}x${a.h}`);
    for (const q of PAD_KEYS) if (q !== k) assert.ok(Math.abs(p[k][0] - p[q][0]) >= (keyWidth(k, a) + keyWidth(q, a)) / 2 - 0.6 || Math.abs(p[k][1] - p[q][1]) >= a.u - 0.6, `${k} lies on ${q} (${a.w}x${a.h}, ${a.u})`);
  }
};

describe('head football: the strip with the buttons', () => {
  it('fits every phone, upright and on its side, normal and large', () => {
    for (const a of areas()) { free(standard(a), a); assert.ok(a.u >= 42, `${a.u} points are too small for a thumb`); }
  });
  it('a button dropped on another one changes places with it', () => {
    const a = padArea(734, 393, true, false);
    const p = standard(a);
    const q = dropped(p, 'jump', p.high[0] + 5, p.high[1], a);
    free(q, a);
    assert.ok(Math.abs(q.jump[0] - p.high[0]) < 1 && Math.abs(q.high[0] - p.jump[0]) < 1);
  });
  it('wherever a button is dropped, nothing overlaps and nothing is lost', () => {
    let r = 7;
    const rand = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    for (const a of areas()) {
      let p = standard(a);
      for (let i = 0; i < 120; i += 1) {
        p = dropped(p, PAD_KEYS[Math.floor(rand() * 6)]!, (rand() * 1.4 - 0.2) * a.w, (rand() * 1.4 - 0.2) * a.h, a);
        free(p, a);
      }
      const back = fromSaved(JSON.parse(JSON.stringify(toSaved(p, a))), a);
      for (const k of PAD_KEYS) assert.ok(Math.abs(back[k][0] - p[k][0]) < 1.5 && Math.abs(back[k][1] - p[k][1]) < 1.5, k);
    }
  });
  it('a layout made on one phone also fits another one, a broken one is the standard', () => {
    const a = padArea(734, 393, true, false);
    const saved = toSaved(dropped(standard(a), 'super', 300, 30, a), a);
    for (const b of areas()) free(fromSaved(saved, b), b);
    for (const bad of [null, 5, {}, { left: [2, 2] }, { ...saved, jump: ['x', 0] }]) assert.deepEqual(fromSaved(bad, a), standard(a));
  });
  it('for the other hand the strip is mirrored, but left stays left', () => {
    for (const a of areas()) {
      const m = mirrored(standard(a), a);
      free(m, a);
      assert.ok(m.left[0] < m.right[0] && m.left[0] > m.high[0]);
      assert.deepEqual(mirrored(m, a), standard(a));
    }
  });
  it('a thumb that slides from one arrow to the other changes the direction', () => {
    const a = padArea(734, 393, true, false);
    const p = standard(a);
    assert.equal(steerAt(p.left[0], 20, p), -1);
    assert.equal(steerAt(p.right[0] - 5, 90, p), 1);
    assert.ok(settled(p, a));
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
