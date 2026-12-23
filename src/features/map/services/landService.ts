import type { LandMap, MyLand, Neighbour, StyleId } from '../engine/land.ts';

/** `missing`: the server does not know land yet (its migration has not run). */
export type LandErrorCode =
  | 'network' | 'plot_taken' | 'already_yours' | 'price_changed' | 'not_enough_coins' | 'not_owned' | 'not_found' | 'invalid_input' | 'rate_limited' | 'not_signed_in' | 'account_restricted' | 'missing' | 'unknown';
export type LandResult<T> = { ok: true; value: T } | { ok: false; code: LandErrorCode; message: string };
export interface LandLook {
  style?: StyleId;
  roof?: number;
  hidden?: boolean;
  mini?: { data: unknown; version: number };
}

export interface LandService {
  /** `phone`: nobody is signed in; the plot is kept on this phone and has no neighbours. */
  readonly kind: 'server' | 'phone';
  map(): Promise<LandResult<LandMap>>;
  area(id: string): Promise<LandResult<Neighbour[]>>;
  /** `request`: one per decision, sent again after a lost answer. `expected`: the price that was shown. */
  take(area: string, no: number, request: string, expected: number): Promise<LandResult<LandMap>>;
  leave(): Promise<LandResult<LandMap>>;
  look(change: LandLook): Promise<LandResult<MyLand>>;
  buyStyle(id: StyleId, request: string, expected: number): Promise<LandResult<LandMap>>;
}
