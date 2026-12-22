import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLanguage } from '@/core/i18n';
import { useTheme, withAlpha } from '@/core/theme';

import { Text } from './Text';

export const PROFILE_HERO_HEIGHT = 420;

interface ProfileHeroProps {
  /** The person's name: only the first one is written large behind the avatar. */
  name: string;
  /** Top corners: a handle and settings on my own page, back and more on someone else's. */
  left?: ReactNode;
  right?: ReactNode;
  /** The avatar (see-through), drawn over the name. */
  children?: ReactNode;
}

/** The full-width opening of a profile page: a coloured wall, the first name written large, and the avatar standing in front. */
export function ProfileHero({ name, left, right, children }: ProfileHeroProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const language = useLanguage();
  const word = (name.trim().split(/\s+/)[0] ?? '').toLocaleUpperCase(language);
  const top = Math.max(insets.top, 12);
  return (
    <View style={{ height: PROFILE_HERO_HEIGHT, overflow: 'hidden', backgroundColor: colors.profileStage }}>
      <Text
        variant="display"
        numberOfLines={1}
        adjustsFontSizeToFit
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ position: 'absolute', left: 8, right: 8, top: top + 46, textAlign: 'center', fontSize: 110, lineHeight: 124, letterSpacing: -6, color: colors.profileWord }}
      >
        {word}
      </Text>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 70, bottom: 0 }}>{children}</View>
      <LinearGradient pointerEvents="none" colors={[withAlpha(colors.background, 0), colors.background]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 140 }} />
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 16, top, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View>{left}</View>
        <View>{right}</View>
      </View>
    </View>
  );
}
