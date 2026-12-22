import { Pressable } from 'react-native';

import { useTheme } from '@/core/theme';

import { Text } from './Text';

interface StatCellProps {
  value: string;
  label: string;
  onPress?: () => void;
}

/** A number over a caption in its own tile (friends, communities, XP). Put the tiles in a row with an 8 pt gap. */
export function StatCell({ value, label, onPress }: StatCellProps) {
  const { colors, radius } = useTheme();
  return (
    <Pressable accessibilityRole={onPress ? 'button' : 'text'} accessibilityLabel={`${value} ${label}`} onPress={onPress} disabled={!onPress} style={{ flex: 1, minWidth: 0, padding: 12, borderRadius: radius.lg, backgroundColor: colors.surface, borderBottomWidth: 4, borderBottomColor: colors.edge }}>
      <Text variant="title" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 21, lineHeight: 27, letterSpacing: -1, fontVariant: ['tabular-nums'] }}>
        {value}
      </Text>
      <Text variant="caption" tone="secondary" numberOfLines={2} style={{ fontSize: 11, lineHeight: 15 }}>
        {label}
      </Text>
    </Pressable>
  );
}
