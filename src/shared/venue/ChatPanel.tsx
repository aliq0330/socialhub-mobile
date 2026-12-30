import { useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatTime, useT } from '@/core/i18n';
import { useAppLinkWords } from '@/shared/hooks';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Avatar, Text, withFont } from '@/shared/components';
import { KeyboardScreen, useKeyboardOpen } from '@/shared/components/KeyboardScreen';

import { BAR, EDGE, type HudLayout } from './hudLayout';
import { PadIcon } from './Pad';
import { useBackCloses, type RoomWriter } from './RoomHud';

/** What the panel needs of a line and of a person. */
export interface ChatLine { id: string; userId: string; body: string; createdAt: string }
export interface ChatPerson { userId: string; displayName: string; avatarUrl?: string | null }

const createStyles = (t: Theme) => {
  const p = t.colors.pad;
  return {
    panel: { position: 'absolute' as const, left: 0, bottom: 0, gap: 10, paddingTop: 12, backgroundColor: p.body, borderColor: p.hair },
    below: { right: 0, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderTopWidth: 1.3 },
    beside: { top: 0, borderTopRightRadius: 26, borderBottomRightRadius: 26, borderRightWidth: 1.3 },
    /** In the flow of the keyboard's own root, so it ends where the keyboard begins. */
    column: { height: '100%' as const },
    standing: { position: 'relative' as const, flexShrink: 1 },
    over: { justifyContent: 'flex-end' as const },
    head: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: 8 },
    title: { flex: 1, fontSize: 18, color: p.ink },
    close: { width: 44, height: 44, alignItems: 'center' as const, justifyContent: 'center' as const },
    list: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 0 },
    msg: { flexDirection: 'row' as const, gap: 10, paddingBottom: 10 },
    bubble: { flex: 1, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, backgroundColor: p.well },
    meta: { flexDirection: 'row' as const, gap: 4, alignItems: 'baseline' as const },
    ink: { color: p.ink },
    dim: { color: p.dim },
    body: { fontSize: 14, lineHeight: 20, marginTop: 2, color: p.ink },
    chips: { flexDirection: 'row' as const, gap: 8 },
    chip: { flexGrow: 1, flexShrink: 1, minWidth: 44, minHeight: 44, paddingHorizontal: 8, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: p.well },
    composer: { flexDirection: 'row' as const, gap: 6, alignItems: 'center' as const },
    box: { flex: 1, minWidth: 0, height: BAR - 4, borderRadius: BAR / 2, borderWidth: 1.3, borderColor: p.hair, justifyContent: 'center' as const, paddingHorizontal: 16 },
    send: { width: 46, height: 44, borderRadius: 22, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: p.lime },
  };
};

const QUICK = ['👋', '😂', '❤️', '👏', '🎉'];

interface Props {
  visible: boolean;
  onClose: () => void;
  messages: readonly ChatLine[];
  players: readonly ChatPerson[];
  meId: string;
  canModerate: boolean;
  writer: RoomWriter;
  onDelete: (id: string) => void;
  /** A tap on a face or a name. */
  onPerson?: (userId: string) => void;
  /** Why nothing can be written now, or who reads it (the match of a game). */
  notice?: string;
  /** A long press on somebody else's line reports it (rooms of the games, where nobody can delete). */
  onReport?: (userId: string) => void;
  layout: HudLayout;
  /** Ready-made lines, sent with one tap. */
  phrases?: readonly string[];
  /** Another heading than that of a room. */
  title?: string;
  /** One writes in the panel itself: the screen has no bar of its own (the group before a game). */
  inline?: boolean;
}

function time(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : formatTime(d);
}

/**
 * The whole chat of the room: bubbles with face, name and time, ready-made lines, emoji shortcuts, a moderator's long press deletes. It is part of the room,
 * not a window of its own: from below in portrait, at the left in landscape, and everything beside it can still be used. One writes in the bar of the room
 * (`RoomBottom`): the box here leads there, so the keyboard never pushes this panel over the buttons.
 */
export function ChatPanel(props: Props) {
  useBackCloses(props.visible, props.onClose);
  if (!props.visible) return null;
  return props.inline ? <Inline {...props} /> : <Panel {...props} />;
}

function Inline(props: Props) {
  const styles = useStyles(createStyles);
  return <KeyboardScreen style={[StyleSheet.absoluteFill, styles.over]} pointerEvents="box-none"><Panel {...props} /></KeyboardScreen>;
}

function Panel({ onClose, messages, players, meId, canModerate, writer, onDelete, onReport, onPerson, notice, layout, phrases, title, inline = false }: Props) {
  const { words } = useAppLinkWords();
  const t = useT();
  const styles = useStyles(createStyles);
  const { pad } = useTheme().colors;
  const insets = useSafeAreaInsets();
  const [quick, setQuick] = useState(false);
  const listRef = useRef<FlatList<ChatLine>>(null);
  const byId = new Map(players.map((p) => [p.userId, p]));
  const { text, sending, muted } = writer;
  const keyboard = useKeyboardOpen();
  const beside = layout.chatWidth !== null;
  const write = () => { onClose(); writer.start(); };

  return (
    <View
      style={[
        styles.panel, { paddingLeft: beside ? insets.left + EDGE : EDGE + 2, paddingRight: EDGE + (beside ? 0 : 2), paddingBottom: inline && keyboard ? 8 : Math.max(insets.bottom, 12) + (beside ? 0 : 4) },
        beside ? [styles.beside, { width: layout.chatWidth!, paddingTop: Math.max(insets.top, 6) }] : [styles.below, { height: layout.chatHeight }],
        inline && styles.standing,
        // A column over the whole height, however few lines there are; the keyboard pushes it together.
        inline && beside && styles.column,
      ]}
      accessibilityViewIsModal={false}
    >
      <View style={styles.head}>
        <Text variant="heading" style={styles.title} accessibilityRole="header">{title ?? t('common.shared.roomChat')}</Text>
        <Pressable style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.shared.close')}><PadIcon name="close" size={24} /></Pressable>
      </View>
      <FlatList
        ref={listRef}
        style={styles.list}
        data={messages}
        keyExtractor={(m) => m.id}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
        ListEmptyComponent={<Text style={styles.dim}>{t('multiplayer.chatPanel.messagesYetSayHi')}</Text>}
        renderItem={({ item }) => {
          const name = item.userId === meId ? (byId.get(meId)?.displayName ?? t('common.shared.you')) : (byId.get(item.userId)?.displayName ?? t('multiplayer.chatPanel.someone'));
          return (
            <Pressable
              style={styles.msg}
              onLongPress={canModerate && item.userId !== meId ? () => onDelete(item.id) : onReport && item.userId !== meId ? () => onReport(item.userId) : undefined}
              accessibilityHint={canModerate ? t('multiplayer.chatPanel.longPressDeleteMessage') : onReport && item.userId !== meId ? t('games.chat.reportHint') : undefined}
            >
              <Pressable disabled={!onPerson} onPress={() => onPerson?.(item.userId)} hitSlop={6} accessibilityRole="button" accessibilityLabel={onPerson ? t('games.talk.person', { name }) : name}>
                <Avatar name={name} userId={item.userId} uri={byId.get(item.userId)?.avatarUrl} size={36} />
              </Pressable>
              <View style={styles.bubble}>
                <View style={styles.meta}>
                  <Text variant="captionStrong" numberOfLines={1} style={[styles.ink, { flexShrink: 1 }]} onPress={onPerson ? () => onPerson(item.userId) : undefined}>{name}</Text>
                  <Text variant="caption" style={styles.dim}>· {time(item.createdAt)}</Text>
                </View>
                <Text variant="body" style={styles.body}>{words(item.body)}</Text>
              </View>
            </Pressable>
          );
        }}
      />
      {notice ? <Text variant="caption" style={styles.dim} accessibilityLiveRegion="polite">{notice}</Text> : muted ? <Text style={styles.dim}>{t('multiplayer.chatPanel.mutedRoom')}</Text> : null}
      {writer.error ? <Text style={styles.ink} accessibilityRole="alert">{writer.error}</Text> : null}
      {phrases && !quick ? (
        <View style={styles.chips}>
          {phrases.map((p) => (
            <Pressable key={p} style={({ pressed }) => [styles.chip, pressed && { opacity: 0.7 }]} disabled={sending || muted} onPress={() => void writer.send(p, false)} accessibilityRole="button" accessibilityLabel={p}>
              <Text variant="captionStrong" numberOfLines={1} style={styles.ink}>{p}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {quick ? (
        <View style={styles.chips}>
          {QUICK.map((e) => (
            <Pressable key={e} style={styles.chip} onPress={() => writer.setText(text + e)} accessibilityRole="button" accessibilityLabel={t('multiplayer.chatPanel.insert', { e })}>
              <Text>{e}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={styles.composer}>
        <Pressable style={styles.close} onPress={() => setQuick((v) => !v)} accessibilityRole="button" accessibilityLabel={t('multiplayer.chatPanel.emoji')}><PadIcon name="face" size={26} /></Pressable>
        {inline ? (
          <View style={styles.box}>
            <TextInput
              ref={writer.input}
              value={text}
              onChangeText={writer.setText}
              editable={!muted}
              placeholder={t('multiplayer.chatPanel.saySomething')}
              placeholderTextColor={pad.dim}
              selectionColor={pad.lime}
              accessibilityLabel={t('multiplayer.chatPanel.message')}
              returnKeyType="send"
              submitBehavior="submit"
              blurOnSubmit={false}
              onSubmitEditing={() => void writer.send(text)}
              maxLength={writer.max}
              style={withFont({ color: pad.ink, fontSize: 16, paddingVertical: 0, outlineWidth: 0, outlineStyle: 'solid' })}
            />
          </View>
        ) : (
          <Pressable style={styles.box} disabled={muted} onPress={write} accessibilityRole="button" accessibilityLabel={t('multiplayer.chatPanel.message')}>
            <Text numberOfLines={1} style={text ? styles.ink : styles.dim}>{text || t('multiplayer.chatPanel.saySomething')}</Text>
          </Pressable>
        )}
        <Pressable style={[styles.send, (!text.trim() || sending || muted) && { opacity: 0.5 }]} disabled={!text.trim() || sending || muted} onPress={() => void writer.send(text)} accessibilityRole="button" accessibilityLabel={t('multiplayer.chatPanel.send')}><PadIcon name="plane" size={23} ink={pad.limeInk} /></Pressable>
      </View>
    </View>
  );
}
