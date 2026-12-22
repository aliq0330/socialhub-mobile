import { darkColors, lightColors, type ColorPalette } from './colors';
import { layout, radius, spacing, typography } from './tokens';
import type { ViewStyle } from 'react-native';

export type ThemeName = 'dark' | 'light';

export interface Theme {
  name: ThemeName;
  isDark: boolean;
  colors: ColorPalette;
  spacing: typeof spacing;
  radius: Readonly<Record<keyof typeof radius, number>>;
  typography: typeof typography;
  layout: typeof layout;
  /** Card elevation. Dark: a deep soft drop. Light: two soft layers. Never a glowing edge. */
  shadow: { card: ViewStyle; floating: ViewStyle; thumb: ViewStyle };
}

const darkShadow: Theme['shadow'] = {
  card: { shadowColor: '#000000', shadowOpacity: 0.28, shadowRadius: 15, shadowOffset: { width: 0, height: 10 }, elevation: 3 },
  thumb: { shadowColor: '#000000', shadowOpacity: 0.18, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  floating: { shadowColor: '#000000', shadowOpacity: 0.4, shadowRadius: 20, shadowOffset: { width: 0, height: 12 }, elevation: 8 },
};
const lightShadow: Theme['shadow'] = {
  card: { shadowColor: '#281E14', shadowOpacity: 0.07, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 1 },
  thumb: { shadowColor: '#000000', shadowOpacity: 0.18, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  floating: { shadowColor: '#281E14', shadowOpacity: 0.14, shadowRadius: 20, shadowOffset: { width: 0, height: 12 }, elevation: 6 },
};

function createTheme(name: ThemeName, colors: ColorPalette): Theme {
  return { name, isDark: name === 'dark', colors, spacing, radius, typography, layout, shadow: name === 'dark' ? darkShadow : lightShadow };
}

export const darkTheme = createTheme('dark', darkColors);
export const lightTheme = createTheme('light', lightColors);

export const themes: Record<ThemeName, Theme> = { dark: darkTheme, light: lightTheme };
