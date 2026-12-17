import { useT } from '@/core/i18n';
import { ActionMenu, type IconName } from '@/shared/components';

import type { ConversationState } from '../services/chatService';
import type { Conversation } from '../types';

/** Long-press menu of a conversation row: mute, pin, archive. */
export function ConversationMenu({ conversation, onClose, onChange }: { conversation: Conversation | null; onClose(): void; onChange(conversation: Conversation, state: ConversationState): void }) {
  const t = useT();
  if (!conversation) return null;
  const items: Array<{ key: string; icon: IconName; label: string; state: ConversationState }> = [
    { key: 'mute', icon: conversation.isMuted ? 'notifications-outline' : 'notifications-off-outline', label: conversation.isMuted ? t('messages.list.unmute') : t('messages.list.mute'), state: { muted: !conversation.isMuted } },
    { key: 'pin', icon: 'pin-outline', label: conversation.isPinned ? t('messages.list.unpin') : t('messages.list.pin'), state: { pinned: !conversation.isPinned } },
    { key: 'archive', icon: 'archive-outline', label: conversation.archivedAt ? t('messages.list.unarchive') : t('messages.list.archive'), state: { archived: conversation.archivedAt === null } },
  ];
  return (
    <ActionMenu
      visible
      title={conversation.title}
      onClose={onClose}
      actions={items.map((item) => ({ key: item.key, icon: item.icon, label: item.label, onPress: () => onChange(conversation, item.state) }))}
    />
  );
}
