import type { BotLevel, RefAction } from '../../../referee/types.ts';

import { AIRPORT, FIELDS, SIGHTS, STORM, TILES, TOP_LEVEL, baseRent, buildCost, priceOf, regionOf, regionTiles, sightRent } from './board.ts';
import { BUY_LEVEL, FLIGHT_FEE, STORM_FEE, buyPrice, canTake, cheapest, landOf, owns, playing, rentOf, sightsOf, takePrice } from './engine.ts';
import type { View } from './engine.ts';

/** The most a guest could cost me within the next throw: money the computer keeps back. */
function danger(v: View, me: string): number {
  let worst = 0;
  let sum = 0;
  for (let d = 2; d <= 12; d += 1) {
    const i = (v.at[me]! + d) % FIELDS;
    const o = v.land[i];
    if (!o || o.by === me) continue;
    const rent = rentOf(v, i);
    worst = Math.max(worst, rent);
    sum += (rent * (6 - Math.abs(7 - d))) / 36;
  }
  return Math.max(sum * 2, worst * 0.6);
}

/** How many of this field's group I would own with it, 0..1, and how many somebody else has. */
function share(v: View, me: string, i: number): { mine: number; other: number } {
  const group = regionOf(i) === null ? SIGHTS : regionTiles(regionOf(i)!);
  const rest = group.filter((k) => k !== i);
  const others = playing(v).filter((p) => p !== me).map((p) => rest.filter((k) => owns(v, p, k)).length);
  return { mine: rest.filter((k) => owns(v, me, k)).length / rest.length, other: Math.max(0, ...others) / rest.length };
}

/** What this field is worth to me beyond its price. */
function wish(v: View, me: string, i: number): number {
  const { mine, other } = share(v, me, i);
  return 1 + mine * 0.8 + (mine === 1 ? 0.9 : 0) + (other === 1 ? 0.8 : other * 0.2);
}

export function think(v: View, me: string, level: BotLevel, rand: () => number): RefAction {
  const cash = v.cash[me]!;
  const i = v.at[me]!;
  const wild = level === 'easy' ? 0.7 : level === 'medium' ? 0.25 : 0;
  const keep = danger(v, me) * (level === 'easy' ? 1.2 : level === 'medium' ? 0.7 : 0.35);
  const lapsLeft = ((v.rounds - v.round) * 8) / FIELDS;
  switch (v.phase) {
    case 'roll':
      // Early on the storm costs time, later it is a shelter from other people's rents.
      if (v.storm[me]! > 0 && cash > STORM_FEE * 4 && rand() > wild && danger(v, me) < 160) return { type: 'shelter' };
      return { type: 'roll' };
    case 'buy': {
      const w = wish(v, me, i);
      if (rand() < wild * 0.5) return rand() < 0.5 ? { type: 'pass' } : { type: 'buy', level: 0 };
      const most = regionOf(i) === null ? 0 : lapsLeft < 0.4 ? 0 : BUY_LEVEL;
      for (let l = most; l >= 0; l -= 1) if (buyPrice(v, me, i, l) <= cash - keep / w - (l > 0 ? 40 : 10)) return { type: 'buy', level: l };
      return w > 2 && buyPrice(v, me, i, 0) <= cash ? { type: 'buy', level: 0 } : { type: 'pass' };
    }
    case 'build': {
      const cost = buildCost(i, v.land[i]!.level + 1);
      return rand() < wild * 0.5 || cost > cash - keep * 0.8 - 40 ? { type: 'pass' } : { type: 'build' };
    }
    case 'take': {
      const w = wish(v, me, i);
      const price = takePrice(v, i);
      const worth = w > 2.4 || (w > 1.5 && level === 'hard' && price < cash * 0.6);
      return canTake(v, me, i) && worth && price < cash - keep * 0.7 - 30 && rand() >= wild ? { type: 'take' } : { type: 'pass' };
    }
    case 'festival': {
      const own = landOf(v, me);
      const best = own.reduce((a, k) => (rentOf({ ...v, festival: null }, k) > rentOf({ ...v, festival: null }, a) ? k : a));
      return { type: 'festival', tile: rand() < wild ? own[Math.floor(rand() * own.length)]! : best };
    }
    case 'fly': {
      let best = -1;
      let value = 60 + rand() * wild * 200;
      for (let k = 0; k < FIELDS; k += 1) {
        if (k === AIRPORT || k === STORM) continue;
        const t = TILES[k]!;
        const o = v.land[k];
        let gain = k < i ? 250 : 0; // over the start: the salary
        if (t.kind === 'city' || t.kind === 'sight') {
          if (!o) gain += buyPrice(v, me, k, 0) <= cash - FLIGHT_FEE - keep * 0.5 ? priceOf(k) * 0.35 * wish(v, me, k) + (t.kind === 'sight' ? sightRent(sightsOf(v, me) + 1) : 0) : 0;
          else if (o.by === me) gain += t.kind === 'city' && o.level < TOP_LEVEL && buildCost(k, o.level + 1) <= cash - FLIGHT_FEE - keep * 0.5 ? (baseRent(k, o.level + 1) - baseRent(k, o.level)) * 0.6 : 0;
          else gain -= rentOf(v, k);
        }
        gain *= 1 + (rand() - 0.5) * wild;
        if (gain > value) { value = gain; best = k; }
      }
      return best >= 0 ? { type: 'fly', tile: best } : { type: 'pass' };
    }
    case 'debt': return { type: 'sell', tile: cheapest(v, me) };
    default: return { type: 'pass' };
  }
}
