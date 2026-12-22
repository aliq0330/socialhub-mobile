import { memo } from 'react';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import type { SeaPaint } from '../skins';

/** Parts of a ship seen from above, on a field of `length * 100` x 100. Every class has its own silhouette. */
function Fittings({ id, w, p }: { id: number; w: number; p: SeaPaint }) {
  const gun = (x: number, dir: 1 | -1, size = 1, twin = true) => (
    <G key={`${x}`} >
      <Path d={twin ? `M${x} ${50 - 5 * size}H${x + dir * 44 * size}M${x} ${50 + 5 * size}H${x + dir * 44 * size}` : `M${x} 50H${x + dir * 40 * size}`} stroke={p.dark} strokeWidth={5 * size} strokeLinecap="round" />
      <Circle cx={x} cy={50} r={16 * size} fill={p.steel} stroke={p.dark} strokeWidth={2.5} />
      <Circle cx={x} cy={50} r={6 * size} fill={p.dark} opacity={0.55} />
    </G>
  );
  if (id === 0) {
    // Carrier: flight deck, lift, island, planes.
    return (
      <>
        <Path d={`M52 30H${w - 60}`} stroke={p.steel} strokeWidth={2.5} />
        <Path d={`M52 66H${w - 96}`} stroke={p.steel} strokeWidth={4} strokeDasharray="22 14" />
        <Rect x={w * 0.55} y={16} width={86} height={18} rx={4} fill={p.steel} stroke={p.dark} strokeWidth={2} />
        <Circle cx={w * 0.55 + 24} cy={25} r={6} fill={p.trim} />
        <Rect x={w * 0.3} y={42} width={44} height={36} rx={3} fill="none" stroke={p.steel} strokeWidth={2.5} />
        {[0.14, 0.23, 0.72, 0.81].map((f) => <Path key={f} d={`M${w * f} 50l14 -4l6 -14h6l-2 14l14 2v4l-14 2l2 14h-6l-6 -14z`} fill={p.steel} stroke={p.dark} strokeWidth={1.5} />)}
      </>
    );
  }
  if (id === 1) {
    return (
      <>
        <Path d={`M${w * 0.36} 30H${w * 0.66}L${w * 0.69} 50L${w * 0.66} 70H${w * 0.36}Z`} fill={p.steel} stroke={p.dark} strokeWidth={2.5} />
        <Circle cx={w * 0.46} cy={50} r={11} fill={p.dark} />
        <Circle cx={w * 0.56} cy={50} r={8} fill={p.trim} />
        {gun(w * 0.24, -1)}
        {gun(w * 0.12, -1, 0.7)}
        {gun(w * 0.79, 1)}
      </>
    );
  }
  if (id === 2) {
    return (
      <>
        <Rect x={w * 0.36} y={33} width={w * 0.26} height={34} rx={6} fill={p.steel} stroke={p.dark} strokeWidth={2.5} />
        <Circle cx={w * 0.45} cy={50} r={8} fill={p.dark} />
        <Path d={`M${w * 0.55} 38v24`} stroke={p.trim} strokeWidth={5} strokeLinecap="round" />
        {gun(w * 0.22, -1, 0.85)}
        {gun(w * 0.75, 1, 0.85)}
      </>
    );
  }
  if (id === 3) {
    // Submarine: conning tower, planes, hatches.
    return (
      <>
        <Ellipse cx={w * 0.47} cy={50} rx={34} ry={13} fill={p.steel} stroke={p.dark} strokeWidth={2.5} />
        <Circle cx={w * 0.47} cy={50} r={5} fill={p.trim} />
        <Path d={`M${w * 0.7} 34v32M${w * 0.24} 40v20`} stroke={p.dark} strokeWidth={5} strokeLinecap="round" />
        <Path d={`M46 50H${w * 0.34}M${w * 0.6} 50H${w - 60}`} stroke={p.dark} strokeWidth={2} strokeDasharray="7 6" />
      </>
    );
  }
  return (
    <>
      <Rect x={w * 0.38} y={35} width={w * 0.24} height={30} rx={6} fill={p.steel} stroke={p.dark} strokeWidth={2.5} />
      <Circle cx={w * 0.5} cy={50} r={6} fill={p.trim} />
      {gun(w * 0.22, -1, 0.7, false)}
      {gun(w * 0.76, 1, 0.7, false)}
    </>
  );
}

const hullPath = (id: number, w: number): string =>
  id === 0 ? `M12 26L40 14H${w - 26}L${w - 10} 24V76L${w - 26} 86H40L12 74Z`
  : id === 3 ? `M8 50C30 30 70 26 ${w * 0.5} 26C${w - 60} 26 ${w - 22} 36 ${w - 8} 50C${w - 22} 64 ${w - 60} 74 ${w * 0.5} 74C70 74 30 70 8 50Z`
  : `M6 50C36 24 70 16 ${w * 0.4} 16H${w - 30}Q${w - 8} 22 ${w - 8} 50Q${w - 8} 78 ${w - 30} 84H${w * 0.4}C70 84 36 76 6 50Z`;

/** One ship, bow to the left (or up). `wreck` is a sunk one. */
export const ShipArt = memo(function ShipArt({ id, length, cell, vertical, paint: p, wreck, tint }: { id: number; length: number; cell: number; vertical: boolean; paint: SeaPaint; wreck?: boolean; tint?: string | null }) {
  const w = length * 100;
  const hull = hullPath(id, w);
  const key = `hull${id}${p.hull.slice(1)}`;
  return (
    <Svg width={vertical ? cell : cell * length} height={vertical ? cell * length : cell} viewBox={vertical ? `0 0 100 ${w}` : `0 0 ${w} 100`}>
      <Defs>
        <LinearGradient id={key} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={p.steel} /><Stop offset="0.35" stopColor={p.deck} /><Stop offset="1" stopColor={p.hull} />
        </LinearGradient>
      </Defs>
      <G transform={vertical ? 'translate(100 0) rotate(90)' : undefined}>
        <Path d={hull} fill="#000000" opacity={0.32} transform="translate(5 9)" />
        <Path d={hull} fill={wreck ? p.dark : p.lines ? p.hull : `url(#${key})`} stroke={tint ?? (p.lines ? p.steel : p.dark)} strokeWidth={tint ? 7 : 4} strokeLinejoin="round" />
        {p.lines ? null : <Path d={hull} fill="none" stroke={p.steel} strokeWidth={2} opacity={0.5} transform={`translate(${w * 0.03} 6) scale(0.94 0.88)`} />}
        <G opacity={wreck ? 0.35 : 1}><Fittings id={id} w={w} p={p} /></G>
      </G>
    </Svg>
  );
});
