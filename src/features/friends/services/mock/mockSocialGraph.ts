import { offsetPage } from '../../../../shared/paging/pages.ts';
import { nameMatches, PAGE_SIZE } from '../../../../shared/paging/readPage.ts';
import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import type { BlockedUser, Friend, FriendRequest, Relationship, RequestDirection, SearchResult } from '../../types/index.ts';
import { cleanSearchTerm, type BlockService, type FriendshipService, type PresenceService, type SocialServices, type UserSearchService } from '../socialServices.ts';
import { translate } from '../../../../core/i18n/translate.ts';

export interface MockPerson {
  userId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  profileVisibility?: 'public' | 'friends' | 'private';
  allowFriendRequests?: boolean;
  showOnline?: boolean;
  lastSeenMinutesAgo?: number;
}

interface Edge {
  id: string;
  requester: string;
  addressee: string;
  status: 'pending' | 'accepted';
  at: string;
}

const msg = {
  self: 'You cannot do that to yourself.',
  friends: 'You are already friends.',
  requested: 'A friend request is already pending.',
  notAllowed: 'You cannot send a friend request to this person.',
  gone: 'That request is no longer available.',
};

/**
 * In-memory social graph for demo mode. It applies the SAME rules as the database functions
 * (one record per pair, no self requests, crossing requests become friendships, blocks end
 * friendships and hide people), so demo mode behaves like the real thing. It stores nothing.
 */
export class MockSocialGraph {
  private readonly people = new Map<string, MockPerson>();
  private edges: Edge[] = [];
  private blocks: Array<{ blocker: string; blocked: string; at: string }> = [];
  private counter = 0;
  readonly meId: string;

  constructor(meId: string, people: readonly MockPerson[]) {
    this.meId = meId;
    for (const p of people) this.people.set(p.userId, p);
  }

  seedFriend(userId: string): void {
    this.edges.push({ id: this.nextId(), requester: userId, addressee: this.meId, status: 'accepted', at: new Date().toISOString() });
  }
  seedIncoming(userId: string): void {
    this.edges.push({ id: this.nextId(), requester: userId, addressee: this.meId, status: 'pending', at: new Date().toISOString() });
  }

  private nextId(): string {
    this.counter += 1;
    return `mock-req-${this.counter}`;
  }

  private edgeBetween(a: string, b: string): Edge | undefined {
    return this.edges.find((e) => (e.requester === a && e.addressee === b) || (e.requester === b && e.addressee === a));
  }
  private blockedBetween(a: string, b: string): boolean {
    return this.blocks.some((x) => (x.blocker === a && x.blocked === b) || (x.blocker === b && x.blocked === a));
  }
  private card(userId: string) {
    const p = this.people.get(userId);
    return { userId, username: p?.username ?? 'unknown', displayName: p?.displayName ?? null, avatarUrl: p?.avatarUrl ?? null };
  }

  sendRequest(target: string): ServiceResult<'pending' | 'accepted'> {
    if (target === this.meId) return fail('self_request', msg.self);
    if (!this.people.has(target) || this.blockedBetween(this.meId, target)) return fail('not_allowed', msg.notAllowed);
    const existing = this.edgeBetween(this.meId, target);
    if (existing) {
      if (existing.status === 'accepted') return fail('already_friends', msg.friends);
      if (existing.requester === this.meId) return fail('already_requested', msg.requested);
      existing.status = 'accepted';
      return ok('accepted');
    }
    if (this.people.get(target)?.allowFriendRequests === false) return fail('not_allowed', msg.notAllowed);
    if (this.edges.filter((e) => e.requester === this.meId && e.status === 'pending').length >= 50) {
      return fail('too_many_requests', translate('friends.mockSocialGraph.tooManyPendingRequestsWait'));
    }
    this.edges.push({ id: this.nextId(), requester: this.meId, addressee: target, status: 'pending', at: new Date().toISOString() });
    return ok('pending');
  }

  respond(requestId: string, accept: boolean): ServiceResult<'accepted' | 'declined'> {
    const edge = this.edges.find((e) => e.id === requestId && e.addressee === this.meId && e.status === 'pending');
    if (!edge) return fail('not_found', msg.gone);
    if (accept) {
      edge.status = 'accepted';
      return ok('accepted');
    }
    this.edges = this.edges.filter((e) => e !== edge);
    return ok('declined');
  }

  cancel(requestId: string): ServiceResult<true> {
    const edge = this.edges.find((e) => e.id === requestId && e.requester === this.meId && e.status === 'pending');
    if (!edge) return fail('not_found', msg.gone);
    this.edges = this.edges.filter((e) => e !== edge);
    return ok(true as const);
  }

  removeFriend(userId: string): ServiceResult<true> {
    const edge = this.edgeBetween(this.meId, userId);
    if (!edge || edge.status !== 'accepted') return fail('not_found', msg.gone);
    this.edges = this.edges.filter((e) => e !== edge);
    return ok(true as const);
  }

  listFriends(): Friend[] {
    return this.edges
      .filter((e) => e.status === 'accepted' && (e.requester === this.meId || e.addressee === this.meId))
      .map((e) => (e.requester === this.meId ? e.addressee : e.requester))
      .filter((id) => !this.blockedBetween(this.meId, id))
      .map((id) => {
        const p = this.people.get(id);
        const shown = p?.showOnline === true;
        const minutes = p?.lastSeenMinutesAgo;
        const seen = shown && minutes !== undefined ? new Date(Date.now() - minutes * 60_000).toISOString() : null;
        return { ...this.card(id), since: null, lastSeenAt: seen, online: shown && minutes !== undefined && minutes < 2 };
      })
      .sort((a, b) => Number(b.online) - Number(a.online) || (a.displayName ?? a.username).localeCompare(b.displayName ?? b.username));
  }

  listRequests(direction: RequestDirection): FriendRequest[] {
    return this.edges
      .filter((e) => e.status === 'pending' && (direction === 'incoming' ? e.addressee === this.meId : e.requester === this.meId))
      .filter((e) => !this.blockedBetween(this.meId, direction === 'incoming' ? e.requester : e.addressee))
      .map((e) => ({ ...this.card(direction === 'incoming' ? e.requester : e.addressee), id: e.id, createdAt: e.at }))
      .reverse();
  }

  relationship(userId: string): Relationship {
    if (userId === this.meId) return { relation: 'self', requestId: null };
    if (this.blocks.some((b) => b.blocker === this.meId && b.blocked === userId)) return { relation: 'blocked', requestId: null };
    if (this.blockedBetween(this.meId, userId)) return { relation: 'unavailable', requestId: null };
    const edge = this.edgeBetween(this.meId, userId);
    if (!edge) return { relation: 'none', requestId: null };
    if (edge.status === 'accepted') return { relation: 'friends', requestId: null };
    return { relation: edge.requester === this.meId ? 'outgoing' : 'incoming', requestId: edge.id };
  }

  friendCount(userId: string): number | null {
    const p = this.people.get(userId);
    const visible =
      userId === this.meId ||
      (p !== undefined && !this.blockedBetween(this.meId, userId) && (p.profileVisibility === 'public' || (p.profileVisibility !== 'private' && this.relationship(userId).relation === 'friends')));
    if (!visible) return null;
    return this.edges.filter((e) => e.status === 'accepted' && (e.requester === userId || e.addressee === userId)).length;
  }

  search(term: string): SearchResult[] {
    const q = cleanSearchTerm(term)?.toLowerCase();
    if (!q) return [];
    return [...this.people.values()]
      .filter((p) => p.userId !== this.meId && p.profileVisibility !== 'private' && !this.blockedBetween(this.meId, p.userId))
      .filter((p) => p.username.toLowerCase().startsWith(q) || (p.displayName ?? '').toLowerCase().includes(q))
      .map((p) => {
        const rel = this.relationship(p.userId).relation;
        const relation = rel === 'friends' || rel === 'outgoing' || rel === 'incoming' ? rel : 'none';
        return { ...this.card(p.userId), relation } as SearchResult;
      })
      .sort((a, b) => Number(b.username === q) - Number(a.username === q) || a.username.localeCompare(b.username))
      .slice(0, 20);
  }

  block(userId: string): ServiceResult<true> {
    if (userId === this.meId) return fail('self_request', msg.self);
    if (!this.people.has(userId)) return fail('not_found', msg.gone);
    if (!this.blocks.some((b) => b.blocker === this.meId && b.blocked === userId)) this.blocks.push({ blocker: this.meId, blocked: userId, at: new Date().toISOString() });
    this.edges = this.edges.filter((e) => !((e.requester === this.meId && e.addressee === userId) || (e.requester === userId && e.addressee === this.meId)));
    return ok(true as const);
  }

  unblock(userId: string): ServiceResult<true> {
    this.blocks = this.blocks.filter((b) => !(b.blocker === this.meId && b.blocked === userId));
    return ok(true as const);
  }

  listBlocked(): BlockedUser[] {
    return this.blocks.filter((b) => b.blocker === this.meId).map((b) => ({ ...this.card(b.blocked), blockedAt: b.at })).reverse();
  }

  services(): SocialServices {
    const g = this;
    const part = <T>(all: T[], offset: number | null) => offsetPage(all.slice(offset ?? 0, (offset ?? 0) + PAGE_SIZE), offset ?? 0, PAGE_SIZE);
    const wrap = <T>(value: T) => Promise.resolve(ok(value));
    const friendship: FriendshipService = {
      source: 'mock',
      sendRequest: (t) => Promise.resolve(g.sendRequest(t)),
      respond: (id, a) => Promise.resolve(g.respond(id, a)),
      cancel: (id) => Promise.resolve(g.cancel(id)),
      removeFriend: (id) => Promise.resolve(g.removeFriend(id)),
      friendsPage: (offset, search) => wrap(part(g.listFriends().filter((f) => nameMatches({ display_name: f.displayName, username: f.username }, search)), offset)),
      friendsAmong: (ids) => wrap(g.listFriends().filter((f) => ids.includes(f.userId))),
      summary: () => {
        const mine = g.listFriends();
        return wrap({ friends: mine.length, online: mine.filter((f) => f.online).length, incoming: g.listRequests('incoming').length, blocked: g.listBlocked().length, muted: 0 });
      },
      requestsPage: (d, offset) => wrap(part(g.listRequests(d), offset)),
      requestsFrom: (ids) => wrap(g.listRequests('incoming').filter((r) => ids.includes(r.userId))),
      getRelationship: (id) => wrap(g.relationship(id)),
      friendCount: (id) => wrap(g.friendCount(id)),
    };
    const search: UserSearchService = {
      source: 'mock',
      search: (t) => wrap(g.search(t)),
      suggestions: () => wrap([...g.people.values()]
        .filter((p) => p.userId !== g.meId && p.profileVisibility !== 'private' && !g.blockedBetween(g.meId, p.userId) && g.relationship(p.userId).relation === 'none')
        .map((p) => ({ ...g.card(p.userId), mutual: 0, sameCommunity: false, metVenue: null }))
        .slice(0, 8)),
      mutual: () => wrap({}),
    };
    const blocks: BlockService = {
      source: 'mock',
      block: (id) => Promise.resolve(g.block(id)),
      unblock: (id) => Promise.resolve(g.unblock(id)),
      blockedPage: (offset) => wrap(part(g.listBlocked(), offset)),
    };
    const presence: PresenceService = { source: 'mock', touch: () => wrap(true as const) };
    return { friendship, search, blocks, presence };
  }
}

/** Sample people for demo mode. Clearly fictional; shown with a "demo" label in the UI. */
export const DEMO_PEOPLE: readonly MockPerson[] = [
  { userId: 'demo-maya', username: 'mayachen', displayName: 'Maya Chen', avatarUrl: null, showOnline: true, lastSeenMinutesAgo: 0 },
  { userId: 'demo-diego', username: 'diegodev', displayName: 'Diego Alvarez', avatarUrl: null, showOnline: true, lastSeenMinutesAgo: 1 },
  { userId: 'demo-sofia', username: 'sofiar', displayName: 'Sofia Rossi', avatarUrl: null, showOnline: true, lastSeenMinutesAgo: 95 },
  { userId: 'demo-kai', username: 'kai', displayName: 'Kai Tanaka', avatarUrl: null },
  { userId: 'demo-lena', username: 'lenaf', displayName: 'Lena Fischer', avatarUrl: null },
  { userId: 'demo-noah', username: 'noah_b', displayName: 'Noah Bennett', avatarUrl: null },
  { userId: 'demo-private', username: 'ghost_user', displayName: 'Private Person', avatarUrl: null, profileVisibility: 'private' },
];
