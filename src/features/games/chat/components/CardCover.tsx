import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Image } from 'react-native';

import { useTheme } from '@/core/theme';
import { Rays } from '@/shared/components';

import { gameTone } from '../../components/Covers';
import { COVER_ART } from '../../components/coverArt';

/** The game's picture on its own colours with a soft light behind it. */
export function CardCover({ gameId, height, children }: { gameId: string; height: number; children?: ReactNode }) {
  const { colors } = useTheme();
  const tone = gameTone(gameId, colors);
  const cover = COVER_ART[gameId];
  return (
    <LinearGradient colors={[tone.top, tone.bottom]} style={{ height, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <Rays color={colors.onAccent} opacity={0.26} fade />
      {cover ? <Image source={cover.picture} accessibilityIgnoresInvertColors style={{ width: height - 6, height: height - 6 }} /> : null}
      {children}
    </LinearGradient>
  );
}
