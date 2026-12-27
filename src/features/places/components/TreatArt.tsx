import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import type { TreatId } from '../engine/treats';

/** What the counter hands out, drawn for this app: colours of the thing itself, the same in light and dark. */
const C = { glass: '#EAF6FF', rim: '#B9D3E6', tea: '#C8421E', teaLight: '#E97A3A', plate: '#F7F3EA', plateEdge: '#D8CBB2', gold: '#E2B04A', steam: '#C9D3DC', cup: '#FFFFFF', coffee: '#6B3F22', foam: '#E9CDA6', leaf: '#4FB05B', lemon: '#FFD84A', lemonDeep: '#F2B51E', straw: '#FF5C7A', cream: '#FFF1DC', cake: '#8A4B2C', berry: '#E0314F', pink: '#FF7FA8', orange: '#FF9D3C', red: '#E23B3B', white: '#FFFFFF', corn: '#FFE9A8', cola: '#4A2418', ink: '#2B2333' } as const;

export function TreatArt({ id, size }: { id: TreatId; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      {id === 'tea' ? (
        <G>
          <Path d="M27 9c-3 4 3 6 0 10M37 9c-3 4 3 6 0 10" stroke={C.steam} strokeWidth={2.6} strokeLinecap="round" fill="none" />
          <Ellipse cx={32} cy={54} rx={21} ry={5} fill={C.plateEdge} />
          <Ellipse cx={32} cy={52.5} rx={21} ry={4.6} fill={C.plate} />
          <Path d="M22 21h20c0 8-4 9-4 15 0 6 4 7 4 13 0 3-3 4-10 4s-10-1-10-4c0-6 4-7 4-13 0-6-4-7-4-15z" fill={C.glass} />
          <Path d="M23.500 27h17c-1 4-3.500 6-3.500 10 0 5 3.500 7 3.500 11 0 2-3 3-8.500 3s-8.500-1-8.500-3c0-4 3.500-6 3.500-11 0-4-2.500-6-3.500-10z" fill={C.tea} />
          <Path d="M26.500 29c1 3 3 5 3 8 0 5-3 7-3 11" stroke={C.teaLight} strokeWidth={2.4} strokeLinecap="round" fill="none" />
          <Path d="M22 21h20" stroke={C.gold} strokeWidth={2.4} strokeLinecap="round" />
        </G>
      ) : id === 'coffee' ? (
        <G>
          <Path d="M26 8c-3 4 3 6 0 10M35 8c-3 4 3 6 0 10" stroke={C.steam} strokeWidth={2.6} strokeLinecap="round" fill="none" />
          <Ellipse cx={30} cy={54} rx={23} ry={5} fill={C.plateEdge} />
          <Path d="M46 28h4a7 7 0 0 1 0 14h-5" stroke={C.rim} strokeWidth={4} fill="none" />
          <Path d="M13 24h34c0 18-5 28-17 28S13 42 13 24z" fill={C.cup} stroke={C.rim} strokeWidth={1.6} />
          <Ellipse cx={30} cy={24.500} rx={17} ry={5} fill={C.coffee} />
          <Path d="M30 21.500c3 0 6 1.200 6 2.700S33 27.500 30 28c-3-.500-6-2.300-6-3.800s3-2.700 6-2.700z" fill={C.foam} />
        </G>
      ) : id === 'lemonade' ? (
        <G>
          <Path d="M39 6l-6 40" stroke={C.straw} strokeWidth={4} strokeLinecap="round" />
          <Path d="M17 18h30l-3.500 36c-.2 2-1.500 3-3.500 3H24c-2 0-3.300-1-3.500-3z" fill={C.glass} stroke={C.rim} strokeWidth={1.6} />
          <Path d="M18.500 27h27l-2.600 26c-.2 1.500-1 2-2.500 2H23.700c-1.500 0-2.400-.500-2.600-2z" fill={C.lemon} />
          <Circle cx={46} cy={17} r={9} fill={C.lemonDeep} />
          <Circle cx={46} cy={17} r={6.600} fill={C.lemon} />
          <Path d="M46 11v12M40.500 14l11 6M40.500 20l11-6" stroke={C.white} strokeWidth={1.500} />
          <Path d="M24 34c4-4 8-1 8 3-4 2-8 1-8-3z" fill={C.leaf} />
          <Rect x={33} y={39} width={8} height={8} rx={2} fill={C.white} opacity={0.55} />
        </G>
      ) : id === 'cake' ? (
        <G>
          <Ellipse cx={32} cy={53} rx={25} ry={5} fill={C.plateEdge} />
          <Ellipse cx={32} cy={51.500} rx={25} ry={4.600} fill={C.plate} />
          <Path d="M12 32l38-10v26H12z" fill={C.cake} />
          <Path d="M12 32l38-10v6L12 38zM12 42l38-5v4L12 46z" fill={C.cream} />
          <Path d="M12 32c4-10 22-18 38-10z" fill={C.pink} />
          <Path d="M50 22v8c-2 2-4 0-4-3zM40 24.600v7c-2 2-4 0-4-3z" fill={C.pink} />
          <Circle cx={35} cy={16.500} r={5.500} fill={C.berry} />
          <Path d="M35 11c0-3 2-5 5-5" stroke={C.leaf} strokeWidth={2.200} strokeLinecap="round" fill="none" />
        </G>
      ) : id === 'cocktail' ? (
        <G>
          <Path d="M14 14h36c-1 14-8 21-18 21s-17-7-18-21z" fill={C.glass} stroke={C.rim} strokeWidth={1.600} />
          <Path d="M16 19h32c-2 10-8 14-16 14s-14-4-16-14z" fill={C.orange} />
          <Path d="M17.500 24h29c-3 6-8 9-14.500 9S20.500 30 17.500 24z" fill={C.berry} />
          <Path d="M32 35v17" stroke={C.rim} strokeWidth={3} />
          <Ellipse cx={32} cy={54} rx={12} ry={3} fill={C.rim} />
          <Circle cx={47} cy={13} r={7} fill={C.orange} />
          <Circle cx={47} cy={13} r={4.600} fill={C.lemon} />
          <Path d="M25 6l5 20" stroke={C.straw} strokeWidth={3} strokeLinecap="round" />
        </G>
      ) : id === 'popcorn' ? (
        <G>
          {([[20, 19], [28, 14], [37, 14], [45, 19], [24, 23], [33, 21], [41, 23]] as const).map(([x, y]) => (
            <G key={`${x}${y}`}>
              <Circle cx={x} cy={y} r={6.500} fill={C.corn} />
              <Circle cx={x - 2} cy={y - 2} r={3} fill={C.white} />
            </G>
          ))}
          <Path d="M13 25h38l-5 31H18z" fill={C.white} />
          <Path d="M13 25h7.500l2.500 31h-5zM28 25h8l-1.500 31h-5zM43.500 25H51l-5 31h-5z" fill={C.red} />
        </G>
      ) : (
        <G>
          <Path d="M38 4l-4 14" stroke={C.straw} strokeWidth={4} strokeLinecap="round" />
          <Path d="M17 20h30l-3 34c-.2 2-1.500 3-3.500 3h-17c-2 0-3.300-1-3.500-3z" fill={C.red} />
          <Path d="M18.500 32c9-5 17 5 27 0l-1 12c-9 4-16-4-25 0z" fill={C.white} />
          <Rect x={14} y={15} width={36} height={6.500} rx={3} fill={C.cup} stroke={C.rim} strokeWidth={1.400} />
          <Circle cx={26} cy={26.500} r={1.600} fill={C.cola} opacity={0.35} />
        </G>
      )}
    </Svg>
  );
}
