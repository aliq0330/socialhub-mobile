import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';

import { useGlass, useTheme, withAlpha } from '@/core/theme';

/**
 * Vertical on purpose: a diagonal gradient is cut off by its own box and leaves a hard edge.
 * Two faint colour washes (brass at the top, slate blue at the bottom) behind a screen. Glass only shows its depth when something
 * coloured is behind it; on a flat graphite page it would look like a grey sticker. Not drawn when glass is off.
 */
export function GlassBackdrop() {
  const { colors, isDark } = useTheme();
  const { mode } = useGlass();
  if (mode === 'flat') return null;
  const a = isDark ? 0.2 : 0.14;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={[withAlpha(colors.primary, a), withAlpha(colors.primary, 0)]} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 460 }} />
      <LinearGradient colors={[withAlpha(colors.info, 0), withAlpha(colors.info, a * 0.9)]} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 520 }} />
    </View>
  );
}
