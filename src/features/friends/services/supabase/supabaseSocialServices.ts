import type { SupabaseClient } from '@supabase/supabase-js';

import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import { mapSocialError } from '../../errors.ts';
import type { BlockedUser, Friend, FriendRequest, FriendSuggestion, Relation, Relationship, RequestDirection, SearchRelation, SearchResult } from '../../types/index.ts';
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

  async listFriends(): Promise<ServiceResult<Friend[]>> {
    const result = await call<Array<CardRow & { since: string | null; last_seen_at: string | null; online: boolean }>>(this.client, 'list_friends');
    if (!result.ok) return result;
    return ok((result.value ?? []).map((r) => ({ ...card(r), since: r.since, lastSeenAt: r.last_seen_at, online: r.online === true })));
  }

  async listRequests(direction: RequestDirection): Promise<ServiceResult<FriendRequest[]>> {
    const result = await call<Array<CardRow & { id: string; created_at: string }>>(this.client, 'list_friend_requests', { direction });
    if (!result.ok) return result;
    return ok((result.value ?? []).map((r) => ({ ...card(r), id: r.id, createdAt: r.created_at })));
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

  async listBlocked(): Promise<ServiceResult<BlockedUser[]>> {
    const result = await call<Array<CardRow & { blocked_at: string }>>(this.client, 'list_blocked_users');
    if (!result.ok) return result;
    return ok((result.value ?? []).map((r) => ({ ...card(r), blockedAt: r.blocked_at })));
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
