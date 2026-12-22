/** Wheels, livery and underglow of my own car (docs/GAME-STORE.md). Pure data. The other drivers see my car and its paint. */
type Lin = readonly [number, number, number];

/** Metal of the rims: linear r, g, b; `plain` = as the model came. */
export const WHEELS: Readonly<Record<string, Lin | null>> = {
  plain: null, sport: [0.05, 0.05, 0.06], chrome: [1.25, 1.28, 1.34], gold: [1.3, 0.72, 0.14], red: [0.95, 0.03, 0.04], bronze: [0.62, 0.3, 0.12], neon: [0.12, 1.3, 0.9],
};
/** `art` is the pattern the body's shader draws; `a` and `b` are linear colours. */
export const LIVERIES: Readonly<Record<string, { art: number; a: Lin; b: Lin } | null>> = {
  plain: null,
  stripes: { art: 1, a: [0.92, 0.92, 0.94], b: [0.92, 0.92, 0.94] },
  flames: { art: 2, a: [1.0, 0.3, 0.01], b: [1.0, 0.75, 0.05] },
  carbon: { art: 3, a: [0.018, 0.019, 0.022], b: [0.06, 0.062, 0.07] },
  launch: { art: 4, a: [0.02, 0.35, 0.9], b: [0.95, 0.95, 0.97] },
  checker: { art: 5, a: [0.015, 0.015, 0.018], b: [0.9, 0.9, 0.92] },
  camo: { art: 6, a: [0.05, 0.09, 0.03], b: [0.2, 0.17, 0.08] },
  galaxy: { art: 7, a: [0.18, 0.02, 0.45], b: [0.02, 0.35, 0.7] },
};
export const NEONS: Readonly<Record<string, Lin | null>> = {
  none: null, blue: [0.05, 0.4, 2.4], pink: [2.4, 0.1, 1.3], green: [0.15, 2.2, 0.35], violet: [1.1, 0.15, 2.6], gold: [2.4, 1.2, 0.12],
};
export interface CarStyle { wheels: string; livery: string; neon: string }
export const PLAIN_CAR: CarStyle = { wheels: 'plain', livery: 'plain', neon: 'none' };
