import { Pressable, View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';

import { Icon } from './Icon';
import { Text } from './Text';

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onActionPress?: () => void;
}

const createStyles = (t: Theme) => ({
  row: {
    flexDirection: 'row' as const,
    alignItems: 'flex-end' as const,
    justifyContent: 'space-between' as const,
    marginBottom: t.spacing.md,
  },
  titles: { flex: 1, gap: 2 },
  action: { flexDirection: 'row' as const, alignItems: 'center' as const, paddingLeft: t.spacing.md, minHeight: 32 },
});

export function SectionHeader({ title, subtitle, actionLabel, onActionPress }: SectionHeaderProps) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <View style={styles.titles}>
        <Text variant="heading" accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" tone="secondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {actionLabel && onActionPress ? (
        <Pressable accessibilityRole="button" onPress={onActionPress} style={styles.action} hitSlop={8}>
          <Text variant="captionStrong" tone="accent">
            {actionLabel}
          </Text>
          <Icon name="chevron-forward" size={14} color={colors.primary} />
        </Pressable>
      ) : null}
    </View>
  );
}
