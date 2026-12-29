/** What Supabase's free plan holds (supabase.com/pricing, read 2026-12-29). Traffic is not in the database: Supabase shows it on its own page. */
export const FREE_PLAN = { databaseBytes: 500 * 1024 * 1024, storageBytes: 1024 * 1024 * 1024, activeMonth: 50_000 } as const;

export type Fill = 'fine' | 'watch' | 'full';
/** From two thirds on it is worth a look, from nine tenths on something has to happen. */
export const fillOf = (used: number, limit: number): Fill => (used >= limit * 0.9 ? 'full' : used >= limit * 0.66 ? 'watch' : 'fine');

/** A size in the unit people read it in: 1536 -> 1.5 KB. */
export function sizeOf(bytes: number): { value: number; unit: 'B' | 'KB' | 'MB' | 'GB' } {
  const units = ['B', 'KB', 'MB', 'GB'] as const;
  let i = 0;
  let v = Math.max(0, bytes);
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return { value: Math.round(v * 10) / 10, unit: units[i]! };
}
