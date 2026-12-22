import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

const ticks = (r: number, long: number, step: number): string => {
  let d = '';
  for (let a = 0; a < 360; a += step) {
    const c = Math.cos((a * Math.PI) / 180);
    const s = Math.sin((a * Math.PI) / 180);
    const l = a % 30 === 0 ? long : long / 2;
    d += `M${c * r} ${s * r}L${c * (r - l)} ${s * (r - l)}`;
  }
  return d;
};
const RIM = ticks(168, 16, 5);
/** Rhumb lines that run from the compass over the whole chart. */
const RAYS = Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8 + 0.12; return `M0 0L${Math.cos(a) * 1400} ${Math.sin(a) * 1400}`; }).join('');
const DEPTHS = 'M-300 60C-160 10 -90 130 40 96S260 -40 420 30M-300 120C-150 76 -70 190 60 152S280 30 440 96M-300 190C-140 150 -60 260 80 216S300 100 460 166';

/** The nautical chart the plotting table is covered with: a compass rose, rhumb lines and depth lines, very faint. */
export const Chart = memo(function Chart({ width, height, color }: { width: number; height: number; color: string }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={width} height={height}>
        <G stroke={color} fill="none" opacity={0.34}>
          <G transform={`translate(${width * 0.86} ${height * 0.79})`}>
            <Path d={RAYS} strokeWidth={0.7} />
            <Path d={RIM} strokeWidth={1.2} />
            <Circle r={168} strokeWidth={1.2} /><Circle r={122} strokeWidth={0.8} /><Circle r={34} strokeWidth={0.8} />
            <Path d="M0 -118L15 -15L118 0L15 15L0 118L-15 15L-118 0L-15 -15Z" strokeWidth={1.4} fill={color} fillOpacity={0.14} />
          </G>
          <G transform={`translate(0 ${height * 0.14})`}><Path d={DEPTHS} strokeWidth={0.9} /></G>
        </G>
      </Svg>
    </View>
  );
});
