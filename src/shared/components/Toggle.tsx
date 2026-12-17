import { Pressable, View } from 'react-native';

import { useTheme } from '@/core/theme';

interface ToggleProps {
  value: boolean;
  onValueChange?: (value: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}

/** On/off switch, 46 × 28. On = sage ("live"), off = strong hairline. The same control everywhere. */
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
      style={{
        width: 46,
        height: 28,
        borderRadius: 14,
        backgroundColor: value ? colors.success : colors.borderStrong,
        opacity: disabled ? 0.45 : 1,
        justifyContent: 'center',
      }}
    >
      <View
        style={{
          position: 'absolute',
          top: 3,
          left: value ? 21 : 3,
          width: 22,
          height: 22,
          borderRadius: 11,
          backgroundColor: colors.knob,
          shadowColor: '#000000',
          shadowOpacity: 0.3,
          shadowRadius: 2,
          shadowOffset: { width: 0, height: 1 },
          elevation: 2,
        }}
      />
    </Pressable>
  );
}
