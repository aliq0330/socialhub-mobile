import type { PlayerView } from '../engine/view.ts';

export type Heard = 'deal' | 'draw' | 'drop' | 'lay';
const sum = (n: readonly number[]): number => n.reduce((a, b) => a + b, 0);
const thrown = (v: PlayerView): number => sum(v.discards.map((d) => d.length)) + sum(v.taken.map((d) => d.length));
const laid = (v: PlayerView): number => sum(v.melds.map((m) => m.meld.tiles.length));

/** What is heard between two pictures of the table. The server tells only penalties as events, so a tile drawn, thrown or laid is read from the table itself. */
export function heardBetween(was: PlayerView, now: PlayerView): Heard[] {
  if (was === now) return [];
  if (was.handNo !== now.handNo) return ['deal'];
  const out: Heard[] = [];
  if (now.pileCount < was.pileCount || sum(now.taken.map((d) => d.length)) > sum(was.taken.map((d) => d.length))) out.push('draw');
  if (laid(now) > laid(was)) out.push('lay');
  if (thrown(now) > thrown(was)) out.push('drop');
  return out;
}

/** Groups that were not on the table before, by one player: what flies to the cloth. Nothing when a new hand began. */
export function laidBetween(was: PlayerView, now: PlayerView): PlayerView['melds'] {
  if (was.handNo !== now.handNo || now.melds.length <= was.melds.length) return [];
  const old = new Set(was.melds.map((m) => m.id));
  return now.melds.filter((m) => !old.has(m.id));
}
