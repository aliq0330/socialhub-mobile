import { myLandOf, placePrice, sampleLand, STYLE_PRICES, type LandMap, type MyLand, type Neighbour, type StyleId } from '../engine/land.ts';
import { plotAt } from '../engine/layout.ts';
import type { LandLook, LandResult, LandService } from './landService.ts';
import { landFailure } from './supabaseLandService.ts';

export interface Shelf {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** For somebody looking around without an account: a free plot of one's own, kept on this phone. No coins, no neighbours. */
export class PhoneLandService implements LandService {
  readonly kind = 'phone';
  private readonly shelf: Shelf;
  private readonly key: string;
  constructor(shelf: Shelf, userId: string) {
    this.shelf = shelf;
    this.key = `socialhub.land.phone.${userId}`;
  }
  private async mine(): Promise<MyLand | null> {
    try {
      const m = myLandOf(JSON.parse((await this.shelf.getItem(this.key)) ?? 'null'));
      return m && plotAt(m.area, m.no) ? m : null;
    } catch {
      return null;
    }
  }
  private async keep(m: MyLand): Promise<MyLand> {
    await this.shelf.setItem(this.key, JSON.stringify({ area: m.area, no: m.no, style: m.style, roof: m.roof, hidden: m.hidden, mini: m.mini, mini_version: m.miniVersion })).catch(() => undefined);
    return m;
  }
  async map(): Promise<LandResult<LandMap>> {
    return { ok: true, value: sampleLand(await this.mine()) };
  }
  async area(id: string): Promise<LandResult<Neighbour[]>> {
    const m = await this.mine();
    if (m?.area !== id) return { ok: true, value: [] };
    return { ok: true, value: [{ no: m.no, style: m.style, roof: m.roof, mini: m.mini, owner: null, mine: true, friend: false, built: false, home: null, canVisit: false, canKnock: false, people: 0, floor: null }] };
  }
  async take(area: string, no: number): Promise<LandResult<LandMap>> {
    const a = sampleLand(null).areas.find((x) => x.id === area);
    if (!a || !plotAt(area, no)) return landFailure('not_found');
    if (placePrice(a, no) > 0) return landFailure('not_enough_coins');
    const old = await this.mine();
    return { ok: true, value: sampleLand(await this.keep({ style: 'cottage', roof: 0, hidden: false, mini: null, miniVersion: null, flat: null, ...old, homeVersion: null, area, no })) };
  }
  async leave(): Promise<LandResult<LandMap>> {
    await this.shelf.removeItem(this.key).catch(() => undefined);
    return { ok: true, value: sampleLand(null) };
  }
  async look(c: LandLook): Promise<LandResult<MyLand>> {
    const m = await this.mine();
    if (!m) return landFailure('not_found');
    if (c.style && STYLE_PRICES[c.style] > 0) return landFailure('not_owned');
    return { ok: true, value: await this.keep({ ...m, style: c.style ?? m.style, roof: c.roof ?? m.roof, hidden: c.hidden ?? m.hidden, mini: c.mini?.data ?? m.mini, miniVersion: c.mini?.version ?? m.miniVersion }) };
  }
  async buyStyle(_id: StyleId): Promise<LandResult<LandMap>> {
    return landFailure('not_enough_coins');
  }
}
