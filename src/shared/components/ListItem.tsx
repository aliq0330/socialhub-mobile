import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';

import { Text } from './Text';

interface ListItemProps {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
}

const createStyles = (t: Theme) => ({
  row: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: t.spacing.md,
    minHeight: 56,
    paddingVertical: t.spacing.sm,
  },
  pressed: { opacity: 0.7 },
  body: { flex: 1, gap: 2 },
  trailing: { alignItems: 'flex-end' as const, gap: t.spacing.xs },
});

export function ListItem({ title, subtitle, leading, trailing, onPress, onLongPress }: ListItemProps) {
  const styles = useStyles(createStyles);
  const content = (
    <>
      {leading}
      <View style={styles.body}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
    </>
  );
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}
