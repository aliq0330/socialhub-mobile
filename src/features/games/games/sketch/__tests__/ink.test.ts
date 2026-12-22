import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { WORDS } from '../engine/words.ts';
import { apply, blank, partOf, pathOf, readPacket, shapeAt, unpack, type Ink } from '../view/ink.ts';
import { features, openNet, recognise, type PackedNet } from '../view/recognise.ts';

const file = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8')) as unknown;
const net = openNet(file('../../../../../../assets/games/sketch/net.json') as PackedNet);
const doodles = file('../../../../../../assets/games/sketch/doodles.json') as Record<string, string[]>;

describe('sketch: ink', () => {
  const run = (list: unknown[], from: Ink = blank(1)) => list.reduce<Ink>((ink, raw) => { const m = readPacket(raw); return m ? apply(ink, m) : ink; }, from);
  const square = { turn: 1, k: 'pts', id: 1, c: 3, w: 1, at: 0, p: [100, 100, 500, 100, 900, 100, 900, 500, 900, 900, 500, 900, 100, 900, 100, 120] };
  it('grows, fills, takes back and clears the same way on both sides', () => {
    const ink = run([square, { turn: 1, k: 'pts', id: 2, c: 0, w: 0, at: 0, p: [5, 5] }, { turn: 1, k: 'pts', id: 2, c: 0, w: 0, at: 2, p: [9, 9] }]);
    assert.deepEqual(ink.strokes[1]!.p, [5, 5, 9, 9]);
    assert.equal(shapeAt(ink, 400, 400), 1);
    assert.equal(shapeAt(ink, 20, 950), null);
    assert.equal(run([{ turn: 1, k: 'fill', id: 1, c: 5 }], ink).strokes[0]!.f, 5);
    assert.equal(run([{ turn: 1, k: 'fill', id: null, c: 9 }], ink).paper, 9);
    assert.equal(run([{ turn: 1, k: 'undo' }], ink).strokes.length, 1);
    assert.equal(run([{ turn: 1, k: 'clear' }], ink).strokes.length, 0);
    assert.deepEqual(run([{ turn: 1, k: 'all', paper: null, strokes: ink.strokes }]), ink);
    assert.deepEqual(run([{ ...square, turn: 2 }], ink), ink, 'another turn');
  });
  it('refuses what is not a drawing', () => {
    for (const x of [null, 1, 'x', {}, { ...square, p: [1] }, { ...square, p: [1, 2000] }, { ...square, c: 99 }, { ...square, id: 'a' }, { turn: 1, k: 'all', paper: null, strokes: [{}] }, { turn: 1, k: 'all', paper: null, strokes: Array(900).fill(square) }]) assert.equal(readPacket(x), null);
  });
  it('makes a path', () => { assert.equal(pathOf([1, 2]), 'M1 2h.1'); assert.match(pathOf([0, 0, 10, 0, 10, 10], true), /^M0 0Q10 0 10 5L10 10Z$/); });
  it('the computer has drawings for every word it may choose, inside the paper', () => {
    for (const w of WORDS) if (w.art) {
      assert.ok(doodles[w.art]!.length >= 1, w.art);
      for (const d of doodles[w.art]!) for (const s of unpack(d)) assert.ok(s.length >= 2 && s.every((x) => x >= 0 && x <= 1000), w.art);
    }
    const all = unpack(doodles.cat![0]!);
    const ink = () => ({ c: 0, w: 1 });
    assert.equal(partOf(all, 0, ink).length, 0);
    const n = (x: number) => partOf(all, x, ink).reduce((a, s) => a + s.p.length, 0);
    assert.ok(n(0.3) < n(0.7) && n(0.7) < n(1));
    assert.equal(partOf(all, 1.2, ink).length, all.length);
  });
});

describe('sketch: recogniser', () => {
  it('computes the features the network was trained with', () => {
    for (const x of file('./sample.json') as { name: string; drawing: number[][][]; features: number[] }[]) {
      const f = features(x.drawing.map(([a, b]) => a!.flatMap((v, i) => [v, b![i]!])));
      x.features.forEach((v, i) => assert.ok(Math.abs(v - f[i]!) < 0.002, `${x.name} ${i}: ${v} ${f[i]}`));
    }
  });
  it('knows most of the drawings the computer makes', () => {
    let top = 0; let all = 0;
    for (const [name, list] of Object.entries(doodles)) for (const d of list) { all += 1; if (recognise(net, unpack(d)).slice(0, 5).some((x) => x.art === name)) top += 1; }
    assert.ok(top / all > 0.85, `${top}/${all}`);
  });
});
