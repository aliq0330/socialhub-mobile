import { memo, useId } from 'react';
import Svg, { Circle, ClipPath, Defs, G, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';

import { CARD_RATIO } from '../../../kit/cards/CardFace';
import { GUST, HAIL, HURRICANE, STORM, WHIRL, colorOf, valueOf } from '../engine/cards';
import { COVERS, GLOW, PACKS } from '../skins';

/** The signs of the four elements on a field of -12..12, drawn for this project: a colour is never the only difference between cards. */
export const ELEMENTS: readonly string[] = [
  'M1 -12C5 -7 10 -4 9 3C8.5 9 5 12 0 12C-6 12 -9 8 -9 3C-9 -1 -6 -2 -5.5 -6C-3.5 -5 -2.5 -3 -2.5 -1C1 -4 2 -8 1 -12Z',
  'M0 -12C4 -6 8.6 -2 8.6 4A8.6 8.6 0 0 1 -8.6 4C-8.6 -2 -4 -6 0 -12Z',
  'M10 -11C11 0 7 9 -3 9C-5 9 -6 8.6 -7 8L-10 12L-11.6 10.8L-8 6C-11 -3 -2 -10 10 -11Z',
  'M0 -6A6 6 0 1 1 0 6A6 6 0 1 1 0 -6ZM-1.2 -12H1.2V-8H-1.2ZM-1.2 8H1.2V12H-1.2ZM-12 -1.2H-8V1.2H-12ZM8 -1.2H12V1.2H8ZM-9.3 -7.7L-7.7 -9.3L-5 -6.6L-6.6 -5ZM5 6.6L6.6 5L9.3 7.7L7.7 9.3ZM7.7 -9.3L9.3 -7.7L6.6 -5L5 -6.6ZM-6.6 5L-5 6.6L-7.7 9.3L-9.3 7.7Z',
];
const DETAIL: readonly string[] = ['M0 10C-3.6 10 -4.4 6 0 2C4.4 6 3.6 10 0 10', 'M-5 4.5C-5 7 -3 9 -0.8 9.4', 'M-6 6C-2 3 3 -2 7 -8', 'M-2.4 -2.4A3.4 3.4 0 0 1 2 -2.8'];
/** What moves along the foot of a card, 100 wide. */
const FOOT: readonly string[] = [
  'M0 142V120C6 112 8 104 7 96C14 102 15 112 20 116C24 106 24 98 30 92C31 104 38 108 42 118C46 108 45 100 52 90C54 102 60 108 62 118C67 110 68 102 74 96C75 106 80 110 84 117C88 110 90 104 95 98C96 106 98 112 100 116V142Z',
  'M0 142V108C8 100 17 100 25 108S42 116 50 108S67 100 75 108S92 116 100 108V142Z',
  'M0 142V118C6 104 18 100 26 112C30 98 46 94 54 110C60 98 76 98 80 112C86 104 96 106 100 114V142Z',
  'M0 142V126L12 120L8 106L22 112L26 98L38 108L50 92L62 108L74 98L78 112L92 106L88 120L100 126V142Z',
];
const WIND = 'M-15 -5H4C9 -5 9 -12 4.5 -12C2 -12 0.6 -10.6 0.6 -8.6M-15 1H11C16.5 1 16.5 -7 11.4 -7C9 -7 7.6 -5.6 7.6 -3.8M-10 7H5C10 7 10 14 5.4 14C3 14 1.8 12.6 1.8 11';
const TURN = 'M-12 3A12 12 0 0 1 8 -9M8 -9L1.6 -9.6M8 -9L8.4 -2.8M12 -3A12 12 0 0 1 -8 9M-8 9L-1.6 9.6M-8 9L-8.4 2.8';
const BOLT = 'M4 -17L-9 3H-1L-4 17L10 -4H1.5Z';
/** Four arms of a storm seen from above, one per element. */
const ARM = 'M0 0C3 -13 15 -21 29 -17C22 -15 17 -10 15 -4C12 4 5 5 0 0Z';

/** The pack of this game: 100 x 142 units, no picture files. */
export const StormCard = memo(function StormCard({ card, width, pack = 'bold' }: { card: number; width: number; pack?: string }) {
  const id = `s${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const p = PACKS[pack] ?? PACKS.bold!;
  const c = colorOf(card);
  const v = valueOf(card);
  const wild = c < 0;
  const neon = pack === 'neon';
  const tone = wild ? p.dark : p.tone[c]!;
  const ground = p.paper && !wild ? (['#FFFDF6', '#F6EEDC'] as const) : tone;
  const ink = p.paper && !wild ? tone[0] : neon && !wild ? GLOW[c]! : p.ink;
  const edge = p.edge;
  const big = v < 10 ? String(v) : v === HAIL ? '+2' : v === HURRICANE ? '+4' : '';
  const sign = (s: number, w: number) => v === GUST ? <Path d={WIND} fill="none" stroke={ink} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" transform={`scale(${s})`} /> : v === WHIRL ? <Path d={TURN} fill="none" stroke={ink} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" transform={`scale(${s})`} /> : v === STORM ? <Path d={BOLT} fill={ink} transform={`scale(${s})`} /> : null;
  const corner = (key: string, turned: boolean) => (
    <G key={key} transform={turned ? 'rotate(180 50 71)' : undefined}>
      {big ? <SvgText x={big.length > 1 ? 20 : 17} y={27} fontSize={big.length > 1 ? 20 : 24} fontWeight="900" fill={ink} stroke={edge} strokeWidth={p.paper ? 0 : 0.7} textAnchor="middle">{big}</SvgText> : <G transform="translate(18 20)">{sign(0.62, 4)}</G>}
      {wild ? null : <Path d={ELEMENTS[c]!} fill={ink} transform="translate(17 40) scale(0.66)" />}
    </G>
  );
  return (
    <Svg width={width} height={width * CARD_RATIO} viewBox="0 0 100 142">
      <Defs>
        <LinearGradient id={`${id}g`} x1="0" y1="0" x2="0.6" y2="1"><Stop offset="0" stopColor={ground[0]} /><Stop offset="1" stopColor={ground[1]} /></LinearGradient>
        <ClipPath id={`${id}c`}><Rect x={4.6} y={4.6} width={90.8} height={132.8} rx={8} /></ClipPath>
      </Defs>
      <Rect x={0.7} y={0.7} width={98.6} height={140.6} rx={11} fill={p.rim} stroke={edge} strokeOpacity={0.28} strokeWidth={1} />
      <Rect x={4.6} y={4.6} width={90.8} height={132.8} rx={8} fill={`url(#${id}g)`} />
      <G clipPath={`url(#${id}c)`}>
        {wild ? (
          <>
            {[0, 1, 2, 3].map((i) => <Path key={i} d={ARM} fill={neon ? GLOW[i]! : (PACKS[pack] ?? PACKS.bold!).tone[i]![0]} opacity={neon ? 0.85 : 1} transform={`translate(50 71) rotate(${i * 90 - 45}) scale(1.95)`} />)}
            {[0, 1, 2, 3].map((i) => <Path key={i} d={ELEMENTS[i]!} fill="#FFFFFF" transform={`translate(50 71) rotate(${i * 90}) translate(26 -22) rotate(${-i * 90}) scale(0.72)`} />)}
            {[[16, 116], [84, 26], [30, 128], [72, 12], [88, 60], [10, 84]].map(([x, y]) => <Circle key={`${x}${y}`} cx={x} cy={y} r={1.4} fill="#FFFFFF" opacity={0.6} />)}
          </>
        ) : (
          <>
            <Path d={FOOT[c]!} fill={p.paper ? tone[0] : neon ? GLOW[c]! : '#FFFFFF'} opacity={p.paper ? 0.16 : neon ? 0.28 : 0.2} />
            <Path d={FOOT[c]!} fill={p.paper ? tone[0] : neon ? GLOW[c]! : tone[1]} opacity={p.paper ? 0.22 : 0.42} transform="translate(-9 13)" />
            <Path d={ELEMENTS[c]!} fill={p.paper ? tone[0] : neon ? GLOW[c]! : '#FFFFFF'} opacity={p.paper ? 0.12 : 0.15} transform="translate(56 66) scale(4.3)" />
          </>
        )}
        <Path d="M4 4H96V40C70 58 30 52 4 70Z" fill="#FFFFFF" opacity={p.metal ? 0.24 : p.paper ? 0 : 0.11} />
        {p.metal ? <Path d="M-10 118L70 -10H84L4 142Z" fill="#FFFFFF" opacity={0.16} /> : null}
      </G>
      {wild ? <Circle cx={50} cy={71} r={21} fill={p.dark[1]} stroke={ink} strokeWidth={2.4} /> : null}
      {big ? (
        <G>
          {p.paper && !wild ? null : <SvgText x={50} y={wild ? 80 : 92} fontSize={wild ? 27 : big.length > 1 ? 50 : 66} fontWeight="900" fill={edge} stroke={edge} strokeWidth={wild ? 0 : 7} strokeLinejoin="round" textAnchor="middle" opacity={0.9}>{big}</SvgText>}
          <SvgText x={50} y={wild ? 80 : 92} fontSize={wild ? 27 : big.length > 1 ? 50 : 66} fontWeight="900" fill={ink} textAnchor="middle">{big}</SvgText>
          {v === HAIL ? [[24, 96], [76, 50], [80, 100], [22, 54]].map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={4.4 - (i % 2)} fill={ink} stroke={edge} strokeWidth={p.paper ? 0 : 1.6} />) : null}
          {v === 6 || v === 9 ? <Rect x={38} y={99} width={24} height={5} rx={2.5} fill={ink} stroke={edge} strokeWidth={p.paper ? 0 : 1.4} /> : null}
        </G>
      ) : v === STORM ? <Path d={BOLT} fill={ink} transform="translate(50 71) scale(0.92)" /> : (
        <G transform="translate(50 71)">
          {p.paper ? null : <Path d={v === GUST ? WIND : TURN} fill="none" stroke={edge} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" transform="scale(2)" />}
          {sign(2, 4.2)}
        </G>
      )}
      {corner('a', false)}{corner('b', true)}
    </Svg>
  );
});

const STAR = 'M0 -8L1.8 -1.8L8 0L1.8 1.8L0 8L-1.8 1.8L-8 0L-1.8 -1.8Z';
export const StormBack = memo(function StormBack({ width, cover = 'storm' }: { width: number; cover?: string }) {
  const id = `b${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const { a, b, c, art } = COVERS[cover] ?? COVERS.storm!;
  const rows = [0, 1, 2, 3, 4, 5, 6, 7];
  return (
    <Svg width={width} height={width * CARD_RATIO} viewBox="0 0 100 142">
      <Defs>
        <LinearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={c} /><Stop offset="0.55" stopColor={a} /><Stop offset="1" stopColor={a} /></LinearGradient>
        <ClipPath id={`${id}c`}><Rect x={4.6} y={4.6} width={90.8} height={132.8} rx={8} /></ClipPath>
      </Defs>
      <Rect x={0.7} y={0.7} width={98.6} height={140.6} rx={11} fill="#FFFFFF" stroke="#000000" strokeOpacity={0.3} />
      <Rect x={4.6} y={4.6} width={90.8} height={132.8} rx={8} fill={`url(#${id}g)`} />
      <G clipPath={`url(#${id}c)`}>
        {art === 'storm' ? <>{[0, 1, 2, 3, 4, 5].map((i) => <Path key={i} d={ARM} fill={i % 2 ? b : c} opacity={i % 2 ? 0.95 : 0.8} transform={`translate(50 71) rotate(${i * 60}) scale(1.75)`} />)}<Circle cx={50} cy={71} r={16} fill={a} stroke={b} strokeWidth={2} /><Path d={BOLT} fill={b} transform="translate(50 71) scale(0.7)" /></> : null}
        {art === 'wave' ? rows.map((i) => <Path key={i} d={`M-12 ${18 + i * 17}C2 ${2 + i * 17} 14 ${4 + i * 17} 18 ${16 + i * 17}C24 ${4 + i * 17} 44 ${2 + i * 17} 50 ${17 + i * 17}C58 ${4 + i * 17} 78 ${2 + i * 17} 84 ${17 + i * 17}C92 ${6 + i * 17} 104 ${8 + i * 17} 112 ${18 + i * 17}V${40 + i * 17}H-12Z`} fill={i % 2 ? c : a} stroke={b} strokeWidth={1.8} />) : null}
        {art === 'sun' ? <>{Array.from({ length: 16 }, (_, i) => <Path key={i} d="M0 0L-9 -110H9Z" fill={b} opacity={i % 2 ? 0.5 : 0.18} transform={`translate(50 71) rotate(${i * 22.5})`} />)}<Circle cx={50} cy={71} r={20} fill={b} /><Circle cx={50} cy={71} r={14} fill={c} /><Path d={ELEMENTS[3]!} fill={b} transform="translate(50 71) scale(0.85)" /></> : null}
        {art === 'aurora' ? <>{[0, 1, 2].map((i) => <Path key={i} d={`M${-10 + i * 6} ${46 + i * 20}C20 ${10 + i * 18} 36 ${84 + i * 12} 62 ${40 + i * 18}S98 ${30 + i * 16} 112 ${14 + i * 20}V${60 + i * 20}C90 ${66 + i * 16} 74 ${96 + i * 14} 54 ${92 + i * 12}S16 ${66 + i * 16} ${-10 + i * 6} ${88 + i * 16}Z`} fill={i % 2 ? c : b} opacity={0.42} />)}<Path d="M0 142V118L16 100L30 116L50 90L70 116L84 104L100 120V142Z" fill={a} /><Path d="M50 90L42 101L50 98L58 102Z" fill="#FFFFFF" />{[[20, 20], [76, 16], [54, 26], [34, 12]].map(([x, y]) => <Path key={x} d={STAR} fill="#FFFFFF" transform={`translate(${x} ${y}) scale(0.4)`} />)}</> : null}
        {art === 'rose' ? <>{[[50, 71, 1.5], [22, 28, 0.8], [78, 28, 0.8], [22, 114, 0.8], [78, 114, 0.8]].map(([x, y, s]) => <G key={`${x}${y}`} transform={`translate(${x} ${y}) scale(${s})`}>{[0, 72, 144, 216, 288].map((r) => <Path key={r} d="M0 0C-12 -6 -12 -20 0 -20S12 -6 0 0Z" fill={c} stroke={b} strokeWidth={1.4} transform={`rotate(${r})`} />)}<Circle r={5} fill={b} /></G>)}</> : null}
        {art === 'dragon' ? <><Circle cx={50} cy={71} r={38} fill="none" stroke={b} strokeWidth={2} /><Circle cx={50} cy={71} r={33} fill="none" stroke={b} strokeWidth={1} strokeDasharray="3 4" /><Path d="M70 50C58 38 34 42 30 58C27 72 44 74 54 76C64 78 62 90 50 90C42 90 37 86 34 80C32 96 48 104 60 98C74 91 74 72 60 67C50 63 40 64 42 57C44 50 56 50 62 57L58 60L74 64L78 48Z" fill={b} /><Path d="M66 51L80 40L77 53ZM60 46L64 34L69 48Z" fill={b} /><Circle cx={68} cy={55} r={1.8} fill={a} /><Path d="M34 80L22 86L30 90ZM30 62L20 58L29 54Z" fill={b} />{[[16, 16], [84, 16], [16, 126], [84, 126]].map(([x, y]) => <Path key={`${x}${y}`} d={ELEMENTS[0]!} fill={b} opacity={0.9} transform={`translate(${x} ${y}) scale(0.62)`} />)}</> : null}
        {art === 'cosmos' ? <><Circle cx={50} cy={71} r={30} fill={c} opacity={0.35} /><Circle cx={50} cy={71} r={20} fill={c} /><Path d="M36 60C46 66 58 58 66 62M33 72C44 78 58 70 68 76" stroke={b} strokeWidth={2} fill="none" opacity={0.5} /><Path d="M14 86C24 98 82 72 86 56C88 48 74 50 66 54" fill="none" stroke={b} strokeWidth={3.4} strokeLinecap="round" />{Array.from({ length: 22 }, (_, i) => <Circle key={i} cx={(i * 37) % 92 + 4} cy={(i * 53) % 134 + 4} r={0.8 + (i % 3) * 0.5} fill={b} opacity={0.8} />)}{[[24, 26], [78, 112], [80, 24]].map(([x, y]) => <Path key={x} d={STAR} fill={b} transform={`translate(${x} ${y})`} />)}</> : null}
        <Path d="M4 4H96V34C70 54 30 48 4 66Z" fill="#FFFFFF" opacity={0.12} />
      </G>
    </Svg>
  );
});

/** One element's sign on its own. */
export function ElementMark({ color, size, ink }: { color: number; size: number; ink?: string }) {
  return <Svg width={size} height={size} viewBox="-13 -13 26 26"><Path d={ELEMENTS[color]!} fill={ink ?? GLOW[color]!} /><Path d={DETAIL[color]!} stroke="#FFFFFF" strokeWidth={1.6} strokeLinecap="round" fill="none" opacity={0.75} /></Svg>;
}
