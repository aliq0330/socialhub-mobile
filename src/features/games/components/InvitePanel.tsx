import { useState } from 'react';
import { View } from 'react-native';

import { useFriends } from '@/features/friends';
import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Avatar, Badge, Button, Card, LoadMore, Notice, Text } from '@/shared/components';
import type { ServiceResult } from '@/shared/utils/result';

const createStyles = (t: Theme) => ({
  wrap: { gap: t.spacing.md },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md, minHeight: 48 },
  name: { flex: 1 },
});

/** Invite friends to a room or a group. The server checks friendship and blocks again and sends the notification. */
export function InvitePanel({ send, inRoom, there }: { send: (userId: string) => Promise<ServiceResult<unknown>>; inRoom: ReadonlySet<string>; /** What stands at somebody who is in already; the default says "in the room". */ there?: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const friends = useFriends();
  const [sent, setSent] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const invite = async (userId: string) => {
    setBusy(userId);
    setError(null);
    const r = await send(userId);
    setBusy(null);
    if (r.ok) setSent((s) => new Set([...s, userId]));
    else setError(r.error.message);
  };

  const list = friends.data ?? [];
  return (
    <Card>
      <View style={styles.wrap}>
        <Text variant="subheading">{t('games.invite.title')}</Text>
        {error ? <Notice tone="error" message={error} /> : null}
        {friends.isSuccess && list.length === 0 ? <Text variant="body" tone="secondary">{t('games.invite.empty')}</Text> : null}
        {list.map((f) => {
          const name = f.displayName || f.username;
          return (
            <View key={f.userId} style={styles.row}>
              <Avatar name={name} userId={f.userId} uri={f.avatarUrl} size={36} online={f.online} />
              <Text variant="body" numberOfLines={1} style={styles.name}>{name}</Text>
              {inRoom.has(f.userId) ? (
                <Badge label={there ?? t('games.invite.inRoom')} />
              ) : sent.has(f.userId) ? (
                <Badge label={t('games.invite.sent')} tone="primary" icon="checkmark" />
              ) : (
                <Button label={t('games.invite.send')} compact variant="secondary" loading={busy === f.userId} onPress={() => void invite(f.userId)} />
              )}
            </View>
          );
        })}
        <LoadMore query={friends} compact />
      </View>
    </Card>
  );
}
