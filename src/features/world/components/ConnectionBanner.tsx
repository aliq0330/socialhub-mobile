import { View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, Icon, Text } from '@/shared/components';

import type { EndReason } from '../engine/connection';
import { translate, useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  bar: {
    alignSelf: 'stretch' as const,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: t.spacing.sm,
    paddingHorizontal: t.spacing.md,
    paddingVertical: t.spacing.sm,
    borderRadius: t.radius.pill,
    backgroundColor: t.colors.hud,
  },
  grow: { flex: 1 },
});

export const END_MESSAGES: Record<EndReason, string> = {
  get left() { return translate('multiplayer.connectionBanner.leftRoom'); },
  get kicked() { return translate('multiplayer.connectionBanner.wereRemovedRoomModerator'); },
  get room_closed() { return translate('multiplayer.connectionBanner.roomBeenClosed'); },
  get closed_by_host() { return translate('multiplayer.connectionBanner.hostClosed'); },
  get replaced() { return translate('multiplayer.connectionBanner.joinedRoomAnotherDeviceSo'); },
  get banned() { return translate('common.shared.bannedRoom'); },
  get removed() { return translate('multiplayer.connectionBanner.longerRoom'); },
  get watch_off() { return translate('multiplayer.connectionBanner.watchOff'); },
  get failed() { return translate('multiplayer.connectionBanner.connectionCouldRestored'); },
};

interface Props {
  state: 'connected' | 'reconnecting' | 'offline';
  /** True while running on the in-app demo simulation. */
  demo: boolean;
  onRetry: () => void;
}

/** Small status chip: demo label, reconnecting spinner text, or an offline retry button. */
export function ConnectionBanner({ state, demo, onRetry }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  if (state === 'connected' && !demo) return null;
  const color = state === 'connected' ? colors.warning : state === 'reconnecting' ? colors.warning : colors.danger;
  const text = state === 'connected' ? t('multiplayer.connectionBanner.demo') : state === 'reconnecting' ? t('multiplayer.connectionBanner.reconnecting') : t('multiplayer.connectionBanner.offline');
  return (
    <View style={styles.bar} accessibilityRole="alert" accessibilityLabel={text}>
      <Icon name={state === 'offline' ? 'cloud-offline-outline' : state === 'reconnecting' ? 'sync-outline' : 'flask-outline'} size={16} color={color} />
      <Text variant="caption" style={[styles.grow, { color: colors.onHud }]}>
        {text}
      </Text>
      {state === 'offline' ? <Button label={t('common.shared.retry')} compact onPress={onRetry} /> : null}
    </View>
  );
}
