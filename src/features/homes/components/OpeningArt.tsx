import Svg, { Line, Rect } from 'react-native-svg';

import { useTheme, withAlpha } from '@/core/theme';

import { openingOf } from '../engine/openings';

/** A door or window drawn from its own data: leaves, glazing bars, how it opens. */
export function OpeningArt({ k, size = 60 }: { k: string; size?: number }) {
  const { colors } = useTheme();
  const d = openingOf({ k });
  const s = (size - 8) / Math.max(d.w, d.h, 1.6);
  const w = d.w * s;
  const h = d.h * s;
  const x = (size - w) / 2;
  const y = (size - h) / 2;
  const f = Math.max(2, d.frame * s);
  const n = Math.max(1, d.leaves);
  const lw = (w - f * 2) / n;
  const glass = withAlpha(colors.info, 0.28);
  const wood = withAlpha(colors.text, 0.2);
  const [cols, rows] = d.bars ?? [1, 1];
  return (
    <Svg width={size} height={size}>
      <Rect x={x} y={y} width={w} height={h} fill={d.fill === 'none' ? 'transparent' : wood} stroke={colors.text} strokeWidth={1.6} rx={1} />
      {d.fill === 'none'
        ? null
        : Array.from({ length: n }, (_, i) => {
            const lx = x + f + i * lw + 1;
            const inner = lw - 2;
            const top = d.fill === 'half' ? h * 0.42 : h - f * 2;
            return [
              d.fill === 'glass' || d.fill === 'half' ? <Rect key={`g${i}`} x={lx} y={y + f} width={inner} height={top} fill={glass} stroke={colors.text} strokeWidth={0.8} /> : <Rect key={`g${i}`} x={lx} y={y + f} width={inner} height={h - f * 2} fill="transparent" stroke={colors.textSecondary} strokeWidth={0.8} />,
              ...Array.from({ length: cols - 1 }, (_c, c) => <Line key={`c${i}-${c}`} x1={lx + (inner * (c + 1)) / cols} x2={lx + (inner * (c + 1)) / cols} y1={y + f} y2={y + f + top} stroke={colors.text} strokeWidth={0.8} />),
              ...Array.from({ length: (d.motion === 'lift' ? 5 : rows) - 1 }, (_r, r) => <Line key={`r${i}-${r}`} x1={lx} x2={lx + inner} y1={y + f + (top * (r + 1)) / (d.motion === 'lift' ? 5 : rows)} y2={y + f + (top * (r + 1)) / (d.motion === 'lift' ? 5 : rows)} stroke={colors.text} strokeWidth={0.8} />),
            ];
          })}
    </Svg>
  );
}
