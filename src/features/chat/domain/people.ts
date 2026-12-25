import type { ChatMessage, ConversationMember } from '../types/index.ts';

/** The members given, and whoever wrote one of these messages: a channel loads only the first of its members, and those who write must have a name too. */
export function withSenders(members: readonly ConversationMember[], messages: readonly ChatMessage[]): readonly ConversationMember[] {
  const known = new Set(members.map((m) => m.userId));
  const more: ConversationMember[] = [];
  for (const { sender } of messages) {
    if (!sender || known.has(sender.id)) continue;
    known.add(sender.id);
    more.push({ userId: sender.id, role: 'member', username: sender.username, displayName: sender.displayName, avatarUrl: sender.avatarUrl, mutedUntil: null });
  }
  return more.length === 0 ? members : [...members, ...more];
}
