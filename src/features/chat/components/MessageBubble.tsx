import { router } from 'expo-router';
import { memo, useRef, useState, type ComponentRef } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatTime, useT, useTDynamic } from '@/core/i18n';
import { AppLinkText, Avatar, Icon, Photo, Text, type IconName, type MenuAnchor } from '@/shared/components';
import { useAppLinkWords, useDoubleTap } from '@/shared/hooks';
import { useStyles, useTheme, type Theme } from '@/core/theme';

import { fileView, openable } from '../domain/files';
import { splitMentions } from '../domain/mentions';
import { LIKE_EMOJI } from '../domain/reactions';
import { roomInviteIn } from '../domain/roomInvite';
import { AttachedCard } from './AttachedCard';
import { shareIn } from '../domain/share';
import { useChatAttachedCard, useChatMessageCard, useChatShareCard } from '../messageCards';
import { attachmentKey, useAttachmentUrls } from '../hooks/useAttachmentUrls';
import type { Attachment, ChatMessage, DeliveryStatus } from '../types';
import { ReactionBurst } from './ReactionBurst';
import { ReactionPicture } from './ReactionPicture';
import { StickerView } from './StickerView';
import { AudioBubble } from './AudioBubble';
import { useMessageWords } from './ConversationRow';
import { VideoBubble } from './VideoBubble';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, gap: t.spacing.sm, paddingHorizontal: 16, marginVertical: 4 },
  rowMine: { justifyContent: 'flex-end' as const },
  column: { flexShrink: 1, gap: 2 },
  /** The bubble with its like and reply buttons beside it. */
  line: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 2 },
  bubble: { maxWidth: 270, paddingHorizontal: 15, paddingVertical: 11, gap: t.spacing.xs, borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  mine: { backgroundColor: t.colors.primary, borderBottomStartRadius: 22, borderBottomEndRadius: 6, alignSelf: 'flex-end' as const },
  theirs: { backgroundColor: t.colors.surface, borderBottomStartRadius: 6, borderBottomEndRadius: 22, alignSelf: 'flex-start' as const },
  cardOnly: { backgroundColor: 'transparent', padding: 0, borderRadius: 0, borderBottomStartRadius: 0, borderBottomEndRadius: 0 },
  reply: { borderStartWidth: 3, paddingStart: t.spacing.sm, gap: 1, opacity: 0.85 },
  reactions: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.xs, marginTop: 2 },
  chip: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 4, borderRadius: t.radius.pill, paddingHorizontal: t.spacing.sm, height: 34, borderWidth: 1, borderColor: t.colors.border, backgroundColor: t.colors.surface },
  chipMine: { borderColor: t.colors.primary, backgroundColor: t.colors.primarySoft },
  panel: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: t.colors.surface, gap: 4 },
  system: { alignItems: 'center' as const, paddingVertical: t.spacing.sm, paddingHorizontal: t.spacing.xl },
});

/** The two quick buttons of a message: like and reply, without opening its menu. */
function QuickButton({ icon, label, on = false, onPress }: { icon: IconName; label: string; on?: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={onPress} hitSlop={{ top: 8, bottom: 8, left: 3, right: 3 }} style={({ pressed }) => ({ width: 30, height: 30, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.85 : 1 }] })}>
      <Icon name={icon} size={18} color={on ? colors.primaryInk : colors.textSecondary} filled={on} />
    </Pressable>
  );
}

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
  /** Whether I may react and answer here. */
  canReact: boolean;
  canReply: boolean;
  /** Its copy is on screen in the long-press menu: the place stays, empty. */
  lifted?: boolean;
  /** The reaction I just gave to it. */
  burst?: { n: number; emoji: string } | null;
  /** `measure` tells where the message is at that moment: the room may move it first (it closes what is in the keyboard's place). */
  onLongPress(message: ChatMessage, measure: (then: (anchor: MenuAnchor) => void) => void): void;
  /** Shows the file of the message over the whole screen. */
  onOpenFile(message: ChatMessage): void;
  /** Double tap: gives the heart, never takes it back. */
  onLike(message: ChatMessage): void;
  onReply(message: ChatMessage): void;
  onReact(message: ChatMessage, emoji: string): void;
  onRetry(message: ChatMessage): void;
  onDiscard(message: ChatMessage): void;
}

/** The text of a message: mentions in bold, web addresses underlined and open on a tap. */
function Body({ text, tone, style }: { text: string; tone?: 'onPrimary' | 'primary'; style: { fontSize?: number; lineHeight: number } }) {
  const { name } = useAppLinkWords();
  return (
    <Text variant="body" tone={tone} style={style}>
      {splitMentions(text).map((part, i) =>
        part.app ? (
          <AppLinkText key={i} link={part.app} variant="body" tone={tone} style={{ ...style, textDecorationLine: 'underline' }}>{name(part.app.kind)}</AppLinkText>
        ) : part.url ? (
          <Text key={i} variant="body" tone={tone} accessibilityRole="link" onPress={() => void Linking.openURL(part.url!)} style={{ ...style, textDecorationLine: 'underline' }}>{part.text}</Text>
        ) : (
          <Text key={i} variant={part.mention ? 'bodyStrong' : 'body'} tone={tone} style={style}>{part.text}</Text>
        ),
      )}
    </Text>
  );
}

function Attachments({ items, mine, wide = false, onHold }: { items: Attachment[]; mine: boolean; wide?: boolean; onHold?(): void }) {
  const t = useT();
  const { colors } = useTheme();
  const urls = useAttachmentUrls(items, true);
  return (
    <View style={{ gap: 6 }}>
      {items.map((a) => {
        // A file still being sent is shown from the device; a sent one from its signed URL.
        const url = a.bucket === '' ? a.path : urls[attachmentKey(a)];
        if (a.mime.startsWith('image/')) {
          return url ? (
            <Photo key={a.id} source={{ uri: url }} accessibilityLabel={a.name} style={wide ? { width: '100%', height: 170, borderRadius: 20, backgroundColor: colors.border } : { width: 220, aspectRatio: a.width && a.height ? Math.min(Math.max(a.width / a.height, 0.6), 1.8) : 1, borderRadius: 12, backgroundColor: colors.border }} />
          ) : (
            <View key={a.id} style={{ width: 220, height: 140, borderRadius: 12, backgroundColor: colors.border, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="image-outline" tone="muted" />
              <Text variant="caption" tone="muted">{t('messages.room.attachmentUnavailable')}</Text>
            </View>
          );
        }
        if (a.mime.startsWith('video/')) return <VideoBubble key={a.id} width={a.width} height={a.height} />;
        if (a.mime.startsWith('audio/')) return url ? <AudioBubble key={a.id} url={url} durationMs={a.durationMs} mine={mine} onLongPress={onHold} /> : <Text key={a.id} variant="caption" tone="muted">{t('messages.room.voiceMessage')}</Text>;
        return (
          <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40 }}>
            <Icon name="document-outline" size={22} color={mine ? colors.onPrimary : colors.primaryInk} />
            <Text variant="bodyStrong" tone={mine ? 'onPrimary' : 'primary'} numberOfLines={1} style={{ flexShrink: 1 }}>{a.name}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** Who and what a message answers. */
function ReplyLine({ message, tone, border }: { message: ChatMessage; tone?: 'onPrimary' | 'primary'; border: string }) {
  const styles = useStyles(createStyles);
  const t = useT();
  const words = useMessageWords();
  if (!message.replyTo) return null;
  return (
    <View style={[styles.reply, { borderStartColor: border }]}>
      <Text variant="captionStrong" tone={tone} numberOfLines={1}>{message.replyTo.senderName ?? ''}</Text>
      <Text variant="caption" tone={tone ?? 'secondary'} numberOfLines={2}>{message.replyTo.deleted ? t('messages.list.messageDeleted') : words(message.replyTo.content)}</Text>
    </View>
  );
}

const isPictureOnly = (m: ChatMessage) => !m.deletedAt && !m.content && m.attachments.length === 1 && m.attachments[0]!.mime.startsWith('image/');
const nameOfSender = (m: ChatMessage, unknown: string) => m.sender?.displayName ?? m.sender?.username ?? unknown;

/** The message itself, without its place in the list: what is pressed, and what the long-press menu shows again. */
export function MessageBox({ message, mine, channel = false, onHold }: { message: ChatMessage; mine: boolean; channel?: boolean; /** A long press on something inside that takes touches itself (a voice message). */ onHold?(): void }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const t = useT();
  const td = useTDynamic();
  const Card = useChatMessageCard('game_invite');
  const RoomCard = useChatMessageCard('room_invite');
  const deleted = message.deletedAt !== null;
  const share = !deleted && message.type === 'text' ? shareIn(message.content) : null;
  const Shared = useChatShareCard(share?.kind);
  const sticker = !deleted && message.sticker ? <StickerView id={message.sticker} size={channel ? 128 : 148} label={td(`messages.stickers.${message.sticker}`, message.content ?? '')} /> : null;

  // A game or a gift is drawn by the module that owns it; while it is switched off, the words of the message stand there.
  const it = deleted ? null : message.attached;
  const Owned = useChatAttachedCard(it?.kind);
  const attached = !it ? null : it.kind === 'game' || it.kind === 'gift' ? (
    Owned && message.seq !== null ? <Owned messageId={message.id} conversationId={message.conversationId} version={it.version} gameId={it.kind === 'game' ? it.gameId : null} mine={mine} words={message.content ?? ''} /> : null
  ) : <AttachedCard message={message} />;

  if (channel) {
    if (isPictureOnly(message)) return <Attachments items={message.attachments} mine={false} wide onHold={onHold} />;
    const extra = [message.pinnedAt && !deleted ? t('messages.list.pinned') : null, message.editedAt && !deleted ? t('messages.room.edited') : null];
    return (
      <View style={styles.panel}>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          <Text variant="captionStrong">{nameOfSender(message, t('messages.room.senderUnknown'))}</Text>
          {[null, formatTime(message.createdAt), ...extra].filter((part, i) => i === 0 || part).join(' · ')}
        </Text>
        <ReplyLine message={message} border={colors.primary} />
        {deleted ? (
          <Text variant="body" tone="muted" style={{ fontSize: 13, fontStyle: 'italic' }}>{t('messages.list.messageDeleted')}</Text>
        ) : sticker ?? (
          <>
            {message.attachments.length ? <Attachments items={message.attachments} mine={false} onHold={onHold} /> : null}
            {attached ?? null}
            {attached ? null : share && Shared ? <Shared share={share} mine={mine} /> : message.content ? (
              <Body text={message.content} style={{ fontSize: 13, lineHeight: 19 }} />
            ) : null}
          </>
        )}
      </View>
    );
  }

  const textTone = mine ? 'onPrimary' : 'primary';
  const invite = !deleted && message.type === 'game_invite' ? message.gameInvite : null;
  const room = !deleted && message.type === 'text' ? roomInviteIn(message.content) : null;
  const card = (invite && Card) || (room && RoomCard) || (share && Shared) || attached;
  if (sticker && !message.replyTo) return sticker;
  return (
    <View style={[styles.bubble, mine ? styles.mine : styles.theirs, card ? styles.cardOnly : null]}>
      <ReplyLine message={message} tone={textTone} border={mine ? colors.onPrimary : colors.primary} />
      {deleted ? (
        <Text variant="body" tone={mine ? 'onPrimary' : 'muted'} style={{ fontStyle: 'italic' }}>{t('messages.list.messageDeleted')}</Text>
      ) : sticker ?? (
        <>
          {message.attachments.length ? <Attachments items={message.attachments} mine={mine} onHold={onHold} /> : null}
          {invite && Card ? (
            <Card.component messageId={message.id} roomId={invite.roomId} gameId={invite.gameId} mine={mine} />
          ) : room && RoomCard ? (
            <RoomCard.component messageId={message.id} roomId={room.roomId} gameId={room.venueId} mine={mine} />
          ) : share && Shared ? (
            <Shared share={share} mine={mine} />
          ) : attached ? (
            attached
          ) : message.type === 'game_invite' && !deleted ? (
            <Text variant="captionStrong" tone={textTone}>{t('messages.list.gameInvite')}</Text>
          ) : null}
          {card ? null : message.content ? (
            <Body text={message.content} tone={textTone} style={{ lineHeight: 20 }} />
          ) : null}
        </>
      )}
    </View>
  );
}

function MessageBubbleBase({ message, mine, showSender, isGroup, status, showTime = false, channel = false, nameOf, error, canReact, canReply, lifted = false, burst = null, onLongPress, onOpenFile, onLike, onReply, onReact, onRetry, onDiscard }: Props) {
  const styles = useStyles(createStyles);
  const t = useT();
  const td = useTDynamic();
  const [tapped, setTapped] = useState(false);
  const box = useRef<ComponentRef<typeof View>>(null);
  const deleted = message.deletedAt !== null;
  /** The server knows this message (it is not still being sent) and it is still there. */
  const settled = status !== 'sending' && status !== 'failed';
  const likeable = canReact && settled && !deleted && message.type !== 'system';
  // One tap opens the photo, video or document of a message; on any other it shows the time.
  const file = settled ? openable(message) : undefined;
  const press = useDoubleTap(() => (likeable ? onLike(message) : undefined), () => (file ? onOpenFile(message) : setTapped((v) => !v)));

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

  const statusText = { sending: t('messages.room.statusSending'), sent: t('messages.room.statusSent'), delivered: t('messages.room.statusDelivered'), read: t('messages.room.statusRead'), failed: t('messages.room.statusFailed') }[status];
  const meta = [
    message.pinnedAt && !deleted ? t('messages.list.pinned') : null,
    message.editedAt && !deleted ? t('messages.room.edited') : null,
    showTime || tapped ? formatTime(message.createdAt) : null,
    mine && (showTime || tapped) ? statusText : null,
  ].filter(Boolean).join(' · ');
  const senderName = nameOfSender(message, t('messages.room.senderUnknown'));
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
        <Pressable key={r.emoji} accessibilityRole="button" accessibilityState={{ selected: r.mine }} accessibilityLabel={t('messages.actions.react', { emoji: r.emoji })} onPress={() => onReact(message, r.emoji)} style={[styles.chip, r.mine && styles.chipMine]}>
          <ReactionPicture emoji={r.emoji} size={28} loops={2} run={r.count} />
          <Text variant="captionStrong" tone={r.mine ? 'accent' : 'secondary'}>{r.count}</Text>
        </Pressable>
      ))}
    </View>
  ) : null;

  const open = () => {
    if (!settled) return;
    onLongPress(message, (then) => box.current?.measureInWindow((x, y, width, height) => then({ x, y, width, height })));
  };
  const liked = message.reactions.some((r) => r.emoji === LIKE_EMOJI && r.mine);
  const answerable = canReply && settled && !deleted;
  // A like for what others wrote; my own message can still be liked with a double tap or in the menu.
  const quick = (
    <View style={{ flexDirection: 'row' }}>
      {likeable && !mine ? <QuickButton icon="heart" on={liked} label={t('messages.actions.like')} onPress={() => onReact(message, LIKE_EMOJI)} /> : null}
      {answerable ? <QuickButton icon="reply" label={t('messages.actions.reply')} onPress={() => onReply(message)} /> : null}
    </View>
  );
  const pressable = (style?: object) => (
    <Pressable
      accessibilityLabel={!file ? t('messages.room.messageActions') : fileView(file.mime) === 'photo' ? t('messages.room.openPhoto') : fileView(file.mime) === 'video' ? t('messages.shared.openVideo') : `${t('messages.room.openFile')}: ${file.name}`}
      accessibilityHint={t('messages.room.messageHint')}
      onPress={press}
      onLongPress={open}
      delayLongPress={180}
      style={[{ flexShrink: 1, userSelect: 'none', opacity: lifted ? 0 : status === 'sending' ? 0.7 : 1 }, style]}
    >
      <View ref={box} collapsable={false}>
        <MessageBox message={message} mine={mine} channel={channel} onHold={open} />
      </View>
      {burst ? <ReactionBurst key={burst.n} emoji={burst.emoji} /> : null}
    </Pressable>
  );

  if (channel) {
    // A picture on its own takes the whole width, without a bubble or a face.
    const pictureOnly = isPictureOnly(message);
    return (
      <View style={{ paddingHorizontal: 16, marginVertical: 6, gap: 4 }}>
        {pictureOnly ? pressable() : (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {face(36)}
            {pressable({ flex: 1, minWidth: 0 })}
          </View>
        )}
        {failed}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingStart: pictureOnly ? 0 : 46 }}>
          {quick}
          {reactions}
        </View>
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
        <View style={[styles.line, mine && { justifyContent: 'flex-end' }]}>
          {mine ? quick : null}
          {pressable()}
          {mine ? null : quick}
        </View>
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
