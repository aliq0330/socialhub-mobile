import { useRef, useState } from 'react';
import { FlatList, Pressable, TextInput, View, useWindowDimensions } from 'react-native';

import { formatTime, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Avatar, IconButton, Sheet, Text, withFont } from '@/shared/components';

/** What the panel needs of a line and of a person. */
export interface ChatLine { id: string; userId: string; body: string; createdAt: string }
export interface ChatPerson { userId: string; displayName: string; avatarUrl?: string | null }

const createStyles = (t: Theme) => ({
  list: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 250 },
  listLow: { minHeight: 48 },
  msg: { flexDirection: 'row' as const, gap: 10, paddingBottom: 10 },
  bubble: { flex: 1, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, backgroundColor: t.colors.surface },
  meta: { flexDirection: 'row' as const, gap: 4, alignItems: 'baseline' as const },
  quick: { flexDirection: 'row' as const, gap: t.spacing.sm },
  quickBtn: { minWidth: 44, minHeight: 44, alignItems: 'center' as const, justifyContent: 'center' as const, borderRadius: 22, backgroundColor: t.colors.surfaceSecondary },
  composer: { flexDirection: 'row' as const, gap: 8, alignItems: 'center' as const },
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
  /** Longest line. */
  max?: number;
}

function time(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : formatTime(d);
}

/** In-room text chat: bubbles with face, name and time; emoji shortcuts; 500-character limit; moderator long-press delete. */
export function ChatPanel({ visible, onClose, messages, players, meId, canModerate, onSend, onDelete, muted, onReport, max = MAX }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [quick, setQuick] = useState(false);
  const listRef = useRef<FlatList<ChatLine>>(null);
  const byId = new Map(players.map((p) => [p.userId, p]));

  const submit = async (body: string) => {
    const trimmed = body.trim();
    if (!trimmed || sending || muted) return;
    setSending(true);
    const err = await onSend(trimmed);
    setSending(false);
    setError(err);
    if (!err) setText('');
  };

  const { height } = useWindowDimensions();

  return (
    <Sheet visible={visible} title={t('common.shared.roomChat')} onClose={onClose} dim={false} minHeight={480}>
      <FlatList
        ref={listRef}
        style={[styles.list, height < 500 && styles.listLow]}
        data={messages}
        keyExtractor={(m) => m.id}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
        ListEmptyComponent={<Text tone="muted">{t('multiplayer.chatPanel.messagesYetSayHi')}</Text>}
        renderItem={({ item }) => {
          const name = item.userId === meId ? (byId.get(meId)?.displayName ?? t('common.shared.you')) : (byId.get(item.userId)?.displayName ?? t('multiplayer.chatPanel.someone'));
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
      {quick ? (
        <View style={styles.quick}>
          {QUICK.map((e) => (
            <Pressable key={e} style={styles.quickBtn} onPress={() => setText((v) => (v + e).slice(0, max))} accessibilityRole="button" accessibilityLabel={t('multiplayer.chatPanel.insert', { e })}>
              <Text>{e}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={styles.composer}>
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
            style={withFont({ color: colors.text, fontSize: 13, paddingVertical: 0, outlineWidth: 0, outlineStyle: 'solid' })}
          />
        </View>
        <IconButton icon="send" variant="solid" label={t('multiplayer.chatPanel.send')} busy={sending} disabled={!text.trim() || muted} onPress={() => void submit(text)} />
      </View>
    </Sheet>
  );
}
