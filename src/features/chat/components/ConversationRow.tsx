import { Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { Avatar, Icon, Text } from '@/shared/components';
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
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={conversation.title}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 11, opacity: pressed ? 0.7 : 1 })}
    >
      <Avatar
        name={conversation.title || '?'}
        uri={conversation.avatarUrl}
        size={52}
        square={conversation.type !== 'direct'}
        online={conversation.type === 'direct' ? conversation.online : undefined}
      />
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text variant="bodyStrong" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
            {conversation.title}
          </Text>
          {conversation.isPinned ? <View accessibilityLabel={t('messages.list.pinned')}><Icon name="pin" size={13} tone="muted" /></View> : null}
          {conversation.isMuted ? <View accessibilityLabel={t('messages.list.muted')}><Icon name="bell-off" size={13} tone="muted" /></View> : null}
          {conversation.lastMessageAt ? (
            <Text variant="caption" numberOfLines={1} style={{ fontSize: 12, color: unread ? colors.primaryInk : colors.textMuted, fontVariant: ['tabular-nums'] }}>
              {formatRelativeTime(conversation.lastMessageAt)}
            </Text>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text variant="body" numberOfLines={1} style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 19, color: unread ? colors.text : colors.textSecondary, fontWeight: unread ? '500' : '400' }}>
            {subtitle}
          </Text>
          {unread ? (
            <View
              accessibilityLabel={t('messages.list.unreadCount', { count: conversation.unreadCount })}
              style={{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: conversation.isMuted ? colors.borderStrong : colors.primary, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text variant="captionStrong" tone="onPrimary" style={{ fontSize: 11, lineHeight: 14, fontWeight: '700', color: conversation.isMuted ? colors.text : colors.onPrimary }}>
                {conversation.unreadCount > 99 ? '99+' : conversation.unreadCount}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}
