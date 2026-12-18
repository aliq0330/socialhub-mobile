import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Icon, Text } from '@/shared/components';

import { useIsOffline } from './monitor';

const createStyles = (t: Theme) => ({
  bar: {
    position: 'absolute' as const,
    left: t.spacing.md,
    right: t.spacing.md,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: t.spacing.sm,
    paddingHorizontal: t.spacing.md,
    paddingVertical: t.spacing.sm,
    borderRadius: t.radius.lg,
    borderWidth: 1,
    borderColor: t.colors.warning,
    backgroundColor: t.colors.surfaceSecondary,
    ...t.shadow.card,
  },
  text: { flex: 1 },
});

/** A slim notice over the top of every screen while the server cannot be reached. Touches pass through it. */
export function OfflineBanner() {
  const t = useT();
  const offline = useIsOffline();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  if (!offline) return null;
  return (
    <View style={[styles.bar, { top: insets.top + 4 }]} pointerEvents="none" accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Icon name="cloud-off" size={18} color={colors.warning} />
      <Text variant="caption" style={styles.text} numberOfLines={2}>
        {t('common.network.offline')}
      </Text>
    </View>
  );
}
