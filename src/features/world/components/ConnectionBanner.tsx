import { View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, Icon, Text } from '@/shared/components';

import type { EndReason } from '../engine/connection';

const createStyles = (t: Theme) => ({
  bar: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: t.spacing.sm,
    paddingHorizontal: t.spacing.md,
    paddingVertical: t.spacing.sm,
    borderRadius: t.radius.pill,
    backgroundColor: t.colors.overlay,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  grow: { flex: 1 },
});

export const END_MESSAGES: Record<EndReason, string> = {
  left: 'You left the room.',
  kicked: 'You were removed from this room by a moderator.',
  room_closed: 'This room has been closed.',
  replaced: 'You joined this room from another device, so this session ended.',
  banned: 'You are banned from this room.',
  removed: 'You are no longer in this room.',
  failed: 'The connection could not be restored.',
};

interface Props {
  state: 'connected' | 'reconnecting' | 'offline';
  /** True while running on the in-app demo simulation. */
  demo: boolean;
  onRetry: () => void;
}

/** Small status chip: demo label, reconnecting spinner text, or an offline retry button. */
export function ConnectionBanner({ state, demo, onRetry }: Props) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  if (state === 'connected' && !demo) return null;
  const color = state === 'connected' ? colors.warning : state === 'reconnecting' ? colors.warning : colors.danger;
  const text = state === 'connected' ? 'DEMO — simulated players, not real multiplayer' : state === 'reconnecting' ? 'Reconnecting…' : 'Offline';
  return (
    <View style={styles.bar} accessibilityRole="alert" accessibilityLabel={text}>
      <Icon name={state === 'offline' ? 'cloud-offline-outline' : state === 'reconnecting' ? 'sync-outline' : 'flask-outline'} size={16} color={color} />
      <Text variant="caption" style={styles.grow}>
        {text}
      </Text>
      {state === 'offline' ? <Button label="Retry" compact onPress={onRetry} /> : null}
    </View>
  );
}
