import { ScrollView, View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Avatar, Badge, ListItem, Text } from '@/shared/components';

import type { PlayerInfo } from '../engine/types';

import { Sheet } from './Sheet';

const createStyles = (t: Theme) => ({ list: { maxHeight: 420 }, badges: { flexDirection: 'row' as const, gap: t.spacing.xs } });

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
  const styles = useStyles(createStyles);
  return (
    <Sheet visible={visible} title={`In this room (${players.length}/${capacity})`} onClose={onClose}>
      <ScrollView style={styles.list}>
        {players.map((p) => (
          <ListItem
            key={p.userId}
            title={p.userId === meId ? `${p.displayName} (you)` : p.displayName}
            subtitle={p.username ? `@${p.username}` : undefined}
            leading={<Avatar name={p.displayName} uri={p.avatarUrl ?? undefined} size={40} />}
            trailing={
              <View style={styles.badges}>
                {p.isHost ? <Badge label="Host" tone="primary" /> : null}
                {p.isModerator ? <Badge label="Mod" /> : null}
                {p.muted ? <Badge label="Muted" /> : null}
              </View>
            }
            onPress={p.userId === meId ? undefined : () => onSelect(p.userId)}
          />
        ))}
        {players.length === 0 ? <Text tone="muted">Nobody here yet.</Text> : null}
      </ScrollView>
    </Sheet>
  );
}
