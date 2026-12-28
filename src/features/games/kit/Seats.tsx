import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Avatar, Text } from '@/shared/components';

import type { Person } from '../engine/types';
import { personName } from '../labels';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, gap: 8, paddingHorizontal: 12 },
  seat: { flex: 1, minWidth: 0, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, padding: 8, borderRadius: t.radius.lg, borderWidth: 1.5, borderColor: 'transparent', backgroundColor: withAlpha(t.colors.surface, 0.9) },
  column: { gap: 4, paddingHorizontal: 10 },
  flat: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto' as const, gap: 7, paddingVertical: 3, paddingHorizontal: 6, borderRadius: t.radius.md },
  tall: { flexDirection: 'column' as const, gap: 3, paddingHorizontal: 4 },
  words: { flex: 1, minWidth: 0 },
  wordsTall: { alignItems: 'center' as const, maxWidth: '100%' as const },
  halo: { position: 'absolute' as const, left: -1.5, right: -1.5, top: -1.5, bottom: -1.5, borderRadius: t.radius.lg, borderWidth: 2 },
});

export interface SeatInfo {
  person: Person;
  /** The player's colour in the game. */
  color: string;
  line: string;
  score?: string;
  active?: boolean;
  out?: boolean;
}

function Seat({ info, me, tall, flat, motion }: { info: SeatInfo; me: string | null; tall: boolean; flat: boolean; motion: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const pulse = useSharedValue(1);
  useEffect(() => {
    cancelAnimation(pulse);
    pulse.value = 1;
    if (info.active && motion) pulse.value = withRepeat(withSequence(withTiming(0.35, { duration: 700 }), withTiming(1, { duration: 700 })), -1);
    return () => cancelAnimation(pulse);
  }, [info.active, motion, pulse]);
  const halo = useAnimatedStyle(() => ({ opacity: pulse.value }));
  // Whose turn it is stands out: a bigger face in a disc of the player's colour that breathes.
  const grow = useAnimatedStyle(() => ({ transform: [{ scale: info.active ? 1.2 - pulse.value * 0.06 : 1 }] }));
  const name = info.person.id === me ? t('games.results.you') : personName(info.person);
  return (
    <View style={[styles.seat, tall ? styles.tall : null, flat ? styles.flat : null, { opacity: info.out ? 0.45 : 1 }]} accessible accessibilityLabel={`${name}, ${info.line}${info.score ? `, ${info.score}` : ''}`} accessibilityState={{ selected: info.active === true }}>
      {info.active ? <Animated.View style={[styles.halo, { borderColor: info.color }, halo]} pointerEvents="none" /> : null}
      <Animated.View style={[{ borderRadius: 99, borderWidth: 2.5, borderColor: info.color, padding: 1.5 }, info.active ? { backgroundColor: info.color, shadowColor: info.color, shadowOpacity: 0.9, shadowRadius: 10, shadowOffset: { width: 0, height: 0 } } : null, grow]}>
        <Avatar name={personName(info.person)} uri={info.person.avatarUrl} userId={info.person.id} size={flat ? 24 : tall ? 28 : 32} snug />
      </Animated.View>
      <View style={tall ? styles.wordsTall : styles.words}>
        <Text variant="captionStrong" numberOfLines={1}>{name}</Text>
        <Text variant="caption" tone="secondary" numberOfLines={1} style={{ fontSize: 11 }}>{info.line}</Text>
      </View>
      {info.score ? <Text variant="heading" style={{ color: colors.text, fontVariant: ['tabular-nums'] }}>{info.score}</Text> : null}
    </View>
  );
}

/** Everyone at the table with their colour; whose turn it is glows. Two people sit side by side in full, more get small upright cards. `side`: one below the other, in the column beside the picture. */
export function Seats({ seats, me, motion, side = false }: { side?: boolean; seats: readonly SeatInfo[]; me: string | null; motion: boolean }) {
  const styles = useStyles(createStyles);
  return <View style={side ? styles.column : styles.row}>{seats.map((s) => <Seat key={s.person.id} info={s} me={me} tall={!side && seats.length > 2} flat={side} motion={motion} />)}</View>;
}
