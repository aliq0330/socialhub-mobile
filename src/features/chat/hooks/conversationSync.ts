import type { QueryClient, QueryKey } from '@tanstack/react-query';

import { changeConversation, putConversations, type ConversationPages } from '../domain/conversationList';
import { chatServices } from '../services';
import type { Conversation, ConversationView } from '../types';

/** `['chat', 'conversations', view, search]`: every list of chats that is loaded, whichever chip and search it is for. */
export const CONVERSATIONS_KEY = ['chat', 'conversations'] as const;
/** As many as `conversation_changes` answers for at once. */
const MAX_ASKED = 60;
const describe = (key: QueryKey) => ({ view: key[2] as ConversationView, searched: typeof key[3] === 'string' && key[3] !== '' });

function eachList(client: QueryClient, update: (data: ConversationPages, view: ConversationView, searched: boolean) => ConversationPages | undefined): void {
  for (const [key, data] of client.getQueriesData<ConversationPages>({ queryKey: CONVERSATIONS_KEY })) {
    if (!data) continue;
    const { view, searched } = describe(key);
    const next = update(data, view, searched);
    // The time of the last full read stays, so a patched list is still read again when it is old.
    if (next !== data) client.setQueryData(key, next, { updatedAt: client.getQueryState(key)?.dataUpdatedAt });
  }
}

/** The row of a chat as some list has it. */
export function knownConversation(client: QueryClient, id: string): Conversation | undefined {
  for (const [, data] of client.getQueriesData<ConversationPages>({ queryKey: CONVERSATIONS_KEY })) {
    const row = data?.pages.flatMap((p) => p.items).find((c) => c.id === id);
    if (row) return row;
  }
  return undefined;
}

/** Asks for these chats only and puts them where they belong in every list that is loaded. Returns their rows. */
export async function syncConversations(client: QueryClient, ids: readonly string[]): Promise<Conversation[]> {
  if (ids.length === 0) return [];
  if (ids.length > MAX_ASKED) {
    void client.invalidateQueries({ queryKey: CONVERSATIONS_KEY });
    return [];
  }
  const result = await chatServices.chat.conversationChanges({ ids: [...ids] });
  if (!result.ok || result.value.tooMany) {
    void client.invalidateQueries({ queryKey: CONVERSATIONS_KEY });
    return [];
  }
  const { items } = result.value;
  eachList(client, (data, view, searched) => putConversations(data, view, ids, items, searched));
  return items;
}

/** What was still being written when the last answer was made comes a moment later; the time asked for reaches back over it. */
const OVERLAP_MS = 5_000;
/** The first question after the start has no time of the server yet. */
const FIRST_LOOK_MS = 60_000;

/** After the connection was away: only what changed since `at`, the time the server gave last. Returns the new one. */
export async function catchUpConversations(client: QueryClient, at: string | null): Promise<string | null> {
  const since = at === null ? Date.now() - FIRST_LOOK_MS : Date.parse(at) - OVERLAP_MS;
  const result = await chatServices.chat.conversationChanges({ since: new Date(since).toISOString() });
  if (!result.ok || result.value.tooMany) {
    void client.invalidateQueries({ queryKey: CONVERSATIONS_KEY });
    return result.ok ? result.value.at : at;
  }
  const { items, gone } = result.value;
  eachList(client, (data, view, searched) => putConversations(data, view, [...items.map((c) => c.id), ...gone], items, searched));
  return result.value.at;
}

/** I deleted a chat: out of every list at once. */
export function dropConversation(client: QueryClient, id: string): void {
  eachList(client, (data, view, searched) => putConversations(data, view, [id], [], searched));
}

/** What I did to a chat, shown in the lists at once. */
export function patchConversation(client: QueryClient, id: string, change: Partial<Conversation>): void {
  eachList(client, (data, view, searched) => changeConversation(data, view, id, change, searched));
}
