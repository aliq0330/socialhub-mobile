import { useTheme } from '@/core/theme';

/** Maps any integer to one of the theme's categorical accent colours. */
export function useAccentColor(index: number): string {
  const { colors } = useTheme();
  const accents = colors.accents;
  return accents[Math.abs(index) % accents.length] ?? colors.primary;
}
