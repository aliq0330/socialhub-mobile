/** What a home costs at each level (docs/HOMES.md, docs/MOBILE-3D-PERFORMANCE.md). Pure numbers. */
export type HomeQuality = 'low' | 'medium' | 'high';

export const HOME_LEVELS = {
  low: {
    /** Pixels drawn per point of the screen, at most. */
    pixels: 1.35,
    /** Side of the sun's shadow picture. */
    shadow: 1024,
    /** Sides of a page of the surfaces' colours and of their bumps (0 = no bumps), and how sharp they stay seen from the side. */
    color: 256, detail: 0, slant: 1,
    /** Lamps that shine from their own place, per room. */
    lamps: 6,
    /** The light of the rooms: rays per point, how far they go, rounds until it is called settled, metres between points; while something moves a part of a round (1 / slices) in every n-th picture. */
    rays: 4, steps: 56, rounds: 60, fine: 1, giEvery: 2, slices: 4,
    /** Metres up to which furniture is drawn in full. */
    reach: 3,
    /** Pictures drawn on once nothing moves: added up to a smooth one; at the low level only until the eye has got used to the light. */
    still: 20,
    /** Fire, water, films: ms between two pictures of a view at rest (0 = they stand still), and for how long. */
    beat: 0, live: 0,
    /** While something is held or a door swings, the sun's shadows are drawn anew this often (ms). */
    shadowGap: 450,
    /** People drawn as full models in a visit, and up to which distance. */
    people: { count: 2, range: 8 },
  },
  medium: { pixels: 1.7, shadow: 1536, color: 512, detail: 256, slant: 2, lamps: 10, rays: 5, steps: 72, rounds: 100, fine: 0.7, giEvery: 2, slices: 2, reach: 6, still: 9, beat: 66, live: 20_000, shadowGap: 160, people: { count: 5, range: 12 } },
  high: { pixels: 2.5, shadow: 3072, color: 1024, detail: 512, slant: 8, lamps: 14, rays: 8, steps: 96, rounds: 150, fine: 0.55, giEvery: 1, slices: 1, reach: 14, still: 16, beat: 33, live: 60_000, shadowGap: 70, people: { count: 12, range: 18 } },
} as const satisfies Record<HomeQuality, object>;

export type HomeLevel = (typeof HOME_LEVELS)[HomeQuality];
