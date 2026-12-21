import type { TextStyle } from 'react-native';

/** 4pt spacing grid. Never hard-code spacing numbers in components. */
export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
} as const;

/** 10 chip/badge · 14 icon box · 20 stat tile and note · 24 card and picture · 32 sheet · pill. Buttons are pills. */
export const radius = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 24,
  xxl: 32,
  button: 28,
  buttonSmall: 22,
  pill: 999,
} as const;

export type TypographyVariant =
  | 'display'
  | 'title'
  | 'heading'
  | 'subheading'
  | 'body'
  | 'bodyStrong'
  | 'caption'
  | 'captionStrong'
  | 'overline';

/** Sora (`fonts.ts` turns each weight into its own font file) with the "Canlı" scale. */
export const typography: Record<TypographyVariant, TextStyle> = {
  display: { fontSize: 34, lineHeight: 40, fontWeight: '800', letterSpacing: -1.6 },
  title: { fontSize: 30, lineHeight: 36, fontWeight: '800', letterSpacing: -1.4 },
  heading: { fontSize: 19, lineHeight: 25, fontWeight: '700', letterSpacing: -0.6 },
  subheading: { fontSize: 16, lineHeight: 21, fontWeight: '700', letterSpacing: -0.4 },
  body: { fontSize: 14, lineHeight: 21, fontWeight: '400' },
  bodyStrong: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  caption: { fontSize: 12, lineHeight: 17, fontWeight: '400' },
  captionStrong: { fontSize: 12, lineHeight: 17, fontWeight: '700' },
  overline: { fontSize: 12, lineHeight: 16, fontWeight: '700' },
};

export const layout = {
  /** Horizontal padding of every screen. */
  screenPadding: spacing.lg,
  /** Bottom tab bar content height (the safe-area inset is added on top). */
  tabBarHeight: 64,
  minTouchTarget: 44,
  /** Large button height and field height. */
  controlHeight: 56,
  fieldHeight: 54,
} as const;
