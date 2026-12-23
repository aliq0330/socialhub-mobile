import { useEffect, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatNumber, useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Text } from '@/shared/components';

import { ChipCoin } from './ChipCoin';
import { useStakeRank } from './StakeBanner';

const SHOW_MS = 2600;
/** Later than this after the start nobody needs to see it (somebody comes back to a running match). */
const FRESH_MS = 9000;

/** One entry flying from the edge of the table to its middle. */
function Flying({ gameId, rank, from, delay }: { gameId: string; rank: number; from: { x: number; y: number }; delay: number }) {
  const p = useSharedValue(0);
  useEffect(() => { p.value = withDelay(delay, withTiming(1, { duration: 560, easing: Easing.out(Easing.cubic) })); }, [p, delay]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, p.value * 4),
    transform: [{ translateX: from.x * (1 - p.value) }, { translateY: from.y * (1 - p.value) - Math.sin(p.value * Math.PI) * 26 }, { rotate: `${(1 - p.value) * 220}deg` }],
  }));
  return <Animated.View style={[{ position: 'absolute' }, style]}><ChipCoin gameId={gameId} size={58} rank={rank} /></Animated.View>;
}

/**
 * The first moment of a match at a chip table: everybody's entry flies into the middle, the pot is read out, and the game has the screen again.
 * Never takes a touch. Shown once for each match, and only at its start.
 */
export function StakeIntro({ gameId, matchId, stake, players, startedAt, offset }: { gameId: string; matchId: string; stake: number; players: number; startedAt: string; offset: number }) {
  const [shown, setShown] = useState<string | null>(null);
  const [fresh] = useState(() => Date.now() - offset - Date.parse(startedAt) < FRESH_MS);
  useEffect(() => {
    if (stake <= 0 || !fresh) return;
    const id = setTimeout(() => setShown(matchId), SHOW_MS);
    return () => clearTimeout(id);
  }, [stake, fresh, matchId]);
  if (stake <= 0 || !fresh || shown === matchId) return null;
  return <Pot gameId={gameId} stake={stake} players={players} />;
}

function Pot({ gameId, stake, players }: { gameId: string; stake: number; players: number }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduce = useReducedMotion();
  const rank = useStakeRank(gameId, stake);
  const n = Math.min(players, 6);
  const reach = Math.min(width, height) * 0.46;
  return (
    <Animated.View exiting={reduce ? undefined : FadeOut.duration(220)} pointerEvents="none" accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 0, right: 0, top: insets.top + height * 0.24, alignItems: 'center' }}>
      <View style={{ height: 64, width: 64, alignItems: 'center', justifyContent: 'center', zIndex: 1 }}>
        {Array.from({ length: n }, (_, i) => {
          const a = Math.PI / 2 + (i / n) * Math.PI * 2;
          return reduce ? <View key={i} style={{ position: 'absolute', top: -i * 5 }}><ChipCoin gameId={gameId} size={58} rank={rank} /></View>
            : <Flying key={i} gameId={gameId} rank={rank} delay={i * 110} from={{ x: Math.cos(a) * reach, y: Math.sin(a) * reach }} />;
        })}
      </View>
      <Animated.View entering={reduce ? undefined : ZoomIn.delay(n * 110 + 260).springify().damping(13)} style={{ marginTop: 10, paddingVertical: 10, paddingHorizontal: 20, borderRadius: radius.xl, backgroundColor: colors.lobby, borderWidth: 2, borderColor: colors.onLobby, alignItems: 'center' }}>
        <Text variant="heading" style={{ color: colors.onLobby }}>{t('chips.play.pot', { n: formatNumber(stake * players) })}</Text>
        <Text variant="caption" style={{ color: colors.onLobbyDim }}>{t('chips.play.entry', { n: formatNumber(stake) })}</Text>
      </Animated.View>
    </Animated.View>
  );
}
