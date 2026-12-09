import { View } from 'react-native';

import { useTheme } from '@/core/theme';

/** `value` is 0..1. */
export function ProgressBar({ value, height = 8 }: { value: number; height?: number }) {
  const { colors, radius } = useTheme();
  const pct = `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` as const;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
      style={{ height, borderRadius: radius.pill, backgroundColor: colors.surfaceSecondary, overflow: 'hidden' }}
    >
      <View style={{ width: pct, height, borderRadius: radius.pill, backgroundColor: colors.primary }} />
    </View>
  );
}
