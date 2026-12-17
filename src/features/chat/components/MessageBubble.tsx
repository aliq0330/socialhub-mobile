import { memo } from 'react';
import { Image, Linking, Pressable, View } from 'react-native';

import { formatTime, useT, useTDynamic } from '@/core/i18n';
import { Avatar, Icon, Text } from '@/shared/components';
import { useStyles, useTheme, type Theme } from '@/core/theme';

import { splitMentions } from '../domain/mentions';
import { useChatMessageCard } from '../messageCards';
import { attachmentKey, useAttachmentUrls } from '../hooks/useAttachmentUrls';
import type { Attachment, ChatMessage, DeliveryStatus } from '../types';
import { AudioBubble } from './AudioBubble';
import { DeliveryTicks } from './StatusBits';
import { VideoBubble } from './VideoBubble';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, gap: t.spacing.sm, paddingHorizontal: t.spacing.lg, marginVertical: 2 },
  rowMine: { justifyContent: 'flex-end' as const },
  column: { maxWidth: '78%' as const, gap: 2 },
  bubble: { paddingHorizontal: 13, paddingVertical: 9, gap: t.spacing.xs, borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  mine: { backgroundColor: t.colors.primary, borderBottomLeftRadius: 18, borderBottomRightRadius: 6 },
  theirs: { backgroundColor: t.colors.surfaceSecondary, borderBottomLeftRadius: 6, borderBottomRightRadius: 18 },
  cardOnly: { backgroundColor: 'transparent', padding: 0, borderRadius: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  reply: { borderLeftWidth: 3, paddingLeft: t.spacing.sm, gap: 1, opacity: 0.85 },
  meta: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'flex-end' as const, gap: t.spacing.xs },
  reactions: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.xs, marginTop: 2 },
  chip: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 4, borderRadius: t.radius.pill, paddingHorizontal: t.spacing.sm, height: 26, borderWidth: 1, borderColor: t.colors.border, backgroundColor: t.colors.surface },
  chipMine: { borderColor: t.colors.primary, backgroundColor: t.colors.primarySoft },
  system: { alignItems: 'center' as const, paddingVertical: t.spacing.sm, paddingHorizontal: t.spacing.xl },
});

interface Props {
  message: ChatMessage;
  mine: boolean;
  /** Show the sender's name and avatar (first of a run in a group). */
  showSender: boolean;
  isGroup: boolean;
  status: DeliveryStatus;
  /** Name of a member by id, for system messages ("Maya added Kai"). */
  nameOf(userId: string | null): string;
  error?: string;
  onLongPress(message: ChatMessage): void;
  onReact(message: ChatMessage, emoji: string): void;
  onRetry(message: ChatMessage): void;
  onDiscard(message: ChatMessage): void;
}

function Attachments({ items, mine }: { items: Attachment[]; mine: boolean }) {
  const t = useT();
  const { colors } = useTheme();
  const urls = useAttachmentUrls(items);
  return (
    <View style={{ gap: 6 }}>
      {items.map((a) => {
        // A file still being sent is shown from the device; a sent one from its signed URL.
        const url = a.bucket === '' ? a.path : urls[attachmentKey(a)];
        if (a.mime.startsWith('image/')) {
          return url ? (
            <Image key={a.id} source={{ uri: url }} accessibilityLabel={a.name} style={{ width: 220, aspectRatio: a.width && a.height ? Math.min(Math.max(a.width / a.height, 0.6), 1.8) : 1, borderRadius: 12, backgroundColor: colors.border }} resizeMode="cover" />
          ) : (
            <View key={a.id} style={{ width: 220, height: 140, borderRadius: 12, backgroundColor: colors.border, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="image-outline" tone="muted" />
              <Text variant="caption" tone="muted">{t('messages.room.attachmentUnavailable')}</Text>
            </View>
          );
        }
        if (a.mime.startsWith('video/')) return url ? <VideoBubble key={a.id} url={url} width={a.width} height={a.height} /> : <Text key={a.id} variant="caption" tone="muted">{t('messages.room.attachmentUnavailable')}</Text>;
        if (a.mime.startsWith('audio/')) return url ? <AudioBubble key={a.id} url={url} durationMs={a.durationMs} /> : <Text key={a.id} variant="caption" tone="muted">{t('messages.room.voiceMessage')}</Text>;
        return (
          <Pressable key={a.id} accessibilityRole="link" accessibilityLabel={t('messages.room.openFile')} disabled={!url} onPress={() => url && void Linking.openURL(url)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40 }}>
            <Icon name="document-outline" size={22} color={mine ? colors.onPrimary : colors.primary} />
            <Text variant="bodyStrong" tone={mine ? 'onPrimary' : 'primary'} numberOfLines={1} style={{ flexShrink: 1 }}>{a.name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function MessageBubbleBase({ message, mine, showSender, isGroup, status, nameOf, error, onLongPress, onReact, onRetry, onDiscard }: Props) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const t = useT();
  const td = useTDynamic();
  const textTone = mine ? 'onPrimary' : 'primary';
  const Card = useChatMessageCard('game_invite');

  if (message.type === 'system') {
    const e = message.system;
    const role = e?.role ? td(`messages.group.role${e.role.charAt(0).toUpperCase()}${e.role.slice(1)}`, e.role) : '';
    const text = e ? td(`messages.system.${e.event}`, t('messages.system.unknown'), { actor: nameOf(e.actorId), target: nameOf(e.targetId), role, title: e.title ?? '' }) : t('messages.system.unknown');
    return (
      <View style={styles.system}>
        <Text variant="caption" tone="muted" style={{ textAlign: 'center' }}>{text}</Text>
      </View>
    );
  }

  const deleted = message.deletedAt !== null;
  const invite = !deleted && message.type === 'game_invite' ? message.gameInvite : null;
  const senderName = message.sender?.displayName ?? message.sender?.username ?? t('messages.room.senderUnknown');
  return (
    <View style={[styles.row, mine && styles.rowMine]}>
      {!mine && isGroup ? (
        <View style={{ width: 32 }}>{showSender ? <Avatar name={senderName} uri={message.sender?.avatarUrl} size={32} /> : null}</View>
      ) : null}
      <View style={styles.column}>
        {!mine && isGroup && showSender ? <Text variant="captionStrong" tone="secondary">{senderName}</Text> : null}
        <Pressable
          accessibilityLabel={t('messages.room.messageActions')}
          onLongPress={() => (status === 'sending' || status === 'failed' ? undefined : onLongPress(message))}
          delayLongPress={250}
          style={[styles.bubble, mine ? styles.mine : styles.theirs, invite && Card && styles.cardOnly]}
        >
          {message.replyTo ? (
            <View style={[styles.reply, { borderLeftColor: mine ? colors.onPrimary : colors.primary }]}>
              <Text variant="captionStrong" tone={textTone} numberOfLines={1}>{message.replyTo.senderName ?? ''}</Text>
              <Text variant="caption" tone={textTone} numberOfLines={2}>{message.replyTo.deleted ? t('messages.list.messageDeleted') : (message.replyTo.content ?? '')}</Text>
            </View>
          ) : null}
          {deleted ? (
            <Text variant="body" tone={mine ? 'onPrimary' : 'muted'} style={{ fontStyle: 'italic' }}>{t('messages.list.messageDeleted')}</Text>
          ) : (
            <>
              {message.attachments.length ? <Attachments items={message.attachments} mine={mine} /> : null}
              {invite && Card ? (
                <Card.component messageId={message.id} roomId={invite.roomId} gameId={invite.gameId} mine={mine} />
              ) : message.type === 'game_invite' && !deleted ? (
                <Text variant="captionStrong" tone={textTone}>{t('messages.list.gameInvite')}</Text>
              ) : null}
              {invite && Card ? null : message.content ? (
                <Text variant="body" tone={textTone} style={{ lineHeight: 21 }}>
                  {splitMentions(message.content).map((part, i) => (
                    <Text key={i} variant={part.mention ? 'bodyStrong' : 'body'} tone={textTone}>{part.text}</Text>
                  ))}
                </Text>
              ) : null}
            </>
          )}
          <View style={styles.meta}>
            {message.pinnedAt && !deleted ? <Icon name="pin" size={12} color={mine ? colors.onPrimary : colors.textMuted} /> : null}
            {message.editedAt && !deleted ? <Text variant="caption" tone={mine ? 'onPrimary' : 'muted'} style={{ fontSize: 11 }}>{t('messages.room.edited')}</Text> : null}
            <Text variant="caption" tone={mine ? 'onPrimary' : 'muted'} style={{ fontSize: 11 }}>{formatTime(message.createdAt)}</Text>
            {mine ? <DeliveryTicks status={status} /> : null}
          </View>
        </Pressable>
        {status === 'failed' ? (
          <View style={{ flexDirection: 'row', gap: 12, justifyContent: 'flex-end', alignItems: 'center' }}>
            <Text variant="caption" tone="danger" style={{ flexShrink: 1 }}>{error ?? t('messages.room.statusFailed')}</Text>
            <Pressable accessibilityRole="button" onPress={() => onRetry(message)} hitSlop={8}><Text variant="captionStrong" tone="accent">{t('messages.room.retry')}</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => onDiscard(message)} hitSlop={8}><Text variant="captionStrong" tone="muted">{t('messages.room.discard')}</Text></Pressable>
          </View>
        ) : null}
        {message.reactions.length && !deleted ? (
          <View style={[styles.reactions, mine && { justifyContent: 'flex-end' }]}>
            {message.reactions.map((r) => (
              <Pressable key={r.emoji} accessibilityRole="button" accessibilityLabel={t('messages.actions.react', { emoji: r.emoji })} onPress={() => onReact(message, r.emoji)} style={[styles.chip, r.mine && styles.chipMine]}>
                <Text variant="caption">{r.emoji}</Text>
                <Text variant="captionStrong" tone={r.mine ? 'accent' : 'secondary'}>{r.count}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

export const MessageBubble = memo(MessageBubbleBase);
