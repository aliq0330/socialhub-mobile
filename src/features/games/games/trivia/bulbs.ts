/** The marquee of the quiz: bulbs evenly spaced round the question board, clockwise from the top left corner. Pure (tested). */
export interface Bulb {
  x: number;
  y: number;
}

/** Bulb centres on a rectangle inset by `inset` from the `width` x `height` board, about `gap` apart, one on every corner. */
export function marquee(width: number, height: number, inset: number, gap: number): Bulb[] {
  const w = width - 2 * inset;
  const h = height - 2 * inset;
  if (w <= 0 || h <= 0) return [];
  const across = Math.max(1, Math.round(w / gap));
  const down = Math.max(1, Math.round(h / gap));
  const out: Bulb[] = [];
  for (let i = 0; i < across; i += 1) out.push({ x: inset + (w * i) / across, y: inset });
  for (let i = 0; i < down; i += 1) out.push({ x: inset + w, y: inset + (h * i) / down });
  for (let i = across; i > 0; i -= 1) out.push({ x: inset + (w * i) / across, y: inset + h });
  for (let i = down; i > 0; i -= 1) out.push({ x: inset, y: inset + (h * i) / down });
  return out;
}

/** How many bulbs still burn: all at the start, none when the time is up, at least one while there is time. */
export function litBulbs(total: number, leftMs: number, seconds: number): number {
  if (leftMs <= 0 || seconds <= 0) return 0;
  return Math.min(total, Math.max(1, Math.ceil((total * leftMs) / (seconds * 1000))));
}
