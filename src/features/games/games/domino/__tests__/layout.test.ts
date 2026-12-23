import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { playOut, seeded } from '../../../referee/playout.ts';
import { TILES, dominoEngine, type Laid, type State } from '../engine/engine.ts';
import { bounds, handSpots, layout, trayHeight } from '../view/layout.ts';

const boxes = (chain: readonly Laid[], limit: number) => layout(chain, limit).map((p) => {
  const along = Math.abs(Math.sin(p.yaw)) > 0.5;
  return { p, w: along ? 1 : 0.5, h: along ? 0.5 : 1 };
});

describe('domino: how the chain lies', () => {
  const chains: Laid[][] = [];
  for (let seed = 1; seed <= 25; seed += 1) playOut(dominoEngine, ['a', 'b', 'c', 'd'].slice(0, 2 + (seed % 3)), { target: 50 }, seed, { each: (s) => { const c = (s.state as State).chain; if (c.length > 6) chains.push(c); } });

  it('no two tiles lie on each other and none leaves the table', () => {
    assert.ok(chains.length > 200);
    for (const limit of [4, 7]) {
      for (const c of chains) {
        const b = boxes(c, limit);
        for (let i = 0; i < b.length; i += 1) for (let j = 0; j < i; j += 1) {
          const [m, n] = [b[i]!, b[j]!];
          assert.ok(Math.abs(m.p.x - n.p.x) > m.w + n.w - 0.01 || Math.abs(m.p.z - n.p.z) > m.h + n.h - 0.01, `tiles ${j} and ${i} of ${c.length}`);
        }
        const e = bounds(b.map((x) => x.p));
        assert.ok(e.left >= -limit - 1.01 && e.right <= limit + 1.01);
      }
    }
  });
  it('the numbers that touch are the same', () => {
    for (const c of chains) {
      const list = layout(c);
      const ends = (i: number) => { const p = list[i]!; const [a, b] = TILES[p.tile]!; return [{ n: b, x: p.x + Math.sin(p.yaw) * 0.5, z: p.z + Math.cos(p.yaw) * 0.5 }, { n: a, x: p.x - Math.sin(p.yaw) * 0.5, z: p.z - Math.cos(p.yaw) * 0.5 }]; };
      for (const side of ['l', 'r'] as const) {
        const arm = [0, ...c.map((_, i) => i).slice(1).filter((i) => c[i]!.side === side)];
        for (let k = 1; k < arm.length; k += 1) {
          const near = ends(arm[k - 1]!).flatMap((p) => ends(arm[k]!).map((q) => ({ p, q, d: Math.hypot(p.x - q.x, p.z - q.z) }))).sort((x, y) => x.d - y.d);
          // Beside a tile that lies across two halves can be equally near.
          assert.ok(near.filter((x) => x.d < near[0]!.d + 0.001).some((x) => x.p.n === x.q.n), JSON.stringify(near[0]));
          assert.ok(near[0]!.d < 1.2);
        }
      }
    }
  });
  it('a hand always fits the screen', () => {
    const rand = seeded(3);
    for (let n = 1; n <= 24; n += 1) {
      const width = 320 + Math.floor(rand() * 700);
      const high = trayHeight(n);
      const s = handSpots(n, width, 500, high);
      assert.equal(s.length, n);
      for (const p of s) assert.ok(p.x - p.w / 2 >= 4 && p.x + p.w / 2 <= width - 4 && p.y - p.w >= 498 && p.y + p.w <= 502 + high && p.w >= 24, `${n} ${JSON.stringify(p)}`);
    }
  });
});
