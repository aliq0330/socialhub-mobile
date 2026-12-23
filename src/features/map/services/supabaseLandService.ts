import type { SupabaseClient } from '@supabase/supabase-js';

import { translate } from '../../../core/i18n/translate.ts';
import { isNetworkError } from '../../../shared/utils/netError.ts';
import { landMapOf, myLandOf, neighboursOf, type LandMap, type MyLand, type Neighbour, type StyleId } from '../engine/land.ts';
import type { LandErrorCode, LandLook, LandResult, LandService } from './landService.ts';

type Rpc = Pick<SupabaseClient, 'rpc'>;
const CODES: readonly LandErrorCode[] = ['plot_taken', 'already_yours', 'price_changed', 'not_enough_coins', 'not_owned', 'not_found', 'invalid_input', 'rate_limited', 'not_signed_in', 'account_restricted'];

function errorText(code: LandErrorCode): string {
  switch (code) {
    case 'network': return translate('map.errors.network');
    case 'plot_taken': return translate('map.errors.taken');
    case 'already_yours': return translate('map.errors.yours');
    case 'price_changed': return translate('map.errors.price');
    case 'not_enough_coins': return translate('map.errors.coins');
    case 'not_owned': return translate('map.errors.notOwned');
    case 'not_found': return translate('map.errors.notFound');
    case 'rate_limited': return translate('map.errors.rate');
    case 'not_signed_in': return translate('common.shared.signContinue');
    case 'account_restricted': return translate('common.enforcement.restricted');
    case 'missing': return translate('map.errors.missing');
    default: return translate('common.shared.somethingWentWrongPleaseTry');
  }
}
export const landFailure = (code: LandErrorCode): { ok: false; code: LandErrorCode; message: string } => ({ ok: false, code, message: errorText(code) });
export function landErrorOf(error: unknown): LandErrorCode {
  if (isNetworkError(error)) return 'network';
  const e = (error && typeof error === 'object' ? error : {}) as { message?: string; code?: string };
  if (e.code === 'PGRST202' || e.code === '42883') return 'missing';
  const raw = (e.message ?? '').trim();
  if (raw === 'account_suspended') return 'account_restricted';
  return CODES.find((c) => c === raw) ?? 'unknown';
}

/** Land on the server: every rule (one plot, prices, who is shown) is the database's. */
export class SupabaseLandService implements LandService {
  readonly kind = 'server';
  private readonly client: Rpc;
  constructor(client: Rpc) {
    this.client = client;
  }
  private async call<T>(fn: string, args: Record<string, unknown>, read: (v: unknown) => T): Promise<LandResult<T>> {
    try {
      const { data, error } = await this.client.rpc(fn, args);
      return error ? landFailure(landErrorOf(error)) : { ok: true, value: read(data) };
    } catch (e) {
      return landFailure(landErrorOf(e));
    }
  }
  map(): Promise<LandResult<LandMap>> {
    return this.call('land_map', {}, landMapOf);
  }
  area(id: string): Promise<LandResult<Neighbour[]>> {
    return this.call('land_area', { area: id }, neighboursOf);
  }
  take(area: string, no: number, request: string, expected: number): Promise<LandResult<LandMap>> {
    return this.call('land_take', { area, plot: no, request, expected }, landMapOf);
  }
  leave(): Promise<LandResult<LandMap>> {
    return this.call('land_leave', {}, landMapOf);
  }
  async look(c: LandLook): Promise<LandResult<MyLand>> {
    const r = await this.call('land_look', { new_style: c.style ?? null, new_roof: c.roof ?? null, new_hidden: c.hidden ?? null, new_mini: c.mini?.data ?? null, new_mini_version: c.mini?.version ?? null }, myLandOf);
    return !r.ok ? r : r.value ? { ok: true, value: r.value } : landFailure('not_found');
  }
  buyStyle(id: StyleId, request: string, expected: number): Promise<LandResult<LandMap>> {
    return this.call('land_style_buy', { wanted: id, request, expected }, landMapOf);
  }
}
