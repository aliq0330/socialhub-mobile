import { router } from 'expo-router';
import { View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Card, Icon, Text, type IconName } from '@/shared/components';
import { useAccentColor } from '@/shared/hooks';
import { withAlpha } from '@/shared/utils';

import type { ExploreCategory } from '../types';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: t.radius.md,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  text: { flex: 1, gap: 2 },
});

export function CategoryTile({ category }: { category: ExploreCategory }) {
  const styles = useStyles(createStyles);
  const accent = useAccentColor(category.accent);
  return (
    <Card onPress={() => router.push(category.href)} accessibilityLabel={category.title}>
      <View style={styles.row}>
        <View style={[styles.iconBox, { backgroundColor: withAlpha(accent, 0.18) }]}>
          <Icon name={category.icon as IconName} size={24} color={accent} />
        </View>
        <View style={styles.text}>
          <Text variant="subheading">{category.title}</Text>
          <Text variant="caption" tone="secondary">
            {category.description}
          </Text>
        </View>
        <Icon name="chevron-forward" size={18} tone="muted" />
      </View>
    </Card>
  );
}
