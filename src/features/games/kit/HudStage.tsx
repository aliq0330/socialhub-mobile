import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Avatar, Text } from '@/shared/components';

import { personName } from '../labels';

import { usePicture } from './talk/desk';
import { TimeRing } from './TimeRing';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background, overflow: 'hidden' as const },
  fill: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0 },
  top: { position: 'absolute' as const, left: 0, right: 0, top: 0 },
  bottom: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, alignItems: 'center' as const },
  low: { width: '100%' as const, maxWidth: 560 },
  plate: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, minHeight: 56, marginHorizontal: 12, paddingLeft: 8, paddingRight: 10, borderRadius: 28, borderWidth: 1.5, borderColor: withAlpha(t.colors.text, 0.12), backgroundColor: withAlpha(t.colors.surface, 0.86), width: '94%' as const, maxWidth: 520, alignSelf: 'center' as const },
  words: { flex: 1, minWidth: 0 },
  score: { minWidth: 34, height: 34, borderRadius: 17, paddingHorizontal: 8, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: withAlpha(t.colors.background, 0.55) },
});

/**
 * A 3D picture that fills the whole screen with the match's bars floating on it. `onPads` says how much of the picture the bars cover, so that
 * the scene can keep its table in the free part (`seatCamera.pad`).
 */
export function HudStage({ stage, top, bottom, card, cardLow = false, children, onPads, shade }: { /** The result lies over the lower bar too (a phone on its side has no room above it). */ cardLow?: boolean; stage: ReactNode; top: ReactNode; bottom: ReactNode; /** How high the darkening behind the lower bar goes, when part of that bar belongs to the picture. */ shade?: number; /** The result of a round, over the lower bar: the picture moves up to stay in sight. */ card?: ReactNode; children?: ReactNode; /** `height` = of the whole picture (less than the screen in the fitting room). */ onPads: (top: number, bottom: number, card: number, height: number) => void }) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [pads, setPads] = useState({ top: 0, bottom: 0, card: 0, height: 0 });
  const tell = useRef(onPads);
  tell.current = onPads;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- whether there is a card, not which one
  useEffect(() => { if (pads.top > 0 && pads.height > 0) tell.current(pads.top, pads.bottom, card ? pads.card : 0, pads.height); }, [pads, !card]);
  // Under the name of the person opposite: the two lines lie on the backs of that hand, not on the words.
  usePicture(0, Math.round(pads.top) + 48);
  const set = (key: 'top' | 'bottom' | 'card' | 'height', h: number) => setPads((p) => (Math.abs(p[key] - h) < 1 ? p : { ...p, [key]: h }));
  return (
    <View style={styles.root} onLayout={(e) => set('height', e.nativeEvent.layout.height)}>
      <View style={styles.fill}>{stage}</View>
      <LinearGradient pointerEvents="none" colors={[withAlpha(colors.background, 0.82), withAlpha(colors.background, 0)]} style={[styles.top, { height: pads.top + 26 }]} />
      <LinearGradient pointerEvents="none" colors={[withAlpha(colors.background, 0), withAlpha(colors.background, 0.8)]} style={[styles.bottom, { height: shade ?? pads.bottom + 26 }]} />
      <View style={styles.fill} pointerEvents="box-none">{children}</View>
      <View style={styles.top} pointerEvents="box-none" onLayout={(e) => set('top', e.nativeEvent.layout.height)}>{top}</View>
      <View style={styles.bottom} pointerEvents="box-none" onLayout={(e) => set('bottom', e.nativeEvent.layout.height)}><View style={styles.low} pointerEvents="box-none">{bottom}</View></View>
      {card ? <View style={[styles.bottom, { bottom: cardLow ? 10 : pads.bottom + 8 }]} pointerEvents="box-none" onLayout={(e) => set('card', e.nativeEvent.layout.height + 14)}><View style={[styles.low, { paddingHorizontal: 14 }]} pointerEvents="box-none">{card}</View></View> : null}
    </View>
  );
}

/** One player of a table for two: face, name, what they have, their clock. */
export function PlayerPlate({ id, person, name, line, active, deadline, offset, total, score, token }: {
  id: string; person: Parameters<typeof personName>[0] & { avatarUrl?: string | null } | undefined; name: string; line?: ReactNode; active: boolean; deadline: string | null; offset: number; total: number; score?: string; token?: ReactNode;
}) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={[styles.plate, active ? { borderColor: colors.primary, backgroundColor: withAlpha(colors.surfaceRaised, 0.94) } : null]}>
      <Avatar name={personName(person)} uri={person?.avatarUrl ?? null} userId={id} size={40} />
      <View style={styles.words}>
        <Text variant="bodyStrong" numberOfLines={1}>{name}</Text>
        {typeof line === 'string' ? <Text variant="caption" tone="secondary" numberOfLines={1}>{line}</Text> : line}
      </View>
      {token}
      {score !== undefined ? <View style={styles.score}><Text variant="heading" style={{ fontVariant: ['tabular-nums'] }}>{score}</Text></View> : null}
      {active && deadline ? <TimeRing deadline={deadline} offset={offset} total={total} size={42} /> : null}
    </View>
  );
}
