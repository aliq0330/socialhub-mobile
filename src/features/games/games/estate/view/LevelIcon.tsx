import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useTheme } from '@/core/theme';

/** Flag, house, block, tower, landmark: what stands on a field, in its owner's colour. */
export function LevelIcon({ level, color, size = 34 }: { level: number; color: string; size?: number }) {
  const { colors } = useTheme();
  const wall = colors.text;
  const glass = colors.background;
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" accessibilityElementsHidden importantForAccessibility="no">
      <Path d="M4 35H36" stroke={wall} strokeWidth={2.4} strokeLinecap="round" opacity={0.5} />
      {level === 0 ? <><Path d="M13 35V6" stroke={wall} strokeWidth={2.6} strokeLinecap="round" /><Path d="M14 7C20 4 24 10 32 7V20C24 23 20 17 14 20Z" fill={color} /></> : null}
      {level === 1 ? <><Rect x={9} y={20} width={22} height={15} rx={1.5} fill={wall} /><Path d="M5 21L20 8L35 21Z" fill={color} /><Rect x={17} y={25} width={6} height={10} fill={glass} /></> : null}
      {level === 2 ? <><Rect x={7} y={13} width={15} height={22} rx={1.5} fill={wall} /><Rect x={22} y={19} width={12} height={16} rx={1.5} fill={wall} /><Path d="M5 9H24V14H5ZM21 16H36V20H21Z" fill={color} /><Path d="M10 18H13V21H10ZM16 18H19V21H16ZM10 25H13V28H10ZM16 25H19V28H16ZM26 24H30V27H26Z" fill={glass} /></> : null}
      {level === 3 ? <><Rect x={8} y={6} width={13} height={29} rx={2} fill={color} /><Rect x={22} y={14} width={11} height={21} rx={2} fill={color} /><Path d="M11 10H18M11 15H18M11 20H18M11 25H18M25 18H30M25 23H30M25 28H30" stroke={wall} strokeWidth={2.4} /><Path d="M14.5 6V2" stroke={wall} strokeWidth={2} strokeLinecap="round" /></> : null}
      {level === 4 ? <><Path d="M12 35L14 17H26L28 35Z" fill={wall} /><Path d="M11 13H29V18H11Z" fill={wall} /><Path d="M12 13L20 3L28 13Z" fill={color} /><Path d="M18 35V28A2 2 0 0 1 22 28V35Z" fill={glass} /><Circle cx={33} cy={8} r={4} fill={colors.warning} /><Circle cx={7} cy={11} r={2.6} fill={colors.warning} /></> : null}
    </Svg>
  );
}
