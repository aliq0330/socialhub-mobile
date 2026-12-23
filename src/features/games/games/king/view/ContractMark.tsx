import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';

import { SUIT_PATHS } from '../../../kit/cards/CardFace';
import type { Contract } from '../engine/rules';
import { CONTRACT_INKS } from '../skins';

export const inkOf = (c: Contract): string => (typeof c === 'number' ? CONTRACT_INKS.trump! : CONTRACT_INKS[c]!);

/** The sign of a contract on a round medal: what must not be taken, or the trump. */
export function ContractMark({ contract, size, off }: { contract: Contract; size: number; off?: boolean }) {
  const ink = inkOf(contract);
  const red = contract === 1 || contract === 2;
  const letter = (s: string, x = 0, big = 24) => <SvgText x={x} y={big * 0.36} fontSize={big} fontWeight="800" fill={ink} textAnchor="middle">{s}</SvgText>;
  return (
    <Svg width={size} height={size} viewBox="-30 -30 60 60" opacity={off ? 0.35 : 1}>
      <Circle r={28} fill={typeof contract === 'number' ? '#FFF6E2' : '#241019'} stroke={ink} strokeWidth={2.6} />
      <Circle r={24.4} fill="none" stroke={ink} strokeWidth={0.8} opacity={0.6} />
      {typeof contract === 'number' ? <Path d={SUIT_PATHS[contract]!} fill={red ? '#C9203A' : '#1A1B22'} transform="scale(1.45)" />
        : contract === 'tricks' ? <G>{[-14, 0, 14].map((a) => <Rect key={a} x={-7} y={-12} width={14} height={20} rx={2.4} fill={ink} stroke="#241019" strokeWidth={1.4} transform={`rotate(${a}) translate(${a * 0.35} 1)`} />)}</G>
          : contract === 'hearts' ? <Path d={SUIT_PATHS[1]!} fill={ink} transform="scale(1.35)" />
            : contract === 'men' ? <G>{letter('K', -8, 22)}{letter('J', 9, 22)}</G>
              : contract === 'queens' ? letter('Q', 0, 30)
                : contract === 'king' ? <G>{letter('K', -6, 27)}<Path d={SUIT_PATHS[1]!} fill={ink} transform="translate(11 -1) scale(0.62)" /></G>
                  : <G>{letter('2', 0, 27)}<Path d="M-14 14H14" stroke={ink} strokeWidth={2.4} strokeLinecap="round" /></G>}
    </Svg>
  );
}
