import { useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatTime, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Avatar, IconButton, Text, withFont } from '@/shared/components';
import { KeyboardScreen, useKeyboardOpen } from '@/shared/components/KeyboardScreen';

import { EDGE, type HudLayout } from './hudLayout';
import { useBackCloses } from './RoomHud';

/** What the panel needs of a line and of a person. */
export interface ChatLine { id: string; userId: string; body: string; createdAt: string }
export interface ChatPerson { userId: string; displayName: string; avatarUrl?: string | null }

const createStyles = (t: Theme) => ({
  over: { pointerEvents: 'box-none' as const, justifyContent: 'flex-end' as const },
  panel: { backgroundColor: t.colors.background, gap: 10, paddingTop: 12 },
  below: { borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  beside: { position: 'absolute' as const, left: 0, top: 0, bottom: 0, borderTopRightRadius: 26, borderBottomRightRadius: 26 },
  /** While one writes only the last lines and the text box stand above the keyboard: the room stays in sight. */
  writing: { backgroundColor: 'transparent', gap: 6, paddingTop: 0 },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: 8 },
  list: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 0 },
  listWriting: { flexGrow: 0, flexBasis: 'auto' as const, maxHeight: 66 },
  short: { alignSelf: 'flex-start' as const, maxWidth: '100%' as const, marginBottom: 5, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14, backgroundColor: t.colors.hud },
  shortText: { color: t.colors.onHud, fontSize: 13, lineHeight: 18 },
  msg: { flexDirection: 'row' as const, gap: 10, paddingBottom: 10 },
  bubble: { flex: 1, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, backgroundColor: t.colors.surface },
  meta: { flexDirection: 'row' as const, gap: 4, alignItems: 'baseline' as const },
  quick: { flexDirection: 'row' as const, gap: t.spacing.sm },
  quickBtn: { minWidth: 44, minHeight: 44, alignItems: 'center' as const, justifyContent: 'center' as const, borderRadius: 22, backgroundColor: t.colors.surfaceSecondary },
  phrases: { flexDirection: 'row' as const, gap: 8 },
  phrase: { flexGrow: 1, flexShrink: 1, minHeight: 44, paddingHorizontal: 8, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.surfaceSecondary },
  composer: { flexDirection: 'row' as const, gap: 8, alignItems: 'center' as const },
  composerWriting: { backgroundColor: t.colors.background, paddingVertical: 8 },
  pill: { flex: 1, minWidth: 0, height: 44, borderRadius: 22, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border, justifyContent: 'center' as const, paddingHorizontal: 16 },
});

const QUICK = ['👋', '😂', '❤️', '👏', '🎉'];
const MAX = 500;

interface Props {
  visible: boolean;
  onClose: () => void;
  messages: readonly ChatLine[];
  players: readonly ChatPerson[];
  meId: string;
  canModerate: boolean;
  /** Returns an error message, or null on success. */
  onSend: (body: string) => Promise<string | null>;
  onDelete: (id: string) => void;
  muted: boolean;
  /** A long press on somebody else's line reports it (rooms of the games, where nobody can delete). */
  onReport?: (userId: string) => void;
  layout: HudLayout;
  /** The keyboard is up: the chat is only a line above it, the room has its whole width back. Hand over a state setter. */
  onWriting: (writing: boolean) => void;
  /** Ready-made lines, sent with one tap. */
  phrases?: readonly string[];
  /** Longest line. */
  max?: number;
  /** Another heading than that of a room. */
  title?: string;
}

function time(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : formatTime(d);
}

/**
 * In-room text chat: bubbles with face, name and time; emoji shortcuts; 500-character limit; moderator long-press delete. It is part of the room, not a window
 * of its own: from below in portrait, at the left in landscape, and everything beside it can still be used.
 */
export function ChatPanel(props: Props) {
  useBackCloses(props.visible, props.onClose);
  const styles = useStyles(createStyles);
  if (!props.visible) return null;
  return (
    <KeyboardScreen style={[StyleSheet.absoluteFill, styles.over]}>
      <Panel {...props} />
    </KeyboardScreen>
  );
}

function Panel({ onClose, messages, players, meId, canModerate, onSend, onDelete, muted, onReport, layout, onWriting, phrases, max = MAX, title }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [quick, setQuick] = useState(false);
  const listRef = useRef<FlatList<ChatLine>>(null);
  const byId = new Map(players.map((p) => [p.userId, p]));

  const submit = async (body: string, typed = true) => {
    const trimmed = body.trim();
    if (!trimmed || sending || muted) return;
    setSending(true);
    const err = await onSend(trimmed);
    setSending(false);
    setError(err);
    if (!err && typed) setText('');
  };

  const insets = useSafeAreaInsets();
  const writing = useKeyboardOpen();
  const beside = layout.chatWidth !== null;
  const left = beside ? insets.left + EDGE : EDGE + 2;
  const right = beside ? EDGE + (writing ? insets.right : 0) : EDGE + 2;
  const sides = { paddingLeft: left, paddingRight: right };
  useEffect(() => {
    onWriting(writing);
    return () => onWriting(false);
  }, [writing, onWriting]);

  return (
    <View
      style={[
        styles.panel, sides, !writing && { paddingBottom: Math.max(insets.bottom, 12) + (beside ? 0 : 4) },
        writing ? styles.writing : beside ? [styles.beside, { width: layout.chatWidth! }] : [styles.below, { height: layout.chatHeight }],
      ]}
      pointerEvents={writing ? 'box-none' : 'auto'}
      accessibilityViewIsModal={false}
    >
      {writing ? null : (
        <View style={styles.head}>
          <Text variant="heading" style={{ flex: 1, fontSize: 18 }} accessibilityRole="header">{title ?? t('common.shared.roomChat')}</Text>
          <IconButton icon="close" label={t('common.shared.close')} onPress={onClose} />
        </View>
      )}
      <FlatList
        ref={listRef}
        style={[styles.list, writing && styles.listWriting]}
        data={writing ? messages.slice(-2) : messages}
        extraData={writing}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(m) => m.id}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
        ListEmptyComponent={<Text tone="muted">{t('multiplayer.chatPanel.messagesYetSayHi')}</Text>}
        renderItem={({ item }) => {
          const name = item.userId === meId ? (byId.get(meId)?.displayName ?? t('common.shared.you')) : (byId.get(item.userId)?.displayName ?? t('multiplayer.chatPanel.someone'));
          if (writing) return (
            <View style={styles.short}>
              <Text variant="caption" numberOfLines={1} style={styles.shortText}><Text variant="captionStrong" style={styles.shortText}>{name}{'  '}</Text>{item.body}</Text>
            </View>
          );
          return (
            <Pressable
              style={styles.msg}
              onLongPress={canModerate && item.userId !== meId ? () => onDelete(item.id) : onReport && item.userId !== meId ? () => onReport(item.userId) : undefined}
              accessibilityHint={canModerate ? t('multiplayer.chatPanel.longPressDeleteMessage') : onReport && item.userId !== meId ? t('games.chat.reportHint') : undefined}
            >
              <Avatar name={name} userId={item.userId} uri={byId.get(item.userId)?.avatarUrl} size={36} />
              <View style={styles.bubble}>
                <View style={styles.meta}>
                  <Text variant="captionStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
                    {name}
                  </Text>
                  <Text variant="caption" tone="secondary">
                    · {time(item.createdAt)}
                  </Text>
                </View>
                <Text variant="body" style={{ fontSize: 13, lineHeight: 19, marginTop: 2 }}>
                  {item.body}
                </Text>
              </View>
            </Pressable>
          );
        }}
      />
      {muted ? <Text tone="danger">{t('multiplayer.chatPanel.mutedRoom')}</Text> : null}
      {error ? <Text tone="danger">{error}</Text> : null}
      {phrases && !writing && !quick ? (
        <View style={styles.phrases}>
          {phrases.map((p) => (
            <Pressable key={p} style={({ pressed }) => [styles.phrase, pressed && { opacity: 0.7 }]} disabled={sending || muted} onPress={() => void submit(p, false)} accessibilityRole="button" accessibilityLabel={p}>
              <Text variant="captionStrong" numberOfLines={1}>{p}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {quick ? (
        <View style={styles.quick}>
          {QUICK.map((e) => (
            <Pressable key={e} style={styles.quickBtn} onPress={() => setText((v) => (v + e).slice(0, max))} accessibilityRole="button" accessibilityLabel={t('multiplayer.chatPanel.insert', { e })}>
              <Text>{e}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={[styles.composer, writing && [styles.composerWriting, sides, { marginLeft: -left, marginRight: -right }]]}>
        <IconButton icon="smile" label={t('multiplayer.chatPanel.emoji')} onPress={() => setQuick((v) => !v)} />
        <View style={styles.pill}>
          <TextInput
            value={text}
            onChangeText={(v) => setText(v.slice(0, max))}
            placeholder={t('multiplayer.chatPanel.saySomething')}
            placeholderTextColor={colors.textSecondary}
            selectionColor={colors.primaryInk}
            accessibilityLabel={t('multiplayer.chatPanel.message')}
            returnKeyType="send"
            onSubmitEditing={() => void submit(text)}
            maxLength={max}
            style={withFont({ color: colors.text, fontSize: 15, paddingVertical: 0, outlineWidth: 0, outlineStyle: 'solid' })}
          />
        </View>
        <IconButton icon="send" variant="solid" label={t('multiplayer.chatPanel.send')} busy={sending} disabled={!text.trim() || muted} onPress={() => void submit(text)} />
      </View>
    </View>
  );
}
