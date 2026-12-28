import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { useTheme, withAlpha } from '@/core/theme';
import { Avatar, Icon, Text } from '@/shared/components';

import type { Person } from '../../engine/types';
import { personName } from '../../labels';
import { CARD_RATIO, CardBack, type BackStyle } from './CardFace';

/** Someone at a card table: face, name, what counts now, and the backs of the cards in their hand. */
export function Chair({ x, y, wide = 104, person, name, line, active, out, cards, back = 'royal', drawBack, motion, badge, mark, flip, ring }: {
  x: number; y: number; wide?: number; person: Person | undefined; name: string; line: string; active: boolean; out: boolean; cards: number; back?: BackStyle; /** The back of a game with its own pack. */ drawBack?(width: number): ReactNode; motion: boolean;
  /** Colour of the ring around whose turn it is. */ ring?: string;
  /** Small number on the face (tricks, cards won). */ badge?: string; mark?: ReactNode;
  /** Cards to the left of the face (chairs at the right edge). */ flip?: boolean;
}) {
  const { colors, radius } = useTheme();
  const pulse = useSharedValue(1);
  useEffect(() => {
    cancelAnimation(pulse);
    pulse.value = 1;
    if (active && motion) pulse.value = withRepeat(withSequence(withTiming(1.14, { duration: 620 }), withTiming(1, { duration: 620 })), -1);
    return () => cancelAnimation(pulse);
  }, [active, motion, pulse]);
  const halo = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  const cw = 19;
  const shown = Math.min(cards, 13);
  const step = shown > 1 ? Math.min(9, 46 / (shown - 1)) : 0;
  return (
    <View style={{ position: 'absolute', left: x - wide / 2, top: y - 26, width: wide, alignItems: 'center', opacity: out ? 0.55 : 1 }} pointerEvents="box-none" accessible accessibilityLabel={`${name}, ${line}`} accessibilityState={{ selected: active }}>
      <View style={{ height: 52, alignItems: 'center', justifyContent: 'center' }}>
        {active ? <Animated.View style={[{ position: 'absolute', width: 54, height: 54, borderRadius: 27, borderWidth: 3, borderColor: ring ?? colors.primary }, halo]} /> : null}
        {shown > 0 ? (
          <View style={{ position: 'absolute', ...(flip ? { right: 30 } : { left: 30 }), top: 14, flexDirection: 'row' }} pointerEvents="none">
            {Array.from({ length: shown }, (_, i) => (
              <View key={i} style={{ width: i === shown - 1 ? cw : step, height: cw * CARD_RATIO, transform: [{ rotate: `${(i - (shown - 1) / 2) * 3}deg` }] }}>{drawBack ? drawBack(cw) : <CardBack width={cw} back={back} />}</View>
            ))}
          </View>
        ) : null}
        {person ? <Avatar name={personName(person)} uri={person.avatarUrl} userId={person.id} size={44} snug /> : (
          <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceRaised, borderWidth: 1.5, borderColor: colors.border }}><Icon name="hardware-chip-outline" size={24} color={colors.primaryInk} /></View>
        )}
        {badge ? <View style={{ position: 'absolute', ...(flip ? { right: -10 } : { left: -10 }), bottom: -2, minWidth: 23, height: 23, borderRadius: 12, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary }}><Text style={{ fontSize: 13, lineHeight: 17, fontWeight: '800', color: colors.onPrimary, fontVariant: ['tabular-nums'] }}>{badge}</Text></View> : null}
      </View>
      <View style={{ maxWidth: wide, marginTop: 3, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.md, backgroundColor: withAlpha(colors.background, 0.72), alignItems: 'center' }}>
        <Text variant="captionStrong" numberOfLines={1} style={{ fontSize: 12, lineHeight: 16 }}>{name}</Text>
        <Text variant="caption" tone="secondary" numberOfLines={1} style={{ fontSize: 11, lineHeight: 14 }}>{line}</Text>
      </View>
      {mark}
    </View>
  );
}
