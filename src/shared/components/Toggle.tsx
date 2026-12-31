import { Pressable, View } from 'react-native';

import { useTheme } from '@/core/theme';

interface ToggleProps {
  value: boolean;
  onValueChange?: (value: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}

/** On/off switch, 52 × 32. On = lime. The same control everywhere. */
export function Toggle({ value, onValueChange, disabled, accessibilityLabel }: ToggleProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled: !!disabled }}
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={() => onValueChange?.(!value)}
      hitSlop={8}
      style={{ width: 52, height: 32, borderRadius: 16, backgroundColor: value ? colors.primary : colors.surfaceSecondary, opacity: disabled ? 0.45 : 1 }}
    >
      <View style={{ position: 'absolute', top: 3, start: value ? 23 : 3, width: 26, height: 26, borderRadius: 13, backgroundColor: value ? colors.onPrimary : colors.textSecondary }} />
    </Pressable>
  );
}
