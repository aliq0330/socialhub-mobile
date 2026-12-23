import type { SupabaseClient } from '@supabase/supabase-js';

import { translate } from '../../../core/i18n/translate.ts';
import { isNetworkError } from '../../../shared/utils/netError.ts';
import { normalizeDoc } from '../engine/normalize.ts';
import type { HomeDoc } from '../engine/types.ts';
import type { DoorState, Home, HomeAccess, HomeErrorCode, HomeResult, HomeService, HomeState, HomeVersion, Knock, OpenHome } from './homeService.ts';

type Rpc = Pick<SupabaseClient, 'rpc'>;

const CODES: readonly HomeErrorCode[] = ['conflict', 'home_closed', 'not_found', 'forbidden', 'not_in_room', 'too_large', 'invalid_input', 'rate_limited', 'not_signed_in', 'account_restricted'];

export function homeErrorText(code: HomeErrorCode): string {
  switch (code) {
    case 'network': return translate('homes.errors.network');
    case 'conflict': return translate('homes.errors.conflict');
    case 'home_closed': return translate('homes.errors.closed');
    case 'not_found': return translate('homes.errors.notFound');
    case 'forbidden': return translate('homes.errors.forbidden');
    case 'not_in_room': return translate('homes.errors.notInRoom');
    case 'too_large': return translate('homes.errors.tooLarge');
    case 'invalid_input': return translate('homes.errors.invalid');
    case 'rate_limited': return translate('homes.errors.rate');
    case 'not_signed_in': return translate('common.shared.signContinue');
    case 'account_restricted': return translate('common.enforcement.restricted');
    case 'missing': return translate('homes.errors.missing');
    default: return translate('common.shared.somethingWentWrongPleaseTry');
  }
}

export const homeFailure = (code: HomeErrorCode): { ok: false; code: HomeErrorCode; message: string } => ({ ok: false, code, message: homeErrorText(code) });

export function homeErrorOf(error: unknown): HomeErrorCode {
  if (isNetworkError(error)) return 'network';
  const e = (error && typeof error === 'object' ? error : {}) as { message?: string; code?: string };
  // the server has no such function (yet)
  if (e.code === 'PGRST202' || e.code === '42883') return 'missing';
  const raw = (e.message ?? '').trim();
  if (raw === 'account_suspended') return 'account_restricted';
  return CODES.find((c) => c === raw) ?? 'unknown';
}

interface Row {
  owner_id: string;
  owner_name: string;
  name: string;
  access: HomeAccess;
  guest_use: boolean;
  version: number;
  doc?: unknown;
  state: unknown;
  can_edit: boolean;
  can_use: boolean;
  knock?: boolean;
}

export const stateOf = (raw: unknown): HomeState => (raw && typeof raw === 'object' ? Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'boolean')) : {});

function homeOf(r: Row): Omit<Home, 'doc'> & { doc: HomeDoc | null } {
  return { ownerId: r.owner_id, ownerName: r.owner_name, name: r.name, access: r.access, guestUse: r.guest_use, version: r.version, canEdit: r.can_edit, canUse: r.can_use, ...(typeof r.knock === 'boolean' ? { knock: r.knock } : null), state: stateOf(r.state), doc: r.doc === undefined ? null : normalizeDoc(r.doc) };
}

/** Homes on the server. Every rule (who may see, who may change, versions) is the database's; this only asks and reads. */
export class SupabaseHomeService implements HomeService {
  readonly kind = 'server';
  private readonly client: Rpc;
  constructor(client: Rpc) {
    this.client = client;
  }

  private async call<T>(fn: string, args: Record<string, unknown> = {}): Promise<HomeResult<T>> {
    try {
      const { data, error } = await this.client.rpc(fn, args);
      return error ? homeFailure(homeErrorOf(error)) : { ok: true, value: data as T };
    } catch (e) {
      return homeFailure(homeErrorOf(e));
    }
  }

  async mine(): Promise<HomeResult<Home | null>> {
    const r = await this.call<Row | null>('home_get');
    if (!r.ok || !r.value) return r as HomeResult<null>;
    const h = homeOf(r.value);
    return h.doc ? { ok: true, value: { ...h, doc: h.doc } } : homeFailure('invalid_input');
  }

  async ofRoom(roomId: string, known?: number): Promise<HomeResult<Omit<Home, 'doc'> & { doc: HomeDoc | null }>> {
    const r = await this.call<Row>('home_of_room', { rid: roomId, known: known ?? null });
    if (!r.ok) return r;
    const h = homeOf(r.value);
    return r.value.doc !== undefined && !h.doc ? homeFailure('invalid_input') : { ok: true, value: h };
  }

  save(base: number, doc: HomeDoc, extra: { name?: string; label?: string } = {}): Promise<HomeResult<{ version: number; name: string }>> {
    return this.call('home_save', { base, doc, home_name: extra.name ?? null, label: extra.label ?? null });
  }

  async versions(): Promise<HomeResult<HomeVersion[]>> {
    const r = await this.call<{ id: string; version: number; label: string | null; created_at: string; items: number; levels: number }[]>('home_versions_list');
    return r.ok ? { ok: true, value: r.value.map((v) => ({ id: v.id, version: v.version, label: v.label, at: v.created_at, items: v.items, levels: v.levels })) } : r;
  }

  async version(id: string): Promise<HomeResult<HomeDoc>> {
    const r = await this.call<unknown>('home_version_get', { vid: id });
    if (!r.ok) return r;
    const doc = normalizeDoc(r.value);
    return doc ? { ok: true, value: doc } : homeFailure('invalid_input');
  }

  async settings(change: { name?: string; access?: HomeAccess; guestUse?: boolean }): Promise<HomeResult<{ name: string; access: HomeAccess; guestUse: boolean }>> {
    const r = await this.call<{ name: string; access: HomeAccess; guest_use: boolean }>('home_settings', { new_name: change.name ?? null, new_access: change.access ?? null, new_guest_use: change.guestUse ?? null });
    return r.ok ? { ok: true, value: { name: r.value.name, access: r.value.access, guestUse: r.value.guest_use } } : r;
  }

  async use(ownerId: string, part: string, on: boolean): Promise<HomeResult<HomeState>> {
    const r = await this.call<{ state: unknown }>('home_use', { owner: ownerId, part, turned_on: on });
    return r.ok ? { ok: true, value: stateOf(r.value.state) } : r;
  }

  async open(): Promise<HomeResult<OpenHome[]>> {
    const r = await this.call<{ owner_id: string; owner_name: string; owner_avatar: string | null; name: string; access: HomeAccess; friend: boolean; people: number; levels: number; items: number }[]>('homes_open', { most: 30 });
    return r.ok ? { ok: true, value: r.value.map((h) => ({ ownerId: h.owner_id, ownerName: h.owner_name, ownerAvatar: h.owner_avatar, name: h.name, access: h.access, friend: h.friend, people: h.people, levels: h.levels, items: h.items })) } : r;
  }

  knock(ownerId: string): Promise<HomeResult<DoorState>> {
    return this.call('home_knock', { owner: ownerId });
  }
  door(ownerId: string): Promise<HomeResult<DoorState>> {
    return this.call('home_knock_state', { owner: ownerId });
  }
  async knocks(): Promise<HomeResult<Knock[]>> {
    const r = await this.call<{ id: string; username: string | null; display_name: string | null; avatar_url: string | null }[]>('home_knocks');
    return r.ok ? { ok: true, value: r.value.map((k) => ({ id: k.id, name: k.display_name || k.username || '', avatarUrl: k.avatar_url })) } : r;
  }
  async answer(guestId: string, letIn: boolean): Promise<HomeResult<null>> {
    const r = await this.call<unknown>('home_answer', { guest: guestId, open_door: letIn });
    return r.ok ? { ok: true, value: null } : r;
  }
  allowKnocks(on: boolean): Promise<HomeResult<boolean>> {
    return this.call('home_knock_setting', { allowed: on });
  }
}
