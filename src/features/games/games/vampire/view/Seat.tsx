import { memo, useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useTheme, withAlpha } from '@/core/theme';
import { Avatar, Icon, Text } from '@/shared/components';

import { Pop } from '../../../kit/Pop';
import type { Role } from '../engine/engine';
import { roleColor } from './RoleCard';

/** What people say: dark ink on parchment, by day and by night. */
export const BUBBLE = { paper: '#FFF7EA', ink: '#2A1747' } as const;

const FANGS = 'M4 8Q25 -2 46 8L42 14L38 30L32 15H18L12 30L8 14Z';
export const Fangs = ({ size, color }: { size: number; color: string }) => <Svg width={size} height={size * 0.62} viewBox="0 0 50 31"><Path d={FANGS} fill={color} /></Svg>;

interface Props {
  x: number; y: number; size: number; id: string; name: string; uri: string | null; line: string; dead: boolean; me: boolean;
  /** Can be pointed at now. */ live: boolean; chosen: boolean; role: Role | null; seen: boolean | null; votes: number; picks: number; ready: boolean; speaking: boolean; motion: boolean; onPress(id: string): void;
}

/** One villager on the square: face, name, and everything the viewer knows about them. */
export const Seat = memo(function Seat({ x, y, size, id, name, uri, line, dead, me, live, chosen, role, seen, votes, picks, ready, speaking, motion, onPress }: Props) {
  const { colors, radius } = useTheme();
  const pulse = useSharedValue(1);
  useEffect(() => {
    cancelAnimation(pulse);
    pulse.value = 1;
    if ((chosen || speaking) && motion) pulse.value = withRepeat(withSequence(withTiming(1.12, { duration: 480 }), withTiming(1, { duration: 480 })), -1);
    return () => cancelAnimation(pulse);
  }, [chosen, speaking, motion, pulse]);
  const halo = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  const ring = role ? roleColor(role) : seen === true ? colors.danger : seen === false ? colors.success : me ? colors.primary : null;
  const wide = size + 34;
  return (
    <Pressable accessibilityRole={live ? 'button' : undefined} accessibilityLabel={line ? `${name}, ${line}` : name} accessibilityState={{ selected: chosen, disabled: !live }} disabled={!live} onPress={() => onPress(id)} hitSlop={4} style={{ position: 'absolute', left: x - wide / 2, top: y - size / 2, width: wide, alignItems: 'center' }}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        {chosen || speaking ? <Animated.View style={[{ position: 'absolute', width: size + 10, height: size + 10, borderRadius: size, borderWidth: 3.5, borderColor: chosen ? colors.danger : colors.warning }, halo]} /> : null}
        <View style={{ borderRadius: size, borderWidth: 3, borderColor: ring ?? withAlpha(colors.text, live ? 0.75 : 0.25), opacity: dead ? 0.4 : 1, backgroundColor: colors.surface }}>
          <Avatar name={name} uri={uri} userId={id} size={size - 6} snug />
        </View>
        {dead ? <View style={{ position: 'absolute', transform: [{ rotate: '-12deg' }] }}><Icon name="close" size={size * 0.95} color={colors.danger} /></View> : null}
        {role === 'vampire' && !dead ? <View style={{ position: 'absolute', bottom: -7, backgroundColor: colors.background, borderRadius: 8, paddingHorizontal: 4, paddingVertical: 2 }}><Fangs size={19} color="#FFFFFF" /></View> : null}
        {seen !== null && !dead ? <View style={{ position: 'absolute', left: -7, top: -4, width: 23, height: 23, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: seen ? colors.danger : colors.success }}><Icon name="eye" size={15} color={colors.background} /></View> : null}
        {ready && !dead ? <View style={{ position: 'absolute', right: -5, bottom: -3, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.success }}><Icon name="check" size={14} color={colors.background} /></View> : null}
        {votes > 0 ? <Pop k={votes} still={!motion} style={{ position: 'absolute', right: -10, top: -8 }}><View style={{ minWidth: 28, height: 28, borderRadius: 14, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, borderWidth: 2, borderColor: colors.background }}><Text variant="bodyStrong" style={{ color: colors.onPrimary, fontSize: 16, lineHeight: 20 }}>{votes}</Text></View></Pop> : null}
        {picks > 0 ? <Pop k={picks} still={!motion} style={{ position: 'absolute', right: -8, top: -6 }}><View style={{ backgroundColor: colors.danger, borderRadius: 10, padding: 5 }}><Fangs size={18} color="#FFFFFF" /></View></Pop> : null}
      </View>
      <View style={{ marginTop: 4, maxWidth: wide, paddingHorizontal: 7, paddingVertical: 1, borderRadius: radius.sm, backgroundColor: withAlpha(colors.background, 0.78), alignItems: 'center' }}>
        <Text variant="captionStrong" numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: colors.text }}>{name}</Text>
        {line ? <Text variant="caption" numberOfLines={1} style={{ fontSize: 11, lineHeight: 14, color: role ? colors.warning : colors.textSecondary }}>{line}</Text> : null}
      </View>
    </Pressable>
  );
});
