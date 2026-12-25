import type { ServiceResult } from '../../../shared/utils/result.ts';
import type { Page } from '../../../shared/paging/pages.ts';
import type { BlockedUser, Friend, FriendRequest, FriendsSummary, RequestDirection, Relationship, FriendSuggestion, SearchResult, ServiceSource } from '../types/index.ts';

export interface FriendshipService {
  readonly source: ServiceSource;
  /** `accepted` when the other person had already asked you (the two requests cross). */
  sendRequest(targetId: string): Promise<ServiceResult<'pending' | 'accepted'>>;
  respond(requestId: string, accept: boolean): Promise<ServiceResult<'accepted' | 'declined'>>;
  cancel(requestId: string): Promise<ServiceResult<true>>;
  removeFriend(userId: string): Promise<ServiceResult<true>>;
  /** Online friends first, then who was seen last; `search` in the name and the user name. */
  friendsPage(offset: number | null, search?: string): Promise<ServiceResult<Page<Friend>>>;
  /** Those of these people who are my friends. */
  friendsAmong(userIds: readonly string[]): Promise<ServiceResult<Friend[]>>;
  summary(): Promise<ServiceResult<FriendsSummary>>;
  requestsPage(direction: RequestDirection, offset: number | null): Promise<ServiceResult<Page<FriendRequest>>>;
  /** The requests these people sent me. */
  requestsFrom(userIds: readonly string[]): Promise<ServiceResult<FriendRequest[]>>;
  getRelationship(userId: string): Promise<ServiceResult<Relationship>>;
  /** `null` when you may not see that profile, so private profiles do not leak a number. */
  friendCount(userId: string): Promise<ServiceResult<number | null>>;
}

export interface UserSearchService {
  readonly source: ServiceSource;
  /** Finds people by username or display name. Queries under 2 characters return nothing. */
  search(term: string): Promise<ServiceResult<SearchResult[]>>;
  suggestions(): Promise<ServiceResult<FriendSuggestion[]>>;
  /** How many of my friends each of these people also has. */
  mutual(userIds: string[]): Promise<ServiceResult<Record<string, number>>>;
}

export interface BlockService {
  readonly source: ServiceSource;
  block(userId: string): Promise<ServiceResult<true>>;
  unblock(userId: string): Promise<ServiceResult<true>>;
  blockedPage(offset: number | null): Promise<ServiceResult<Page<BlockedUser>>>;
}

export interface PresenceService {
  readonly source: ServiceSource;
  /** Records "I am active now". Friends only see it if the user enabled online status. */
  touch(): Promise<ServiceResult<true>>;
}

export interface SocialServices {
  friendship: FriendshipService;
  search: UserSearchService;
  blocks: BlockService;
  presence: PresenceService;
}

/** A search term that is worth sending: trimmed, `@` removed, at least 2 and at most 40 characters. */
export function cleanSearchTerm(term: string): string | null {
  const cleaned = term.trim().replace(/^@+/, '').trim();
  return cleaned.length >= 2 && cleaned.length <= 40 ? cleaned : null;
}
