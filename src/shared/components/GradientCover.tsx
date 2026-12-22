import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Image, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/core/theme';
import { withAlpha } from '@/shared/utils/color';

import { Icon, type IconName } from './Icon';

interface GradientCoverProps {
  /** `#RRGGBB` earth tone (from `colors.accents`) the cover is made of. */
  color: string;
  icon?: IconName;
  /** A real picture over the colour (the venue itself); the glyph is then left out. */
  picture?: ImageSourcePropType;
  height?: number;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Earth-tone cover with a large faint glyph and a soft shade at the bottom, used instead of remote images in mock content. */
export function GradientCover({ color, icon, picture, height = 96, children, style }: GradientCoverProps) {
  const { colors } = useTheme();
  return (
    <View style={[{ height, overflow: 'hidden', backgroundColor: color, justifyContent: 'flex-end', padding: 12 }, style]}>
      {picture ? <Image source={picture} resizeMode="cover" accessibilityIgnoresInvertColors style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, width: '100%', height: '100%' }} /> : null}
      <LinearGradient
        colors={[withAlpha('#FFFFFF', 0.1), withAlpha('#000000', 0)]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}
      />
      <LinearGradient
        colors={[withAlpha('#000000', 0), withAlpha('#000000', 0.34)]}
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '70%' }}
      />
      {icon && !picture ? (
        <View style={{ position: 'absolute', right: -6, top: -6, opacity: 0.2 }}>
          <Icon name={icon} size={Math.round(height * 0.95)} color={colors.onAccent} />
        </View>
      ) : null}
      {children}
    </View>
  );
}
