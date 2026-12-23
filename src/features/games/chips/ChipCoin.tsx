import { useId } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';

import { useTheme } from '@/core/theme';
import { Text } from '@/shared/components';

import { gameTone } from '../components/Covers';

/** Eight inlays on the rim of a chip with radius `r`: a dashed ring, so it stays one path. */
const inlays = (r: number, share = 0.38) => {
  const step = (2 * Math.PI * r) / 8;
  return `${(step * share).toFixed(2)} ${(step * (1 - share)).toFixed(2)}`;
};
const SPADE = 'M50 31c6 8 17 14 17 24a9 9 0 0 1-14.6 7c.5 4 2 6.4 4.6 8H43c2.6-1.6 4.1-4 4.6-8A9 9 0 0 1 33 55c0-10 11-16 17-24Z';

/**
 * A chip of one game, in that game's colours. `rank` = how precious: 0 white inlays, 1 silver, 2 gold (the three tables). `label` stands on the face
 * (an amount); without one the face carries a small sign.
 */
export function ChipCoin({ gameId, size = 44, rank = 0, label, muted }: { gameId: string; size?: number; rank?: number; label?: string; muted?: boolean }) {
  const { colors } = useTheme();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const tone = gameTone(gameId, colors);
  const rim = rank >= 2 ? colors.medals[0].top : rank === 1 ? colors.medals[1].top : colors.onAccent;
  return (
    <View accessible={false} style={{ width: size, height: size * 1.06, opacity: muted ? 0.45 : 1 }}>
      <Svg width={size} height={size * 1.06} viewBox="0 0 100 106">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={tone.top} />
            <Stop offset="1" stopColor={tone.bottom} />
          </LinearGradient>
        </Defs>
        {/* the thickness, the rim with its inlays, the face */}
        <Circle cx={50} cy={57} r={48} fill={tone.edge} />
        <Circle cx={50} cy={57} r={41} fill="none" stroke={rim} strokeOpacity={0.55} strokeWidth={14} strokeDasharray={inlays(41)} transform="rotate(14 50 57)" />
        <Circle cx={50} cy={49} r={48} fill={`url(#${id})`} />
        <Circle cx={50} cy={49} r={41} fill="none" stroke={rim} strokeWidth={14} strokeDasharray={inlays(41)} transform="rotate(14 50 49)" />
        <Circle cx={50} cy={49} r={32} fill={tone.bottom} stroke={rim} strokeWidth={2.4} />
        <Circle cx={50} cy={49} r={27.5} fill="none" stroke={rim} strokeOpacity={0.5} strokeWidth={1.6} strokeDasharray="3.2 3.2" />
        {label ? null : <G transform="translate(0 -1)"><Path d={SPADE} fill={rim} /></G>}
        <Path d="M50 3a46 46 0 0 1 40 23.5A62 62 0 0 0 10 26.5 46 46 0 0 1 50 3Z" fill={colors.onAccent} fillOpacity={0.16} />
      </Svg>
      {label ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: size * 0.2, right: size * 0.2, top: 0, height: size * 0.98, alignItems: 'center', justifyContent: 'center' }}>
          <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ color: rank >= 1 ? rim : colors.onAccent, fontWeight: '800', fontSize: size * (label.length > 4 ? 0.2 : label.length > 3 ? 0.235 : 0.28), lineHeight: size * 0.4, letterSpacing: -0.4, fontVariant: ['tabular-nums'] }}>
            {label}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** A small pile of chips seen from the front: more chips for a bigger table. */
export function ChipPile({ gameId, size = 44, rank = 0, count = 3 }: { gameId: string; size?: number; rank?: number; count?: number }) {
  const step = size * 0.13;
  return (
    <View accessible={false} style={{ width: size, height: size * 1.06 + step * (count - 1) }}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ position: 'absolute', left: i % 2 ? size * 0.03 : 0, bottom: i * step }}>
          <ChipCoin gameId={gameId} size={size * 0.97} rank={rank} />
        </View>
      ))}
    </View>
  );
}
