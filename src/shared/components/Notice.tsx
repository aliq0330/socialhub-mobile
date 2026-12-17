import { View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type NoticeTone = 'error' | 'success' | 'info' | 'warning';

const createStyles = (t: Theme) => ({
  box: {
    flexDirection: 'row' as const,
    gap: t.spacing.md,
    padding: t.spacing.md,
    borderRadius: t.radius.lg,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors.surfaceSecondary,
    alignItems: 'flex-start' as const,
  },
  body: { flex: 1, gap: t.spacing.xxs },
});

const ICONS: Record<NoticeTone, IconName> = {
  error: 'alert-circle',
  success: 'checkmark-circle',
  info: 'information-circle',
  warning: 'warning',
};

/** Inline message box for form errors, success confirmations and configuration notes. */
export function Notice({ tone = 'info', title, message }: { tone?: NoticeTone; title?: string; message: string }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const color = { error: colors.danger, success: colors.success, info: colors.info, warning: colors.warning }[tone];
  return (
    <View
      style={[styles.box, { borderColor: color }]}
      accessibilityRole={tone === 'error' ? 'alert' : undefined}
      accessibilityLiveRegion="polite"
    >
      <Icon name={ICONS[tone]} size={20} color={color} />
      <View style={styles.body}>
        {title ? <Text variant="bodyStrong">{title}</Text> : null}
        <Text variant="caption" tone="secondary">
          {message}
        </Text>
      </View>
    </View>
  );
}
