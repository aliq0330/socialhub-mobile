import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Avatar, Icon, Text } from '@/shared/components';

import { PARTY_SEATS, seatRow, type RoomSeats, type SeatView } from '../engine/seats';

const GAP = 7;
const MOST = 46;
const RING = 3;

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, justifyContent: 'center' as const, alignItems: 'flex-start' as const, gap: GAP },
  seat: { alignItems: 'center' as const, gap: 2 },
  well: { alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.pad.body, borderWidth: 1.3, borderColor: t.colors.pad.hair },
  empty: { borderWidth: 1.5, borderStyle: 'dashed' as const, borderColor: t.colors.pad.dim },
  ring: { position: 'absolute' as const, borderWidth: RING, borderColor: t.colors.success },
  mark: { position: 'absolute' as const, right: -3, bottom: -3, width: 18, height: 18, borderRadius: 9, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 1.5, borderColor: t.colors.pad.edge },
  star: { backgroundColor: t.colors.pad.lime },
  shut: { backgroundColor: t.colors.danger },
  name: { color: t.colors.pad.ink, fontSize: 10, lineHeight: 13, fontWeight: '600' as const, textAlign: 'center' as const, textShadowColor: t.colors.pad.shade, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 },
  quiet: { opacity: 0.45 },
  hands: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 1, backgroundColor: t.colors.pad.lime },
  many: { color: t.colors.pad.limeInk, fontSize: 12, lineHeight: 15 },
});

/** The ring of whoever is talking: it breathes, so one finds the voice at a glance. */
function Talking({ size }: { size: number }) {
  const styles = useStyles(createStyles);
  const still = useReducedMotion();
  const wave = useSharedValue(0);
  useEffect(() => {
    if (!still) wave.value = withRepeat(withTiming(1, { duration: 480 }), -1, true);
  }, [still, wave]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: 1 + wave.value * 0.09 }], opacity: 1 - wave.value * 0.35 }));
  return <Animated.View pointerEvents="none" style={[styles.ring, { left: -RING, top: -RING, width: size + RING * 2, height: size + RING * 2, borderRadius: size / 2 + RING }, style]} />;
}

interface Props {
  seats: RoomSeats;
  /** Width the row may take. */
  width: number;
  /** Names under the faces (upright; sideways there is no height for them). */
  names: boolean;
  speaking: ReadonlySet<string>;
  /** Who keeps order sees how many want to talk. */
  hands: number | null;
  onSeat: (seat: SeatView) => void;
  onHands: () => void;
}

/**
 * The talking seats at the top of a venue: a star for the owner, a plus where one may sit down, a lock where nobody may. They are not the chairs of the
 * room: whoever has one still walks and dances.
 */
export function SeatBar({ seats, width, names, speaking, hands, onSeat, onHands }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const row = seatRow(seats);
  const places = row.length + (hands ? 1 : 0);
  const size = Math.max(26, Math.min(names ? MOST : 38, Math.floor((width - GAP * (places - 1)) / Math.max(1, places))));
  return (
    <View style={styles.row} accessibilityRole="list" accessibilityLabel={t('multiplayer.seats.title')}>
      {row.map((s) => {
        const who = s.state === 'taken' ? s.who : null;
        const talks = !!who && speaking.has(who.id);
        const silent = seats.hush || (seats.ceremony && s.n > PARTY_SEATS);
        const label = who
          ? t(who.muted ? 'multiplayer.seats.takenMuted' : 'multiplayer.seats.taken', { n: s.n, name: who.name })
          : t(s.state === 'locked' ? 'multiplayer.seats.locked' : 'multiplayer.seats.free', { n: s.n });
        return (
          <Pressable key={s.n} onPress={() => onSeat(s)} hitSlop={{ top: 6, bottom: 4, left: 3, right: 3 }} accessibilityRole="button" accessibilityLabel={talks ? `${label}, ${t('voice.chat.talking')}` : label} style={({ pressed }) => [styles.seat, { width: size }, pressed && { opacity: 0.75 }]}>
            <View style={{ width: size, height: size }}>
              {who ? (
                <View style={silent && styles.quiet}><Avatar name={who.name} userId={who.id} uri={who.avatarUrl} size={size} frame={null} /></View>
              ) : (
                <View style={[styles.well, { width: size, height: size, borderRadius: size / 2 }, s.state === 'free' && styles.empty]}>
                  <Icon name={s.state === 'locked' ? 'lock' : 'plus'} size={Math.round(size * 0.42)} color={s.state === 'locked' ? colors.pad.dim : colors.pad.ink} />
                </View>
              )}
              {talks ? <Talking size={size} /> : null}
              {who?.muted || (who && silent) ? (
                <View style={[styles.mark, styles.shut]}><Icon name="mic-off" size={10} color={colors.onPhoto} /></View>
              ) : s.state === 'taken' && s.host ? (
                <View style={[styles.mark, styles.star]}><Icon name="star" size={10} color={colors.pad.limeInk} filled /></View>
              ) : null}
            </View>
            {names && who ? <Text variant="caption" numberOfLines={1} style={[styles.name, { width: size + GAP }]}>{who.name.split(/\s+/)[0]}</Text> : null}
          </Pressable>
        );
      })}
      {hands ? (
        <Pressable onPress={onHands} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('multiplayer.seats.hands', { count: hands })} style={({ pressed }) => [styles.hands, { width: size, height: size, borderRadius: size / 2 }, pressed && { opacity: 0.75 }]}>
          <Icon name="hand" size={Math.round(size * 0.44)} color={colors.pad.limeInk} />
          <Text variant="captionStrong" style={styles.many}>{hands}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
