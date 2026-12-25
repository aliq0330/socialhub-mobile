import type { SupabaseClient } from '@supabase/supabase-js';

import type { Page } from '../../../../shared/paging/pages.ts';
import { nameMatches, readPage } from '../../../../shared/paging/readPage.ts';
import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import { mapSocialError } from '../../errors.ts';
import type { BlockedUser, Friend, FriendRequest, FriendsSummary, FriendSuggestion, Relation, Relationship, RequestDirection, SearchRelation, SearchResult } from '../../types/index.ts';
import { cleanSearchTerm, type BlockService, type FriendshipService, type PresenceService, type UserSearchService } from '../socialServices.ts';

export type RpcClient = Pick<SupabaseClient, 'rpc'>;

function failure<T = never>(error: unknown): ServiceResult<T> {
  const mapped = mapSocialError(error);
  return fail<T>(mapped.code, mapped.message);
}

/** Calls a database function and maps both returned and thrown failures. */
async function call<T>(client: RpcClient, name: string, args?: Record<string, unknown>): Promise<ServiceResult<T>> {
  try {
    const { data, error } = await client.rpc(name, args);
    if (error) return failure(error);
    return ok(data as T);
  } catch (error) {
    return failure(error);
  }
}

interface CardRow {
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
}
const card = (r: CardRow) => ({ userId: r.user_id, username: r.username, displayName: r.display_name, avatarUrl: r.avatar_url });

type FriendRow = CardRow & { since: string | null; last_seen_at: string | null; online: boolean };
type RequestRow = CardRow & { id: string; created_at: string };
const toFriend = (r: FriendRow): Friend => ({ ...card(r), since: r.since, lastSeenAt: r.last_seen_at, online: r.online === true });
const toRequest = (r: RequestRow): FriendRequest => ({ ...card(r), id: r.id, createdAt: r.created_at });

const RELATIONS: readonly Relation[] = ['self', 'none', 'friends', 'outgoing', 'incoming', 'blocked', 'unavailable'];

/**
 * All friendship changes go through server functions (`send_friend_request`, ...). The server checks
 * who is acting, blocks, privacy and duplicates; this class only calls them and maps the answers.
 */
export class SupabaseFriendshipService implements FriendshipService {
  readonly source = 'supabase' as const;
  private readonly client: RpcClient;

  constructor(client: RpcClient) {
    this.client = client;
  }

  async sendRequest(targetId: string): Promise<ServiceResult<'pending' | 'accepted'>> {
    const result = await call<string>(this.client, 'send_friend_request', { target: targetId });
    if (!result.ok) return result;
    return ok(result.value === 'accepted' ? 'accepted' : 'pending');
  }

  async respond(requestId: string, accept: boolean): Promise<ServiceResult<'accepted' | 'declined'>> {
    const result = await call<string>(this.client, 'respond_friend_request', { request_id: requestId, accept });
    if (!result.ok) return result;
    return ok(result.value === 'accepted' ? 'accepted' : 'declined');
  }

  async cancel(requestId: string): Promise<ServiceResult<true>> {
    const result = await call<null>(this.client, 'cancel_friend_request', { request_id: requestId });
    return result.ok ? ok(true as const) : result;
  }

  async removeFriend(userId: string): Promise<ServiceResult<true>> {
    const result = await call<null>(this.client, 'remove_friend', { other: userId });
    return result.ok ? ok(true as const) : result;
  }

  friendsPage(offset: number | null, search?: string): Promise<ServiceResult<Page<Friend>>> {
    return readPage<FriendRow, Friend>(this.client, {
      name: 'friends_page', args: { search: search?.trim() || null }, offset,
      old: { name: 'list_friends', keep: (r) => nameMatches(r, search) }, map: toFriend, mapError: mapSocialError,
    });
  }

  async friendsAmong(userIds: readonly string[]): Promise<ServiceResult<Friend[]>> {
    if (userIds.length === 0) return ok([]);
    const some = await call<FriendRow[]>(this.client, 'friends_among', { people: userIds });
    if (some.ok) return ok((some.value ?? []).map(toFriend));
    if (some.error.code !== 'missing') return some;
    const all = await call<FriendRow[]>(this.client, 'list_friends');
    return all.ok ? ok((all.value ?? []).filter((r) => userIds.includes(r.user_id)).map(toFriend)) : all;
  }

  async summary(): Promise<ServiceResult<FriendsSummary>> {
    const result = await call<Partial<FriendsSummary> | null>(this.client, 'friends_summary');
    if (result.ok) {
      const n = result.value ?? {};
      return ok({ friends: n.friends ?? 0, online: n.online ?? 0, incoming: n.incoming ?? 0, blocked: n.blocked ?? 0, muted: n.muted ?? 0 });
    }
    if (result.error.code !== 'missing') return result;
    const [friends, incoming, blocked] = await Promise.all([
      call<FriendRow[]>(this.client, 'list_friends'), call<unknown[]>(this.client, 'list_friend_requests', { direction: 'incoming' }), call<unknown[]>(this.client, 'list_blocked_users'),
    ]);
    if (!friends.ok) return friends;
    if (!incoming.ok) return incoming;
    if (!blocked.ok) return blocked;
    const mine = friends.value ?? [];
    return ok({ friends: mine.length, online: mine.filter((f) => f.online).length, incoming: incoming.value?.length ?? 0, blocked: blocked.value?.length ?? 0, muted: null });
  }

  requestsPage(direction: RequestDirection, offset: number | null): Promise<ServiceResult<Page<FriendRequest>>> {
    return readPage<RequestRow, FriendRequest>(this.client, {
      name: 'friend_requests_page', args: { direction }, offset, old: { name: 'list_friend_requests', args: { direction } }, map: toRequest, mapError: mapSocialError,
    });
  }

  async requestsFrom(userIds: readonly string[]): Promise<ServiceResult<FriendRequest[]>> {
    if (userIds.length === 0) return ok([]);
    const page = await readPage<RequestRow, FriendRequest>(this.client, {
      name: 'friend_requests_page', args: { direction: 'incoming', people: userIds }, offset: 0, size: 60,
      old: { name: 'list_friend_requests', args: { direction: 'incoming' }, keep: (r) => userIds.includes(r.user_id) }, map: toRequest, mapError: mapSocialError,
    });
    return page.ok ? ok(page.value.items) : page;
  }

  async getRelationship(userId: string): Promise<ServiceResult<Relationship>> {
    const result = await call<Array<{ relation: string; request_id: string | null }>>(this.client, 'get_relationship', { target: userId });
    if (!result.ok) return result;
    const row = result.value?.[0];
    const relation = RELATIONS.find((r) => r === row?.relation) ?? 'none';
    return ok({ relation, requestId: row?.request_id ?? null });
  }

  async friendCount(userId: string): Promise<ServiceResult<number | null>> {
    const result = await call<number | null>(this.client, 'friend_count', { target: userId });
    if (!result.ok) return result;
    return ok(typeof result.value === 'number' ? result.value : null);
  }
}

export class SupabaseUserSearchService implements UserSearchService {
  readonly source = 'supabase' as const;
  private readonly client: RpcClient;

  constructor(client: RpcClient) {
    this.client = client;
  }

  async search(term: string): Promise<ServiceResult<SearchResult[]>> {
    const cleaned = cleanSearchTerm(term);
    if (!cleaned) return ok([]); // never hit the network for an empty or one-letter search
    const result = await call<Array<CardRow & { relation: string; mutual?: number }>>(this.client, 'search_users', { term: cleaned, max_results: 20 });
    if (!result.ok) return result;
    const known: readonly SearchRelation[] = ['none', 'friends', 'outgoing', 'incoming'];
    return ok((result.value ?? []).map((r) => ({ ...card(r), relation: known.find((k) => k === r.relation) ?? 'none', mutual: r.mutual ?? 0 })));
  }

  async suggestions(): Promise<ServiceResult<FriendSuggestion[]>> {
    const result = await call<Array<CardRow & { mutual: number; same_community: boolean; met_venue: string | null }>>(this.client, 'friend_suggestions', { max_results: 8 });
    if (!result.ok) return result;
    return ok((result.value ?? []).map((r) => ({ ...card(r), mutual: r.mutual ?? 0, sameCommunity: r.same_community === true, metVenue: r.met_venue })));
  }

  async mutual(userIds: string[]): Promise<ServiceResult<Record<string, number>>> {
    if (userIds.length === 0) return ok({});
    const result = await call<Array<{ user_id: string; mutual: number }>>(this.client, 'mutual_friends', { targets: userIds });
    if (!result.ok) return result;
    return ok(Object.fromEntries((result.value ?? []).map((r) => [r.user_id, r.mutual])));
  }
}

export class SupabaseBlockService implements BlockService {
  readonly source = 'supabase' as const;
  private readonly client: RpcClient;

  constructor(client: RpcClient) {
    this.client = client;
  }

  async block(userId: string): Promise<ServiceResult<true>> {
    const result = await call<null>(this.client, 'block_user', { target: userId });
    return result.ok ? ok(true as const) : result;
  }

  async unblock(userId: string): Promise<ServiceResult<true>> {
    const result = await call<null>(this.client, 'unblock_user', { target: userId });
    return result.ok ? ok(true as const) : result;
  }

  blockedPage(offset: number | null): Promise<ServiceResult<Page<BlockedUser>>> {
    return readPage<CardRow & { blocked_at: string }, BlockedUser>(this.client, {
      name: 'blocked_users_page', offset, old: { name: 'list_blocked_users' }, map: (r) => ({ ...card(r), blockedAt: r.blocked_at }), mapError: mapSocialError,
    });
  }
}

export class SupabasePresenceService implements PresenceService {
  readonly source = 'supabase' as const;
  private readonly client: RpcClient;

  constructor(client: RpcClient) {
    this.client = client;
  }

  async touch(): Promise<ServiceResult<true>> {
    const result = await call<null>(this.client, 'touch_presence');
    return result.ok ? ok(true as const) : result;
  }
}
