import { buildingDetailOf, type BuildingDetail } from '../engine/buildingDetail.ts';
import { landMapOf, myLandOf, type LandMap, type MyLand } from '../engine/land.ts';
import type { BuildingDraft, BuildingService, LandResult } from './landService.ts';
import { callLand, landFailure, onlyIfChanged, type Rpc } from './supabaseLandService.ts';

const nothing = () => null;
/** An answer that must be there. */
const sure = <T>(r: LandResult<T | null>): LandResult<T> => (!r.ok ? r : r.value === null ? landFailure('not_found') : { ok: true, value: r.value });
const idOf = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

/** Apartment buildings on the server: who may do what is decided there (`20270113000000_buildings.sql`, `20270223000000_moving.sql`). */
export class SupabaseBuildingService implements BuildingService {
  private readonly client: Rpc;
  constructor(client: Rpc) {
    this.client = client;
  }
  async get(id: string): Promise<LandResult<BuildingDetail>> {
    return sure(await callLand(onlyIfChanged(this.client, 'building_get_seen'), 'building_get', { building: id }, buildingDetailOf));
  }
  async create(d: BuildingDraft, community: string | null): Promise<LandResult<string>> {
    return sure(await callLand(this.client, 'building_create', { new_name: d.name, new_shape: d.shape, new_colour: d.colour, community }, idOf));
  }
  change(id: string, c: Partial<BuildingDraft>): Promise<LandResult<null>> {
    return callLand(this.client, 'building_change', { building: id, new_name: c.name ?? null, new_shape: c.shape ?? null, new_colour: c.colour ?? null }, nothing);
  }
  async dress(look: { balcony?: number; windows?: number }): Promise<LandResult<MyLand>> {
    return sure(await callLand(this.client, 'flat_look', { new_balcony: look.balcony ?? null, new_windows: look.windows ?? null }, myLandOf));
  }
  invite(id: string, person: string): Promise<LandResult<null>> {
    return callLand(this.client, 'building_invite', { building: id, person }, nothing);
  }
  ask(id: string, floor: number | null): Promise<LandResult<null>> {
    return callLand(this.client, 'building_ask', { building: id, wished: floor }, nothing);
  }
  answer(id: string, person: string, yes: boolean): Promise<LandResult<null>> {
    return callLand(this.client, 'building_answer', { building: id, person, agree: yes }, nothing);
  }
  decline(id: string): Promise<LandResult<null>> {
    return callLand(this.client, 'building_decline', { building: id }, nothing);
  }
  moveIn(id: string, floor: number, request: string, expected: number, hide: boolean | null): Promise<LandResult<LandMap>> {
    return callLand(this.client, 'building_move_in', { building: id, at_floor: floor, request, expected, hide }, landMapOf);
  }
  vote(floor: number, since: string, out: boolean): Promise<LandResult<null>> {
    return callLand(this.client, 'building_vote_at', { at_floor: floor, since, out_: out }, nothing);
  }
  changeFloor(floor: number): Promise<LandResult<LandMap>> {
    return callLand(this.client, 'building_floor', { at_floor: floor }, landMapOf);
  }
  dissolve(): Promise<LandResult<LandMap>> {
    return callLand(this.client, 'building_dissolve', {}, landMapOf);
  }
  handOver(person: string): Promise<LandResult<null>> {
    return callLand(this.client, 'building_hand_over', { person }, nothing);
  }
  async chat(title: string): Promise<LandResult<string>> {
    return sure(await callLand(this.client, 'building_chat', { title }, idOf));
  }
}
