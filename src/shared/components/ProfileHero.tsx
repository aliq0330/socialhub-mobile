import { LinearGradient } from 'expo-linear-gradient';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLanguage } from '@/core/i18n';
import { useTheme, withAlpha } from '@/core/theme';

import { Photo } from './Photo';
import { Text } from './Text';

/** Half a small phone, so that the name and the line under it stay above the tab bar; never taller than on a usual phone. */
export function useProfileHeroHeight(): number {
  return Math.round(Math.min(420, Math.max(330, useWindowDimensions().height * 0.5)));
}

/** Two colours of a wall: deep (top and bottom) and bright (behind the heads). */
type Wall = readonly [deep: string, bright: string];
const WallContext = createContext<(wall: Wall | null) => void>(() => undefined);

/** What stands in the hero may paint the wall behind it (two avatars that belong together); null leaves it to the photo. */
export function useHeroWall(wall: Wall | null): void {
  const paint = useContext(WallContext);
  useEffect(() => {
    paint(wall);
    return () => paint(null);
  }, [paint, wall]);
}

interface ProfileHeroProps {
  /** The person's name: only the first one is written large behind the avatar. */
  name: string;
  /** The person's photo: its colours, out of focus, are the wall. Without one the wall is the theme's. */
  photo?: string | null;
  /** Top corners: a handle and settings on my own page, back and more on someone else's. */
  left?: ReactNode;
  right?: ReactNode;
  /** The avatar (see-through), drawn over the name. */
  children?: ReactNode;
}

/** The full-width opening of a profile page: a wall in the colours of the photo, the first name written large, and the avatar standing in front. `ProfileHead` follows it. */
export function ProfileHero({ name, photo, left, right, children }: ProfileHeroProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const height = useProfileHeroHeight();
  const language = useLanguage();
  const [wall, setWall] = useState<Wall | null>(null);
  const word = (name.trim().split(/\s+/)[0] ?? '').toLocaleUpperCase(language);
  const top = Math.max(insets.top, 12);
  // about the size at which the whole name fits (a browser cannot shrink a text by itself; a phone still does)
  const size = Math.min(110, (useWindowDimensions().width - 16) / (0.64 * Math.max(1, word.length) + 0.4 * Math.max(0, word.length - 7)));
  const painted = !!wall || !!photo;
  return (
    <View style={{ height, overflow: 'hidden', backgroundColor: colors.profileStage }}>
      {wall ? (
        <LinearGradient colors={[wall[0], wall[1], wall[0]]} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
      ) : photo ? (
        <>
          {/* larger than the wall: the edge of a blurred picture fades out */}
          <Photo source={{ uri: photo }} blur={45} style={{ position: 'absolute', left: -60, right: -60, top: -60, bottom: -60 }} />
          {/* the wall stays calm and never as bright as a snow picture: the bar of the phone and the name are read on it */}
          <LinearGradient colors={[withAlpha(colors.pairWall.friends[0], 0.72), withAlpha(colors.pairWall.friends[0], 0.18)]} style={StyleSheet.absoluteFill} />
        </>
      ) : null}
      <Text
        variant="display"
        numberOfLines={1}
        adjustsFontSizeToFit
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ position: 'absolute', left: 8, right: 8, top: top + 46, textAlign: 'center', fontSize: size, lineHeight: 124, letterSpacing: -size * 0.055, color: painted ? withAlpha(colors.onPhoto, 0.36) : colors.profileWord }}
      >
        {word}
      </Text>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 70, bottom: 0 }}>
        <WallContext.Provider value={setWall}>{children}</WallContext.Provider>
      </View>
      <LinearGradient pointerEvents="none" colors={[withAlpha(colors.background, 0), colors.background]} locations={[0, 0.94]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 130 }} />
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 16, top, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View>{left}</View>
        <View>{right}</View>
      </View>
    </View>
  );
}
