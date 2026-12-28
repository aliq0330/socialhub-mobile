import type { BuildingDetail } from '../engine/buildingDetail.ts';
import type { LandMap, MyLand, Neighbour, StyleId } from '../engine/land.ts';

/** `missing`: the server does not know land yet (its migration has not run). */
export type LandErrorCode =
  | 'network' | 'plot_taken' | 'already_yours' | 'price_changed' | 'not_enough_coins' | 'not_owned' | 'not_found' | 'invalid_input' | 'rate_limited' | 'not_signed_in' | 'account_restricted' | 'missing'
  | 'in_building' | 'forbidden' | 'not_possible' | 'building_full' | 'floor_taken' | 'no_deal' | 'unknown';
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
  /** `request`: one per decision, sent again after a lost answer. `expected`: the price that was shown. `hide`: my name on the map; null = as it is. */
  take(area: string, no: number, request: string, expected: number, hide: boolean | null): Promise<LandResult<LandMap>>;
  leave(): Promise<LandResult<LandMap>>;
  look(change: LandLook): Promise<LandResult<MyLand>>;
  buyStyle(id: StyleId, request: string, expected: number): Promise<LandResult<LandMap>>;
}

export interface BuildingDraft {
  /** null = it carries the name of its manager. */
  name: string | null;
  shape: number;
  colour: number;
}
/** Apartment buildings. Only on the server: living together needs other people. */
export interface BuildingService {
  get(id: string): Promise<LandResult<BuildingDetail>>;
  /** Makes a building of my plot; answers with its id. */
  create(draft: BuildingDraft, community: string | null): Promise<LandResult<string>>;
  change(id: string, change: Partial<BuildingDraft>): Promise<LandResult<null>>;
  /** The outside of my own floor. */
  dress(look: { balcony?: number; windows?: number }): Promise<LandResult<MyLand>>;
  invite(id: string, person: string): Promise<LandResult<null>>;
  ask(id: string, floor: number | null): Promise<LandResult<null>>;
  answer(id: string, person: string, yes: boolean): Promise<LandResult<null>>;
  /** I do not want the floor any more. */
  decline(id: string): Promise<LandResult<null>>;
  /** My yes: pays and moves in. `floor` and `expected` are what the agreement showed. */
  moveIn(id: string, floor: number, request: string, expected: number, hide: boolean | null): Promise<LandResult<LandMap>>;
  /** About whoever has lived on this floor since then: also about somebody whose name I may not see, never about whoever came after them. */
  vote(floor: number, since: string, out: boolean): Promise<LandResult<null>>;
  /** Another empty floor of my building. */
  changeFloor(floor: number): Promise<LandResult<LandMap>>;
  /** A building in which only I live is a house again. */
  dissolve(): Promise<LandResult<LandMap>>;
  handOver(person: string): Promise<LandResult<null>>;
  /** Opens the building's group for me (and makes it if I am the first); answers with the conversation. */
  chat(title: string): Promise<LandResult<string>>;
}
