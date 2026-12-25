import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { HUD, STICK, THUMB, arrangeNames, facesThatFit, hudLayout } from '../hudLayout.ts';
import { WHEEL_POP } from '../wheelShape.ts';

const PHONES = [
  ['iPhone SE', 375, 667, { top: 20, bottom: 0, left: 0, right: 0 }, { top: 0, bottom: 0, left: 0, right: 0 }],
  ['iPhone 15', 393, 852, { top: 59, bottom: 34, left: 0, right: 0 }, { top: 0, bottom: 21, left: 59, right: 59 }],
  ['iPhone Pro Max', 440, 956, { top: 62, bottom: 34, left: 0, right: 0 }, { top: 0, bottom: 21, left: 62, right: 62 }],
  ['small Android', 360, 640, { top: 24, bottom: 24, left: 0, right: 0 }, { top: 24, bottom: 0, left: 0, right: 24 }],
] as const;

for (const [name, a, b, up, side] of PHONES) {
  for (const [way, w, h, insets] of [['upright', a, b, up], ['sideways', b, a, side]] as const) {
    describe(`room controls: ${name}, ${way}`, () => {
      const l = hudLayout(w, h, insets);
      const right = w - insets.right;
      it('leaves the lower right free', () => {
        assert.ok(l.thumbsLeft + THUMB < w * 0.58, 'the left hand has its side');
        if (w > h) assert.ok(l.flow.left + l.flow.width < right - 150);
      });
      it('puts nothing over the joystick', () => {
        assert.ok(l.thumbsLeft >= l.stickLeft + STICK);
        if (w > h) assert.ok(l.flow.left >= l.thumbsLeft + THUMB);
        else assert.ok(l.flow.bottom >= l.bottom + STICK && l.flow.left + l.flow.width <= right);
      });
      it('leaves room for "stand up" beside the buttons', () => assert.ok(l.sideWidth >= 128, String(l.sideWidth)));
      it('keeps the wheel on the screen, under the bars and off the left hand', () => {
        const { centreX: x, centreY: y, radius: r, tabsTop } = l.wheel;
        assert.ok(tabsTop >= l.topEdge, 'page switch');
        assert.ok(x + 136 <= right && x + r + WHEEL_POP <= right);
        assert.ok(y + r <= h);
        // only the slices next to the button may come near it; the button itself stays free
        const [bx, by] = [l.thumbsLeft + THUMB / 2, h - l.bottom - 4 - THUMB - 12 - THUMB / 2];
        assert.ok(Math.hypot(bx - x, by - y) > r + THUMB / 2 - 1, `wheel ${x},${y} r${r}, button ${bx},${by}`);
      });
      it('shows the room beside the open chat', () => {
        if (l.chatWidth !== null) assert.ok(l.chatWidth < w * 0.55);
        else assert.ok(h - l.chatHeight > l.topEdge + 80 && l.chatHeight > 260);
      });
    });
  }
}

describe('faces in the bar', () => {
  it('are as many as fit, at least one', () => {
    assert.equal(facesThatFit(60, 27), 1);
    assert.equal(facesThatFit(240, 27), 7);
    for (let w = 100; w < 500; w += 7) { const n = facesThatFit(w, 27); assert.ok(9 + (n - 1) * 25 + 30 + 8 + 27 + 14 <= w); }
  });
});

describe('names over the heads', () => {
  const top = HUD + 12;
  const put = (tags: number[], over: number[] = []) => arrangeNames(tags, 800, 400, top, tags.map(() => 40), over);
  it('leaves names alone that are in nobody’s way', () => assert.deepEqual(put([0.25, 0.5, 1, 0.75, 0.5, 1]), [0.25, 0.5, 1, 0.75, 0.5, 1]));
  it('keeps them under the bars, with the bubble above them too', () => {
    assert.ok(put([0.5, 0.05, 1])[1]! * 400 - 25 >= top);
    assert.ok(put([0.5, 0.05, 1], [33])[1]! * 400 - 25 - 33 >= top);
  });
  it('puts names that meet one below the other, and none over the edge', () => {
    const p = put([0.01, 0.4, 1, 0.02, 0.4, 1, 0.03, 0.41, 1, 0.99, 0.4, 1]);
    const ys = [p[1]!, p[4]!, p[7]!].map((y) => y * 400).sort((a, b) => a - b);
    assert.ok(ys[1]! - ys[0]! >= 25 - 1e-6 && ys[2]! - ys[1]! >= 25 - 1e-6);
    assert.ok(p[0]! * 800 >= 46 && p[9]! * 800 <= 754);
  });
  it('does not touch who is not in the picture', () => assert.deepEqual(put([0.5, 0.1, 0]), [0.5, 0.1, 0]));
});
