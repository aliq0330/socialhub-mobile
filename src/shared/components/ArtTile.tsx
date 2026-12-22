import { LinearGradient } from 'expo-linear-gradient';
import { Image, Pressable, View } from 'react-native';

import { ART, type ArtName } from '@/core/art';
import { useTheme, withAlpha } from '@/core/theme';

import { Text } from './Text';

/** A thick coloured square with a 3D picture standing out of it and its name below: a way to something you win or give. `count` is what waits there. Four fit in a row. */
export function ArtTile({ art, tone, label, count, onPress }: { art: ArtName; tone: string; label: string; count?: number; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={count ? `${label}, ${count}` : label}
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, minWidth: 0, alignItems: 'center', gap: 6, transform: pressed ? [{ translateY: 2 }] : [] })}
    >
      <View style={{ width: 68, height: 72, justifyContent: 'flex-end' }}>
        <View style={{ height: 62, borderRadius: 22, overflow: 'hidden', backgroundColor: tone, borderBottomWidth: 5, borderBottomColor: colors.buttonEdge }}>
          <LinearGradient pointerEvents="none" colors={[colors.shine, withAlpha(colors.onAccent, 0)]} style={{ height: 30 }} />
        </View>
        <Image source={ART[art]} accessibilityIgnoresInvertColors style={{ position: 'absolute', left: 0, top: -2, width: 68, height: 68 }} />
        {count ? (
          <View style={{ position: 'absolute', right: -4, top: 0, minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.badge }}>
            <Text variant="captionStrong" style={{ color: colors.onAccent, fontSize: 12, lineHeight: 16, fontWeight: '800' }}>{count > 9 ? '9+' : count}</Text>
          </View>
        ) : null}
      </View>
      <Text variant="captionStrong" numberOfLines={1} adjustsFontSizeToFit>{label}</Text>
    </Pressable>
  );
}
