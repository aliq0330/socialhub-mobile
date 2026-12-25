import { wheelGeometry, type WheelGeometry } from './wheelShape.ts';

/**
 * Where things stand on the screen of a room one walks in (venue rooms and the waiting rooms of the games, RULES.md C.9): information at the top, the middle
 * free, the left thumb walks, emotes and chat beside the stick, the last lines of the chat above it (portrait) or beside the buttons (landscape); the
 * lower right stays free for the camera. Pure, so it is tested without a phone.
 */
export interface Insets { top: number; bottom: number; left: number; right: number }

export const HUD = 48;
/** Emotes and chat. */
export const THUMB = 52;
export const STICK = 124;
export const EDGE = 12;
const GAP = 8;
const THUMB_GAP = 12;
/** The left thumb's edge: nearer in portrait, where the width is short. */
const EDGE_THUMB = 16;
const EDGE_THUMB_WIDE = 12;
/** How far the run button reaches above the joystick (`Joystick.tsx`): the chat lines step over it in portrait. */
export const RUN_ABOVE = 96;
/** Page switch of the emote wheel. */
const TABS_HALF = 136;
const FLOW_WIDTH = 300;
const CHAT_WIDTH = 326;

export interface HudLayout {
  top: number;
  /** Lower edge of the bars at the top: names and bubbles stay below it. */
  topEdge: number;
  bottom: number;
  stickLeft: number;
  thumbsLeft: number;
  flow: { left: number; bottom: number; width: number; lines: number };
  /** Room for what can be done where one stands (sit, table), at the right. */
  sideWidth: number;
  wheel: WheelGeometry;
  /** Width of the chat at the left (landscape), null = it stands at the bottom. */
  chatWidth: number | null;
  chatHeight: number;
}

/** `stick`: somebody who walks; who only watches has no joystick and no emotes. */
export function hudLayout(width: number, height: number, insets: Insets, stick = true): HudLayout {
  const wide = width > height;
  const top = Math.max(insets.top, wide ? 6 : 0) + (wide ? 6 : GAP);
  const topEdge = top + (wide ? HUD : HUD * 2 + GAP);
  const bottom = Math.max(insets.bottom, 8) + (wide ? 0 : 12);
  const stickLeft = insets.left + (wide ? EDGE_THUMB_WIDE : EDGE_THUMB);
  const thumbsLeft = stick ? stickLeft + STICK + THUMB_GAP : stickLeft;
  const side = thumbsLeft + THUMB + 10;
  const right = width - insets.right - EDGE;
  const flow = wide
    ? { left: side + 4, bottom: bottom + 4, width: Math.max(140, Math.min(FLOW_WIDTH, right - side - 4 - 160)), lines: 2 }
    : { left: insets.left + EDGE, bottom: bottom + (stick ? STICK : THUMB) + 16, width: Math.min(FLOW_WIDTH, Math.round(width * 0.72)), lines: 3 };
  const wheel = wheelGeometry(width, height, topEdge + GAP, wide ? bottom : bottom + STICK + 10);
  // in landscape the wheel opens at the right, so one sees oneself dance
  if (wide) wheel.centreX = Math.round(Math.min(width * 0.75, right - Math.max(TABS_HALF, wheel.radius + 12)));
  return {
    top, topEdge, bottom, stickLeft, thumbsLeft, flow, sideWidth: wide ? 220 : Math.min(220, right - side), wheel,
    chatWidth: wide ? insets.left + Math.min(CHAT_WIDTH, Math.round(width * 0.46)) : null,
    chatHeight: Math.round(Math.min(height * 0.51, height - topEdge - 90)),
  };
}

const FACE = 30;
/** Faces overlap a little. */
export const FACE_STEP = 25;
/** How many faces fit into the bar beside its number. */
export const facesThatFit = (width: number, label: number): number => Math.max(1, Math.floor((width - 23 - label - 8 - FACE) / FACE_STEP) + 1);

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
