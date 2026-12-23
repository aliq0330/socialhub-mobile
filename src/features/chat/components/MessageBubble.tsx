import { memo, useState } from 'react';
import { router } from 'expo-router';
import { Image, Linking, Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatTime, useT, useTDynamic } from '@/core/i18n';
import { Avatar, Icon, Text } from '@/shared/components';
import { useStyles, useTheme, type Theme } from '@/core/theme';

import { splitMentions } from '../domain/mentions';
import { roomInviteIn } from '../domain/roomInvite';
import { useChatMessageCard } from '../messageCards';
import { attachmentKey, useAttachmentUrls } from '../hooks/useAttachmentUrls';
import type { Attachment, ChatMessage, DeliveryStatus } from '../types';
import { ReactionPicture } from './ReactionPicture';
import { AudioBubble } from './AudioBubble';
import { VideoBubble } from './VideoBubble';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, gap: t.spacing.sm, paddingHorizontal: 16, marginVertical: 4 },
  rowMine: { justifyContent: 'flex-end' as const },
  column: { maxWidth: 270, flexShrink: 1, gap: 2 },
  bubble: { paddingHorizontal: 15, paddingVertical: 11, gap: t.spacing.xs, borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  mine: { backgroundColor: t.colors.primary, borderBottomLeftRadius: 22, borderBottomRightRadius: 6, alignSelf: 'flex-end' as const },
  theirs: { backgroundColor: t.colors.surface, borderBottomLeftRadius: 6, borderBottomRightRadius: 22, alignSelf: 'flex-start' as const },
  cardOnly: { backgroundColor: 'transparent', padding: 0, borderRadius: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  reply: { borderLeftWidth: 3, paddingLeft: t.spacing.sm, gap: 1, opacity: 0.85 },
  reactions: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.xs, marginTop: 2 },
  chip: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 4, borderRadius: t.radius.pill, paddingHorizontal: t.spacing.sm, height: 34, borderWidth: 1, borderColor: t.colors.border, backgroundColor: t.colors.surface },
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
  /** Show the time line under the bubble: the last one of my own run. A tap shows it on any other. */
  showTime?: boolean;
  /** A community channel: every message on the left, with its author and time inside the bubble. */
  channel?: boolean;
  /** Name of a member by id, for system messages ("Maya added Kai"). */
  nameOf(userId: string | null): string;
  error?: string;
  onLongPress(message: ChatMessage): void;
  onReact(message: ChatMessage, emoji: string): void;
  onRetry(message: ChatMessage): void;
  onDiscard(message: ChatMessage): void;
}

/** The text of a message: mentions in bold, web addresses underlined and open on a tap. */
function Body({ text, tone, style }: { text: string; tone?: 'onPrimary' | 'primary'; style: { fontSize?: number; lineHeight: number } }) {
  return (
    <Text variant="body" tone={tone} style={style}>
      {splitMentions(text).map((part, i) =>
        part.url ? (
          <Text key={i} variant="body" tone={tone} accessibilityRole="link" onPress={() => void Linking.openURL(part.url!)} style={{ ...style, textDecorationLine: 'underline' }}>{part.text}</Text>
        ) : (
          <Text key={i} variant={part.mention ? 'bodyStrong' : 'body'} tone={tone} style={style}>{part.text}</Text>
        ),
      )}
    </Text>
  );
}

function Attachments({ items, mine, wide = false, onLongPress }: { items: Attachment[]; mine: boolean; wide?: boolean; onLongPress?: () => void }) {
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
            <Pressable key={a.id} accessibilityRole="imagebutton" accessibilityLabel={t('messages.room.openPhoto')} disabled={a.bucket === ''} onPress={() => router.push(ROUTES.chatPhoto(a.bucket, a.path))} onLongPress={onLongPress} delayLongPress={250}>
              <Image source={{ uri: url }} accessibilityLabel={a.name} style={wide ? { width: '100%', height: 170, borderRadius: 20, backgroundColor: colors.border } : { width: 220, aspectRatio: a.width && a.height ? Math.min(Math.max(a.width / a.height, 0.6), 1.8) : 1, borderRadius: 12, backgroundColor: colors.border }} resizeMode="cover" />
            </Pressable>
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

function MessageBubbleBase({ message, mine, showSender, isGroup, status, showTime = false, channel = false, nameOf, error, onLongPress, onReact, onRetry, onDiscard }: Props) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const t = useT();
  const td = useTDynamic();
  const textTone = mine ? 'onPrimary' : 'primary';
  const Card = useChatMessageCard('game_invite');
  const RoomCard = useChatMessageCard('room_invite');
  const [tapped, setTapped] = useState(false);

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
  const room = !deleted && message.type === 'text' ? roomInviteIn(message.content) : null;
  const card = (invite && Card) || (room && RoomCard);
  const statusText = { sending: t('messages.room.statusSending'), sent: t('messages.room.statusSent'), delivered: t('messages.room.statusDelivered'), read: t('messages.room.statusRead'), failed: t('messages.room.statusFailed') }[status];
  const meta = [
    message.pinnedAt && !deleted ? t('messages.list.pinned') : null,
    message.editedAt && !deleted ? t('messages.room.edited') : null,
    showTime || tapped ? formatTime(message.createdAt) : null,
    mine && (showTime || tapped) ? statusText : null,
  ].filter(Boolean).join(' · ');
  const senderName = message.sender?.displayName ?? message.sender?.username ?? t('messages.room.senderUnknown');
  // The face leads to the person's profile (somebody whose account is gone has none).
  const username = message.sender?.username;
  const face = (size: number) => (
    <Pressable accessibilityRole="button" accessibilityLabel={senderName} disabled={!username} hitSlop={6} onPress={() => router.push(ROUTES.user(username!))}>
      <Avatar name={senderName} uri={message.sender?.avatarUrl} userId={message.sender?.id} size={size} />
    </Pressable>
  );
  const failed = status === 'failed' ? (
    <View style={{ flexDirection: 'row', gap: 12, justifyContent: 'flex-end', alignItems: 'center' }}>
      <Text variant="caption" tone="danger" style={{ flexShrink: 1 }}>{error ?? t('messages.room.statusFailed')}</Text>
      <Pressable accessibilityRole="button" onPress={() => onRetry(message)} hitSlop={8}><Text variant="captionStrong" tone="accent">{t('messages.room.retry')}</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={() => onDiscard(message)} hitSlop={8}><Text variant="captionStrong" tone="muted">{t('messages.room.discard')}</Text></Pressable>
    </View>
  ) : null;
  const reactions = message.reactions.length && !deleted ? (
    <View style={[styles.reactions, mine && !channel && { justifyContent: 'flex-end' }]}>
      {message.reactions.map((r) => (
        <Pressable key={r.emoji} accessibilityRole="button" accessibilityLabel={t('messages.actions.react', { emoji: r.emoji })} onPress={() => onReact(message, r.emoji)} style={[styles.chip, r.mine && styles.chipMine]}>
          <ReactionPicture emoji={r.emoji} size={28} />
          <Text variant="captionStrong" tone={r.mine ? 'accent' : 'secondary'}>{r.count}</Text>
        </Pressable>
      ))}
    </View>
  ) : null;
  const open = () => (status === 'sending' || status === 'failed' ? undefined : onLongPress(message));

  if (channel) {
    // A picture on its own takes the whole width, without a bubble or a face.
    const pictureOnly = !deleted && !message.content && message.attachments.length === 1 && message.attachments[0]!.mime.startsWith('image/');
    const extra = [message.pinnedAt && !deleted ? t('messages.list.pinned') : null, message.editedAt && !deleted ? t('messages.room.edited') : null];
    return (
      <View style={{ paddingHorizontal: 16, marginVertical: 6, gap: 4 }}>
        {pictureOnly ? (
          <Pressable accessibilityLabel={t('messages.room.messageActions')} onLongPress={open} delayLongPress={250}>
            <Attachments items={message.attachments} mine={false} wide onLongPress={open} />
          </Pressable>
        ) : (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {face(36)}
            <Pressable
              accessibilityLabel={t('messages.room.messageActions')}
              onLongPress={open}
              delayLongPress={250}
              style={{ flex: 1, minWidth: 0, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: colors.surface, gap: 4, opacity: status === 'sending' ? 0.7 : 1 }}
            >
              <Text variant="caption" tone="secondary" numberOfLines={1}>
                <Text variant="captionStrong">{senderName}</Text>
                {[null, formatTime(message.createdAt), ...extra].filter((part, i) => i === 0 || part).join(' · ')}
              </Text>
              {message.replyTo ? (
                <View style={[styles.reply, { borderLeftColor: colors.primary }]}>
                  <Text variant="captionStrong" numberOfLines={1}>{message.replyTo.senderName ?? ''}</Text>
                  <Text variant="caption" tone="secondary" numberOfLines={2}>{message.replyTo.deleted ? t('messages.list.messageDeleted') : (message.replyTo.content ?? '')}</Text>
                </View>
              ) : null}
              {deleted ? (
                <Text variant="body" tone="muted" style={{ fontSize: 13, fontStyle: 'italic' }}>{t('messages.list.messageDeleted')}</Text>
              ) : (
                <>
                  {message.attachments.length ? <Attachments items={message.attachments} mine={false} onLongPress={open} /> : null}
                  {message.content ? (
                    <Body text={message.content} style={{ fontSize: 13, lineHeight: 19 }} />
                  ) : null}
                </>
              )}
            </Pressable>
          </View>
        )}
        {failed}
        {reactions ? <View style={{ paddingLeft: pictureOnly ? 0 : 46 }}>{reactions}</View> : null}
      </View>
    );
  }
  return (
    <View style={[styles.row, mine && styles.rowMine]}>
      {!mine && isGroup ? (
        <View style={{ width: 32 }}>{showSender ? face(32) : null}</View>
      ) : null}
      <View style={styles.column}>
        {!mine && isGroup && showSender ? <Text variant="captionStrong" tone="secondary">{senderName}</Text> : null}
        <Pressable
          accessibilityLabel={t('messages.room.messageActions')}
          onPress={() => setTapped((v) => !v)}
          onLongPress={() => (status === 'sending' || status === 'failed' ? undefined : onLongPress(message))}
          delayLongPress={250}
          style={[styles.bubble, mine ? styles.mine : styles.theirs, card ? styles.cardOnly : null, status === 'sending' ? { opacity: 0.7 } : null]}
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
              {message.attachments.length ? <Attachments items={message.attachments} mine={mine} onLongPress={open} /> : null}
              {invite && Card ? (
                <Card.component messageId={message.id} roomId={invite.roomId} gameId={invite.gameId} mine={mine} />
              ) : room && RoomCard ? (
                <RoomCard.component messageId={message.id} roomId={room.roomId} gameId={room.venueId} mine={mine} />
              ) : message.type === 'game_invite' && !deleted ? (
                <Text variant="captionStrong" tone={textTone}>{t('messages.list.gameInvite')}</Text>
              ) : null}
              {card ? null : message.content ? (
                <Body text={message.content} tone={textTone} style={{ lineHeight: 20 }} />
              ) : null}
            </>
          )}
        </Pressable>
        {meta ? (
          <Text variant="caption" tone="secondary" style={{ fontSize: 10, lineHeight: 14, alignSelf: mine ? 'flex-end' : 'flex-start', paddingHorizontal: 2 }}>
            {meta}
          </Text>
        ) : null}
        {failed}
        {reactions}
      </View>
    </View>
  );
}

export const MessageBubble = memo(MessageBubbleBase);
