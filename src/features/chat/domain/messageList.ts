import type { ChatMessage, DeliveryStatus, Receipts } from '../types/index.ts';

/**
 * Pure helpers for the list of messages a chat screen shows. The server order is `seq`; messages that
 * exist only on this device (sending / failed) have no `seq` yet and sort after everything confirmed,
 * by the time they were typed. A message is identified by its id and, before the server answers, by
 * its client id, so a realtime event that arrives before the send call returns never makes a twin.
 */

const byOrder = (a: ChatMessage, b: ChatMessage): number => {
  if (a.seq !== null && b.seq !== null) return a.seq - b.seq;
  if (a.seq !== null) return -1;
  if (b.seq !== null) return 1;
  return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0;
};

export function sortMessages(list: readonly ChatMessage[]): ChatMessage[] {
  return [...list].sort(byOrder);
}

/** Merges incoming messages into the list. Newer data for the same message wins; order is rebuilt. */
export function mergeMessages(current: readonly ChatMessage[], incoming: readonly ChatMessage[]): ChatMessage[] {
  const map = new Map<string, ChatMessage>();
  const key = (m: ChatMessage) => m.clientId || m.id;
  for (const m of current) map.set(key(m), m);
  for (const m of incoming) {
    const existing = map.get(key(m));
    // A confirmed copy is never replaced by an unconfirmed one (e.g. a late optimistic echo).
    if (existing && existing.seq !== null && m.seq === null) continue;
    // Keep a reaction state / status the screen already knows if the new copy carries none.
    map.set(key(m), existing && m.seq !== null ? { ...m, reactions: m.reactions.length ? m.reactions : existing.reactions } : m);
  }
  return sortMessages([...map.values()]);
}

export function highestSeq(list: readonly ChatMessage[]): number | null {
  let top: number | null = null;
  for (const m of list) if (m.seq !== null && (top === null || m.seq > top)) top = m.seq;
  return top;
}

export function lowestSeq(list: readonly ChatMessage[]): number | null {
  let low: number | null = null;
  for (const m of list) if (m.seq !== null && (low === null || m.seq < low)) low = m.seq;
  return low;
}

export function markStatus(list: readonly ChatMessage[], clientId: string, status: DeliveryStatus): ChatMessage[] {
  return list.map((m) => (m.clientId === clientId ? { ...m, status } : m));
}

export function removeByClientId(list: readonly ChatMessage[], clientId: string): ChatMessage[] {
  return list.filter((m) => m.clientId !== clientId);
}

/**
 * Status of one of my confirmed messages, from the other members' pointers. `readUpTo`/`deliveredUpTo`
 * hold the highest seq each *other* member has read/received; `null` means "hidden by privacy", which
 * must never be shown as read. `all`: a group message is read only when every visible member read it.
 */
export function confirmedStatus(
  seq: number,
  pointers: { readUpTo: ReadonlyArray<number | null>; deliveredUpTo: ReadonlyArray<number | null> },
): DeliveryStatus {
  const known = (list: ReadonlyArray<number | null>) => list.filter((v): v is number => v !== null);
  const read = known(pointers.readUpTo);
  if (pointers.readUpTo.length > 0 && read.length === pointers.readUpTo.length && read.every((v) => v >= seq)) return 'read';
  const delivered = known(pointers.deliveredUpTo);
  if (pointers.deliveredUpTo.length > 0 && delivered.length === pointers.deliveredUpTo.length && delivered.every((v) => v >= seq)) return 'delivered';
  return 'sent';
}

/** Date separators: true when message `index` starts a new calendar day (device time zone). */
export function startsNewDay(list: readonly ChatMessage[], index: number): boolean {
  const m = list[index];
  if (!m) return false;
  const prev = list[index - 1];
  if (!prev) return true;
  return new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
}

/** Consecutive messages of one sender within 5 minutes share one avatar/name header. */
export function startsGroup(list: readonly ChatMessage[], index: number): boolean {
  const m = list[index];
  const prev = list[index - 1];
  if (!m || !prev) return true;
  if (prev.type === 'system' || m.type === 'system') return true;
  if (prev.sender?.id !== m.sender?.id) return true;
  return new Date(m.createdAt).getTime() - new Date(prev.createdAt).getTime() > 5 * 60 * 1000 || startsNewDay(list, index);
}

/** The pointers of some people put over the ones known. */
export function mergeReceipts(current: Receipts, some: Receipts): Receipts {
  return { readUpTo: { ...current.readUpTo, ...some.readUpTo }, deliveredUpTo: { ...current.deliveredUpTo, ...some.deliveredUpTo } };
}
