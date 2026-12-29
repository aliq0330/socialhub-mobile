import type { Loaded, Page } from '../../../shared/paging/pages.ts';
import { isUnread } from './unread.ts';
import type { Conversation, ConversationCursor, ConversationView } from '../types/index.ts';

/**
 * Keeps the loaded pages of the chat list right without reading them again (docs/CHAT-ARCHITECTURE.md): after a hint only the chats it
 * names are asked for, and their rows are put where they belong now.
 */
export type ConversationPages = Loaded<Page<Conversation, ConversationCursor>>;

const timeOf = (c: Conversation): string => c.sortAt ?? c.lastMessageAt ?? '';

/** The order of the server: pinned first, then the newest, then by id. */
export function compareConversations(a: Conversation, b: Conversation): number {
  if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
  const [x, y] = [Date.parse(timeOf(a)) || 0, Date.parse(timeOf(b)) || 0];
  if (x !== y) return y - x;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}

export function belongsIn(view: ConversationView, c: Conversation): boolean {
  if (view === 'archived') return c.archivedAt !== null;
  if (c.archivedAt !== null) return false;
  if (view === 'unread') return isUnread(c);
  if (view === 'direct') return c.type === 'direct';
  if (view === 'groups') return c.type === 'group';
  return true;
}

const cursorOf = (c: Conversation): ConversationCursor => ({ pinned: c.isPinned, at: timeOf(c), id: c.id });
export { cursorOf as conversationCursor };

/** Whether a row comes before the place where the next page starts (and so belongs to what is loaded already). */
function isLoaded(c: Conversation, next: ConversationCursor | null): boolean {
  if (!next) return true;
  if (c.isPinned !== next.pinned) return c.isPinned;
  const [x, y] = [Date.parse(timeOf(c)) || 0, Date.parse(next.at) || 0];
  return x !== y ? x > y : c.id >= next.id;
}

/**
 * `rows` are the new rows of `ids`; an id without a row is a chat I am no longer in. In a searched list (`searched`) only rows that were
 * there already are changed, because the phone cannot tell what else the search would find.
 */
export function putConversations(data: ConversationPages | undefined, view: ConversationView, ids: readonly string[], rows: readonly Conversation[], searched = false): ConversationPages | undefined {
  if (!data || data.pages.length === 0) return data;
  const asked = new Set(ids);
  const next = data.pages[data.pages.length - 1]!.next;
  const shown = new Set(data.pages.flatMap((p) => p.items.map((c) => c.id)));
  const fresh = rows.filter((c) => belongsIn(view, c) && isLoaded(c, next) && (!searched || shown.has(c.id)));
  if (fresh.length === 0 && !ids.some((id) => shown.has(id))) return data;

  const pages = data.pages.map((p) => ({ ...p, items: p.items.filter((c) => !asked.has(c.id)) }));
  for (const c of [...fresh].sort(compareConversations)) {
    // Into the first page whose last row comes after it; else at the end.
    const page = pages.find((p) => p.items.length > 0 && compareConversations(c, p.items[p.items.length - 1]!) < 0) ?? pages[pages.length - 1]!;
    const at = page.items.findIndex((other) => compareConversations(c, other) < 0);
    page.items.splice(at < 0 ? page.items.length : at, 0, c);
  }
  return { ...data, pages };
}

/** My own change (read, muted, pinned, archived) in one chat, shown before the server has answered. */
export function changeConversation(data: ConversationPages | undefined, view: ConversationView, id: string, change: Partial<Conversation>, searched = false): ConversationPages | undefined {
  const row = data?.pages.flatMap((p) => p.items).find((c) => c.id === id);
  if (!row) return data;
  const next = { ...row, ...change };
  // A chat that was just read stays in the list of unread ones until that list is opened again, so it does not vanish under the finger.
  if (view === 'unread' && change.unreadCount === 0) {
    return { ...data!, pages: data!.pages.map((p) => ({ ...p, items: p.items.map((c) => (c.id === id ? next : c)) })) };
  }
  return putConversations(data, view, [id], [next], searched);
}
