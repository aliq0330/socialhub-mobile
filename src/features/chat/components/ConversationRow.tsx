import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { Avatar, Icon, ListItem, Text } from '@/shared/components';
import { useTheme } from '@/core/theme';
import { formatRelativeTime } from '@/shared/utils';

import type { Conversation } from '../types';

/** One-line preview. Media shows its kind; a group shows no sender name because the server sends only the text. */
export function usePreview(me: string | null) {
  const t = useT();
  return (c: Conversation): string => {
    const body = (() => {
      switch (c.lastMessageType) {
        case 'image': return t('messages.list.previewPhoto');
        case 'video': return t('messages.list.previewVideo');
        case 'audio': return t('messages.list.previewVoice');
        case 'file': return t('messages.list.previewFile');
        case 'game_invite': return t('messages.list.previewGameInvite', { name: c.lastMessagePreview ?? '' });
        default: return c.lastMessagePreview ?? t('messages.list.noMessagesYet');
      }
    })();
    return me !== null && c.lastMessageSenderId === me && c.lastMessageType !== null && c.lastMessageType !== 'system' ? t('messages.list.youPrefix', { text: body }) : body;
  };
}

export function ConversationRow({ conversation, me, onPress, onLongPress }: { conversation: Conversation; me: string | null; onPress?: () => void; onLongPress?: () => void }) {
  const { colors } = useTheme();
  const t = useT();
  const preview = usePreview(me);
  const unread = conversation.unreadCount > 0;
  const subtitle = conversation.blocked ? t('messages.errors.blocked') : preview(conversation);
  return (
    <ListItem
      title={conversation.title}
      subtitle={subtitle}
      onPress={onPress}
      onLongPress={onLongPress}
      leading={<Avatar name={conversation.title || '?'} uri={conversation.avatarUrl} size={48} online={conversation.type === 'direct' ? conversation.online : undefined} />}
      trailing={
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            {conversation.isPinned ? <View accessibilityLabel={t('messages.list.pinned')}><Icon name="pin" size={13} tone="muted" /></View> : null}
            {conversation.isMuted ? <View accessibilityLabel={t('messages.list.muted')}><Icon name="notifications-off" size={13} tone="muted" /></View> : null}
            {conversation.lastMessageAt ? (
              <Text variant="caption" tone={unread ? 'accent' : 'muted'}>
                {formatRelativeTime(conversation.lastMessageAt)}
              </Text>
            ) : null}
          </View>
          {unread ? (
            <View
              accessibilityLabel={t('messages.list.unreadCount', { count: conversation.unreadCount })}
              style={{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: conversation.isMuted ? colors.textMuted : colors.primary, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text variant="captionStrong" tone="onPrimary" style={{ fontSize: 11, lineHeight: 14 }}>
                {conversation.unreadCount > 99 ? '99+' : conversation.unreadCount}
              </Text>
            </View>
          ) : null}
        </>
      }
    />
  );
}
