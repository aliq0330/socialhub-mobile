import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '@/core/theme';

import { getTrack } from '../engine/tracks';
import { useRacingHud } from '../hudStore';

interface Props {
  trackId: string;
  size: number;
}

/** The circuit seen from above (north up), drawn once: the cars are small views that slide over it (`Dots`). */
export const Minimap = memo(function Minimap({ trackId, size }: Props) {
  const { colors } = useTheme();
  const map = useMemo(() => {
    const t = getTrack(trackId);
    let minx = Infinity,
      maxx = -Infinity,
      minz = Infinity,
      maxz = -Infinity;
    for (let i = 0; i < t.n; i++) {
      minx = Math.min(minx, t.x[i]!);
      maxx = Math.max(maxx, t.x[i]!);
      minz = Math.min(minz, t.z[i]!);
      maxz = Math.max(maxz, t.z[i]!);
    }
    const pad = 8;
    const k = (size - pad * 2) / Math.max(maxx - minx, maxz - minz);
    const ox = pad + (size - pad * 2 - (maxx - minx) * k) / 2,
      oz = pad + (size - pad * 2 - (maxz - minz) * k) / 2;
    // North up; seen from above with +y up, +x (east) lies to the LEFT of a car driving north, so x is mirrored.
    const px = (x: number) => ox + (maxx - x) * k;
    const pz = (z: number) => size - (oz + (z - minz) * k);
    let d = '';
    for (let i = 0; i < t.n; i += 3) d += `${i ? 'L' : 'M'}${px(t.x[i]!).toFixed(1)} ${pz(t.z[i]!).toFixed(1)}`;
    return { d: d + 'Z', px, pz, start: { x: px(t.x[0]!), y: pz(t.z[0]!) } };
  }, [trackId, size]);
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Path d={map.d} stroke={colors.overlay} strokeWidth={7} fill="none" strokeLinejoin="round" />
        <Path d={map.d} stroke={colors.onAccent} strokeWidth={2.5} fill="none" strokeLinejoin="round" />
        <Circle cx={map.start.x} cy={map.start.y} r={3} fill={colors.warning} />
      </Svg>
      <Dots px={map.px} pz={map.pz} />
    </View>
  );
});

/** Every car as a dot; the player's is larger and on top. Moving a view costs next to nothing, redrawing a picture of the circuit does not. */
function Dots({ px, pz }: { px: (x: number) => number; pz: (z: number) => number }) {
  const { colors } = useTheme();
  const dots = useRacingHud((s) => s.frame?.dots);
  return dots?.map((c, i) => {
    const r = c.me ? 5.5 : 4;
    return (
      <View
        key={i}
        style={[styles.dot, { width: r * 2, height: r * 2, borderRadius: r, zIndex: c.me ? 1 : 0, backgroundColor: c.me ? colors.primary : colors.danger, borderColor: colors.overlay, transform: [{ translateX: px(c.x) - r }, { translateY: pz(c.z) - r }] }]}
      />
    );
  });
}

const styles = StyleSheet.create({ dot: { position: 'absolute', left: 0, top: 0, borderWidth: 1 } });
