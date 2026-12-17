import { Pressable } from 'react-native';

import { Text } from './Text';

interface StatCellProps {
  value: string;
  label: string;
  onPress?: () => void;
}

/** A number over a caption (friends, communities, XP). Cells sit in `StatRow`, which draws the hairlines. */
export function StatCell({ value, label, onPress }: StatCellProps) {
  return (
    <Pressable accessibilityRole={onPress ? 'button' : 'text'} accessibilityLabel={`${value} ${label}`} onPress={onPress} disabled={!onPress} style={{ flex: 1, gap: 2 }}>
      <Text variant="subheading" style={{ fontVariant: ['tabular-nums'] }}>
        {value}
      </Text>
      <Text variant="caption" tone="secondary">
        {label}
      </Text>
    </Pressable>
  );
}
