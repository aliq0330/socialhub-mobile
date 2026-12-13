import { useMemo } from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '@/core/theme';

import { getTrack } from '../engine/tracks';

interface Props {
  trackId: string;
  size: number;
  dots: readonly { x: number; z: number; me: boolean }[];
}

/** The circuit seen from above (north up), with every car as a dot; the player's dot is larger and drawn last. */
export function Minimap({ trackId, size, dots }: Props) {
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
  const sorted = [...dots].sort((a, b) => Number(a.me) - Number(b.me));
  return (
    <Svg width={size} height={size}>
      <Path d={map.d} stroke={colors.overlay} strokeWidth={7} fill="none" strokeLinejoin="round" />
      <Path d={map.d} stroke={colors.onAccent} strokeWidth={2.5} fill="none" strokeLinejoin="round" />
      <Circle cx={map.start.x} cy={map.start.y} r={3} fill={colors.warning} />
      {sorted.map((c, i) => (
        <Circle key={i} cx={map.px(c.x)} cy={map.pz(c.z)} r={c.me ? 5 : 3.5} fill={c.me ? colors.primary : colors.danger} stroke={colors.overlay} strokeWidth={1} />
      ))}
    </Svg>
  );
}
