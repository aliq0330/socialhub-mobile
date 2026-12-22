import { LinearGradient } from 'expo-linear-gradient';
import { memo, useEffect, useId, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, RadialGradient, Rect, Stop } from 'react-native-svg';

import { withAlpha } from '@/core/theme';
import type { Rarity } from '@/features/rewards/public';

import { RARITY_INK, tileGround } from './SkinArt';

/** The light behind and under the thing on show, in the colour of its rarity. */
const Light = memo(function Light({ rarity }: { rarity: Rarity }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [a] = RARITY_INK[rarity];
  const power = { common: 0.22, rare: 0.34, epic: 0.42, legendary: 0.5 }[rarity];
  return (
    <Svg pointerEvents="none" width="100%" height="100%" viewBox="0 0 120 90" preserveAspectRatio="none" style={{ position: 'absolute', left: 0, top: 0 }}>
      <Defs>
        <RadialGradient id={`${id}b`} cx="60" cy="38" r="58" gradientUnits="userSpaceOnUse"><Stop offset="0" stopColor={a} stopOpacity={power} /><Stop offset="1" stopColor={a} stopOpacity={0} /></RadialGradient>
        <RadialGradient id={`${id}f`} cx="0.5" cy="0.5" r="0.5"><Stop offset="0" stopColor={a} stopOpacity={power * 0.9} /><Stop offset="0.6" stopColor={a} stopOpacity={power * 0.25} /><Stop offset="1" stopColor={a} stopOpacity={0} /></RadialGradient>
      </Defs>
      <Rect width={120} height={90} fill={`url(#${id}b)`} />
      <Ellipse cx={60} cy={80} rx={54} ry={12} fill={`url(#${id}f)`} />
    </Svg>
  );
});

/** A streak of light that runs over the picture every few seconds. Stands still with "reduce motion". */
function Sheen({ width, height }: { width: number; height: number }) {
  const reduce = useReducedMotion();
  const at = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    at.value = 0;
    at.value = withRepeat(withDelay(2600, withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) })), -1);
    return () => cancelAnimation(at);
  }, [at, reduce]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: -width * 0.6 + at.value * width * 1.9 }, { rotate: '18deg' }] }));
  if (reduce) return null;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: -height * 0.3, width: width * 0.28, height: height * 1.6 }, style]}>
      <LinearGradient colors={['#FFFFFF00', '#FFFFFF38', '#FFFFFF00']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
    </Animated.View>
  );
}

/**
 * The small lit stage every thing in the stores stands on: dark, with the light and the rim of its rarity. `sheen` = the running light, for
 * one large picture at a time (never for a whole shelf).
 */
export function Studio({ rarity, width, height, radius, sheen = false, dim = false, style, children }: { rarity: Rarity; width: number; height: number; radius: number; sheen?: boolean; dim?: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const [a, b] = RARITY_INK[rarity];
  const strong = rarity === 'legendary' || rarity === 'epic';
  const rim = strong ? 2 : 1.5;
  return (
    <LinearGradient colors={strong ? [a, b, withAlpha(a, 0.35), a] : [withAlpha(a, 0.75), withAlpha(b, 0.5)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[{ width, height, borderRadius: radius, padding: rim }, style]}>
      <LinearGradient colors={tileGround(rarity)} style={{ flex: 1, borderRadius: Math.max(0, radius - rim), overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
        <Light rarity={rarity} />
        <View style={{ opacity: dim ? 0.55 : 1 }}>{children}</View>
        <LinearGradient pointerEvents="none" colors={['#FFFFFF22', '#FFFFFF00']} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: Math.min(26, height * 0.2) }} />
        {sheen ? <Sheen width={width} height={height} /> : null}
      </LinearGradient>
    </LinearGradient>
  );
}
