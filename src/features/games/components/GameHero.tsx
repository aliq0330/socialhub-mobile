import { useFonts } from 'expo-font';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Image, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { GAME_FONTS } from '@/core/theme/gameFonts';
import { IconButton, Lettering, Rays, Text } from '@/shared/components';

import { gameLook } from '../games/looks';
import { COVER_ART } from './coverArt';
import { gameTone } from './Covers';

/** The head of a game's own page: its colours with sun rays up to the top of the screen, its large picture, its name in poster letters. */
export function GameHero({ gameId, title, subtitle }: { gameId: string; title: string; subtitle: string }) {
  const t = useT();
  const { colors, layout } = useTheme();
  const insets = useSafeAreaInsets();
  const tone = gameTone(gameId, colors);
  const cover = COVER_ART[gameId];
  const font = gameLook(gameId)?.font;
  const [loaded] = useFonts(font ? { [font]: GAME_FONTS[font] } : {});
  return (
    <LinearGradient colors={[tone.top, tone.bottom]} locations={[0.1, 1]} style={{ marginHorizontal: -layout.screenPadding, paddingTop: insets.top + 6, paddingHorizontal: layout.screenPadding, paddingBottom: 44, alignItems: 'center', overflow: 'hidden' }}>
      <Rays color={colors.onAccent} opacity={0.13} style={{ top: -30, bottom: 90 }} />
      <View style={{ alignSelf: 'stretch', flexDirection: 'row' }}>
        <IconButton icon="chevron-left" label={t('common.shared.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace(ROUTES.games))} />
      </View>
      {cover ? <Image source={cover.picture} accessibilityIgnoresInvertColors style={{ width: 232, height: 232, marginTop: -30, marginBottom: 2 }} /> : <View style={{ height: 80 }} />}
      <Lettering size={Math.round((cover?.size ?? 19) * 1.95)} color={colors.onAccent} edge={tone.edge} font={font && loaded ? font : undefined}>{title}</Lettering>
      <Text variant="bodyStrong" style={{ color: colors.onAccent, textAlign: 'center' }}>{subtitle}</Text>
    </LinearGradient>
  );
}
