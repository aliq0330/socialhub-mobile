// Pure geometry of things that float over a screen: the keyboard and the press-and-hold menu. No React Native imports (tested in Node).

/**
 * How much of a view the keyboard covers. Both edges are measured in the window, so no header height has to be guessed.
 * `top` is 0 on iPhones with "Prefer Cross-Fade Transitions": then the keyboard stands at the bottom of the window.
 */
export function keyboardOverlap(viewBottom: number, keyboard: { top: number; height: number }, windowHeight: number): number {
  if (keyboard.height <= 0) return 0;
  const top = keyboard.top > 0 ? keyboard.top : windowHeight - keyboard.height;
  return Math.max(0, Math.round(viewBottom - top));
}

export interface MenuLayoutInput {
  /** Where the pressed thing is, in the window. */
  anchor: { y: number; height: number };
  windowHeight: number;
  insets: { top: number; bottom: number };
  /** Height of the bar above it (0 = none) and of the menu below it. */
  barHeight: number;
  menuHeight: number;
  gap: number;
}

/** The pressed thing stays where it is if bar and menu fit around it; otherwise it moves just enough, and a very tall one is cut. */
export function placeContextMenu({ anchor, windowHeight, insets, barHeight, menuHeight, gap }: MenuLayoutInput): { top: number; height: number; barTop: number; menuTop: number } {
  const above = barHeight > 0 ? barHeight + gap : 0;
  const first = insets.top + gap + above;
  const last = windowHeight - insets.bottom - gap - menuHeight - gap;
  const height = Math.min(anchor.height, Math.max(44, last - first));
  const top = Math.max(first, Math.min(anchor.y, last - height));
  return { top, height, barTop: top - above, menuTop: top + height + gap };
}
