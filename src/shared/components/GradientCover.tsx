import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/core/theme';
import { withAlpha } from '@/shared/utils/color';

import { Icon, type IconName } from './Icon';

interface GradientCoverProps {
  /** `#RRGGBB` accent the cover is tinted with. */
  color: string;
  icon?: IconName;
  height?: number;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Decorative tinted cover used instead of remote images in mock content. */
export function GradientCover({ color, icon, height = 96, children, style }: GradientCoverProps) {
  const { colors } = useTheme();
  return (
    <LinearGradient
      colors={[withAlpha(color, 0.9), withAlpha(color, 0.25), withAlpha(colors.surface, 1)]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[{ height, justifyContent: 'flex-end', padding: 12, overflow: 'hidden' }, style]}
    >
      {icon ? (
        <View style={{ position: 'absolute', right: -6, top: -6, opacity: 0.28 }}>
          <Icon name={icon} size={Math.round(height * 0.95)} color={colors.onAccent} />
        </View>
      ) : null}
      {children}
    </LinearGradient>
  );
}
