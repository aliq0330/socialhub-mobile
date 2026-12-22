import { useRef, useState } from 'react';
import { FlatList, Pressable, View, useWindowDimensions } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Button, Text, TextField } from '@/shared/components';

import type { PlayerInfo } from '../engine/types';
import type { ChatMessage } from '../services/types';

import { Sheet } from './Sheet';
import { formatTime, useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  list: { maxHeight: 320, minHeight: 160, flexShrink: 1 },
  listLow: { minHeight: 48 },
  msg: { paddingVertical: t.spacing.xs, gap: 2 },
  meta: { flexDirection: 'row' as const, gap: t.spacing.sm, alignItems: 'baseline' as const },
  composer: { flexDirection: 'row' as const, gap: t.spacing.sm, alignItems: 'flex-end' as const },
  field: { flex: 1 },
  quick: { flexDirection: 'row' as const, gap: t.spacing.sm },
  quickBtn: { paddingHorizontal: t.spacing.md, paddingVertical: t.spacing.xs, borderRadius: t.radius.pill, backgroundColor: t.colors.surfaceSecondary },
  counter: { alignSelf: 'flex-end' as const },
});

const QUICK = ['👋', '😂', '❤️', '👏', '🎉'];
const MAX = 500;

interface Props {
  visible: boolean;
  onClose: () => void;
  messages: readonly ChatMessage[];
  players: readonly PlayerInfo[];
  meId: string;
  canModerate: boolean;
  /** Returns an error message, or null on success. */
  onSend: (body: string) => Promise<string | null>;
  onDelete: (id: string) => void;
  muted: boolean;
}

function time(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : formatTime(d);
}

/** In-room text chat: history, names, timestamps, emoji shortcuts, 500-character limit, moderator delete. */
export function ChatPanel({ visible, onClose, messages, players, meId, canModerate, onSend, onDelete, muted }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const names = new Map(players.map((p) => [p.userId, p.displayName]));

  const submit = async (body: string) => {
    const trimmed = body.trim();
    if (!trimmed || sending) return;
    setSending(true);
    const err = await onSend(trimmed);
    setSending(false);
    setError(err);
    if (!err) setText('');
  };

  const { height } = useWindowDimensions();

  return (
    <Sheet visible={visible} title={t('common.shared.roomChat')} onClose={onClose}>
      <FlatList
        ref={listRef}
        style={[styles.list, height < 500 && styles.listLow]}
        data={messages}
        keyExtractor={(m) => m.id}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
        ListEmptyComponent={<Text tone="muted">{t('multiplayer.chatPanel.messagesYetSayHi')}</Text>}
        renderItem={({ item }) => (
          <Pressable
            style={styles.msg}
            onLongPress={canModerate && item.userId !== meId ? () => onDelete(item.id) : undefined}
            accessibilityHint={canModerate ? t('multiplayer.chatPanel.longPressDeleteMessage') : undefined}
          >
            <View style={styles.meta}>
              <Text variant="captionStrong" tone={item.userId === meId ? 'accent' : 'primary'}>
                {item.userId === meId ? t('common.shared.you') : (names.get(item.userId) ?? t('multiplayer.chatPanel.someone'))}
              </Text>
              <Text variant="caption" tone="muted">
                {time(item.createdAt)}
              </Text>
            </View>
            <Text>{item.body}</Text>
          </Pressable>
        )}
      />
      <View style={styles.quick}>
        {QUICK.map((e) => (
          <Pressable key={e} style={styles.quickBtn} onPress={() => setText((v) => (v + e).slice(0, MAX))} accessibilityLabel={t('multiplayer.chatPanel.insert', { e })}>
            <Text>{e}</Text>
          </Pressable>
        ))}
      </View>
      {muted ? <Text tone="danger">{t('multiplayer.chatPanel.mutedRoom')}</Text> : null}
      {error ? <Text tone="danger">{error}</Text> : null}
      <View style={styles.composer}>
        <View style={styles.field}>
          <TextField label={t('multiplayer.chatPanel.message')} value={text} onChangeText={(v) => setText(v.slice(0, MAX))} placeholder={t('multiplayer.chatPanel.saySomething')} returnKeyType="send" onSubmitEditing={() => void submit(text)} />
        </View>
        <Button label={t('multiplayer.chatPanel.send')} compact loading={sending} disabled={!text.trim() || muted} onPress={() => void submit(text)} />
      </View>
      <Text variant="caption" tone="muted" style={styles.counter}>
        {text.length}/{MAX}
      </Text>
    </Sheet>
  );
}
