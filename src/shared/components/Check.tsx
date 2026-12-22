import { View } from 'react-native';

import { useTheme } from '@/core/theme';

import { Icon } from './Icon';

interface CheckProps {
  checked: boolean;
  /** `radio` is a circle with a dot; `check` is a rounded square with a tick. */
  kind?: 'check' | 'radio';
  size?: number;
}

/** Visual only (wrap in a Pressable with the right accessibilityRole). Lime fill with a tick when selected, hairline ring otherwise. */
export function Check({ checked, kind = 'check', size = 22 }: CheckProps) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: kind === 'radio' ? size / 2 : 7,
        borderWidth: checked ? 0 : 1.5,
        borderColor: colors.border,
        backgroundColor: checked ? colors.primary : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {checked ? <Icon name="check" size={size * 0.7} color={colors.onPrimary} /> : null}
    </View>
  );
}
