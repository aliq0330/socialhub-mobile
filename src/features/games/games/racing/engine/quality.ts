/**
 * Graphics profiles (Low / Medium / High). The profile is fixed for a race: changing it builds the scene again, which takes seconds on a
 * phone. A phone that falls behind while racing takes small steps instead (`games/kit/stage/relief.ts`).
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

/** The next lower profile (Low stays Low). */
export const lowerQuality = (level: QualityLevel): QualityLevel => (level === 'high' ? 'medium' : 'low');
