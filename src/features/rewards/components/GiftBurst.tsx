import { useEffect } from 'react';
import { View, useWindowDimensions } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { useTDynamic } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Confetti, Lettering, Rays, Text } from '@/shared/components';

import { giftArt } from './giftArt';

export interface GiftMoment {
  giftId: string;
  /** The server's key: pop, float, sparkle, burst, rain, fly. */
  animation: string;
  message: string;
}

const HOLD_MS = 2400;

/** A gift that was just given or opened fills the screen for a moment: large picture, rays, and what its animation key says. Touches go through. */
export function GiftBurst({ moment, onDone }: { moment: GiftMoment; onDone: () => void }) {
  const td = useTDynamic();
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const { height } = useWindowDimensions();
  const show = useSharedValue(reduce ? 1 : 0);
  const lift = useSharedValue(0);
  useEffect(() => {
    const out = withDelay(HOLD_MS, withTiming(0, { duration: reduce ? 1 : 260 }, (done) => { if (done) runOnJS(onDone)(); }));
    show.value = reduce ? out : withSequence(withSpring(1, { damping: 10, stiffness: 160 }), out);
    if (reduce) return;
    if (moment.animation === 'fly') lift.value = withDelay(900, withTiming(-height, { duration: 1300, easing: Easing.in(Easing.quad) }));
    if (moment.animation === 'float') lift.value = withTiming(-60, { duration: HOLD_MS, easing: Easing.out(Easing.quad) });
  }, [show, lift, moment, reduce, height, onDone]);
  const veil = useAnimatedStyle(() => ({ opacity: Math.min(1, show.value) }));
  const picture = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }, { scale: 0.4 + show.value * 0.6 }] }));
  const rain = moment.animation === 'rain';
  return (
    <Animated.View pointerEvents="none" accessibilityLiveRegion="polite" style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, veil]}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: colors.quickMatch.edge, opacity: 0.88 }} />
      <Rays color={colors.onAccent} opacity={0.16} />
      {moment.animation === 'pop' || moment.animation === 'float' ? null : <Confetti colors={[colors.primary, colors.medals[0].top, colors.badge, colors.accents[1], colors.accents[2], colors.onAccent]} picture={rain ? giftArt(moment.giftId) : undefined} />}
      <Animated.Image source={giftArt(moment.giftId)} accessibilityIgnoresInvertColors style={[{ width: 250, height: 250 }, picture]} />
      <Lettering size={36} color={colors.medals[0].top} edge={colors.quickMatch.edge}>{td(`rewards.gifts.animation.${moment.animation}`, td('rewards.gifts.animation.default'))}</Lettering>
      <Text variant="bodyStrong" style={{ color: colors.onAccent, textAlign: 'center', paddingHorizontal: 24, marginTop: 6 }}>{moment.message}</Text>
    </Animated.View>
  );
}
