import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useTheme } from '@/core/theme';

interface StageProps {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  radius?: number;
}

/** The warm radial "stage" behind avatars and venue heroes (same recipe in both themes). */
export function Stage({ children, style, radius = 0 }: StageProps) {
  const { colors, isDark } = useTheme();
  const [a, b, c] = colors.stage;
  return (
    <View style={[{ overflow: 'hidden', borderRadius: radius, backgroundColor: c }, style]}>
      <Svg width="100%" height="100%" style={{ position: 'absolute', left: 0, top: 0 }} preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="stage" cx="0.5" cy="0.18" rx="0.75" ry="0.8" fx="0.5" fy="0.18">
            <Stop offset="0" stopColor={a} />
            <Stop offset={isDark ? '0.55' : '0.6'} stopColor={b} />
            <Stop offset="1" stopColor={c} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#stage)" />
      </Svg>
      {children}
    </View>
  );
}
