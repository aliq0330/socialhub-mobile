import { Pressable, View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';

import { Text } from './Text';

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onActionPress?: () => void;
  /** 19 px title instead of 16 (used on detail screens). */
  large?: boolean;
  /** No space underneath: for a title inside a column that already spaces its children (the design's `sec`). */
  flush?: boolean;
}

const createStyles = (_t: Theme) => ({
  row: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    marginTop: 6,
    marginBottom: 10,
  },
  titles: { flex: 1, gap: 2 },
  action: { flexDirection: 'row' as const, alignItems: 'center' as const, paddingStart: 12, minHeight: 28 },
});

export function SectionHeader({ title, subtitle, actionLabel, onActionPress, large, flush }: SectionHeaderProps) {
  const styles = useStyles(createStyles);
  return (
    <View style={[styles.row, flush && { marginBottom: 0 }]}>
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
        <Pressable accessibilityRole="button" onPress={onActionPress} style={styles.action} hitSlop={10}>
          <Text variant="captionStrong" tone="accent" style={{ fontSize: 13 }}>
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
