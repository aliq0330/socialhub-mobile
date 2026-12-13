import type { Control } from './sim.ts';

// Digital inputs only. The simulator has no replay or pilot code.
export const steering: [number, number, number][] = [
  [0, 0.15, 1],
  [0.48, 1.03, -1],
  [2.7, 3.24, 1],
  [4.35, 4.97, -1],
  [5.85, 6.45, 1],
  [7.23, 7.88, -1],
  [15.81, 16.34, 1],
  [16.79, 17.37, -1],
  [18.1, 18.7, 1],
  [21.46, 22.43, -1],
  [25.93, 26.94, 1],
  [37.72, 38.49, 1],
];
export interface PilotOptions {
  jumps?: number[];
  flips?: number[];
}
/** The recorded winning run: the button states at time `t` (seconds). The same function drives the demo, the replay and the tests. */
export function pilot(t: number, options: PilotOptions = {}): Control {
  const steer = steering.find(([a, b]) => t >= a && t < b)?.[2] || 0;
  return {
    steer,
    throttle: t > 32.18 && t < 36.33 ? -1 : 0,
    jump: [1.424, 14.886, ...(options.jumps || [30.604])].some((x) => t >= x && t < x + 0.076),
    flip: (options.flips || [23.44, 24.95, 27.38, 32.94, 35.84]).some((x) => t >= x && t < x + 0.076),
  };
}
