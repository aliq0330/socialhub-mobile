import type { Throw } from '../engine/physics.ts';

/** The way of a finger over the lane, in screen coordinates -1..1. */
export interface Trace { points: { x: number; y: number; t: number }[]; /** Place of the ball when it began. */ place: number; aspect: number }
const clip = (v: number, top: number): number => Math.round(Math.max(-top, Math.min(top, v)));

/**
 * What a swipe means: its direction is the direction of the ball, its speed the strength, its bend the spin. `spin` from the buttons wins
 * when it is given. Pure.
 */
export function readSwipe(s: Trace, place: number, spin: number | null): Throw | null {
  const pts = s.points;
  const end = pts.at(-1)!;
  // The throw starts where the finger begins to go up.
  let from = 0;
  for (let i = pts.length - 1; i > 0; i -= 1) { if (pts[i]!.y - pts[0]!.y < 0.05) { from = i; break; } }
  const a = pts[from]!;
  const [dx, dy] = [(end.x - a.x) * s.aspect, end.y - a.y];
  if (dy < 0.08) return null;
  const long = Math.hypot(dx, dy);
  // The bend: how far the middle of the way lies beside the straight line.
  let bend = 0;
  for (let i = from + 1; i < pts.length - 1; i += 1) { const p = pts[i]!; const q = ((p.x - a.x) * s.aspect * dy - (p.y - a.y) * dx) / long; if (Math.abs(q) > Math.abs(bend)) bend = q; }
  const curve = Math.abs(bend) < 0.018 ? 0 : -(bend - Math.sign(bend) * 0.018) / 0.13;
  const seconds = Math.max(0.05, (end.t - a.t) / 1000);
  const power = Math.max(0, Math.min(1000, Math.round(((long / seconds - 0.7) / 4.2) * 1000)));
  // The way the ball leaves a bent swipe is the way the swipe began.
  const slope = dx / dy + (spin === null ? bend / long * 2.2 : 0);
  return { x: place, aim: clip(slope * 1900, 1000), power, spin: spin ?? clip(curve * 1000, 1000) };
}
