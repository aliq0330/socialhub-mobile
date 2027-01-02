import { StyleSheet, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { turnColor } from '../client/turnColor.ts';
import { useTurnLeft } from './useNow.ts';

interface Props { width: number; height: number; radius: number; /** When the turn ends, by this phone's clock. */ endsAt: number; stroke?: number; /** How far the ring stands out over its box. */ inset?: number }

/** The plate's border as the turn clock: full at 100 %, half at 50 %, gone at 0 %; green, yellow, red (see `turnColor`). Sits on top of the plate, ignores touches. */
export function TurnRing({ width, height, radius, endsAt, stroke = 3, inset = -1.5 }: Props) {
  const w = Math.max(1, width - stroke);
  const h = Math.max(1, height - stroke);
  const r = Math.min(radius, w / 2, h / 2);
  const perimeter = 2 * (w + h) - 8 * r + 2 * Math.PI * r;
  const f = useTurnLeft(endsAt);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { margin: inset }]}>
      <Svg width={width} height={height}>
        <Rect x={stroke / 2} y={stroke / 2} width={w} height={h} rx={r} ry={r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={stroke} />
        {f > 0 ? (
          <Rect x={stroke / 2} y={stroke / 2} width={w} height={h} rx={r} ry={r} fill="none" stroke={turnColor(f)} strokeWidth={stroke} strokeLinecap="round"
            strokeDasharray={`${perimeter * f} ${perimeter}`} />
        ) : null}
      </Svg>
    </View>
  );
}
