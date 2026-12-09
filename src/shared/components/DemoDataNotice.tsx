import { View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';

import { Icon } from './Icon';
import { Text } from './Text';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  box: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: t.spacing.sm,
    padding: t.spacing.md,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.surface,
    borderWidth: 1,
    borderStyle: 'dashed' as const,
    borderColor: t.colors.border,
  },
  text: { flex: 1 },
});

/** Honest labelling: shown wherever content comes from local mock data. */
export function DemoDataNotice({ message }: { message?: string }) {
  const t = useT();
  const text = message ?? t('common.demoDataNotice.demoDataBackendConnectedYet');
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.box} accessibilityRole="text">
      <Icon name="flask-outline" size={16} color={colors.textSecondary} />
      <Text variant="caption" tone="secondary" style={styles.text}>
        {text}
      </Text>
    </View>
  );
}
