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

/** 8 badge/row · 11 small button · 14 button, field, icon button · 16 inner well · 20 card · 28 sheet · pill. */
export const radius = {
  sm: 8,
  md: 14,
  lg: 16,
  xl: 20,
  xxl: 28,
  button: 14,
  buttonSmall: 11,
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

/** System font (SF Pro on iOS, Roboto on Android) with the Grafit ve Pirinç scale. */
export const typography: Record<TypographyVariant, TextStyle> = {
  display: { fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -0.9 },
  title: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.6 },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: '600', letterSpacing: -0.3 },
  subheading: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.2 },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  captionStrong: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  overline: { fontSize: 11, lineHeight: 14, fontWeight: '700', letterSpacing: 0.9 },
};

export const layout = {
  /** Horizontal padding of every screen. */
  screenPadding: spacing.xl,
  /** Bottom tab bar content height (the safe-area inset is added on top). */
  tabBarHeight: 60,
  minTouchTarget: 44,
  /** Field and large button height. */
  controlHeight: 50,
  fieldHeight: 52,
} as const;
