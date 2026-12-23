import { memo, type ReactNode } from 'react';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { isRed, rankOf, suitOf } from './cards';
import { BACKS, FACES, type BackPattern, type FaceLook } from './styles';

/** Playing cards drawn for this project (no picture files): 100 x 142 units. */
export const CARD_RATIO = 1.42;
/** A key of `FACES` and of `BACKS` (styles.ts): the free ones and those from the store. */
export type CardStyle = string;
export type BackStyle = string;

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
  const f = FACES[style] ?? FACES.classic!;
  return [f.black, f.red, four ? f.diamond : f.red, four ? f.club : f.black][suit]!;
}

function Suit({ suit, x, y, s, color, flip }: { suit: number; x: number; y: number; s: number; color: string; flip?: boolean }) {
  return <Path d={SUIT_PATHS[suit]!} fill={color} transform={`translate(${x} ${y}) scale(${flip ? -s : s})`} />;
}

/** Half a court figure; the card shows it twice, turned round. */
function Court({ rank, suit, ink, look }: { rank: number; suit: number; ink: string; look: FaceLook }) {
  const { paper, gold } = look;
  const robe = isRed(suit * 13) ? look.robeRed : look.robe;
  const second = isRed(suit * 13) ? look.robe : look.robeRed;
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

/** The joker (card 52): a fool's cap with three bells over crossed marottes. */
function JokerFace({ width, look }: { width: number; look: FaceLook }) {
  const cap = 'M50 66C46 48 36 40 22 44C14 47 11 55 14 62C19 56 26 57 29 63C32 69 32 76 32 82H50ZM50 66C54 48 64 40 78 44C86 47 89 55 86 62C81 56 74 57 71 63C68 69 68 76 68 82H50Z';
  const sign = (key: string, turn: boolean) => (
    <G key={key} transform={turn ? 'rotate(180 50 71)' : undefined}>
      <Path d={STAR} fill={look.red} transform="translate(13.6 16) scale(0.72)" />
      {['J', 'O', 'K', 'E', 'R'].map((c, i) => <SvgText key={c} x={13.6} y={32 + i * 9.4} fontSize={9} fontWeight="800" fill={look.black} textAnchor="middle">{c}</SvgText>)}
    </G>
  );
  return (
    <Svg width={width} height={width * CARD_RATIO} viewBox="0 0 100 142">
      <Rect x={0.8} y={0.8} width={98.4} height={140.4} rx={8.5} fill={look.paper} stroke={look.edge} strokeWidth={1.6} />
      {sign('a', false)}
      {sign('b', true)}
      {Array.from({ length: 12 }, (_, i) => <Path key={i} d="M0 -32V-39" stroke={look.gold} strokeWidth={2} strokeLinecap="round" opacity={0.75} transform={`translate(50 70) rotate(${i * 30})`} />)}
      <Circle cx={50} cy={70} r={28} fill={look.panel} stroke={look.gold} strokeWidth={1.6} />
      <G transform="translate(50 67) scale(0.74) translate(-50 -66)">
        <Path d={cap} fill={look.robeRed} />
        <Path d="M50 66C54 48 64 40 78 44C86 47 89 55 86 62C81 56 74 57 71 63C68 69 68 76 68 82H50Z" fill={look.robe} />
        <Path d="M40 82C36 66 42 44 50 34C58 44 64 66 60 82Z" fill={look.gold} />
        {[[50, 32], [14, 65], [86, 65]].map(([x, y]) => <Circle key={x} cx={x} cy={y} r={5} fill={look.gold} stroke={look.black} strokeWidth={1} />)}
        <Path d="M29 82H71L67 94C60 98 40 98 33 94Z" fill={look.paper} stroke={look.black} strokeWidth={1.4} />
        <Path d="M42 88H45M55 88H58" stroke={look.black} strokeWidth={2.4} strokeLinecap="round" />
      </G>
    </Svg>
  );
}

export const CardFace = memo(function CardFace({ card, width, style = 'classic', four = false }: { card: number; width: number; style?: CardStyle; four?: boolean }) {
  if (card > 51) return <JokerFace width={width} look={FACES[style] ?? FACES.classic!} />;
  const suit = suitOf(card);
  const rank = rankOf(card);
  const look = FACES[style] ?? FACES.classic!;
  const ink = suitInk(suit, style, four);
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
      <Rect x={0.8} y={0.8} width={98.4} height={140.4} rx={8.5} fill={look.paper} stroke={look.edge} strokeWidth={1.6} />
      {index('a', false)}
      {index('b', true)}
      {big && !court ? <Suit suit={suit} x={54} y={78} s={2.9} color={ink} /> : court ? (
        <G>
          <Rect x={22} y={12} width={56} height={118} rx={3} fill={look.panel} stroke={ink} strokeWidth={0.9} />
          <Defs><ClipPath id={`h${card}`}><Rect x={22.6} y={12.6} width={54.8} height={58.4} /></ClipPath></Defs>
          {[false, true].map((turn) => (
            <G key={String(turn)} transform={turn ? 'rotate(180 50 71)' : undefined}>
              <G clipPath={`url(#h${card})`}><Court rank={rank} suit={suit} ink={ink} look={look} /></G>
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


const STAR = 'M0 -10L2.6 -3.2L10 -3L4.2 1.4L6.2 8.4L0 4.4L-6.2 8.4L-4.2 1.4L-10 -3L-2.6 -3.2Z';
const TULIP = 'M0 14C-9 12 -12 2 -8 -10C-5 -7 -3 -4 -2 -2L0 -14L2 -2C3 -4 5 -7 8 -10C12 2 9 12 0 14Z';
const LEAF = 'M0 0C6 -2 10 -8 9 -15C2 -13 -1 -7 0 0Z';
const CROWN = 'M-15 9L-18 -8L-8 0L0 -13L8 0L18 -8L15 9Z';
const FLAME = 'M0 -24C8 -10 17 -5 15 9C13 19 7 24 0 24C-8 24 -15 19 -15 8C-15 0 -9 -1 -8 -9C-4 -6 -3 -3 -3 1C2 -5 2 -15 0 -24Z';

function BackArt({ art, b, d }: { art: BackPattern; b: string; d: string }) {
  const four = (el: (key: string, place: string) => ReactNode) => ['translate(24 30)', 'translate(76 30) scale(-1 1)', 'translate(24 112) scale(1 -1)', 'translate(76 112) scale(-1 -1)'].map((t) => el(t, t));
  switch (art) {
    case 'wave': return <>{Array.from({ length: 8 }, (_, i) => <Path key={i} d={`M11 ${22 + i * 14}C20 ${14 + i * 14} 30 ${14 + i * 14} 37 ${22 + i * 14}S54 ${30 + i * 14} 63 ${22 + i * 14}S80 ${14 + i * 14} 89 ${22 + i * 14}`} stroke={b} strokeWidth={2.2} fill="none" opacity={0.75} />)}</>;
    case 'star': return <>{[[50, 71, 2.6], [28, 34, 1], [72, 34, 1], [28, 108, 1], [72, 108, 1]].map(([x, y, s]) => <Path key={`${x}${y}`} d={STAR} fill={b} transform={`translate(${x} ${y}) scale(${s})`} />)}</>;
    case 'tulip': return (
      <>
        {[0, 90, 180, 270].map((r) => <G key={r} transform={`translate(50 71) rotate(${r})`}><Path d="M0 -4V-20" stroke={b} strokeWidth={2} /><Path d={TULIP} fill={d} stroke={b} strokeWidth={1.4} transform="translate(0 -31)" /><Path d={LEAF} fill={b} transform="translate(0 -8)" /><Path d={LEAF} fill={b} transform="translate(0 -8) scale(-1 1)" /></G>)}
        <Circle cx={50} cy={71} r={6} fill={d} stroke={b} strokeWidth={1.6} />
        {four((key, t) => <Path key={key} d={TULIP} fill={b} opacity={0.85} transform={`${t} scale(0.62)`} />)}
      </>
    );
    case 'anchor': return (
      <>
        <Circle cx={50} cy={71} r={33} fill="none" stroke={d} strokeWidth={2.4} strokeDasharray="5 3" />
        <Circle cx={50} cy={71} r={27} fill="none" stroke="#F2F6FA" strokeWidth={1.4} />
        <Path d="M50 57V89M40 64H60M33 76C35 87 43 91 50 91C57 91 65 87 67 76M33 76L30 82M33 76L39 80M67 76L70 82M67 76L61 80" stroke="#F2F6FA" strokeWidth={3} strokeLinecap="round" fill="none" />
        <Circle cx={50} cy={53} r={4} fill="none" stroke="#F2F6FA" strokeWidth={2.6} />
        {[24, 118].map((y) => <Path key={y} d={`M14 ${y}q6 -6 12 0t12 0t12 0t12 0t12 0t12 0`} stroke={d} strokeWidth={2} fill="none" />)}
      </>
    );
    case 'peacock': return (
      <>{[[50, 118, 1.5], [30, 104, 1.25], [70, 104, 1.25], [50, 88, 1.35], [26, 74, 1.1], [74, 74, 1.1], [50, 58, 1.2], [32, 44, 1], [68, 44, 1], [50, 32, 1]].map(([x, y, s]) => (
        <G key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${s})`}><Path d="M0 14C-10 6 -10 -12 0 -16C10 -12 10 6 0 14Z" fill="none" stroke={b} strokeWidth={1.5} /><Ellipse cx={0} cy={-3} rx={5.2} ry={6.8} fill={d} /><Circle cx={0} cy={-1.4} r={2.6} fill={b} /></G>
      ))}</>
    );
    case 'flame': return (
      <>
        <Path d={FLAME} fill={b} transform="translate(50 68) scale(1.35)" /><Path d={FLAME} fill={d} transform="translate(50 80) scale(0.7)" />
        {four((key, t) => <Path key={key} d={FLAME} fill={b} opacity={0.8} transform={`${t} scale(0.34)`} />)}
        {[36, 42, 48].map((r) => <Path key={r} d={`M${50 - r * 0.74} ${71 + r * 0.9}A${r} ${r} 0 0 0 ${50 + r * 0.74} ${71 + r * 0.9}`} stroke={d} strokeWidth={1.2} fill="none" opacity={0.6} />)}
      </>
    );
    case 'lattice': return (
      <>
        {Array.from({ length: 9 }, (_, i) => <Path key={i} d={`M11 ${-40 + i * 20}L89 ${38 + i * 20}M89 ${-40 + i * 20}L11 ${38 + i * 20}`} stroke={b} strokeWidth={1.3} opacity={0.6} />)}
        <Circle cx={50} cy={71} r={19} fill={d} /><Circle cx={50} cy={71} r={16} fill="none" stroke={b} strokeWidth={1.5} /><Path d={SUIT_PATHS[2]!} fill={b} transform="translate(50 71) scale(1.05)" />
      </>
    );
    case 'laurel': return (
      <>
        {[1, -1].map((s) => <G key={s} transform={`translate(50 71) scale(${s} 1)`}>{[-60, -36, -12, 12, 36, 60].map((a) => <Path key={a} d={LEAF} fill={b} transform={`rotate(${a}) translate(27 0) rotate(${a < 0 ? 10 : -10}) scale(0.95)`} />)}</G>)}
        <Path d={STAR} fill={d} transform="translate(50 71) scale(1.5)" />
        {four((key, t) => <Path key={key} d="M-8 -10H6M-8 -10V4M-3 -5H3M-3 -5V1" stroke={b} strokeWidth={1.8} transform={t} fill="none" />)}
      </>
    );
    case 'spades': return (
      <>
        {[0, 1, 2, 3].map((i) => <Path key={i} d={SUIT_PATHS[i]!} fill={isRed(i * 13) ? d : b} transform={`translate(${i % 2 ? 68 : 32} ${i < 2 ? 40 : 102}) scale(1.35)`} />)}
        <Path d={SUIT_PATHS[0]!} fill={b} transform="translate(50 71) scale(2.2)" /><Path d={SUIT_PATHS[0]!} fill={d} transform="translate(50 72) scale(1)" />
      </>
    );
    case 'deco': return (
      <>
        {[[50, 132, 1], [50, 10, -1]].map(([x, y, s]) => <G key={y} transform={`translate(${x} ${y}) scale(1 ${s})`}>{[-60, -40, -20, 0, 20, 40, 60].map((a) => <Path key={a} d="M0 0V-52" stroke={b} strokeWidth={1.5} transform={`rotate(${a})`} />)}{[22, 36, 50].map((r) => <Path key={r} d={`M${-r} 0A${r} ${r} 0 0 1 ${r} 0`} stroke={b} strokeWidth={1.6} fill="none" />)}</G>)}
        <Path d="M50 51L64 71L50 91L36 71Z" fill={d} stroke={b} strokeWidth={2} />
      </>
    );
    case 'crown': return (
      <>
        {Array.from({ length: 16 }, (_, i) => <Path key={i} d="M0 -24V-44" stroke={b} strokeWidth={i % 2 ? 1 : 2.2} opacity={0.75} transform={`translate(50 71) rotate(${i * 22.5})`} />)}
        <Path d={CROWN} fill={b} stroke={d} strokeWidth={1.4} strokeLinejoin="round" transform="translate(50 71) scale(1.15)" />
        {[-18, 0, 18].map((x) => <Circle key={x} cx={50 + x * 1.15} cy={x === 0 ? 55 : 61} r={3} fill={d} />)}
        {four((key, t) => <Path key={key} d={STAR} fill={d} transform={`${t} scale(0.7)`} />)}
      </>
    );
    default: return (
      <G>
        {Array.from({ length: 5 }, (_, i) => <Path key={i} d={`M50 ${26 + i * 5}L${83 - i * 7} 71L50 ${116 - i * 5}L${17 + i * 7} 71Z`} stroke={b} strokeWidth={1.3} fill="none" opacity={0.9 - i * 0.12} />)}
        <Path d={SUIT_PATHS[2]!} fill={b} transform="translate(50 71) scale(1.2)" />
      </G>
    );
  }
}

export const CardBack = memo(function CardBack({ width, back = 'royal' }: { width: number; back?: BackStyle }) {
  const { a, b, c, d, art } = BACKS[back] ?? BACKS.royal!;
  return (
    <Svg width={width} height={width * CARD_RATIO} viewBox="0 0 100 142">
      <Rect x={0.8} y={0.8} width={98.4} height={140.4} rx={8.5} fill="#FFFDF6" stroke="#CFC6B4" strokeWidth={1.6} />
      <Rect x={6} y={6} width={88} height={130} rx={5} fill={a} />
      <Rect x={10} y={10} width={80} height={122} rx={3} fill={c} stroke={b} strokeWidth={1.2} />
      <Defs><ClipPath id="cardBackField"><Rect x={10.6} y={10.6} width={78.8} height={120.8} rx={3} /></ClipPath></Defs>
      <G clipPath="url(#cardBackField)"><BackArt art={art} b={b} d={d} /></G>
    </Svg>
  );
});

/** One suit sign on its own. */
export function SuitMark({ suit, size, color }: { suit: number; size: number; color: string }) {
  return <Svg width={size} height={size} viewBox="-11 -11 22 22"><Path d={SUIT_PATHS[suit]!} fill={color} /></Svg>;
}
