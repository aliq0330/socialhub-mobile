import Svg, { Circle, Rect } from 'react-native-svg';

const PIPS: Readonly<Record<number, readonly [number, number][]>> = {
  1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]],
};

/** A small flat die, for rows of text and buttons. */
export function DieFace({ value, size = 26, faded }: { value: number; size?: number; faded?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="-20 -20 40 40" opacity={faded ? 0.3 : 1}>
      <Rect x={-18} y={-18} width={36} height={36} rx={8} fill="#FFF8EA" stroke="#C9B48F" strokeWidth={1.5} />
      {(PIPS[value] ?? []).map(([x, y]) => <Circle key={`${x}${y}`} cx={x * 9.5} cy={y * 9.5} r={value === 1 ? 5 : 3.7} fill={value === 1 ? '#C3322B' : '#23160F'} />)}
    </Svg>
  );
}
