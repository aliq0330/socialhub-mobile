/**
 * Graphics profiles (Low / Medium / High) and the automatic governor that steps down when frames run long.
 * The governor only steps DOWN during a race (stepping up and down would make the picture pump); the next race starts again
 * from the chosen profile.
 */
export type QualityLevel = 'low' | 'medium' | 'high';
export const QUALITY_LEVELS: readonly QualityLevel[] = ['low', 'medium', 'high'];

export interface QualityProfile {
  level: QualityLevel;
  /** Share of the screen's points the 3D view renders (the picture is scaled up to fill). */
  renderScale: number;
  /** Buildings / props around the road (share of the full set). */
  propDensity: number;
  /** Most live particles (smoke, sparks, flame). */
  particles: number;
  /** Skid-mark quads kept on the road. */
  skidMarks: number;
  /** Far plane and fog reach (m). */
  drawDistance: number;
  /** Other cars drawn with full detail (wheels, lights); the rest use the simple body. */
  detailedCars: number;
  /** Finishing pass: glow, edge smoothing, speed and nitro look (`rendering/post.ts`). */
  post: boolean;
  /** Size of the wet road's mirror picture, share of the 3D view (0: no mirror pass, painted streaks instead). */
  mirror: number;
  /** Side of the sun's shadow map in points (0: only the soft blot under each car). */
  shadowMap: number;
}

export const QUALITY: Readonly<Record<QualityLevel, QualityProfile>> = {
  low: { level: 'low', renderScale: 0.55, propDensity: 0.45, particles: 160, skidMarks: 300, drawDistance: 450, detailedCars: 3, post: false, mirror: 0, shadowMap: 0 },
  medium: { level: 'medium', renderScale: 0.72, propDensity: 0.75, particles: 320, skidMarks: 700, drawDistance: 650, detailedCars: 5, post: true, mirror: 0.35, shadowMap: 1024 },
  high: { level: 'high', renderScale: 0.9, propDensity: 1, particles: 600, skidMarks: 1400, drawDistance: 900, detailedCars: 8, post: true, mirror: 0.5, shadowMap: 1536 },
};

/**
 * Watches frame times. Feed it every frame's duration (ms); it answers the level to use. When the average over a window of
 * `windowFrames` frames is slower than `slowMs` (e.g. under ~45 fps), it steps down one level, then waits a full window again.
 */
export interface QualityGovernor {
  level: QualityLevel;
  samples: number;
  sum: number;
  windowFrames: number;
  slowMs: number;
}

export function newGovernor(level: QualityLevel, windowFrames = 120, slowMs = 22): QualityGovernor {
  return { level, samples: 0, sum: 0, windowFrames, slowMs };
}

/** Returns the new level when it changed, otherwise null. Frame times over 250 ms (a hitch, the app coming back) are ignored. */
export function feedGovernor(g: QualityGovernor, frameMs: number): QualityLevel | null {
  if (!(frameMs > 0) || frameMs > 250) return null;
  g.samples += 1;
  g.sum += frameMs;
  if (g.samples < g.windowFrames) return null;
  const avg = g.sum / g.samples;
  g.samples = 0;
  g.sum = 0;
  if (avg > g.slowMs && g.level !== 'low') {
    g.level = g.level === 'high' ? 'medium' : 'low';
    return g.level;
  }
  return null;
}
