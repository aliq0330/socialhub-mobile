import { View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type NoticeTone = 'error' | 'success' | 'info' | 'warning';

const createStyles = (t: Theme) => ({
  box: {
    flexDirection: 'row' as const,
    gap: 10,
    padding: 14,
    borderRadius: t.radius.lg,
    backgroundColor: t.colors.surface,
    alignItems: 'flex-start' as const,
  },
  body: { flex: 1, gap: t.spacing.xxs },
});

const ICONS: Record<NoticeTone, IconName> = {
  error: 'flag',
  success: 'shield',
  info: 'shield',
  warning: 'flag',
};

/** Inline message box for form errors, success confirmations and configuration notes. */
export function Notice({ tone = 'info', title, message, icon }: { tone?: NoticeTone; title?: string; message: string; icon?: IconName }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const color = { error: colors.danger, success: colors.success, info: colors.text, warning: colors.warning }[tone];
  return (
    <View style={styles.box} accessibilityRole={tone === 'error' ? 'alert' : undefined} accessibilityLiveRegion="polite">
      <Icon name={icon ?? ICONS[tone]} size={20} color={color} />
      <View style={styles.body}>
        {title ? <Text variant="bodyStrong">{title}</Text> : null}
        <Text variant="caption" style={{ fontSize: 13, lineHeight: 19 }}>
          {message}
        </Text>
      </View>
    </View>
  );
}
