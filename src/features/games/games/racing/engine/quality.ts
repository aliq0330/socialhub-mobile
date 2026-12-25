/**
 * Graphics profiles (Very low / Low / Medium / High / Ultra; `auto` follows the phone, docs/GAME-PERFORMANCE.md). The profile is fixed for a race: changing it builds the scene again, which takes seconds on a
 * phone. A phone that falls behind while racing takes small steps instead (`games/kit/stage/relief.ts`).
 */
export type QualityLevel = 'verylow' | 'low' | 'medium' | 'high' | 'ultra';
export const QUALITY_LEVELS: readonly QualityLevel[] = ['verylow', 'low', 'medium', 'high', 'ultra'];
export type QualityChoice = 'auto' | QualityLevel;
export const QUALITY_CHOICES: readonly QualityChoice[] = ['auto', ...QUALITY_LEVELS];

/** The level a race starts with. The phones are the three classes of `core/gl/phone.ts`. */
export const levelFor = (choice: QualityChoice, phone: 'weak' | 'middle' | 'strong'): QualityLevel =>
  choice !== 'auto' ? choice : phone === 'weak' ? 'verylow' : phone === 'middle' ? 'low' : 'medium';

export interface QualityProfile {
  level: QualityLevel;
  /** Share of the screen's points the 3D view renders (the picture is scaled up to fill). */
  renderScale: number;
  /** ... and never more real pixels than this: phones differ a lot in how sharp their screen is. */
  pixels: number;
  /** Buildings / props around the road (share of the full set). */
  propDensity: number;
  /** People beside the road and cars on the streets next to it (share of the full set). */
  life: number;
  /** Undergrowth (grass, ferns, flowers; share of the full set) and how far it is drawn (m). */
  plants: number;
  plantReach: number;
  /** Where buildings change to their far version (m). */
  detail: number;
  /** Rain, dust, mist, spray in the air around the camera (points). */
  weather: number;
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
  verylow: { level: 'verylow', renderScale: 0.5, pixels: 320_000, propDensity: 0.28, life: 0.2, plants: 0.15, plantReach: 70, detail: 60, weather: 120, particles: 70, skidMarks: 120, drawDistance: 340, detailedCars: 1, post: false, mirror: 0, shadowMap: 0 },
  low: { level: 'low', renderScale: 0.55, pixels: 620_000, propDensity: 0.45, life: 0.4, plants: 0.35, plantReach: 90, detail: 100, weather: 260, particles: 160, skidMarks: 300, drawDistance: 450, detailedCars: 3, post: false, mirror: 0, shadowMap: 0 },
  medium: { level: 'medium', renderScale: 0.72, pixels: 1_300_000, propDensity: 0.75, life: 0.7, plants: 0.65, plantReach: 120, detail: 110, weather: 600, particles: 320, skidMarks: 700, drawDistance: 650, detailedCars: 5, post: true, mirror: 0.35, shadowMap: 1024 },
  high: { level: 'high', renderScale: 0.9, pixels: 3_000_000, propDensity: 1, life: 1, plants: 1, plantReach: 160, detail: 170, weather: 1100, particles: 600, skidMarks: 1400, drawDistance: 900, detailedCars: 8, post: true, mirror: 0.5, shadowMap: 1536 },
  ultra: { level: 'ultra', renderScale: 1, pixels: 4_400_000, propDensity: 1, life: 1.35, plants: 1.4, plantReach: 220, detail: 280, weather: 1800, particles: 800, skidMarks: 1800, drawDistance: 1200, detailedCars: 8, post: true, mirror: 0.6, shadowMap: 2048 },
};

/** The next lower profile (Very low stays). */
export const lowerQuality = (level: QualityLevel): QualityLevel => QUALITY_LEVELS[Math.max(0, QUALITY_LEVELS.indexOf(level) - 1)]!;
