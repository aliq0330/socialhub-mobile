import { memo, useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Text } from '@/shared/components';

import { RED_PEN } from './Paper';

const AnimatedPath = Animated.createAnimatedComponent(Path);
/** A circle drawn by hand, a little open at its end. */
const CIRCLE = 'M22 14C40 -2 84 0 96 26C108 56 88 92 54 94C22 95 2 72 6 44C9 24 24 9 52 5C64 3.500 76 6 86 13';
const LENGTH = 330;

/** The round's letter in the teacher's red circle. */
export const LetterBadge = memo(function LetterBadge({ letter, size, ink, font, draw }: { letter: string; size: number; ink: string; font: string; draw: boolean }) {
  const t = useSharedValue(draw ? 0 : 1);
  useEffect(() => {
    if (!draw) { t.value = 1; return; }
    t.value = 0;
    t.value = withDelay(120, withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) }));
  }, [letter, draw, t]);
  const stroke = useAnimatedProps(() => ({ strokeDashoffset: LENGTH * (1 - t.value) }));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessible accessibilityLabel={letter}>
      <Text variant="display" style={{ fontFamily: font, fontSize: size * 0.56, lineHeight: size * 0.86, marginTop: size * 0.06, color: ink }}>{letter}</Text>
      <View style={{ position: 'absolute' }} pointerEvents="none">
        <Svg width={size} height={size} viewBox="-2 -4 108 104"><AnimatedPath d={CIRCLE} stroke={RED_PEN} strokeWidth={5} strokeLinecap="round" fill="none" strokeDasharray={[LENGTH]} animatedProps={stroke} /></Svg>
      </View>
    </View>
  );
});

/** The letter wheel: letters rush by, slow down and stop at the round's letter. `length` = how long it turns (ms). */
export function LetterWheel({ letter, letters, length, size, ink, sheet, font }: { letter: string; letters: string; length: number; size: number; ink: string; sheet: string; font: string }) {
  const [strip] = useState(() => {
    const all = [...letters];
    const at = Math.max(0, all.indexOf(letter));
    return Array.from({ length: 24 }, (_, i) => all[(at - 22 + i + all.length * 4) % all.length]!);
  });
  const y = useSharedValue(0);
  useEffect(() => { y.value = withTiming(1, { duration: length, easing: Easing.out(Easing.cubic) }); }, [length, y]);
  const roll = useAnimatedStyle(() => ({ transform: [{ translateY: -y.value * 22 * size }] }));
  return (
    <View style={{ width: size * 1.15, height: size, borderRadius: 18, overflow: 'hidden', backgroundColor: sheet, borderWidth: 4, borderColor: RED_PEN }} accessible accessibilityLabel={letter}>
      <Animated.View style={roll}>
        {strip.map((l, i) => (
          <View key={i} style={{ height: size, marginTop: i === 0 ? -4 : 0, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="display" style={{ fontFamily: font, fontSize: size * 0.62, lineHeight: size * 0.95, marginTop: -size * 0.1, color: ink }}>{l}</Text>
          </View>
        ))}
      </Animated.View>
    </View>
  );
}
