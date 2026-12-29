import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useTheme } from '@/core/theme';

/** A present whose bow is a pair of cat ears: the button beside the message box. */
export function GiftIcon({ size }: { size: number }) {
  const { present: c } = useTheme().colors;
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <Path d="M5 14.5h22v11.2a4.3 4.3 0 0 1-4.3 4.3H9.3A4.3 4.3 0 0 1 5 25.7z" fill={c.shade} />
      <Path d="M5 14.5h22v10a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z" fill={c.box} />
      <Path d="M5 15h22v2.6H5z" fill={c.shade} opacity={0.55} />
      <Rect x={3} y={9.3} width={26} height={6.7} rx={2.3} fill={c.lid} />
      <Path d="M13.7 9.3h4.6v19.2h-4.6z" fill={c.ribbon} />
      <Path d="M13.7 16h4.6v1.6h-4.6z" fill={c.ribbonShade} opacity={0.5} />
      <Path
        d="M16 9.6C13.5 9.9 9.3 10 8.2 7.9 7.2 6 7.5 3.8 8 2.6c.3-.7 1-.8 1.5-.3C11.5 4 15 6.5 16 9.6zM16 9.6c2.5.3 6.7.4 7.8-1.7 1-1.9.7-4.1.2-5.3-.3-.7-1-.8-1.5-.3C20.5 4 17 6.5 16 9.6z"
        fill={c.ribbon} stroke={c.ribbonShade} strokeWidth={0.9} strokeLinejoin="round"
      />
      <Circle cx={16} cy={9.3} r={2.1} fill={c.knot} stroke={c.ribbonShade} strokeWidth={0.8} />
    </Svg>
  );
}
