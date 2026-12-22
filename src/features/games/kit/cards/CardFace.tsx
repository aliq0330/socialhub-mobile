import { memo } from 'react';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { isRed, rankOf, suitOf } from './cards';

/** Playing cards drawn for this project (no picture files): 100 x 142 units. */
export const CARD_RATIO = 1.42;
export type CardStyle = 'classic' | 'big' | 'night';
export type BackStyle = 'royal' | 'wave' | 'star';

export const SUIT_PATHS: readonly string[] = [
  'M0 -10C3.4 -5.4 9.4 -1.8 9.4 3.2C9.4 8 3.8 9 1.3 5.6C1.5 8 2.4 9.6 3.8 10.4H-3.8C-2.4 9.6 -1.5 8 -1.3 5.6C-3.8 9 -9.4 8 -9.4 3.2C-9.4 -1.8 -3.4 -5.4 0 -10Z',
  'M0 9.6C-2.6 5.4 -9.6 1.4 -9.6 -4C-9.6 -9.6 -2.4 -10.4 0 -5C2.4 -10.4 9.6 -9.6 9.6 -4C9.6 1.4 2.6 5.4 0 9.6Z',
  'M0 -10.4C2 -6.6 4.8 -3 7.8 0C4.8 3 2 6.6 0 10.4C-2 6.6 -4.8 3 -7.8 0C-4.8 -3 -2 -6.6 0 -10.4Z',
  'M0 -10C3.6 -10 6 -6.4 4 -2.7C8 -4 10.6 -0.8 9.7 2.4C8.7 6.2 3.6 6.8 1.3 3.8C1.4 7.2 2.4 9.4 3.8 10.4H-3.8C-2.4 9.4 -1.4 7.2 -1.3 3.8C-3.6 6.8 -8.7 6.2 -9.7 2.4C-10.6 -0.8 -8 -4 -4 -2.7C-6 -6.4 -3.6 -10 0 -10Z',
];
const LETTERS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const;
const L = 32;
const R = 68;
const PIPS: Readonly<Record<number, readonly [number, number][]>> = {
  1: [[50, 34], [50, 108]], 2: [[50, 34], [50, 71], [50, 108]], 3: [[L, 34], [R, 34], [L, 108], [R, 108]], 4: [[L, 34], [R, 34], [50, 71], [L, 108], [R, 108]],
  5: [[L, 34], [R, 34], [L, 71], [R, 71], [L, 108], [R, 108]], 6: [[L, 34], [R, 34], [50, 52], [L, 71], [R, 71], [L, 108], [R, 108]],
  7: [[L, 34], [R, 34], [50, 52], [L, 71], [R, 71], [50, 90], [L, 108], [R, 108]], 8: [[L, 31], [R, 31], [L, 57], [R, 57], [50, 71], [L, 85], [R, 85], [L, 111], [R, 111]],
  9: [[L, 31], [R, 31], [50, 44], [L, 57], [R, 57], [L, 85], [R, 85], [50, 98], [L, 111], [R, 111]],
};

/** Ink per suit: two colours, or four so that no two suits look alike. */
export function suitInk(suit: number, style: CardStyle, four: boolean): string {
  if (style === 'night') return ['#EAF1FF', '#FF6F8E', four ? '#6FD0FF' : '#FF6F8E', four ? '#7EE8A8' : '#EAF1FF'][suit]!;
  return ['#1A1B22', '#C9203A', four ? '#1662C4' : '#C9203A', four ? '#14794A' : '#1A1B22'][suit]!;
}

function Suit({ suit, x, y, s, color, flip }: { suit: number; x: number; y: number; s: number; color: string; flip?: boolean }) {
  return <Path d={SUIT_PATHS[suit]!} fill={color} transform={`translate(${x} ${y}) scale(${flip ? -s : s})`} />;
}

/** Half a court figure; the card shows it twice, turned round. */
function Court({ rank, suit, ink, paper, night }: { rank: number; suit: number; ink: string; paper: string; night: boolean }) {
  const gold = night ? '#E8C265' : '#D9A02B';
  const robe = night ? '#33425E' : isRed(suit * 13) ? '#C9203A' : '#22355F';
  const second = night ? '#5B7098' : isRed(suit * 13) ? '#22355F' : '#C9203A';
  const skin = '#F3CFA8';
  const hair = rank === 12 ? '#6B4A2F' : rank === 11 ? '#8A4B22' : '#3B2B22';
  return (
    <G>
      <Path d="M18 71V63C23 54 34 51 41 50H59C66 51 77 54 82 63V71Z" fill={robe} />
      <Path d="M18 71V63C21 58 26 55 31 53L40 71ZM82 71V63C79 58 74 55 69 53L60 71Z" fill={second} />
      {[24, 31, 69, 76].map((x) => <Circle key={x} cx={x} cy={65} r={2} fill={gold} />)}
      <Path d="M40 71L43 50H57L60 71Z" fill={gold} />
      <Path d="M45.5 71L47 53H53L54.5 71Z" fill={paper} />
      <Path d="M36 53C41 57 59 57 64 53L62 49H38Z" fill={gold} stroke={ink} strokeWidth={0.8} />
      {/* hair behind, face, then what the rank wears */}
      {rank === 11 ? <Path d="M36 36C36 22 64 22 64 36C64 44 68 47 66 53C61 54 58 51 58 46H42C42 51 39 54 34 53C32 47 36 44 36 36Z" fill={hair} /> : <Path d="M38 36C38 24 62 24 62 36L62.5 45C61 48 58 48 57 46H43C42 48 39 48 37.5 45Z" fill={hair} />}
      <Ellipse cx={50} cy={39} rx={9} ry={10.6} fill={skin} />
      <Path d="M44.6 37.4H48M52 37.4H55.4" stroke="#2B211C" strokeWidth={1.3} strokeLinecap="round" />
      <Path d="M50 38.6V42.4L48.8 42.8" stroke="#B27A50" strokeWidth={0.9} fill="none" />
      <Path d="M47.6 45.2C49 46.2 51 46.2 52.4 45.2" stroke="#A8322F" strokeWidth={1.3} strokeLinecap="round" fill="none" />
      {rank === 12 ? (
        <G>
          <Path d="M41 42C41 52 46 54.5 50 54.5C54 54.5 59 52 59 42C57 46 54 44 50 44C46 44 43 46 41 42Z" fill={hair} />
          <Path d="M47.4 46.4C49 47.4 51 47.4 52.6 46.4" stroke="#E08A7D" strokeWidth={1.2} strokeLinecap="round" fill="none" />
          <Path d="M38 30L35.6 17.5L43 23L50 14.5L57 23L64.4 17.5L62 30Z" fill={gold} stroke={ink} strokeWidth={0.9} strokeLinejoin="round" />
          <Path d="M38 30H62V33H38Z" fill={second} />
          {[35.6, 50, 64.4].map((x, i) => <Circle key={x} cx={x} cy={i === 1 ? 14 : 17} r={2} fill={second} />)}
        </G>
      ) : rank === 11 ? (
        <G>
          <Path d="M39.5 31C42 26 58 26 60.5 31L62 23.5L56 26L50 19.5L44 26L38 23.5Z" fill={gold} stroke={ink} strokeWidth={0.9} strokeLinejoin="round" />
          <Circle cx={50} cy={18.6} r={2.2} fill={second} />
          <Circle cx={41} cy={46} r={1.5} fill={gold} />
          <Circle cx={59} cy={46} r={1.5} fill={gold} />
        </G>
      ) : (
        <G>
          <Path d="M36 31C35 21 48 18 60 20C66 21 66 28 63 31C55 28 45 28 36 31Z" fill={second} stroke={ink} strokeWidth={0.9} />
          <Path d="M36 31C45 28 55 28 63 31L63 33.4C55 30.4 45 30.4 37 33.4Z" fill={gold} />
          <Path d="M60 22C66 14 74 14 78 20C72 19 66 22 63 28Z" fill={gold} stroke={ink} strokeWidth={0.7} />
        </G>
      )}
    </G>
  );
}

export const CardFace = memo(function CardFace({ card, width, style = 'classic', four = false }: { card: number; width: number; style?: CardStyle; four?: boolean }) {
  const suit = suitOf(card);
  const rank = rankOf(card);
  const night = style === 'night';
  const ink = suitInk(suit, style, four);
  const paper = night ? '#172033' : '#FFFDF6';
  const letter = LETTERS[rank]!;
  const big = style === 'big';
  const court = rank >= 10;
  const index = (key: string, turn: boolean) => (
    <G key={key} transform={turn ? 'rotate(180 50 71)' : undefined}>
      <SvgText x={letter === '10' ? 14.4 : 13.4} y={big ? 26 : 22} fontSize={big ? 27 : 21} fontWeight="800" fill={ink} textAnchor="middle" letterSpacing={letter === '10' ? -2 : 0}>{letter}</SvgText>
      <Suit suit={suit} x={13.4} y={big ? 38 : 32} s={big ? 0.92 : 0.7} color={ink} />
    </G>
  );
  return (
    <Svg width={width} height={width * CARD_RATIO} viewBox="0 0 100 142">
      <Rect x={0.8} y={0.8} width={98.4} height={140.4} rx={8.5} fill={paper} stroke={night ? '#4C6190' : '#CFC6B4'} strokeWidth={1.6} />
      {index('a', false)}
      {index('b', true)}
      {big && !court ? <Suit suit={suit} x={54} y={78} s={2.9} color={ink} /> : court ? (
        <G>
          <Rect x={22} y={12} width={56} height={118} rx={3} fill={night ? '#1E2A44' : '#FBF1DA'} stroke={ink} strokeWidth={0.9} />
          <Defs><ClipPath id={`h${card}`}><Rect x={22.6} y={12.6} width={54.8} height={58.4} /></ClipPath></Defs>
          {[false, true].map((turn) => (
            <G key={String(turn)} transform={turn ? 'rotate(180 50 71)' : undefined}>
              <G clipPath={`url(#h${card})`}><Court rank={rank} suit={suit} ink={ink} paper={paper} night={night} /></G>
              <Suit suit={suit} x={30} y={22} s={0.62} color={ink} />
            </G>
          ))}
          <Line x1={22} y1={71} x2={78} y2={71} stroke={ink} strokeWidth={1.2} />
        </G>
      ) : rank === 0 ? (
        <G>
          <Circle cx={50} cy={71} r={27} fill="none" stroke={ink} strokeWidth={0.9} opacity={0.4} />
          <Circle cx={50} cy={71} r={30} fill="none" stroke={ink} strokeWidth={0.5} opacity={0.4} />
          <Suit suit={suit} x={50} y={71} s={2.1} color={ink} />
        </G>
      ) : (PIPS[rank] ?? []).map(([x, y]) => <Suit key={`${x}-${y}`} suit={suit} x={x} y={y} s={0.95} color={ink} flip={y > 72} />)}
    </Svg>
  );
});

const BACKS: Readonly<Record<BackStyle, { a: string; b: string; c: string }>> = {
  royal: { a: '#8E1B33', b: '#F2D18A', c: '#6B1126' }, wave: { a: '#1F4E8C', b: '#BFE6FF', c: '#173B6B' }, star: { a: '#3B2A78', b: '#FFD84D', c: '#2A1D59' },
};

export const CardBack = memo(function CardBack({ width, back = 'royal' }: { width: number; back?: BackStyle }) {
  const { a, b, c } = BACKS[back] ?? BACKS.royal;
  return (
    <Svg width={width} height={width * CARD_RATIO} viewBox="0 0 100 142">
      <Rect x={0.8} y={0.8} width={98.4} height={140.4} rx={8.5} fill="#FFFDF6" stroke="#CFC6B4" strokeWidth={1.6} />
      <Rect x={6} y={6} width={88} height={130} rx={5} fill={a} />
      <Rect x={10} y={10} width={80} height={122} rx={3} fill={c} stroke={b} strokeWidth={1.2} />
      {back === 'wave' ? Array.from({ length: 8 }, (_, i) => <Path key={i} d={`M11 ${22 + i * 14}C20 ${14 + i * 14} 30 ${14 + i * 14} 37 ${22 + i * 14}S54 ${30 + i * 14} 63 ${22 + i * 14}S80 ${14 + i * 14} 89 ${22 + i * 14}`} stroke={b} strokeWidth={2.2} fill="none" opacity={0.75} />)
        : back === 'star' ? [[50, 71, 2.6], [28, 34, 1], [72, 34, 1], [28, 108, 1], [72, 108, 1]].map(([x, y, s]) => <Path key={`${x}${y}`} d="M0 -10L2.6 -3.2L10 -3L4.2 1.4L6.2 8.4L0 4.4L-6.2 8.4L-4.2 1.4L-10 -3L-2.6 -3.2Z" fill={b} transform={`translate(${x} ${y}) scale(${s})`} />)
          : (
            <G>
              {Array.from({ length: 5 }, (_, i) => <Path key={i} d={`M50 ${26 + i * 5}L${83 - i * 7} 71L50 ${116 - i * 5}L${17 + i * 7} 71Z`} stroke={b} strokeWidth={1.3} fill="none" opacity={0.9 - i * 0.12} />)}
              <Path d={SUIT_PATHS[2]!} fill={b} transform="translate(50 71) scale(1.2)" />
            </G>
          )}
    </Svg>
  );
});

/** One suit sign on its own. */
export function SuitMark({ suit, size, color }: { suit: number; size: number; color: string }) {
  return <Svg width={size} height={size} viewBox="-11 -11 22 22"><Path d={SUIT_PATHS[suit]!} fill={color} /></Svg>;
}
