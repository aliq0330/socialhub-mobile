import type { ReactNode } from 'react';
import { Circle, G, Path, Rect } from 'react-native-svg';

import type { Mark, Tone } from './padArt';

const round = { strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

/** The eight skills as pictures on 84 x 54, in the ink of their key. */
export function SkillMark({ name, tone, ball }: { name: Mark; tone: Tone; ball: ReactNode }) {
  const { ink, mark, low } = tone;
  const line = (d: string, w = 3.4, c = ink) => <Path d={d} stroke={c} strokeWidth={w} fill="none" {...round} />;
  if (name === 'echo') return (
    <G>
      {[0, 1, 2].map((i) => <Circle key={i} cx={22 + i * 12} cy={36 - i * 7} r={9 + i * 1.5} fill={mark} opacity={0.3 + i * 0.16} stroke={ink} strokeWidth={2} strokeDasharray="4 4" />)}
      <G transform="translate(18 -3)">{ball}</G>
      {line('M70 40 C66 48 56 50 48 48 M50 42.5 L46 48.4 L52.5 51.5', 4)}
    </G>
  );
  if (name === 'kite') return (
    <G>
      <Path d="M52 3 L72 21 L54 43 L37 19 Z" fill={mark} stroke={ink} strokeWidth={3.6} {...round} />
      <Path d="M52 3 L54 43 L72 21 Z" fill={low} opacity={0.75} />
      {line('M52 3 L54 43 M37 19 L72 21', 2.6)}
      {line('M54 43 C46 53 38 38 30 45 C22 52 16 44 9 50', 3)}
      <Path d="M33 39 l7 1 l-5 6 z M17 43 l7 2 l-6 6 z" fill={mark} stroke={ink} strokeWidth={2} {...round} />
    </G>
  );
  if (name === 'rug') return (
    <G>
      <Path d="M8 42 L20 24 C32 30 40 12 54 20 C62 24 68 20 76 15 L66 38 C56 44 50 36 42 40 C32 46 20 46 8 42 Z" fill={mark} stroke={ink} strokeWidth={3.6} {...round} />
      <Path d="M17 38 L23 29 C34 33 42 18 54 25 C60 28 64 27 68 24 L62 34 C54 38 48 31 40 35 C31 40 24 40 17 38 Z" fill={low} />
      {line('M5 48 l3 -5 M12 50 l2 -5 M19 51 l1 -5 M70 9 l5 5 M78 8 l-1 6', 2.8)}
      {line('M30 8 H12 M18 2.5 L11.5 8 L18 13.5', 4)}
    </G>
  );
  if (name === 'cushion') return (
    <G>
      <Path d="M16 34 C22 30 32 33 42 33 C52 33 62 30 68 34 C72 38 70 45 69 48 C62 52 52 50 42 50 C32 50 22 52 15 48 C14 45 12 38 16 34 Z" fill={mark} stroke={ink} strokeWidth={3.6} {...round} />
      {line('M30 41 h24 M24 37 l-5 -1 M60 37 l5 -1', 2.6)}
      <G transform="translate(0 -4)">{ball}</G>
    </G>
  );
  if (name === 'umbrella') return (
    <G>
      <Path d="M12 30 C14 12 28 4 42 4 C56 4 70 12 72 30 C67 26 62 26 57 30 C52 26 47 26 42 30 C37 26 32 26 27 30 C22 26 17 26 12 30 Z" fill={mark} stroke={ink} strokeWidth={3.6} {...round} />
      <Path d="M27 30 C28 18 34 8 42 4 C50 8 56 18 57 30 C52 26 47 26 42 30 C37 26 32 26 27 30 Z" fill={low} opacity={0.8} />
      {line('M42 30 V45 C42 52 52 52 52 45', 3.8)}
    </G>
  );
  if (name === 'line') return (
    <G>
      {line('M4 8 C26 15 58 15 80 8', 3)}
      <Path d="M18 12 C34 15 50 15 66 12 L65 46 C58 50 53 43 46 47 C40 51 34 44 28 48 C24 50 21 48 19 46 Z" fill={mark} stroke={ink} strokeWidth={3.4} {...round} />
      <Path d="M29 14 L30 47 M42 15 V48 M55 14 L54 45" stroke={low} strokeWidth={4} opacity={0.7} />
      {line('M22 7 v9 M62 7 v9', 4.6)}
    </G>
  );
  if (name === 'hop') return (
    <G>
      {[[8, 36], [32, 24], [56, 12]].map(([x, y], i) => <G key={i}><Rect x={x} y={y} width={20} height={14} rx={3} fill={mark} stroke={ink} strokeWidth={3.2} /><Circle cx={x! + 10} cy={y! + 7} r={2 + i} fill={ink} /></G>)}
      {line('M17 27 C19 16 28 10 36 15 M42 16 C45 6 53 1 61 5', 3.4)}
      {line('M56 1.5 L62 5.4 L57 10', 3.4)}
    </G>
  );
  if (name === 'spring') return (
    <G>
      <Path d="M10 50 V20 H74 V50" stroke={ink} strokeWidth={9} fill="none" {...round} />
      <Path d="M10 50 V20 H74 V50" stroke={mark} strokeWidth={4.4} fill="none" {...round} />
      {line('M30 34 l24 4 l-24 4 l24 4 l-24 4', 3.4)}
      {line('M42 14 V2.5 M36 7 L42 1.8 L48 7', 3.8)}
    </G>
  );
  return null;
}
