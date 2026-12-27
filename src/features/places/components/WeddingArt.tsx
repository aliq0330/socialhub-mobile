import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Stop } from 'react-native-svg';

import type { GiftId, RingId } from '../engine/wedding';

/** Rings and presents, drawn for this app: colours of the thing itself, the same in light and dark. */
const C = {
  silver: ['#F4F7FB', '#A9B4C4'], gold: ['#FFE9A6', '#D9971E'], goldDeep: '#A86A0C', silverDeep: '#76839A', stone: '#DDF4FF', stoneEdge: '#7CC4EA', white: '#FFFFFF', shine: '#FFF8DC',
  leaf: '#4FA65B', stem: '#3C8748', rose: '#F2789B', roseDeep: '#D9517A', cream: '#FFF1DC', paper: '#FBE7EF', ribbon: '#E0486F', red: '#D9363E',
} as const;

export function RingArt({ id, size }: { id: RingId; size: number }) {
  const [light, dark] = id === 'ring_silver' ? C.silver : C.gold;
  const edge = id === 'ring_silver' ? C.silverDeep : C.goldDeep;
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs>
        <LinearGradient id={`metal-${id}`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={light} />
          <Stop offset="0.55" stopColor={dark} />
          <Stop offset="1" stopColor={light} />
        </LinearGradient>
      </Defs>
      <Circle cx={32} cy={39} r={17} stroke={edge} strokeWidth={7.6} fill="none" />
      <Circle cx={32} cy={39} r={17} stroke={`url(#metal-${id})`} strokeWidth={6} fill="none" />
      <Path d="M20 31a14.500 14.500 0 0 1 8-6" stroke={C.white} strokeWidth={2} strokeLinecap="round" fill="none" opacity={0.85} />
      {id === 'ring_diamond' ? (
        <G>
          <Path d="M25 22l7 5 7-5" stroke={edge} strokeWidth={3} fill="none" strokeLinejoin="round" />
          <Path d="M22 11h20l5 6-15 14L17 17z" fill={C.stone} stroke={C.stoneEdge} strokeWidth={1.6} strokeLinejoin="round" />
          <Path d="M17 17h30M26 11l-2 6 8 14 8-14-2-6" stroke={C.stoneEdge} strokeWidth={1.3} fill="none" strokeLinejoin="round" />
          <Path d="M24 13l-3 4" stroke={C.white} strokeWidth={2} strokeLinecap="round" />
        </G>
      ) : id === 'ring_gold' ? (
        <G>
          <Circle cx={32} cy={20.500} r={5.500} fill={C.shine} stroke={edge} strokeWidth={1.6} />
          <Circle cx={30.500} cy={19} r={1.700} fill={C.white} />
        </G>
      ) : null}
    </Svg>
  );
}

export function GiftArt({ id, size }: { id: GiftId; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      {id === 'gift_flowers' ? (
        <G>
          <Path d="M32 30L24 58M32 30l0 28M32 30l8 28" stroke={C.stem} strokeWidth={3} strokeLinecap="round" />
          <Path d="M14 26l18 32 18-32c-10-5-26-5-36 0z" fill={C.paper} />
          <Path d="M25 45h14" stroke={C.ribbon} strokeWidth={4} strokeLinecap="round" />
          <Path d="M10 20c5-5 9-3 11 2M54 20c-5-5-9-3-11 2" stroke={C.leaf} strokeWidth={4} strokeLinecap="round" fill="none" />
          {([[20, 20, C.rose], [44, 20, C.rose], [32, 13, C.roseDeep], [32, 25, C.cream]] as const).map(([x, y, c]) => (
            <G key={`${x}${y}`}>
              <Circle cx={x} cy={y} r={8.500} fill={c} />
              <Path d={`M${x - 4} ${y}a4 4 0 1 1 4 4a2 2 0 1 1 1.500-3.500`} stroke={C.white} strokeWidth={1.500} fill="none" opacity={0.7} strokeLinecap="round" />
            </G>
          ))}
        </G>
      ) : id === 'gift_gold' ? (
        <G>
          <Path d="M22 4l10 14L42 4z" fill={C.red} />
          <Circle cx={32} cy={38} r={20} fill={C.goldDeep} />
          <Circle cx={32} cy={37} r={19} fill={C.gold[1]} />
          <Circle cx={32} cy={37} r={15} fill={C.gold[0]} />
          <Path d="M36 29a9 9 0 1 0 0 16 7.500 7.500 0 1 1 0-16z" fill={C.gold[1]} />
          <Path d="M40.500 33l1.200 2.700 2.900.3-2.200 1.900.6 2.900-2.500-1.500-2.500 1.500.6-2.900-2.200-1.900 2.900-.3z" fill={C.gold[1]} />
        </G>
      ) : (
        <G>
          <Ellipse cx={32} cy={34} rx={24} ry={17} stroke={C.goldDeep} strokeWidth={9} fill="none" />
          <Ellipse cx={32} cy={33} rx={24} ry={17} stroke={C.gold[1]} strokeWidth={7} fill="none" />
          <Ellipse cx={32} cy={32} rx={24} ry={17} stroke={C.gold[0]} strokeWidth={2.500} fill="none" strokeDasharray="5 5" />
        </G>
      )}
    </Svg>
  );
}
