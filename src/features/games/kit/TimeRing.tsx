import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Text } from '@/shared/components';

import { msLeft } from '../engine/sync';
import { useCountdown } from '../hooks/useGameRoom';

const Arc = Animated.createAnimatedComponent(Circle);

/** The clock of a phase: a ring that empties smoothly, with the seconds in the middle. Turns red (and ticks) at the end. */
export function TimeRing({ deadline, offset, total, size = 46, color, track, ink, bare }: { /** Only the ring, round a face. */ bare?: boolean; deadline: string | null; offset: number; /** Full length of the phase, seconds. */ total: number; size?: number; color?: string; track?: string; ink?: string }) {
  const t = useT();
  const { colors } = useTheme();
  const left = useCountdown(deadline, offset);
  const p = useSharedValue(1);
  const r = size / 2 - 3;
  const around = 2 * Math.PI * r;
  useEffect(() => {
    const ms = msLeft(deadline, offset, Date.now());
    cancelAnimation(p);
    if (ms === null) return;
    p.value = Math.min(1, ms / (total * 1000));
    p.value = withTiming(0, { duration: ms, easing: Easing.linear });
  }, [deadline, offset, total, p]);
  const arc = useAnimatedProps(() => ({ strokeDashoffset: around * (1 - p.value) }));
  if (left === null) return null;
  const secs = Math.ceil(left / 1000);
  const late = secs <= 5;
  const main = late ? colors.danger : (color ?? colors.primary);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="timer" accessibilityLabel={t('games.play.timeLeft', { count: secs })}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        {bare ? null : <Circle cx={size / 2} cy={size / 2} r={r} stroke={track ?? colors.border} strokeWidth={4} fill="none" />}
        <Arc cx={size / 2} cy={size / 2} r={r} stroke={main} strokeWidth={bare ? 3 : 4} strokeLinecap="round" fill="none" strokeDasharray={`${around} ${around}`} animatedProps={arc} />
      </Svg>
      {bare ? null : <Text variant="bodyStrong" style={{ color: late ? colors.danger : (ink ?? colors.text), fontVariant: ['tabular-nums'] }}>{secs}</Text>}
    </View>
  );
}
