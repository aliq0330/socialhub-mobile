import { useRelationship } from '@/features/friends';
import { useT } from '@/core/i18n';
import { ActionMenu, type MenuAction } from '@/shared/components';

import { isUnread } from '../domain/unread';
import type { ConversationState } from '../services/chatService';
import type { Conversation } from '../types';

interface Props {
  conversation: Conversation | null;
  onClose(): void;
  onRead(conversation: Conversation, read: boolean): void;
  onChange(conversation: Conversation, state: ConversationState): void;
  /** Asks first, then empties the chat; `remove` also takes it out of the list. */
  onClear(conversation: Conversation, remove: boolean): void;
  onBlock(conversation: Conversation, block: boolean): void;
}

/** Long-press menu of a conversation row: read or unread, mute, pin, archive, block, clear, delete. */
export function ConversationMenu({ conversation, onClose, onRead, onChange, onClear, onBlock }: Props) {
  const t = useT();
  const person = conversation?.type === 'direct' ? conversation.otherUserId : null;
  const relation = useRelationship(person ?? '').data?.relation;
  if (!conversation) return null;
  const c = conversation;
  const unread = isUnread(c);
  const actions: MenuAction[] = [
    { key: 'read', icon: unread ? 'check' : 'mail', label: unread ? t('messages.list.markRead') : t('messages.list.markUnread'), onPress: () => onRead(c, unread) },
    { key: 'mute', icon: c.isMuted ? 'bell' : 'bell-off', label: c.isMuted ? t('messages.list.unmute') : t('messages.list.mute'), onPress: () => onChange(c, { muted: !c.isMuted }) },
    { key: 'pin', icon: 'pin-outline', label: c.isPinned ? t('messages.list.unpin') : t('messages.list.pin'), onPress: () => onChange(c, { pinned: !c.isPinned }) },
    { key: 'archive', icon: 'archive-outline', label: c.archivedAt ? t('messages.list.unarchive') : t('messages.list.archive'), onPress: () => onChange(c, { archived: c.archivedAt === null }) },
    // Somebody who blocked me is "unavailable": that is not said, and there is nothing to do about it here.
    ...(person === null || relation === 'unavailable'
      ? []
      : relation === 'blocked'
        ? [{ key: 'unblock', icon: 'unlock' as const, label: t('common.shared.unblock'), onPress: () => onBlock(c, false) }]
        : [{ key: 'block', icon: 'ban' as const, label: t('messages.list.block'), danger: true, onPress: () => onBlock(c, true) }]),
    { key: 'clear', icon: 'close', label: t('messages.list.clear'), danger: true, onPress: () => onClear(c, false) },
    { key: 'delete', icon: 'trash', label: t('messages.list.delete'), danger: true, onPress: () => onClear(c, true) },
  ];
  return <ActionMenu visible title={c.title} onClose={onClose} actions={actions} />;
}
