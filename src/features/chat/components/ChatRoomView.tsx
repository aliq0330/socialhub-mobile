import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Keyboard, StyleSheet, View, useWindowDimensions, type GestureResponderEvent } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatDate, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, EmptyState, ErrorState, GlassBackdrop, IconButton, KeyboardScreen, LoadingState, Notice, Text, type MenuAnchor } from '@/shared/components';
import { tapFeedback } from '@/shared/utils/haptics';

import type { ChatLook } from '../domain/chatLook';
import { withSenders } from '../domain/people';
import { resolveMentions } from '../domain/mentions';
import { can, type PermissionScope, type Role } from '../domain/permissions';
import { LIKE_EMOJI } from '../domain/reactions';
import { startsGroup, startsNewDay } from '../domain/messageList';
import { roomLink } from '../domain/roomLink';
import { stickerEmoji } from '../domain/stickers';
import { attachmentUrl } from '../hooks/useAttachmentUrls';
import { keepMessage } from '../hooks/useChatMessage';
import { useChatRoom } from '../hooks/useChatRoom';
import { chatServices, isDemoChat } from '../services';
import { copyMessage } from '../services/fileActions';
import type { PickedMedia } from '../services/pickedFiles';
import type { ChatMessage, ConversationMember } from '../types';
import { ChatWall } from './ChatWall';
import { Composer } from './Composer';
import { useMessageWords } from './ConversationRow';
import { MessageActions, type MessageAction } from './MessageActions';
import { MessageBox, MessageBubble } from './MessageBubble';
import { ReportModal, type ReportReason } from './ReportModal';
import { ConnectionBanner, TypingLine } from './StatusBits';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  pinned: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.sm, paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.sm, backgroundColor: t.colors.surface, borderBottomWidth: 1, borderBottomColor: t.colors.border },
  day: { alignItems: 'center' as const, paddingVertical: 8 },
  jump: { position: 'absolute' as const, right: 16, bottom: 12, borderRadius: 22, ...t.shadow.floating },
  older: { alignItems: 'center' as const, paddingVertical: t.spacing.md },
});

interface Props {
  conversationId: string;
  /** Used for permission checks only; the server decides. `group` for DMs and groups, `community` for channels. */
  scope?: PermissionScope;
  myRole?: Role | null;
  isGroup: boolean;
  members: readonly ConversationMember[];
  /** The conversation is closed or I may not write in it. */
  readOnlyReason?: string | null;
  canReact?: boolean;
  /** What a screen reader calls the input (a channel names itself); the box itself is too narrow for a long name. */
  placeholder?: string;
  /** How the list reads: a conversation between sides, or a community channel. */
  variant?: 'chat' | 'channel';
  /** The ground and pattern of this chat; without one it has the plain ground of every screen (channels). */
  look?: ChatLook;
}

/**
 * The message list and input of one conversation. Direct chats, group chats and community channels all use it:
 * they share one message core on the server, so they share this view too.
 */
export function ChatRoomView({ conversationId, scope = 'group', myRole = null, isGroup, members, readOnlyReason = null, canReact = true, placeholder, variant = 'chat', look }: Props) {
  const channel = variant === 'channel';
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const t = useT();
  const words = useMessageWords();
  // The whole window: the wall stays still while the keyboard or the panel comes up.
  const screen = useWindowDimensions();
  const wall = look ? <ChatWall look={look} width={screen.width} height={screen.height} /> : <GlassBackdrop />;
  const room = useChatRoom(conversationId, channel);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [selected, setSelected] = useState<{ message: ChatMessage; anchor: MenuAnchor } | null>(null);
  /** The reaction I gave last: it is shown big over its message once. */
  const [burst, setBurst] = useState<{ id: string; n: number; emoji: string } | null>(null);
  const [reporting, setReporting] = useState<ChatMessage | null>(null);
  /** What stands in the place of the keyboard: the stickers, the games, the gifts. */
  const [dock, setDock] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // "Reply" pressed in the file screen over this room.
  useEffect(() => {
    const take = () => {
      const message = roomLink.takeAnswer(conversationId);
      if (message) {
        setEditing(null);
        setReplyTo(message);
      }
    };
    take();
    return roomLink.onAnswer(conversationId, take);
  }, [conversationId]);
  const queryClient = useQueryClient();
  const openFile = (message: ChatMessage) => {
    if (message.seq === null) return;
    keepMessage(queryClient, message);
    router.push(ROUTES.chatFile(conversationId, message.seq, { closed: readOnlyReason !== null || !canReact }));
  };

  const list = useRef<FlatList<ChatMessage>>(null);
  /** Reading far above the newest message: a button leads back down. */
  const [away, setAway] = useState(false);
  const people = useMemo(() => (channel ? withSenders(members, room.messages) : members), [channel, members, room.messages]);
  const others = useMemo(() => (isGroup ? people.filter((m) => m.userId !== room.userId) : []), [isGroup, people, room.userId]);
  const panelsFor = useMemo(() => ({ group: isGroup, people: members.filter((m) => m.userId !== room.userId) }), [isGroup, members, room.userId]);
  const toLatest = (animated: boolean) => list.current?.scrollToOffset({ offset: 0, animated });

  const names = useMemo(() => new Map(people.map((m) => [m.userId, m.displayName ?? m.username])), [people]);
  const nameOf = useCallback((id: string | null) => (id ? (names.get(id) ?? t('messages.room.senderUnknown')) : t('messages.room.senderUnknown')), [names, t]);
  // Only a hint for which buttons to show: the server checks the role and rank again.
  const canModerate = scope === 'group' ? isGroup && can('group', myRole, 'moderate_messages') : can('community', myRole, 'moderate_messages');

  // The list is inverted (newest at the bottom), so it gets the newest first.
  const data = useMemo(() => [...room.messages].reverse(), [room.messages]);
  const pinned = useMemo(() => room.messages.filter((m) => m.pinnedAt && !m.deletedAt).slice(-1)[0] ?? null, [room.messages]);
  // Only my latest message says when it left and whether it was seen (a tap shows the time of any other).
  const lastMineId = useMemo(() => data.find((m) => m.sender?.id === room.userId)?.id ?? null, [data, room.userId]);
  const typerNames = room.typers.map((id) => nameOf(id));

  const dayLabel = (at: string) => {
    const day = new Date(at).toDateString();
    if (day === new Date().toDateString()) return t('messages.room.today');
    if (day === new Date(Date.now() - 86_400_000).toDateString()) return t('messages.list.yesterday');
    return formatDate(at, 'weekday');
  };

  const sendFiles = (media: readonly PickedMedia[]) => {
    void room.sendAll(media.map(({ file, type }, i) => ({ type, files: [file], replyTo: i === 0 ? replyTo : null })));
    setReplyTo(null);
    toLatest(false);
  };

  const canReply = readOnlyReason === null;
  const openMenu = (message: ChatMessage, measure: (then: (anchor: MenuAnchor) => void) => void) => {
    tapFeedback('medium');
    Keyboard.dismiss();
    const show = () => measure((anchor) => setSelected({ message, anchor }));
    if (dock === null) return show();
    // The list grows when the stickers go: the message is measured where it stands afterwards.
    setDock(null);
    return requestAnimationFrame(() => requestAnimationFrame(show));
  };
  /** A tap beside the messages puts the stickers away, as the list itself does with the keyboard; a drag only scrolls. */
  const touch = useRef({ x: 0, y: 0 });
  const isTap = (e: GestureResponderEvent) => Math.hypot(e.nativeEvent.pageX - touch.current.x, e.nativeEvent.pageY - touch.current.y) < 10;
  const react = (message: ChatMessage, emoji: string) => {
    tapFeedback();
    if (!message.reactions.some((r) => r.emoji === emoji && r.mine)) setBurst((b) => ({ id: message.id, n: (b?.n ?? 0) + 1, emoji }));
    void room.react(message.id, emoji).then((r) => (r.ok ? undefined : setNotice(r.error.message)));
  };
  const like = (message: ChatMessage) => {
    if (!message.reactions.some((r) => r.emoji === LIKE_EMOJI && r.mine)) return react(message, LIKE_EMOJI);
    tapFeedback();
    return setBurst((b) => ({ id: message.id, n: (b?.n ?? 0) + 1, emoji: LIKE_EMOJI }));
  };

  const act = async (action: MessageAction, message: ChatMessage) => {
    if (action === 'reply') return setReplyTo(message);
    if (action === 'edit') return setEditing(message);
    if (action === 'copy') {
      const copied = await copyMessage(message, attachmentUrl).catch(() => false);
      return setNotice(copied ? t('messages.actions.copied') : t('messages.files.failed'));
    }
    if (action === 'pin' || action === 'unpin') {
      const r = await room.pin(message.id, action === 'pin');
      return r.ok ? undefined : setNotice(r.error.message);
    }
    if (action === 'report') return setReporting(message);
    if (action === 'delete') {
      Alert.alert(t('messages.actions.deleteTitle'), t('messages.actions.deleteText'), [
        { text: t('common.shared.cancel'), style: 'cancel' },
        { text: t('messages.actions.delete'), style: 'destructive', onPress: () => void room.remove(message.id).then((r) => (r.ok ? undefined : setNotice(r.error.message))) },
      ]);
    }
    return undefined;
  };

  if (room.load !== 'ready') {
    return (
      <View style={[styles.root, { padding: 16 }]}>
        {wall}
        {room.load === 'loading' ? <LoadingState layout="list" count={5} /> : <ErrorState message={room.loadError ?? t('messages.room.loadFailed')} onRetry={() => void room.reload()} />}
      </View>
    );
  }

  return (
    <KeyboardScreen style={styles.root}>
      {wall}
      <ConnectionBanner status={room.connection} demo={isDemoChat} />
      {pinned && channel ? (
        <View style={{ paddingHorizontal: 16, paddingBottom: 6 }}>
          <Notice tone="info" icon="pushpin" message={t('messages.room.pinnedLine', { text: words(pinned.content) })} />
        </View>
      ) : pinned ? (
        <View style={styles.pinned}>
          <Text variant="captionStrong" tone="accent">{t('messages.room.pinnedMessage')}</Text>
          <Text variant="caption" tone="secondary" numberOfLines={1} style={{ flex: 1 }}>{words(pinned.content)}</Text>
        </View>
      ) : null}
      {notice ? <View style={{ padding: 12 }}><Notice tone="info" message={notice} /></View> : null}
      <View
        style={{ flex: 1 }}
        onStartShouldSetResponder={() => dock !== null}
        onResponderGrant={(e) => { touch.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }; }}
        onResponderRelease={(e) => { if (isTap(e)) setDock(null); }}
      >
      {/* Beside the list, not in it: an inverted list is a turned one (on Android in both directions), and what stands in it can come out mirrored. */}
      {data.length === 0 && dock === null ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { justifyContent: 'center' }]}>
          <EmptyState icon="people-outline" title={t('messages.room.emptyTitle')} description={t('messages.room.emptyText')} />
        </View>
      ) : null}
      <FlatList
        ref={list}
        style={{ flex: 1 }}
        scrollEventThrottle={100}
        onScroll={(e) => setAway(e.nativeEvent.contentOffset.y > 500)}
        inverted
        data={data}
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end', paddingVertical: 8 }}
        keyExtractor={(m) => m.clientId || m.id}
        keyboardShouldPersistTaps="handled"
        onEndReachedThreshold={0.4}
        onEndReached={() => void room.loadOlder()}
        ListFooterComponent={
          room.loadingMore ? <View style={styles.older}><ActivityIndicator color={colors.primary} /></View>
          : room.hasMore ? <View style={styles.older}><Button label={t('messages.room.loadOlder')} variant="ghost" compact onPress={() => void room.loadOlder()} /></View>
          : undefined
        }
        renderItem={({ item, index }) => {
          const chronological = data.length - 1 - index;
          const messages = room.messages;
          return (
            <View>
              {startsNewDay(messages, chronological) && (!channel || new Date(item.createdAt).toDateString() !== new Date().toDateString()) ? (
                <View style={styles.day}>
                  <Text variant="caption" tone="secondary" style={{ fontSize: 11 }}>{dayLabel(item.createdAt)}</Text>
                </View>
              ) : null}
              <MessageBubble
                message={item}
                mine={item.sender?.id === room.userId}
                showSender={startsGroup(messages, chronological)}
                isGroup={isGroup}
                status={room.statusOf(item)}
                showTime={item.id === lastMineId}
                channel={channel}
                nameOf={nameOf}
                error={room.errors[item.clientId]}
                canReact={canReact}
                canReply={canReply}
                lifted={selected?.message.id === item.id}
                burst={burst?.id === item.id ? burst : null}
                onLongPress={openMenu}
                onOpenFile={openFile}
                onLike={like}
                onReply={setReplyTo}
                onReact={react}
                onRetry={(m) => void room.retry(m.clientId)}
                onDiscard={(m) => room.discard(m.clientId)}
              />
            </View>
          );
        }}
      />
      {away ? (
        <View style={styles.jump}>
          <IconButton icon="chevron-down" label={t('messages.room.toLatest')} onPress={() => toLatest(true)} />
        </View>
      ) : null}
      </View>
      <TypingLine names={typerNames} />
      <Composer
        conversationId={conversationId}
        people={others}
        placeholder={placeholder}
        disabled={readOnlyReason !== null}
        disabledReason={readOnlyReason ?? undefined}
        replyTo={replyTo}
        editing={editing}
        attachmentsEnabled={!isDemoChat}
        dock={dock}
        onDock={setDock}
        panelsFor={channel ? undefined : panelsFor}
        onSent={() => { toLatest(false); void room.catchUp(false); }}
        onCancelContext={() => { setReplyTo(null); setEditing(null); }}
        onSendText={(text) => { void room.send({ type: 'text', content: text, replyTo, mentions: resolveMentions(text, others) }); setReplyTo(null); toLatest(false); }}
        onSendSticker={(sticker) => { void room.send({ type: 'text', content: stickerEmoji(sticker), sticker, replyTo }); setReplyTo(null); toLatest(false); }}
        onSendAttached={({ content, meta }) => { void room.send({ type: 'text', content, meta, replyTo }); setReplyTo(null); toLatest(false); }}
        onSendPoll={async (clientId, poll) => { const sent = await room.sendPoll(clientId, poll); if (sent.ok) toLatest(false); return sent; }}
        onSendFiles={sendFiles}
        onSubmitEdit={(text) => {
          const target = editing;
          setEditing(null);
          if (target) void room.edit(target.id, text).then((r) => (r.ok ? undefined : setNotice(r.error.message)));
        }}
        onTyping={room.notifyTyping}
        onProblem={setNotice}
      />
      {selected ? (
        <MessageActions
          message={selected.message}
          anchor={selected.anchor}
          mine={selected.message.sender?.id === room.userId}
          align={selected.message.sender?.id === room.userId && !channel ? 'right' : 'left'}
          canModerate={canModerate}
          canReply={canReply}
          canReact={canReact}
          onClose={() => setSelected(null)}
          onReact={react}
          onAction={(a, m) => void act(a, m)}
        >
          <MessageBox message={selected.message} mine={selected.message.sender?.id === room.userId} channel={channel} />
        </MessageActions>
      ) : null}
      <ReportModal
        visible={reporting !== null}
        onClose={() => setReporting(null)}
        onPick={(reason: ReportReason) => {
          const target = reporting;
          if (target) void chatServices.chat.report(target.id, reason).then((r) => setNotice(r.ok ? t('messages.actions.reportDone') : r.error.message));
        }}
      />
    </KeyboardScreen>
  );
}
