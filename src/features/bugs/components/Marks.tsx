import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/core/theme';
import { Photo } from '@/shared/components';

import { WIDE, haloOf, pathOf, type Mark } from '../engine/marks';

/** Marks over a picture of this size. */
export function Marks({ marks, width, height, thick = 12 }: { marks: readonly Mark[]; width: number; height: number; thick?: number }) {
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${WIDE} ${Math.round((WIDE * height) / width)}`} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
      {marks.flatMap((m, i) => {
        const d = pathOf(m);
        return [
          <Path key={`h${i}`} d={d} stroke={haloOf(m.c)} strokeWidth={thick * 1.7} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
          <Path key={`c${i}`} d={d} stroke={m.c} strokeWidth={thick} strokeLinecap="round" strokeLinejoin="round" fill="none" />,
        ];
      })}
    </Svg>
  );
}

/** The picture of a report with its marks, `width` wide. Without an address yet (or any more) a plain field of the same size. */
export function MarkedPicture({ uri, marks, width, ratio, label, round = 16 }: { uri: string | undefined; marks: readonly Mark[]; width: number; /** Height by width. */ ratio: number; label?: string; round?: number }) {
  const { colors } = useTheme();
  const height = Math.round(width * ratio);
  return (
    <View accessible={!!label} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label} style={{ width, height, borderRadius: round, overflow: 'hidden', backgroundColor: colors.surfaceSecondary, direction: 'ltr' }}>
      {uri ? <Photo source={{ uri }} style={{ width, height }} resizeMode="cover" /> : null}
      <Marks marks={marks} width={width} height={height} thick={width < 120 ? 26 : 12} />
    </View>
  );
}
