import { useCallback, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View, type ScrollViewInstance } from 'react-native';

import { useT } from '@/core/i18n';
import { useInputSide, useStyles, useTheme, type Theme } from '@/core/theme';
import { ReportSheet } from '@/features/moderation';
import { Avatar, Chip, IconButton, Notice, Text, TextField, withFont } from '@/shared/components';

import type { RoomMessage } from '../engine/types';
import { useOpenPerson } from '../kit/talk/desk';
import { useMatchChat } from '../kit/talk/useMatchChat';
import { personName } from '../labels';
import { newActionId } from '../services';

const createStyles = (t: Theme) => ({
  list: { maxHeight: 360, flexGrow: 0 },
  items: { gap: 10, paddingVertical: 4 },
  /** On a page of its own the newest line stands at the bottom, above the box. */
  page: { flexGrow: 1, justifyContent: 'flex-end' as const, paddingHorizontal: t.layout.screenPadding },
  row: { flexDirection: 'row' as const, gap: 8, alignItems: 'flex-end' as const },
  mine: { justifyContent: 'flex-end' as const },
  bubble: { maxWidth: '80%' as const, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, backgroundColor: t.colors.surface },
  bubbleMine: { backgroundColor: t.colors.primary },
  note: { textAlign: 'center' as const, fontSize: 12 },
  composer: { flexDirection: 'row' as const, gap: 8, alignItems: 'flex-end' as const },
  grow: { flex: 1, minWidth: 0 },
  quick: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 },
  field: { flex: 1, minWidth: 0, minHeight: 48, borderRadius: 24, paddingHorizontal: 18, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border, color: t.colors.text, fontSize: 15, outlineWidth: 0 },
});

/** Something that happened in the room, between the lines of the chat; only this phone knows it. */
export interface RoomNote { id: string; at: number; text: string }

/** The written chat of one room: its lines, the one being written, and sending it. */
export function useRoomWriter(roomId: string, onSaid?: () => void, every?: number) {
  const chat = useMatchChat(roomId, true, every);
  const [draft, set] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One id per line being written: pressing send again after a lost answer never posts it twice.
  const clientId = useRef<string | null>(null);
  const setDraft = useCallback((v: string) => { set(v); clientId.current = null; }, []);
  const send = async (line?: string) => {
    const body = (line ?? draft).trim();
    if (!body || busy) return;
    if (line !== undefined) clientId.current = null;
    clientId.current ??= newActionId();
    setBusy(true);
    setError(null);
    const no = await chat.say(body, clientId.current);
    setBusy(false);
    if (no) return setError(no.message);
    clientId.current = null;
    if (line === undefined) set('');
    onSaid?.();
  };
  return { chat, draft, setDraft, busy, error, send };
}
export type RoomWriter = ReturnType<typeof useRoomWriter>;

/** The lines. `page`: they fill what is left of a page instead of standing in a sheet. */
export function RoomLines({ writer, page = false, notes = [] }: { writer: RoomWriter; page?: boolean; notes?: readonly RoomNote[] }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const open = useOpenPerson();
  const [report, setReport] = useState<RoomMessage | null>(null);
  const list = useRef<ScrollViewInstance>(null);
  const { chat } = writer;
  const down = () => list.current?.scrollToEnd({ animated: false });
  const line = (m: RoomMessage) => {
    const name = personName(m.user);
    return (
      <View key={m.id} style={[styles.row, m.mine && styles.mine]}>
        {m.mine ? null : <Pressable disabled={!open} onPress={() => open?.(m.user)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('games.talk.person', { name })}><Avatar name={name} userId={m.userId} uri={m.user?.avatarUrl ?? null} size={28} /></Pressable>}
        <Pressable accessibilityLabel={m.mine ? m.body : `${name}: ${m.body}`} accessibilityHint={m.mine ? undefined : t('games.chat.reportHint')} onLongPress={m.mine ? undefined : () => setReport(m)} style={[styles.bubble, m.mine && styles.bubbleMine]}>
          {m.mine ? null : <Text variant="caption" tone="secondary" style={{ fontSize: 11 }} onPress={open ? () => open(m.user) : undefined}>{name}</Text>}
          <Text variant="body" tone={m.mine ? 'onPrimary' : 'primary'}>{m.body}</Text>
        </Pressable>
      </View>
    );
  };
  const all = [
    ...(chat.lines ?? []).map((m) => ({ at: Date.parse(m.createdAt), el: line(m) })),
    ...notes.map((n) => ({ at: n.at, el: <Text key={n.id} variant="caption" tone="secondary" style={styles.note}>{n.text}</Text> })),
  ].sort((a, b) => a.at - b.at);
  return (
    <>
      <ScrollView ref={list} style={page ? styles.grow : styles.list} contentContainerStyle={[styles.items, page && styles.page]} onContentSizeChange={down} onLayout={page ? down : undefined} showsVerticalScrollIndicator={!page} keyboardShouldPersistTaps="handled">
        {chat.lines?.length === 0 && notes.length === 0 ? <Text variant={page ? 'caption' : 'body'} tone="secondary" style={page ? styles.note : undefined}>{t('games.chat.empty')}</Text> : null}
        {all.map((x) => x.el)}
      </ScrollView>
      {report ? <ReportSheet visible onClose={() => setReport(null)} targetKind="user" targetId={report.userId} /> : null}
    </>
  );
}

/** The box at the foot of the room, without a title over it. */
export function RoomField({ writer, onFocus }: { writer: RoomWriter; onFocus: (on: boolean) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const side = useInputSide();
  return (
    <TextInput
      style={withFont([styles.field, side])}
      value={writer.draft}
      onChangeText={writer.setDraft}
      onFocus={() => onFocus(true)}
      onBlur={() => onFocus(false)}
      maxLength={300}
      returnKeyType="send"
      // the keyboard stays for the next line
      submitBehavior="submit"
      onSubmitEditing={() => void writer.send()}
      placeholder={t('games.chat.field')}
      placeholderTextColor={colors.textSecondary}
      accessibilityLabel={t('games.chat.field')}
      enterKeyHint={Platform.OS === 'web' ? 'send' : undefined}
    />
  );
}

/** The chat of one game room in a sheet (a match): text lines, only between the people in the room (server: game_room_chat), or only on this phone against the computer. */
export function RoomChat({ roomId, onSaid, quick }: { roomId: string; /** A line was written and kept. */ onSaid?: () => void; /** Lines that one tap sends. */ quick?: readonly string[] }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const writer = useRoomWriter(roomId, onSaid);
  const { chat, draft, setDraft, busy, error, send } = writer;
  return (
    <View style={{ gap: 12 }}>
      <RoomLines writer={writer} />
      {chat.error ? <Notice tone="error" message={chat.error} /> : null}
      {chat.local ? <Text variant="caption" tone="secondary">{t('games.talk.onlyHere')}</Text> : null}
      {error ? <Notice tone="error" message={error} /> : null}
      {quick ? <View style={styles.quick}>{quick.map((x) => <Chip key={x} label={x} onPress={busy ? undefined : () => void send(x)} />)}</View> : null}
      <View style={styles.composer}>
        <View style={styles.grow}>
          <TextField label={t('games.chat.field')} value={draft} onChangeText={setDraft} maxLength={300} returnKeyType="send" onSubmitEditing={() => void send()} />
        </View>
        <IconButton icon="send" variant="solid" size={54} label={t('games.chat.send')} busy={busy} disabled={draft.trim().length === 0} onPress={() => void send()} />
      </View>
    </View>
  );
}
