import { Pressable, View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';

import { Text } from './Text';

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onActionPress?: () => void;
  /** 20 px title instead of 17 (used on detail screens). */
  large?: boolean;
}

const createStyles = (t: Theme) => ({
  row: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    marginBottom: 12,
  },
  titles: { flex: 1, gap: 2 },
  action: { flexDirection: 'row' as const, alignItems: 'center' as const, paddingLeft: t.spacing.md, minHeight: 32 },
});

export function SectionHeader({ title, subtitle, actionLabel, onActionPress, large }: SectionHeaderProps) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.row}>
      <View style={styles.titles}>
        <Text variant={large ? 'heading' : 'subheading'} accessibilityRole="header">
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
        </Pressable>
      ) : null}
    </View>
  );
}
