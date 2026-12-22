import Svg, { Circle, Path } from 'react-native-svg';

import type { CrossShape } from '../skins';

/** A bought crosshair round the middle of its parent; `reach` opens with the real inaccuracy. */
export function CrossArt({ shape, color, reach }: { shape: CrossShape; color: string; reach: number }) {
  const r = Math.max(4, reach);
  const s = r * 2 + 6;
  const c = s / 2;
  const line = { stroke: color, strokeWidth: 2, fill: 'none' as const, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const k = r * 0.45;
  return (
    <Svg width={s} height={s} style={{ position: 'absolute', left: -c, top: -c }}>
      {shape === 'dot' ? <Circle cx={c} cy={c} r={3.4} fill={color} />
        : shape === 'circle' ? <Circle cx={c} cy={c} r={r} {...line} />
          : shape === 'chevron' ? <Path d={`M${c - r} ${c + r}L${c} ${c + 5}L${c + r} ${c + r}`} {...line} />
            : shape === 'corners' ? <Path d={`M${c - r} ${c - r + k}V${c - r}H${c - r + k}M${c + r - k} ${c - r}H${c + r}V${c - r + k}M${c + r} ${c + r - k}V${c + r}H${c + r - k}M${c - r + k} ${c + r}H${c - r}V${c + r - k}`} {...line} />
              : <Path d={`M${c} ${c - r}L${c + r} ${c}L${c} ${c + r}L${c - r} ${c}Z`} {...line} />}
    </Svg>
  );
}
