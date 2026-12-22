import { memo } from 'react';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Pattern, Rect, Stop } from 'react-native-svg';

const SCENES: Readonly<Record<string, { sky: [string, string]; sun: string; sea: string; cloth: [string, string]; rim: string; dot: string }>> = {
  sunset: { sky: ['#4A1F8C', '#FF5FA8'], sun: '#FFE24D', sea: '#2A2060', cloth: ['#7A2E9E', '#4B1F7A'], rim: '#FFE24D', dot: '#FF93C4' },
  ocean: { sky: ['#0F3E7A', '#38C6E8'], sun: '#FFF3B0', sea: '#0B2B5C', cloth: ['#13749C', '#0C4470'], rim: '#8FE3FF', dot: '#8FE3FF' },
  neon: { sky: ['#0A0620', '#2A0F4F'], sun: '#FF5FA8', sea: '#0A0620', cloth: ['#241552', '#120A33'], rim: '#8BF0B5', dot: '#8BF0B5' },
};

/** The ferry deck at dusk, drawn like a page of a comic: halftone sky, a round sun, the table cloth in front. */
export const Deck = memo(function Deck({ w, h, scene }: { w: number; h: number; scene: string }) {
  const c = SCENES[scene] ?? SCENES.sunset!;
  const sea = h * 0.2;
  const cy = h * 0.44;
  return (
    <Svg width={w} height={h} style={{ position: 'absolute' }}>
      <Defs>
        <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={c.sky[0]} /><Stop offset="1" stopColor={c.sky[1]} /></LinearGradient>
        <LinearGradient id="cloth" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={c.cloth[0]} /><Stop offset="1" stopColor={c.cloth[1]} /></LinearGradient>
        <Pattern id="tone" width="12" height="12" patternUnits="userSpaceOnUse"><Circle cx="3" cy="3" r="1.7" fill={c.dot} /><Circle cx="9" cy="9" r="1.7" fill={c.dot} /></Pattern>
      </Defs>
      <Rect width={w} height={sea} fill="url(#sky)" />
      <Rect width={w} height={sea} fill="url(#tone)" opacity={0.22} />
      <Circle cx={w * 0.5} cy={sea} r={w * 0.17} fill={c.sun} />
      <Path d={`M${w * 0.06} ${sea * 0.4}q10 -8 18 0q8 -8 18 0`} stroke="#FFFFFF" strokeWidth={2} fill="none" opacity={0.7} />
      <Path d={`M${w * 0.8} ${sea * 0.62}q8 -6 14 0q6 -6 14 0`} stroke="#FFFFFF" strokeWidth={2} fill="none" opacity={0.7} />
      <Rect y={sea} width={w} height={h - sea} fill={c.sea} />
      {[0, 1, 2].map((i) => <Path key={i} d={`M0 ${sea + 8 + i * 9}${Array.from({ length: Math.ceil(w / 40) }, () => 'q10 -5 20 0t20 0').join('')}`} stroke={c.sun} strokeWidth={2} fill="none" opacity={0.45 - i * 0.13} />)}
      <Ellipse cx={w / 2} cy={cy + 8} rx={w * 0.485} ry={h * 0.265} fill="#000000" opacity={0.35} />
      <Ellipse cx={w / 2} cy={cy} rx={w * 0.48} ry={h * 0.26} fill="url(#cloth)" stroke={c.rim} strokeWidth={4} />
      <G opacity={0.16}><Ellipse cx={w / 2} cy={cy} rx={w * 0.47} ry={h * 0.253} fill="url(#tone)" /></G>
      <Ellipse cx={w / 2} cy={cy} rx={w * 0.43} ry={h * 0.232} fill="none" stroke={c.rim} strokeWidth={1.2} strokeDasharray="2 7" strokeLinecap="round" opacity={0.8} />
    </Svg>
  );
});
