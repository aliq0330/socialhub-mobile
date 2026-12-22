import { View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import { formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Text } from '@/shared/components';

const createStyles = (t: Theme) => ({
  box: { alignItems: 'center' as const, justifyContent: 'center' as const },
  middle: { position: 'absolute' as const, left: 0, right: 0, alignItems: 'center' as const },
  light: { color: t.colors.onAccent },
  kmh: { color: t.colors.onAccent, fontWeight: '900' as const, fontStyle: 'italic' as const, fontVariant: ['tabular-nums' as const] },
  gear: { color: t.colors.warning, fontWeight: '900' as const, fontStyle: 'italic' as const },
});

/** The dial opens at the bottom: from lower left over the top to lower right. */
const FROM = -225;
const SWEEP = 270;
const RED_FROM = 0.86;

const at = (c: number, r: number, share: number) => {
  const a = ((FROM + SWEEP * share) * Math.PI) / 180;
  return [c + r * Math.cos(a), c + r * Math.sin(a)] as const;
};
function arc(c: number, r: number, from: number, to: number): string {
  const [x0, y0] = at(c, r, from),
    [x1, y1] = at(c, r, to);
  return `M ${x0} ${y0} A ${r} ${r} 0 ${(to - from) * SWEEP > 180 ? 1 : 0} 1 ${x1} ${y1}`;
}

/** The dashboard dial: revs as a glowing arc with a red zone, gear and speed in the middle, the nitro tank as the inner arc. */
export function SpeedGauge({ kmh, gear, revs, nitro, nitroOn, size }: { kmh: number; gear: number; revs: number; nitro: number; nitroOn: boolean; size: number }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const c = size / 2;
  const w = size * 0.062;
  const r = c - w;
  const inner = r - w * 1.45;
  const rev = Math.max(0.012, Math.min(1, revs));
  const tank = Math.max(0, Math.min(1, nitro));
  const [tipX, tipY] = at(c, r, rev);
  return (
    <View style={[styles.box, { width: size, height: size }]} pointerEvents="none">
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id="racingRevs" x1="0" y1="1" x2="1" y2="0.2">
            <Stop offset="0" stopColor={colors.info} />
            <Stop offset="0.62" stopColor={colors.primary} />
            <Stop offset="1" stopColor={colors.danger} />
          </LinearGradient>
        </Defs>
        <Circle cx={c} cy={c} r={c - 0.5} fill={colors.overlay} />
        <Path d={arc(c, r, 0, 1)} stroke={colors.onAccent} strokeOpacity={0.16} strokeWidth={w} strokeLinecap="round" fill="none" />
        <Path d={arc(c, r, RED_FROM, 1)} stroke={colors.danger} strokeOpacity={0.55} strokeWidth={w} strokeLinecap="round" fill="none" />
        <Path d={arc(c, r, 0, rev)} stroke="url(#racingRevs)" strokeOpacity={0.35} strokeWidth={w * 1.9} strokeLinecap="round" fill="none" />
        <Path d={arc(c, r, 0, rev)} stroke="url(#racingRevs)" strokeWidth={w} strokeLinecap="round" fill="none" />
        <G>
          {Array.from({ length: 9 }, (_, i) => {
            const [x0, y0] = at(c, r + w * 0.5, i / 8),
              [x1, y1] = at(c, r - w * 0.5, i / 8);
            return <Line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke={colors.overlay} strokeWidth={1.6} />;
          })}
        </G>
        <Circle cx={tipX} cy={tipY} r={w * 0.62} fill={colors.onAccent} />
        <Path d={arc(c, inner, 0, 1)} stroke={colors.onAccent} strokeOpacity={0.14} strokeWidth={w * 0.6} strokeLinecap="round" fill="none" />
        {tank > 0.01 ? <Path d={arc(c, inner, 0, tank)} stroke={nitroOn ? colors.warning : colors.info} strokeWidth={w * (nitroOn ? 0.9 : 0.6)} strokeLinecap="round" fill="none" /> : null}
      </Svg>
      <View style={[styles.middle, { top: size * 0.2 }]}>
        <Text style={[styles.gear, { fontSize: size * 0.13, lineHeight: size * 0.16 }]}>{formatNumber(gear)}</Text>
        <Text style={[styles.kmh, { fontSize: size * 0.29, lineHeight: size * 0.32 }]}>{formatNumber(kmh)}</Text>
        <Text variant="caption" style={styles.light}>{t('games.racing.hud.kmh')}</Text>
      </View>
    </View>
  );
}
