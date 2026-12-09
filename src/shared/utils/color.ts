/** Appends an alpha channel to a `#RRGGBB` colour. `alpha` is 0..1. */
export function withAlpha(hex: string, alpha: number): string {
  const clamped = Math.min(1, Math.max(0, alpha));
  const channel = Math.round(clamped * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex.slice(0, 7)}${channel}`;
}
