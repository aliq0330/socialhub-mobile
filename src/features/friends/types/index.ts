export type ServiceSource = 'supabase' | 'mock';

/** Minimal public identity of a person: enough to recognise them, never private profile data. */
export interface PersonCard {
  userId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
}

export interface Friend extends PersonCard {
  since: string | null;
  /** `null` when the friend hides their online status (or has never been seen). */
  lastSeenAt: string | null;
  online: boolean;
}

/** Numbers for the profile and the settings, without the lists behind them. */
export interface FriendsSummary {
  friends: number;
  online: number;
  /** Requests that wait for my answer. */
  incoming: number;
  blocked: number;
  /** Null from a database without the summary. */
  muted: number | null;
}

export interface FriendRequest extends PersonCard {
  id: string;
  createdAt: string;
}

export interface BlockedUser extends PersonCard {
  blockedAt: string;
}

export type SearchRelation = 'none' | 'friends' | 'outgoing' | 'incoming';

export interface SearchResult extends PersonCard {
  relation: SearchRelation;
  /** How many of my friends are also theirs. */
  mutual?: number;
}

/** Somebody I may know, and why. */
export interface FriendSuggestion extends PersonCard {
  mutual: number;
  sameCommunity: boolean;
  /** The venue of the room we were both in lately. */
  metVenue: string | null;
}

/** How the signed-in user relates to another user. */
export type Relation = 'self' | 'none' | 'friends' | 'outgoing' | 'incoming' | 'blocked' | 'unavailable';

export interface Relationship {
  relation: Relation;
  /** The pending request between the two, when there is one (to accept, decline or cancel). */
  requestId: string | null;
}

export type RequestDirection = 'incoming' | 'outgoing';

export function displayNameOf(person: Pick<PersonCard, 'displayName' | 'username'>): string {
  return person.displayName?.trim() || person.username;
}
