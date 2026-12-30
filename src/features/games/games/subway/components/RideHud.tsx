import { memo } from 'react';
import { View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { displayText, useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Icon, Text } from '@/shared/components';

import { Pop } from '../../../kit/Pop';
import { TURBO_COST } from '../engine/sim';
import { useHudPart } from '../hud';
import { CUE_LABEL } from '../labels';

const createStyles = (t: Theme) => ({
  middle: { alignItems: 'center' as const, gap: 1 },
  time: { color: t.colors.onHud, fontSize: 34, lineHeight: 38, ...displayText(t), fontVariant: ['tabular-nums' as const], textShadowColor: t.colors.hud, textShadowRadius: 8 },
  small: { color: t.colors.onHud, fontWeight: '700' as const, fontVariant: ['tabular-nums' as const], textShadowColor: t.colors.hud, textShadowRadius: 6 },
  hearts: { flexDirection: 'row' as const, gap: 3 },
  beads: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 5 },
  bead: { width: 14, height: 14, borderRadius: 7, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.info },
  beadEye: { width: 6, height: 6, borderRadius: 3, backgroundColor: t.colors.background },
  way: { height: 6, borderRadius: 3, backgroundColor: t.colors.hudLine },
  wayDone: { height: 6, borderRadius: 3, backgroundColor: t.colors.primary },
  wayMe: { position: 'absolute' as const, top: -4, width: 14, height: 14, marginLeft: -7, borderRadius: 7, backgroundColor: t.colors.primary, borderWidth: 2, borderColor: t.colors.onHud },
  wayRival: { position: 'absolute' as const, top: -2, width: 10, height: 10, marginLeft: -5, borderRadius: 5, backgroundColor: t.colors.danger, borderWidth: 1.5, borderColor: t.colors.onHud },
  meter: { height: 10, borderRadius: 5, backgroundColor: t.colors.hudSoft, borderWidth: 1, borderColor: t.colors.hudLine, overflow: 'hidden' as const },
  meterFill: { position: 'absolute' as const, left: 0, top: 0, bottom: 0, borderRadius: 5 },
  meterMark: { position: 'absolute' as const, top: 0, bottom: 0, width: 1.5, backgroundColor: t.colors.hudLine },
  cue: { paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.sm, borderRadius: t.radius.pill, backgroundColor: t.colors.hud },
  cueText: { color: t.colors.warning, fontSize: 22, lineHeight: 28, ...displayText(t) },
  cueSmall: { fontSize: 18, lineHeight: 23 },
  count: { color: t.colors.onHud, fontSize: 132, lineHeight: 144, paddingHorizontal: 24, ...displayText(t), textShadowColor: withAlpha(t.colors.primary, 0.8), textShadowRadius: 26 },
  go: { color: t.colors.primary, fontSize: 92, lineHeight: 104 },
});

/** Clock and speed. */
export const RideClock = memo(function RideClock() {
  const t = useT();
  const styles = useStyles(createStyles);
  const f = useHudPart((x) => ({ time: Math.floor(x.time * 10) / 10, kmh: Math.round(x.kmh / 5) * 5, streak: x.streak >= 5 ? x.streak : 0 }));
  return (
    <View style={styles.middle} pointerEvents="none">
      <Text style={styles.time}>{formatNumber(f.time, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</Text>
      <Text variant="caption" style={styles.small}>{t('games.solo.subway.hud.speed', { speed: formatNumber(f.kmh) })}{f.streak ? ` · ${t('games.solo.subway.hud.streak', { count: f.streak })}` : ''}</Text>
    </View>
  );
});

/** Lives (alone) and the beads collected. */
export const RideLives = memo(function RideLives() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const { lives, sparks } = useHudPart((x) => ({ lives: x.lives, sparks: x.sparks }));
  return (
    <View style={{ gap: 6 }} pointerEvents="none">
      {lives === null ? null : (
        <View style={styles.hearts} accessible accessibilityLabel={t('games.solo.subway.hud.lives', { count: lives })}>
          {Array.from({ length: Math.max(1, lives) }, (_, i) => <Icon key={i} name="heart" filled={i < lives} size={19} color={i < lives ? colors.danger : colors.hudLine} />)}
        </View>
      )}
      <View style={styles.beads}>
        <View style={styles.bead}><View style={styles.beadEye} /></View>
        <Text variant="captionStrong" style={styles.small}>{formatNumber(sparks)}</Text>
      </View>
    </View>
  );
});

/** How much of the course is done, and where the rival is. */
export const RideWay = memo(function RideWay() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { way, rival } = useHudPart((x) => ({ way: x.way, rival: x.rival === null ? null : Math.round(x.rival * 200) / 200 }));
  return (
    <View style={styles.way} pointerEvents="none" accessible accessibilityLabel={t('games.solo.subway.hud.way', { value: Math.round(way * 100) })}>
      <View style={[styles.wayDone, { width: `${way * 100}%` }]} />
      {rival === null ? null : <View style={[styles.wayRival, { left: `${rival * 100}%` }]} />}
      <View style={[styles.wayMe, { left: `${way * 100}%` }]} />
    </View>
  );
});

/** Turbo: filled by beads, with a mark at every push it is worth. */
export const TurboMeter = memo(function TurboMeter({ width }: { width: number }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const { energy, push } = useHudPart((x) => ({ energy: x.energy, push: x.push }));
  return (
    <View style={[styles.meter, { width }]} pointerEvents="none" accessible accessibilityLabel={t('games.solo.subway.hud.energy', { value: energy })}>
      <View style={[styles.meterFill, { width: `${energy}%`, backgroundColor: push ? colors.warning : energy >= TURBO_COST ? colors.primary : colors.info }]} />
      {[TURBO_COST, 2 * TURBO_COST].map((x) => <View key={x} style={[styles.meterMark, { left: `${x}%` }]} />)}
    </View>
  );
});

/** What to do now. */
export const RideCue = memo(function RideCue({ small = false }: { small?: boolean }) {
  const styles = useStyles(createStyles);
  const { cue } = useHudPart((x) => ({ cue: x.cue }));
  if (!cue) return null;
  return <View style={styles.cue} pointerEvents="none" accessibilityLiveRegion="polite"><Text style={[styles.cueText, small && styles.cueSmall]} numberOfLines={1}>{CUE_LABEL[cue]}</Text></View>;
});

/** 3, 2, 1, off! */
export const BigCount = memo(function BigCount({ count, still }: { count: number | null; still: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  if (count === null) return null;
  return (
    <Pop k={count} still={still}>
      {count > 0 ? <Text style={styles.count}>{formatNumber(count)}</Text> : <Text style={[styles.count, styles.go]}>{t('games.solo.subway.count.go')}</Text>}
    </Pop>
  );
});
export const RideCount = memo(function RideCount({ still }: { still: boolean }) {
  const { count } = useHudPart((x) => ({ count: x.count }));
  return <BigCount count={count} still={still} />;
});
