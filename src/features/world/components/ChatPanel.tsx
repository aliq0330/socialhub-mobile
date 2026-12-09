import { useRef, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Button, Text, TextField } from '@/shared/components';

import type { PlayerInfo } from '../engine/types';
import type { ChatMessage } from '../services/types';

import { Sheet } from './Sheet';

const createStyles = (t: Theme) => ({
  list: { maxHeight: 320, minHeight: 160 },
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
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/** In-room text chat: history, names, timestamps, emoji shortcuts, 500-character limit, moderator delete. */
export function ChatPanel({ visible, onClose, messages, players, meId, canModerate, onSend, onDelete, muted }: Props) {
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

  return (
    <Sheet visible={visible} title="Room chat" onClose={onClose}>
      <FlatList
        ref={listRef}
        style={styles.list}
        data={messages}
        keyExtractor={(m) => m.id}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
        ListEmptyComponent={<Text tone="muted">No messages yet. Say hi!</Text>}
        renderItem={({ item }) => (
          <Pressable
            style={styles.msg}
            onLongPress={canModerate && item.userId !== meId ? () => onDelete(item.id) : undefined}
            accessibilityHint={canModerate ? 'Long press to delete this message' : undefined}
          >
            <View style={styles.meta}>
              <Text variant="captionStrong" tone={item.userId === meId ? 'accent' : 'primary'}>
                {item.userId === meId ? 'You' : (names.get(item.userId) ?? 'Someone')}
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
          <Pressable key={e} style={styles.quickBtn} onPress={() => setText((v) => (v + e).slice(0, MAX))} accessibilityLabel={`Insert ${e}`}>
            <Text>{e}</Text>
          </Pressable>
        ))}
      </View>
      {muted ? <Text tone="danger">You are muted in this room.</Text> : null}
      {error ? <Text tone="danger">{error}</Text> : null}
      <View style={styles.composer}>
        <View style={styles.field}>
          <TextField label="Message" value={text} onChangeText={(v) => setText(v.slice(0, MAX))} placeholder="Say something…" returnKeyType="send" onSubmitEditing={() => void submit(text)} />
        </View>
        <Button label="Send" compact loading={sending} disabled={!text.trim() || muted} onPress={() => void submit(text)} />
      </View>
      <Text variant="caption" tone="muted" style={styles.counter}>
        {text.length}/{MAX}
      </Text>
    </Sheet>
  );
}
