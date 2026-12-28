import { WHEEL_POP, wheelGeometry, type WheelGeometry } from './wheelShape.ts';

/**
 * Where things stand on the screen of a room one walks in (venue rooms, homes and the waiting rooms of the games, RULES.md C.9): the way out and the room's
 * name at the top left, the chat's lines under it; people, menu, expressions and moves at the top right; the stick at the bottom left, the chat bar at the
 * bottom and the one thing that can be done here at the bottom right. No line of the chat and no panel ever lies on a button. Pure, so it is tested
 * without a phone.
 */
export interface Insets { top: number; bottom: number; left: number; right: number }

/** The small button (a little of it is empty rim), and the step from one to the next. */
export const PAD = 52;
export const PAD_TALL = 54;
export const PAD_STEP = PAD + 7;
/** The big button for the right thumb. */
export const BIG = 84;
export const BIG_TALL = 87;
export const STICK = 124;
export const EDGE = 12;
/** The bar one writes in. */
export const BAR = 50;
const BAR_WIDE = 324;
const GAP = 7;
/** Page switch of the emote wheel. */
export const TABS_WIDTH = 272;
const FEED_WIDTH = 320;
const CHAT_WIDTH = 326;
const PANEL_WIDTH = 262;
/** Narrowest bar for something that can be done here ("Sit" beside the chat bar). */
const STEP_MIN = 128;
/** Upright, the row of the talking seats (a face with its name) lies under the row at the top. */
const SEATS = 64;

export interface HudLayout {
  wide: boolean;
  /** Safe left and right edge of the controls, from the left. */
  left: number;
  right: number;
  top: number;
  /** Lower edge of what stands at the top: names and bubbles stay below it. */
  topEdge: number;
  /** The talking seats: upright under the row at the top, in landscape in it. */
  seats: { top: number; width: number };
  /** Expressions and moves, under the row at the right edge. */
  columnTop: number;
  columnBottom: number;
  /** How far down the soft dark behind the words at the top reaches. */
  shade: number;
  stick: { left: number; bottom: number };
  /** Notices and the last lines of the chat, under the room's name. `typing`: lines while one writes. */
  feed: { left: number; top: number; width: number; maxHeight: number; lines: number; typing: number };
  /** The chat bar; in portrait its button for the whole chat stands at the left of it, in landscape inside it. */
  bar: { left: number; width: number; bottom: number };
  /** The big button, and the small bars over it: `width` is their widest. */
  steps: { bottom: number; barsBottom: number; width: number };
  wheel: WheelGeometry;
  /** People and menu. */
  panel: { top: number; width: number; maxHeight: number };
  /** Width of the whole chat at the left (landscape), null = it stands at the bottom. */
  chatWidth: number | null;
  chatHeight: number;
}

/** One line of the chat with the gap to the next. */
export const LINE = 22;
/** How many lines have room over something that nothing may lie on (`until`, YouTube's player), under `notes` points of notices. */
export const linesThatFit = (l: HudLayout, until: number, notes: number): number => Math.max(0, Math.min(l.feed.lines, Math.floor((until - 6 - l.feed.top - notes) / LINE)));

export function hudLayout(width: number, height: number, insets: Insets, seats = false): HudLayout {
  const wide = width > height;
  const left = insets.left + EDGE;
  const right = width - insets.right - EDGE;
  const top = Math.max(insets.top, wide ? 6 : 0) + (wide ? 6 : 4);
  const rowEdge = top + PAD_TALL;
  const under = seats && !wide ? SEATS : 0;
  const topEdge = rowEdge + under;
  const columnTop = topEdge + GAP - 2;
  const columnBottom = columnTop + PAD_STEP + PAD_TALL;
  const columnLeft = right - PAD;

  const bottom = Math.max(insets.bottom, 8) + (wide ? 2 : 5);
  const stick = wide ? { left: Math.max(EDGE, insets.left + 4), bottom: bottom - 1 } : { left: insets.left + 16, bottom: bottom + BAR + 23 };
  const stickRight = stick.left + STICK;
  const barLeft = wide ? Math.max(stickRight + 14, Math.round((width - BAR_WIDE) / 2)) : left + PAD + 10;
  const bar = { left: barLeft, width: wide ? Math.min(BAR_WIDE, right - STEP_MIN - 10 - barLeft) : right - barLeft, bottom };
  const stepBottom = wide ? bottom - 1 : bottom + BAR + 24;
  const steps = {
    bottom: stepBottom,
    // in landscape they stand beside the big button, over the chat bar; upright over the big button
    barsBottom: wide ? bottom + BAR + 10 : stepBottom + BIG_TALL + 8,
    width: Math.min(230, wide ? right - BIG - 8 - stickRight - 12 : right - stickRight - 12),
  };
  const stickTop = height - stick.bottom - STICK;
  const feedTop = topEdge + 5;
  const feed = {
    left, top: feedTop, width: Math.min(FEED_WIDTH, columnLeft - 10 - left),
    maxHeight: Math.round((wide ? stickTop - 8 : Math.min(stickTop - 8, height * 0.38 + under / 2)) - feedTop), lines: wide ? 2 : 3, typing: wide ? 2 : 5,
  };

  // The wheel lies under the row at the top, over the stick, and beside the two buttons that open it.
  const floor = wide ? bottom : stick.bottom + STICK + 10;
  const tabsRight = columnLeft - 8;
  const build = (from: number): WheelGeometry => {
    const w = wheelGeometry(width, height, from, floor);
    // in landscape it opens at the right, so one sees oneself dance
    if (wide) w.centreX = Math.round(Math.min(width * 0.75, tabsRight - Math.max(TABS_WIDTH / 2, w.radius + WHEEL_POP)));
    w.tabsLeft = Math.round(Math.max(insets.left + 4, Math.min(w.centreX - TABS_WIDTH / 2, tabsRight - TABS_WIDTH)));
    return w;
  };
  let from = topEdge + 6;
  let wheel = build(from);
  const free = (w: WheelGeometry) => Math.hypot(Math.max(0, columnLeft - w.centreX), Math.max(0, w.centreY - columnBottom)) >= w.radius + WHEEL_POP + 2;
  while (!wide && !free(wheel) && from < height * 0.5) wheel = build((from += 4));

  return {
    wide, left, right, top, topEdge, seats: { top: rowEdge + 6, width: wide ? Math.min(400, right - left - 4 * PAD_STEP - 60) : right - left }, columnTop, columnBottom, shade: wide ? 150 : top + 200 + under, stick, feed, bar, steps,
    wheel, panel: { top: rowEdge + GAP, width: PANEL_WIDTH, maxHeight: Math.min(430, height - stepBottom - BIG_TALL - 10 - rowEdge - GAP, wide ? 430 : stickTop - 8 - rowEdge - GAP) },
    chatWidth: wide ? insets.left + Math.min(CHAT_WIDTH, Math.round(width * 0.46)) : null,
    chatHeight: Math.round(Math.min(height * 0.51, height - topEdge - 90)),
  };
}

const TAG_HEIGHT = 25;
/**
 * The names over the heads: none reaches the bars at the top (`top`) or the edge of the screen, and two that would cover each other stand one below the other.
 * `tags` are x, y (0..1, the lower edge of the name) and shown for each person; `half` is half the width of a name, `over` what stands above it (a bubble).
 */
export function arrangeNames(tags: readonly number[], width: number, height: number, top: number, half: readonly number[], over: readonly number[]): number[] {
  const out = tags.slice();
  const set: [number, number, number][] = [];
  for (let i = 0; i * 3 < tags.length; i += 1) {
    if (tags[i * 3 + 2] !== 1) continue;
    const w = half[i] ?? 40;
    const x = Math.min(width - w - 6, Math.max(w + 6, tags[i * 3]! * width));
    let y = Math.max(tags[i * 3 + 1]! * height, top + TAG_HEIGHT + 4 + (over[i] ?? 0));
    for (let n = 0; n <= set.length; n += 1) {
      const hit = set.find(([a, b, h]) => Math.abs(x - a) < w + h && Math.abs(y - b) < TAG_HEIGHT);
      if (!hit) break;
      y = hit[1] + TAG_HEIGHT;
    }
    set.push([x, y, w]);
    out[i * 3] = x / width;
    out[i * 3 + 1] = y / height;
  }
  return out;
}
