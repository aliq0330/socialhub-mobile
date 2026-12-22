import { memo } from 'react';
import Svg, { Defs, Ellipse, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { SUIT_PATHS } from '../../../kit/cards/CardFace';

const FELTS: Readonly<Record<string, { mid: string; edge: string; room: string }>> = {
  emerald: { mid: '#1E7A66', edge: '#0D3F37', room: '#061513' }, midnight: { mid: '#2A4C8A', edge: '#122548', room: '#070D1B' }, ruby: { mid: '#8E2A3E', edge: '#4A121F', room: '#17060A' },
};
const GOLD = '#D9A93C';

/** The card club: an oval table under a lamp, gold art deco fans in the corners, the trump suit woven into the cloth. */
export const Club = memo(function Club({ w, h, felt, trump, lamps }: { w: number; h: number; felt: string; trump: number | null; lamps: boolean }) {
  const c = FELTS[felt] ?? FELTS.emerald!;
  const cy = h * 0.37;
  const rx = w * 0.485;
  const ry = h * 0.33;
  const fan = (x: number, y: number, sx: number) => (
    <G transform={`translate(${x} ${y}) scale(${sx} 1)`} opacity={0.5}>
      {[0, 1, 2, 3, 4].map((i) => { const a = (i * Math.PI) / 8; return <Path key={i} d={`M0 0L${Math.cos(a) * 74} ${Math.sin(a) * 74}`} stroke={GOLD} strokeWidth={1.4} />; })}
      {[30, 52, 74].map((r) => <Path key={r} d={`M${r} 0A${r} ${r} 0 0 1 0 ${r}`} stroke={GOLD} strokeWidth={1.4} fill="none" />)}
    </G>
  );
  return (
    <Svg width={w} height={h} style={{ position: 'absolute' }}>
      <Defs>
        <RadialGradient id="felt" cx="0.5" cy="0.42" r="0.62"><Stop offset="0" stopColor={c.mid} /><Stop offset="1" stopColor={c.edge} /></RadialGradient>
        <RadialGradient id="glow" cx="0.5" cy="0.5" r="0.5"><Stop offset="0" stopColor="#FFE9B0" stopOpacity="0.34" /><Stop offset="1" stopColor="#FFE9B0" stopOpacity="0" /></RadialGradient>
      </Defs>
      <Rect width={w} height={h} fill={c.room} />
      {fan(0, 0, 1)}
      {fan(w, 0, -1)}
      <Ellipse cx={w / 2} cy={cy + 9} rx={rx} ry={ry} fill="#000000" opacity={0.5} />
      <Ellipse cx={w / 2} cy={cy} rx={rx} ry={ry} fill="#4A2B18" stroke="#2A170C" strokeWidth={1.5} />
      <Ellipse cx={w / 2} cy={cy} rx={rx - 5} ry={ry - 5} fill="none" stroke="#7A4B2B" strokeWidth={2} />
      <Ellipse cx={w / 2} cy={cy} rx={rx - 11} ry={ry - 11} fill="url(#felt)" stroke={GOLD} strokeWidth={2} />
      <Ellipse cx={w / 2} cy={cy} rx={rx - 20} ry={ry - 20} fill="none" stroke={GOLD} strokeWidth={0.8} opacity={0.6} />
      {trump !== null ? <Path d={SUIT_PATHS[trump]!} fill="#FFFFFF" opacity={0.13} transform={`translate(${w / 2} ${cy}) scale(${Math.min(w, h) * 0.018})`} /> : null}
      {lamps ? <Ellipse cx={w / 2} cy={cy - ry * 0.15} rx={rx * 0.95} ry={ry * 0.95} fill="url(#glow)" /> : null}
    </Svg>
  );
});
