import { memo, useState, type ReactNode } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/** Painted paper (picture content, not interface colours). */
export const PAPERS: Readonly<Record<string, { sheet: string; line: string; margin: string; hole: string }>> = {
  lined: { sheet: '#FFFDF5', line: '#9DBBE0', margin: '#E0525E', hole: '#D9CFB4' },
  grid: { sheet: '#FCFEFF', line: '#A9CDE6', margin: '#E0525E', hole: '#D5DEE4' },
  kraft: { sheet: '#EAD6AE', line: '#C2A56F', margin: '#A9583A', hole: '#C9AE7B' },
};
export const INKS: Readonly<Record<string, string>> = { blue: '#1F47B8', black: '#1C1F26', green: '#146B3A', purple: '#6A2BA6' };
export const RED_PEN = '#C22F3D';
export const MARGIN = 34;

/** A sheet out of a school notebook behind its children: ruled or squared, red margin, punched holes. */
export const Paper = memo(function Paper({ kind, row, children }: { kind: string; row: number; children: ReactNode }) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const p = PAPERS[kind] ?? PAPERS.lined!;
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setBox((b) => (b.w === width && b.h === height ? b : { w: width, h: height }));
  };
  const step = kind === 'grid' ? 18 : row;
  let lines = '';
  for (let y = kind === 'grid' ? step : row; y < box.h - 2; y += step) lines += `M0 ${y - 0.5}H${box.w}`;
  if (kind === 'grid') for (let x = step; x < box.w; x += step) lines += `M${x} 0V${box.h}`;
  const count = Math.max(2, Math.round(box.h / 130));
  const holes = box.h > 0 ? Array.from({ length: count }, (_, i) => ((i + 0.5) * box.h) / count) : [];
  return (
    <View onLayout={onLayout} style={{ borderRadius: 10, overflow: 'hidden', backgroundColor: p.sheet, borderWidth: 1, borderColor: p.hole }}>
      {box.w > 0 ? (
        <Svg width={box.w} height={box.h} style={{ position: 'absolute' }} pointerEvents="none">
          <Rect width={box.w} height={box.h} fill={p.sheet} />
          <Path d={lines} stroke={p.line} strokeWidth={kind === 'grid' ? 0.7 : 1} opacity={kind === 'grid' ? 0.55 : 0.75} />
          <Path d={`M${MARGIN} 0V${box.h}`} stroke={p.margin} strokeWidth={1.6} opacity={0.8} />
          {holes.map((y) => <Circle key={y} cx={14} cy={y} r={6} fill={p.hole} />)}
        </Svg>
      ) : null}
      {children}
    </View>
  );
});
