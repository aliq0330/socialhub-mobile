import { FIELDS } from './board.ts';
import type { EstateEvent } from './engine.ts';

/** How long each thing takes to be seen, in ms at normal speed. The screen plays with it, the clock and the computer wait for it. */
export const STEP = 185;
export const THROW = 1050;
export const FLIGHT = 1500;
const TIME: Readonly<Record<EstateEvent['kind'], number>> = {
  roll: THROW + 300, move: 150, salary: 650, buy: 950, build: 1050, rent: 1250, guest: 1000, take: 1350, card: 2500, gain: 750, present: 380, pay: 750, tax: 950, owe: 700, festival: 1400, storm: 1250, free: 500, stay: 900, sell: 480,
  bankrupt: 1900, region: 1500, last: 1500, win: 900,
};
export function lengthOf(e: EstateEvent): number {
  if (e.kind !== 'move') return TIME[e.kind] + (e.level === 4 && e.kind === 'build' ? 800 : 0);
  if (e.how === 'fly') return FLIGHT + 200;
  const way = e.how === 'back' ? e.from! - e.tile! : e.tile! - e.from!;
  return TIME.move + STEP * ((way + FIELDS) % FIELDS);
}
/** Everything that has just happened, one after another. */
export const lengthSince = (log: readonly EstateEvent[], seq: number): number => log.reduce((a, e) => (e.seq > seq ? a + lengthOf(e) : a), 0);
