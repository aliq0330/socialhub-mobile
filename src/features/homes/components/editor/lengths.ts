import { useMemo } from 'react';

import { formatNumber, useT } from '@/core/i18n';

/** Lengths as people write them: 3,40 m, 12,5 m², 85 cm. */
export function useLengths() {
  const t = useT();
  return useMemo(
    () => ({
      metres: (v: number) => t('homes.measure.m', { n: formatNumber(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }),
      cm: (v: number) => t('homes.measure.cm', { n: formatNumber(Math.round(v * 1000) / 10, { maximumFractionDigits: 1 }) }),
      /** 210×95×78 cm */
      size: (...v: number[]) => t('homes.measure.cm', { n: v.map((a) => formatNumber(Math.round(a * 100))).join('×') }),
      area: (v: number) => t('homes.measure.m2', { n: formatNumber(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) }),
    }),
    [t],
  );
}
