import { Pressable, View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Badge, Button, Card, ProgressBar, Text } from '@/shared/components';

import type { RoomSummary } from '../engine';

interface RoomListItemProps {
  room: RoomSummary;
  phaseLabel?: string;
  isMine?: boolean;
  disabled?: boolean;
  onOpen: () => void;
  onJoin: () => void;
}

const createStyles = (t: Theme) => ({
  top: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: t.spacing.md },
  titles: { flex: 1, gap: 2 },
  badges: { flexDirection: 'row' as const, gap: t.spacing.xs, flexWrap: 'wrap' as const },
  gap: { gap: t.spacing.sm },
});

export function RoomListItem({ room, phaseLabel, isMine, disabled, onOpen, onJoin }: RoomListItemProps) {
  const styles = useStyles(createStyles);
  const full = room.participantCount >= room.capacity;
  const locked = room.status === 'locked';
  return (
    <Card style={styles.gap}>
      <View style={styles.top}>
        <Pressable
          style={styles.titles}
          onPress={onOpen}
          accessibilityRole="button"
          accessibilityLabel={`${room.title}, ${room.participantCount} of ${room.capacity}`}
        >
          <Text variant="subheading" numberOfLines={1}>
            {room.title}
          </Text>
          <Text variant="caption" tone="secondary">
            {room.participantCount}/{room.capacity} people
            {room.dataSource.simulated ? ' (simulated)' : ''}
          </Text>
        </Pressable>
        {isMine ? (
          <Badge label="You are here" tone="primary" />
        ) : (
          <Button
            label={full ? 'Full' : locked ? 'Locked' : 'Join'}
            compact
            variant="secondary"
            disabled={disabled || full || locked}
            onPress={onJoin}
          />
        )}
      </View>
      <ProgressBar value={room.participantCount / room.capacity} height={6} />
      <View style={styles.badges}>
        {phaseLabel ? <Badge label={phaseLabel} icon="radio-button-on-outline" /> : null}
        {locked ? <Badge label="Locked" icon="lock-closed" tone="warning" /> : null}
        {full ? <Badge label="Full" tone="danger" /> : null}
      </View>
    </Card>
  );
}
