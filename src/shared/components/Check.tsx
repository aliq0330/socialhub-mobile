import { View } from 'react-native';

import { useTheme } from '@/core/theme';

import { Icon } from './Icon';

interface CheckProps {
  checked: boolean;
  /** `radio` is a circle with a dot; `check` is a rounded square with a tick. */
  kind?: 'check' | 'radio';
  size?: number;
}

/** Visual only (wrap in a Pressable with the right accessibilityRole). Brass fill when selected, hairline ring otherwise. */
export function Check({ checked, kind = 'check', size = 22 }: CheckProps) {
  const { colors } = useTheme();
  const round = kind === 'radio';
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: round ? size / 2 : 7,
        borderWidth: checked && !round ? 0 : 1.5,
        borderColor: checked ? colors.primary : colors.borderStrong,
        backgroundColor: checked && !round ? colors.primary : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {checked ? (
        round ? (
          <View style={{ width: size * 0.5, height: size * 0.5, borderRadius: size * 0.25, backgroundColor: colors.primary }} />
        ) : (
          <Icon name="check" size={size * 0.72} color={colors.onPrimary} />
        )
      ) : null}
    </View>
  );
}
