/**
 * Something of the app sent into a chat: a post, an event, or how a game ended. It travels as a link at the start of an ordinary text
 * message (like a room invite), and the chat draws a card instead. The link gives nobody access: the card asks the server for the post or
 * the event as the person who looks at it. `card=1` tells it from a link somebody pasted into words of their own.
 */
export type ChatShare =
  | { kind: 'post'; id: string }
  | { kind: 'event'; id: string }
  /** What the sender says about their own game; nothing is decided by it. */
  | { kind: 'game'; gameId: string; rank: number; players: number; score: number };

const LINK = /^socialhub:\/\/(post|events|games)\/([A-Za-z0-9_-]{1,40})\?card=1(?:&r=(\d{1,3})&n=(\d{1,3})&s=(-?\d{1,9}))?(?=\s|$)/;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Short enough for the 80 characters the server keeps as the preview of a chat. */
export function shareLink(share: ChatShare): string {
  if (share.kind === 'game') return `socialhub://games/${share.gameId}?card=1&r=${share.rank}&n=${share.players}&s=${Math.round(share.score)}`;
  return `socialhub://${share.kind === 'post' ? 'post' : 'events'}/${share.id}?card=1`;
}

export function shareIn(content: string | null | undefined): ChatShare | null {
  const match = content ? LINK.exec(content) : null;
  if (!match) return null;
  const [, place, id, rank, players, score] = match;
  if (place === 'games') return rank && players && score ? { kind: 'game', gameId: id!, rank: Number(rank), players: Number(players), score: Number(score) } : null;
  return ID.test(id!) ? (place === 'post' ? { kind: 'post', id: id! } : { kind: 'event', id: id! }) : null;
}

/** One send is a card and maybe a note; the server takes ten messages in ten seconds (`chat_limits.message_burst`). */
export const MAX_SHARE_TARGETS = 5;
/** Faces shown before one searches. */
export const SHARE_FACES = 8;

export interface ShareTarget {
  key: string;
  name: string;
  avatarUrl: string | null;
  /** Null for a group. */
  userId: string | null;
  /** Null for a friend I have no chat with yet: it is opened when something is sent. */
  conversationId: string | null;
}

interface ChatRow { id: string; type: string; title: string; avatarUrl: string | null; otherUserId: string | null; blocked: boolean }
interface FriendRow { userId: string; username: string; displayName: string | null; avatarUrl: string | null }

/** Who can be chosen: my chats as the list has them, then friends I never wrote to. Chosen ones the list does not show come first. */
export function shareTargets(chats: readonly ChatRow[], friends: readonly FriendRow[], chosen: readonly ShareTarget[] = [], limit = SHARE_FACES): ShareTarget[] {
  const all: ShareTarget[] = [];
  const seen = new Set<string>();
  const add = (target: ShareTarget) => {
    if (seen.has(target.key)) return;
    seen.add(target.key);
    all.push(target);
  };
  for (const c of chats) {
    if (c.blocked || c.type === 'channel') continue;
    const person = c.type === 'direct' ? c.otherUserId : null;
    if (c.type === 'direct' && !person) continue;
    add({ key: person ?? c.id, name: c.title, avatarUrl: c.avatarUrl, userId: person, conversationId: c.id });
  }
  // A blocked chat must not come back as a friend.
  const blocked = new Set(chats.filter((c) => c.blocked).map((c) => c.otherUserId));
  for (const f of friends) if (!blocked.has(f.userId)) add({ key: f.userId, name: f.displayName ?? f.username, avatarUrl: f.avatarUrl, userId: f.userId, conversationId: null });
  const shown = all.slice(0, limit);
  const hidden = chosen.filter((c) => !shown.some((s) => s.key === c.key));
  return [...hidden, ...shown];
}
