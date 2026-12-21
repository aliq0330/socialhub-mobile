import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Image, Pressable, View, type DimensionValue, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme, withAlpha } from '@/core/theme';

import { Text } from './Text';

interface ImageTileProps {
  source: ImageSourcePropType;
  height: number;
  width?: DimensionValue;
  title?: string;
  /** Second line, in the lime accent. */
  subtitle?: string;
  /** Small dark pill in the top-left corner. */
  badge?: string;
  radius?: number;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  children?: ReactNode;
}

/** A picture with the name over a dark fade at the bottom. The same in both themes (the picture decides the contrast). */
export function ImageTile({ source, height, width, title, subtitle, badge, radius = 24, onPress, style, accessibilityLabel, children }: ImageTileProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'image'}
      accessibilityLabel={accessibilityLabel ?? title}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [{ height, width, borderRadius: radius, overflow: 'hidden', backgroundColor: colors.surface, opacity: pressed ? 0.9 : 1 }, style]}
    >
      <Image source={source} resizeMode="cover" accessibilityIgnoresInvertColors style={{ position: 'absolute', width: '100%', height: '100%' }} />
      {title ? (
        <LinearGradient colors={[withAlpha(colors.photoShade, 0), withAlpha(colors.photoShade, 0.9)]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 40, paddingHorizontal: 14, paddingBottom: 12 }}>
          <Text variant="bodyStrong" numberOfLines={2} style={{ color: colors.onPhoto, fontSize: 15, fontWeight: '700' }}>
            {title}
          </Text>
          {subtitle ? (
            <Text variant="caption" numberOfLines={2} style={{ color: colors.onPhotoAccent, marginTop: 2, fontWeight: '600' }}>
              {subtitle}
            </Text>
          ) : null}
        </LinearGradient>
      ) : null}
      {badge ? (
        <View style={{ position: 'absolute', left: 10, top: 10, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: withAlpha(colors.photoShade, 0.72) }}>
          <Text variant="captionStrong" style={{ color: colors.onPhoto, fontSize: 11 }}>
            {badge}
          </Text>
        </View>
      ) : null}
      {children}
    </Pressable>
  );
}
