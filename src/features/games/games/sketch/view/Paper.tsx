import { memo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, Path, Pattern, Rect } from 'react-native-svg';

import { CRAYONS, ERASER, SIDE, WIDTHS, pathOf, type Ink, type Stroke } from './ink';

/** Colour of the sheet and of what is printed on it. */
export const SHEETS: Readonly<Record<string, { sheet: string; print: string }>> = {
  white: { sheet: '#FFFFFF', print: '#FFFFFF' },
  dots: { sheet: '#FFFEFA', print: '#B9B2D9' },
  grid: { sheet: '#FCFDFF', print: '#A9C6EC' },
  kraft: { sheet: '#E9D3AE', print: '#B58F5A' },
};

/** The easel's frame. */
export const WOOD = '#C98F54';

/** Legs and shelf of the easel, behind the sheet. */
export const Easel = memo(function Easel({ w, h, size }: { w: number; h: number; size: number }) {
  const m = w / 2;
  const top = (h - size) / 2;
  return (
    <Svg width={w} height={h} style={{ position: 'absolute' }}>
      <Path d={`M${m} ${Math.max(4, top - 46)}V${h}`} stroke={WOOD} strokeWidth={13} strokeLinecap="round" />
      <Path d={`M${m - 14} ${Math.max(8, top - 30)}L${m - size * 0.42} ${h}M${m + 14} ${Math.max(8, top - 30)}L${m + size * 0.42} ${h}`} stroke="#B57A42" strokeWidth={11} strokeLinecap="round" />
      <Rect x={m - size * 0.47} y={top + size - 2} width={size * 0.94} height={13} rx={5} fill="#A86E39" />
    </Svg>
  );
});

const Shape = memo(function Shape({ s, paper }: { s: Stroke; paper: string }) {
  const colour = s.c === ERASER ? paper : CRAYONS[s.c]!;
  return (
    <>
      {s.f === undefined ? null : <Path d={pathOf(s.p, true)} fill={CRAYONS[s.f]!} />}
      <Path d={pathOf(s.p)} stroke={colour} strokeWidth={WIDTHS[s.w]! * (s.c === ERASER ? 1.7 : 1)} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  );
});

const Finished = memo(function Finished({ strokes, paper, size }: { strokes: readonly Stroke[]; paper: string; size: number }) {
  return <Svg width={size} height={size} viewBox={`0 0 ${SIDE} ${SIDE}`} style={{ position: 'absolute' }}>{strokes.map((s) => <Shape key={s.id} s={s} paper={paper} />)}</Svg>;
});

const Print = memo(function Print({ kind, size }: { kind: string; size: number }) {
  const { print } = SHEETS[kind] ?? SHEETS.white!;
  if (kind === 'white' || !SHEETS[kind]) return null;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${SIDE} ${SIDE}`} style={{ position: 'absolute', opacity: 0.45 }}>
      <Defs>
        <Pattern id="sketchPrint" patternUnits="userSpaceOnUse" width={50} height={50}>
          {kind === 'dots' ? <Circle cx={25} cy={25} r={2.6} fill={print} /> : kind === 'grid' ? <Path d="M0 0H50M0 0V50" stroke={print} strokeWidth={2} /> : <Path d="M4 12l9 3M30 34l12-2M20 44l3 4" stroke={print} strokeWidth={1.6} />}
        </Pattern>
      </Defs>
      <Rect width={SIDE} height={SIDE} fill="url(#sketchPrint)" />
    </Svg>
  );
});

/** The drawing: finished strokes in one layer that rests, the growing one on top of it. `live` = my own line that is not on the sheet yet. */
export const Paper = memo(function Paper({ ink, live, kind, size }: { ink: Ink; live?: Stroke | null; kind: string; size: number }) {
  const sheet = ink.paper === null ? (SHEETS[kind] ?? SHEETS.white!).sheet : CRAYONS[ink.paper]!;
  const top = live ?? ink.strokes.at(-1) ?? null;
  const under = live ? ink.strokes : ink.strokes.slice(0, -1);
  return (
    <View style={{ width: size, height: size, backgroundColor: sheet, overflow: 'hidden' }} pointerEvents="none">
      <FinishedOf strokes={under} paper={sheet} size={size} />
      {top ? <Svg width={size} height={size} viewBox={`0 0 ${SIDE} ${SIDE}`} style={{ position: 'absolute' }}><Shape s={top} paper={sheet} /></Svg> : null}
      <Print kind={kind} size={size} />
    </View>
  );
});

/** `slice` makes a new list each time; the layer is drawn again only when a stroke in it changed. */
const FinishedOf = memo(Finished, (a, b) => a.paper === b.paper && a.size === b.size && a.strokes.length === b.strokes.length && a.strokes.every((s, i) => s === b.strokes[i]));
