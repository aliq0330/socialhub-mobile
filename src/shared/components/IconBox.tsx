import { View } from 'react-native';

import { useTheme } from '@/core/theme';

import { Icon, type IconName } from './Icon';

/** The square behind a row's icon: grey, or one of the accent tones with a white icon. */
export function IconBox({ icon, color, size = 44, tint }: { icon: IconName; color?: string; size?: number; tint?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: Math.round(size / 3), alignItems: 'center', justifyContent: 'center', backgroundColor: color ?? colors.surfaceSecondary }}>
      <Icon name={icon} size={size >= 64 ? 26 : 20} color={tint ?? (color ? colors.onAccent : colors.text)} />
    </View>
  );
}
