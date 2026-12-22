import { memo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, Path, Pattern, Rect } from 'react-native-svg';

import { CRAYONS, ERASER, SIDE, WIDTHS, pathOf, type Ink, type Stroke } from './ink';
import { EASELS, SHEETS } from '../skins';

/** Legs and shelf of the easel, behind the sheet. */
export const Easel = memo(function Easel({ w, h, size, kind }: { w: number; h: number; size: number; kind: string }) {
  const e = EASELS[kind] ?? EASELS.oak!;
  const m = w / 2;
  const top = (h - size) / 2;
  return (
    <Svg width={w} height={h} style={{ position: 'absolute' }}>
      <Path d={`M${m} ${Math.max(4, top - 46)}V${h}`} stroke={e.wood} strokeWidth={13} strokeLinecap="round" />
      <Path d={`M${m - 14} ${Math.max(8, top - 30)}L${m - size * 0.42} ${h}M${m + 14} ${Math.max(8, top - 30)}L${m + size * 0.42} ${h}`} stroke={e.dark} strokeWidth={11} strokeLinecap="round" />
      <Rect x={m - size * 0.47} y={top + size - 2} width={size * 0.94} height={13} rx={5} fill={e.wood} stroke={e.light} strokeWidth={2} />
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

const STAR = 'M0 -14L3.9 -4.6L14 -4.4L6 1.9L8.7 11.6L0 6L-8.7 11.6L-6 1.9L-14 -4.4L-3.9 -4.6Z';
const HEART = 'M0 12C-4 6 -14 1 -14 -6C-14 -13 -4 -14 0 -7C4 -14 14 -13 14 -6C14 1 4 6 0 12Z';

const Print = memo(function Print({ kind, size }: { kind: string; size: number }) {
  const { print } = SHEETS[kind] ?? SHEETS.white!;
  if (kind === 'white' || !SHEETS[kind]) return null;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${SIDE} ${SIDE}`} style={{ position: 'absolute', opacity: 0.45 }}>
      <Defs>
        <Pattern id="sketchPrint" patternUnits="userSpaceOnUse" width={50} height={50}>
          {kind === 'dots' ? <Circle cx={25} cy={25} r={2.6} fill={print} /> : kind === 'grid' ? <Path d="M0 0H50M0 0V50" stroke={print} strokeWidth={2} />
            : kind === 'stars' ? <><Path d={STAR} fill={print} transform="translate(14 14) scale(0.62)" /><Path d={STAR} fill={print} transform="translate(38 37) scale(0.36)" /></>
              : kind === 'hearts' ? <><Path d={HEART} fill={print} transform="translate(14 14) scale(0.55)" /><Path d={HEART} fill={print} transform="translate(38 38) scale(0.34)" /></>
                : kind === 'music' ? <Path d="M0 6H50M0 14H50M0 22H50M0 30H50M0 38H50" stroke={print} strokeWidth={1.4} />
                  : kind === 'comic' ? <><Circle cx={12} cy={12} r={5} fill={print} /><Circle cx={37} cy={37} r={5} fill={print} /></>
                    : kind === 'royal' ? <Path d="M25 4L46 25L25 46L4 25ZM25 15L35 25L25 35L15 25Z" stroke={print} strokeWidth={1.8} fill="none" /> : <Path d="M4 12l9 3M30 34l12-2M20 44l3 4" stroke={print} strokeWidth={1.6} />}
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
