import { useId } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Defs, Path, RadialGradient, Stop } from 'react-native-svg';

/** Rays round the middle of a 1000 × 1000 square, every second one drawn. */
const PATH = Array.from({ length: 12 }, (_, i) => {
  const at = (k: number) => `${(500 + 900 * Math.cos((k * Math.PI) / 12)).toFixed(0)} ${(500 + 900 * Math.sin((k * Math.PI) / 12)).toFixed(0)}`;
  return `M500 500L${at(i * 2)}L${at(i * 2 + 1)}Z`;
}).join('');

/** Sun rays behind something worth looking at (a game's picture, a winner). They start in the middle of the box `style` gives; the parent clips them. With `fade` they run out before the edges. */
export function Rays({ color, opacity = 0.12, fade, style }: { color: string; opacity?: number; fade?: boolean; style?: StyleProp<ViewStyle> }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <Svg pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }, style]} width="100%" height="100%" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice">
      {fade ? (
        <Defs>
          <RadialGradient id={id} cx={500} cy={500} r={480} gradientUnits="userSpaceOnUse">
            <Stop offset="0.3" stopColor={color} stopOpacity={opacity} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
      ) : null}
      <Path d={PATH} fill={fade ? `url(#${id})` : color} fillOpacity={fade ? 1 : opacity} />
    </Svg>
  );
}
