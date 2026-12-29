import { useCallback } from 'react';
import { Pressable, View } from 'react-native';

import { formatDate, formatTime, useT } from '@/core/i18n';
import { Avatar, Icon, IconBox, Text, toneIndex } from '@/shared/components';
import { useAppLinkWords } from '@/shared/hooks';
import { useTheme } from '@/core/theme';

import { roomInviteIn } from '../domain/roomInvite';
import { shareIn } from '../domain/share';
import { isUnread } from '../domain/unread';
import type { ChatMessage, Conversation } from '../types';

/** What stands for a message without words: "Photo", "Voice message"... */
export function useMessageKind() {
  const t = useT();
  return (m: Pick<ChatMessage, 'type'>): string => (m.type === 'image' ? t('messages.list.previewPhoto') : m.type === 'video' ? t('messages.list.previewVideo') : m.type === 'audio' ? t('messages.list.previewVoice') : m.type === 'file' ? t('messages.list.previewFile') : '');
}

/** The words of a message in one line. A link into the app is never written out but named ("Post", "Room invite"), also inside a sentence and when it was cut off. */
export function useMessageWords() {
  const t = useT();
  const { words } = useAppLinkWords();
  return useCallback((content: string | null | undefined): string => {
    const share = shareIn(content);
    if (share) return share.kind === 'post' ? t('messages.share.kindPost') : share.kind === 'event' ? t('messages.share.kindEvent') : t('messages.share.kindGame');
    return roomInviteIn(content) ? t('messages.list.previewRoomInvite') : words(content ?? '');
  }, [t, words]);
}

/** One-line preview: "You:" or, in a group, the writer's name in front of it. Media shows its kind. */
export function usePreview(me: string | null) {
  const t = useT();
  const words = useMessageWords();
  return (c: Conversation): string => {
    const body = (() => {
      switch (c.lastMessageType) {
        case 'image': return t('messages.list.previewPhoto');
        case 'video': return t('messages.list.previewVideo');
        case 'audio': return t('messages.list.previewVoice');
        case 'file': return t('messages.list.previewFile');
        case 'deleted': return t('messages.list.messageDeleted');
        case 'game_invite': return t('messages.list.previewGameInvite', { name: c.lastMessagePreview ?? '' });
        default: return words(c.lastMessagePreview) || t('messages.list.noMessagesYet');
      }
    })();
    if (c.lastMessageType === null || c.lastMessageType === 'system') return body;
    if (c.lastMessageType === 'deleted') return body;
    if (me !== null && c.lastMessageSenderId === me) return t('messages.list.youPrefix', { text: body });
    return c.type === 'group' && c.lastMessageSenderName ? t('messages.list.senderPrefix', { name: c.lastMessageSenderName, text: body }) : body;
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

/** The picture of a conversation: the other person, or the group's sign in its own colour. The same in the list, the header, the info page and banners. */
export function ConversationFace({ conversation, size }: { conversation: Pick<Conversation, 'id' | 'type' | 'title' | 'avatarUrl' | 'otherUserId'> & { online?: boolean }; size: number }) {
  const { colors } = useTheme();
  const direct = conversation.type === 'direct';
  if (!direct && !conversation.avatarUrl) return <IconBox icon="people" color={colors.accents[toneIndex(conversation.id, colors.accents.length)]} size={size} />;
  return <Avatar name={conversation.title || '?'} uri={conversation.avatarUrl} userId={conversation.otherUserId} size={size} square={!direct} online={direct && conversation.online ? true : undefined} />;
}

export function ConversationRow({ conversation, me, onPress, onLongPress }: { conversation: Conversation; me: string | null; onPress?: () => void; onLongPress?: () => void }) {
  const { colors } = useTheme();
  const t = useT();
  const preview = usePreview(me);
  const unread = isUnread(conversation);
  const subtitle = conversation.blocked ? t('messages.errors.blocked') : preview(conversation);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={conversation.title}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, paddingVertical: 8, opacity: pressed ? 0.7 : 1 })}
    >
      <ConversationFace conversation={conversation} size={52} />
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
          {conversation.isPinned ? <View accessibilityLabel={t('messages.list.pinned')}><Icon name="pushpin" size={13} tone="muted" /></View> : null}
          {conversation.isMuted ? <View accessibilityLabel={t('messages.list.muted')}><Icon name="bell-off" size={11} tone="muted" /></View> : null}
          {conversation.lastMessageAt ? (
            <Text variant="caption" numberOfLines={1} style={{ fontSize: 11, lineHeight: 15, color: colors.textSecondary, fontVariant: ['tabular-nums'] }}>
              {shortWhen(conversation.lastMessageAt, t('messages.list.yesterday'))}
            </Text>
          ) : null}
        </View>
        {unread ? (
          <View
            accessibilityLabel={conversation.unreadCount > 0 ? t('messages.list.unreadCount', { count: conversation.unreadCount }) : t('messages.list.unread')}
            style={{ ...(conversation.unreadCount > 0 ? { minWidth: 22, height: 22 } : { width: 14, height: 14, marginRight: 4 }), borderRadius: 11, paddingHorizontal: conversation.unreadCount > 0 ? 5 : 0, backgroundColor: conversation.isMuted ? colors.borderStrong : colors.primary, alignItems: 'center', justifyContent: 'center' }}
          >
            {conversation.unreadCount > 0 ? (
              <Text variant="captionStrong" style={{ fontSize: 11, lineHeight: 14, fontWeight: '800', color: conversation.isMuted ? colors.text : colors.onPrimary }}>
                {conversation.unreadCount > 99 ? '99+' : conversation.unreadCount}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}
