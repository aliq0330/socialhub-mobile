import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BAR, BIG, BIG_TALL, LINE, PAD, PAD_STEP, PAD_TALL, STICK, TABS_WIDTH, arrangeNames, hudLayout, linesThatFit } from '../hudLayout.ts';
import { WHEEL_POP } from '../wheelShape.ts';

const PHONES = [
  ['iPhone SE', 375, 667, { top: 20, bottom: 0, left: 0, right: 0 }, { top: 0, bottom: 0, left: 0, right: 0 }],
  ['iPhone 15', 393, 852, { top: 59, bottom: 34, left: 0, right: 0 }, { top: 0, bottom: 21, left: 59, right: 59 }],
  ['iPhone Pro Max', 440, 956, { top: 62, bottom: 34, left: 0, right: 0 }, { top: 0, bottom: 21, left: 62, right: 62 }],
  ['small Android', 360, 640, { top: 24, bottom: 24, left: 0, right: 0 }, { top: 24, bottom: 0, left: 0, right: 24 }],
] as const;

for (const [name, a, b, up, side] of PHONES) {
  for (const [way, w, h, insets] of [['upright', a, b, up], ['sideways', b, a, side]] as const) {
    for (const seats of [false, true]) describe(`room controls: ${name}, ${way}${seats ? ', with talking seats' : ''}`, () => {
      const l = hudLayout(w, h, insets, seats);
      const wide = w > h;
      type Box = { x0: number; y0: number; x1: number; y1: number };
      const box = (left: number, top: number, width: number, height: number): Box => ({ x0: left, y0: top, x1: left + width, y1: top + height });
      const up = (left: number, bottom: number, width: number, height: number): Box => box(left, h - bottom - height, width, height);
      const buttons: Record<string, Box> = {
        'the way out': box(l.left, l.top, PAD, PAD_TALL),
        people: box(l.right - PAD - PAD_STEP, l.top, PAD, PAD_TALL),
        menu: box(l.right - PAD, l.top, PAD, PAD_TALL),
        'expressions and moves': box(l.right - PAD, l.columnTop, PAD, l.columnBottom - l.columnTop),
        ...(seats && !wide ? { 'talking seats': box(l.left, l.seats.top, l.seats.width, 58), microphone: box(l.right - PAD, l.columnBottom + 5, PAD, PAD_TALL) } : {}),
        stick: up(l.stick.left, l.stick.bottom, STICK, STICK),
        'chat bar': up(l.bar.left, l.bar.bottom, l.bar.width, BAR),
        'big button': up(l.right - BIG, l.steps.bottom, BIG, BIG_TALL),
        ...(wide ? {} : { 'chat button': up(l.left, l.bar.bottom - 3, PAD, PAD_TALL) }),
      };
      const apart = (a: Box, b: Box) => a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0;
      it('keeps every button on the screen and off every other one', () => {
        const all = Object.entries(buttons);
        for (const [n, b] of all) assert.ok(b.x0 >= insets.left && b.x1 <= w - insets.right && b.y0 >= insets.top && b.y1 <= h, n);
        all.forEach(([n, a], i) => { for (const [m, b] of all.slice(i + 1)) assert.ok(apart(a, b), `${n} on ${m}`); });
      });
      it('puts no line of the chat and no notice on a button', () => {
        const feed = box(l.feed.left, l.feed.top, l.feed.width, l.feed.maxHeight);
        for (const [n, b] of Object.entries(buttons)) assert.ok(apart(feed, b), n);
        assert.ok(l.feed.maxHeight >= l.feed.lines * LINE + 46, 'a banner and the lines have room');
      });
      it('opens people and menu clear of the buttons that stay', () => {
        const panel = box(l.right - l.panel.width, l.panel.top, l.panel.width, l.panel.maxHeight);
        for (const n of ['the way out', 'people', 'menu', 'chat bar', 'big button', 'stick']) assert.ok(apart(panel, buttons[n]!), n);
        assert.ok(l.panel.maxHeight >= 150);
      });
      it('has room for a second and a third thing that can be done here', () => {
        assert.ok(l.steps.width >= 128, String(l.steps.width));
        const right = wide ? l.right - BIG - 8 : l.right;
        const bars = up(right - l.steps.width, l.steps.barsBottom, l.steps.width, 100);
        for (const n of ['stick', 'chat bar', 'big button', 'expressions and moves']) assert.ok(apart(bars, buttons[n]!), n);
      });
      it('keeps the wheel on the screen, off the stick and off the buttons that open it', () => {
        const { centreX: x, centreY: y, radius: r, tabsTop, tabsLeft } = l.wheel;
        const tabs = box(tabsLeft, tabsTop, TABS_WIDTH, 44);
        assert.ok(tabsTop >= l.topEdge && tabsLeft >= insets.left && y + r <= h && x + r + WHEEL_POP <= w && x - r - WHEEL_POP >= 0);
        const far = (b: Box) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - y, 0, y - b.y1));
        for (const n of ['stick', 'expressions and moves', 'people', 'menu']) {
          assert.ok(apart(tabs, buttons[n]!), `page switch on ${n}`);
          assert.ok(far(buttons[n]!) >= r, `wheel ${x},${y} r${r} on ${n}: ${far(buttons[n]!)}`);
        }
      });
      it('has eight talking seats side by side', () => {
        if (seats) assert.ok(l.seats.width >= 8 * 30 + 7 * 7, String(l.seats.width));
      });
      it('shows the room beside the open chat', () => {
        if (l.chatWidth !== null) assert.ok(l.chatWidth < w * 0.55);
        else assert.ok(h - l.chatHeight > l.topEdge + 80 && l.chatHeight > 260);
      });
    });
  }
}

it('shows fewer lines over a film', () => {
  const l = hudLayout(390, 844, { top: 47, bottom: 34, left: 0, right: 0 });
  assert.equal(linesThatFit(l, 400, 0), 3);
  assert.equal(linesThatFit(l, l.feed.top + 6 + LINE * 2, 0), 2);
  assert.equal(linesThatFit(l, l.feed.top + 60, 60), 0);
});

describe('names over the heads', () => {
  const top = 60;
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
