import { ScrollView, View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Avatar, Badge, ListItem, Text } from '@/shared/components';

import type { PlayerInfo } from '../engine/types';

import { Sheet } from './Sheet';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({ list: { maxHeight: 420, flexShrink: 1 }, badges: { flexDirection: 'row' as const, gap: t.spacing.xs } });

interface Props {
  visible: boolean;
  onClose: () => void;
  players: readonly PlayerInfo[];
  meId: string;
  capacity: number;
  onSelect: (userId: string) => void;
}

/** Everyone in the room. Tap a person to open their profile card. */
export function PlayersSheet({ visible, onClose, players, meId, capacity, onSelect }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  return (
    <Sheet visible={visible} title={t('multiplayer.playersSheet.room', { count: players.length, capacity })} onClose={onClose}>
      <ScrollView style={styles.list}>
        {players.map((p) => (
          <ListItem
            key={p.userId}
            title={p.userId === meId ? t('multiplayer.playersSheet.you', { displayName: p.displayName }) : p.displayName}
            subtitle={p.username ? `@${p.username}` : undefined}
            leading={<Avatar name={p.displayName} uri={p.avatarUrl ?? undefined} size={40} />}
            trailing={
              <View style={styles.badges}>
                {p.isHost ? <Badge label={t('common.shared.host')} tone="primary" /> : null}
                {p.isModerator ? <Badge label={t('multiplayer.playersSheet.mod')} /> : null}
                {p.muted ? <Badge label={t('multiplayer.playersSheet.muted')} /> : null}
              </View>
            }
            onPress={p.userId === meId ? undefined : () => onSelect(p.userId)}
          />
        ))}
        {players.length === 0 ? <Text tone="muted">{t('multiplayer.playersSheet.nobodyHereYet')}</Text> : null}
      </ScrollView>
    </Sheet>
  );
}
