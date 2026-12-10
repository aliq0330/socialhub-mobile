import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Avatar, Badge, Button, Text } from '@/shared/components';

import type { Participant } from '../engine/types';
import { personName } from '../labels';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md, minHeight: 48 },
  body: { flex: 1, gap: t.spacing.xxs },
  badges: { flexDirection: 'row' as const, gap: t.spacing.xs, flexWrap: 'wrap' as const },
});

/** People in a lobby with their state. Online = seen by the server in the last 45 s. */
export function PlayerList({ people, hostId, me, canKick, onKick }: { people: Participant[]; hostId: string; me: string | null; canKick: boolean; onKick: (p: Participant) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  return (
    <View>
      {people.map((p) => {
        const name = personName(p.user);
        const isHost = p.userId === hostId;
        return (
          <View key={p.userId} style={styles.row}>
            <Avatar name={name} uri={p.user?.avatarUrl ?? null} size={40} online={p.online} />
            <View style={styles.body}>
              <Text variant="bodyStrong" numberOfLines={1}>{name}</Text>
              <View style={styles.badges}>
                {isHost ? <Badge label={t('games.lobby.host')} tone="primary" icon="star" /> : null}
                {p.userId === me ? <Badge label={t('games.lobby.you')} /> : null}
                {p.role === 'spectator' ? <Badge label={t('games.lobby.spectator')} icon="eye-outline" /> : null}
                {p.role === 'player' && !isHost ? (p.isReady ? <Badge label={t('games.lobby.ready')} tone="primary" icon="checkmark-circle" /> : <Badge label={t('games.lobby.notReady')} tone="warning" />) : null}
                {!p.online ? <Badge label={t('games.lobby.offline')} tone="danger" icon="cloud-offline-outline" /> : null}
              </View>
            </View>
            {canKick && p.userId !== me ? <Button label={t('games.lobby.kick')} variant="ghost" compact onPress={() => onKick(p)} /> : null}
          </View>
        );
      })}
    </View>
  );
}
