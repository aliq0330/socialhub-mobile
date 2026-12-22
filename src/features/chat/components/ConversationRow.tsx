import { Pressable, View } from 'react-native';

import { formatDate, formatTime, useT } from '@/core/i18n';
import { Avatar, Icon, IconBox, Text, toneIndex } from '@/shared/components';
import { useTheme } from '@/core/theme';

import { roomInviteIn } from '../domain/roomInvite';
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
        default: return roomInviteIn(c.lastMessagePreview) ? t('messages.list.previewRoomInvite') : (c.lastMessagePreview ?? t('messages.list.noMessagesYet'));
      }
    })();
    return me !== null && c.lastMessageSenderId === me && c.lastMessageType !== null && c.lastMessageType !== 'system' ? t('messages.list.youPrefix', { text: body }) : body;
  };
}

/** When the last message was: the time today, "yesterday", or the date. */
export function shortWhen(value: string, yesterday: string): string {
  const at = new Date(value);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (at.getTime() >= today.getTime()) return formatTime(at);
  if (at.getTime() >= today.getTime() - 86_400_000) return yesterday;
  return formatDate(at, 'dayMonth');
}

export function ConversationRow({ conversation, me, onPress, onLongPress }: { conversation: Conversation; me: string | null; onPress?: () => void; onLongPress?: () => void }) {
  const { colors } = useTheme();
  const t = useT();
  const preview = usePreview(me);
  const unread = conversation.unreadCount > 0;
  const subtitle = conversation.blocked ? t('messages.errors.blocked') : preview(conversation);
  const direct = conversation.type === 'direct';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={conversation.title}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, paddingVertical: 8, opacity: pressed ? 0.7 : 1 })}
    >
      {direct || conversation.avatarUrl ? (
        <Avatar name={conversation.title || '?'} uri={conversation.avatarUrl} userId={conversation.otherUserId} size={52} square={!direct} online={direct && conversation.online ? true : undefined} />
      ) : (
        <IconBox icon="people" color={colors.accents[toneIndex(conversation.id, colors.accents.length)]} size={52} />
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {conversation.title}
        </Text>
        <Text variant="caption" numberOfLines={1} style={{ marginTop: 2, color: unread ? colors.text : colors.textSecondary }}>
          {subtitle}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {conversation.isPinned ? <View accessibilityLabel={t('messages.list.pinned')}><Icon name="pin" size={11} tone="muted" /></View> : null}
          {conversation.isMuted ? <View accessibilityLabel={t('messages.list.muted')}><Icon name="bell-off" size={11} tone="muted" /></View> : null}
          {conversation.lastMessageAt ? (
            <Text variant="caption" numberOfLines={1} style={{ fontSize: 11, lineHeight: 15, color: colors.textSecondary, fontVariant: ['tabular-nums'] }}>
              {shortWhen(conversation.lastMessageAt, t('messages.list.yesterday'))}
            </Text>
          ) : null}
        </View>
        {unread ? (
          <View
            accessibilityLabel={t('messages.list.unreadCount', { count: conversation.unreadCount })}
            style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 5, backgroundColor: conversation.isMuted ? colors.borderStrong : colors.primary, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text variant="captionStrong" style={{ fontSize: 11, lineHeight: 14, fontWeight: '800', color: conversation.isMuted ? colors.text : colors.onPrimary }}>
              {conversation.unreadCount > 99 ? '99+' : conversation.unreadCount}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}
