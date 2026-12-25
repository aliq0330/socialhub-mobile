import { useRef, useState } from 'react';
import { Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { ReportSheet } from '@/features/moderation';
import { Avatar, IconButton, Notice, Text, TextField } from '@/shared/components';

import type { RoomMessage } from '../engine/types';
import { useRoomChat } from '../hooks/gameQueries';
import { personName } from '../labels';
import { gamesService, newActionId } from '../services';

const createStyles = (t: Theme) => ({
  list: { maxHeight: 360, flexGrow: 0 },
  items: { gap: 10, paddingVertical: 4 },
  row: { flexDirection: 'row' as const, gap: 8, alignItems: 'flex-end' as const },
  mine: { justifyContent: 'flex-end' as const },
  bubble: { maxWidth: '80%' as const, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, backgroundColor: t.colors.surface },
  bubbleMine: { backgroundColor: t.colors.primary },
  composer: { flexDirection: 'row' as const, gap: 8, alignItems: 'flex-end' as const },
  grow: { flex: 1, minWidth: 0 },
});

/** The chat of one game room (lobby and match): text lines, only between the people in the room (server: game_room_chat). */
export function RoomChat({ roomId, onSaid }: { roomId: string; /** A line was written and kept. */ onSaid?: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const chat = useRoomChat(roomId, true);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<RoomMessage | null>(null);
  const list = useRef<ScrollViewInstance>(null);
  // One id per line being written: pressing send again after a lost answer never posts it twice.
  const clientId = useRef<string | null>(null);

  const send = async () => {
    const body = draft.trim();
    if (!body || busy) return;
    clientId.current ??= newActionId();
    setBusy(true);
    setError(null);
    const r = await gamesService.say(roomId, body, clientId.current);
    setBusy(false);
    if (!r.ok) return setError(r.error.message);
    clientId.current = null;
    setDraft('');
    void chat.refetch();
    onSaid?.();
  };

  return (
    <View style={{ gap: 12 }}>
      <ScrollView ref={list} style={styles.list} contentContainerStyle={styles.items} onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })} keyboardShouldPersistTaps="handled">
        {chat.isSuccess && chat.data.length === 0 ? <Text variant="body" tone="secondary">{t('games.chat.empty')}</Text> : null}
        {(chat.data ?? []).map((m) => {
          const name = personName(m.user);
          return (
            <View key={m.id} style={[styles.row, m.mine && styles.mine]}>
              {m.mine ? null : <Avatar name={name} uri={m.user?.avatarUrl ?? null} size={28} />}
              <Pressable accessibilityLabel={m.mine ? m.body : `${name}: ${m.body}`} accessibilityHint={m.mine ? undefined : t('games.chat.reportHint')} onLongPress={m.mine ? undefined : () => setReport(m)} style={[styles.bubble, m.mine && styles.bubbleMine]}>
                {m.mine ? null : <Text variant="caption" tone="secondary" style={{ fontSize: 11 }}>{name}</Text>}
                <Text variant="body" tone={m.mine ? 'onPrimary' : 'primary'}>{m.body}</Text>
              </Pressable>
            </View>
          );
        })}
      </ScrollView>
      {chat.isError ? <Notice tone="error" message={chat.error.message} /> : null}
      {error ? <Notice tone="error" message={error} /> : null}
      <View style={styles.composer}>
        <View style={styles.grow}>
          <TextField label={t('games.chat.field')} value={draft} onChangeText={(v) => { setDraft(v); clientId.current = null; }} maxLength={300} returnKeyType="send" onSubmitEditing={() => void send()} />
        </View>
        <IconButton icon="send" variant="solid" size={54} label={t('games.chat.send')} busy={busy} disabled={draft.trim().length === 0} onPress={() => void send()} />
      </View>
      {report ? <ReportSheet visible onClose={() => setReport(null)} targetKind="user" targetId={report.userId} /> : null}
    </View>
  );
}
