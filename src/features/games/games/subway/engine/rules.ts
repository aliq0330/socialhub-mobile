/*
 * What the courses, the levels and the riders of "Rüzgâr Kuryeleri" (Wind Couriers, game id `subway`) are, as numbers. Pure data.
 * The simulation (`sim.ts`), the layout (`layout.ts`), the server's verifier and the 3D view all read the same tables.
 */

export const COURSE_IDS = ['reef', 'canyon', 'bosphorus', 'glacier', 'volcano'] as const;
export type CourseId = (typeof COURSE_IDS)[number];
export const LEVEL_IDS = ['easy', 'medium', 'hard'] as const;
export type LevelId = (typeof LEVEL_IDS)[number];
export const RIDER_IDS = ['meltem', 'poyraz', 'lodos', 'karayel', 'imbat'] as const;
export type RiderId = (typeof RIDER_IDS)[number];

export interface CourseRules {
  id: CourseId;
  /** Metres from the start line to the finish line. */
  length: number;
  /** How hard the course is by itself, 1..5 (shown as flames, and in `pace`). */
  grade: 1 | 2 | 3 | 4 | 5;
  /** On top of the level's speed. */
  pace: number;
  /** On top of the level's time between two obstacles: below 1 = closer together. */
  room: number;
  /** How many stretches are ridden on the rail of light. */
  rails: number;
  /** Stretches (m) where the road rolls over or loops: nothing to jump over and no missing road there. */
  calm: readonly (readonly [number, number])[];
}

/** From the easiest to the hardest. `length` and `calm` belong to the road drawn in `rendering/path.ts` (a test compares them). */
export const COURSES: Readonly<Record<CourseId, CourseRules>> = {
  reef: { id: 'reef', length: 1720, grade: 1, pace: 0.92, room: 1.16, rails: 1, calm: [] },
  canyon: { id: 'canyon', length: 1960, grade: 2, pace: 0.98, room: 1.06, rails: 1, calm: [[860, 1060]] },
  bosphorus: { id: 'bosphorus', length: 2160, grade: 3, pace: 1.04, room: 0.98, rails: 2, calm: [[1240, 1480]] },
  glacier: { id: 'glacier', length: 2320, grade: 4, pace: 1.1, room: 0.92, rails: 2, calm: [[620, 860], [1660, 1860]] },
  volcano: { id: 'volcano', length: 2480, grade: 5, pace: 1.17, room: 0.86, rails: 3, calm: [[700, 920], [1720, 1960]] },
};

export interface LevelRules {
  id: LevelId;
  /** Metres a second on a level road without turbo. */
  speed: number;
  /** Falls a solo run can take; the next one ends it. */
  lives: number;
  /** Seconds between two obstacles. */
  spacing: number;
  /** The open side of a wall, in metres: wide = easy. */
  opening: number;
  /** Obstacles that move while they are passed. */
  moving: boolean;
  /** The road has rails at its edges: one cannot fall off. */
  guarded: boolean;
  /** How far from the rail's centre a blade reaches (radians): smaller = easier to lean away from. */
  blade: number;
  /** Speed of the rival courier as a share of one's own. */
  rival: number;
  /** Metres of missing road at most. */
  gap: number;
}

export const LEVELS: Readonly<Record<LevelId, LevelRules>> = {
  easy: { id: 'easy', speed: 31, lives: 5, spacing: 2.15, opening: 5.4, moving: false, guarded: true, blade: 0.42, rival: 0.9, gap: 17 },
  medium: { id: 'medium', speed: 39, lives: 3, spacing: 1.62, opening: 4.5, moving: true, guarded: true, blade: 0.56, rival: 0.97, gap: 24 },
  hard: { id: 'hard', speed: 49, lives: 2, spacing: 1.2, opening: 3.8, moving: true, guarded: false, blade: 0.7, rival: 1.03, gap: 32 },
};

/** Half the width of the road. */
export const HALF = 5.2;
/** Half the width of rider and board, for touching things. */
export const BODY = 0.55;

export const isCourse = (x: unknown): x is CourseId => typeof x === 'string' && (COURSE_IDS as readonly string[]).includes(x);
export const isLevel = (x: unknown): x is LevelId => typeof x === 'string' && (LEVEL_IDS as readonly string[]).includes(x);
export const isRider = (x: unknown): x is RiderId => typeof x === 'string' && (RIDER_IDS as readonly string[]).includes(x);

/** One run: where, how hard, and the number the obstacles are drawn from. */
export interface RunSetup {
  course: CourseId;
  level: LevelId;
  seed: number;
}
/** Seeds are whole numbers 1..2^31-1 (they travel through JSON and SQL integers). */
export const MAX_SEED = 2147483647;
export const isSeed = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= MAX_SEED;
