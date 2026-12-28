import { useRef, useState } from 'react';
import { View } from 'react-native';

import { useConversations } from '@/features/chat';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Avatar, Badge, Button, Card, LoadMore, Notice, Text } from '@/shared/components';

import { gamesService, newActionId } from '../services';

const createStyles = (t: Theme) => ({
  wrap: { gap: t.spacing.md },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md, minHeight: 48 },
  name: { flex: 1 },
});

/**
 * Share this waiting room into one of my direct or group chats (the existing chat; no new messaging). The server checks that I
 * am in the room and may post in that chat, and writes the message; readers decide nothing themselves (see GameInviteCard).
 * One client id per chat, so a double tap or a retry never posts twice.
 */
export function ShareToChatPanel({ roomId }: { roomId: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const conversations = useConversations('all');
  const [sent, setSent] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ids = useRef(new Map<string, string>());

  const share = async (conversationId: string) => {
    let clientId = ids.current.get(conversationId);
    if (!clientId) {
      clientId = newActionId();
      ids.current.set(conversationId, clientId);
    }
    setBusy(conversationId);
    setError(null);
    const r = await gamesService.shareToChat(roomId, conversationId, clientId);
    setBusy(null);
    if (r.ok) setSent((s) => new Set([...s, conversationId]));
    else setError(r.error.message);
  };

  const list = (conversations.data ?? []).filter((c) => (c.type === 'direct' || c.type === 'group') && !c.blocked);
  return (
    <Card>
      <View style={styles.wrap}>
        <Text variant="subheading">{t('games.share.title')}</Text>
        <Text variant="caption" tone="secondary">{t('games.share.hint')}</Text>
        {error ? <Notice tone="error" message={error} /> : null}
        {conversations.isError ? <Notice tone="error" message={t('games.share.loadError')} /> : null}
        {conversations.isSuccess && list.length === 0 ? <Text variant="body" tone="secondary">{t('games.share.empty')}</Text> : null}
        {list.map((c) => (
          <View key={c.id} style={styles.row}>
            <Avatar name={c.title} userId={c.otherUserId} uri={c.avatarUrl} size={36} />
            <Text variant="body" numberOfLines={1} style={styles.name}>{c.title}</Text>
            {sent.has(c.id) ? (
              <Badge label={t('games.share.sent')} tone="primary" icon="checkmark" />
            ) : (
              <Button label={t('games.share.send')} compact variant="secondary" loading={busy === c.id} onPress={() => void share(c.id)} />
            )}
          </View>
        ))}
        <LoadMore query={conversations} compact />
      </View>
    </Card>
  );
}
