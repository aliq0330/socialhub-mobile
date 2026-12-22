import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import { formatNumber, useT } from '@/core/i18n';
import { displayText, useStyles, useTheme, type Theme } from '@/core/theme';
import { Text } from '@/shared/components';

import { useHudPart } from '../hudStore';

const createStyles = (t: Theme) => ({
  box: { alignItems: 'center' as const, justifyContent: 'center' as const },
  middle: { position: 'absolute' as const, left: 0, right: 0, alignItems: 'center' as const },
  light: { color: t.colors.onAccent },
  kmh: { color: t.colors.onAccent, ...displayText(t), fontVariant: ['tabular-nums' as const] },
  gear: { color: t.colors.warning, ...displayText(t) },
});

/** The dial opens at the bottom: from lower left over the top to lower right. */
const FROM = -225;
const SWEEP = 270;
const RED_FROM = 0.86;

const dial = (size: number) => {
  const c = size / 2;
  const w = size * 0.062;
  const r = c - w;
  return { c, w, r, inner: r - w * 1.45 };
};
const at = (c: number, r: number, share: number) => {
  const a = ((FROM + SWEEP * share) * Math.PI) / 180;
  return [c + r * Math.cos(a), c + r * Math.sin(a)] as const;
};
function arc(c: number, r: number, from: number, to: number): string {
  const [x0, y0] = at(c, r, from),
    [x1, y1] = at(c, r, to);
  return `M ${x0} ${y0} A ${r} ${r} 0 ${(to - from) * SWEEP > 180 ? 1 : 0} 1 ${x1} ${y1}`;
}

/** Rings, red zone and marks: drawn once. */
const Face = memo(function Face({ size }: { size: number }) {
  const { colors } = useTheme();
  const { c, w, r, inner } = dial(size);
  return (
    <Svg width={size} height={size}>
      <Circle cx={c} cy={c} r={c - 0.5} fill={colors.overlay} />
      <Path d={arc(c, r, 0, 1)} stroke={colors.onAccent} strokeOpacity={0.16} strokeWidth={w} strokeLinecap="round" fill="none" />
      <Path d={arc(c, r, RED_FROM, 1)} stroke={colors.danger} strokeOpacity={0.55} strokeWidth={w} strokeLinecap="round" fill="none" />
      <Path d={arc(c, inner, 0, 1)} stroke={colors.onAccent} strokeOpacity={0.14} strokeWidth={w * 0.6} strokeLinecap="round" fill="none" />
    </Svg>
  );
});
const Marks = memo(function Marks({ size }: { size: number }) {
  const { colors } = useTheme();
  const { c, w, r } = dial(size);
  return (
    <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
      {Array.from({ length: 9 }, (_, i) => {
        const [x0, y0] = at(c, r + w * 0.5, i / 8),
          [x1, y1] = at(c, r - w * 0.5, i / 8);
        return <Line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke={colors.overlay} strokeWidth={1.6} />;
      })}
    </Svg>
  );
});

/** What moves: the revs and the nitro tank, in steps too small to see, so that a steady speed draws nothing. */
const Needles = memo(function Needles({ size }: { size: number }) {
  const { colors } = useTheme();
  const f = useHudPart((x) => ({ rev: Math.max(0.012, Math.min(1, Math.round(x.revs * 60) / 60)), tank: Math.max(0, Math.min(1, Math.round(x.nitro * 40) / 40)), on: x.nitroOn }));
  if (!f) return null;
  const { c, w, r, inner } = dial(size);
  const [tipX, tipY] = at(c, r, f.rev);
  return (
    <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id="racingRevs" x1="0" y1="1" x2="1" y2="0.2">
          <Stop offset="0" stopColor={colors.info} />
          <Stop offset="0.62" stopColor={colors.primary} />
          <Stop offset="1" stopColor={colors.danger} />
        </LinearGradient>
      </Defs>
      <Path d={arc(c, r, 0, f.rev)} stroke="url(#racingRevs)" strokeOpacity={0.35} strokeWidth={w * 1.9} strokeLinecap="round" fill="none" />
      <Path d={arc(c, r, 0, f.rev)} stroke="url(#racingRevs)" strokeWidth={w} strokeLinecap="round" fill="none" />
      <Circle cx={tipX} cy={tipY} r={w * 0.62} fill={colors.onAccent} />
      {f.tank > 0.01 ? <Path d={arc(c, inner, 0, f.tank)} stroke={f.on ? colors.warning : colors.info} strokeWidth={w * (f.on ? 0.9 : 0.6)} strokeLinecap="round" fill="none" /> : null}
    </Svg>
  );
});

function Numbers({ size }: { size: number }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const f = useHudPart((x) => ({ gear: x.gear, kmh: x.kmh }));
  if (!f) return null;
  return (
    <View style={[styles.middle, { top: size * 0.2 }]}>
      <Text style={[styles.gear, { fontSize: size * 0.13, lineHeight: size * 0.16 }]}>{formatNumber(f.gear)}</Text>
      <Text style={[styles.kmh, { fontSize: size * 0.29, lineHeight: size * 0.32 }]}>{formatNumber(f.kmh)}</Text>
      <Text variant="caption" style={styles.light}>{t('games.racing.hud.kmh')}</Text>
    </View>
  );
}

/** The dashboard dial: revs as a glowing arc with a red zone, gear and speed in the middle, the nitro tank as the inner arc. */
export const SpeedGauge = memo(function SpeedGauge({ size }: { size: number }) {
  const styles = useStyles(createStyles);
  return (
    <View style={[styles.box, { width: size, height: size }]} pointerEvents="none">
      <Face size={size} />
      <Needles size={size} />
      <Marks size={size} />
      <Numbers size={size} />
    </View>
  );
});
