/** Things one can turn into: the model, how wide they are for walking (radius) and how high. The order is the number sent over the line. */
export interface Thing { id: string; r: number; h: number }
const T = (id: string, r: number, h: number): Thing => ({ id, r, h });
export const THINGS: readonly Thing[] = [
  // the old school
  T('chair', 0.29, 1.01), T('desk', 0.36, 0.88), T('trashcan', 0.29, 0.75), T('labstool', 0.2, 0.88), T('stool', 0.25, 0.58), T('woodstool', 0.25, 0.55), T('chalkboard', 0.42, 1.51), T('carton', 0.33, 0.46), T('greenchair', 0.33, 1.06), T('wetfloor', 0.2, 0.72),
  T('extinguisher', 0.2, 0.8), T('crates', 0.29, 0.52), T('trashbag', 0.29, 0.66), T('bust', 0.24, 1.46), T('bigclock', 0.33, 2.1), T('tvset', 0.33, 1.02), T('barrel', 0.32, 0.93), T('suitcase', 0.28, 0.6), T('armchair', 0.43, 1.07), T('plasticchair', 0.32, 0.88),
  T('shelf', 0.27, 1.13), T('plant', 0.28, 0.95), T('bucket', 0.2, 0.44), T('locker', 0.3, 1.85), T('skeleton', 0.26, 1.78), T('globe', 0.28, 1.12), T('gymball', 0.32, 0.64), T('cone', 0.21, 0.7), T('vault', 0.44, 0.98), T('cooler', 0.21, 1.32), T('drum', 0.34, 0.7),
  // the museum
  T('vase', 0.27, 0.86), T('amphora', 0.25, 0.95), T('catstatue', 0.3, 0.95), T('horsehead', 0.27, 1.5), T('elephant', 0.3, 1.3), T('goldvase', 0.2, 0.93), T('knight', 0.29, 2.02), T('mummy', 0.28, 1.83), T('easel', 0.36, 1.62), T('ropepost', 0.26, 0.99),
  T('telescope', 0.38, 1.34), T('chest', 0.34, 0.5), T('ottoman', 0.36, 0.46), T('gothicstatue', 0.27, 1.6), T('shieldstand', 0.33, 1.35),
  // the toy shop
  T('teddy', 0.34, 0.98), T('bunny', 0.28, 1.12), T('robot', 0.31, 1.06), T('duck', 0.34, 0.66), T('blocks', 0.32, 0.87), T('beachball', 0.34, 0.68), T('rockhorse', 0.4, 1.05), T('train', 0.4, 0.58), T('present', 0.32, 0.66), T('jackbox', 0.28, 1.28),
  T('dollhouse', 0.4, 1.06), T('rocket', 0.29, 1.36), T('spintop', 0.3, 0.66), T('soldier', 0.23, 1.56), T('rings', 0.29, 0.84), T('gumball', 0.24, 1.24), T('penguin', 0.29, 0.86), T('tent', 0.45, 1.34), T('toycar', 0.36, 0.45), T('giraffe', 0.29, 1.62),
];
export const thing = (id: string): number => THINGS.findIndex((t) => t.id === id);

